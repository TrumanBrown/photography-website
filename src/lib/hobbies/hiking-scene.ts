/**
 * What the hiking page draws, in whole pixels: the real view behind a trail
 * (colouring the panoramas scripts/build-hikes.mjs makes), the ground along
 * it at its real heights, the sky, and the hiker. Each is painted once per
 * hike and theme onto its own canvas, and the page slides those canvases
 * past each other (hiking.ts), so nothing is redrawn while he walks.
 */
import { grain } from "./how-high-scene";

export type RGB = [number, number, number];
export interface Pixels {
  W: number;
  H: number;
  d: Uint8ClampedArray;
}
export interface Walk {
  id: string;
  session: string;
  name: string;
  where: string;
  ends: string[];
  view: string;
  scrub: string;
  sea?: boolean;
  metres: number;
  cover: [number, string][];
  by?: string;
  sky?: string;
  /** The photo a postcard starts with. */
  front: string;
  heights: number[];
  stops: { at: number; photo: string }[];
}

const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
/** The same colour by moonlight. */
const NAVY: RGB = [10, 20, 48];
const moon = (c: RGB, bright = 1): RGB =>
  mix(
    [c[0] * 0.48 * bright, c[1] * 0.56 * bright, c[2] * 0.72 * bright],
    NAVY,
    0.24,
  );

/* ------------------------------------------------------------- the sky */

const SKIES: Record<string, string[]> = {
  blue: ["#4a8ad6", "#5e99dd", "#74a9e3", "#8cb9e9", "#a5c9ef", "#bdd9f4"],
  haze: ["#8fb0d6", "#a0bdde", "#b2cae4", "#c4d6ea", "#d5e2ee", "#e4ebf0"],
  night: ["#061029", "#081432", "#0b1a3e", "#0f214a", "#132856", "#183062"],
};
export const skyOf = (w: Pick<Walk, "sky">, dark: boolean): RGB[] =>
  SKIES[dark ? "night" : (w.sky ?? "blue")].map(hex);

function put(f: Pixels, x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= f.W || y >= f.H) return;
  const i = (y * f.W + x) * 4;
  f.d[i] = c[0];
  f.d[i + 1] = c[1];
  f.d[i + 2] = c[2];
  f.d[i + 3] = 255;
}

/** The sky in stepped bands down to the horizon, with clouds or stars. */
export function paintSky(
  f: Pixels,
  sky: RGB[],
  horizon: number,
  dark: boolean,
): void {
  const n = sky.length;
  for (let y = 0; y < f.H; y++) {
    const t = Math.min(n - 1, (y / horizon) * (n - 1));
    const i = Math.floor(t);
    const seam = t - i;
    for (let x = 0; x < f.W; x++)
      put(
        f,
        x,
        y,
        sky[Math.min(n - 1, i + (seam > 0.75 && (x + y) % 2 === 0 ? 1 : 0))],
      );
  }
  if (dark) {
    const stars = Math.round((f.W * horizon) / 260);
    for (let k = 0; k < stars; k++)
      put(
        f,
        Math.floor(grain(k, 91) * f.W),
        Math.floor(grain(k, 92) * horizon * 0.8),
        k % 5 ? sky[5] : [195, 209, 230],
      );
    return;
  }
  const lit = mix(sky[n - 1], [255, 255, 255], 0.75);
  const low = mix(sky[n - 1], [255, 255, 255], 0.35);
  for (let k = 0; k * 74 < f.W; k++) {
    const cx = Math.round(k * 74 + grain(k, 5) * 50);
    const cy = Math.round(horizon * (0.12 + grain(k, 6) * 0.42));
    const w = 7 + Math.round(grain(k, 7) * 11);
    for (let dx = -w; dx <= w; dx++) {
      const u = 1 - Math.abs(dx) / (w + 1);
      const up = Math.round(u * u * 4 + (grain(dx + cx, 3) > 0.6 ? 1 : 0));
      for (let dy = -up; dy <= 1; dy++)
        put(f, cx + dx, cy + dy, dy === 1 ? low : lit);
    }
  }
}

/* ------------------------------------------------------------ the view */

/** Dark, shaded, plain and lit, for each kind of land in a panorama. */
const LAND: Record<string, string[]> = {
  sea: ["#2f68b5", "#3a74bf", "#3f7fcf", "#8fbbe9"],
  tree: ["#163a20", "#21502c", "#2e6438", "#3f8040"],
  rock: ["#4b4a4c", "#6a6663", "#8f887c", "#b1a896"],
  snow: ["#9db3d6", "#c3d3ea", "#e9f0f9", "#ffffff"],
  fall: ["#5d3a26", "#8a4a2b", "#a9662f", "#c08a3e"],
  meadow: ["#4d6a30", "#6b8b3c", "#8aa84a", "#a9c25c"],
  lava: ["#5a4a40", "#80685a", "#a68a72", "#c5a988"],
  dry: ["#51472f", "#76693f", "#968654", "#b7a56c"],
  laurel: ["#2c4a26", "#3f6a30", "#55843b", "#76a04a"],
  coast: ["#3c5a33", "#557a3f", "#74984c", "#97b562"],
};
const KINDS = ["", "sea", "tree", "", "rock", "snow"];

/** Colours a panorama's bytes (kind * 32 + light * 8 + haze) for a theme. */
export function paintView(
  bytes: ArrayLike<number>,
  stride: number,
  f: Pixels,
  w: Pick<Walk, "scrub" | "sky">,
  dark: boolean,
): void {
  const sky = skyOf(w, dark);
  const air = sky[sky.length - 1];
  const lut: (RGB | null)[] = [];
  for (let b = 0; b < 256; b++) {
    const name = b >> 5 === 3 ? w.scrub : KINDS[b >> 5];
    if (!name || !LAND[name]) {
      lut.push(null);
      continue;
    }
    const c = hex(LAND[name][(b >> 3) & 3]);
    lut.push(mix(dark ? moon(c, 1.3) : c, air, ((b & 7) / 7) * 0.72));
  }
  for (let i = 0; i < f.W * f.H; i++) {
    const c = lut[bytes[i * stride]];
    if (!c) continue;
    f.d[i * 4] = c[0];
    f.d[i * 4 + 1] = c[1];
    f.d[i * 4 + 2] = c[2];
    f.d[i * 4 + 3] = 255;
  }
}

/* ---------------------------------------------------------- the ground */

/** The ground's canvas: the walk itself is `CORE` px wide, with room past each end. */
export const CORE = 2600;
export const EDGE = 420;
const UNDER = 190;
const OVER = 74;

export interface Ground {
  W: number;
  H: number;
  /** The trail's row at every column. */
  y: Float32Array;
  /** Height above the sea at every column, m. */
  h: Float32Array;
  /** The sea's row, for a walk that ends at it. */
  sea: number | null;
}

export function heightAt(heights: readonly number[], t: number): number {
  const p = Math.min(1, Math.max(0, t)) * (heights.length - 1);
  const i = Math.min(heights.length - 2, Math.floor(p));
  return heights[i] + (heights[i + 1] - heights[i]) * (p - i);
}

/**
 * The trail to scale, as far as it can be: a walk is as wide as `CORE`
 * whatever its length, so a long one is stretched upward and a steep short
 * one pressed down until the whole climb is 150 to 340 px.
 */
export function layGround(w: Pick<Walk, "heights" | "metres" | "sea">): Ground {
  const lo = Math.min(...w.heights);
  const hi = Math.max(...w.heights);
  const relief = Math.max(1, hi - lo);
  const tall = Math.min(340, Math.max(150, (relief / w.metres) * CORE));
  const W = CORE + EDGE * 2;
  const H = Math.ceil(tall + UNDER + OVER);
  const y = new Float32Array(W);
  const h = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const t = (x - EDGE) / CORE;
    h[x] = heightAt(w.heights, t);
    y[x] = OVER + ((hi - h[x]) / relief) * tall;
    // Past the ends the land rolls on, or goes under the sea.
    const past = t < 0 ? -t * CORE : t > 1 ? (t - 1) * CORE : 0;
    if (past && !(w.sea && t > 1))
      y[x] += Math.sin(past / 46) * Math.min(9, past / 9) + past * 0.05;
    if (w.sea && t > 1) y[x] += Math.max(0, past - 14) * 0.24;
  }
  // Steps between stored heights, rounded off.
  const soft = y.map((_, x) => {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += y[Math.min(W - 1, Math.max(0, x + k))];
    return sum / 9;
  });
  return { W, H, y: soft, h, sea: w.sea ? soft[EDGE + CORE] + 3 : null };
}

interface Cover {
  /** Shaded, plain and lit ground. */
  ground: string[];
  /** Flecks scattered on it. */
  fleck: string[];
  rock: number;
  /** What stands on it, how thick, and how tall (px). */
  plants: [kind: string, chance: number, low: number, high: number][];
}
const COVER: Record<string, Cover> = {
  conifer: {
    ground: ["#254226", "#35592f", "#48703a"],
    fleck: ["#5b8442", "#1d3620", "#6d5a3c"],
    rock: 0.34,
    plants: [
      ["fir", 0.17, 26, 58],
      ["bush", 0.12, 4, 8],
    ],
  },
  spruce: {
    ground: ["#22391f", "#304f29", "#416534"],
    fleck: ["#59803f", "#1a2f1a", "#7a5f3f"],
    rock: 0.42,
    plants: [
      ["fir", 0.21, 30, 62],
      ["fern", 0.2, 4, 7],
    ],
  },
  fall: {
    ground: ["#7a3a26", "#a34d2c", "#c26a34"],
    fleck: ["#d98b3d", "#8f2f28", "#8b9344", "#e0ad52"],
    rock: 0.24,
    plants: [
      ["fir", 0.03, 16, 34],
      ["red", 0.24, 4, 7],
    ],
  },
  meadow: {
    ground: ["#4f7434", "#6b9140", "#88ab4e"],
    fleck: ["#f4eeb0", "#a8c462", "#c98fc4", "#44652f"],
    rock: 0.3,
    plants: [
      ["fir", 0.045, 18, 42],
      ["flower", 0.16, 3, 5],
    ],
  },
  alpine: {
    ground: ["#66655a", "#868172", "#a59c86"],
    fleck: ["#7d8a4e", "#5b7040", "#c4bba4"],
    rock: 0.02,
    plants: [
      ["fir", 0.02, 8, 18],
      ["boulder", 0.09, 4, 10],
      ["snow", 0.012, 10, 26],
    ],
  },
  tundra: {
    ground: ["#69604f", "#8a7f69", "#a89c82"],
    fleck: ["#76804a", "#c2b79c", "#544d42"],
    rock: 0.06,
    plants: [
      ["boulder", 0.13, 3, 9],
      ["snow", 0.02, 12, 34],
      ["tuft", 0.1, 2, 4],
    ],
  },
  palm: {
    ground: ["#4c5a30", "#6a7a3b", "#8a964c"],
    fleck: ["#a7a35e", "#3b4727", "#7d6a48"],
    rock: 0.2,
    plants: [
      ["palm", 0.03, 20, 34],
      ["bush", 0.2, 4, 9],
      ["spike", 0.05, 6, 11],
    ],
  },
  gorge: {
    ground: ["#3f3833", "#58504a", "#756a60"],
    fleck: ["#6f8a3c", "#8c8072", "#2f2a27"],
    rock: -0.06,
    plants: [
      ["boulder", 0.14, 5, 15],
      ["bush", 0.13, 4, 9],
      ["spike", 0.03, 5, 10],
    ],
  },
  shingle: {
    ground: ["#33302f", "#4a4644", "#64605c"],
    fleck: ["#837d78", "#262424"],
    rock: 0.1,
    plants: [["boulder", 0.2, 2, 6]],
  },
  lava: {
    ground: ["#7a5a45", "#a07a5b", "#c49c76"],
    fleck: ["#8b8f62", "#d8bb92", "#5f4538"],
    rock: 0.12,
    plants: [
      ["broom", 0.16, 4, 9],
      ["boulder", 0.08, 3, 10],
    ],
  },
  broom: {
    ground: ["#6d4b3c", "#92664e", "#b08163"],
    fleck: ["#7f8558", "#c99c78", "#553a30"],
    rock: 0.1,
    plants: [
      ["broom", 0.18, 4, 9],
      ["boulder", 0.12, 3, 11],
    ],
  },
  laurel: {
    ground: ["#365a2c", "#4d7a37", "#699646"],
    fleck: ["#8db257", "#2b4a26", "#a8744f"],
    rock: 0.24,
    plants: [
      ["bush", 0.3, 5, 11],
      ["spike", 0.04, 6, 11],
      ["broom", 0.08, 4, 7],
    ],
  },
  dry: {
    ground: ["#7a6238", "#9c8049", "#bb9d60"],
    fleck: ["#6f7a3f", "#d3b97c", "#5c4a2e"],
    rock: 0.16,
    plants: [
      ["bush", 0.14, 4, 9],
      ["pine", 0.02, 22, 40],
      ["boulder", 0.05, 3, 9],
    ],
  },
  pine: {
    ground: ["#5f5531", "#7d713e", "#9b8d50"],
    fleck: ["#60763a", "#b8a565", "#46401f"],
    rock: 0.22,
    plants: [
      ["pine", 0.075, 26, 52],
      ["bush", 0.14, 4, 8],
    ],
  },
  coast: {
    ground: ["#4f6d33", "#6d8c3f", "#8da951"],
    fleck: ["#b1c26a", "#42592c", "#cdbf7c"],
    rock: 0.42,
    plants: [
      ["tuft", 0.3, 2, 5],
      ["bush", 0.03, 5, 10],
    ],
  },
};
const PLANT = {
  fir: ["#12301c", "#1f4a29", "#2f6635", "#4a8344"],
  pine: ["#1f3a20", "#31552a", "#4a7235", "#6b8f45"],
  bush: ["#24401f", "#386029", "#537f36", "#7ba14b"],
  red: ["#651f24", "#97302a", "#c14b2e", "#e07f3c"],
  fern: ["#23461f", "#38692a", "#569038", "#82b44f"],
  broom: ["#4e5236", "#6d7449", "#8d955e", "#b0b47a"],
  spike: ["#2e4a34", "#45684a", "#648a62", "#93b487"],
  trunk: ["#3a2a20", "#5a4030", "#7a5a42", "#94724f"],
  stone: ["#3f3d3c", "#66625d", "#8d877d", "#b7afa1"],
  snow: ["#a7bddf", "#c7d7ee", "#eef3fa", "#ffffff"],
  water: ["#2f68b5", "#3f7fcf", "#5b95da", "#a9ccf0"],
  trail: ["#6e5638", "#a58658", "#c9a975", "#dcc291"],
  petal: ["#ffffff", "#e6c84f", "#b77fc9", "#e2744e"],
};
type Shades = Record<keyof typeof PLANT, RGB[]>;

/** Smooth noise, -0.5 to 0.5. */
function patch(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const a = u * u * (3 - 2 * u);
  const b = v * v * (3 - 2 * v);
  const row = (k: number) => grain(i, k) + (grain(i + 1, k) - grain(i, k)) * a;
  return row(j) + (row(j + 1) - row(j)) * b - 0.5;
}

/** A conifer standing on (x, y): tiers of boughs, lit from the left. */
function fir(f: Pixels, C: Shades, x: number, y: number, tall: number): void {
  const s = C.fir;
  const base = Math.max(2, Math.round(tall * 0.08));
  for (let r = 0; r < base; r++) {
    put(f, x, y - r, C.trunk[1]);
    if (tall > 30) put(f, x + 1, y - r, C.trunk[0]);
  }
  const wide = tall * (0.19 + grain(x, 8) * 0.07);
  const tier = Math.max(3, Math.round(tall / 9));
  for (let r = base; r <= tall; r++) {
    const k = 1 - (r - base) / (tall - base);
    const step = (r - base) % tier;
    const half = Math.round(
      wide * k * (1.12 - (step / tier) * 0.5) + (grain(x + r, y) - 0.5),
    );
    for (let dx = -half; dx <= half; dx++) {
      const u = dx / (half + 0.5);
      let c = u < -0.45 ? s[3] : u < 0.1 ? s[2] : u < 0.62 ? s[1] : s[0];
      if (step === 0) c = u < -0.2 ? s[1] : s[0];
      else if (grain(x + dx, y - r) < 0.2) c = s[1];
      put(f, x + dx, y - r, c);
    }
  }
}

/** A pine: a bare trunk with clumps of needles near the top. */
function pine(f: Pixels, C: Shades, x: number, y: number, tall: number): void {
  const lean = (grain(x, 12) - 0.5) * 0.16;
  for (let r = 0; r < tall * 0.94; r++) {
    const cx = Math.round(x + r * lean);
    put(f, cx, y - r, C.trunk[2]);
    put(f, cx + 1, y - r, C.trunk[0]);
  }
  const clumps = 4 + Math.round(tall / 13);
  for (let k = 0; k < clumps; k++) {
    const r = tall * (0.45 + (0.55 * k) / (clumps - 1));
    const rx = tall * 0.17 * (1.15 - k / clumps) + 2;
    const side = (grain(x + k, 21) - 0.5) * tall * 0.2;
    blob(f, C.pine, x + r * lean + side, y - r, rx, rx * 0.5 + 1, k);
  }
}

/** A rounded clump, lit from the upper left. */
function blob(
  f: Pixels,
  s: RGB[],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x - cx) / rx;
      const v = (y - cy) / ry;
      const g = grain(x, y + seed);
      if (u * u + v * v > 0.8 + g * 0.35) continue;
      const l = -u * 0.5 - v * 0.85 + (g - 0.5) * 0.5;
      put(f, x, y, l > 0.55 ? s[3] : l > 0.05 ? s[2] : l > -0.45 ? s[1] : s[0]);
    }
}

function stem(
  f: Pixels,
  from: [number, number],
  turn: number,
  long: number,
  curl: number,
  s: RGB[],
): void {
  let [x, y] = from;
  let a = turn;
  for (let k = 0; k < long; k++) {
    x += Math.cos(a);
    y -= Math.sin(a);
    a += curl;
    put(f, Math.round(x), Math.round(y), k > long * 0.6 ? s[3] : s[2]);
    put(f, Math.round(x), Math.round(y) + 1, s[1]);
  }
}

function plant(
  f: Pixels,
  C: Shades,
  kind: string,
  x: number,
  y: number,
  tall: number,
): void {
  const g = grain(x, y);
  if (kind === "fir") fir(f, C, x, y, tall);
  else if (kind === "pine") pine(f, C, x, y, tall);
  else if (kind === "palm") {
    for (let r = 0; r < tall; r++) {
      put(f, x, y - r, r % 3 ? C.trunk[2] : C.trunk[1]);
      put(f, x + 1, y - r, C.trunk[0]);
    }
    for (let k = 0; k < 9; k++) {
      const a = (Math.PI * (k + 0.5)) / 9;
      stem(
        f,
        [x, y - tall],
        a,
        tall * 0.42,
        a > Math.PI / 2 ? 0.13 : -0.13,
        C.bush,
      );
    }
  } else if (kind === "spike" || kind === "fern") {
    const s = kind === "fern" ? C.fern : C.spike;
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.12 + (0.76 * k) / 6);
      const curl = kind === "fern" ? (a > Math.PI / 2 ? 0.16 : -0.16) : 0;
      stem(f, [x, y], a, tall * (kind === "fern" ? 1.3 : 1), curl, s);
    }
  } else if (kind === "tuft") {
    for (let k = -2; k <= 2; k++)
      for (let r = 0; r < tall - Math.abs(k); r++)
        put(
          f,
          x + k + (r > 2 ? Math.sign(k) : 0),
          y - r,
          C.bush[k < 0 ? 3 : 2],
        );
  } else if (kind === "flower") {
    for (let r = 0; r < tall; r++) put(f, x, y - r, C.bush[1]);
    const petal = C.petal[Math.floor(g * 4)];
    put(f, x, y - tall, petal);
    put(f, x - 1, y - tall + 1, petal);
    put(f, x + 1, y - tall + 1, petal);
  } else if (kind === "boulder")
    blob(f, C.stone, x, y - tall * 0.35, tall * 0.8, tall * 0.62, 3);
  else if (kind === "snow") {
    for (let dx = -tall; dx <= tall; dx++) {
      const half = Math.round((1 - (dx / tall) ** 2) * (2 + tall * 0.1));
      for (let dy = -half; dy <= half; dy++)
        put(
          f,
          x + dx,
          y + dy,
          dy < 0 ? C.snow[3] : dy === half ? C.snow[1] : C.snow[2],
        );
    }
  } else
    blob(
      f,
      kind === "red" ? C.red : kind === "broom" ? C.broom : C.bush,
      x,
      y - tall * 0.4,
      tall * 0.85,
      tall * 0.62,
      7,
    );
}

/**
 * The ground, left to right, a block of columns at a time: what grows behind
 * the trail, the hillside under it with its rock and brush, and the trail's
 * own line. Yields each finished stretch, so a slow phone paints it in
 * slices while the page stays quick.
 */
export function* paintGround(
  f: Pixels,
  g: Ground,
  w: Pick<Walk, "cover" | "by" | "sea">,
  dark: boolean,
): Generator<[number, number]> {
  const night = (c: RGB) => (dark ? moon(c) : c);
  const C = Object.fromEntries(
    Object.entries(PLANT).map(([k, v]) => [k, v.map((c) => night(hex(c)))]),
  ) as Shades;
  const covers = w.cover.map(([top, name]) => ({
    top,
    ...COVER[name],
    tones: COVER[name].ground.map((c) => night(hex(c))),
    flecks: COVER[name].fleck.map((c) => night(hex(c))),
  }));
  const cover = (x: number) => {
    const at =
      w.by === "way"
        ? (x - EDGE) / CORE + patch(x / 18, 3) * 0.03
        : g.h[Math.min(g.W - 1, Math.max(0, x))] + patch(x / 24, 3) * 60;
    return covers.find((c) => at < c.top) ?? covers[covers.length - 1];
  };
  // Once per column, since every pixel asks.
  const grown = Array.from({ length: g.W }, (_, x) => cover(x));
  const coverAt = (x: number) =>
    grown[Math.min(g.W - 1, Math.max(0, Math.round(x)))];
  const ink = night([34, 30, 26]);
  const block = 48;
  for (let x0 = 0; x0 < g.W; x0 += block) {
    const x1 = Math.min(g.W, x0 + block);
    // Behind the trail.
    for (let x = x0; x < x1; x++) {
      if (g.sea !== null && g.y[x] > g.sea - 2) continue;
      for (const [kind, chance, low, high] of coverAt(x).plants) {
        if (grain(x * 3 + kind.length, kind.charCodeAt(0)) > chance * 0.62)
          continue;
        const u = grain(x, kind.charCodeAt(1));
        plant(
          f,
          C,
          kind,
          x,
          Math.round(g.y[x]) + 1,
          Math.round(low + (high - low) * u * u),
        );
      }
    }
    for (let x = x0; x < x1; x++) {
      const top = Math.round(g.y[x]);
      const rise = g.y[Math.max(0, x - 5)] - g.y[Math.min(g.W - 1, x + 5)];
      for (let y = Math.max(0, top); y < f.H; y++) {
        const d = y - top;
        // One kind of ground runs into the next in fingers, never a line.
        const c = coverAt(
          x + patch(y / 8, x / 90) * 84 + (grain(x, y) - 0.5) * 6,
        );
        // Spurs and gullies run down the face, lit on one side.
        const spur = patch(x / 15 - d / 24, d / 40 + 9) + rise * 0.012;
        let tone = spur > 0.07 ? 2 : spur > -0.13 ? 1 : 0;
        if (d > 62) tone = Math.max(0, tone - 1);
        let col = c.tones[tone];
        const stone = patch(x / 12 + 31, y / 7 + 5);
        if (stone > c.rock) {
          const over = patch(x / 12 + 31, (y - 2) / 7 + 5) > c.rock;
          const s = over ? (tone === 2 ? 2 : 1) : 3;
          col = C.stone[Math.max(0, s - (d > 62 ? 1 : 0))];
          if (c.rock < 0.2) col = mix(col, c.tones[1], 0.45);
        } else if (grain(x, y) < 0.05)
          col = c.flecks[Math.floor(grain(y, x) * c.flecks.length)];
        if (d > 105) col = mix(col, ink, Math.min(0.42, (d - 105) / 130));
        put(f, x, y, col);
      }
      if (g.sea === null || top < g.sea) {
        put(f, x, top, C.trail[3]);
        put(f, x, top + 1, C.trail[grain(x, 2) < 0.25 ? 1 : 2]);
        put(f, x, top + 2, C.trail[0]);
      }
      if (g.sea !== null && x > EDGE + CORE - 40) {
        const s = Math.round(g.sea);
        for (let y = s; y < f.H; y++) {
          if (y < top) {
            const foam = top - y < 3 && grain(x >> 1, 4) > 0.3;
            put(
              f,
              x,
              y,
              foam
                ? C.snow[2]
                : y === s
                  ? C.water[3]
                  : C.water[(x + y * 3) % 7 ? 1 : 2],
            );
          } else break;
        }
      }
    }
    // On the hillside below it, never as high as the trail.
    for (let y = 9; y < 120; y += 4)
      for (let x = x0; x < x1; x += 2) {
        const top = Math.round(g.y[x]);
        if (g.sea !== null && top + y > g.sea - 4) continue;
        for (const [kind, chance, low, high] of coverAt(x).plants) {
          if (grain(x + kind.length * 7, y + kind.charCodeAt(0)) > chance * 0.3)
            continue;
          const tall = Math.min(
            y - 4,
            Math.round(low + (high - low) * grain(y, x) ** 2),
          );
          if (tall < low * 0.7) continue;
          plant(f, C, kind, x, top + y, tall);
        }
      }
    yield [Math.max(0, x0 - 40), Math.min(g.W, x1 + 40)];
  }
}

/* ----------------------------------------------------------- the hiker */

export const HIKER = { W: 26, H: 30, foot: 27, frames: 8 };
export type Pose = number | "stand" | "camera" | "cheer";

/** The hiker, facing right, his feet on row `HIKER.foot`. */
export function drawHiker(f: Pixels, pose: Pose, dark: boolean): void {
  f.d.fill(0);
  const c = (h: string) => (dark ? mix(hex(h), NAVY, 0.28) : hex(h));
  const ink = c("#1d1a18");
  const skin = c("#e3a983");
  const hair = c("#5b3a24");
  const shirt = c("#e9e2d2");
  const shirtLo = c("#c4b9a4");
  const pants = c("#3b4048");
  const pantsLo = c("#272b31");
  const boot = c("#7a4a2b");
  const pack = c("#1f7f86");
  const packLo = c("#15595f");
  const walking = typeof pose === "number";
  const t = walking ? (pose / HIKER.frames) * Math.PI * 2 : 0;
  const bob = walking ? Math.round(Math.abs(Math.sin(t))) : 0;
  const hipX = 12;
  const hipY = 18 - bob + (walking ? 1 : 0);
  const line = (a: number[], b: number[], col: RGB, wide = 1) => {
    const n = Math.max(
      1,
      Math.round(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))),
    );
    for (let i = 0; i <= n; i++)
      for (let k = 0; k < wide; k++)
        put(
          f,
          Math.round(a[0] + ((b[0] - a[0]) * i) / n) + k,
          Math.round(a[1] + ((b[1] - a[1]) * i) / n),
          col,
        );
  };
  const leg = (phase: number, col: RGB) => {
    const swing = walking ? Math.sin(phase) : 0;
    const lift = walking ? Math.max(0, Math.cos(phase)) * 2.4 : 0;
    const foot = [
      hipX + swing * 4.6 + (walking ? 0 : phase),
      HIKER.foot - 1 - lift,
    ];
    const knee = [
      (hipX + foot[0]) / 2 + (walking ? 0.7 + lift * 0.5 : 0),
      (hipY + foot[1]) / 2,
    ];
    line([hipX, hipY], knee, col, 2);
    line(knee, foot, col, 2);
    line([foot[0], foot[1] + 1], [foot[0] + 2, foot[1] + 1], boot);
  };
  const arm = (swing: number, sleeve: RGB) => {
    const s = [hipX + 1, hipY - 7];
    const e = [s[0] + swing * 2 + 0.4, s[1] + 3];
    line(s, e, sleeve, 2);
    line(e, [e[0] + swing * 2 + 1, e[1] + 2.4], skin);
  };
  if (walking) arm(-Math.sin(t), shirtLo);
  leg(walking ? t + Math.PI : -1.6, pantsLo);
  leg(walking ? t : 1.2, pants);
  // Pack, then the body in front of it.
  for (let y = -9; y <= -1; y++)
    for (let x = -5; x <= -1; x++)
      if (!(x === -5 && (y === -9 || y === -1)))
        put(f, hipX + x, hipY + y, x < -3 ? packLo : y === -5 ? packLo : pack);
  for (let y = -8; y <= 0; y++)
    for (let x = 0; x <= 3; x++)
      put(f, hipX + x, hipY + y, x === 0 ? shirtLo : shirt);
  put(f, hipX, hipY - 6, pack);
  put(f, hipX, hipY - 5, pack);
  // His head: brown curls over the back and top.
  const hx = hipX + 1;
  const hy = hipY - 14;
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 4; x++) put(f, hx + x, hy + y, skin);
  for (let x = -1; x <= 3; x++) put(f, hx + x, hy - 1, hair);
  for (let x = 0; x <= 2; x++) put(f, hx + x, hy - 2, hair);
  for (let y = 0; y < 3; y++) put(f, hx - 1, hy + y, hair);
  put(f, hx, hy, hair);
  put(f, hx + 1, hy, hair);
  put(f, hx, hy + 1, hair);
  put(f, hx + 3, hy + 2, ink);
  put(f, hx + 1, hy + 5, skin);
  if (walking) arm(Math.sin(t), shirt);
  else if (pose === "cheer") {
    line([hipX, hipY - 7], [hipX - 4, hipY - 13], shirtLo, 2);
    line([hipX - 4, hipY - 14], [hipX - 5, hipY - 17], skin);
    line([hipX + 3, hipY - 7], [hipX + 7, hipY - 13], shirt, 2);
    line([hipX + 8, hipY - 14], [hipX + 9, hipY - 17], skin);
  } else if (pose === "camera") {
    line([hipX + 2, hipY - 7], [hipX + 5, hipY - 9], shirt, 2);
    line([hipX + 5, hipY - 10], [hipX + 6, hipY - 11], skin);
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) put(f, hx + 4 + x, hy + 1 + y, ink);
    put(f, hx + 7, hy + 2, c("#8a8f98"));
  } else arm(0, shirt);
}
