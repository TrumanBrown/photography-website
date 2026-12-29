/**
 * The rules of On the spot, with nothing of the page in them: how far off a
 * guess is, what it's worth, and which places a round plays.
 *
 * It names five places, easiest first, and you tap a globe where you think each
 * one is. Within 25 miles is worth 1,000, and every 500 miles further off
 * halves it. The places are built by scripts/build-on-the-spot.mjs.
 */
import { commas } from "../plain-format";
import { milesApart, type LonLat } from "./globe-math";
import { TIER_SQUARE } from "./pixel-game";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

export type { LonLat };

/** Name, where it is, longitude, latitude, how hard (1 to 5), and its question if it has its own. */
export type PackedPlace = [string, string, number, number, number, string?];
export interface Data {
  places: PackedPlace[];
  /** Which five each day plays, before the list comes round again. */
  daily: number[][];
}
/** What's said about each place, and the article it's from. */
export interface Facts {
  facts: string[];
  /** Each place's own article on English Wikipedia. */
  articles: string[];
  /** The article a fact is from, where it's another one. */
  sources: Record<string, string>;
}

export interface Place {
  i: number;
  name: string;
  where: string;
  at: LonLat;
  ask: string;
}

export const SPOT = {
  slug: "on-the-spot",
  name: "On the spot",
  /** List 1's day. */
  since: "2026-12-29",
  /** How many days before and after its own a place stays out of More. */
  before: 45,
  after: 5,
} as const;

export const PLACES = 5;
/** Miles: anything this near is the place. */
export const NEAR = 25;
/** Every this many miles past that halves it. */
export const HALF = 500;
export const FULL = 1000;
export const MAX_SCORE = FULL * PLACES;

export function placeOf(data: Data, i: number): Place {
  const [name, where, lon, lat, , ask] = data.places[i];
  return {
    i,
    name: name[0].toUpperCase() + name.slice(1),
    where: where[0].toUpperCase() + where.slice(1),
    at: { lon, lat },
    ask: ask ?? `Where is ${name}?`,
  };
}

/** Whole miles from a guess to the place. */
export const milesOff = (guess: LonLat, at: LonLat): number =>
  Math.round(milesApart(guess, at));

/** What a guess this many miles off is worth, to the nearest ten. */
export const pointsFor = (mi: number): number =>
  mi <= NEAR ? FULL : Math.round((FULL * 2 ** (-(mi - NEAR) / HALF)) / 10) * 10;

export type Tier = 0 | 1 | 2 | 3 | 4;

/** How a guess's distance is colored: on the spot, then nearer to further. */
export function tierOff(mi: number): Tier {
  if (mi <= NEAR) return 4;
  if (mi <= 200) return 3;
  if (mi <= 700) return 2;
  return mi <= 2000 ? 1 : 0;
}
/** What's said about it, the furthest first. */
export const NEARNESS = [
  "Way off",
  "A long way off",
  "Not far off",
  "So close",
  "On the spot",
] as const;

/** How the whole round went, from its points. */
export function tierScore(score: number): Tier {
  const share = score / MAX_SCORE;
  if (share >= 0.9) return 4;
  if (share >= 0.7) return 3;
  if (share >= 0.45) return 2;
  return share >= 0.2 ? 1 : 0;
}
export const VERDICTS = [
  "Lost",
  "Off the map",
  "Getting there",
  "Well traveled",
  "Knows the world",
] as const;

/* ---------------------------------------------------------- the rounds */

export function todays(
  data: Data,
  day: number,
): { list: number; five: number[] } {
  const { list, index } = dailyRound(day, dayOf(SPOT.since), data.daily.length);
  return { list, five: data.daily[index] };
}

/** The places the days are about to play or just have, which More leaves out. */
export function soon(data: Data, day: number): Set<number> {
  const at = Math.max(0, day - dayOf(SPOT.since));
  const out = new Set<number>();
  for (let i = Math.max(0, at - SPOT.after); i <= at + SPOT.before; i++)
    for (const p of data.daily[i % data.daily.length]) out.add(p);
  return out;
}

/** The part of the world a place is in, near enough that two in one round are kept apart. */
const land = (where: string): string => where.split(", ").at(-1)!;

/**
 * Five for a More round, one of each hardness: the first in today's order this
 * browser has never been asked, or once it's been asked them all, the one it
 * was asked longest ago. `seen` is the day each was asked.
 */
export function dealMore(
  data: Data,
  day: number,
  seen: Record<string, number>,
  played: readonly number[] = [],
): number[] {
  const out = soon(data, day);
  const taken = new Set(played);
  const order = dayOrder(data.places.length, day).filter((i) => !out.has(i));
  const five: number[] = [];
  for (let level = 1; level <= PLACES; level++) {
    const open = order.filter(
      (i) =>
        data.places[i][4] === level &&
        !five.some((j) => land(data.places[j][1]) === land(data.places[i][1])),
    );
    const fresh = open.find((i) => !(String(i) in seen) && !taken.has(i));
    const next =
      fresh ??
      open.reduce((a, b) =>
        (seen[String(b)] ?? 0) + (taken.has(b) ? 1e6 : 0) <
        (seen[String(a)] ?? 0) + (taken.has(a) ? 1e6 : 0)
          ? b
          : a,
      );
    five.push(next);
  }
  return five;
}

/* ---------------------------------------------------------- the scoring */

export type Guess = [number, number];
export interface Row {
  place: Place;
  mi: number;
  points: number;
  tier: Tier;
}
export interface State {
  rows: Row[];
  score: number;
  done: boolean;
}

export function stateOf(
  data: Data,
  five: readonly number[],
  guesses: readonly Guess[],
): State {
  const rows = guesses.slice(0, five.length).map(([lon, lat], k) => {
    const place = placeOf(data, five[k]);
    const mi = milesOff({ lon, lat }, place.at);
    return { place, mi, points: pointsFor(mi), tier: tierOff(mi) };
  });
  return {
    rows,
    score: rows.reduce((sum, r) => sum + r.points, 0),
    done: rows.length >= five.length,
  };
}

/** Saved guesses, dropping anything that isn't a place on the globe. */
export function readGuesses(raw: unknown): Guess[] {
  if (!Array.isArray(raw)) return [];
  const good = (g: unknown): g is Guess =>
    Array.isArray(g) &&
    g.length === 2 &&
    g.every((v) => Number.isFinite(v)) &&
    Math.abs(g[1]) <= 90;
  const end = raw.findIndex((g) => !good(g));
  return (end < 0 ? raw : raw.slice(0, end)).slice(0, PLACES) as Guess[];
}

/* ------------------------------------------------------------- sharing */

/** A square a place, by how near it was: nothing in it says where. */
export const shareLines = (s: State): string[] => [
  s.rows.map((r) => TIER_SQUARE[r.tier]).join(""),
  s.rows.map((r) => commas(r.points)).join(" \u00b7 "),
  `${commas(s.score)} / ${commas(MAX_SCORE)}`,
];

/** The article a place's fact is from. */
export const linkOf = (facts: Facts, i: number): string =>
  `https://en.wikipedia.org/wiki/${encodeURIComponent(
    (facts.sources[i] ?? facts.articles[i]).replaceAll(" ", "_"),
  )}`;
