/**
 * The rules of Top ten, with nothing of the page in them: what a guess was
 * worth, where a near miss came, and when it's over.
 *
 * A list of ten things in order, and you name them in any order you like. The
 * further down the list, the harder it is to think of, so the more it's worth:
 * 320 points for the first up to 680 for the tenth, 5,000 for all ten. A wrong
 * one costs 100 and the fifth ends it. The lists are built by
 * scripts/build-top-ten.mjs.
 */
import { commas } from "../plain-format";
import { fold, type Named, type Tier } from "./good-neighbors-core";
import { TIER_SQUARE } from "./pixel-game";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

export interface Row {
  /** Its name, or its code in a list with a pool. */
  n: string;
  /** Its number as it's shown, and its bar in thousandths of the longest. */
  s?: string;
  w?: number;
}

export interface List {
  id: string;
  title: string;
  ask: string;
  measure?: string;
  date: string;
  source: string;
  url: string;
  /** Named by code, out of the countries or states the borders games know. */
  pool?: "country" | "state";
  foot?: string;
  top: Row[];
}

/**
 * Everything that can be typed for a list, as the builder writes it: a line
 * each, "Name|what else people type=why". Read by `boardOf`.
 */
export interface Names {
  /** The whole ranking, best first. A reason makes one free. */
  r: string;
  /** Real, and not in the ranking. A miss, with why when there's a reason. */
  k?: string;
  /** Fair to try and not counted: they cost nothing, and say why. */
  f?: string;
  /** Words that don't have to be typed. */
  d?: string;
}

export interface Data {
  pools: Record<"country" | "state", Named[]>;
  lists: List[];
  /** Which list each day plays, by index, before they come round again. */
  daily: number[];
}

export const TOP_TEN = {
  slug: "top-ten",
  name: "Top ten",
  /** List 1's day. */
  since: "2026-12-29",
  /** How many days before and after its own a list stays out of More. */
  before: 30,
  after: 5,
} as const;

export const TEN = 10;
export const MISSES = 5;
export const MISS_COST = 100;
export const MAX_SCORE = 5000;

/** What naming the one at `rank` (1 to 10) is worth. */
export const worthOf = (rank: number): number => 320 + 40 * (rank - 1);

/** A list with everything that can be typed for it, and where each one came. */
export interface Board {
  list: List;
  names: Named[];
  byCode: ReadonlyMap<string, Named>;
  /** Code to rank, 1 for the first. */
  rank: ReadonlyMap<string, number>;
  /** How far down the ranking goes. */
  deep: number;
  /** Why one that isn't ranked is wrong, where there's more to say. */
  why: ReadonlyMap<string, string>;
  /** Ones that cost nothing, and why. */
  free: ReadonlyMap<string, string>;
  /** Code to name, for the ten. */
  ten: Named[];
  lookup: Lookup;
}

export function boardOf(
  list: List,
  pools: Data["pools"],
  { r, k, f, d }: Names,
): Board {
  const pool = new Map(
    (list.pool ? pools[list.pool] : []).map((x) => [x.c, x]),
  );
  const names: Named[] = [];
  const rank = new Map<string, number>();
  const why = new Map<string, string>();
  const free = new Map<string, string>();
  const read = (part: string | undefined, says: Map<string, string>) =>
    (part ? part.split("\n") : []).map((line) => {
      const [text, reason] = line.split("=");
      const [n, ...a] = text.split("|");
      const name = pool.get(n) ?? { c: n, n, ...(a.length ? { a } : {}) };
      names.push(name);
      if (reason) says.set(name.c, reason);
      return name.c;
    });
  const ranked = read(r, free);
  for (const [i, c] of ranked.entries()) rank.set(c, i + 1);
  read(k, why);
  read(f, free);
  const byCode = new Map(names.map((x) => [x.c, x]));
  return {
    list,
    names,
    byCode,
    rank,
    deep: ranked.length,
    why,
    free,
    ten: list.top.map(({ n }) => byCode.get(n)!),
    lookup: lookupOf(names, d),
  };
}

/* ----------------------------------------------------------- the typing */

const SHORT: Record<string, string> = { st: "saint", mt: "mount", ft: "fort" };
/** A name as it's compared: no accents, points or case, "Mt." as "mount". */
export const keyOf = (text: string): string =>
  fold(text)
    .split(" ")
    .map((w) => SHORT[w] ?? w)
    .join(" ");
const closed = (key: string) => key.replace(/ /g, "");

/** What's typed against, worked out once for each list. */
export interface Lookup {
  /** Every spelling, without its spaces. */
  exact: ReadonlyMap<string, Named>;
  /** The same without the words that don't matter, or null if two share it. */
  loose: ReadonlyMap<string, Named | null>;
  slack: (key: string) => string;
  /** Every spelling with its spaces, for finding one that's half typed. */
  rows: { name: Named; key: string; via?: string }[];
}

export function lookupOf(names: readonly Named[], drop = ""): Lookup {
  const skip = new Set(drop.split(" "));
  // "mississippi river" for the Mississippi, "raccoons" for a raccoon.
  const slack = (key: string) => {
    const words = key.split(" ").filter((w) => !skip.has(w));
    return (words.length ? words : key.split(" "))
      .map((w) => (w.length > 4 ? w.replace(/([^s])s$/, "$1") : w))
      .join("");
  };
  const exact = new Map<string, Named>();
  const loose = new Map<string, Named | null>();
  const rows: Lookup["rows"] = [];
  for (const name of names)
    for (const text of [name.n, name.s, ...(name.a ?? [])]) {
      if (!text) continue;
      const key = keyOf(text);
      rows.push({ name, key, ...(text === name.n ? {} : { via: text }) });
      if (!exact.has(closed(key))) exact.set(closed(key), name);
      const wide = slack(key);
      const had = loose.get(wide);
      loose.set(wide, had === undefined || had === name ? name : null);
    }
  return { exact, loose, slack, rows };
}

/**
 * Letters to change, add, drop or swap to turn one name into another, or more
 * than `room` once it's past that.
 */
function slips(a: string, b: string, room: number): number {
  if (Math.abs(a.length - b.length) > room) return room + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > room) return room + 1;
    [before, row] = [row, next];
  }
  return row[b.length];
}

/** The one this is the name of, or undefined if it isn't one or could be two. */
export function find(text: string, { lookup }: Board): Named | undefined {
  const key = keyOf(text);
  if (!key) return undefined;
  return (
    lookup.exact.get(closed(key)) ??
    lookup.loose.get(lookup.slack(key)) ??
    undefined
  );
}

export interface Offer {
  name: Named;
  /** The other name that matched, when it wasn't the one shown. */
  via?: string;
}

/** A ranking this deep has thousands of names few people know. */
const DEEP = 800;
/** Its first ones are offered before those. Too many of them to give any away. */
const WELL_KNOWN = 300;

/**
 * What a half-typed name could be: the one it already is, then ones that start
 * with it, ones with a word that does, ones that contain it, and if there are
 * none, ones a letter or two away. In the order of the alphabet, never the
 * list's, or the first one offered would be the answer.
 */
export function offersFor(
  text: string,
  board: Board,
  skip: ReadonlySet<string>,
  limit: number,
): Offer[] {
  const q = keyOf(text);
  if (!q) return [];
  const flat = closed(q);
  const itself = find(text, board);
  const best = new Map<string, { offer: Offer; at: number }>();
  const known = (c: string) => (board.rank.get(c) ?? Infinity) <= WELL_KNOWN;
  const put = (name: Named, late: number, via?: string) => {
    if (skip.has(name.c)) return;
    const had = best.get(name.c);
    const at = late + (board.deep >= DEEP && !known(name.c) ? 0.1 : 0);
    if (!had || at < had.at)
      best.set(name.c, { offer: { name, ...(via ? { via } : {}) }, at });
  };
  for (const { name, key, via } of board.lookup.rows) {
    const late = via ? 0.5 : 0;
    if (key.startsWith(q)) put(name, (name === itself ? 0 : 1) + late, via);
    else if (closed(key).startsWith(flat)) put(name, 2 + late, via);
    else if (key.includes(` ${q}`)) put(name, 3 + late, via);
    else if (name === itself) put(name, 0.75);
    else if (q.length >= 3 && key.includes(q)) put(name, 5 + late, via);
  }
  if (!best.size && q.length >= 4) {
    const room = q.length >= 6 ? 2 : 1;
    for (const { name, key, via } of board.lookup.rows) {
      if (key.length < q.length - room) continue;
      const late = via ? 0.25 : 0;
      const whole = slips(q, key, room);
      if (whole <= room) put(name, 10 + whole + late, via);
      else if (key.length > q.length + room) {
        // Half typed and misspelled.
        const start = slips(q, key.slice(0, q.length), room);
        if (start <= room) put(name, 10.5 + start + late, via);
      }
    }
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        a.at - b.at || a.offer.name.n.localeCompare(b.offer.name.n, "en"),
    )
    .slice(0, limit)
    .map(({ offer }) => offer);
}

/* ------------------------------------------------------------- the days */

export function todays(data: Data, day: number): { list: number; i: number } {
  const { list, index } = dailyRound(
    day,
    dayOf(TOP_TEN.since),
    data.daily.length,
  );
  return { list, i: data.daily[index] };
}

/** Today's order for More, without the lists the days are about to play. */
export function moreOrder(data: Data, day: number): number[] {
  const at = Math.max(0, day - dayOf(TOP_TEN.since));
  const soon = new Set<number>();
  for (let i = Math.max(0, at - TOP_TEN.after); i <= at + TOP_TEN.before; i++)
    soon.add(data.daily[i % data.daily.length]);
  return dayOrder(data.lists.length, day).filter((i) => !soon.has(i));
}

/* ----------------------------------------------------------- the scoring */

export interface Progress {
  /** Every guess that counted, right and wrong, in order. */
  picks: string[];
  /** The ranks whose first letters were bought. */
  hints: number[];
  /** Asked to be shown the rest. */
  shown: boolean;
}
export const fresh = (): Progress => ({ picks: [], hints: [], shown: false });

export interface State {
  /** Rank to the points it brought. */
  found: Map<number, number>;
  misses: string[];
  hints: ReadonlySet<number>;
  score: number;
  done: boolean;
}

/** What the one at `rank` would bring now: half with its letters showing. */
export const worthNow = (rank: number, hints: ReadonlySet<number>): number =>
  worthOf(rank) / (hints.has(rank) ? 2 : 1);

export function stateOf(board: Board, p: Progress): State {
  const hints = new Set(p.hints);
  const found = new Map<number, number>();
  const misses: string[] = [];
  for (const c of p.picks) {
    if (misses.length >= MISSES) break;
    const rank = board.rank.get(c);
    if (rank && rank <= TEN) found.set(rank, worthNow(rank, hints));
    else misses.push(c);
  }
  const points = [...found.values()].reduce((a, b) => a + b, 0);
  return {
    found,
    misses,
    hints,
    score: Math.max(0, points - misses.length * MISS_COST),
    done: p.shown || found.size === TEN || misses.length >= MISSES,
  };
}

export function tierOf(score: number): Tier {
  if (score >= MAX_SCORE) return 4;
  if (score >= 3500) return 3;
  if (score >= 2000) return 2;
  return score >= 800 ? 1 : 0;
}

const THE =
  /^(United |Netherlands|Philippines|Bahamas|Maldives|Comoros|Seychelles|Gambia|DR Congo|Republic of|Dominican Republic|Central African|Marshall|Solomon)/;
/** A name at the start of a sentence: "The Philippines". */
export function subject({ list, byCode }: Board, c: string): string {
  const { n } = byCode.get(c)!;
  return list.pool === "country" && THE.test(n) ? `The ${n}` : n;
}

/** What a wrong guess is told: where it came, or that it isn't on there. */
export function missLine(board: Board, c: string): string {
  const n = subject(board, c);
  const rank = board.rank.get(c);
  if (rank === TEN + 1) return `${n} is 11th, one short`;
  if (rank) return `${n} is ${ordinal(rank)}`;
  return board.why.get(c) ?? `${n} isn't in the top ${commas(board.deep)}`;
}

/** The verdict for each tier, the worst first. */
export const VERDICTS = [
  "Didn't chart",
  "Made the list",
  "Climbing",
  "Near the top",
  "All ten",
] as const;

/** 11 is "11th", 22 is "22nd", 4120 is "4,120th". */
export function ordinal(n: number): string {
  const last = n % 10;
  const teen = Math.floor((n % 100) / 10) === 1;
  return `${commas(n)}${teen ? "th" : (["th", "st", "nd", "rd"][last] ?? "th")}`;
}

/**
 * A name with its first letters showing and the rest as gaps:
 * "Burger King" is [["B", 5], ["K", 3]].
 */
export const lettersOf = (name: string): [first: string, gaps: number][] =>
  name
    .split(/\s+/)
    .map((word) => [
      [...word][0],
      [...word].slice(1).filter((ch) => /[\p{L}\p{N}]/u.test(ch)).length,
    ]);

/* -------------------------------------------------------------- saving */

const strings = (raw: unknown, known: { has(c: string): boolean }): string[] =>
  Array.isArray(raw)
    ? [...new Set(raw)].filter(
        (c): c is string => typeof c === "string" && known.has(c),
      )
    : [];

/** A list's progress from storage, with anything that isn't on it left out. */
export function readProgress(raw: unknown, board: Board): Progress {
  const s = (raw ?? {}) as Partial<Record<keyof Progress, unknown>>;
  return {
    picks: strings(s.picks, board.byCode),
    hints: Array.isArray(s.hints)
      ? [...new Set(s.hints)].filter(
          (r): r is number => Number.isInteger(r) && r >= 1 && r <= TEN,
        )
      : [],
    shown: s.shown === true,
  };
}

/* ------------------------------------------------------------- sharing */

/** The ten as squares: green named, yellow with its letters, black missed. */
export function shareLines(board: Board, p: Progress): string[] {
  const s = stateOf(board, p);
  const squares = board.ten.map((_, i) => {
    if (!s.found.has(i + 1)) return "\u2B1B";
    return TIER_SQUARE[s.hints.has(i + 1) ? 2 : 3];
  });
  const n = s.misses.length;
  return [
    board.list.title,
    squares.join(""),
    `${s.found.size} of ${TEN}${n ? `, ${n} ${n === 1 ? "miss" : "misses"}` : ""}`,
    `${commas(s.score)} / ${commas(MAX_SCORE)}`,
  ];
}
