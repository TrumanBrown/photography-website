/**
 * Out of place's rules as pure functions, so they can be tested apart from
 * the page: what a hand is worth, its verdict, the ring a wrong card draws,
 * saved progress and the share text. The page is ./out-of-place.ts.
 *
 * A hand is six animal photos. Five were recorded at one place in one month
 * and one, the stowaway, was never recorded near it. You get three tries to
 * find the stowaway, worth 1,000, then 500, then 250, and two clues, the
 * region and the month, each priced on its key.
 */
import { destination } from "./day-list-pixel";
import type { Box, LonLat } from "./day-list-map";

export const PER_DAY = 5;
export const CARDS = 6;
export const MAX = 1000;
export const TRIES = 3;
export type ClueKind = "region" | "month";
export const CLUES: ClueKind[] = ["region", "month"];
export const PRICE: Record<ClueKind, number> = { region: 200, month: 100 };
/** What a hand is worth after 0, 1, 2 and 3 wrong cards. */
export const MULT = [1, 0.5, 0.25, 0];
/** The verdict by tier, 0 (out of tries) to 4 (first try, no clues). */
export const VERDICT = [
  "It got away",
  "Just about",
  "Got there",
  "Found it",
  "Spot on",
] as const;
export const TRY_WORD = ["first try", "second try", "third try"];
/**
 * A wrong card draws a ring round the place, 1,500 km across and then 500,
 * its middle shifted off the place so it says where to look without giving
 * the spot.
 */
export const RING_KM = [1500, 500];
const RING_SHIFT = 0.42;

export interface Card {
  id: number;
  name: string;
  sci: string;
  group: string;
  standing: "native" | "introduced" | "endemic";
  fact: string;
  wiki: string;
  photo: string;
  by: string;
  licence: string;
  photoSource: string;
  /** Research-grade records at the place in the month (a local) or at home (the stowaway). */
  records: number;
  stow: boolean;
}

export interface Place {
  placeId: number;
  name: string;
  region: string;
  month: number;
  bbox: Box;
  at: LonLat;
  url: string;
}

export interface Evidence {
  /** The circle round the place's middle that holds its box plus `margin` km. */
  radius: number;
  margin: number;
  research: number;
  wild: number;
  captive: number;
  url: string;
  allUrl: string;
}

export interface Hand {
  place: Place & { continent: string; regionBox: Box };
  home: Place & { km: number };
  cards: Card[];
  evidence: Evidence;
  /** iNaturalist's list of the locals at the place in the month. */
  check: string;
}

export interface OutOfPlaceData {
  built: string;
  epoch: string;
  perDay: number;
  margin: number;
  days: Hand[][];
}

/** One hand's play, as saved: the cards accused wrongly and the clues bought. */
export interface HandLog {
  wrong: number[];
  clues: ClueKind[];
  done: boolean;
}

export const freshLog = (): HandLog => ({ wrong: [], clues: [], done: false });

/** The most a hand can still score, after its clues and wrong cards. */
export function worth(clues: readonly ClueKind[], wrongs: number): number {
  const base = clues.reduce((v, k) => v - PRICE[k], MAX);
  return Math.round(base * MULT[Math.min(wrongs, TRIES)]);
}

/** What a clue costs now, after `wrongs` wrong cards. */
export const priceNow = (k: ClueKind, wrongs: number): number =>
  Math.round(PRICE[k] * MULT[Math.min(wrongs, TRIES)]);

/** Out of tries: the stowaway got away. */
export const missed = (log: HandLog): boolean => log.wrong.length >= TRIES;

/**
 * The verdict's tier, which also sets the answer's pace: first try with no
 * clue is spot on (4), first try with a clue 3, second try 2, third try 1,
 * and out of tries 0.
 */
export function tierOf(log: HandLog): 0 | 1 | 2 | 3 | 4 {
  if (missed(log)) return 0;
  const w = log.wrong.length;
  if (w === 0) return log.clues.length ? 3 : 4;
  return w === 1 ? 2 : 1;
}

export const pointsOf = (log: HandLog): number =>
  log.done && !missed(log) ? worth(log.clues, log.wrong.length) : 0;

/**
 * The ring a wrong card draws: its km and its middle, shifted off the place
 * by a bearing that changes from hand to hand and try to try, the same for
 * everyone.
 */
export function ringFor(
  at: LonLat,
  handNo: number,
  wrongs: number,
): { c: LonLat; km: number } {
  const km = RING_KM[Math.min(wrongs, RING_KM.length) - 1];
  const bearing = (handNo * 137 + wrongs * 101) % 360;
  return { c: destination(at.lat, at.lon, bearing, km * RING_SHIFT), km };
}

/** A box round a ring, for the camera. */
export function ringBox(ring: { c: LonLat; km: number }): Box {
  const dLat = ring.km / 111;
  const dLon =
    ring.km / (111 * Math.max(0.2, Math.cos((ring.c.lat * Math.PI) / 180)));
  return {
    w: Math.max(-180, ring.c.lon - dLon),
    e: Math.min(180, ring.c.lon + dLon),
    s: Math.max(-85, ring.c.lat - dLat),
    n: Math.min(85, ring.c.lat + dLat),
  };
}

/**
 * Today's saved play, or a fresh one: five hand logs, checked for shape so a
 * bad or old save can't break the page.
 */
export function readLogs(raw: unknown, perDay = PER_DAY): HandLog[] {
  const fresh = Array.from({ length: perDay }, freshLog);
  if (!raw || typeof raw !== "object") return fresh;
  const hands = (raw as { hands?: unknown }).hands;
  if (!Array.isArray(hands)) return fresh;
  return fresh.map((f, i) => {
    const h = hands[i] as Partial<HandLog> | undefined;
    if (!h || typeof h !== "object") return f;
    const wrong = Array.isArray(h.wrong)
      ? [
          ...new Set(
            h.wrong.filter(
              (v): v is number => Number.isInteger(v) && v >= 0 && v < CARDS,
            ),
          ),
        ].slice(0, TRIES)
      : [];
    const clues = Array.isArray(h.clues)
      ? CLUES.filter((k) => (h.clues as unknown[]).includes(k))
      : [];
    return { wrong, clues, done: h.done === true || wrong.length >= TRIES };
  });
}

/** The hand to play: the first not finished, or the number of hands once all are. */
export const currentHand = (logs: HandLog[]): number => {
  const i = logs.findIndex((l) => !l.done);
  return i < 0 ? logs.length : i;
};

/** The share lines between the title and the address: the squares and the numbers. */
export function shareLines(
  logs: HandLog[],
  squares: readonly string[],
): string[] {
  const total = logs.reduce((s, l) => s + pointsOf(l), 0);
  const clues = logs.reduce((s, l) => s + l.clues.length, 0);
  return [
    logs.map((l) => squares[tierOf(l)]).join(""),
    `${total.toLocaleString("en-US")} / ${(logs.length * MAX).toLocaleString("en-US")} \u00b7 ${clues} ${clues === 1 ? "clue" : "clues"}`,
  ];
}
