import { ACT, defineScene, LEAVE, type Painter } from "./engine";
import {
  dottedLine,
  finder,
  LOCK_MS,
  reading,
  tape,
  warmLabels,
} from "./out-of-place-kit";
import {
  apply,
  type Cam,
  chain,
  closer,
  type Dots,
  easeIn,
  easeOut,
  exitDistance,
  grow,
  lastOf,
  lerp,
  makeDots,
  type Mat,
  move,
  outline,
  type Passing,
  pick,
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
  wakeHoles,
  wakeStep,
  wakeTimes,
} from "./stage";

/**
 * Out of place: the black swan from a Shanghai park, a long way from
 * Australia. It floats a moment while Narrow nature's red finder box closes
 * in and locks on it ("Stowaway"); then it stretches its neck out, opens its
 * wings (black, with the white flight feathers a black swan shows in the
 * air) and flies off up the left of the screen, leaving a dotted line and a
 * km tape that counts up to 8,055, Shanghai to Melbourne: Victoria has more
 * research-grade black swan records on iNaturalist than anywhere else. The
 * hobby page opens along its trail.
 *
 * Its body faces left on the plate, with its head looking back over its
 * back, so the flight is to the left, and the neck swings forward on a
 * spine traced down its middle.
 *
 * It all plays over the hobby page, after the hold (see engine.ts).
 */

const DEG = Math.PI / 180;

/** The neck and head, and the body, on the plate (card units). */
const NECK: Pt[] = [
  [214, 305],
  [216, 262],
  [234, 216],
  [260, 178],
  [290, 146],
  [324, 118],
  [362, 94],
  [404, 74],
  [450, 62],
  [490, 64],
  [524, 78],
  [552, 100],
  [570, 132],
  [576, 160],
  [588, 190],
  [612, 228],
  [620, 254],
  [602, 280],
  [574, 274],
  [544, 236],
  [520, 218],
  [500, 203],
  [476, 190],
  [450, 182],
  [415, 178],
  [392, 180],
  [372, 190],
  [352, 206],
  [340, 228],
  [338, 252],
  [340, 280],
  [342, 305],
];
const BODY: Pt[] = [
  [210, 305],
  [342, 305],
  [345, 280],
  [400, 268],
  [480, 270],
  [560, 258],
  [612, 266],
  [652, 330],
  [658, 420],
  [642, 470],
  [622, 520],
  [560, 547],
  [480, 551],
  [400, 547],
  [330, 537],
  [285, 521],
  [254, 470],
  [236, 400],
];
/** Down the middle of the neck, from where it leaves the breast to the bill's tip. */
const SPINE: Pt[] = [
  [277, 305],
  [285, 240],
  [311, 197],
  [350, 158],
  [400, 134],
  [450, 130],
  [502, 144],
  [540, 180],
  [565, 220],
  [588, 250],
];
/** Alarmed, it holds its neck straight up; in flight it reaches out ahead, a touch up. */
const ALERT = -100 * DEG;
/** How far it gets toward that before it goes. */
const ALERT_REACH = 0.5;
const REACH = -158 * DEG;
/** The wings join the back here; the far one a little behind. */
const SHOULDER = [392, 300] as const;
const FAR_SHOULDER = [414, 292] as const;
/** The finder's box round the swan: middle and half sizes. */
const BOX = [440, 308, 236, 262] as const;
/** Shanghai to Melbourne, km. */
const KM = 8055;
const READINGS = tape(KM);

const FIND_FROM = ACT;
const LOCK = ACT + 480;
/** Caught: its head snaps up as the box locks on... */
const ALERT_FROM = LOCK + 30;
const ALERT_MS = 210;
/** ...a held beat, then it goes. */
const LAUNCH = LOCK + LOCK_MS + 170;
const NECK_FROM = LAUNCH - 70;
const NECK_MS = 300;
const FLY_MS = 980;
/** Which way it flies: left, and climbing. */
const HEADING = Math.atan2(-0.3, -1);
/** How long a dot of the page takes to open, and how fast the opening spreads, px/ms. */
const GROW = 140;
const SPREAD = 2.4;

/**
 * Wing beats, ms after it lifts off: how far each wing is raised (degrees;
 * 90 straight up) and how far it's spread. A swan's are slow and deep.
 */
const BEATS: Array<[number, number, number]> = [
  [-50, 30, 0.2],
  [90, 70, 0.85],
  [260, -54, 1],
  [410, 72, 0.9],
  [570, -54, 1],
  [720, 70, 0.9],
  [870, -50, 1],
  [1020, 70, 0.9],
];
const SWEEP = 32 * DEG;
const ABOVE = 12 * DEG;
const WING_SIZE = 0.8;

/**
 * A swan's wing from above, shoulder at the origin, reaching along +x,
 * leading edge up (-y): a long arm of secondaries, then the primaries
 * sweeping to a point.
 */
const SPAN = 420;
const HAND = 200;
const PRIMARY = 24;
const SECONDARY = 20;
const lead = (x: number) =>
  -26 - 14 * Math.sin((Math.PI * 0.9 * x) / SPAN) + 14 * (x / SPAN) ** 3;
const trailLine = (x: number) =>
  x < HAND ? 104 - 0.04 * x : 96 - 96 * ((x - HAND) / (SPAN - HAND)) ** 1.2;
function notch(x: number): number {
  const from = x < HAND ? 0 : HAND;
  const gap = x < HAND ? SECONDARY : PRIMARY;
  const f = ((((x - from) / gap) % 1) + 1) % 1;
  const depth = x < HAND ? 3 : x > SPAN - 4 * PRIMARY ? 12 : 6;
  return depth * (1 - smoothstep(Math.min(f, 1 - f) / 0.2));
}

function wingShape() {
  const edge: Pt[] = [];
  for (let x = 0; x <= SPAN; x += 4) edge.push([x, lead(x)]);
  for (let x = SPAN; x >= 0; x -= 1) edge.push([x, trailLine(x) - notch(x)]);
  const parts: Array<readonly [number, number, number]> = [];
  for (let x = SECONDARY; x < HAND; x += SECONDARY)
    parts.push([x, trailLine(x) - 3, 0.25]);
  for (let x = HAND + PRIMARY; x < SPAN; x += PRIMARY)
    parts.push([x, trailLine(x) - notch(x), 0.55]);
  return { edge: outline(edge), parts };
}

/**
 * The wing in the plate's pen: black coverts along the leading edge, white
 * flight feathers behind them, parted from the notches. Dark plates draw
 * light, so their shading flips.
 */
function makeWing(r0: number, under: boolean, dark: boolean): Dots {
  const { edge, parts } = wingShape();
  const feathers = parts.map(
    ([px, py, rake]) =>
      [px, py, rake, 0.5 * (trailLine(px) - lead(px))] as const,
  );
  const ink = (v: number) => (dark ? 1 - v : v);
  const dots = stipple(
    (x, y) => {
      if (!edge.inside(x, y)) return 0;
      if (edge.near(x, y, 1.8)) return dark ? 0.9 : 1;
      const top = lead(x);
      const chord = (y - top) / Math.max(20, trailLine(x) - top);
      if (chord < 0.46) return ink(under ? 0.82 : 0.9);
      if (chord < 0.52) return ink(0.95);
      for (const [px, py, rake, half] of feathers) {
        if (x > px + 1.2 || x < px - 20) continue;
        const k = (py - y) / half;
        if (k < 0 || k > 1) continue;
        if (Math.abs(x - (px - 18 * k + rake * 30 * k)) < 1.1) return ink(0.6);
      }
      return ink(under ? 0.24 : 0.2);
    },
    [-2, -44, SPAN + 2, 108],
    r0,
    seeded(under ? 53 : 51),
  );
  // In no order, so any first share of them is spread over the whole wing.
  const rand = seeded(under ? 55 : 54);
  const order = Array.from({ length: dots.n }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return pick(dots, order);
}

/** Discs of paper under the wing, so the pale feathers hide what's behind. */
function wingPaper(): Dots {
  const { edge } = wingShape();
  const xs: number[] = [];
  const ys: number[] = [];
  const rs: number[] = [];
  for (let x = 4; x < SPAN; x += 7)
    for (let y = -40; y < 106; y += 7)
      if (edge.inside(x, y) && !edge.near(x, y, 4)) {
        xs.push(x);
        ys.push(y);
        rs.push(5.5);
      }
  return makeDots(xs, ys, rs);
}

/**
 * The neck's spine, sampled every few units along a smooth curve through
 * SPINE: positions, the angle of each step and how far along it is.
 */
function spine() {
  const dense: Pt[] = [];
  const P = (i: number) => SPINE[Math.max(0, Math.min(SPINE.length - 1, i))];
  for (let i = 0; i < SPINE.length - 1; i++)
    for (let k = 0; k < 16; k++) {
      const u = k / 16;
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
      const f = (j: 0 | 1) =>
        0.5 *
        (2 * b[j] +
          (-a[j] + c[j]) * u +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u +
          (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * u * u * u);
      dense.push([f(0), f(1)]);
    }
  dense.push(SPINE[SPINE.length - 1]);
  const STEP = 3;
  const xs: number[] = [dense[0][0]];
  const ys: number[] = [dense[0][1]];
  let carry = 0;
  for (let i = 1; i < dense.length; i++) {
    let [x0, y0] = dense[i - 1];
    const [x1, y1] = dense[i];
    let len = Math.hypot(x1 - x0, y1 - y0);
    while (carry + len >= STEP) {
      const k = (STEP - carry) / len;
      x0 = lerp(x0, x1, k);
      y0 = lerp(y0, y1, k);
      xs.push(x0);
      ys.push(y0);
      len = Math.hypot(x1 - x0, y1 - y0);
      carry = 0;
    }
    carry += len;
  }
  const n = xs.length;
  const th = new Float64Array(n);
  for (let i = 0; i < n - 1; i++)
    th[i] = Math.atan2(ys[i + 1] - ys[i], xs[i + 1] - xs[i]);
  th[n - 1] = th[n - 2];
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), th, n, STEP };
}

interface Prep {
  wing: Dots;
  under: Dots;
  paper: Dots;
}

export default defineScene<Prep>({
  parts: [
    ["neck", [NECK]],
    ["swan", [BODY]],
  ],

  prepare(_dots, r0, dark) {
    return {
      wing: makeWing(r0, false, dark),
      under: makeWing(r0, true, dark),
      paper: wingPaper(),
    };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const neck = ctx.parts.neck;

    // Each neck dot's place on the spine: which step, and how far along
    // and across it. Bending the spine then carries the dots smoothly.
    const sp = spine();
    // Dots the neck's outline took in that lie well off the spine stay with
    // the body, so nothing is flung off with the head.
    const loose: number[] = [];
    const kept: number[] = [];
    const at = new Int32Array(neck.n);
    const along = new Float32Array(neck.n);
    const across = new Float32Array(neck.n);
    for (let i = 0; i < neck.n; i++) {
      let best = Infinity;
      let j = 0;
      for (let s = 0; s < sp.n; s++) {
        const d = (neck.x[i] - sp.x[s]) ** 2 + (neck.y[i] - sp.y[s]) ** 2;
        if (d < best) {
          best = d;
          j = s;
        }
      }
      const c = Math.cos(sp.th[j]);
      const s = Math.sin(sp.th[j]);
      const dx = neck.x[i] - sp.x[j];
      const dy = neck.y[i] - sp.y[j];
      at[i] = j;
      along[i] = dx * c + dy * s;
      across[i] = -dx * s + dy * c;
      (Math.abs(across[i]) > 120 ? loose : kept).push(i);
    }
    const stay = pick(neck, loose);
    // The base of the neck stays with the breast; the rest swings round.
    const give = new Float64Array(sp.n);
    for (let s = 0; s < sp.n; s++) give[s] = smoothstep((s * sp.STEP) / 90);
    const cx = new Float64Array(sp.n);
    const cy = new Float64Array(sp.n);
    const ca = new Float64Array(sp.n);
    const sa = new Float64Array(sp.n);
    let bentUp = -1;
    let bentOut = -1;
    const bent: Dots = {
      x: new Float32Array(kept.length),
      y: new Float32Array(kept.length),
      r: Float32Array.from(kept, (i) => neck.r[i]),
      n: kept.length,
    };
    /** The neck raised (`up`, 0 to 1) and then reached out ahead (`out`). */
    const bend = (up: number, out: number) => {
      if (up === bentUp && out === bentOut) return bent;
      bentUp = up;
      bentOut = out;
      cx[0] = sp.x[0];
      cy[0] = sp.y[0];
      for (let s = 0; s < sp.n; s++) {
        const raised = sp.th[s] + (ALERT - sp.th[s]) * up * give[s];
        const a = raised + (REACH - raised) * out * give[s];
        ca[s] = Math.cos(a);
        sa[s] = Math.sin(a);
        if (s + 1 < sp.n) {
          cx[s + 1] = cx[s] + sp.STEP * ca[s];
          cy[s + 1] = cy[s] + sp.STEP * sa[s];
        }
      }
      for (let o = 0; o < kept.length; o++) {
        const i = kept[o];
        const j = at[i];
        bent.x[o] = cx[j] + along[i] * ca[j] - across[i] * sa[j];
        bent.y[o] = cy[j] + along[i] * sa[j] + across[i] * ca[j];
      }
      return bent;
    };
    const raise = (t: number) =>
      ALERT_REACH * smootherstep(seg(t, ALERT_FROM, ALERT_FROM + ALERT_MS));
    const stretch = (t: number) =>
      smootherstep(seg(t, NECK_FROM, NECK_FROM + NECK_MS));
    const neckAt = (t: number) => bend(raise(t), stretch(t));

    // Floating: a slow bob from the hold on, until it lifts off.
    const bob = (t: number) =>
      2.2 *
      Math.sin(((t - ACT) / 760) * 2 * Math.PI) *
      smootherstep(seg(t, ACT, ACT + 200)) *
      (1 - smootherstep(seg(t, LAUNCH - 80, LAUNCH)));
    const fly = (t: number) => seg(t, LAUNCH, LAUNCH + FLY_MS);
    let distance = 0;
    const birdAt = (t: number): Mat => {
      const u = fly(t);
      const pop = easeOut(seg(t, LAUNCH, LAUNCH + 240), 2);
      const d = distance * easeIn(u, 1.5);
      // Smaller as it goes, off into the distance.
      const k = 1 - 0.38 * easeIn(u, 1.2);
      return chain(
        move(
          -16 * pop + Math.cos(HEADING) * d,
          -50 * pop + Math.sin(HEADING) * d + bob(t),
        ),
        scale(k, k, SHOULDER[0], SHOULDER[1]),
        turn(9 * DEG * smoothstep(u / 0.4), SHOULDER[0], SHOULDER[1]),
      );
    };

    const beat = (t: number) => {
      const a = t - LAUNCH;
      let up = BEATS[0][1];
      let spread = BEATS[0][2];
      for (let i = 1; i < BEATS.length; i++) {
        const [t0] = BEATS[i - 1];
        const [t1, u1, s1] = BEATS[i];
        const k = smootherstep(seg(a, t0, t1));
        up = lerp(up, u1, k);
        spread = lerp(spread, s1, k);
      }
      return { up: up * DEG, spread };
    };
    /**
     * A wing seen from the side and a little above, as birding's: built for
     * a bird flying right, then mirrored, since this one flies left.
     */
    const wingAt = (t: number, far = false): Mat => {
      const { up, spread } = beat(t);
      const side = far ? -1 : 1;
      const sb = Math.sin(SWEEP);
      const cb = Math.cos(SWEEP);
      const sp2 = Math.sin(up);
      const cp = Math.cos(up) * side;
      const ca2 = Math.cos(ABOVE);
      const sa2 = Math.sin(ABOVE);
      const span = [-sb, sp2 * cb, cp * cb];
      const chord = [-cb, -sb * sp2, -sb * cp];
      const L = WING_SIZE * spread;
      const W = WING_SIZE;
      const [sx, sy] = far ? FAR_SHOULDER : SHOULDER;
      return chain(birdAt(t), move(sx, sy), scale(-1, 1), [
        span[0] * L,
        (-span[1] * ca2 + span[2] * sa2) * L,
        chord[0] * W,
        (-chord[1] * ca2 + chord[2] * sa2) * W,
        0,
        0,
      ]);
    };
    const facing = (t: number, far: boolean) => {
      const m = wingAt(t, far);
      const det = -(m[0] * m[3] - m[1] * m[2]) / grow(birdAt(t)) ** 2;
      const seen = Math.abs(det) / (WING_SIZE * WING_SIZE);
      return { seen: Math.min(1, seen), under: far ? det > 0 : det < 0 };
    };
    const drawWing = (
      p: Painter,
      t: number,
      far: boolean,
      alpha: number,
      paper: number,
    ) => {
      const m = wingAt(t, far);
      const { seen, under } = facing(t, far);
      const shown = alpha * smoothstep(seen / 0.12);
      if (shown <= 0.003) return;
      const size = 1 / (WING_SIZE * Math.sqrt(Math.max(seen, 0.04)));
      if (paper > 0)
        p.dots(prep.paper, m, {
          alpha: shown * paper,
          halo: 1,
          pass: "halo",
        });
      const d = under ? prep.under : prep.wing;
      p.dots({ ...d, n: Math.round(d.n * Math.min(1, 1.1 * seen)) }, m, {
        alpha: shown,
        size,
        halo: far ? 1.2 : 1.4,
      });
    };

    const held = ctx.lift(LEAVE);
    // Its neck raised and stretched out takes more room than the plate
    // gives it, so where the screen is short the view draws back a little
    // as it rises (about the swan's middle, never into its dots).
    const room = Math.min(
      1,
      Math.max(
        0.6,
        Math.min((h / 2 - 24) / (470 * held.s), (w / 2 - 16) / (600 * held.s)),
      ),
    );
    const camAt = (t: number) => {
      if (t < LEAVE) return ctx.lift(t);
      const k = smootherstep(seg(t, LOCK - 60, LAUNCH + 80));
      return k > 0 ? closer(held, lerp(1, room, k), 440, 330) : held;
    };
    const onScreen = (m: Mat, x: number, y: number, cam: Cam) => {
      const [X, Y] = apply(m, x, y);
      return toScreen(cam, X, Y);
    };
    /** Where the km tape sits: under its belly. */
    const TAPE: Pt = [410, 560];

    // How far it flies: until the swan, its wings, its outstretched neck
    // and the tape are all off the screen.
    const end = LAUNCH + FLY_MS;
    const body = ctx.parts.swan;
    const out = bend(1, 1);
    const tips = [0, 160, 320, 420];
    const pts = new Float64Array(
      (Math.ceil(body.n / 3) + Math.ceil(out.n / 3) + tips.length * 2 + 2) * 2,
    );
    distance =
      exitDistance(
        (k) => {
          distance = k;
          const m = birdAt(end);
          const cam = camAt(end);
          let o = 0;
          // Every third dot is plenty to tell when it's all gone.
          for (const d of [body, out])
            for (let i = 0; i < d.n; i += 3, o += 2)
              [pts[o], pts[o + 1]] = onScreen(m, d.x[i], d.y[i], cam);
          for (const wing of [wingAt(end), wingAt(end, true)])
            for (const x of tips) {
              [pts[o], pts[o + 1]] = onScreen(wing, x, 0, cam);
              o += 2;
            }
          const [tx, ty] = onScreen(m, TAPE[0], TAPE[1], cam);
          pts[o] = tx;
          pts[o + 1] = ty + 20;
          pts[o + 2] = tx + 90;
          pts[o + 3] = ty + 20;
          return pts;
        },
        w,
        h,
        30,
      ) + 20;
    bentUp = -1;

    // The dotted line home runs from where it set off, under its breast,
    // along the way it flies.
    const path: Pt[] = [];
    const when: number[] = [];
    for (let s = LAUNCH; s <= end + 1; s += 10) {
      path.push(apply(birdAt(s), 360, 500));
      when.push(s);
    }
    const line = dottedLine(path, when, 15, ctx.r0 * 1.15);
    const lineShown: Dots = { ...line.dots, n: 0 };

    // The page opens along its trail, spreading out from it.
    const grid = screenGrid(w, h, wakeStep(w, h));
    const passing: Passing[] = [];
    for (let s = LAUNCH + 80; s <= end; s += 30) {
      const m = birdAt(s);
      const cam = camAt(s);
      // Discs that shrink with it, so it never drags paper along behind it.
      const k = cam.s * grow(m);
      const neckNow = neckAt(s);
      const discs: number[] = [];
      for (const [x, y, r] of [
        [320, 420, 90],
        [460, 410, 115],
        [590, 390, 70],
      ] as const) {
        const [X, Y] = onScreen(m, x, y, cam);
        discs.push(X, Y, r * k);
      }
      for (const i of [0, neckNow.n >> 1, neckNow.n - 1]) {
        const [X, Y] = onScreen(m, neckNow.x[i], neckNow.y[i], cam);
        discs.push(X, Y, 40 * k);
      }
      for (const [x, r] of [
        [150, 50],
        [330, 34],
      ] as const) {
        const [X, Y] = onScreen(wingAt(s), x, 24, cam);
        discs.push(X, Y, r * k);
      }
      passing.push({ t: s, discs });
    }
    bentUp = -1;
    const times = wakeTimes(grid, passing, (d) => 40 + d / SPREAD, 50);
    const holes = new Float32Array(grid.cols * grid.rows * 3);
    const duration = Math.max(end, lastOf(times) + GROW);

    return {
      duration,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        p.cam(camAt(t));
        // The tape's readings and the finder's label, asked for early.
        if (t < LAUNCH) warmLabels(p, READINGS, ["Stowaway"]);
        const m = birdAt(t);
        const flying = t >= LAUNCH;
        const moved = raise(t) > 0;

        // The stones stay put, paling as it goes.
        p.part("rest", undefined, {
          alpha: 1 - 0.45 * smootherstep(seg(t, LAUNCH + 40, LAUNCH + 360)),
        });
        if (flying) p.cut(holes, wakeHoles(times, grid, t, GROW, holes));
        // The dotted line home, as far as it's got, over the page as it
        // opens, until it follows the swan off.
        const trail = 1 - smootherstep(seg(t, end - 240, end));
        if (flying && trail > 0) {
          let n = 0;
          while (n < line.at.length && line.at[n] <= t) n++;
          lineShown.n = n;
          p.dots(lineShown, undefined, { alpha: trail, halo: 1.4 });
        }

        const open = smootherstep(seg(t, LAUNCH - 70, LAUNCH + 40));
        const paper = 1 - seg(t, LAUNCH + 200, LAUNCH + 320);
        if (open > 0) drawWing(p, t, true, open, paper);
        p.part("swan", m, { halo: flying ? 1.2 : 0 });
        if (moved) {
          p.dots(stay, m, { halo: flying ? 1.2 : 0 });
          p.dots(neckAt(t), m, { halo: flying ? 1.2 : 0 });
        } else p.part("neck", m);
        if (open > 0) drawWing(p, t, false, open, paper);

        // The finder closes in, locks on, and rides off with it as it fades.
        finder(p, t, {
          from: FIND_FROM,
          lock: LOCK,
          box: BOX,
          wide: 1.35,
          label: "Stowaway",
          m,
          fade: 1 - smootherstep(seg(t, LAUNCH + 20, LAUNCH + 180)),
        });
        // The km tape, counting up under its belly.
        const tapeIn = smootherstep(seg(t, LAUNCH + 40, LAUNCH + 140));
        if (tapeIn > 0) {
          const [tx, ty] = apply(m, TAPE[0], TAPE[1]);
          const count = seg(t, LAUNCH + 40, LAUNCH + FLY_MS * 0.8);
          p.label(reading(READINGS, count), tx, ty, {
            alpha: tapeIn,
            color: "ink",
          });
        }
      },
    };
  },
});
