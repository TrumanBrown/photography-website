import { ACT, defineScene, LEAVE } from "./engine";
import {
  along,
  type Cam,
  camLerp,
  chain,
  clamp01,
  type Dots,
  easeIn,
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
  turn,
} from "./stage";

/**
 * Trollstigen: a small red car drives up the road, round the hairpin at the
 * top and back down toward you, and the camera goes in on it as the drawing
 * clears off the real road.
 *
 * It all plays over the page, after the hold (see engine.ts).
 */

/** The road on the plate, up one side of the hairpin and down the other. */
const ROAD: Pt[] = [
  [216, 604],
  [262, 540],
  [306, 488],
  [344, 430],
  [374, 380],
  [396, 332],
  [424, 296],
  [448, 268],
  [464, 250],
  [476, 250],
  [484, 268],
  [496, 296],
  [522, 344],
  [546, 402],
  [566, 452],
  [586, 502],
  [602, 548],
];
const FAR = 250;
const NEAR = 604;

const APPEAR = ACT;
const GO = ACT + 40;
const GO_MS = 1240;
const RUSH = GO + GO_MS - 140;
const RUSH_MS = 540;
const RUSH_ZOOM = 6;
const RUSH_BLUR = 12;

/** The car end on, wheels on the ground at the origin. */
const BODY: Pt[] = [
  [-17, -4],
  [-17, -14],
  [-13, -17],
  [-9, -27],
  [9, -27],
  [13, -17],
  [17, -14],
  [17, -4],
];
const GLASS: Pt[] = [
  [-10.5, -17.5],
  [-7.6, -25],
  [7.6, -25],
  [10.5, -17.5],
];

interface Prep {
  body: Dots;
  dark: Dots;
  lamps: Dots;
}

export default defineScene<Prep>({
  prepare(_dots, r0) {
    const rand = seeded(63);
    const r = r0 * 0.72;
    const wheel = (x: number, y: number) =>
      Math.abs(Math.abs(x) - 12.5) < 3 && y > -5 && y < 1;
    const lamp = (x: number, y: number) =>
      Math.hypot(Math.abs(x) - 12, y + 11) < 2.6;
    return {
      body: stipple(
        (x, y) =>
          inPoly(BODY, x, y) && !inPoly(GLASS, x, y) && !lamp(x, y) ? 1 : 0,
        [-18, -28, 18, -3],
        r,
        rand,
      ),
      dark: stipple(
        (x, y) => (inPoly(GLASS, x, y) || wheel(x, y) ? 1 : 0),
        [-18, -28, 18, 1],
        r,
        rand,
      ),
      lamps: stipple(
        (x, y) => (lamp(x, y) ? 0.5 : 0),
        [-16, -15, 16, -7],
        r,
        rand,
      ),
    };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const base = ctx.lift(LEAVE);
    // Away it goes, easing round the hairpin, and faster coming back.
    const drove = (t: number) => {
      const u = seg(t, GO, GO + GO_MS + 200);
      return clamp01(u + 0.055 * Math.sin(u * Math.PI * 2 - 0.35) + 0.019);
    };
    const start = drove(GO);
    const where = (t: number) =>
      along(ROAD, clamp01((drove(t) - start) / (1 - start)));
    /** The road's further off the higher it is on the plate. */
    const near = (y: number) => clamp01((y - FAR) / (NEAR - FAR));
    const carAt = (t: number): Mat => {
      const { x, y } = where(t);
      const back = (drove(t) - start) / (1 - start) > 0.52;
      const k = lerp(1, back ? 2.6 : 2.1, near(y));
      const jolt = 0.5 * Math.sin(t * 0.06) * k;
      const pop = smootherstep(seg(t, APPEAR, APPEAR + 140));
      const lean = 0.16 * Math.sin(Math.PI * clamp01((drove(t) - 0.4) / 0.2));
      return chain(move(x, y + jolt), turn(lean), scale(k * lerp(0.5, 1, pop)));
    };
    const look = (t: number): Cam => {
      const { x, y } = where(t);
      const close: Cam = {
        ax: w / 2,
        ay: h * 0.56,
        fx: x,
        fy: y - 16,
        s: base.s * 1.7,
      };
      return camLerp(
        ctx.lift(t),
        close,
        0.8 * smootherstep(seg(t, GO + 80, RUSH)),
      );
    };
    const held = look(RUSH);
    const rush = (t: number): Cam => {
      const u = seg(t, RUSH, RUSH + RUSH_MS);
      const { x, y } = where(t);
      const from = where(RUSH);
      const [cx, cy] = toScreen(held, from.x, from.y - 18);
      const glide = smootherstep(u / 0.7);
      return {
        ax: lerp(cx, w / 2, glide),
        ay: lerp(cy, h * 0.56, glide),
        fx: x,
        fy: y - 18,
        s: held.s * Math.pow(RUSH_ZOOM, easeIn(u, 1.25)),
      };
    };

    return {
      duration: RUSH + RUSH_MS,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(t < LEAVE ? ctx.lift(t) : t < RUSH ? look(t) : rush(t));
        const u = seg(t, RUSH, RUSH + RUSH_MS);
        p.look({
          opacity: 1 - smootherstep(seg(u, 0.3, 1)),
          blur: RUSH_BLUR * easeIn(u, 1.5),
        });
        p.part("rest");
        const shown = smootherstep(seg(t, APPEAR, APPEAR + 120));
        if (shown <= 0) return;
        const m = carAt(t);
        const back = (drove(t) - start) / (1 - start) > 0.52;
        p.dots(prep.body, m, { alpha: shown, halo: 1.6, pass: "halo" });
        p.dots(prep.dark, m, { alpha: shown, halo: 1.6, pass: "halo" });
        // A heavier pen than the hill's, so it's red and not pink.
        p.dots(prep.body, m, {
          alpha: shown,
          color: "red",
          pass: "ink",
          size: 1.5,
        });
        p.dots(prep.dark, m, { alpha: shown, pass: "ink", size: 1.4 });
        // Its tail lights going away, and paper for headlights coming back.
        if (!back)
          p.dots(prep.lamps, m, { alpha: shown, color: "red", pass: "ink" });
      },
    };
  },
});
