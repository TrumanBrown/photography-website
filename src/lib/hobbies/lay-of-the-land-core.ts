/**
 * The rules of Lay of the land, with nothing of the page in them: how far off
 * a pin is, what it's worth, and which clue a miss brings.
 *
 * You're shown a real landscape in pixels and tap a world map where you think
 * it is. Within 200 miles finds it. A miss says how many miles off it was and
 * brings a clue, and there are four pins. Finding it is worth 5,000 with the
 * first, and 1,000 less with each after it. The rounds are built by
 * scripts/build-lay-of-the-land.mjs.
 */
import { commas } from "../plain-format";
import { kmToMiles } from "../units";
import { TIER_SQUARE, km } from "./pixel-game";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

export interface Round {
  /** Its picture's file, which says nothing about where it is. */
  id: string;
  name: string;
  /** The country, or the two it's in, as it's said on the page. */
  where: string;
  /** The continent. */
  part: string;
  /** The thing you're looking at, [lon, lat]. */
  at: [number, number];
  /** Where you're standing: its height, how far off the thing is, which way. */
  ft: number;
  mi: number;
  facing: string;
  /** What the picture's kinds of ground are, for real-view.ts. */
  kinds: string[];
  /** The rows of the highest land and of the thing's own top. */
  high: number;
  y: number;
  url: string;
}

export interface Data {
  v: number;
  width: number;
  height: number;
  horizon: number;
  attribution: string[];
  rounds: Round[];
  /** Which round each day plays, by index, before the list comes round again. */
  daily: number[];
}

export const LAND = {
  slug: "lay-of-the-land",
  name: "Lay of the land",
  /** List 1's day. */
  since: "2026-12-29",
  /** How many days before and after its own a place stays out of More. */
  before: 30,
  after: 5,
} as const;

export const PINS = 4;
/** A pin this near, in miles, has found it. */
export const NEAR = 200;
export const MAX_SCORE = 5000;
export const PIN_COST = 1000;
/** The most that never finding it can bring, for a pin that was close. */
export const CLOSE = 1000;

export type LonLat = { lon: number; lat: number };
export type Tier = 0 | 1 | 2 | 3 | 4;

/** Miles from a pin to the place. */
export function milesOff(round: Round, pin: LonLat): number {
  const [lon, lat] = round.at;
  return Math.round(kmToMiles(km(pin, { lon, lat })));
}

/** How a pin's distance is coloured: found, then nearer to further. */
export function tierOff(mi: number): Tier {
  if (mi <= NEAR) return 4;
  if (mi <= 700) return 3;
  if (mi <= 2000) return 2;
  return mi <= 4500 ? 1 : 0;
}

export function todays(data: Data, day: number): { list: number; i: number } {
  const { list, index } = dailyRound(day, dayOf(LAND.since), data.daily.length);
  return { list, i: data.daily[index] };
}

/** Today's order for More, without the places the days are about to play. */
export function moreOrder(data: Data, day: number): number[] {
  const at = Math.max(0, day - dayOf(LAND.since));
  const soon = new Set<number>();
  for (let i = Math.max(0, at - LAND.after); i <= at + LAND.before; i++)
    soon.add(data.daily[i % data.daily.length]);
  return dayOrder(data.rounds.length, day).filter((i) => !soon.has(i));
}

/* ----------------------------------------------------------- the scoring */

export interface Progress {
  /** The pins locked in, [lon, lat]. */
  pins: [number, number][];
  /** Asked to be shown it. */
  shown: boolean;
}
export const fresh = (): Progress => ({ pins: [], shown: false });

export interface State {
  /** Miles off for each pin locked in. */
  off: number[];
  found: boolean;
  done: boolean;
  score: number;
  /** What finding it with the next pin would bring. */
  upTo: number;
  tier: Tier;
}

export function stateOf(round: Round, p: Progress): State {
  const off = p.pins
    .slice(0, PINS)
    .map(([lon, lat]) => milesOff(round, { lon, lat }));
  const hit = off.findIndex((mi) => mi <= NEAR);
  const found = hit >= 0;
  const done = found || p.shown || off.length >= PINS;
  const score = found
    ? MAX_SCORE - hit * PIN_COST
    : done && off.length
      ? Math.round((CLOSE * Math.exp(-Math.min(...off) / 1500)) / 10) * 10
      : 0;
  return {
    off: found ? off.slice(0, hit + 1) : off,
    found,
    done,
    score,
    upTo: MAX_SCORE - off.length * PIN_COST,
    tier: found ? ((4 - hit) as Tier) : 0,
  };
}

/** The verdict for each tier, the worst first. */
export const VERDICTS = [
  "Off the map",
  "Got there",
  "Found it",
  "Good eye",
  "Found it first time",
] as const;

/** "at sea level", or how many feet up. */
const height = (ft: number) =>
  ft < 40 ? "at sea level" : `${commas(ft)} feet up`;

/** What each miss tells you, the first miss's first. */
export const cluesOf = (r: Round): string[] => [
  `You're ${height(r.ft)}, looking ${r.facing}`,
  `It's in ${r.part}`,
  `It's in ${r.where}`,
];

/** Where you were standing, for the answer. */
export function standing(r: Round): string {
  const mi = r.mi < 10 ? r.mi.toFixed(1).replace(/\.0$/, "") : commas(r.mi);
  return `Seen from ${mi} ${mi === "1" ? "mile" : "miles"} away and ${height(r.ft)}, looking ${r.facing}.`;
}

/* -------------------------------------------------------------- saving */

const isPin = (p: unknown): p is [number, number] =>
  Array.isArray(p) &&
  p.length === 2 &&
  Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) &&
  Math.abs(p[1]) <= 90;

export function readProgress(raw: unknown): Progress {
  const s = (raw ?? {}) as Partial<Record<keyof Progress, unknown>>;
  const pins = Array.isArray(s.pins) ? s.pins.filter(isPin) : [];
  return { pins: pins.slice(0, PINS), shown: s.shown === true };
}

/* ------------------------------------------------------------- sharing */

/** A square a pin, by how near it was: nothing in it says where. */
export function shareLines(round: Round, p: Progress): string[] {
  const s = stateOf(round, p);
  const squares: string[] = s.off.map((mi) => TIER_SQUARE[tierOff(mi)]);
  if (!s.found) squares.push("\u2B1B");
  return [
    squares.join(""),
    s.found
      ? `Found with pin ${s.off.length} of ${PINS}`
      : s.off.length
        ? `Closest ${commas(Math.min(...s.off))} miles`
        : "Not found",
    `${commas(s.score)} / ${commas(MAX_SCORE)}`,
  ];
}
