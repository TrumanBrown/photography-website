/**
 * The 3D night drive behind the game (herping.ts): it moves the car and the
 * animals down the road of road.ts and has scene.ts draw them. The car eases
 * off for anything ahead and never touches an animal: one that would be under
 * it hurries across, or waits at the edge until it has passed.
 */
import { makePace, restingRefresh } from "../../trollstigen/pace";
import type { HopSprite } from "../journal-hop";
import type { Animal, Drive, World } from "./drive";
import {
  beamAt,
  beamDistance,
  crossingPace,
  CRUISE,
  EASE,
  giveWay,
  HALF,
  lampsAt,
  look,
  NOSE,
  overHill,
  POINTS,
  shineAt,
  shownLength,
  view,
  type View,
} from "./road";
import {
  type Beast,
  cut,
  type Dot,
  loadPictures,
  makeNightRoad,
  type Pictures,
} from "./scene";

export { loadPictures };

/** How long each kind is beside a salamander, tail and all. */
const LONG: Record<string, number> = {
  salamander: 1,
  newt: 1,
  frog: 0.66,
  toad: 0.62,
  snake: 1.9,
  lizard: 1.25,
};
/** A hop: how far, metres, how high, and how long in the air, seconds. */
const HOP: Record<string, [number, number, number]> = {
  frog: [0.62, 0.2, 0.44],
  toad: [0.26, 0.08, 0.3],
};

type Walker = Animal & {
  /** Seconds into a hop, or less than 0 for the seconds left to sit. */
  hop?: number;
  /** Where the walk is, radians. */
  phase?: number;
  /** Seconds since it was found. */
  gone?: number;
};

const hex = (c: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export async function roadDrive(
  canvas: HTMLCanvasElement,
  world: World,
  pictures: Pictures,
  changed: () => void,
  lost: () => void,
): Promise<Drive | null> {
  const lite = world.W < 600 || (navigator.hardwareConcurrency || 8) <= 4;
  const [road, resting] = await Promise.all([
    makeNightRoad(canvas, lite, pictures, changed),
    restingRefresh(),
  ]);
  if (!road) return null;
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost();
  });

  const pace = makePace(resting);
  const path = new Float32Array(POINTS * 4);
  let v: View | null = null;
  let vSalt = 0;
  /** How far the nose is down from braking, px, and the car's pull just now. */
  let dip = 0;
  let pull = 0;
  let drawn = 0;
  const seeing = (): View => {
    if (
      !v ||
      v.car !== world.carZ ||
      v.W !== world.W ||
      v.H !== world.H ||
      v.dip !== dip ||
      vSalt !== world.salt
    ) {
      v = view(world.W, world.H, world.carZ, world.salt, dip, path);
      vSalt = world.salt;
    }
    return v;
  };
  // Smaller ones are drawn a little nearer to the rest, or they'd be specks.
  const size = (a: Animal) =>
    a.sp.size ** 0.7 * (LONG[a.sp.category] ?? 1);
  const fit = () => {
    const full = Math.min(window.devicePixelRatio || 1, 2);
    // About a 1080p screen and a half at the most.
    const cap = Math.sqrt((lite ? 1.6e6 : 3.6e6) / (world.W * world.H));
    road.resize(world.W, world.H, Math.min(full, cap) * pace.step.ratio);
  };

  /** How high a hopping one is, against its own length. */
  const lift = (a: Walker) => {
    const h = HOP[a.sp.category];
    if (!h || a.hop === undefined || a.hop <= 0) return 0;
    const t = a.hop / h[2];
    return (4 * t * (1 - t) * h[1]) / 0.24;
  };
  const place = (a: Animal): number => {
    const w = seeing();
    const p = look(w, a.z, a.x);
    if (a.z - w.car < 1.2 || p.dz > 100) return 0;
    a.len = shownLength(size(a), p.dz, world.W < 600) * p.k;
    a.sx = p.x;
    a.sy = p.y - (a.len * road.tall(a.sp.id)) / 2 - lift(a) * a.len;
    return overHill(w, a.z) ? 0 : p.dz;
  };
  const acrossOf = (a: Animal, dz: number) =>
    ((a.sx - world.W / 2) * dz) / seeing().f;

  const pose = (a: Walker, dz: number): Beast => {
    const kind = a.sp.category;
    const long = shownLength(size(a), dz, world.W < 600);
    const h = HOP[kind];
    const air = h && a.hop !== undefined && a.hop > 0 ? a.hop / h[2] : 0;
    const snake = kind === "snake";
    const shimmy =
      a.wiggle > 0 ? Math.sin(a.wiggle * 22) * 0.07 * Math.min(1, a.wiggle) : 0;
    return {
      id: a.sp.id,
      s: a.z,
      d: a.x,
      long,
      dir: a.dir,
      up: lift(a) * long,
      stretch: 1 + 0.16 * Math.sin(Math.PI * air),
      tilt: (air ? 0.34 * Math.sin(2 * Math.PI * air + 0.35) : 0) + shimmy,
      phase: a.phase ?? 0,
      sway: h ? 0 : snake ? 0.012 : 0.02,
      step: h || snake ? 0 : 0.035,
      waves: snake ? 1.8 : 1.05,
      show: 1 - ease(((a.gone ?? 0) - 0.9) / 0.45),
    };
  };

  /**
   * Its eyes: a pair far off, where they're all there is to see, drawing
   * together on the head as it comes near.
   */
  const eyes = (a: Walker, dz: number, now: number, out: Dot[]) => {
    const c = cut(a.sp.id);
    if (!c) return;
    const w = seeing();
    const p = look(w, a.z, a.x);
    const b = pose(a, dz);
    const [u, down] = c.eye;
    const wave =
      Math.sin(u * b.waves * 2 * Math.PI - b.phase) *
      b.sway *
      (0.25 + 0.9 * (1 - u) ** 2) *
      (0.35 + 0.65 * (1 - down));
    const up = ((1 - down) * road.tall(a.sp.id)) / b.stretch;
    const x = p.x + (u - 0.5) * a.len * b.stretch * a.dir;
    const y = p.y - (up + wave + b.up / b.long) * a.len;
    const shine = shineAt(w, world.beam, acrossOf(a, dz), dz, x, y);
    if (shine < 0.03) return;
    const flick = world.still ? 1 : 0.88 + 0.12 * Math.sin(now / 110 + a.seed);
    const r =
      Math.max(1.05, Math.min(2.6, a.len * 0.02)) * (0.8 + 0.45 * shine);
    const apart = Math.max(a.len * 0.028, r * 1.25);
    const one = {
      y,
      dz,
      r,
      color: hex(a.sp.eyeshine),
      a: Math.min(1, (0.45 + 0.65 * shine) * flick),
    };
    out.push({ ...one, x: x - apart }, { ...one, x: x + apart });
  };

  return {
    canvas,
    ready: true,
    sharp: 300,
    fit,
    newRoad() {
      v = null;
    },
    spawn(near, index, shoulder) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const far = !near
        ? 66 + Math.random() * 28
        : world.still
          ? 7 + index * 6 + Math.random() * 3
          : 14 + index * 13 + Math.random() * 5;
      const z = world.carZ + far;
      // Snakes lie at the road's edge, on the warm asphalt, and barely move.
      if (shoulder)
        return {
          dir,
          z,
          x: (Math.random() < 0.4 ? -1 : 1) * (HALF - 0.42 + Math.random() * 0.4),
        };
      // Somewhere it'll be out on the road by the time the car gets there.
      const there = -2.3 + Math.random() * 4.9;
      const from = there - dir * (far / 4) * 0.15;
      return { dir, z, x: Math.max(0.1 - HALF, Math.min(HALF - 0.1, from)) };
    },
    walk(a: Walker, dt) {
      const ahead = a.z - world.carZ;
      const snake = a.sp.category === "snake";
      const own = a.speed * (snake ? 1 : 1.4);
      const go = crossingPace(a.x, a.dir, own, ahead, world.speed);
      const h = HOP[a.sp.category];
      a.phase ??= a.seed % 6;
      if (h) {
        a.hop ??= -((a.seed % 97) / 97) * 1.6;
        a.hop += dt;
        if (a.hop > 0) a.x += (a.dir * h[0] * dt) / h[2];
        if (a.hop >= h[2])
          a.hop = -Math.max(0.08, h[0] / Math.max(go, 0.12) - h[2]);
        return;
      }
      a.x += a.dir * go * dt;
      // A stride covers about half its length, whatever its pace.
      a.phase += (dt * go * 2 * Math.PI) / (snake ? 0.34 : 0.2 * a.sp.size);
    },
    drive(dt) {
      let want = world.stopped ? 0 : CRUISE;
      for (const a of world.animals) {
        const ahead = a.z - world.carZ;
        if (a.found || ahead < NOSE || ahead > 26) continue;
        if (Math.abs(a.x) > HALF + 0.3) continue;
        want = Math.min(
          want,
          EASE + (CRUISE - EASE) * ease((ahead - 13) / 13),
          giveWay(a.x, a.dir, ahead),
        );
      }
      const before = world.speed;
      const most = want < before ? 4.4 : 1.7;
      const step = (want - before) * Math.min(1, dt * 2.6);
      world.speed += Math.max(-most * dt, Math.min(most * dt, step));
      world.carZ += world.speed * dt;
      // The nose goes down under the brakes and comes back up.
      const g = dt ? (before - world.speed) / dt : 0;
      pull += (g - pull) * Math.min(1, dt * 6);
      dip = Math.abs(pull) < 0.02 ? 0 : -pull * world.H * 0.0028;
    },
    place,
    seen(a, at) {
      const dz = place(a);
      if (!dz) return { body: 0, eyes: 0 };
      const across = acrossOf(a, dz);
      const w = seeing();
      return {
        body: Math.max(lampsAt(across, dz), beamAt(w, at, a.sx, a.sy, dz)),
        eyes: shineAt(w, at, across, dz, a.sx, a.sy),
      };
    },
    off: (a) => beamDistance(seeing(), world.beam, a.sx, a.sy),
    behind: () => 1.2,
    render(now, dt) {
      for (const a of world.animals as Walker[])
        if (a.found) a.gone = (a.gone ?? 0) + dt;
      const gap = now - drawn;
      if (!world.still && drawn && !pace.due(gap)) return;
      if (!world.still && drawn && pace.saw(gap)) fit();
      drawn = now;
      const list: { dz: number; b: Beast }[] = [];
      const dots: Dot[] = [];
      for (const a of world.animals as Walker[]) {
        const dz = place(a);
        if (!dz) continue;
        list.push({ dz, b: pose(a, dz) });
        if (!a.found) eyes(a, dz, now, dots);
      }
      list.sort((a, b) => b.dz - a.dz);
      road.draw({
        view: seeing(),
        aim: world.beam,
        time: world.still ? -1 : (now / 1000) % 900,
        salt: world.salt,
        beasts: list.map((q) => q.b),
        dots,
      });
    },
    sprite(a, len): HopSprite {
      const side = Math.ceil(len * 1.5 + 12);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const make = () => {
        const cv = document.createElement("canvas");
        cv.width = cv.height = Math.round(side * ratio);
        return cv;
      };
      const color = make();
      const c = color.getContext("2d")!;
      const p = cut(a.sp.id);
      if (road.beasts && p) {
        const mid = color.width / 2;
        c.setTransform(ratio * a.dir, 0, 0, ratio, mid, mid);
        c.imageSmoothingQuality = "high";
        const h = len * road.tall(a.sp.id);
        c.drawImage(road.beasts, p.x, p.y, p.w, p.h, -len / 2, -h / 2, len, h);
      }
      const ink = make();
      const k = ink.getContext("2d")!;
      k.drawImage(color, 0, 0);
      k.globalCompositeOperation = "source-in";
      // It lands on the page, outside the drive, so in the page's own ink.
      k.fillStyle =
        getComputedStyle(document.body).getPropertyValue("--ink").trim() ||
        "#16150f";
      k.fillRect(0, 0, ink.width, ink.height);
      return { color, ink, size: side };
    },
  };
}
