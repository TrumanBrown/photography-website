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
import { commas } from "../plain-format";
import { destination } from "./day-list-pixel";
import type { Box, LonLat } from "./day-list-map";
import { milesToKm } from "../units";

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
 * A wrong card draws a ring round the place, 1,000 miles from its middle to
 * its edge and then 300, its middle shifted off the place so it says where to
 * look without giving the spot.
 */
export const RING_MILES = [1000, 300];
export const RING_KM = RING_MILES.map(milesToKm);
const RING_SHIFT = 0.42;

export interface Card {
  id: number;
  name: string;
  group: string;
  standing: "native" | "introduced" | "endemic";
  fact: string;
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
  month: number;
  bbox: Box;
  at: LonLat;
  url: string;
}

export interface Evidence {
  /** The circle round the place's middle, in km, that holds its box plus `miles`. */
  radius: number;
  miles: number;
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

/**
 * The sets as the builder writes them (scripts/build-out-of-place.mjs):
 * places and species once each, hands that point at them.
 *
 * - places: id -> [name, west, east, south, north, continent index]
 * - species: id -> [name, group, photo ("123" or "123.png"), photographer,
 *   licence, fact?]
 * - a hand: [place, month, home, home month, km home, circle radius (km),
 *   research-grade and wild records in the circle, captive ones, the
 *   stowaway's slot, cards], each card [species, records, standing] with
 *   standing 0 native, 1 introduced, 2 endemic. A local's records are at the
 *   place in the month; the stowaway's are at home in the home month.
 */
export type PackedHand = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  [number, number, number][],
];
export interface PackedData {
  built: string;
  epoch?: string;
  perDay: number;
  /** How far past the place a stowaway has never been recorded in the wild. */
  marginMiles: number;
  regions: Record<string, Box>;
  continents: string[];
  places: Record<string, [string, number, number, number, number, number]>;
  species: Record<string, (string | undefined)[]>;
  sets: PackedHand[][];
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const OPEN_DATA = "https://inaturalist-open-data.s3.amazonaws.com/photos/";
const STANDING: Card["standing"][] = ["native", "introduced", "endemic"];

/** The links a hand's "How we know" gives, built from its numbers. */
const observations = (params: Record<string, string>) =>
  `https://www.inaturalist.org/observations?${new URLSearchParams(params)}`;

function placeOf(data: PackedData, id: number, month: number): Place {
  const p = data.places[String(id)];
  if (!p) throw new Error(`Out of place: no place ${id}`);
  const bbox = { w: p[1], e: p[2], s: p[3], n: p[4] };
  return {
    placeId: id,
    name: p[0],
    month,
    bbox,
    at: { lon: r4((bbox.w + bbox.e) / 2), lat: r4((bbox.s + bbox.n) / 2) },
    url: `https://www.inaturalist.org/places/${id}`,
  };
}

/** One hand from the packed data, in the shape the page plays. */
export function unpackHand(data: PackedData, h: PackedHand): Hand {
  const [
    pid,
    month,
    hid,
    hmonth,
    homeKm,
    radius,
    research,
    wild,
    captive,
    slot,
    cards,
  ] = h;
  const place = placeOf(data, pid, month);
  const continent = data.continents[data.places[String(pid)][5]];
  const home = placeOf(data, hid, hmonth);
  const out: Card[] = cards.map(([id, records, st], i) => {
    const sp = data.species[String(id)] ?? [];
    const [file = "", ext = "jpg"] = String(sp[2] ?? "").split(".");
    return {
      id,
      name: String(sp[0] ?? ""),
      group: String(sp[1] ?? ""),
      standing: STANDING[st] ?? "native",
      fact: String(sp[5] ?? ""),
      photo: `${OPEN_DATA}${file}/medium.${ext}`,
      by: String(sp[3] ?? ""),
      licence: String(sp[4] ?? ""),
      photoSource: `https://www.inaturalist.org/photos/${file}`,
      records,
      stow: i === slot,
    };
  });
  const stow = out[slot];
  const where = {
    taxon_id: String(stow.id),
    lat: String(place.at.lat),
    lng: String(place.at.lon),
    radius: String(radius),
  };
  return {
    place: { ...place, continent, regionBox: data.regions[continent] },
    home: { ...home, km: homeKm },
    cards: out,
    evidence: {
      radius,
      miles: data.marginMiles,
      research,
      wild,
      captive,
      url: observations({ ...where, quality_grade: "research" }),
      allUrl: observations(where),
    },
    check: observations({
      place_id: String(pid),
      month: String(month),
      quality_grade: "research",
      taxon_ids: out
        .filter((c) => !c.stow)
        .map((c) => c.id)
        .join(","),
    }),
  };
}

/** Set `i` of the packed data, its five hands ready to play. */
export const unpackSet = (data: PackedData, i: number): Hand[] =>
  data.sets[i].map((h) => unpackHand(data, h));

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

/**
 * The More set in progress, as saved beside the More rounds memory: which set
 * of the pool, the hand on screen and each hand's play. Null when there's
 * none or it doesn't fit a pool of `count` sets.
 */
export interface MoreSet {
  set: number;
  at: number;
  hands: HandLog[];
}
export function readMoreSet(raw: unknown, count: number): MoreSet | null {
  if (!raw || typeof raw !== "object") return null;
  const cur = (raw as { current?: unknown }).current;
  if (!cur || typeof cur !== "object") return null;
  const c = cur as { set?: unknown; at?: unknown };
  const set = Number(c.set);
  if (!Number.isInteger(set) || set < 0 || set >= count) return null;
  const hands = readLogs(cur);
  const at = Number.isInteger(c.at)
    ? Math.min(Number(c.at), currentHand(hands))
    : currentHand(hands);
  return { set, at: Math.max(0, at), hands };
}

/** A set's total so far. */
export const setTotal = (logs: HandLog[]): number =>
  logs.reduce((s, l) => s + pointsOf(l), 0);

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
    `${commas(total)} / ${commas(logs.length * MAX)} \u00b7 ${clues} ${clues === 1 ? "clue" : "clues"}`,
  ];
}
