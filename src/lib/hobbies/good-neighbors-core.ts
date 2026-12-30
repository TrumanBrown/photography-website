/**
 * The rules of Good neighbors and State lines, which are one game played with
 * countries and with states, with nothing of the page in them: whose turn it is,
 * what a guess was worth, how far off it was and which way, what a half-typed
 * name could be, and a country's outline filled into the pixel frame.
 *
 * A round has two halves. First the country, from its outline, in six
 * guesses. Then the countries it touches, in any order, until they're all
 * named or three guesses have missed. A state goes on to its capital and its
 * biggest city, three guesses each (state-cities.ts has the names). The rounds
 * are built by scripts/build-good-neighbors.mjs and build-state-lines.mjs.
 */
import { commas } from "../plain-format";
import { kmToMiles } from "../units";
import { unpackCoords } from "./downstream-core";
import { TIER_SQUARE, km } from "./pixel-game";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

/** Anything that can be typed for. */
export interface Named {
  /** ISO 3166 alpha-3 for a country (UNK for Kosovo). */
  c: string;
  n: string;
  /** A shorter name for the small keys and the map. */
  s?: string;
  /** What else people type. */
  a?: string[];
}
export interface Name extends Named {
  /** The middle of it, [lon, lat]. */
  at: [number, number];
}

/** The two cities a state's round asks for, in that order. */
export const CITY_KEYS = ["capital", "biggest"] as const;
export type CityKey = (typeof CITY_KEYS)[number];
export interface PinnedCity {
  n: string;
  /** [lon, lat]. */
  at: [number, number];
  /** People inside its limits. */
  p?: number;
}

export interface Round {
  /** Its file in good-neighbors-shapes/. */
  id: string;
  c: string;
  /** The countries it touches, clockwise from the north, with each border's length. */
  n: { c: string; km?: number }[];
  /** On the map with its name showing already, and never asked for. */
  given?: string[];
  /** True only of land that isn't drawn, so it costs nothing: why, by country. */
  also?: Record<string, string>;
  cities?: Record<CityKey, PinnedCity>;
  /** One thing about it for the answer card, and the article to read. */
  fact?: string;
  read?: string;
}

export interface Data {
  names: Name[];
  rounds: Round[];
  /** Which round each day plays, by index, before the list comes round again. */
  daily: number[];
}

/** A round's shapes as the builder writes them: packed rings, in degrees. */
export interface PackedShape {
  scale: number;
  /** The latitude they're drawn true at. */
  lat: number;
  box: [number, number, number, number];
  own: string[];
  near: Record<string, string[]>;
  /** Lakes, laid over the land. */
  water?: string[];
}

/** A country's rings, each as flat lon, lat pairs. */
export type Rings = number[][];
export interface Shape {
  lat: number;
  box: { w: number; s: number; e: number; n: number };
  own: Rings;
  near: Record<string, Rings>;
  water: Rings;
}

export const unpackShape = (p: PackedShape): Shape => {
  const rings = (packed: string[]) =>
    packed.map((r) => unpackCoords(r, p.scale));
  const [w, s, e, n] = p.box;
  return {
    lat: p.lat,
    box: { w, s, e, n },
    own: rings(p.own),
    water: rings(p.water ?? []),
    near: Object.fromEntries(
      Object.entries(p.near).map(([c, r]) => [c, rings(r)]),
    ),
  };
};

/* ------------------------------------------------------------- the days */

/** What makes the game countries or states. */
export interface Game {
  slug: string;
  name: string;
  /** List 1's day, "YYYY-MM-DD". */
  since: string;
  /** What's being named: "country", "countries". */
  noun: string;
  nouns: string;
  /** How many days before and after its own a round stays out of More. */
  before: number;
  after: number;
  /** Where a miss's colour changes, in miles, nearest first. */
  offMiles: readonly [number, number, number];
}

export const COUNTRIES: Game = {
  slug: "good-neighbors",
  name: "Good neighbors",
  since: "2026-12-29",
  noun: "country",
  nouns: "countries",
  before: 45,
  after: 7,
  offMiles: [700, 2000, 4500],
};
export const STATES: Game = {
  slug: "state-lines",
  name: "State lines",
  since: "2026-12-29",
  noun: "state",
  nouns: "states",
  before: 14,
  after: 3,
  offMiles: [300, 800, 1600],
};

export function todays(
  data: Data,
  day: number,
  game: Game = COUNTRIES,
): { list: number; round: Round } {
  const { list, index } = dailyRound(day, dayOf(game.since), data.daily.length);
  return { list, round: data.rounds[data.daily[index]] };
}

/**
 * Today's order for More: every round but the ones the daily list has just
 * played or is about to, so More never gives a coming day away.
 */
export function moreOrder(
  data: Data,
  day: number,
  game: Game = COUNTRIES,
): number[] {
  const n = data.daily.length;
  const at = Math.max(0, day - dayOf(game.since));
  const soon = new Set<number>();
  for (let i = Math.max(0, at - game.after); i <= at + game.before; i++)
    soon.add(data.daily[i % n]);
  return dayOrder(data.rounds.length, day).filter((i) => !soon.has(i));
}

/* ------------------------------------------------------------ the scoring */

export const TRIES = 6;
export const COUNTRY = 3000;
export const TRY_COST = 500;
export const BORDERS = 2000;
export const MISSES = 3;
export const MISS_COST = 200;
export const MAX_SCORE = COUNTRY + BORDERS;
/** What each of a state's cities is worth, in how many guesses. A miss costs MISS_COST. */
export const CITY = 500;
export const CITY_TRIES = 3;
export const maxOf = (round: { cities?: unknown }): number =>
  MAX_SCORE + (round.cities ? CITY * CITY_KEYS.length : 0);

/** What a browser has done in a round. Everything else follows from it. */
export interface Progress {
  /** Guesses at the country, in order, the right one included. */
  tries: string[];
  /** Asked to be shown the country. */
  shown: boolean;
  /** Guesses at what it touches, in order. */
  picks: string[];
  /** Asked to be shown the rest of the borders. */
  ended: boolean;
  /** The same for a state's cities, by name ("Chicago, IL" from elsewhere). */
  cities?: Partial<Record<CityKey, { tries: string[]; shown: boolean }>>;
}

export const fresh = (): Progress => ({
  tries: [],
  shown: false,
  picks: [],
  ended: false,
});

/** What a guess at a border turned out to be. */
export type Pick = "right" | "wrong" | "given" | "also" | "itself";

export function pickOf(round: Round, c: string): Pick {
  if (c === round.c) return "itself";
  if (round.n.some((x) => x.c === c)) return "right";
  if (round.given?.includes(c)) return "given";
  return round.also && c in round.also ? "also" : "wrong";
}

/** What a round is asking for now. */
export type Stage = "name" | "borders" | CityKey | "done";
export interface CityState {
  right: boolean;
  wrong: string[];
  /** It's been settled, right or not. */
  over: boolean;
  points: number;
}

export interface State {
  stage: Stage;
  named: boolean;
  /** The first half is over, named or not. */
  known: boolean;
  /** Wrong guesses at the country. */
  wrong: string[];
  /** The neighbors named so far, wrong guesses at the country included. */
  found: Set<string>;
  misses: string[];
  done: boolean;
  /** The most the round can still score. */
  upTo: number;
  country: number;
  borders: number;
  cities: Record<CityKey, CityState> | null;
  score: number;
}

function cityState(round: Round, p: Progress, key: CityKey): CityState {
  const { tries, shown } = p.cities?.[key] ?? { tries: [], shown: false };
  const { n } = round.cities![key];
  const right = tries.includes(n);
  const wrong = tries.filter((t) => t !== n);
  const over = right || shown || wrong.length >= CITY_TRIES;
  return {
    right,
    wrong,
    over,
    points: over && !right ? 0 : CITY - MISS_COST * wrong.length,
  };
}

export function stateOf(round: Round, p: Progress): State {
  const named = p.tries.includes(round.c);
  const wrong = p.tries.filter((c) => c !== round.c);
  const known = named || p.shown || wrong.length >= TRIES;
  const touching = new Set(round.n.map((x) => x.c));
  const found = new Set([...wrong, ...p.picks].filter((c) => touching.has(c)));
  const misses = p.picks.filter((c) => pickOf(round, c) === "wrong");
  const crossed =
    known &&
    (p.ended || found.size === touching.size || misses.length >= MISSES);
  const cities = round.cities
    ? {
        capital: cityState(round, p, "capital"),
        biggest: cityState(round, p, "biggest"),
      }
    : null;
  const stage: Stage = !known
    ? "name"
    : !crossed
      ? "borders"
      : ((cities && CITY_KEYS.find((k) => !cities[k].over)) ?? "done");
  const inCities = cities ? cities.capital.points + cities.biggest.points : 0;
  const country = known && !named ? 0 : COUNTRY - TRY_COST * wrong.length;
  const lost = MISS_COST * misses.length;
  const share =
    found.size === touching.size
      ? BORDERS
      : Math.round((BORDERS * found.size) / touching.size / 10) * 10;
  const borders = Math.max(0, share - lost);
  return {
    stage,
    named,
    known,
    wrong,
    found,
    misses,
    done: stage === "done",
    upTo: country + (crossed ? borders : BORDERS - lost) + inCities,
    country,
    borders,
    cities,
    score:
      country +
      borders +
      (cities
        ? CITY_KEYS.reduce(
            (sum, k) => sum + (cities[k].right ? cities[k].points : 0),
            0,
          )
        : 0),
  };
}

export type Tier = 0 | 1 | 2 | 3 | 4;

export function tierOf(score: number, max = MAX_SCORE): Tier {
  if (score >= max) return 4;
  if (score >= max * 0.8) return 3;
  if (score >= max * 0.5) return 2;
  return score >= max * 0.2 ? 1 : 0;
}

/** The verdict for each tier, the worst first. */
export const VERDICTS = [
  "Not from around here",
  "Passing through",
  "Knows the area",
  "Good neighbor",
  "Clean sweep",
] as const;

/* --------------------------------------------------------- how far off */

export interface Off {
  /** Middle to middle, to the nearest 10 miles. */
  mi: number;
  /** Which way the answer is: 0 north, then clockwise by eighths. */
  way: number;
  /** The same in radians clockwise from north, for drawing. */
  angle: number;
  /** The guess touches the answer. */
  touches: boolean;
  tier: Tier;
}

const RAD = Math.PI / 180;

export function offBy(
  round: Round,
  from: Name,
  to: Name,
  bands: Game["offMiles"] = COUNTRIES.offMiles,
): Off {
  const [lon0, lat0] = from.at;
  const [lon1, lat1] = to.at;
  const mi =
    Math.round(
      kmToMiles(km({ lon: lon0, lat: lat0 }, { lon: lon1, lat: lat1 })) / 10,
    ) * 10;
  // As it looks on a map, the short way round the world.
  const dLon = ((lon1 - lon0 + 540) % 360) - 180;
  const x = dLon * Math.cos(((lat0 + lat1) / 2) * RAD);
  const turn = Math.atan2(x, lat1 - lat0);
  const angle = turn < 0 ? turn + 2 * Math.PI : turn;
  const touches =
    round.n.some((n) => n.c === from.c) ||
    (round.given?.includes(from.c) ?? false);
  const tier: Tier =
    touches || mi < bands[0] ? 3 : mi < bands[1] ? 2 : mi < bands[2] ? 1 : 0;
  return {
    mi,
    way: Math.round(angle / (Math.PI / 4)) % 8,
    angle,
    touches,
    tier,
  };
}

export const WAYS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
] as const;

/* ---------------------------------------------------------------- typing */

/** Letters and numbers only, no accents, so "Côte d'Ivoire" is "cote divoire". */
export const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'\u2019.]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/^the /, "")
    .replace(/^st /, "saint ");

/** The same without its spaces: "chickfila" is Chick-fil-A. */
const closed = (s: string): string => fold(s).replace(/ /g, "");

/** Letters to change, add or drop to turn one word into another. */
export function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}

export interface Suggestion<T extends Named = Name> {
  name: T;
  /** The other name that matched, when it wasn't the one shown. */
  via?: string;
}

/**
 * The countries a half-typed name could be: ones that start with it, then
 * ones with a word that does, then ones that contain it, and if there are
 * none, ones it's a letter or two away from.
 */
export function suggest<T extends Named>(
  query: string,
  names: readonly T[],
  skip: ReadonlySet<string> = new Set(),
  limit = 6,
): Suggestion<T>[] {
  const q = fold(query);
  if (!q) return [];
  const rank = (text: string): number => {
    const t = fold(text);
    if (t.startsWith(q)) return 0;
    if (q.length >= 3 && closed(text).startsWith(closed(q))) return 1;
    if (t.replace(/ (and|of|the)(?= )/g, "").includes(` ${q}`)) return 2;
    return q.length >= 3 && t.includes(q) ? 4 : 9;
  };
  const all = names
    .filter(({ c }) => !skip.has(c))
    .map((name) => {
      let best = rank(name.n);
      let via: string | undefined;
      for (const a of name.a ?? []) {
        const r = rank(a) + 1;
        if (r < best) [best, via] = [r, a];
      }
      return { name, via, best };
    });
  const hits = all.filter(({ best }) => best < 9);
  if (hits.length)
    return hits
      .sort((a, b) => a.best - b.best || (a.name.n < b.name.n ? -1 : 1))
      .slice(0, limit)
      .map(({ name, via }) => ({ name, via }));
  if (q.length < 4) return [];
  const room = q.length >= 8 ? 2 : 1;
  return names
    .filter(({ c }) => !skip.has(c))
    .map((name) => {
      const t = fold(name.n);
      const near = Math.min(
        slips(q, t),
        slips(q, t.slice(0, q.length)),
        slips(q, t.slice(0, q.length + 1)),
      );
      return { name, near };
    })
    .filter(({ near }) => near <= room)
    .sort((a, b) => a.near - b.near)
    .slice(0, limit)
    .map(({ name }) => ({ name }));
}

/** The country whose name this is, spelled any way it's known by. */
export function named<T extends Named>(
  query: string,
  names: readonly T[],
): T | undefined {
  const q = closed(query);
  if (!q) return undefined;
  return names.find((x) =>
    [x.n, x.s, ...(x.a ?? [])].some((t) => t !== undefined && closed(t) === q),
  );
}

/* --------------------------------------------------------------- saving */

const codes = (raw: unknown, known: ReadonlySet<string>): string[] =>
  Array.isArray(raw)
    ? [...new Set(raw)].filter(
        (c): c is string => typeof c === "string" && known.has(c),
      )
    : [];

/** A state's city guesses from storage, or nothing if there were none. */
function readCityTries(raw: unknown): Progress["cities"] {
  if (!raw || typeof raw !== "object") return undefined;
  const out: NonNullable<Progress["cities"]> = {};
  for (const key of CITY_KEYS) {
    const had = (raw as Record<string, unknown>)[key] as
      { tries?: unknown; shown?: unknown } | undefined;
    if (!had || typeof had !== "object") continue;
    const tries = Array.isArray(had.tries)
      ? [...new Set(had.tries)].filter(
          (t): t is string => typeof t === "string",
        )
      : [];
    out[key] = { tries: tries.slice(0, CITY_TRIES), shown: had.shown === true };
  }
  return out;
}

/** A round's progress from storage, with anything that isn't a country left out. */
export function readProgress(raw: unknown, names: readonly Name[]): Progress {
  if (!raw || typeof raw !== "object") return fresh();
  const s = raw as Record<string, unknown>;
  const known = new Set(names.map(({ c }) => c));
  const cities = readCityTries(s.cities);
  return {
    tries: codes(s.tries, known).slice(0, TRIES),
    shown: s.shown === true,
    picks: codes(s.picks, known),
    ended: s.ended === true,
    ...(cities && { cities }),
  };
}

/** The More country in progress, kept beside the shared More state. */
export function readCurrent(
  raw: unknown,
  data: Data,
): ({ i: number } & Progress) | null {
  const c = (raw as { current?: { i?: unknown } } | null)?.current;
  if (!c || typeof c !== "object") return null;
  const i = c.i;
  if (typeof i !== "number" || !data.rounds[i]) return null;
  return { i, ...readProgress(c, data.names) };
}

/* -------------------------------------------------------------- sharing */

/** The result as squares: nothing in it says which one it was. */
export function shareLines(
  round: Round,
  p: Progress,
  byCode: ReadonlyMap<string, Name>,
  game: Game = COUNTRIES,
): string[] {
  const s = stateOf(round, p);
  const answer = byCode.get(round.c)!;
  const tries: string[] = p.tries.map((c) =>
    c === round.c
      ? TIER_SQUARE[4]
      : TIER_SQUARE[offBy(round, byCode.get(c)!, answer, game.offMiles).tier],
  );
  if (!s.named) tries.push("\u2B1B");
  const near = [
    ...round.n.filter((n) => s.found.has(n.c)).map(() => TIER_SQUARE[3]),
    ...round.n.filter((n) => !s.found.has(n.c)).map(() => "\u2B1B"),
  ];
  const { cities } = s;
  return [
    `${game.noun[0].toUpperCase()}${game.noun.slice(1)} ${tries.join("")}`,
    `Borders ${near.join("")}`,
    ...(cities
      ? [
          `Cities ${CITY_KEYS.map((k) =>
            !cities[k].right
              ? "\u2B1B"
              : TIER_SQUARE[cities[k].wrong.length ? 3 : 4],
          ).join("")}`,
        ]
      : []),
    `${commas(s.score)} / ${commas(maxOf(round))}`,
  ];
}

/* ------------------------------------------------------- into the pixels */

/** Degrees to frame pixels: x = lon * ax + bx, y = lat * ay + by. */
export interface Affine {
  ax: number;
  bx: number;
  ay: number;
  by: number;
}

export const mixAffine = (a: Affine, b: Affine, t: number): Affine => ({
  ax: a.ax + (b.ax - a.ax) * t,
  bx: a.bx + (b.bx - a.bx) * t,
  ay: a.ay + (b.ay - a.ay) * t,
  by: a.by + (b.by - a.by) * t,
});

/**
 * Fill `rings` into `mask` as `value`, a pixel at a time, so a hole (Lesotho in
 * South Africa) stays one. Gives back how many pixels it filled.
 */
export function fill(
  mask: Uint8Array,
  W: number,
  H: number,
  rings: Rings,
  t: Affine,
  value: number,
): number {
  let top = Infinity;
  let bottom = -Infinity;
  for (const ring of rings)
    for (let i = 1; i < ring.length; i += 2) {
      const y = ring[i] * t.ay + t.by;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  const y0 = Math.max(0, Math.floor(top));
  const y1 = Math.min(H - 1, Math.ceil(bottom));
  if (y1 < y0) return 0;
  const rows: number[][] = Array.from({ length: y1 - y0 + 1 }, () => []);
  for (const ring of rings) {
    const n = ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const ya = ring[2 * i + 1] * t.ay + t.by;
      const yb = ring[2 * j + 1] * t.ay + t.by;
      if (ya === yb) continue;
      const xa = ring[2 * i] * t.ax + t.bx;
      const xb = ring[2 * j] * t.ax + t.bx;
      const lo = Math.max(y0, Math.ceil(Math.min(ya, yb) - 0.5));
      const hi = Math.min(y1, Math.ceil(Math.max(ya, yb) - 0.5) - 1);
      for (let y = lo; y <= hi; y++)
        rows[y - y0].push(xa + ((y + 0.5 - ya) * (xb - xa)) / (yb - ya));
    }
  }
  let count = 0;
  rows.forEach((row, r) => {
    row.sort((a, b) => a - b);
    for (let k = 0; k + 1 < row.length; k += 2) {
      const from = Math.max(0, Math.ceil(row[k] - 0.5));
      const to = Math.min(W - 1, Math.ceil(row[k + 1] - 0.5) - 1);
      if (to < from) continue;
      mask.fill(value, (y0 + r) * W + from, (y0 + r) * W + to + 1);
      count += to - from + 1;
    }
  });
  return count;
}
