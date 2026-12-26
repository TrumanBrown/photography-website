/**
 * The Trollstigen drive: the car anywhere on the mountain, the trucks coming
 * down the road, going over the edge, and getting to the top. No DOM and no
 * drawing, so it's tested on its own (drive.test.ts).
 */
import { commas } from "../plain-format";
import {
  fold,
  knock,
  nearest,
  out,
  setCar,
  step,
  type Car,
  type Input,
} from "./car";
import {
  FINISH,
  N,
  SPOTS,
  START,
  STEP,
  curveAt,
  edgeLeft,
  headingAt,
  heightAt,
  paceAt,
  roadPoint,
  type Spot,
} from "./road";
import road from "./road.json";
import type { Terrain, V3 } from "./terrain";

export type { Input } from "./car";

/** Something standing on the mountain: a tree gives when you hit it, a boulder doesn't. */
export interface Thing {
  x: number;
  y: number;
  z: number;
  r: number;
  tall: number;
  gives: boolean;
}

export interface Truck {
  /** About where you'll meet it. */
  spot: Spot;
  s: number;
  d: number;
  v: number;
  state: "waiting" | "coming" | "backing" | "past" | "gone";
  kind: number;
  /** Seconds it has been stopped behind you. */
  held: number;
  honked: boolean;
  aside: number;
}
const BENDS = road.bends.map((b) => b.i * STEP);
/** Half a truck's length and width. */
export const TRUCK = { long: 4.2, wide: 1.2 };
/** Trucks keep to their own right, which is your left. */
const LANE = -1.25;

/** One truck for each fifth of the climb, around a wide spot in it. */
export function planTrucks(random: () => number, count = 5): Truck[] {
  const from = START + 240;
  const span = (FINISH - 260 - from) / count;
  const list: Truck[] = [];
  for (let i = 0; i < count; i++) {
    const lo = from + span * i;
    const all = SPOTS.filter(
      (p) =>
        p.at >= lo &&
        p.at < lo + span &&
        (!list.length || p.at - list[list.length - 1].spot.at > 260),
    );
    if (!all.length) continue;
    const spot = all[Math.floor(random() * all.length)];
    list.push({
      spot,
      s: 0,
      d: LANE,
      v: 0,
      state: "waiting",
      kind: Math.floor(random() * 3),
      held: 0,
      honked: false,
      aside: 0,
    });
  }
  return list;
}

export interface Drive {
  car: Car;
  /** The furthest up the road it has been, and where it is on it now. */
  s: number;
  d: number;
  on: boolean;
  /** Where to put it back: the last place it was properly on the road. */
  last: { s: number; d: number };
  time: number;
  going: boolean;
  trucks: Truck[];
  passed: number;
  /** Going over the edge: how high it was, and how low it got. */
  fall: { from: number; low: number; still: number; told: boolean } | null;
  falls: number;
  /** The biggest drop, metres. */
  drop: number;
  air: number;
  /** Seconds since it last went through a tree, counting down. */
  brushed: number;
  bend: number;
  done: boolean;
}
export type Happened =
  | { type: "truck" }
  | { type: "horn"; near: number }
  | { type: "passed" }
  | { type: "bend"; index: number }
  | { type: "over" }
  | { type: "landed"; drop: number; flipped: boolean }
  | { type: "hit"; hard: number }
  | { type: "tree" }
  | { type: "done" };

export function startDrive(ground: Terrain, random: () => number): Drive {
  const [x, y] = roadPoint(START, 0.9);
  return {
    car: setCar(ground, x, y, headingAt(START)),
    s: START,
    d: 0.9,
    on: true,
    last: { s: START, d: 0.9 },
    time: 0,
    going: false,
    trucks: planTrucks(random),
    passed: 0,
    fall: null,
    falls: 0,
    drop: 0,
    air: 0,
    brushed: 0,
    bend: 0,
    done: false,
  };
}

/** Sets the car back on the road where it left it. */
export function putBack(g: Drive, ground: Terrain): void {
  if (g.fall && g.fall.from - g.fall.low > 4) {
    g.drop = Math.max(g.drop, g.fall.from - g.fall.low);
    if (!g.fall.told) g.falls++;
  }
  g.fall = null;
  let s = Math.max(START, g.last.s - 5);
  // Not on top of a truck.
  for (const t of g.trucks)
    if (
      (t.state === "coming" || t.state === "backing") &&
      Math.abs(t.s - s) < 16
    )
      s = Math.max(START, t.s - 18);
  const [x, y] = roadPoint(s, 1);
  g.car = setCar(ground, x, y, headingAt(s), g.car);
  g.s = s;
  g.d = 1;
  g.on = true;
}

/** A truck in the world: its middle, which way it faces, and how steeply. */
export function truckPose(t: Pick<Truck, "s" | "d">): { p: V3; f: V3 } {
  const a = roadPoint(t.s - 2.7, t.d);
  const b = roadPoint(t.s + 2.7, t.d);
  const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) || 1;
  return {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    f: [(a[0] - b[0]) / l, (a[1] - b[1]) / l, (a[2] - b[2]) / l],
  };
}

const SMALL = 1 / 240;
/** Moves everything on by `dt` seconds. `see` is how far the fog lets you see, so trucks come out of it. */
export function tick(
  g: Drive,
  ground: Terrain,
  input: Input,
  dt: number,
  see = 150,
  near?: (x: number, y: number) => Thing[],
): Happened[] {
  const news: Happened[] = [];
  if (g.done) return news;
  if (input.gas || input.brake) g.going = true;
  if (g.going) g.time += dt;
  const c = g.car;
  let hard = 0;
  const live = g.trucks.filter(
    (t) => t.state !== "waiting" && t.state !== "gone",
  );
  const poses = live.map((t) => ({ t, ...truckPose(t) }));
  for (let left = dt; left > 1e-6; left -= SMALL) {
    step(c, ground, input, Math.min(left, SMALL));
    hard = Math.max(hard, c.hit);
    // The car as three balls against each truck as a box.
    for (const { t, p, f } of poses) {
      if (
        Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) > 8 ||
        Math.abs(c.p[2] - p[2] - 1.5) > 3
      )
        continue;
      const l = Math.hypot(f[0], f[1]);
      const [fx, fy] = [f[0] / l, f[1] / l];
      for (const y of [1.15, 0, -1.15]) {
        const at = out(c, [0, y, 0]);
        const [dx, dy] = [c.p[0] + at[0] - p[0], c.p[1] + at[1] - p[1]];
        const [a, b] = [dx * fx + dy * fy, dx * fy - dy * fx];
        const [ca, cb] = [
          Math.max(-TRUCK.long, Math.min(TRUCK.long, a)),
          Math.max(-TRUCK.wide, Math.min(TRUCK.wide, b)),
        ];
        let [na, nb] = [a - ca, b - cb];
        let d = Math.hypot(na, nb);
        if (d >= 0.84) continue;
        if (d < 1e-3) [na, nb, d] = [0, Math.sign(b) || 1, 1];
        const n: V3 = [(na * fx + nb * fy) / d, (na * fy - nb * fx) / d, 0];
        const speed = t.state === "backing" ? -t.v : t.v;
        const spot: V3 = [at[0] - n[0] * 0.84, at[1] - n[1] * 0.84, 0];
        const hit = knock(c, spot, n, [fx * speed, fy * speed, 0], 0.15, 0.3);
        fold(c, nearest(c, spot), n, hit);
        hard = Math.max(hard, hit);
        const push = (0.84 - Math.hypot(a - ca, b - cb)) * 0.3;
        c.p[0] += n[0] * push;
        c.p[1] += n[1] * push;
      }
    }
  }
  // Trees and boulders, once a frame.
  let brush = false;
  if (near && !g.on)
    for (const t of near(c.p[0], c.p[1])) {
      if (c.p[2] - 0.6 > t.z + t.tall || c.p[2] + 1 < t.z) continue;
      for (const y of [1.2, 0, -1.2]) {
        const at = out(c, [0, y, 0]);
        const [dx, dy] = [c.p[0] + at[0] - t.x, c.p[1] + at[1] - t.y];
        const d = Math.hypot(dx, dy) || 1;
        if (d > t.r + 0.8) continue;
        const n: V3 = [dx / d, dy / d, 0];
        if (t.gives) {
          // A birch bends and scrapes past, and takes some of its speed.
          const into = -(c.v[0] * n[0] + c.v[1] * n[1]);
          brush = brush || into > 0.5;
          if (into > 6 && !g.brushed) news.push({ type: "tree" });
          g.brushed = 0.5;
        } else {
          const spot: V3 = [at[0] - n[0] * 0.8, at[1] - n[1] * 0.8, -0.1];
          const hit = knock(c, spot, n, [0, 0, 0], 0.25, 0.5);
          fold(c, nearest(c, spot), n, hit);
          hard = Math.max(hard, hit);
          const push = (t.r + 0.8 - d) * 0.5;
          c.p[0] += n[0] * push;
          c.p[1] += n[1] * push;
        }
      }
    }
  if (brush) for (let i = 0; i < 3; i++) c.v[i] *= 1 - dt * 0.9;
  g.brushed = Math.max(0, g.brushed - dt);
  if (hard > 1.6) news.push({ type: "hit", hard });

  /* Where it is. */
  const at = ground.onRoad(c.p[0], c.p[1]);
  const flat = at && at.s > 0 && at.s < (N - 1) * STEP ? at : null;
  g.on = Boolean(
    flat &&
    Math.abs(flat.d) < 3.6 &&
    Math.abs(c.p[2] - 0.5 - heightAt(flat.s)) < 1.3,
  );
  if (flat && g.on) {
    g.s = flat.s;
    g.d = flat.d;
    if (c.u[2] > 0.8 && Math.abs(flat.d) < 2.9)
      g.last = { s: flat.s, d: flat.d };
  }
  g.air = c.wheels.some((w) => w.on) ? 0 : g.air + dt;
  const speed = Math.hypot(...c.v);
  const low = c.p[2] - 0.5;
  if (!g.fall && !g.on)
    g.fall = { from: heightAt(g.last.s), low, still: 0, told: false };
  if (g.fall) {
    const was = g.fall.from - g.fall.low;
    g.fall.low = Math.min(g.fall.low, low);
    if (was <= 4 && g.fall.from - g.fall.low > 4) news.push({ type: "over" });
    g.fall.still = speed < 0.9 && g.air === 0 ? g.fall.still + dt : 0;
    // On its roof no wheel touches, so stillness is only about speed.
    if (c.u[2] < 0.35) g.fall.still = speed < 0.9 ? g.fall.still + dt : 0;
    const drop = g.fall.from - g.fall.low;
    if (!g.fall.told && g.fall.still > 0.7 && (drop > 4 || c.u[2] < 0.35)) {
      g.fall.told = true;
      if (drop > 4) g.falls++;
      g.drop = Math.max(g.drop, drop > 4 ? drop : 0);
      news.push({ type: "landed", drop, flipped: c.u[2] < 0.35 });
    }
    if (g.on && c.u[2] > 0.8 && c.wheels.every((w) => w.on)) {
      // Back on the road under its own power, or on a lower stretch of it.
      if (drop > 4 && !g.fall.told) {
        g.falls++;
        g.drop = Math.max(g.drop, drop);
        news.push({ type: "landed", drop, flipped: false });
      }
      g.fall = null;
    }
  }

  /* The trucks. */
  for (const t of g.trucks) {
    if (t.state === "waiting") {
      if (g.on && g.s > t.spot.from - 75) {
        t.s = Math.min(
          (N - 4) * STEP,
          Math.max(g.s + Math.max(120, see * 1.25), t.spot.to + 60),
        );
        t.v = 9;
        t.state = "coming";
        news.push({ type: "truck" });
      }
      continue;
    }
    if (t.state === "gone") continue;
    const cs = flat?.s ?? -999;
    const near =
      flat &&
      Math.abs(flat.d) < 5 &&
      Math.abs(c.p[2] - 0.5 - heightAt(flat.s)) < 2;
    const gap = t.s - cs - TRUCK.long - 2;
    const wantD = Math.max(edgeLeft(t.s) + 0.1, LANE) - t.aside;
    t.d += (wantD - t.d) * Math.min(1, dt * (Math.abs(t.v) > 0.3 ? 1.6 : 0.5));
    const blocked =
      near &&
      gap > -TRUCK.long * 2 &&
      gap < 30 &&
      flat.d - t.d < TRUCK.wide + 0.95;
    if (t.state === "backing") {
      // It has given up and goes back to where there's room.
      t.v += (3 - t.v) * Math.min(1, dt);
      t.s += t.v * dt;
      if (t.s >= t.held) {
        t.state = "coming";
        t.held = 0;
        t.aside = 1.6;
        t.v = 0;
      }
      continue;
    }
    let want = paceAt(t.s - 8);
    if (blocked)
      want = Math.min(want, Math.sqrt(2 * 4.5 * Math.max(0, gap - 1.6)));
    else if (near && gap < 16 && gap > -TRUCK.long * 2)
      want = Math.min(want, 5);
    t.v += Math.max(-7 * dt, Math.min(2.6 * dt, want - t.v));
    t.v = Math.max(0, t.v);
    t.s -= t.v * dt;
    if (blocked && gap < 9 && t.v < 1) {
      if (!t.honked) {
        t.honked = true;
        news.push({ type: "horn", near: gap });
      }
      t.held += dt;
      if (t.held > 5) t.aside = 0.5;
      if (t.held > 13) {
        const room = Array.from({ length: 60 }, (_, k) => t.s + 6 + k * 4).find(
          (s) => s < (N - 4) * STEP && edgeLeft(s) < -3,
        );
        t.state = "backing";
        t.held = room ?? t.s + 30;
        t.v = 0;
      }
    }
    if (t.state === "coming" && near && t.s < cs - 5.5) {
      t.state = "past";
      t.aside = 0;
      g.passed++;
      news.push({ type: "passed" });
    }
    if (t.s < Math.max(20, g.s - 190) || t.s < 12) t.state = "gone";
  }

  let b = -1;
  for (const k of BENDS) if (g.on && g.s > k) b++;
  if (b !== g.bend - 1 && g.on) {
    g.bend = b + 1;
    if (b >= 0) news.push({ type: "bend", index: b });
  }
  if (g.on && g.s >= FINISH) {
    g.done = true;
    news.push({ type: "done" });
  }
  return news;
}

/** Text for a share: what happened, in one or two lines. */
export function shareText(
  g: Pick<Drive, "time" | "passed" | "falls" | "drop">,
  clock: string,
  url: string,
): string {
  const trucks = `${g.passed} truck${g.passed === 1 ? "" : "s"}`;
  const over = g.falls
    ? ` Went over the edge ${g.falls === 1 ? "once" : `${g.falls} times`}, ${commas(Math.round(g.drop * 3.281))} ft at the worst.`
    : " Never went over the edge.";
  return `Drove up Trollstigen in ${clock} and met ${trucks}.${over}\n${url}`;
}

/** Someone who can drive, for tests and screenshots: keeps to a line across the road at a safe speed. */
export function pilot(g: Drive, ground: Terrain, line = 1.15, top = 16): Input {
  const c = g.car;
  const at = ground.onRoad(c.p[0], c.p[1]);
  if (!at) return { gas: 0, brake: 1, steer: 0, hand: false };
  const v = Math.max(3, c.speed);
  const ahead = 3 + v * 0.55;
  const [x, y] = roadPoint(at.s + ahead, line);
  const [dx, dy] = [x - c.p[0], y - c.p[1]];
  const right = dx * c.r[0] + dy * c.r[1];
  const front = dx * c.f[0] + dy * c.f[1];
  const wheel = Math.atan((2.53 * 2 * right) / (right * right + front * front));
  const most = Math.min(
    0.56,
    Math.atan((2.53 * 10.5) / Math.max(4, c.speed ** 2)),
  );
  let bend = 0;
  for (let a = 0; a < 40; a += 2)
    bend = Math.max(bend, Math.abs(curveAt(at.s + a)) * (1 - a / 90));
  let want = Math.min(top, Math.sqrt(4.4 / Math.max(0.004, bend)));
  for (const t of g.trucks)
    if (t.state === "coming" && t.s > at.s && t.s - at.s < 24)
      want = Math.min(want, 4);
  return {
    gas: c.speed < want ? 1 : 0,
    brake: c.speed > want + 1.5 ? 0.8 : 0,
    steer: wheel / most,
    hand: false,
  };
}
