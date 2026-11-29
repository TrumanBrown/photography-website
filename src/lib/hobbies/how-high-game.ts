/**
 * How high's rules as pure functions: the points, the tiers, how heights
 * print, the round of the day, saved progress, the share text and the
 * camera's zoom from the whole gauge to the real land. how-high.ts plays them.
 *
 * Everything a player reads is in feet, and the score is measured in the
 * same round feet How to play names (within 150 ft keeps every point). The
 * drawing stays in metres, the unit of the terrain tiles and the bands, and
 * converts through src/lib/units.ts.
 */
import { TIER_SQUARE } from "./pixel-game";
import {
  dailyRound,
  dayOf,
  readDay,
  shareText as dailyShare,
} from "./puzzle-daily";
import { count, feetOf, feetToMetres, metresToFeet } from "../units";

/** The most a round can score, with the first card free. */
export const MAX_SCORE = 5000;
/** What each card after the first costs. */
export const PER_CARD = 500;
/** The flag moves in steps of this many feet. */
export const FLAG_STEP = 50;
/** A big step: Shift with an arrow, Page Up and Page Down. */
export const FLAG_BIG = 500;
/** Where the flag can go, in feet: the guessing mountain's salt pan to its summit. */
export const FLAG_MIN = -1000;
export const FLAG_MAX = 20500;
/** The gauge as the guessing mountain draws it, in metres. */
export const GAUGE_LOW = feetToMetres(-1300);
export const GAUGE_HIGH = feetToMetres(21000);

/** A flag this close keeps every point. */
export const FULL_WITHIN = 150;
/** Past that, the points ease off over about this many feet. */
const EASE = 3000;

export type Tier = 0 | 1 | 2 | 3 | 4;

/** The verdict for each tier, the widest miss first. */
export const VERDICTS = [
  "Way off",
  "Not quite",
  "Right life zone",
  "Near enough",
  "Spot on",
] as const;

/** Each tier's reach in feet: spot on, near enough, right life zone, not quite. */
export const TIER_FT = [150, 800, 2500, 5000] as const;

/** The tier for a miss of `off` feet. */
export function tierFor(off: number): Tier {
  const f = Math.abs(off);
  return f <= TIER_FT[0]
    ? 4
    : f <= TIER_FT[1]
      ? 3
      : f <= TIER_FT[2]
        ? 2
        : f <= TIER_FT[3]
          ? 1
          : 0;
}

/** The most you can score after seeing `shown` cards. */
export function capFor(shown: number): number {
  const n = Math.min(6, Math.max(1, Math.round(shown)));
  return MAX_SCORE - PER_CARD * (n - 1);
}

/** How much of the cap a miss of `off` feet keeps: all of it within 150 ft, then easing off. */
export function accuracy(off: number): number {
  const f = Math.abs(off);
  return f <= FULL_WITHIN ? 1 : Math.exp(-(f - FULL_WITHIN) / EASE);
}

/** The score, to the nearest 10. */
export function scoreFor(shown: number, off: number): number {
  return Math.round((capFor(shown) * accuracy(off)) / 10) * 10;
}

/** "5,400 ft", with a real minus sign below sea level. */
export function feetText(ft: number): string {
  return `${count(Math.round(ft))} ft`;
}

/** A band's end in feet as a card prints it: to 50 ft under 1,000 ft, to 100 ft above. */
export function bandFeet(m: number): number {
  const ft = metresToFeet(m);
  const step = Math.abs(ft) < 1000 ? 50 : 100;
  const r = Math.round(ft / step) * step;
  return Object.is(r, -0) ? 0 : r;
}

/** A band (in metres) as a card prints it: "400 to 4,600 ft". */
export function bandText(band: readonly [number, number] | number[]): string {
  return `${count(bandFeet(band[0]))} to ${count(bandFeet(band[1]))} ft`;
}

/** The flag's height in feet, snapped to the step and kept on the gauge. */
export function snapFlag(ft: number): number {
  const v = Math.round(ft / FLAG_STEP) * FLAG_STEP;
  return Math.min(FLAG_MAX, Math.max(FLAG_MIN, Object.is(v, -0) ? 0 : v));
}

/** Where every shown band overlaps, or null when two of them don't. */
export function overlap(
  bands: readonly (readonly [number, number] | number[])[],
): [number, number] | null {
  if (!bands.length) return null;
  let lo = -Infinity;
  let hi = Infinity;
  for (const b of bands) {
    lo = Math.max(lo, b[0]);
    hi = Math.min(hi, b[1]);
  }
  return lo <= hi ? [lo, hi] : null;
}

/** Today's round: list 1 on the launch day, wrapping once all have played. */
export function todaysRound(
  day: number,
  epoch: string,
  count: number,
): { list: number; index: number } {
  return dailyRound(day, dayOf(epoch), count);
}

/** Where a round stands, as saved. The flag is in feet. */
export interface Progress {
  shown: number;
  guess: number | null;
  done: boolean;
}

/** A saved round's progress, or null for a broken one. */
export function progressOf(s: Record<string, unknown>): Progress | null {
  const shown = Number(s.shown);
  if (!Number.isInteger(shown) || shown < 1 || shown > 6) return null;
  const guess =
    typeof s.guess === "number" && Number.isFinite(s.guess)
      ? snapFlag(s.guess)
      : null;
  const done = s.done === true && guess != null;
  return { shown, guess, done };
}

/** Today's saved progress, or null for another day's or a broken save. */
export function readProgress(raw: unknown, day: number): Progress | null {
  return readDay(raw, day, progressOf);
}

/**
 * Progress saved before the page went to feet (`how-high-v1`, launch day
 * only), with its flag in metres, read as feet.
 */
export function readOldProgress(raw: unknown, day: number): Progress | null {
  return readDay(raw, day, (s) =>
    progressOf({
      ...s,
      guess: typeof s.guess === "number" ? feetOf(s.guess as number) : s.guess,
    }),
  );
}

/** "120 ft off" or "Right on the height". */
export function offText(off: number): string {
  return off ? `${feetText(Math.abs(off))} off` : "Right on the height";
}

/** The daily result to paste: the list, a book per card read, the tier, the numbers, the link. */
export function shareText(r: {
  list: number;
  date: Date;
  off: number;
  shown: number;
  score: number;
  url: string;
}): string {
  let read = "";
  for (let i = 0; i < 6; i++) read += i < r.shown ? "\u{1F4D6}" : "\u2B1C";
  const off = Math.abs(r.off);
  return dailyShare(
    "How high",
    r.list,
    r.date,
    [
      `${read} ${TIER_SQUARE[tierFor(off)]}`,
      `${off ? `${feetText(off)} off` : "right on the height"} \u00b7 ${r.shown}/6 animals \u00b7 ${count(r.score)}`,
    ],
    r.url,
  );
}

/* --------------------------------------------------------- the camera */

/** A vertical view of heights: `lo` to `hi` metres across the stage. */
export interface View {
  lo: number;
  hi: number;
}

/**
 * The view the answer zooms to: the real land, the spot, your flag and the
 * high point, with a margin, and never less than `least` metres tall.
 */
export function landView(
  heights: readonly number[],
  keep: readonly number[],
  least = 600,
): View {
  let lo = Infinity;
  let hi = -Infinity;
  for (const h of [...heights, ...keep]) {
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  const grow = Math.max(0, least - (hi - lo)) / 2;
  lo -= grow;
  hi += grow;
  // More room over the top, where the labels go, than under the ground.
  const span = hi - lo;
  return { lo: lo - span * 0.08, hi: hi + span * 0.16 };
}

/**
 * The view `k` of the way from `a` to `b`, in one ease, stepped: the span
 * changes evenly in log space, so the zoom feels the same speed all the
 * way, and `k` moves in `steps` whole steps, so the land and the ticks jump
 * together a whole pixel at a time.
 */
export function viewAt(a: View, b: View, k: number, steps = 24): View {
  const s = Math.round(Math.min(1, Math.max(0, k)) * steps) / steps;
  const e = s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2;
  const sa = a.hi - a.lo;
  const sb = b.hi - b.lo;
  const span = Math.exp(Math.log(sa) + (Math.log(sb) - Math.log(sa)) * e);
  // The middle moves as far as the span has changed, so the land closes in
  // without drifting past where it ends up.
  const z = Math.abs(sa - sb) < 1e-6 ? e : (sa - span) / (sa - sb);
  const ca = (a.lo + a.hi) / 2;
  const cb = (b.lo + b.hi) / 2;
  const mid = ca + (cb - ca) * z;
  return { lo: mid - span / 2, hi: mid + span / 2 };
}

/**
 * The tick step in feet for a view (in metres): the smallest whose labels
 * are `gap` px apart.
 */
export function tickStep(view: View, pxTall: number, gap = 52): number {
  const perFt = pxTall / metresToFeet(view.hi - view.lo);
  for (const step of [100, 200, 500, 1000, 2000, 5000])
    if (step * perFt >= gap) return step;
  return 5000;
}

/** Minor ticks between the labelled ones. */
export const minorStep = (step: number): number =>
  step / (step === 200 || step === 2000 ? 2 : 5);

/** "The land 6 miles either side, north to south", for the caption over the land. */
export function caption(mi: number, from: string, to: string): string {
  return `The land ${count(mi)} miles either side, ${from} to ${to}`;
}
