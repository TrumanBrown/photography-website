/**
 * The land and the road for the Trollstigen drive (/trollstigen/).
 *
 *   node scripts/build-trollstigen.mjs
 *
 *   - Heights: Kartverket's national terrain model, 1 m a pixel (CC BY 4.0),
 *     from its open coverage service. Mountains further off come from the
 *     AWS Terrain Tiles, as on the hiking page.
 *   - The road: OpenStreetMap's line for road 63 (ODbL), its bends' names and
 *     its bridges, smoothed to a curve a car can follow, at the height the
 *     survey gives. How wide the flat shelf is at each spot is measured from
 *     the survey too: that's where a car can pull over.
 *   - What grows where: ESA WorldCover 2021, 10 m a pixel.
 *
 * Writes public/trollstigen/v<n>/ (near.webp and far.webp: heights and ground)
 * and src/lib/trollstigen/road.json. Downloads cache in ~/.cache/trollstigen.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { UA, heights, sleep } from "./how-high-lib.mjs";
import { landCover } from "./real-view.mjs";

const VERSION = 1;
const OUT = `public/trollstigen/v${VERSION}`;
const CACHE = join(homedir(), ".cache/trollstigen");
mkdirSync(OUT, { recursive: true });
mkdirSync(CACHE, { recursive: true });
mkdirSync("src/lib/trollstigen", { recursive: true });

/** The surveyed box, UTM 33 (EUREF89) metres, and the mesh's step. */
const BOX = { e: 121560, n: 6945840, w: 1680, h: 2040 };
const STEP = 5;
/** Where the drive starts and ends, by the road. */
const START = [62.46705, 7.67395];
const END = [62.4543, 7.6644];
/** The mountains round it: a square this wide, metres, at this step. */
const FAR = { size: 14000, step: 100 };

/* ------------------------------------------------------------- the map */

const A = 6378137;
const F = 1 / 298.257222101;
const K = (() => {
  const n = F / (2 - F);
  return {
    n,
    a: (A / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64),
    al: [
      n / 2 - (2 / 3) * n ** 2 + (5 / 16) * n ** 3,
      (13 / 48) * n ** 2 - (3 / 5) * n ** 3,
      (61 / 240) * n ** 3,
    ],
    be: [
      n / 2 - (2 / 3) * n ** 2 + (37 / 96) * n ** 3,
      n ** 2 / 48 + n ** 3 / 15,
      (17 / 480) * n ** 3,
    ],
    de: [
      2 * n - (2 / 3) * n ** 2 - 2 * n ** 3,
      (7 / 3) * n ** 2 - (8 / 5) * n ** 3,
      (56 / 15) * n ** 3,
    ],
  };
})();
const LON0 = (15 * Math.PI) / 180;
function toUtm(lat, lon) {
  const p = (lat * Math.PI) / 180;
  const l = (lon * Math.PI) / 180 - LON0;
  const e = (2 * Math.sqrt(K.n)) / (1 + K.n);
  const t = Math.sinh(
    Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)),
  );
  const x = Math.atan2(t, Math.cos(l));
  const y = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let E = y;
  let N = x;
  K.al.forEach((a, j) => {
    const k = 2 * (j + 1);
    E += a * Math.cos(k * x) * Math.sinh(k * y);
    N += a * Math.sin(k * x) * Math.cosh(k * y);
  });
  return [500000 + 0.9996 * K.a * E, 0.9996 * K.a * N];
}
function toLatLon(E, N) {
  const x0 = N / (0.9996 * K.a);
  const y0 = (E - 500000) / (0.9996 * K.a);
  let x = x0;
  let y = y0;
  K.be.forEach((b, j) => {
    const k = 2 * (j + 1);
    x -= b * Math.sin(k * x0) * Math.cosh(k * y0);
    y -= b * Math.cos(k * x0) * Math.sinh(k * y0);
  });
  const c = Math.asin(Math.sin(x) / Math.cosh(y));
  let p = c;
  K.de.forEach((d, j) => (p += d * Math.sin(2 * (j + 1) * c)));
  return {
    lat: (p * 180) / Math.PI,
    lon: ((LON0 + Math.atan2(Math.sinh(y), Math.cos(x))) * 180) / Math.PI,
  };
}

async function get(url, name, body) {
  const file = join(CACHE, name);
  if (existsSync(file)) return readFileSync(file);
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(Array.isArray(url) ? url[i % url.length] : url, {
        ...(body ? { method: "POST", body } : {}),
        headers: {
          "User-Agent": UA,
          ...(body
            ? { "Content-Type": "application/x-www-form-urlencoded" }
            : {}),
        },
        signal: AbortSignal.timeout(120_000),
      });
      const b = Buffer.from(await res.arrayBuffer());
      if (!res.ok || b.subarray(0, 5).toString() === "<?xml")
        throw new Error(`${res.status} ${b.subarray(0, 300)}`);
      writeFileSync(file, b);
      return b;
    } catch (e) {
      console.warn(`  ${name}: ${e.message}`);
      await sleep(4000 * (i + 1));
    }
  }
  throw new Error(name);
}

/** The survey, 1 m a pixel, rows from the north. */
const survey = new Float32Array(BOX.w * BOX.h);
const T = 680;
for (let y = 0; y < BOX.h; y += T)
  for (let x = 0; x < BOX.w; x += T) {
    const w = Math.min(T, BOX.w - x);
    const h = Math.min(T, BOX.h - y);
    const e = BOX.e + x;
    const n = BOX.n + BOX.h - y - h;
    const tif = await get(
      `https://wcs.geonorge.no/skwms1/wcs.hoyde-dtm-nhm-25833?service=WCS&version=1.0.0&request=GetCoverage&coverage=nhm_dtm_topo_25833&crs=EPSG:25833&bbox=${e},${n},${e + w},${n + h}&width=${w}&height=${h}&format=GeoTIFF`,
      `dtm-${x}-${y}.tif`,
    );
    const { data, info } = await sharp(tif, { unlimited: true })
      .raw({ depth: "float" })
      .toBuffer({ resolveWithObject: true });
    const v = new Float32Array(
      data.buffer,
      data.byteOffset,
      data.byteLength / 4,
    );
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++)
        survey[(y + r) * BOX.w + x + c] =
          v[(r * info.width + c) * info.channels];
  }
/** Height at a point in the box: metres east and north of its corner. */
const at = (x, y) => {
  const fx = Math.max(0, Math.min(BOX.w - 1.001, x - 0.5));
  const fy = Math.max(0, Math.min(BOX.h - 1.001, BOX.h - y - 0.5));
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const u = fx - i;
  const v = fy - j;
  const g = (a, b) => survey[b * BOX.w + a];
  return (
    (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) +
    (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
  );
};
console.log(
  "survey",
  Math.min(...survey.filter((_, i) => i % 97 === 0)).toFixed(0),
  "to",
  Math.max(...survey.filter((_, i) => i % 97 === 0)).toFixed(0),
  "m",
);

/* ------------------------------------------------------------ the road */

const osm = JSON.parse(
  await get(
    [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
    ],
    "osm.json",
    "data=" +
      encodeURIComponent(
        '[out:json][timeout:90];(way["highway"="primary"]["ref"="63"](62.445,7.645,62.485,7.72);node["name"~"sving",i](62.445,7.645,62.485,7.72);node["waterway"="waterfall"](62.445,7.645,62.485,7.72);way["waterway"~"river|stream"](62.445,7.645,62.485,7.72););out body geom;',
      ),
  ),
).elements;
const local = (lat, lon) => {
  const [e, n] = toUtm(lat, lon);
  return [e - BOX.e, n - BOX.n];
};
// Join the ways end to end by their shared nodes, uphill.
const ways = osm.filter((e) => e.tags?.ref === "63");
const nodes = new Map();
const next = new Map();
for (const w of ways)
  w.nodes.forEach((n, i) => {
    nodes.set(n, {
      ...w.geometry[i],
      bridge: w.tags.bridge ? w.tags.name : undefined,
    });
    if (i)
      for (const [a, b] of [
        [w.nodes[i - 1], n],
        [n, w.nodes[i - 1]],
      ])
        next.set(a, [...(next.get(a) ?? []), b]);
  });
const near = ([lat, lon]) =>
  [...nodes].sort(
    (a, b) =>
      Math.hypot(a[1].lat - lat, (a[1].lon - lon) * 0.46) -
      Math.hypot(b[1].lat - lat, (b[1].lon - lon) * 0.46),
  )[0][0];
const [from, to] = [near(START), near(END)];
const back = new Map([[from, null]]);
for (const q = [from]; q.length;) {
  const n = q.shift();
  for (const m of next.get(n) ?? [])
    if (!back.has(m)) {
      back.set(m, n);
      q.push(m);
    }
}
const chain = [];
for (let n = to; n; n = back.get(n)) chain.unshift(n);
let line = chain.map((n) => local(nodes.get(n).lat, nodes.get(n).lon));
const resample = (pts, step) => {
  const d = [0];
  for (let i = 1; i < pts.length; i++)
    d.push(
      d[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  const L = d.at(-1);
  const n = Math.round(L / step);
  const out = [];
  let j = 0;
  for (let i = 0; i <= n; i++) {
    const s = (L * i) / n;
    while (j < pts.length - 2 && d[j + 1] < s) j++;
    const t = (s - d[j]) / Math.max(1e-6, d[j + 1] - d[j]);
    out.push([
      pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t,
      pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t,
    ]);
  }
  return out;
};
const soften = (v, r) =>
  v.map((_, i) => {
    const k = Math.min(r, i, v.length - 1 - i);
    let w = 0;
    const s = v[0].map ? v[0].map(() => 0) : [0];
    for (let q = -k; q <= k; q++) {
      const g = k + 1 - Math.abs(q);
      w += g;
      (v[i + q].map ? v[i + q] : [v[i + q]]).forEach((x, c) => (s[c] += x * g));
    }
    return v[0].map ? s.map((x) => x / w) : s[0] / w;
  });
const DS = 2;
line = resample(soften(resample(line, 1), 4), DS);
// Pull the line onto the middle of the flat shelf the survey shows.
for (let pass = 0; pass < 2; pass++) {
  const shift = line.map((p, i) => {
    const a = line[Math.max(0, i - 2)];
    const b = line[Math.min(line.length - 1, i + 2)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (b[1] - a[1]) / l;
    const ny = -(b[0] - a[0]) / l;
    let best = [Infinity, 0];
    for (let o = -4; o <= 4; o += 0.5) {
      let r = 0;
      const c = at(p[0] + nx * o, p[1] + ny * o);
      for (let k = -2.5; k <= 2.5; k += 0.5)
        r += Math.abs(at(p[0] + nx * (o + k), p[1] + ny * (o + k)) - c);
      r += Math.abs(o) * 0.12;
      if (r < best[0]) best = [r, o];
    }
    return best[1];
  });
  const s = soften(shift, 7);
  line = line.map((p, i) => {
    const a = line[Math.max(0, i - 2)];
    const b = line[Math.min(line.length - 1, i + 2)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [
      p[0] + ((b[1] - a[1]) / l) * s[i],
      p[1] - ((b[0] - a[0]) / l) * s[i],
    ];
  });
  line = resample(soften(line, 3), DS);
}
const N = line.length;
const dir = line.map((_, i) => {
  const a = line[Math.max(0, i - 1)];
  const b = line[Math.min(N - 1, i + 1)];
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
});
let z = line.map(([x, y]) => at(x, y));
// Bridges: the survey is of the ground, so the deck is a line across the gap.
const bridges = [];
for (const w of ways.filter((v) => v.tags.bridge)) {
  const ends = [w.geometry[0], w.geometry.at(-1)]
    .map((g) => {
      const [x, y] = local(g.lat, g.lon);
      return line.reduce(
        (b, p, i) =>
          Math.hypot(p[0] - x, p[1] - y) <
          Math.hypot(line[b][0] - x, line[b][1] - y)
            ? i
            : b,
        0,
      );
    })
    .sort((a, b) => a - b);
  if (ends[1] - ends[0] < 1 || ends[0] < 3 || ends[1] > N - 4) continue;
  const [a, b] = [ends[0] - 2, ends[1] + 2];
  for (let i = a; i <= b; i++)
    z[i] = z[a] + ((z[b] - z[a]) * (i - a)) / (b - a);
  bridges.push({
    from: a,
    to: b,
    name: w.tags.name === "Isterdalsvegen" ? undefined : w.tags.name,
  });
}
z = soften(z, 6);
// How far the shelf stays level each side, metres: room to pull over.
const room = line.map(([x, y], i) => {
  const nx = Math.sin(dir[i]);
  const ny = -Math.cos(dir[i]);
  return [1, -1].map((side) => {
    let o = 1;
    while (
      o < 9 &&
      Math.abs(at(x + nx * side * o, y + ny * side * o) - z[i]) <
        0.22 + o * 0.075
    )
      o += 0.25;
    return o;
  });
});
const wide = [0, 1].map((k) =>
  soften(
    room.map((r) => r[k]),
    3,
  ),
);

// The bends: turns of more than 110 degrees, and the names the map has.
const turn = (a, b) => ((((b - a) * 180) / Math.PI + 540) % 360) - 180;
const bends = [];
for (let i = 0; i < N - 45; i++) {
  let s = 0;
  for (let k = 0; k < 42; k++) s += turn(dir[i + k], dir[i + k + 1]);
  if (Math.abs(s) > 110) bends.push([i + 21, Math.abs(s), Math.sign(s)]);
}
const hairpins = [];
for (const b of bends) {
  const h = hairpins.at(-1);
  if (h && b[0] - h.all.at(-1) < 14 && h.side === b[2]) {
    h.all.push(b[0]);
    if (b[1] > h.best[1]) h.best = b;
  } else hairpins.push({ all: [b[0]], best: b, side: b[2] });
}
const named = osm.filter(
  (e) => e.type === "node" && /sving/i.test(e.tags?.name ?? ""),
);
const out = hairpins.map((h) => {
  const i = h.all[h.all.length >> 1];
  const [x, y] = line[i];
  const n = named
    .map((e) => ({
      e,
      d: Math.hypot(...local(e.lat, e.lon).map((v, k) => v - [x, y][k])),
    }))
    .sort((a, b) => a.d - b.d)[0];
  return { i, name: n && n.d < 60 ? n.e.tags.name : undefined, side: h.side };
});
console.log(
  `road ${(((N - 1) * DS) / 1000).toFixed(2)} km, ${z[0].toFixed(0)} to ${z.at(-1).toFixed(0)} m, steepest ${Math.max(...z.slice(5).map((v, i) => ((v - z[i]) / (5 * DS)) * 100)).toFixed(0)}%`,
);
console.log(
  `${out.length} bends:`,
  out.map((b) => `${b.i * DS}m ${b.name ?? "?"}`).join(", "),
);
console.log(
  "bridges",
  bridges.map((b) => `${b.from * DS} ${b.name ?? ""}`).join(", "),
);
const spots = [];
for (let i = 10; i < N - 10; i++) {
  const w = Math.max(wide[0][i], wide[1][i]);
  const l = spots.at(-1);
  if (w < 5.2) continue;
  if (l && i - l.b <= 3) {
    l.b = i;
    l.w = Math.max(l.w, w);
  } else spots.push({ a: i, b: i, w });
}
console.log(
  "wide spots",
  spots
    .filter((s) => s.b - s.a > 5)
    .map((s) => `${s.a * DS}-${s.b * DS} ${s.w.toFixed(1)}`)
    .join(", "),
);
const tight = Math.min(
  ...dir
    .slice(8)
    .map(
      (d, i) =>
        (8 * DS) / Math.max(1e-3, Math.abs((turn(dir[i], d) * Math.PI) / 180)),
    ),
);
console.log("tightest radius", tight.toFixed(1), "m");

/* ------------------------------------------------------------ the land */

const GW = BOX.w / STEP + 1;
const GH = BOX.h / STEP + 1;
const pts = [];
for (let j = 0; j < GH; j++)
  for (let i = 0; i < GW; i++)
    pts.push(toLatLon(BOX.e + i * STEP, BOX.n + BOX.h - j * STEP));
const cover = await landCover(pts, 10);
const near16 = Buffer.alloc(GW * GH * 3);
for (let j = 0; j < GH; j++)
  for (let i = 0; i < GW; i++) {
    const h = Math.round(at(i * STEP, BOX.h - j * STEP) * 20);
    const o = (j * GW + i) * 3;
    near16[o] = h >> 8;
    near16[o + 1] = h & 255;
    near16[o + 2] = cover[j * GW + i];
  }
const save = async (buf, w, h, name) => {
  const b = await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .webp({ lossless: true, quality: 100, effort: 6 })
    .toBuffer();
  writeFileSync(join(OUT, name), b);
  console.log(name, w, h, (b.length / 1024).toFixed(0), "KB");
};
await save(near16, GW, GH, "near.webp");

// The rock's own relief at 2 m, finer than the mesh: which way each patch
// faces, and how sunk it is against what's round it.
const RW = BOX.w / 2;
const RH = BOX.h / 2;
const relief = Buffer.alloc(RW * RH * 3);
for (let j = 0; j < RH; j++)
  for (let i = 0; i < RW; i++) {
    const [x, y] = [(i + 0.5) * 2, BOX.h - (j + 0.5) * 2];
    const gx = (at(x + 1.5, y) - at(x - 1.5, y)) / 3;
    const gy = (at(x, y + 1.5) - at(x, y - 1.5)) / 3;
    const l = Math.hypot(gx, gy, 1);
    let round = 0;
    for (let k = 0; k < 8; k++)
      round +=
        at(
          x + Math.cos((k * Math.PI) / 4) * 7,
          y + Math.sin((k * Math.PI) / 4) * 7,
        ) / 8;
    const o = (j * RW + i) * 3;
    relief[o] = Math.round((-gx / l) * 127.5 + 127.5);
    relief[o + 1] = Math.round((-gy / l) * 127.5 + 127.5);
    relief[o + 2] = Math.max(
      0,
      Math.min(255, Math.round(150 + (at(x, y) - round) * 34)),
    );
  }
await sharp(relief, { raw: { width: RW, height: RH, channels: 3 } })
  .webp({ quality: 88, smartSubsample: true })
  .toFile(join(OUT, "relief.webp"));

// The ground close up: CC0 scans from Poly Haven, pulled to the colours in
// Truman's photo from the top (`to`), all in one strip of 512 px squares.
const SCANS = [
  ["asphalt_04", [98, 99, 102], 0.9, 0],
  ["gravel_ground_01", [134, 129, 119], 1, 0.35],
  ["rocky_terrain_02", [98, 106, 62], 1.1, 0.55],
  ["aerial_grass_rock", [110, 110, 72], 1, 0.55],
  ["aerial_rocks_02", [112, 113, 92], 1.05, 0.55],
  ["rock_face_04", [128, 127, 131], 1.05, 0.12],
  ["aerial_ground_rock", [116, 114, 109], 1.25, 0.15],
  ["rustic_stone_wall_02", [122, 118, 110], 1.1, 0.3],
];
const TS = 512;
const scans = [];
const bumps = [];
for (const [id, to, contrast, colour] of SCANS) {
  const files = JSON.parse(
    (
      await get(`https://api.polyhaven.com/files/${id}`, `ph-${id}.json`)
    ).toString(),
  );
  const pic = async (k) =>
    sharp(await get(files[k]["1k"].jpg.url, `ph-${id}-${k}.jpg`))
      .resize(TS, TS)
      .removeAlpha()
      .raw()
      .toBuffer();
  const d = await pic("Diffuse");
  const n = await pic("nor_gl");
  const mean = [0, 1, 2].map((c) => {
    let t = 0;
    for (let i = c; i < d.length; i += 3) t += d[i];
    return t / (d.length / 3);
  });
  const grey = (mean[0] + mean[1] + mean[2]) / 3;
  for (let i = 0; i < d.length; i += 3) {
    const l = (d[i] + d[i + 1] + d[i + 2]) / 3 - grey;
    for (let c = 0; c < 3; c++) {
      const own = d[i + c] - mean[c];
      d[i + c] = Math.max(
        0,
        Math.min(
          255,
          Math.round(to[c] + (l * (1 - colour) + own * colour) * contrast),
        ),
      );
    }
  }
  scans.push(d);
  bumps.push(n);
}
for (const [name, list, quality] of [
  ["ground.webp", scans, 80],
  ["bumps.webp", bumps, 82],
])
  await sharp(Buffer.concat(list), {
    raw: { width: TS, height: TS * list.length, channels: 3 },
  })
    .webp({ quality, smartSubsample: true })
    .toFile(join(OUT, name));
const FN = FAR.size / FAR.step + 1;
const fe = BOX.e + BOX.w / 2 - FAR.size / 2;
const fn = BOX.n + BOX.h / 2 + FAR.size / 2;
const fp = [];
for (let j = 0; j < FN; j++)
  for (let i = 0; i < FN; i++)
    fp.push(toLatLon(fe + i * FAR.step, fn - j * FAR.step));
const fh = await heights(fp, 12);
const fc = await landCover(fp, 80);
const far = Buffer.alloc(FN * FN * 3);
fh.forEach((h, i) => {
  const v = Math.max(0, Math.round(h * 20));
  far[i * 3] = v >> 8;
  far[i * 3 + 1] = v & 255;
  far[i * 3 + 2] = fc[i];
});
await save(far, FN, FN, "far.webp");

// The roadside: heights across the road at each step, straight from the
// survey, so walls and banks keep their shape. It stops where another leg of
// the road is nearer, or where a bend's inside would fold over itself.
const ACROSS = [2.8, 3.4, 4.3, 5.5, 7, 9, 12, 16];
const buckets = new Map();
const cell = (x, y) => `${Math.floor(x / 20)},${Math.floor(y / 20)}`;
line.forEach(([x, y], i) =>
  buckets.set(cell(x, y), [...(buckets.get(cell(x, y)) ?? []), i]),
);
const otherLeg = (x, y, i) => {
  let d = Infinity;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (const k of buckets.get(cell(x + a * 20, y + b * 20)) ?? [])
        if (Math.abs(k - i) > 14)
          d = Math.min(d, Math.hypot(line[k][0] - x, line[k][1] - y));
  return d;
};
const reach = [1, -1].map((side) =>
  soften(
    line.map(([x, y], i) => {
      const k =
        (turn(dir[Math.max(0, i - 3)], dir[Math.min(N - 1, i + 3)]) *
          (Math.PI / 180)) /
        (6 * DS);
      // Turning left is +, so the right side is outside then.
      const inside = side > 0 ? -k : k;
      const fold = inside > 0.004 ? 0.86 / inside : 16;
      let o = 2.8;
      while (
        o < Math.min(16, fold) &&
        otherLeg(
          x + Math.sin(dir[i]) * side * o,
          y - Math.cos(dir[i]) * side * o,
          i,
        ) >
          o + 0.6
      )
        o += 0.4;
      return Math.max(3, Math.min(16, fold, o));
    }),
    2,
  ),
);
const strip = Buffer.alloc(N * ACROSS.length * 2 * 3);
line.forEach(([x, y], i) => {
  [1, -1].forEach((side, k) =>
    ACROSS.forEach((want, c) => {
      const o = Math.min(want, reach[k][i]);
      const g = at(
        x + Math.sin(dir[i]) * side * o,
        y - Math.cos(dir[i]) * side * o,
      );
      // Level with the road at its edge, the ground's own height past it.
      const e = Math.max(0, Math.min(1, (o - 2.8) / 1.5));
      const onBridge = bridges.some((b) => i > b.from && i < b.to);
      const h = Math.round(
        (onBridge && c > 0 ? g : z[i] + (g - z[i]) * e) * 20,
      );
      const q = (i * 16 + (k ? 7 - c : 8 + c)) * 3;
      strip[q] = h >> 8;
      strip[q + 1] = h & 255;
    }),
  );
});
await save(strip, 16, N, "roadside.webp");

const falls = osm
  .filter((e) => e.tags?.waterway === "waterfall")
  .map((e) => ({ name: e.tags.name, at: local(e.lat, e.lon) }))
  .filter(
    (f) => f.at[0] > 0 && f.at[0] < BOX.w && f.at[1] > 0 && f.at[1] < BOX.h,
  );
const rivers = osm
  .filter((e) => /river|stream/.test(e.tags?.waterway ?? "") && e.geometry)
  .map((e) =>
    resample(
      e.geometry.map((g) => local(g.lat, g.lon)),
      6,
    ).filter(([x, y]) => x > 4 && x < BOX.w - 4 && y > 4 && y < BOX.h - 4),
  )
  .filter((r) => r.length > 8);
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
writeFileSync(
  "src/lib/trollstigen/road.json",
  JSON.stringify({
    v: VERSION,
    box: { w: BOX.w, h: BOX.h, step: STEP, cols: GW, rows: GH },
    far: {
      size: FAR.size,
      step: FAR.step,
      n: FN,
      x: fe - BOX.e,
      y: fn - BOX.n,
    },
    step: DS,
    x: line.map((p) => r2(p[0])),
    y: line.map((p) => r2(p[1])),
    z: z.map(r2),
    right: wide[0].map(r1),
    left: wide[1].map(r1),
    reach: { right: reach[0].map(r1), left: reach[1].map(r1) },
    across: ACROSS,
    bends: out,
    bridges,
    falls: falls.map((f) => ({
      ...(f.name ? { name: f.name } : {}),
      at: f.at.map(r1),
    })),
    // Where DSC05379 was taken from: solved by laying this road over the photo
    // and moving the camera until 25 points along the hairpins lined up (2.8 px
    // off at the median in 1,600, 17 at worst). Radians left of east, up and tilted. f is in widths
    // of the photo.
    lookout: {
      x: 971.1,
      y: 482.9,
      z: 683.7,
      yaw: 1.4938,
      pitch: -0.2229,
      roll: -0.0334,
      f: 0.6431,
      ratio: 1.5,
    },
    rivers: rivers.map((r) => r.map((p) => p.map(r1))),
  }) + "\n",
);
console.log(
  "road.json",
  (readFileSync("src/lib/trollstigen/road.json").length / 1024).toFixed(0),
  "KB",
);
