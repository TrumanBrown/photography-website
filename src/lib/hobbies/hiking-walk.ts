/**
 * The walk as numbers: where he is, which photo comes next, and how the
 * layers sit behind him. No DOM, so it's tested on its own
 * (hiking-walk.test.ts); hiking.ts draws it.
 */
import { commas } from "../plain-format";
import { CORE } from "./hiking-scene";

/** How fast he walks, scene px a second, and one step of the drawing. */
export const PACE = 92;
export const STRIDE = 3.4;
/** How long a photo stays up before he walks on, ms. */
export const LOOK_MS = 2600;

export interface Stop {
  at: number;
}

/** The first stop past `pos`, or null at the end. */
export function nextStop(stops: readonly Stop[], pos: number): number | null {
  const i = stops.findIndex((s) => s.at > pos + 1e-6);
  return i < 0 ? null : i;
}

/** Every stop he's come to by `pos`. */
export const reached = (stops: readonly Stop[], pos: number): number =>
  stops.filter((s) => s.at <= pos + 1e-6).length;

/** The stop someone dragging to `pos` is standing at, if there's one. */
export function stopAt(
  stops: readonly Stop[],
  pos: number,
  within = 0.012,
): number | null {
  let best: number | null = null;
  stops.forEach((s, i) => {
    const d = Math.abs(s.at - pos);
    if (d <= within && (best === null || d < Math.abs(stops[best].at - pos)))
      best = i;
  });
  return best;
}

/**
 * On from `pos` for `ms`, up to the next photo or the end, never past it. A
 * long frame (a tab coming back) counts as one ordinary one.
 */
export function step(
  stops: readonly Stop[],
  pos: number,
  ms: number,
): { pos: number; stop: number | null } {
  const to = pos + (PACE * Math.min(50, ms)) / 1000 / CORE;
  const i = nextStop(stops, pos);
  if (i !== null && to >= stops[i].at) return { pos: stops[i].at, stop: i };
  return { pos: Math.min(1, to), stop: null };
}

export interface Frame {
  /** The stage in scene px. */
  W: number;
  H: number;
}

/** Where he stands on the stage, and where the horizon is. */
export function footing({ W, H }: Frame): {
  x: number;
  y: number;
  sky: number;
} {
  return {
    x: Math.round(W * (W < 240 ? 0.3 : 0.34)),
    // Lower on a phone, so a photo fits above him.
    y: Math.round(H * (W < 240 ? 0.84 : 0.76)),
    sky: Math.round(H * 0.47),
  };
}

/** How far the view has slid at `pos`: all of it goes by over the walk. */
export const viewShift = (pos: number, wide: number, W: number): number =>
  Math.max(0, wide - W) * Math.min(1, Math.max(0, pos));

/** "5,240 ft", to the nearest ten, from metres. */
export function feetText(m: number): string {
  return `${commas(Math.round((m * 3.28084) / 10) * 10)} ft`;
}

/**
 * A photo's caption without the place on the end ("A marmot, Sauk Mountain"):
 * the hike's name is already up there. Only a last part in capitals goes.
 */
export function shortCaption(caption: string): string {
  const cut = caption.replace(/, \p{Lu}[^,()]*$/u, "");
  return cut.length > 3 ? cut : caption;
}

/** The trail's outline for a small drawing: "M0 20 L4 18 ..." */
export function outline(
  heights: readonly number[],
  w: number,
  h: number,
  points = 60,
): string {
  const lo = Math.min(...heights);
  const hi = Math.max(...heights);
  const out: string[] = [];
  for (let i = 0; i <= points; i++) {
    const v = heights[Math.round((i / points) * (heights.length - 1))];
    const y = h - ((v - lo) / Math.max(1, hi - lo)) * h;
    out.push(`${((i / points) * w).toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${out.join("L")}`;
}
