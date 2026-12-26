import rivers from "./downstream-rivers.json";
import { ACT, defineScene, LEAVE, LIFT_MS, type Painter } from "./engine";
import {
  backOut,
  type Cam,
  closer,
  dotLine,
  dotRing,
  type Dots,
  easeIn,
  ID,
  lastOf,
  lerp,
  type Mat,
  merge,
  move,
  type Passing,
  type Pt,
  scale,
  screenGrid,
  seg,
  seeded,
  smootherstep,
  smoothstep,
  stipple,
  toScreen,
  turn,
  chain,
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/**
 * Downstream: a raindrop hangs over the far tip of the Missouri while the
 * plate lifts, falls and splashes, then races down the Missouri and the
 * Mississippi, each big river lighting up as the drop passes its mouth, and
 * slows into the Gulf of Mexico, where Narrow nature's red finder box locks
 * on the mouth. The page opens as the river widens into the sea: from the
 * mouth, up the main stem and out along every branch.
 *
 * The plate is drawn from public-domain data (stipple-plates `rivers.py`),
 * and so is this: downstream-rivers.json has the drop's path in plate units,
 * the waters it runs through and the rivers that join it.
 */

const flat = (a: readonly number[]): Pt[] => {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < a.length; i += 2) out.push([a[i], a[i + 1]]);
  return out;
};
const PATH = flat(rivers.path.p);
/** Plate units along the path from the headwater, and its width there. */
const ALONG = rivers.path.s;
const WIDE = rivers.path.w;
const TOTAL = ALONG[ALONG.length - 1];
const MOUTH = rivers.mouth as unknown as Pt;
const TIP = PATH[0];
const TRIBS = rivers.tribs.map((t) => ({
  at: t.at,
  lines: t.lines.map(flat),
}));
/** The waters it runs through, long enough to read as it passes. */
const NAMES = rivers.names
  .map(([at, name], i, all) => ({
    from: at as number,
    to: i + 1 < all.length ? (all[i + 1][0] as number) : TOTAL,
    text: `${name} River`,
  }))
  .filter((n) => n.to - n.from > 0.15 * TOTAL);

/** Plate units: how high the drop hangs over the tip, and its height. */
const HANG = 100;
const DROP = 46;

const FORM_FROM = 140;
const FALL_FROM = ACT;
const FALL_MS = 190;
const LAND = FALL_FROM + FALL_MS;
const RUN_FROM = LAND + 40;
const RUN_MS = 960;
const ARRIVE = RUN_FROM + RUN_MS;
/** The finder closes in over the run's last stretch, as on the globe. */
const FIND_FROM = ARRIVE - 680;
const LOCK_MS = 180;
const OPEN_FROM = ARRIVE + LOCK_MS + 160;
/** Half the finder box once it's locked on, card units. */
const BOX = 40;
const BOX_FROM = 250;
/** How fast the river widens back up the main stem, ms per plate unit. */
const UP = 0.26;
const GROW = 140;
/** The sea's spread: px a ripple has grown `age` ms after it starts. */
const SPREAD = 0.9;
const SPREAD_UP = 0.0012;
const spreadAge = (d: number) =>
  (-SPREAD + Math.sqrt(SPREAD * SPREAD + 4 * SPREAD_UP * d)) / (2 * SPREAD_UP);

/* ------------------------------------------- the rivers, on a coarse grid */

const CELL = 2;
const GW = Math.ceil(880 / CELL);
const GH = Math.ceil(660 / CELL);
/** 0 elsewhere, 1 on the drop's path, 2 + i on the i-th river that joins it. */
let which: Uint8Array | null = null;
/** Plate units from the headwater, for a dot on the path. */
let along: Float32Array | null = null;

function grid() {
  if (which && along) return { which, along };
  which = new Uint8Array(GW * GH);
  along = new Float32Array(GW * GH);
  const stamp = (x: number, y: number, r: number, label: number, s: number) => {
    const x0 = Math.max(0, Math.floor((x - r) / CELL));
    const x1 = Math.min(GW - 1, Math.floor((x + r) / CELL));
    const y0 = Math.max(0, Math.floor((y - r) / CELL));
    const y1 = Math.min(GH - 1, Math.floor((y + r) / CELL));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        const cx = (i + 0.5) * CELL - x;
        const cy = (j + 0.5) * CELL - y;
        if (cx * cx + cy * cy > r * r) continue;
        const k = j * GW + i;
        if (label === 1) {
          if (which![k] !== 1) along![k] = s;
          which![k] = 1;
        } else if (!which![k]) which![k] = label;
      }
  };
  const walk = (
    pts: Pt[],
    width: (i: number) => number,
    label: number,
    s0: (i: number) => number,
  ) => {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
      for (let k = 0; k <= n; k++) {
        const f = k / n;
        stamp(
          lerp(ax, bx, f),
          lerp(ay, by, f),
          lerp(width(i - 1), width(i), f),
          label,
          lerp(s0(i - 1), s0(i), f),
        );
      }
    }
  };
  walk(
    PATH,
    (i) => WIDE[i] / 2 + 2.4,
    1,
    (i) => ALONG[i],
  );
  TRIBS.forEach((t, n) => {
    for (const line of t.lines)
      walk(
        line,
        () => 3.4,
        2 + n,
        () => 0,
      );
  });
  return { which, along };
}

const labelAt = (x: number, y: number) => {
  const i = Math.floor(x / CELL);
  const j = Math.floor(y / CELL);
  if (i < 0 || j < 0 || i >= GW || j >= GH) return 0;
  return grid().which[j * GW + i];
};
const alongAt = (x: number, y: number) => {
  const i = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL)));
  const j = Math.max(0, Math.min(GH - 1, Math.floor(y / CELL)));
  return grid().along[j * GW + i];
};

/** Where the drop is `s` plate units down, and which way it's heading. */
function onPath(s: number): { x: number; y: number; angle: number } {
  const at = (v: number): Pt => {
    const c = Math.max(0, Math.min(TOTAL, v));
    let i = 1;
    while (i < ALONG.length - 1 && ALONG[i] < c) i++;
    const f = (c - ALONG[i - 1]) / Math.max(1e-6, ALONG[i] - ALONG[i - 1]);
    return [
      lerp(PATH[i - 1][0], PATH[i][0], f),
      lerp(PATH[i - 1][1], PATH[i][1], f),
    ];
  };
  const [x, y] = at(s);
  const [ax, ay] = at(s - 10);
  const [bx, by] = at(s + 10);
  return { x, y, angle: Math.atan2(by - ay, bx - ax) };
}

interface Prep {
  drop: Dots;
  bead: Dots;
  rings: Dots[];
  sea: Dots;
}

/**
 * A raindrop `size` units tall, point up, centred on its round end: a pen
 * outline round a stippled body with a glint left bare on paper, lit
 * instead on scratchboard, so it reads as water in both.
 */
function raindrop(size: number, r0: number, dark: boolean, rand: () => number) {
  const R = size * 0.36;
  const top = -size + R;
  const half = (y: number) =>
    y >= 0
      ? Math.sqrt(Math.max(0, R * R - y * y))
      : R * Math.pow(Math.max(0, (y - top) / -top), 1.3);
  const rim: Pt[] = [];
  for (let k = 0; k <= 48; k++) {
    const y = lerp(top, R, k / 48);
    rim.push([half(y), y]);
  }
  for (let k = 48; k >= 0; k--) {
    const y = lerp(top, R, k / 48);
    rim.push([-half(y), y]);
  }
  const outline = dotLine(rim, r0, 2 * r0, rand, 0.1);
  const glint = (x: number, y: number) =>
    Math.hypot((x + R * 0.38) / (0.2 * R), (y + R * 0.05) / (0.4 * R)) < 1;
  const body = stipple(
    (x, y) => {
      const inside = Math.abs(x) < half(y) - 2.2 * r0 && y > top + 3 * r0;
      if (!inside) return 0;
      if (glint(x, y)) return dark ? 0.95 : 0;
      return dark ? 0.32 : 0.6;
    },
    [-R, top, R, R],
    r0,
    rand,
  );
  return merge(outline, body);
}

export default defineScene<Prep>({
  parts: [
    ["path", (x, y) => labelAt(x, y) === 1],
    ...TRIBS.map(
      (_, n) =>
        [`t${n}`, (x: number, y: number) => labelAt(x, y) === 2 + n] as const,
    ),
  ],

  prepare(_dots, r0, dark) {
    const rand = seeded(23);
    return {
      drop: raindrop(DROP, r0, dark, rand),
      bead: raindrop(DROP * 0.55, r0, dark, rand),
      rings: [9, 15, 22].map((size) =>
        dotRing(0, 0, size, r0 * 0.95, r0 * 2.4, rand),
      ),
      sea: dotRing(0, 0, 18, r0 * 0.95, r0 * 2.4, rand),
    };
  },

  start(ctx, prep) {
    const { w, h } = ctx;

    // The camera eases in on the mouth as the drop runs, then holds.
    const push = (t: number): Cam =>
      closer(
        ctx.stage,
        lerp(1, 1.07, smootherstep(seg(t, ACT, ARRIVE + LOCK_MS))),
        MOUTH[0],
        MOUTH[1],
      );
    const held = push(OPEN_FROM);
    const cam = (t: number) => (t < LEAVE ? ctx.lift(t) : push(t));

    // The run: off quickly, then slowing right down into the mouth.
    const run = (t: number) => {
      const u = seg(t, RUN_FROM, ARRIVE);
      return TOTAL * (1 - Math.pow(1 - u, 2.4)) * smoothstep(u / 0.06 + 0.4);
    };
    const speed = (t: number) => (run(t + 8) - run(t - 8)) / 16;

    // The page opens from the mouth, back up the main stem and along the
    // rivers that join it, and spreads out over the sea.
    const gridW = screenGrid(w, h, wakeStep(w, h));
    const passing: Passing[] = [];
    const [mx, my] = toScreen(held, MOUTH[0], MOUTH[1]);
    passing.push({ t: OPEN_FROM, discs: [mx, my, 10 * held.s] });
    for (let i = 0; i < PATH.length; i += 2) {
      const [x, y] = toScreen(held, PATH[i][0], PATH[i][1]);
      passing.push({
        t: OPEN_FROM + (TOTAL - ALONG[i]) * UP,
        discs: [x, y, (WIDE[i] / 2 + 3) * held.s],
      });
    }
    for (const trib of TRIBS) {
      const join = onPath(trib.at);
      for (const line of trib.lines)
        for (const [x, y] of line) {
          const [sx, sy] = toScreen(held, x, y);
          passing.push({
            t:
              OPEN_FROM +
              (TOTAL - trib.at + Math.hypot(x - join.x, y - join.y)) * UP,
            discs: [sx, sy, 3 * held.s],
          });
        }
    }
    const times = wakeTimes(gridW, passing, spreadAge);
    const holes = new Float32Array(gridW.cols * gridW.rows * 3);
    const duration = lastOf(times) + GROW;

    let head = 0;
    let done = 0;
    const lit = (x: number, y: number, out: Float64Array) => {
      out[0] = x;
      out[1] = y;
      const behind = head - alongAt(x, y);
      // Behind the drop the river stays lit; right behind it, brightest.
      const on = smoothstep((behind + 6) / 14);
      out[2] =
        1 +
        on * (0.28 + 0.32 * Math.exp(-Math.max(0, behind) / 50)) * (1 - done);
      out[2] += 0.28 * done;
    };

    const dropAt = (
      x: number,
      y: number,
      k: number,
      sx = 1,
      sy = 1,
      a = 0,
    ): Mat => chain(move(x, y), turn(a), scale(k * sx, k * sy));

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(cam(t));
        head = run(t);
        done = smootherstep(seg(t, ARRIVE - 60, ARRIVE + 160));

        p.part("rest");
        // Each big river that joins lights up as the drop passes its mouth,
        // then stays a touch brighter.
        TRIBS.forEach((trib, n) => {
          const since = head - trib.at;
          const flash =
            since <= 0 ? 0 : Math.exp(-since / 140) * smoothstep(since / 12);
          const after = smoothstep(since / 20);
          p.part(`t${n}`, ID, { size: 1 + 0.5 * flash + 0.14 * after });
        });
        p.part("path", ID, { warp: lit });

        // The drop forms over the tip as the plate lifts, hangs through the
        // page change, then falls.
        const formed = smootherstep(seg(t, FORM_FROM, LIFT_MS));
        const fall = easeIn(seg(t, FALL_FROM, LAND), 2.2);
        if (t < LAND + 60 && formed > 0) {
          const y = TIP[1] - HANG * (1 - fall);
          const stretch = 1 + 0.22 * fall;
          const gone = smootherstep(seg(t, LAND, LAND + 60));
          const m = dropAt(
            TIP[0],
            y - (1 - gone) * 2,
            lerp(0.5, 1, formed) * (1 - 0.7 * gone),
            1 / stretch,
            stretch,
          );
          p.dots(prep.drop, m, { alpha: formed, pass: "halo", halo: 2.4 });
          p.dots(prep.drop, m, { alpha: formed });
        }
        // Its splash: rings spreading on the water.
        prep.rings.forEach((ring, i) => {
          const age = t - LAND - i * 50;
          if (age < 0 || age > 420) return;
          const k = lerp(0.45, 1.25, easeOutRing(age / 420));
          p.dots(ring, [k, 0, 0, k * 0.55, TIP[0], TIP[1]], {
            alpha:
              smootherstep(age / 50) * (1 - smootherstep((age - 200) / 220)),
          });
        });

        // Racing down: a bead of water stretched by its speed, pointing back
        // the way it came, until it slows into the sea.
        if (t >= RUN_FROM && t < ARRIVE + 200) {
          const at = onPath(head);
          const v = Math.min(1, speed(t) / 2.2);
          const into = smootherstep(seg(t, ARRIVE - 40, ARRIVE + 140));
          const m = dropAt(
            at.x,
            at.y,
            1 - into,
            1 - 0.15 * v,
            1 + 0.6 * v,
            at.angle - Math.PI / 2,
          );
          p.dots(prep.bead, m, { pass: "halo", halo: 2.4 });
          p.dots(prep.bead, m);
          // Which water it's in.
          for (const name of NAMES) {
            const a =
              smootherstep(seg(head, name.from + 4, name.from + 40)) *
              (1 - smootherstep(seg(head, name.to - 10, name.to + 6))) *
              (1 - smootherstep(seg(t, FIND_FROM + 220, FIND_FROM + 380)));
            if (a > 0.01)
              p.label(name.text, at.x, at.y, {
                dx: keepOn(p, name.text, at.x, at.y, 14),
                dy: -24,
                alpha: a,
              });
          }
        }
        // The sea takes it.
        const sea = t - ARRIVE;
        if (sea > 0 && sea < 520) {
          const k = lerp(0.3, 1.5, easeOutRing(sea / 520));
          p.dots(prep.sea, [k, 0, 0, k * 0.6, MOUTH[0], MOUTH[1]], {
            alpha:
              smootherstep(sea / 60) * (1 - smootherstep((sea - 240) / 280)),
          });
        }

        // The page opens through it all.
        if (t >= OPEN_FROM)
          p.cut(holes, wakeHoles(times, gridW, t, GROW, holes));

        // The finder: a red box closing in as the drop slows, then locking on.
        const find = seg(t, FIND_FROM, ARRIVE);
        if (find > 0) {
          const lock = seg(t, ARRIVE, ARRIVE + LOCK_MS);
          const pulse = 1 - 0.12 * Math.sin(Math.PI * lock);
          const half = lerp(BOX_FROM, BOX, backOut(find, 1.1)) * pulse;
          const alpha =
            smootherstep(find / 0.25) *
            (1 - smootherstep(seg(t, OPEN_FROM + 60, OPEN_FROM + 300)));
          const arm = Math.min(half * 0.45, 12 + half * 0.1);
          const [X, Y] = MOUTH;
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
            p.label(rivers.sea, X - half, Y + half, {
              dx: keepOn(p, rivers.sea, X - half, Y + half),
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

/** A ripple's growth: quick out, easing off. */
function easeOutRing(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 2.2);
}

/**
 * How far to nudge a label left so it stays on the screen: labels are drawn
 * from their top left, 11 px tracked type, about this wide.
 */
function keepOn(p: Painter, text: string, x: number, y: number, dx = 0) {
  const [sx] = p.screen(x, y);
  const wide = text.length * 7.4 + 10;
  return Math.min(dx, p.w - 6 - wide - sx);
}
