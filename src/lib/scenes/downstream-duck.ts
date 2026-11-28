import { ACT, defineScene, LEAVE, type Painter } from "./engine";
import {
  backOut,
  type Cam,
  dotLine,
  type Dots,
  easeIn,
  exitDistance,
  lastOf,
  lerp,
  makeDots,
  merge,
  type Passing,
  screenGrid,
  seg,
  seeded,
  smootherstep,
  smoothstep,
  toScreen,
  wakeTimes,
} from "./stage";

/**
 * Downstream, option B: the wood duck (late winter 2026, Western Washington)
 * paddles off downstream, a V of ripples spreading behind it. Narrow
 * nature's red finder box closes in ahead of it and locks as its bill
 * drifts into the box, the duck holding a beat on the current first. Then it
 * shoots off with the current and the page opens in its wake, the way the
 * gourami's does.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const PADDLE_FROM = ACT;
const PADDLE_MS = 760;
/** How far it paddles before the lock, card units. */
const PADDLE = 80;
/** The V behind it: each arm this long at most, card units, in pieces that fade along it. */
const ARM = 320;
const PIECES = 8;
/** Half the V's angle on the water, seen from the side: a gentle spread. */
const SPREAD_V = 0.17;
const FIND_FROM = ACT + 90;
const LOCK = PADDLE_FROM + PADDLE_MS;
const LOCK_MS = 180;
/** Half the finder box once it's locked on, card units. */
const BOX = 40;
const BOX_FROM = 230;
const DART = LOCK + LOCK_MS + 150;
const DART_MS = 500;
/** The wake that opens the page, as the gourami's. */
const RIPPLE_EVERY = 16;
const SPREAD = 0.8;
const SPREAD_UP = 0.0011;
const ripple = (age: number) => SPREAD * age + SPREAD_UP * age * age;
const rippleAge = (d: number) =>
  (-SPREAD + Math.sqrt(SPREAD * SPREAD + 4 * SPREAD_UP * d)) / (2 * SPREAD_UP);
const CREST_GAP = 8;
const CREST_R = 2;

interface Prep {
  /** One arm of the V, pointing back from the origin, in pieces from the apex. */
  arm: Dots[];
}

export default defineScene<Prep>({
  prepare(_dots, r0) {
    const rand = seeded(31);
    // Short dashes of ripple, a pen line each, wavering a little.
    const pieces: Dots[] = [];
    const step = ARM / PIECES;
    for (let i = 0; i < PIECES; i++) {
      const dashes: Dots[] = [];
      for (let x = -i * step - 3; x > -(i + 1) * step; x -= 13 + 4 * rand()) {
        const y = (rand() - 0.5) * 3;
        const len = 6 + 4 * rand();
        dashes.push(
          dotLine(
            [
              [x, y],
              [x - len / 2, y - 0.8],
              [x - len, y + 0.4],
            ],
            r0,
            2 * r0,
            rand,
            0.1,
          ),
        );
      }
      pieces.push(merge(...dashes));
    }
    return { arm: pieces };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const duck = ctx.parts.rest;

    // The duck's outline on the plate: it faces right, sitting on the water.
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < duck.n; i++) {
      x0 = Math.min(x0, duck.x[i]);
      x1 = Math.max(x1, duck.x[i]);
      y0 = Math.min(y0, duck.y[i]);
      y1 = Math.max(y1, duck.y[i]);
    }
    const water = y1;
    const breast = x1 - 0.17 * (x1 - x0);
    const bill: [number, number] = [x1, y0 + 0.36 * (y1 - y0)];
    const mid = (x0 + x1) / 2;

    // It paddles off gently, eases to a drift on the current as the box
    // closes, then shoots away.
    let distance = 0;
    const paddle = (t: number) => {
      const u = seg(t, PADDLE_FROM, LOCK + 60);
      return (
        PADDLE *
        (u < 0.7
          ? smoothstep(u / 0.7) * 0.9
          : 0.9 + 0.1 * smoothstep((u - 0.7) / 0.3))
      );
    };
    const dart = (t: number) => easeIn(seg(t, DART, DART + DART_MS), 2.1);
    const swim = (t: number) => paddle(t) + distance * dart(t);
    // A bob from each stroke, and a lean forward as it sets off.
    const bob = (t: number) =>
      t < PADDLE_FROM
        ? 0
        : 2.2 *
          Math.sin((t - PADDLE_FROM) * 0.016) *
          smoothstep((t - PADDLE_FROM) / 120) *
          (1 - smoothstep(seg(t, LOCK - 200, LOCK)));
    const lean = (t: number) =>
      0.05 * smootherstep(seg(t, DART - 60, DART + 140));

    // The camera goes a little way with it and eases in, then holds still
    // while it shoots out of the picture.
    const follow = (t: number): Cam => {
      const k = lerp(1, 1.05, smootherstep(seg(t, ACT, LOCK + LOCK_MS)));
      const { stage } = ctx;
      return { ...stage, fx: stage.fx + 0.4 * paddle(t), s: stage.s * k };
    };
    const held = follow(DART);
    const cam = (t: number) => (t < LEAVE ? ctx.lift(t) : follow(t));

    const atNow = { dx: 0, dy: 0, lean: 0 };
    const pose = (x: number, y: number, out: Float64Array) => {
      out[0] = x + atNow.dx;
      // Leaning into it: the front lifts as it sets off.
      out[1] = y + atNow.dy - atNow.lean * (x - mid) * 0.35;
      out[2] = 1;
    };
    const setPose = (t: number) => {
      atNow.dx = swim(t);
      atNow.dy = bob(t);
      atNow.lean = lean(t);
    };

    // How far it has to go to be off the right of the screen.
    const last = DART + DART_MS;
    const ends = new Float64Array(duck.n * 2);
    setPose(last);
    for (let i = 0; i < duck.n; i++) {
      const [sx, sy] = toScreen(held, duck.x[i] + atNow.dx, duck.y[i]);
      ends[i * 2] = sx;
      ends[i * 2 + 1] = sy;
    }
    const pts = new Float64Array(duck.n * 2);
    distance =
      exitDistance(
        (k) => {
          for (let i = 0; i < duck.n; i++) {
            pts[i * 2] = ends[i * 2] + k * held.s;
            pts[i * 2 + 1] = ends[i * 2 + 1];
          }
          return pts;
        },
        w,
        h,
        40,
      ) + 10;

    // The V while it paddles: it opens from its breast as it gets going.
    const reachV = (t: number) =>
      Math.min(ARM, 30 + 2.2 * paddle(t) + 0.12 * Math.max(0, t - PADDLE_FROM));
    // Each crest of the V a little further back and out than the last.
    const CRESTS = [
      [0, 0, 1],
      [-26, 7, 0.75],
      [-52, 14, 0.5],
    ] as const;
    const armAt = (side: 1 | -1, t: number, crest: number) => {
      const [dx, dy] = CRESTS[crest];
      const x = breast + paddle(t) + dx;
      const a = side * SPREAD_V;
      return [
        Math.cos(a),
        Math.sin(a),
        -Math.sin(a),
        Math.cos(a),
        x,
        water - 2 + side * -dy + bob(t) * 0.4,
      ] as const;
    };

    // The wake that opens the page: ripples from its tail as it shoots off.
    const width = 0.3 * (y1 - y0) * held.s;
    const sources: Array<{ t: number; x: number; y: number }> = [];
    for (let at = DART + RIPPLE_EVERY; at <= last; at += RIPPLE_EVERY) {
      const [x, y] = toScreen(held, x0 + 40 + swim(at), water - 6);
      sources.push({ t: at, x, y });
    }
    const grid = screenGrid(w, h, 12);
    const passing: Passing[] = sources.map((s) => ({
      t: s.t,
      discs: [s.x, s.y, width],
    }));
    const covered = lastOf(wakeTimes(grid, passing, rippleAge)) + 40;
    const ring = new Float32Array(sources.length * 3);
    const holes = new Float32Array(sources.length * 3);
    const which = new Int32Array(sources.length);
    const crest = { x: [] as number[], y: [] as number[], r: [] as number[] };
    const duration = Math.max(covered, last);

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(cam(t));
        setPose(t);

        // The V: crests opening back from its breast, fading as they go.
        if (t > PADDLE_FROM) {
          const reach = reachV(t);
          const fade =
            smootherstep((t - PADDLE_FROM) / 120) *
            (1 - smootherstep(seg(t, DART, DART + 220)));
          // Only the near arm shows: the far one runs behind the duck.
          for (const side of [-1] as const)
            CRESTS.forEach(([dx, , weight], crest) => {
              const m = armAt(side, t, crest);
              const left = reach + dx * 1.6;
              for (let i = 0; i < PIECES; i++) {
                const from = (i / PIECES) * ARM;
                if (from > left) break;
                const showing = smootherstep((left - from) / (ARM / PIECES));
                p.dots(prep.arm[i], m, {
                  alpha:
                    fade * weight * showing * Math.pow(1 - i / PIECES, 1.1),
                });
              }
            });
        }

        // The wake that opens the page, the gourami's way.
        let live = 0;
        for (const s of sources) {
          if (s.t >= t) break;
          ring[live * 3] = s.x;
          ring[live * 3 + 1] = s.y;
          ring[live * 3 + 2] =
            width * smootherstep((t - s.t) / 60) + ripple(t - s.t);
          live++;
        }
        let open = 0;
        for (let i = 0; i < live; i++) {
          const x = ring[i * 3];
          const y = ring[i * 3 + 1];
          const r = ring[i * 3 + 2];
          let inner = false;
          for (let j = 0; j < live && !inner; j++) {
            const big = ring[j * 3 + 2];
            inner =
              big > r &&
              Math.hypot(x - ring[j * 3], y - ring[j * 3 + 1]) + r < big - 1;
          }
          if (inner) continue;
          holes[open * 3] = x;
          holes[open * 3 + 1] = y;
          holes[open * 3 + 2] = r;
          which[open++] = i;
        }
        if (open) {
          p.cut(holes, open);
          crest.x.length = crest.y.length = crest.r.length = 0;
          for (let o = 0; o < open; o++) {
            const i = which[o];
            const x0c = holes[o * 3];
            const y0c = holes[o * 3 + 1];
            const r = holes[o * 3 + 2];
            const age = t - sources[i].t;
            const size = CREST_R * (1 - smoothstep(age / 800));
            if (r < 3 || size < 0.3 || i % 2) continue;
            const n = Math.ceil((2 * Math.PI * r) / CREST_GAP);
            for (let k = 0; k < n; k++) {
              const a = (k / n) * Math.PI * 2;
              const x = x0c + Math.cos(a) * r;
              const y = y0c + Math.sin(a) * r;
              if (x < -4 || y < -4 || x > p.w + 4 || y > p.h + 4) continue;
              let inside = false;
              for (let j = 0; j < open && !inside; j++)
                if (
                  j !== o &&
                  Math.hypot(x - holes[j * 3], y - holes[j * 3 + 1]) <
                    holes[j * 3 + 2] - 1
                )
                  inside = true;
              if (inside) continue;
              crest.x.push(x);
              crest.y.push(y);
              crest.r.push(size);
            }
          }
          if (crest.x.length)
            p.dots(makeDots(crest.x, crest.y, crest.r), undefined, {
              screen: true,
              alpha: 1 - smootherstep(seg(t, duration - 180, duration)),
            });
        }

        p.part("rest", undefined, { warp: pose });

        // The finder: closing in ahead of it, locking as its bill drifts in.
        const find = seg(t, FIND_FROM, LOCK);
        if (find > 0) {
          const lock = seg(t, LOCK, LOCK + LOCK_MS);
          const pulse = 1 - 0.12 * Math.sin(Math.PI * lock);
          const half = lerp(BOX_FROM, BOX, backOut(find, 1.1)) * pulse;
          const alpha =
            smootherstep(find / 0.25) *
            (1 - smootherstep(seg(t, DART + 60, DART + 300)));
          const arm = Math.min(half * 0.45, 12 + half * 0.1);
          const X = bill[0] + paddle(LOCK) - 4;
          const Y = bill[1];
          for (const [sx, sy] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const cx = X + sx * half;
            const cy = Y + sy * half;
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
          if (tick > 0) {
            const inner = half * lerp(1, 0.45, smootherstep(lock));
            for (const [a, b] of [
              [0, -1],
              [1, 0],
              [0, 1],
              [-1, 0],
            ])
              p.line(
                [
                  [X + a * half, Y + b * half],
                  [X + a * inner, Y + b * inner],
                ],
                { width: 2, color: "red", alpha: tick, halo: 1.5 },
              );
            p.label("To the sea", X - half, Y + half, {
              dx: keepOn(p, "To the sea", X - half, Y + half),
              dy: 9,
              color: "red",
              alpha: tick,
            });
          }
        }
      },
    };
  },
});

/**
 * How far to nudge a label left so it stays on the screen: labels are drawn
 * from their top left, 11 px tracked type, about this wide.
 */
function keepOn(p: Painter, text: string, x: number, y: number, dx = 0) {
  const [sx] = p.screen(x, y);
  const wide = text.length * 7.4 + 10;
  return Math.min(dx, p.w - 6 - wide - sx);
}
