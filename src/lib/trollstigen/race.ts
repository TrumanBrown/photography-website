/**
 * Racing a drive somebody already did: how one is written down, how it's
 * packed into a link, and where that car is at any moment. A link carries the
 * whole drive after its #, which a browser never sends to a server, so nothing
 * is stored anywhere. No DOM.
 */
import { FINISH, START, roadPoint } from "./road";
import type { V3 } from "./terrain";

/** My own drive, as a link's code, for anyone who comes without one. */
export const MINE: string | null = null;

/** Seconds between two places. */
const EVERY = 2;
/** Nobody gets up in less than a minute, and past 20 the link gets too long to send. */
const [LEAST, MOST] = [60, 1200];

/** A drive: where it was every two seconds, metres up the road and right of its middle. */
export interface Run {
  time: number;
  s: number[];
  /** Null while it was off the road. */
  d: (number | null)[];
}

export const newRun = (): Run => ({ time: 0, s: [START], d: [0.9] });

/** Call it every frame. */
export function record(
  run: Run,
  g: { time: number; s: number; d: number; on: boolean; done: boolean },
): void {
  run.time = g.time;
  if (g.time > MOST) return;
  while (g.time >= run.s.length * EVERY) {
    run.s.push(g.s);
    run.d.push(g.on ? g.d : null);
  }
}

/* ------------------------------------------------------------- the link */

const LETTERS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const two = (n: number) => LETTERS[n >> 6] + LETTERS[n & 63];
/** Half metres on from the last place: 0 is 7 m back, and JUMP says the place itself comes next. */
const [BACK, JUMP] = [14, 127];
/** Quarter metres across the road: 0 is 3.75 m left, and OFF is over the edge. */
const [LEFT, OFF] = [15, 31];

/** Two letters for each place, about 300 for a drive of five minutes. Null if it's too long to send. */
export function pack(run: Run): string | null {
  if (run.time < LEAST || run.time > MOST) return null;
  const t = Math.round(run.time * 10);
  let out = `1${LETTERS[t >> 12]}${two(t & 4095)}`;
  let at = run.s[0];
  for (let i = 1; i < run.s.length; i++) {
    const d = run.d[i];
    const across =
      d === null
        ? OFF
        : Math.max(0, Math.min(OFF - 1, Math.round(d * 4) + LEFT));
    // From where the reader has it, so the rounding never adds up.
    const on = Math.round((run.s[i] - at) * 2) + BACK;
    if (on >= 0 && on < JUMP) {
      at += (on - BACK) / 2;
      out += two((on << 5) | across);
    } else {
      const to = Math.round(run.s[i] / 2);
      at = to * 2;
      out += two((JUMP << 5) | across) + two(to);
    }
  }
  return out;
}

/** The drive in a link, or null if it isn't one. */
export function unpack(code: string): Run | null {
  if (!/^1[\w-]{3,4096}$/.test(code)) return null;
  const n = [...code.slice(1)].map((c) => LETTERS.indexOf(c));
  const time = ((n[0] << 12) | (n[1] << 6) | n[2]) / 10;
  if (time < LEAST || time > MOST || n.length % 2 === 0) return null;
  const run: Run = { ...newRun(), time };
  let at = START;
  for (let i = 3; i < n.length; i += 2) {
    const v = (n[i] << 6) | n[i + 1];
    const on = v >> 5;
    if (on < JUMP) at += (on - BACK) / 2;
    else {
      i += 2;
      if (i >= n.length) return null;
      at = ((n[i] << 6) | n[i + 1]) * 2;
    }
    if (at < START - 10 || at > FINISH + 10) return null;
    run.s.push(at);
    run.d.push((v & 31) === OFF ? null : ((v & 31) - LEFT) / 4);
  }
  // As many places as its time needs, and the last within reach of the top.
  const places = Math.floor(time / EVERY) + 1;
  if (Math.abs(run.s.length - places) > 1 || at < FINISH - 60 * EVERY)
    return null;
  return run;
}

/** The code after a page's #, if it carries a drive. */
export const codeIn = (hash: string): string | null =>
  /^#race=([\w-]+)$/.exec(hash)?.[1] ?? null;
export const linkFor = (page: string, code: string | null): string =>
  code ? `${page}#race=${code}` : page;

/* ------------------------------------------------------------ the other car */

/** Further than this between two places, it was put back or fell to a lower bend. */
const LEAP = 60;

/** Where it was `t` seconds in, or null while it was off the road. */
export function whereAt(
  run: Run,
  t: number,
): { s: number; d: number; v: number } | null {
  const last = run.s.length - 1;
  const top = { s: FINISH, d: run.d[last] ?? 0.9 };
  const place = (i: number) =>
    i > last ? top : { s: run.s[Math.max(0, i)], d: run.d[Math.max(0, i)] };
  if (t >= run.time) return { ...top, v: 0 };
  const i = Math.min(last, Math.max(0, Math.floor(t / EVERY)));
  // The last stretch, up to the line, is shorter than the rest.
  const long = i === last ? Math.max(0.05, run.time - last * EVERY) : EVERY;
  const k = Math.min(1, (t - i * EVERY) / long);
  const [a, b] = [place(i), place(i + 1)];
  if (a.d === null || b.d === null || Math.abs(b.s - a.s) > LEAP) return null;
  const e = k * k * (3 - 2 * k);
  const d = a.d + (b.d - a.d) * e;
  const v = (b.s - a.s) / long;
  if (i === last) return { s: a.s + (b.s - a.s) * k, d, v };
  // A smooth curve through the places, that never runs back between two of them.
  const slope = (x: number) => {
    const [p, q] = [place(x - 1), place(x + 1)];
    const m = Math.min(place(x).s - p.s, q.s - place(x).s);
    const mean = (q.s - p.s) / 2;
    return m <= 0 || Math.abs(q.s - p.s) > LEAP * 2 ? 0 : Math.min(mean, 3 * m);
  };
  const [m0, m1] = [slope(i), slope(i + 1)];
  const [k2, k3] = [k * k, k * k * k];
  const s =
    (2 * k3 - 3 * k2 + 1) * a.s +
    (k3 - 2 * k2 + k) * m0 +
    (3 * k2 - 2 * k3) * b.s +
    (k3 - k2) * m1;
  return { s, d, v };
}

/** That car in the world: its middle, and which way it faces. */
export function carAt(run: Run, t: number): { p: V3; f: V3 } | null {
  const w = whereAt(run, t);
  if (!w) return null;
  const soon = whereAt(run, t + 0.4);
  // How it's angled across the road, from where it's about to be.
  const lean =
    soon && w.v > 2
      ? Math.max(
          -0.3,
          Math.min(0.3, (soon.d - w.d) / Math.max(1, soon.s - w.s)),
        )
      : 0;
  const a = roadPoint(w.s + 1.27, w.d + lean * 1.27);
  const b = roadPoint(w.s - 1.27, w.d - lean * 1.27);
  const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
  return {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.5],
    f: [(a[0] - b[0]) / l, (a[1] - b[1]) / l, (a[2] - b[2]) / l],
  };
}

/** When it first got `s` metres up the road. */
export function whenAt(run: Run, s: number): number {
  const last = run.s.length - 1;
  for (let i = 1; i <= last; i++) {
    if (run.s[i] < s) continue;
    const from = run.s[i - 1];
    const k = run.s[i] > from ? Math.max(0, (s - from) / (run.s[i] - from)) : 0;
    return (i - 1 + k) * EVERY;
  }
  const k = (s - run.s[last]) / Math.max(1, FINISH - run.s[last]);
  return last * EVERY + Math.max(0, Math.min(1, k)) * (run.time - last * EVERY);
}

/** "8 seconds", "1 second", "1:20" from a minute up. */
export function apart(seconds: number): string {
  const s = Math.round(Math.abs(seconds));
  if (s >= 60)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return `${s} second${s === 1 ? "" : "s"}`;
}
