import { ACT, defineScene, LEAVE } from "./engine";
import {
  clamp01,
  easeIn,
  exitDistance,
  seg,
  smootherstep,
  smoothstep,
  toScreen,
} from "./stage";
import { openTrail } from "./trail";

/**
 * Sea to Everest: the yak lifts its head for a look, leans back on its
 * haunches and trots off the right of the screen, its skirt swinging. The
 * page opens behind it.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const DEG = Math.PI / 180;
const LOOK_FROM = ACT;
const LOOK_MS = 300;
const GO = ACT + 380;
const GO_MS = 1150;
/** How far it gets in one round of its legs, card units. */
const STRIDE = 270;
/** Legs start here, and each swings in its own time: from and to across the plate, and when. */
const KNEE = 458;
const LEGS = [
  [108, 176, 0],
  [216, 304, 0.55],
  [444, 509, 0.5],
  [509, 592, 0.04],
] as const;
/** Its head turns on its neck. */
const NECK = [636, 262] as const;

export default defineScene({
  start(ctx) {
    const { w, h } = ctx;
    const held = ctx.lift(LEAVE);
    const yak = ctx.parts.rest;
    let distance = 0;
    const gone = (t: number) => easeIn(seg(t, GO, GO + GO_MS), 1.75);

    let at = NaN;
    let from = NaN;
    const now = { x: 0, turn: 0, going: 0, head: 0, lean: 0, bob: 0 };
    const atTime = (t: number) => {
      if (t === at && distance === from) return;
      at = t;
      from = distance;
      const u = gone(t);
      const going = smootherstep(seg(t, GO, GO + 160));
      const back = Math.sin(Math.PI * smootherstep(seg(t, GO - 150, GO + 170)));
      now.going = going;
      now.x = distance * u - 14 * back;
      now.turn = (distance * u * Math.PI * 2) / STRIDE;
      now.lean = back;
      now.bob = going * 5 * Math.abs(Math.sin(now.turn));
      const up = smootherstep(seg(t, LOOK_FROM, LOOK_FROM + LOOK_MS));
      now.head =
        DEG *
        (-9 * up * (1 - 0.5 * going) + 3.5 * going * Math.sin(now.turn * 2));
    };
    const place = (x: number, y: number, t: number, out: Float64Array) => {
      atTime(t);
      let [px, py] = [x, y];
      const k = smoothstep((x - 610) / 90);
      if (k > 0) {
        const a = now.head * k;
        const [dx, dy] = [px - NECK[0], py - NECK[1]];
        px = NECK[0] + dx * Math.cos(a) - dy * Math.sin(a);
        py = NECK[1] + dx * Math.sin(a) + dy * Math.cos(a);
      }
      if (y > KNEE)
        for (const [a, b, when] of LEGS)
          if (x > a && x < b) {
            const low = clamp01((y - KNEE) / 76);
            const p = now.turn + when * Math.PI * 2;
            px += now.going * 30 * Math.sin(p) * low;
            py -= now.going * 15 * Math.max(0, Math.cos(p)) * low;
          }
      // The long hair swings a beat behind.
      const hair = clamp01((y - 360) / 130);
      px -= now.going * 6 * hair * Math.sin(now.turn - 0.9 - x * 0.006);
      // Weight back on its haunches before it goes.
      px -= now.lean * 10 * clamp01((520 - y) / 400);
      out[0] = px + now.x;
      out[1] = py - now.bob * (1 - clamp01((y - KNEE) / 76));
      out[2] = 1;
    };

    const end = GO + GO_MS;
    const spot = new Float64Array(3);
    const pts = new Float64Array(Math.ceil(yak.n / 3) * 2);
    distance =
      exitDistance(
        (d) => {
          distance = d;
          for (let i = 0, o = 0; i < yak.n; i += 3, o += 2) {
            place(yak.x[i], yak.y[i], end, spot);
            [pts[o], pts[o + 1]] = toScreen(held, spot[0], spot[1]);
          }
          return pts;
        },
        w,
        h,
        30,
      ) + 20;

    const trail = openTrail(w, h, GO + 120, end, (t) =>
      (
        [
          [170, 330, 130],
          [300, 330, 150],
          [440, 320, 150],
        ] as const
      ).flatMap(([x, y, r]) => {
        place(x, y, t, spot);
        return [...toScreen(held, spot[0], spot[1]), r * held.s];
      }),
    );

    let time = 0;
    const bend = (x: number, y: number, out: Float64Array) =>
      place(x, y, time, out);
    return {
      duration: Math.max(end, trail.end),
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        time = t;
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        trail.cut(p, t);
        p.part("rest", undefined, { warp: bend, halo: t > GO ? 1.2 : 0 });
      },
    };
  },
});
