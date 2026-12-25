/**
 * The car as a real solid: four sprung wheels that grip, slide and leave the
 * ground, and a body that hits things and rolls. Nothing keeps it on the road.
 *
 * Its own axes are x right, y forward, z up, from its centre of mass, about
 * half a metre off the ground. Everything is per kilogram, so a force is an
 * acceleration. `step` wants small steps (1/240 s).
 */
import type { Surface, Terrain, V3 } from "./terrain";

export const WHEEL = 0.31;
const REST = 0.42;
/** Where each spring starts: front left, front right, back left, back right. */
export const HUBS: V3[] = [
  [-0.73, 1.26, 0.12],
  [0.73, 1.26, 0.12],
  [-0.73, -1.27, 0.12],
  [0.73, -1.27, 0.12],
];
/** The points that can hit something: bumpers, corners, doors, sills, roof and hood. */
export const HULL: V3[] = [
  [-0.72, 1.84, -0.18],
  [0, 1.96, -0.16],
  [0.72, 1.84, -0.18],
  [-0.66, 1.72, 0.3],
  [0, 1.86, 0.28],
  [0.66, 1.72, 0.3],
  [-0.76, -1.84, -0.14],
  [0, -1.96, -0.12],
  [0.76, -1.84, -0.14],
  [-0.68, -1.84, 0.42],
  [0, -1.92, 0.42],
  [0.68, -1.84, 0.42],
  [-0.86, 0.62, 0.02],
  [-0.86, -0.62, 0.02],
  [0.86, 0.62, 0.02],
  [0.86, -0.62, 0.02],
  [-0.84, 0, -0.24],
  [0.84, 0, -0.24],
  [0, 0.7, -0.27],
  [0, -0.7, -0.27],
  [-0.58, 0.2, 0.88],
  [0, 0.05, 0.95],
  [0.58, 0.2, 0.88],
  [-0.58, -1.3, 0.86],
  [0, -1.35, 0.93],
  [0.58, -1.3, 0.86],
  [0, 1.15, 0.44],
];
/** How hard it is to fold it, metres a second squared: about what a small car's nose gives at. */
const YIELD = 105;
/** Slower than this it only scuffs. */
const DENTS_AT = 2.5;
/** The most each point can fold: a lot at the ends, little at the sills and underneath. */
const GIVE = HULL.map(([, y, z]) =>
  z < -0.2
    ? 0.05
    : Math.abs(y) > 1.6
      ? y > 0
        ? 0.56
        : 0.4
      : z > 0.7
        ? 0.3
        : z > 0.4
          ? 0.26
          : 0.2,
);
const INERTIA: V3 = [1.3, 0.45, 1.5];
const SPRING = 24;
const DAMP = 2.6;
const G = 9.81;

const GRIP: Record<Surface, number> = {
  asphalt: 1.05,
  gravel: 0.78,
  grass: 0.62,
  heath: 0.66,
  forest: 0.6,
  scree: 0.6,
  rock: 0.8,
};
/** How much each surface holds a wheel back. */
const DRAG: Record<Surface, number> = {
  asphalt: 0.12,
  gravel: 0.45,
  grass: 0.9,
  heath: 1.1,
  forest: 1.3,
  scree: 1.3,
  rock: 0.6,
};

export interface Input {
  /** 0 to 1. */
  gas: number;
  /** 0 to 1: brakes, then backs up once it has stopped. */
  brake: number;
  /** -1 left to 1 right. */
  steer: number;
  hand: boolean;
}
export interface Wheel {
  /** How far the spring is out, metres, and whether the tyre touches. */
  out: number;
  on: boolean;
  /** How far past its grip it is: over 1 it slides. */
  slip: number;
  turned: number;
  surface: Surface;
}
/** One blow: where on the car (its own axes, before anything bent), and which way it went in. */
export interface Dent {
  at: V3;
  by: V3;
}
export interface Car {
  /** Where the points of its body are now, how far each has folded, and blows the drawing hasn't seen yet. */
  hull: V3[];
  folded: number[];
  dents: Dent[];
  /** How far each wheel is knocked out of line, radians. */
  bent: number[];
  p: V3;
  v: V3;
  /** Turning, radians a second, in the world's axes. */
  w: V3;
  /** Its axes in the world. */
  r: V3;
  f: V3;
  u: V3;
  steer: number;
  wheels: Wheel[];
  /** The hardest knock this step, metres a second. */
  hit: number;
  /** Forward speed, metres a second. */
  speed: number;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** A point of the car, from its centre, in the world's axes. */
export const out = (c: Car, h: V3): V3 => [
  c.r[0] * h[0] + c.f[0] * h[1] + c.u[0] * h[2],
  c.r[1] * h[0] + c.f[1] * h[1] + c.u[1] * h[2],
  c.r[2] * h[0] + c.f[2] * h[1] + c.u[2] * h[2],
];
/** What a twist does to it, in the world's axes. */
function spin(c: Car, t: V3): V3 {
  const a = dot(t, c.r) / INERTIA[0];
  const b = dot(t, c.f) / INERTIA[1];
  const d = dot(t, c.u) / INERTIA[2];
  return [
    c.r[0] * a + c.f[0] * b + c.u[0] * d,
    c.r[1] * a + c.f[1] * b + c.u[1] * d,
    c.r[2] * a + c.f[2] * b + c.u[2] * d,
  ];
}

/** A car standing on the ground, pointing `h` radians left of east: a new one, or `was` with its dents. */
export function setCar(
  ground: Terrain,
  x: number,
  y: number,
  h: number,
  was?: Car,
): Car {
  const n = ground.normal(x, y);
  const f = unit([
    Math.cos(h) * n[2],
    Math.sin(h) * n[2],
    -(n[0] * Math.cos(h) + n[1] * Math.sin(h)),
  ]);
  const r = unit(cross(f, n));
  const u = cross(r, f);
  const z = ground.height(x, y);
  return {
    hull: was ? was.hull : HULL.map((v) => [...v]),
    folded: was ? was.folded : HULL.map(() => 0),
    dents: was ? was.dents : [],
    // Straightened out, so it drives.
    bent: [0, 0, 0, 0],
    p: [x + u[0] * 0.5, y + u[1] * 0.5, z + 0.52],
    v: [0, 0, 0],
    w: [0, 0, 0],
    r,
    f,
    u,
    steer: 0,
    wheels: HUBS.map(() => ({
      out: 0.31,
      on: true,
      slip: 0,
      turned: 0,
      surface: "asphalt" as Surface,
    })),
    hit: 0,
    speed: 0,
  };
}

/** A knock at a point of the car (from its centre), along `n`: stops it going in and rubs along it. */
export function knock(
  c: Car,
  at: V3,
  n: V3,
  wall: V3,
  bounce: number,
  rub: number,
): number {
  const vc = cross(c.w, at);
  const v: V3 = [
    c.v[0] + vc[0] - wall[0],
    c.v[1] + vc[1] - wall[1],
    c.v[2] + vc[2] - wall[2],
  ];
  const vn = dot(v, n);
  if (vn >= 0) return 0;
  // The harder it hits, the more goes into folding it and the less into bouncing.
  bounce *= Math.max(0.12, 1 + vn / 8);
  const arm = cross(at, n);
  const j = (-(1 + bounce) * vn) / (1 + dot(n, cross(spin(c, arm), at)));
  const t: V3 = [v[0] - n[0] * vn, v[1] - n[1] * vn, v[2] - n[2] * vn];
  const vt = Math.hypot(t[0], t[1], t[2]);
  let push: V3 = [n[0] * j, n[1] * j, n[2] * j];
  if (vt > 1e-4) {
    const d: V3 = [t[0] / vt, t[1] / vt, t[2] / vt];
    const most = vt / (1 + dot(d, cross(spin(c, cross(at, d)), at)));
    const jt = Math.min(rub * j, most);
    push = [push[0] - d[0] * jt, push[1] - d[1] * jt, push[2] - d[2] * jt];
  }
  const turn = spin(c, cross(at, push));
  for (let i = 0; i < 3; i++) {
    c.v[i] += push[i];
    c.w[i] += turn[i];
  }
  return -vn;
}

/**
 * Folds the car where it was hit. The energy of the blow goes into the metal:
 * stopping from `speed` at YIELD takes this many metres, less the more it has
 * already folded there. What's next to it goes too, by how near it is.
 * `n` points into the car, in the world's axes.
 */
export function fold(c: Car, i: number, n: V3, speed: number): void {
  if (speed < DENTS_AT) return;
  const by: V3 = [dot(n, c.r), dot(n, c.f), dot(n, c.u)];
  const left = Math.max(0, 1 - c.folded[i] / GIVE[i]);
  const deep =
    Math.min(0.44, (speed * speed - DENTS_AT ** 2) / (2 * YIELD)) * left;
  if (deep < 0.004) return;
  const at = HULL[i];
  c.dents.push({ at: [...at], by: [by[0] * deep, by[1] * deep, by[2] * deep] });
  HULL.forEach((q, k) => {
    const d = Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]);
    // A harder blow takes more of the car with it.
    const wide = 0.9 + deep;
    if (d > wide) return;
    const w = (1 - (d / wide) ** 2) ** 2;
    const by1 = Math.min(deep * w, GIVE[k] - c.folded[k]);
    if (by1 <= 0) return;
    c.folded[k] += by1;
    for (let q1 = 0; q1 < 3; q1++) c.hull[k][q1] += by[q1] * by1;
  });
  HUBS.forEach((h, k) => {
    const d = Math.hypot(h[0] - at[0], h[1] - at[1], h[2] - 0.3 - at[2]);
    if (d < 0.9 && deep > 0.05)
      c.bent[k] = Math.max(
        -0.12,
        Math.min(
          0.12,
          c.bent[k] + (by[0] || h[0]) * deep * (1 - d / 0.9) * 0.9,
        ),
      );
  });
}
/** Which point of the body is nearest a place on it, from its centre in the world's axes. */
export function nearest(c: Car, at: V3): number {
  const l: V3 = [dot(at, c.r), dot(at, c.f), dot(at, c.u)];
  let best = 0;
  let least = Infinity;
  c.hull.forEach((h, i) => {
    const d = Math.hypot(h[0] - l[0], h[1] - l[1], h[2] - l[2]);
    if (d < least) [best, least] = [i, d];
  });
  return best;
}

const n0: V3 = [0, 0, 1];
export function step(c: Car, ground: Terrain, input: Input, dt: number): void {
  c.hit = 0;
  const speed = (c.speed = dot(c.v, c.f));
  // The faster it goes, the less the wheels turn, up to just past what the road can hold.
  const most = Math.min(
    0.56,
    Math.atan((2.53 * 10.5) / Math.max(4, speed * speed)),
  );
  c.steer +=
    (Math.max(-1, Math.min(1, input.steer)) * most - c.steer) *
    Math.min(1, dt * 9);

  const force: V3 = [0, 0, -G];
  const twist: V3 = [0, 0, 0];
  const add = (at: V3, x: V3) => {
    for (let i = 0; i < 3; i++) force[i] += x[i];
    const t = cross(at, x);
    for (let i = 0; i < 3; i++) twist[i] += t[i];
  };
  const back = input.brake > 0 && speed < 0.6;
  const gas = back
    ? -input.brake * Math.max(0, 1 + speed / 6) * 3.6
    : input.gas * Math.max(0, 1 - speed / 29) * 5.4;
  // Let go of everything on a hill and it holds itself.
  const held = !input.gas && !input.brake && Math.abs(speed) < 1.2;
  const brake = back ? 0 : held ? 9 : input.brake * 9 + (input.gas ? 0 : 0.7);

  HUBS.forEach((hub, k) => {
    const wheel = c.wheels[k];
    const front = k < 2;
    const at = out(c, hub);
    const foot: V3 = [
      c.p[0] + at[0] - c.u[0] * 0.55,
      c.p[1] + at[1] - c.u[1] * 0.55,
      0,
    ];
    foot[2] = ground.height(foot[0], foot[1]);
    ground.normal(foot[0], foot[1], n0);
    const lean = dot(c.u, n0);
    wheel.on = false;
    wheel.slip = 0;
    let far = REST + WHEEL;
    if (lean > 0.25)
      far =
        ((c.p[0] + at[0] - foot[0]) * n0[0] +
          (c.p[1] + at[1] - foot[1]) * n0[1] +
          (c.p[2] + at[2] - foot[2]) * n0[2]) /
        lean;
    const press = REST + WHEEL - far;
    wheel.out +=
      (Math.max(0.06, Math.min(REST, far - WHEEL)) - wheel.out) *
      Math.min(1, dt * 60);
    if (press <= 0 || press > 1.2) {
      wheel.turned += (speed / WHEEL) * dt;
      return;
    }
    wheel.on = true;
    const spinV = cross(c.w, at);
    const rise =
      (c.v[0] + spinV[0]) * c.u[0] +
      (c.v[1] + spinV[1]) * c.u[1] +
      (c.v[2] + spinV[2]) * c.u[2];
    const load = Math.max(
      0,
      Math.min(
        70,
        SPRING * press - DAMP * rise + (press > 0.3 ? (press - 0.3) * 160 : 0),
      ),
    );
    const touch: V3 = [
      at[0] - c.u[0] * far,
      at[1] - c.u[1] * far,
      at[2] - c.u[2] * far,
    ];
    const tv = cross(c.w, touch);
    const v: V3 = [c.v[0] + tv[0], c.v[1] + tv[1], c.v[2] + tv[2]];
    // A bent wheel pulls to one side.
    const a = (front ? c.steer : 0) + c.bent[k] * 0.35;
    const way: V3 = [0, 1, 2].map(
      (i) => c.f[i] * Math.cos(a) + c.r[i] * Math.sin(a),
    ) as V3;
    const into = dot(way, n0);
    const fw = unit([
      way[0] - n0[0] * into,
      way[1] - n0[1] * into,
      way[2] - n0[2] * into,
    ]);
    const sd = cross(fw, n0);
    const [vl, vs] = [dot(v, fw), dot(v, sd)];
    wheel.surface = ground.surface(c.p[0] + touch[0], c.p[1] + touch[1]);
    const locked = input.hand && !front;
    const grip = GRIP[wheel.surface] * load * (locked ? 0.55 : 1);
    let along = front ? gas / 2 : 0;
    const hold =
      (locked ? 9 : brake * (front ? 0.32 : 0.18)) + DRAG[wheel.surface] / 4;
    along -= Math.sign(vl) * Math.min(hold, Math.abs(vl) * 18);
    let across = -vs * 18;
    const all = Math.hypot(along, across);
    wheel.slip = all / Math.max(0.01, grip);
    if (all > grip) {
      along *= grip / all;
      across *= grip / all;
    }
    wheel.turned += locked ? 0 : (vl / WHEEL) * dt;
    add(
      touch,
      [0, 1, 2].map((i) => n0[i] * load + fw[i] * along + sd[i] * across) as V3,
    );
  });

  const turn = spin(c, twist);
  const air = c.wheels.every((k) => !k.on);
  for (let i = 0; i < 3; i++) {
    c.v[i] += force[i] * dt;
    c.w[i] += turn[i] * dt;
    c.v[i] *= 1 - 0.012 * dt;
    c.w[i] *= 1 - (air ? 0.12 : 0.9) * dt;
  }

  // The body against the ground, the deepest point first.
  let deepest = 0;
  const n: V3 = [0, 0, 1];
  let lift: V3 = [0, 0, 0];
  for (let b = 0; b < HULL.length; b++) {
    const at = out(c, c.hull[b]);
    const [x, y] = [c.p[0] + at[0], c.p[1] + at[1]];
    const under = ground.height(x, y) - (c.p[2] + at[2]);
    if (under <= 0) continue;
    ground.normal(x, y, n);
    const hit = knock(c, at, n, [0, 0, 0], 0.22, 0.55);
    fold(c, b, n, hit);
    c.hit = Math.max(c.hit, hit);
    const deep = under * n[2];
    if (deep > deepest) {
      deepest = deep;
      lift = [n[0] * deep, n[1] * deep, n[2] * deep];
    }
  }
  const fast = Math.hypot(c.w[0], c.w[1], c.w[2]);
  if (fast > 11) for (let i = 0; i < 3; i++) c.w[i] *= 11 / fast;
  for (let i = 0; i < 3; i++) c.p[i] += c.v[i] * dt + lift[i] * 0.35;
  // Turn its axes, and square them up again.
  const roll = (a: V3): V3 => {
    const d = cross(c.w, a);
    return [a[0] + d[0] * dt, a[1] + d[1] * dt, a[2] + d[2] * dt];
  };
  c.f = unit(roll(c.f));
  c.u = roll(c.u);
  c.r = unit(cross(c.f, c.u));
  c.u = cross(c.r, c.f);
}
