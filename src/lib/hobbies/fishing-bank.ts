/**
 * The bank you fish from, painted once in whole pixels: the sky, what's
 * across the water (the real view from it, scripts/build-fishing-views.mjs),
 * the water with that reflected in it, and the front cut away to show what's
 * under the surface. fishing-cast.ts moves everything else on top of it.
 *
 * It's painted in short slices, so the fish leaping on the map above it
 * never waits. The hiking page's sky, trees and rocks are reused as they are.
 */
import {
  PLANT,
  blob,
  paintSky,
  patch,
  plant,
  put,
  stem,
  type Pixels,
  type RGB,
  type Shades,
} from "./hiking-scene";
import { grain } from "./how-high-scene";
import { hex, mix, moon, paintKinds } from "./real-view";
import type { Bank } from "./fishing-banks";

export type { Pixels, RGB };

/** Where everything sits in a frame `W` by `H`, scene px. */
export interface Lay {
  W: number;
  H: number;
  /** Where the far water meets what's across it. */
  horizon: number;
  /** The surface at the cut. */
  line: number;
  /** The bottom, where it's deepest. */
  bed: number;
  /** How far the ground he stands on runs, and the row it's on. */
  shore: number;
  ground: number;
  /** The lowest row of water at each column, and the bottom of it. */
  floor: Float32Array;
  /** Where the far water starts at each column, once it's painted. */
  edge: Int16Array;
}

export function layBank(W: number, H: number, dock: boolean): Lay {
  const tall = H > W * 0.9;
  const horizon = Math.round(H * (tall ? 0.25 : 0.35));
  const line = Math.round(horizon + Math.max(20, H * (tall ? 0.1 : 0.14)));
  const bed = H - Math.round(Math.max(9, H * 0.07));
  const shore = Math.round(Math.min(92, Math.max(42, W * 0.17)));
  const ground = line - (dock ? 9 : 6);
  const floor = new Float32Array(W);
  // The bank carries on down under the water, then the bottom rolls away.
  const run = Math.min(W * 0.3, 40 + (bed - line) * 0.34);
  for (let x = 0; x < W; x++) {
    const t = Math.min(1, Math.max(0, (x - shore + 4) / run));
    const down = 1 - (1 - t) ** 2.1;
    const from = dock ? line + 16 : line - 2;
    floor[x] =
      from +
      (bed - from) * down +
      patch(x / 21, 4) * 9 * down +
      patch(x / 6, 8) * 3;
    if (x > W * 0.8) floor[x] -= ((x - W * 0.8) / (W * 0.2)) ** 2 * 7;
  }
  const edge = new Int16Array(W).fill(horizon);
  return { W, H, horizon, line, bed, shore, ground, floor, edge };
}

/** What's under the water, from the surface down. */
export const WATER: Record<string, string[]> = {
  /** Stained by bogs, like most of the lakes up north. */
  tea: ["#c19a4c", "#a27c3c", "#7f5f30", "#5e4627", "#43331f", "#2e251a"],
  clear: ["#7cc4d2", "#54a5bd", "#3a86a5", "#28698b", "#1d5070", "#163c58"],
  green: ["#a3bf74", "#80a463", "#608754", "#476a47", "#33503b", "#243b30"],
  sea: ["#7dc4ae", "#57a598", "#3f8984", "#2e6d70", "#21545b", "#183f48"],
  jade: ["#b9dcc6", "#97c3af", "#76a896", "#5b8b7e", "#456f66", "#33564f"],
  emerald: ["#a5d3a7", "#7cb88e", "#589b7a", "#417d67", "#305f53", "#234740"],
  mud: ["#c4a86d", "#a58a57", "#867047", "#695738", "#4e412b", "#383022"],
};
/** What the bottom's made of: shaded, plain and lit, then what's scattered on it. */
const BED: Record<string, { tones: string[]; stones: number; weed: number }> = {
  sand: { tones: ["#8d7a55", "#ab9668", "#c7b380"], stones: 0.012, weed: 0.05 },
  mud: { tones: ["#5a4a35", "#705d42", "#887252"], stones: 0.008, weed: 0.09 },
  cobble: { tones: ["#5f5e59", "#7f7c74", "#a19c90"], stones: 0.12, weed: 0 },
  granite: {
    tones: ["#6a5753", "#8c746d", "#b0968b"],
    stones: 0.05,
    weed: 0.02,
  },
  shell: {
    tones: ["#6d6a58", "#8b8770", "#aba58a"],
    stones: 0.045,
    weed: 0.05,
  },
};
interface Soil {
  top: string[];
  under: string[];
  /** What grows on it: kind, chance a column, low and high px. */
  plants: [string, number, number, number][];
  stones: number;
}
const SOIL: Record<string, Soil> = {
  grass: {
    top: ["#4d6f33", "#668b3e", "#8cae55"],
    under: ["#4a3a28", "#604c34", "#7a6344"],
    plants: [
      ["tuft", 0.5, 3, 6],
      ["flower", 0.05, 3, 5],
      ["bush", 0.03, 5, 9],
    ],
    stones: 0.01,
  },
  granite: {
    top: ["#80685f", "#a3887c", "#c4aa9b"],
    under: ["#5c4a45", "#7b655d", "#9a8176"],
    plants: [
      ["tuft", 0.1, 2, 4],
      ["bush", 0.03, 4, 7],
    ],
    stones: 0,
  },
  gravel: {
    top: ["#77736a", "#99948a", "#bcb6a8"],
    under: ["#55524c", "#706c64", "#8e897e"],
    plants: [["tuft", 0.05, 2, 4]],
    stones: 0.16,
  },
  beach: {
    top: ["#857b69", "#a89d86", "#c8bda3"],
    under: ["#5d564a", "#787060", "#958b77"],
    plants: [["tuft", 0.03, 2, 3]],
    stones: 0.1,
  },
  dry: {
    top: ["#8a7446", "#ab925b", "#cbb479"],
    under: ["#5e4c34", "#7a6545", "#978058"],
    plants: [
      ["broom", 0.09, 4, 9],
      ["tuft", 0.2, 2, 4],
    ],
    stones: 0.04,
  },
  creek: {
    top: ["#3c5c2d", "#527a39", "#76a04b"],
    under: ["#3d3024", "#52412f", "#6b563e"],
    plants: [
      ["fern", 0.12, 4, 7],
      ["tuft", 0.3, 2, 5],
    ],
    stones: 0.05,
  },
};

/** An ordered dither, 0 to 1 over a 4 by 4 block: where two shades meet. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number) =>
  (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

export interface View {
  bytes: ArrayLike<number>;
  /** Bytes between pixels. */
  stride: number;
  width: number;
  height: number;
  horizon: number;
  focus: number;
  kinds: string[];
}

export const shadesFor = (dark: boolean): Shades =>
  Object.fromEntries(
    Object.entries(PLANT).map(([k, v]) => [
      k,
      v.map((c) => (dark ? moon(hex(c)) : hex(c))),
    ]),
  ) as Shades;

const SKY: Record<string, string[]> = {
  blue: ["#4a8ad6", "#5e99dd", "#74a9e3", "#8cb9e9", "#a5c9ef", "#bdd9f4"],
  haze: ["#8fb0d6", "#a0bdde", "#b2cae4", "#c4d6ea", "#d5e2ee", "#e4ebf0"],
  grey: ["#9aa9b8", "#a9b6c3", "#b8c3cd", "#c6cfd6", "#d3dade", "#dfe4e6"],
  dawn: ["#6f8fc4", "#8ea3cd", "#b1b5d0", "#d3c3cb", "#ecd0bf", "#f7dfba"],
  night: ["#061029", "#081432", "#0b1a3e", "#0f214a", "#132856", "#183062"],
};
export const skyFor = (b: Pick<Bank, "sky">, dark: boolean): RGB[] =>
  SKY[dark ? "night" : b.sky].map(hex);
export const waterFor = (b: Pick<Bank, "water">, dark: boolean): RGB[] =>
  WATER[b.water].map((c, i) => {
    const day = hex(c);
    // By night it's still light enough under there to see a fish come up.
    return dark ? mix(moon(day, 1.35), [16, 44, 78], 0.3 + i * 0.02) : day;
  });

/** The mean colour of the surface out there, which the glints play over. */
export const surfaceOf = (b: Bank, dark: boolean): RGB => {
  const sky = skyFor(b, dark);
  return mix(sky[sky.length - 1], waterFor(b, dark)[2], dark ? 0.45 : 0.5);
};

/** Paints the whole bank into `f`, giving the page a turn every few rows. */
export function* paintBank(
  f: Pixels,
  lay: Lay,
  b: Bank,
  view: View | null,
  dark: boolean,
): Generator<void> {
  const { W, H, horizon, line, shore, ground, floor } = lay;
  const night = (c: RGB) => (dark ? moon(c) : c);
  const C = shadesFor(dark);
  const sky = skyFor(b, dark);
  const low = sky[sky.length - 1];
  const water = waterFor(b, dark);
  const lit: RGB = dark ? [150, 176, 214] : [255, 255, 255];
  paintSky(f, sky, horizon + 4, dark);
  yield;

  // What's across the water, on its own so the water can mirror it.
  const far: Pixels = { W, H: line, d: new Uint8ClampedArray(W * line * 4) };
  if (view) {
    const v: Pixels = {
      W: view.width,
      H: view.height,
      d: new Uint8ClampedArray(view.width * view.height * 4),
    };
    // Its own sea stays clear: the page has its own.
    const kinds = view.kinds.map((k) => (k === "sea" ? "" : k));
    paintKinds(view.bytes, view.stride, v, kinds, low, dark);
    yield;
    const at = Math.round(W * (W > 260 ? 0.56 : 0.6));
    // A river's own far bank goes over the foot of the view.
    const foot = b.far ? horizon + 4 : line;
    const bay = mix(low, water[1], 0.4);
    for (let x = 0; x < W; x++) {
      const vx = x - at + view.focus;
      if (vx < 0 || vx >= v.W) continue;
      let land = false;
      for (let y = Math.max(0, horizon - view.horizon); y < foot; y++) {
        const vy = y - horizon + view.horizon;
        if (vy >= v.H) break;
        const i = (vy * v.W + vx) * 4;
        if (v.d[i + 3]) {
          land = true;
          put(far, x, y, [v.d[i], v.d[i + 1], v.d[i + 2]]);
        } else if (land && y < horizon + 2) put(far, x, y, bay); // a bay behind a point
      }
    }
    yield;
  }
  if (b.far) yield* farBank(far, lay, b, C, night);
  // The lowest land at each column, or the horizon out on open water.
  const { edge } = lay;
  for (let x = 0; x < W; x++)
    for (let y = line - 1; y >= horizon - 2; y--)
      if (far.d[(y * W + x) * 4 + 3]) {
        edge[x] = y + 1;
        break;
      }
  for (let y = horizon - 1; y < line; y++) {
    const near = (y - horizon) / (line - horizon);
    const wide = 5 + near * 22;
    for (let x = 0; x < W; x++) {
      if (y < edge[x]) {
        // Water behind a point of land.
        if (y >= horizon && !far.d[(y * W + x) * 4 + 3])
          put(f, x, y, mix(low, water[1], 0.35));
        continue;
      }
      // Ripples break the picture up more the nearer they are.
      const wave = patch(x / wide, y * 1.7 + 50);
      const shift = Math.round(wave * (2 + near * 9));
      let c = mix(
        low,
        water[near + dither(x, y) * 0.4 > 0.7 ? 2 : 1],
        0.3 + near * 0.42,
      );
      const from = Math.round(edge[x] - (y - edge[x]) * 1.1 - 1);
      const sx = Math.min(W - 1, Math.max(0, x + shift));
      if (from >= 0) {
        const i = (from * W + sx) * 4;
        if (far.d[i + 3])
          c = mix(
            [far.d[i], far.d[i + 1], far.d[i + 2]],
            water[2],
            0.3 + near * 0.35,
          );
      }
      if (wave > 0.3 - near * 0.06) c = mix(c, low, 0.45);
      else if (wave < -0.33) c = mix(c, water[3], 0.35);
      if (y === edge[x] && y > horizon) c = mix(c, water[4], 0.45);
      put(f, x, y, c);
    }
    if (y % 8 === 0) yield;
  }
  for (let y = 0; y < line; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (far.d[i + 3]) f.d.set(far.d.subarray(i, i + 4), i);
    }
  yield;

  // Under the surface: darker with depth, with light slanting down into it.
  const deep = lay.bed - line;
  const bed = BED[b.bed];
  const tones = bed.tones.map((c) => night(hex(c)));
  const tint = (c: RGB, y: number, k = 0) => {
    const d = Math.min(1, Math.max(0, (y - line) / deep));
    return mix(c, water[Math.min(5, Math.round(1 + d * 4))], 0.3 + d * 0.3 + k);
  };
  for (let y = line; y < H; y++) {
    const d = (y - line) / deep;
    for (let x = 0; x < W; x++) {
      const beam =
        patch((x + (y - line) * 0.5) / 15, 7) +
        patch((x + (y - line) * 0.5) / 5, 19) * 0.4;
      let t = d * 4.7 + patch(x / 40, y / 9) * 0.5;
      if (beam > 0.12)
        t -= (beam > 0.26 ? 0.85 : 0.5) * Math.max(0, 1 - d * 1.15);
      // Flat bands, dithered only where one runs into the next.
      const on = Math.floor(t);
      const seam = (t - on - 0.62) / 0.38;
      const i = Math.min(5, Math.max(0, on + (seam > dither(x, y) ? 1 : 0)));
      let c = water[i];
      // A far rise of the bottom, half lost in the water.
      const back = floor[Math.min(W - 1, x)] - 9 - patch(x / 30 + 40, 2) * 18;
      if (y > back && y < floor[x])
        c = mix(
          tint(tones[y < back + 2 ? 2 : 1], y),
          water[Math.min(5, i)],
          0.62,
        );
      put(f, x, y, c);
    }
    if (y % 12 === 0) yield;
  }
  for (let x = 0; x < W; x++) {
    const top = Math.round(floor[x]);
    for (let y = Math.max(line, top); y < H; y++) {
      const s =
        patch(x / 13 - y / 21, y / 6 + 3) +
        (y - top < 2 ? 0.24 : 0) -
        (y - top) * 0.008;
      const c = tones[s > 0.1 ? 2 : s > -0.12 ? 1 : 0];
      put(f, x, y, tint(grain(x, y) < 0.06 ? tones[2] : c, y));
    }
    if (x % 60 === 0) yield;
  }
  yield* bottom(f, lay, b, C, tint);

  // The ground he stands on, cut through like the water.
  const soil = SOIL[b.soil];
  const topTones = soil.top.map((c) => night(hex(c)));
  const under = soil.under.map((c) => night(hex(c)));
  const lipAt = (x: number) =>
    b.dock
      ? line + 4 + Math.round((x / shore) * 6 + patch(x / 9, 3) * 4)
      : ground +
        Math.round(
          patch(x / 11, 3) * 2.4 + Math.max(0, x - shore * 0.72) ** 1.25 * 0.28,
        );
  if (b.woods) behind(f, lay, b, C);
  yield;
  // Under the slope it's still ground, down to where the bottom takes over.
  const reach = Math.min(W, Math.round(shore + 26 + (H - line) * 0.5));
  let knee = shore;
  while (knee < W - 1 && floor[knee] < lay.bed - (lay.bed - line) * 0.12)
    knee++;
  for (let x = 0; x < reach; x++) {
    const lip = b.dock || x < shore + 26 ? lipAt(x) : H;
    const wet = Math.round(floor[x]) + 3 + Math.round(patch(x / 5, 2) * 3);
    const from =
      lip <= line && !(b.dock && x > shore * 0.8) ? Math.min(lip, wet) : wet;
    for (let y = from; y < H; y++) {
      const d = y - from;
      const s = patch(x / 10 + 3, y / 7) - d * 0.004;
      const dry = from === lip && lip < wet;
      const ramp = dry && d < 4 + patch(x / 4, 1) * 3 ? topTones : under;
      let c = ramp[s > 0.08 ? 2 : s > -0.14 ? 1 : 0];
      if (d === 0 && dry) c = topTones[2];
      if (grain(x, y) < 0.03) c = ramp[2];
      const deeper = y - ground;
      if (deeper > 40)
        c = mix(c, [24, 22, 24], Math.min(0.42, (deeper - 40) / 190));
      // Out where it levels off, it's what the bottom is made of.
      const out = (x - knee) / 26;
      if (out + dither(x, y) * 0.3 > 0) {
        const i = (y * W + x) * 4;
        c = mix(
          c,
          [f.d[i], f.d[i + 1], f.d[i + 2]],
          Math.min(1, Math.max(0, out + 0.3)),
        );
      }
      put(f, x, y, c);
    }
  }
  yield;
  for (let x = 2; x < shore + 6; x++) {
    const lip = lipAt(x);
    if (!b.dock && lip > line - 1) continue;
    if (grain(x, 41) < soil.stones)
      blob(
        f,
        C.stone,
        x,
        lip + 1,
        2 + grain(x, 42) * 3.5,
        1.5 + grain(x, 43) * 2,
        3,
      );
    if (b.dock && x > shore * 0.62) continue;
    // Keep where he stands clear.
    if (Math.abs(x - standAt(lay)) < 9) continue;
    for (const [kind, chance, lo, hi] of soil.plants)
      if (grain(x * 3 + kind.length, kind.charCodeAt(0) + 5) < chance)
        plant(f, C, kind, x, lip + 1, Math.round(lo + (hi - lo) * grain(x, 9)));
  }
  // Stones down in the bank, where it's cut.
  for (let k = 0; k < shore / 3; k++) {
    const x = Math.round(grain(k, 61) * shore * 0.9);
    const y = Math.round(ground + 12 + grain(k, 62) * (H - ground - 16));
    if (y > lipAt(x) + 6)
      blob(
        f,
        [...under, under[2]],
        x,
        y,
        2 + grain(k, 63) * 4,
        1.5 + grain(k, 64) * 2.4,
        k,
      );
  }
  yield;
  if (b.dock) dock(f, lay, C);
  if (b.reeds) reeds(f, lay, C, b.reeds);
  if (b.log) driftwood(f, lay, C, lipAt);

  // The surface where it's cut: a bright line and the dark just under it.
  for (let x = 0; x < W; x++) {
    const own = !b.dock && x < shore + 26 && lipAt(x) <= line;
    if (own) continue;
    const covered = b.dock && x < shore * 0.8 && lipAt(x) <= line;
    if (covered) continue;
    put(f, x, line, mix(water[0], lit, 0.55));
    put(f, x, line + 1, mix(water[0], lit, 0.12));
  }
}

/** Where he stands. */
export const standAt = (lay: Lay): number => Math.round(lay.shore * 0.66);

/** A river's far side: a strip of stones or grass with its trees, lower in the middle so the mountain shows. */
function* farBank(
  f: Pixels,
  lay: Lay,
  b: Bank,
  C: Shades,
  night: (c: RGB) => RGB,
): Generator<void> {
  const { W, horizon } = lay;
  const [kind, lo, hi] = b.far!;
  const soil = SOIL[b.soil];
  const tones = soil.top.map((c) => night(hex(c)));
  const at = W * (W > 260 ? 0.56 : 0.6);
  const top = (x: number) => horizon + 1 + Math.round(patch(x / 24, 6) * 3);
  const deep = (x: number) => horizon + 6 + Math.round(patch(x / 17, 9) * 4);
  // How far a column is from the gap the view shows through.
  const open = (x: number) =>
    Math.min(1, Math.abs(x - at) / Math.max(60, W * 0.3));
  for (let pass = 0; pass < 2; pass++)
    for (let x = 0; x < W; x++) {
      const o = b.closed ? 1 : open(x);
      if (grain(x * 5 + pass, 71) > (pass ? 0.16 : 0.34)) continue;
      const tall = Math.round(
        (lo + (hi - lo) * o * o) * (0.55 + grain(x, 72 + pass) * 0.6),
      );
      if (kind === "leaf") leafy(f, C, x, top(x) + 1 + pass, tall);
      else plant(f, C, kind, x, top(x) + 1 + pass, tall);
    }
  yield;
  // Undergrowth, so no sky shows between the trunks of a wood.
  if (b.closed)
    for (let x = 0; x < W; x += 3)
      blob(
        f,
        C.bush.map((c) => mix(c, [12, 24, 18], 0.35)),
        x,
        top(x) - 1,
        4 + grain(x, 83) * 3,
        4 + grain(x, 84) * 5,
        x,
      );
  for (let x = 0; x < W; x++)
    for (let y = top(x); y < deep(x); y++) {
      const s = patch(x / 7, y / 2 + 4) + (y - top(x) < 2 ? 0.15 : -0.05);
      put(f, x, y, tones[s > 0.12 ? 2 : s > -0.14 ? 1 : 0]);
    }
  for (let x = 0; x < W; x += 2)
    if (grain(x, 77) < soil.stones * 1.4)
      blob(
        f,
        C.stone,
        x,
        deep(x) - 1,
        1.5 + grain(x, 78) * 3,
        1 + grain(x, 79) * 1.6,
        5,
      );
    else if (grain(x, 80) < 0.22)
      plant(
        f,
        C,
        b.soil === "dry" ? "broom" : "bush",
        x,
        top(x) + 2,
        3 + Math.round(grain(x, 81) * 4),
      );
}

/** A broadleaf tree: a short trunk under a few heaped crowns. */
function leafy(f: Pixels, C: Shades, x: number, y: number, tall: number): void {
  for (let r = 0; r < tall * 0.5; r++) {
    put(f, x, y - r, C.trunk[1]);
    if (tall > 22) put(f, x + 1, y - r, C.trunk[0]);
  }
  const n = tall > 20 ? 6 : 3;
  for (let k = 0; k < n; k++) {
    const a = grain(x + k, 31) - 0.5;
    const r = 0.42 + (k / n) * 0.42;
    const w = tall * (0.26 - (k / n) * 0.09);
    blob(
      f,
      C.bush,
      x + a * tall * 0.42 * (1.2 - k / n),
      y - tall * r,
      w,
      w * 0.72,
      k + 3,
    );
  }
}

/** Trees over his shoulder, running off the top of the picture. */
function behind(f: Pixels, lay: Lay, b: Bank, C: Shades): void {
  const [kind, lo, hi] = b.woods!;
  const base = b.dock ? lay.line + 5 : lay.ground + 2;
  const wide = lay.shore * 0.52;
  for (let k = 0; k < 9; k++) {
    const x = Math.round((k / 8) ** 1.2 * wide - 6 + grain(k, 51) * 5);
    const tall = Math.round(
      (hi - (hi - lo) * (k / 8)) * (0.8 + grain(k, 52) * 0.3),
    );
    if (kind === "leaf") leafy(f, C, x, base, tall);
    else plant(f, C, kind, x, base, tall);
  }
  for (let k = 0; k < 7; k++)
    plant(
      f,
      C,
      "bush",
      Math.round(k * wide * 0.15),
      base,
      5 + Math.round(grain(k, 54) * 5),
    );
}

/** Planks on posts, out over the water. */
function dock(f: Pixels, lay: Lay, C: Shades): void {
  const { shore, ground, line, floor } = lay;
  const wood = C.trunk;
  const grey: RGB = mix(wood[3], [190, 186, 176], 0.45);
  const long = shore + 6;
  for (const x of [Math.round(shore * 0.3), Math.round(shore * 0.72), long - 4])
    for (let y = ground + 2; y < floor[Math.min(lay.W - 1, x)] + 3; y++)
      for (let k = 0; k < 4; k++) {
        const c = k === 0 ? wood[2] : k === 3 ? wood[0] : wood[1];
        const i = (y * f.W + x + k) * 4;
        const under: RGB = [f.d[i], f.d[i + 1], f.d[i + 2]];
        put(
          f,
          x + k,
          y,
          y > line ? mix(c, under, 0.42 + Math.min(0.2, (y - line) / 200)) : c,
        );
      }
  for (let x = 0; x < long; x++) {
    const gap = x % 7 === 6;
    put(f, x, ground, gap ? wood[1] : mix(grey, [255, 255, 255], 0.16));
    put(f, x, ground + 1, gap ? wood[0] : grey);
    put(f, x, ground + 2, wood[1]);
    put(f, x, ground + 3, wood[0]);
  }
}

/** Cattails or bulrush standing in the shallows by the bank. */
function reeds(
  f: Pixels,
  lay: Lay,
  C: Shades,
  how: "cattail" | "bulrush",
): void {
  const { line, shore, W } = lay;
  const from = shore + (W > 260 ? 12 : 9);
  for (let k = 0; k < 15; k++) {
    const x = Math.round(from + k * 1.7 + grain(k, 33) * 3);
    const tall = 9 + Math.round(grain(k, 34) * 11);
    const lean = (grain(k, 35) - 0.4) * 0.22;
    for (let r = -14; r < tall; r++) {
      const c = C.bush[r > tall * 0.6 ? 3 : 2];
      const px = Math.round(x + r * lean);
      if (r < 0) {
        const y = line - r;
        if (y > lay.floor[Math.min(W - 1, px)]) continue;
        const i = (y * f.W + px) * 4;
        put(f, px, y, mix(c, [f.d[i], f.d[i + 1], f.d[i + 2]], 0.5));
      } else put(f, px, line - r, c);
    }
    if (how === "cattail" && k % 3 === 0)
      for (let r = 0; r < 4; r++) {
        put(f, Math.round(x + tall * lean), line - tall - r + 1, C.trunk[1]);
        put(
          f,
          Math.round(x + tall * lean) + 1,
          line - tall - r + 1,
          C.trunk[0],
        );
      }
  }
}

/** A bleached log at the top of a beach, or a mossy one by a creek. */
function driftwood(
  f: Pixels,
  lay: Lay,
  C: Shades,
  lip: (x: number) => number,
): void {
  const pale = C.trunk.map((c) => mix(c, [206, 198, 184], 0.55));
  const x0 = Math.round(lay.shore * 0.02);
  const long = Math.round(lay.shore * 0.36);
  for (let k = 0; k < long; k++) {
    const x = x0 + k;
    const y = lip(x);
    const w = 4 - (k > long - 3 ? 1 : 0);
    for (let r = 0; r < w; r++)
      put(
        f,
        x,
        y - r,
        pale[r === w - 1 ? 3 : r === 0 ? 0 : grain(k >> 2, r) > 0.4 ? 2 : 1],
      );
  }
  stem(f, [x0 + Math.round(long * 0.7), lip(x0) - 4], 1.1, 7, 0.05, pale);
}

/** Stones, weeds, a sunken log or kelp on the bottom. */
function* bottom(
  f: Pixels,
  lay: Lay,
  b: Bank,
  C: Shades,
  tint: (c: RGB, y: number, k?: number) => RGB,
): Generator<void> {
  const { W, H, floor, shore, line } = lay;
  const bed = BED[b.bed];
  const ramp = (s: RGB[], y: number, k = 0) => s.map((c) => tint(c, y, k));
  const from = b.dock ? 0 : shore;
  for (let x = from; x < W; x++) {
    const y = Math.round(floor[x]);
    if (y < line + 6) continue;
    if (grain(x, 21) < bed.stones) {
      const r = 1.6 + grain(x, 22) ** 2 * (b.bed === "granite" ? 11 : 6);
      blob(
        f,
        ramp(C.stone, y),
        x,
        y - r * 0.2 + grain(x, 23) * 5,
        r * 1.25,
        r * 0.8,
        x,
      );
    }
    if (grain(x, 24) < bed.weed) {
      const tall = 7 + Math.round(grain(x, 25) * (H > 230 ? 34 : 20));
      const s = ramp(b.water === "sea" ? C.pine : C.bush, y, 0.04);
      if (b.water === "sea")
        for (let k = 0; k < 3; k++)
          stem(
            f,
            [x + k, y],
            Math.PI / 2 + (grain(x, k) - 0.5) * 0.4,
            tall * 0.7,
            (grain(k, x) - 0.5) * 0.05,
            s,
          );
      else {
        // Pondweed: a stem with leaves off both sides.
        stem(f, [x, y], Math.PI / 2, tall, (grain(x, 26) - 0.5) * 0.03, s);
        for (let r = 3; r < tall - 1; r += 3) {
          const side = (r / 3) % 2 ? 1 : -1;
          for (let k = 1; k < 4; k++)
            put(f, x + side * k, y - r - (k >> 1), s[k === 1 ? 2 : 3]);
        }
      }
    }
  }
  yield;
  if (b.sunk) {
    // A log lying on the bottom, one end up.
    const x0 = Math.round(W * 0.66);
    const long = Math.round(Math.min(64, W * 0.2));
    for (let k = 0; k < long; k++) {
      const x = x0 + k;
      if (x >= W) break;
      const y = floor[x0] - 2 - k * 0.16;
      const s = ramp(C.trunk, y, 0.05);
      for (let r = 0; r < 5; r++)
        put(
          f,
          x,
          Math.round(y - r),
          s[r === 4 ? 3 : r === 0 ? 0 : grain(k >> 2, r) > 0.45 ? 2 : 1],
        );
    }
    const s = ramp(C.trunk, floor[x0], 0.05);
    stem(
      f,
      [x0 + Math.round(long * 0.55), Math.round(floor[x0] - 12)],
      1.2,
      12,
      0.04,
      s,
    );
    stem(
      f,
      [x0 + Math.round(long * 0.8), Math.round(floor[x0] - 15)],
      1.9,
      8,
      -0.04,
      s,
    );
  }
  if (b.kelp) {
    // Bull kelp: a long stalk up to a float, with its blades along the top.
    for (const [k, at] of [0.7, 0.82, 0.9].entries()) {
      const x = Math.round(W * at);
      const y0 = floor[Math.min(W - 1, x)];
      const y1 = line + 3 + k * 5;
      let px = x;
      for (let y = Math.round(y0); y > y1; y--) {
        px = Math.round(x + Math.sin((y0 - y) / 26 + k) * 3);
        put(f, px, y, tint(C.pine[1], y, 0.05));
      }
      const s = ramp(C.pine, y1 + 4, 0);
      blob(f, s, px, y1 + 1, 2.4, 2.6, 2);
      for (let j = 0; j < 9; j++) {
        // Each blade runs off down the current with a bend of its own.
        const long = 20 + ((j * 7) % 15);
        for (let i = 0; i < long; i++) {
          const bx = px + 1 + i;
          const by =
            y1 +
            (j - 2) * 0.35 +
            i * (0.05 + j * 0.055) +
            Math.sin(i / 5 + j * 1.9 + k) * 1.5;
          const wide = i > 4 && i < long - 5 ? 2 : 1;
          for (let r = 0; r < wide; r++)
            if (by + r > line + 1)
              put(
                f,
                Math.round(bx),
                Math.round(by) + r,
                s[r ? 1 : j % 3 === 0 ? 3 : 2],
              );
        }
      }
    }
  }
  yield;
}
