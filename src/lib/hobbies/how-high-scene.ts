/**
 * How high's two drawings, in whole pixels on the daily puzzles' frame:
 *
 * - The guessing mountain (`paintMountain`): a made-up massif you plant the
 *   flag on, built after the hiking trail studio's postcard (hiking-renderer.ts,
 *   which Truman approved after five rounds: "forest and alpine lake are MUCH
 *   better"). Two hazy ranges behind it for depth; a salt pan under sea level,
 *   an alluvial fan and dry foothills, a conifer forest up to the treeline, a
 *   tarn on an alpine meadow, rock bands with scree under them, snowfields on
 *   the shoulders and the summit pyramid, each face lit from the west (the
 *   flag's side) and shaded to the east, split by ridges running down from
 *   each summit. Its heights are real metres on the gauge: a pixel's height
 *   is read off the same scale as the ticks, so the flag stands where its
 *   number says.
 * - The real land through the spot (`paintLand`), drawn as a section in the
 *   pixel world map's relief colours (the same bands Narrow nature's map
 *   uses), lit from the west, with the sea where it's sea.
 *
 * Both are pure functions of the frame, the gauge and the theme, so the page
 * paints the mountain once per size and theme and copies it in every frame.
 */
import type { Frame } from "./day-list-pixel";
import { hexRgb, type RGB } from "./day-list-tints";

/** Heights `lo` to `hi` metres drawn from row `top` to row `bot`. */
export interface Gauge {
  top: number;
  bot: number;
  lo: number;
  hi: number;
}

export const yOf = (g: Gauge, h: number): number =>
  g.top + ((g.hi - h) / (g.hi - g.lo)) * (g.bot - g.top);
export const hOf = (g: Gauge, y: number): number =>
  g.hi - ((y - g.top) / (g.bot - g.top)) * (g.hi - g.lo);

/* ------------------------------------------------------------ colours */

const PAL = {
  day: {
    sky: ["#4a8ad6", "#5e99dd", "#74a9e3", "#8cb9e9", "#a5c9ef", "#bdd9f4"],
    sun: "#fff6d2",
    sunRing: "#ffe08a",
    cloud: "#f5f8fc",
    cloudLo: "#d3e3f4",
    star: "#ffffff",
    far: "#9cbbdf",
    farShade: "#83a5d0",
    farSnow: "#eaf1fb",
    farSnowShade: "#c8d8ee",
    mid: "#6e9c98",
    midShade: "#577f7e",
    midTree: "#4c7570",
    salt: "#f1e8c8",
    saltCrack: "#d8cda6",
    desert: "#d9bf87",
    desertShade: "#b99d68",
    sage: "#93a26c",
    grass: "#b9b05e",
    grassShade: "#958c47",
    oak: "#5b7a37",
    forest: "#2e6438",
    forestShade: "#214c2b",
    tree: "#22522c",
    treeLit: "#3f8040",
    treeDark: "#163a20",
    trunk: "#5a4030",
    meadow: "#a3c05a",
    meadowShade: "#7c9a46",
    flower: "#fff3a8",
    rock: "#a39b8d",
    rockMid: "#837d72",
    rockShade: "#5d6163",
    rockDeep: "#474b4f",
    seam: "#cfc3ad",
    scree: "#b1a999",
    screeDark: "#857f73",
    screeLight: "#d2cab9",
    snow: "#f7fafd",
    snowShade: "#c7d7ee",
    snowDeep: "#a7bddf",
    water: "#3f7fcf",
    waterLit: "#8fbbe9",
    waterDeep: "#2f68b5",
    ground: "#24402a",
    ink: "#122a5b",
  },
  night: {
    sky: ["#061029", "#081432", "#0b1a3e", "#0f214a", "#132856", "#183062"],
    sun: "#e9eff8",
    sunRing: "#8fa3c4",
    cloud: "#1a3062",
    cloudLo: "#132650",
    star: "#c3d1e6",
    far: "#1e3563",
    farShade: "#172b52",
    farSnow: "#5f78a6",
    farSnowShade: "#455f8c",
    mid: "#173a46",
    midShade: "#11303b",
    midTree: "#0f2b33",
    salt: "#4b5f86",
    saltCrack: "#3c4f75",
    desert: "#3e4a5e",
    desertShade: "#313b4d",
    sage: "#2d4440",
    grass: "#33453a",
    grassShade: "#283830",
    oak: "#183326",
    forest: "#10301f",
    forestShade: "#0b2417",
    tree: "#0d2a19",
    treeLit: "#1d4a2a",
    treeDark: "#071a10",
    trunk: "#2a2420",
    meadow: "#2f4a35",
    meadowShade: "#243b2b",
    flower: "#8fa3c4",
    rock: "#4c5566",
    rockMid: "#3b4354",
    rockShade: "#2a3142",
    rockDeep: "#1f2535",
    seam: "#6b7486",
    scree: "#495265",
    screeDark: "#353d4e",
    screeLight: "#5f6a80",
    snow: "#c9d6ea",
    snowShade: "#8798b8",
    snowDeep: "#6a7da2",
    water: "#163168",
    waterLit: "#2d4f8f",
    waterDeep: "#0f2550",
    ground: "#050c1f",
    ink: "#050c1f",
  },
};
type Pal = { [K in keyof (typeof PAL)["day"]]: K extends "sky" ? RGB[] : RGB };
const cache: Partial<Record<"day" | "night", Pal>> = {};
export function scenePalette(dark: boolean): Pal {
  const key = dark ? "night" : "day";
  if (!cache[key]) {
    const src = PAL[key];
    const out: Record<string, RGB | RGB[]> = {};
    for (const [k, v] of Object.entries(src))
      out[k] = Array.isArray(v) ? v.map(hexRgb) : hexRgb(v);
    cache[key] = out as Pal;
  }
  return cache[key]!;
}

/* -------------------------------------------------------------- noise */

/** A fixed value in [0, 1) per pixel, so texture never crawls. */
export function grain(x: number, y: number): number {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Smooth 1D value noise in [-1, 1]. */
function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = grain(i, seed) * 2 - 1;
  const b = grain(i + 1, seed) * 2 - 1;
  const t = f * f * (3 - 2 * f);
  return a + (b - a) * t;
}

function put(f: Frame, x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= f.W || y >= f.H) return;
  const i = (y * f.W + x) * 4;
  f.d[i] = c[0];
  f.d[i + 1] = c[1];
  f.d[i + 2] = c[2];
  f.d[i + 3] = 255;
}
function mixRgb(a: RGB, b: RGB, k: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

/* --------------------------------------------------- the guessing mountain */

/**
 * The massif's skyline, west to east, as (share of the stage, metres): a salt
 * pan under sea level, the fan, a foothill knoll, the forest, a tarn on the
 * treeline shoulder, a rock band, a snowy shoulder, the summit pyramid and an
 * east ridge running off under the panels. Real mountains are concave: gentle
 * at the foot and steep near the top, and so is this one.
 */
const MASSIF: [number, number][] = [
  [-2, -300],
  [0, -300],
  [0.05, -300],
  [0.085, -240],
  [0.12, 40],
  [0.165, 380],
  [0.21, 760],
  [0.245, 1120],
  [0.275, 1460],
  [0.3, 1600],
  [0.32, 1560],
  [0.345, 1780],
  [0.39, 2350],
  [0.43, 2850],
  [0.465, 3240],
  [0.49, 3430],
  [0.515, 3290],
  [0.54, 3400],
  [0.565, 3560],
  [0.585, 3850],
  [0.61, 4280],
  [0.635, 4600],
  [0.655, 4650],
  [0.685, 5160],
  [0.715, 5680],
  [0.745, 6060],
  [0.765, 5980],
  [0.79, 5560],
  [0.82, 5240],
  [0.855, 5560],
  [0.885, 5080],
  [0.93, 4560],
  [0.98, 4700],
  [1.06, 4000],
  [1.2, 3200],
  [1.45, 2500],
  [3, 2000],
];

/** Monotone cubic through the points, so the skyline never overshoots a summit. */
function monotone(pts: [number, number][]): (u: number) => number {
  const n = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const d: number[] = [];
  const m: number[] = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++)
    d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++)
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (u: number) => {
    if (u <= xs[0]) return ys[0];
    if (u >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (u > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (u - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}
const massifAt = monotone(MASSIF);

/** Where the land starts and the stage ends, in frame columns. */
export interface Span {
  /** The first column of land, right of the gauge. */
  a: number;
  /** The stage's right edge; the land runs on past it under the panels. */
  b: number;
}

/** The massif's height per frame column, metres, with crags near the top. */
export function massifRidge(W: number, sp: Span): Float32Array {
  const out = new Float32Array(W);
  const L = Math.max(20, sp.b - sp.a);
  for (let x = 0; x < W; x++) {
    const u = (x - sp.a) / L;
    const h = massifAt(u);
    // Crags: nothing on the salt and the fan, a few metres in the forest,
    // broken rock near the summits. In metres, so they scale with the gauge.
    const rough = Math.min(1, Math.max(0, (h - 900) / 4200));
    const c =
      noise1(x * 0.55, 11) * 26 * rough +
      noise1(x * 0.21, 7) * 55 * rough * rough;
    out[x] = h + c;
  }
  return out;
}

/** The west flank's first column at or above `h`: where the flag stands. */
export function flankX(ridge: Float32Array, sp: Span, h: number): number {
  const top = summitX(ridge, sp);
  for (let x = sp.a; x <= top; x++) if (ridge[x] >= h) return x;
  return top;
}
export function summitX(ridge: Float32Array, sp: Span): number {
  let best = sp.a;
  const end = Math.min(
    ridge.length - 1,
    sp.a + Math.round((sp.b - sp.a) * 0.8),
  );
  for (let x = sp.a; x <= end; x++) if (ridge[x] > ridge[best]) best = x;
  return best;
}

interface Peak {
  x: number;
  h: number;
  /** The saddles either side: its faces run between them. */
  left: number;
  right: number;
  /** How far its ridge leans per row as it runs down. */
  lean: number;
}

/** Summits standing at least `prom` metres over the saddles beside them. */
function peaksOf(
  ridge: Float32Array,
  from: number,
  to: number,
  prom: number,
): Peak[] {
  const out: Peak[] = [];
  for (let x = from + 2; x < to - 2; x++) {
    const h = ridge[x];
    let top = true;
    for (let k = -3; k <= 3; k++) if (ridge[x + k] > h) top = false;
    if (!top) continue;
    let l = x;
    let lmin = h;
    while (l > from && ridge[l - 1] <= h) {
      l--;
      lmin = Math.min(lmin, ridge[l]);
    }
    let r = x;
    let rmin = h;
    while (r < to - 1 && ridge[r + 1] <= h) {
      r++;
      rmin = Math.min(rmin, ridge[r]);
    }
    if (h - Math.max(lmin, rmin) < prom) continue;
    if (out.length && x - out[out.length - 1].x < 4) continue;
    out.push({ x, h, left: from, right: to, lean: 0 });
  }
  // Faces meet at the lowest point between neighbouring summits.
  for (let i = 0; i < out.length; i++) {
    if (i > 0) {
      let s = out[i - 1].x;
      for (let x = out[i - 1].x; x <= out[i].x; x++)
        if (ridge[x] < ridge[s]) s = x;
      out[i].left = s;
      out[i - 1].right = s;
    }
    out[i].lean = [0.32, -0.22, 0.4, -0.3, 0.26][i % 5];
  }
  return out;
}

/**
 * Whether pixel (x, y) is on a summit's sunlit west face: left of the ridge
 * that runs down from it. The ridge leans and wanders a little, so faces
 * split the way real ones do.
 */
function westFace(
  peaks: Peak[],
  x: number,
  y: number,
  yTop: (x: number) => number,
): boolean {
  for (const p of peaks) {
    if (x < p.left || x > p.right) continue;
    const py = yTop(p.x);
    if (y < py) return x < p.x;
    const dy = y - py;
    const rx = p.x + dy * p.lean + noise1(dy * 0.3, p.x) * 1.6;
    return x < rx;
  }
  return true;
}

/** A small pixel conifer standing on (x, y): tiers of branches, lit from the west. */
function conifer(
  f: Frame,
  C: Pal,
  x: number,
  y: number,
  tall: number,
  shaded: boolean,
): void {
  const dark = shaded ? C.treeDark : C.tree;
  const lit = shaded ? C.tree : C.treeLit;
  put(f, x, y, C.trunk);
  for (let r = 1; r <= tall; r++) {
    // Widest just above the trunk, a point at the top, with a notch every
    // couple of tiers so it reads as branches.
    const k = (tall - r) / tall;
    let half = Math.round(k * (tall * 0.42));
    if (r > 2 && r % 2 === 0 && half > 0) half -= 1;
    for (let dx = -half; dx <= half; dx++) {
      const edge = dx === -half && half > 0;
      put(f, x + dx, y - r, edge ? lit : dx > 0 ? C.treeDark : dark);
    }
  }
}

/** A cloud of whole pixels, flat-bottomed, lit on top. */
function cloud(f: Frame, C: Pal, cx: number, cy: number, w: number): void {
  for (let dx = -w; dx <= w; dx++) {
    const k = 1 - Math.abs(dx) / (w + 1);
    const up = Math.round(k * k * 4 + (grain(dx + cx, 3) > 0.6 ? 1 : 0));
    for (let dy = -up; dy <= 1; dy++)
      put(f, cx + dx, cy + dy, dy === 1 ? C.cloudLo : C.cloud);
  }
}

/** The sky in stepped bands with a dithered seam between them. */
export function paintSky(f: Frame, g: Gauge, dark: boolean): void {
  const C = scenePalette(dark);
  const bands = C.sky.length;
  const horizon = Math.max(1, Math.round(yOf(g, 0)));
  for (let y = 0; y < f.H; y++) {
    const t = Math.min(bands - 1, (y / horizon) * (bands - 1));
    const i = Math.floor(t);
    const frac = t - i;
    for (let x = 0; x < f.W; x++) {
      const next = frac > 0.75 && (x + y) % 2 === 0 ? 1 : 0;
      put(f, x, y, C.sky[Math.min(bands - 1, i + next)]);
    }
  }
}

/** Stars or clouds, and the sun or the moon, high over the west flank. */
function skyDetail(f: Frame, sp: Span, g: Gauge, dark: boolean): void {
  const C = scenePalette(dark);
  const L = sp.b - sp.a;
  const sx = Math.round(sp.a + L * 0.2);
  const sy = Math.round(g.top + (g.bot - g.top) * 0.1);
  if (dark) {
    const tall = Math.round(yOf(g, 3000));
    for (let k = 0; k < 90; k++) {
      const x = Math.floor(grain(k, 91) * f.W);
      const y = Math.floor(grain(k, 92) * tall);
      put(f, x, y, k % 6 ? C.sky[3] : C.star);
      if (k % 6 === 0) put(f, x, y, C.star);
    }
    // A crescent moon.
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const inside = dx * dx + dy * dy <= 10;
        const bite = (dx - 2) * (dx - 2) + (dy + 1) * (dy + 1) <= 8;
        if (inside && !bite) put(f, sx + dx, sy + dy, C.sun);
      }
    return;
  }
  for (let dy = -5; dy <= 5; dy++)
    for (let dx = -5; dx <= 5; dx++) {
      const r = dx * dx + dy * dy;
      if (r <= 10) put(f, sx + dx, sy + dy, C.sun);
      else if (r <= 26 && (dx + dy) % 2 === 0)
        put(f, sx + dx, sy + dy, C.sunRing);
    }
  cloud(f, C, Math.round(sp.a + L * 0.48), Math.round(yOf(g, 5400)), 8);
  cloud(f, C, Math.round(sp.a + L * 0.92), Math.round(yOf(g, 4300)), 6);
  cloud(f, C, Math.round(sp.a + L * 0.06), Math.round(yOf(g, 3600)), 5);
}

/** A range behind the massif: its own skyline, faces and snow, hazed by distance. */
function paintRange(f: Frame, sp: Span, g: Gauge, C: Pal, far: boolean): void {
  const ridge = new Float32Array(f.W);
  const L = sp.b - sp.a;
  for (let x = 0; x < f.W; x++) {
    const u = (x - sp.a) / L;
    ridge[x] = far
      ? 3300 +
        noise1(u * 5 + 2, 41) * 1100 +
        noise1(u * 13, 43) * 380 +
        Math.max(0, noise1(u * 3, 47)) * 900
      : 1900 + noise1(u * 6 + 9, 51) * 650 + noise1(u * 17, 53) * 220;
  }
  const yTop = (x: number) => Math.round(yOf(g, ridge[x]));
  const peaks = peaksOf(ridge, 0, f.W, far ? 250 : 180);
  const bottom = Math.round(yOf(g, g.lo));
  for (let x = 0; x < f.W; x++) {
    const top = Math.max(0, yTop(x));
    for (let y = top; y < Math.min(f.H, bottom + 1); y++) {
      const lit = westFace(peaks, x, y, yTop);
      const hy = hOf(g, y);
      let c: RGB;
      if (far) {
        const snowy =
          hy + (ridge[x] - hy) * 0.25 > 4150 + noise1(x * 0.4, 5) * 160;
        c = snowy
          ? lit
            ? C.farSnow
            : C.farSnowShade
          : lit
            ? C.far
            : C.farShade;
      } else {
        c = lit ? C.mid : C.midShade;
        if (hy < 2400 && grain(x, y) < 0.32 && y > top + 1) c = C.midTree;
      }
      put(f, x, y, c);
    }
  }
}

/** Where the zones change, in metres, before each pixel's jitter. */
const SNOW = 4650;
const ROCK = 3880;
const MEADOW = 3300;
const FOREST = 1500;
const HILLS = 560;

/**
 * Lit or shaded, for every pixel under a skyline: the light comes from the
 * west, so a face is lit where the skyline above it rises to the east. Near
 * the crest the skyline's own small slopes decide; deeper down it's the
 * slope of a wider and wider smoothing of it, shifted a little east, so the
 * faces split along ridges that run down and lean from each summit.
 */
function facets(ridge: Float32Array): (x: number, depth: number) => boolean {
  const W = ridge.length;
  const sum = new Float64Array(W + 1);
  for (let x = 0; x < W; x++) sum[x + 1] = sum[x] + ridge[x];
  const mean = (a: number, b: number) => {
    const lo = Math.max(0, Math.min(W - 1, a));
    const hi = Math.max(lo, Math.min(W - 1, b));
    return (sum[hi + 1] - sum[lo]) / (hi - lo + 1);
  };
  return (x: number, depth: number) => {
    const r = Math.max(1, Math.round(1 + depth * 0.55));
    const c = Math.round(x - depth * 0.18);
    return mean(c, c + r) - mean(c - r, c) >= -2;
  };
}

/** A conifer's tip as forest texture: a small triangle, lit edge west. */
function tip(
  f: Frame,
  C: Pal,
  x: number,
  y: number,
  tall: number,
  lit: boolean,
): void {
  for (let r = 0; r < tall; r++) {
    const half = Math.floor((r + 1) / 2);
    for (let dx = -half; dx <= half; dx++) {
      const c =
        dx === -half
          ? lit
            ? C.treeLit
            : C.tree
          : dx > 0
            ? C.treeDark
            : lit
              ? C.tree
              : C.treeDark;
      put(f, x + dx, y + r, c);
    }
  }
}

/**
 * The whole guessing scene: sky, two ranges, the massif with its forest,
 * tarn, rock, scree and snow, and a forested foothill in front of its base.
 * Returns the massif's skyline (metres per column), which the flag climbs.
 */
export function paintMountain(
  f: Frame,
  sp: Span,
  g: Gauge,
  dark: boolean,
): Float32Array {
  const C = scenePalette(dark);
  paintSky(f, g, dark);
  skyDetail(f, sp, g, dark);
  paintRange(f, sp, g, C, true);
  paintRange(f, sp, g, C, false);
  const ridge = massifRidge(f.W, sp);
  const yTop = (x: number) => Math.round(yOf(g, ridge[x]));
  const lit = facets(ridge);
  const bottom = Math.round(yOf(g, g.lo));
  const lake = tarn(ridge, sp);
  const per = (g.bot - g.top) / (g.hi - g.lo); // rows per metre
  const L = sp.b - sp.a;

  for (let x = 0; x < f.W; x++) {
    const sTop = yTop(x);
    const hs = ridge[x];
    const slope =
      Math.abs(ridge[Math.min(f.W - 1, x + 1)] - ridge[Math.max(0, x - 1)]) / 2;
    // Over about a row a column, the skyline is cliff.
    const steep = slope * per > 1.15;
    // Gullies carry snow and scree down, spurs carry forest up.
    const gully = noise1(x * 0.22, 61) * 260 + noise1(x * 0.6, 67) * 90;
    for (let y = Math.max(0, sTop); y < f.H; y++) {
      if (y > bottom) {
        put(f, x, y, C.ground);
        continue;
      }
      const hy = hOf(g, y + 0.5);
      const depth = y - sTop;
      const sun = lit(x, depth);
      // A face's material follows its own height, pulled up under the
      // skyline, so the zones bend with the slopes.
      const pull = Math.min(hs - hy, 1400) * 0.45;
      const z =
        hy +
        pull +
        gully * Math.min(1, depth / 12) +
        noise1(x * 0.35 + y * 0.11, 3) * 90;
      let c: RGB;
      if (hs < 150 && z < 0) {
        c = (x * 3 + y) % 7 === 0 || grain(x, y) < 0.1 ? C.saltCrack : C.salt;
      } else if (z < HILLS) {
        c = sun ? C.desert : C.desertShade;
        if (grain(x, y) < 0.1) c = C.sage;
      } else if (z < FOREST) {
        c = sun ? C.grass : C.grassShade;
        if (grain(x >> 1, y >> 1) < 0.16) c = C.oak;
      } else if (z < MEADOW + noise1(x * 0.5, 9) * 120) {
        c = sun ? C.forest : C.forestShade;
      } else if (z < ROCK - (steep ? 300 : 0)) {
        c = sun ? C.meadow : C.meadowShade;
        if (sun && grain(x, y) < 0.03) c = C.flower;
      } else if (z < SNOW - (sun ? 0 : 280) + noise1(x * 0.6, 17) * 160) {
        // Rock bands over scree: cliffs where the face is steep or high in
        // its zone, talus fanning out under them.
        const band = (z - ROCK) / (SNOW - ROCK);
        const cliff =
          steep || band > 0.5 || noise1(x * 0.25 + y * 0.45, 23) > 0.3;
        if (cliff) {
          c = sun ? (band > 0.55 ? C.rock : C.rockMid) : C.rockShade;
          const seam = noise1(x * 0.9 - y * 0.5, 29);
          if (seam > 0.62) c = sun ? C.seam : C.rockDeep;
          else if (seam < -0.7) c = C.rockDeep;
        } else {
          const r = grain(x, y);
          c = r < 0.2 ? C.screeDark : r > 0.82 ? C.screeLight : C.scree;
          if (!sun) c = mixRgb(c, C.rockShade, 0.55);
        }
      } else {
        // Snow, with rock ribs breaking through where it's steep.
        const rib = steep && depth > 2 && noise1(x * 0.7 + y * 0.2, 29) > 0.25;
        c = rib
          ? sun
            ? C.rockMid
            : C.rockDeep
          : sun
            ? C.snow
            : depth < 3
              ? C.snowShade
              : C.snowDeep;
        if (!rib && sun && grain(x, y) < 0.04) c = C.snowShade;
      }
      if (depth === 0) c = C.ink;
      else if (depth === 1 && sun && hs > 0)
        c = mixRgb(c, [255, 255, 255], 0.22);
      put(f, x, y, c);
    }
  }

  // Forest texture: rows of conifer tips over the forest zone.
  for (let y = 0; y < bottom; y += 3) {
    for (let x = sp.a - 2 + (y % 2) * 2; x < f.W; x += 3) {
      const sTop = yTop(Math.max(0, Math.min(f.W - 1, x)));
      if (y <= sTop + 3) continue;
      const hy = hOf(g, y);
      const hs = ridge[Math.max(0, Math.min(f.W - 1, x))];
      const z =
        hy + Math.min(hs - hy, 1400) * 0.45 + noise1(x * 0.22, 61) * 260;
      if (z < FOREST + 40 || z > MEADOW + noise1(x * 0.5, 9) * 120 - 40)
        continue;
      if (grain(x, y) < 0.18) continue;
      const jx = x + Math.floor(grain(y, x) * 2);
      tip(f, C, jx, y - 1, 3 + (grain(jx, y) < 0.3 ? 1 : 0), lit(jx, y - sTop));
    }
  }

  // The tarn on the treeline shoulder.
  if (lake) {
    const ys = Math.round(yOf(g, lake.level));
    for (let x = lake.from; x <= lake.to; x++) {
      const floor = yTop(x);
      for (let y = ys; y < floor; y++)
        put(
          f,
          x,
          y,
          y === ys ? C.waterLit : (x * 2 + y) % 7 ? C.water : C.waterDeep,
        );
      put(f, x, Math.max(floor, ys + 1), C.ink);
    }
  }

  // Conifers standing on the skyline, smaller towards the treeline, with
  // a few stunted ones above it.
  for (let x = sp.a; x < f.W; x++) {
    const hs = ridge[x];
    if (hs < FOREST - 200 || hs > MEADOW + 200) continue;
    if (lake && x >= lake.from - 2 && x <= lake.to + 2) continue;
    const high = hs > MEADOW - 120;
    if (grain(x, 5) > (high ? 0.3 : 0.8) || x % 2) continue;
    const tall = high ? 3 : 4 + Math.floor(grain(x, 6) * 4);
    conifer(f, C, x, yTop(x), tall, !lit(x, 1));
  }

  // A forested foothill in front of the massif's base, east of the flag's
  // way up, so the base reads as land in front rather than a cake of zones.
  const front = new Float32Array(f.W).fill(-Infinity);
  for (let x = 0; x < f.W; x++) {
    const u = (x - sp.a) / L;
    if (u < 0.3) continue;
    // It comes up out of the ground east of the flag's way, so its west
    // end is a slope, never a cut.
    const rise = Math.min(1, (u - 0.3) / 0.16);
    front[x] =
      g.lo -
      200 +
      rise * (1100 + noise1(u * 7, 71) * 260 + noise1(u * 19, 73) * 80);
  }
  for (let x = 0; x < f.W; x++) {
    if (front[x] === -Infinity) continue;
    const top = Math.round(yOf(g, front[x]));
    if (top >= bottom) continue;
    for (let y = Math.max(0, top); y <= bottom; y++) {
      const depth = y - top;
      const sun =
        (front[Math.min(f.W - 1, x + 2)] ?? 0) -
          (front[Math.max(0, x - 2)] ?? 0) >=
        -4;
      let c = sun ? C.forest : C.forestShade;
      if (depth === 0) c = C.ink;
      put(f, x, y, c);
    }
    if (x % 2 === 0 && grain(x, 77) < 0.85)
      conifer(f, C, x, top, 4 + Math.floor(grain(x, 78) * 5), false);
  }
  for (let y = 0; y < bottom; y += 3) {
    for (let x = sp.a + (y % 2) * 2; x < f.W; x += 3) {
      if (front[x] === -Infinity) continue;
      const top = Math.round(yOf(g, front[x]));
      if (y <= top + 3) continue;
      if (grain(x, y + 5) < 0.2) continue;
      tip(f, C, x, y - 1, 3, grain(x, y) < 0.35);
    }
  }
  return ridge;
}

/** The tarn: water in the dip on the treeline shoulder, up to its lower rim. */
export function tarn(
  ridge: Float32Array,
  sp: Span,
): { from: number; to: number; level: number } | null {
  const L = sp.b - sp.a;
  const x0 = Math.round(sp.a + L * 0.47);
  const x1 = Math.round(sp.a + L * 0.575);
  // The rim on the west, then the lowest point after it.
  let rim = x0;
  for (let x = x0; x <= Math.round((x0 + x1) / 2); x++)
    if (ridge[x] > ridge[rim]) rim = x;
  let low = rim;
  for (let x = rim; x <= x1; x++) if (ridge[x] < ridge[low]) low = x;
  let leftRim = -Infinity;
  for (let x = rim; x <= low; x++) leftRim = Math.max(leftRim, ridge[x]);
  let rightRim = -Infinity;
  for (let x = low; x <= x1; x++) rightRim = Math.max(rightRim, ridge[x]);
  const level = Math.min(leftRim, rightRim) - 8;
  if (level <= ridge[low] + 10) return null;
  let from = low;
  while (from > rim && ridge[from - 1] < level) from--;
  let to = low;
  while (to < x1 && ridge[to + 1] < level) to++;
  if (to - from < 2) return null;
  return { from, to, level };
}

/* ------------------------------------------------------ the real land */

/**
 * The land through the spot as a section: heights per sample across columns
 * `x0` to `x1`, in the relief colours Narrow nature's map uses (low green to
 * white tops), lit from the west, an ink crest, and the sea blue where the
 * ground is under it. Only columns up to `reach` are drawn, so it can sweep in.
 */
export function paintLand(
  f: Frame,
  g: Gauge,
  heights: readonly number[],
  x0: number,
  x1: number,
  opts: { sea: boolean; dark: boolean; land: RGB[]; reach?: number },
): void {
  const C = scenePalette(opts.dark);
  const N = heights.length;
  const reach = Math.min(x1, opts.reach ?? x1);
  const at = (x: number) => {
    const p = ((x - x0) / Math.max(1, x1 - x0)) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(p)));
    const t = p - i;
    return heights[i] + (heights[i + 1] - heights[i]) * t;
  };
  const bottom = f.H;
  const band = (h: number, top: number): RGB =>
    h < 0
      ? top < 0 && !opts.sea
        ? C.salt
        : opts.land[0]
      : h < 500
        ? opts.land[0]
        : h < 1500
          ? opts.land[1]
          : h < 3000
            ? opts.land[2]
            : h < 4500
              ? opts.land[3]
              : opts.land[4];
  const seaY = Math.round(yOf(g, 0));
  for (let x = x0; x <= reach; x++) {
    const h = at(x);
    // Lit where the land rises to the east over a few columns, shaded where
    // it falls away steeply, so slopes read without striping.
    const fall = (at(x + 3) - at(x - 3)) * ((g.bot - g.top) / (g.hi - g.lo));
    const lit = fall > -1.5;
    const top = Math.round(yOf(g, h));
    for (let y = Math.max(0, top); y < bottom; y++) {
      const hy = hOf(g, y + 0.5);
      const depth = y - top;
      let c = band(Math.min(h, hy + Math.min(h - hy, 600) * 0.3), h);
      if (!lit && depth < 16) c = mixRgb(c, C.ink, 0.22);
      if (depth > 2 && grain(x, y) < 0.06) c = mixRgb(c, C.ink, 0.12);
      if (depth === 0) c = C.ink;
      put(f, x, y, c);
    }
    if (opts.sea && h < 0) {
      for (let y = Math.max(0, seaY); y < top; y++)
        put(
          f,
          x,
          y,
          y === seaY ? C.waterLit : (x + y) % 4 ? C.water : C.waterDeep,
        );
    }
  }
}
