import { ACT, defineScene, LEAVE } from "./engine";
import {
  apply,
  chain,
  easeIn,
  exitDistance,
  type Mat,
  move,
  scale,
  seg,
  smootherstep,
  toScreen,
  turn,
} from "./stage";
import { openTrail } from "./trail";

/**
 * Leaf or bug?: it sways like a leaf in the wind, which is what they really
 * do, then crouches and jumps off the top of the screen, and the page opens
 * along the way it went.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const DEG = Math.PI / 180;
/** It rocks about its feet... */
const FEET = [330, 580] as const;
/** ...and its long back leg pushes off from here. */
const HIP = [418, 474] as const;
const SWAY_MS = 760;
const CROUCH = ACT + SWAY_MS - 60;
const JUMP = CROUCH + 200;
const JUMP_MS = 520;

export default defineScene({
  parts: [
    [
      "leg",
      [
        [
          [424, 452],
          [560, 470],
          [700, 492],
          [840, 540],
          [840, 580],
          [690, 548],
          [560, 520],
          [446, 506],
        ],
      ],
    ],
  ],

  start(ctx) {
    const { w, h } = ctx;
    const held = ctx.lift(LEAVE);
    let distance = 0;
    const crouch = (t: number) => smootherstep(seg(t, CROUCH, JUMP));
    const off = (t: number) => seg(t, JUMP, JUMP + JUMP_MS);
    const spring = (t: number) => smootherstep(seg(t, JUMP, JUMP + 90));
    const body = (t: number): Mat => {
      const s = seg(t, ACT, ACT + SWAY_MS);
      // Two slow rocks, each a little less than the last.
      const sway =
        4.2 * Math.sin(s * Math.PI * 4) * smootherstep(s / 0.2) * (1 - 0.6 * s);
      const down = crouch(t) * (1 - spring(t));
      const d = distance * easeIn(off(t), 1.5);
      return chain(
        move(-0.5 * d, -0.86 * d),
        turn((sway - 5 * down - 16 * spring(t)) * DEG, FEET[0], FEET[1]),
        scale(1 + 0.04 * down, 1 - 0.09 * down, FEET[0], FEET[1]),
      );
    };
    const leg = (t: number): Mat =>
      chain(
        body(t),
        turn((-9 * crouch(t) + 44 * spring(t)) * DEG, HIP[0], HIP[1]),
      );

    const end = JUMP + JUMP_MS;
    const all = ["rest", "leg"].map((n) => ctx.parts[n]);
    const count = all.reduce((n, d) => n + Math.ceil(d.n / 3), 0);
    const pts = new Float64Array(count * 2);
    distance =
      exitDistance(
        (d) => {
          distance = d;
          let o = 0;
          all.forEach((dots, k) => {
            const m = k ? leg(end) : body(end);
            for (let i = 0; i < dots.n; i += 3, o += 2) {
              const [x, y] = apply(m, dots.x[i], dots.y[i]);
              [pts[o], pts[o + 1]] = toScreen(held, x, y);
            }
          });
          return pts;
        },
        w,
        h,
        30,
      ) + 20;

    const trail = openTrail(w, h, JUMP + 80, end, (t) =>
      (
        [
          [270, 400, 100],
          [380, 330, 120],
          [440, 200, 100],
        ] as const
      ).flatMap(([x, y, r]) => {
        const [X, Y] = apply(body(t), x, y);
        return [...toScreen(held, X, Y), r * held.s];
      }),
    );

    return {
      duration: Math.max(end, trail.end),
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        trail.cut(p, t);
        const halo = t > JUMP ? 1.2 : 0;
        p.part("leg", leg(t), { halo });
        p.part("rest", body(t), { halo });
      },
    };
  },
});
