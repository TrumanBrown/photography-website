/**
 * The cities State lines asks for after the borders, with nothing of the page
 * in them: which city somebody means by what they typed, what a half-typed one
 * could be, and what to say about a wrong one.
 *
 * Every city in the state is here in order of size, so "Spokane" can be told
 * it's 2nd in Washington. The places people take for a city that aren't one
 * (Arlington in Virginia, Brooklyn) are too, and the bigger cities of the other
 * states. The files are built by scripts/build-state-lines.mjs.
 */
import { ordinal } from "../plain-format";
import { fold, slips, type CityKey, type Round } from "./good-neighbors-core";

/** One state's file. A city's other names follow its own, split by "|". */
export interface PackedCities {
  /** Its cities, the biggest first. */
  c: string[];
  /** Places in it that aren't cities of their own. */
  o: string[];
}
/** The bigger cities and the capital of every state, "OR:Portland", the biggest first. */
export type PackedElsewhere = string[];

export interface City {
  n: string;
  /** Its state, when that isn't the one being asked about. */
  in?: string;
  /** Where it stands in its own state, from 1. */
  rank?: number;
  /** Its names as they're matched. */
  keys: string[];
}
export interface Book {
  state: string;
  cities: City[];
  others: City[];
  far: City[];
  /** Each state's two letters by its name and by themselves, folded. */
  states: ReadonlyMap<string, string>;
}

/** "St. Paul", "saint paul" and "Ft Worth" the way they're matched. */
export const cityFold = (s: string): string =>
  fold(s)
    .replace(/\bst\b/g, "saint")
    .replace(/\bft\b/g, "fort")
    .replace(/\bmt\b/g, "mount");
const closed = (s: string): string => cityFold(s).replace(/ /g, "");

const unpack = (text: string, more: Partial<City> = {}): City => {
  const names = text.split("|");
  return { n: names[0], keys: names.map(cityFold), ...more };
};

export function openBook(
  state: string,
  here: PackedCities,
  elsewhere: PackedElsewhere,
  names: readonly { c: string; n: string }[],
): Book {
  return {
    state,
    cities: here.c.map((t, i) => unpack(t, { rank: i + 1 })),
    others: here.o.map((t) => unpack(t)),
    far: elsewhere
      .filter((t) => !t.startsWith(`${state}:`))
      .map((t) => unpack(t.slice(3), { in: t.slice(0, 2) })),
    states: new Map(
      names.flatMap(({ c, n }) => [
        [cityFold(n), c],
        [cityFold(c), c],
      ]),
    ),
  };
}

/** How a guess is kept: "Tacoma", or "Chicago, IL" from another state. */
export const idOf = (c: City): string => (c.in ? `${c.n}, ${c.in}` : c.n);

/** The city somebody means: the state's own first, then the ones elsewhere. */
export function findCity(typed: string, book: Book): City | undefined {
  // "Portland, Maine" is that one, whatever state this is.
  const comma = typed.lastIndexOf(",");
  const at =
    comma > 0 ? book.states.get(cityFold(typed.slice(comma + 1))) : undefined;
  const q = closed(at ? typed.slice(0, comma) : typed);
  if (!q) return undefined;
  const lists =
    at && at !== book.state
      ? [book.far.filter((c) => c.in === at)]
      : at
        ? [book.cities, book.others]
        : [book.cities, book.others, book.far];
  for (const list of lists) {
    const hit = list.find((c) => c.keys.some((k) => k.replace(/ /g, "") === q));
    if (hit) return hit;
  }
  return undefined;
}

/** How many of a state's cities are offered before its small ones. */
const BIG = 40;

/**
 * What a half-typed city could be. The state's bigger cities come first and by
 * the alphabet, so the order never says which is the biggest, and the capital
 * is among them however small it is.
 */
export function offerCities(
  typed: string,
  book: Book,
  capital: string,
  limit = 6,
  skip: ReadonlySet<string> = new Set(),
): City[] {
  const q = cityFold(typed);
  if (q.length < 2) return [];
  const starts = (c: City) =>
    c.keys.some((k) => k.startsWith(q) || k.replace(/ /g, "").startsWith(q));
  const has = (c: City) => c.keys.some((k) => k.includes(` ${q}`));
  const by = (list: City[]) =>
    [
      ...list.filter(starts),
      ...list.filter((c) => q.length > 2 && !starts(c) && has(c)),
    ].filter((c) => !skip.has(idOf(c)));
  const az = (a: City, b: City) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0);
  const big = (c: City) => c.rank! <= BIG || c.n === capital;
  const own = [
    ...by(book.cities.filter(big).sort(az)),
    ...by(book.cities.filter((c) => !big(c)).sort(az)),
  ];
  const all = [
    ...own,
    ...(q.length > 2 ? by(book.others) : []),
    ...(q.length > 2 ? by(book.far) : []),
  ];
  if (all.length || q.length < 4) return all.slice(0, limit);
  const room = q.length >= 8 ? 2 : 1;
  return [...book.cities, ...book.far]
    .map((c) => ({
      c,
      near: Math.min(
        ...c.keys.flatMap((k) => [
          slips(q, k),
          slips(q, k.slice(0, q.length)),
          slips(q, k.slice(0, q.length + 1)),
        ]),
      ),
    }))
    .filter(({ c, near }) => near <= room && !skip.has(idOf(c)))
    .sort((a, b) => a.near - b.near)
    .slice(0, limit)
    .map(({ c }) => c);
}

export interface Verdict {
  /** `free` is a wrong one that costs nothing. */
  how: "right" | "wrong" | "free";
  say: string;
}

/** What a guess at one of the two cities was, and what's said about it. */
export function judge(
  c: City,
  key: CityKey,
  round: Round,
  stateName: string,
  nameOf: (state: string) => string,
): Verdict {
  const answer = round.cities![key];
  if (!c.in && c.n === answer.n && c.rank)
    return { how: "right", say: `${c.n}, yes` };
  if (c.in)
    return {
      how: "wrong",
      say:
        c.in === "DC"
          ? `Washington, DC isn't in ${stateName}`
          : `${c.n} is in ${nameOf(c.in)}`,
    };
  if (key === "capital")
    return { how: "wrong", say: `${c.n} isn't the capital` };
  if (!c.rank) return { how: "free", say: `${c.n} isn't a city of its own` };
  return { how: "wrong", say: `${c.n} is ${ordinal(c.rank)} in ${stateName}` };
}
