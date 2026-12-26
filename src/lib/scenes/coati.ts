import { ACT, defineScene, LEAVE } from "./engine";
import {
  clamp01,
  type Dots,
  easeIn,
  exitDistance,
  lerp,
  type Pt,
  seg,
  smootherstep,
  smoothstep,
  toScreen,
} from "./stage";
import { openTrail } from "./trail";

/**
 * What was that?: the coati has a sniff, looks up and bolts, and the camera's
 * frame closes on it too late. All the picture gets is the end of its tail.
 * The page opens behind it.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const DEG = Math.PI / 180;
const SNIFF_MS = 290;
/** It hears you... */
const HEARS = ACT + SNIFF_MS;
/** ...and goes. */
const GO = HEARS + 190;
const GO_MS = 700;
/** How far it gets in one bound, card units. */
const BOUND = 540;
/** The picture stays up this long. */
const PRINT_MS = 340;
/** Half the frame around all of it, then around what's left, card units. */
const WIDE = [430, 262] as const;
const TIGHT = [138, 104] as const;

const NECK = [250, 352] as const;
const TAIL = [592, 300] as const;
/** The end of its tail, which is what the picture gets. */
const TIP = [796, 214] as const;
const MIDDLE = [410, 330] as const;

/**
 * Each leg: where it hangs from, how far down it starts to give (card
 * units), its middle and its swing (degrees), and when in the bound.
 */
const LEGS = [
  { at: [236, 440], give: 84, mid: -36, swing: 38, when: 0 },
  { at: [326, 404], give: 74, mid: 4, swing: 36, when: 0.12 },
  { at: [522, 400], give: 78, mid: 0, swing: 36, when: 0.5 },
  { at: [574, 404], give: 74, mid: 34, swing: 38, when: 0.6 },
] as const;

/** Which leg a dot is on, or -1. */
function legOf(x: number, y: number): number {
  if (x < 262) return y > (x > 150 ? 452 : 494) ? 0 : -1;
  if (y < 402) return x > 566 && x < 660 && y > 366 ? 3 : -1;
  if (x > 286 && x < 380) return 1;
  if (x > 460 && x < 566) return 2;
  return x >= 566 && x < 660 ? 3 : -1;
}

export default defineScene({
  start(ctx) {
    const { w, h } = ctx;
    const held = ctx.lift(LEAVE);
    const coati = ctx.parts.rest;
    let distance = 0;

    let at = NaN;
    let from = NaN;
    const now = { x: 0, y: 0, going: 0 };
    // Cosine and sine of each turn, worked out once a frame.
    const head = [1, 0];
    const tail = [1, 0];
    const rock = [1, 0];
    const legs = LEGS.map(() => [1, 0]);
    const turnTo = (m: number[], degrees: number) => {
      m[0] = Math.cos(degrees * DEG);
      m[1] = Math.sin(degrees * DEG);
    };
    const atTime = (t: number) => {
      if (t === at && distance === from) return;
      at = t;
      from = distance;
      const s = seg(t, ACT, HEARS);
      const sniff = Math.sin(Math.PI * s) * Math.sin(s * Math.PI * 5);
      const up = smootherstep(seg(t, HEARS - 40, HEARS + 90));
      const back = Math.sin(Math.PI * smootherstep(seg(t, GO - 130, GO + 120)));
      const going = smootherstep(seg(t, GO, GO + 130));
      const gone = distance * easeIn(seg(t, GO, GO + GO_MS), 1.55);
      const bound = (gone / BOUND) * Math.PI * 2;
      now.going = going;
      now.x = 16 * back - gone;
      now.y = 9 * back - going * 26 * Math.max(0, Math.sin(bound + 0.5));
      turnTo(head, 3.2 * sniff + 21 * up * (1 - 0.66 * going) + 4 * back);
      turnTo(
        tail,
        4 * Math.sin(s * Math.PI * 2) * (1 - up) -
          7 * up * (1 - going) +
          going * (30 + 7 * Math.sin(bound - 0.9)),
      );
      turnTo(rock, going * 5.5 * Math.sin(bound - 0.4));
      LEGS.forEach(({ mid, swing, when }, i) =>
        turnTo(
          legs[i],
          going * (mid + swing * Math.sin(bound + when * Math.PI * 2)),
        ),
      );
    };
    const place = (x: number, y: number, t: number, out: Float64Array) => {
      atTime(t);
      let px = x;
      let py = y;
      // `k` of the way through a turn about (cx, cy).
      const turned = (m: number[], cx: number, cy: number, k: number): void => {
        const dx = px - cx;
        const dy = py - cy;
        px += k * (dx * m[0] - dy * m[1] - dx);
        py += k * (dx * m[1] + dy * m[0] - dy);
      };
      const leg = legOf(x, y);
      if (leg >= 0) {
        const { at: hip, give } = LEGS[leg];
        const down =
          leg === 0 || leg === 3
            ? Math.hypot(x - hip[0], y - hip[1])
            : y - hip[1];
        turned(legs[leg], hip[0], hip[1], smoothstep(down / give));
      } else if (x < 246) {
        // The chest under its chin stays with the body.
        const chest = smoothstep((x - 150) / 40) * smoothstep((y - 390) / 60);
        turned(
          head,
          NECK[0],
          NECK[1],
          smoothstep((246 - x) / 96) * (1 - chest),
        );
      } else if (x > TAIL[0] && y < 360) {
        turned(tail, TAIL[0], TAIL[1], clamp01((x - TAIL[0]) / 150));
      }
      turned(rock, MIDDLE[0], MIDDLE[1], 1);
      out[0] = px + now.x;
      out[1] = py + now.y;
      out[2] = 1;
    };

    const end = GO + GO_MS;
    const spot = new Float64Array(3);
    const pts = new Float64Array(Math.ceil(coati.n / 3) * 2);
    distance =
      exitDistance(
        (d) => {
          distance = d;
          for (let i = 0, o = 0; i < coati.n; i += 3, o += 2) {
            place(coati.x[i], coati.y[i], end, spot);
            [pts[o], pts[o + 1]] = toScreen(held, spot[0], spot[1]);
          }
          return pts;
        },
        w,
        h,
        30,
      ) + 20;

    // The shutter goes once only the tail is left on the screen.
    const room = (26 - held.ax) / held.s + held.fx + TIGHT[0];
    let snap = GO + 200;
    for (; snap < end - 60; snap += 6) {
      place(TIP[0], TIP[1], snap, spot);
      if (spot[0] < room + 14) break;
    }
    const shot: Pt = [room, spot[1] + 14];
    const got: Dots = {
      x: new Float32Array(coati.n),
      y: new Float32Array(coati.n),
      r: new Float32Array(coati.n),
      n: 0,
    };
    for (let i = 0; i < coati.n; i++) {
      place(coati.x[i], coati.y[i], snap, spot);
      if (
        Math.abs(spot[0] - shot[0]) > TIGHT[0] - 5 ||
        Math.abs(spot[1] - shot[1]) > TIGHT[1] - 5
      )
        continue;
      got.x[got.n] = spot[0];
      got.y[got.n] = spot[1];
      got.r[got.n++] = coati.r[i];
    }
    const down = snap + PRINT_MS;

    const [fx, fy] = toScreen(held, shot[0], shot[1]);
    const trail = openTrail(
      w,
      h,
      GO + 110,
      end,
      (t) =>
        (
          [
            [230, 390, 110],
            [380, 330, 130],
            [530, 330, 130],
          ] as const
        ).flatMap(([x, y, r]) => {
          place(x, y, t, spot);
          return [...toScreen(held, spot[0], spot[1]), r * held.s];
        }),
      3.2,
      120,
      // The paper behind the picture stays until it goes.
      (x, y, reach) =>
        Math.abs(x - fx) < TIGHT[0] * held.s + reach &&
        Math.abs(y - fy) < TIGHT[1] * held.s + reach
          ? down
          : 0,
    );

    let time = 0;
    const bend = (x: number, y: number, out: Float64Array) =>
      place(x, y, time, out);
    return {
      duration: Math.max(end, trail.end, down + 150),
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        time = t;
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        trail.cut(p, t);
        if (t < end)
          p.part("rest", undefined, { warp: bend, halo: t > GO ? 1.2 : 0 });

        const show =
          smootherstep(seg(t, ACT + 60, HEARS)) *
          (1 - seg(t, down, down + 150));
        if (show <= 0) return;
        // It follows late, and only closes in at the end.
        const k = smootherstep(seg(t, GO + 90, snap));
        const shrink = easeIn(seg(t, GO - 60, snap), 1.8);
        const shut = seg(t, snap - 20, snap + 60);
        const half = [0, 1].map((i) => lerp(WIDE[i], TIGHT[i], shrink));
        const [x, y] = [lerp(440, shot[0], k), lerp(330, shot[1], k)];
        if (t >= snap) p.dots(got, undefined, { alpha: show });
        const width =
          2 + 1.6 * Math.sin(Math.PI * seg(t, snap - 20, snap + 170));
        const pen = { width, alpha: show, halo: 2 };
        const corner = (sx: number, sy: number): Pt => [
          x + sx * half[0],
          y + sy * half[1],
        ];
        // Four corners, which meet when the shutter goes.
        if (shut >= 1) {
          const all = [corner(-1, -1), corner(1, -1), corner(1, 1)];
          p.line([...all, corner(-1, 1), corner(-1, -1), corner(0, -1)], pen);
          return;
        }
        const arm = lerp(0.24, 1, smootherstep(shut));
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const [cx, cy] = corner(sx, sy);
          p.line(
            [
              [cx, cy - sy * half[1] * arm],
              [cx, cy],
              [cx - sx * half[0] * arm, cy],
            ],
            pen,
          );
        }
      },
    };
  },
});
