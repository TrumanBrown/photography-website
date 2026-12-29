#!/usr/bin/env node
/**
 * Builds the globe On the spot is played on, from Natural Earth's public
 * domain map (naturalearthdata.com):
 *
 *   npm run build:on-the-spot-globe
 *
 * - src/lib/hobbies/globe-outlines.json: the coasts, the big lakes, the
 *   country borders and the state lines of the US, Canada and Australia, at
 *   1:50m, thinned until a line is within about a mile of where it was. An
 *   island a place in the game sits on is taken from the 1:10m map if the
 *   smaller one leaves it out.
 * - public/on-the-spot/v<n>/relief.webp: how high the land is, in grey. The page
 *   colors it in the five greens of the puzzles' own map.
 *
 * It downloads its sources into ~/.cache/puzzles/on-the-spot/ the first time.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { CACHE, milesBetween } from "./on-the-spot-lib.mjs";

const VERSION = 1;
const PLACES = "src/lib/hobbies/on-the-spot.json";
const OUT = "src/lib/hobbies/globe-outlines.json";
const RELIEF = `public/on-the-spot/v${VERSION}/relief.webp`;
/** Degrees: how far a thinned line may stray, and what a point is rounded to. */
const STRAY = 0.02;
const GRID = 100;
/** Lakes smaller than this, in square degrees or so, are left out. */
const LAKE = 0.16;
const STATES = new Set(["USA", "CAN", "AUS"]);
const RAD = Math.PI / 180;

async function natural(name) {
  const path = join(CACHE, `${name}.geojson`);
  if (!existsSync(path)) {
    const res = await fetch(
      `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${name}.geojson`,
    );
    if (!res.ok) throw new Error(`${res.status} ${name}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(path, "utf8")).features;
}

const ringsOf = (g) =>
  g.type === "MultiPolygon" ? g.coordinates : [g.coordinates];
const linesOf = (g) =>
  g.type === "MultiLineString" ? g.coordinates : [g.coordinates];

/** Douglas-Peucker, with a degree of longitude as wide as it is there. */
function thin(points, stray) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const c = Math.max(
      0.05,
      Math.cos(((points[a][1] + points[b][1]) / 2) * RAD),
    );
    const [ax, ay] = [points[a][0] * c, points[a][1]];
    const dx = points[b][0] * c - ax;
    const dy = points[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] * c - ax;
      const py = points[i][1] - ay;
      const d = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (d > far) [far, at] = [d, i];
    }
    if (far > stray) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** A closed ring, thinned in two halves so it never folds flat, without its last point. */
function thinRing(ring, stray) {
  let far = 0;
  let at = 0;
  ring.forEach((p, i) => {
    const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]);
    if (d > far) [far, at] = [d, i];
  });
  const round = [
    ...thin(ring.slice(0, at + 1), stray),
    ...thin(ring.slice(at), stray).slice(1),
  ].map(([x, y]) => [Math.round(x * GRID), Math.round(y * GRID)]);
  const out = round.filter(
    (p, i) => !i || p[0] !== round[i - 1][0] || p[1] !== round[i - 1][1],
  );
  const last = out.at(-1);
  if (out.length > 1 && last[0] === out[0][0] && last[1] === out[0][1])
    out.pop();
  return out;
}

const areaOf = (ring) => {
  let twice = 0;
  for (let i = 0; i + 1 < ring.length; i++)
    twice += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(twice / 2) * Math.cos(ring[0][1] * RAD);
};

/** Polyline-encoded, a line after another, each going on from the last one's end. */
function encode(lines) {
  let x = 0;
  let y = 0;
  const put = (v) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let s = "";
    while (n >= 0x20) {
      s += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    return s + String.fromCharCode(n + 63);
  };
  return lines
    .map((line) =>
      line
        .map(([px, py]) => {
          const s = put(px - x) + put(py - y);
          x = px;
          y = py;
          return s;
        })
        .join(""),
    )
    .join(" ");
}

/* -------------------------------------------------------------- outlines */

/** Every polygon, as its rings, with the ones too small to thin kept as they are. */
const polygons = (features) => features.flatMap((f) => ringsOf(f.geometry));
const thinned = (polys) =>
  polys
    .map((rings) => {
      const size = Math.sqrt(areaOf(rings[0]));
      const stray = Math.min(STRAY, size / 12);
      return rings.map((r) => thinRing(r, stray)).filter((r) => r.length > 2);
    })
    .filter((rings) => rings.length);

const land = polygons(await natural("ne_50m_land"));
if (existsSync(PLACES)) {
  const { places } = JSON.parse(readFileSync(PLACES, "utf8"));
  const near = (polys, at, mi) =>
    polys.filter((rings) => rings[0].some((p) => milesBetween(p, at) < mi));
  const big = [
    ...polygons(await natural("ne_10m_minor_islands")),
    ...polygons(await natural("ne_10m_land")),
  ].filter((rings) => areaOf(rings[0]) < 1);
  const inside = (ring, [x, y]) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
        odd = !odd;
    }
    return odd;
  };
  for (const [name, , lon, lat] of places) {
    const at = [lon, lat];
    // Natural Earth has a one-yard square there as a joke. It's open sea.
    if (name === "Null Island") continue;
    if (land.some((rings) => inside(rings[0], at)) || near(land, at, 8).length)
      continue;
    const more = near(big, at, 12);
    if (more.length) land.push(...more);
    console.log(
      `${name}: ${more.length ? `${more.length} islands from the 1:10m map` : "open sea"}`,
    );
  }
}
const lakes = polygons(await natural("ne_50m_lakes")).filter(
  (rings) => areaOf(rings[0]) > LAKE,
);
const drawn = (f) => !/disputed/i.test(f.properties.FEATURECLA ?? "");
const line = (f) =>
  linesOf(f.geometry).map((l) =>
    thin(l, STRAY).map(([x, y]) => [
      Math.round(x * GRID),
      Math.round(y * GRID),
    ]),
  );
const borders = (await natural("ne_50m_admin_0_boundary_lines_land"))
  .filter(drawn)
  .flatMap(line);
const states = (await natural("ne_50m_admin_1_states_provinces_lines"))
  .filter((f) => STATES.has(f.properties.ADM0_A3))
  .flatMap(line);

const count = (lines) => lines.reduce((n, l) => n + l.length, 0);
const landRings = thinned(land);
const lakeRings = thinned(lakes);
/** Rings of one polygon run together, and polygons are parted by a new line. */
const packed = (polys) => polys.map((rings) => encode(rings)).join("\n");
writeFileSync(
  OUT,
  `${JSON.stringify({
    source: "Natural Earth 1:50m, public domain",
    grid: GRID,
    land: packed(landRings),
    lakes: packed(lakeRings),
    borders: encode(borders),
    states: encode(states),
  })}\n`,
);
console.log(
  `land ${landRings.length} pieces, ${count(landRings.flat())} points; lakes ${lakeRings.length}, ${count(lakeRings.flat())}; borders ${count(borders)}; states ${count(states)}; ${(readFileSync(OUT).length / 1024).toFixed(0)} KB`,
);

/* ---------------------------------------------------------------- relief */

/** How high the land is, in grey, from the puzzle map's own tiles (public/day-list/relief). */
const [W, H, TILE] = [1350, 675, 256];
const tiles = [];
for (let x = 0; x * TILE < W; x++)
  for (let y = 0; y * TILE < H; y++) {
    const input = join("public/day-list/relief/v1/1", `${x}-${y}.webp`);
    if (existsSync(input)) tiles.push({ input, left: x * TILE, top: y * TILE });
  }
const whole = await sharp({
  create: { width: W, height: H, channels: 3, background: "#000" },
})
  .composite(tiles)
  .png()
  .toBuffer();
mkdirSync(dirname(RELIEF), { recursive: true });
await sharp(whole)
  .resize(1080, 540, { kernel: "lanczos3" })
  .greyscale()
  .webp({ quality: 62 })
  .toFile(RELIEF);
console.log(`${RELIEF} ${(readFileSync(RELIEF).length / 1024).toFixed(0)} KB`);
