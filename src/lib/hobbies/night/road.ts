/**
 * The night drive's world as numbers, no DOM: where the real road goes from the
 * car (herping-road.json, through herping-drive.ts), how the ground rises
 * beside it, what grows where, how the lights fall, and how an animal gets
 * across without the car ever touching it. scene.ts draws it.
 *
 * `s` is metres along the road and `d` metres right of its middle. Car space
 * has its origin on the road's middle beside the driver: x right, y up, and
 * -z ahead, as WebGL likes it.
 */
import { rng, ROAD, shapeAt } from "../herping-drive";

/** How far ahead anything is drawn, metres. */
export const FAR = 104;
/** The road's table for the shaders: a point a metre, from this far behind. */
export const BACK = 10;
export const POINTS = 128;
/** Half the paved road, metres. */
export const HALF = ROAD.half;
/** Where the driver sits, across the road and above it. */
export const EYE_D = 1.45;
export const EYE_H = 1.18;
/** The headlights: how far ahead of the driver, how high. */
export const LAMP = { ahead: 1.7, h: 0.72 };
/** Cruising, and easing off for something in the road, metres a second (11 and 6 mph). */
export const CRUISE = 5;
export const EASE = 2.7;

/* ------------------------------------------------------------ the path */

/**
 * The road from the car, `POINTS` rows of x, y, z and its heading, one a metre
 * from `BACK` behind. The car's own slope is taken out, so the road ahead rises
 * and falls against it.
 */
export function pathFrom(
  car: number,
  salt: number,
  out: Float32Array = new Float32Array(POINTS * 4),
): Float32Array {
  let under = 0;
  for (let k = -4; k <= 6; k += 2) under += shapeAt(car + k, salt)[1] / 6;
  out.fill(0, BACK * 4, BACK * 4 + 4);
  for (const way of [1, -1]) {
    let x = 0;
    let y = 0;
    let z = 0;
    let turn = 0;
    for (let i = BACK + way; way > 0 ? i < POINTS : i >= 0; i += way) {
      const [bend, grade] = shapeAt(car + i - BACK - way / 2, salt);
      // Half the turn before the step and half after, so arcs stay arcs.
      turn += (bend / 2) * way;
      x += Math.sin(turn) * way;
      z -= Math.cos(turn) * way;
      y += (grade - under) * way;
      turn += (bend / 2) * way;
      out.set([x, y, z, turn], i * 4);
    }
  }
  return out;
}

/** The view: a pinhole at the driver's eye, turned a little into the bend. */
export interface View {
  W: number;
  H: number;
  /** Focal length, px, and the horizon's row. */
  f: number;
  horizon: number;
  /** Turned right by this much, radians, and the car's nose down, px. */
  yaw: number;
  dip: number;
  /** Where the car is along the road, metres. */
  car: number;
  path: Float32Array;
}

export function view(
  W: number,
  H: number,
  car: number,
  salt: number,
  dip = 0,
  path?: Float32Array,
): View {
  const p = pathFrom(car, salt, path);
  // Long enough on a phone's squarer frame that a salamander is still a
  // salamander, and never so wide on a big one that the road looks far off.
  const f = Math.max(W * (W < 600 ? 1.32 : 0.8), H * 1.1);
  const at = (BACK + 18) * 4;
  return {
    W,
    H,
    f,
    horizon: H * 0.45,
    yaw: Math.atan2(p[at], -p[at + 2]) * 0.72,
    dip,
    car,
    path: p,
  };
}

/** The road's middle at `s`: x, y, z in car space, and its heading. */
export function pathAt(
  v: Pick<View, "path" | "car">,
  s: number,
): [number, number, number, number] {
  const p = Math.max(0, Math.min(POINTS - 1.001, s - v.car + BACK));
  const i = Math.floor(p);
  const k = p - i;
  const r = (n: number) =>
    v.path[i * 4 + n] * (1 - k) + v.path[i * 4 + 4 + n] * k;
  return [r(0), r(1), r(2), r(3)];
}

export interface Seen {
  x: number;
  y: number;
  /** Px a metre there. */
  k: number;
  /** How far ahead of the eye. */
  dz: number;
}

/** A point on the road, `h` above it, on screen. */
export function look(v: View, s: number, d: number, h = 0): Seen {
  const [px, py, pz, a] = pathAt(v, s);
  const x = px + Math.cos(a) * d - EYE_D;
  const y = py + h - EYE_H;
  const z = pz + Math.sin(a) * d;
  const c = Math.cos(v.yaw);
  const n = Math.sin(v.yaw);
  const dz = Math.max(0.05, n * x - c * z);
  const k = v.f / dz;
  return {
    x: v.W / 2 + (c * x + n * z) * k,
    y: v.horizon - v.dip - y * k,
    k,
    dz,
  };
}

/** Whether the road between here and there stands in the way: it's over a crest. */
export function overHill(v: View, s: number): boolean {
  const [, top, z] = pathAt(v, s);
  const far = -z;
  for (let i = BACK + 4; i < s - v.car + BACK - 3; i += 2) {
    const k = -v.path[i * 4 + 2] / far;
    // The line from the eye to the animal's back, against the road below it.
    if (EYE_H + (top + 0.06 - EYE_H) * k < v.path[i * 4 + 1]) return true;
  }
  return false;
}

/* ---------------------------------------------------------- the ground */

/** How much the bank on a side climbs (or falls away) along the road, metres. */
export function bankAt(s: number, side: number): number {
  return (
    1.05 +
    1.05 * Math.sin(s * 0.0213 + side * 1.7) +
    0.55 * Math.sin(s * 0.0571 + side * 2.1)
  );
}
const step = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The ground's height against the road: a shoulder, a shallow ditch, a bank. The shader has the same sums. */
export function groundAt(s: number, d: number): number {
  const o = Math.abs(d) - HALF;
  if (o <= 0) return 0;
  const side = d < 0 ? -1 : 1;
  return (
    -0.24 * step(0.25, 1.2, o) * (1 - step(1.3, 2.6, o)) +
    bankAt(s, side) * step(1.4, 7.5, o) +
    0.07 * step(0.8, 2, o) * Math.sin(s * 1.1 + d * 0.9) * Math.sin(d * 1.3)
  );
}

/* ---------------------------------------------------------- the lights */

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Where the beam points, px, and how wide it is there. */
export interface Aim {
  x: number;
  y: number;
}
export function beamRadii(W: number, H: number): [number, number] {
  const r = Math.min(W, H * 1.8) * (W < 600 ? 0.27 : 0.19);
  return [r, r * 0.72];
}
export function beamDistance(v: View, at: Aim, x: number, y: number): number {
  const [rx, ry] = beamRadii(v.W, v.H);
  return Math.hypot((x - at.x) / rx, (y - at.y) / ry);
}
/** The steered beam's light on something that far ahead, 0 to 1. It carries about 90 m. */
export function beamAt(v: View, at: Aim, x: number, y: number, dz: number) {
  return (
    smooth((1.15 - beamDistance(v, at, x, y)) / 0.7) * smooth((94 - dz) / 50)
  );
}
/** The low beams on the road that far ahead and across from the car, 0 to 1. */
export function lampsAt(across: number, dz: number): number {
  const cone = 2.4 + 0.5 * dz;
  return (
    smooth((60 - dz) / 36) * smooth((cone - Math.abs(across)) / (0.45 * cone))
  );
}
/**
 * How strongly eyes catch the light: brightest in the beam, a glint in the low
 * beams far past where they light the road, and a faint tell just outside the
 * beam. It never fades as the light comes on (hobby-pages lesson 9).
 */
export function shineAt(
  v: View,
  at: Aim,
  across: number,
  dz: number,
  x: number,
  y: number,
): number {
  const range = smooth((98 - dz) / 46);
  const tell = 0.42 * smooth((1.9 - beamDistance(v, at, x, y)) / 0.9) * range;
  const low = 0.85 * lampsAt(across, Math.min(dz, 24)) * range;
  return Math.min(1, Math.max(tell, low, beamAt(v, at, x, y, dz) * 1.3));
}

/* --------------------------------------------------------- the animals */

/** The strip of road the car covers, with room to spare, metres across. */
export const TRACK: [number, number] = [0.25, 2.65];
/**
 * Where the hood hides the road, metres ahead of the driver. An animal is out of
 * the car's way by then, so none ever goes under it.
 */
export const NOSE = 4.4;
/** How much of the frame's height the hood takes. */
export const HOOD = 0.13;

/**
 * How fast an animal walks now, so it's never under the car: at its own pace if
 * it'll be across, or not in the way yet, when the car gets there; quicker if it
 * wouldn't quite make it; and waiting at the edge of the car's track if it can't.
 */
export function crossingPace(
  d: number,
  dir: number,
  pace: number,
  ahead: number,
  speed: number,
): number {
  const [l, r] = TRACK;
  const toEdge = dir > 0 ? l - d : d - r;
  const toClear = dir > 0 ? r - d : d - l;
  if (toClear <= 0 || ahead < NOSE) return pace;
  const time = (ahead - NOSE) / Math.max(speed, 0.3);
  if (pace * time >= toClear) return pace;
  if (toEdge >= 0) {
    // Could it still make it at a trot? If not, it holds at the edge.
    if (time > 1 && toClear / time < pace * 2.2) return toClear / time;
    return pace * time < toEdge ? pace : Math.min(pace, toEdge * 2);
  }
  return toClear / Math.max(time, 0.05);
}

/** The fastest the car goes with an animal that far ahead and still in its track. */
export function giveWay(d: number, dir: number, ahead: number): number {
  const toClear = dir > 0 ? TRACK[1] - d : d - TRACK[0];
  const inTrack = d > TRACK[0] && d < TRACK[1];
  if (!inTrack || toClear <= 0) return Infinity;
  return Math.max(0, ahead - NOSE - 0.4) / (toClear / 0.8);
}

/** How an animal is getting along, kept on the animal itself. */
export interface Gait {
  x: number;
  dir: number;
  /** Its own pace, metres a second. */
  speed: number;
  seed: number;
  /** Where the walk is, radians. */
  phase?: number;
  /** Seconds into a hop, or less than 0 for the seconds left to sit. */
  hop?: number;
}
/** A hop: how far, metres, how high, and how long in the air, seconds. */
export const HOP: Record<string, [number, number, number]> = {
  frog: [0.62, 0.2, 0.44],
  toad: [0.26, 0.08, 0.3],
};
/** Move one along for `dt` seconds, with the car that far behind it. */
export function walkOn(
  a: Gait,
  kind: string,
  ahead: number,
  speed: number,
  dt: number,
): void {
  const snake = kind === "snake";
  const own = a.speed * (snake ? 1 : 1.4);
  const go = crossingPace(a.x, a.dir, own, ahead, speed);
  a.phase ??= a.seed % 6;
  const h = HOP[kind];
  if (h) {
    a.hop ??= -((a.seed % 97) / 97) * 1.6;
    a.hop += dt;
    if (a.hop > 0) a.x += (a.dir * h[0] * dt) / h[2];
    // It sits between hops for as long as makes its pace come out right.
    if (a.hop >= h[2])
      a.hop = -Math.max(0.08, h[0] / Math.max(go, 0.12) - h[2]);
    // One at the edge of the car's way sits until the car has gone by.
    if (a.hop <= 0 && a.hop > -0.05 && !hopClear(a, h, ahead, speed))
      a.hop = -0.05;
    return;
  }
  a.x += a.dir * go * dt;
  // A stride covers about half its length, whatever its pace.
  a.phase += (dt * go * 2 * Math.PI) / (snake ? 0.34 : 0.2);
}
/** Whether it can hop now and be out of the car's way in time. */
function hopClear(
  a: Gait,
  [far, , long]: [number, number, number],
  ahead: number,
  speed: number,
): boolean {
  const [l, r] = TRACK;
  const inWay = (x: number) => x > l && x < r;
  if (!inWay(a.x + a.dir * far) || inWay(a.x) || ahead < 0) return true;
  const hops = Math.ceil((a.dir > 0 ? r - a.x : a.x - l) / far);
  return hops * (long + 0.1) < (ahead - NOSE) / Math.max(speed, 0.3);
}

/** How fast the car wants to go, with these ahead of it. */
export function paceFor(
  ahead: { d: number; dir: number; ahead: number }[],
): number {
  let want = CRUISE;
  for (const a of ahead) {
    if (a.ahead < NOSE || a.ahead > 26 || Math.abs(a.d) > HALF + 0.3) continue;
    want = Math.min(
      want,
      EASE + (CRUISE - EASE) * smooth((a.ahead - 13) / 13),
      giveWay(a.d, a.dir, a.ahead),
    );
  }
  return want;
}
/** The car's speed `dt` on: it brakes harder than it pulls away. */
export function easeTo(speed: number, want: number, dt: number): number {
  const most = (want < speed ? 4.4 : 1.7) * dt;
  const step = (want - speed) * Math.min(1, dt * 2.6);
  return speed + Math.max(-most, Math.min(most, step));
}

/**
 * How long an animal is drawn, metres, that far ahead. Several times life, more
 * further off and on a phone's small frame, so there's a salamander to see and
 * not a speck.
 */
export function shownLength(size: number, dz: number, small = false): number {
  return (small ? 0.64 : 0.5) * size * (1 + smooth((dz - 5) / 24));
}

/* ----------------------------------------------------- what grows where */

/** The road is planted in stretches this long, each from its own seed. */
export const TILE = 16;
/** One of a kind of thing, standing on the ground. */
export interface Stand {
  s: number;
  d: number;
  /** Its foot above the road, metres. */
  h: number;
  /** Turned, radians, and how big. */
  yaw: number;
  size: number;
  /** 0 to 1, its own forever. */
  seed: number;
}
export const KINDS = [
  "fernA",
  "fernB",
  "fernC",
  "salal",
  "sorrel",
  "fir",
  "cedar",
  "maple",
  "limbA",
  "limbB",
  "limbC",
  "bough",
  "post",
  "marker",
] as const;
export type Kind = (typeof KINDS)[number];
export type Planting = Record<Kind, Stand[]>;

export function plant(index: number, salt: number): Planting {
  const R = rng(index * 7919 + salt * 104729 + 31);
  const out = Object.fromEntries(
    KINDS.map((k) => [k, [] as Stand[]]),
  ) as unknown as Planting;
  const from = index * TILE;
  const put = (kind: Kind, s: number, d: number, size: number, up = 0) => {
    const one: Stand = {
      s,
      d,
      h: groundAt(s, d) + up,
      yaw: R() * Math.PI * 2,
      size,
      seed: R(),
    };
    out[kind].push(one);
    return one;
  };
  // A fence on some stretches, never two sides at once.
  const fenced = Math.floor(index / 3) % 4 === (salt * 3) % 4;
  for (const side of [-1, 1]) {
    // Sword ferns crowd the edge and thin out up the bank.
    for (const [near, wide, gap] of [
      [0.75, 1.1, 1.5],
      [2.1, 2.2, 1.35],
      [4.6, 3.8, 1.9],
    ])
      for (let z = R() * gap; z < TILE; z += gap * (0.6 + R() * 0.8)) {
        const d = side * (HALF + near + R() * wide);
        if (fenced && side > 0 && Math.abs(d - HALF - 1.05) < 0.45) continue;
        const kind = (["fernA", "fernB", "fernC"] as const)[
          Math.floor(R() * 3)
        ];
        put(kind, from + z, d, (near < 1 ? 0.72 : 0.95) + R() * 0.5);
      }
    for (let z = R() * 3; z < TILE; z += 2.2 + R() * 4)
      put("salal", from + z, side * (HALF + 1.5 + R() * 3.5), 0.8 + R() * 0.7);
    for (let z = R(); z < TILE; z += 0.9 + R() * 1.6)
      put("sorrel", from + z, side * (HALF + 0.5 + R() * 2.6), 0.8 + R() * 0.8);
    // Trunks, close ones first: a wall of them at the edge of the light.
    for (const [near, wide, gap] of [
      [2.2, 1.8, 6.5],
      [4.6, 4.2, 3.4],
      [9.5, 8, 3.2],
    ])
      for (let z = R() * gap; z < TILE; z += gap * (0.55 + R() * 0.9)) {
        const s = from + z;
        const d = side * (HALF + near + R() * wide);
        const t = R();
        const kind: Kind =
          near < 6 && t < 0.34 ? "maple" : t < 0.72 ? "fir" : "cedar";
        const r = kind === "maple" ? 0.2 + R() * 0.16 : 0.24 + R() * R() * 0.5;
        const tree = put(kind, s, d, r, -0.05);
        if (kind === "maple") {
          // Its limbs reach over the road, hung with moss.
          const reach = near < 4 ? 1 : 0.86;
          const limbs = near < 4 ? 3 : 2;
          for (let i = 0; i < limbs; i++) {
            const limb = put(
              (["limbA", "limbB", "limbC"] as const)[Math.floor(R() * 3)],
              s,
              d,
              (0.85 + R() * 0.4) * reach,
            );
            limb.h = Math.max(3.4, tree.h + 3) + i * 1.05 + R() * 1.1;
            limb.yaw = (side > 0 ? Math.PI : 0) + (R() - 0.5) * 1.5;
          }
        } else if (near < 9)
          for (let i = 0; i < 2; i++)
            put("bough", s, d, 0.8 + R() * 0.5, 2 + i * 1.7 + R() * 1.2);
      }
    // Reflector posts on the outside, every so often.
    if (index % 2 === (side > 0 ? 0 : 1)) {
      const m = put("marker", from + 4 + R() * 8, side * (HALF + 0.55), 1);
      m.yaw = 0;
    }
  }
  if (fenced)
    for (let z = 0; z < TILE; z += 2) {
      const p = put("post", from + z, HALF + 1.05, 1);
      p.yaw = 0;
    }
  return out;
}
