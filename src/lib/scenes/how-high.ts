import { commas } from "../plain-format";
import { ACT, defineScene, LEAVE } from "./engine";
import { finder } from "./finder";
import {
  backOut,
  chain,
  dotLine,
  type Dots,
  easeIn,
  easeOut,
  lerp,
  makeDots,
  merge,
  move,
  scale,
  screenGrid,
  seg,
  seeded,
  smootherstep,
  smoothstep,
  stipple,
  wakeHoles,
  wakeStep,
} from "./stage";

/**
 * How high: Mount Rainier cut through its summit, in bands of
 * 1,000 m from sea level. The cut sinks below sea level and climbs back out a
 * band at a time against the gauge, creeping into the last few hundred
 * metres while Narrow nature's red finder box closes on the summit; a flag
 * plants there as it locks on. Then sea level rises up the screen and the
 * page opens under it.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

/** The plate (stipple-plates' section_field for how-high-b), card units. */
const SEA = 563.4;
/** Card units per 1,000 m (1.9 times vertical exaggeration). */
const PER_KM = 93.37;
const GAUGE_RIGHT = 117;
const GAUGE_X = 92.6;
const SUMMIT = [473, 153.8] as const;
/** The summit's published height, m. */
// Rainier is 4,392 m; SUMMIT_FT is the published figure the label shows.
const _SUMMIT_M = 4392;
/** As the tiles draw it, m: how far the cut has to sink to be under the sea. */
const DRAWN_M = 4387;

const SINK_FROM = ACT;
const SINK_MS = 200;
const RISE_FROM = SINK_FROM + SINK_MS + 30;
const STEP_MS = 150;
const STEP_REST = 30;
const CREEP_FROM = RISE_FROM + 4 * (STEP_MS + STEP_REST);
const CREEP_MS = 440;
const LOCK_AT = CREEP_FROM + CREEP_MS;
const FIND_FROM = LOCK_AT - 680;
const LOCK_MS = 180;
const FLAG_FROM = LOCK_AT - 70;
const FLAG_MS = 260;
const OPEN_FROM = LOCK_AT + LOCK_MS;
const OPEN_MS = 520;
const GROW = 140;

interface Prep {
  flag: Dots;
}

/** The summit's height above sea level as it plays, m. */
function climbed(t: number): number {
  if (t < RISE_FROM) {
    const k = easeIn(seg(t, SINK_FROM, SINK_FROM + SINK_MS), 2);
    return lerp(DRAWN_M, -60, k);
  }
  if (t < CREEP_FROM) {
    const i = Math.min(3, Math.floor((t - RISE_FROM) / (STEP_MS + STEP_REST)));
    const at = RISE_FROM + i * (STEP_MS + STEP_REST);
    const k = backOut(seg(t, at, at + STEP_MS), 1.2);
    return lerp(i === 0 ? -60 : i * 1000, (i + 1) * 1000, k);
  }
  return lerp(
    4000,
    DRAWN_M,
    easeOut(seg(t, CREEP_FROM, CREEP_FROM + CREEP_MS), 3),
  );
}

/** Heights in feet: the bands' lines to the nearest 100 ft (the plate's bands
 * are 1,000 m apart until it's redrawn in feet), the summit as published. */
const label = (m: number, step = 100) =>
  `${commas(Math.round((m * 3.28084) / step) * step)} ft`;
/** Rainier's published height, 14,410 ft (USGS, NGVD 29). */
const SUMMIT_FT = "14,410 ft";

export default defineScene<Prep>({
  parts: [
    ["sea", (_x, y) => y > SEA - 3.5],
    ["gauge", (x) => x < GAUGE_RIGHT],
  ],

  prepare(_dots, r0) {
    const rand = seeded(41);
    const r = r0 * 0.95;
    // A flag on a short pole, its foot at the origin.
    const pole = dotLine(
      [
        [0, 0],
        [0, -48],
      ],
      r,
      1.9 * r,
      rand,
    );
    const pennant = stipple(
      (x, y) => (x >= 0 && Math.abs(y + 38) <= 10 * (1 - x / 30) ? 0.9 : 0),
      [0, -49, 31, -27],
      r0,
      rand,
    );
    return { flag: merge(pole, pennant) };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const held = ctx.stage;

    // Where the cut is, sunk below sea level: dots under the line are hidden.
    let dy = 0;
    const sink = (x: number, y: number, out: Float64Array) => {
      out[0] = x;
      out[1] = y + dy;
      out[2] = dy > 0.5 ? smootherstep((SEA - 2.5 - (y + dy)) / 3) : 1;
    };

    // Sea level rising up the screen opens the page under it.
    const grid = screenGrid(w, h, wakeStep(w, h));
    const levelAt = (t: number) =>
      lerp(h + 30, -30, smoothstep(seg(t, OPEN_FROM, OPEN_FROM + OPEN_MS)));
    const times = new Float32Array(grid.cols * grid.rows);
    for (let j = 0; j < grid.rows; j++) {
      // When the level passes this row: the ease, inverted by halving.
      const y = j * grid.step;
      let a = OPEN_FROM;
      let b = OPEN_FROM + OPEN_MS;
      for (let k = 0; k < 20; k++) {
        const m = (a + b) / 2;
        if (levelAt(m) > y) a = m;
        else b = m;
      }
      for (let i = 0; i < grid.cols; i++) times[j * grid.cols + i] = b;
    }
    const holes = new Float32Array(grid.cols * grid.rows * 3);
    const duration = OPEN_FROM + OPEN_MS + GROW + 10;
    const gap = 7;
    const n = Math.ceil(w / gap) + 2;
    const rand = seeded(43);
    const level = makeDots(
      Array.from({ length: n }, (_, i) => i * gap + (rand() - 0.5) * 1.5),
      Array.from({ length: n }, () => (rand() - 0.5) * 1.2),
      Array.from({ length: n }, () => 1.8 * (1 + 0.08 * (rand() - 0.5))),
    );

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(t < LEAVE ? ctx.lift(t) : held);
        const m = climbed(t);
        dy = ((DRAWN_M - m) / 1000) * PER_KM;
        p.part("rest", undefined, { warp: sink });
        p.part("gauge");
        p.part("sea");

        // The height it has reached, by the gauge, one band at a time.
        const step =
          t >= RISE_FROM && t < LOCK_AT ? Math.floor(m / 1000 + 0.02) : 0;
        if (step >= 1 && step <= 4) {
          const at = RISE_FROM + (step - 1) * (STEP_MS + STEP_REST);
          const on = smootherstep(seg(t, at + 40, at + 120));
          const off = 1 - smootherstep(seg(t, LOCK_AT - 120, LOCK_AT));
          p.label(label(step * 1000), GAUGE_X, SEA - step * PER_KM, {
            dx: -56,
            dy: -7,
            alpha: on * off,
          });
        }

        // The flag plants on the summit as the finder locks on.
        const pop = backOut(seg(t, FLAG_FROM, FLAG_FROM + FLAG_MS), 1.6);
        if (t >= FLAG_FROM)
          p.dots(
            prep.flag,
            chain(
              move(SUMMIT[0], SUMMIT[1] + 1),
              scale(1, Math.max(0.02, pop)),
            ),
            { halo: 1.4 },
          );
        const fade = 1 - smootherstep(seg(t, OPEN_FROM + 60, OPEN_FROM + 320));
        finder(
          p,
          SUMMIT[0],
          SUMMIT[1] - 16,
          t,
          FIND_FROM,
          LOCK_AT,
          SUMMIT_FT,
          fade,
          230,
        );

        if (t >= OPEN_FROM) {
          p.cut(holes, wakeHoles(times, grid, t, GROW, holes));
          // Sea level's line, riding the edge.
          const y = levelAt(t) + 6;
          p.dots(level, [1, 0, 0, 1, 0, y], {
            screen: true,
            alpha:
              1 -
              smootherstep(
                seg(t, OPEN_FROM + OPEN_MS - 160, OPEN_FROM + OPEN_MS),
              ),
          });
        }
      },
    };
  },
});
