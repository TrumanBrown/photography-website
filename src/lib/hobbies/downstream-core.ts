/**
 * Downstream's pure parts: the rounds' shape, which one is today's, where the
 * drop is a given distance down its river, the clues, scoring and the share
 * text. downstream.ts plays them on the page; downstream.test.ts checks them
 * and the built data (scripts/build-downstream.mjs).
 *
 * Data and scoring stay metric inside, as the sources are (NHDPlus lengths
 * in km). Everything a player reads is in miles and feet: the clue lengths
 * and the verdict bands are round numbers of miles, and the score is worked
 * out from the same whole miles the verdict prints, so the two agree.
 */
import { dailyRound, dayOf } from "./puzzle-daily";
import { count, kmToMiles, miles, milesToKm } from "../units";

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
  /** 3DEP at the drop, to the nearest 10 ft (to the foot under 50 ft). */
  heightFt: number;
  end: {
    /** "sea" reaches salt water; "sink" ends in a lake with no outlet. */
    kind: "sea" | "sink";
    sea: string;
    at: string;
    lon: number;
    lat: number;
    /** A sink's lake, by index into the lakes (today's, then More's). */
    lake?: number;
  };
  totalKm: number;
  waters: Water[];
  firstStream: Water;
  lastClue: { kind: "river"; name: string } | { kind: "length" };
  /** How far down the route the first and second clues draw, in miles. */
  clueMi: [number, number];
  /** A fact checked by hand against `factUrl`; most rounds have none. */
  fact?: string;
  factUrl?: string;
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

/** A round as it ships: the path packed, with the km at a few anchors. */
export type PackedRound = Omit<Round, "path"> & {
  /** The vertices, packed at 1e-4 degrees (packCoords in the builder). */
  p: string;
  /** [vertex, km, vertex, km, ...]: the km at the drop, the changes of water and the end. */
  a: number[];
};
export type PackedLake = Omit<Lake, "r"> & { r: string[] };

export interface Data {
  epoch: string;
  rounds: Round[];
  lakes: Lake[];
}

/** More drops: a pool the daily rotation never uses, and the lakes it adds. */
export interface MoreData {
  rounds: Round[];
  lakes: Lake[];
}

/** Whole numbers back from a packed string (the builder's packInts). */
export function unpackInts(s: string): number[] {
  const out: number[] = [];
  let v = 0;
  let shift = 0;
  for (let i = 0; i < s.length; i++) {
    const b = s.charCodeAt(i) - 63;
    v |= (b & 0x1f) << shift;
    shift += 5;
    if (b < 0x20) {
      out.push(v & 1 ? ~(v >>> 1) : v >>> 1);
      v = 0;
      shift = 0;
    }
  }
  return out;
}

/** Packed [lon, lat] deltas back to flat degrees. */
export function unpackCoords(s: string, scale: number): number[] {
  const d = unpackInts(s);
  const out: number[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < d.length; i += 2) {
    x += d[i];
    y += d[i + 1];
    out.push(x / scale, y / scale);
  }
  return out;
}

/**
 * A round's path from its packed form: the vertices, with the km at each
 * spread between its anchors by distance.
 */
export function unpackRound(r: PackedRound | Round): Round {
  if ("path" in r && Array.isArray(r.path)) return r as Round;
  const { p, a, ...rest } = r as PackedRound;
  const xy = unpackCoords(p, 1e4);
  const n = xy.length / 2;
  const along = new Float64Array(n);
  for (let i = 1; i < n; i++)
    along[i] =
      along[i - 1] +
      km(
        { lon: xy[(i - 1) * 2], lat: xy[(i - 1) * 2 + 1] },
        { lon: xy[i * 2], lat: xy[i * 2 + 1] },
      );
  const path = new Array<number>(n * 3);
  for (let j = 0; j + 2 < a.length; j += 2) {
    const [v0, k0, v1, k1] = [a[j], a[j + 1], a[j + 2], a[j + 3]];
    const span = along[v1] - along[v0];
    for (let i = v0; i <= v1; i++) {
      const t = span > 0 ? (along[i] - along[v0]) / span : 0;
      path[i * 3] = xy[i * 2];
      path[i * 3 + 1] = xy[i * 2 + 1];
      path[i * 3 + 2] = k0 + (k1 - k0) * t;
    }
  }
  return { ...rest, path } as Round;
}

export function unpackLake(l: PackedLake | Lake): Lake {
  return {
    ...l,
    r: l.r.map((ring) =>
      typeof ring === "string" ? unpackCoords(ring, 1e3) : ring,
    ),
  };
}

/** A set as the page uses it, from the JSON the builder writes. */
export function unpackSet<T extends { rounds: unknown[]; lakes: unknown[] }>(
  raw: T,
): T & { rounds: Round[]; lakes: Lake[] } {
  return {
    ...raw,
    rounds: (raw.rounds as (PackedRound | Round)[]).map(unpackRound),
    lakes: (raw.lakes as (PackedLake | Lake)[]).map(unpackLake),
  };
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

/** "214 mi", "3.4 mi": a distance down the river, read in miles. */
export const miText = (k: number): string => miles(k);

/** "100 mi": a clue's round number of miles. */
const clueText = (mi: number): string => `${count(mi)} mi`;

/** How far the first and second clues draw, in km: exactly their miles. */
export const clueKm = (r: Round): [number, number] => [
  milesToKm(r.clueMi[0]),
  milesToKm(r.clueMi[1]),
];

/** The three clues, each narrower than the last. */
export function cluesFor(r: Round): Clue[] {
  const [a, b] = r.clueMi;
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
          name: miText(r.totalKm),
          sub: `all the way to the end`,
          km: 0,
        };
  return [
    {
      key: "First stream",
      label: "First stream",
      name: r.firstStream.name,
      sub: `${clueText(a)} drawn`,
      km: milesToKm(a),
    },
    {
      key: `First ${clueText(b)}`,
      label: `First ${clueText(b)}`,
      name: "On the map",
      sub: "from the drop",
      km: milesToKm(b),
    },
    last,
  ];
}

/* ------------------------------------------------------------ scoring */

/** 4 spot on to 0 a world away, the same bands as the share squares. */
export type Tier = 0 | 1 | 2 | 3 | 4;

/** The verdict bands, in whole miles from the mouth. */
export const BANDS_MI = [20, 75, 250, 1000] as const;
/** Past the first band the score halves about every 87 miles. */
const FALL_MI = 125;

export function tierOf(errMi: number): Tier {
  const [a, b, c, d] = BANDS_MI;
  return errMi <= a ? 4 : errMi <= b ? 3 : errMi <= c ? 2 : errMi <= d ? 1 : 0;
}

/** The share of the clue cap a guess `errMi` miles from the mouth keeps. */
export function accuracy(errMi: number): number {
  return errMi <= BANDS_MI[0] ? 1 : Math.exp(-(errMi - BANDS_MI[0]) / FALL_MI);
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

/** Km from a pin to where the drop ends: the mouth, or a sink's lake. */
export function errorKm(r: Round, lakes: Lake[], pin: LonLat): number {
  const end = { lon: r.end.lon, lat: r.end.lat };
  let err = km(pin, end);
  if (r.end.kind === "sink" && r.end.lake != null && lakes[r.end.lake])
    err = Math.min(err, kmToLake(lakes[r.end.lake], pin));
  return err;
}

/** The same, in the whole miles the verdict prints and the score uses. */
export const errorMiles = (r: Round, lakes: Lake[], pin: LonLat): number =>
  Math.round(kmToMiles(errorKm(r, lakes, pin)));

export interface Result {
  tier: Tier;
  acc: number;
  /** Whole miles off, or null for "It never gets there". */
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
  const err = errorMiles(r, lakes, guess.pin);
  const tier = tierOf(err);
  const acc = accuracy(err);
  return {
    tier,
    acc,
    err,
    verdict: sink && tier < 3 ? "It never gets there" : VERDICTS[tier],
    off: err === 0 ? `In ${theSea(r.end.sea)}` : `${count(err)} mi off`,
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
    `${guess} \u00b7 ${read}/${CLUES} clues \u00b7 ${count(res.score)}`,
  ];
}

/* ------------------------------------------------------------ saving */

/** A round's progress: the clues read, the guess, and whether it's done. */
export interface Progress {
  read: number;
  pin: [number, number] | null;
  never: boolean;
  done: boolean;
}

export interface Saved extends Progress {
  day: number;
}

/** A round's progress from storage, or null if it's malformed. */
export function readProgress(raw: unknown): Progress | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const read = Number(s.read);
  if (!Number.isInteger(read) || read < 0 || read > CLUES) return null;
  const pin =
    Array.isArray(s.pin) &&
    s.pin.length === 2 &&
    s.pin.every((v) => typeof v === "number" && Number.isFinite(v))
      ? (s.pin as [number, number])
      : null;
  return {
    read,
    pin,
    never: s.never === true,
    done: s.done === true && (pin != null || s.never === true),
  };
}

/** Today's saved progress, or null if it's another day's or malformed. */
export function readSaved(raw: unknown, day: number): Saved | null {
  if (!raw || typeof raw !== "object") return null;
  if ((raw as Record<string, unknown>).day !== day) return null;
  const p = readProgress(raw);
  return p ? { day, ...p } : null;
}

/**
 * The More drop in progress, kept beside the shared More state: which pool
 * round it is and how far it got. Null when there's none or it's malformed.
 */
export function readCurrent(
  raw: unknown,
  poolSize: number,
): ({ i: number } & Progress) | null {
  if (!raw || typeof raw !== "object") return null;
  const c = (raw as Record<string, unknown>).current;
  if (!c || typeof c !== "object") return null;
  const i = Number((c as Record<string, unknown>).i);
  if (!Number.isInteger(i) || i < 0 || i >= poolSize) return null;
  const p = readProgress(c);
  return p ? { i, ...p } : null;
}
