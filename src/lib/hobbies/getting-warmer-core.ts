/**
 * The rules of Getting warmer, with nothing of the page in them: which country
 * is today's, how hot a guess is, what it cost, and what's kept and shared.
 *
 * There's a country to find. Any country can be guessed, as often as it takes,
 * and each guess says how many miles it is from the mystery one, edge to edge.
 * The rounds and the miles are built by scripts/build-getting-warmer.mjs. The
 * names, and how a half-typed one is matched, are Good neighbors'
 * (good-neighbors-core.ts).
 */
import { commas } from "../plain-format";
import type { Named } from "./good-neighbors-core";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

export interface Country extends Named {
  /** It takes a "the" in a sentence. */
  the?: 1;
  /** The middle of its biggest piece, [lon, lat]. */
  at: [number, number];
  /** How far across that is, in degrees. */
  w: number;
}

export interface Round {
  /** Its file in getting-warmer-far/. */
  id: string;
  c: string;
}

export interface Data {
  names: Country[];
  rounds: Round[];
  /** Which round each day plays, by index, before the list comes round again. */
  daily: number[];
}

/** One answer: how far it is from everywhere, and what's said about it. */
export interface Answer {
  /** Miles from each of `names`, in order. 0 for itself and what it touches. */
  mi: number[];
  /** Its continent. */
  in: string;
  facts: string[];
}

/* ------------------------------------------------------------- the days */

export const WARMER = {
  slug: "getting-warmer",
  name: "Getting warmer",
  /** List 1's day. */
  since: "2026-12-29",
  /** How many days before and after its own a round stays out of More. */
  before: 45,
  after: 7,
} as const;

export function todays(data: Data, day: number): { list: number; i: number } {
  const { list, index } = dailyRound(
    day,
    dayOf(WARMER.since),
    data.daily.length,
  );
  return { list, i: data.daily[index] };
}

/**
 * Today's order for More: every round but the ones the daily list has just
 * played or is about to. The ones that are never a day (the smallest islands,
 * mostly) come one in three, so they turn up without taking over.
 */
export function moreOrder(data: Data, day: number): number[] {
  const n = data.daily.length;
  const at = Math.max(0, day - dayOf(WARMER.since));
  const soon = new Set<number>();
  for (let i = Math.max(0, at - WARMER.after); i <= at + WARMER.before; i++)
    soon.add(data.daily[i % n]);
  const everyDay = new Set(data.daily);
  const order = dayOrder(data.rounds.length, day).filter((i) => !soon.has(i));
  const known = order.filter((i) => everyDay.has(i));
  const rare = order.filter((i) => !everyDay.has(i));
  const out: number[] = [];
  while (known.length || rare.length)
    out.push(...known.splice(0, 2), ...rare.splice(0, 1));
  return out;
}

/* ------------------------------------------------------------- the heat */

/** From the far side of the world to over the fence. */
export const HEAT = [
  "Freezing",
  "Cold",
  "Cool",
  "Warm",
  "Hot",
  "Burning",
  "Touching",
] as const;
export type Heat = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const TOUCHING: Heat = 6;

/** Where each one starts, in miles, the coldest first. */
export const HEAT_MILES = [5000, 3000, 1500, 750, 250] as const;

export function heatOf(mi: number): Heat {
  if (mi <= 0) return TOUCHING;
  const at = HEAT_MILES.findIndex((from) => mi >= from);
  return (at < 0 ? HEAT_MILES.length : at) as Heat;
}

/** As it's shown: whole miles close to, and to the nearest ten from 100. */
export const shownMiles = (mi: number): number =>
  mi < 100 ? Math.round(mi) : Math.round(mi / 10) * 10;

/** "1,240 miles", and what's said when that would be 0. */
export function saidMiles(mi: number): string {
  if (mi <= 0) return "touching";
  if (mi < 1) return "under a mile";
  const shown = shownMiles(mi);
  return `${commas(shown)} ${shown === 1 ? "mile" : "miles"}`;
}

/** The same for a narrow column: "1,240 mi". */
export const shortMiles = (mi: number): string =>
  mi <= 0 ? "touches" : mi < 1 ? "under 1 mi" : `${commas(shownMiles(mi))} mi`;

export type Turn = "warmer" | "colder" | "same";

/** Against the guess before it, by what's shown: nobody sees half a mile. */
export function turnOf(mi: number, last: number): Turn {
  const [a, b] = [
    mi <= 0 ? -1 : shownMiles(mi),
    last <= 0 ? -1 : shownMiles(last),
  ];
  return a < b ? "warmer" : a > b ? "colder" : "same";
}

/* ------------------------------------------------------------ the scoring */

export const MAX_SCORE = 5000;
export const GUESS_COST = 250;
/** What finding it is always worth, however long it took. */
export const LEAST = 500;

export type Hint = "continent" | "letter";
export const HINTS: Record<Hint, number> = { continent: 400, letter: 600 };

/** What a browser has done in a round. Everything else follows from it. */
export interface Progress {
  /** Guesses in order, the right one included. */
  tries: string[];
  hints: Hint[];
  /** Asked to be shown the answer. */
  shown: boolean;
}
export const fresh = (): Progress => ({ tries: [], hints: [], shown: false });

export interface State {
  found: boolean;
  done: boolean;
  /** Guesses that weren't it. */
  wrong: string[];
  /** The most the round can still score, and once it's over, what it did. */
  score: number;
  /** What the guesses and the hints took off. */
  guesses: number;
  hints: number;
}

export function stateOf(answer: string, p: Progress): State {
  const found = p.tries.includes(answer);
  const wrong = p.tries.filter((c) => c !== answer);
  const guesses = GUESS_COST * wrong.length;
  const hints = p.hints.reduce((sum, h) => sum + HINTS[h], 0);
  return {
    found,
    done: found || p.shown,
    wrong,
    score: p.shown && !found ? 0 : Math.max(LEAST, MAX_SCORE - guesses - hints),
    guesses,
    hints,
  };
}

export type Tier = 0 | 1 | 2 | 3 | 4;

export function tierOf(score: number): Tier {
  if (score >= MAX_SCORE) return 4;
  if (score >= 3750) return 3;
  if (score >= 2000) return 2;
  return score > 0 ? 1 : 0;
}

/** The verdict for each tier, the worst first. */
export const VERDICTS = [
  "Left out in the cold",
  "Got there in the end",
  "Warmed right up",
  "Red hot",
  "First try",
] as const;

export interface Guess {
  c: string;
  mi: number;
  heat: Heat;
  /** Which guess it was, from 1. */
  n: number;
}

/** The wrong guesses, the nearest first. */
export function byNearness(
  wrong: readonly string[],
  milesTo: (c: string) => number,
): Guess[] {
  return wrong
    .map((c, i) => {
      const mi = milesTo(c);
      return { c, mi, heat: heatOf(mi), n: i + 1 };
    })
    .sort((a, b) => a.mi - b.mi || a.n - b.n);
}

/* --------------------------------------------------------------- saving */

const isHint = (h: unknown): h is Hint => h === "continent" || h === "letter";

/** A round's progress from storage, with anything that isn't a country left out. */
export function readProgress(
  raw: unknown,
  names: readonly Country[],
): Progress {
  if (!raw || typeof raw !== "object") return fresh();
  const s = raw as Record<string, unknown>;
  const known = new Set(names.map(({ c }) => c));
  return {
    tries: Array.isArray(s.tries)
      ? [...new Set(s.tries)].filter(
          (c): c is string => typeof c === "string" && known.has(c),
        )
      : [],
    hints: Array.isArray(s.hints) ? [...new Set(s.hints)].filter(isHint) : [],
    shown: s.shown === true,
  };
}

/** The More country in progress, kept beside the shared More state. */
export function readCurrent(
  raw: unknown,
  data: Data,
): ({ i: number } & Progress) | null {
  const c = (raw as { current?: { i?: unknown } } | null)?.current;
  if (!c || typeof c !== "object") return null;
  if (typeof c.i !== "number" || !data.rounds[c.i]) return null;
  return { i: c.i, ...readProgress(c, data.names) };
}

/* -------------------------------------------------------------- sharing */

/** A square for each step of heat: blue, then yellow, orange and red. */
export const HEAT_SQUARE = [
  "\u{1F7E6}",
  "\u{1F7E6}",
  "\u2B1C",
  "\u{1F7E8}",
  "\u{1F7E7}",
  "\u{1F7E5}",
  "\u{1F7E5}",
] as const;

/** The result as squares: nothing in it says which one it was. */
export function shareLines(
  answer: string,
  p: Progress,
  milesTo: (c: string) => number,
): string[] {
  const s = stateOf(answer, p);
  const squares: string[] = p.tries.map((c) =>
    c === answer ? "\u{1F3AF}" : HEAT_SQUARE[heatOf(milesTo(c))],
  );
  if (!s.found) squares.push("\u2B1B");
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 10)
    rows.push(squares.slice(i, i + 10).join(""));
  const n = p.tries.length;
  const hints = p.hints.length
    ? `, ${p.hints.length} hint${p.hints.length > 1 ? "s" : ""}`
    : "";
  return [
    s.found
      ? `Found in ${n} ${n === 1 ? "guess" : "guesses"}${hints}`
      : `Not found after ${n} ${n === 1 ? "guess" : "guesses"}${hints}`,
    ...rows,
    `${commas(s.score)} / ${commas(MAX_SCORE)}`,
  ];
}
