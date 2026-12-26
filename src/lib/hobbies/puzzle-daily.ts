/**
 * What every daily puzzle shares about days: today's number, which round is
 * today's, saved progress, the More rounds a browser has played, and the
 * share line. Narrow nature (day-list.ts) keeps its own versions of these,
 * written before the other puzzles existed.
 *
 * A puzzle's daily list starts at its launch day (`epoch`): list 1 is that
 * day's round, list 2 the next day's, and so on. Rounds added to the end of a
 * set before the list reaches them leave every earlier day as it was, so a
 * set can grow without changing anyone's today. Once every round has been
 * played the list wraps round to the start.
 */

/** Whether this page plays the day before's round: `?yesterday` on its address. */
export const isYesterday = (): boolean =>
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).has("yesterday");

/** The day being played: today, or the day before on `?yesterday`. */
export function playDate(now: Date = new Date()): Date {
  return isYesterday()
    ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    : now;
}

/** "Today's spot", or "Yesterday's spot" where that's what's on the board. */
export const dailyName = (noun: string): string =>
  `${isYesterday() ? "Yesterday's" : "Today's"} ${noun}`;

/** The other mode's key: "More spots", or from yesterday's, "Today's spot". */
export const otherName = (noun: string): string =>
  isYesterday() ? `Today's ${noun}` : `More ${noun}s`;

/**
 * Yesterday's page has no More rounds: that key goes to today's instead. True
 * if it's on its way there. Replaces the page, so Back still leads out.
 */
export function toToday(): boolean {
  if (!isYesterday()) return false;
  location.replace(location.pathname);
  return true;
}

/** Days since 1970 by the visitor's own calendar, so the list turns at their midnight. */
export function dayNumber(at: Date = playDate()): number {
  return Math.floor(
    Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000,
  );
}

/** The day number of a "YYYY-MM-DD" date. */
export function dayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Today's list number (1 on the launch day) and which of `count` rounds it
 * plays. A day before the launch plays list 1.
 */
export function dailyRound(
  day: number,
  epoch: number,
  count: number,
): { list: number; index: number } {
  const n = Math.max(0, day - epoch);
  return { list: n + 1, index: count > 0 ? n % count : 0 };
}

/** "November 28", for the share line and the title panel. */
export const shortDate = (at: Date = playDate()): string =>
  new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(
    at,
  );

const load = (key: string): Record<string, unknown> | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** Where yesterday's save goes once there's one for today. */
const before = (key: string): string => `${key}-yesterday`;

/** What's saved under `key`, and on `?yesterday` what was saved the day before. */
export function readStore(key: string, yesterday = isYesterday()): unknown {
  if (!yesterday) return load(key);
  const own = load(before(key));
  return own?.day === dayNumber(new Date()) - 1 ? own : load(key);
}

export function writeStore(key: string, value: unknown): void {
  try {
    const old = load(key);
    if (isYesterday()) key = before(key);
    // The day's first save would write over yesterday's, which can still be
    // opened. More rounds (`seen`) have no yesterday.
    else if (
      old?.day === dayNumber() - 1 &&
      !("seen" in old) &&
      load(before(key))?.day !== old.day
    )
      localStorage.setItem(before(key), JSON.stringify(old));
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing; the puzzle still plays, it just won't persist */
  }
}

/**
 * Saved progress for `day`, or null when what's saved is from another day or
 * isn't the shape `check` expects. Each puzzle stores `{ day, ...state }`.
 */
export function readDay<T>(
  raw: unknown,
  day: number,
  check: (s: Record<string, unknown>) => T | null,
): T | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (s.day !== day) return null;
  return check(s);
}

/** Today's result for each puzzle, for its card on /hobbies/. */
export const TODAY_KEY = "puzzles-today-v1";

/**
 * Note how today's round of a puzzle went: its points once it's over, or
 * where it's got to ("2 of 5 hands played"). Kept apart from each puzzle's
 * own progress, which would take its rules and data to turn into points.
 */
export function rememberToday(
  slug: string,
  day: number,
  result: number | string,
): void {
  writeStore(TODAY_KEY, {
    day,
    results: { ...readToday(readStore(TODAY_KEY), day), [slug]: result },
  });
  if (typeof result === "number" && !isYesterday())
    writeStore(RUN_KEY, runAfter(readStore(RUN_KEY), day));
}

/**
 * How many days in a row this browser has finished at least one puzzle, on the
 * day itself: catching up on yesterday's doesn't mend a gap.
 */
export const RUN_KEY = "puzzles-run-v1";

const runOf = (raw: unknown): { last: number; days: number } | null => {
  const s = raw as { last?: unknown; days?: unknown } | null;
  return Number.isInteger(s?.last) && Number.isInteger(s?.days)
    ? (s as { last: number; days: number })
    : null;
};

/** The run once a puzzle is finished on `day`. */
export function runAfter(
  raw: unknown,
  day: number,
): { last: number; days: number } {
  const run = runOf(raw);
  if (run?.last === day) return run;
  return { last: day, days: run?.last === day - 1 ? run.days + 1 : 1 };
}

/** Days in a row up to `day`, or up to yesterday if today's still to come. */
export function daysInARow(raw: unknown, day: number): number {
  const run = runOf(raw);
  return run && (run.last === day || run.last === day - 1) ? run.days : 0;
}

/** "4 days in a row", and nothing until there's a second one. */
export const runLine = (days: number): string =>
  days > 1 ? `${days.toLocaleString("en-US")} days in a row` : "";

/** Today's results by puzzle, empty once the day turns. */
export function readToday(
  raw: unknown,
  day: number,
): Record<string, number | string> {
  const s = raw as { day?: unknown; results?: unknown } | null;
  if (s?.day !== day || !s.results || typeof s.results !== "object") return {};
  return Object.fromEntries(
    Object.entries(s.results).filter(
      ([, v]) => typeof v === "string" || Number.isFinite(v),
    ),
  );
}

/** The line on a puzzle's card, from today's results. */
export function todayLine(result: number | string | undefined): string {
  if (result === undefined) return "Not played yet";
  return typeof result === "number"
    ? `Today: ${result.toLocaleString("en-US")}`
    : result;
}

/** Fill in the cards on this page, again if it's come back to. */
export function fillToday(root: ParentNode = document): void {
  const paint = () => {
    const today = readToday(readStore(TODAY_KEY), dayNumber());
    for (const el of root.querySelectorAll<HTMLElement>("[data-today]")) {
      const result = today[el.dataset.today ?? ""];
      el.textContent = todayLine(result);
      el.classList.toggle("is-played", typeof result === "number");
      el.classList.toggle("is-begun", typeof result === "string");
    }
  };
  paint();
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) paint();
  });
}

/** The cap on More rounds a browser gets a day, the same on every puzzle. */
export const MORE_PER_DAY = 10;

/**
 * How many More rounds a browser has played today, and which, plus every
 * round it has ever started (`seen`, round index to the day it was started),
 * so a keen player doesn't meet a round again until the pool runs out.
 */
export interface MoreState {
  day: number;
  played: number[];
  scores: Record<string, number>;
  seen: Record<string, number>;
}

/**
 * More rounds from storage. Today's count resets when the day turns; what's
 * been seen carries over.
 */
export function readMore(raw: unknown, day: number): MoreState {
  const fresh: MoreState = { day, played: [], scores: {}, seen: {} };
  if (!raw || typeof raw !== "object") return fresh;
  const s = raw as Partial<MoreState>;
  const seen: Record<string, number> = {};
  if (s.seen && typeof s.seen === "object")
    for (const [k, v] of Object.entries(s.seen))
      if (Number.isInteger(Number(k)) && Number.isFinite(v)) seen[k] = v;
  if (s.day !== day) return { ...fresh, seen };
  return {
    day,
    played: Array.isArray(s.played)
      ? s.played.filter((v): v is number => Number.isInteger(v))
      : [],
    scores:
      s.scores && typeof s.scores === "object"
        ? (s.scores as Record<string, number>)
        : {},
    seen,
  };
}

/**
 * The next More round to deal: the first in today's `order` this browser has
 * never started, or once it has started them all, the one it started longest
 * ago. Null once today's `cap` is reached.
 */
export function pickMore(
  order: number[],
  state: MoreState,
  cap = MORE_PER_DAY,
): number | null {
  if (state.played.length >= cap) return null;
  const open = order.filter((i) => !state.played.includes(i));
  if (!open.length) return null;
  const fresh = open.find((i) => !(String(i) in state.seen));
  if (fresh !== undefined) return fresh;
  return open.reduce((a, b) =>
    (state.seen[String(b)] ?? 0) < (state.seen[String(a)] ?? 0) ? b : a,
  );
}

/** `state` with round `i` started today. */
export function startMore(state: MoreState, i: number): MoreState {
  return { ...state, seen: { ...state.seen, [String(i)]: state.day } };
}

/**
 * The next More round: the first in `order` (a list of round indexes) this
 * browser hasn't played today, or null once the day's `cap` is reached or
 * none are left. The More pool is kept apart from the daily set, so a More
 * round can never spoil a future daily one.
 */
export function nextMore(
  order: number[],
  state: MoreState,
  cap: number,
): number | null {
  if (state.played.length >= cap) return null;
  return order.find((i) => !state.played.includes(i)) ?? null;
}

/**
 * The same shuffle of `count` round indexes for everyone on `day`, so More
 * rounds come in a different order each day.
 */
export function dayOrder(count: number, day: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  // mulberry32, seeded by the day
  let a = day >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * The text a daily result copies: "<Name> 12, November 28", the result's
 * lines (squares, numbers), then where to play. The squares are the grid
 * people expect from daily puzzles; the page itself never shows emoji.
 */
export function shareText(
  name: string,
  list: number,
  date: Date,
  lines: string[],
  url: string,
): string {
  return [`${name} ${list}, ${shortDate(date)}`, ...lines, url].join("\n");
}

/**
 * The way back to Things to try from a result. Each puzzle's title panel,
 * with its back key, goes away once the answer is up, so without this a
 * finished round could only be left with the browser's Back.
 */
export const backKey = (cls = "dl-key"): string =>
  `<a class="${cls}" href="/hobbies/"><span aria-hidden="true">←</span> Things to try</a>`;

/** Share on a phone, where most plays are; copy everywhere else. */
export const sharesNatively = (): boolean =>
  typeof navigator.share === "function" &&
  window.matchMedia("(pointer: coarse)").matches;
