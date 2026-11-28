/**
 * Downstream's pure parts: the rounds' shape, which one is today's, where the
 * drop is a given distance down its river, the clues, scoring and the share
 * text. downstream.ts plays them on the page; downstream.test.ts checks them
 * and the built data (scripts/build-downstream.mjs).
 */
import { dailyRound, dayOf } from "./puzzle-daily";

export interface Water {
  name: string;
  /** Km down the route where the drop first reaches it. */
  km: number;
}

export interface Round {
  id: string;
  place: string;
  region: string;
  drop: [number, number];
  heightM: number;
  end: {
    /** "sea" reaches salt water; "sink" ends in a lake with no outlet. */
    kind: "sea" | "sink";
    sea: string;
    at: string;
    lon: number;
    lat: number;
    /** A sink's lake, by index into `lakes`. */
    lake?: number;
  };
  totalKm: number;
  waters: Water[];
  firstStream: Water;
  lastClue: { kind: "river"; name: string } | { kind: "length" };
  /** How far down the route the first and second clues draw. */
  clueKm: [number, number];
  fact: string;
  factUrl: string;
  /** Why the answer stands where a player could argue it (Tioga, Chicago). */
  note?: string;
  /** Flat [lon, lat, km, lon, lat, km, ...], from the drop to the end. */
  path: number[];
  /** Where each water starts, by vertex index into `path`. */
  runs: [number, string | null][];
}

export interface Lake {
  n: string | null;
  b: [number, number, number, number];
  /** Rings as flat [lon, lat, ...]. */
  r: number[][];
}

export interface Data {
  epoch: string;
  rounds: Round[];
  lakes: Lake[];
}

export interface LonLat {
  lon: number;
  lat: number;
}

/** The most a round can score with 0, 1, 2 or 3 clues read. */
export const CAPS = [5000, 4000, 3000, 2000] as const;
export const CLUES = 3;

/** Today's list number and round. */
export function todays(
  data: Data,
  day: number,
): { list: number; index: number } {
  return dailyRound(day, dayOf(data.epoch), data.rounds.length);
}

/* ------------------------------------------------------------ the path */

const R = 6371.0088;
const rad = Math.PI / 180;

/** Great-circle distance in km. */
export function km(a: LonLat, b: LonLat): number {
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const vertices = (r: Round): number => r.path.length / 3;

/** The point `k` km down the route, and the vertex before it. */
export function pointAt(r: Round, k: number): LonLat & { i: number } {
  const p = r.path;
  const n = vertices(r);
  if (k <= 0) return { lon: p[0], lat: p[1], i: 0 };
  if (k >= p[(n - 1) * 3 + 2])
    return { lon: p[(n - 1) * 3], lat: p[(n - 1) * 3 + 1], i: n - 1 };
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p[mid * 3 + 2] <= k) lo = mid;
    else hi = mid;
  }
  const a = lo * 3;
  const b = hi * 3;
  const t = (k - p[a + 2]) / (p[b + 2] - p[a + 2] || 1);
  return {
    lon: p[a] + (p[b] - p[a]) * t,
    lat: p[a + 1] + (p[b + 1] - p[a + 1]) * t,
    i: lo,
  };
}

/** The water the drop is in `k` km down, or null on its way to the first. */
export function waterAt(r: Round, k: number): string | null {
  const i = pointAt(r, Math.max(0.01, k)).i + 1;
  let name: string | null = null;
  for (const [start, nm] of r.runs) {
    if (start > i) break;
    name = nm;
  }
  return name;
}

/* ------------------------------------------------------------ the clues */

export interface Clue {
  /** On the key before it's read. */
  key: string;
  /** Over the answer once read. */
  label: string;
  name: string;
  sub: string;
  /** Km of the route it draws, 0 for none. */
  km: number;
}

export const kmText = (k: number): string =>
  `${Math.round(k >= 1000 ? Math.round(k / 10) * 10 : k).toLocaleString("en-US")} km`;

/** The three clues, each narrower than the last. */
export function cluesFor(r: Round): Clue[] {
  const [a, b] = r.clueKm;
  const last: Clue =
    r.lastClue.kind === "river"
      ? {
          key: "Last river",
          label: "Last river",
          name: r.lastClue.name,
          sub: "the one it ends in",
          km: 0,
        }
      : {
          key: "How far",
          label: "How far it runs",
          name: kmText(r.totalKm),
          sub: `all the way to the end`,
          km: 0,
        };
  return [
    {
      key: "First stream",
      label: "First stream",
      name: r.firstStream.name,
      sub: `${kmText(a)} drawn`,
      km: a,
    },
    {
      key: `First ${kmText(b)}`,
      label: `First ${kmText(b)}`,
      name: "On the map",
      sub: "from the drop",
      km: b,
    },
    last,
  ];
}

/* ------------------------------------------------------------ scoring */

/** 4 spot on to 0 a world away, the same bands as the share squares. */
export type Tier = 0 | 1 | 2 | 3 | 4;

export function tierOf(err: number): Tier {
  return err <= 30 ? 4 : err <= 120 ? 3 : err <= 400 ? 2 : err <= 1500 ? 1 : 0;
}

/** The share of the clue cap a guess `err` km from the mouth keeps. */
export function accuracy(err: number): number {
  return err <= 30 ? 1 : Math.exp(-(err - 30) / 200);
}

/** "the Pacific Ocean", "Puget Sound": a sea's name inside a sentence. */
export const theSea = (name: string): string =>
  /^(Gulf|Strait)\b|\b(Ocean|Sea)$/.test(name) ? `the ${name}` : name;

export const VERDICTS = [
  "Wrong sea",
  "Wrong coast",
  "Wrong mouth",
  "Near enough",
  "Spot on",
] as const;

/** Whether a point is inside a lake's rings (even-odd). */
export function inLake(lake: Lake, p: LonLat): boolean {
  const [w, s, e, n] = lake.b;
  if (p.lon < w || p.lon > e || p.lat < s || p.lat > n) return false;
  let inside = false;
  for (const ring of lake.r) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const xi = ring[i];
      const yi = ring[i + 1];
      const xj = ring[j];
      const yj = ring[j + 1];
      if (
        yi > p.lat !== yj > p.lat &&
        p.lon < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi
      )
        inside = !inside;
    }
  }
  return inside;
}

/** Km from a lake's shore (0 inside it), to its nearest outline point. */
function kmToLake(lake: Lake, p: LonLat): number {
  if (inLake(lake, p)) return 0;
  let best = Infinity;
  for (const ring of lake.r)
    for (let i = 0; i < ring.length; i += 2)
      best = Math.min(best, km(p, { lon: ring[i], lat: ring[i + 1] }));
  return best;
}

/** How far a pin is from where the drop ends: the mouth, or a sink's lake. */
export function errorKm(r: Round, lakes: Lake[], pin: LonLat): number {
  const end = { lon: r.end.lon, lat: r.end.lat };
  let err = km(pin, end);
  if (r.end.kind === "sink" && r.end.lake != null && lakes[r.end.lake])
    err = Math.min(err, kmToLake(lakes[r.end.lake], pin));
  return Math.round(err);
}

export interface Result {
  tier: Tier;
  acc: number;
  /** Km off, or null for "It never gets there". */
  err: number | null;
  verdict: string;
  /** The line under the verdict. */
  off: string;
  cap: number;
  score: number;
}

/** The score for a guess: a pin, or `never` for "It never gets there". */
export function scoreGuess(
  r: Round,
  lakes: Lake[],
  guess: { pin: LonLat | null; never: boolean },
  read: number,
): Result {
  const sink = r.end.kind === "sink";
  const cap = CAPS[Math.max(0, Math.min(CLUES, read))];
  if (guess.never || !guess.pin) {
    const tier: Tier = sink ? 4 : 0;
    const acc = sink ? 1 : 0;
    return {
      tier,
      acc,
      err: null,
      verdict: sink ? "Spot on" : "It gets there",
      off: sink
        ? "It never reaches the sea"
        : `It reaches ${theSea(r.end.sea)}`,
      cap,
      score: Math.round((cap * acc) / 10) * 10,
    };
  }
  const err = errorKm(r, lakes, guess.pin);
  const tier = tierOf(err);
  const acc = accuracy(err);
  return {
    tier,
    acc,
    err,
    verdict: sink && tier < 3 ? "It never gets there" : VERDICTS[tier],
    off:
      err === 0
        ? `In ${theSea(r.end.sea)}`
        : `${err.toLocaleString("en-US")} km off`,
    cap,
    score: Math.round((cap * acc) / 10) * 10,
  };
}

/* ------------------------------------------------------------ sharing */

/** The squares for clues read, the result's tier and the line under them. */
export function shareLines(
  res: Result,
  read: number,
  never: boolean,
): string[] {
  const squares = [
    "\u{1F7E5}",
    "\u{1F7E7}",
    "\u{1F7E8}",
    "\u{1F7E9}",
    "\u{1F3AF}",
  ];
  let clues = "";
  for (let i = 0; i < CLUES; i++) clues += i < read ? "\u{1F4A7}" : "\u2B1C";
  const guess = never ? "Said it never gets there" : res.off;
  return [
    `${clues} ${squares[res.tier]}`,
    `${guess} \u00b7 ${read}/${CLUES} clues \u00b7 ${res.score.toLocaleString("en-US")}`,
  ];
}

/* ------------------------------------------------------------ saving */

export interface Saved {
  day: number;
  read: number;
  pin: [number, number] | null;
  never: boolean;
  done: boolean;
}

/** Today's saved progress, or null if it's another day's or malformed. */
export function readSaved(raw: unknown, day: number): Saved | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  if (s.day !== day) return null;
  const read = Number(s.read);
  if (!Number.isInteger(read) || read < 0 || read > CLUES) return null;
  const pin =
    Array.isArray(s.pin) &&
    s.pin.length === 2 &&
    s.pin.every((v) => typeof v === "number" && Number.isFinite(v))
      ? (s.pin as [number, number])
      : null;
  return {
    day,
    read,
    pin,
    never: s.never === true,
    done: s.done === true && (pin != null || s.never === true),
  };
}
