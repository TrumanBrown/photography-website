/**
 * One day on Earth's rules, as pure functions the page (./earth-day) plays
 * and the tests check: the year dial's calendar, how far a guess is from the
 * day, the score and its tier, which of the year's weekly pictures the scrub
 * shows, where each picture lives, saved progress (today's day and More
 * days) and the share text.
 *
 * The dial is a 365-day year with no year on it, so a date is a day of the
 * year, 0 for January 1 to 364 for December 31, and February 29 counts as
 * February 28. A guess is measured the short way round, so December 30 is
 * three days from January 2.
 */
import { commas } from "../plain-format";
import { siteConfig } from "../../../site.config";
import { count } from "../units";
import { TIER_SQUARE } from "./pixel-game";
import {
  MORE_PER_DAY,
  readMore,
  shareText as dailyShare,
  type MoreState,
} from "./puzzle-daily";
import type { Tier } from "./day-list-reveal";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
export const SHORT = MONTHS.map((m) => m.slice(0, 3));
const LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const CUM = LEN.reduce<number[]>(
  (out, _, i) => [...out, i ? out[i - 1] + LEN[i - 1] : 0],
  [],
);
export const YEAR = 365;
export const monthLength = (m: number): number => LEN[m];

export const wrap = (i: number): number => ((i % YEAR) + YEAR) % YEAR;

/** The dial's day for "YYYY-MM-DD" (or "MM-DD" at the end of one). */
export function dayIndex(iso: string): number {
  const m = Number(iso.slice(-5, -3)) - 1;
  const d = Number(iso.slice(-2));
  return CUM[m] + Math.min(d, LEN[m]) - 1;
}

/** Month (0 to 11) and day of the month for a dial day. */
export function monthDay(i: number): { m: number; d: number } {
  const w = wrap(Math.round(i));
  let m = 11;
  while (CUM[m] > w) m--;
  return { m, d: w - CUM[m] + 1 };
}

/** "Sep 19". */
export function shortDay(i: number): string {
  const { m, d } = monthDay(i);
  return `${SHORT[m]} ${d}`;
}

/** "September 19". */
export function longDay(i: number): string {
  const { m, d } = monthDay(i);
  return `${MONTHS[m]} ${d}`;
}

/**
 * The guess `g` as days from the answer `t`, the short way round the year:
 * positive when the guess is later, so `g = t + offset`.
 */
export function offsetDays(g: number, t: number): number {
  const s = wrap(g - t);
  return s > YEAR / 2 ? s - YEAR : s;
}

/** The days a guess moves for a key: Shift jumps a week. */
export function keyStep(
  key: string,
  shift: boolean,
  from: number | null,
): number | null {
  const g = from ?? 0;
  const step = shift ? 7 : 1;
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return from === null ? 0 : wrap(g + step);
    case "ArrowLeft":
    case "ArrowDown":
      return from === null ? YEAR - 1 : wrap(g - step);
    case "PageUp": {
      const { m, d } = monthDay(g);
      const n = (m + 1) % 12;
      return CUM[n] + Math.min(d, LEN[n]) - 1;
    }
    case "PageDown": {
      const { m, d } = monthDay(g);
      const n = (m + 11) % 12;
      return CUM[n] + Math.min(d, LEN[n]) - 1;
    }
    case "Home":
      return 0;
    case "End":
      return YEAR - 1;
    default:
      return null;
  }
}

/* ------------------------------------------------------------- scoring */

/** The most a round can score after 0, 1, 2 or 3 close-ups. */
export const CAPS = [5000, 4400, 3800, 3200] as const;
/** What each close-up costs. */
export const COST = 600;

/** The verdict for each tier, the widest miss first. */
export const VERDICTS = [
  "Wrong side of the year",
  "Not quite",
  "Right season",
  "Near enough",
  "Spot on",
] as const;

/** The tier for a guess `days` off: within 3, 14, 45 and 90 days. */
export function tierFor(days: number): Tier {
  return days <= 3 ? 4 : days <= 14 ? 3 : days <= 45 ? 2 : days <= 90 ? 1 : 0;
}

/** The share of the most you could score that a guess `days` off keeps. */
export function percentFor(days: number): number {
  return days <= 1 ? 100 : Math.round(100 * Math.exp(-(days - 1) / 40));
}

export interface Result {
  /** The guess and the answer, as dial days. */
  g: number;
  t: number;
  /** Days off, the short way round. */
  days: number;
  tier: Tier;
  pct: number;
  /** Close-ups bought. */
  used: number;
  cap: number;
  score: number;
}

export function scoreGuess(g: number, t: number, used: number): Result {
  const days = Math.abs(offsetDays(g, t));
  const u = Math.max(0, Math.min(3, Math.round(used)));
  const cap = CAPS[u];
  const pct = percentFor(days);
  return {
    g,
    t,
    days,
    tier: tierFor(days),
    pct,
    used: u,
    cap,
    score: Math.round((cap * pct) / 100 / 10) * 10,
  };
}

export const daysOff = (days: number): string =>
  days === 0 ? "The very day" : days === 1 ? "1 day off" : `${days} days off`;

/* ------------------------------------------------------------- the data */

export interface Clue {
  label: string;
  view?: "poles";
  /** South, west, north, east. */
  box?: [number, number, number, number];
}

export interface Note {
  text: string;
  source: string;
  url: string;
}

export interface Round {
  date: string;
  /**
   * The round's pictures by id, the whole Earth first, then each close-up.
   * Files are named by these, never by the date, so a picture opened on
   * its own doesn't give the answer away.
   */
  pics: string[];
  clues: Clue[];
  notes: Note[];
}

/** One of a year's weekly pictures for the scrub: its day, and each size's id. */
export interface Week {
  date: string;
  l: string;
  s: string;
}

/** A How to play picture: its day, for the month it shows, and its id. */
export interface HowTo {
  date: string;
  id: string;
}

export interface EarthData {
  built: string;
  version: string;
  epoch: string;
  layer: string;
  credit: string;
  /** Each year's weekly pictures, by the day each was taken. */
  frames: Record<string, Week[]>;
  howto: HowTo[];
  rounds: Round[];
}

/** The More days pool (earth-day-more.json), loaded when More days opens. */
export interface EarthMore {
  built: string;
  version: string;
  frames: Record<string, Week[]>;
  rounds: Round[];
}

export type Size = "l" | "s";

/**
 * The More pool's pictures. The builder writes them outside the repo, to
 * ~/.cache/puzzles/earth-day/out/<version>/, and they're uploaded with the
 * same names to the site's public Blob container with immutable caching.
 * Bump the version with MORE_VERSION in the builder and in
 * scripts/upload-earth-day.mjs when a picture changes.
 */
export const MORE_VERSION = "v2";
export const MORE_BLOB = `https://${siteConfig.blobHost}/hobby-media/earth-day/${MORE_VERSION}`;
/** On the dev server: the builder's output linked into public/ (gitignored). */
export const MORE_LOCAL = `/earth-day-more/${MORE_VERSION}`;
export const MORE_BASE = import.meta.env.DEV ? MORE_LOCAL : MORE_BLOB;

/** The daily set's pictures, same-origin in public/earth-day/<version>/. */
export const dailyBase = (version: string): string => `/earth-day/${version}`;

/**
 * Where each picture lives under a set's base, as the builder writes them,
 * by id: `pic(round, 0)` is the whole Earth, 1 to 3 the close-ups.
 */
export const paths = (base: string) => ({
  pic: (r: Round, n: number) => `${base}/day/${r.pics[n]}.avif`,
  frame: (f: Week, size: Size) => `${base}/frames/${f[size]}.avif`,
  howto: (h: HowTo) => `${base}/howto/${h.id}.avif`,
});

/**
 * The weekly picture of the answer's year nearest dial day `i`, the short
 * way round, so the scrub plays the same year whichever way it turns.
 */
export function frameFor(frames: string[], i: number): string | null {
  let best: string | null = null;
  let gap = Infinity;
  for (const f of frames) {
    const d = Math.abs(offsetDays(dayIndex(f), i));
    if (d < gap) {
      gap = d;
      best = f;
    }
  }
  return best;
}

/* -------------------------------------------------------------- saving */

export interface Saved {
  /** Close-ups bought, 0 to 3. */
  used: number;
  /** The dial day set, if any. */
  guess: number | null;
  /** Locked in. */
  done: boolean;
}

/** Saved progress in the shape `readDay` hands over, or null if it's not. */
export function checkSaved(s: Record<string, unknown>): Saved | null {
  const used = s.used;
  const guess = s.guess;
  if (!Number.isInteger(used) || (used as number) < 0 || (used as number) > 3)
    return null;
  if (
    guess !== null &&
    (!Number.isInteger(guess) ||
      (guess as number) < 0 ||
      (guess as number) >= YEAR)
  )
    return null;
  const done = s.done === true;
  if (done && guess === null) return null;
  return { used: used as number, guess: guess as number | null, done };
}

/** More days, per browser: puzzle-daily's memory and the round in progress. */
export interface MoreSaved extends MoreState {
  /** The More round on the board, by its place in the pool. */
  current: ({ i: number } & Saved) | null;
}

/**
 * More days from storage, for a pool of `size` rounds. Today's count resets
 * when the day turns; a round left half-played carries over as the new
 * day's first.
 */
export function readMoreSaved(
  raw: unknown,
  day: number,
  size: number,
): MoreSaved {
  const base = readMore(raw, day);
  let current: MoreSaved["current"] = null;
  const c =
    raw && typeof raw === "object"
      ? (raw as { current?: unknown }).current
      : null;
  if (c && typeof c === "object") {
    const i = (c as { i?: unknown }).i;
    const s = checkSaved(c as Record<string, unknown>);
    if (Number.isInteger(i) && (i as number) >= 0 && (i as number) < size && s)
      current = { i: i as number, ...s };
  }
  const played = base.played.filter((i) => i >= 0 && i < size);
  const sameDay =
    raw && typeof raw === "object" && (raw as { day?: unknown }).day === day;
  if (!sameDay && current) {
    if (current.done) current = null;
    else played.push(current.i);
  }
  return { ...base, played, current };
}

/** The line under the keys on a More day's card. */
export function moreLine(m: MoreSaved): string {
  const points = Object.values(m.scores).reduce((a, b) => a + b, 0);
  return m.played.length >= MORE_PER_DAY
    ? `That's all ten for today, ${count(points)} points. Ten more turn up tomorrow`
    : `${m.played.length} of ${MORE_PER_DAY} played today \u00b7 ${count(points)} points`;
}

/* -------------------------------------------------------------- sharing */

/**
 * "One day on Earth 3, November 30", the globe and a magnifier for each
 * close-up bought, the tier's square with the days off and the score, then
 * where to play.
 */
export function shareResult(
  list: number,
  date: Date,
  r: Result,
  url: string,
): string {
  let looks = "";
  for (let i = 0; i < 3; i++) looks += i < r.used ? "\u{1F50D}" : "\u2B1C";
  return dailyShare(
    "One day on Earth",
    list,
    date,
    [
      `\u{1F30D}${looks}`,
      `${TIER_SQUARE[r.tier]} ${daysOff(r.days).toLowerCase()} \u00b7 ${r.used}/3 close-ups \u00b7 ${commas(r.score)}`,
    ],
    url,
  );
}
