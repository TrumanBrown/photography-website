/**
 * Downstream, the daily raindrop puzzle (Downstream.astro): a drop lands on a
 * real spot, and you tap the coast where it reaches the sea, or say it never
 * does. Three clues draw more of its river, each lowering the most you can
 * score. Lock it in and the drop runs down its own river, the camera widening
 * to follow it, the tape naming the water it's in and ticking up the miles;
 * a close guess holds, flashes and stamps (revealPlan's pacing, through
 * planForTier). The card lists the waters in order, the mouth, the length, a
 * checked fact where there is one and the points.
 *
 * Today's drop is the same for everyone; More drops deals up to ten more a
 * day per browser from a pool the daily rotation never uses
 * (downstream-more.json, loaded only when More drops is opened). Short chiptune
 * cues (puzzle-sound.ts) play on picks, clues, the lock and the answer.
 *
 * Built on the daily puzzles' shared pixel world (pixel-game.ts). The rounds
 * and their sources are scripts/build-downstream.mjs; the pure parts are
 * downstream-core.ts. Bound through [data-ds-*].
 */
import {
  clamp,
  darken,
  dotted,
  drawPinMotion,
  easeInOut,
  easeOut,
  finder,
  flashFrame,
  lerp,
  now,
  pixelMap,
  planForTier,
  ripple,
  tierRgb,
  tween,
  wait,
  dur,
  type Box,
  type DrawGeo,
  type MapFrame,
} from "./pixel-game";
import { line, outlined, px, sprite, type Frame } from "./day-list-pixel";
import type { RGB } from "./day-list-tints";
import {
  countEase,
  crawl,
  flashAt,
  hitEnds,
  ripplesAt,
  type RevealPlan,
} from "./day-list-reveal";
import { createPinMotion } from "./pin-drop";
import {
  MORE_PER_DAY,
  backKey,
  dayNumber,
  dayOrder,
  pickMore,
  readMore,
  readStore,
  otherName,
  playDate,
  rememberToday,
  shareText,
  sharesNatively,
  toToday,
  shortDate,
  startMore,
  writeStore,
  type MoreState,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  buySound,
  doneSound,
  hitSound,
  holdSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  tickSound,
  unlockSound,
  unpickSound,
  stopHold,
} from "./puzzle-sound";
import {
  CAPS,
  CLUES,
  cluesFor,
  miText,
  pointAt,
  readCurrent,
  readSaved,
  scoreGuess,
  shareLines,
  theSea,
  todays,
  unpackSet,
  waterAt,
  type Clue,
  type Data,
  type Lake,
  type LonLat,
  type MoreData,
  type Progress,
  type Result,
  type Round,
} from "./downstream-core";
import { count } from "../units";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { covered, whenUncovered } from "../covered";
import built from "./downstream.json";

const STORE = "downstream-v1";
const MORE_STORE = "downstream-more-v1";
const SHARE_URL = "trumanbrown.com/hobbies/downstream";

type Mode = "daily" | "more";
/** More drops in storage: the shared More state and the drop in progress. */
type MoreSaved = MoreState & { current: ({ i: number } & Progress) | null };

/** Water's colours, for the drop and its trail. */
const WATER: Record<"day" | "night", { a: RGB; h: RGB }> = {
  day: { a: [92, 200, 255], h: [217, 243, 255] },
  night: { a: [79, 184, 240], h: [196, 236, 255] },
};
const DROP = ["..o..", ".oho.", ".oho.", "ohaao", "oaaao", "oaaao", ".ooo."];
const SPLAT = ["..ooo..", ".ohaao.", "oaaaaao", ".ooooo."];
const FALL_MS = 380;
const SPLASH_MS = 520;

interface Answer {
  res: Result;
  plan: RevealPlan;
  head: number;
  dim: number;
  findT: number;
  lockT: number;
  lineT: number;
  hitAt: number;
}

export async function initDownstream(root: HTMLElement): Promise<void> {
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const surface = q("[data-ds-map]");
  const canvas = q<HTMLCanvasElement>("[data-ds-map] canvas");
  const labels = q("[data-ds-labels]");
  const ui = q(".dl-ui");
  const title = q(".ds-title");
  const dayEl = q("[data-ds-day]");
  const worth = q("[data-ds-worth]");
  const foot = q("[data-ds-foot]");
  const cluesEl = q("[data-ds-clues]");
  const neverBtn = q<HTMLButtonElement>("[data-ds-never]");
  const lockBtn = q<HTMLButtonElement>("[data-ds-lock]");
  const card = q("[data-ds-card]");
  const announce = q("[data-ds-announce]");
  const howBtn = q<HTMLButtonElement>("[data-ds-how]");
  const howPanel = q("[data-ds-howpanel]");
  const cardKeys = q("[data-ds-card-keys]");
  const moreTotal = q("[data-ds-more-total]");
  const modes = q("[data-ds-modes]");
  const trow = q(".ds-trow");

  const data: Data = unpackSet(built as unknown as Data);
  let LAKES: Lake[] = data.lakes;
  const reduced = () => prefersReducedMotion();
  const phone = () => innerWidth < 760 || innerHeight < 521;
  // Phones and tablets stack the hand and dock the card at the foot.
  const stacked = () => innerWidth < 980;
  const side = () => innerHeight <= 520 && innerWidth / innerHeight >= 4 / 3;

  const day = dayNumber();
  const { list, index } = todays(data, day);
  const daily: Round = data.rounds[index];

  // The round on the board, and which set it's from. Everything below reads
  // these, so loadRound() can put another round on the same board.
  let mode: Mode = "daily";
  let round: Round = daily;
  let clues: Clue[] = cluesFor(round);
  let dropPt: LonLat = { lon: round.drop[0], lat: round.drop[1] };
  let endPt: LonLat = { lon: round.end.lon, lat: round.end.lat };
  // Bumped on every new round, so a tween or a reveal from the last one
  // stops touching the board.
  let gen = 0;
  // More drops: the pool once it's loaded, and this browser's state.
  let pool: Round[] | null = null;
  let more: MoreSaved = { ...readMore(null, day), current: null };

  let pin: LonLat | null = null;
  let never = false;
  let read = 0;
  let done = false;
  let ans: Answer | null = null;
  let tape: HTMLElement | null = null;
  let tags: { el: HTMLElement; where: () => Where | null }[] = [];
  const clue = { shown: 0, to: 0 };
  let fallAt = -1e9;
  let busyClue = false;
  const pins = createPinMotion(now);
  // The map draws once as it's made, before the rest of this is set up.
  let ready = false;
  let lakeKey = "";
  let lakeMask: Uint8Array | null = null;

  /* ------------------------------------------------------------ sizing */

  function sizeMap(): void {
    const W = root.clientWidth || innerWidth;
    const H = root.clientHeight || innerHeight;
    root.classList.toggle("ds-phone", phone());
    // Panels are drawn for a 1440 x 900 screen and grow with a bigger one, so
    // a big laptop screen shows them at the same share (Narrow nature's
    // --hud-b, narrow-nature lesson 12).
    const z = W >= 980 ? clamp(Math.min(W / 1440, H / 900), 1, 1.6) : 1;
    root.style.setProperty("--ds-z", z.toFixed(3));
    root.style.setProperty("--foot-h", `${foot.offsetHeight}px`);
    root.style.setProperty(
      "--how-top",
      `${title.offsetTop + title.offsetHeight + 10}px`,
    );
  }
  sizeMap();

  const map = pixelMap({
    canvas,
    surface,
    // A tall screen would squeeze the world, so there it keeps at least 1.6:1
    // and the screen shows its middle.
    minAspect: 1.6,
    pixelScale: () => (phone() ? 0.5 : 0.25),
    focusPoint: () => pin ?? dropPt,
    onTap: (at) => {
      if (done) return;
      placePin(at, "tap");
    },
    under: (f, g) => ready && paintLakes(f, g),
    draw,
  });
  if (!map) return;
  const m = map;
  ready = true;
  m.refresh();

  /* ------------------------------------------------------------ path */

  function boxOf(k0: number, k1: number, extra: (LonLat | null)[] = []): Box {
    const p = round.path;
    const b = { w: 180, e: -180, s: 90, n: -90 };
    const add = (lon: number, lat: number) => {
      b.w = Math.min(b.w, lon);
      b.e = Math.max(b.e, lon);
      b.s = Math.min(b.s, lat);
      b.n = Math.max(b.n, lat);
    };
    const a = pointAt(round, k0);
    const z = pointAt(round, k1);
    add(a.lon, a.lat);
    for (let i = a.i + 1; i <= z.i; i++) add(p[i * 3], p[i * 3 + 1]);
    add(z.lon, z.lat);
    for (const e of extra) if (e) add(e.lon, e.lat);
    return b;
  }
  /** A box at least `span` degrees of latitude either way. */
  function atLeast(b: Box, span: number): Box {
    const cx = (b.w + b.e) / 2;
    const cy = (b.s + b.n) / 2;
    const hw = Math.max((b.e - b.w) / 2, span / Math.cos((cy * Math.PI) / 180));
    const hh = Math.max((b.n - b.s) / 2, span);
    return { w: cx - hw, e: cx + hw, s: cy - hh, n: cy + hh };
  }

  /** Frame pixels along the route from k0 to k1. */
  function raster(g: DrawGeo, f: Frame, k0: number, k1: number) {
    const p = round.path;
    const a = pointAt(round, k0);
    const z = pointAt(round, k1);
    const pts: LonLat[] = [{ lon: a.lon, lat: a.lat }];
    for (let i = a.i + 1; i <= z.i; i++)
      pts.push({ lon: p[i * 3], lat: p[i * 3 + 1] });
    pts.push({ lon: z.lon, lat: z.lat });
    const out: [number, number][] = [];
    let prev: { x: number; y: number } | null = null;
    const M = 40;
    for (const pt of pts) {
      const c = g.at(pt.lon, pt.lat);
      if (!prev) out.push([c.x, c.y]);
      else if (c.x !== prev.x || c.y !== prev.y) {
        const off =
          (c.x < -M && prev.x < -M) ||
          (c.y < -M && prev.y < -M) ||
          (c.x > f.W + M && prev.x > f.W + M) ||
          (c.y > f.H + M && prev.y > f.H + M);
        if (off) out.push([c.x, c.y]);
        else {
          const seg = line(prev.x, prev.y, c.x, c.y);
          for (let s = 1; s < seg.length; s++) out.push(seg[s]);
        }
      }
      prev = c;
    }
    return out;
  }

  /* ------------------------------------------------------------ lakes */

  // The relief tiles have no inland water, so the lakes near the routes
  // (Natural Earth 1:10m) are filled in here in the sea's colours with its
  // shallow rim and sandy shore. The fill is kept until the view moves.
  function maskFor(f: MapFrame, g: DrawGeo): Uint8Array {
    const wm = g.map;
    const v = wm.view;
    const { W, H } = f;
    const key = `${LAKES.length}:${W}x${H}:${v.k}:${v.cu}:${v.cv}`;
    if (lakeKey === key && lakeMask) return lakeMask;
    const mask =
      lakeMask && lakeMask.length === W * H
        ? lakeMask.fill(0)
        : new Uint8Array(W * H);
    const nw = wm.unproject(0, 0);
    const se = wm.unproject(wm.width, wm.height);
    const s = g.s;
    for (const L of LAKES) {
      const b = L.b;
      if (b[2] < nw.lon || b[0] > se.lon || b[3] < se.lat || b[1] > nw.lat)
        continue;
      const a = wm.project(b[0], b[3]);
      const z = wm.project(b[2], b[1]);
      if ((z.x - a.x) * s < 1 && (z.y - a.y) * s < 1) continue;
      const y0 = Math.max(0, Math.floor(a.y * s));
      const y1 = Math.min(H - 1, Math.ceil(z.y * s));
      if (y1 < y0) continue;
      const rows: number[][] = [];
      for (let y = y0; y <= y1; y++) rows.push([]);
      for (const ring of L.r) {
        const n = ring.length / 2;
        const xs = new Float32Array(n);
        const ys = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const pp = wm.project(ring[2 * i], ring[2 * i + 1]);
          xs[i] = pp.x * s;
          ys[i] = pp.y * s;
        }
        for (let i = 0; i < n; i++) {
          const j = i + 1 === n ? 0 : i + 1;
          const ya = ys[i];
          const yb = ys[j];
          if (ya === yb) continue;
          const lo = Math.max(y0, Math.ceil(Math.min(ya, yb) - 0.5));
          const hi = Math.min(y1, Math.ceil(Math.max(ya, yb) - 0.5) - 1);
          for (let yy = lo; yy <= hi; yy++)
            rows[yy - y0].push(
              xs[i] + ((yy + 0.5 - ya) * (xs[j] - xs[i])) / (yb - ya),
            );
        }
      }
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (row.length < 2) continue;
        row.sort((p1, p2) => p1 - p2);
        const base = (y0 + r) * W;
        for (let k = 0; k + 1 < row.length; k += 2) {
          const xa = Math.max(0, Math.ceil(row[k] - 0.5));
          const xb = Math.min(W - 1, Math.ceil(row[k + 1] - 0.5) - 1);
          for (let x = xa; x <= xb; x++) mask[base + x] = 1;
        }
      }
    }
    lakeKey = key;
    lakeMask = mask;
    return mask;
  }
  function paintLakes(f: MapFrame, g: DrawGeo): void {
    const mask = maskFor(f, g);
    const { W, H, d, P } = f;
    const set = (i: number, c: readonly number[]) => {
      d[i * 4] = c[0];
      d[i * 4 + 1] = c[1];
      d[i * 4 + 2] = c[2];
    };
    const near = (c: readonly number[], i: number) =>
      Math.abs(d[i * 4] - c[0]) +
        Math.abs(d[i * 4 + 1] - c[1]) +
        Math.abs(d[i * 4 + 2] - c[2]) <
      30;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const l = x > 0 && mask[i - 1];
        const r = x < W - 1 && mask[i + 1];
        const u = y > 0 && mask[i - W];
        const b = y < H - 1 && mask[i + W];
        if (mask[i]) set(i, !l || !r || !u || !b ? P.shallow : P.sea);
        else if ((l || r || u || b) && !near(P.sea, i) && !near(P.shallow, i))
          set(i, P.coast);
      }
    }
  }

  /* ------------------------------------------------------------ drawing */

  const water = () =>
    document.documentElement.classList.contains("dark")
      ? WATER.night
      : WATER.day;

  function draw(f: MapFrame, g: DrawGeo): boolean {
    if (!ready) return false;
    const t = now();
    let busy = false;
    const W = water();
    const drop = g.at(dropPt.lon, dropPt.lat);
    const end = g.at(endPt.lon, endPt.lat);

    if (ans && ans.dim > 0) {
      const o = pin ? g.at(pin.lon, pin.lat) : end;
      const inner = Math.hypot(end.x - o.x, end.y - o.y) / 2 + 9;
      darken(
        f,
        (o.x + end.x) / 2,
        (o.y + end.y) / 2,
        inner,
        inner + Math.max(f.W, f.H) * 0.22,
        ans.dim,
      );
    }

    // The clues: a dotted line from the drop, marching while it grows.
    if (clue.shown > 0) {
      const cp = raster(g, f, 0, clue.shown);
      const phase = clue.shown < clue.to ? Math.floor(t / 90) : 0;
      for (let i = 0; i < cp.length; i++) {
        if ((i + 4 - (phase % 4)) % 4 < 2) {
          px(f, cp[i][0], cp[i][1] + 1, f.P.ink);
          px(f, cp[i][0], cp[i][1], f.P.line);
        }
      }
    }

    // The answer: the drop's own trail in water, outlined in ink.
    if (ans && ans.head > 0) outlined(f, raster(g, f, 0, ans.head), W.a);
    if (ans && ans.lineT > 0 && pin) {
      const pp = g.at(pin.lon, pin.lat);
      const ex = Math.round(pp.x + (end.x - pp.x) * ans.lineT);
      const ey = Math.round(pp.y + (end.y - pp.y) * ans.lineT);
      dotted(f, pp.x, pp.y, ex, ey, f.P.ring, 0);
    }
    if (ans && ans.findT > 0) {
      const pulse = Math.round(
        Math.sin(Math.PI * ans.lockT) * (ans.plan.stamp ? 3 : 1),
      );
      finder(
        f,
        { x0: end.x - 2, y0: end.y - 2, x1: end.x + 2, y1: end.y + 2 },
        ans.findT,
        pulse,
      );
    }
    if (ans && ans.hitAt) {
      const hm = t - ans.hitAt;
      const reach = Math.max(
        12,
        Math.min(f.W, f.H) * (ans.res.tier === 4 ? 0.26 : 0.2),
      );
      for (const k of ripplesAt(ans.plan, hm))
        ripple(
          f,
          end.x,
          end.y,
          Math.round(3 + (reach - 3) * easeOut(k)),
          tierRgb(ans.res.tier),
          k > 0.55,
        );
      if (hm < hitEnds(ans.plan) + 120) busy = true;
    }

    // The drop: falling in, splashing, sitting on its spot, then running.
    const key = { o: f.P.ink, a: W.a, h: W.h };
    if (ans && ans.head > 0) {
      const hp = pointAt(round, ans.head);
      const hq = g.at(hp.lon, hp.lat);
      sprite(f, DROP, 2, 6, hq.x, hq.y, key);
    } else {
      const fm = reduced() ? 1e9 : t - fallAt;
      if (fm < FALL_MS) {
        const k = fm / FALL_MS;
        const y = Math.round(lerp(-8, drop.y, k * k));
        sprite(f, DROP, 2, 6, drop.x, y, key);
        busy = true;
      } else {
        const sm = fm - FALL_MS;
        if (sm < SPLASH_MS) {
          busy = true;
          for (const lag of [0, 140]) {
            const k = (sm - lag) / (SPLASH_MS - 140);
            if (k > 0 && k < 1)
              ripple(
                f,
                drop.x,
                drop.y,
                Math.round(2 + 9 * easeOut(k)),
                W.a,
                k > 0.6,
              );
          }
        }
        if (sm < 90) sprite(f, SPLAT, 3, 3, drop.x, drop.y, key);
        else sprite(f, DROP, 2, 6, drop.x, drop.y, key);
      }
    }

    busy = drawPinMotion(f, g, pins, pin) || busy;

    if (ans && ans.hitAt)
      flashFrame(f, tierRgb(ans.res.tier), flashAt(ans.plan, t - ans.hitAt));
    placeTags();
    if (tape) placeTape();
    return busy || clue.shown < clue.to;
  }

  /* ------------------------------------------------------------ labels */

  interface Where extends LonLat {
    ux?: number;
    uy?: number;
    dx?: number;
    dy?: number;
  }
  const unit = () => (phone() ? 2 : 4);
  function put(el: HTMLElement, x: number, y: number): void {
    const u = unit();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const cx = clamp(x, 4, innerWidth - 4 - w);
    const cy = clamp(y, 4, m.height - 4 - h);
    el.style.transform = `translate(${Math.round(cx / u) * u}px,${Math.round(cy / u) * u}px)`;
  }
  function tag(text: string, kind: string, where: () => Where | null): void {
    const el = document.createElement("span");
    el.className = `ds-tag dl-px15${kind ? ` is-${kind}` : ""}`;
    el.textContent = text;
    labels.append(el);
    tags.push({ el, where });
    placeTags();
  }
  function placeTags(): void {
    for (const t of tags) {
      const w = t.where();
      if (!w) {
        t.el.hidden = true;
        continue;
      }
      t.el.hidden = false;
      const p = m.project(w.lon, w.lat);
      const tw = t.el.offsetWidth;
      const th = t.el.offsetHeight;
      if (w.ux != null && w.uy != null) {
        const r = 12 + Math.abs(w.ux) * (tw / 2) + Math.abs(w.uy) * (th / 2);
        put(t.el, p.x + w.ux * r - tw / 2, p.y + w.uy * r - th / 2);
      } else put(t.el, p.x + (w.dx ?? 12), p.y + (w.dy ?? -th / 2));
    }
  }
  function clearTags(): void {
    for (const t of tags) t.el.remove();
    tags = [];
  }

  function showTape(): void {
    tape = document.createElement("span");
    tape.className = "dl-tape dl-px15 ds-tape";
    tape.innerHTML = "<span>0 mi</span><small></small>";
    labels.append(tape);
    placeTape();
  }
  function placeTape(): void {
    if (!tape || !ans) return;
    const k = ans.head;
    (tape.firstChild as HTMLElement).textContent = miText(k);
    const nm = waterAt(round, k);
    const small = tape.lastChild as HTMLElement;
    if (small.textContent !== (nm ?? "")) small.textContent = nm ?? "";
    small.hidden = !nm;
    const p = pointAt(round, k);
    const pp = m.project(p.lon, p.lat);
    // Off to the side of the way the drop is going, on the upper side, so
    // it never sits on the trail behind or the river ahead.
    const span = Math.max(2, round.totalKm * 0.04);
    const b = pointAt(round, Math.max(0, k - span));
    const fw = pointAt(round, Math.min(round.totalKm, k + span));
    const pb = m.project(b.lon, b.lat);
    const pf = m.project(fw.lon, fw.lat);
    let dx = pf.x - pb.x;
    let dy = pf.y - pb.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    let nx = -dy;
    let ny = dx;
    if (ny > 0 || (ny === 0 && nx < 0)) {
      nx = -nx;
      ny = -ny;
    }
    const w = tape.offsetWidth;
    const h = tape.offsetHeight;
    const across = Math.abs(nx) * (w / 2) + Math.abs(ny) * (h / 2);
    const x = pp.x + nx * (22 + across) - w / 2;
    let y = pp.y + ny * (22 + across) - h / 2 - 8;
    // Never under the verdict: drop below it.
    const banner = ui.querySelector<HTMLElement>(".dl-banner");
    if (banner) {
      const r = banner.getBoundingClientRect();
      const sx = x;
      if (sx < r.right + 8 && sx + w > r.left - 8 && y < r.bottom + 8)
        y = Math.max(r.bottom + 10, pp.y + 22);
    }
    put(tape, x, y);
  }

  /* ------------------------------------------------------------ rooms */

  const edge = () => (stacked() ? 8 : 15);
  /** What sits over the map while playing, for the camera to keep clear. */
  function roomPlay() {
    const r = surface.getBoundingClientRect();
    const t = title.getBoundingClientRect();
    const f = foot.getBoundingClientRect();
    if (side())
      return {
        top: t.bottom - r.top + 10,
        bottom: 12,
        right: Math.max(0, r.right - f.left) + 64,
      };
    return {
      top: t.bottom - r.top + 10,
      bottom: Math.max(0, r.bottom - f.top) + 14,
      right: stacked() ? 20 : 70,
    };
  }
  /** What sits over the map at the answer: the verdict and the card. */
  function roomAnswer() {
    const r = surface.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const banner = stacked() ? 64 : 96;
    if (side())
      return { top: 56, bottom: 12, right: Math.max(0, r.right - c.left) + 10 };
    if (stacked())
      return {
        top: banner,
        bottom: Math.max(0, r.bottom - c.top) + 12,
        right: 0,
      };
    return {
      top: banner,
      bottom: 16,
      right: Math.max(0, r.right - c.left) + edge() + 10,
    };
  }

  /* ------------------------------------------------------------ the hand */

  function buildHand(): void {
    cluesEl.innerHTML = "";
    clues.forEach((c, i) => {
      const li = document.createElement("li");
      li.className = "ds-clue";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "dl-key ds-clue-key";
      b.innerHTML = `<span class="ds-clue-what"></span><span class="ds-clue-cost"><em>&minus;1,000</em><span></span></span>`;
      (b.firstChild as HTMLElement).textContent = c.key;
      b.querySelector(".ds-clue-cost > span")!.textContent =
        `up to ${count(CAPS[i + 1])}`;
      b.setAttribute(
        "aria-label",
        `Show the ${c.key.toLowerCase().replace(/ mi$/, " miles")}. Lowers the most you can score to ${count(CAPS[i + 1])}.`,
      );
      b.disabled = i !== 0;
      b.addEventListener("click", () => buy(i));
      li.append(b);
      cluesEl.append(li);
    });
  }
  function openCard(i: number, animate: boolean): HTMLElement {
    const c = clues[i];
    const li = cluesEl.children[i] as HTMLElement;
    const panel = document.createElement("div");
    panel.className = "dl-panel ds-clue-open";
    panel.innerHTML = `<span class="dl-px15"></span><b></b><i class="dl-px15"></i>`;
    panel.children[0].textContent = c.label;
    panel.children[1].textContent = c.name;
    panel.children[2].textContent = c.sub;
    const had = li.contains(document.activeElement);
    li.innerHTML = "";
    li.append(panel);
    if (animate && !reduced())
      panel.animate(
        [
          { transform: "scaleY(0.1)", offset: 0 },
          { transform: "scaleY(1.08)", offset: 0.7 },
          { transform: "none" },
        ],
        { duration: 200, easing: "steps(5, end)" },
      );
    const next = cluesEl.children[i + 1];
    if (next) {
      const nb = next.querySelector("button");
      if (nb) {
        nb.disabled = done;
        if (had) nb.focus();
      }
    } else if (had) (lockBtn.disabled ? neverBtn : lockBtn).focus();
    return li;
  }
  /** The price pops off the clue it bought; every press its own. */
  function pop(li: HTMLElement, text: string): void {
    if (reduced()) return;
    const el = document.createElement("span");
    el.className = "ds-pop dl-px25";
    el.textContent = text;
    li.append(el);
    const a = el.animate(
      [
        { transform: "translateY(6px) scale(1.4)", opacity: 1 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.2 },
        { transform: "translateY(-12px)", opacity: 1, offset: 0.65 },
        { transform: "translateY(-24px)", opacity: 0 },
      ],
      { duration: 760, easing: "steps(10, end)", fill: "forwards" },
    );
    a.onfinish = () => el.remove();
    a.oncancel = () => el.remove();
  }
  function setWorth(to: number, animate: boolean): Promise<void> {
    const from = Number(worth.textContent?.replace(/,/g, "")) || 0;
    if (!animate || reduced()) {
      worth.textContent = count(to);
      return Promise.resolve();
    }
    return tween(
      320,
      (k) => {
        worth.textContent = count(
          Math.round((from + (to - from) * k) / 10) * 10,
        );
      },
      (k) => Math.round(k * 6) / 6,
    );
  }

  function drawClue(i: number, animate: boolean): Promise<void> {
    const c = clues[i];
    if (!c.km) return Promise.resolve();
    const g = gen;
    const from = clue.shown;
    clue.to = Math.max(clue.to, c.km);
    const box = atLeast(boxOf(0, c.km), i === 0 ? 0.12 : 0.3);
    // Room around the drawn stretch, so the coast it's heading for shows.
    const mg = stacked() ? 0.2 : 0.45;
    const pad = {
      w: box.w - (box.e - box.w) * mg,
      e: box.e + (box.e - box.w) * mg,
      s: box.s - (box.n - box.s) * mg,
      n: box.n + (box.n - box.s) * mg,
    };
    const fit = m.fit(pad, {
      animate: animate && !reduced(),
      ms: 620,
      room: roomPlay(),
    });
    const grow = tween(
      animate ? 820 : 0,
      (k) => {
        if (g !== gen) return;
        clue.shown = from + (c.km - from) * k;
        m.redraw();
      },
      easeInOut,
    );
    tag(`${count(round.clueMi[i])} mi`, "km", () => {
      // Only the longest stretch drawn keeps its tag, so a tag never sits
      // on the line drawn past it.
      if (clue.shown < c.km - 0.01 || clue.to > c.km + 0.01 || done)
        return null;
      // Past the end of the stretch, away from the drop.
      const e = pointAt(round, c.km);
      const pe = m.project(e.lon, e.lat);
      const o = m.project(dropPt.lon, dropPt.lat);
      const dx = pe.x - o.x;
      const dy = pe.y - o.y;
      const len = Math.hypot(dx, dy) || 1;
      return { lon: e.lon, lat: e.lat, ux: dx / len, uy: dy / len };
    });
    return Promise.all([fit, grow]).then(() => {
      if (g !== gen) return;
      clue.shown = Math.max(clue.shown, c.km);
      m.redraw();
    });
  }

  function buy(i: number): void {
    if (done || busyClue || i !== read) return;
    busyClue = true;
    read = i + 1;
    save();
    buySound();
    const li = openCard(i, true);
    pop(li, "\u22121,000");
    void setWorth(CAPS[read], true);
    const c = clues[i];
    const drawn =
      i < 2 ? `, ${count(round.clueMi[i])} miles drawn on the map` : "";
    announce.textContent = `${c.label}: ${c.name}${drawn}. Up to ${count(CAPS[read])} points.`;
    const g = gen;
    void drawClue(i, true).then(() => {
      if (g === gen) busyClue = false;
    });
  }

  /* ------------------------------------------------------------ the guess */

  const coords = (p: LonLat) =>
    `${Math.abs(p.lat).toFixed(2)}\u00b0${p.lat >= 0 ? "N" : "S"} ${Math.abs(p.lon).toFixed(2)}\u00b0${p.lon >= 0 ? "E" : "W"}`;

  function placePin(next: LonLat, how: "tap" | "key"): void {
    const was = pin;
    pin = next;
    if (how === "tap") {
      if (
        was &&
        Math.abs(was.lon - next.lon) + Math.abs(was.lat - next.lat) < 1e-4
      )
        pins.tapNear(next);
      else pins.drop(next, was);
      pickSound(was ? 1 : 0);
    } else pins.slide(next);
    if (never) setNever(false);
    lockBtn.disabled = false;
    save();
    m.redraw();
    if (how === "tap") announce.textContent = `Pin at ${coords(next)}.`;
  }
  function setNever(on: boolean): void {
    never = on;
    neverBtn.setAttribute("aria-pressed", String(on));
    if (on && pin) {
      pins.tapNear(pin);
      pin = null;
    }
    lockBtn.disabled = !pin && !never;
    save();
    m.redraw();
  }
  neverBtn.addEventListener("click", () => {
    if (done) return;
    setNever(!never);
    if (never) pickSound(2);
    else unpickSound();
    announce.textContent = never
      ? "Your guess: it never reaches the sea."
      : "Guess cleared. Tap the coast.";
  });

  surface.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (done) {
      const pan = (
        {
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
        } as Record<string, [number, number]>
      )[e.key];
      if (!pan) return;
      e.preventDefault();
      const by = (e.shiftKey ? 0.5 : 0.15) * m.width;
      m.panBy(pan[0] * by, pan[1] * by);
      return;
    }
    const step = Math.max(0.01, (e.shiftKey ? 15 : 4) / m.view.k);
    let next = pin;
    if (e.key === "Enter") {
      e.preventDefault();
      void lock();
      return;
    }
    if (!next) {
      if (!/^Arrow/.test(e.key) && e.key !== " ") return;
      next = m.unproject(m.width / 2, m.height / 2);
    } else if (e.key === "ArrowUp")
      next = { lon: next.lon, lat: next.lat + step };
    else if (e.key === "ArrowDown")
      next = { lon: next.lon, lat: next.lat - step };
    else if (e.key === "ArrowLeft")
      next = { lon: next.lon - step, lat: next.lat };
    else if (e.key === "ArrowRight")
      next = { lon: next.lon + step, lat: next.lat };
    else return;
    e.preventDefault();
    placePin(next, pin ? "key" : "tap");
    m.show(next);
    announce.textContent = `Pin at ${coords(next)}.`;
  });

  root.querySelectorAll<HTMLButtonElement>("[data-ds-zoom]").forEach((b) => {
    b.addEventListener("click", () =>
      m.zoomBy(b.dataset.dsZoom === "in" ? 2 : 0.5),
    );
  });

  // Browsers only start audio inside a gesture: the first touch or key wakes
  // the sound for the rest of the visit.
  let woke = false;
  const wake = () => {
    if (woke) return;
    woke = true;
    unlockSound();
  };
  root.addEventListener("pointerdown", wake);
  root.addEventListener("keydown", wake);

  // Every key presses the moment it's touched, not on release.
  root.addEventListener("pointerdown", (e) => {
    const k = (e.target as Element).closest<HTMLButtonElement>(".dl-key");
    if (!k || k.disabled) return;
    k.classList.add("is-down");
    const up = () => {
      k.classList.remove("is-down");
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });

  /* ------------------------------------------------------------ how to play */

  function setHow(open: boolean): void {
    howPanel.hidden = !open;
    howBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      sizeMap();
      q<HTMLButtonElement>("[data-ds-how-close]").focus();
    }
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  q("[data-ds-how-close]").addEventListener("click", () => {
    setHow(false);
    howBtn.focus();
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) {
      setHow(false);
      howBtn.focus();
    }
  });

  /* ------------------------------------------------------------ saving */

  function progress(): Progress {
    return { read, pin: pin ? [pin.lon, pin.lat] : null, never, done };
  }
  function save(): void {
    if (mode === "daily") {
      writeStore(STORE, { day, ...progress() });
      return;
    }
    if (!more.current) return;
    more.current = { ...more.current, ...progress() };
    writeStore(MORE_STORE, more);
  }
  /** Which of today's ten this More drop is, from 1. */
  const moreN = () =>
    more.current
      ? Math.max(1, more.played.indexOf(more.current.i) + 1)
      : more.played.length;
  const morePoints = () =>
    Object.values(more.scores).reduce((a, b) => a + (Number(b) || 0), 0);

  /* ------------------------------------------------------------ the answer */

  function result(): Result {
    return scoreGuess(round, LAKES, { pin, never }, read);
  }

  function fillCard(res: Result): void {
    const sink = round.end.kind === "sink";
    q("[data-ds-card-kicker]").textContent =
      mode === "daily"
        ? `Downstream ${list} \u00b7 ${shortDate()}`
        : `More drops \u00b7 ${moreN()} of ${MORE_PER_DAY}`;
    q("[data-ds-card-sea]").textContent = round.end.sea;
    q("[data-ds-card-at]").textContent = round.end.at;
    q("[data-ds-card-len]").textContent = sink
      ? `${miText(round.totalKm)} to ${theSea(round.end.sea)}`
      : `${miText(round.totalKm)} to the sea`;
    const route = q("[data-ds-route]");
    route.innerHTML = "";
    const row = (km: number, name: string, end = false) => {
      const li = document.createElement("li");
      if (end) li.className = "is-end";
      li.innerHTML = `<span class="km"></span><span class="dot"></span><span class="nm"></span>`;
      li.children[0].textContent = miText(km);
      li.children[2].textContent = name;
      route.append(li);
    };
    for (const w of round.waters) row(w.km, w.name);
    row(round.totalKm, round.end.sea, true);
    const fact = q("[data-ds-fact]");
    fact.textContent = round.fact ?? "";
    fact.hidden = !round.fact;
    const note = q("[data-ds-note]");
    note.textContent = round.note ?? "";
    note.hidden = !round.note;
    const srcLine = q("[data-ds-fact-line]");
    srcLine.hidden = !round.factUrl;
    if (round.factUrl) {
      const src = q<HTMLAnchorElement>("[data-ds-fact-src]");
      src.href = round.factUrl;
      src.textContent = round.factUrl.includes("wikipedia.org")
        ? `Wikipedia, ${decodeURIComponent(round.factUrl.split("/wiki/")[1]).replace(/_/g, " ")}`
        : "National Park Service";
    }
    const guess = never
      ? "It never gets there"
      : res.err === 0
        ? res.off
        : `${count(res.err ?? 0)} mi off`;
    const pts = q("[data-ds-points]");
    pts.innerHTML = `<dt>Clues read</dt><dd></dd><dt>Your guess</dt><dd></dd><dt class="is-total">Score</dt><dd class="is-total" data-ds-total>0</dd>`;
    pts.children[1].textContent = `${read} of ${CLUES} \u00b7 up to ${count(res.cap)}`;
    pts.children[3].textContent = `${guess} \u00b7 \u00d7${Math.round(res.acc * 100)}%`;
    fillKeys();
  }

  /**
   * The way on from the answer, since the title and its keys have gone:
   * today's drop offers the next of today's five, More drops and its share; a More drop offers the next
   * one until the tenth, then the day's total and today's drop. Every one
   * ends with the way back to Things to try.
   */
  function fillKeys(): void {
    const key = (data: string, text: string, amber = false) =>
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-ds-${data}>${text}</button>`;
    const tail =
      key("route-key", "Whole river") + backKey("dl-key dl-key-small");
    let total = "";
    if (mode === "daily") {
      const share = sharesNatively() ? "Share result" : "Copy result";
      cardKeys.innerHTML =
        setKey("downstream", "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName("drop")) +
        key("copy", share) +
        tail;
      total = setLine();
    } else if (more.played.length < MORE_PER_DAY) {
      cardKeys.innerHTML =
        key("next", "Next drop", true) + key("to-daily", "Today's drop") + tail;
    } else {
      total = `That's all ten for today, ${count(morePoints())} points. Ten more turn up tomorrow`;
      cardKeys.innerHTML = key("to-daily", "Today's drop", true) + tail;
    }
    moreTotal.innerHTML = total;
    moreTotal.hidden = !total;
  }

  function showBanner(res: Result, plan: RevealPlan, animate: boolean): void {
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(res.tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = res.verdict;
    el.children[1].textContent = res.off;
    ui.append(el);
    if (!animate || reduced()) return;
    // The thump as it lands, at the bottom of its drop.
    const g = gen;
    window.setTimeout(() => {
      if (g === gen) stampSound();
    }, 120);
    el.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(16px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "translateY(0)" },
      ],
      { duration: 300, easing: "steps(8, end)", fill: "backwards" },
    );
    if (plan.stamp)
      el.children[0].animate(
        [
          { transform: "scale(1.7)", opacity: 0 },
          { transform: "scale(0.9)", opacity: 1, offset: 0.5 },
          { transform: "none", opacity: 1 },
        ],
        {
          duration: 240,
          delay: 140,
          easing: "steps(6, end)",
          fill: "backwards",
        },
      );
  }

  function showCard(
    res: Result,
    plan: RevealPlan,
    animate: boolean,
  ): Promise<void> {
    card.style.visibility = "";
    root.classList.add("ds-card-up");
    const total = q("[data-ds-total]");
    if (!animate || reduced()) {
      total.textContent = count(res.score);
      return Promise.resolve();
    }
    card.animate(
      stacked() && !side()
        ? [
            { transform: "translateY(110%)" },
            { transform: "translateY(-8px)", offset: 0.7 },
            { transform: "none" },
          ]
        : [
            { transform: "translateX(110%)" },
            { transform: "translateX(-10px)", offset: 0.7 },
            { transform: "none" },
          ],
      { duration: 320, easing: "steps(8, end)" },
    );
    const ms = Math.min(plan.count, 500 + res.score / 4);
    const g = gen;
    return wait(200).then(() =>
      tween(
        ms,
        (k) => {
          if (g !== gen) return;
          const v = res.score * countEase(plan, k);
          const text = count(k >= 1 ? res.score : Math.floor(v / 10) * 10);
          if (text !== total.textContent && res.score > 0)
            tickSound(0.6 + 0.4 * k, true);
          total.textContent = text;
        },
        (k) => {
          const steps = Math.max(6, Math.round(ms / 40));
          return Math.round(k * steps) / steps;
        },
      ),
    );
  }

  /** The whole route and the pin, with a margin so neither end sits on the edge. */
  const finalBox = (): Box => {
    const b = atLeast(boxOf(0, round.totalKm, [pin]), 0.12);
    const mx = (b.e - b.w) * 0.08;
    const my = (b.n - b.s) * 0.08;
    return { w: b.w - mx, e: b.e + mx, s: b.s - my, n: b.n + my };
  };

  async function lock(restored = false): Promise<void> {
    if (done || (!pin && !never)) return;
    const g = gen;
    const live = () => g === gen;
    done = true;
    const res = result();
    if (mode === "more" && more.current)
      more.scores[String(more.current.i)] = res.score;
    if (mode === "daily") rememberToday("downstream", day, res.score);
    save();
    root.classList.add("ds-done");
    setHow(false);
    clearTags();
    const plan = planForTier(res.tier);
    // The tenth More drop of the day ends the day's set.
    const lastOfDay = mode === "more" && more.played.length >= MORE_PER_DAY;
    ans = {
      res,
      plan,
      head: 0,
      dim: 0,
      findT: 0,
      lockT: 0,
      lineT: 0,
      hitAt: 0,
    };
    fillCard(res);
    // Laid out unseen first, so the camera can frame the answer beside it.
    card.hidden = false;
    card.style.visibility = "hidden";
    const say = () => {
      const off = res.off.replace(/ mi off$/, " miles off");
      announce.textContent = `${res.verdict}. ${never ? "" : `${off}. `}It reaches ${theSea(round.end.sea)} ${round.end.at}, ${miText(round.totalKm).replace(/ mi$/, " miles")} from the drop. ${count(res.score)} points.`;
    };
    // Lock it in has gone, so the keyboard carries on from the card.
    const focusCard = () =>
      q<HTMLElement>("[data-ds-card-sea]").focus({ preventScroll: true });

    if (restored || reduced()) {
      // A restored round plays nothing; under reduced motion only the hit.
      if (!restored) hitSound(res.tier);
      await m.fit(finalBox(), { animate: false, room: roomAnswer() });
      if (!live()) return;
      ans.head = round.totalKm;
      ans.findT = ans.lockT = ans.lineT = 1;
      showBanner(res, plan, false);
      await showCard(res, plan, false);
      if (!restored) {
        say();
        focusCard();
        if (lastOfDay) doneSound();
      }
      m.redraw();
      return;
    }

    lockSound();
    if (pin) pins.press(0);
    m.redraw();
    await wait(160);
    if (!live()) return;
    const total = round.totalKm;
    const look = total * 0.12;
    const span = total < 200 ? 0.05 : 0.15;
    const startBox = atLeast(boxOf(0, look, [dropPt]), span);
    await m.fit(startBox, { animate: true, ms: 420, room: roomAnswer() });
    if (!live()) return;
    showTape();

    // The run: the drop follows its river, the camera widening to keep the
    // whole trip so far in view, and your pin joining it near the end. The
    // tape ticks as it counts, closer in pitch and further apart as it
    // crawls into the end.
    const RUN = dur(1900 + 320 * res.tier);
    let cur = startBox;
    let last = now();
    const t0 = last;
    let nextTick = 0;
    await new Promise<void>((resolve) => {
      const step = (t: number) => {
        if (!ans || !live()) return resolve();
        const k = Math.min(1, (t - t0) / RUN);
        const e = crawl(k, plan.crawl);
        ans.head = total * e;
        if (t >= nextTick && k < 1) {
          tickSound(e);
          nextTick = t + 28 + 110 * e * e;
        }
        const withPin = e > 0.72 ? [dropPt, pin] : [dropPt];
        const target = atLeast(
          boxOf(0, Math.min(total, ans.head + look), withPin),
          span,
        );
        const a = 1 - Math.exp(-(t - last) / 200);
        last = t;
        cur = {
          w: lerp(cur.w, target.w, a),
          e: lerp(cur.e, target.e, a),
          s: lerp(cur.s, target.s, a),
          n: lerp(cur.n, target.n, a),
        };
        void m.fit(cur, { animate: false, room: roomAnswer() });
        m.redraw();
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    if (!live() || !ans) return;
    ans.head = total;

    const settle = m.fit(finalBox(), {
      animate: true,
      ms: 380,
      room: roomAnswer(),
    });
    if (plan.hold > 0) {
      holdSound(plan.hold);
      await Promise.all([
        settle,
        tween(
          plan.hold,
          (k) => {
            if (ans && live()) ans.dim = plan.dim * k;
            m.redraw();
          },
          (k) => k * k,
        ),
      ]);
    } else await settle;
    if (!live()) return stopHold();
    await tween(
      plan.slam,
      (k) => {
        if (ans && live()) ans.findT = k;
        m.redraw();
      },
      (k) => k,
    );
    if (!live() || !ans) return stopHold();
    ans.hitAt = now();
    hitSound(res.tier);
    if (plan.flash && tape) tape.dataset.tier = String(res.tier);
    if (plan.hold > 0)
      void tween(
        320,
        (k) => {
          if (ans && live()) ans.dim = plan.dim * (1 - k);
          m.redraw();
        },
        (k) => Math.round(k * 4) / 4,
      );
    m.redraw();
    const lineDone = pin
      ? tween(
          360,
          (k) => {
            if (ans && live()) ans.lineT = k;
            m.redraw();
          },
          (k) => Math.round(k * 8) / 8,
        )
      : Promise.resolve();
    await tween(
      plan.stamp ? 280 : 220,
      (k) => {
        if (ans && live()) ans.lockT = k;
        m.redraw();
      },
      (k) => k,
    );
    if (!live()) return;
    // Only now, with the map showing where, does the name go up.
    showBanner(res, plan, true);
    if (tape) {
      const gone = tape;
      tape = null;
      const a = gone.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 160,
        easing: "steps(2, end)",
        fill: "forwards",
      });
      a.onfinish = () => gone.remove();
    }
    say();
    await lineDone;
    await wait(140);
    if (!live()) return;
    // The card shows as it starts sliding in, so it can take focus then.
    const shown = showCard(res, plan, true);
    focusCard();
    await shown;
    if (live() && lastOfDay) doneSound();
  }
  lockBtn.addEventListener("click", () => void lock());

  async function share(btn: HTMLButtonElement): Promise<void> {
    const res = result();
    const label = sharesNatively() ? "Share result" : "Copy result";
    const text = shareText(
      "Downstream",
      list,
      playDate(),
      shareLines(res, read, never),
      SHARE_URL,
    );
    if (sharesNatively()) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }
    btn.textContent = ok ? "Copied" : "Couldn't copy";
    window.setTimeout(() => {
      btn.textContent = label;
    }, 1800);
  }
  const wholeRiver = () =>
    void m.fit(finalBox(), {
      animate: !reduced(),
      ms: 420,
      room: roomAnswer(),
    });
  q("[data-ds-whole]").addEventListener("click", wholeRiver);
  cardKeys.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.matches("[data-ds-copy]")) void share(b);
    else if (b.matches("[data-ds-route-key]")) wholeRiver();
    else if (b.matches("[data-ds-to-more]")) {
      nextSound();
      void setMode("more", true);
    } else if (b.matches("[data-ds-to-daily]")) {
      nextSound();
      void setMode("daily", true);
    } else if (b.matches("[data-ds-next]")) {
      nextSound();
      dealMore();
    }
  });

  /* ------------------------------------------------------------ the round */

  /** The date line: today's list and date, or how far into More drops. */
  function syncMeta(): void {
    dayEl.textContent =
      mode === "daily"
        ? `Downstream ${list} \u00b7 ${shortDate()}`
        : `Drop ${moreN()} of ${MORE_PER_DAY} today`;
    const n = q("[data-ds-count]");
    n.textContent = mode === "more" ? `${moreN()} of ${MORE_PER_DAY}` : "";
    n.hidden = mode !== "more";
  }

  /** Puts a round on the board, as far along as `saved` says. */
  async function loadRound(next: Round, saved: Progress | null): Promise<void> {
    gen++;
    const g = gen;
    stopHold();
    round = next;
    clues = cluesFor(round);
    dropPt = { lon: round.drop[0], lat: round.drop[1] };
    endPt = { lon: round.end.lon, lat: round.end.lat };
    pin = null;
    never = false;
    read = 0;
    done = false;
    ans = null;
    busyClue = false;
    clue.shown = clue.to = 0;
    pins.clear();
    clearTags();
    tape?.remove();
    tape = null;
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    root.classList.remove("ds-done", "ds-card-up");
    card.hidden = true;
    card.style.visibility = "";
    neverBtn.setAttribute("aria-pressed", "false");
    lockBtn.disabled = true;
    syncMeta();
    q("[data-ds-height]").textContent = `${count(round.heightFt)} ft`;
    q("[data-ds-place]").textContent = round.place;
    q("[data-ds-region]").textContent = round.region;
    buildHand();
    worth.textContent = count(CAPS[0]);
    sizeMap();
    const d = round.drop;
    await m.fit(
      { w: d[0] - 3.4, e: d[0] + 3.4, s: d[1] - 2.1, n: d[1] + 2.1 },
      { animate: false, room: roomPlay() },
    );
    if (g !== gen) return;

    if (saved) {
      for (let i = 0; i < saved.read; i++) {
        read = i + 1;
        openCard(i, false);
        if (clues[i].km) {
          clue.to = clue.shown = Math.max(clue.shown, clues[i].km);
          await drawClue(i, false);
          if (g !== gen) return;
        }
      }
      worth.textContent = count(CAPS[read]);
      if (saved.pin) {
        pin = { lon: saved.pin[0], lat: saved.pin[1] };
        lockBtn.disabled = false;
      }
      if (saved.never) setNever(true);
      if (saved.done) {
        await lock(true);
        return;
      }
    }
    tag(`${count(round.heightFt)} ft`, "", () => {
      if (!reduced() && now() - fallAt < FALL_MS + 60) return null;
      return { lon: d[0], lat: d[1], dx: 14, dy: -26 };
    });
    announce.textContent = `A raindrop lands at ${round.place}, ${round.region}, ${count(round.heightFt)} feet up. Where does it reach the sea?`;
    await uncovered;
    if (g !== gen) return;
    fallAt = now();
    m.redraw();
  }

  /** Resolves once the hobby scene that opened the page has gone. */
  const uncovered = new Promise<void>((resolve) => {
    if (covered()) whenUncovered(resolve);
    else resolve();
  });

  /** Deals the next More drop: one this browser has never started, if any. */
  function dealMore(): boolean {
    if (!pool) return false;
    const i = pickMore(dayOrder(pool.length, day), more);
    if (i == null) return false;
    more = { ...startMore(more, i), current: null };
    more.played = [...more.played, i];
    more.current = { i, read: 0, pin: null, never: false, done: false };
    writeStore(MORE_STORE, more);
    void loadRound(pool[i], null);
    return true;
  }

  /** The keys in the title say which set this is, and so does the URL. */
  function showMode(next: Mode, fromUser: boolean): void {
    modes
      .querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((o) =>
        o.setAttribute("aria-checked", String(o.dataset.value === next)),
      );
    if (fromUser)
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${next === "more" ? "#more-drops" : ""}`,
      );
  }

  // The set asked for last; `mode` changes only once its round is on the
  // board, so the two differ while More drops loads.
  let wanted: Mode = "daily";
  async function setMode(next: Mode, fromUser: boolean): Promise<void> {
    if (next === "more" && toToday()) return;
    wanted = next;
    showMode(next, fromUser);
    if (next === "daily") {
      mode = "daily";
      root.classList.remove("ds-loading");
      await loadRound(daily, readSaved(readStore(STORE), day));
      return;
    }
    if (!pool) {
      root.classList.add("ds-loading");
      dayEl.textContent = "Loading more drops...";
      try {
        const extra: MoreData = unpackSet(
          (await import("./downstream-more.json"))
            .default as unknown as MoreData,
        );
        if (!extra.rounds.length) throw new Error("no More drops");
        pool = extra.rounds;
        LAKES = [...data.lakes, ...extra.lakes];
        m.refresh();
      } catch {
        root.classList.remove("ds-loading");
        if (wanted !== "more") return;
        // Today's drop is always there. A pool that won't load is usually a
        // deploy that replaced it, so a reload fixes it.
        await setMode("daily", fromUser);
        dayEl.textContent =
          "More drops didn't load. Reload the page to try again.";
        return;
      }
      root.classList.remove("ds-loading");
      if (wanted !== "more") return;
    }
    mode = "more";
    const raw = readStore(MORE_STORE);
    const state = readMore(raw, day);
    let current = readCurrent(raw, pool.length);
    // A drop left half-played carries over as the day's first.
    if (current && (raw as MoreSaved).day !== day) {
      if (current.done) current = null;
      else state.played = [current.i];
    }
    more = { ...state, current };
    if (current) await loadRound(pool[current.i], current);
    else if (more.played.length < MORE_PER_DAY) dealMore();
    else {
      // Ten played but none to show, which only a cleared or edited store
      // can cause. Today's drop is still there to play.
      await setMode("daily", false);
      dayEl.textContent = "That's all ten more drops for today";
    }
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const value = (event as CustomEvent<string>).detail;
    const next: Mode = value === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    void setMode(next, true);
  });

  // The mute key sits beside How to play.
  trow.append(soundKey("dl-key dl-key-small"));

  // Fonts first, so the panels have their real sizes before the camera
  // frames anything.
  await (document.fonts ? document.fonts.ready : Promise.resolve());
  await setMode(location.hash === "#more-drops" ? "more" : "daily", false);

  addEventListener("resize", () => {
    sizeMap();
    if (!done) placeTags();
  });

  // For the checks in Playwright: where a place is on screen, and the round.
  (window as unknown as { __ds: unknown }).__ds = {
    round: () => round,
    mode: () => mode,
    /** Any round on the board by id, to look at it (it saves nothing). */
    async load(id: string) {
      let r = data.rounds.find((x) => x.id === id);
      if (!r) {
        if (!pool) await setMode("more", false);
        r = pool?.find((x) => x.id === id);
      }
      if (!r) return false;
      more = { ...more, current: null };
      mode = "more";
      await loadRound(r, null);
      return true;
    },
    show(lon: number, lat: number) {
      const box = boxOf(0, 0, [dropPt, { lon, lat }]);
      return m.fit(atLeast(box, 0.3), { animate: false, room: roomPlay() });
    },
    screen(lon: number, lat: number) {
      const p = m.project(lon, lat);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + p.x, y: r.top + p.y };
    },
  };
}
