/**
 * The road up Trollstigen as numbers: where it goes, how wide its shelf is,
 * where there's room to pull over, and how fast a truck takes its bends.
 * `s` is metres up it and `d` metres right of its middle. No DOM.
 */
import road from "./road.json";

export const STEP = road.step;
export const N = road.x.length;
/** Where a drive starts and ends, metres along the road. */
export const START = 880;
export const FINISH = 4940;
/** Half the paved road. */
export const HALF = 2.6;
const CAR = 0.85;

/** Which way the road points at each step, radians, unwound, and how it curves. */
const heading = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const a = Math.max(0, i - 1);
  const b = Math.min(N - 1, i + 1);
  const h = Math.atan2(road.y[b] - road.y[a], road.x[b] - road.x[a]);
  heading[i] = i
    ? heading[i - 1] +
      Math.atan2(Math.sin(h - heading[i - 1]), Math.cos(h - heading[i - 1]))
    : h;
}
const curve = new Float32Array(N);
for (let i = 0; i < N; i++) {
  const a = Math.max(0, i - 2);
  const b = Math.min(N - 1, i + 2);
  curve[i] = (heading[b] - heading[a]) / ((b - a) * STEP);
}

const read = (v: ArrayLike<number>, s: number): number => {
  const p = Math.max(0, Math.min(N - 1.001, s / STEP));
  const i = Math.floor(p);
  return v[i] + (v[i + 1] - v[i]) * (p - i);
};
export const headingAt = (s: number): number => read(heading, s);
/** Bend of the road, 1/m: + to the left. */
export const curveAt = (s: number): number => read(curve, s);
export const heightAt = (s: number): number => read(road.z, s);
/** A point on the road, `d` metres right of its middle. */
export function roadPoint(s: number, d = 0): [number, number, number] {
  const h = headingAt(s);
  return [
    read(road.x, s) + Math.sin(h) * d,
    read(road.y, s) - Math.cos(h) * d,
    heightAt(s),
  ];
}
/** How far right or left the car's middle can go here. */
export const edgeRight = (s: number): number =>
  Math.max(HALF, read(road.right, s) - 0.5) - CAR;
export const edgeLeft = (s: number): number =>
  -(Math.max(HALF, Math.min(read(road.left, s), 5) - 0.5) - CAR);

/* ------------------------------------------------------- the wide spots */

/** A place on the right with room to let a truck by. */
export interface Spot {
  from: number;
  to: number;
  /** The best of it. */
  at: number;
}
/** How far right the car has to be for a truck to fit past. */
export const CLEAR = 2.75;
export const SPOTS: Spot[] = (() => {
  const out: Spot[] = [];
  for (let s = START + 60; s < FINISH - 40; s += STEP) {
    if (edgeRight(s) < CLEAR + 0.35) continue;
    const l = out[out.length - 1];
    if (l && s - l.to <= STEP * 2 && s - l.from < 70) {
      l.to = s;
      if (edgeRight(s) > edgeRight(l.at)) l.at = s;
    } else out.push({ from: s, to: s, at: s });
  }
  return out.filter((p) => p.to - p.from >= 12);
})();

/* --------------------------------------------------------------- speed */

const TOP = 11;
/** The fastest a truck goes here. */
export function paceAt(s: number): number {
  let k = 0;
  for (let a = 0; a <= 26; a += 2)
    k = Math.max(k, Math.abs(curveAt(s + a)) * (1 - a / 60));
  return Math.min(TOP, Math.sqrt(5 / Math.max(0.004, k)));
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
