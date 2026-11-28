import { ACT, defineScene, LEAVE } from "./engine";
import { dottedLine, finder, LOCK_MS, warmLabels } from "./out-of-place-kit";
import {
  apply,
  chain,
  easeIn,
  exitDistance,
  lastOf,
  type Mat,
  move,
  type Passing,
  type Pt,
  screenGrid,
  seg,
  smootherstep,
  smoothstep,
  toScreen,
  turn,
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/**
 * Out of place, option B: the Baird's tapir from Costa Rica, nose to the
 * ground, sniffing. Narrow nature's red finder box closes in and locks on it
 * ("Stowaway"); the tapir throws its head up, caught, and trots off the
 * left of the screen, legs swinging, leaving a dotted line along the ground.
 * The hobby page opens in its wake.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const DEG = Math.PI / 180;

/** The head and trunk, hanging to the ground on the left; and the rest of the tapir. */
const HEAD: Pt[] = [
  [212, 244],
  [252, 240],
  [288, 252],
  [292, 292],
  [264, 332],
  [250, 362],
  [238, 396],
  [222, 426],
  [202, 452],
  [180, 474],
  [146, 474],
  [144, 440],
  [156, 395],
  [174, 350],
  [194, 304],
  [208, 270],
];
const BODY: Pt[] = [
  [288, 244],
  [330, 186],
  [420, 146],
  [520, 104],
  [580, 88],
  [652, 104],
  [704, 148],
  [732, 220],
  [732, 300],
  [716, 330],
  [716, 428],
  [668, 428],
  [650, 344],
  [622, 334],
  [616, 478],
  [556, 478],
  [544, 352],
  [500, 346],
  [486, 466],
  [436, 466],
  [426, 362],
  [372, 392],
  [344, 506],
  [246, 506],
  [266, 412],
  [262, 334],
  [292, 292],
];
/** The head swings up about where it meets the neck. */
const NAPE = [278, 258] as const;
/** Where the legs leave the body: they swing about this line. */
const HIPS_Y = 340;
/** Front legs are left of this, hind legs right of it. */
const MIDDLE_X = 520;
/** The finder's box round the tapir. */
const BOX = [440, 300, 312, 226] as const;

const FIND_FROM = ACT;
const LOCK = ACT + 480;
const STARTLE = LOCK + 40;
const STARTLE_MS = 190;
const BOLT = LOCK + LOCK_MS + 150;
const RUN_MS = 640;
/** Strides a second, as scene time, and how far each leg swings. */
const STRIDE_MS = 300;
const SWING = 0.5;
const GROW = 140;
const SPREAD = 2.4;

export default defineScene({
  parts: [
    ["head", [HEAD]],
    ["tapir", [BODY]],
  ],

  start(ctx) {
    const { w, h } = ctx;
    const held = ctx.lift(LEAVE);

    const lift = (t: number) =>
      smootherstep(seg(t, STARTLE, STARTLE + STARTLE_MS)) *
      (1 - 0.35 * smootherstep(seg(t, BOLT + 60, BOLT + 260)));
    const run = (t: number) => seg(t, BOLT, BOLT + RUN_MS);
    let distance = 0;
    // A small crouch as it's caught, then off to the left, bobbing with
    // each stride.
    const bodyAt = (t: number): Mat => {
      const u = run(t);
      const d = distance * easeIn(u, 1.35);
      const going = smootherstep(seg(t, BOLT, BOLT + 120));
      const phase = ((t - BOLT) / STRIDE_MS) * 2 * Math.PI;
      const bob = -6 * Math.abs(Math.sin(phase)) * going;
      const rock = 2.5 * DEG * Math.sin(phase) * going;
      const crouch =
        5 *
        smootherstep(seg(t, STARTLE, STARTLE + 120)) *
        (1 - smootherstep(seg(t, BOLT, BOLT + 100)));
      return chain(move(-d, bob + crouch), turn(-rock, 470, 300));
    };

    let body: Mat = bodyAt(0);
    let swing = 0;
    let phase = 0;
    // The legs swing about the hips, front and hind out of step.
    const legs = (x: number, y: number, out: Float64Array) => {
      let px = x;
      if (swing > 0 && y > HIPS_Y) {
        const side = x < MIDDLE_X ? 0 : Math.PI;
        px += (y - HIPS_Y) * SWING * swing * Math.sin(phase + side);
      }
      out[0] = body[0] * px + body[2] * y + body[4];
      out[1] = body[1] * px + body[3] * y + body[5];
      out[2] = 1;
    };
    // The head turns up about its nape, less toward the nape so it never parts.
    let tilt = 0;
    const head = (x: number, y: number, out: Float64Array) => {
      const k = smoothstep(Math.hypot(x - NAPE[0], y - NAPE[1]) / 50);
      const a = tilt * k;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const dx = x - NAPE[0];
      const dy = y - NAPE[1];
      const hx = NAPE[0] + c * dx - s * dy;
      const hy = NAPE[1] + s * dx + c * dy;
      out[0] = body[0] * hx + body[2] * hy + body[4];
      out[1] = body[1] * hx + body[3] * hy + body[5];
      out[2] = 1;
    };
    // Sniffing the ground while the box closes in.
    const sniff = (t: number) =>
      3 *
      DEG *
      Math.sin(((t - ACT) / 520) * 2 * Math.PI) *
      smootherstep(seg(t, ACT, ACT + 160)) *
      (1 - smootherstep(seg(t, STARTLE - 60, STARTLE)));
    const pose = (t: number) => {
      body = bodyAt(t);
      tilt = 30 * DEG * lift(t) + sniff(t);
      swing = smootherstep(seg(t, BOLT, BOLT + 140));
      phase = ((t - BOLT) / STRIDE_MS) * 2 * Math.PI;
    };

    const onScreen = (m: Mat, x: number, y: number) => {
      const [X, Y] = apply(m, x, y);
      return toScreen(held, X, Y);
    };
    const end = BOLT + RUN_MS;
    const tapir = ctx.parts.tapir;
    const snout = ctx.parts.head;
    const pts = new Float64Array((tapir.n + snout.n) * 2);
    const bent = new Float64Array(3);
    distance =
      exitDistance(
        (k) => {
          distance = k;
          pose(end);
          let o = 0;
          for (let i = 0; i < tapir.n; i++, o += 2) {
            legs(tapir.x[i], tapir.y[i], bent);
            [pts[o], pts[o + 1]] = toScreen(held, bent[0], bent[1]);
          }
          for (let i = 0; i < snout.n; i++, o += 2) {
            head(snout.x[i], snout.y[i], bent);
            [pts[o], pts[o + 1]] = toScreen(held, bent[0], bent[1]);
          }
          return pts;
        },
        w,
        h,
        30,
      ) + 20;

    // Its trail along the ground, from where it stood.
    const path: Pt[] = [];
    const when: number[] = [];
    for (let s = BOLT; s <= end + 1; s += 10) {
      path.push(apply(bodyAt(s), 560, 500));
      when.push(s);
    }
    const line = dottedLine(path, when, 15, ctx.r0 * 1.15);
    const shown = { ...line.dots, n: 0 };

    const grid = screenGrid(w, h, wakeStep(w, h));
    const passing: Passing[] = [];
    for (let s = BOLT + 60; s <= end; s += 30) {
      const m = bodyAt(s);
      const discs: number[] = [];
      for (const [x, y, r] of [
        [210, 380, 60],
        [380, 290, 110],
        [560, 250, 125],
        [660, 320, 75],
        [460, 430, 65],
      ] as const) {
        const [X, Y] = onScreen(m, x, y);
        discs.push(X, Y, r * held.s);
      }
      passing.push({ t: s, discs });
    }
    pose(0);
    const times = wakeTimes(grid, passing, (d) => 40 + d / SPREAD, 50);
    const holes = new Float32Array(grid.cols * grid.rows * 3);
    const duration = Math.max(end, lastOf(times) + GROW);

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        if (t < BOLT) warmLabels(p, [], ["Stowaway"]);
        pose(t);
        const running = t >= BOLT;
        p.part("rest", undefined, {
          alpha: 1 - 0.45 * smootherstep(seg(t, BOLT + 40, BOLT + 360)),
        });
        if (running) p.cut(holes, wakeHoles(times, grid, t, GROW, holes));
        const trail = 1 - smootherstep(seg(t, end - 200, end));
        if (running && trail > 0) {
          let n = 0;
          while (n < line.at.length && line.at[n] <= t) n++;
          shown.n = n;
          p.dots(shown, undefined, { alpha: trail, halo: 1.4 });
        }
        const moved = t > ACT;
        if (moved) {
          p.part("tapir", undefined, {
            warp: legs,
            halo: running ? 1.2 : 0,
          });
          p.part("head", undefined, { warp: head, halo: running ? 1.2 : 0 });
        } else {
          p.part("tapir");
          p.part("head");
        }
        finder(p, t, {
          from: FIND_FROM,
          lock: LOCK,
          box: BOX,
          wide: 1.3,
          label: "Stowaway",
          m: body,
          fade: 1 - smootherstep(seg(t, BOLT + 20, BOLT + 180)),
        });
      },
    };
  },
});
