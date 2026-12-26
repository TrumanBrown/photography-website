import { ACT, defineScene, LEAVE } from "./engine";
import {
  chain,
  clamp01,
  type Dots,
  easeIn,
  easeOut,
  inPoly,
  lerp,
  type Mat,
  move,
  type Pt,
  scale,
  seg,
  seeded,
  smootherstep,
  stipple,
  toScreen,
} from "./stage";

/**
 * What was that?: the back of a merganser, until it turns its head, sees you
 * and dives. The page opens in the ripples it leaves.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

/** The water it goes under, card units. */
const WATER = 578;
/** The middle of its neck, which its head turns about. */
const MID = 446;
/** Where the bill joins the face once it's side on. */
const FACE = 396;

const TURN_FROM = ACT;
const TURN_MS = 260;
/** It has a look at you... */
const START = ACT + 520;
/** ...starts, and goes. */
const DIVE = START + 170;
const DIVE_MS = 330;
const RING = DIVE + 235;
const RING_MS = 620;
const GAP = 9;
const DROPS = 14;

/** A long thin bill with a hook on the end, side on, facing left. */
const BILL: Pt[] = [
  [402, 112],
  [360, 118],
  [312, 126],
  [288, 130],
  [280, 138],
  [284, 147],
  [292, 144],
  [340, 146],
  [380, 150],
  [404, 154],
];

interface Prep {
  bill: Dots;
  white: Dots;
  eye: Dots;
}

export default defineScene<Prep>({
  parts: [
    [
      "head",
      [
        [
          [350, 60],
          [530, 60],
          [530, 252],
          [350, 252],
        ],
      ],
    ],
  ],

  prepare(_dots, r0) {
    const rand = seeded(29);
    return {
      bill: stipple(
        (x, y) => (inPoly(BILL, x, y) ? (y > 140 ? 0.95 : 0.6) : 0),
        [278, 108, 406, 158],
        r0,
        rand,
      ),
      white: stipple(
        (x, y) => (Math.hypot(x - 420, y - 122) < 11 ? 1 : 0),
        [408, 110, 432, 134],
        r0,
        rand,
      ),
      eye: stipple(
        (x, y) => (Math.hypot(x - 418, y - 122) < 4.4 ? 1 : 0),
        [412, 116, 424, 128],
        r0,
        rand,
      ),
    };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const held = ctx.lift(LEAVE);
    const turned = (t: number) =>
      smootherstep(seg(t, TURN_FROM, TURN_FROM + TURN_MS));
    // Up a little as it starts, then straight down.
    const sunk = (t: number) =>
      -20 * Math.sin(Math.PI * smootherstep(seg(t, START, DIVE + 40))) +
      560 * easeIn(seg(t, DIVE, DIVE + DIVE_MS), 1.9);
    // Its neck goes up as it looks, and in as it dives.
    const neck = (t: number) =>
      14 * turned(t) + 10 * smootherstep(seg(t, START, START + 90));

    let time = 0;
    let down = 0;
    let up = 0;
    let f = 0;
    const under = (x: number, y: number, out: Float64Array) => {
      const deep = y + down;
      // Everything draws in toward the hole it goes through.
      const near = clamp01((deep - (WATER - 150)) / 150) * clamp01(down / 60);
      out[0] = MID + (x - MID) * (1 - 0.28 * near);
      out[1] = deep;
      out[2] = deep > WATER ? 0 : 1;
    };
    const body = (x: number, y: number, out: Float64Array) => under(x, y, out);
    const head = (x: number, y: number, out: Float64Array) => {
      const high = clamp01((250 - y) / 120);
      // Narrowest halfway round, and a rounder crown side on.
      const thin = 1 - 0.2 * Math.sin(Math.PI * f) + 0.05 * f * high;
      under(MID + (x - MID) * thin, y - up * high, out);
      // The tip of its bill, all you saw of it from behind.
      if (x < 393 && y < 128) out[2] *= 1 - f;
    };
    const face = (x: number, y: number, out: Float64Array) =>
      under(x, y - up * clamp01((250 - y) / 120), out);

    const [sx, sy] = toScreen(held, MID, WATER - 6);
    const most =
      Math.max(
        Math.hypot(sx, sy),
        Math.hypot(w - sx, sy),
        Math.hypot(sx, h - sy),
        Math.hypot(w - sx, h - sy),
      ) + 60;
    const front = (t: number) =>
      most * easeOut(seg(t, RING, RING + RING_MS), 1.5);
    const hole = new Float32Array(3);

    const rand = seeded(5);
    const jitter = Float32Array.from({ length: 997 }, () => rand() - 0.5);
    const room = Math.ceil((2 * Math.PI * (most + 80)) / GAP) + 2;
    const ring = [0, 1, 2].map(() => ({
      x: new Float32Array(room),
      y: new Float32Array(room),
      r: new Float32Array(room),
      n: 0,
    }));
    const drops = Array.from({ length: DROPS }, (_, i) => ({
      vx: (i / (DROPS - 1) - 0.5) * 0.62 + 0.05 * (rand() - 0.5),
      vy: -0.55 - 0.3 * rand(),
      r: 2.2 + 2 * rand(),
    }));
    const splash = {
      x: new Float32Array(DROPS),
      y: new Float32Array(DROPS),
      r: new Float32Array(DROPS),
      n: DROPS,
    };

    return {
      duration: RING + RING_MS,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        time = t;
        down = sunk(time);
        up = neck(time);
        f = turned(time);
        p.cam(t < LEAVE ? ctx.lift(t) : held);

        const R = front(t);
        if (R > 0) {
          hole[0] = sx;
          hole[1] = sy;
          hole[2] = R;
          p.cut(hole);
          // Its edge and two more behind it, thinning as they go.
          const u = seg(t, RING, RING + RING_MS);
          ring.forEach((d, k) => {
            const r0 = R - k * 34;
            d.n = 0;
            if (r0 < 6) return;
            const n = Math.min(room, Math.ceil((2 * Math.PI * r0) / GAP));
            const size = lerp(2.3, 0.7, u) * (1 - 0.25 * k);
            for (let i = 0; i < n; i++) {
              const a = ((i + 0.3 * jitter[i % 997]) / n) * Math.PI * 2;
              const r = r0 + 2.5 * jitter[(i * 7) % 997];
              d.x[i] = sx + Math.cos(a) * r;
              d.y[i] = sy + Math.sin(a) * r;
              d.r[i] = size;
            }
            d.n = n;
            p.dots(d, undefined, {
              screen: true,
              alpha: (1 - smootherstep(u / 0.9)) * (1 - 0.3 * k),
            });
          });
        }

        const wake = 1 - seg(t, DIVE + DIVE_MS - 40, DIVE + DIVE_MS + 40);
        if (wake > 0) {
          p.part("rest", undefined, { warp: body, halo: R > 0 ? 1.2 : 0 });
          p.part("head", undefined, { warp: head, halo: R > 0 ? 1.2 : 0 });
          if (f > 0.02) {
            const m: Mat = chain(move(FACE, 0), scale(f, 1), move(-FACE, 0));
            p.dots(prep.bill, m, { warp: face, halo: 1.2 });
            const looks = smootherstep((f - 0.5) / 0.4);
            if (looks > 0) {
              p.dots(prep.white, undefined, {
                warp: face,
                alpha: looks,
                halo: 1.6,
                pass: "halo",
              });
              // A blink, just before it goes.
              const blink = Math.sin(Math.PI * seg(t, ACT + 380, ACT + 470));
              p.dots(prep.eye, scale(1, Math.max(0.1, 1 - blink), 418, 122), {
                warp: face,
                alpha: looks,
              });
            }
          }
        }

        const age = t - (DIVE + 130);
        if (age > 0 && age < 520) {
          drops.forEach((d, i) => {
            splash.x[i] = sx + d.vx * age * held.s * 1.1;
            splash.y[i] =
              sy + (d.vy * age + 0.00155 * age * age) * held.s * 1.1;
            splash.r[i] = splash.y[i] > sy + 4 ? 0 : d.r;
          });
          p.dots(splash, undefined, {
            screen: true,
            alpha: 1 - smootherstep(seg(age, 300, 520)),
          });
        }
      },
    };
  },
});
