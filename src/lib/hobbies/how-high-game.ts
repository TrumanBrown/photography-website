/**
 * How high's rules as pure functions: the points, the tiers in metres, how
 * heights print, the round of the day, saved progress, the share text and the
 * camera's zoom from the whole gauge to the real land. how-high.ts plays them.
 */
import { TIER_SQUARE } from "./pixel-game";
import {
  dailyRound,
  dayOf,
  readDay,
  shareText as dailyShare,
} from "./puzzle-daily";

/** The most a round can score, with the first card free. */
export const MAX_SCORE = 5000;
/** What each card after the first costs. */
export const PER_CARD = 500;
/** Where the flag can go, in metres. */
export const FLAG_MIN = -300;
export const FLAG_MAX = 6300;
/** The gauge as the guessing mountain draws it. */
export const GAUGE_LOW = -400;
export const GAUGE_HIGH = 6400;

export type Tier = 0 | 1 | 2 | 3 | 4;

/** The verdict for each tier, the widest miss first. */
export const VERDICTS = [
  "Way off",
  "Not quite",
  "Right life zone",
  "Near enough",
  "Spot on",
] as const;

/** Spot on within 50 m, near enough within 250, the right life zone within 700, not quite within 1,500. */
export function tierFor(off: number): Tier {
  const m = Math.abs(off);
  return m <= 50 ? 4 : m <= 250 ? 3 : m <= 700 ? 2 : m <= 1500 ? 1 : 0;
}

/** The most you can score after seeing `shown` cards. */
export function capFor(shown: number): number {
  const n = Math.min(6, Math.max(1, Math.round(shown)));
  return MAX_SCORE - PER_CARD * (n - 1);
}

/** How much of the cap a guess keeps: all of it within 50 m, then easing off. */
export function accuracy(off: number): number {
  const m = Math.abs(off);
  return m <= 50 ? 1 : Math.exp(-(m - 50) / 900);
}

/** The score, to the nearest 10. */
export function scoreFor(shown: number, off: number): number {
  return Math.round((capFor(shown) * accuracy(off)) / 10) * 10;
}

/** Heights as the cards print them: to 10 m under 1,000 m, to 50 m above. */
export function roundH(v: number): number {
  return Math.abs(v) < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 50) * 50;
}

const NUM = new Intl.NumberFormat("en-US");
/** "1,800 m", with a real minus sign below sea level. */
export function metres(v: number): string {
  const r = Math.round(v);
  return (r < 0 ? "\u2212" : "") + NUM.format(Math.abs(r)) + " m";
}
/** A band as a card prints it: "90 to 1,900 m". */
export function bandText(band: readonly [number, number] | number[]): string {
  const a = roundH(band[0]);
  const b = roundH(band[1]);
  const n = (v: number) => (v < 0 ? "\u2212" : "") + NUM.format(Math.abs(v));
  return `${n(a)} to ${n(b)} m`;
}

/** The flag's height, snapped to 10 m and kept on the gauge. */
export function snapFlag(h: number): number {
  return Math.min(FLAG_MAX, Math.max(FLAG_MIN, Math.round(h / 10) * 10));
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

/** Where a round stands, as saved for today. */
export interface Progress {
  shown: number;
  guess: number | null;
  done: boolean;
}

/** Today's saved progress, or null for another day's or a broken save. */
export function readProgress(raw: unknown, day: number): Progress | null {
  return readDay(raw, day, (s) => {
    const shown = Number(s.shown);
    if (!Number.isInteger(shown) || shown < 1 || shown > 6) return null;
    const guess =
      typeof s.guess === "number" && Number.isFinite(s.guess)
        ? snapFlag(s.guess)
        : null;
    const done = s.done === true && guess != null;
    return { shown, guess, done };
  });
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
      `${off ? `${NUM.format(off)} m off` : "right on the height"} \u00b7 ${r.shown}/6 animals \u00b7 ${NUM.format(r.score)}`,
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

/** The tick step for a view: the smallest whose labels are `gap` px apart. */
export function tickStep(view: View, pxTall: number, gap = 52): number {
  const perM = pxTall / (view.hi - view.lo);
  for (const step of [100, 200, 500, 1000, 2000])
    if (step * perM >= gap) return step;
  return 2000;
}

/** "Southwest to northeast", for the caption under the land. */
export function caption(half: number, from: string, to: string): string {
  return `The land ${NUM.format(half)} km either side, ${from} to ${to}`;
}
