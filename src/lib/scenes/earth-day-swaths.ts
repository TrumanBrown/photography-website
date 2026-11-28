import type { DrawOpts, Painter } from "./engine";
import {
  backOut,
  type Box,
  type Cam,
  type Dots,
  easeOut,
  lastOf,
  lerp,
  type Passing,
  type Pt,
  screenGrid,
  seg,
  smootherstep,
  toScreen,
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/**
 * What One day on Earth's two opening scenes (earth-day.ts, the globe, and
 * earth-day-b.ts, the flat map) share. Each plate shows one day's picture
 * with the side the day hasn't reached yet thinned to a sprinkle. The scene
 * has the satellite paint that side in, a strip of dots one orbit at a time,
 * each strip filling from south to north the way NOAA-20 crosses the day
 * side. Then a held beat, and Narrow nature's red finder box locks onto the
 * storm with the date stamped under it, and the page opens along the last
 * strip.
 *
 * The finder is copied from globe.ts for now; the daily puzzles' scenes get
 * one shared finder when they're ported.
 */

/**
 * The extra ink the thinned side needs to look like the day, written by the
 * stipple-plates skill's stipple.py (`scene_tone`) next to the plate: a grid
 * of `step` card units from (x, y), w by h cells, each 4 bits (k/15 of 0.96),
 * two cells a byte, in base64, for each theme.
 */
export interface ToneGrid {
  step: number;
  x: number;
  y: number;
  w: number;
  h: number;
  light: string;
  dark: string;
}

/** The grid as a tone to stipple (0 to 1, card units) and the box it covers. */
export function toneOf(
  grid: ToneGrid,
  dark: boolean,
): { tone: (x: number, y: number) => number; box: Box } {
  const { step, x: x0, y: y0, w, h } = grid;
  const bytes = atob(dark ? grid.dark : grid.light);
  const v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) {
    const b = bytes.charCodeAt(i >> 1);
    v[i] = ((i & 1 ? b & 15 : b >> 4) / 15) * 0.96;
  }
  const at = (i: number, j: number) =>
    v[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))];
  return {
    tone(x, y) {
      // Between the cells' middles.
      const fx = (x - x0) / step - 0.5;
      const fy = (y - y0) / step - 0.5;
      const i = Math.floor(fx);
      const j = Math.floor(fy);
      const a = fx - i;
      const b = fy - j;
      return (
        (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
        (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
      );
    },
    box: [x0, y0, x0 + w * step, y0 + h * step],
  };
}

/** Dots in the order they're painted, and when each is. */
export interface Painted {
  dots: Dots;
  at: Float32Array;
}

/** Sort `d` by `when` each dot is painted, scene ms. */
export function paintOrder(
  d: Dots,
  when: (x: number, y: number) => number,
): Painted {
  const times = new Float32Array(d.n);
  for (let i = 0; i < d.n; i++) times[i] = when(d.x[i], d.y[i]);
  const order = Array.from({ length: d.n }, (_, i) => i).sort(
    (a, b) => times[a] - times[b],
  );
  const out: Painted = {
    dots: {
      x: new Float32Array(d.n),
      y: new Float32Array(d.n),
      r: new Float32Array(d.n),
      n: d.n,
    },
    at: new Float32Array(d.n),
  };
  order.forEach((from, to) => {
    out.dots.x[to] = d.x[from];
    out.dots.y[to] = d.y[from];
    out.dots.r[to] = d.r[from];
    out.at[to] = times[from];
  });
  return out;
}

/** How many of the sorted times are at or before `t`. */
function upTo(at: Float32Array, t: number): number {
  let lo = 0;
  let hi = at.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const view = (d: Dots, a: number, b: number): Dots => ({
  x: d.x.subarray(a, b),
  y: d.y.subarray(a, b),
  r: d.r.subarray(a, b),
  n: b - a,
});

/**
 * Sizes a dot goes through as it's painted, oldest first: it comes in small,
 * swells past its size and settles, so the edge the satellite has reached
 * reads as a bolder band sweeping up the strip.
 */
const STEPS = [1, 1.12, 1.28, 0.55];

/**
 * The dots painted by `t`, each settling over `grow` ms. They're sorted, so
 * this is a few slices of one set a frame, not work per dot.
 */
export function drawPainted(
  p: Painter,
  s: Painted,
  t: number,
  grow: number,
  o: DrawOpts = {},
) {
  let from = 0;
  for (let k = 0; k < STEPS.length; k++) {
    const to = upTo(s.at, t - (grow * (STEPS.length - 1 - k)) / STEPS.length);
    if (to > from)
      p.dots(view(s.dots, from, to), undefined, { ...o, size: STEPS[k] });
    from = Math.max(from, to);
  }
}

/** The finder: box size and how far through its lock, at a moment. */
export interface Finder {
  /** It appears around the whole picture here... */
  from: number;
  /** ...creeps in through the held beat... */
  snap: number;
  /** ...and snaps onto the target, ticking, here. */
  lock: number;
  /** Where it starts (the picture's middle) and its half size there, card units. */
  x0: number;
  y0: number;
  wide: number;
  /** Where it locks on, and its half size then. */
  x: number;
  y: number;
  box: number;
  label: string;
  /** The label's text width at the page's label font, CSS px. */
  labelW: number;
}

const LOCK_MS = 180;
/** The stamp under the box comes down over this long, like the site's stamps. */
const STAMP_MS = 220;
const STAMP_TILT = -2;

/**
 * Narrow nature's red finder box (globe.ts): it closes in, then locks on
 * with a pulse and ticks reaching in from its sides, and its label comes
 * down like the site's stamps (src/lib/motion.ts), in a red frame.
 */
export function drawFinder(
  p: Painter,
  t: number,
  f: Finder,
  cam: Cam,
  fade = 1,
) {
  const appear = seg(t, f.from, f.snap);
  if (appear <= 0) return;
  // A slow creep through the held beat, then the snap.
  const creep = easeOut(appear, 2);
  const snap = seg(t, f.snap, f.lock);
  const k = lerp(0.18 * creep, 1, backOut(snap, 1.1));
  const lock = seg(t, f.lock, f.lock + LOCK_MS);
  const pulse = 1 - 0.12 * Math.sin(Math.PI * lock);
  const half = lerp(f.wide, f.box, k) * pulse;
  const cx = lerp(f.x0, f.x, k);
  const cy = lerp(f.y0, f.y, k);
  const alpha = smootherstep(appear / 0.4) * fade;
  const arm = Math.min(half * 0.45, 12 + half * 0.1);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = cx + sx * half;
    const y = cy + sy * half;
    p.line(
      [
        [x, y - sy * arm],
        [x, y],
        [x - sx * arm, y],
      ],
      { width: 2.5, color: "red", alpha, halo: 2 },
    );
  }
  const tick = smootherstep(lock / 0.6) * alpha;
  if (tick > 0) {
    const inner = half * lerp(1, 0.45, smootherstep(lock));
    for (const [a, b] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ])
      p.line(
        [
          [cx + a * half, cy + b * half],
          [cx + a * inner, cy + b * inner],
        ],
        { width: 2, color: "red", alpha: tick, halo: 1.5 },
      );
  }
  drawStamp(p, t - f.lock, f, cx - half, cy + half, cam, fade);
}

/**
 * The date under the box, stamped: its frame comes down big and turned,
 * lands a touch small and settles (stampLandFrames in motion.ts), and the
 * date shows the moment it touches.
 */
function drawStamp(
  p: Painter,
  age: number,
  f: Finder,
  x: number,
  y: number,
  cam: Cam,
  fade: number,
) {
  if (age <= 0) return;
  const u = Math.min(1, age / STAMP_MS);
  const down = Math.min(1, u * 2);
  const scale =
    u < 0.5
      ? lerp(1.9, 0.94, down * down)
      : lerp(0.94, 1, smootherstep((u - 0.5) * 2));
  const turn = ((STAMP_TILT - 10 * (1 - down * down)) * Math.PI) / 180;
  const alpha = Math.min(1, down * 1.6) * fade;
  // In CSS px from the box's corner: the frame's top 9 px under it, the
  // text 8 px in and 15 px down (the label art has 4 px of halo round it).
  const px = 1 / cam.s;
  const w = f.labelW + 14;
  const h = 24;
  const mx = x + (1 + w / 2) * px;
  const my = y + 21 * px;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const corner = (ax: number, ay: number): Pt => {
    const dx = ax * scale * px;
    const dyy = ay * scale * px;
    return [mx + dx * c - dyy * s, my + dx * s + dyy * c];
  };
  const hw = w / 2;
  const hh = h / 2;
  // Its paper, like the site's stamps: a line with square ends, all margin.
  p.line([corner(-hw + hh, 0), corner(hw - hh, 0)], {
    width: 0.01,
    color: "red",
    alpha: 0.86 * alpha,
    halo: hh * scale,
  });
  p.line(
    [
      corner(-hw, -hh),
      corner(hw, -hh),
      corner(hw, hh),
      corner(-hw, hh),
      corner(-hw, -hh),
    ],
    { width: 2, color: "red", alpha, halo: 2 },
  );
  if (down >= 1)
    p.label(f.label, x, y, { dx: 4, dy: 11, color: "red", alpha: fade });
}

/** A strip's middle, as world points from south to north, with when the wake passes each. */
export interface Trail {
  pts: Pt[];
  at: number[];
  /** The strip's half width there, card units. */
  r: number[];
}

/**
 * The page opening along the last strip: the wake runs up it, then spreads
 * out over the screen. Returns when it's all open, and the holes at `t`.
 */
export function opening(trail: Trail, cam: Cam, w: number, h: number) {
  const grid = screenGrid(w, h, wakeStep(w, h));
  const passing: Passing[] = trail.pts.map(([x, y], i) => {
    const [sx, sy] = toScreen(cam, x, y);
    return { t: trail.at[i], discs: [sx, sy, trail.r[i] * cam.s] };
  });
  const times = wakeTimes(grid, passing, (d) => 30 + d / SPREAD);
  const holes = new Float32Array(grid.cols * grid.rows * 3);
  return {
    done: lastOf(times) + GROW,
    holes(t: number) {
      return { holes, count: wakeHoles(times, grid, t, GROW, holes) };
    },
  };
}

/** How fast the page opens out from the strip, CSS px a ms, and how long each hole takes to open. */
const SPREAD = 3.4;
const GROW = 140;
