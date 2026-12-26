/**
 * Out of place: five quick hands a day on Narrow nature's pixel world. Each
 * hand is six animal photos, five recorded at one place in one month and one
 * stowaway never recorded near it. Tap a card to pick it, Lock it in to
 * accuse it. A wrong card proves it belongs: its photo flies to a ring round
 * the place, smaller each time. The right one gathers the five locals on the
 * place, puts its name up, and flies home along a dotted line with the miles
 * ticking up, paced by the verdict's tier like Narrow nature's answer.
 *
 * Two modes share the board, as Narrow nature's do. Today's set is the same
 * five hands for everyone, picked by date from ./out-of-place.json. More
 * sets deals up to ten more a day per browser from ./out-of-place-more.json,
 * places the daily sets never use, loaded only when More sets is opened.
 *
 * The rules are ./out-of-place-game (tested); the data is built by
 * scripts/build-out-of-place.mjs. Markup and styles are
 * src/components/hobbies/OutOfPlace.astro. Sounds are ./puzzle-sound.
 */
import data from "./out-of-place.json";
import { siteConfig } from "../../../site.config";
import { nameParts } from "./day-list-names";
import { speciesName } from "../species-name";
import {
  computeGeo,
  outlined,
  px,
  rasterRing,
  type Geo,
} from "./day-list-pixel";
import { hexRgb } from "./day-list-tints";
import {
  countEase,
  flashAt,
  headAt,
  hitEnds,
  ripplesAt,
  settledAt,
  tapeKm,
  type RevealPlan,
} from "./day-list-reveal";
import {
  TIER_SQUARE,
  clamp,
  count,
  darken,
  dotted,
  dur,
  easeInOut,
  easeOut,
  entryFraction,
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
  type Box,
  type DrawGeo,
  type LonLat,
  type MapFrame,
} from "./pixel-game";
import { shortTurn } from "./day-list-map";
import {
  MORE_PER_DAY,
  dailyRound,
  dailyName,
  dayNumber,
  dayOf,
  dayOrder,
  pickMore,
  readMore,
  readStore,
  otherName,
  playDate,
  rememberToday,
  sharesNatively,
  toToday,
  shareText,
  shortDate,
  startMore,
  writeStore,
  type MoreState,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  MAX,
  PER_DAY,
  TRIES,
  TRY_WORD,
  VERDICT,
  currentHand,
  missed,
  pointsOf,
  priceNow,
  readLogs,
  readMoreSet,
  ringBox,
  ringFor,
  setTotal,
  shareLines,
  tierOf,
  unpackSet,
  worth,
  type Card,
  type ClueKind,
  type Hand,
  type HandLog,
  type PackedData,
} from "./out-of-place-game";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { miles, milesOf } from "../units";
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
  stopHold,
  tickSound,
  unlockSound,
  unpickSound,
  wrongSound,
  type SoundTier,
} from "./puzzle-sound";

const DAILY = data as unknown as PackedData;
const STORE_KEY = "out-of-place-v1";
/** More sets, per browser: the More rounds memory plus the set in progress. */
const MORE_KEY = "out-of-place-more-v1";
const SHARE_URL = `${siteConfig.domain}/hobbies/out-of-place`;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** Below this width, or this short and narrow, the phone's layout. */
const PHONE_BELOW = 760;
/** Shorter than this and wider than tall: the short layout. */
const SHORT_BELOW = 560;
const AMBER = hexRgb("#ffb000");

const reduced = () => prefersReducedMotion();
const esc = (s: string): string =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );

/** The photo at a size for a big card: iNaturalist's large is 1,024 px. */
const large = (src: string) => src.replace(/\/medium\.(\w*)$/, "/large.$1");
const imgTag = (src: string, cls = "") =>
  `<img${cls ? ` class="${cls}"` : ""} src="${esc(src)}" srcset="${esc(
    src,
  )} 500w, ${esc(large(src))} 1024w" sizes="(min-width: 760px) 18vw, 46vw" alt="" crossorigin="anonymous" draggable="false" decoding="async">`;

function nameHtml(c: Card, open: boolean): string {
  return nameParts(speciesName(c.name))
    .map((p) =>
      p.hidden && !open
        ? '<span class="op-bar" aria-hidden="true"></span>'
        : esc(p.text),
    )
    .join("");
}
function nameText(c: Card): string {
  return nameParts(speciesName(c.name))
    .map((p) => (p.hidden ? "place hidden" : p.text))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
/** A place mid-sentence: "at the Pantanal", not "at The Pantanal". */
const at = (place: string) => place.replace(/^The /, "the ");
/** The name mid-sentence ("the barn owl"), keeping a name's own capitals. */
const mid = (c: Card) => speciesName(c.name, { midSentence: true });
/** "5,805 miles", for the lines that say how far from home. */
const milesText = (km: number) => `${count(milesOf(km))} miles`;

interface Ring {
  c: LonLat;
  km: number;
  t0: number;
}
interface Token {
  el: HTMLElement;
  at: LonLat;
  dx: number;
  dy: number;
  shown: boolean;
  i: number;
  ride?: boolean;
}
interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Pulse {
  at: LonLat;
  r: number;
  t0: number;
}
interface Answer {
  from: LonLat;
  to: LonLat;
  box: Box;
  km: number;
  frac: number;
  plan: RevealPlan;
  t0: number;
  started: boolean;
  dim: number;
  boxT: number;
  findT: number;
  lockT: number;
  hitAt: number;
}
interface HandState {
  n: number;
  data: Hand;
  log: HandLog;
  picked: number;
  busy: boolean;
  over: boolean;
  rings: Ring[];
  pulses: Pulse[];
  tokens: Token[];
  regionBox: Box | null;
  regionAt: number;
  regionLabel: HTMLElement | null;
  placeT: number;
  placeLabel: HTMLElement | null;
  homeLabel: HTMLElement | null;
  tape: HTMLElement | null;
  moving: number;
  ans: Answer | null;
  frame: Box | null;
  room: { top: number; bottom: number } | null;
}

export function initOutOfPlace(root: HTMLElement): void {
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T & Element>(sel) as T | null;
  const surface = q("[data-op-map]");
  const canvas = surface?.querySelector("canvas");
  const labels = q("[data-op-labels]");
  const ui = q("[data-op-ui]");
  const titleEl = q("[data-op-title]");
  const handEl = q("[data-op-hand]");
  const lockBtn = q<HTMLButtonElement>("[data-op-lock]");
  const worthEl = q("[data-op-worth]");
  const upEl = q("[data-op-up]");
  const handNoEl = q("[data-op-handno]");
  const triesEl = q("[data-op-tries]");
  const afterEl = q("[data-op-after]");
  const finalEl = q("[data-op-final]");
  const announce = q("[data-op-announce]");
  const cluesEl = q("[data-op-clues]");
  const dateEl = q("[data-op-date]");
  const howKey = q<HTMLButtonElement>("[data-op-how]");
  const modesEl = q("[data-op-modes]");
  const howPanel = q("[data-op-howpanel]");
  const howClose = q<HTMLButtonElement>("[data-op-how-close]");
  const clueBtn = {
    region: q<HTMLButtonElement>('[data-op-clue="region"]'),
    month: q<HTMLButtonElement>('[data-op-clue="month"]'),
  };
  if (
    !surface ||
    !canvas ||
    !labels ||
    !ui ||
    !titleEl ||
    !handEl ||
    !lockBtn ||
    !worthEl ||
    !upEl ||
    !handNoEl ||
    !triesEl ||
    !afterEl ||
    !finalEl ||
    !announce ||
    !cluesEl ||
    !clueBtn.region ||
    !clueBtn.month
  ) {
    return;
  }
  const clueKey = clueBtn as Record<ClueKind, HTMLButtonElement>;
  // The mute key, beside How to play; every puzzle shares the choice.
  howKey?.after(soundKey("dl-key dl-key-small op-soundkey"));

  /* ------------------------------------------------------------ the day */

  type Mode = "daily" | "more";
  const day = dayNumber();
  const today = playDate();
  const { list, index: dailyIndex } = dailyRound(
    day,
    dayOf(DAILY.epoch ?? "2026-11-28"),
    DAILY.sets.length,
  );
  // The set on the board: today's, or a More set. They swap in place.
  let mode: Mode = "daily";
  let setIndex = dailyIndex;
  let hands: Hand[] = unpackSet(DAILY, dailyIndex);
  let logs: HandLog[] = readLogs(null);
  let shownHand = 0;
  let morePack: PackedData | null = null;
  let more: MoreState = readMore(null, day);

  /** Today's set and how far this browser got with it. True if it had started. */
  function loadDaily(): boolean {
    mode = "daily";
    setIndex = dailyIndex;
    hands = unpackSet(DAILY, dailyIndex);
    const saved = readStore(STORE_KEY) as { day?: number; at?: number } | null;
    const mine = saved && saved.day === day ? saved : null;
    logs = readLogs(mine);
    shownHand = Math.min(
      mine && Number.isInteger(mine.at) ? Number(mine.at) : currentHand(logs),
      currentHand(logs),
    );
    return Boolean(mine);
  }
  const moreNo = () => Math.max(1, more.played.indexOf(setIndex) + 1);
  function syncDate(): void {
    if (!dateEl) return;
    dateEl.textContent =
      mode === "daily"
        ? `Set ${list} · ${shortDate(today)}`
        : `Set ${moreNo()} of ${MORE_PER_DAY} today`;
  }
  function persist(): void {
    if (mode === "daily") {
      writeStore(STORE_KEY, { day, at: shownHand, hands: logs });
      const over = logs.filter((l) => l.done).length;
      if (over)
        rememberToday(
          "out-of-place",
          day,
          over === logs.length
            ? setTotal(logs)
            : `${over} of ${logs.length} hands played`,
        );
      return;
    }
    if (logs.every((l) => l.done)) {
      more = {
        ...more,
        scores: { ...more.scores, [String(setIndex)]: setTotal(logs) },
      };
    }
    writeStore(MORE_KEY, {
      ...more,
      current: { set: setIndex, at: shownHand, hands: logs },
    });
  }
  /** Where a wrong card's ring sits: a bearing that changes hand to hand. */
  const ringSeed = () =>
    (mode === "daily" ? setIndex : 5000 + setIndex) * PER_DAY;

  let H: HandState | null = null;
  let summary: { from: LonLat; to: LonLat; tier: number }[] | null = null;
  let summaryLabels: { el: HTMLElement; at: LonLat }[] = [];
  let geo: Geo | null = null;
  let flights = 0;
  let phone = false;
  let short = false;
  let keyed = false;

  const say = (t: string) => {
    announce.textContent = t;
  };
  const tok = () =>
    parseFloat(getComputedStyle(root).getPropertyValue("--tok")) || 40;
  /** One step of the map's pixels in CSS pixels, so labels move in whole pixels. */
  const unit = () => (phone ? 2 : 4);
  const snap = (v: number) => Math.round(v / unit()) * unit();

  /**
   * A hand's home from its place the short way round: a whole turn over when
   * that's nearer, so the stowaway leaves one side of the map and comes back
   * in at the other. Not on a map with sea either side of the world, where
   * nothing comes back in.
   */
  function homeOf(hand: Hand): { at: LonLat; bbox: Box } {
    const { at: spot, bbox } = hand.home;
    const turn = m.round ? shortTurn(hand.place.at.lon, spot.lon) : 0;
    if (!turn) return { at: spot, bbox };
    return {
      at: { lon: spot.lon + turn, lat: spot.lat },
      bbox: { ...bbox, w: bbox.w + turn, e: bbox.e + turn },
    };
  }

  /* ------------------------------------------------------------ the map */

  const map = pixelMap({
    canvas,
    surface,
    pixelScale: () => (phone ? 0.5 : 0.25),
    maxAspect: 2,
    draw(f, g) {
      const t = now();
      if (summary) return drawSummary(f, g);
      if (!H) return false;
      let busy = false;
      const a = H.ans;
      if (a && a.dim > 0) {
        // The world darkens round the stowaway's home: the light is on where
        // it's about to land.
        const p = g.at(a.to.lon, a.to.lat);
        const b = boxPx(g, a.box);
        const inner = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * 0.5 + 14 * f.s * 4;
        darken(f, p.x, p.y, inner, inner + Math.max(f.W, f.H) * 0.22, a.dim);
      }
      if (H.regionBox && !a) busy = drawRegion(f, g, t) || busy;
      if (H.rings.length) busy = drawRings(f, g, t) || busy;
      if (H.placeT > 0) drawPlace(f, g);
      busy = drawPulses(f, g, t) || busy;
      if (a) {
        busy = drawAnswer(f, g, t) || busy;
        if (a.hitAt) {
          busy = drawRipples(f, g, t) || busy;
          const ms = t - a.hitAt;
          flashFrame(f, tierRgb(a.plan.tier), flashAt(a.plan, ms));
          if (ms < hitEnds(a.plan) + 500) busy = true;
        }
      }
      placeLabels(t);
      return busy || flights > 0 || H.moving > 0;
    },
  });
  if (!map) return;
  const m = map;

  function boxPx(g: DrawGeo, b: Box) {
    const a = g.at(b.w, b.n);
    const z = g.at(b.e, b.s);
    return {
      x0: a.x,
      y0: a.y,
      x1: Math.max(z.x, a.x + 4),
      y1: Math.max(z.y, a.y + 4),
    };
  }
  function perimeter(b: ReturnType<typeof boxPx>): [number, number][] {
    const per: [number, number][] = [];
    for (let x = b.x0; x <= b.x1; x++) per.push([x, b.y0]);
    for (let y = b.y0 + 1; y <= b.y1; y++) per.push([b.x1, y]);
    for (let x = b.x1 - 1; x >= b.x0; x--) per.push([x, b.y1]);
    for (let y = b.y1 - 1; y > b.y0; y--) per.push([b.x0, y]);
    return per;
  }

  /** The Region clue: the region's box, drawn round in amber dashes. */
  function drawRegion(f: MapFrame, g: DrawGeo, t: number): boolean {
    const per = perimeter(boxPx(g, H!.regionBox!));
    const d = dur(360);
    const k = d ? Math.min(1, (t - H!.regionAt) / d) : 1;
    const n = Math.round(per.length * k);
    for (let i = 0; i < n; i++) {
      if (i % 4 < 2) {
        px(f, per[i][0], per[i][1] + 1, f.P.ink);
        px(f, per[i][0], per[i][1], AMBER);
      }
    }
    return k < 1;
  }

  function drawRings(f: MapFrame, g: DrawGeo, t: number): boolean {
    geo = computeGeo(geo, f.W, f.H, f.s, g.map.unproject);
    let busy = false;
    const d = dur(420);
    H!.rings.forEach((r, i) => {
      const k = d ? clamp((t - r.t0) / d, 0, 1) : 1;
      // Shrinks onto its size in whole steps, like a lens focusing.
      const step = Math.ceil(k * 5) / 5;
      const km = r.km * (1 + (1 - step) * 0.7);
      const latest = i === H!.rings.length - 1 && !H!.ans;
      const col = latest ? f.P.ring : f.P.dots;
      rasterRing(
        f,
        geo!,
        r.c,
        km,
        latest ? 2 : 1,
        col,
        latest ? 0.14 : 0.06,
        true,
      );
      if (k < 1) busy = true;
    });
    return busy;
  }

  function drawPlace(f: MapFrame, g: DrawGeo): void {
    const per = perimeter(boxPx(g, H!.data.place.bbox));
    const n = Math.round(per.length * Math.min(1, H!.placeT));
    outlined(f, per.slice(0, n), f.P.bound);
  }

  function drawPulses(f: MapFrame, g: DrawGeo, t: number): boolean {
    let busy = false;
    const d = dur(380);
    H!.pulses = H!.pulses.filter((p) => {
      const k = d ? (t - p.t0) / d : 1;
      if (k >= 1) return false;
      const c = g.at(p.at.lon, p.at.lat);
      const r = Math.round(3 + (p.r - 3) * easeOut(k));
      ripple(f, c.x, c.y, r, f.P.ring, k > 0.55);
      busy = true;
      return true;
    });
    return busy;
  }

  function drawAnswer(f: MapFrame, g: DrawGeo, t: number): boolean {
    const a = H!.ans!;
    const ms = t - a.t0;
    const head = headAt(a.plan, a.frac, ms);
    const settled = settledAt(a.plan, a.frac);
    if (a.started) {
      const k = Math.min(head, a.frac);
      const p = g.at(a.from.lon, a.from.lat);
      const e = g.at(
        lerp(a.from.lon, a.to.lon, k),
        lerp(a.from.lat, a.to.lat, k),
      );
      dotted(
        f,
        p.x,
        p.y,
        e.x,
        e.y,
        f.P.line,
        Math.floor(Math.max(0, Math.min(ms, settled)) / 90),
      );
    }
    if (a.boxT > 0) {
      // The home's boundary inks in from where the line touches it.
      const b = boxPx(g, a.box);
      const per = perimeter(b);
      const touch = g.at(
        lerp(a.from.lon, a.to.lon, a.frac),
        lerp(a.from.lat, a.to.lat, a.frac),
      );
      let startAt = 0;
      let best = Infinity;
      per.forEach((pt, i) => {
        const d = (pt[0] - touch.x) ** 2 + (pt[1] - touch.y) ** 2;
        if (d < best) {
          best = d;
          startAt = i;
        }
      });
      const n = Math.round(per.length * Math.min(1, a.boxT));
      const shown: [number, number][] = [];
      for (let j = 0; j < Math.ceil(n / 2); j++) {
        shown.push(per[(startAt + j) % per.length]);
        shown.push(per[(startAt - j + per.length * 2) % per.length]);
      }
      const hot = a.hitAt && a.plan.flash && t - a.hitAt < 420;
      outlined(f, shown, hot ? tierRgb(a.plan.tier) : f.P.bound);
    }
    if (a.findT > 0) {
      const pulse = Math.round(
        Math.sin(Math.PI * a.lockT) * (a.plan.stamp ? 3 : 1),
      );
      finder(f, boxPx(g, a.box), a.findT, pulse);
    }
    return a.started && ms < settled + 100;
  }

  function drawRipples(f: MapFrame, g: DrawGeo, t: number): boolean {
    const a = H!.ans!;
    const ms = t - a.hitAt;
    const p = g.at(a.to.lon, a.to.lat);
    const reach = Math.max(
      12,
      Math.min(f.W, f.H) * (a.plan.tier === 4 ? 0.26 : 0.2),
    );
    for (const k of ripplesAt(a.plan, ms)) {
      ripple(
        f,
        p.x,
        p.y,
        Math.round(3 + (reach - 3) * easeOut(k)),
        tierRgb(a.plan.tier),
        k > 0.55,
      );
    }
    return ms < hitEnds(a.plan);
  }

  /** The set's result: each place joined to its stowaway's home. */
  function drawSummary(f: MapFrame, g: DrawGeo): boolean {
    for (const s of summary!) {
      const p = g.at(s.from.lon, s.from.lat);
      const q2 = g.at(s.to.lon, s.to.lat);
      const col = tierRgb(s.tier);
      const turn = m.round ? shortTurn(s.from.lon, s.to.lon) : 0;
      if (turn) {
        // Out at one edge of the map and back in at the other.
        const over = g.at(s.to.lon + turn, s.to.lat);
        const back = g.at(s.from.lon - turn, s.from.lat);
        dotted(f, p.x, p.y, over.x, over.y, col, 0);
        dotted(f, back.x, back.y, q2.x, q2.y, col, 0);
      } else dotted(f, p.x, p.y, q2.x, q2.y, col, 0);
      outlined(f, square(p.x, p.y, 2), f.P.bound);
      outlined(f, square(q2.x, q2.y, 2), col);
    }
    placeLabels(now());
    return false;
  }
  function square(x: number, y: number, r: number): [number, number][] {
    const pts: [number, number][] = [];
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) pts.push([x + i, y + j]);
    }
    return pts;
  }

  /* -------------------------------------------------------- map labels */

  function placeLabels(t: number): void {
    if (summary) {
      for (const l of summaryLabels) {
        const p = m.project(l.at.lon, l.at.lat);
        l.el.style.transform = `translate(${snap(p.x)}px,${snap(p.y)}px)`;
      }
      return;
    }
    if (!H) return;
    const size = tok();
    const tokenSpots: Spot[] = [];
    for (const tk of H.tokens) {
      let where = tk.at;
      if (tk.ride && H.ans) {
        const a = H.ans;
        const head = a.started ? headAt(a.plan, a.frac, t - a.t0) : 0;
        where = {
          lon: lerp(a.from.lon, a.to.lon, head),
          lat: lerp(a.from.lat, a.to.lat, head),
        };
      }
      const p = m.project(where.lon, where.lat);
      const x = p.x + tk.dx;
      const y = p.y + tk.dy;
      tk.el.hidden = !tk.shown || y < -20 || y > m.height + 20;
      tk.el.style.transform = `translate(${snap(x)}px,${snap(y)}px)`;
      // A token on its way home is passing through; the names wait for it
      // to land rather than dodge it.
      if (tk.shown && !(tk.ride && !H.homeLabel)) {
        tokenSpots.push({
          x: snap(x) - size / 2 - 5,
          y: snap(y) - size / 2 - 5,
          w: size + 13,
          h: size + 13,
        });
      }
    }
    if (H.regionLabel && H.regionBox) {
      const b = H.regionBox;
      const p = m.project(b.w, b.s);
      const lh = H.regionLabel.offsetHeight;
      const rm = room();
      H.regionLabel.style.transform = `translate(${snap(Math.max(6, p.x + 8))}px,${snap(
        clamp(p.y - lh - 8, rm.top, m.height - rm.bottom - lh),
      )}px)`;
    }
    if (H.placeLabel || H.homeLabel) placeAnswerLabels(tokenSpots);
    if (H.tape) placeTape(t);
  }

  /**
   * The place's name and the home's, each just off its box and the tokens
   * round it, in the first spot that's on the map and clear of the panels,
   * every token, both ends of the line and the other name: away from the
   * other end first, then the sides and the corners (Narrow nature's
   * placeAnswerLabels). With nowhere clear, the spot nearest its place that
   * overlaps least, never the other name if any spot avoids it.
   */
  function placeAnswerLabels(tokens: Spot[]): void {
    const h = H!;
    const r = surface!.getBoundingClientRect();
    const blocks: Spot[] = [...tokens];
    const panels = [
      titleEl,
      q("[data-op-score]"),
      ui!.querySelector<HTMLElement>(":scope > .dl-banner"),
      afterEl,
      handEl,
      cluesEl,
      lockBtn,
    ];
    for (const el of panels) {
      if (!el || el.hidden || !el.offsetWidth) continue;
      // The panel that docks after the answer counts while it waits unseen,
      // so the names don't hop when it comes up.
      if (el !== afterEl && getComputedStyle(el).visibility === "hidden") {
        continue;
      }
      const b = el.getBoundingClientRect();
      blocks.push({
        x: b.left - r.left - 6,
        y: b.top - r.top - 6,
        w: b.width + 12,
        h: b.height + 12,
      });
    }
    const end = (p: LonLat): Spot => {
      const c = m.project(p.lon, p.lat);
      return { x: c.x - 10, y: c.y - 10, w: 20, h: 20 };
    };
    const home = h.ans ? { at: h.ans.to, bbox: h.ans.box } : homeOf(h.data);
    blocks.push(end(h.data.place.at), end(home.at));
    const V = {
      x0: Math.max(0, -r.left) + 4,
      y0: Math.max(0, -r.top) + 4,
      x1: Math.min(m.width, innerWidth - r.left) - 4,
      y1: Math.min(m.height, innerHeight - r.top) - 4,
    };
    const overlap = (a: Spot, b: Spot) =>
      Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
      Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const inside = (b: Spot) =>
      b.x >= V.x0 && b.y >= V.y0 && b.x + b.w <= V.x1 && b.y + b.h <= V.y1;
    const clampIn = (b: Spot): Spot => ({
      ...b,
      x: clamp(b.x, V.x0, Math.max(V.x0, V.x1 - b.w)),
      y: clamp(b.y, V.y0, Math.max(V.y0, V.y1 - b.h)),
    });
    const taken: Spot[] = [];
    const size = tok();
    const put = (el: HTMLElement, box: Box, away: LonLat, reach: number) => {
      const w = el.offsetWidth;
      const hh = el.offsetHeight;
      const a = m.project(box.w, box.n);
      const z = m.project(box.e, box.s);
      const c = m.project(away.lon, away.lat);
      const mid = { x: (a.x + z.x) / 2, y: (a.y + z.y) / 2 };
      const rx = Math.max((z.x - a.x) / 2, reach);
      const ry = Math.max((z.y - a.y) / 2, reach);
      const at = {
        above: { x: mid.x - w / 2, y: mid.y - ry - hh - 6 },
        below: { x: mid.x - w / 2, y: mid.y + ry + 6 },
        right: { x: mid.x + rx + 8, y: mid.y - hh / 2 },
        left: { x: mid.x - rx - 8 - w, y: mid.y - hh / 2 },
        aboveRight: { x: mid.x + rx * 0.4, y: mid.y - ry - hh - 6 },
        aboveLeft: { x: mid.x - rx * 0.4 - w, y: mid.y - ry - hh - 6 },
        belowRight: { x: mid.x + rx * 0.4, y: mid.y + ry + 6 },
        belowLeft: { x: mid.x - rx * 0.4 - w, y: mid.y + ry + 6 },
      };
      const up = c.y < mid.y;
      const toRight = c.x > mid.x;
      const order: (keyof typeof at)[] = [
        up ? "below" : "above",
        toRight ? "left" : "right",
        up
          ? toRight
            ? "belowLeft"
            : "belowRight"
          : toRight
            ? "aboveLeft"
            : "aboveRight",
        up
          ? toRight
            ? "belowRight"
            : "belowLeft"
          : toRight
            ? "aboveRight"
            : "aboveLeft",
        toRight ? "right" : "left",
        up ? "above" : "below",
        up
          ? toRight
            ? "aboveLeft"
            : "aboveRight"
          : toRight
            ? "belowLeft"
            : "belowRight",
        up
          ? toRight
            ? "aboveRight"
            : "aboveLeft"
          : toRight
            ? "belowRight"
            : "belowLeft",
      ];
      const cands = order.map((k) => ({ ...at[k], w, h: hh }));
      const clear = (b: Spot) =>
        inside(b) &&
        !blocks.some((o) => overlap(b, o) > 0) &&
        !taken.some((o) => overlap(b, o) > 0);
      let pick = cands.find(clear) ?? cands.map(clampIn).find(clear);
      if (!pick) {
        // Nowhere beside it is clear: sweep the map for the spot nearest
        // the place that overlaps least, and never the other name.
        let best = Infinity;
        for (let y = V.y0; y + hh <= V.y1 || y === V.y0; y += 6) {
          for (let x = V.x0; x + w <= V.x1 || x === V.x0; x += 6) {
            const b = clampIn({ x, y, w, h: hh });
            const cost =
              taken.reduce((s2, o) => s2 + overlap(b, o), 0) * 1e6 +
              blocks.reduce((s2, o) => s2 + overlap(b, o), 0) * 100 +
              Math.hypot(b.x + w / 2 - mid.x, b.y + hh / 2 - mid.y);
            if (cost < best) {
              best = cost;
              pick = b;
            }
          }
        }
      }
      const b = pick ?? clampIn(cands[0]);
      taken.push(b);
      el.style.transform = `translate(${snap(b.x)}px,${snap(b.y)}px)`;
    };
    if (h.placeLabel) {
      put(h.placeLabel, h.data.place.bbox, home.at, size * 1.6 + 6);
    }
    if (h.homeLabel) {
      put(h.homeLabel, home.bbox, h.data.place.at, size / 2 + 6);
    }
  }

  /** The miles ticking up beside the line's head, off to one side of it. */
  function placeTape(t: number): void {
    const a = H!.ans!;
    const tape = H!.tape!;
    const head = Math.min(headAt(a.plan, a.frac, t - a.t0), a.frac);
    const text = miles(tapeKm(a.km, head, a.frac));
    if (text !== tape.textContent) {
      tape.textContent = text;
      // A tick each time the number moves, rising as it closes in.
      if (head > 0 && !H!.homeLabel) tickSound(head / Math.max(1e-6, a.frac));
    }
    const p = m.project(
      lerp(a.from.lon, a.to.lon, head),
      lerp(a.from.lat, a.to.lat, head),
    );
    const o = m.project(a.from.lon, a.from.lat);
    const e = m.project(a.to.lon, a.to.lat);
    const len = Math.hypot(e.x - o.x, e.y - o.y) || 1;
    const dx = (e.x - o.x) / len;
    const dy = (e.y - o.y) / len;
    let nx = -dy;
    let ny = dx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const w = tape.offsetWidth;
    const h = tape.offsetHeight;
    const across = Math.abs(nx) * (w / 2) + Math.abs(ny) * (h / 2) + tok() / 2;
    const along = Math.abs(dx) * (w / 2) + Math.abs(dy) * (h / 2);
    const x = clamp(
      p.x + nx * (8 + across) - dx * along - w / 2,
      4,
      m.width - 4 - w,
    );
    const y = clamp(
      p.y + ny * (8 + across) - dy * along - h / 2,
      4,
      m.height - 4 - h,
    );
    tape.style.transform = `translate(${snap(x)}px,${snap(y)}px)`;
  }

  /* ------------------------------------------------------------ the hand */

  const cardEl = (i: number) => handEl.children[i] as HTMLElement | undefined;

  function deal(n: number, instant = false): void {
    const hand = hands[n];
    const log = logs[n];
    H = {
      n,
      data: hand,
      log,
      picked: -1,
      busy: false,
      over: false,
      rings: [],
      pulses: [],
      tokens: [],
      regionBox: null,
      regionAt: 0,
      regionLabel: null,
      placeT: 0,
      placeLabel: null,
      homeLabel: null,
      tape: null,
      moving: 0,
      ans: null,
      frame: null,
      room: null,
    };
    summary = null;
    summaryLabels = [];
    labels!.innerHTML = "";
    root.classList.remove("is-answer", "is-final", "is-docked");
    afterEl!.hidden = true;
    afterEl!.innerHTML = "";
    afterEl!.style.visibility = "";
    finalEl!.hidden = true;
    handEl!.hidden = false;
    handEl!.style.visibility = "";
    for (const a of handEl!.getAnimations()) a.cancel();
    ui!.querySelector(":scope > .dl-banner")?.remove();
    handNoEl!.textContent = `Hand ${n + 1} of ${PER_DAY}`;
    upEl!.textContent = "Up to";
    worthEl!.dataset.value = String(worth(log.clues, log.wrong.length));
    worthEl!.textContent = count(worth(log.clues, log.wrong.length));
    setTries();
    for (const k of ["region", "month"] as ClueKind[]) {
      const b = clueKey[k];
      b.setAttribute("aria-pressed", "false");
      b.disabled = false;
      b.querySelector("[data-op-k]")!.textContent =
        k === "region" ? "Region" : "Month";
    }
    setPrices();
    lockBtn!.disabled = true;
    handEl!.innerHTML = "";
    hand.cards.forEach((c, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "op-card";
      b.dataset.i = String(i);
      b.setAttribute("aria-pressed", "false");
      b.setAttribute(
        "aria-label",
        `Card ${i + 1}, ${nameText(c)}. Tap to pick it, again to lock it in.`,
      );
      b.innerHTML =
        `<span class="op-photo">${imgTag(c.photo)}</span>` +
        `<span class="op-name dl-px15${speciesName(c.name).length > 22 ? " is-long" : ""}" aria-hidden="true"><span>${nameHtml(c, false)}</span></span>` +
        `<span class="op-num-k dl-px15" aria-hidden="true">${i + 1}</span>`;
      b.addEventListener("click", () => pick(i));
      handEl!.append(b);
      if (!instant && !reduced()) {
        b.animate(
          [
            { transform: "translateY(28px)", opacity: 0 },
            { transform: "translateY(-4px)", opacity: 1, offset: 0.7 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 220,
            delay: 30 * i,
            easing: "steps(6, end)",
            fill: "backwards",
          },
        );
      }
    });
    layout();
    void m.reset(!instant && !reduced());
    // A hand already part played: its clues and wrong cards, at once.
    for (const k of log.clues) showClue(k, false);
    log.wrong.forEach((i, w) => markWrong(i, w + 1, false));
    if (H.rings.length) {
      void m.fit(ringView(H.rings[H.rings.length - 1]), {
        animate: false,
        room: room(),
      });
    } else if (H.regionBox) {
      void m.fit(H.regionBox, { animate: false, room: room() });
    }
    m.redraw();
    if (log.done) {
      const si = hand.cards.findIndex((c) => c.stow);
      void reveal(si, true);
      return;
    }
    say(
      `Hand ${n + 1} of ${PER_DAY}. Six species. Find the one that was never recorded at this place.`,
    );
  }

  function setTries(): void {
    const left = TRIES - H!.log.wrong.length;
    Array.prototype.forEach.call(
      triesEl!.children,
      (el: Element, i: number) => {
        el.classList.toggle("is-used", i >= left);
      },
    );
    triesEl!.setAttribute(
      "aria-label",
      `${left} ${left === 1 ? "try" : "tries"} left`,
    );
  }

  function setPrices(): void {
    for (const k of ["region", "month"] as ClueKind[]) {
      if (H!.log.clues.includes(k)) continue;
      const price = priceNow(k, H!.log.wrong.length);
      clueKey[k].querySelector("[data-op-price]")!.textContent =
        `\u2212${count(price)}`;
      clueKey[k].setAttribute(
        "aria-label",
        `${k === "region" ? "Show the region" : "Show the month"} for ${count(price)} points`,
      );
    }
  }

  /** The most the hand is worth, rolling to its new value in whole tens. */
  function roll(to: number): void {
    const from = Number(worthEl!.dataset.value ?? MAX);
    worthEl!.dataset.value = String(to);
    if (reduced() || from === to) {
      worthEl!.textContent = count(to);
      return;
    }
    void tween(
      320,
      (k) => {
        worthEl!.textContent = count(
          Math.round((from + (to - from) * k) / 10) * 10,
        );
      },
      (k) => Math.round(k * 6) / 6,
    );
  }

  /** Points off, popping up off whatever cost them, each press its own. */
  function pop(text: string, rect: DOMRect): void {
    const el = document.createElement("span");
    el.className = "op-pop dl-px25";
    el.setAttribute("aria-hidden", "true");
    el.textContent = text;
    root.append(el);
    el.style.left = `${Math.round(rect.right - 8 - el.offsetWidth)}px`;
    el.style.top = `${Math.round(rect.top - 6 - el.offsetHeight / 2)}px`;
    if (reduced()) {
      setTimeout(() => el.remove(), 900);
      return;
    }
    const an = el.animate(
      [
        { transform: "translateY(8px) scale(1.4)", opacity: 1 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.18 },
        { transform: "translateY(-12px)", opacity: 1, offset: 0.6 },
        { transform: "translateY(-28px)", opacity: 0 },
      ],
      { duration: 760, easing: "steps(9, end)", fill: "forwards" },
    );
    an.onfinish = () => el.remove();
    an.oncancel = () => el.remove();
  }

  function stampIn(el: HTMLElement): void {
    if (reduced()) return;
    el.animate(
      [
        { transform: "scale(1.8) rotate(-8deg)", opacity: 0 },
        { transform: "scale(0.92) rotate(-3deg)", opacity: 1, offset: 0.55 },
        { transform: "rotate(-3deg)", opacity: 1 },
      ],
      { duration: 240, easing: "steps(6, end)", fill: "both" },
    );
  }

  /** A clue on its key, and the region's box on the map. */
  function showClue(k: ClueKind, animate: boolean): void {
    const h = H!;
    const b = clueKey[k];
    const place = h.data.place;
    const shown = k === "region" ? place.continent : MONTHS[place.month - 1];
    b.setAttribute("aria-pressed", "true");
    b.disabled = true;
    const word = b.querySelector<HTMLElement>("[data-op-k]")!;
    word.textContent = shown;
    b.setAttribute(
      "aria-label",
      `${k === "region" ? "Region" : "Month"}: ${shown}`,
    );
    if (animate) stampIn(word);
    if (k === "region") {
      h.regionBox = place.regionBox;
      h.regionAt = animate ? now() : -1e9;
    }
  }

  function buyClue(k: ClueKind): void {
    const h = H;
    if (!h || h.over || h.busy || h.log.clues.includes(k)) return;
    const price = priceNow(k, h.log.wrong.length);
    h.log.clues.push(k);
    persist();
    buySound();
    showClue(k, true);
    roll(worth(h.log.clues, h.log.wrong.length));
    pop(`\u2212${count(price)}`, clueKey[k].getBoundingClientRect());
    if (k === "region" && !h.rings.length) {
      void m.fit(h.regionBox!, { animate: !reduced(), ms: 700, room: room() });
    }
    m.redraw();
    const place = h.data.place;
    say(
      `${k === "region" ? `The place is in ${place.continent}` : `The month is ${MONTHS[place.month - 1]}`}. Up to ${count(worth(h.log.clues, h.log.wrong.length))} points.`,
    );
  }

  function setPicked(i: number): void {
    H!.picked = i;
    Array.prototype.forEach.call(handEl!.children, (b: Element, j: number) => {
      b.setAttribute("aria-pressed", String(j === i));
    });
    lockBtn!.disabled = i < 0;
  }

  function pick(i: number): void {
    const h = H;
    if (!h || h.over || h.busy) return;
    if (h.log.wrong.includes(i)) return;
    if (h.picked === i) {
      void accuse();
      return;
    }
    setPicked(i);
    pickSound(i);
    const c = h.data.cards[i];
    say(`Picked ${nameText(c)}. Lock it in to accuse it.`);
  }

  /**
   * A wrong card: its tag says it was recorded here, a try goes, and its
   * photo flies to the ring round the place. `w` is the wrong count after it.
   */
  function markWrong(i: number, w: number, animate: boolean): Promise<void> {
    const h = H!;
    const el = cardEl(i)!;
    el.setAttribute("aria-disabled", "true");
    el.setAttribute("aria-pressed", "false");
    const tag = document.createElement("span");
    tag.className = "op-tag dl-px15";
    tag.dataset.tier = "3";
    tag.textContent = "Recorded here";
    el.querySelector(".op-photo")!.append(tag);
    el.setAttribute(
      "aria-label",
      `Card ${i + 1}, ${nameText(h.data.cards[i])}. Recorded here.`,
    );
    if (animate) stampIn(tag);
    if (w >= TRIES) {
      return flyLocal(i, null, animate);
    }
    const ring = ringFor(h.data.place.at, h.n + ringSeed(), w);
    const r: Ring = { ...ring, t0: animate ? now() + dur(480) : -1e9 };
    if (!animate) {
      h.rings.push(r);
      return flyLocal(i, { at: ring.c, dx: 0, dy: 0 }, false);
    }
    const fit = m.fit(ringView(ring), {
      animate: !reduced(),
      ms: 620,
      room: room(),
    });
    return Promise.all([
      fit,
      flyLocal(i, { at: ring.c, dx: 0, dy: 0 }, true),
    ]).then(() => {
      r.t0 = now();
      h.rings.push(r);
      m.redraw();
    });
  }

  async function accuse(): Promise<void> {
    const h = H;
    if (!h || h.over || h.busy || h.picked < 0) return;
    const i = h.picked;
    const c = h.data.cards[i];
    h.busy = true;
    setPicked(-1);
    lockBtn!.disabled = true;
    lockSound();
    if (c.stow) {
      h.log.done = true;
      persist();
      await reveal(i, false);
      return;
    }
    // Wrong: this one was recorded here.
    window.setTimeout(() => wrongSound(), 150);
    const before = worth(h.log.clues, h.log.wrong.length);
    h.log.wrong.push(i);
    const w = h.log.wrong.length;
    if (w >= TRIES) h.log.done = true;
    persist();
    setTries();
    const el = cardEl(i)!;
    pop(
      `\u2212${count(before - worth(h.log.clues, w))}`,
      el.getBoundingClientRect(),
    );
    roll(worth(h.log.clues, w));
    setPrices();
    if (w >= TRIES) {
      say(`The ${nameText(c)} was recorded here. Out of tries.`);
      await markWrong(i, w, true);
      await reveal(
        h.data.cards.findIndex((x) => x.stow),
        false,
      );
      return;
    }
    say(
      `The ${nameText(c)} was recorded here. The place is somewhere in the ring. ${TRIES - w} ${TRIES - w === 1 ? "try" : "tries"} left.`,
    );
    await markWrong(i, w, true);
    h.busy = false;
  }

  /**
   * A card's photo flies from the hand to a spot on the map and stays there
   * as a token. `to` is the spot and screen pixels off it, or null for the
   * latest ring's middle.
   */
  function flyLocal(
    i: number,
    to: { at: LonLat; dx: number; dy: number } | null,
    animate: boolean,
  ): Promise<void> {
    const h = H!;
    const last = h.rings[h.rings.length - 1];
    const target = to ?? { at: last ? last.c : h.data.place.at, dx: 0, dy: 0 };
    const tk = makeToken(h.data.cards[i], target.at, target.dx, target.dy, i);
    return fly(cardEl(i)!, tk, 560, animate).then(() => {
      if (animate) {
        h.pulses.push({ at: tk.at, r: phone ? 9 : 7, t0: now() });
      }
      m.redraw();
    });
  }

  function makeToken(
    c: Card,
    where: LonLat,
    dx: number,
    dy: number,
    i: number,
  ): Token {
    const el = document.createElement("span");
    el.className = `op-token${c.stow ? " is-stow" : ""}`;
    el.innerHTML = `<img src="${esc(c.photo)}" alt="" crossorigin="anonymous">`;
    el.hidden = true;
    labels!.append(el);
    const tk: Token = { el, at: where, dx, dy, shown: false, i };
    H!.tokens.push(tk);
    return tk;
  }

  /**
   * The flight: a copy of the photo leaves the card in whole-pixel steps,
   * arcs up and lands on the token's spot, following the map if it moves.
   */
  function fly(
    cardNode: HTMLElement,
    tk: Token,
    ms: number,
    animate = true,
  ): Promise<void> {
    const img = cardNode.querySelector("img");
    const r = img?.getBoundingClientRect();
    if (!animate || reduced() || !img || !r?.width) {
      tk.shown = true;
      m.redraw();
      return Promise.resolve();
    }
    const size = tok();
    const el = document.createElement("div");
    el.className = "op-fly";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<img src="${esc(img.currentSrc || img.src)}" alt="" crossorigin="anonymous">`;
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;
    el.style.transformOrigin = "0 0";
    el.style.transform = `translate(${r.left}px,${r.top}px)`;
    root.append(el);
    const mrect = surface!.getBoundingClientRect();
    flights++;
    const t0 = now();
    const steps = 12;
    return new Promise((resolve) => {
      const frame = (t: number) => {
        const raw = Math.min(1, (t - t0) / ms);
        const k = Math.round(easeInOut(raw) * steps) / steps;
        const p = m.project(tk.at.lon, tk.at.lat);
        const tx = mrect.left + p.x + tk.dx - size / 2;
        const ty = mrect.top + p.y + tk.dy - size / 2;
        const lift =
          Math.sin(Math.PI * k) *
          Math.min(160, Math.abs(ty - r.top) * 0.35 + 40);
        const x = lerp(r.left, tx, k);
        const y = lerp(r.top, ty, k) - lift;
        const sx = lerp(1, size / r.width, k);
        const sy = lerp(1, size / r.height, k);
        el.style.transform = `translate(${snap(x)}px,${snap(y)}px) scale(${sx},${sy})`;
        if (raw < 1) requestAnimationFrame(frame);
        else {
          el.remove();
          tk.shown = true;
          flights--;
          m.redraw();
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }

  /**
   * The camera's box for a ring. A phone's map strip is too short to hold a
   * whole ring below the title, which left it under the title at the world
   * view, so there the camera closes in on the ring's middle, where the
   * token sits, and lets the edge run off the strip.
   */
  function ringView(ring: { c: LonLat; km: number }): Box {
    if (!phone) return ringBox(ring);
    const r = room();
    const open = (surface!.clientHeight || 160) - r.top - r.bottom;
    return ringBox({ c: ring.c, km: ring.km * (open < 120 ? 0.25 : 0.5) });
  }

  /** What sits over the map, as room for the camera to keep clear. */
  function room(): { top: number; bottom: number } {
    const vh = root.clientHeight || innerHeight;
    if (phone) {
      // The panels over the map are away for an answer.
      const over = root.classList.contains("is-answer") ? 0 : titleRest();
      return { top: over + 6, bottom: 6 };
    }
    let top = short ? 64 : 110;
    const c = cluesEl!.getBoundingClientRect();
    if (!root.classList.contains("is-answer") && c.bottom) {
      top = Math.max(c.bottom, titleRest()) + 6;
    }
    let low = vh;
    for (const n of short
      ? [handEl!, afterEl!]
      : [handEl!, afterEl!, lockBtn!]) {
      if (n.hidden) continue;
      if (n !== afterEl && getComputedStyle(n).visibility === "hidden")
        continue;
      const b = n.getBoundingClientRect();
      if (b.height) low = Math.min(low, b.top);
    }
    return { top, bottom: vh - low + 8 };
  }

  /* ---------------------------------------------------------- the answer */

  async function reveal(si: number, restored: boolean): Promise<void> {
    const h = H!;
    h.over = true;
    h.busy = true;
    const hand = h.data;
    const c = hand.cards[si];
    const el = cardEl(si)!;
    const tier = tierOf(h.log);
    const points = pointsOf(h.log);
    const plan = { ...planForTier(tier) };
    if (!plan.run) plan.run = 1600;
    const instant = restored || reduced();
    const tag = document.createElement("span");
    tag.className = "op-tag dl-px15";
    tag.dataset.tier = String(tier);
    tag.textContent = "Stowaway";
    el.querySelector(".op-photo")!.append(tag);
    if (!instant) stampIn(tag);
    Array.prototype.forEach.call(handEl!.children, (b: Element) =>
      b.setAttribute("aria-disabled", "true"),
    );
    h.regionLabel?.remove();
    h.regionLabel = null;
    h.regionBox = null;
    if (!restored) {
      say(
        missed(h.log)
          ? `Out of tries. The stowaway was the ${mid(c)}.`
          : `Found it. The ${mid(c)} is the stowaway.`,
      );
    }
    const place = hand.place;
    const home = homeOf(hand);
    const a: Answer = {
      from: place.at,
      to: home.at,
      box: home.bbox,
      km: hand.home.km,
      frac: entryFraction(place.at, home.at, home.bbox),
      plan,
      t0: -1e9,
      started: false,
      dim: 0,
      boxT: 0,
      findT: 0,
      lockT: 0,
      hitAt: 0,
    };
    // Build the panel that docks at the foot now, so the map can frame the
    // answer in the room it will leave.
    buildAfter(c, tier);
    await wait(instant ? 0 : 260);

    // The five locals gather round the place, and the place's box inks in.
    const rr = tok() * 0.95 + 4;
    const locals = hand.cards
      .map((x, i) => (x.stow ? -1 : i))
      .filter((i) => i >= 0);
    const slots = locals.map((_, n) => {
      const ang = -Math.PI / 2 + (n * 2 * Math.PI) / locals.length;
      return { dx: Math.cos(ang) * rr, dy: Math.sin(ang) * rr };
    });
    const pb = place.bbox;
    const pad = 3.5;
    const placeView = {
      w: pb.w - pad,
      e: pb.e + pad,
      s: pb.s - pad,
      n: pb.n + pad,
    };
    root.classList.add("is-answer");
    const fitPlace = m.fit(placeView, {
      animate: !instant,
      ms: 620,
      room: room(),
      free: true,
    });
    const moves: Promise<void>[] = [];
    locals.forEach((i, n) => {
      const have = h.tokens.find((tk) => tk.i === i);
      if (have) {
        moves.push(
          slide(have, place.at, slots[n].dx, slots[n].dy, instant ? 0 : 520),
        );
      } else {
        const tk = makeToken(
          hand.cards[i],
          place.at,
          slots[n].dx,
          slots[n].dy,
          i,
        );
        moves.push(
          wait(instant ? 0 : 70 * n).then(() =>
            fly(cardEl(i)!, tk, 600, !instant),
          ),
        );
      }
    });
    await fitPlace;
    h.rings = [];
    void tween(
      instant ? 0 : 300,
      (k) => {
        h.placeT = k;
        m.redraw();
      },
      (k) => Math.round(k * 10) / 10,
    );
    const pl = document.createElement("span");
    pl.className = "dl-place dl-px25";
    pl.textContent = place.name;
    labels!.append(pl);
    h.placeLabel = pl;
    m.redraw();
    if (!instant) {
      pl.animate(
        [{ transform: "translateY(10px)", opacity: 0 }, { opacity: 1 }],
        {
          duration: 160,
          easing: "steps(4, end)",
          composite: "add",
        },
      );
    }
    await Promise.all(moves);
    await wait(instant ? 0 : 280);

    // The stowaway's card joins them, then sets off home.
    const stowTk = makeToken(c, place.at, 0, 0, si);
    if (!phone) {
      // The emptied hand steps down out of the way as the stowaway leaves it.
      if (!instant) {
        el.style.visibility = "hidden";
        const an = handEl!.animate(
          [{ transform: "none" }, { transform: "translateY(130%)" }],
          { duration: 220, easing: "steps(5, end)", fill: "forwards" },
        );
        an.onfinish = () => {
          handEl!.style.visibility = "hidden";
          an.cancel();
        };
      } else handEl!.style.visibility = "hidden";
    }
    afterEl!.hidden = false;
    afterEl!.style.visibility = "hidden";
    // Room round both ends for the tokens and the names.
    const w0 = Math.min(place.bbox.w, home.bbox.w);
    const e0 = Math.max(place.bbox.e, home.bbox.e);
    const s0 = Math.min(place.bbox.s, home.bbox.s);
    const n0 = Math.max(place.bbox.n, home.bbox.n);
    const mx = clamp((e0 - w0) * 0.3, 2, 16);
    const my = clamp((n0 - s0) * 0.3, 1.5, 9);
    const frame: Box = {
      w: m.round ? w0 - mx : Math.max(-180, w0 - mx),
      e: m.round ? e0 + mx : Math.min(180, e0 + mx),
      s: Math.max(-85, s0 - my),
      n: Math.min(85, n0 + my),
    };
    layout(true);
    await fly(el, stowTk, 460, !instant);
    h.room = room();
    h.frame = frame;
    await m.fit(frame, {
      animate: !instant,
      ms: 820,
      room: h.room,
      free: true,
    });

    stowTk.ride = true;
    if (instant) {
      a.started = true;
      a.t0 = now() - 1e6;
      a.boxT = a.findT = a.lockT = 1;
      h.ans = a;
      showHome(false);
      // Under reduced motion the answer is all at once, with only its note.
      if (!restored) hitSound(tier as SoundTier);
      finish(a, tier, points, c, false, restored);
      return;
    }
    a.t0 = now();
    a.started = true;
    h.ans = a;
    const tape = document.createElement("span");
    tape.className = "dl-tape dl-px15";
    tape.textContent = "0 mi";
    labels!.append(tape);
    h.tape = tape;
    m.redraw();
    await wait(plan.run);
    const inkIn = (d: number) =>
      tween(
        d,
        (k) => {
          a.boxT = k;
          m.redraw();
        },
        (k) => Math.round(k * 12) / 12,
      );
    const closeIn = () =>
      tween(
        plan.slam,
        (k) => {
          a.findT = k;
          m.redraw();
        },
        (k) => k,
      );
    if (plan.hold > 0) {
      holdSound(plan.hold);
      const ink = Math.min(320, plan.hold);
      await Promise.all([
        tween(
          plan.hold,
          (k) => {
            a.dim = plan.dim * k;
            m.redraw();
          },
          (k) => k * k,
        ),
        wait(plan.hold - ink).then(() => inkIn(ink)),
      ]);
      await closeIn();
    } else {
      await wait(plan.glide);
      await Promise.all([inkIn(300), closeIn()]);
    }
    a.hitAt = now();
    hitSound(tier as SoundTier);
    if (plan.flash) tape.dataset.tier = String(tier);
    if (plan.hold > 0) {
      void tween(
        320,
        (k) => {
          a.dim = plan.dim * (1 - k);
          m.redraw();
        },
        (k) => Math.round(k * 4) / 4,
      );
    }
    m.redraw();
    await tween(
      plan.stamp ? 280 : 220,
      (k) => {
        a.lockT = k;
        m.redraw();
      },
      (k) => k,
    );
    showHome(true);
    await finish(a, tier, points, c, true, false);
  }

  function slide(
    tk: Token,
    to: LonLat,
    dx: number,
    dy: number,
    ms: number,
  ): Promise<void> {
    const from = { lon: tk.at.lon, lat: tk.at.lat, dx: tk.dx, dy: tk.dy };
    const h = H!;
    h.moving++;
    return tween(
      ms,
      (k) => {
        tk.at = {
          lon: lerp(from.lon, to.lon, k),
          lat: lerp(from.lat, to.lat, k),
        };
        tk.dx = lerp(from.dx, dx, k);
        tk.dy = lerp(from.dy, dy, k);
        m.redraw();
      },
      (k) => Math.round(easeInOut(k) * 10) / 10,
    ).then(() => {
      h.moving--;
    });
  }

  function showHome(animate: boolean): void {
    const h = H!;
    const hl = document.createElement("span");
    hl.className = "dl-place dl-px25";
    hl.textContent = h.data.home.name;
    labels!.append(hl);
    h.homeLabel = hl;
    if (h.tape) {
      const gone = h.tape;
      h.tape = null;
      if (animate && !reduced()) {
        const an = gone.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 160,
          delay: 400,
          easing: "steps(2, end)",
          fill: "forwards",
        });
        an.onfinish = () => gone.remove();
      } else gone.remove();
    }
    m.redraw();
  }

  const triesText = (tier: number) =>
    tier === 0 ? "Out of tries" : `On the ${TRY_WORD[H!.log.wrong.length]}`;

  function banner(tier: number): HTMLElement {
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(tier);
    el.innerHTML = `<b class="dl-px25">${VERDICT[tier]}</b><span class="dl-px15">${triesText(tier)}</span>`;
    return el;
  }

  function listText(names: string[]): string {
    return names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`
      : names.join("");
  }

  function buildAfter(c: Card, tier: number): void {
    const h = H!;
    const hand = h.data;
    const { place, home, evidence: ev } = hand;
    const locals = hand.cards.filter((x) => !x.stow);
    const intro = locals.filter((x) => x.standing === "introduced");
    const introText = intro.length
      ? ` The ${intro.map(mid).join(" and the ")} ${intro.length > 1 ? "were" : "was"} brought here by people, and ${intro.length > 1 ? "they still count" : "still counts"}.`
      : "";
    const captive = ev.captive
      ? ` The ${ev.captive === 1 ? "one record" : `${count(ev.captive)} records`} within that distance ${ev.captive === 1 ? "is of a captive animal" : "are all of captive animals"}.`
      : "";
    const credits = hand.cards
      .map(
        (x) =>
          `${esc(speciesName(x.name))}: &copy; ${esc(x.by)}, ${esc(x.licence)} (<a href="${esc(x.photoSource)}" target="_blank" rel="noopener">photo</a>)`,
      )
      .join("; ");
    const isLast = h.n + 1 >= PER_DAY;
    afterEl!.innerHTML =
      `<div class="op-after-card">${imgTag(c.photo)}</div>` +
      `<div class="op-after-body">` +
      `<p class="op-line dl-px25">${esc(speciesName(c.name))}, <span>${milesText(home.km)} from home, ${esc(at(home.name))}</span></p>` +
      (c.fact ? `<p class="op-fact">${esc(c.fact)}</p>` : "") +
      `<details class="op-how-we"><summary>How we know</summary>` +
      `<p>It was recorded at <a href="${esc(home.url)}" target="_blank" rel="noopener">${esc(at(home.name))}</a> in ${MONTHS[home.month - 1]}. iNaturalist has <a href="${esc(ev.allUrl)}" target="_blank" rel="noopener">no record of it in the wild within ${count(ev.miles)} miles of ${esc(at(place.name))}</a>, in any month.${captive}</p>` +
      `<p>The other five were all recorded at <a href="${esc(place.url)}" target="_blank" rel="noopener">${esc(at(place.name))}</a> in ${MONTHS[place.month - 1]}, at least twice each: <a href="${esc(hand.check)}" target="_blank" rel="noopener">the ${esc(listText(locals.map(mid)))}</a>.${esc(introText)}</p>` +
      `<p>Photos: ${credits}.</p>` +
      `</details>` +
      imgTag(c.photo, "op-after-photo") +
      `</div>` +
      `<div class="op-after-side">` +
      `<b class="op-got" data-op-got>0</b>` +
      `<button type="button" class="dl-key dl-key-amber op-next" data-op-next>${isLast ? "See your set" : "Next hand"}</button>` +
      `</div>`;
    afterEl!.prepend(banner(tier));
    afterEl!.querySelector("[data-op-next]")!.addEventListener("click", next);
    // Opening "How we know" takes room from the map, so the answer is
    // framed again.
    afterEl!.querySelector(".op-how-we")!.addEventListener("toggle", () => {
      if (!H?.frame || phone) return;
      H.room = room();
      void m.fit(H.frame, {
        animate: !reduced(),
        ms: 360,
        room: H.room,
        free: true,
      });
    });
  }

  async function finish(
    a: Answer,
    tier: number,
    points: number,
    c: Card,
    animate: boolean,
    restored: boolean,
  ): Promise<void> {
    const h = H!;
    const hand = h.data;
    afterEl!.style.visibility = "";
    handEl!.style.visibility = "hidden";
    root.classList.add("is-docked");
    root.querySelectorAll(".op-pop").forEach((n) => n.remove());
    layout(true);
    if (!phone) {
      const b = banner(tier);
      ui!.append(b);
      if (animate) {
        b.animate(
          [
            { transform: "translateY(-110%)" },
            { transform: "translateY(16px)", offset: 0.4 },
            { transform: "translateY(-5px)", offset: 0.62 },
            { transform: "translateY(0)" },
          ],
          { duration: 300, easing: "steps(8, end)", fill: "backwards" },
        );
        if (a.plan.stamp) {
          b.querySelector("b")!.animate(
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
      }
    }
    if (animate) {
      window.setTimeout(() => stampSound(), 120);
      afterEl!.animate(
        [
          { transform: "translateY(40px)", opacity: 0 },
          { transform: "translateY(-4px)", opacity: 1, offset: 0.7 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 240, easing: "steps(6, end)", fill: "backwards" },
      );
    }
    // The names come out from behind their bars.
    hand.cards.forEach((x, i) => {
      const n = cardEl(i)?.querySelector(".op-name > span");
      if (n) n.innerHTML = nameHtml(x, true);
    });
    upEl!.textContent = "Score";
    const got = afterEl!.querySelector<HTMLElement>("[data-op-got]")!;
    got.setAttribute("aria-label", `${count(points)} points`);
    if (!restored) {
      say(
        `${VERDICT[tier]}. The ${mid(c)} is from ${at(hand.home.name)}, ${milesText(hand.home.km)} away. The place was ${at(hand.place.name)} in ${MONTHS[hand.place.month - 1]}. ${count(points)} points.`,
      );
    }
    const nextKey = afterEl!.querySelector<HTMLElement>("[data-op-next]")!;
    if (!animate) {
      worthEl!.textContent = count(points);
      got.textContent = count(points);
      h.busy = false;
      if (keyed) nextKey.focus({ preventScroll: true });
      return;
    }
    // Next hand works from the moment it shows, whether or not the points
    // have finished counting.
    h.busy = false;
    await wait(160);
    const d = Math.min(a.plan.count, 500 + points / 2);
    await tween(
      d,
      (k) => {
        if (H !== h) return;
        const v = points * countEase(a.plan, k);
        const s = count(k >= 1 ? points : Math.floor(v / 10) * 10);
        if (s !== got.textContent && points > 0) tickSound(0.6 + 0.4 * k, true);
        worthEl!.textContent = s;
        got.textContent = s;
      },
      (k) => {
        const steps = Math.max(6, Math.round(d / 40));
        return Math.round(k * steps) / steps;
      },
    );
    if (keyed && H === h) nextKey.focus({ preventScroll: true });
  }

  function next(): void {
    if (!H || H.busy) return;
    shownHand = H.n + 1;
    persist();
    if (shownHand < PER_DAY) {
      nextSound();
      deal(shownHand);
    } else showFinal(true);
  }

  /* ------------------------------------------------------------ the set */

  function showFinal(animate: boolean): void {
    const total = logs.reduce((s, l) => s + pointsOf(l), 0);
    root.classList.remove("is-answer", "is-docked");
    root.classList.add("is-final");
    ui!.querySelector(":scope > .dl-banner")?.remove();
    labels!.innerHTML = "";
    afterEl!.hidden = true;
    H = null;
    summaryLabels = [];
    summary = hands.map((hand, i) => {
      const stow = hand.cards.find((c) => c.stow)!;
      const l = document.createElement("span");
      l.className = "op-token";
      l.innerHTML = `<img src="${esc(stow.photo)}" alt="" crossorigin="anonymous">`;
      labels!.append(l);
      summaryLabels.push({ el: l, at: hand.home.at });
      return { from: hand.place.at, to: hand.home.at, tier: tierOf(logs[i]) };
    });
    upEl!.textContent = "Set total";
    worthEl!.textContent = count(total);
    handNoEl!.textContent =
      mode === "daily" ? dailyName("set") : `More set ${moreNo()}`;
    const credits = hands.flatMap((hand) =>
      hand.cards.map(
        (c) =>
          `${esc(speciesName(c.name))}: &copy; ${esc(c.by)}, ${esc(c.licence)} (<a href="${esc(c.photoSource)}" target="_blank" rel="noopener">photo</a>)`,
      ),
    );
    const sources = hands.map((hand) => {
      const stow = hand.cards.find((c) => c.stow)!;
      const ev = hand.evidence;
      return `${esc(speciesName(stow.name))} near ${esc(at(hand.place.name))}: <a href="${esc(ev.url)}" target="_blank" rel="noopener">no wild records within ${count(ev.miles)} miles</a>${ev.captive ? `, ${count(ev.captive)} captive` : ""}`;
    });
    const native = sharesNatively();
    // The title panel and its tabs are away once the set is over on a
    // laptop, so the card is the way on to the other mode. Extras have no
    // share: the share text is about today's set.
    let keys: string;
    if (mode === "daily") {
      keys =
        setKey("out-of-place") +
        `<button type="button" class="dl-key" data-op-to="more">${otherName("set")}</button>` +
        `<button type="button" class="dl-key" data-op-copy>${native ? "Share result" : "Copy result"}</button>` +
        `<p class="dl-px15">${setLine()}</p>`;
    } else if (more.played.length < MORE_PER_DAY) {
      keys =
        `<button type="button" class="dl-key dl-key-amber" data-op-more-next>Next set</button>` +
        `<button type="button" class="dl-key" data-op-to="daily">Today's set</button>` +
        `<p class="dl-px15">${more.played.length} of ${MORE_PER_DAY} played today</p>`;
    } else {
      const day10 = more.played.reduce(
        (sum, i) => sum + (more.scores[String(i)] ?? 0),
        0,
      );
      keys =
        `<p class="dl-px15 op-day-total">That's all ten for today, ${count(day10)} points. Ten more turn up tomorrow</p>` +
        `<button type="button" class="dl-key dl-key-amber" data-op-to="daily">Today's set</button>`;
    }
    const heading =
      mode === "daily"
        ? `Out of place ${list}<span>${esc(shortDate(today))} · five hands</span>`
        : `More sets<span>Set ${moreNo()} of ${MORE_PER_DAY} today · five hands</span>`;
    finalEl!.innerHTML =
      `<h2 class="dl-px25" id="op-final-h">${heading}</h2>` +
      `<ol class="op-rows">${hands
        .map((hand, i) => {
          const stow = hand.cards.find((c) => c.stow)!;
          const tier = tierOf(logs[i]);
          return `<li data-tier="${tier}"><i class="op-sq" role="img" aria-label="${VERDICT[tier]}"></i><div><b>${esc(speciesName(stow.name))}</b><small>${esc(hand.place.name)}, ${MONTHS[hand.place.month - 1]}</small><small>Home: ${esc(hand.home.name)}, ${milesText(hand.home.km)}</small></div><em>${count(pointsOf(logs[i]))}</em><img class="op-row-pic" src="${esc(stow.photo)}" alt="" crossorigin="anonymous"></li>`;
        })
        .join("")}</ol>` +
      `<div class="op-final-side"><div class="op-total"><span class="dl-px15">Total of ${count(PER_DAY * MAX)}</span><b>${count(total)}</b></div>` +
      `<div class="op-final-keys">${keys}` +
      `<span class="dl-sr" data-op-copied aria-live="polite"></span></div></div>` +
      `<details class="op-credits"><summary>Photos and sources</summary><p class="op-lead">Every local is a research-grade iNaturalist record from that place and month, at least two of each. Each stowaway was checked against iNaturalist for records near the place in any month. Terrain and borders from Natural Earth.</p><p>${sources.join("<br>")}</p><p>${credits.join("<br>")}</p></details>`;
    finalEl!.hidden = false;
    fitNames();
    void document.fonts?.ready.then(fitNames);
    finalEl!
      .querySelectorAll<HTMLElement>("[data-op-to]")
      .forEach((b) =>
        b.addEventListener(
          "click",
          () =>
            void setMode(b.dataset.opTo === "more" ? "more" : "daily", true),
        ),
      );
    finalEl!
      .querySelector("[data-op-more-next]")
      ?.addEventListener("click", () => startNextMore());
    const copy =
      finalEl!.querySelector<HTMLButtonElement>("[data-op-copy]") ??
      finalEl!.querySelector<HTMLButtonElement>(".op-final-keys .dl-key")!;
    if (mode === "daily")
      copy.addEventListener("click", () => {
        const text = shareText(
          "Out of place",
          list,
          today,
          shareLines(logs, TIER_SQUARE),
          SHARE_URL,
        );
        if (native) {
          navigator.share({ text }).catch(() => {});
          return;
        }
        copyText(text, copy);
      });
    layout();
    const all = { w: 180, e: -180, s: 90, n: -90 };
    for (const hand of hands) {
      for (const p of [hand.place.at, hand.home.at]) {
        all.w = Math.min(all.w, p.lon - 6);
        all.e = Math.max(all.e, p.lon + 6);
        all.s = Math.min(all.s, p.lat - 6);
        all.n = Math.max(all.n, p.lat + 6);
      }
    }
    const sc = q("[data-op-score]")!.getBoundingClientRect();
    void m.fit(all, {
      animate: animate && !reduced(),
      ms: 700,
      room: {
        top: phone ? 6 : sc.bottom + 6,
        bottom: phone
          ? 6
          : (root.clientHeight || innerHeight) -
            finalEl!.getBoundingClientRect().top +
            8,
      },
    });
    m.redraw();
    if (animate && !reduced()) {
      finalEl!.animate(
        [
          { transform: "translateY(30px)", opacity: 0 },
          { transform: "translateY(-4px)", opacity: 1, offset: 0.7 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 260, easing: "steps(6, end)", fill: "backwards" },
      );
    }
    if (keyed) copy.focus({ preventScroll: true });
    if (animate) doneSound();
    say(`Set over. ${count(total)} of ${count(PER_DAY * MAX)} points.`);
  }

  function copyText(text: string, key: HTMLButtonElement): void {
    const out = finalEl!.querySelector("[data-op-copied]");
    const done = () => {
      if (out) out.textContent = "Copied";
      key.textContent = "Copied";
      setTimeout(() => {
        key.textContent = "Copy result";
      }, 1600);
    };
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try {
        document.execCommand("copy");
        done();
      } catch {
        if (out) out.textContent = "Couldn't copy. Please try again.";
      }
      ta.remove();
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  /* ------------------------------------------------------------ layout */

  /**
   * Which layout the screen gets, and on a phone how tall the map and the
   * photos are: the map at least 2.4:1 and at most 1.6:1, and the photos as
   * tall as 0.56 of their width when there's room, shrinking before the map
   * does, so Lock it in and every card stay on one screen.
   */
  /** The title's bottom edge at rest: offsets ignore its slide. */
  function titleRest(): number {
    return titleEl!.offsetTop + titleEl!.offsetHeight;
  }

  function layout(answer = false): void {
    const vw = document.documentElement.clientWidth || innerWidth;
    const vh = root.clientHeight || innerHeight;
    phone = vw < PHONE_BELOW && vh >= SHORT_BELOW * 0.9;
    short = !phone && vh < SHORT_BELOW;
    root.classList.toggle("op-phone", phone);
    root.classList.toggle("op-short", short);
    root.style.removeProperty("--after-top");
    if (!phone) {
      root.style.removeProperty("--map-h");
      root.style.removeProperty("--ph");
      // Where the title rests, not where it is: it slides off the top for an
      // answer, and is still on its way back when the next hand is laid out.
      const under = `${titleRest() + 14}px`;
      root.style.setProperty("--clues-top", under);
      root.style.setProperty(
        "--clues-left",
        `${titleEl!.offsetLeft + titleEl!.offsetWidth + 14}px`,
      );
      root.style.setProperty("--how-top", under);
      m.redraw();
      return;
    }
    const w = vw;
    const most = Math.floor(w / 1.6);
    const least = Math.round(w / 2.4);
    if (root.classList.contains("is-final")) {
      const h = Math.min(most, vh - finalEl!.offsetHeight - 18);
      root.style.setProperty("--map-h", `${Math.max(least * 0.8, h)}px`);
    } else if (
      answer ||
      (root.classList.contains("is-answer") && !afterEl!.hidden)
    ) {
      // Measured without the photo, which only fills what's left over.
      const ph = afterEl!.querySelector<HTMLElement>(".op-after-photo");
      if (ph) ph.style.display = "none";
      root.style.setProperty("--after-top", "auto");
      const h = Math.min(most, vh - afterEl!.offsetHeight - 18);
      if (ph) ph.style.display = "";
      const mh = Math.max(least * 0.8, h);
      root.style.setProperty("--map-h", `${mh}px`);
      root.style.setProperty("--after-top", `${mh + 10}px`);
      // A sliver of photo reads as a glitch: it shows only with room to see
      // it, under the words.
      const body = afterEl!.querySelector<HTMLElement>(".op-after-body");
      if (ph && body) {
        let words = 0;
        for (const el of body.children) {
          if (el !== ph) words += (el as HTMLElement).offsetHeight + 10;
        }
        ph.style.display = body.clientHeight - words < 64 ? "none" : "";
      }
    } else {
      // Keys under the map (9 + 36 + 4 drop + 9), the hand's three rows of
      // two (each a photo, a 28px name strip and a 4px drop, 8px apart) and
      // 8px under it.
      const keys = 9 + 36 + 4 + 9;
      const cw = (w - 20 - 8) / 2;
      const fixed = keys + 3 * (28 + 4) + 2 * 8 + 8;
      let ph = Math.round(cw * 0.56);
      let h = vh - fixed - 3 * ph;
      if (h < least) {
        h = least;
        ph = Math.max(48, Math.floor((vh - fixed - h) / 3));
      }
      h = Math.min(h, most);
      root.style.setProperty("--ph", `${ph}px`);
      root.style.setProperty("--map-h", `${Math.floor(h)}px`);
    }
    m.redraw();
  }

  /**
   * A result row's name keeps its size unless one of its words is wider than
   * the column beside the score ("Australasian" at 1280). Then that name
   * steps down a pixel at a time to 13 px, and only past that may a word
   * break. The place lines are already 13 px, so a place word too wide
   * ("Xishuangbanna") breaks rather than running into the next row.
   */
  function tooWide(el: HTMLElement): boolean {
    if (el.scrollWidth > el.clientWidth) return true;
    // scrollWidth rounds, so a line over by under a pixel needs the text's own box.
    const text = document.createRange();
    text.selectNodeContents(el);
    const right = el.getBoundingClientRect().right;
    return [...text.getClientRects()].some((r) => r.right > right);
  }
  function fitNames(): void {
    if (!finalEl || finalEl.hidden) return;
    for (const b of finalEl.querySelectorAll<HTMLElement>(".op-rows b")) {
      b.style.removeProperty("font-size");
      b.classList.remove("op-break");
      let size = parseFloat(getComputedStyle(b).fontSize);
      while (tooWide(b) && size > 13) {
        size -= 1;
        b.style.fontSize = `${size}px`;
      }
      b.classList.toggle("op-break", tooWide(b));
    }
    for (const line of finalEl.querySelectorAll<HTMLElement>(
      ".op-rows small",
    )) {
      line.classList.remove("op-break");
      line.classList.toggle("op-break", tooWide(line));
    }
  }

  let resizeTimer = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      layout(root.classList.contains("is-docked"));
      fitNames();
      if (H?.frame && H.over) {
        H.room = room();
        void m.fit(H.frame, { animate: false, room: H.room, free: true });
      }
    }, 80);
  });

  /* ------------------------------------------------------------ How to play */

  function openHow(open: boolean): void {
    if (!howPanel || !howKey) return;
    if (howPanel.hidden === !open) return;
    howPanel.hidden = !open;
    howKey.setAttribute("aria-expanded", String(open));
    if (!open) return;
    if (!reduced()) {
      howPanel.animate(
        [
          { transform: "translateY(-12px) scale(0.92)", opacity: 0 },
          {
            transform: "translateY(-4px) scale(1.02)",
            opacity: 1,
            offset: 0.6,
          },
          { transform: "none", opacity: 1 },
        ],
        { duration: 180, easing: "steps(4, end)" },
      );
    }
    howPanel.querySelectorAll(".op-how-art *").forEach((el) => {
      for (const an of el.getAnimations()) an.currentTime = 0;
    });
  }
  howKey?.addEventListener("click", () => openHow(Boolean(howPanel?.hidden)));
  howClose?.addEventListener("click", () => {
    openHow(false);
    howKey?.focus();
  });
  document.addEventListener("pointerdown", (e) => {
    const target = e.target as Node | null;
    if (
      howPanel &&
      !howPanel.hidden &&
      target &&
      !howPanel.contains(target) &&
      !howKey?.contains(target)
    ) {
      openHow(false);
    }
  });

  /* ------------------------------------------------------------ input */

  clueKey.region.addEventListener("click", () => buyClue("region"));
  clueKey.month.addEventListener("click", () => buyClue("month"));
  lockBtn.addEventListener("click", () => void accuse());

  // Focus follows the game only for someone playing from the keyboard.
  addEventListener("keydown", () => (keyed = true), true);
  addEventListener("pointerdown", () => (keyed = false), true);

  // Browsers start audio only inside a gesture.
  root.addEventListener("pointerdown", () => unlockSound(), true);
  addEventListener("keydown", () => unlockSound(), true);

  // Keys and cards press down under the pointer, each press its own.
  root.addEventListener("pointerdown", (e) => {
    const k = (e.target as Element | null)?.closest<HTMLElement>(
      ".dl-key, .op-card",
    );
    if (!k || (k as HTMLButtonElement).disabled) return;
    if (k.getAttribute("aria-disabled") === "true") return;
    k.classList.add("is-down");
    const up = () => {
      k.classList.remove("is-down");
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && howPanel && !howPanel.hidden) {
      openHow(false);
      howKey?.focus();
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      const k = (e.target as Element | null)?.closest?.<HTMLElement>(".dl-key");
      if (k && !(k as HTMLButtonElement).disabled) {
        k.classList.add("is-down");
        setTimeout(() => k.classList.remove("is-down"), 110);
      }
    }
  });
  window.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !H || H.over) return;
    if (howPanel && !howPanel.hidden) return;
    if (/^[1-6]$/.test(e.key)) {
      const i = Number(e.key) - 1;
      pick(i);
      cardEl(i)?.focus({ preventScroll: true });
      e.preventDefault();
    } else if (e.key === "Escape" && H.picked >= 0) {
      setPicked(-1);
      unpickSound();
    }
  });

  // For checks in a test browser: window.__op.state(), .pick(i), .lock().
  (window as unknown as { __op: unknown }).__op = {
    state: () => ({
      at: shownHand,
      logs,
      H,
      phone,
      short,
      mode,
      setIndex,
      more,
    }),
    pick,
    lock: () => accuse(),
    stowIndex: () => (H ? H.data.cards.findIndex((c) => c.stow) : -1),
    next,
    setMode: (m: Mode) => setMode(m, true),
    project: (lon: number, lat: number) => m.project(lon, lat),
    room: () => room(),
    nextMore: () => startNextMore(),
  };

  /* ------------------------------------------------------- the modes */

  /** Put the set on the board as far as it's been played. */
  function begin(restored: boolean): void {
    stopHold();
    syncDate();
    layout();
    if (shownHand >= PER_DAY) showFinal(false);
    else deal(shownHand, restored);
  }

  /** The tabs and the address say which mode is on the board. */
  function showMode(next: Mode, fromUser: boolean): void {
    modesEl
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((b) =>
        b.setAttribute("aria-checked", String(b.dataset.value === next)),
      );
    if (fromUser) {
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${next === "more" ? "#more-sets" : ""}`,
      );
    }
  }

  /** While More sets loads, the board can't be played. */
  function setLoading(on: boolean): void {
    handEl!.inert = on;
    cluesEl!.inert = on;
    lockBtn!.inert = on;
    root.classList.toggle("op-loading", on);
  }

  /** Deal a More set this browser hasn't started, if today's ten aren't used up. */
  function startNextMore(): void {
    if (!morePack || (H && H.busy)) return;
    if (more.played.length >= MORE_PER_DAY) return;
    const i = pickMore(dayOrder(morePack.sets.length, day), more);
    if (i === null) return;
    more = startMore(more, i);
    more = { ...more, played: [...more.played, i] };
    setIndex = i;
    hands = unpackSet(morePack, i);
    logs = readLogs(null);
    shownHand = 0;
    persist();
    nextSound();
    begin(false);
  }

  let wanted: Mode = "daily";
  let switching = 0;
  async function setMode(next: Mode, fromUser: boolean): Promise<void> {
    if (next === "more" && toToday()) return;
    // A hand mid-answer finishes first; its flights and timers own the board.
    if (H?.busy) {
      showMode(mode, false);
      return;
    }
    const ticket = ++switching;
    wanted = next;
    showMode(next, fromUser);
    if (next === "daily") {
      setLoading(false);
      begin(loadDaily());
      return;
    }
    if (!morePack) {
      setLoading(true);
      if (dateEl) dateEl.textContent = "Loading more sets...";
      try {
        const m = await import("./out-of-place-more.json");
        morePack = m.default as unknown as PackedData;
      } catch {
        if (ticket !== switching) return;
        // Back to today's set, which is always there. A pool that won't load
        // is usually a deploy that replaced it, so a reload fixes it.
        setLoading(false);
        showMode("daily", fromUser);
        begin(loadDaily());
        if (dateEl)
          dateEl.textContent =
            "More sets didn't load. Reload the page to try again.";
        return;
      }
      if (ticket !== switching || wanted !== "more") return;
      setLoading(false);
    }
    const raw = readStore(MORE_KEY);
    more = readMore(raw, day);
    const cur = readMoreSet(raw, morePack.sets.length);
    mode = "more";
    const finished = cur ? cur.hands.every((l) => l.done) : false;
    if (cur && (!finished || more.played.includes(cur.set))) {
      // A set left half played yesterday counts as today's first.
      if (!more.played.includes(cur.set))
        more = { ...more, played: [...more.played, cur.set] };
      setIndex = cur.set;
      hands = unpackSet(morePack, cur.set);
      logs = cur.hands;
      shownHand = finished ? PER_DAY : cur.at;
      begin(true);
    } else if (more.played.length < MORE_PER_DAY) {
      startNextMore();
    } else {
      // Ten played but none to show, which only a cleared or edited store
      // can cause. Today's set is still there to play.
      showMode("daily", fromUser);
      begin(loadDaily());
      if (dateEl) dateEl.textContent = "That's all ten more sets for today";
    }
  }

  if (modesEl) {
    initUnderlineTabs(modesEl);
    modesEl.addEventListener("utabs:change", (event) => {
      const value = (event as CustomEvent<string>).detail;
      const next: Mode = value === "more" ? "more" : "daily";
      if (next !== wanted || next !== mode) void setMode(next, true);
    });
  }

  /* ------------------------------------------------------------ start */

  layout();
  if (location.hash === "#more-sets") {
    // Today's set sits under the loading More set, so the board is never empty.
    begin(loadDaily());
    void setMode("more", false);
  } else {
    begin(loadDaily());
  }
}
