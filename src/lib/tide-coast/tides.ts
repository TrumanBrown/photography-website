/**
 * Tide heights worked out on the visitor's own device, from NOAA's harmonic
 * constituents (scripts/build-tide-coast.mjs bakes them in), so nothing is
 * asked of anyone when somebody picks a spot.
 *
 * A tide is a sum of 37 cosines, one for each pull of the moon and sun. Each
 * has a speed that's the same everywhere, and a height and a lag measured at
 * the station. The moon's orbit tilts over 18.6 years, which stretches and
 * shifts most of them a little: that's `node`, from Schureman's Manual of
 * Harmonic Analysis and Prediction of Tides (1958), NOAA's own reference.
 *
 * Small places have no constituents of their own. NOAA gives them as so many
 * minutes and feet different from a bigger station's highs and lows.
 *
 * tides.test.ts holds this to NOAA's published predictions.
 */
const RAD = Math.PI / 180;

/** What each constituent turns with: [hour angle of the mean moon, s, h, p, 90°s] and the sun's perigee. */
type Turn = [
  t: number,
  s: number,
  h: number,
  p: number,
  q: number,
  sun?: number,
];
type Node =
  | "one"
  | "mm"
  | "mf"
  | "o1"
  | "k1"
  | "j1"
  | "oo1"
  | "m1"
  | "m2"
  | "l2"
  | "k2"
  | "m3";
/** In NOAA's own order, so a station's numbers need no names. */
export const CONSTITUENTS: [
  name: string,
  turn: Turn,
  nodes: [Node, times: number][],
][] = [
  ["M2", [2, 0, 0, 0, 0], [["m2", 1]]],
  ["S2", [2, 2, -2, 0, 0], []],
  ["N2", [2, -1, 0, 1, 0], [["m2", 1]]],
  ["K1", [1, 1, 0, 0, -1], [["k1", 1]]],
  ["M4", [4, 0, 0, 0, 0], [["m2", 2]]],
  ["O1", [1, -1, 0, 0, 1], [["o1", 1]]],
  ["M6", [6, 0, 0, 0, 0], [["m2", 3]]],
  [
    "MK3",
    [3, 1, 0, 0, -1],
    [
      ["m2", 1],
      ["k1", 1],
    ],
  ],
  ["S4", [4, 4, -4, 0, 0], []],
  ["MN4", [4, -1, 0, 1, 0], [["m2", 2]]],
  ["NU2", [2, -1, 2, -1, 0], [["m2", 1]]],
  ["S6", [6, 6, -6, 0, 0], []],
  ["MU2", [2, -2, 2, 0, 0], [["m2", 1]]],
  ["2N2", [2, -2, 0, 2, 0], [["m2", 1]]],
  ["OO1", [1, 3, 0, 0, -1], [["oo1", 1]]],
  ["LAM2", [2, 1, -2, 1, 2], [["m2", 1]]],
  ["S1", [1, 1, -1, 0, 0], []],
  ["M1", [1, 0, 0, 1, -1], [["m1", 1]]],
  ["J1", [1, 2, 0, -1, -1], [["j1", 1]]],
  ["MM", [0, 1, 0, -1, 0], [["mm", 1]]],
  ["SSA", [0, 0, 2, 0, 0], []],
  ["SA", [0, 0, 1, 0, 0], []],
  ["MSF", [0, 2, -2, 0, 0], [["m2", -1]]],
  ["MF", [0, 2, 0, 0, 0], [["mf", 1]]],
  ["RHO", [1, -2, 2, -1, 1], [["o1", 1]]],
  ["Q1", [1, -2, 0, 1, 1], [["o1", 1]]],
  ["T2", [2, 2, -3, 0, 0, 1], []],
  ["R2", [2, 2, -1, 0, 2, -1], []],
  ["2Q1", [1, -3, 0, 2, 1], [["o1", 1]]],
  ["P1", [1, 1, -2, 0, 1], []],
  ["2SM2", [2, 4, -4, 0, 0], [["m2", -1]]],
  ["M3", [3, 0, 0, 0, 0], [["m3", 1]]],
  ["L2", [2, 1, 0, -1, 2], [["l2", 1]]],
  [
    "2MK3",
    [3, -1, 0, 0, 1],
    [
      ["m2", 2],
      ["k1", -1],
    ],
  ],
  ["K2", [2, 2, 0, 0, 0], [["k2", 1]]],
  ["M8", [8, 0, 0, 0, 0], [["m2", 4]]],
  ["MS4", [4, 2, -2, 0, 0], [["m2", 1]]],
];

const HOUR = 3600000;
const J2000 = Date.UTC(2000, 0, 1, 12);

/** Where the moon and sun are, degrees, and how the moon's tilt bends each constituent. */
function sky(ms: number) {
  const T = (ms - J2000) / (36525 * 24 * HOUR);
  const s = 218.3164591 + 481267.88134236 * T - 0.0013268 * T * T;
  const h = 280.46645 + 36000.76983 * T + 0.0003032 * T * T;
  const p = 83.353243 + 4069.0137111 * T - 0.0103238 * T * T;
  const N = (125.044555 - 1934.1361849 * T + 0.0020762 * T * T) * RAD;
  const sun = 282.9372 + 1.7195 * T;
  const w = 23.4392911 * RAD;
  const i = 5.145 * RAD;
  const I = Math.acos(
    Math.cos(i) * Math.cos(w) - Math.sin(i) * Math.sin(w) * Math.cos(N),
  );
  // Half the node's angle runs through every quadrant, so keep the arctangent in step with it.
  const half = Math.atan2(Math.sin(N), 1 + Math.cos(N));
  const e1 =
    Math.atan(
      (Math.cos((w - i) / 2) / Math.cos((w + i) / 2)) * Math.tan(half),
    ) - half;
  const e2 =
    Math.atan(
      (Math.sin((w - i) / 2) / Math.sin((w + i) / 2)) * Math.tan(half),
    ) - half;
  const xi = -(e1 + e2);
  const nu = e1 - e2;
  const s2I = Math.sin(2 * I);
  const sI2 = Math.sin(I) ** 2;
  const nu1 = Math.atan((s2I * Math.sin(nu)) / (s2I * Math.cos(nu) + 0.3347));
  const nu2 = Math.atan(
    (sI2 * Math.sin(2 * nu)) / (sI2 * Math.cos(2 * nu) + 0.0727),
  );
  const c = Math.cos(I / 2);
  const t2 = Math.tan(I / 2) ** 2;
  const P = p * RAD - xi;
  const o1 = (Math.sin(I) * c * c) / 0.38;
  const m2 = c ** 4 / 0.9154;
  const R = Math.atan2(Math.sin(2 * P), 1 / (6 * t2) - Math.cos(2 * P));
  const Q = Math.atan2(
    (5 * Math.cos(I) - 1) * Math.sin(P),
    (7 * Math.cos(I) + 1) * Math.cos(P),
  );
  const node: Record<Node, [f: number, u: number]> = {
    one: [1, 0],
    mm: [(2 / 3 - sI2) / 0.5021, 0],
    mf: [sI2 / 0.1578, -2 * xi],
    o1: [o1, 2 * xi - nu],
    k1: [
      Math.sqrt(0.8965 * s2I * s2I + 0.6001 * s2I * Math.cos(nu) + 0.1006),
      -nu1,
    ],
    j1: [s2I / 0.7214, -nu],
    oo1: [(Math.sin(I) * Math.sin(I / 2) ** 2) / 0.0164, -2 * xi - nu],
    m1: [
      o1 *
        Math.sqrt(
          0.25 +
            (1.5 * Math.cos(I) * Math.cos(2 * P)) / (c * c) +
            (2.25 * Math.cos(I) ** 2) / c ** 4,
        ),
      -nu - (P - Q),
    ],
    m2: [m2, 2 * xi - 2 * nu],
    l2: [
      m2 * Math.sqrt(1 - 12 * t2 * Math.cos(2 * P) + 36 * t2 * t2),
      2 * xi - 2 * nu - R,
    ],
    k2: [
      Math.sqrt(19.0444 * sI2 * sI2 + 2.7702 * sI2 * Math.cos(2 * nu) + 0.0981),
      -nu2,
    ],
    m3: [c ** 6 / 0.8758, 3 * xi - 3 * nu],
  };
  return { s, h, p, sun, node };
}

/** A station with constituents of its own: feet above mean lower low water. */
export interface Reference {
  id: string;
  name: string;
  /** Mean sea level above mean lower low water, feet. */
  z0: number;
  /** Feet and degrees behind Greenwich, in CONSTITUENTS' order. */
  amp: number[];
  lag: number[];
}
/** A place NOAA gives as different from a reference station. */
export interface Station {
  id: string;
  name: string;
  at: [lat: number, lng: number];
  /** Which reference station, by index. */
  ref: number;
  /** Minutes later at high and low, and feet higher, or times as high. */
  off?: { hi: number; lo: number; up: number; down: number; times: boolean };
}

/**
 * Feet above mean lower low water at each of `count` moments from `from`,
 * `every` milliseconds apart. The moon's place is worked out afresh each day,
 * and the cosines carry on from there.
 */
export function heights(
  r: Reference,
  from: number,
  every: number,
  count: number,
): Float64Array {
  const out = new Float64Array(count).fill(r.z0);
  const perDay = Math.max(1, Math.round((24 * HOUR) / every));
  for (let a = 0; a < count; a += perDay) {
    const t0 = from + a * every;
    const now = sky(t0);
    const next = sky(t0 + HOUR);
    // NOAA holds the tilt still for a calendar year, at the middle of it.
    const tilt = sky(Date.UTC(new Date(t0).getUTCFullYear(), 6, 2, 12)).node;
    const turn = (k: typeof now, ms: number) =>
      ((ms / HOUR) % 24) * 15 + 180 + k.h - k.s;
    const n = Math.min(perDay, count - a);
    CONSTITUENTS.forEach(([, v, nodes], c) => {
      if (!r.amp[c]) return;
      let f = 1;
      let u = 0;
      for (const [k, times] of nodes) {
        f *= tilt[k][0] ** Math.abs(times);
        u += tilt[k][1] * times;
      }
      const angle = (k: typeof now, tau: number) =>
        v[0] * tau +
        v[1] * k.s +
        v[2] * k.h +
        v[3] * k.p +
        v[4] * 90 +
        (v[5] ?? 0) * k.sun;
      const a0 = turn(now, t0);
      const start = angle(now, a0);
      const speed =
        angle(next, a0 + 15 + (next.h - now.h) - (next.s - now.s)) - start;
      const w = (speed * RAD * every) / HOUR;
      const p0 = (start - r.lag[c]) * RAD + u;
      const h = r.amp[c] * f;
      for (let i = 0; i < n; i++) out[a + i] += h * Math.cos(p0 + w * i);
    });
  }
  return out;
}

export interface Turnover {
  /** When, and how high in feet above mean lower low water. */
  at: number;
  ft: number;
  high: boolean;
}
const STEP = 6 * 60000;

/** Every high and low between two moments. */
export function turnovers(
  stations: Reference[],
  s: Station,
  from: number,
  to: number,
): Turnover[] {
  const r = stations[s.ref];
  const pad = 5 * HOUR;
  const n = Math.ceil((to - from + 2 * pad) / STEP) + 1;
  const h = heights(r, from - pad, STEP, n);
  const out: Turnover[] = [];
  for (let i = 1; i < n - 1; i++) {
    const high = h[i] >= h[i - 1] && h[i] > h[i + 1];
    if (!high && !(h[i] <= h[i - 1] && h[i] < h[i + 1])) continue;
    // A parabola through the three finds the turn between samples.
    const bend = h[i - 1] - 2 * h[i] + h[i + 1];
    const d = bend ? (0.5 * (h[i - 1] - h[i + 1])) / bend : 0;
    let at = from - pad + (i + d) * STEP;
    let ft = h[i] - 0.25 * (h[i - 1] - h[i + 1]) * d;
    if (s.off) {
      at += (high ? s.off.hi : s.off.lo) * 60000;
      const by = high ? s.off.up : s.off.down;
      ft = s.off.times ? ft * by : ft + by;
    }
    out.push({ at, ft, high });
  }
  return out.filter((t) => t.at >= from && t.at <= to);
}

/** The curve between two moments, `count` points. A borrowed station's runs between its highs and lows. */
export function curve(
  stations: Reference[],
  s: Station,
  from: number,
  to: number,
  count: number,
): Float64Array {
  const every = (to - from) / (count - 1);
  if (!s.off) return heights(stations[s.ref], from, every, count);
  const turns = turnovers(stations, s, from - 16 * HOUR, to + 16 * HOUR);
  const out = new Float64Array(count);
  let k = 0;
  for (let i = 0; i < count; i++) {
    const t = from + i * every;
    while (k < turns.length - 2 && turns[k + 1].at < t) k++;
    const [a, b] = [turns[k], turns[k + 1]];
    out[i] =
      a.ft +
      ((b.ft - a.ft) * (1 - Math.cos((Math.PI * (t - a.at)) / (b.at - a.at)))) /
        2;
  }
  return out;
}

/** Sunrise and sunset around a moment's own noon, for telling a day low from a night one. */
export function sunTimes(
  ms: number,
  lat: number,
  lng: number,
): { rise: number; set: number } {
  const day = Math.round((ms - J2000) / (24 * HOUR) + lng / 360);
  const mean = day - lng / 360;
  const M = (357.5291 + 0.98560028 * mean) * RAD;
  const L =
    M +
    (1.9148 * Math.sin(M) +
      0.02 * Math.sin(2 * M) +
      0.0003 * Math.sin(3 * M) +
      282.9372) *
      RAD;
  const noon = mean + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const dec = Math.asin(Math.sin(L) * Math.sin(23.4393 * RAD));
  const w = Math.acos(
    Math.max(
      -1,
      Math.min(
        1,
        (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(dec)) /
          (Math.cos(lat * RAD) * Math.cos(dec)),
      ),
    ),
  );
  const at = (d: number) => J2000 + d * 24 * HOUR;
  return {
    rise: at(noon - w / (2 * Math.PI)),
    set: at(noon + w / (2 * Math.PI)),
  };
}
