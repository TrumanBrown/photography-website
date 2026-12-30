/**
 * Today's puzzles as one set. Each result ends with the next one to play, and
 * once they're all done, with one result to share. Things to try shows
 * the same count (src/pages/hobbies/index.astro).
 *
 * It reads the notes each puzzle leaves in this browser when its daily round
 * is over (rememberToday in puzzle-daily.ts), so More rounds don't count and
 * nothing is sent anywhere.
 */
import { commas } from "../plain-format";
import { siteConfig } from "../../../site.config";
import {
  dayNumber,
  dayOf,
  daysInARow,
  isYesterday,
  playDate,
  readStore,
  readToday,
  RUN_KEY,
  runLine,
  sharesNatively,
  shortDate,
  TODAY_KEY,
} from "./puzzle-daily";

export interface SetPuzzle {
  slug: string;
  name: string;
  /** The most its daily round can score. */
  best: number;
  /** Its first day, when it joined after the others: it's in no set before. */
  since?: string;
}

/** In the order they're on Things to try, which is the order they're offered. */
export const SET: readonly SetPuzzle[] = [
  { slug: "narrow-nature", name: "Narrow nature", best: 6000 },
  { slug: "out-of-place", name: "Out of place", best: 5000 },
  { slug: "how-high", name: "How high", best: 5000 },
  { slug: "downstream", name: "Downstream", best: 5000 },
  {
    slug: "good-neighbors",
    name: "Good neighbors",
    best: 5000,
    since: "2026-12-29",
  },
  {
    slug: "state-lines",
    name: "State lines",
    best: 6000,
    since: "2026-12-29",
  },
  {
    slug: "top-ten",
    name: "Top ten",
    best: 5000,
    since: "2026-12-29",
  },
  {
    slug: "getting-warmer",
    name: "Getting warmer",
    best: 5000,
    since: "2026-12-29",
  },
  {
    slug: "on-the-spot",
    name: "On the spot",
    best: 5000,
    since: "2026-12-29",
  },
];

/** The puzzles there were on `day`. */
export const setOn = (day: number): readonly SetPuzzle[] =>
  SET.filter(({ since }) => !since || dayOf(since) <= day);

/** The day being played's: today's, or yesterday's on `?yesterday`. */
const current = (): readonly SetPuzzle[] => setOn(dayNumber());

/** How many that is in words: "six". */
export const inWords = (n: number): string =>
  [
    "none",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
  ][n] ?? String(n);

export type Results = Record<string, number | string>;

/** A puzzle is played once it has a score. "2 of 5 hands played" isn't one. */
const scoreOf = (results: Results, slug: string): number | null => {
  const result = results[slug];
  return typeof result === "number" ? result : null;
};

export const playedOf = (results: Results, set = SET): number =>
  set.filter(({ slug }) => scoreOf(results, slug) !== null).length;

export const totalOf = (results: Results, set = SET): number =>
  set.reduce((sum, { slug }) => sum + (scoreOf(results, slug) ?? 0), 0);

export const bestOf = (set = SET): number =>
  set.reduce((sum, { best }) => sum + best, 0);

export const BEST = bestOf();

/**
 * The one to play after `slug`: the first after it that isn't finished, going
 * round to the start. Null once they all are.
 */
export function nextAfter(
  slug: string,
  results: Results,
  set = SET,
): SetPuzzle | null {
  const at = set.findIndex((puzzle) => puzzle.slug === slug);
  for (let i = 1; i <= set.length; i++) {
    const puzzle = set[(at + i) % set.length];
    if (puzzle.slug !== slug && scoreOf(results, puzzle.slug) === null)
      return puzzle;
  }
  return null;
}

/** Green, yellow, orange, red, as each puzzle's own share squares go. */
function squareOf(share: number): string {
  if (share >= 0.8) return "\u{1F7E9}";
  if (share >= 0.6) return "\u{1F7E8}";
  return share >= 0.35 ? "\u{1F7E7}" : "\u{1F7E5}";
}

const count = commas;

/** All of them as text to paste: a square each, their scores, the total, where to play. */
export function setText(results: Results, date: Date, set = SET): string {
  const many = inWords(set.length);
  return [
    `${isYesterday() ? many[0].toUpperCase() + many.slice(1) : `Today's ${many}`} puzzles, ${shortDate(date)}`,
    set
      .map(({ slug, best }) => squareOf((scoreOf(results, slug) ?? 0) / best))
      .join(""),
    ...set.map(
      ({ slug, name }) => `${name} ${count(scoreOf(results, slug) ?? 0)}`,
    ),
    `Total ${count(totalOf(results, set))} / ${count(bestOf(set))}`,
    `${siteConfig.domain}/hobbies`,
  ].join("\n");
}

export const todaysResults = (): Results =>
  readToday(readStore(TODAY_KEY), dayNumber());

/** How long this browser has kept it up, "" for a day on its own. */
const run = (): string =>
  isYesterday() ? "" : runLine(daysInARow(readStore(RUN_KEY), dayNumber()));

/** A puzzle's page, on the same day as this one. */
const pageOf = (slug: string, yesterday = isYesterday()): string =>
  `/hobbies/${slug}/${yesterday ? "?yesterday" : ""}`;

/** The first of yesterday's this browser hasn't finished, if any. */
function missed(): SetPuzzle | undefined {
  const day = dayNumber() - 1;
  const results = readToday(readStore(TODAY_KEY, true), day);
  return setOn(day).find(({ slug }) => scoreOf(results, slug) === null);
}

const shareLabel = () =>
  `${sharesNatively() ? "Share" : "Copy"} all ${inWords(current().length)}`;

/** Share them all on a phone, copy them anywhere else, and say so on the key. */
export async function shareSet(key: HTMLElement): Promise<void> {
  const text = setText(todaysResults(), playDate(), current());
  if (sharesNatively()) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if ((error as DOMException)?.name === "AbortError") return;
    }
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    copied = false;
  }
  key.textContent = copied ? "Copied" : "Couldn't copy";
  window.setTimeout(() => {
    key.textContent = shareLabel();
  }, 1800);
}

/* ------------------------------------------------------- on Things to try */

/**
 * The Daily puzzles heading and what's under it: how many of today's are
 * played and the next one, or all the scores with one result to share.
 */
export function fillSet(root: HTMLElement): void {
  const line = root.querySelector<HTMLElement>("[data-set-count]");
  const done = root.querySelector<HTMLElement>("[data-set-done]");
  const share = root.querySelector<HTMLButtonElement>("[data-set-copy]");
  if (!line || !done || !share) return;
  const fresh = line.textContent ?? "";
  const paint = () => {
    const results = todaysResults();
    const played = playedOf(results);
    const next = SET.find(({ slug }) => scoreOf(results, slug) === null);
    line.textContent = [
      played ? `${played} of ${SET.length} played today` : fresh,
      run(),
    ]
      .filter(Boolean)
      .join(" · ");
    // The way on: the next of today's, or before the first and after the last
    // of them, yesterday's.
    const old = played && next ? undefined : missed();
    if (old || (played && next)) {
      const link = document.createElement("a");
      link.href = old ? pageOf(old.slug, true) : pageOf(next!.slug);
      link.className = "draw";
      link.textContent = old
        ? `Yesterday's ${inWords(setOn(dayNumber() - 1).length)}`
        : `Next: ${next!.name}`;
      line.append(" · ", link);
    }
    done.hidden = Boolean(next);
    if (next) return;
    for (const { slug } of SET) {
      const score = done.querySelector(`[data-set-score="${slug}"]`);
      if (score) score.textContent = count(scoreOf(results, slug) ?? 0);
    }
    const total = done.querySelector("[data-set-total]");
    if (total) total.textContent = count(totalOf(results));
    share.textContent = shareLabel();
  };
  paint();
  share.addEventListener("click", () => void shareSet(share));
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) paint();
  });
}

/* ------------------------------------------------ on a puzzle's own result */

/** Fetch the next puzzle's page while the result is being read. */
function fetchAhead(href: string): void {
  if (document.head.querySelector(`link[rel="prefetch"][href="${href}"]`))
    return;
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.append(link);
}

/**
 * The main key of a daily result: "Next: How high", or once they're all done,
 * the one that shares them. `cls` is the page's own key class.
 */
export function setKey(slug: string, cls = "dl-key dl-key-amber"): string {
  const next = nextAfter(slug, todaysResults(), current());
  const own = `class="${cls}" data-set="${slug}"`;
  if (!next)
    return `<button type="button" ${own} data-set-share>${shareLabel()}</button>`;
  const href = pageOf(next.slug);
  fetchAhead(href);
  return `<a ${own} href="${href}">Next: ${next.name}</a>`;
}

const lineOf = (): string => {
  const results = todaysResults();
  const set = current();
  const played = playedOf(results, set);
  const pips = set
    .map(
      ({ slug }) =>
        `<i${scoreOf(results, slug) === null ? "" : ' class="is-on"'}></i>`,
    )
    .join("");
  const many = inWords(set.length);
  const words =
    played === set.length
      ? `All ${many} played, ${count(totalOf(results, set))} of ${count(bestOf(set))}`
      : `${played} of ${isYesterday() ? "yesterday" : "today"}'s ${many} played`;
  const days = run();
  return `<span class="dl-set-pips" aria-hidden="true">${pips}</span>${words}${days ? `<span class="dl-set-run"> · ${days}</span>` : ""}`;
};

/** How far through today's puzzles this browser is, for the line by the keys. */
export const setLine = (): string =>
  `<span class="dl-set-line" data-set-line>${lineOf()}</span>`;

/**
 * Makes the keys above work, and brings them up to date when the page comes
 * back from the browser's memory with another puzzle played since. Once per
 * page.
 */
export function initSet(root: HTMLElement): void {
  // The tabs are in the page's HTML, which doesn't know about ?yesterday.
  const [daily, other] = root.querySelectorAll<HTMLElement>(".dl-tab");
  if (isYesterday() && daily && other) {
    daily.textContent = "Yesterday";
    other.textContent = "Today";
  }
  root.addEventListener("click", (event) => {
    const key = (event.target as Element).closest<HTMLElement>(
      "[data-set-share]",
    );
    if (key) void shareSet(key);
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    for (const key of root.querySelectorAll<HTMLElement>("[data-set]"))
      key.outerHTML = setKey(key.dataset.set!, key.className);
    for (const line of root.querySelectorAll<HTMLElement>("[data-set-line]"))
      line.innerHTML = lineOf();
  });
}
