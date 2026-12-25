/**
 * The rules of the fishing on the fishing page, with nothing drawn: which
 * fish comes, how long it takes to make up its mind, whether a press was in
 * time, how it fights, and what's been caught on this device.
 */

export const CAUGHT_KEY = "fishing-caught";

/** How often each one bites beside the rest. Left out, it's 1. */
const OFTEN: Record<string, number> = {
  "lake-sturgeon": 0.14,
  "white-sturgeon": 0.14,
  muskellunge: 0.45,
  "flathead-catfish": 0.4,
  "bull-trout": 0.45,
  burbot: 0.45,
  "chinook-salmon": 0.5,
  steelhead: 0.5,
  lingcod: 0.55,
  "lake-trout": 0.7,
  sauger: 0.7,
};
const DEEP = new Set([
  "lake-sturgeon",
  "white-sturgeon",
  "lake-trout",
  "burbot",
  "lingcod",
  "chinook-salmon",
  "flathead-catfish",
  "muskellunge",
  "walleye",
  "sauger",
]);
const SHALLOW = new Set([
  "bluegill",
  "black-crappie",
  "rock-bass",
  "yellow-perch",
  "largemouth-bass",
  "brook-trout",
]);

/**
 * How likely each of a water's fish is to come, for a cast `far` out (0 to
 * 1): the ones that live deep are out where it's deep. One you haven't had
 * yet is a little keener, and the one you just had is slow to come back.
 */
export function odds(
  species: readonly string[],
  far: number,
  caught: ReadonlySet<string>,
  last: string | null,
): [id: string, weight: number][] {
  return species.map((id, i) => {
    let w = OFTEN[id] ?? 1;
    // The list starts with what the water's known for.
    if (i === 0) w *= 1.35;
    if (DEEP.has(id)) w *= 0.55 + far;
    if (SHALLOW.has(id)) w *= 1.4 - far * 0.8;
    if (!caught.has(id)) w *= 1.4;
    if (id === last && species.length > 1) w *= 0.25;
    return [id, w];
  });
}

export function pickFish(
  table: readonly [string, number][],
  rand: () => number = Math.random,
): string {
  const all = table.reduce((s, [, w]) => s + w, 0);
  let at = rand() * all;
  for (const [id, w] of table) {
    at -= w;
    if (at <= 0) return id;
  }
  return table[table.length - 1][0];
}

/** A muskie looks at a lure more often than it takes one. */
export const TURNS_AWAY = 0.62;
export const turnsAway = (
  id: string,
  rand: () => number = Math.random,
): boolean => id === "muskellunge" && rand() < TURNS_AWAY;

export interface Visit {
  /** Seconds after the lure settles before it shows up. */
  wait: number;
  /** Seconds it takes to swim up behind the lure. */
  come: number;
  /** Seconds it follows before it makes up its mind. */
  follow: number;
  /** Seconds the rod tip stays down, which is how long you have. */
  window: number;
}

/** The first cast doesn't keep anyone waiting, and its bite is a long one. */
export function planVisit(
  id: string,
  first: boolean,
  calm: boolean,
  rand: () => number = Math.random,
): Visit {
  const muskie = id === "muskellunge";
  return {
    wait: first ? 0.5 : 0.7 + rand() * 1.9,
    come: 0.95 + rand() * 0.35,
    follow: muskie ? 1.5 + rand() * 0.7 : 0.55 + rand() * 1.1,
    window: calm ? 3 : first ? 1.6 : 1,
  };
}

export type Press = "early" | "on" | "late";

/** A press `t` seconds after the bite began; below 0 it hadn't begun. */
export function judge(t: number, window: number): Press {
  if (t < 0) return "early";
  // A frame or two of grace, so a press on the last one counts.
  return t <= window + 0.05 ? "on" : "late";
}

/** About how long each one is, inches: only how big it's drawn. */
const LONG: Record<string, number> = {
  bluegill: 7,
  "rock-bass": 8,
  "yellow-perch": 9,
  "black-crappie": 10,
  "brook-trout": 11,
  "white-bass": 13,
  "mountain-whitefish": 13,
  "cutthroat-trout": 14,
  kokanee: 14,
  "smallmouth-bass": 15,
  sauger: 15,
  "largemouth-bass": 16,
  "rainbow-trout": 16,
  "brown-trout": 16,
  "northern-pikeminnow": 16,
  walleye: 20,
  "pink-salmon": 21,
  "bull-trout": 22,
  "channel-catfish": 22,
  burbot: 22,
  "sockeye-salmon": 24,
  "lake-trout": 26,
  "coho-salmon": 27,
  "northern-pike": 28,
  steelhead: 28,
  "chum-salmon": 29,
  lingcod: 31,
  "flathead-catfish": 33,
  "chinook-salmon": 35,
  muskellunge: 42,
  "lake-sturgeon": 56,
  "white-sturgeon": 74,
};
export const inches = (id: string): number => LONG[id] ?? 16;
/** Scene px along a fish. Squeezed, or a sunfish beside a sturgeon would be a dot. */
export const lengthOf = (id: string, scale = 1): number =>
  Math.round(8.6 * Math.sqrt(inches(id)) * scale);

/** Seconds it takes to bring one in: a big one takes longer. */
export const fightTime = (id: string): number =>
  1.35 + Math.min(1.35, inches(id) * 0.024);

/**
 * Where a hooked fish is `k` (0 to 1) of the way through the fight: how far
 * in it's come, how far it's pulled down, and how hard it's pulling. It
 * runs back out twice, a big one further.
 */
export function fightAt(
  k: number,
  big: number,
): { along: number; down: number; pull: number } {
  const t = Math.min(1, Math.max(0, k));
  const ease = t * t * (3 - 2 * t);
  const still = Math.sin(Math.PI * t);
  const run = Math.sin(t * Math.PI * 4.4 - 0.4) + 0.389;
  return {
    along: ease - run * still * (0.05 + big * 0.06),
    down: still * (0.25 + 0.2 * Math.sin(t * Math.PI * 5)),
    pull: 0.55 + 0.4 * Math.max(0, run * 0.8) * still + 0.1 * still,
  };
}

/* ------------------------------------------------------ what you've had */

export function readCaught(known: readonly string[]): Set<string> {
  try {
    const got: unknown = JSON.parse(
      globalThis.localStorage?.getItem(CAUGHT_KEY) ?? "[]",
    );
    return new Set(
      Array.isArray(got) ? known.filter((id) => got.includes(id)) : [],
    );
  } catch {
    return new Set();
  }
}
export function keepCaught(caught: ReadonlySet<string>): void {
  try {
    globalThis.localStorage?.setItem(CAUGHT_KEY, JSON.stringify([...caught]));
  } catch {
    /* private mode: they last as long as the page does */
  }
}
