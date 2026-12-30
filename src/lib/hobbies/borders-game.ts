/**
 * The daily borders puzzle, played with countries (Good neighbors) and with
 * US states (State lines). good-neighbors.ts and state-lines.ts hand it their
 * data, and BordersGame.astro is the page. It starts
 * with an outline and nothing else. Six guesses to name it, each
 * wrong one placed round the outline on the side it's on, with how far off it
 * is. Then the sea opens up, the outline turns out to be sitting in the world,
 * and the countries it touches are dark shapes round it with numbers on. Name
 * them in any order; three wrong ones end it. A state then has two cities to
 * name, its capital and its biggest, and each one's pin drops where it is.
 *
 * Today's country is the same for everyone. More countries keeps dealing from
 * the rest, leaving out the ones the daily list is about to play.
 *
 * Built on the daily puzzles' shared pixel world (pixel-game.ts). The rules
 * are good-neighbors-core.ts and the rounds scripts/build-good-neighbors.mjs.
 * Each round's shapes are a file of their own, so a page loads about 3 KB of
 * them. Bound through [data-gn-*].
 */
import {
  clamp,
  easeInOut,
  easeOut,
  flashFrame,
  isDark,
  now,
  pixelMap,
  planForTier,
  ripple,
  tierRgb,
  tween,
  wait,
  type MapFrame,
} from "./pixel-game";
import { line, outlined, px } from "./day-list-pixel";
import { hexRgb, type RGB } from "./day-list-tints";
import { countEase, flashAt, hitEnds, ripplesAt } from "./day-list-reveal";
import {
  backKey,
  dayNumber,
  dayOf,
  isYesterday,
  otherName,
  pickMore,
  playDate,
  readDay,
  readMore,
  readStore,
  rememberToday,
  shareText,
  sharesNatively,
  shortDate,
  startMore,
  toToday,
  writeStore,
  type MoreState,
} from "./puzzle-daily";
import { initSet, setKey, setLine } from "./puzzle-set";
import {
  buySound,
  doneSound,
  hitSound,
  lockSound,
  nextSound,
  pickSound,
  soundKey,
  stampSound,
  stopHold,
  tickSound,
  unlockSound,
  wrongSound,
} from "./puzzle-sound";
import {
  CITY_KEYS,
  CITY_TRIES,
  MISSES,
  MISS_COST,
  TRIES,
  TRY_COST,
  VERDICTS,
  WAYS,
  fill,
  fresh,
  maxOf,
  mixAffine,
  moreOrder,
  named,
  offBy,
  pickOf,
  readCurrent,
  readProgress,
  shareLines,
  stateOf,
  suggest,
  tierOf,
  todays,
  unpackShape,
  type Affine,
  type CityKey,
  type Data,
  type Game,
  type Name,
  type Off,
  type PackedShape,
  type Progress,
  type Round,
  type Shape,
  type State,
} from "./good-neighbors-core";
import {
  findCity,
  idOf,
  judge,
  offerCities,
  openBook,
  type Book,
  type PackedCities,
  type PackedElsewhere,
} from "./state-cities";
import { count, miles } from "../units";
import { initUnderlineTabs, prefersReducedMotion } from "../motion";
import { covered, whenUncovered } from "../covered";

/** What a page hands the game: which one it is, its rounds and their shapes. */
export interface Setup {
  game: Game;
  data: Data;
  /** One round's shapes, by its id. */
  shapeOf: (id: string) => Promise<PackedShape>;
  /** For states: that round's cities, and the bigger ones everywhere. */
  citiesOf?: (id: string) => Promise<[PackedCities, PackedElsewhere]>;
}

type Mode = "daily" | "more";
type MoreSaved = MoreState & { current: ({ i: number } & Progress) | null };

/**
 * The neighbors' colours in turn, far enough from the outline's amber, the
 * land's green and each other that no two side by side look alike.
 */
const TINTS = ["#ff4f7b", "#3cd2ff", "#a77bff", "#3fe6b4", "#f5f8fc"];
/** A neighbor nobody's named yet. */
const DARK = { day: hexRgb("#122a5b"), night: hexRgb("#33508c") };
const tintAt = (i: number, n: number): string =>
  // Five colours round a ring of six or eleven would put the last by the first.
  TINTS[i === n - 1 && i > 0 && i % TINTS.length === 0 ? 2 : i % TINTS.length];

/** How long the sea takes to open. */
const OPEN_MS = 900;
const PULL_MS = 760;
/** A neighbor's colour running out over it. */
const FLOOD_MS = 380;
const RAY_MS = 620;

type Look = "dark" | "found" | "missed" | "given";
interface Neighbor {
  c: string;
  name: Name;
  tint: string;
  rgb: RGB;
  look: Look;
  /** When it took that look, for the colour running over it. */
  at: number;
  /** Where its label sits, in degrees. */
  spot: [number, number] | null;
  /** How far the label had to move from there to be clear of the others. */
  nudge: { x: number; y: number; line: boolean };
  size: number;
  el: HTMLElement;
  row: HTMLElement | null;
}
interface Shift {
  x: number;
  y: number;
}
const plus = (a: Shift, b: Shift): Shift => ({ x: a.x + b.x, y: a.y + b.y });
/** One of a state's two cities on the map: a square where it is, and its name. */
interface Pin {
  at: [number, number];
  dot: HTMLElement;
  tag: HTMLElement;
  /** Its name's place beside it, and how far it's moved off a city next door. */
  by: Shift;
  off: Shift;
}
interface Marker {
  c: string;
  off: Off;
  el: HTMLElement;
  at: number;
  /** The line from its label to the outline, in CSS pixels. */
  from: { x: number; y: number };
  to: { x: number; y: number };
}

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
/** A colour as one 32-bit pixel, in whatever order this machine keeps them. */
const packed = (c: RGB): number =>
  new Uint32Array(Uint8ClampedArray.of(c[0], c[1], c[2], 255).buffer)[0];
/** Even noise, 0 to 1, the same for a pixel every time. */
const hash = (x: number, y: number): number => {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** What marks each city: the star a map gives a capital, and a skyline. */
const CITY_ART: Record<CityKey, string> = {
  capital:
    "M4 0h1v3h4v1h-1v1h-1v1h1v3h-1v-1h-1v-1h-3v1h-1v1h-1v-3h1v-1h-1v-1h-1v-1h4z",
  biggest: "M0 4h2v5h-2zM3 0h3v9h-3zM7 3h2v6h-2z",
};
const cityArt = (key: CityKey): string =>
  `<svg viewBox="0 0 9 9" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="${CITY_ART[key]}"/></svg>`;
const CITY_LABEL: Record<CityKey, string> = {
  capital: "Capital",
  biggest: "Biggest city",
};

/** An arrow for each eighth of the compass, drawn on a 7-pixel grid. */
const STRAIGHT = "M3 0h1v1h1v1h1v1h1v1h-2v3h-3v-3h-2v-1h1v-1h1v-1h1z";
const SLANT = "M2 0h5v5h-1v-1h-1v1h-1v1h-1v1h-2v-2h1v-1h1v-1h1v-1h-2z";
const arrow = (way: number): string =>
  `<svg class="gn-arrow" viewBox="0 0 7 7" width="14" height="14" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" transform="rotate(${Math.floor(way / 2) * 90} 3.5 3.5)" d="${way % 2 ? SLANT : STRAIGHT}"/></svg>`;

export async function initBorders(
  root: HTMLElement,
  { game, data, shapeOf, citiesOf }: Setup,
): Promise<void> {
  const { slug, noun, nouns } = game;
  const STORE = `${slug}-v1`;
  const MORE_STORE = `${slug}-more-v1`;
  const HASH = `#more-${nouns}`;
  const day = dayNumber();
  // There's no round from before the puzzle: that day's page is today's.
  if (isYesterday() && day < dayOf(game.since)) {
    location.replace(location.pathname);
    return;
  }
  initSet(root);
  const q = <T extends Element = HTMLElement>(sel: string) =>
    root.querySelector<T>(sel)!;
  const surface = q("[data-gn-map]");
  const canvas = q<HTMLCanvasElement>("[data-gn-map] canvas");
  const labels = q("[data-gn-labels]");
  const ui = q(".dl-ui");
  const title = q(".gn-title");
  const dayEl = q("[data-gn-day]");
  const worth = q("[data-gn-worth]");
  const score = q(".gn-score");
  const zoom = q(".gn-zoom");
  const foot = q("[data-gn-foot]");
  const say = q("[data-gn-say]");
  const lives = q("[data-gn-lives]");
  const slots = q("[data-gn-slots]");
  const form = q<HTMLFormElement>("[data-gn-form]");
  const input = q<HTMLInputElement>("[data-gn-input]");
  const listEl = q("[data-gn-list]");
  const goBtn = q<HTMLButtonElement>("[data-gn-go]");
  const showBtn = q<HTMLButtonElement>("[data-gn-show]");
  const card = q("[data-gn-card]");
  const cardKeys = q("[data-gn-card-keys]");
  const announce = q("[data-gn-announce]");
  const howBtn = q<HTMLButtonElement>("[data-gn-how]");
  const howPanel = q("[data-gn-howpanel]");
  const modes = q("[data-gn-modes]");

  const byCode = new Map(data.names.map((n) => [n.c, n]));
  const nameOf = (c: string) => byCode.get(c)!;
  const reduced = () => prefersReducedMotion();
  const phone = () => innerWidth < 760 || innerHeight < 521;
  const stacked = () => innerWidth < 980;
  const side = () => innerHeight <= 520 && innerWidth / innerHeight >= 4 / 3;
  const touch = matchMedia("(pointer: coarse)");

  const today = todays(data, day, game);

  /* ------------------------------------------------------------ the round */

  let mode: Mode = "daily";
  let round: Round = today.round;
  let answer: Name = nameOf(round.c);
  let shape: Shape | null = null;
  let p: Progress = fresh();
  let st: State = stateOf(round, p);
  let near: Neighbor[] = [];
  let markers: Marker[] = [];
  let pins: Pin[] = [];
  /** The cities that can be typed, once they're in. */
  let book: Book | null = null;
  let booked: Promise<void> = Promise.resolve();
  /** Bumped by every new round, so the last one's motion stops touching this one. */
  let gen = 0;
  let more: MoreSaved = { ...readMore(null, day), current: null };
  /** While something plays that a guess would land in the middle of. */
  let busy = false;

  /* What's drawn. `open` is how far the sea has opened, `slide` how far the
     outline has gone from its own size to the map's, `dusk` how dark the
     unnamed neighbors are, and `land` how much of the ground shows inside the
     outline before it's named. */
  const view = { open: 0, slide: 0, dusk: 0, land: 0 };
  /** The outline's own place on the screen while it's all there is, CSS px. */
  let stage: Affine | null = null;
  /** Where that was laid out, and the map under it then, before any zooming. */
  let laid: { stage: Affine; map: Affine } | null = null;
  /** How far above its place a new outline still is as it drops in, CSS px. */
  let lift = 0;
  let hit: {
    at: number;
    tier: 0 | 1 | 2 | 3 | 4;
    /** Where it spreads from, when that isn't the middle of the outline. */
    spot?: [number, number];
  } | null = null;
  let ownSpot: [number, number] | null = null;
  let ownEl: HTMLElement | null = null;
  /** How far that's moved over for the cities, or null when it doesn't fit. */
  let ownBy: { x: number; y: number } | null = { x: 0, y: 0 };
  let ready = false;

  /* ------------------------------------------------------------ the map */

  const aspect = () => 2 * Math.cos(((shape?.lat ?? 0) * Math.PI) / 180);
  let resettle = 0;
  const map = pixelMap({
    canvas,
    surface,
    // Drawn true to shape at the country's own latitude, so its outline is
    // the one people know and not one stretched sideways by a world map.
    maxAspect: aspect,
    minAspect: aspect,
    pastPoles: true,
    pixelScale: () => (phone() ? 0.5 : 0.25),
    onTap: () => {
      // A tap on the map is a tap towards naming something.
      if (st.known && !st.done && !busy) input.focus();
    },
    onView: () => {
      if (!ready) return;
      if (!view.open) return followMap();
      clearTimeout(resettle);
      resettle = window.setTimeout(settleTags, 160);
    },
    under: (f) => paintLakes(f),
    draw,
  });
  if (!map) return;
  const m = map;
  ready = true;

  /** The map's own degrees to CSS pixels. */
  function onMap(): Affine {
    const a = m.project(0, 0);
    const b = m.project(10, 10);
    const ax = (b.x - a.x) / 10;
    const ay = (b.y - a.y) / 10;
    return { ax, bx: a.x, ay, by: a.y };
  }
  /**
   * The outline moves with the map hidden under it, so every way there is to
   * zoom and drag that (wheel, pinch, the keys) works on the outline too.
   */
  function followMap(): void {
    if (!laid) return;
    const to = onMap();
    const kx = to.ax / laid.map.ax;
    const ky = to.ay / laid.map.ay;
    stage = {
      ax: laid.stage.ax * kx,
      bx: (laid.stage.bx - laid.map.bx) * kx + to.bx,
      ay: laid.stage.ay * ky,
      by: (laid.stage.by - laid.map.by) * ky + to.by,
    };
    placeMarkers();
  }
  const scaled = (t: Affine, s: number): Affine => ({
    ax: t.ax * s,
    bx: t.bx * s,
    ay: t.ay * s,
    by: t.by * s,
  });

  /* ------------------------------------------------------------ drawing */

  /**
   * The relief has no lakes, so the ones a round brings with it are filled in
   * as sea, with its shallow edge and sandy shore.
   */
  function paintLakes(f: MapFrame): void {
    if (!ready || !shape?.water.length) return;
    const { W, H, d, P, s } = f;
    const wet = new Uint8Array(W * H);
    fill(wet, W, H, shape.water, scaled(onMap(), s), 1);
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const shore = !(wet[i - 1] && wet[i + 1] && wet[i - W] && wet[i + W]);
        if (wet[i]) blend(d, i * 4, shore ? P.shallow : P.sea, 1);
        else if (wet[i - 1] || wet[i + 1] || wet[i - W] || wet[i + W])
          blend(d, i * 4, P.coast, 1);
      }
  }

  let own = new Uint8Array(0);
  let ownKey = "";
  let ids = new Uint8Array(0);
  let idsKey = "";
  let edge: Uint8ClampedArray | null = null;

  let noise = new Float32Array(0);
  let noiseW = 0;
  /** The grain the sea opens by, worked out once for a size of screen. */
  function noiseFor(W: number, H: number): Float32Array {
    if (noise.length !== W * H || noiseW !== W) {
      noise = new Float32Array(W * H);
      noiseW = W;
      for (let y = 0, i = 0; y < H; y++)
        for (let x = 0; x < W; x++, i++) noise[i] = hash(x, y);
    }
    return noise;
  }

  const keyFor = (t: Affine, W: number, H: number) =>
    `${gen}:${W}x${H}:${t.ax.toFixed(4)}:${t.bx.toFixed(2)}:${t.ay.toFixed(4)}:${t.by.toFixed(2)}`;
  function ownMask(W: number, H: number, t: Affine): Uint8Array {
    const key = keyFor(t, W, H);
    if (key !== ownKey) {
      own = own.length === W * H ? own.fill(0) : new Uint8Array(W * H);
      fill(own, W, H, shape!.own, t, 1);
      ownKey = key;
    }
    return own;
  }
  /** The neighbors as 2, 3, 4... and the country itself, over them, as 1. */
  function idMask(W: number, H: number, t: Affine): Uint8Array {
    const key = keyFor(t, W, H);
    if (key !== idsKey) {
      ids = ids.length === W * H ? ids.fill(0) : new Uint8Array(W * H);
      near.forEach((n, i) => {
        n.size = fill(ids, W, H, shape!.near[n.c], t, i + 2);
      });
      fill(ids, W, H, shape!.own, t, 1);
      idsKey = key;
    }
    return ids;
  }

  const blend = (d: Uint8ClampedArray, i: number, c: RGB, k: number) => {
    d[i] += (c[0] - d[i]) * k;
    d[i + 1] += (c[1] - d[i + 1]) * k;
    d[i + 2] += (c[2] - d[i + 2]) * k;
  };

  function draw(f: MapFrame): boolean {
    if (!ready || !shape || !stage) return false;
    const { W, H, d, s } = f;
    const t = now();
    let moving = false;
    const there = scaled(onMap(), s);
    const here = scaled({ ...stage, by: stage.by - lift }, s);
    const T = view.slide >= 1 ? there : mixAffine(here, there, view.slide);

    // The ground under the outline before it's named, read before the sea
    // goes over it.
    const showLand = view.open < 1 && view.land > 0;
    if (showLand) edge = d.slice();

    if (view.open > 0) moving = paintWorld(f, there, t) || moving;
    if (view.open < 1) paintSea(f, T, there, showLand ? edge : null);

    for (const k of markers) moving = paintRay(f, k, t) || moving;
    if (view.open >= 1)
      for (const n of near) {
        if (!n.nudge.line || !n.spot || n.el.hidden) continue;
        const at = m.project(...n.spot);
        const pts = line(
          Math.round(at.x * s),
          Math.round(at.y * s),
          Math.round((at.x + n.nudge.x) * s),
          Math.round((at.y + n.nudge.y) * s),
        );
        outlined(f, pts, f.P.ring);
      }

    if (hit) {
      const plan = planForTier(hit.tier);
      const ms = t - hit.at;
      const on = hit.spot && m.project(...hit.spot);
      const c = on ? { x: on.x * s, y: on.y * s } : middleOf(T);
      const reach = Math.min(W, H) * (on ? 0.2 : 0.42);
      for (const k of ripplesAt(plan, ms))
        ripple(
          f,
          Math.round(c.x),
          Math.round(c.y),
          Math.round(4 + (reach - 4) * easeOut(k)),
          tierRgb(hit.tier),
          k > 0.55,
        );
      flashFrame(f, tierRgb(hit.tier), flashAt(plan, ms));
      if (ms < hitEnds(plan) + 100) moving = true;
      else hit = null;
    }
    placeTags();
    return moving;
  }

  /** The middle of the outline's box under `t`. */
  function middleOf(t: Affine): { x: number; y: number } {
    const b = shape!.box;
    return {
      x: ((b.w + b.e) / 2) * t.ax + t.bx,
      y: ((b.s + b.n) / 2) * t.ay + t.by,
    };
  }

  /** The country and its neighbors coloured over the map. */
  function paintWorld(f: MapFrame, t: Affine, at: number): boolean {
    const { W, H, d, P, s } = f;
    const id = idMask(W, H, t);
    let moving = false;
    const dark = isDark() ? DARK.night : DARK.day;
    const all = near.map((n) => {
      const ms = at - n.at;
      const spread =
        n.look === "dark" || reduced() ? Infinity : (ms / FLOOD_MS) ** 1.4;
      if (spread < 1) moving = true;
      const spot = n.spot ?? [0, 0];
      return {
        n,
        // Its colour runs out from where its label is.
        r2: spread >= 1 ? Infinity : (spread * 0.7) ** 2 * (W * W + H * H),
        x: spot[0] * t.ax + t.bx,
        y: spot[1] * t.ay + t.by,
      };
    });
    const strong = 0.8;
    for (let y = 0, i = 0; y < H; y++)
      for (let x = 0; x < W; x++, i++) {
        const v = id[i];
        const right = x + 1 < W ? id[i + 1] : v;
        const below = y + 1 < H ? id[i + W] : v;
        if (!v && !right && !below) continue;
        const o = i * 4;
        if (v !== right || v !== below) {
          // One line of ink between any two of them, and round the country.
          const heavy = v === 1 || right === 1 || below === 1;
          blend(d, o, P.ink, heavy ? 1 : 0.85 * view.dusk);
          continue;
        }
        if (v === 1) {
          blend(d, o, P.pin, strong);
          continue;
        }
        const { n, r2, x: cx, y: cy } = all[v - 2];
        const lit = (x - cx) ** 2 + (y - cy) ** 2 <= r2;
        if (n.look === "dark" || !lit) blend(d, o, dark, 0.74 * view.dusk);
        else if (n.look === "missed") {
          // Hatched, so it isn't only its red that says it was missed.
          blend(d, o, (x + y) % 4 < 2 ? P.box : dark, 0.78);
        } else if (n.look === "given") blend(d, o, P.ring, 0.42);
        else blend(d, o, n.rgb, strong);
      }
    // The ones too small to see at this size, marked where they are.
    for (const { n, x, y } of all) {
      if (n.size > 7 * (s / 0.25) || !n.spot) continue;
      const [cx, cy] = [Math.round(x), Math.round(y)];
      const pts: [number, number][] = [];
      for (let yy = -1; yy <= 1; yy++)
        for (let xx = -1; xx <= 1; xx++) pts.push([cx + xx, cy + yy]);
      outlined(
        f,
        pts,
        n.look === "found" ? n.rgb : n.look === "missed" ? P.box : P.ring,
      );
    }
    return moving;
  }

  /**
   * The sea with only the outline on it: an amber shape with a lit top edge
   * and a hard drop, like the puzzle's keys. It opens from the outline
   * outwards, a pixel here and there first, so the world comes up round it.
   */
  function paintSea(
    f: MapFrame,
    t: Affine,
    there: Affine,
    ground: Uint8ClampedArray | null,
  ): void {
    const { W, H, d, P, s } = f;
    const me = ownMask(W, H, t);
    const grain = noiseFor(W, H);
    const out = new Uint32Array(d.buffer, d.byteOffset, W * H);
    const [pin, hi, lo, ink, sea, dot] = [
      P.pin,
      P.pinHi,
      P.pinLo,
      P.ink,
      P.sea,
      P.shallow,
    ].map(packed);
    const from = ground && new Uint32Array(ground.buffer, 0, W * H);
    const wet = [P.sea, P.dots, P.shallow].map(packed);
    const low = packed(P.land[1]);
    const c = middleOf(t);
    const fx = Math.max(c.x, W - c.x);
    const fy = Math.max(c.y, H - c.y);
    const far = 0.72 / Math.sqrt(fx * fx + fy * fy);
    const drop = Math.max(2, Math.round((phone() ? 5 : 11) * s));
    const step = Math.max(6, Math.round(28 * s));
    const { open, land } = view;
    for (let y = 0, i = 0; y < H; y++) {
      const dy = (y - c.y) * (y - c.y);
      const dotted = y % step === 0;
      for (let x = 0; x < W; x++, i++) {
        const mine = me[i];
        if (open > 0) {
          // The country keeps its colour until the world is nearly in.
          const when = mine
            ? 0.45 + grain[i] * 0.55
            : Math.sqrt((x - c.x) * (x - c.x) + dy) * far + grain[i] * 0.28;
          if (when < open) continue;
        }
        if (mine) {
          if (from && land > grain[i]) {
            const gx = Math.floor(((x - t.bx) / t.ax) * there.ax + there.bx);
            const gy = Math.floor(((y - t.by) / t.ay) * there.ay + there.by);
            if (gx >= 0 && gy >= 0 && gx < W && gy < H) {
              // A pixel the map has as sea is still this country's land.
              const col = from[gy * W + gx];
              out[i] = wet.includes(col) ? low : col;
              continue;
            }
          }
          out[i] =
            y === 0 || !me[i - W] ? hi : y === H - 1 || !me[i + W] ? lo : pin;
        } else if (
          (x > 0 && me[i - 1]) ||
          (x < W - 1 && me[i + 1]) ||
          (y > 0 && me[i - W]) ||
          (y < H - 1 && me[i + W]) ||
          (x >= drop && y >= drop && me[i - drop * W - drop])
        )
          out[i] = ink;
        else out[i] = dotted && x % step === 0 ? dot : sea;
      }
    }
  }

  /** The dotted line from a guess's label to the outline, running in. */
  function paintRay(f: MapFrame, k: Marker, t: number): boolean {
    const e = reduced() ? 1 : easeOut((t - k.at) / RAY_MS);
    if (e <= 0) return true;
    const s = f.s;
    const pts = line(
      Math.round(k.from.x * s),
      Math.round(k.from.y * s),
      Math.round((k.from.x + (k.to.x - k.from.x) * e) * s),
      Math.round((k.from.y + (k.to.y - k.from.y) * e) * s),
    );
    const col = tierRgb(k.off.tier);
    pts.forEach(([x, y], i) => {
      if (i % 4 >= 2) return;
      px(f, x, y + 1, f.P.ink);
      px(f, x, y, col);
    });
    const [hx, hy] = pts[pts.length - 1];
    outlined(
      f,
      [
        [hx, hy],
        [hx - 1, hy],
        [hx + 1, hy],
        [hx, hy - 1],
        [hx, hy + 1],
      ],
      col,
    );
    return e < 1;
  }

  /* ------------------------------------------------------------ room */

  interface Rect {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }
  const rectOf = (el: Element, pad = 0): Rect => {
    const r = el.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    return {
      x0: r.left - o.left - pad,
      y0: r.top - o.top - pad,
      x1: r.right - o.left + pad,
      y1: r.bottom - o.top + pad,
    };
  };
  /** Whether a panel is up: one that's slid off still has a box. */
  const showing = (el: HTMLElement) =>
    !el.hidden &&
    el.offsetParent !== null &&
    getComputedStyle(el).visibility !== "hidden";

  /**
   * The open part of the screen while playing. On a wide one the panels along
   * the top leave its middle clear all the way up.
   */
  function playRoom(): Rect {
    const W = root.clientWidth;
    const H = root.clientHeight;
    const f = rectOf(foot);
    if (side())
      return { x0: 8, y0: rectOf(title).y1 + 6, x1: f.x0 - 8, y1: H - 8 };
    // Over a phone's keyboard: beside the score, and clear of the names.
    if (root.classList.contains("gn-typing"))
      return { x0: 8, y0: 8, x1: rectOf(score).x0 - 8, y1: f.y0 - 48 };
    const top = showing(title) ? rectOf(title) : rectOf(score);
    const under = { x0: 8, y0: top.y1 + 8, x1: W - 8, y1: f.y0 - 10 };
    if (stacked() || !shape) return under;
    // Between the panels it has the screen's whole height, and under them its
    // whole width: a wide country (Russia) is bigger there.
    const beside = {
      x0: top.x1 + 24,
      y0: 22,
      x1: W - top.x1 - 24,
      y1: f.y0 - 18,
    };
    const { w, e, s, n } = shape.box;
    const wide = ((e - w) * Math.cos((shape.lat * Math.PI) / 180)) / (n - s);
    const size = (r: Rect) => Math.min((r.x1 - r.x0) / wide, r.y1 - r.y0);
    return size(under) > size(beside) * 1.1 ? under : beside;
  }
  /** The open part once the answer's card is up. */
  function answerRoom(): Rect {
    const W = root.clientWidth;
    const H = root.clientHeight;
    const c = rectOf(card);
    if (stacked() && !side())
      return { x0: 8, y0: 64, x1: W - 8, y1: c.y0 - 12 };
    return { x0: 16, y0: side() ? 56 : 96, x1: c.x0 - 16, y1: H - 16 };
  }

  /** The map's insets for a room, less the padding its fit always adds. */
  function insets(r: Rect) {
    const pad = m.width < 480 ? 28 : 44;
    // It keeps the left clear only by its padding, so a room off to one side
    // is centred by leaving the difference on the right.
    return {
      top: r.y0 - pad,
      bottom: m.height - r.y1 - pad,
      right: m.width - r.x1 - r.x0,
    };
  }

  /** Lay the outline out in the room, alone, with space round it for guesses. */
  async function setStage(): Promise<void> {
    if (!shape) return;
    laid = null;
    const r = playRoom();
    const { w, e, s, n } = shape.box;
    const squeeze = Math.cos((shape.lat * Math.PI) / 180);
    const rw = Math.max(80, r.x1 - r.x0);
    const rh = Math.max(80, r.y1 - r.y0);
    const typing = root.classList.contains("gn-typing");
    const snug = typing ? 0.94 : 0.72;
    const per = Math.min(
      (rw * (stacked() ? 0.66 : snug)) / ((e - w) * squeeze),
      (rh * snug) / (n - s),
    );
    const ax = per * squeeze;
    stage = {
      ax,
      bx: (r.x0 + r.x1) / 2 - ((w + e) / 2) * ax,
      ay: -per,
      by: (r.y0 + r.y1) / 2 + ((s + n) / 2) * per,
    };
    if (view.open > 0) return;
    // The map waits under the sea in the same place, near enough, so its
    // tiles are in by the time it opens and the ground can show through.
    const mx = (e - w) * 0.12;
    const my = (n - s) * 0.12;
    await m.fit(
      { w: w - mx, e: e + mx, s: s - my, n: n + my },
      { animate: false, room: insets(r), free: true },
    );
    laid = { stage, map: onMap() };
    placeMarkers();
    m.redraw();
  }

  /** The country with enough of everyone it touches round it. */
  function aroundBox() {
    const { w, e, s, n } = shape!.box;
    const squeeze = Math.cos((shape!.lat * Math.PI) / 180);
    // A share of its longer side to spare all round, less where the card has
    // left a phone only half its screen.
    const tight = stacked() && root.classList.contains("gn-done");
    const by = Math.max((e - w) * squeeze, n - s) * (tight ? 0.08 : 0.22);
    return { w: w - by / squeeze, e: e + by / squeeze, s: s - by, n: n + by };
  }
  const frameWorld = (r: Rect, animate: boolean, ms = PULL_MS) =>
    m.fit(aroundBox(), { animate, ms, room: insets(r), free: true });
  /** Closer in on the state itself, while it's its cities that are asked for. */
  function frameState(animate: boolean): Promise<unknown> {
    const { w, e, s, n } = shape!.box;
    const mx = (e - w) * 0.05;
    const my = (n - s) * 0.05;
    return Promise.resolve(
      m.fit(
        { w: w - mx, e: e + mx, s: s - my, n: n + my },
        { animate, ms: PULL_MS, room: insets(playRoom()), free: true },
      ),
    );
  }
  const inCities = () => st.stage === "capital" || st.stage === "biggest";

  /* ------------------------------------------------------------ labels */

  const unit = () => (phone() ? 2 : 4);
  const snap = (v: number) => Math.round(v / unit()) * unit();
  function move(el: HTMLElement, x: number, y: number): void {
    el.style.transform = `translate(${snap(x)}px,${snap(y)}px)`;
  }

  /** Put each guess on the side of the outline it's on, clear of the others. */
  function placeMarkers(): void {
    if (!stage || !shape) return;
    const r = playRoom();
    const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
    const taken: Rect[] = [rectOf(score, 6)];
    if (showing(zoom)) taken.push(rectOf(zoom, 6));
    const W = 240;
    const H = Math.max(
      1,
      Math.round((W * root.clientHeight) / root.clientWidth),
    );
    const s = W / root.clientWidth;
    const mask = new Uint8Array(W * H);
    fill(mask, W, H, shape.own, scaled(stage, s), 1);
    const onShape = (x: number, y: number) => {
      const [mx, my] = [Math.floor(x * s), Math.floor(y * s)];
      return mx >= 0 && my >= 0 && mx < W && my < H && mask[my * W + mx] === 1;
    };
    for (const k of markers) {
      // The guess lies the opposite way from where the answer is.
      const ux = -Math.sin(k.off.angle);
      const uy = Math.cos(k.off.angle);
      const w = k.el.offsetWidth;
      const h = k.el.offsetHeight;
      const rx = (r.x1 - r.x0) / 2 - w / 2 - 4;
      const ry = (r.y1 - r.y0) / 2 - h / 2 - 4;
      const reach = Math.min(
        Math.abs(ux) > 1e-3 ? rx / Math.abs(ux) : Infinity,
        Math.abs(uy) > 1e-3 ? ry / Math.abs(uy) : Infinity,
      );
      let x = c.x + ux * reach;
      let y = c.y + uy * reach;
      const box = (): Rect => ({
        x0: x - w / 2 - 5,
        y0: y - h / 2 - 5,
        x1: x + w / 2 + 5,
        y1: y + h / 2 + 5,
      });
      const hits = () =>
        taken.some((o) => {
          const b = box();
          return b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0;
        });
      // Along the edge it's on until it's clear, nearest first.
      const flat = Math.abs(ux) * ry > Math.abs(uy) * rx;
      const [x0, y0] = [x, y];
      for (let i = 1; i < 40 && hits(); i++) {
        const by = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 10;
        if (flat) y = clamp(y0 + by, r.y0 + h / 2 + 4, r.y1 - h / 2 - 4);
        else x = clamp(x0 + by, r.x0 + w / 2 + 4, r.x1 - w / 2 - 4);
      }
      taken.push(box());
      move(k.el, x - w / 2, y - h / 2);
      const dx = c.x - x;
      const dy = c.y - y;
      const len = Math.hypot(dx, dy) || 1;
      const clearOf =
        Math.min(
          Math.abs(dx) > 1 ? ((w / 2) * len) / Math.abs(dx) : Infinity,
          Math.abs(dy) > 1 ? ((h / 2) * len) / Math.abs(dy) : Infinity,
        ) + 7;
      let end = clearOf;
      while (
        end < len * 0.86 &&
        !onShape(x + (dx / len) * (end + 14), y + (dy / len) * (end + 14))
      )
        end += 4;
      k.from = { x: x + (dx / len) * clearOf, y: y + (dy / len) * clearOf };
      k.to = { x: x + (dx / len) * end, y: y + (dy / len) * end };
    }
  }

  function addMarker(c: string, animate: boolean): void {
    const off = offBy(round, nameOf(c), answer, game.offMiles);
    const el = document.createElement("span");
    el.className = "gn-guess dl-px15";
    el.dataset.tier = String(off.tier);
    el.innerHTML = `<b>${esc(nameOf(c).s ?? nameOf(c).n)}</b><span>${count(off.mi)} mi</span>`;
    labels.append(el);
    const marker: Marker = {
      c,
      off,
      el,
      at: animate ? now() + 60 : -1e9,
      from: { x: 0, y: 0 },
      to: { x: 0, y: 0 },
    };
    markers.push(marker);
    placeMarkers();
    m.redraw();
    if (!animate || reduced()) return;
    const at = el.style.transform;
    el.animate(
      [
        { transform: `${at} scale(1.5)`, opacity: 0 },
        { transform: `${at} scale(0.94)`, opacity: 1, offset: 0.55 },
        { transform: at, opacity: 1 },
      ],
      { duration: 220, easing: "steps(6, end)", fill: "backwards" },
    );
    const mi = el.lastElementChild!;
    const g = gen;
    void tween(
      RAY_MS + 60,
      (k) => {
        if (g !== gen) return;
        const text = `${count(k >= 1 ? off.mi : Math.round((off.mi * k) / 10) * 10)} mi`;
        if (text !== mi.textContent) tickSound(k, true);
        mi.textContent = text;
      },
      (k) => Math.round(easeOut(k) * 14) / 14,
    );
  }

  /** Everything that's up over the map. */
  const panels = () =>
    [
      title,
      score,
      foot,
      card,
      zoom,
      ...ui.querySelectorAll<HTMLElement>(".dl-banner"),
      // The card is laid out before it's shown, and the labels have to know.
    ].filter((el) => (el === card ? !card.hidden : showing(el)));

  /**
   * Where each label goes: well inside the part of its country that's on
   * screen and clear of the panels, and near the border.
   */
  function findSpots(): void {
    const { width: W, height: H } = canvas;
    if (!W || !H || !shape) return;
    const s = W / m.width;
    const t = scaled(onMap(), s);
    const id = idMask(W, H, t);
    const free = new Uint8Array(W * H);
    const { x0, y0, x1, y1 } = {
      x0: 4,
      y0: 4,
      x1: m.width - 4,
      y1: m.height - 4,
    };
    for (let y = Math.ceil(y0 * s); y < y1 * s; y++)
      free.fill(1, y * W + Math.ceil(x0 * s), y * W + Math.floor(x1 * s));
    for (const el of panels()) {
      const r = rectOf(el, 12);
      for (
        let y = Math.max(0, Math.floor(r.y0 * s));
        y < Math.min(H, r.y1 * s);
        y++
      )
        free.fill(
          0,
          y * W + clamp(Math.floor(r.x0 * s), 0, W),
          y * W + clamp(Math.ceil(r.x1 * s), 0, W),
        );
    }
    // How far each pixel is from the edge of its own country, two passes.
    const deep = new Uint8Array(W * H);
    const same = (i: number, j: number) =>
      id[j] === id[i] && free[j] ? deep[j] : 0;
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (id[i] && free[i])
          deep[i] = Math.min(254, same(i, i - 1), same(i, i - W)) + 1;
      }
    const c = middleOf(t);
    const best = new Map<number, { v: number; x: number; y: number }>();
    const roomy = 13 * (s / 0.25);
    for (let y = H - 2; y > 0; y--)
      for (let x = W - 2; x > 0; x--) {
        const i = y * W + x;
        const v = id[i];
        if (!v || !free[i]) continue;
        deep[i] = Math.min(deep[i], same(i, i + 1) + 1, same(i, i + W) + 1);
        const off = Math.hypot(x - c.x, y - c.y);
        // Its own name goes where it's widest, a neighbor's just far enough in
        // from the border to fit.
        const worth =
          v === 1
            ? deep[i] * 3 - off * 0.1
            : Math.min(deep[i], roomy) * 3 - off * 0.22;
        const at = best.get(v);
        if (!at || worth > at.v) best.set(v, { v: worth, x, y });
      }
    const back = (at: { x: number; y: number }): [number, number] => [
      (at.x + 0.5 - t.bx) / t.ax,
      (at.y + 0.5 - t.by) / t.ay,
    ];
    ownSpot = best.has(1) ? back(best.get(1)!) : null;
    if (ownEl) {
      const { w, e, s: south, n: north } = shape.box;
      const wide = ((e - w) * t.ax) / s;
      const tall = ((north - south) * -t.ay) / s;
      const [lw, lh] = [ownEl.offsetWidth, ownEl.offsetHeight];
      // Smaller than its own name (Luxembourg): the name goes over the top.
      if (wide * tall < lw * lh * 3.4)
        ownSpot = [(w + e) / 2, north + ((lh / 2 + 10) * s) / -t.ay];
    }
    near.forEach((n, i) => {
      const at = best.get(i + 2);
      // Too small for a single pixel: where it is, all the same.
      const ring = shape!.near[n.c][0];
      n.spot =
        at && n.size > 7 * (s / 0.25)
          ? back(at)
          : at || n.size <= 7 * (s / 0.25)
            ? [ring[0], ring[1]]
            : null;
    });
  }

  const textFor = (
    n: Neighbor,
    i: number,
    how: "full" | "short" | "number",
  ) => {
    const k = String(i + 1);
    if (n.look === "given")
      return how === "number" ? "" : (n.name.s ?? n.name.n);
    if (n.look === "dark" || how === "number") return k;
    return how === "short" ? (n.name.s ?? n.name.n) : n.name.n;
  };

  /** Ways to shift a label that's in another's way, nearest first. */
  const SHIFTS = [0, 1, 2, 3].flatMap((r) =>
    r
      ? Array.from({ length: 8 }, (_, k) => ({
          x: Math.sin((k * Math.PI) / 4) * r,
          y: -Math.cos((k * Math.PI) / 4) * r,
        }))
      : [{ x: 0, y: 0 }],
  );

  /** Two cities side by side (Minneapolis and St. Paul) each keep a square. */
  function spread(): void {
    for (const pin of pins) pin.off = { x: 0, y: 0 };
    if (pins.length < 2) return;
    const [a, b] = pins.map((pin) => m.project(...pin.at));
    const need = pins[0].dot.offsetWidth + 7;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    // They're squares, so clear one way is clear.
    const wide = Math.abs(dx) >= Math.abs(dy);
    const short = need - Math.max(Math.abs(dx), Math.abs(dy));
    if (short <= 0) return;
    const by = ((wide ? dx : dy) < 0 ? -1 : 1) * (short / 2);
    pins[0].off = wide ? { x: -by, y: 0 } : { x: 0, y: -by };
    pins[1].off = wide ? { x: by, y: 0 } : { x: 0, y: by };
  }

  /**
   * Fit the labels: a whole name where there's room for one, or a short one,
   * or the number. One in another's way moves over within its own country, and
   * a number with nowhere to go there moves off it with a line back.
   */
  function fitTags(): void {
    const taken: Rect[] = [];
    const boxFor = (
      el: HTMLElement,
      spot: [number, number],
      by = { x: 0, y: 0 },
    ): Rect => {
      const at = m.project(...spot);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      return {
        x0: at.x + by.x - w / 2 - 4,
        y0: at.y + by.y - h / 2 - 4,
        x1: at.x + by.x + w / 2 + 4,
        y1: at.y + by.y + h / 2 + 4,
      };
    };
    const meet = (a: Rect, b: Rect) =>
      a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const clear = (b: Rect) =>
      b.x0 > -2 &&
      b.y0 > -2 &&
      b.x1 < m.width + 2 &&
      b.y1 < m.height + 2 &&
      !taken.some((o) => meet(b, o));
    const s = canvas.width / m.width;
    const over = (spot: [number, number], by: { x: number; y: number }) => {
      const at = m.project(...spot);
      const x = Math.floor((at.x + by.x) * s);
      const y = Math.floor((at.y + by.y) * s);
      return x < 0 || y < 0 || x >= canvas.width || y >= canvas.height
        ? 0
        : ids[y * canvas.width + x];
    };
    // One that's hidden has no size, and would fit anywhere.
    for (const pin of pins) pin.dot.hidden = pin.tag.hidden = false;
    if (ownEl) ownEl.hidden = false;
    for (const n of near) n.el.hidden = false;
    spread();
    // While the borders are asked for, their labels keep off the panels by where
    // they're put. The map moves in after that.
    const bordersOver = pins.length > 0 || inCities();
    if (bordersOver) taken.push(...panels().map((el) => rectOf(el, 4)));
    const dots = pins.map((pin) => boxFor(pin.dot, pin.at, pin.off));
    pins.forEach((pin, i) => {
      const others = dots.filter((_, k) => k !== i);
      const w = (pin.tag.offsetWidth + pin.dot.offsetWidth) / 2 + 5;
      const h = (pin.tag.offsetHeight + pin.dot.offsetHeight) / 2 + 5;
      const ways = [
        { x: w, y: 0 },
        { x: -w, y: 0 },
        { x: 0, y: -h },
        { x: 0, y: h },
        { x: w, y: -h },
        { x: -w, y: -h },
        { x: w, y: h },
        { x: -w, y: h },
      ];
      pin.by =
        ways.find((by) => {
          const b = boxFor(pin.tag, pin.at, plus(by, pin.off));
          return clear(b) && !others.some((o) => meet(b, o));
        }) ?? ways[0];
      pin.by = plus(pin.by, pin.off);
      taken.push(boxFor(pin.tag, pin.at, pin.by));
    });
    taken.push(...dots);
    ownBy = { x: 0, y: 0 };
    if (ownEl && ownSpot && pins.length) {
      // Its own name makes room for its cities: over a little, or under a
      // small state, or away if there's nowhere for it.
      const step = phone() ? 13 : 20;
      const from = m.project(...ownSpot);
      const { w, e, s: south } = shape!.box;
      const foot = m.project((w + e) / 2, south);
      const under = {
        x: foot.x - from.x,
        y: foot.y - from.y + ownEl.offsetHeight / 2 + 10,
      };
      ownBy =
        [...SHIFTS.map((k) => ({ x: k.x * step, y: k.y * step })), under].find(
          (by) => clear(boxFor(ownEl!, ownSpot!, by)),
        ) ?? null;
    }
    if (ownEl && ownSpot && ownBy) taken.push(boxFor(ownEl, ownSpot, ownBy));
    // The smallest countries first: a big one has room to move over.
    const order = near
      .map((n, i) => ({ n, i }))
      .sort((a, b) => a.n.size - b.n.size);
    for (const { n, i } of order) {
      n.el.dataset.look = n.look;
      n.el.style.setProperty("--tint", n.tint);
      if (!n.spot) continue;
      const step = phone() ? 13 : 20;
      const set = (how: "full" | "short" | "number"): boolean => {
        const text = textFor(n, i, how);
        n.el.textContent = text;
        n.el.classList.toggle("is-number", /^\d*$/.test(text));
        if (!text) return true;
        for (const k of SHIFTS) {
          const by = { x: k.x * step, y: k.y * step };
          const home = (!by.x && !by.y) || over(n.spot!, by) === i + 2;
          if (!home && how !== "number") continue;
          const b = boxFor(n.el, n.spot!, by);
          if (!clear(b)) continue;
          taken.push(b);
          n.nudge = { ...by, line: !home };
          return true;
        }
        return false;
      };
      if (set("full") || set("short") || set("number")) continue;
      n.nudge = { x: 0, y: 0, line: false };
      // Its number has to show while the borders are being named. After that a
      // city's name matters more, and the card has the neighbors' colors.
      if (bordersOver) n.el.textContent = "";
    }
    placeTags();
  }
  function settleTags(): void {
    if (!shape || view.open < 1) return;
    findSpots();
    fitTags();
    m.redraw();
  }
  function placeTags(): void {
    const on = view.open >= 1;
    const place = (
      el: HTMLElement,
      spot: [number, number] | null,
      by = { x: 0, y: 0 },
    ) => {
      el.hidden = !on || !spot || !el.childNodes.length;
      if (el.hidden || !spot) return;
      const at = m.project(...spot);
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      move(el, at.x + by.x - w / 2, at.y + by.y - h / 2);
    };
    for (const n of near) place(n.el, n.spot, n.nudge);
    for (const pin of pins) {
      place(pin.dot, pin.at, pin.off);
      place(pin.tag, pin.at, pin.by);
    }
    if (!ownEl) return;
    if (on) place(ownEl, ownBy && ownSpot, ownBy ?? undefined);
    else if (stage) {
      // It goes with the outline as that settles into the map.
      const from = middleOf(stage);
      const to = ownSpot ? m.project(...ownSpot) : from;
      move(
        ownEl,
        from.x + (to.x - from.x) * view.slide - ownEl.offsetWidth / 2,
        from.y + (to.y - from.y) * view.slide - ownEl.offsetHeight / 2,
      );
    }
  }

  /* ------------------------------------------------------------ the hand */

  function sizeUp(): void {
    root.classList.toggle("gn-phone", phone());
    const [W, H] = [root.clientWidth, root.clientHeight];
    const z = W >= 980 ? clamp(Math.min(W / 1440, H / 900), 1, 1.6) : 1;
    root.style.setProperty("--gn-z", z.toFixed(3));
    root.style.setProperty("--foot-h", `${foot.offsetHeight}px`);
    root.style.setProperty(
      "--how-top",
      `${title.offsetTop + title.offsetHeight + 10}px`,
    );
  }

  /** Whether there's another More country to deal today. */
  const moreLeft = () =>
    pickMore(moreOrder(data, day, game), more, Infinity) !== null;
  const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;

  /** The line over the hand: what to do, or how the last guess went. */
  function asking(): string {
    switch (st.stage) {
      case "name":
        return `What ${noun} is this?`;
      case "capital":
        return `What's the capital of ${answer.n}?`;
      case "biggest":
        return `What's the biggest city in ${answer.n}?`;
      default:
        return `Name ${round.n.length === 1 ? `the ${noun}` : `the ${round.n.length} ${nouns}`} ${answer.n} touches`;
    }
  }
  /** Guesses, or misses, left in what's being asked, and how many it started with. */
  function chances(): [left: number, most: number] {
    if (st.cities && inCities())
      return [
        CITY_TRIES - st.cities[st.stage as CityKey].wrong.length,
        CITY_TRIES,
      ];
    return st.known
      ? [MISSES - st.misses.length, MISSES]
      : [TRIES - st.wrong.length, TRIES];
  }
  function tell(text?: string): void {
    say.textContent = text ?? asking();
    const [left, most] = chances();
    lives.innerHTML = Array.from(
      { length: most },
      (_, i) => `<i${i < left ? "" : ' class="is-gone"'}></i>`,
    ).join("");
    lives.setAttribute(
      "aria-label",
      st.stage === "borders"
        ? `${plural(left, "miss", "misses")} left`
        : `${plural(left, "guess", "guesses")} left`,
    );
  }

  function dealGuesses(): void {
    slots.className = "gn-slots is-guesses";
    slots.setAttribute("aria-label", "Your guesses");
    slots.innerHTML = "";
    for (let i = 0; i < TRIES; i++) {
      const li = document.createElement("li");
      li.innerHTML = `<span class="gn-n">${i + 1}</span>`;
      slots.append(li);
    }
    st.wrong.forEach((c, i) => fillGuess(i, c, false));
  }
  function fillGuess(i: number, c: string, animate: boolean): HTMLElement {
    const off = offBy(round, nameOf(c), answer, game.offMiles);
    const li = slots.children[i] as HTMLElement;
    li.className = "is-in";
    li.dataset.tier = String(off.tier);
    li.innerHTML = `<b>${esc(nameOf(c).s ?? nameOf(c).n)}</b><span class="gn-off">${count(off.mi)} mi ${arrow(off.way)}${off.touches ? "<em>touches</em>" : ""}</span><span class="dl-sr">${WAYS[off.way]} of it${off.touches ? ", and it touches the answer" : ""}</span>`;
    if (animate && !reduced())
      li.animate(
        [
          { transform: "scaleY(0.1)" },
          { transform: "scaleY(1.08)", offset: 0.7 },
          { transform: "none" },
        ],
        { duration: 200, easing: "steps(5, end)" },
      );
    return li;
  }

  function dealBorders(animate: boolean): void {
    const n = round.n.length;
    slots.className = `gn-slots is-borders${n > 10 ? " is-many" : ""}`;
    slots.style.setProperty("--cols", String(n > 6 ? Math.ceil(n / 2) : n));
    slots.setAttribute("aria-label", `${cap(nouns)} ${answer.n} touches`);
    slots.innerHTML = "";
    near.forEach((n, i) => {
      if (n.look === "given") return;
      const li = document.createElement("li");
      n.row = li;
      li.style.setProperty("--tint", n.tint);
      slots.append(li);
      fillBorder(n, i);
      if (animate && !reduced())
        li.animate(
          [
            { transform: "translateY(14px)", opacity: 0 },
            { transform: "translateY(-2px)", opacity: 1, offset: 0.7 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 180,
            delay: i * 40,
            easing: "steps(5, end)",
            fill: "backwards",
          },
        );
    });
  }
  function fillBorder(n: Neighbor, i: number): void {
    if (!n.row) return;
    n.row.className = `is-${n.look}`;
    n.row.innerHTML = `<span class="gn-n">${i + 1}</span><b>${n.look === "dark" ? "" : esc(n.name.s ?? n.name.n)}</b>${n.look === "dark" ? '<span class="dl-sr">not named yet</span>' : ""}`;
  }

  /** The two cities to name, in place of the borders. */
  function dealCities(animate: boolean): void {
    slots.className = "gn-slots is-cities";
    slots.setAttribute("aria-label", `Cities in ${answer.n}`);
    slots.innerHTML = "";
    CITY_KEYS.forEach((key, i) => {
      const li = document.createElement("li");
      slots.append(li);
      fillCity(key);
      if (animate && !reduced())
        li.animate(
          [
            { transform: "translateY(14px)", opacity: 0 },
            { transform: "translateY(-2px)", opacity: 1, offset: 0.7 },
            { transform: "none", opacity: 1 },
          ],
          {
            duration: 180,
            delay: i * 60,
            easing: "steps(5, end)",
            fill: "backwards",
          },
        );
    });
  }
  function fillCity(key: CityKey): HTMLElement {
    const li = slots.children[CITY_KEYS.indexOf(key)] as HTMLElement;
    const { over, right } = st.cities![key];
    li.className = over
      ? right
        ? "is-found"
        : "is-missed"
      : st.stage === key
        ? "is-asked"
        : "";
    li.innerHTML = `<span class="gn-n">${cityArt(key)}</span><small>${CITY_LABEL[key]}</small><b>${over ? esc(round.cities![key].n) : ""}</b>${over ? "" : '<span class="dl-sr">not named yet</span>'}`;
    return li;
  }

  /** The price pops off the thing it was paid for. */
  function pop(host: HTMLElement, text: string): void {
    if (reduced()) return;
    const el = document.createElement("span");
    el.className = "gn-pop dl-px25";
    el.setAttribute("aria-hidden", "true");
    el.textContent = text;
    host.append(el);
    const a = el.animate(
      [
        { transform: "translateY(6px) scale(1.4)", opacity: 1 },
        { transform: "translateY(0) scale(1)", opacity: 1, offset: 0.2 },
        { transform: "translateY(-12px)", opacity: 1, offset: 0.65 },
        { transform: "translateY(-24px)", opacity: 0 },
      ],
      { duration: 760, easing: "steps(10, end)", fill: "forwards" },
    );
    a.onfinish = a.oncancel = () => el.remove();
  }
  let worthRun = 0;
  function setWorth(to: number, animate: boolean): void {
    const run = ++worthRun;
    const from = Number(worth.textContent?.replace(/,/g, "")) || 0;
    if (!animate || reduced()) {
      worth.textContent = count(to);
      return;
    }
    void tween(
      320,
      (k) => {
        if (run === worthRun)
          worth.textContent = count(
            Math.round((from + (to - from) * k) / 10) * 10,
          );
      },
      (k) => Math.round(k * 6) / 6,
    );
  }

  /* ------------------------------------------------------------ typing */

  let offers: { n: string; via?: string }[] = [];
  let at = -1;
  const used = (): Set<string> =>
    st.known
      ? new Set([
          round.c,
          ...st.found,
          ...st.misses,
          ...(round.given ?? []),
          // A wrong guess at the country that doesn't touch it can still be
          // tried again here, which would only waste a miss.
          ...st.wrong,
        ])
      : new Set(p.tries);

  function shut(): void {
    offers = [];
    at = -1;
    listEl.hidden = true;
    listEl.innerHTML = "";
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
  }
  function point(i: number): void {
    at = i;
    [...listEl.children].forEach((el, k) =>
      el.setAttribute("aria-selected", String(k === i)),
    );
    if (i >= 0) {
      input.setAttribute("aria-activedescendant", `gn-opt-${i}`);
      listEl.children[i].scrollIntoView({ block: "nearest" });
    } else input.removeAttribute("aria-activedescendant");
  }
  function offer(): void {
    const text = input.value;
    const most = phone() ? 4 : 6;
    const cities = inCities();
    offers = !cities
      ? suggest(text, data.names, used(), most).map(({ name, via }) => ({
          n: name.n,
          via,
        }))
      : book
        ? offerCities(text, book, round.cities!.capital.n, most, tried()).map(
            (c) => ({
              n: c.in ? idOf(c) : c.n,
              via: undefined,
            }),
          )
        : [];
    goBtn.disabled = !text.trim() || busy;
    if (!offers.length) {
      shut();
      if (cities) return tell();
      const known = named(text, data.names);
      if (text.trim().length >= 3 && !busy)
        tell(
          known ? `You've had ${known.n} already` : `No ${noun} by that name`,
        );
      return;
    }
    tell();
    listEl.innerHTML = offers
      .map(
        ({ n, via }, i) =>
          `<li role="option" id="gn-opt-${i}" aria-selected="false" data-i="${i}">${esc(n)}${via ? `<small>${esc(via)}</small>` : ""}</li>`,
      )
      .join("");
    listEl.hidden = false;
    input.setAttribute("aria-expanded", "true");
    point(0);
  }
  input.addEventListener("input", offer);
  input.addEventListener("focus", () => {
    if (input.value) offer();
  });
  input.addEventListener("blur", () => window.setTimeout(shut, 120));
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!offers.length) return;
      e.preventDefault();
      const by = e.key === "ArrowDown" ? 1 : -1;
      point((at + by + offers.length) % offers.length);
    } else if (e.key === "Escape" && offers.length) {
      e.preventDefault();
      e.stopPropagation();
      shut();
    } else if (e.key === "Tab" && at >= 0 && offers.length) {
      input.value = offers[at].n;
      shut();
    }
  });
  // Down on a name picks it before the field loses the keyboard.
  listEl.addEventListener("pointerdown", (e) => e.preventDefault());
  listEl.addEventListener("click", (e) => {
    const li = (e.target as Element).closest<HTMLElement>("li");
    if (!li) return;
    take(offers[Number(li.dataset.i)].n);
  });
  /** Put a name in the field, ready to guess. */
  function take(name: string): void {
    input.value = name;
    shut();
    goBtn.disabled = busy;
    pickSound(0);
    if (!touch.matches) goBtn.focus({ preventScroll: true });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy || st.done) return;
    const typed = input.value;
    if (inCities()) return void guessCity(typed);
    // The whole name goes straight in. Part of one becomes the name that's
    // pointed at, so a guess is never a surprise.
    const whole = named(typed, data.names);
    if (whole && !used().has(whole.c)) return guess(whole.c);
    if (whole) return tell(`You've had ${whole.n} already`);
    if (offers.length) return take(offers[Math.max(0, at)].n);
    tell(typed.trim() ? `No ${noun} by that name` : undefined);
    shakeBox();
  });
  function shakeBox(): void {
    if (reduced()) return;
    input.parentElement!.animate(
      [0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 240, easing: "steps(6, end)" },
    );
  }

  /* ------------------------------------------------------------ guessing */

  function save(): void {
    if (mode === "daily") {
      writeStore(STORE, { day, ...p });
      return;
    }
    if (!more.current) return;
    more.current = { i: more.current.i, ...p };
    writeStore(MORE_STORE, more);
  }

  function guess(c: string): void {
    input.value = "";
    shut();
    goBtn.disabled = true;
    if (!st.known) void tryCountry(c);
    else pickBorder(c);
    // Back to typing with a mouse; on a phone the picture gets the screen.
    if (!st.done && !touch.matches) input.focus({ preventScroll: true });
  }

  async function tryCountry(c: string): Promise<void> {
    p = { ...p, tries: [...p.tries, c] };
    st = stateOf(round, p);
    save();
    if (c === round.c) {
      lockSound();
      return reveal();
    }
    const off = offBy(round, nameOf(c), answer, game.offMiles);
    const li = fillGuess(st.wrong.length - 1, c, true);
    wrongSound();
    pop(li, `\u2212${TRY_COST}`);
    setWorth(st.upTo, true);
    addMarker(c, true);
    if (st.known) {
      tell(`${nameOf(c).n} isn't it, and that's all six`);
      announce.textContent = say.textContent;
      busy = true;
      const g = gen;
      await wait(1100);
      if (g === gen) void reveal();
      return;
    }
    const where = `${count(off.mi)} miles ${WAYS[off.way]}`;
    tell(
      off.touches
        ? `${nameOf(c).n} touches it`
        : st.wrong.length === 3
          ? "Here's what the ground looks like"
          : `It's ${where} of ${nameOf(c).s ?? nameOf(c).n}`,
    );
    announce.textContent = `Not ${nameOf(c).n}. It's ${where} of there${off.touches ? ", and the two touch" : ""}. ${plural(TRIES - st.wrong.length, "guess", "guesses")} left.`;
    if (st.wrong.length === 3) showGround(true);
  }

  /** After three misses the ground comes up inside the outline. */
  function showGround(animate: boolean): void {
    const g = gen;
    void tween(
      animate ? 700 : 0,
      (k) => {
        if (g !== gen) return;
        view.land = k;
        m.redraw();
      },
      (k) => k,
    );
  }

  /** Give a neighbor a new look, its colour running out from its label. */
  function turn(n: Neighbor, look: Look, animate: boolean): void {
    n.look = look;
    n.at = animate ? now() : -1e9;
    fillBorder(n, near.indexOf(n));
    m.redraw();
  }
  function bump(el: HTMLElement | null): void {
    if (!el || reduced()) return;
    el.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.12)", offset: 0.4 },
        { transform: "scale(1)" },
      ],
      { duration: 220, easing: "steps(6, end)" },
    );
  }

  function pickBorder(c: string): void {
    const what = pickOf(round, c);
    const name = nameOf(c);
    if (what === "itself" || what === "given") {
      tell(`${name.n} is on the map already`);
      return;
    }
    p = { ...p, picks: [...p.picks, c] };
    st = stateOf(round, p);
    save();
    if (what === "also") {
      tell(round.also![c]);
      announce.textContent = `${round.also![c]} That one costs nothing.`;
      pickSound(0);
      return;
    }
    if (what === "right") {
      const n = near.find((x) => x.c === c)!;
      turn(n, "found", true);
      pickSound(st.found.size - 1);
      bump(n.row);
      fitTags();
      const left = round.n.length - st.found.size;
      tell(
        left
          ? `${name.n}, yes. ${left} to go`
          : `${name.n}, and that's all of them`,
      );
      announce.textContent = `${name.n} touches ${answer.n}. ${left} to go.`;
    } else {
      wrongSound();
      pop(lives, `\u2212${MISS_COST}`);
      setWorth(st.upTo, true);
      tell(`${name.n} doesn't touch ${answer.n}`);
      announce.textContent = `${say.textContent}. ${plural(MISSES - st.misses.length, "miss", "misses")} left.`;
      shakeHand();
    }
    if (st.stage !== "borders") void leaveBorders();
  }
  function shakeHand(): void {
    if (reduced()) return;
    foot.querySelector(".gn-hand")!.animate(
      [0, -8, 8, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 260, easing: "steps(6, end)" },
    );
  }

  /* ------------------------------------------------------------ the cities */

  /** Names already tried at the city being asked for. */
  const tried = (): Set<string> =>
    new Set(inCities() ? st.cities![st.stage as CityKey].wrong : []);

  /** Fetch a state's cities ahead of the question, and again if that failed. */
  function openCities(): Promise<void> {
    const g = gen;
    if (!citiesOf || !round.cities) return Promise.resolve();
    return citiesOf(round.id).then(
      ([here, far]) => {
        if (g === gen) book = openBook(round.c, here, far, data.names);
      },
      () => undefined,
    );
  }

  /** The borders are over: on to a state's cities, or the answer. */
  async function leaveBorders(): Promise<void> {
    if (!st.cities || st.done) return finish(true);
    const g = gen;
    busy = true;
    showBtn.disabled = goBtn.disabled = true;
    if (touch.matches) input.blur();
    await showMissed(true);
    if (g !== gen) return;
    await booked;
    if (g !== gen) return;
    if (!book) await (booked = openCities());
    if (g !== gen) return;
    dealCities(true);
    tell();
    await nextFrame();
    sizeUp();
    await nextFrame();
    if (g !== gen) return;
    await frameState(!reduced());
    if (g !== gen) return;
    settleTags();
    askNext();
  }
  /** Open the box again for the city that's asked for now. */
  function askNext(): void {
    busy = false;
    for (const key of CITY_KEYS) fillCity(key);
    tell();
    syncEntry();
    announce.textContent = asking();
    if (!touch.matches) input.focus({ preventScroll: true });
  }

  function guessCity(typed: string): void {
    const key = st.stage as CityKey;
    const text = typed.trim();
    if (!text) return shakeBox();
    if (!book) {
      tell("The list of cities didn't load. Reload the page to try again.");
      return;
    }
    const c = findCity(text, book);
    if (!c) {
      // Part of a name becomes the one that's pointed at, as with the states.
      if (offers.length) return take(offers[Math.max(0, at)].n);
      tell(`No city called ${text.slice(0, 26)} in ${answer.n}`);
      announce.textContent = say.textContent;
      return shakeBox();
    }
    const id = idOf(c);
    if (tried().has(id)) return tell(`You've had ${c.n} already`);
    const what = judge(c, key, round, answer.n, (s) => nameOf(s).n);
    input.value = "";
    shut();
    goBtn.disabled = true;
    if (what.how === "free") {
      pickSound(0);
      tell(what.say);
      announce.textContent = `${what.say}. That one costs nothing.`;
    } else {
      const had = p.cities?.[key] ?? { tries: [], shown: false };
      p = {
        ...p,
        cities: { ...p.cities, [key]: { ...had, tries: [...had.tries, id] } },
      };
      st = stateOf(round, p);
      save();
      if (what.how === "right") {
        lockSound();
        return void landCity(key);
      }
      wrongSound();
      pop(lives, `\u2212${MISS_COST}`);
      setWorth(st.upTo, true);
      shakeHand();
      const { over } = st.cities![key];
      // The next question's guesses aren't up yet: this one's are all gone.
      tell(over ? `${what.say}, and that's all three` : what.say);
      if (over) lives.innerHTML = '<i class="is-gone"></i>'.repeat(CITY_TRIES);
      announce.textContent = `${say.textContent}. ${over ? "" : `${plural(chances()[0], "guess", "guesses")} left.`}`;
      if (over) return void landCity(key, 1200);
    }
    if (!touch.matches) input.focus({ preventScroll: true });
  }

  /** Put a city on the map. The capital and the biggest can be the same one. */
  function addPin(key: CityKey): { pin: Pin; again: boolean } {
    const { n, at } = round.cities![key];
    const { right } = st.cities![key];
    const had = pins.find((x) => x.tag.textContent === n);
    if (had) {
      if (right) had.dot.classList.remove("is-missed");
      return { pin: had, again: true };
    }
    const dot = document.createElement("span");
    dot.className = `gn-dot${right ? "" : " is-missed"}`;
    dot.innerHTML = cityArt(key);
    const tag = document.createElement("span");
    tag.className = "gn-tag gn-town dl-px15";
    tag.textContent = n;
    labels.append(dot, tag);
    const pin: Pin = { at, dot, tag, by: { x: 0, y: 0 }, off: { x: 0, y: 0 } };
    pins.push(pin);
    return { pin, again: false };
  }

  /** The answer to one of the two: its pin drops, then the next question. */
  async function landCity(key: CityKey, after = 0): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    const city = round.cities![key];
    const { right, wrong } = st.cities![key];
    busy = true;
    showBtn.disabled = goBtn.disabled = true;
    if (after) await wait(after);
    if (!live()) return;
    const { pin, again } = addPin(key);
    const same = again ? " again" : "";
    const size = city.p ? `, with ${count(city.p)} people` : "";
    tell(
      right
        ? `${city.n}${same}${size || ", yes"}`
        : `It's ${city.n}${same}${size}`,
    );
    announce.textContent = say.textContent;
    setWorth(st.upTo, true);
    fitTags();
    placeTags();
    bump(fillCity(key));
    const tier = right ? (wrong.length ? 3 : 4) : 0;
    if (!reduced()) {
      const down = pin.dot.style.transform;
      pin.dot.animate(
        [
          { transform: `${down} translateY(-46px)`, opacity: 0 },
          { transform: `${down} translateY(-30px)`, opacity: 1, offset: 0.25 },
          { transform: down, opacity: 1, offset: 0.7 },
          { transform: `${down} scale(1.25, 0.75)`, opacity: 1, offset: 0.82 },
          { transform: down, opacity: 1 },
        ],
        { duration: 300, easing: "steps(9, end)", fill: "backwards" },
      );
      if (!again) {
        const to = pin.tag.style.transform;
        pin.tag.animate(
          [
            { transform: `${to} scale(1.6)`, opacity: 0 },
            { transform: `${to} scale(0.92)`, opacity: 1, offset: 0.6 },
            { transform: to, opacity: 1 },
          ],
          {
            duration: 200,
            delay: 230,
            easing: "steps(5, end)",
            fill: "backwards",
          },
        );
      }
      await wait(210);
      if (!live()) return;
      hit = { at: now(), tier, spot: city.at };
    }
    hitSound(tier);
    m.redraw();
    await wait(st.done ? 1250 : 1050);
    if (!live()) return;
    if (st.done) return finish(true);
    askNext();
  }

  showBtn.addEventListener("click", () => {
    if (busy || st.done) return;
    buySound();
    if (!st.known) {
      p = { ...p, shown: true };
      st = stateOf(round, p);
      save();
      void reveal();
    } else if (inCities()) {
      const key = st.stage as CityKey;
      const tries = p.cities?.[key]?.tries ?? [];
      p = { ...p, cities: { ...p.cities, [key]: { tries, shown: true } } };
      st = stateOf(round, p);
      save();
      input.value = "";
      shut();
      void landCity(key);
    } else {
      p = { ...p, ended: true };
      st = stateOf(round, p);
      save();
      void leaveBorders();
    }
  });

  /* ------------------------------------------------------------ the world */

  function makeNear(): void {
    for (const n of near) n.el.remove();
    const asked = round.n.map((x) => x.c);
    near = [...asked, ...(round.given ?? [])].map((c, i) => {
      const el = document.createElement("span");
      el.className = "gn-tag dl-px15";
      el.hidden = true;
      labels.append(el);
      const tint = tintAt(i, asked.length);
      const given = i >= asked.length;
      return {
        c,
        name: nameOf(c),
        tint,
        rgb: hexRgb(tint),
        look: given ? "given" : st.found.has(c) ? "found" : "dark",
        at: -1e9,
        spot: null,
        nudge: { x: 0, y: 0, line: false },
        size: 0,
        el,
        row: null,
      };
    });
    idsKey = "";
  }
  function nameTag(): void {
    ownEl?.remove();
    ownEl = document.createElement("span");
    ownEl.className = `gn-own dl-px25${st.named ? "" : " is-missed"}`;
    ownEl.textContent = answer.n;
    labels.append(ownEl);
    placeTags();
  }
  function clearMarkers(): void {
    for (const k of markers) k.el.remove();
    markers = [];
  }

  /** The country's name goes up, the sea opens and its neighbors come out. */
  async function reveal(): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    showBtn.disabled = goBtn.disabled = true;
    if (touch.matches) input.blur();
    setWorth(st.upTo, true);
    const first = st.named && !st.wrong.length;
    announce.textContent = st.named
      ? `Yes, it's ${answer.n}.`
      : `It was ${answer.n}.`;
    tell(st.named ? `It's ${answer.n}` : `It was ${answer.n}`);
    if (!reduced() && st.named) await wait(150);
    if (!live()) return;
    hit = reduced()
      ? null
      : { at: now(), tier: st.named ? (first ? 4 : 3) : 0 };
    hitSound(st.named ? (first ? 4 : 3) : 0);
    clearMarkers();
    nameTag();
    m.redraw();
    if (ownEl && !reduced()) {
      const to = ownEl.style.transform;
      ownEl.animate(
        [
          { transform: `${to} scale(1.9)`, opacity: 0 },
          { transform: `${to} scale(0.92)`, opacity: 1, offset: 0.5 },
          { transform: to, opacity: 1 },
        ],
        { duration: 260, easing: "steps(6, end)", fill: "backwards" },
      );
      stampSound();
    }
    // What the map needs is worked out in this beat, a piece to a frame, so a
    // slow phone doesn't hold the ripples up.
    await wait(first ? 640 : 360);
    for (const piece of [
      makeNear,
      () => dealBorders(true),
      sizeUp,
      findSpots,
      () => noiseFor(canvas.width, canvas.height),
    ]) {
      if (!live()) return;
      piece();
      await nextFrame();
    }
    await wait(first ? 120 : 260);
    if (!live()) return;
    await tween(
      OPEN_MS,
      (k) => {
        if (!live()) return;
        view.open = Math.min(0.999, k * 1.02);
        view.slide = easeInOut(k);
        m.redraw();
      },
      (k) => k,
    );
    if (!live()) return;
    view.open = view.slide = 1;
    tell();
    const pull = frameWorld(playRoom(), !reduced());
    const dusk = tween(
      PULL_MS,
      (k) => {
        if (!live()) return;
        view.dusk = k;
        m.redraw();
      },
      (k) => Math.round(k * 5) / 5,
    );
    await Promise.all([pull, dusk]);
    if (!live()) return;
    settleTags();
    root.classList.add("gn-open");
    popTags();
    if (st.stage !== "borders") return void leaveBorders();
    busy = false;
    syncEntry();
    const have = [...st.found].map((c) => nameOf(c).n);
    if (have.length)
      tell(
        `You've already found ${have.join(" and ")}. ${round.n.length - have.length} to go`,
      );
    announce.textContent = `Now name ${plural(round.n.length, noun, nouns)} it touches.`;
    if (!touch.matches) input.focus({ preventScroll: true });
  }
  /** The numbers land on their countries one after another. */
  function popTags(): void {
    if (reduced()) return;
    near.forEach((n, i) => {
      if (n.el.hidden) return;
      const to = n.el.style.transform;
      n.el.animate(
        [
          { transform: `${to} scale(1.7)`, opacity: 0 },
          { transform: `${to} scale(0.9)`, opacity: 1, offset: 0.6 },
          { transform: to, opacity: 1 },
        ],
        {
          duration: 200,
          delay: i * 45,
          easing: "steps(5, end)",
          fill: "backwards",
        },
      );
    });
  }

  function syncEntry(): void {
    showBtn.disabled = busy;
    const borders = st.stage === "borders";
    showBtn.textContent = borders ? "Show the rest" : "Show me";
    input.placeholder = borders
      ? "Name a neighbor"
      : st.stage === "capital"
        ? "Name the capital"
        : st.stage === "biggest"
          ? "Name the city"
          : `Name the ${noun}`;
    input.setAttribute(
      "aria-label",
      borders
        ? `A ${noun} ${answer.n} touches`
        : inCities()
          ? asking()
          : `The ${noun}'s name`,
    );
    goBtn.disabled = busy || !input.value.trim();
  }

  /* ------------------------------------------------------------ the answer */

  /** Beside a neighbor on the card: how long the border is, where that's known. */
  const noteOf = (i: number): string => {
    const { km } = round.n[i];
    return km === undefined ? "" : miles(km);
  };
  function fillCard(): void {
    q("[data-gn-kicker]").textContent =
      mode === "daily"
        ? `${game.name} ${today.list} \u00b7 ${shortDate()}`
        : `More ${nouns} \u00b7 number ${moreN()} today`;
    q("[data-gn-card-name]").textContent = answer.n;
    q("[data-gn-card-touch]").textContent =
      `Touches ${plural(round.n.length, noun, nouns)}`;
    const fact = q("[data-gn-fact]");
    fact.hidden = !round.fact;
    fact.textContent = round.fact ? `${round.fact} ` : "";
    if (round.read) {
      const link = document.createElement("a");
      link.href = `https://en.wikipedia.org/wiki/${encodeURIComponent(round.read.replaceAll(" ", "_"))}`;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Read about it";
      fact.append(link);
    }
    const rows = q("[data-gn-rows]");
    rows.className = `gn-rows${round.n.length > 9 ? " is-many" : ""}${round.cities ? " is-short" : ""}`;
    rows.innerHTML = near
      .filter((n) => n.look !== "given")
      .map((n, i) => {
        const had = st.found.has(n.c);
        return `<li class="${had ? "is-found" : "is-missed"}" style="--tint:${n.tint}"><span class="gn-n">${i + 1}</span><b>${esc(phone() ? (n.name.s ?? n.name.n) : n.name.n)}</b><span class="gn-long">${esc(noteOf(i))}</span>${had ? "" : '<span class="dl-sr">missed</span>'}</li>`;
      })
      .join("");
    const given = q("[data-gn-given]");
    given.hidden = !round.given;
    given.textContent = round.given
      ? `${round.given.map((c) => nameOf(c).n).join(" and ")} was filled in for you.`
      : "";
    const guesses = st.named
      ? st.wrong.length
        ? `Got it in ${st.wrong.length + 1}`
        : "Got it first time"
      : "Not named";
    const borders = `${st.found.size} of ${round.n.length}${st.misses.length ? ` \u00b7 ${plural(st.misses.length, "miss", "misses")}` : ""}`;
    q("[data-gn-points]").innerHTML =
      `<dt>${guesses}</dt><dd>${count(st.country)}</dd>` +
      `<dt>Borders, ${borders}</dt><dd>${count(st.borders)}</dd>` +
      (st.cities
        ? CITY_KEYS.map((key) => {
            const { right, points } = st.cities![key];
            const { n } = round.cities![key];
            return `<dt class="${right ? "is-city" : "is-city is-missed"}">${CITY_LABEL[key]} <b>${esc(n)}</b></dt><dd>${count(right ? points : 0)}</dd>`;
          }).join("")
        : "") +
      `<dt class="is-total">Score</dt><dd class="is-total" data-gn-total>0</dd>`;
    fillKeys();
  }
  /** "4 today, 15,300 points", once there's more than one to add up. */
  function moreSoFar(): string {
    const all = Object.values(more.scores);
    const points = all.reduce((a, b) => a + b, 0);
    return all.length > 1 ? `${all.length} today, ${count(points)} points` : "";
  }
  function fillKeys(): void {
    const key = (what: string, text: string, amber = false) =>
      `<button type="button" class="dl-key dl-key-small${amber ? " dl-key-amber" : ""}" data-gn-${what}>${text}</button>`;
    const total = q("[data-gn-more-total]");
    const back = backKey("dl-key dl-key-small");
    let words = "";
    if (mode === "daily") {
      cardKeys.innerHTML =
        setKey(slug, "dl-key dl-key-small dl-key-amber") +
        key("to-more", otherName(noun, nouns)) +
        key("copy", sharesNatively() ? "Share result" : "Copy result") +
        back;
      words = setLine();
    } else if (moreLeft()) {
      words = moreSoFar();
      cardKeys.innerHTML =
        key("next", `Next ${noun}`, true) +
        key("to-daily", `Today's ${noun}`) +
        back;
    } else {
      words = `${moreSoFar()}. That's every one there is today`;
      cardKeys.innerHTML = key("to-daily", `Today's ${noun}`, true) + back;
    }
    total.innerHTML = words;
    total.hidden = !words;
  }

  function showBanner(animate: boolean): void {
    const tier = tierOf(st.score, maxOf(round));
    const el = document.createElement("div");
    el.className = "dl-banner";
    el.dataset.tier = String(tier);
    el.innerHTML = `<b class="dl-px25"></b><span class="dl-px15"></span>`;
    el.children[0].textContent = VERDICTS[tier];
    const cities = st.cities
      ? ` \u00b7 ${CITY_KEYS.filter((k) => st.cities![k].right).length} of 2 cities`
      : "";
    el.children[1].textContent = `${st.found.size} of ${plural(round.n.length, "border")}${cities}${st.named ? "" : `, and not the ${noun}`}`;
    ui.append(el);
    if (!animate || reduced()) return;
    window.setTimeout(stampSound, 120);
    el.animate(
      [
        { transform: "translateY(-110%)" },
        { transform: "translateY(16px)", offset: 0.4 },
        { transform: "translateY(-5px)", offset: 0.62 },
        { transform: "translateY(0)" },
      ],
      { duration: 300, easing: "steps(8, end)", fill: "backwards" },
    );
  }

  /** The neighbors nobody named, filled in one after another. */
  async function showMissed(animate: boolean): Promise<void> {
    const g = gen;
    const missed = near.filter((n) => n.look === "dark");
    if (!animate || reduced()) {
      for (const n of missed) turn(n, "missed", false);
      return;
    }
    await wait(st.found.size === round.n.length ? 520 : 260);
    for (const n of missed) {
      if (g !== gen) return;
      turn(n, "missed", true);
      fitTags();
      tickSound(0.2);
      await wait(Math.max(70, Math.min(190, 1100 / missed.length)));
    }
    await wait(missed.length ? 420 : 60);
  }

  /** The round's over: the ones that weren't named, the verdict, the card. */
  async function finish(animate: boolean): Promise<void> {
    const g = gen;
    const live = () => g === gen;
    busy = true;
    showBtn.disabled = goBtn.disabled = true;
    shut();
    input.blur();
    if (mode === "daily") rememberToday(slug, day, st.score);
    else if (more.current) {
      more.scores[String(more.current.i)] = st.score;
      save();
    }
    const lastOfDay = mode === "more" && !moreLeft();
    if (!st.cities) await showMissed(animate);
    if (!live()) return;

    const tier = tierOf(st.score, maxOf(round));
    const plan = planForTier(tier);
    root.classList.add("gn-done");
    setHow(false);
    fillCard();
    card.hidden = false;
    card.style.visibility = "hidden";
    await frameWorld(answerRoom(), animate, 520);
    if (!live()) return;
    // The labels are most of a frame's work on a slow phone, so they're put in
    // their places while nothing moves, before the ripples and the banner.
    if (animate) await nextFrame();
    settleTags();
    if (animate) for (let i = 0; i < 2; i++) await nextFrame();
    if (!live()) return;
    if (animate) {
      if (!reduced()) hit = { at: now(), tier };
      hitSound(tier);
      m.redraw();
    }
    showBanner(animate);
    if (animate)
      announce.textContent = `${VERDICTS[tier]}. ${answer.n} touches ${near.map((n) => n.name.n).join(", ")}. ${count(st.score)} points. ${round.fact ?? ""}`;
    await wait(animate ? 260 : 0);
    if (!live()) return;
    const total = q("[data-gn-total]");
    card.style.visibility = "";
    root.classList.add("gn-card-up");
    if (animate) q("[data-gn-card-name]").focus({ preventScroll: true });
    if (!animate || reduced()) {
      total.textContent = count(st.score);
      if (animate && lastOfDay) doneSound();
      return;
    }
    const up = stacked() && !side();
    card.animate(
      [
        { transform: up ? "translateY(110%)" : "translateX(110%)" },
        {
          transform: up ? "translateY(-8px)" : "translateX(-10px)",
          offset: 0.7,
        },
        { transform: "none" },
      ],
      { duration: 320, easing: "steps(8, end)" },
    );
    await wait(200);
    const ms = Math.min(plan.count, 500 + st.score / 4);
    await tween(
      ms,
      (k) => {
        if (!live()) return;
        const v = st.score * countEase(plan, k);
        const text = count(k >= 1 ? st.score : Math.floor(v / 10) * 10);
        if (text !== total.textContent && st.score)
          tickSound(0.6 + 0.4 * k, true);
        total.textContent = text;
      },
      (k) => {
        const steps = Math.max(6, Math.round(ms / 40));
        return Math.round(k * steps) / steps;
      },
    );
    if (live() && lastOfDay) doneSound();
  }

  async function share(btn: HTMLButtonElement): Promise<void> {
    const label = btn.textContent!;
    const text = shareText(
      game.name,
      today.list,
      playDate(),
      shareLines(round, p, byCode, game),
      `trumanbrown.com/hobbies/${slug}`,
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
  cardKeys.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!b) return;
    if (b.matches("[data-gn-copy]")) void share(b);
    else if (b.matches("[data-gn-to-more]")) {
      nextSound();
      void setMode("more", true);
    } else if (b.matches("[data-gn-to-daily]")) {
      nextSound();
      void setMode("daily", true);
    } else if (b.matches("[data-gn-next]")) {
      nextSound();
      dealMore();
    }
  });

  /* ------------------------------------------------------------ keys */

  root.querySelectorAll<HTMLButtonElement>("[data-gn-zoom]").forEach((b) => {
    b.addEventListener("click", () =>
      m.zoomBy(b.dataset.gnZoom === "in" ? 1.6 : 1 / 1.6),
    );
  });
  surface.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const pan = (
      {
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
      } as Record<string, [number, number]>
    )[e.key];
    // "0" is the whole outline again, where the map would show the world.
    if (e.key === "0" && !view.open) return void setStage();
    if (!pan) return;
    e.preventDefault();
    const by = (e.shiftKey ? 0.5 : 0.15) * m.width;
    m.panBy(pan[0] * by, pan[1] * by);
  });

  // Browsers only start sound inside a gesture.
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

  function setHow(open: boolean): void {
    howPanel.hidden = !open;
    howBtn.setAttribute("aria-expanded", String(open));
    if (open) {
      sizeUp();
      q<HTMLButtonElement>("[data-gn-how-close]").focus();
    }
  }
  howBtn.addEventListener("click", () => setHow(howPanel.hidden));
  q("[data-gn-how-close]").addEventListener("click", () => {
    setHow(false);
    howBtn.focus();
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !howPanel.hidden) {
      setHow(false);
      howBtn.focus();
    }
  });

  /* ------------------------------------------------------------ rounds */

  const moreN = () =>
    more.current
      ? Math.max(1, more.played.indexOf(more.current.i) + 1)
      : more.played.length;
  function syncMeta(): void {
    dayEl.textContent =
      mode === "daily"
        ? `${game.name} ${today.list} \u00b7 ${shortDate()}`
        : `More ${nouns} \u00b7 number ${moreN()} today`;
    const n = q("[data-gn-count]");
    n.textContent = mode === "more" ? `Number ${moreN()}` : "";
    n.hidden = mode !== "more";
  }

  /** Resolves once the hobby scene that opened the page has gone. */
  const uncovered = new Promise<void>((resolve) => {
    if (covered()) whenUncovered(resolve);
    else resolve();
  });

  /** Put a round on the board, as far along as `saved` says. */
  async function loadRound(next: Round, saved: Progress): Promise<void> {
    gen++;
    const g = gen;
    const got = unpackShape(await shapeOf(next.id));
    if (g !== gen) return;
    stopHold();
    round = next;
    answer = nameOf(round.c);
    shape = got;
    p = saved;
    st = stateOf(round, p);
    ownKey = idsKey = "";
    hit = null;
    busy = false;
    Object.assign(view, { open: 0, slide: 0, dusk: 0, land: 0 });
    clearMarkers();
    for (const n of near) n.el.remove();
    near = [];
    for (const x of pins) [x.dot, x.tag].forEach((el) => el.remove());
    pins = [];
    book = null;
    booked = openCities();
    ownEl?.remove();
    ownEl = null;
    ownSpot = null;
    ownBy = { x: 0, y: 0 };
    ui.querySelectorAll(".dl-banner").forEach((el) => el.remove());
    // The panels come back in from off the screen. Everything here is laid out
    // round where they'll be, so they go straight there, unseen, and slide in
    // once it's done: measured on their way, they hid the outline's edges.
    const back = root.classList.contains("gn-done");
    root.classList.add("gn-still");
    lift = 0;
    root.classList.remove("gn-done", "gn-card-up", "gn-open", "gn-loading");
    card.hidden = true;
    card.style.visibility = "";
    input.value = "";
    shut();
    m.measure();
    syncMeta();
    setWorth(st.upTo, false);

    if (!st.known) {
      dealGuesses();
      tell();
      syncEntry();
      sizeUp();
      if (st.wrong.length >= 3) view.land = 1;
      await setStage();
      if (g !== gen) return;
      for (const c of st.wrong) addMarker(c, false);
      root.classList.remove("gn-still");
      if (back) slideIn();
      announce.textContent = `The outline of one ${noun}. Which is it?`;
      await uncovered;
      if (g !== gen || reduced() || st.wrong.length) return;
      riseIn(g);
      return;
    }
    // Named already: straight to the map.
    makeNear();
    nameTag();
    dealBorders(false);
    if (st.cities && st.stage !== "borders") {
      await showMissed(false);
      dealCities(false);
      for (const key of CITY_KEYS) if (st.cities[key].over) addPin(key);
      if (!st.done) await booked;
      if (g !== gen) return;
    }
    tell();
    syncEntry();
    sizeUp();
    await setStage();
    Object.assign(view, { open: 1, slide: 1, dusk: 1 });
    root.classList.add("gn-open");
    if (inCities()) await frameState(false);
    else await frameWorld(playRoom(), false);
    if (g !== gen) return;
    settleTags();
    if (st.done) await finish(false);
    root.classList.remove("gn-still");
    if (back && !st.done) slideIn();
  }

  function slideIn(): void {
    if (reduced()) return;
    const from = { easing: "cubic-bezier(0.23, 1, 0.32, 1)", duration: 220 };
    title.animate([{ transform: "translateY(calc(-100% - 40px))" }, {}], from);
    foot.animate([{ transform: "translateY(calc(100% + 40px))" }, {}], from);
  }

  /** A new outline drops onto the sea. */
  function riseIn(g: number): void {
    const fall = Math.min(60, root.clientHeight * 0.08);
    pickSound(1);
    void tween(
      320,
      (k) => {
        if (g !== gen || view.open) return;
        lift = fall * (1 - k);
        m.redraw();
      },
      (k) =>
        k < 0.7
          ? (k / 0.7) ** 2
          : 1 - 0.12 * Math.sin(((k - 0.7) / 0.3) * Math.PI),
    );
  }

  /** Deal the next More country: one this browser has never started, if any. */
  function dealMore(): boolean {
    const i = pickMore(moreOrder(data, day, game), more, Infinity);
    if (i == null) return false;
    more = { ...startMore(more, i), current: null };
    more.played = [...more.played, i];
    more.current = { i, ...fresh() };
    writeStore(MORE_STORE, more);
    void load(data.rounds[i], fresh());
    return true;
  }

  let wanted: Mode = "daily";
  /** Load a round, or say so if its shapes won't come. */
  async function load(next: Round, saved: Progress): Promise<void> {
    root.classList.add("gn-loading");
    try {
      await loadRound(next, saved);
    } catch {
      tell("The outline didn't load. Reload the page to try again.");
    }
  }
  async function setMode(next: Mode, fromUser: boolean): Promise<void> {
    if (next === "more" && toToday()) return;
    wanted = next;
    modes
      .querySelectorAll<HTMLElement>('[role="radio"]')
      .forEach((o) =>
        o.setAttribute("aria-checked", String(o.dataset.value === next)),
      );
    if (fromUser)
      history.replaceState(
        history.state,
        "",
        `${location.pathname}${location.search}${next === "more" ? HASH : ""}`,
      );
    mode = next;
    if (next === "daily") {
      const saved = readDay(readStore(STORE), day, (s) =>
        readProgress(s, data.names),
      );
      await load(today.round, saved ?? fresh());
      return;
    }
    const raw = readStore(MORE_STORE);
    const state = readMore(raw, day);
    let current = readCurrent(raw, data);
    // One left half played carries over as the day's first.
    if (current && (raw as MoreSaved).day !== day) {
      if (stateOf(data.rounds[current.i], current).done) current = null;
      else state.played = [current.i];
    }
    more = { ...state, current };
    if (current) await load(data.rounds[current.i], { ...current });
    else dealMore();
  }

  initUnderlineTabs(modes);
  modes.addEventListener("utabs:change", (event) => {
    const next: Mode =
      (event as CustomEvent<string>).detail === "more" ? "more" : "daily";
    if (next === wanted) return;
    nextSound();
    void setMode(next, true);
  });
  q(".gn-trow").append(soundKey("dl-key dl-key-small"));

  /* ------------------------------------------------------------ sizes */

  /** Lay everything out again for the room there is now. */
  let relay = 0;
  function layAgain(): void {
    cancelAnimationFrame(relay);
    relay = requestAnimationFrame(() => {
      relay = 0;
      sizeUp();
      if (!shape || busy) return;
      if (!st.known) void setStage();
      else if (inCities()) void frameState(false).then(settleTags);
      else {
        void frameWorld(
          root.classList.contains("gn-card-up") ? answerRoom() : playRoom(),
          false,
        ).then(settleTags);
      }
    });
  }
  // A phone's keyboard covers the page without resizing it, so the game takes
  // whatever's left above it: the title goes and the outline moves up.
  const vv = window.visualViewport;
  function fitKeyboard(): void {
    if (!vv || !touch.matches) return;
    const typing =
      document.activeElement === input &&
      innerHeight - vv.height > 120 &&
      vv.scale < 1.05;
    root.classList.toggle("gn-typing", typing);
    root.style.height = typing ? `${Math.round(vv.height)}px` : "";
    root.style.transform = typing
      ? `translateY(${Math.round(vv.offsetTop)}px)`
      : "";
  }
  vv?.addEventListener("resize", fitKeyboard);
  vv?.addEventListener("scroll", fitKeyboard);
  input.addEventListener("blur", () => window.setTimeout(fitKeyboard, 60));
  let size = "";
  new ResizeObserver(() => {
    const next = `${root.clientWidth}x${root.clientHeight}x${foot.offsetHeight}`;
    if (next === size) return;
    size = next;
    layAgain();
  }).observe(root);

  await (document.fonts ? document.fonts.ready : Promise.resolve());
  sizeUp();
  await setMode(location.hash === HASH ? "more" : "daily", false);
  if (!touch.matches && !st.done && !covered())
    input.focus({ preventScroll: true });

  // For the checks in a browser: the round, and any country put on the board.
  (window as unknown as { __gn: unknown }).__gn = {
    round: () => round,
    state: () => ({ ...st, found: [...st.found], busy, mode }),
    cities: () => book && { ...book, states: undefined },
    stage: () => stage,
    async load(c: string) {
      const r = data.rounds.find((x) => x.c === c);
      if (!r) return false;
      mode = "more";
      more = { ...more, current: null };
      await loadRound(r, fresh());
      return true;
    },
  };
}
