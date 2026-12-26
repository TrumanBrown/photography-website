/**
 * Everything about the mountain that's only arithmetic: the shape of the land,
 * the strip along the road, the rivers, and where each birch, tuft and stone
 * stands and how it leans. It takes a few seconds of a slow phone's time, so it
 * runs in a worker (groundwork-worker.ts) and comes back as plain arrays, and
 * scene.ts only has to hand them to the graphics chip. Pure, apart from the
 * canvas the road's plan is drawn on, so it's tested in Node.
 */
import { N, STEP, roadPoint } from "./road";
import road from "./road.json";
import { makeTerrain, type Pixels, type Terrain, type V3 } from "./terrain";

/** A patch of triangles over shared points, and the ball round it. */
export interface Patch {
  index: Uint16Array | Uint32Array;
  /** x, y, z and radius. */
  ball: [number, number, number, number];
}
/** One square's worth of one thing. */
export interface Crowd {
  /** A shape of its own (0 to 5), or what stands in for it from further off. */
  what: number | "birch" | "wood";
  /** Metres from the camera it's drawn between. */
  from: number;
  to: number;
  /** Four by four a thing. */
  poses: Float32Array;
  shades: Float32Array;
  /** The bigger block that stands in for it, by its place in the list. */
  block?: number;
}
export interface Stone {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
}
export interface Groundwork {
  raw: Float32Array;
  cover: Uint8Array;
  /** What grows where, as four weights, so it blends from square to square. */
  land: Uint8Array;
  /** Smooth noise, tiling, for everything that shouldn't look even. */
  noise: Uint8Array;
  walls: { p: Float32Array; n: Float32Array; patches: Patch[] };
  strip: {
    p: Float32Array;
    n: Float32Array;
    r: Float32Array;
    patches: Patch[];
  };
  hills: { p: Float32Array; n: Float32Array; index: Uint16Array | Uint32Array };
  rivers: {
    p: Float32Array;
    run: Float32Array;
    index: Uint16Array | Uint32Array;
  };
  crowds: Crowd[];
  /** What the car can hit, six numbers each: x, y, z, how wide, how tall, and 1 if it gives. */
  solid: Float64Array;
  /** Guard stones along the drops, as on the real road. */
  guards: Stone[];
  /** Every stone on the mountain, guard stones first: how it stands, and its shade. */
  lying: { poses: Float32Array; tones: Float32Array };
}

const { cols, rows, step: GS, w: BW, h: BH } = road.box;
export const NOISE = 256;

export const noise = (x: number, y: number): number => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const reach = [road.reach.left, road.reach.right];
const bridge = (i: number) => road.bridges.some((b) => i >= b.from && i < b.to);
const indices = (list: number[]): Uint16Array | Uint32Array => {
  for (let i = list.length - 1; i >= 0; i--)
    if (list[i] >= 65535) return new Uint32Array(list);
  return new Uint16Array(list);
};

/** Turned about its foot, stretched up, and set down: three's column order. */
function pose(
  out: Float32Array,
  o: number,
  x: number,
  y: number,
  z: number,
  size: number,
  turn: number,
  tall: number,
): void {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  out[o] = c * size;
  out[o + 1] = s * size;
  out[o + 4] = -s * size;
  out[o + 5] = c * size;
  out[o + 10] = size * tall;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

/** Where trees and stones give way to simpler ones, metres. */
export const NEAR = (lite: boolean) => (lite ? 12 : 30);
export const MID = (lite: boolean) => (lite ? 110 : 170);

export function layGround(
  near: Pixels,
  farPx: Pixels,
  strip: Pixels,
  lite: boolean,
): Groundwork {
  const ground = makeTerrain(near, farPx, strip);
  const { raw, cover } = ground;

  const spots = new Uint8Array(NOISE * NOISE);
  for (let i = 0; i < spots.length; i++)
    spots[i] = noise(i % NOISE, Math.floor(i / NOISE)) * 255;
  const land = new Uint8Array(cols * rows * 4);
  cover.forEach(
    (c, i) =>
      (land[
        i * 4 +
          (c === 10 || c === 95
            ? 3
            : c === 20 || c === 90 || c === 100
              ? 1
              : c === 30 || c === 40
                ? 0
                : 2)
      ] = 255),
  );

  const g = (a: number, b: number) =>
    raw[
      Math.max(0, Math.min(rows - 1, b)) * cols +
        Math.max(0, Math.min(cols - 1, a))
    ];
  const walls = layWalls(raw, g);
  const wideAt = (x: number, y: number): number => {
    const fx = Math.max(0, Math.min(cols - 1.001, x / GS));
    const fy = Math.max(0, Math.min(rows - 1.001, (BH - y) / GS));
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const [u, v] = [fx - i, fy - j];
    return (
      (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) +
      (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
    );
  };
  const edges = layStrip(ground, wideAt);
  const hills = layHills(ground);
  const rivers = layRivers(ground, wideAt);
  const lists = sow(ground, lite);
  const guards = layGuards(ground);

  /* What the car can hit: birches, which give, and stones, which don't. */
  const solid: number[] = [];
  for (const [key, l] of lists) {
    const shape = Number(key.split(",")[0]);
    if (shape === 3 || shape === 4) continue;
    const rock = shape === 5;
    for (let i = 0; i < l.length; i += 7) {
      if (rock && l[i + 3] < 0.9) continue;
      solid.push(
        l[i],
        l[i + 1],
        l[i + 2],
        rock ? l[i + 3] * 0.42 : 0.1,
        rock ? l[i + 3] * 0.4 : 3,
        rock ? 0 : 1,
      );
    }
  }

  const rocks = guards.flatMap((s) => [
    s.x,
    s.y,
    s.z,
    s.size,
    s.turn,
    1.05,
    0.95,
  ]);
  for (const [key, l] of lists)
    if (key.startsWith("5,")) for (const v of l) rocks.push(v);
  const many = rocks.length / 7;
  const poses = new Float32Array(many * 16);
  const tones = new Float32Array(many);
  for (let i = 0; i < many; i++) {
    const [x, y, z, size, turn, tall, tone] = rocks.slice(i * 7, i * 7 + 7);
    pose(poses, i * 16, x, y, z, size, turn, tall);
    tones[i] = tone;
  }

  return {
    raw,
    cover,
    land,
    noise: spots,
    walls,
    strip: edges,
    hills,
    rivers,
    crowds: gather(lists, lite),
    solid: Float64Array.from(solid),
    guards,
    lying: { poses, tones },
  };
}

function layWalls(
  raw: Float32Array,
  g: (a: number, b: number) => number,
): Groundwork["walls"] {
  const p = new Float32Array(cols * rows * 3);
  const n = new Float32Array(cols * rows * 3);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const o = (j * cols + i) * 3;
      p[o] = i * GS;
      p[o + 1] = BH - j * GS;
      p[o + 2] = raw[j * cols + i];
      const nx = g(i - 1, j) - g(i + 1, j);
      const ny = g(i, j + 1) - g(i, j - 1);
      const nz = 2 * GS;
      const l = Math.hypot(nx, ny, nz);
      n[o] = nx / l;
      n[o + 1] = ny / l;
      n[o + 2] = nz / l;
    }
  const patches: Patch[] = [];
  const SQ = 63;
  for (let j = 0; j < rows - 1; j += SQ)
    for (let i = 0; i < cols - 1; i += SQ) {
      const idx: number[] = [];
      let [lo, hi] = [Infinity, -Infinity];
      for (let b = j; b < Math.min(rows - 1, j + SQ); b++)
        for (let a = i; a < Math.min(cols - 1, i + SQ); a++) {
          const o = b * cols + a;
          if (
            Math.abs(raw[o] - raw[o + cols + 1]) <
            Math.abs(raw[o + 1] - raw[o + cols])
          )
            idx.push(o, o + cols, o + cols + 1, o, o + cols + 1, o + 1);
          else idx.push(o, o + cols, o + 1, o + 1, o + cols, o + cols + 1);
          lo = Math.min(lo, raw[o]);
          hi = Math.max(hi, raw[o]);
        }
      patches.push({
        index: indices(idx),
        ball: [
          (i + SQ / 2) * GS,
          BH - (j + SQ / 2) * GS,
          (lo + hi) / 2,
          Math.hypot((SQ * GS) / 1.41, (hi - lo) / 2) + 5,
        ],
      });
    }
  return { p, n, patches };
}

/** The road and its sides: 17 points across every 2 m. */
function layStrip(
  ground: Terrain,
  wideAt: (x: number, y: number) => number,
): Groundwork["strip"] {
  const W = 17;
  const sp = new Float32Array(N * W * 3);
  const sn = new Float32Array(N * W * 3);
  const sr = new Float32Array(N * W * 4);
  const shelf = [road.left, road.right].map((w) => {
    const top = w.map((_, i) =>
      Math.max(...w.slice(Math.max(0, i - 2), i + 3)),
    );
    return top.map((_, i) => {
      const n = top.slice(Math.max(0, i - 4), i + 5);
      return n.reduce((t, v) => t + v, 0) / n.length;
    });
  });
  for (let i = 0; i < N; i++)
    for (let c = 0; c < W; c++) {
      const left = c < 8;
      const q = left ? 7 - c : c - 9;
      const off =
        c === 8
          ? 0
          : Math.min(road.across[q], reach[left ? 0 : 1][i]) * (left ? -1 : 1);
      const [x, y, zr] = roadPoint(i * STEP, off);
      const o = i * W + c;
      const edge = c === 0 || c === W - 1;
      sp.set(
        [
          x,
          y,
          c === 8
            ? zr
            : edge
              ? wideAt(x, y) - 0.25
              : ground.side(i, left ? c : c - 1),
        ],
        o * 3,
      );
      sr.set(
        [off, i * STEP, Math.min(12, shelf[left ? 0 : 1][i] - 0.1), 0],
        o * 4,
      );
    }
  const at = (i: number, c: number): V3 => {
    const o = (Math.max(0, Math.min(N - 1, i)) * W + c) * 3;
    return [sp[o], sp[o + 1], sp[o + 2]];
  };
  for (let i = 0; i < N; i++)
    for (let c = 0; c < W; c++) {
      const past = (dir: number, end: number): V3 => {
        let q = c;
        while (
          q !== end &&
          Math.hypot(at(i, q)[0] - at(i, c)[0], at(i, q)[1] - at(i, c)[1]) < 0.4
        )
          q += dir;
        return at(i, q);
      };
      // The asphalt is flat to its own edge, and past it the ground leans its own way.
      const inner = c >= 7 && c <= 9;
      const a = inner ? at(i, 7) : past(-1, c < 8 ? 1 : 9);
      const b = inner ? at(i, 9) : past(1, c < 8 ? 7 : W - 2);
      const [u, d] = [at(i + 2, c), at(i - 2, c)];
      const [ax, ay, az] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [bx, by, bz] = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
      const m = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const l = Math.hypot(...m) || 1;
      sn.set(
        m[2] / l > 0.02 ? [m[0] / l, m[1] / l, m[2] / l] : [0, 0, 1],
        (i * W + c) * 3,
      );
      const away = c < 8 ? -1 : 1;
      const k = Math.abs(c - 8);
      if (k > 0 && k < 6 && c + away >= 0 && c + away < W) {
        const [p, q] = [at(i, c), at(i, c + away)];
        const fall =
          (p[2] - q[2]) / Math.max(0.2, Math.hypot(p[0] - q[0], p[1] - q[1]));
        if (fall > 0.9 || (bridge(i) && k === 1)) {
          sr[(i * W + c) * 4 + 3] = 1;
          sr[(i * W + c + away) * 4 + 3] = 1;
        }
      }
    }
  const patches: Patch[] = [];
  for (let from = 0; from < N - 1; from += 120) {
    const idx: number[] = [];
    const to = Math.min(N - 1, from + 120);
    for (let i = from; i < to; i++)
      for (let c = 0; c < W - 1; c++) {
        const o = i * W + c;
        idx.push(o, o + 1, o + W + 1, o, o + W + 1, o + W);
      }
    patches.push({
      index: indices(idx),
      ball: [...at((from + to) >> 1, 8), 160],
    });
  }
  return { p: sp, n: sn, r: sr, patches };
}

/** The mountains further off. */
function layHills(ground: Terrain): Groundwork["hills"] {
  const FN = road.far.n;
  const p = new Float32Array(FN * FN * 3);
  const n = new Float32Array(FN * FN * 3);
  const idx: number[] = [];
  for (let j = 0; j < FN; j++)
    for (let i = 0; i < FN; i++) {
      const x = road.far.x + i * road.far.step;
      const y = road.far.y - j * road.far.step;
      const o = j * FN + i;
      const inside = x > 0 && x < BW && y > 0 && y < BH;
      p[o * 3] = x;
      p[o * 3 + 1] = y;
      p[o * 3 + 2] = ground.far(i, j) - (inside ? 90 : 0);
      const a = ground.far(i - 1, j) - ground.far(i + 1, j);
      const b = ground.far(i, j + 1) - ground.far(i, j - 1);
      const c = 2 * road.far.step;
      const l = Math.hypot(a, b, c);
      n[o * 3] = a / l;
      n[o * 3 + 1] = b / l;
      n[o * 3 + 2] = c / l;
      if (i && j) idx.push(o - FN - 1, o - 1, o, o - FN - 1, o, o - FN);
    }
  return { p, n, index: indices(idx) };
}

/** Rivers and falls: ribbons down their real courses. */
function layRivers(
  ground: Terrain,
  wideAt: (x: number, y: number) => number,
): Groundwork["rivers"] {
  const p: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const r of road.rivers as number[][][]) {
    const wide = r.length > 60 ? 6 : 2.8;
    let run = 0;
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[Math.max(0, i - 1)], r[Math.min(r.length - 1, i + 1)]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const [nx, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
      let z =
        Math.min(
          ...[-1, 1].map((q) =>
            wideAt(
              r[i][0] + nx * wide * 0.5 * q,
              r[i][1] + ny * wide * 0.5 * q,
            ),
          ),
        ) + 0.7;
      const on = ground.onRoad(r[i][0], r[i][1]);
      if (on && Math.abs(on.d) < 5.5)
        z = Math.min(
          z,
          road.z[Math.max(0, Math.min(N - 1, Math.round(on.s / STEP)))] - 1.6,
        );
      const steep = Math.min(
        1,
        Math.abs(wideAt(a[0], a[1]) - wideAt(b[0], b[1])) / l,
      );
      if (i) run += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
      for (const q of [-1, 0, 1]) {
        p.push(
          r[i][0] + nx * wide * 0.5 * q,
          r[i][1] + ny * wide * 0.5 * q,
          z + (q ? 0 : 0.18),
        );
        uv.push(q, run, steep);
      }
      if (i) {
        const o = p.length / 3 - 6;
        for (const s of [0, 1])
          idx.push(
            o + s,
            o + s + 1,
            o + s + 3,
            o + s + 3,
            o + s + 1,
            o + s + 4,
          );
      }
    }
  }
  return {
    p: new Float32Array(p),
    run: new Float32Array(uv),
    index: indices(idx),
  };
}

/**
 * Where everything grows, by shape and by 105 m square. Seven numbers each:
 * place, size, turn, how it's stretched up, and its shade.
 */
function sow(ground: Terrain, lite: boolean): Map<string, number[]> {
  const { raw, cover } = ground;
  const BIG = 105;
  const lists = new Map<string, number[]>();
  const put = (
    shape: number,
    x: number,
    y: number,
    z: number,
    size: number,
    turn: number,
    tall: number,
    tone: number,
  ) => {
    const key = `${shape},${Math.floor(x / BIG)},${Math.floor(y / BIG)}`;
    let l = lists.get(key);
    if (!l) lists.set(key, (l = []));
    l.push(x, y, z, size, turn, tall, tone);
  };
  const clear = (x: number, y: number) => {
    const p = ground.onRoad(x, y);
    return p ? Math.abs(p.d) : 99;
  };
  const thin = lite ? 0.55 : 1;
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < cols - 1; i++) {
      const o = j * cols + i;
      const c = cover[o];
      const lean =
        Math.hypot(raw[o + 1] - raw[o - 1], raw[o + cols] - raw[o - cols]) /
        (2 * GS);
      for (let n = 0; n < 3; n++) {
        const r = noise(i * 7 + n * 131, j * 13 + 5);
        const [x, y] = [
          (i + noise(i + n * 57, j) - 0.5) * GS,
          BH - (j + noise(j, i + n * 91) - 0.5) * GS,
        ];
        const s = noise(j + n * 31, i + 3);
        const wood = c === 10 || c === 95;
        if (wood && lean < 1.5 && r < 0.62 * thin) {
          if (clear(x, y) < 4.6) continue;
          put(
            Math.floor(noise(i, j + 9 + n) * 3),
            x,
            y,
            ground.height(x, y) - 0.5,
            0.75 + s * 0.55,
            s * 40,
            0.85 + r * 0.4,
            0.75 + s * 0.45,
          );
        } else if (
          (c === 20 || c === 30 || wood) &&
          lean < 1.3 &&
          r > 1 - 0.32 * thin
        ) {
          if (clear(x, y) < 4.2) continue;
          put(
            3,
            x,
            y,
            ground.height(x, y) - 0.15,
            0.6 + s * 0.9,
            s * 40,
            0.7 + s * 0.5,
            0.7 + s * 0.5,
          );
        } else if (!wood && lean < 1.2 && r < 0.075 && n === 0) {
          if (clear(x, y) < 7) continue;
          put(
            5,
            x,
            y,
            ground.height(x, y) + 0.05,
            0.6 + s ** 3 * 4.6,
            s * 40,
            0.7 + r * 5,
            0.75 + s * 0.4,
          );
        }
      }
    }
  // Grass along the verges, thick near the road where you see it.
  for (let i = 4; i < N - 4; i++)
    for (const q of [-1, 1]) {
      const w = q < 0 ? road.left[i] : road.right[i];
      for (let n = 0; n < (lite ? 1 : 3); n++) {
        const o =
          Math.max(2.95, Math.min(w, 9)) +
          noise(i * 3 + n, q * 17 + 40) ** 1.6 * 6 -
          0.2;
        if (o > reach[q < 0 ? 0 : 1][i] + 3) continue;
        const [x, y] = roadPoint((i + noise(i, n + 60 * q)) * STEP, o * q);
        const m = ground.normal(x, y);
        if (m[2] < 0.72) continue;
        put(
          4,
          x,
          y,
          ground.height(x, y) - 0.03,
          0.34 + noise(n, i) * 0.4,
          noise(i, n) * 9,
          0.9,
          0.5 + noise(i + 5, n) * 0.4,
        );
      }
    }
  return lists;
}

/**
 * One square's worth of one thing, at the size it's drawn from each distance.
 * Things nearest the camera get every triangle, and those across the valley a
 * few.
 */
function gather(lists: Map<string, number[]>, lite: boolean): Crowd[] {
  const [close, mid] = [NEAR(lite), MID(lite)];
  const crowds: Crowd[] = [];
  const crowd = (
    what: Crowd["what"],
    from: number,
    to: number,
    fill: number[],
    shape = 0,
  ): Crowd => {
    const n = fill.length / 7;
    const poses = new Float32Array(n * 16);
    const shades = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      pose(
        poses,
        i * 16,
        fill[o],
        fill[o + 1],
        fill[o + 2],
        fill[o + 3],
        fill[o + 4],
        fill[o + 5],
      );
      const tone = fill[o + 6];
      shades[i * 3] = tone;
      shades[i * 3 + 1] = tone * (shape < 4 ? 1.02 : 1);
      shades[i * 3 + 2] = tone * (shape < 5 ? 0.92 : 1.03);
    }
    const c: Crowd = { what, from, to, poses, shades };
    crowds.push(c);
    return c;
  };
  const woods = new Map<string, number[]>();
  const birches = new Map<string, number[]>();
  for (const [key, l] of lists) {
    const [shape, ...where] = key.split(",");
    const n = Number(shape);
    // The stones have their own way (scene.ts lineUp).
    if (n === 5) continue;
    if (n === 4) {
      crowd(n, -1e9, 120, l, n);
      continue;
    }
    crowd(n, -1e9, n === 3 ? mid : close, l, n);
    const cell = where.join(",");
    // One crown stands in for all three birches, pulled to each one's shape.
    const [wide, tall] = [
      [1, 1],
      [0.8, 1.16],
      [1.2, 0.76],
      [0.55, 0.26],
    ][n];
    const same: number[] = [];
    for (let i = 0; i < l.length; i += 7)
      same.push(
        l[i],
        l[i + 1],
        l[i + 2],
        l[i + 3] * wide,
        l[i + 4],
        (l[i + 5] * tall) / wide,
        l[i + 6],
      );
    for (const map of n === 3 ? [woods] : [woods, birches]) {
      const all = map.get(cell);
      if (all) all.push(...same);
      else map.set(cell, [...same]);
    }
  }
  for (const l of birches.values()) crowd("birch", close, mid, l);
  const blocks = new Map<string, number[]>();
  const block = (cell: string) =>
    cell
      .split(",")
      .map((v) => Math.floor(Number(v) / 3))
      .join(",");
  for (const [cell, l] of woods) {
    const key = block(cell);
    const all = blocks.get(key);
    if (all) all.push(...l);
    else blocks.set(key, [...l]);
  }
  // Across the valley a few full trees look the same as many small ones.
  const thinned = (l: number[], every: number, wide: number) => {
    const some: number[] = [];
    for (let i = 0; i < l.length; i += 7 * every)
      some.push(
        l[i],
        l[i + 1],
        l[i + 2],
        l[i + 3] * wide,
        l[i + 4],
        (l[i + 5] * (1 + (wide - 1) * 0.35)) / wide,
        l[i + 6],
      );
    return some;
  };
  const big = new Map<string, number>();
  for (const [key, l] of blocks) {
    big.set(key, crowds.length);
    crowd("wood", mid, 2600, thinned(l, 4, 1.7));
  }
  for (const [cell, l] of woods)
    crowd("wood", mid, 2600, thinned(l, 2, 1.3)).block = big.get(block(cell));
  return crowds;
}

/** Guard stones along the drops, as on the real road. They aren't fixed down. */
function layGuards(ground: Terrain): Stone[] {
  const stones: Stone[] = [];
  for (let i = 4; i < N - 4; i++)
    for (const q of [-1, 1]) {
      const [c0, c1] = q < 0 ? [7, 4] : [8, 11];
      const drop = ground.side(i, c0) - ground.side(i, c1);
      const w = q < 0 ? road.left[i] : road.right[i];
      const every = bridge(i) ? 1 : 3;
      if (!(bridge(i) || drop > 1.5) || i % every) continue;
      // As far out as there's still ground to stand on.
      let o = bridge(i)
        ? 2.85
        : Math.min(Math.max(3, w), reach[q < 0 ? 0 : 1][i]);
      const level = (d: number) =>
        ground.height(
          ...(roadPoint(i * STEP, d * q).slice(0, 2) as [number, number]),
        );
      while (o > 2.8 && level(o + 0.15) < road.z[i] - 0.35) o -= 0.15;
      const [x, y] = roadPoint(i * STEP, o * q);
      stones.push({
        x,
        y,
        z: Math.min(level(o), road.z[i] + 0.3) + 0.12,
        turn: noise(i, q + 3) * 6,
        size: 0.62 + noise(i, q + 9) * 0.3,
      });
    }
  return stones;
}

/** Any canvas, a page's or a worker's. */
interface Paper {
  width: number;
  height: number;
  getContext(
    id: "2d",
    o: { willReadFrequently: boolean },
  ): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
}
export interface Plan {
  w: number;
  h: number;
  d: Uint8Array;
}

/** Where the strip is, seen from above, for the walls to leave out. */
export function drawPlan(paper: (w: number, h: number) => Paper): Plan {
  const CM = 4;
  const [w, h] = [(cols - 1) * CM, (rows - 1) * CM];
  const pen = paper(w, h).getContext("2d", { willReadFrequently: true })!;
  pen.fillStyle = "#fff";
  const k = CM / GS;
  for (let i = 0; i < N - 1; i++)
    for (const q of [0, 1]) {
      const inset = (n: number) => {
        const w = Math.min(16, reach[q][n]);
        return (w - Math.min(1.6, 0.45 + (w - 2.8) * 0.6)) * (q ? 1 : -1);
      };
      pen.beginPath();
      for (const [n, o] of [
        [i, inset(i)],
        [i, 0],
        [i + 1, 0],
        [i + 1, inset(i + 1)],
      ]) {
        const [x, y] = roadPoint(n * STEP, o);
        pen.lineTo(x * k, (BH - y) * k);
      }
      pen.fill();
      const [x, y] = roadPoint(i * STEP);
      pen.fillRect(x * k - 1, (BH - y) * k - 1, 2, 2);
    }
  const px = pen.getImageData(0, 0, w, h).data;
  const d = new Uint8Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = px[i * 4 + 3];
  return { w, h, d };
}

/** Every array in there, to hand over to another thread rather than copy. */
export function buffersOf(value: unknown, found = new Set<ArrayBuffer>()) {
  if (ArrayBuffer.isView(value)) found.add(value.buffer as ArrayBuffer);
  else if (value && typeof value === "object")
    for (const v of Object.values(value)) buffersOf(v, found);
  return found;
}
