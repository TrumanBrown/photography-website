/**
 * How high, a daily puzzle: six animals were recorded round one real spot in
 * one month, and you guess how high the spot is.
 *
 * The animals arrive the widest-ranging first. Each card says where half of
 * its sightings are by height, and picking one draws that band across the
 * mountain. Nothing on the gauge adds the cards up: their bars and the
 * bracket where they overlap come only with the answer, since drawn while
 * guessing they gave it away (Truman, 2026-12-17). Each card
 * after the first costs 500 points, priced on the card. You plant a flag on
 * the mountain's west flank (drag, tap, arrow keys), then lock it in.
 *
 * The answer comes in two stories, one at a time (Truman, 2026-11-28: "if
 * you're going to do the zoom in, make sure to do it cleanly"):
 *
 * 1. On the same mountain, a marker runs from your flag to the true height,
 *    its tape crawling into the last feet; a close guess holds while the
 *    mountain darkens round both, then the hit flashes in the tier's colour
 *    and the verdict drops in (./day-list-reveal via planForTier).
 * 2. The made-up mountain goes away completely, leaving the sky, and the
 *    camera tilts down onto the real view from the spot: what you'd see
 *    standing there, worked out from height and land-cover data
 *    (scripts/build-how-high-views.mjs), with the summits in it named. The
 *    gauge stays as it is beside it, since heights can't be read off a view.
 *    A spot with nothing standing over it (a flat city) keeps the drawing
 *    from before: a slice of the land sweeps in on the same gauge and the
 *    camera zooms to it, gauge, bars and land together.
 *
 * Today's spot is the same for everyone (./how-high.json). More spots deals
 * up to ten more a day per browser from ./how-high-more.json, a pool the
 * daily rotation never uses, loaded only when More spots is opened.
 *
 * Every number a player reads is in feet (src/lib/units.ts); the drawing
 * stays in metres, the unit of the terrain tiles the land comes from.
 *
 * Built on the daily puzzles' shared pixel world (./pixel-game,
 * ./puzzle-daily, ./puzzle-sound, src/styles/pixel-game.css). The rounds are
 * built by scripts/build-how-high.mjs; photos load from the iNaturalist
 * open-data bucket, so a play makes no API calls.
 *
 * Mounted by src/components/hobbies/HowHigh.astro via [data-hh-*] hooks.
 */
import { initUnderlineTabs, prefersReducedMotion, rollTo } from "../motion";
import { feetToMetres, metresToFeet } from "../units";
import { outlined, px, shade, sprite, type Frame } from "./day-list-pixel";
import {
  countEase,
  crawl,
  flashAt,
  hitEnds,
  ripplesAt,
} from "./day-list-reveal";
import {
  clamp,
  darken,
  drawPinMotion,
  easeOut,
  finder,
  flashFrame,
  isDark,
  palette,
  pixelMap,
  planForTier,
  ripple,
  tierRgb,
  tween,
  type RGB,
} from "./pixel-game";
import { createPinMotion } from "./pin-drop";
import { paintSky as paintViewSky, skyOf } from "./hiking-scene";
import { paintKinds } from "./real-view";
import {
  MORE_PER_DAY,
  backKey,
  dayNumber,
  dayOrder,
  pickMore,
  readMore,
  readStore,
  isYesterday,
  otherName,
  playDate,
  rememberToday,
  sharesNatively,
  toToday,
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
  stopHold,
  tickSound,
  unlockSound,
  unpickSound,
  type SoundTier,
} from "./puzzle-sound";
import {
  FLAG_BIG,
  FLAG_MAX,
  FLAG_MIN,
  FLAG_STEP,
  GAUGE_HIGH,
  GAUGE_LOW,
  PER_CARD,
  VERDICTS,
  accuracy,
  bandText,
  capFor,
  caption,
  feetText,
  landView,
  minorStep,
  offText,
  overlap,
  progressOf,
  readOldProgress,
  readProgress,
  scoreFor,
  shareText,
  snapFlag,
  tickStep,
  tierFor,
  todaysRound,
  viewAt,
  type Progress,
  type View,
} from "./how-high-game";
import { nameParts, type NamePart } from "./day-list-names";
import {
  flankX,
  grain,
  paintLand,
  paintMountain,
  paintSky,
  scenePalette,
  yOf as gaugeY,
  hOf as gaugeH,
  type Gauge,
} from "./how-high-scene";
import data from "./how-high.json";
import { siteConfig } from "../../../site.config";

/** A species as the sets store it, once for every round it's in. */
export interface SpeciesData {
  name: string;
  sci: string;
  group: string;
  /** Where the middle half of its sightings are, metres. */
  band: number[];
  /** Its iNaturalist photo id, and the file's extension. */
  photo: number;
  ext: string;
  by: string;
  licence: string;
}
/** A species as a card shows it. */
interface Species {
  id: number;
  name: string;
  parts: NamePart[];
  sci: string;
  group: string;
  band: number[];
  photo: string;
  by: string;
  licence: string;
  photoSource: string;
}
export interface Round {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
  sea: boolean;
  month: number;
  /** The answer: the spot's published height, in feet. */
  ft: number;
  /** The terrain tiles' height at the spot, metres. */
  tile: number;
  /**
   * Where the published figure comes from, and whether it's published in feet
   * or metres. "ground": the published figure is more than 100 ft from the
   * ground at the pin, so the answer is the ground there.
   */
  pub: { unit: "ft" | "m" | "ground"; name: string; src: string };
  /** The highest land on the line, named, or null where no named summit stands there. */
  peak: {
    name: string;
    ft: number;
    m: number;
    unit: "ft" | "m";
    src: string;
  } | null;
  /** The land through the spot: its ends, miles either side, the high point's place (-1 to 1) and heights in metres. */
  land: { from: string; to: string; mi: number; at: number; h: number[] };
  /** The six, by taxon id, widest band first. */
  six: number[];
}
export interface RoundSet {
  species: Record<string, SpeciesData>;
  rounds: Round[];
}

const DATA = data as unknown as RoundSet & {
  epoch: string;
  radiusKm: number;
  /** More spots shows once its pool is full enough (the builder decides). */
  moreReady: boolean;
  attribution: string[];
};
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
/** Today's spot, with its flag in feet. */
const STORE = "how-high-v2";
/** The launch day's saves, with the flag in metres. */
const OLD_STORE = "how-high-v1";
/** More spots: today's count and scores, every round ever started, the one in play. */
const MORE_STORE = "how-high-more-v1";
const MORE_HASH = "#more-spots";

/** The six cards for a round, from its set's species table. */
export function cardsFor(set: RoundSet, round: Round): Species[] {
  return round.six.map((id) => {
    const s = set.species[String(id)];
    return {
      id,
      name: s.name,
      parts: nameParts(s.name),
      sci: s.sci,
      group: s.group,
      band: s.band,
      photo: `https://inaturalist-open-data.s3.amazonaws.com/photos/${s.photo}/medium.${s.ext}`,
      by: s.by,
      licence: s.licence,
      photoSource: `https://www.inaturalist.org/photos/${s.photo}`,
    };
  });
}

type Mode = "daily" | "more";
interface MoreSave extends MoreState {
  /** The More round in play: its index in the pool and how far it's got. */
  current?: { i: number } & Progress;
}
const SHARE_URL = `${siteConfig.domain}/hobbies/how-high`;
/** Under this width, or narrow and short, the phone layout. */
const PHONE_BELOW = 760;

const FLAG = [
  [
    "poooooo..",
    "phhhhhao.",
    "paaaaaado",
    "paaaaaado",
    "paaaaddoo",
    "pooooo...",
  ],
  [
    "pooooo...",
    "phhhhaoo.",
    "paaaaaaao",
    "paaaaaado",
    "paaaaaddo",
    "poooooooo",
  ],
];

const esc = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!,
  );
const NUM = new Intl.NumberFormat("en-US");
const count = (v: number) => NUM.format(Math.round(v));
/** A duration, or none under reduced motion. */
const ms = (n: number) => (prefersReducedMotion() ? 0 : n);
const sleep = (n: number) => new Promise<void>((r) => setTimeout(r, ms(n)));
const hidden = (sp: Species) =>
  sp.parts.map((p) => (p.hidden ? "(a place)" : p.text)).join("");
/** The six were all recorded within 2 km of the spot, which is 1.24 miles. */
const NEAR = "a mile and a quarter";
/** Who published a height, by its link. */
function sourceName(src: string): string {
  if (src.includes("nps.gov")) return "the National Park Service";
  if (src.includes("fs.usda.gov")) return "the Forest Service";
  if (src.includes("wikipedia.org")) return "Wikipedia";
  return "Wikidata";
}

interface Geo {
  s: number;
  u: number;
  W: number;
  H: number;
  /** The stage in frame pixels. */
  x0: number;
  x1: number;
  top: number;
  bot: number;
  /** The gauge strip, its lanes, and where the land starts. */
  sx1: number;
  laneX: number;
  a: number;
  b: number;
  img: ImageData;
  /** The guessing mountain, painted once per size and theme, and its sky. */
  scene: Uint8ClampedArray | null;
  ridge: Float32Array | null;
  sceneKey: string;
}

interface Answer {
  from: number;
  to: number;
  off: number;
  tier: number;
  plan: ReturnType<typeof planForTier>;
  run: number;
  score: number;
  t0: number;
  dim: number;
  lineT: number;
  findT: number;
  lockT: number;
  hitAt: number;
  /** The made-up mountain leaving, 0 to 1. */
  goneT: number;
  /** The real land sweeping in, 0 to 1. */
  landT: number;
  /** The zoom to the land, 0 to 1. */
  zoomT: number;
  pressUntil: number;
  labels: boolean;
  /** The real view, when this spot has one and it's here in time. */
  real: Scenery | null;
}

/** The real view from a spot, as build-how-high-views.mjs wrote it. */
interface RealView {
  id: string;
  facing: string;
  kinds: string[];
  tall: number;
  peaks: { name: string; ft: number; x: number; y: number; src: string }[];
}
interface ViewSet {
  v: number;
  width: number;
  height: number;
  horizon: number;
  focus: number;
  attribution: string[];
  views: Record<string, RealView>;
}
interface Scenery {
  set: ViewSet;
  view: RealView;
  /** Four bytes a pixel, the first of them the view's. */
  bytes: Uint8ClampedArray;
}

const sceneries = new Map<string, Promise<Scenery | null>>();
/** The view from a spot, read once. Null for a spot that has none. */
function sceneryOf(id: string): Promise<Scenery | null> {
  let got = sceneries.get(id);
  if (!got) {
    got = (async () => {
      const set = (await import("./how-high-views.json"))
        .default as unknown as ViewSet;
      const view = set.views[id];
      if (!view) return null;
      const img = new Image();
      img.src = `/how-high/v${set.v}/${view.id}.webp`;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = set.width;
      c.height = set.height;
      const cx = c.getContext("2d", { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0);
      return {
        set,
        view,
        bytes: cx.getImageData(0, 0, set.width, set.height).data,
      };
    })();
    got.catch(() => sceneries.delete(id));
    sceneries.set(id, got);
  }
  return got.catch(() => null);
}

export function initHowHigh(root: HTMLElement): void {
  initSet(root);
  const q = <T extends Element>(s: string) => root.querySelector<T>(s);
  const canvas = q<HTMLCanvasElement>("[data-hh-canvas]");
  const labels = q<HTMLElement>("[data-hh-labels]");
  const gaugeEl = q<HTMLElement>("[data-hh-gauge]");
  const stageEl = q<HTMLElement>("[data-hh-stage]");
  const ui = q<HTMLElement>("[data-hh-ui]");
  const tray = q<HTMLElement>("[data-hh-tray]");
  const pickEl = q<HTMLElement>("[data-hh-pick]");
  const lockBtn = q<HTMLButtonElement>("[data-hh-lock]");
  const worth = q<HTMLElement>("[data-hh-worth]");
  const upEl = q<HTMLElement>("[data-hh-up]");
  const listEl = q<HTMLElement>("[data-hh-list]");
  const announce = q<HTMLElement>("[data-hh-announce]");
  const post = q<HTMLElement>("[data-hh-post]");
  const cardEl = q<HTMLElement>("[data-hh-card]");
  const miniSurface = q<HTMLElement>("[data-hh-mini]");
  const howKey = q<HTMLButtonElement>("[data-hh-how]");
  const howPanel = q<HTMLElement>("[data-hh-howpanel]");
  const howClose = q<HTMLButtonElement>("[data-hh-howclose]");
  const modes = q<HTMLElement>("[data-hh-modes]");
  const soundSlot = q<HTMLElement>("[data-hh-sound]");
  const nudges = Array.from(
    root.querySelectorAll<HTMLButtonElement>("[data-hh-nudge]"),
  );
  if (
    !canvas ||
    !labels ||
    !gaugeEl ||
    !stageEl ||
    !ui ||
    !tray ||
    !pickEl ||
    !lockBtn ||
    !worth ||
    !upEl ||
    !listEl ||
    !announce ||
    !post ||
    !cardEl ||
    !miniSurface ||
    !howKey ||
    !howPanel ||
    !howClose ||
    !DATA.rounds.length
  )
    return;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  const day = dayNumber();
  const { list, index } = todaysRound(day, DATA.epoch, DATA.rounds.length);
  const daily = DATA.rounds[index];
  const dailyCards = cardsFor(DATA, daily);
  let round = daily;
  let cards = dailyCards;
  let mode: Mode = "daily";
  /** More spots' pool, once it's loaded, and this browser's record of it. */
  let pool: RoundSet | null = null;
  let more: MoreSave = readMoreSave();
  /** The More round on the board, by its index in the pool. */
  let moreAt = -1;
  const today = playDate();
  // Until More spots has a full pool, the page is today's spot alone, except
  // on yesterday's, where the other key leads to today's.
  const twoModes = DATA.moreReady || isYesterday();
  /** The answer in metres, where the drawing needs it. */
  const trueM = () => feetToMetres(round.ft);
  const guessM = () => (guess == null ? 0 : feetToMetres(guess));

  let shown = 1;
  let guess: number | null = null;
  let done = false;
  let picked: number | null = null;
  let hover: number | null = null;
  let lanes: number[] = [];
  let plants: { t0: number; x: number; y: number; side: number }[] = [];
  let flutterAt = -1e9;
  let ans: Answer | null = null;
  /** This round's real view, once it's loaded. */
  let scenery: Scenery | null = null;
  let G: Geo | null = null;
  let raf = 0;
  let gen = 0;
  let phone = false;
  /** The view the gauge shows: the whole gauge until the zoom. */
  let view: View = { lo: GAUGE_LOW, hi: GAUGE_HIGH };
  let target: View | null = null;
  const tags: Record<string, HTMLElement | null> = {};

  let short = false;
  /** Phones, and short wide windows (a phone on its side), use the phone's parts. */
  const isPhone = () => {
    const w = document.documentElement.clientWidth || innerWidth;
    const h = root.clientHeight || innerHeight;
    short = h < 520 && w > h && w >= 560;
    return w < PHONE_BELOW || short;
  };

  /* ------------------------------------------------------- geometry */

  function gauge(): Gauge {
    return { top: G!.top, bot: G!.bot, lo: view.lo, hi: view.hi };
  }
  /** The guessing mountain's own scale, which never zooms. */
  function baseGauge(): Gauge {
    return { top: G!.top, bot: G!.bot, lo: GAUGE_LOW, hi: GAUGE_HIGH };
  }
  const yOf = (h: number) => gaugeY(gauge(), h);

  function layout(): void {
    phone = isPhone();
    root.classList.toggle("hh-phone", phone);
    root.classList.toggle("hh-short", short);
    // A small phone: the result card drops its little map to leave the
    // land more room.
    root.classList.toggle(
      "hh-tight",
      phone && (short || (root.clientHeight || innerHeight) < 600),
    );
    const r = root.getBoundingClientRect();
    const st = stageEl!.getBoundingClientRect();
    const s = phone ? 0.5 : 1 / 3;
    const u = 1 / s;
    const W = Math.max(8, Math.ceil(r.width * s));
    const H = Math.max(8, Math.ceil(r.height * s));
    if (canvas!.width !== W) canvas!.width = W;
    if (canvas!.height !== H) canvas!.height = H;
    const x0 = Math.round((st.left - r.left) * s);
    const x1 = Math.round((st.right - r.left) * s);
    const top = Math.round((st.top - r.top + (phone ? 14 : 20)) * s);
    const bot = Math.round((st.bottom - r.top - (phone ? 4 : 6)) * s);
    const labelW = phone ? 19 : 17;
    const laneW = 2;
    const sx1 = x0 + labelW + 6 * (laneW + 1) + 3;
    const key = `${W}x${H}:${x0},${x1},${top},${bot}:${isDark() ? 1 : 0}`;
    const keep = G && G.sceneKey === key ? G : null;
    G = {
      s,
      u,
      W,
      H,
      x0,
      x1,
      top,
      bot,
      sx1,
      laneX: x0 + labelW + 1,
      a: sx1 + 2,
      b: x1,
      img: keep?.img ?? ctx!.createImageData(W, H),
      scene: keep?.scene ?? null,
      ridge: keep?.ridge ?? null,
      sceneKey: key,
    };
    gaugeEl!.style.left = `${G.x0 * u}px`;
    gaugeEl!.style.top = `${st.top - r.top}px`;
    gaugeEl!.style.width = `${st.right - st.left}px`;
    gaugeEl!.style.height = `${st.bottom - st.top}px`;
    placeTicks();
    syncTag();
    if (ans?.labels) placeAnswerLabels();
    root.classList.add("is-set");
    kick();
  }

  /** The guessing mountain, painted once per size and theme. */
  function scene(): { d: Uint8ClampedArray; ridge: Float32Array } {
    const g = G!;
    if (!g.scene || !g.ridge) {
      const d = new Uint8ClampedArray(g.W * g.H * 4);
      const f: Frame = { d, W: g.W, H: g.H, P: palette() };
      g.ridge = paintMountain(f, { a: g.a, b: g.b }, baseGauge(), isDark());
      g.scene = d;
    }
    return { d: g.scene, ridge: g.ridge };
  }

  /** Where the flag stands for a height: on the west flank, in frame pixels. */
  function flankAt(h: number): { x: number; y: number } {
    const { ridge } = scene();
    const x = flankX(ridge, { a: G!.a, b: G!.b }, h);
    return { x, y: Math.round(gaugeY(baseGauge(), h)) };
  }
  /* ------------------------------------------------- the real view */

  /** The view as it sits on this screen, laid once per size and theme. */
  interface ViewLayer {
    key: string;
    sky: Uint8ClampedArray;
    land: Uint8ClampedArray;
    /** The horizon's row, how much the view is shrunk to fit a short stage, and how far down the land starts from. */
    y0: number;
    z: number;
    travel: number;
  }
  let viewLayer: ViewLayer | null = null;
  /** The view coloured for a theme, whatever the screen's size. */
  let viewArt: { key: string; d: Uint8ClampedArray } | null = null;
  const viewCentre = () => Math.round((G!.a + G!.b) / 2);

  /** Lays the view a slice at a time: each yield is a place to let a frame through. */
  function* layView(real: Scenery): Generator<void, ViewLayer> {
    const g = G!;
    const dark = isDark();
    const key = `${g.sceneKey}:${real.view.id}`;
    if (viewLayer?.key === key) return viewLayer;
    const { width: vw, height: vh, horizon, focus } = real.set;
    const colours = skyOf({}, dark);
    const artKey = `${real.view.id}:${dark}`;
    if (viewArt?.key !== artKey) {
      const d = new Uint8ClampedArray(vw * vh * 4);
      const rows = 60;
      for (let y = 0; y < vh; y += rows) {
        const n = Math.min(rows, vh - y);
        const from = y * vw * 4;
        const to = from + n * vw * 4;
        paintKinds(
          real.bytes.subarray(from, to),
          4,
          { W: vw, H: n, d: d.subarray(from, to) },
          real.view.kinds,
          colours[colours.length - 1],
          dark,
        );
        yield;
      }
      viewArt = { key: artKey, d };
    }
    const art = viewArt.d;
    const cx = viewCentre();
    // Room over the highest thing that shows for the place's name and the
    // summit's: the horizon sits lower on a short stage.
    let rise = 0;
    const half = Math.round((g.b - g.a) / 2);
    for (let x = focus - half; x <= focus + half; x += 3)
      for (let y = 0; y < horizon - rise; y++)
        if (real.bytes[(y * vw + clamp(x, 0, vw - 1)) * 4] >> 5) {
          rise = horizon - y;
          break;
        }
    const room = Math.round((phone ? 62 : 104) / g.u);
    const z = clamp((g.bot - 16 - g.top - room) / Math.max(1, rise), 0.5, 1);
    rise = Math.round(rise * z);
    const y0 = Math.round(
      clamp(
        Math.max(g.top + (g.bot - g.top) * 0.56, g.top + room + rise),
        g.top,
        g.bot - 12,
      ),
    );
    yield;
    const sky = { W: g.W, H: g.H, d: new Uint8ClampedArray(g.W * g.H * 4) };
    paintViewSky(sky, colours, y0 + 6, dark);
    yield;
    const land = new Uint8ClampedArray(g.W * g.H * 4);
    // Past the picture's edges, which only the panels cover, it folds back.
    const fold = (v: number, n: number) =>
      v >= n ? 2 * n - 2 - v : Math.abs(v);
    for (let y = 0; y < g.H; y++) {
      if (y % 50 === 49) yield;
      const sy = Math.round((y - y0) / z) + horizon;
      if (sy < 0) continue;
      const row = clamp(fold(sy, vh), 0, vh - 1) * vw;
      for (let x = 0; x < g.W; x++) {
        const at = fold(Math.round((x - cx) / z) + focus, vw);
        const i = (row + clamp(at, 0, vw - 1)) * 4;
        if (!art[i + 3]) continue;
        const o = (y * g.W + x) * 4;
        land[o] = art[i];
        land[o + 1] = art[i + 1];
        land[o + 2] = art[i + 2];
        land[o + 3] = 255;
      }
    }
    viewLayer = { key, sky: sky.d, land, y0, z, travel: g.H - (y0 - rise) + 2 };
    return viewLayer;
  }
  function realLayer(real: Scenery): ViewLayer {
    const work = layView(real);
    for (;;) {
      const step = work.next();
      if (step.done) return step.value;
    }
  }
  /** The same, a few milliseconds at a time, so nothing on screen waits for it. */
  async function readyLayer(real: Scenery): Promise<void> {
    const work = layView(real);
    let since = performance.now();
    while (!work.next().done) {
      if (performance.now() - since < 5) continue;
      await new Promise((r) => setTimeout(r));
      since = performance.now();
    }
  }

  /** Where the spot stands on the real land: its middle column. */
  function spotX(): number {
    return Math.round((G!.a + G!.b) / 2);
  }
  function peakX(): number {
    const k = (round.land.at + 1) / 2;
    return Math.round(G!.a + (G!.b - G!.a) * k);
  }

  /* -------------------------------------------------------- drawing */

  const cssVar = (name: string) =>
    getComputedStyle(root).getPropertyValue(name).trim();
  let laneCols: RGB[] = [];
  function readColours(): void {
    laneCols = [1, 2, 3, 4, 5, 6].map((i) => {
      const hex = cssVar(`--c${i}`) || "#ffffff";
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as RGB;
    });
  }
  const C = () => {
    const S = scenePalette(isDark());
    return {
      strip: (isDark() ? [7, 18, 48] : [18, 42, 91]) as RGB,
      rim: (isDark() ? [31, 58, 114] : [45, 79, 143]) as RGB,
      tick: (isDark() ? [143, 163, 196] : [185, 201, 222]) as RGB,
      snow: (isDark() ? [233, 239, 248] : [245, 248, 252]) as RGB,
      amber: [255, 176, 0] as RGB,
      red: (isDark() ? [255, 90, 64] : [232, 65, 44]) as RGB,
      S,
    };
  };

  function rect(
    f: Frame,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    col: RGB,
  ): void {
    const ax = Math.max(0, Math.round(x0));
    const ay = Math.max(0, Math.round(y0));
    const bx = Math.min(f.W, Math.round(x1));
    const by = Math.min(f.H, Math.round(y1));
    for (let y = ay; y < by; y++) {
      let i = (y * f.W + ax) * 4;
      for (let x = ax; x < bx; x++, i += 4) {
        f.d[i] = col[0];
        f.d[i + 1] = col[1];
        f.d[i + 2] = col[2];
        f.d[i + 3] = 255;
      }
    }
  }

  function drawStrip(f: Frame, t: number): boolean {
    const g = G!;
    const c = C();
    const top = g.top - 4;
    const bot = g.bot + 3;
    rect(f, g.x0, top, g.sx1, bot, c.strip);
    rect(f, g.sx1 - 1, top, g.sx1, bot, c.rim);
    const step = tickStep(view, (g.bot - g.top) * g.u);
    const minor = minorStep(step);
    const lastFt = metresToFeet(view.hi);
    for (
      let ft = Math.ceil(metresToFeet(view.lo) / minor) * minor;
      ft <= lastFt;
      ft += minor
    ) {
      const y = Math.round(yOf(feetToMetres(ft)));
      if (y < top || y > bot) continue;
      const big = Math.abs(ft % step) < 1e-6;
      const w = big ? 3 : 1;
      rect(
        f,
        g.laneX - w - 1,
        y,
        g.laneX - 1,
        y + 1,
        ft === 0 ? c.amber : big ? c.snow : c.tick,
      );
    }
    let busy = false;
    // The bars and their overlap only come once the made-up mountain has
    // gone: drawn while guessing they gave the answer away (Truman,
    // 2026-12-17: "it makes it too easy").
    if (!ans || ans.goneT < 1) return busy;
    const bands: number[][] = [];
    cards.forEach((sp, i) => {
      const k = prefersReducedMotion()
        ? 1
        : clamp((t - (lanes[i] ?? -1e9)) / 260, 0, 1);
      if (k < 1) busy = true;
      const gk = Math.ceil(k * 5) / 5;
      const ya = clamp(yOf(sp.band[1]), top, bot);
      const yb = clamp(yOf(sp.band[0]), top, bot);
      const mid = (ya + yb) / 2;
      const half = Math.max(0.5, ((yb - ya) / 2) * gk);
      const x = g.laneX + i * 3;
      rect(
        f,
        x,
        Math.floor(mid - half),
        x + 2,
        Math.ceil(mid + half) + 1,
        laneCols[i],
      );
      if (gk >= 1) bands.push(sp.band);
    });
    // Where every shown band overlaps: a bracket beside them.
    const both = bands.length > 1 ? overlap(bands) : null;
    if (both) {
      const bx = g.sx1 - 3;
      const y1 = Math.round(clamp(yOf(both[1]), top, bot));
      const y2 = Math.round(clamp(yOf(both[0]), top, bot));
      rect(f, bx, y1, bx + 1, y2 + 1, c.snow);
      px(f, bx - 1, y1, c.snow);
      px(f, bx - 1, y2, c.snow);
    }
    return busy;
  }

  /** The picked card's band, carried across the mountain as two dotted lines. */
  function drawPickGuides(f: Frame): void {
    const i = hover ?? picked;
    if (i == null || done || !(i < shown)) return;
    const sp = cards[i];
    const col = laneCols[i];
    for (const h of sp.band) {
      const y = Math.round(yOf(h));
      for (let x = G!.sx1 + 1; x < G!.b; x += 3) {
        px(f, x, y + 1, f.P.ink);
        px(f, x, y, col);
      }
    }
  }

  function drawFlag(f: Frame, x: number, y: number, t: number): void {
    const P = f.P;
    const c = C();
    const tall = phone ? 11 : 13;
    let drop = 0;
    let squash = 0;
    const last = plants[plants.length - 1];
    if (last && !prefersReducedMotion()) {
      const k = (t - last.t0) / 150;
      if (k < 1) drop = -Math.round(Math.pow(1 - k, 2) * 9);
      else if (k < 1.5) squash = 1;
    }
    const press = ans && ans.pressUntil > t ? 1 : 0;
    const top = y + drop - tall + squash + press;
    shade(f, x - 1, y + 1, 0.55);
    shade(f, x, y + 1, 0.55);
    shade(f, x + 1, y + 1, 0.55);
    const pole: [number, number][] = [];
    for (let yy = top; yy <= y + drop; yy++) pole.push([x, yy]);
    outlined(f, pole, c.snow);
    const fr =
      FLAG[
        t - flutterAt < 500 && !prefersReducedMotion()
          ? Math.floor(t / 90) % 2
          : 0
      ];
    sprite(f, fr, 0, 0, x, top, {
      o: P.ink,
      a: P.pin,
      h: P.pinHi,
      d: P.pinLo,
      p: c.snow,
    });
  }

  function drawPlants(f: Frame, t: number): boolean {
    let busy = false;
    const c = C();
    for (const pl of plants) {
      const k = (t - pl.t0 - 150) / 340;
      if (k >= 1) continue;
      busy = true;
      if (k < 0) continue;
      for (let s = -1; s <= 1; s += 2) {
        for (let j = 0; j < 2; j++) {
          const dx = s * (2 + Math.round((4 + j * 3) * easeOut(k)));
          const dy = -Math.round(Math.sin(Math.PI * k) * (2 + j));
          if (k < 0.7 || (dx + dy) % 2)
            px(f, pl.x + dx + pl.side * j, pl.y + dy, c.snow);
        }
      }
    }
    plants = plants.filter((pl) => t - pl.t0 < 600);
    return busy;
  }

  /** A dotted line across from the gauge at `h`, with an arrow on the gauge. */
  function guide(f: Frame, h: number, col: RGB, toX: number, gap = 2): void {
    const y = Math.round(yOf(h));
    const g = G!;
    for (let x = g.sx1 + 1; x < toX - 1; x += gap) {
      px(f, x, y + 1, f.P.ink);
      px(f, x, y, col);
    }
    px(f, g.sx1, y, col);
    px(f, g.sx1 + 1, y - 1, col);
    px(f, g.sx1 + 1, y + 1, col);
    px(f, g.sx1 + 1, y, col);
  }

  function draw(): boolean {
    const g = G;
    if (!g) return false;
    const P = palette();
    const f: Frame = { d: g.img.data, W: g.W, H: g.H, P };
    const t = performance.now();
    let busy = false;
    const a = ans;
    const { d: base } = scene();
    if (!a || a.goneT <= 0) f.d.set(base);
    else {
      // The made-up mountain leaves in stepped dither, then only sky.
      const layer = a.real && realLayer(a.real);
      if (layer) f.d.set(layer.sky);
      else paintSky(f, gauge(), isDark());
      if (a.goneT < 1) {
        for (let y = 0; y < g.H; y++)
          for (let x = 0; x < g.W; x++) {
            if (grain(x, y) < a.goneT) continue;
            const i = (y * g.W + x) * 4;
            f.d[i] = base[i];
            f.d[i + 1] = base[i + 1];
            f.d[i + 2] = base[i + 2];
          }
      }
      if (layer) {
        // The camera tilts down: the land comes up from under the frame.
        const down = Math.round((1 - a.landT) * layer.travel) * g.W * 4;
        const src = new Uint32Array(layer.land.buffer);
        const dst = new Uint32Array(f.d.buffer, f.d.byteOffset, g.W * g.H);
        if (a.landT > 0)
          for (let o = down / 4, i = 0; o < dst.length; o++, i++)
            if (src[i]) dst[o] = src[i];
      } else if (a.landT > 0) {
        const reach = g.a + Math.round((g.b - g.a) * a.landT);
        paintLand(f, gauge(), round.land.h, g.a, g.b, {
          sea: round.sea,
          dark: isDark(),
          land: P.land,
          reach,
        });
      }
    }
    busy = drawStrip(f, t) || busy;
    drawPickGuides(f);
    const standing = !a || a.goneT <= 0;
    const fp = guess != null && standing ? flankAt(guessM()) : null;
    if (a) busy = drawAnswer(f, t, fp) || busy;
    if (fp && guess != null) {
      guide(f, guessM(), C().amber, fp.x);
      drawFlag(f, fp.x, fp.y, t);
      busy = drawPlants(f, t) || busy;
      if (t - flutterAt < 520 || plants.length) busy = true;
    }
    if (a?.hitAt) {
      const since = t - a.hitAt;
      flashFrame(f, tierRgb(a.tier), flashAt(a.plan, since));
      if (since < hitEnds(a.plan) + 200) busy = true;
    }
    ctx!.putImageData(g.img, 0, 0);
    if (tags.tape) placeTape(t);
    return busy;
  }

  function headH(t: number): number | null {
    const a = ans;
    if (!a || a.t0 < -1e8) return null;
    const m = t - a.t0;
    if (m <= 0) return a.from;
    const k = m >= a.run ? 1 : crawl(m / a.run, a.plan.crawl);
    return a.from + (a.to - a.from) * k;
  }

  function drawAnswer(
    f: Frame,
    t: number,
    fp: { x: number; y: number } | null,
  ): boolean {
    const a = ans!;
    const g = G!;
    const c = C();
    let busy = false;
    const standing = a.goneT <= 0;
    const tp = standing
      ? flankAt(a.to)
      : { x: spotX(), y: Math.round(yOf(a.to)) };
    if (standing && fp && a.dim > 0) {
      const cy = (fp.y + tp.y) / 2;
      const cx = (fp.x + tp.x) / 2;
      const inner = Math.hypot(tp.x - fp.x, tp.y - fp.y) / 2 + 7;
      darken(f, cx, cy, inner, inner + Math.max(f.W, f.H) * 0.2, a.dim);
    }
    const tc = tierRgb(a.tier);
    // The tape: a bar on the gauge's edge from your height to the head, and
    // a marker riding the flank.
    const head = headH(t);
    if (standing && head != null) {
      const ya = Math.round(yOf(a.from));
      const yb = Math.round(yOf(head));
      const col = a.hitAt && a.plan.flash ? tc : c.snow;
      rect(
        f,
        g.sx1 + 1,
        Math.min(ya, yb),
        g.sx1 + 3,
        Math.max(ya, yb) + 1,
        col,
      );
      const m = flankAt(head);
      outlined(
        f,
        [
          [m.x, m.y - 2],
          [m.x - 1, m.y - 3],
          [m.x + 1, m.y - 3],
          [m.x, m.y - 3],
          [m.x, m.y - 4],
        ],
        col,
      );
      if (t - a.t0 < a.run + 80) busy = true;
    }
    if (!standing && guess != null) {
      // Your flag's height, as a dotted line across the real land.
      guide(f, guessM(), c.amber, a.real ? g.sx1 + 11 : g.b, a.real ? 2 : 3);
    }
    if (a.lineT > 0) {
      // The true height, inked across from the gauge to the spot.
      const y = Math.round(yOf(a.to));
      const reach = standing
        ? g.sx1 + Math.round((tp.x - g.sx1) * a.lineT)
        : a.real
          ? g.sx1 + 9
          : spotX();
      for (let x = g.x0 + 1; x <= reach; x++) {
        if (x > g.sx1 + 1 && x % 2) continue;
        px(f, x, y + 1, f.P.ink);
        px(f, x, y, tc);
      }
    }
    if (!standing && !a.real && a.landT >= 1 && round.peak) {
      // The high point: a small marker on its summit.
      const k = peakX();
      const hy = Math.round(yOf(peakHeightOnLand()));
      outlined(
        f,
        [
          [k, hy - 2],
          [k - 1, hy - 3],
          [k + 1, hy - 3],
          [k, hy - 3],
        ],
        c.snow,
      );
      // The spot: a stake with the red finder's colour.
      const sy = Math.round(yOf(a.to));
      const pts: [number, number][] = [];
      for (let yy = sy - 6; yy <= sy; yy++) pts.push([tp.x, yy]);
      outlined(f, pts, c.snow);
      outlined(
        f,
        [
          [tp.x + 1, sy - 6],
          [tp.x + 2, sy - 6],
          [tp.x + 1, sy - 5],
          [tp.x + 2, sy - 5],
          [tp.x + 3, sy - 5],
          [tp.x + 1, sy - 4],
        ],
        c.red,
      );
    }
    if (standing && a.findT > 0) {
      const pulse = Math.round(
        Math.sin(Math.PI * a.lockT) * (a.plan.stamp ? 3 : 1),
      );
      finder(
        f,
        { x0: tp.x - 2, y0: tp.y - 2, x1: tp.x + 2, y1: tp.y + 2 },
        a.findT,
        pulse,
      );
      outlined(
        f,
        [
          [tp.x, tp.y - 1],
          [tp.x - 1, tp.y - 1],
          [tp.x + 1, tp.y - 1],
          [tp.x, tp.y - 2],
          [tp.x, tp.y],
        ],
        c.snow,
      );
    }
    if (a.hitAt && fp) {
      const since = t - a.hitAt;
      const reachR = Math.max(
        12,
        Math.min(f.W, f.H) * (a.tier === 4 ? 0.26 : 0.2),
      );
      for (const qk of ripplesAt(a.plan, since))
        ripple(
          f,
          fp.x,
          fp.y - 4,
          Math.round(3 + (reachR - 3) * easeOut(qk)),
          tc,
          qk > 0.55,
        );
      if (since < hitEnds(a.plan)) busy = true;
    }
    return busy;
  }

  /** The high point's height where the land draws it: the profile's top near it. */
  function peakHeightOnLand(): number {
    const H = round.land.h;
    const i = Math.round(((round.land.at + 1) / 2) * (H.length - 1));
    let best = H[clamp(i, 0, H.length - 1)];
    for (let k = Math.max(0, i - 3); k <= Math.min(H.length - 1, i + 3); k++)
      best = Math.max(best, H[k]);
    return best;
  }

  function loop(): void {
    raf = 0;
    if (draw()) raf = requestAnimationFrame(loop);
  }
  function kick(): void {
    if (!raf) raf = requestAnimationFrame(loop);
  }

  /* --------------------------------------------- labels on the scene */

  function placeTicks(): void {
    const g = G;
    if (!g) return;
    labels!.querySelectorAll(".hh-tick").forEach((n) => n.remove());
    const u = g.u;
    const step = tickStep(view, (g.bot - g.top) * u);
    const lastFt = metresToFeet(view.hi);
    for (
      let ft = Math.ceil(metresToFeet(view.lo) / step) * step;
      ft <= lastFt;
      ft += step
    ) {
      const y = yOf(feetToMetres(ft));
      if (y < g.top - 2 || y > g.bot + 2) continue;
      const el = document.createElement("span");
      el.className = `hh-tick dl-px15${ft === 0 ? " is-sea" : ""}`;
      el.textContent =
        ft === 0 ? "0" : (ft < 0 ? "\u2212" : "") + count(Math.abs(ft));
      labels!.append(el);
      const x = (g.laneX - 5) * u - el.offsetWidth - 1;
      const yy = Math.round(y) * u - el.offsetHeight / 2;
      el.style.transform = `translate(${Math.round(x)}px,${Math.round(yy)}px)`;
    }
    const unit = document.createElement("span");
    unit.className = "hh-tick is-unit dl-px15";
    unit.textContent = "ft";
    labels!.append(unit);
    unit.style.transform = `translate(${Math.round((g.laneX - 5) * u - unit.offsetWidth - 1)}px,${Math.round((g.top - 4) * u - unit.offsetHeight - 2)}px)`;
  }

  function tag(name: string, cls: string): HTMLElement {
    let el = tags[name];
    if (!el) {
      el = document.createElement("span");
      el.className = cls;
      labels!.append(el);
      tags[name] = el;
    }
    return el;
  }
  function dropTag(name: string): void {
    tags[name]?.remove();
    tags[name] = null;
  }

  /** Your flag's height, beside the flag, or on the gauge once the land has replaced the mountain. */
  function syncTag(): void {
    const g = G;
    if (guess == null || !g) {
      dropTag("flag");
      return;
    }
    const el = tag("flag", "hh-flagtag dl-px15");
    el.textContent = feetText(guess);
    const u = g.u;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x: number;
    let y: number;
    if (ans && ans.goneT > 0 && ans.real) {
      // Beside the gauge, where its line ends.
      x = (g.sx1 + 12) * u;
      y = Math.round(yOf(guessM())) * u - h / 2 + 1;
      el.dataset.side = "line";
    } else if (ans && ans.goneT > 0) {
      // The end of the dotted line, at the land's right edge.
      x = g.b * u - w - 4;
      y = Math.round(yOf(guessM())) * u - h - 4;
      el.dataset.side = "line";
    } else {
      const p = flankAt(guessM());
      const tall = phone ? 11 : 13;
      x = p.x * u - 10 - w;
      if (x < g.sx1 * u + 14) x = (p.x + 9) * u + 6;
      y = (p.y - tall) * u - h / 2 + 4;
      delete el.dataset.side;
    }
    y = clamp(y, 2, innerHeight - h - 2);
    el.style.transform = `translate(${Math.round(x / 2) * 2}px,${Math.round(y / 2) * 2}px)`;
  }

  function placeTape(t: number): void {
    const el = tags.tape;
    const head = headH(t);
    if (!el || head == null || !G) return;
    // The tape reads in feet, to 10 ft, and ticks each time it changes:
    // fast while it runs, slower as it crawls into the answer.
    const ftNow = Math.round(metresToFeet(head) / 10) * 10;
    const text = feetText(ftNow);
    if (el.textContent !== text) {
      el.textContent = text;
      const a = ans;
      if (a && !prefersReducedMotion() && !a.hitAt) {
        const span = Math.abs(a.to - a.from) || 1;
        tickSound(1 - Math.abs(a.to - head) / span);
      }
    }
    const u = G.u;
    const m = flankAt(head);
    const y = clamp(
      (m.y - 3) * u - el.offsetHeight / 2,
      2,
      innerHeight - el.offsetHeight - 2,
    );
    const x = Math.min((m.x + 10) * u, G.b * u - el.offsetWidth - 4);
    el.style.transform = `translate(${Math.round(x / 2) * 2}px,${Math.round(y / 2) * 2}px)`;
  }

  interface Box {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  const hits = (a: Box, b: Box, pad = 6) =>
    a.x0 < b.x1 + pad &&
    b.x0 < a.x1 + pad &&
    a.y0 < b.y1 + pad &&
    b.y0 < a.y1 + pad;

  /**
   * Over the real view: the place and which way you're looking in the top
   * corner, the true height and yours beside the gauge, and each summit's
   * name over it with a line down to its top.
   */
  function placeViewLabels(real: Scenery): void {
    const g = G!;
    const u = g.u;
    const layer = realLayer(real);
    const left = (g.sx1 + 4) * u;
    const right = g.b * u - 4;
    const topY = (g.top - 2) * u;
    const botY = g.bot * u;
    const used: Box[] = [];
    const set = (el: HTMLElement, x: number, y: number) => {
      el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
      el.hidden = false;
      used.push({
        x0: x,
        y0: y,
        x1: x + el.offsetWidth,
        y1: y + el.offsetHeight,
      });
    };
    labels!.querySelectorAll(".hh-leader").forEach((n) => n.remove());
    // On a phone the card right under it has the name already.
    const place = phone
      ? tag("caption", "hh-caption dl-px15")
      : tag("place", "dl-place dl-px25 hh-placetag");
    place.innerHTML = phone
      ? `The real view, looking ${real.view.facing}`
      : `${esc(round.name)}<small class="dl-px15">The real view, looking ${real.view.facing}</small>`;
    place.style.maxWidth = `${Math.floor(right - left - 8)}px`;
    set(place, left + 6, topY);
    const truth = tag("truth", "hh-truetag dl-px15");
    truth.textContent = feetText(round.ft);
    const mine = tags.flag;
    const th = truth.offsetHeight;
    let ty = Math.round(yOf(trueM())) * u - th / 2 + 1;
    if (mine && guess != null) {
      // The two heights, each on its own line, moved apart if they'd touch.
      const mh = mine.offsetHeight;
      let my = Math.round(yOf(guessM())) * u - mh / 2 + 1;
      const need = (th + mh) / 2 + 6;
      const gap = my + mh / 2 - (ty + th / 2);
      if (Math.abs(gap) < need) {
        const push = (need - Math.abs(gap)) / 2;
        const way = gap < 0 ? -1 : 1;
        my += push * way;
        ty -= push * way;
      }
      set(mine, (g.sx1 + 12) * u, clamp(my, 2, botY - mh));
    }
    set(truth, (g.sx1 + 12) * u, clamp(ty, 2, botY - th));
    // The place's name gives way to a height that sits up in its corner.
    const corner = used.slice(1).find((b) => hits(b, used[0], 4));
    if (corner) {
      const w = place.offsetWidth;
      const x = Math.min(corner.x1 + 10, right - w);
      used[0] = { x0: x, y0: topY, x1: x + w, y1: topY + place.offsetHeight };
      place.style.transform = `translate(${Math.round(x)}px,${Math.round(topY)}px)`;
    }
    const cx = viewCentre();
    [0, 1].forEach((i) => {
      const p = real.view.peaks[i];
      const el = tag(`peak${i}`, "hh-peaktag dl-px15");
      el.hidden = true;
      if (!p) return;
      const x = (cx + (p.x - real.set.focus) * layer.z) * u;
      const y = (layer.y0 + (p.y - real.set.horizon) * layer.z) * u;
      if (x < left + 8 || x > right - 8) return;
      el.innerHTML = `${esc(p.name)} <b>${feetText(p.ft)}</b>`;
      el.hidden = false;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const lx = clamp(x - w / 2, left + 4, right - w);
      for (const up of [8, 14, 22, 34, 46, 60]) {
        const b = { x0: lx, y0: y - up - h, x1: lx + w, y1: y - up };
        if (b.y0 < topY - 4 || used.some((o) => hits(o, b, 4))) continue;
        set(el, b.x0, b.y0);
        const line = document.createElement("span");
        line.className = "hh-leader hh-leader-peak";
        line.style.transform = `translate(${Math.round(x)}px,${Math.round(b.y1 + 2)}px)`;
        line.style.width = "2px";
        line.style.height = `${Math.max(2, Math.round(y - b.y1 - 4))}px`;
        labels!.append(line);
        return;
      }
      el.hidden = true;
    });
  }

  /**
   * After the zoom: the caption over the land, the place and its height by
   * the spot, the high point and its height, each placed clear of the
   * others, the flag's tag and the land itself.
   */
  function placeAnswerLabels(): void {
    if (ans?.real) return placeViewLabels(ans.real);
    const g = G!;
    const u = g.u;
    const cap = tag("caption", "hh-caption dl-px15");
    cap.textContent = caption(round.land.mi, round.land.from, round.land.to);
    const place = tag("place", "dl-place dl-px25 hh-placetag");
    place.innerHTML = `${esc(round.name)}<small class="dl-px15">${feetText(round.ft)}</small>`;
    const peak = tag("peak", "hh-peaktag dl-px15");
    peak.innerHTML = round.peak
      ? `${esc(round.peak.name)} <b>${feetText(round.peak.ft)}</b>`
      : "";
    peak.hidden = !round.peak;
    const used: Box[] = [];
    const box = (el: HTMLElement, x: number, y: number): Box => ({
      x0: x,
      y0: y,
      x1: x + el.offsetWidth,
      y1: y + el.offsetHeight,
    });
    const left = (g.sx1 + 3) * u;
    const right = g.b * u - 4;
    const topY = (g.top - 2) * u;
    const botY = g.bot * u;
    if (tags.flag) {
      const r = tags.flag.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      used.push({
        x0: r.left - rr.left,
        y0: r.top - rr.top,
        x1: r.right - rr.left,
        y1: r.bottom - rr.top,
      });
    }
    labels!.querySelectorAll(".hh-leader").forEach((n) => n.remove());
    const set = (el: HTMLElement, b: Box) => {
      el.style.transform = `translate(${Math.round(b.x0)}px,${Math.round(b.y0)}px)`;
      el.hidden = false;
      used.push(b);
    };
    // The two markers drawn on the land, in CSS pixels: neither label may
    // cover either.
    const sx = spotX();
    const sy = Math.round(yOf(trueM()));
    const spotBox: Box = {
      x0: (sx - 1) * u,
      y0: (sy - 7) * u,
      x1: (sx + 4) * u,
      y1: (sy + 1) * u,
    };
    const kx = peakX();
    const ky = Math.round(yOf(peakHeightOnLand()));
    const peakBox: Box = {
      x0: (kx - 1) * u,
      y0: (ky - 4) * u,
      x1: (kx + 2) * u,
      y1: ky * u,
    };
    const markers = round.peak ? [spotBox, peakBox] : [spotBox];
    const flagY = guess != null ? yOf(guessM()) * u : null;
    const trueY = yOf(trueM()) * u;
    /** How far a box's nearest edge is from a point. */
    const gapTo = (b: Box, x: number, y: number) =>
      Math.hypot(
        Math.max(b.x0 - x, 0, x - b.x1),
        Math.max(b.y0 - y, 0, y - b.y1),
      );
    /**
     * A label as close beside its marker as it fits: above, beside, below,
     * then the same a step further out each time. It mustn't cover a
     * marker or another label, and crossing a line costs it a little.
     */
    const beside = (el: HTMLElement, m: Box): Box | null => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const mx = (m.x0 + m.x1) / 2;
      const my = (m.y0 + m.y1) / 2;
      let best: Box | null = null;
      let bestScore = Infinity;
      for (let step = 0; step < 7; step++) {
        const d = 6 + step * 14;
        const spots = [
          [mx - w / 2, m.y0 - d - h],
          [m.x1 + d, my - h / 2],
          [m.x0 - d - w, my - h / 2],
          [mx - w / 2, m.y1 + d],
          [m.x1 + d, m.y0 - d - h],
          [m.x0 - d - w, m.y0 - d - h],
          [m.x1 + d, m.y1 + d],
          [m.x0 - d - w, m.y1 + d],
        ];
        for (const [x, y] of spots) {
          const b = box(el, clamp(x, left, right - w), y);
          if (b.y0 < topY || b.y1 > botY) continue;
          if (used.some((o) => hits(o, b, 4))) continue;
          if (markers.some((o) => hits(o, b, 2))) continue;
          let score = gapTo(b, mx, my);
          if (flagY != null && flagY > b.y0 - 2 && flagY < b.y1 + 2)
            score += 24;
          if (trueY > b.y0 - 2 && trueY < b.y1 + 2 && b.x0 < sx * u)
            score += 24;
          if (score < bestScore) {
            best = b;
            bestScore = score;
          }
        }
        if (best && bestScore < d + 30) break;
      }
      return best;
    };
    /** A 1px line in the label's colour from the label to its marker. */
    const leader = (b: Box, m: Box, kind: string) => {
      const mx = Math.round((m.x0 + m.x1) / 2);
      const my = Math.round((m.y0 + m.y1) / 2);
      if (gapTo(b, mx, my) < 14 * Math.max(1, u / 2)) return;
      const seg = (x0: number, y0: number, x1: number, y1: number) => {
        const el = document.createElement("span");
        el.className = `hh-leader hh-leader-${kind}`;
        el.style.transform = `translate(${Math.round(Math.min(x0, x1))}px,${Math.round(Math.min(y0, y1))}px)`;
        el.style.width = `${Math.max(1, Math.round(Math.abs(x1 - x0)))}px`;
        el.style.height = `${Math.max(1, Math.round(Math.abs(y1 - y0)))}px`;
        labels!.append(el);
      };
      if (my > b.y1 || my < b.y0) {
        // Above or below: down (or up) from the label, then across.
        const lx = Math.round(clamp(mx, b.x0 + 6, b.x1 - 6));
        const fromY = my > b.y1 ? b.y1 : b.y0;
        const toY = lx === mx ? (my > b.y1 ? m.y0 - 2 : m.y1 + 2) : my;
        seg(lx, fromY, lx, toY);
        if (lx !== mx) seg(lx, my, mx < lx ? m.x1 + 2 : m.x0 - 2, my);
      } else {
        // Beside it: straight across at the marker's height.
        const fromX = mx > b.x1 ? b.x1 : b.x0;
        seg(fromX, my, mx > b.x1 ? m.x0 - 2 : m.x1 + 2, my);
      }
    };
    // The caption first, across the top of the land where the zoom left
    // sky, clear of the flag's tag; then the place, the one label that must
    // show, then the high point, each beside its marker.
    cap.style.maxWidth = `${Math.floor(right - left - 6)}px`;
    const capW = cap.offsetWidth;
    const capTries: Box[] = [];
    for (const y of [topY, ...used.map((o) => o.y1 + 6)])
      for (const x of [left + 6, right - capW])
        capTries.push(box(cap, clamp(x, left, right - capW), y));
    set(
      cap,
      capTries.find(
        (b) =>
          b.y1 <= botY &&
          !used.some((o) => hits(o, b, 4)) &&
          !markers.some((o) => hits(o, b, 2)),
      ) ?? capTries[0],
    );
    const placeAt =
      beside(place, spotBox) ??
      box(
        place,
        clamp(sx * u - place.offsetWidth / 2, left, right - place.offsetWidth),
        Math.max(topY, spotBox.y0 - place.offsetHeight - 6),
      );
    set(place, placeAt);
    leader(placeAt, spotBox, "place");
    const peakAt = round.peak ? beside(peak, peakBox) : null;
    peak.hidden = !peakAt;
    if (peakAt) {
      set(peak, peakAt);
      leader(peakAt, peakBox, "peak");
    }
  }

  /* ---------------------------------------------------------- the hand */

  function nameHtml(sp: Species, full: boolean): string {
    if (full) return esc(sp.name);
    return sp.parts
      .map((p) =>
        p.hidden
          ? '<span class="hh-hide" aria-hidden="true"></span><span class="dl-sr">(a place)</span>'
          : esc(p.text),
      )
      .join("");
  }
  const num = (i: number) =>
    `<span class="hh-n dl-px15" aria-hidden="true">${i + 1}</span>`;

  function face(i: number): string {
    const sp = cards[i];
    const label = `${done ? sp.name : hidden(sp)}. Half its sightings between ${bandText(sp.band).replace(" to ", " and ")}.`;
    return (
      `<button type="button" class="hh-face" data-hh-face="${i}" aria-label="${esc(label)}">` +
      `<span class="hh-pic"><img src="${esc(sp.photo)}" alt="" draggable="false" crossorigin="anonymous" decoding="async"></span>` +
      `<span class="hh-name"><span>${nameHtml(sp, done)}</span></span>` +
      `<span class="hh-band dl-px15"><small>Half its sightings</small><b>${bandText(sp.band)}</b></span></button>${num(i)}`
    );
  }
  function fillSlot(li: HTMLElement, i: number): void {
    const pops = Array.from(li.querySelectorAll(".hh-pop"));
    li.className = "hh-slot";
    li.dataset.i = String(i);
    if (i < shown || done) {
      li.classList.add("is-shown");
      li.innerHTML = face(i);
    } else if (i === shown) {
      li.classList.add("is-next");
      li.innerHTML =
        `<button type="button" class="dl-key hh-next" data-hh-more><span class="hh-next-words">Show the next one</span>` +
        `<span class="hh-price" aria-hidden="true">&minus;${count(PER_CARD)}</span><span class="hh-price-unit" aria-hidden="true">points</span>` +
        `<span class="dl-sr">, costs ${count(PER_CARD)} points</span></button>${num(i)}`;
    } else {
      li.innerHTML = `<div class="hh-back"><span class="hh-q dl-px25" aria-hidden="true">?</span><span class="dl-sr">Animal ${i + 1}, not shown yet</span></div>${num(i)}`;
    }
    for (const p of pops) li.append(p);
  }
  function renderHand(): void {
    tray!.innerHTML = "";
    cards.forEach((_, i) => {
      const li = document.createElement("li");
      fillSlot(li, i);
      tray!.append(li);
    });
    syncPick();
  }
  const pickIndex = () => picked ?? (phone ? shown - 1 : null);
  function syncPick(): void {
    const i = pickIndex() ?? shown - 1;
    const sp = cards[i];
    pickEl!.innerHTML =
      `<span class="hh-pick-name">${i + 1}. ${nameHtml(sp, done)}</span>` +
      `<span class="hh-pick-band"><small>Half its sightings </small>${bandText(sp.band)}</span>`;
    Array.from(tray!.children).forEach((li, j) => {
      li.classList.toggle(
        "is-picked",
        j === pickIndex() && (j < shown || done),
      );
    });
  }

  function popOff(li: HTMLElement, cost: number): void {
    const el = document.createElement("span");
    el.className = "hh-pop dl-px25";
    el.setAttribute("aria-hidden", "true");
    el.textContent = `\u2212${count(cost)}`;
    li.append(el);
    if (prefersReducedMotion()) {
      setTimeout(() => el.remove(), 900);
      return;
    }
    const side =
      (Math.random() < 0.5 ? -1 : 1) * (4 + Math.round(Math.random() * 8));
    const rise = phone
      ? 18 + Math.round(Math.random() * 6)
      : 34 + Math.round(Math.random() * 12);
    const keys: Keyframe[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const e = 1 - Math.pow(1 - t, 2.2);
      keys.push({
        offset: t,
        transform: `translate(${Math.round((side * t) / 3) * 3}px,${-Math.round((rise * e) / 3) * 3}px) scale(${k === 0 ? 1.5 : k === 1 ? 1.15 : 1})`,
        opacity: t < 0.6 ? 1 : k === 12 ? 0 : t < 0.8 ? 0.7 : 0.35,
      });
    }
    el.animate(keys, {
      duration: 820,
      easing: "steps(12, end)",
      fill: "forwards",
    }).onfinish = () => el.remove();
  }

  function showNext(e?: Event): void {
    if (done || shown >= cards.length) return;
    if (e instanceof KeyboardEvent && e.repeat) return;
    const i = shown;
    const li = tray!.children[i] as HTMLElement;
    const keyHadFocus =
      document.activeElement && li.contains(document.activeElement);
    const flip = () => {
      shown++;
      picked = null;
      fillSlot(li, i);
      const nx = tray!.children[i + 1] as HTMLElement | undefined;
      if (nx) fillSlot(nx, i + 1);
      syncPick();
      kick();
      popOff(li, PER_CARD);
      buySound();
      rollTo(worth!, capFor(shown), { ms: ms(380) });
      persist();
      const sp = cards[i];
      announce!.textContent = `${hidden(sp)}. Half its sightings between ${bandText(sp.band).replace(" to ", " and ")}. Up to ${count(capFor(shown))} points now.`;
      if (keyHadFocus) {
        const more = tray!.querySelector<HTMLElement>("[data-hh-more]");
        (more ?? gaugeEl!).focus({ preventScroll: true });
      }
      if (!prefersReducedMotion())
        li.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          duration: 140,
          easing: "steps(4, end)",
        });
    };
    if (prefersReducedMotion()) return flip();
    const k = li.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: 120, easing: "steps(4, end)", fill: "forwards" },
    );
    k.onfinish = () => {
      k.cancel();
      flip();
    };
  }

  tray.addEventListener("click", (e) => {
    const target = e.target as Element;
    const more = target.closest<HTMLElement>("[data-hh-more]");
    if (more) {
      press(more);
      showNext(e);
      return;
    }
    const fc = target.closest<HTMLElement>("[data-hh-face]");
    if (fc) {
      const i = Number(fc.dataset.hhFace);
      const off = picked === i && !phone;
      picked = off ? null : i;
      if (off) unpickSound();
      else pickSound(i);
      syncPick();
      kick();
    }
  });
  tray.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const fc = (e.target as Element).closest<HTMLElement>("[data-hh-face]");
    const i = fc ? Number(fc.dataset.hhFace) : null;
    if (i !== hover) {
      hover = i;
      kick();
    }
  });
  tray.addEventListener("pointerleave", () => {
    hover = null;
    kick();
  });
  tray.addEventListener("focusin", (e) => {
    const fc = (e.target as Element).closest<HTMLElement>("[data-hh-face]");
    if (fc) {
      hover = Number(fc.dataset.hhFace);
      kick();
    }
  });
  tray.addEventListener("focusout", () => {
    hover = null;
    kick();
  });

  /** A key pressed by a click still goes down and up. */
  function press(btn: HTMLElement): void {
    if (prefersReducedMotion()) return;
    btn.classList.add("is-down");
    setTimeout(() => btn.classList.remove("is-down"), 90);
  }

  /* ---------------------------------------------------------- the flag */

  /** Puts the flag at `ft` feet. */
  function setGuess(ft: number, how: "plant" | "drag" | "key"): void {
    if (done || !G) return;
    const v = snapFlag(ft);
    const first = guess == null;
    if (v === guess && !first) return;
    const was = guess;
    guess = v;
    const t = performance.now();
    if (how === "plant" || first) {
      const p = flankAt(feetToMetres(v));
      if (first || was == null || Math.abs(v - was) > 200 || how === "plant")
        plants.push({
          t0: t,
          x: p.x,
          y: p.y,
          side: Math.random() < 0.5 ? -1 : 1,
        });
    } else flutterAt = t;
    lockBtn!.disabled = false;
    gaugeEl!.setAttribute("aria-valuenow", String(v));
    gaugeEl!.setAttribute("aria-valuetext", feetText(v));
    syncTag();
    persistSoon();
    kick();
  }

  // The gauge's ring shows when the keyboard brought focus there, not a tap.
  let byKey = false;
  document.addEventListener("keydown", () => (byKey = true), true);
  document.addEventListener("pointerdown", () => (byKey = false), true);
  gaugeEl.addEventListener("focus", () =>
    gaugeEl.classList.toggle("is-kbd", byKey),
  );
  gaugeEl.addEventListener("keydown", () => gaugeEl.classList.add("is-kbd"));

  let dragging = false;
  /** The height in feet under the pointer, on the guessing mountain's scale. */
  const heightAt = (e: PointerEvent) => {
    const r = root.getBoundingClientRect();
    return metresToFeet(gaugeH(baseGauge(), (e.clientY - r.top) * G!.s));
  };
  gaugeEl.addEventListener("pointerdown", (e) => {
    if (done || e.button > 0 || !G) return;
    e.preventDefault();
    gaugeEl.focus({ preventScroll: true });
    dragging = true;
    gaugeEl.setPointerCapture(e.pointerId);
    setGuess(heightAt(e), "plant");
  });
  gaugeEl.addEventListener("pointermove", (e) => {
    if (dragging) setGuess(heightAt(e), "drag");
  });
  const endDrag = () => (dragging = false);
  gaugeEl.addEventListener("pointerup", endDrag);
  gaugeEl.addEventListener("pointercancel", endDrag);
  gaugeEl.addEventListener("keydown", (e) => {
    if (done) return;
    const step = e.shiftKey ? FLAG_BIG : FLAG_STEP;
    const base = guess ?? 0;
    let to: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight")
      to = guess == null ? 0 : base + step;
    else if (e.key === "ArrowDown" || e.key === "ArrowLeft")
      to = guess == null ? 0 : base - step;
    else if (e.key === "PageUp") to = base + FLAG_BIG;
    else if (e.key === "PageDown") to = base - FLAG_BIG;
    else if (e.key === "Home") to = FLAG_MIN;
    else if (e.key === "End") to = FLAG_MAX;
    else if (e.key === "Enter" && guess != null) {
      e.preventDefault();
      void lock();
      return;
    }
    if (to == null) return;
    e.preventDefault();
    setGuess(to, guess == null ? "plant" : "key");
  });

  // The arrow keys under the gauge: one press is 50 ft; held, they run faster.
  for (const btn of nudges) {
    let timer = 0;
    let n = 0;
    const by = Number(btn.dataset.hhNudge);
    const stop = () => {
      clearTimeout(timer);
      timer = 0;
      btn.classList.remove("is-down");
    };
    const once = () => {
      if (guess == null) setGuess(0, "plant");
      else setGuess(guess + by * (n > 12 ? 5 : 1), "key");
      n++;
    };
    btn.addEventListener("pointerdown", (e) => {
      if (done || e.button > 0) return;
      e.preventDefault();
      n = 0;
      btn.classList.add("is-down");
      once();
      const rep = () => {
        once();
        timer = window.setTimeout(rep, 70);
      };
      timer = window.setTimeout(rep, 380);
    });
    btn.addEventListener("pointerup", stop);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("pointercancel", stop);
    btn.addEventListener("click", (e) => {
      if (e.detail !== 0 || done) return; // the keyboard's click; a pointer already stepped
      n = 0;
      press(btn);
      once();
    });
  }

  /* --------------------------------------------------------- saving */

  function persist(): void {
    if (mode === "daily") writeStore(STORE, { day, shown, guess, done });
    else if (moreAt >= 0) {
      more.current = { i: moreAt, shown, guess, done };
      writeStore(MORE_STORE, more);
    }
  }

  /**
   * More spots from storage. Today's count resets when the day turns; a
   * round left half-played carries over as the next day's first.
   */
  function readMoreSave(): MoreSave {
    const raw = readStore(MORE_STORE);
    const s: MoreSave = readMore(raw, day);
    const cur =
      raw && typeof raw === "object"
        ? (raw as { current?: unknown; day?: unknown }).current
        : null;
    if (cur && typeof cur === "object") {
      const c = cur as Record<string, unknown>;
      const p = progressOf(c);
      const i = Number(c.i);
      const sameDay = (raw as { day?: unknown }).day === day;
      if (p && Number.isInteger(i) && i >= 0 && (sameDay || !p.done)) {
        s.current = { i, ...p };
        if (!s.played.includes(i)) s.played = [...s.played, i];
      }
    }
    return s;
  }

  function readDailySave(): Progress | null {
    return (
      readProgress(readStore(STORE), day) ??
      readOldProgress(readStore(OLD_STORE), day)
    );
  }
  let saveTimer = 0;
  function persistSoon(): void {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(persist, 250);
  }

  /* ---------------------------------------------------- lock it in */

  function countUp(to: number, d: number, plan: Answer["plan"]): Promise<void> {
    const mine = gen;
    return tween(
      d,
      (k) => {
        if (mine !== gen) return;
        const text = count(
          k >= 1 ? to : Math.floor((to * countEase(plan, k)) / 10) * 10,
        );
        if (worth!.textContent !== text) {
          worth!.textContent = text;
          tickSound(0.6 + 0.4 * k, true);
        }
      },
      (k) => {
        const steps = Math.max(6, Math.round(d / 40));
        return Math.round(k * steps) / steps;
      },
    );
  }

  function showBanner(a: Answer, animate: boolean): void {
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(a.tier);
    el.innerHTML = `<b class="dl-px25">${VERDICTS[a.tier]}</b><span class="dl-px15">${offText(a.off)}</span>`;
    ui!.append(el);
    if (!animate) return;
    stampSound();
    el.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(16px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "translateY(0)" },
      ],
      { duration: 300, easing: "steps(8, end)", fill: "backwards" },
    );
    if (a.plan.stamp)
      el.querySelector("b")?.animate(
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

  function zoomTo(): View {
    if (ans?.real) return { lo: GAUGE_LOW, hi: GAUGE_HIGH };
    const keep = [trueM(), peakHeightOnLand()];
    if (guess != null) keep.push(guessM());
    return landView(round.land.h, keep);
  }

  function settle(a: Answer): void {
    a.t0 = -1e9;
    a.lineT = a.findT = a.lockT = 1;
    a.goneT = a.landT = a.zoomT = 1;
    view = target = zoomTo();
    a.labels = true;
  }

  async function lock(animate = true): Promise<void> {
    if (done || guess == null) return;
    done = true;
    const mine = ++gen;
    const gone = () => mine !== gen;
    if (animate) press(lockBtn!);
    root.classList.add("hh-done");
    gaugeEl!.setAttribute("aria-disabled", "true");
    // The keyboard's ring round the stage would frame the answer: drop it.
    gaugeEl!.classList.remove("is-kbd");
    for (const b of nudges) b.disabled = true;
    const off = Math.abs(guess - round.ft);
    const tier = tierFor(off);
    const plan = planForTier(tier);
    const score = scoreFor(shown, off);
    if (mode === "more" && moreAt >= 0) more.scores[String(moreAt)] = score;
    if (mode === "daily") rememberToday("how-high", day, score);
    const lastOfDay = mode === "more" && !canDeal();
    const a: Answer = {
      from: guessM(),
      to: trueM(),
      off,
      tier,
      plan,
      run: plan.run || 1100,
      score,
      t0: -1e9,
      dim: 0,
      lineT: 0,
      findT: 0,
      lockT: 0,
      hitAt: 0,
      goneT: 0,
      landT: 0,
      zoomT: 0,
      pressUntil: 0,
      labels: false,
      real: animate ? null : scenery,
    };
    ans = a;
    persist();
    picked = null;
    hover = null;
    renderHand();
    const say = () => {
      const sight = scenery?.view.peaks[0];
      announce!.textContent = `${VERDICTS[tier]}. ${round.name}, ${round.region}, ${feetText(round.ft)}. ${sight ? `${sight.name} is in the view from here. ` : ""}You were ${feetText(off)} off. ${count(score)} points.`;
    };
    if (!animate || prefersReducedMotion()) {
      // A round restored on load plays nothing; reduced motion only the hit.
      if (animate) hitSound(tier as SoundTier);
      a.real = scenery;
      settle(a);
      showBanner(a, false);
      buildPost();
      reservePost();
      if (phone) root.classList.add("hh-answer");
      layout();
      placeTicks();
      syncTag();
      placeAnswerLabels();
      upEl!.textContent = "Score";
      worth!.textContent = count(score);
      showPost(false);
      if (animate) say();
      kick();
      return;
    }
    a.pressUntil = performance.now() + 220;
    lockSound();
    kick();
    await sleep(240);
    if (gone()) return;
    // 1. The answer on the same mountain: the marker runs from your flag.
    a.t0 = performance.now();
    tag("tape", "dl-tape dl-px15");
    kick();
    await sleep(a.run);
    if (gone()) return;
    const inkLine = (d: number) =>
      tween(
        d,
        (k) => {
          a.lineT = k;
          kick();
        },
        (k) => Math.round(k * 10) / 10,
      );
    const closeIn = () =>
      tween(
        plan.slam,
        (k) => {
          a.findT = k;
          kick();
        },
        (k) => k,
      );
    if (plan.hold > 0) {
      const ink = Math.min(320, plan.hold);
      holdSound(plan.hold + plan.slam);
      await Promise.all([
        tween(
          plan.hold,
          (k) => {
            a.dim = plan.dim * k;
            kick();
          },
          (k) => k * k,
        ),
        sleep(plan.hold - ink).then(() => inkLine(ink)),
      ]);
      await closeIn();
    } else {
      await sleep(plan.glide);
      await Promise.all([inkLine(300), closeIn()]);
    }
    if (gone()) return;
    a.hitAt = performance.now();
    hitSound(tier as SoundTier);
    if (plan.flash && tags.tape) tags.tape.dataset.tier = String(tier);
    if (plan.hold > 0) {
      a.pressUntil = performance.now() + 160;
      void tween(
        320,
        (k) => {
          a.dim = plan.dim * (1 - k);
          kick();
        },
        (k) => Math.round(k * 4) / 4,
      );
    }
    kick();
    await tween(
      plan.stamp ? 280 : 220,
      (k) => {
        a.lockT = k;
        kick();
      },
      (k) => k,
    );
    if (gone()) return;
    showBanner(a, true);
    say();
    await sleep(900);
    if (gone()) return;
    // 2. The made-up mountain goes, completely; the tape and the finder with it.
    const tapeEl = tags.tape;
    tags.tape = null;
    tapeEl
      ?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 160,
        easing: "steps(2, end)",
        fill: "forwards",
      })
      .finished.then(() => tapeEl.remove());
    // It's been loading since the round was dealt. A line too slow for that
    // gets the slice of land instead.
    if (!scenery) await Promise.race([sceneryOf(round.id), sleep(700)]);
    if (gone()) return;
    if (scenery) await readyLayer(scenery);
    if (gone()) return;
    a.real = scenery;
    await tween(
      320,
      (k) => {
        a.goneT = k;
        a.dim = 0;
        kick();
      },
      (k) => Math.ceil(k * 5) / 5,
    );
    if (gone()) return;
    if (phone) {
      // The phone's hand and keys give way to the result's room now, while
      // there's only sky and the gauge to move: the result takes its place
      // unseen, so the land is framed in the room it leaves.
      buildPost();
      reservePost();
      root.classList.add("hh-answer");
      layout();
    }
    syncTag();
    // The six bars grow on the gauge one after another, and the real view
    // comes up, or the real land sweeps in on the whole gauge...
    const t0 = performance.now();
    lanes = cards.map((_, i) => t0 + i * 70);
    target = zoomTo();
    if (a.real) {
      // A phone's stage has just changed size: lay it again before it moves.
      await Promise.all([readyLayer(a.real), sleep(160)]);
      if (gone()) return;
      // Down from the sky onto the view, slowing as it arrives.
      await tween(
        1000,
        (k) => {
          a.landT = k;
          kick();
        },
        easeOut,
      );
      if (gone()) return;
      a.landT = a.zoomT = 1;
      await sleep(180);
    } else {
      await tween(
        560,
        (k) => {
          a.landT = k;
          kick();
        },
        (k) => Math.round(k * 14) / 14,
      );
      if (gone()) return;
      await sleep(260);
      // ...then the camera zooms to it: land, ticks and bars together.
      const from = { ...view };
      await tween(
        1100,
        (k) => {
          a.zoomT = k;
          view = viewAt(from, target!, k);
          placeTicks();
          syncTag();
          kick();
        },
        (k) => k,
      );
    }
    if (gone()) return;
    view = target;
    placeTicks();
    syncTag();
    a.labels = true;
    placeAnswerLabels();
    labelsIn();
    kick();
    await sleep(320);
    if (gone()) return;
    if (!phone) buildPost();
    showPost(true);
    upEl!.textContent = "Score";
    await countUp(score, Math.min(plan.count, 500 + score / 4), plan);
    if (!gone() && lastOfDay) doneSound();
  }

  function labelsIn(): void {
    if (prefersReducedMotion()) return;
    for (const el of labels!.querySelectorAll<HTMLElement>(".hh-leader"))
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 120,
        delay: 140,
        easing: "steps(2, end)",
        fill: "backwards",
      });
    ["caption", "place", "peak", "truth", "peak0", "peak1"].forEach((k, i) => {
      const el = tags[k];
      if (!el || el.hidden) return;
      el.animate(
        [
          { opacity: 0, transform: `${el.style.transform} translateY(6px)` },
          { opacity: 1, transform: el.style.transform },
        ],
        {
          duration: 180,
          delay: i * 90,
          easing: "steps(3, end)",
          fill: "backwards",
        },
      );
    });
  }

  /* ---------------------------------------------------------- result */

  let mini: ReturnType<typeof pixelMap> = null;
  const miniPins = createPinMotion();
  const miniAt = { lon: round.lon, lat: round.lat };

  /** Whether another More spot can be dealt today. */
  const canDeal = () =>
    !!pool &&
    more.played.length < MORE_PER_DAY &&
    pickMore(dayOrder(pool.rounds.length, day), more) != null;

  /** Today's More spots so far, or the day's total once they're all played. */
  function moreRow(): string {
    const played = more.played.length;
    const points = Object.values(more.scores).reduce((a, b) => a + b, 0);
    return !canDeal()
      ? `That's all ten for today, ${count(points)} points. Ten more turn up tomorrow`
      : `${played} of ${MORE_PER_DAY} played today &middot; ${count(points)} points`;
  }

  function buildPost(): void {
    const a = ans!;
    const acc = Math.round(accuracy(a.off) * 100);
    const share = sharesNatively() ? "Share result" : "Copy result";
    const flag = guess ?? 0;
    // The title panel and its keys are away once the answer is up, so the
    // card carries the way on: the next of today's five, or more spots.
    const acts =
      mode === "daily"
        ? setKey("how-high") +
          `${twoModes ? `<button type="button" class="dl-key" data-hh-to-more>${otherName("spot")}</button>` : ""}` +
          `<button type="button" class="dl-key" data-hh-copy>${share}</button>`
        : `${canDeal() ? `<button type="button" class="dl-key dl-key-amber" data-hh-next>Next spot</button>` : ""}` +
          `<button type="button" class="dl-key" data-hh-to-daily>Today's spot</button>`;
    cardEl!.innerHTML =
      `<div class="hh-card-head"><h2 class="dl-px25" id="hh-post-place">${esc(round.name)}</h2><span class="dl-px15">${esc(round.region)} &middot; ${MONTHS[round.month - 1]}</span></div>` +
      `<dl class="hh-nums dl-px15">` +
      `<div><dt>True height</dt><dd>${feetText(round.ft)}</dd></div>` +
      `<div><dt>Your flag</dt><dd>${feetText(flag)}</dd></div>` +
      `<div class="is-off" data-tier="${a.tier}"><dt>Off by</dt><dd>${feetText(a.off)}</dd></div></dl>` +
      `<dl class="hh-points dl-px15">` +
      `<dt>${shown} of 6 animals</dt><dd class="hh-op"></dd><dd>up to ${count(capFor(shown))}</dd>` +
      `<dt>${feetText(a.off)} off</dt><dd class="hh-op">&times;</dd><dd>${acc}%</dd>` +
      `<dt class="hh-tot">Score</dt><dd class="hh-op"></dd><dd class="hh-tot">${count(a.score)}</dd></dl>` +
      `<div class="hh-acts">${acts}${backKey()}</div>` +
      `<p class="hh-tomorrow dl-px15">${mode === "daily" ? setLine() : moreRow()}</p>` +
      creditsHtml();
  }

  /** The result in its place but not yet seen, so the layout can count it. */
  function reservePost(): void {
    post!.hidden = false;
    post!.style.visibility = "hidden";
  }

  function showPost(animate: boolean): void {
    post!.hidden = false;
    post!.style.visibility = "";
    if (!phone) layout();
    miniShow(animate);
    if (animate && !prefersReducedMotion())
      post!.animate(
        [
          { transform: "translateY(24px)", opacity: 0 },
          { transform: "translateY(-4px)", opacity: 1, offset: 0.7 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 280, easing: "steps(7, end)" },
      );
    if (animate) cardEl!.focus({ preventScroll: true });
  }

  function creditsHtml(): string {
    const rows = cards
      .map(
        (sp) =>
          `<li>${esc(sp.name)}: ${esc(sp.by)} (${esc(sp.licence)}), <a href="${esc(sp.photoSource)}" target="_blank" rel="noopener">photo</a></li>`,
      )
      .join("");
    const link = (src: string) =>
      `<a href="${esc(src)}" target="_blank" rel="noopener">${sourceName(src)}</a>`;
    const tiles = feetText(Math.round(metresToFeet(round.tile) / 10) * 10);
    const pub =
      round.pub.unit === "ground"
        ? ` ${esc(round.pub.name)}'s published height (${link(round.pub.src)}) is more than 100 ft from the ground at the pin, so the answer is the ground there by the tiles, ${feetText(round.ft)} to the nearest 10 ft.`
        : round.pub.unit === "ft"
          ? ` ${esc(round.pub.name)} is published at ${feetText(round.ft)} (${link(round.pub.src)}), and the tiles put the spot at ${tiles}.`
          : ` ${esc(round.pub.name)}'s height is published in metres (${link(round.pub.src)}), ${feetText(round.ft)} to the nearest 10 ft, and the tiles put the spot at ${tiles}.`;
    const real = ans?.real;
    const seen = real
      ? `<p>The view is worked out, not a photo: the land's shape from the same tiles${real.view.tall >= 1.15 ? `, drawn ${real.view.tall.toFixed(1)} times as tall as it is` : ""}, what covers it and its colors from satellite maps. Trees and buildings close by are drawn in.${real.view.peaks.length ? ` ${real.view.peaks.map((p) => `${esc(p.name)}'s height is from ${link(p.src)}`).join(". ")}.` : ""} ${real.set.attribution.map(esc).join(". ")}.</p>`
      : "";
    const peak =
      !round.peak || real
        ? ""
        : round.peak.unit === "ft"
          ? `The high point's height is from ${link(round.peak.src)}.`
          : `The high point's height is from ${link(round.peak.src)}, converted from metres to the nearest 10 ft.`;
    return (
      `<details class="hh-credits"><summary class="dl-px15">Photos and data</summary><ol>${rows}</ol>` +
      `<p>Sightings: iNaturalist research-grade records with open coordinates accurate to within two thirds of a mile, thinned to one per 0.1 degree square so a busy spot counts once. Each card's band is the middle half of their heights. The six were all recorded within ${NEAR} of the spot in ${MONTHS[round.month - 1]}.${pub}</p>` +
      `<p>Heights from AWS Terrain Tiles (Mapzen's terrarium tiles). ${DATA.attribution.map(esc).join(". ")}.</p>` +
      seen +
      `<p>${peak ? `${peak} ` : ""}The mountain you plant the flag on is made up, but its heights are true to the gauge. Map: Natural Earth.</p></details>`
    );
  }

  async function copyResult(e: Event): Promise<void> {
    const btn = (e.target as Element).closest<HTMLButtonElement>(
      "[data-hh-copy]",
    )!;
    press(btn);
    const text = shareText({
      list,
      date: today,
      off: ans!.off,
      shown,
      score: ans!.score,
      url: SHARE_URL,
    });
    if (sharesNatively()) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        /* fall through to copying */
      }
    }
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }
    const was = btn.textContent;
    btn.textContent = ok ? "Copied" : "Couldn't copy";
    announce!.textContent = ok ? "Result copied." : "Couldn't copy the result.";
    setTimeout(() => (btn.textContent = was), 1600);
  }

  function miniShow(animate: boolean): void {
    if (!mini) {
      mini = pixelMap({
        canvas: miniSurface!.querySelector("canvas")!,
        surface: miniSurface!,
        pixelScale: () => 0.5,
        maxAspect: 2.4,
        draw: (f, g) => drawPinMotion(f, g, miniPins, miniAt),
      });
    }
    if (!mini) return;
    const m = mini;
    const box = {
      w: miniAt.lon - 30,
      e: miniAt.lon + 30,
      s: miniAt.lat - 18,
      n: miniAt.lat + 18,
    };
    setTimeout(() => {
      requestAnimationFrame(() => {
        void m.reset(false);
        if (!animate || prefersReducedMotion()) {
          void m
            .fit(box, { animate: false, room: { top: 0, right: 0, bottom: 0 } })
            .then(() => {
              miniPins.drop(miniAt, null);
              m.redraw();
            });
          return;
        }
        miniPins.drop(miniAt, null);
        setTimeout(
          () =>
            void m.fit(box, {
              animate: true,
              ms: 700,
              room: { top: 0, right: 0, bottom: 0 },
            }),
          260,
        );
      });
    }, 60);
  }

  /* ------------------------------------------------------- how to play */

  let howRaf = 0;
  function openHow(open: boolean): void {
    howPanel!.hidden = !open;
    howKey!.setAttribute("aria-expanded", String(open));
    if (open) {
      howClose!.focus({ preventScroll: true });
      howLoop();
    } else {
      cancelAnimationFrame(howRaf);
      howRaf = 0;
      howKey!.focus({ preventScroll: true });
    }
  }
  howKey.addEventListener("click", () => {
    press(howKey);
    openHow(howPanel.hidden);
  });
  howClose.addEventListener("click", () => openHow(false));
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) openHow(false);
  });

  /** Three small looping pictures, drawn in the game's own pixels. */
  function howLoop(): void {
    const P = palette();
    const c = C();
    const S = c.S;
    const t = prefersReducedMotion() ? 2000 : performance.now();
    howPanel!
      .querySelectorAll<HTMLCanvasElement>("[data-hh-howpic]")
      .forEach((cv, n) => {
        const c2 = cv.getContext("2d");
        if (!c2) return;
        const W = cv.width;
        const H = cv.height;
        const img = c2.createImageData(W, H);
        const f: Frame = { d: img.data, W, H, P };
        const g: Gauge = { top: 6, bot: 58, lo: -300, hi: 6300 };
        paintSky(f, g, isDark());
        const gy = (h: number) => Math.round(gaugeY(g, h));
        for (let x = 30; x < W; x++) {
          const h =
            x < 70
              ? Math.max(-200, (x - 32) * 150)
              : Math.max(0, 5600 - (x - 70) * 170);
          const top = gy(h);
          for (let y = top; y < H; y++) {
            const hy = gaugeH(g, y);
            const col =
              y > 58
                ? S.ground
                : hy > 4600
                  ? x > 70
                    ? S.snowShade
                    : S.snow
                  : hy > 3300
                    ? S.rockMid
                    : hy > 1500
                      ? S.forest
                      : S.grass;
            px(f, x, y, y === top ? P.ink : col);
          }
        }
        rect(f, 4, 4, 24, 61, c.strip);
        for (let k = 0; k <= 6; k++)
          rect(f, 5, gy(k * 1000), 8, gy(k * 1000) + 1, k ? c.snow : c.amber);
        const p = (t % 2600) / 2600;
        if (n === 0) {
          // A card's range, as the two dotted lines picking it draws.
          const bands = [
            [200, 4200],
            [900, 3400],
            [1500, 2600],
          ];
          const i = Math.min(2, Math.floor(p * 3));
          if ((p * 3) % 1 > 0.12)
            for (const h of bands[i]) {
              const y = gy(h);
              for (let x = 26; x < W; x += 3) {
                px(f, x, y + 1, P.ink);
                px(f, x, y, laneCols[i]);
              }
            }
        } else if (n === 1) {
          const hh =
            Math.round(
              (1000 + 3000 * (0.5 - 0.5 * Math.cos(p * Math.PI * 2))) / 100,
            ) * 100;
          const fx = 32 + Math.round(hh / 150);
          const fy = gy(hh);
          for (let x = 25; x < fx - 2; x += 2) px(f, x, fy, c.amber);
          outlined(
            f,
            [
              [fx, fy - 1],
              [fx, fy - 2],
              [fx, fy - 3],
              [fx, fy - 4],
              [fx, fy - 5],
              [fx, fy - 6],
            ],
            c.snow,
          );
          sprite(f, FLAG[Math.floor(t / 120) % 2], 0, 0, fx, fy - 6, {
            o: P.ink,
            a: P.pin,
            h: P.pinHi,
            d: P.pinLo,
            p: c.snow,
          });
        } else {
          const from = 1500;
          const to = 2700;
          const head = from + (to - from) * crawl(clamp(p / 0.45, 0, 1), 3);
          const fx = 32 + Math.round(from / 150);
          outlined(
            f,
            [
              [fx, gy(from) - 1],
              [fx, gy(from) - 2],
              [fx, gy(from) - 3],
              [fx, gy(from) - 4],
            ],
            c.snow,
          );
          sprite(f, FLAG[0], 0, 0, fx, gy(from) - 4, {
            o: P.ink,
            a: P.pin,
            h: P.pinHi,
            d: P.pinLo,
            p: c.snow,
          });
          rect(
            f,
            25,
            Math.min(gy(head), gy(from)),
            27,
            Math.max(gy(head), gy(from)) + 1,
            c.snow,
          );
          const tx = 32 + Math.round(to / 150);
          if (p > 0.5) {
            finder(
              f,
              { x0: tx - 2, y0: gy(to) - 2, x1: tx + 2, y1: gy(to) + 2 },
              clamp((p - 0.5) / 0.1, 0, 1),
              0,
            );
            if (p < 0.62)
              flashFrame(f, tierRgb(3), 0.4 * (1 - (p - 0.5) / 0.12));
          }
        }
        c2.putImageData(img, 0, 0);
      });
    if (!prefersReducedMotion() && !howPanel!.hidden)
      howRaf = requestAnimationFrame(howLoop);
  }

  /* ------------------------------------------------- the two modes */

  /** The line beside the title: today's number and date, or how far through More spots. */
  function syncMeta(): void {
    if (mode === "daily") {
      listEl!.textContent = `${list} \u00b7 ${new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(today)}`;
      return;
    }
    const n = Math.max(1, more.played.indexOf(moreAt) + 1);
    listEl!.textContent = `Spot ${n} of ${MORE_PER_DAY} today`;
  }

  /** Puts a round on the board, as far along as `p` says. */
  function load(next: Round, list: Species[], p: Progress | null): void {
    gen++;
    stopHold();
    round = next;
    cards = list;
    shown = p?.shown ?? 1;
    guess = p?.guess ?? null;
    done = false;
    picked = null;
    hover = null;
    lanes = cards.map(() => -1e9);
    plants = [];
    ans = null;
    view = { lo: GAUGE_LOW, hi: GAUGE_HIGH };
    target = null;
    for (const k of Object.keys(tags)) dropTag(k);
    labels!.querySelectorAll(".hh-leader").forEach((n) => n.remove());
    ui!.querySelectorAll(".dl-banner").forEach((n) => n.remove());
    root.classList.remove("hh-done", "hh-answer");
    root.classList.toggle("hh-more", mode === "more");
    post!.hidden = true;
    post!.style.visibility = "";
    cardEl!.innerHTML = "";
    gaugeEl!.removeAttribute("aria-disabled");
    for (const b of nudges) b.disabled = false;
    lockBtn!.disabled = guess == null;
    upEl!.textContent = "Up to";
    worth!.dataset.value = String(capFor(shown));
    worth!.textContent = count(capFor(shown));
    miniAt.lon = round.lon;
    miniAt.lat = round.lat;
    scenery = null;
    const mine = gen;
    const coming = sceneryOf(round.id).then((got) => {
      if (round.id !== next.id) return;
      scenery = got;
      // Laid while nothing moves, so the answer only has to show it.
      if (got && !p?.done) void readyLayer(got);
    });
    renderHand();
    syncMeta();
    layout();
    if (guess != null) {
      gaugeEl!.setAttribute("aria-valuenow", String(guess));
      gaugeEl!.setAttribute("aria-valuetext", feetText(guess));
    } else {
      gaugeEl!.removeAttribute("aria-valuenow");
      gaugeEl!.setAttribute("aria-valuetext", "No flag yet");
    }
    syncTag();
    if (p?.done) {
      // Already answered: straight to the answer, once its view is here.
      root.classList.add("hh-done");
      void Promise.race([coming, sleep(1500)]).then(() => {
        if (mine === gen && !done) void lock(false);
      });
    }
    kick();
  }

  /** Deals the next More spot, if today's ten aren't used up. */
  function dealMore(sound: boolean): void {
    if (!pool) return;
    const i = pickMore(dayOrder(pool.rounds.length, day), more);
    if (i == null) return;
    more = startMore(more, i);
    more.played = [...more.played, i];
    more.current = { i, shown: 1, guess: null, done: false };
    writeStore(MORE_STORE, more);
    moreAt = i;
    if (sound) nextSound();
    load(pool.rounds[i], cardsFor(pool, pool.rounds[i]), more.current);
  }

  /** The keys and the URL say which spot this is. */
  function showMode(next: Mode, fromUser: boolean): void {
    modes
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((o) =>
        o.setAttribute("aria-checked", String(o.dataset.value === next)),
      );
    if (fromUser)
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${next === "more" ? MORE_HASH : ""}`,
      );
  }

  /** While More spots loads, the board can't be played: a flag then would be saved to the wrong spot. */
  function setBusy(busy: boolean): void {
    tray!.inert = busy;
    gaugeEl!.inert = busy;
    lockBtn!.inert = busy;
    for (const b of nudges) b.inert = busy;
    root.classList.toggle("hh-loading", busy);
  }

  // The mode asked for last; `mode` changes once that mode's round is on
  // the board, so the two differ while More spots loads.
  let wanted: Mode = "daily";
  let switching = 0;

  async function setMode(next: Mode, fromUser: boolean): Promise<void> {
    if (next === "more" && toToday()) return;
    const ticket = ++switching;
    wanted = next;
    showMode(next, fromUser);
    if (next === "daily") {
      setBusy(false);
      mode = "daily";
      moreAt = -1;
      if (fromUser) nextSound();
      load(daily, dailyCards, readDailySave());
      return;
    }
    if (!pool) {
      setBusy(true);
      listEl!.textContent = "Loading more spots...";
      try {
        const m = await import("./how-high-more.json");
        pool = m.default as unknown as RoundSet;
      } catch {
        if (ticket !== switching) return;
        // Back to today's spot, which is always there. A pool that won't
        // load is usually a deploy that replaced it, so a reload fixes it.
        await setMode("daily", fromUser);
        listEl!.textContent =
          "More spots didn't load. Reload the page to try again.";
        return;
      }
      if (ticket !== switching) return;
      setBusy(false);
    }
    mode = "more";
    more = readMoreSave();
    const cur = more.current;
    if (cur && pool.rounds[cur.i]) {
      moreAt = cur.i;
      if (fromUser) nextSound();
      load(pool.rounds[cur.i], cardsFor(pool, pool.rounds[cur.i]), cur);
    } else if (canDeal()) dealMore(fromUser);
    else {
      // Ten played but none to show, which only a cleared or edited store
      // can cause. Today's spot is still there to play.
      await setMode("daily", false);
      listEl!.textContent = "That's all ten more spots for today";
    }
  }

  if (!twoModes)
    root
      .querySelectorAll<HTMLElement>("[data-hh-modes],[data-hh-more-note]")
      .forEach((el) => (el.hidden = true));
  if (modes && twoModes) {
    initUnderlineTabs(modes);
    modes.addEventListener("utabs:change", (e) => {
      const v = (e as CustomEvent<string>).detail;
      const next: Mode = v === "more" ? "more" : "daily";
      if (next !== wanted) void setMode(next, true);
    });
  }

  cardEl.addEventListener("click", (e) => {
    const t = e.target as Element;
    const key = t.closest<HTMLElement>(
      "[data-hh-copy],[data-hh-to-more],[data-hh-next],[data-hh-to-daily]",
    );
    if (!key) return;
    const keyboard = (e as MouseEvent).detail === 0;
    const after = () => {
      if (keyboard)
        setTimeout(
          () => tray!.querySelector<HTMLElement>("[data-hh-more]")?.focus(),
          ms(300),
        );
    };
    if (key.matches("[data-hh-copy]")) void copyResult(e);
    else if (key.matches("[data-hh-to-more]"))
      void setMode("more", true).then(after);
    else if (key.matches("[data-hh-to-daily]"))
      void setMode("daily", true).then(after);
    else if (key.matches("[data-hh-next]")) {
      press(key);
      dealMore(true);
      after();
    }
  });

  /* -------------------------------------------------------------- go */

  lockBtn.addEventListener("click", () => void lock());
  // Browsers only start sound inside a gesture.
  root.addEventListener("pointerdown", unlockSound, { capture: true });
  root.addEventListener("keydown", unlockSound, { capture: true });
  if (soundSlot)
    soundSlot.replaceWith(soundKey("dl-key dl-key-small hh-soundkey"));
  readColours();
  gaugeEl.setAttribute("aria-valuemin", String(FLAG_MIN));
  gaugeEl.setAttribute("aria-valuemax", String(FLAG_MAX));
  void setMode(
    DATA.moreReady && location.hash === MORE_HASH ? "more" : "daily",
    false,
  );

  let lastPhone = phone;
  const ro = new ResizeObserver(() => {
    layout();
    if (phone !== lastPhone) {
      lastPhone = phone;
      if (!done) renderHand();
    }
    if (ans?.labels) placeAnswerLabels();
  });
  ro.observe(root);
  new MutationObserver(() => {
    readColours();
    if (G) G.scene = null;
    kick();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  void document.fonts?.ready.then(() => {
    if (G) layout();
    if (ans?.labels) placeAnswerLabels();
  });
}

export type { Species };
