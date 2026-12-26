/**
 * The ground at Trollstigen, for driving on and for drawing: Kartverket's
 * survey as a 5 m grid, the 1 m detail along the road's edges, and a coarse
 * ring of mountains past them, so there's ground wherever the car ends up.
 * Pure: the pictures come in as pixels, so it's tested in Node.
 */
import { N, STEP, headingAt } from "./road";
import road from "./road.json";

export interface Pixels {
  w: number;
  h: number;
  /** Four bytes a pixel. */
  d: ArrayLike<number>;
}
export type Surface =
  "asphalt" | "gravel" | "grass" | "heath" | "forest" | "scree" | "rock";
export interface OnRoad {
  /** Metres up the road and right of its middle. */
  s: number;
  d: number;
}
export type V3 = [number, number, number];

const { cols, rows, step: GS, w: BW, h: BH } = road.box;
const ACROSS = [0, ...road.across];

export interface Terrain {
  raw: Float32Array;
  cover: Uint8Array;
  /** Height of the roadside at a step and a column of the strip (0 to 15, left to right). */
  side(i: number, c: number): number;
  far(i: number, j: number): number;
  height(x: number, y: number): number;
  /** Straight up from the ground, one long. */
  normal(x: number, y: number, out?: V3): V3;
  /** Where on the road a point is, if it's within about 25 m of it. */
  onRoad(x: number, y: number): OnRoad | null;
  surface(x: number, y: number): Surface;
}

/* The road's points, by 12 m squares: POINTS holds them square by square, and
   FIRST where each square's begin. NEARBY marks every square with a point in it
   or within two squares of it. */
const C = 12;
const PAST = 3;
const squareOf = (v: number) => Math.floor(v / C);
const A0 = squareOf(Math.min(...road.x)) - PAST;
const B0 = squareOf(Math.min(...road.y)) - PAST;
const AW = squareOf(Math.max(...road.x)) + PAST - A0 + 1;
const DOWN = squareOf(Math.max(...road.y)) + PAST - B0 + 1;
const FIRST = new Int32Array(AW * DOWN + 1);
const POINTS = new Int32Array(N);
const NEARBY = new Uint8Array(AW * DOWN);
{
  const at = Array.from(
    { length: N },
    (_, i) => (squareOf(road.x[i]) - A0) * DOWN + squareOf(road.y[i]) - B0,
  );
  for (const o of at) FIRST[o + 1]++;
  for (let o = 0; o < AW * DOWN; o++) FIRST[o + 1] += FIRST[o];
  const next = FIRST.slice();
  at.forEach((o, i) => (POINTS[next[o]++] = i));
  for (const o of at)
    for (let p = -2; p <= 2; p++)
      for (let q = -2; q <= 2; q++) NEARBY[o + p * DOWN + q] = 1;
}

function read(near: Pixels): Pick<Terrain, "raw" | "cover"> {
  const raw = new Float32Array(cols * rows);
  const cover = new Uint8Array(cols * rows);
  for (let i = 0; i < raw.length; i++) {
    raw[i] = (near.d[i * 4] * 256 + near.d[i * 4 + 1]) / 20;
    cover[i] = near.d[i * 4 + 2];
  }
  return { raw, cover };
}

/** `near` is the survey's own picture, or what was read from it before. */
export function makeTerrain(
  near: Pixels | Pick<Terrain, "raw" | "cover">,
  farPx: Pixels,
  strip: Pixels,
): Terrain {
  const { raw, cover } = "raw" in near ? near : read(near);
  const side = (i: number, c: number) => {
    const o = (Math.max(0, Math.min(N - 1, i)) * 16 + c) * 4;
    return (strip.d[o] * 256 + strip.d[o + 1]) / 20;
  };
  const FN = road.far.n;
  const far = (i: number, j: number) => {
    const o =
      (Math.max(0, Math.min(FN - 1, j)) * FN +
        Math.max(0, Math.min(FN - 1, i))) *
      4;
    return (farPx.d[o] * 256 + farPx.d[o + 1]) / 20;
  };
  const mix4 = (
    g: (a: number, b: number) => number,
    fx: number,
    fy: number,
  ) => {
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const [u, v] = [fx - i, fy - j];
    return (
      (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) +
      (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v
    );
  };
  const wide = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x <= BW && y <= BH)
      return mix4(
        (a, b) => raw[Math.min(rows - 1, b) * cols + Math.min(cols - 1, a)],
        Math.min(cols - 1.001, x / GS),
        Math.min(rows - 1.001, (BH - y) / GS),
      );
    return mix4(
      far,
      (x - road.far.x) / road.far.step,
      (road.far.y - y) / road.far.step,
    );
  };

  const onRoad = (x: number, y: number): OnRoad | null => {
    const a = Math.floor(x / C) - A0;
    const b = Math.floor(y / C) - B0;
    // Most of the mountain is nowhere near the road, and says so at once.
    if (a < 0 || b < 0 || a >= AW || b >= DOWN || !NEARBY[a * DOWN + b])
      return null;
    let best = 26 * 26;
    let at = -1;
    for (let p = Math.max(0, a - 2); p <= Math.min(AW - 1, a + 2); p++)
      for (let q = Math.max(0, b - 2); q <= Math.min(DOWN - 1, b + 2); q++) {
        const o = p * DOWN + q;
        for (let e = FIRST[o]; e < FIRST[o + 1]; e++) {
          const i = POINTS[e];
          const m = (road.x[i] - x) ** 2 + (road.y[i] - y) ** 2;
          if (m < best) {
            best = m;
            at = i;
          }
        }
      }
    if (at < 0) return null;
    const h = headingAt(at * STEP);
    const [dx, dy] = [x - road.x[at], y - road.y[at]];
    return {
      s: at * STEP + dx * Math.cos(h) + dy * Math.sin(h),
      d: dx * Math.sin(h) - dy * Math.cos(h),
    };
  };
  const reach = [road.reach.left, road.reach.right];
  /** The strip's height at a step, `o` metres out on one side. */
  const across = (i: number, right: boolean, o: number): number => {
    const most = reach[right ? 1 : 0][i];
    const z = (k: number) =>
      k === 0 ? road.z[i] : side(i, right ? 7 + k : 8 - k);
    let k = 1;
    while (k < 8 && Math.min(ACROSS[k], most) < o) k++;
    const [p, q] = [Math.min(ACROSS[k - 1], most), Math.min(ACROSS[k], most)];
    const t = q > p ? Math.min(1, (o - p) / (q - p)) : 1;
    return z(k - 1) + (z(k) - z(k - 1)) * t;
  };
  const height = (x: number, y: number): number => {
    const p = onRoad(x, y);
    if (!p || p.s < 0 || p.s > (N - 1) * STEP) return wide(x, y);
    const f = Math.min(N - 1.001, p.s / STEP);
    const i = Math.floor(f);
    const o = Math.abs(p.d);
    const right = p.d > 0;
    const edge = reach[right ? 1 : 0][i];
    if (o > edge) return wide(x, y);
    const z =
      across(i, right, o) * (1 - f + i) + across(i + 1, right, o) * (f - i);
    // Its last stretch eases into the grid, as the drawing does.
    const last = Math.max(2.8, edge * 0.8);
    return o > last
      ? z + (wide(x, y) - z) * ((o - last) / Math.max(0.1, edge - last))
      : z;
  };
  const normal = (x: number, y: number, out: V3 = [0, 0, 1]): V3 => {
    const e = 0.35;
    const gx = (height(x + e, y) - height(x - e, y)) / (2 * e);
    const gy = (height(x, y + e) - height(x, y - e)) / (2 * e);
    const l = Math.hypot(gx, gy, 1);
    out[0] = -gx / l;
    out[1] = -gy / l;
    out[2] = 1 / l;
    return out;
  };
  const KINDS: Record<number, Surface> = {
    10: "forest",
    20: "heath",
    30: "grass",
    40: "grass",
    50: "gravel",
    90: "heath",
    95: "forest",
    100: "heath",
  };
  const surface = (x: number, y: number): Surface => {
    const p = onRoad(x, y);
    if (p && Math.abs(p.d) < 2.75) return "asphalt";
    if (p) {
      const i = Math.max(0, Math.min(N - 1, Math.round(p.s / STEP)));
      if (Math.abs(p.d) < (p.d > 0 ? road.right : road.left)[i])
        return "gravel";
    }
    if (x < 0 || y < 0 || x > BW || y > BH) return "grass";
    return (
      KINDS[cover[Math.round((BH - y) / GS) * cols + Math.round(x / GS)]] ??
      "scree"
    );
  };
  return { raw, cover, side, far, height, normal, onRoad, surface };
}
