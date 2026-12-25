/**
 * Paints Sea to Everest's cliff a slice of rows at a time, in whole pixels:
 * the rock, the ledges and what grows on them, the way up, camps, prayer
 * flags and the lines the photos hang from. It runs in a worker (worker.ts)
 * and every slice is painted once, then only slides.
 *
 * Trees, plants and stones are the hiking page's own (hiking-scene.ts).
 */
import { grain } from "../hobbies/how-high-scene";
import {
  PLANT,
  blob,
  patch,
  plant,
  put,
  stem,
  type Pixels,
  type Shades,
} from "../hobbies/hiking-scene";
import { hex, mix, type RGB } from "../hobbies/real-view";
import {
  CAMPS,
  COVERS,
  FLOOR,
  TOP,
  clamp,
  coverAt,
  feetAt,
  ledgesIn,
  rowOf,
  sideAt,
  spineAt,
  trailAt,
  wayAt,
  type Cover,
  type Ledge,
  type Perch,
  type Shape,
} from "./world";

/** Rows in a slice. */
export const SLICE = 128;
/** Anything with this alpha is a light: night doesn't dim it. */
export const LIT = 240;

/** A line photos hang from, or prayer flags: art px, rows from the summit. */
export interface Line {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  sag: number;
  kind: "rope" | "flags";
}

const C = Object.fromEntries(
  Object.entries(PLANT).map(([k, v]) => [k, v.map(hex)]),
) as unknown as Shades;

interface Tones extends Omit<Cover, "rock" | "turf" | "flecks"> {
  rock: RGB[];
  turf: RGB[];
  flecks: RGB[];
}
const T: Tones[] = COVERS.map((c) => ({
  ...c,
  rock: c.rock.map(hex),
  turf: c.turf.map(hex),
  flecks: c.flecks.map(hex),
}));
const JUNGLE = ["#143a1e", "#1f5a2a", "#33803a", "#5cab4c"].map(hex);
const LEAF = ["#1b4a26", "#2c7038", "#48984a", "#83c461"].map(hex);
const WEED = ["#3c3f1c", "#5c5c26", "#7f7c35", "#a89f4d"].map(hex);
const ICE = ["#6f9fce", "#a5c8e6", "#d9eafa", "#ffffff"].map(hex);
const INK: RGB = [24, 20, 22];

function glow(f: Pixels, x: number, y: number, c: RGB): void {
  put(f, x, y, c);
  const r = y - (f.y0 ?? 0);
  if (x >= 0 && r >= 0 && x < f.W && r < f.H) f.d[(r * f.W + x) * 4 + 3] = LIT;
}

/* ------------------------------------------------------------ the rock */

/** Which chip of a broken face a pixel is on, and how near its edge. */
function chip(x: number, y: number, w: number, h: number) {
  const i = Math.floor(x / w);
  const j = Math.floor(y / h);
  let best = 1e9;
  let next = 1e9;
  let id = 0;
  let high = 0;
  for (let b = j - 1; b <= j + 1; b++)
    for (let a = i - 1; a <= i + 1; a++) {
      const dx = (a + 0.15 + grain(a, b) * 0.7) * w - x;
      const dy = ((b + 0.15 + grain(b, a + 71) * 0.7) * h - y) * (w / h);
      const d =
        Math.abs(dx) +
        Math.abs(dy) * 0.9 +
        Math.max(Math.abs(dx), Math.abs(dy)) * 0.5;
      if (d < best) {
        next = best;
        best = d;
        id = a * 131 + b * 977;
        high = dy;
      } else if (d < next) next = d;
    }
  return { id, edge: next - best, high: high / w };
}

/** How lit the rock is at a pixel, 0 to 3, `u` from its lit edge (0) to its dark one (1). */
function lightOn(face: Cover["face"], x: number, y: number, u: number): number {
  const turn = 2.35 - u * 1.75;
  const big = patch(x / 26, y / 34) * 1.7;
  if (face === "strata") {
    const w = y + patch(x / 44, 3) * 16 + patch(x / 13, y / 40) * 5;
    const j = Math.floor(w / 9 + patch(3, w / 60) * 0.6);
    const into = w / 9 + patch(3, w / 60) * 0.6 - j;
    const block = chip(x, w, 21, 9);
    if (into > 0.86) return 0;
    if (block.edge < 0.8 && grain(block.id, 4) > 0.45) return 0;
    const lip = into < 0.18 ? 0.9 : into > 0.66 ? -0.55 : 0;
    return (
      turn +
      big * 0.7 +
      lip +
      (grain(j, 17) - 0.5) * 1.1 +
      (grain(block.id, 5) - 0.5) * 0.7
    );
  }
  if (face === "columns") {
    const lean = x + patch(x / 60, y / 90) * 18;
    const i = Math.floor(lean / 8);
    const into = lean / 8 - i;
    const snapAt = (y + grain(i, 3) * 60) / (22 + grain(i, 8) * 26);
    const j = Math.floor(snapAt);
    if (into > 0.86) return 0;
    if (snapAt - j > 0.94) return 0;
    return (
      turn +
      big * 0.8 +
      (into < 0.24 ? 0.8 : into > 0.6 ? -0.7 : 0) +
      (grain(i, j + 5) - 0.5) * 1.1
    );
  }
  if (face === "ice") {
    const flute = patch(x / 5 + patch(y / 40, 2) * 3, y / 46) * 2.4;
    const split = patch(x / 34, y / 10 + 40);
    if (split > 0.31) return split > 0.36 ? 0 : 1;
    return turn + 0.65 + flute + big * 0.4;
  }
  const big1 = chip(x + patch(y / 9, 4) * 3, y, 17, 14);
  const small = chip(x, y, 7, 6);
  if (big1.edge < 1.1) return big1.high > 0 ? 0 : 0.4;
  const tilt =
    (grain(big1.id, 2) - 0.5) * 1.7 +
    (big1.high > 0.12 ? 0.55 : big1.high < -0.2 ? -0.5 : 0);
  const facet =
    grain(small.id, 6) > 0.52 ? (grain(small.id, 9) - 0.5) * 1.1 : 0;
  return turn + big + tilt + facet;
}

/* ------------------------------------------------------ what grows here */

function weed(f: Pixels, x: number, y: number, tall: number): void {
  const s = grain(x, y) > 0.5 ? WEED : C.fern;
  for (let r = 0; r < tall; r++) {
    const cx = Math.round(x + Math.sin(r / 5 + x) * 1.6 + r * 0.06);
    put(f, cx, y - r, s[1]);
    if (r % 4 < 2) {
      const side = r % 8 < 4 ? 1 : -1;
      put(f, cx + side, y - r, s[2]);
      put(f, cx + side * 2, y - r - 1, s[3]);
    }
  }
}

function leafy(f: Pixels, x: number, y: number, tall: number): void {
  // A big-leaved plant: a few broad blades off one foot.
  for (let k = 0; k < 5; k++) {
    const a = Math.PI * (0.16 + 0.17 * k);
    const long = tall * (0.8 + grain(x, k) * 0.4);
    for (let r = 0; r < long; r++) {
      const px = x + Math.cos(a) * r;
      const py = y - Math.sin(a) * r + (r * r) / (long * 3.2);
      const half = Math.sin((r / long) * Math.PI) * 2;
      for (let d = -half; d <= half; d++)
        put(
          f,
          Math.round(px),
          Math.round(py + d),
          LEAF[d < 0 ? 3 : r % 3 ? 2 : 1],
        );
    }
  }
}

function jungleTree(f: Pixels, x: number, y: number, tall: number): void {
  const lean = (grain(x, 15) - 0.5) * 0.3;
  for (let r = 0; r < tall * 0.8; r++) {
    const cx = Math.round(x + r * lean);
    put(f, cx, y - r, C.trunk[2]);
    put(f, cx + 1, y - r, C.trunk[0]);
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    blob(
      f,
      JUNGLE,
      x + lean * tall * 0.8 + Math.cos(a) * tall * 0.24,
      y - tall * 0.82 + Math.sin(a) * tall * 0.12,
      tall * 0.2,
      tall * 0.13,
      k + x,
    );
  }
  blob(
    f,
    JUNGLE,
    x + lean * tall * 0.8,
    y - tall * 0.88,
    tall * 0.26,
    tall * 0.17,
    x,
  );
}

function cairn(f: Pixels, x: number, y: number, tall: number): void {
  let r = y;
  for (let k = 0; r > y - tall; k++) {
    const h = 2 + Math.round(grain(x + k, 3) * 1.4);
    const half = Math.max(
      1,
      (1 - (y - r) / tall) * tall * 0.36 + grain(k, x) * 1.6,
    );
    const shift = (grain(x, k + 9) - 0.5) * 2;
    for (let dy = 0; dy < h; dy++)
      for (let dx = -half; dx <= half; dx++)
        put(
          f,
          Math.round(x + dx + shift),
          r - dy,
          C.stone[dy === h - 1 ? 3 : dx > half * 0.3 ? 1 : 2],
        );
    r -= h;
  }
}

function serac(f: Pixels, x: number, y: number, tall: number): void {
  const wide = tall * 0.34;
  for (let r = 0; r <= tall; r++) {
    const k = r / tall;
    const half =
      wide * (1 - k ** 2.2) + (grain(x, Math.floor(r / 4)) - 0.5) * 2;
    const lean = k * tall * (grain(x, 5) - 0.5) * 0.4;
    for (let d = -half; d <= half; d++) {
      const u = d / (half + 0.1);
      put(
        f,
        Math.round(x + d + lean),
        y - r,
        ICE[u < -0.35 ? 3 : u < 0.25 ? 2 : u < 0.7 ? 1 : 0],
      );
    }
  }
}

function grow(
  f: Pixels,
  kind: string,
  x: number,
  y: number,
  tall: number,
): void {
  if (kind === "weed") weed(f, x, y, tall);
  else if (kind === "leaf") leafy(f, x, y, tall);
  else if (kind === "jungle") jungleTree(f, x, y, tall);
  else if (kind === "cairn") cairn(f, x, y, tall);
  else if (kind === "serac") serac(f, x, y, tall);
  else if (kind === "anemone") {
    for (let d = -2; d <= 2; d++) {
      put(f, x + d, y - tall, hex(d % 2 ? "#e8b0a0" : "#c9566a"));
      if (Math.abs(d) < 2)
        for (let r = 0; r < tall; r++)
          put(f, x + d, y - r, hex(d < 0 ? "#b8485e" : "#8f3049"));
    }
  } else plant(f, C, kind, x, y, tall);
}

/** Hanging from an overhang at (x, y). */
function hang(
  f: Pixels,
  kind: string,
  x: number,
  y: number,
  long: number,
): void {
  if (kind === "ice") {
    for (let r = 0; r < long * 0.6; r++) {
      const half = (1 - r / (long * 0.6)) * 1.8;
      for (let d = 0; d <= half; d++) put(f, x + d, y + r, ICE[d ? 1 : 3]);
    }
    return;
  }
  const s = kind === "weed" ? WEED : C.fern;
  for (let r = 0; r < long; r++) {
    const cx = Math.round(x + Math.sin(r / 7 + x) * 1.2);
    put(f, cx, y + r, s[r % 5 ? 1 : 2]);
    if (r % 5 === 2) {
      put(f, cx + 1, y + r, s[3]);
      put(f, cx + 1, y + r + 1, s[2]);
    }
    if (r % 5 === 4) {
      put(f, cx - 1, y + r, s[2]);
      put(f, cx - 1, y + r + 1, s[1]);
    }
  }
}

/* ------------------------------------------------ what people left there */

const FLAGS = ["#2f66c4", "#f2f0e6", "#d23a2e", "#3a9a4a", "#efc12f"].map(hex);
const TENTS: RGB[][] = [
  ["#7a3a08", "#c8660f", "#f0921f", "#ffc05a"].map(hex),
  ["#7a5a05", "#c9970f", "#f0c02a", "#ffe07a"].map(hex),
  ["#5a1512", "#9c2a20", "#d2453a", "#f07a62"].map(hex),
];

function tent(f: Pixels, x: number, y: number, half: number, s: RGB[]): void {
  const tall = Math.round(half * 0.86);
  for (let dx = -half; dx <= half; dx++) {
    const top = Math.round(
      Math.sqrt(Math.max(0, 1 - (dx / (half + 0.6)) ** 2)) * tall,
    );
    for (let r = 0; r <= top; r++) {
      const u = dx / half;
      const seam =
        Math.abs(u) > 0.46 && Math.abs(Math.abs(u) - 0.5 - r * 0.012) < 0.07;
      const door =
        Math.abs(dx - half * 0.18) < (1 - r / (tall * 0.74)) * half * 0.34;
      if (door) glow(f, x + dx, y - r, r < 2 ? s[2] : [255, 226, 138]);
      else if (seam) put(f, x + dx, y - r, s[0]);
      else put(f, x + dx, y - r, s[u < -0.42 ? 3 : u < 0.2 ? 2 : 1]);
    }
  }
  for (const k of [-1, 1])
    for (let r = 0; r < 5; r++) put(f, x + k * (half + 1 + r), y - 4 + r, s[1]);
}

function chorten(f: Pixels, x: number, y: number): void {
  const white = ["#a9a18e", "#d3ccba", "#f2eee2", "#ffffff"].map(hex);
  const box = (cx: number, base: number, half: number, h: number, s: RGB[]) => {
    for (let r = 0; r < h; r++)
      for (let d = -half; d <= half; d++)
        put(
          f,
          cx + d,
          base - r,
          s[r === h - 1 ? 3 : d < -half * 0.4 ? 3 : d < half * 0.4 ? 2 : 1],
        );
  };
  box(x, y, 11, 6, white);
  box(x, y - 6, 9, 3, white);
  box(x, y - 9, 7, 3, white);
  for (let r = 0; r < 10; r++) {
    const half = Math.round(7 * Math.sqrt(1 - ((r - 3) / 7.4) ** 2));
    for (let d = -half; d <= half; d++)
      put(
        f,
        x + d,
        y - 12 - r,
        white[d < -half * 0.3 ? 3 : d < half * 0.45 ? 2 : 1],
      );
  }
  box(x, y - 21, 3, 3, white);
  const gold = ["#7a5a12", "#b98c1c", "#e7bb3a", "#fbe08a"].map(hex);
  for (let r = 0; r < 11; r++) {
    const half = Math.round(2.4 * (1 - r / 11));
    for (let d = -half; d <= half; d++)
      put(f, x + d, y - 24 - r, gold[r % 2 ? 1 : d < 0 ? 3 : 2]);
  }
}

/** A line between two points, `sag` px low in its middle. */
export function hangLine(f: Pixels, l: Line): void {
  const n = Math.max(1, Math.round(Math.abs(l.x1 - l.x0)));
  const dir = Math.sign(l.x1 - l.x0) || 1;
  let last = Math.round(l.y0);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.round(l.x0) + i * dir;
    const y = Math.round(l.y0 + (l.y1 - l.y0) * t + 4 * l.sag * t * (1 - t));
    for (let q = Math.min(last, y); q <= Math.max(last, y); q++) {
      put(f, x, q, l.kind === "flags" ? [70, 58, 52] : [58, 44, 34]);
      if (l.kind === "rope")
        put(f, x, q - 1, i % 3 ? [196, 166, 120] : [150, 118, 78]);
    }
    last = y;
    if (l.kind === "flags" && i % 8 < 6 && i > 2 && i < n - 2) {
      const c = FLAGS[Math.floor(i / 8) % 5];
      const flap = Math.round(Math.sin(i * 0.7) * 0.8);
      for (let r = 1; r <= 7; r++) {
        if (r === 7 && i % 8 > 2) continue;
        put(
          f,
          x + (r > 4 ? flap : 0),
          y + r,
          i % 8 === 5
            ? mix(c, INK, 0.3)
            : i % 8 === 0
              ? mix(c, [255, 255, 255], 0.3)
              : c,
        );
      }
    }
  }
}

/* ------------------------------------------------------------ the cliff */

export interface Cliff {
  shape: Shape;
  /** The height a row stands for. */
  ft: (row: number) => number;
  spine: (ft: number, row: number) => { c: number; half: number };
  /** Sets one cliff's noise apart from another's. */
  seed: number;
  /** The one he climbs has the way up, camps and the photos' lines. */
  climbed: boolean;
  lines: Line[];
  /** Ledges put there for an animal to stand on. */
  perches?: Perch[];
}

/** The cliff he climbs. */
export const mainCliff = (shape: Shape, lines: Line[]): Cliff => ({
  shape,
  ft: (row) => feetAt(row, shape.U),
  spine: (ft) => spineAt(ft, shape),
  seed: 0,
  climbed: true,
  lines,
});

/** How fast the cliff across the way slides, against the near one. */
export const BACK_PACE = 0.46;

/** The one across the way, at the far edge of the screen, for depth. */
export const backCliff = (shape: Shape): Cliff => ({
  shape,
  ft: (row) => TOP - (row * shape.U) / BACK_PACE,
  spine: (ft, row) => {
    const side = shape.phone ? 0 : sideAt(ft);
    const half = shape.W * (shape.phone ? 0.1 : 0.085);
    // It stands back off the screen while his crosses over, and at the top.
    const gone = Math.max(
      clamp((ft - 26400) / 900, 0, 1),
      clamp(1.5 - Math.abs(side - 0.5) * 3, 0, 1),
    );
    const out =
      shape.W * 0.02 + half * 2.4 * gone + Math.sin(row / 71) * half * 0.35;
    return { c: side < 0.5 ? shape.W + out : -out, half };
  },
  seed: 5000,
  climbed: false,
  lines: [],
});

interface Edge {
  l: number;
  r: number;
  c: number;
  half: number;
}

const rough = (row: number, seed: number) =>
  patch(Math.floor(row / 3) / 2.2, seed) * 7 + patch(row / 21, seed + 4) * 13;

const reach = (l: Ledge, row: number) => {
  const d = row - l.row;
  const long = l.out * 1.15 + 9;
  return d < 0 || d > long ? 0 : l.out * (1 - d / long) ** 1.25;
};

export function paintCliff(f: Pixels, k: Cliff): void {
  const y0 = f.y0 ?? 0;
  const y1 = y0 + f.H;
  const { shape: s } = k;
  const camps: (Ledge & { camp?: (typeof CAMPS)[number]; bare?: boolean })[] =
    k.climbed
      ? CAMPS.filter((c) => c.kind !== "flags").map((camp) => {
          const side = s.phone || sideAt(camp.ft) < 0.5 ? 1 : -1;
          return {
            row: Math.round(rowOf(camp.ft, s.U)),
            side,
            out: s.phone ? 26 : 52,
            seed: 0.9,
            camp,
          };
        })
      : [];
  for (const p of k.perches ?? [])
    if (p.out) camps.push({ ...p, seed: 0.5, bare: true });
  const all = [
    ...ledgesIn(y0 - 110, y1 + 110, k.climbed ? s : { ...s, U: s.U * 3 })
      .filter((l) => k.ft(l.row) < TOP - 260)
      .filter(
        (l) =>
          !camps.some((c) => Math.abs(c.row - l.row) < 40 && c.side === l.side),
      )
      .map((l) => (k.climbed ? l : { ...l, out: l.out * 0.7 })),
    ...camps.filter((c) => c.row > y0 - 110 && c.row < y1 + 110),
  ].sort((a, b) => a.row - b.row) as typeof camps;

  const edges = new Map<number, Edge>();
  const edgeAt = (row: number): Edge => {
    let e = edges.get(row);
    if (e) return e;
    const ft = k.ft(row);
    const { c, half } = k.spine(ft, row);
    const thin = clamp(half / 30, 0.12, 1);
    let l = c - half + rough(row, k.seed + 1) * thin;
    let r = c + half + rough(row, k.seed + 9) * thin;
    for (const g of all) {
      const out = reach(g, row) * (g.camp || g.bare ? 1 : thin);
      if (g.side < 0) l -= out;
      else r += out;
    }
    if (half <= 0) l = r = -99;
    e = { l: Math.round(l), r: Math.round(r), c, half };
    edges.set(row, e);
    return e;
  };

  // The rock itself, and turf creeping over it.
  for (let row = y0; row < y1; row++) {
    const { l, r, half } = edgeAt(row);
    if (half <= 0) continue;
    const ft = k.ft(row);
    if (ft > TOP) continue;
    const wide = Math.max(8, r - l);
    for (let x = Math.max(0, l); x <= Math.min(f.W - 1, r); x++) {
      const X = x + k.seed;
      const t =
        T[
          coverAt(
            ft + (patch(X / 20, row / 13) + patch(X / 5, row / 4) * 0.4) * 190,
          )
        ];
      const u = (x - l) / wide;
      const lit = lightOn(t.face, X, row, u);
      const g = grain(X, row);
      let col =
        t.rock[
          clamp(Math.floor(lit + (g > 0.94 ? 0.6 : g < 0.05 ? -0.6 : 0)), 0, 3)
        ];
      const over =
        patch(X / 13 + 7, row / 8) + patch(X / 34, row / 23 + 5) * 0.8;
      if (over > 0.5 - t.creep * 0.72 && lit > 0.35)
        col =
          t.turf[
            clamp(
              Math.floor(
                lit +
                  (over > 0.62 - t.creep * 0.72 ? 0.3 : -0.8) +
                  (g - 0.5) * 0.9,
              ),
              0,
              3,
            )
          ];
      else if (g > 0.984)
        col = t.flecks[Math.floor(grain(row, X) * t.flecks.length)];
      if (x >= r - 1) col = mix(col, INK, 0.45);
      else if (x === l) col = mix(col, [255, 255, 255], 0.16);
      put(f, x, row, col);
    }
  }

  // The sea floor, all the way across.
  if (k.climbed) {
    const floor = rowOf(FLOOR, s.U);
    if (y1 > floor - 90)
      for (let x = 0; x < f.W; x++) {
        const top = Math.round(
          floor + patch(x / 40, 2) * 9 + patch(x / 11, 6) * 3,
        );
        for (let row = Math.max(y0, top); row < y1; row++) {
          const d = row - top;
          const ripple = Math.sin(row * 1.1 + patch(x / 60, row / 14) * 7);
          put(
            f,
            x,
            row,
            T[0].turf[
              clamp(
                Math.floor((d < 2 ? 3 : ripple > 0.4 ? 2 : 1) - d / 60),
                0,
                3,
              )
            ],
          );
        }
        if (grain(x, 77) < 0.09)
          grow(f, "weed", x, top + 1, 14 + Math.round(grain(x, 78) * 44));
        if (grain(x, 79) < 0.03)
          grow(f, "boulder", x, top + 2, 5 + Math.round(grain(x, 80) * 12));
      }
  }

  // Shelves in the face, with something small on them.
  const cell = 24;
  for (let j = Math.floor(y0 / cell) - 1; j <= Math.ceil(y1 / cell) + 1; j++)
    for (const half of [-1, 1]) {
      const seed = grain(j, 60 + half + k.seed);
      const row = Math.round((j + grain(j, 63 + half) * 0.8) * cell);
      const e = edgeAt(row);
      const ft = k.ft(row);
      if (e.half < 20 || ft > TOP - 120 || (k.climbed && ft < FLOOR + 30))
        continue;
      const t = T[coverAt(ft)];
      // Snow lies on fewer of them, or the face turns to polka dots.
      if (seed < (ft > 16000 ? 0.6 : 0.36)) continue;
      const way = k.climbed ? trailAt(ft, s) : -99;
      const from = half < 0 ? e.c - e.half + 3 : k.climbed ? way + 11 : e.c;
      const to = half < 0 ? (k.climbed ? way - 11 : e.c) : e.c + e.half - 3;
      const wide = Math.min(to - from, 9 + seed * 26);
      if (wide < 8) continue;
      const x0 = Math.round(from + (to - from - wide) * grain(j, 66 + half));
      for (let x = x0; x < x0 + wide; x++) {
        const in_ = Math.min(x - x0, x0 + wide - x);
        const deep =
          Math.min(t.deep, 1 + in_ * 0.7) + (grain(x, row) > 0.7 ? 1 : 0);
        const lift = Math.round(patch(x / 6, row) * 2);
        for (let d = 0; d < deep; d++)
          put(f, x, row + lift + d, t.turf[d === 0 ? 3 : d < deep - 1 ? 2 : 1]);
        put(f, x, row + lift + Math.ceil(deep), t.rock[0]);
        put(
          f,
          x,
          row + lift + Math.ceil(deep) + 1,
          mix(t.rock[0], t.rock[1], 0.5),
        );
      }
      for (let x = x0 + 2; x < x0 + wide - 2; x += 2)
        for (const [kind, chance, low, high] of t.plants) {
          if (high > 26 && seed < 0.86) continue;
          if (
            grain(x * 5 + kind.length, row + kind.charCodeAt(0)) >
            chance * 0.75
          )
            continue;
          const tall =
            low + (Math.min(high, 26) - low) * grain(x, row + 3) ** 2;
          grow(f, kind, x, row + 1, Math.round(tall));
          break;
        }
    }

  // A shelf for an animal that looks out from the face.
  for (const p of k.perches ?? []) {
    if (p.out || p.row < y0 - 20 || p.row > y1 + 4) continue;
    const t = T[coverAt(k.ft(p.row))];
    const to = Math.round(trailAt(k.ft(p.row), s) - 7);
    for (let x = 0; x < to; x++) {
      const deep = t.deep + 1 + Math.round(grain(x, p.row) * 2);
      for (let d = 0; d < deep; d++)
        put(f, x, p.row + d, t.turf[d === 0 ? 3 : d < deep - 1 ? 2 : 1]);
      put(f, x, p.row + deep, INK);
    }
  }

  // The ledges: turf on top, trees along them, and what hangs underneath.
  for (const g of all) {
    const e = edgeAt(g.row);
    const ft = k.ft(g.row);
    if (e.half <= 4 || ft > TOP - 200) continue;
    const t = T[coverAt(ft)];
    const base = g.side < 0 ? e.c - e.half : e.c + e.half;
    const tip = g.side < 0 ? e.l : e.r;
    const [x0, x1] =
      g.side < 0 ? [tip, Math.round(base + 12)] : [Math.round(base - 12), tip];
    const under = t.hangs;
    if (under)
      for (let x = x0 + 3; x < x1 - 8; x += 3)
        if (grain(x, g.row + 8) < 0.34) {
          let row = g.row + 2;
          while (row < g.row + 60) {
            const q = edgeAt(row);
            if (x < q.l || x > q.r) break;
            row++;
          }
          hang(f, under, x, row - 1, 5 + grain(x, g.row) * 26);
        }
    for (let x = x0; x <= x1; x++) {
      const lift = Math.round(patch(x / 9, g.row) * 2.4);
      const deep = t.deep + Math.round(grain(x, g.row) * 2.4);
      for (let d = 0; d < deep; d++)
        put(
          f,
          x,
          g.row + lift + d,
          t.turf[d === 0 ? 3 : d < deep * 0.6 ? 2 : 1],
        );
      put(f, x, g.row + lift + deep, mix(t.rock[0], INK, 0.3));
    }
    if (g.camp) {
      const mid = Math.round((base + tip) / 2) + g.side * 2;
      if (g.camp.kind === "chorten") chorten(f, mid, g.row);
      else {
        const half = s.phone ? 7 : 10;
        const n = s.phone ? 1 : 2;
        for (let i = 0; i < n; i++)
          tent(
            f,
            mid + (i - (n - 1) / 2) * (half * 2 + 6),
            g.row + 1,
            half,
            TENTS[(g.row + i) % 3],
          );
      }
      continue;
    }
    if (g.bare) continue;
    for (let x = x0 + 2; x < x1 - 1; x++) {
      const lift = Math.round(patch(x / 9, g.row) * 2.4);
      for (const [kind, chance, low, high] of t.plants) {
        if (
          grain(x * 3 + kind.length, g.row + kind.charCodeAt(0)) >
          chance * 0.8
        )
          continue;
        const u = grain(x, g.row + kind.charCodeAt(1));
        grow(
          f,
          kind,
          x,
          g.row + lift + 1,
          Math.round(low + (high - low) * u * u * (s.phone ? 0.7 : 1)),
        );
        break;
      }
    }
  }

  if (!k.climbed) return;
  for (const line of k.lines)
    if (
      Math.max(line.y0, line.y1) + line.sag + 12 >= y0 &&
      Math.min(line.y0, line.y1) - 4 < y1
    )
      hangLine(f, line);
  wayUp(f, s, y0, y1);
  if (y0 < 40) summit(f, s);
}

/** The way he climbs: stairs, roots, ladders and fixed rope. */
function wayUp(f: Pixels, s: Shape, y0: number, y1: number): void {
  const wood = ["#4a3220", "#74502f", "#a37745", "#cda163"].map(hex);
  const metal = ["#4b5057", "#7c838c", "#b3bac2", "#e6ebef"].map(hex);
  const rope: RGB[] = [hex("#8f2f1c"), hex("#e2552e"), hex("#ff8f5a")];
  for (let row = y0 - 8; row < y1 + 8; row++) {
    const ft = feetAt(row, s.U);
    if (ft < -40 || ft > TOP) continue;
    const x = Math.round(trailAt(ft, s));
    const way = wayAt(ft);
    const t = T[coverAt(ft)];
    if (way === "ladder") {
      const m = ft > 14000 ? metal : wood;
      const x2 = x;
      for (const side of [-5, 5]) {
        put(f, x2 + side, row, m[side < 0 ? 3 : 1]);
        put(f, x2 + side + 1, row, m[0]);
      }
      if (row % 4 === 0)
        for (let d = -4; d <= 5; d++) put(f, x2 + d, row, m[d < 0 ? 3 : 2]);
      if (row % 4 === 1)
        for (let d = -4; d <= 5; d++) put(f, x2 + d, row, m[0]);
    } else if (way === "steps" || way === "roots") {
      if (row % 5) continue;
      const roots = way === "roots";
      const half = roots ? 5 : 6;
      const at = x + Math.round((grain(row, 31) - 0.5) * 3);
      const lit = roots ? wood[3] : mix(t.rock[3], [255, 255, 255], 0.25);
      const mid = roots ? wood[2] : t.rock[3];
      for (let d = -half; d <= half; d++) {
        const bend = roots ? Math.round(Math.sin((d + row) / 2.6) * 0.9) : 0;
        put(f, at + d, row + bend, lit);
        put(f, at + d, row + 1 + bend, mid);
        put(
          f,
          at + d,
          row + 2 + bend,
          d > half - 2 ? INK : mix(t.rock[0], INK, 0.4),
        );
      }
    } else if (way === "rope") {
      const side = row % 10 < 5 ? -3 : 3;
      if (row % 5 === 0)
        for (let d = -1; d <= 1; d++) {
          put(f, x + side + d, row, t.turf[0]);
          put(f, x + side + d, row + 1, mix(t.turf[0], t.rock[0], 0.5));
          put(f, x + side + d, row + 2, t.turf[3]);
        }
      const rx = x + 7 + Math.round(Math.sin(row / 11) * 1.4);
      put(f, rx, row, rope[row % 4 ? 1 : 2]);
      put(f, rx + 1, row, rope[0]);
      if (row % 46 === 0)
        for (let d = 0; d < 4; d++) {
          put(f, rx + d - 1, row, metal[3]);
          put(f, rx + d - 1, row + 1, metal[0]);
        }
    }
  }
}

/** The top: snow, a pole and prayer flags. */
function summit(f: Pixels, s: Shape): void {
  const top = 0;
  const { c } = spineAt(TOP - 2, s);
  const x = Math.round(c);
  for (let d = -9; d <= 9; d++) {
    const drop = Math.round((d / 4.2) ** 2 * 0.9);
    for (let r = 0; r < 7; r++)
      put(
        f,
        x + d,
        top + drop + r,
        T[T.length - 1].turf[r === 0 ? 3 : d > 3 ? 1 : 2],
      );
  }
  const px = x + (s.phone ? 12 : 15);
  for (let r = -24; r < 10; r++) {
    put(f, px, top + r, [176, 184, 194]);
    put(f, px + 1, top + r, [96, 102, 112]);
  }
  for (const [ex, ey] of [
    [px + (s.phone ? 46 : 74), 40],
    [px - (s.phone ? 44 : 80), 46],
  ])
    hangLine(f, {
      x0: px,
      y0: top - 22,
      x1: ex,
      y1: ey,
      sag: 7,
      kind: "flags",
    });
  stem(f, [px, top - 24], 0.2, 1, 0, C.snow);
}

/* ------------------------------------------------ clouds and tree crowns */

/** One pile of cloud, lit from the upper left, flat underneath. */
export function paintCloud(f: Pixels, seed: number): void {
  const pale = ["#b9c8de", "#d3deed", "#eaf0f8", "#ffffff"].map(hex);
  const puffs: [number, number, number][] = [];
  const base = f.H - 5;
  const n = Math.max(4, Math.round(f.W / 14));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const arch = Math.sin(t * Math.PI) ** 0.7;
    const r = Math.max(
      4,
      arch * f.H * 0.46 * (0.62 + grain(seed + i, 1) * 0.5),
    );
    puffs.push([
      f.W * (0.06 + t * 0.88),
      base - r * (0.5 + grain(seed + i, 2) * 0.7),
      r,
    ]);
  }
  for (let y = 0; y < f.H; y++)
    for (let x = 0; x < f.W; x++) {
      let best = -1;
      let tone = 0;
      for (const [cx, cy, r] of puffs) {
        const dx = (x - cx) / r;
        const dy = (y - cy) / (r * 0.86);
        const d = dx * dx + dy * dy;
        if (d > 1 || y > base + 1) continue;
        const z = Math.sqrt(1 - d) * r + cy * 0.12;
        if (z > best) {
          best = z;
          tone = -dx * 0.5 - dy * 1.05 + 0.25;
        }
      }
      if (best < 0) continue;
      const low = (y - base + f.H * 0.4) / (f.H * 0.4);
      const v = tone - Math.max(0, low) * 0.9 + (((x + y) % 2) - 0.5) * 0.22;
      put(f, x, y, pale[v > 0.62 ? 3 : v > 0.05 ? 2 : v > -0.5 ? 1 : 0]);
    }
}

/** The roof of the forest: crowns packed right across the screen. */
export function paintCanopy(f: Pixels, seed: number): void {
  const rows = 6;
  for (let j = 0; j < rows; j++)
    for (let x = -10; x < f.W + 20; x += 17) {
      const X = x + (j % 2) * 9 + (grain(x + seed, j) - 0.5) * 9;
      const r = 11 + grain(x + seed, j + 20) * 10;
      const y =
        18 + j * ((f.H - 40) / (rows - 1)) + (grain(x, j + 40) - 0.5) * 12;
      const s = grain(x + seed, j + 60) > 0.35 ? JUNGLE : C.bush;
      blob(f, s, X, y, r, r * 0.72, j + x + 300);
      if (grain(x + seed, j + 80) > 0.8)
        for (let k = 0; k < 4; k++)
          blob(
            f,
            C.red,
            X + (grain(k, x) - 0.5) * r,
            y - r * 0.4 + k,
            1.6,
            1.3,
            k,
          );
    }
  // Leaves thin out at the top and the bottom.
  for (let x = 0; x < f.W; x++) {
    const up = 10 + patch((x + seed) / 9, 1) * 16;
    const down = f.H - 12 + patch((x + seed) / 8, 3) * 18;
    for (let y = 0; y < f.H; y++)
      if (y < up - 4 || y > down + 4) f.d[(y * f.W + x) * 4 + 3] = 0;
  }
}

/** Kelp: a long stalk with broad blades hanging off it, each from a float. */
export function paintKelp(f: Pixels, seed: number): void {
  const stalk = ["#3a3f16", "#646a24", "#959a3e"].map(hex);
  const blade = ["#3f4a18", "#5d6c26", "#84923a", "#b1b95f"].map(hex);
  const mid = f.W / 2;
  const at = (y: number) => mid + Math.sin(y / 23 + seed) * 4 * (1 - y / f.H);
  for (let y = 4; y < f.H; y += 8) {
    const side = (y / 8) % 2 ? 1 : -1;
    const long =
      (12 + grain(seed + y, 4) * 8) * (0.55 + 0.45 * Math.min(1, y / 50));
    const droop = 0.45 + grain(seed + y, 9) * 0.5;
    for (let r = 0; r < long; r++) {
      const t = r / long;
      const x = at(y) + side * (2 + r * (1 - t * 0.25));
      const top = y - Math.sin(t * Math.PI * 0.7) * 5 + t * t * long * droop;
      const thick = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 3.4 + 0.6;
      for (let d = 0; d < thick; d++)
        put(
          f,
          Math.round(x),
          Math.round(top + d),
          blade[d < 1 ? 3 : d > thick - 1.4 ? 0 : (r + y) % 5 ? 2 : 1],
        );
    }
    put(f, Math.round(at(y) + side * 2), y, stalk[2]);
    put(f, Math.round(at(y) + side * 2), y + 1, stalk[1]);
  }
  for (let y = 0; y < f.H; y++) {
    put(f, Math.round(at(y)), y, stalk[2]);
    put(f, Math.round(at(y)) + 1, y, stalk[0]);
  }
}
