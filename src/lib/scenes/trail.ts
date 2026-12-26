import type { Painter } from "./engine";
import {
  COVER,
  lastOf,
  type Passing,
  screenGrid,
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/** How long a hole in the paper takes to open all the way. */
const GROW = 140;

/**
 * The page opening behind something as it leaves. `discs` says what it covers
 * at a moment (CSS px: x, y, r and so on), and from there the paper goes at
 * `speed` px a ms, until none is left. A hole takes a moment to open, so it
 * starts `early` ms sooner, or a fast one drags a patch of paper behind it.
 * `hold` keeps the paper round a point until a moment of its own, given how
 * far a hole there reaches.
 */
export function openTrail(
  w: number,
  h: number,
  from: number,
  to: number,
  discs: (t: number) => number[],
  speed = 2.2,
  early = 120,
  hold?: (x: number, y: number, reach: number) => number,
): { end: number; cut(p: Painter, t: number): void } {
  const grid = screenGrid(w, h, wakeStep(w, h));
  const passing: Passing[] = [];
  for (let t = from; t <= to; t += 30)
    passing.push({ t: Math.max(from, t - early), discs: discs(t) });
  const times = wakeTimes(grid, passing, (d) => 40 + d / speed, 50);
  if (hold)
    times.forEach((time, i) => {
      const x = (i % grid.cols) * grid.step;
      const y = Math.floor(i / grid.cols) * grid.step;
      times[i] = Math.max(time, hold(x, y, grid.step * COVER));
    });
  const holes = new Float32Array(grid.cols * grid.rows * 3);
  return {
    end: lastOf(times) + GROW,
    cut(p, t) {
      if (t >= from) p.cut(holes, wakeHoles(times, grid, t, GROW, holes));
    },
  };
}
