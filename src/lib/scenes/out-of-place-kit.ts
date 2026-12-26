import { commas } from "../plain-format";
import type { Painter } from "./engine";
import {
  apply,
  backOut,
  clamp01,
  type Dots,
  easeOut,
  ID,
  lerp,
  makeDots,
  type Mat,
  type Pt,
  seg,
  smootherstep,
} from "./stage";

/**
 * Parts Out of place's scenes share: Narrow nature's red finder box, closing
 * on the stowaway and locking on with a short red label; the dotted line it
 * leaves along on its way home; and the km tape that counts up beside it.
 * The finder is copied from globe.ts (its box, timing feel and lock tick)
 * until the daily puzzles share one helper.
 */

/** How long the lock takes, as the globe's. */
export const LOCK_MS = 180;

export interface FinderOpts {
  /** When the box starts closing in, and when it locks on. */
  from: number;
  lock: number;
  /** The box it ends on, card units: middle and half sizes. */
  box: readonly [number, number, number, number];
  /** How much bigger than that it starts. */
  wide?: number;
  label: string;
  /** Takes the whole finder away, 1 to 0. */
  fade?: number;
  /** Carries the box along with what it's locked on. */
  m?: Mat;
}

/** The finder at scene time `t`: corners closing in, then the lock's ticks and label. */
export function finder(p: Painter, t: number, o: FinderOpts): void {
  const find = seg(t, o.from, o.lock);
  if (find <= 0) return;
  const [cx, cy, hx0, hy0] = o.box;
  const m = o.m ?? ID;
  const lock = seg(t, o.lock, o.lock + LOCK_MS);
  // The globe's pulse, as a few units rather than a share of the box.
  const pulse = 6 * Math.sin(Math.PI * lock);
  const k = backOut(find, 1.1);
  const wide = o.wide ?? 1.5;
  const hx = lerp(hx0 * wide, hx0, k) - pulse;
  const hy = lerp(hy0 * wide, hy0, k) - pulse;
  const alpha = smootherstep(find / 0.25) * (o.fade ?? 1);
  if (alpha <= 0.003) return;
  const at = (x: number, y: number): Pt => apply(m, x, y);
  const half = Math.min(hx, hy);
  const arm = Math.min(half * 0.45, 12 + half * 0.1);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = cx + sx * hx;
    const y = cy + sy * hy;
    p.line([at(x, y - sy * arm), at(x, y), at(x - sx * arm, y)], {
      width: 2.5,
      color: "red",
      alpha,
      halo: 2,
    });
  }
  const tick = smootherstep(lock / 0.6) * alpha;
  if (tick <= 0) return;
  // The lock's ticks reach in from each side, short enough to stay off the animal.
  const reach = lerp(0, Math.min(18, half * 0.3), smootherstep(lock));
  for (const [a, b] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ]) {
    const x = cx + a * hx;
    const y = cy + b * hy;
    p.line([at(x, y), at(x - a * reach, y - b * reach)], {
      width: 2,
      color: "red",
      alpha: tick,
      halo: 1.5,
    });
  }
  const [lx, ly] = at(cx - hx, cy + hy);
  p.label(o.label, lx, ly, { dy: 9, color: "red", alpha: tick });
}

/**
 * The tape's readings in miles, from 0 up to `km` converted: it runs quickly at first and
 * slows onto the answer, in a few steps, so each reading is a label the page
 * has drawn ahead of time.
 */
export function tape(km: number, steps = 18): string[] {
  const mi = Math.round(km * 0.621371);
  const out: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const v =
      i === steps ? mi : Math.round((mi * easeOut(i / steps, 2.6)) / 10) * 10;
    out.push(`${commas(v)} mi`);
  }
  return out;
}

/** The reading at `u` (0 to 1) through the count. */
export const reading = (readings: readonly string[], u: number) =>
  readings[Math.round(clamp01(u) * (readings.length - 1))];

/**
 * Ask for labels ahead of when they show. Labels come from the page as
 * pictures (worker.ts) and are left out until they arrive, so a count that
 * asked for each reading as it came up would blink. Drawn off the plate at
 * the faintest alpha a label is drawn at, they're ready by the time they're
 * needed.
 */
export function warmLabels(
  p: Painter,
  ink: readonly string[],
  red: readonly string[] = [],
): void {
  for (const text of ink)
    p.label(text, -4000, -4000, { alpha: 0.004, color: "ink" });
  for (const text of red)
    p.label(text, -4000, -4000, { alpha: 0.004, color: "red" });
}

/**
 * The dotted line it leaves along: dots `gap` apart on the path it takes
 * (`path`, reached at `times`), in the plate's pen, each with the moment
 * it's passed, so the line only ever runs as far as it has got.
 */
export function dottedLine(
  path: readonly Pt[],
  times: readonly number[],
  gap: number,
  r: number,
): { dots: Dots; at: Float32Array } {
  const xs: number[] = [];
  const ys: number[] = [];
  const at: number[] = [];
  let carry = gap * 0.5;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1];
    const [x1, y1] = path[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    let d = carry;
    while (d <= len) {
      const k = d / Math.max(1e-6, len);
      xs.push(lerp(x0, x1, k));
      ys.push(lerp(y0, y1, k));
      at.push(lerp(times[i - 1], times[i], k));
      d += gap;
    }
    carry = d - len;
  }
  return {
    dots: makeDots(
      xs,
      ys,
      xs.map(() => r),
    ),
    at: Float32Array.from(at),
  };
}
