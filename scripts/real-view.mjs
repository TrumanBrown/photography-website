/**
 * The real view from a place, as a pixel picture: what you'd see standing
 * there and looking one way. Used by How high's answer (build-how-high-views.mjs)
 * and the hiking page (build-hikes.mjs).
 *
 *   - the land's shape: AWS Terrain Tiles, a ray for every column of the
 *     picture out to 90 km, with the curve of the Earth
 *   - what's on it: ESA WorldCover 2021, 10 m a pixel (forest, scrub, grass,
 *     crops, buildings, bare ground, ice, water)
 *   - its colours: whether the grass is green or dry and the rock grey, tan,
 *     red or dark comes from EOX's cloudless Sentinel-2 picture of the place
 *
 * Trees and buildings near the viewer are drawn standing up at about their
 * real size; which tree is a guess from how cold the place is. Everything
 * caches in ~/.cache/puzzles/how-high (tiles) and ~/.cache/puzzles/land-cover.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import sharp from "sharp";
import {
  UA,
  bearingTo,
  dest,
  heights,
  kmBetween,
  sleep,
  sparql,
  tileXY,
  inBasin,
} from "./how-high-lib.mjs";

const CACHE = join(homedir(), ".cache/puzzles/land-cover");
mkdirSync(CACHE, { recursive: true });

export const ATTRIBUTION = [
  "Land cover: © ESA WorldCover project 2021, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium (CC BY 4.0)",
  "Ground colours: Sentinel-2 cloudless by EOX IT Services GmbH, contains modified Copernicus Sentinel data 2016 and 2017 (CC BY 4.0)",
];

/* --------------------------------------------------------- land cover */

async function bytes(url, from, to) {
  const file = join(
    CACHE,
    createHash("sha1").update(`${url}#${from}-${to}`).digest("hex"),
  );
  if (existsSync(file)) return readFileSync(file);
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": UA,
          ...(to ? { Range: `bytes=${from}-${to}` } : {}),
        },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 404 || res.status === 403) {
        writeFileSync(file, "");
        return Buffer.alloc(0);
      }
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      const b = Buffer.from(await res.arrayBuffer());
      writeFileSync(file, b);
      return b;
    } catch (e) {
      if (i > 5) throw e;
      await sleep(1500 * 2 ** i);
    }
  }
}

/** A cloud-optimised GeoTIFF's levels: just the tags a tiled byte image needs. */
function levels(b) {
  const out = [];
  let at = b.readUInt32LE(4);
  while (at && at + 2 < b.length) {
    const n = b.readUInt16LE(at);
    const t = {};
    for (let i = 0; i < n; i++) {
      const p = at + 2 + i * 12;
      const type = b.readUInt16LE(p + 2);
      const count = b.readUInt32LE(p + 4);
      const size = { 3: 2, 4: 4 }[type];
      if (!size) continue;
      const where = count * size <= 4 ? p + 8 : b.readUInt32LE(p + 8);
      t[b.readUInt16LE(p)] = Array.from({ length: count }, (_, k) =>
        size === 2
          ? b.readUInt16LE(where + k * 2)
          : b.readUInt32LE(where + k * 4),
      );
    }
    out.push({
      w: t[256][0],
      h: t[257][0],
      tw: t[322][0],
      th: t[323][0],
      offs: t[324],
      lens: t[325],
      packed: t[259][0],
      predictor: t[317]?.[0] ?? 1,
    });
    at = b.readUInt32LE(at + 2 + n * 12);
  }
  return out.sort((a, z) => z.w - a.w);
}
const files = new Map();
const blocks = new Map();
const name = (la, lo) =>
  `${la < 0 ? "S" : "N"}${String(Math.abs(la)).padStart(2, "0")}${lo < 0 ? "W" : "E"}${String(Math.abs(lo)).padStart(3, "0")}`;

/** The land-cover class at each point (0 where there's no map: open sea), read at about `metres` a pixel. */
export async function landCover(points, metres) {
  const out = new Uint8Array(points.length);
  const want = new Map();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const la = Math.floor(p.lat / 3) * 3;
    const lo = Math.floor(p.lon / 3) * 3;
    const k = name(la, lo);
    if (!files.has(k)) {
      const url = `https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_${k}_Map.tif`;
      files.set(
        k,
        bytes(url, 0, 262143).then((b) => ({
          url,
          levels: b.length ? levels(b) : [],
        })),
      );
    }
    const f = await files.get(k);
    if (!f.levels.length) continue;
    const l =
      [...f.levels].reverse().find((v) => (3 / v.w) * 111320 <= metres * 1.3) ??
      f.levels[0];
    const x = Math.min(l.w - 1, Math.floor(((p.lon - lo) / 3) * l.w));
    const y = Math.min(
      l.h - 1,
      Math.max(0, Math.floor(((la + 3 - p.lat) / 3) * l.h)),
    );
    const t =
      Math.floor(y / l.th) * Math.ceil(l.w / l.tw) + Math.floor(x / l.tw);
    const key = `${k}/${l.w}/${t}`;
    if (!want.has(key)) want.set(key, { f, l, t, at: [] });
    want.get(key).at.push(i, (y % l.th) * l.tw + (x % l.tw));
  }
  const queue = [...want.entries()];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let q; (q = queue.pop());) {
        const [key, { f, l, t, at }] = q;
        if (!blocks.has(key)) {
          if (blocks.size > 160) blocks.delete(blocks.keys().next().value);
          blocks.set(
            key,
            l.lens[t]
              ? bytes(f.url, l.offs[t], l.offs[t] + l.lens[t] - 1).then((b) =>
                  l.packed === 1 ? b : inflateSync(b),
                )
              : Promise.resolve(null),
          );
        }
        const d = await blocks.get(key);
        if (d) for (let i = 0; i < at.length; i += 2) out[at[i]] = d[at[i + 1]];
      }
    }),
  );
  return out;
}

/* ------------------------------------------------------------- colour */

/** The satellite picture's colour at each point. */
async function satellite(points, z) {
  const tiles = new Map();
  const out = [];
  for (const p of points) {
    const t = tileXY(p.lat, p.lon, z);
    const k = `${z}/${Math.floor(t.y)}/${Math.floor(t.x)}`;
    if (!tiles.has(k))
      tiles.set(
        k,
        bytes(
          `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${k}.jpg`,
        ).then((b) => sharp(b).removeAlpha().raw().toBuffer()),
      );
    const d = await tiles.get(k);
    const i =
      (Math.floor((t.y % 1) * 256) * 256 + Math.floor((t.x % 1) * 256)) * 3;
    out.push([d[i], d[i + 1], d[i + 2]]);
  }
  return out;
}

/** Square metres of wooded ground to a tree, and how tall they stand (m, and up to so much more). */
const SPACING = { tree: 120, mesquite: 260 };
const HEIGHTS = { tree: [14, 18], mesquite: [3.5, 4] };

/** How warm a place is over a year, °C, near enough to pick a tree. */
const warmth = (lat, m) =>
  27 - 0.42 * Math.max(0, Math.abs(lat) - 10) - 0.006 * m;

/** Which palette each kind of land gets here (real-view.ts has the colours). */
async function tones(eye, m, reach) {
  const pts = [];
  for (let r = 1; r <= 8; r++)
    for (let b = 0; b < 360; b += 15)
      pts.push(dest(eye.lat, eye.lon, b, (reach * r) / 8));
  const [cls, rgb] = [
    await landCover(pts, 80),
    await satellite(pts, reach > 15 ? 10 : 11),
  ];
  const mean = (codes) => {
    const s = [0, 0, 0, 0];
    cls.forEach((c, i) => {
      if (!codes.includes(c)) return;
      rgb[i].forEach((v, k) => (s[k] += v));
      s[3]++;
    });
    return s[3] > 2 ? s.slice(0, 3).map((v) => v / s[3]) : null;
  };
  const grass = mean([30, 40, 90, 100]) ?? mean([20]) ?? [80, 90, 50];
  const green = (grass[1] - grass[0]) / Math.max(20, grass[1]);
  const bare = mean([60]) ?? [120, 115, 110];
  const bright = (bare[0] + bare[1] + bare[2]) / 3;
  const red = (bare[0] - bare[2]) / Math.max(30, bright);
  const t = warmth(eye.lat, m);
  // Conifers where it's cold, and down to the shore from Alaska to the redwoods.
  const northwest =
    eye.lat > 40.5 && eye.lat < 61 && eye.lon > -141 && eye.lon < -116;
  return {
    grass: green > 0.1 ? "meadow" : green > -0.04 ? "pasture" : "dry",
    bare:
      bright < 68
        ? "basalt"
        : red > 0.62
          ? "red"
          : red > 0.26
            ? "tan"
            : bright > 185
              ? "salt"
              : "rock",
    tree:
      northwest || (t < 7.2 && eye.lat > 20)
        ? "tree"
        : t > 19
          ? "jungle"
          : "broadleaf",
    // A city is built up for miles; a village isn't.
    city: cls.filter((c) => c === 50).length / cls.length > 0.3,
    green: +green.toFixed(2),
    red: +red.toFixed(2),
    bright: Math.round(bright),
  };
}

/* ----------------------------------------------------------- the view */

export const noise = (x, y) => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, -0.5 to 0.5. */
export const patch = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - i), ease(y - j)];
  const row = (k) => noise(i, k) + (noise(i + 1, k) - noise(i, k)) * u;
  return row(j) + (row(j + 1) - row(j)) * v - 0.5;
};
const drop = (km) => (km * 1000) ** 2 / (2 * 6371000 * 1.15);
const angle = (z, eyeH, km) =>
  (Math.atan2(z - drop(km) - eyeH, km * 1000) * 180) / Math.PI;
const zoomAt = (d) =>
  d < 4 ? 14 : d < 10 ? 13 : d < 22 ? 12 : d < 45 ? 11 : 10;

/** The skyline all the way round: the highest angle and how far off it is, per half degree. */
export async function skyline(eye, eyeH, from = 0.3) {
  const steps = [];
  for (let d = from; d < 110; d *= 1.03) steps.push(d);
  const out = Array.from({ length: 720 }, () => ({ deg: -9, km: 0 }));
  for (const z of [14, 13, 12, 11, 10]) {
    const ds = steps.filter((d) => zoomAt(d) === z);
    const pts = [];
    for (const d of ds)
      for (let b = 0; b < 720; b++) pts.push(dest(eye.lat, eye.lon, b / 2, d));
    const hs = await heights(pts, z);
    hs.forEach((h, i) => {
      const d = ds[Math.floor(i / 720)];
      const a = angle(Math.max(0, h), eyeH, d);
      if (a > out[i % 720].deg) out[i % 720] = { deg: a, km: d };
    });
  }
  return out;
}

/** Named summits you can see from here, the best known first, each checked against the land. */
export async function summitsInView(eye, eyeH, sky, km = 75) {
  const rows =
    await sparql(`SELECT ?item ?itemLabel ?elev ?coord ?sl ?article WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${eye.lon} ${eye.lat})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${km}" . }
  ?item wdt:P31/wdt:P279* wd:Q8502 ; wikibase:sitelinks ?sl ; p:P2044/psn:P2044/wikibase:quantityAmount ?elev .
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
} ORDER BY DESC(?sl) LIMIT 120`);
  const seen = new Map();
  for (const b of rows) {
    const qid = b.item.value.split("/").pop();
    if (seen.has(qid)) continue;
    const [lon, lat] = b.coord.value
      .replace(/^Point\(|\)$/g, "")
      .split(" ")
      .map(Number);
    seen.set(qid, {
      qid,
      name: b.itemLabel.value,
      m: Number(b.elev.value),
      links: Number(b.sl.value),
      lat,
      lon,
    });
  }
  const out = [];
  for (const p of seen.values()) {
    const away = kmBetween(eye, p);
    if (away < 0.8 || /^Q\d+$/.test(p.name)) continue;
    // Its top on the tiles: the highest ground within 350 m of its pin.
    const ring = [p];
    for (const r of [0.12, 0.24, 0.35])
      for (let b = 0; b < 360; b += 30) ring.push(dest(p.lat, p.lon, b, r));
    const hs = await heights(ring, Math.min(13, zoomAt(away) + 1));
    const top = Math.max(...hs);
    const at = ring[hs.indexOf(top)];
    // The tiles shave the top off a sharp peak, never add to one.
    if (top > p.m + 70 || top < p.m - 240) continue;
    const bearing = bearingTo(eye, at);
    const deg = angle(top, eyeH, away);
    const s = sky[Math.round(bearing * 2) % 720];
    // On the skyline there, or as good as.
    if (deg < s.deg - 0.35 || s.km > away * 1.25 || s.km < away * 0.8) continue;
    out.push({ ...p, top, km: away, bearing, deg });
  }
  return out;
}

/** A conifer, a round-topped tree or a building, its base on (x, y), into the picture. */
function stand(put, kind, x, y, tall, haze, seed) {
  const r = (a, b) => noise(seed * 7 + a, seed * 13 + b);
  if (kind === "house") {
    // Two pale walls under a pitched roof.
    const half = Math.max(1, Math.round(tall * (0.5 + r(1, 2) * 0.35)));
    const wall = Math.max(1, Math.round(tall * 0.5));
    for (let dy = 0; dy < tall; dy++) {
      const w =
        dy < wall
          ? half
          : Math.round(
              (half + 1) * (1 - (dy - wall) / Math.max(1, tall - wall)),
            );
      for (let dx = -w; dx <= w; dx++)
        put(
          x + dx,
          y - dy,
          "built",
          dy >= wall ? (dx < 0 ? 1 : 0) : dx < half * 0.2 ? 3 : 2,
          haze,
        );
    }
    if (tall > 8)
      put(x - Math.round(half / 2), y - Math.round(wall / 2), "built", 0, haze);
    return;
  }
  if (kind === "block") {
    const half = Math.max(1, Math.round(tall * (0.22 + r(1, 2) * 0.6)));
    const face = r(3, 4) > 0.5 ? 3 : 2;
    for (let dy = 0; dy < tall; dy++)
      for (let dx = -half; dx <= half; dx++) {
        const lit = dx < half * 0.3;
        const win =
          tall > 6 && dy % 3 === 1 && dy < tall - 2 && (dx + half) % 3 !== 0;
        put(
          x + dx,
          y - dy,
          "built",
          dy === tall - 1 ? 3 : win ? (lit ? 1 : 0) : lit ? face : 1,
          haze,
        );
      }
    return;
  }
  if (kind === "mesquite") {
    // Low and wider than it's tall, with sky showing through the crown and a
    // few stems under it.
    const half = Math.max(2, Math.round(tall * 0.72));
    const from = Math.max(1, Math.round(tall * 0.34));
    for (let dy = 0; dy < from; dy++)
      for (const side of [-0.3, 0.1])
        put(x + Math.round(side * dy + side * 2), y - dy, kind, 0, haze);
    for (let dy = from; dy <= tall; dy++) {
      const k = (dy - from) / Math.max(1, tall - from);
      const w = Math.round(half * Math.sqrt(Math.max(0.08, 1 - k ** 2)));
      for (let dx = -w; dx <= w; dx++) {
        const n = noise(x + dx * 3, y - dy * 5);
        if (n < 0.16 && Math.abs(dx) > w * 0.35) continue;
        const l = Math.round(
          1.7 - (dx / (w + 0.5)) * 0.9 + (k - 0.5) * 1.5 + (n - 0.5) * 1.3,
        );
        put(x + dx, y - dy, kind, Math.max(0, Math.min(3, l)), haze);
      }
    }
    return;
  }
  const cone = kind === "tree";
  for (let dy = 0; dy <= tall; dy++) {
    const k = dy / tall;
    const half = cone
      ? Math.round(tall * 0.24 * (1 - k) * (dy % 3 === 0 ? 0.7 : 1.1))
      : k < 0.22
        ? 0
        : Math.round(
            tall * 0.42 * Math.sqrt(Math.max(0, 1 - ((k - 0.6) / 0.42) ** 2)),
          );
    for (let dx = -half; dx <= half; dx++) {
      const u = dx / (half + 0.5);
      const n = noise(x + dx, y - dy);
      const l = cone
        ? u < -0.35
          ? 3
          : u < 0.2
            ? 2
            : u < 0.6
              ? 1
              : 0
        : Math.max(
            0,
            Math.min(
              3,
              Math.round(1.6 - u * 1 + (k - 0.5) * 1.8 + (n - 0.5) * 1.2),
            ),
          );
      put(x + dx, y - dy, kind, k < 0.12 && !cone ? 0 : l, haze);
    }
  }
}

/**
 * Draw what's seen from `eye` looking along `bearing`. `span` degrees across
 * `W` pixels, the horizon on row `horizon`, `tall` stretches heights. `near`
 * and `far` (km) draw only the land between them, for a scene in layers.
 * Snow steeper than `crag` is bare rock, and `band` ([metres, metres, kind])
 * is a belt of other rock across it, like Everest's Yellow Band. `relief`
 * above 1 shades gentle ground as if it were steeper. `despike` takes out the
 * towers a bad patch of the terrain tiles leaves, like the one in Lake Atitlán.
 * Returns the picture (a byte a pixel: kind * 32 + light * 8 + haze, kind 0
 * is sky) and `kinds`, the palettes kinds 1 to 7 stand for.
 */
export async function realView({
  eye,
  ground,
  bearing,
  W,
  H,
  span,
  horizon,
  tall = 1,
  lift = 25,
  trees,
  bare,
  grass,
  snowline = Infinity,
  near = 0.035,
  far = 120,
  stands = true,
  crag = Infinity,
  band,
  relief = 1,
  despike = false,
}) {
  const eyeH = ground + lift;
  const basin = inBasin(eye);
  const perDeg = W / span;
  const steps = [];
  for (let d = near; d < far; d *= 1.0105) steps.push(d);
  const tone = await tones(eye, ground, 14);
  if (trees) tone.tree = trees;
  if (bare) tone.bare = bare;
  if (grass) tone.grass = grass;
  const M = 6; // columns past each edge, for slopes
  const cols = W + M * 2;
  const grid = steps.map(() => new Float32Array(cols));
  const cover = steps.map(() => new Uint8Array(cols));
  for (const z of [14, 13, 12, 11, 10]) {
    const js = steps.map((d, j) => j).filter((j) => zoomAt(steps[j]) === z);
    if (!js.length) continue;
    const pts = [];
    for (const j of js)
      for (let c = 0; c < cols; c++)
        pts.push(
          dest(
            eye.lat,
            eye.lon,
            bearing + (c - M + 0.5) / perDeg - span / 2,
            steps[j],
          ),
        );
    const hs = await heights(pts, z);
    // A few metres of wander, so 10 m squares don't show as squares up close.
    const wander = pts.map((p, i) => ({
      lat: p.lat + (noise(i, 1) - 0.5) * 1.6e-4,
      lon: p.lon + (noise(i, 2) - 0.5) * 1.6e-4,
    }));
    const cs = await landCover(
      wander,
      Math.max(10, (steps[js[0]] * 1000 * Math.PI) / 180 / perDeg),
    );
    for (let i = 0; i < pts.length; i++) {
      grid[js[Math.floor(i / cols)]][i % cols] = hs[i];
      cover[js[Math.floor(i / cols)]][i % cols] = cs[i];
    }
  }
  if (despike)
    // No real ground drops away steeper than 70 degrees on every side.
    for (const reach of [3, 7, 12])
      for (let j = 0; j < steps.length; j++) {
        const [a, b] = [grid[j - 2] ?? grid[j], grid[j + 2] ?? grid[j]];
        const run = steps[j] * 1000 * ((reach * Math.PI) / 180 / perDeg);
        for (let c = 0; c < cols; c++) {
          const l = grid[j][Math.max(0, c - reach)];
          const r = grid[j][Math.min(cols - 1, c + reach)];
          const over = Math.max(l, r, reach > 3 ? l : Math.min(a[c], b[c]));
          if (grid[j][c] - over > run * 2.7 + 45)
            grid[j][c] = Math.max(0, (l + r) / 2);
        }
      }
  const px = new Uint8Array(W * H);
  const names = [];
  const code = (k) => {
    let i = names.indexOf(k);
    if (i < 0) i = names.push(k) - 1;
    return i;
  };
  const kindBuf = new Int8Array(W * H).fill(-1);
  const put = (x, y, kind, light, haze) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    kindBuf[y * W + x] = code(kind);
    px[y * W + x] = light * 8 + haze;
  };
  const rowOf = (z, km) => horizon - angle(z, eyeH, km) * perDeg * tall;
  // Back to front, so what's near covers what's behind it.
  for (let j = steps.length - 1; j >= 0; j--) {
    const d = steps[j];
    const j2 = Math.min(steps.length - 1, j + 1);
    const reach = Math.max(
      1,
      Math.min(M, Math.ceil(22 / ((d * 1000 * Math.PI) / 180 / perDeg))),
    );
    const across = ((d * 1000 * Math.PI) / 180 / perDeg) * reach * 2;
    // Slopes toward the viewer over at least 40 m, or the tiles' steps show.
    let j3 = j2;
    while (j3 < steps.length - 1 && steps[j3] - d < 0.04) j3++;
    const haze = Math.min(7, Math.floor(7.6 * (1 - Math.exp(-d / 30))));
    for (let x = 0; x < W; x++) {
      const c = x + M;
      const cls = cover[j][c];
      const raw = grid[j][c];
      // The land cover takes some shaded ice and cliff for water; water's flat.
      const lean = Math.hypot(
        (grid[j][c + reach] - grid[j][c - reach]) / across,
        (grid[j3][c] - raw) / ((steps[j3] - d) * 1000 || 1),
      );
      const water =
        (cls === 80 && lean < 0.14) ||
        (cls === 0 && raw <= 1) ||
        // Surf and cloud shadow the land cover takes for sand. Death Valley's
        // floor is bare and below sea level, and dry.
        (cls === 60 && raw <= 0.5 && !basin);
      const z = water && raw < 1 && cls !== 80 ? 0 : raw;
      const top = rowOf(z, d);
      const next = j ? rowOf(grid[j - 1][c], steps[j - 1]) : H;
      if (top >= H || top >= next + 1) continue;
      const dx = (grid[j][c + reach] - grid[j][c - reach]) / across;
      const dz = (grid[j3][c] - raw) / ((steps[j3] - d) * 1000 || 1);
      const steep = Math.hypot(dx, dz);
      const [rx, rz] = [dx * relief, dz * relief];
      const lit = (rx * 0.62 + rz * 0.35 + 0.7) / Math.hypot(rx, rz, 1);
      const lightHere = lit > 0.92 ? 3 : lit > 0.64 ? 2 : lit > 0.34 ? 1 : 0;
      const kind = water
        ? "sea"
        : cls === 10 || cls === 95
          ? tone.tree
          : cls === 20
            ? tone.grass === "dry"
              ? "sage"
              : "scrub"
            : cls === 30 || cls === 100
              ? tone.grass
              : cls === 40 || cls === 90
                ? tone.grass === "dry"
                  ? "pasture"
                  : tone.grass
                : cls === 50
                  ? tone.city || patch(x / 14 + 9, j / 6) > 0.12
                    ? "built"
                    : tone.grass
                  : cls === 70
                    ? "snow"
                    : cls === 80 && raw > 2500
                      ? "snow"
                      : tone.bare;
      const y0 = Math.max(0, Math.round(top));
      const y1 = Math.min(H, Math.max(y0 + 1, Math.round(next) + 1));
      for (let y = y0; y < y1; y++) {
        const n = noise(x, y);
        let k = kind;
        let light = lightHere;
        // Under a layer's nearest ground there's nothing to draw, so it
        // carries on as what's beside it, never as a smear down the picture.
        if (!j && near > 0.3 && y > y0 + 3) {
          const from =
            c +
            (patch(x / 26, y / 15) + patch(x / 8, y / 6 + 40) * 0.5) *
              (y - y0) *
              1.6;
          const at = Math.max(0, Math.min(W - 1, Math.round(from) - M));
          const side =
            kindBuf[Math.max(0, y0 - 1 - Math.floor(n * 3)) * W + at];
          if (side >= 0 && names[side] !== "sea" && names[side] !== "built") {
            k = names[side];
            light = Math.max(
              0,
              Math.min(3, Math.round(1.6 + patch(x / 17, y / 12) * 3.4)),
            );
          }
        }
        // A winter view: snow over everything but water and most of the trees.
        if (z > snowline + patch(x / 9, y / 4) * 260 && k !== "sea")
          if (k !== tone.tree || patch(x / 4 + 9, y / 2.4) + n * 0.2 > 0.14)
            k = "snow";
        if (
          steep >
            (k === tone.tree ? 0.84 : 1) + patch(x / 5 + 40, y / 5) * 0.5 &&
          k !== "snow" &&
          k !== "sea"
        )
          k = tone.bare === "salt" ? "rock" : tone.bare;
        if (
          k === "snow" &&
          steep + (light < 2 ? 0.12 : 0) >
            crag + patch(x / 3.2, y / 6) * 0.5 + patch(x / 11, y / 5) * 0.35
        ) {
          const at = z + patch(x / 30, 5) * 130;
          k = band && at > band[0] && at < band[1] ? band[2] : tone.bare;
        }
        let l = light;
        if (k === "sea") l = n > 0.88 ? 3 : n < 0.1 ? 1 : 2;
        else if (k === "built")
          l =
            d > 6
              ? n > 0.62
                ? 2
                : n < 0.3
                  ? 0
                  : 1
              : patch(x / 11, y / 2.6) > 0.16
                ? 2
                : 1;
        else {
          const lump = patch(x / 9, y / 3.2);
          if (d < 2.5 && lump > 0.24 && l < 3) l++;
          else if (d < 2.5 && lump < -0.24 && l > 0) l--;
          if (n > 0.96 && l < 3) l++;
          else if (n < 0.04 && l > 0) l--;
        }
        put(x, y, k, l, haze);
      }
      // Nothing stands on a cliff.
      if (!stands || water || steep > 0.8) continue;
      const metre = (d * 1000 * Math.PI) / 180 / perDeg; // of ground a column is across
      const deep = (steps[Math.min(steps.length - 1, j + 1)] - d) * 1000;
      const roll = noise(x * 31 + 7, j * 17 + 3);
      const m2px = (perDeg * tall * 180) / Math.PI / (d * 1000);
      // Up close they stay under the horizon, so they never hide the view.
      const room = Math.max(5, (y0 - horizon) * 0.85 + 6);
      if (
        kind === tone.tree &&
        d > 0.09 &&
        d < 6 &&
        roll < (metre * deep) / (SPACING[tone.tree] ?? 170)
      ) {
        const [low, more] = HEIGHTS[tone.tree] ?? [8, 10];
        const m = low + noise(x, j + 90) * more;
        const th = Math.round(Math.min(m * m2px, 34, room));
        if (th >= 3) stand(put, kind, x, y0 + 1, th, haze, x * 1000 + j);
      } else if (
        cls === 50 &&
        d > 0.1 &&
        d < 9 &&
        roll < (metre * deep) / (tone.city ? 700 : 480)
      ) {
        const m = tone.city
          ? 7 + noise(x, j + 90) ** 3 * 34
          : 5 + noise(x, j + 90) * 4;
        const th = Math.round(Math.min(m * m2px, 26, room));
        if (th >= 2)
          stand(
            put,
            tone.city ? "block" : "house",
            x,
            y0 + 1,
            th,
            haze,
            x * 1000 + j,
          );
      }
    }
  }
  // Seven kinds at most: any more fold into the likest one there.
  const counts = names.map((_, i) =>
    kindBuf.reduce((s, v) => s + (v === i), 0),
  );
  const order = names
    .map((_, i) => i)
    .filter((i) => counts[i])
    .sort((a, b) => counts[b] - counts[a]);
  const keep = order.slice(0, 7);
  const like = {
    scrub: tone.grass,
    sage: "dry",
    pasture: tone.grass,
    built: tone.bare,
  };
  const to = names.map((k, i) => {
    let at = keep.indexOf(i);
    if (at < 0) at = keep.indexOf(names.indexOf(like[k]));
    return at < 0 ? 0 : at;
  });
  for (let i = 0; i < px.length; i++)
    if (kindBuf[i] >= 0) px[i] += (to[kindBuf[i]] + 1) * 32;
  return { px, kinds: keep.map((i) => names[i]), tone, rowOf, perDeg };
}
