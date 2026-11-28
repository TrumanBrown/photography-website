import { ACT, defineScene, LEAVE, type Painter } from "./engine";
import {
  backOut,
  dotLine,
  type Dots,
  lastOf,
  lerp,
  move,
  type Passing,
  type Pt,
  screenGrid,
  seg,
  seeded,
  smootherstep,
  spring,
  stipple,
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/**
 * How high: a dotted height gauge draws up beside the pika's rocks, a little
 * flag runs up it, overshoots and wavers, and settles. Narrow nature's red
 * finder box closes in on it and locks on. Then a real land profile (the
 * first round's, through Paradise on Mount Rainier) sweeps across from west
 * to east, the way the game's answer does, and the page opens along it.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

/** The gauge, card units: right of the pika, standing on its stones. */
const GX = 812;
const BASE = 505;
const TOP = 78;
const TICK = 34;
/** Where the flag settles. */
const MARK = 150;

const GAUGE_FROM = ACT;
const GAUGE_MS = 300;
const CLIMB_FROM = ACT + 200;
const CLIMB_MS = 900;
const FIND_FROM = ACT + 420;
const LOCK_AT = FIND_FROM + 680;
const LOCK_MS = 180;
const SWEEP_FROM = LOCK_AT + LOCK_MS;
const SWEEP_MS = 460;
/** Half the finder box once it's locked on, card units. */
const BOX = 44;
const LABEL = "Spot on";
/** How fast the page opens out from the profile, px per ms, and each hole's growth. */
const SPREAD = 2.2;
const GROW = 140;

/**
 * The land through Paradise towards Mount Rainier, north to south, 10 km
 * either side, every 500 m (how-high.json, the first round), in metres.
 */
const PROFILE = [
  3140, 3480, 4010, 4160, 4270, 4380, 4170, 3920, 3630, 3300, 2890, 2640, 2460,
  2190, 1970, 1860, 1790, 1680, 1800, 1760, 1650, 1550, 1570, 1520, 1480, 1600,
  1770, 1780, 1510, 1460, 1440, 1500, 1440, 1120, 1200, 1150, 1200, 1280, 1160,
  1180, 1060,
];

interface Prep {
  pole: Dots;
  ticks: Dots[];
  flag: Dots;
  r: number;
}

/** Narrow nature's finder (globe.ts), closing on (x, y) and locking on with a label. */
export function finder(
  p: Painter,
  x: number,
  y: number,
  t: number,
  findFrom: number,
  lockAt: number,
  label: string,
  fade: number,
  from = 260,
) {
  const find = seg(t, findFrom, lockAt);
  if (find <= 0) return;
  const lock = seg(t, lockAt, lockAt + LOCK_MS);
  const pulse = 1 - 0.12 * Math.sin(Math.PI * lock);
  const half = lerp(from, BOX, backOut(find, 1.1)) * pulse;
  const alpha = smootherstep(find / 0.25) * fade;
  if (alpha <= 0) return;
  const arm = Math.min(half * 0.45, 12 + half * 0.1);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cx = x + sx * half;
    const cy = y + sy * half;
    p.line(
      [
        [cx, cy - sy * arm],
        [cx, cy],
        [cx - sx * arm, cy],
      ],
      { width: 2.5, color: "red", alpha, halo: 2 },
    );
  }
  const tick = smootherstep(lock / 0.6) * alpha;
  if (tick <= 0) return;
  const inner = half * lerp(1, 0.45, smootherstep(lock));
  for (const [a, b] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ])
    p.line(
      [
        [x + a * half, y + b * half],
        [x + a * inner, y + b * inner],
      ],
      { width: 2, color: "red", alpha: tick, halo: 1.5 },
    );
  p.label(label, x - half, y + half, { dy: 9, color: "red", alpha: tick });
}

export default defineScene<Prep>({
  prepare(_dots, r0) {
    const rand = seeded(29);
    const r = r0 * 0.95;
    // Bottom to top, so the gauge can draw up a dot at a time.
    const pole = dotLine(
      [
        [GX, BASE],
        [GX, TOP],
      ],
      r,
      1.9 * r,
      rand,
    );
    const ticks: Dots[] = [];
    for (let y = BASE, i = 0; y >= TOP - 1; y -= (BASE - TOP) / 10, i++)
      ticks.push(
        dotLine(
          [
            [GX - 2, y],
            [GX - (i % 5 ? TICK * 0.5 : TICK), y],
          ],
          r,
          1.9 * r,
          rand,
        ),
      );
    // A pennant on the pole, its tip pointing out at the height.
    const flag = stipple(
      (x, y) => (x >= 0 && Math.abs(y) <= 17 * (1 - x / 46) ? 0.9 : 0),
      [0, -18, 47, 18],
      r0,
      rand,
    );
    return { pole, ticks, flag, r };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const held = ctx.stage;
    // The flag runs up from the stones, past the mark, and settles on it.
    const flagY = (t: number) =>
      lerp(
        BASE - 10,
        MARK,
        spring(seg(t, CLIMB_FROM, CLIMB_FROM + CLIMB_MS), 2, 0.3),
      );

    // The profile, across the whole screen, high on the left like the game's.
    const lo = Math.min(...PROFILE);
    const hi = Math.max(...PROFILE);
    const line: Pt[] = PROFILE.map((m, i) => [
      lerp(-24, w + 24, i / (PROFILE.length - 1)),
      lerp(h * 0.72, h * 0.3, (m - lo) / (hi - lo)),
    ]);
    const pen = dotLine(line, 2.1, 5.2, seeded(31), 0.2);
    const order = Float32Array.from({ length: pen.n }, (_, i) => pen.x[i]);
    const tip = (u: number): Pt => {
      const x = lerp(-24, w + 24, u);
      const k = Math.min(
        PROFILE.length - 1.0001,
        Math.max(0, u * (PROFILE.length - 1)),
      );
      const i = Math.floor(k);
      return [x, lerp(line[i][1], line[i + 1][1], k - i)];
    };
    const sweep = (t: number) =>
      smootherstep(seg(t, SWEEP_FROM, SWEEP_FROM + SWEEP_MS));

    // The page opens out from the profile as it's drawn.
    const grid = screenGrid(w, h, wakeStep(w, h));
    const passing: Passing[] = [];
    for (let at = SWEEP_FROM; at <= SWEEP_FROM + SWEEP_MS; at += 16) {
      const [x, y] = tip(sweep(at));
      passing.push({ t: at, discs: [x, y, 10] });
    }
    const times = wakeTimes(grid, passing, (d) => 30 + d / SPREAD);
    const holes = new Float32Array(grid.cols * grid.rows * 3);
    const duration = lastOf(times) + GROW + 10;

    const drawn: Dots = {
      x: new Float32Array(pen.n),
      y: new Float32Array(pen.n),
      r: new Float32Array(pen.n),
      n: 0,
    };
    const fade = (t: number) =>
      1 - smootherstep(seg(t, SWEEP_FROM, SWEEP_FROM + 260));
    const [fx, fy] = [GX + 14, MARK];

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        p.part("rest");

        // The gauge draws up from the stones, its ticks out as it reaches them.
        const up = smootherstep(seg(t, GAUGE_FROM, GAUGE_FROM + GAUGE_MS));
        if (up > 0) {
          const reach = lerp(BASE, TOP, up);
          let n = 0;
          while (n < prep.pole.n && prep.pole.y[n] >= reach) n++;
          p.dots({ ...prep.pole, n }, undefined, { halo: 1.2 });
          prep.ticks.forEach((tick, i) => {
            const y = lerp(BASE, TOP, i / (prep.ticks.length - 1));
            const shown = smootherstep((y - reach) / 30);
            if (shown > 0) p.dots(tick, undefined, { alpha: shown, halo: 1.2 });
          });
        }
        // The flag, with its tip at its height.
        const out = smootherstep(seg(t, CLIMB_FROM - 60, CLIMB_FROM + 80));
        if (out > 0)
          p.dots(prep.flag, move(GX + 1, flagY(t)), {
            alpha: out,
            halo: 1.4,
          });

        // The answer: a red line across the gauge as the finder locks on.
        const lock = smootherstep(seg(t, LOCK_AT, LOCK_AT + LOCK_MS));
        if (lock > 0)
          p.line(
            [
              [GX - TICK - 6, MARK],
              [GX + 4, MARK],
            ],
            { width: 2, color: "red", alpha: lock * fade(t), halo: 1.5 },
          );
        finder(p, fx, fy, t, FIND_FROM, LOCK_AT, LABEL, fade(t), 200);

        if (t >= SWEEP_FROM) {
          p.cut(holes, wakeHoles(times, grid, t, GROW, holes));
          // The profile's pen, drawn on as far as the sweep has got.
          const x = tip(sweep(t))[0];
          let n = 0;
          for (let i = 0; i < pen.n; i++)
            if (order[i] <= x) {
              drawn.x[n] = pen.x[i];
              drawn.y[n] = pen.y[i];
              drawn.r[n] = pen.r[i];
              n++;
            }
          drawn.n = n;
          p.dots(drawn, undefined, {
            screen: true,
            alpha: 1 - smootherstep(seg(t, duration - 220, duration - 20)),
          });
        }
      },
    };
  },
});
