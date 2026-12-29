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
import type { Named, Tier } from "./good-neighbors-core";
import { TIER_SQUARE } from "./pixel-game";
import { dailyRound, dayOf, dayOrder } from "./puzzle-daily";

export interface Row {
  /** Its name, or its code in a list with a pool. */
  n: string;
  /** What else people type. */
  a?: string[];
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
  /** Any country or state can be guessed, not only the ones ranked here. */
  pool?: "country" | "state";
  foot?: string;
  /** Fair answers that don't count, and why. They cost nothing. */
  notes?: Record<string, string>;
  top: Row[];
  /** The eleventh and on, so a near miss can say where it came. */
  rest: Pick<Row, "n" | "a">[];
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
  /** Code to rank, 1 for the first. */
  rank: ReadonlyMap<string, number>;
  /** Code to name, for the ten. */
  ten: Named[];
}

export function boardOf(list: List, pools: Data["pools"]): Board {
  const ranked = [...list.top, ...list.rest];
  const rank = new Map(ranked.map((row, i) => [row.n, i + 1]));
  const names: Named[] = list.pool
    ? pools[list.pool]
    : [
        ...ranked.map(({ n, a }) => ({ c: n, n, ...(a ? { a } : {}) })),
        ...Object.keys(list.notes ?? {}).map((n) => ({ c: n, n })),
      ];
  const byCode = new Map(names.map((x) => [x.c, x]));
  return { list, names, rank, ten: list.top.map(({ n }) => byCode.get(n)!) };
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

/** The verdict for each tier, the worst first. */
export const VERDICTS = [
  "Didn't chart",
  "Made the list",
  "Climbing",
  "Near the top",
  "All ten",
] as const;

/** 11 is "11th", 22 is "22nd". */
export function ordinal(n: number): string {
  const last = n % 10;
  const teen = Math.floor((n % 100) / 10) === 1;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][last] ?? "th")}`;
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

const strings = (raw: unknown, known: ReadonlySet<string>): string[] =>
  Array.isArray(raw)
    ? [...new Set(raw)].filter(
        (c): c is string => typeof c === "string" && known.has(c),
      )
    : [];

/** A list's progress from storage, with anything that isn't on it left out. */
export function readProgress(raw: unknown, board: Board): Progress {
  const s = (raw ?? {}) as Partial<Record<keyof Progress, unknown>>;
  return {
    picks: strings(s.picks, new Set(board.names.map(({ c }) => c))),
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
