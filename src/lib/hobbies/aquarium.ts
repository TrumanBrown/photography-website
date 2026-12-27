/**
 * The aquarium: my own tank, drawn in pixels, for visitors to stock.
 *
 * The rock, the plants and the gravel are cut from my photo of the tank and
 * the fish are painted to each species' outline (scripts/aquarium/). They're
 * brought down to the tank's pixel grid by ./aquarium-art, and ./aquarium-scape
 * says what stands where for a tank of any size.
 *
 * The canvas is the grid: one of its pixels is one block on the page, and CSS
 * scales it up. So a frame costs very little, and everything in the tank, a
 * turning fish included, sits on the same grid. What never moves is painted
 * once. Plants are painted once too, then slid a row at a time by whole
 * pixels. From back to front:
 *
 *   water, filter, gravel (one picture)
 *   long grass and stems at the back
 *   fish behind the rock
 *   the rocks (one picture), then stems and swords beside them
 *   fish in the middle
 *   clover, carpets and the big sword plant along the front
 *   fish at the glass, floating plants, bubbles, the surface
 *
 * The bioload meter is a playful approximation of stocking math, NOT advice.
 *
 * Mounted by src/components/hobbies/AquariumTank.astro, which renders the
 * species picker from SPECIES at build time; this binds to its
 * [data-aquarium-add] buttons. The loop pauses when offscreen, in a hidden tab
 * or under an opening scene, and honors prefers-reduced-motion.
 */

import { covered, whenUncovered } from '../covered';
import { rollTo, setHair } from '../motion';
import {
  FISH,
  PIECES,
  TAIL,
  WATER,
  fishAt,
  loadFish,
  loadTank,
  pieceAt,
  toCanvas,
  type Pixels,
} from './aquarium-art';
import { createJumps, type Sprite } from './aquarium-jump';
import { scape, zoomFor, type Layer, type Placed, type Scape } from './aquarium-scape';
import { SPECIES, type Shape, type Species, type Zone } from './aquarium-species';
import { stockingStatus } from './stocking';

export { SPECIES, type Shape, type Species, type Zone };

/** Hard cap so the loop stays smooth on phones. */
const MAX_FISH = 55;
/** What lives in my tank, as far as the picker goes. */
const STARTER: ReadonlyArray<readonly [string, number]> = [
  ['honey-gourami', 1],
  ['celestial-pearl-danio', 6],
  ['pygmy-cory', 6],
  ['amano-shrimp', 5],
];

/** Behind the rock, in front of it, or up at the glass. */
type Lane = 0 | 1 | 2;

/** Positions and speeds are in grid pixels. */
interface Fish {
  species: Species;
  x: number;
  y: number;
  baseY: number;
  dir: 1 | -1;
  lane: Lane;
  /** Nose to tail. */
  long: number;
  speed: number;
  /** How fast it goes when it's going somewhere. */
  cruise: number;
  /** Where it's off to, and how long until it thinks again. */
  toX: number;
  toY: number;
  think: number;
  /** 0 to 1 through a turn, or null. It changes ends halfway. */
  turn: number | null;
  phase: number;
  /** Counts tail beats. */
  beat: number;
  /** Set while it's still sinking to its depth after jumping in. */
  dive?: Dive;
}

interface Dive {
  /** Seconds in, and how long the sink takes. */
  t: number;
  dur: number;
  /** Nose angle it went in at; it levels out as it slows. */
  tilt: number;
}

/**
 * A pixel net coming down for one fish: in from above the surface, a quick
 * scoop round the fish, then up and out with it. The fish has already left
 * the stock list; it's only drawn here until the net has it out of sight.
 */
interface Net {
  fish: Fish;
  t: number;
  /** Where the fish was when the net was sent. */
  x: number;
  y: number;
  /** Handle leans the way the net comes in from. */
  side: 1 | -1;
}

/** Seconds: the net coming down, the scoop, and the lift out. */
const NET_IN = 0.38;
const NET_SCOOP = 0.16;
const NET_OUT = 0.42;

/**
 * Where a net is `t` seconds after it's sent, and whether it has the fish.
 * `x`/`y` is the middle of the net's rim; it comes down from `top` (above the
 * tank) to `y`, scoops a little sideways, then lifts back past `top`.
 */
export function netPath(
  t: number,
  fishX: number,
  fishY: number,
  top: number,
  side: 1 | -1,
): { x: number; y: number; holding: boolean; done: boolean } {
  const ease = (k: number) => k * k * (3 - 2 * k);
  if (t < NET_IN) {
    const k = ease(t / NET_IN);
    return { x: fishX - side * 10 * (1 - k), y: top + (fishY - top) * k, holding: false, done: false };
  }
  if (t < NET_IN + NET_SCOOP) {
    const k = ease((t - NET_IN) / NET_SCOOP);
    return { x: fishX + side * 8 * k, y: fishY + 4 * Math.sin(k * Math.PI), holding: k > 0.5, done: false };
  }
  const k = Math.min(1, (t - NET_IN - NET_SCOOP) / NET_OUT);
  // Lifting out speeds up, the way you'd pull a net.
  const lift = k * k;
  return {
    x: fishX + side * 8 + side * 14 * lift,
    y: fishY + (top - 20 - fishY) * lift,
    holding: true,
    done: k >= 1,
  };
}

/**
 * The tank tipping over to empty it. It leans one way, holds while everything
 * pours out, and rocks back level. `lean` is the angle in radians.
 */
export const TIP_MS = 1500;
export function tipLean(ms: number, side: 1 | -1): number {
  const ease = (k: number) => k * k * (3 - 2 * k);
  const max = (side * 16 * Math.PI) / 180;
  if (ms <= 0 || ms >= TIP_MS) return 0;
  if (ms < 320) return max * ease(ms / 320);
  if (ms < 900) return max;
  // Back level with a little overshoot, like setting a heavy tank down.
  const k = (ms - 900) / (TIP_MS - 900);
  return max * (1 - ease(k)) - max * 0.08 * Math.sin(Math.PI * k);
}

/** How a fish came in through the surface (from ./aquarium-jump). */
interface Entry {
  dir: 1 | -1;
  angle: number;
  /** Downward speed as it hit the water, px/s. */
  speed: number;
}

/** A bubble knocked off a fish on its way down; it rises and pops. */
interface Fizz {
  x: number;
  y: number;
  vy: number;
  life: number;
}

/** Rings on the surface where something went in. */
interface Ripple {
  x: number;
  t: number;
}

/** A plant standing in the tank, painted once. */
interface Grown extends Placed {
  image: HTMLCanvasElement;
  /** Top left. */
  left: number;
  top: number;
  /** How far each row goes with the current, 0 to 1. */
  reach: Float32Array;
  phase: number;
}

interface Bubble {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
}

/** A shoal's shared idea of where to be. */
interface Shoal {
  x: number;
  y: number;
  until: number;
}

/** Fish that keep together. */
const SHOALS = new Set([
  'pygmy-cory', 'bronze-cory', 'panda-cory', 'ember-tetra', 'neon-tetra', 'cardinal-tetra', 'rummynose-tetra',
  'black-neon-tetra', 'harlequin-rasbora', 'chili-rasbora', 'celestial-pearl-danio', 'zebra-danio', 'guppy',
  'endlers', 'cherry-barb', 'tiger-barb', 'hatchetfish',
]);

/** 4 x 4 ordered dither, -0.5 to 0.5. */
const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);

const TURN = 0.3;

export function initAquarium(root: HTMLElement): void {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-aquarium-canvas]');
  const addButtons = root.querySelectorAll<HTMLButtonElement>('[data-aquarium-add]');
  const gallonsInput = root.querySelector<HTMLInputElement>('[data-aquarium-gallons]');
  const gallonsLabel = root.querySelector<HTMLElement>('[data-aquarium-gallons-label]');
  const bioloadBar = root.querySelector<HTMLElement>('[data-aquarium-bioload-bar]');
  const bioloadPct = root.querySelector<HTMLElement>('[data-aquarium-bioload-pct]');
  const bioloadWord = root.querySelector<HTMLElement>('[data-aquarium-bioload-word]');
  const stockList = root.querySelector<HTMLElement>('[data-aquarium-stock]');
  const emptyNote = root.querySelector<HTMLElement>('[data-aquarium-empty]');
  const warnNote = root.querySelector<HTMLElement>('[data-aquarium-warn]');
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-aquarium-reset]');

  if (
    !canvas || !gallonsInput || !gallonsLabel || !bioloadBar || !bioloadPct ||
    !bioloadWord || !stockList || !emptyNote || !warnNote || !resetBtn
  ) {
    return;
  }
  // Small and redrawn every frame, so it's drawn on the CPU: there's nothing
  // for the GPU to compile the first time a fish turns or a net comes down.
  const cpu: CanvasRenderingContext2DSettings = { willReadFrequently: true };
  const ctx = canvas.getContext('2d', { ...cpu, alpha: false });
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** The frame. Its size is the tank's, whatever CSS makes it. */
  const tank: HTMLElement = canvas.parentElement ?? canvas;

  /** The frame in CSS px, a block in CSS px, and the grid. */
  let W = 0;
  let H = 0;
  let pix = 2;
  let G = 0;
  let D = 0;
  let gallons = Number(gallonsInput.value) || 10;
  let lastSpecies: Species | null = null;
  let onscreen = true;
  let running = false;
  let raf = 0;
  let last = 0;
  const fish: Fish[] = [];
  const shoals = new Map<string, Shoal>();
  let bubbles: Bubble[] = [];
  const fizz: Fizz[] = [];
  const ripples: Ripple[] = [];
  const nets: Net[] = [];
  /** Everything poured out when the tank was tipped, still falling, CSS px. */
  const spilled: Array<{ fish: Fish; x: number; y: number; vx: number; vy: number; spin: number; turn: number }> = [];
  let tip: { start: number; side: 1 | -1; dx: number; dy: number } | null = null;
  /** Moves with the tank but never turns (AquariumTank pins it on phones). */
  const pin: HTMLElement = root.querySelector<HTMLElement>('[data-aquarium-pin]') ?? root;
  /** Where the tank's top left is on the page now. */
  function tankAt(dx: number, dy: number): { left: number; top: number } {
    const box = pin.getBoundingClientRect();
    return { left: box.left + window.scrollX + dx, top: box.top + window.scrollY + dy };
  }

  function byId(id: string): Species {
    const s = SPECIES.find((x) => x.id === id);
    if (!s) throw new Error(`Unknown species: ${id}`);
    return s;
  }

  // ------------------------------------------------------------- the pictures
  let tankSheet: Pixels | null = null;
  let fishSheet: Pixels | null = null;
  /** The fish are in, or never coming: until then the tank shows without them. */
  let fishKnown = false;
  /** The scene on show. The old one stays up until the next is ready. */
  let plan: Scape | null = null;
  let back: HTMLCanvasElement | null = null;
  let rocks: HTMLCanvasElement | null = null;
  let grown: Record<Layer, Grown[]> = { far: [], rock: [], mid: [], front: [], top: [] };
  const pieces = new Map<string, HTMLCanvasElement>();
  const swimmers = new Map<string, HTMLCanvasElement>();
  /** The last picture of each species each way, to stand in for a moment. */
  const lately = new Map<string, HTMLCanvasElement>();
  /** Time spent painting fish in this frame, ms. */
  let painting = 0;

  /** A fish at one beat of its tail, facing `dir`. */
  function fishArt(s: Species, long: number, beat: number, dir: 1 | -1): HTMLCanvasElement {
    const key = `${s.id}:${long}:${TAIL[beat]}:${dir}`;
    let art = swimmers.get(key);
    if (art) return art;
    if (fishSheet && FISH[s.id]) {
      // A new tank size wants every fish painted again. A few a frame is
      // plenty: the rest keep the picture they had until their turn.
      const same = `${s.id}:${dir}`;
      const stand = lately.get(same);
      if (stand && painting > 3) return stand;
      const from = performance.now();
      if (swimmers.size > 900) swimmers.clear();
      art = toCanvas(fishAt(fishSheet, s.id, long, TAIL[beat]), dir < 0);
      swimmers.set(key, art);
      lately.set(same, art);
      painting += performance.now() - from;
      return art;
    }
    // The sheet isn't here, or never came: its two colours, like its swatch.
    art = document.createElement('canvas');
    art.width = long;
    art.height = Math.max(4, Math.round(long * 0.42));
    const c = art.getContext('2d', cpu);
    if (c) {
      c.fillStyle = s.color;
      c.fillRect(0, 1, art.width, art.height - 2);
      c.fillStyle = s.accent;
      c.fillRect(dir > 0 ? 0 : Math.round(long * 0.6), 1, Math.round(long * 0.4), art.height - 2);
    }
    return art;
  }

  /** For the leap over the page: one still fish, with its size in CSS px. */
  function spriteFor(s: Species, size: number): Sprite {
    const image = fishArt(s, Math.max(6, Math.round(size / pix)), 0, 1);
    return { image, width: image.width * pix, height: image.height * pix };
  }

  /** Work done a few milliseconds at a time, so nothing on the page waits. */
  let jobs: Array<() => void | Generator<void>> = [];
  let job: Generator<void> | null = null;
  let pumping = false;
  function pump(): void {
    pumping = true;
    const until = performance.now() + 4;
    while ((job || jobs.length) && performance.now() < until) {
      job ??= jobs.shift()?.() || null;
      if (job?.next().done) job = null;
    }
    if (job || jobs.length) setTimeout(pump, 0);
    else pumping = false;
  }

  /** Paint the tank for its size now, then swap it in. */
  function build(): void {
    jobs = [];
    job = null;
    const sheet = tankSheet;
    if (!sheet || !G) return;
    const size = coming;
    const [G2, D2] = size ? [size.G, size.D] : [G, D];
    const next = scape(gallons, G2, D2);
    if (pieces.size > 260) pieces.clear();
    const paint = function* (p: {
      piece: string;
      k: number;
      flip: boolean;
      dim: number;
    }): Generator<void, HTMLCanvasElement> {
      const w = Math.max(1, Math.round(PIECES[p.piece][2] * p.k));
      const key = `${p.piece}:${w}:${p.flip}:${p.dim}`;
      let art = pieces.get(key);
      if (!art) {
        const stone = p.piece.startsWith('rock') || p.piece === 'gravel';
        const wispy = /^(tuft|moss|grass|gravel|clover|filter|floaters)/.test(p.piece);
        art = toCanvas(
          yield* pieceAt(sheet, p.piece, w / PIECES[p.piece][2], { crisp: stone ? 0.6 : 0.8, line: !wispy, dim: p.dim }),
          p.flip,
        );
        pieces.set(key, art);
      }
      return art;
    };
    const made: Record<Layer, Grown[]> = { far: [], rock: [], mid: [], front: [], top: [] };
    let gravel: HTMLCanvasElement | null = null;
    let water: HTMLCanvasElement | null = null;
    let stones: HTMLCanvasElement | null = null;
    next.pieces.forEach((p, i) => {
      jobs.push(function* () {
        const image = yield* paint(p);
        const h = image.height;
        const hangs = p.layer === 'top';
        const reach = new Float32Array(h);
        for (let r = 0; r < h; r++) reach[r] = Math.pow(hangs ? r / h : 1 - r / h, 1.5);
        made[p.layer].push({
          ...p,
          image,
          left: Math.round(p.x - image.width / 2),
          top: hangs ? 1 : p.y - h + 1,
          reach,
          phase: i * 1.7,
        });
      });
    });
    jobs.push(function* () {
      gravel = yield* paint({ piece: 'gravel', k: next.gravel, flip: false, dim: 0 });
    });
    jobs.push(() => {
      water = paintWater(next, G2, D2);
    });
    jobs.push(() => {
      const c = water?.getContext('2d', cpu);
      if (!c || !gravel) return;
      for (const p of made.far) if (p.piece === 'filter') c.drawImage(p.image, p.left, p.top);
      made.far = made.far.filter((p) => p.piece !== 'filter');
      layGravel(c, gravel, next, G2, D2);
    });
    jobs.push(() => {
      stones = document.createElement('canvas');
      stones.width = G2;
      stones.height = D2;
      const c = stones.getContext('2d', cpu);
      if (c) for (const p of made.rock) c.drawImage(p.image, p.left, p.top);
    });
    jobs.push(() => {
      if (size) take(size);
      coming = null;
      plan = next;
      back = water;
      rocks = stones;
      grown = made;
      if (size) rescaleFish();
      stockBubbles();
      for (const f of fish) settle(f);
      if (!running) render(performance.now());
    });
    if (!pumping) pump();
  }

  /** Dark water, lighter up under the lamp, in dithered bands. */
  function paintWater(next: Scape, G: number, D: number): HTMLCanvasElement {
    const art = document.createElement('canvas');
    art.width = G;
    art.height = D;
    const c = art.getContext('2d', cpu);
    if (!c) return art;
    const image = c.createImageData(G, D);
    const out = new Uint32Array(image.data.buffer);
    const tones = WATER.map((t) => {
      const n = parseInt(t.slice(1), 16);
      return (255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16);
    });
    const lamp = G * 0.5;
    const wide = G * 0.34;
    for (let y = 0; y < D; y++) {
      const down = (y / next.ground) * 5.6 + 0.6;
      const near = 2.1 * Math.exp(-y / (D * 0.42));
      for (let x = 0; x < G; x++) {
        const off = (x - lamp) / wide;
        const tone = down - near * Math.exp(-off * off) + DITHER[(y & 3) * 4 + (x & 3)] * 0.9;
        out[y * G + x] = tones[Math.max(0, Math.min(tones.length - 1, Math.round(tone)))];
      }
    }
    c.putImageData(image, 0, 0);
    return art;
  }

  function layGravel(
    c: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    next: Scape,
    G: number,
    D: number,
  ): void {
    const top = Math.round(next.ground - 15 * next.gravel);
    c.fillStyle = '#0b090a';
    c.fillRect(0, top + tile.height - 2, G, D);
    for (let x = 0; x < G; x += tile.width - 2) c.drawImage(tile, x - 1, top);
  }

  // ---------------------------------------------------------------- sizing
  interface Size {
    G: number;
    D: number;
    pix: number;
  }
  /** The size it's being painted for, while the old scene still plays. */
  let coming: Size | null = null;
  function fit(): void {
    W = tank.clientWidth || 640;
    H = tank.clientHeight || Math.max(220, Math.min(460, Math.round(W * 0.52)));
    // A block is a whole number of screen pixels: about 2 CSS px on a desktop
    // and 1.3 on a phone, and more in a frame big enough to need it.
    const dpr = window.devicePixelRatio || 1;
    let block = Math.max(1, W < 600 ? Math.ceil(1.2 * dpr) : Math.floor(2 * dpr + 0.01));
    while ((W * dpr) / block > 800 || (H * dpr) / block > 330) block++;
    const each = block / dpr;
    const size = { G: Math.ceil(W / each), D: Math.ceil(H / each), pix: each };
    if (!plan) {
      take(size);
      rescaleFish();
      build();
      return;
    }
    // The tank carries on, blown up to fill its new frame, until the scene for
    // this size is painted: it used to go blank for half a second.
    coming = size;
    const by = Math.max(W / (G * pix), H / (D * pix));
    canvas!.style.transform = `translate(${(W - G * pix * by) / 2}px,${H - D * pix * by}px) scale(${by})`;
    build();
  }

  function take(size: Size): void {
    const was = { G, D };
    ({ G, D, pix } = size);
    canvas!.style.transform = '';
    canvas!.width = G;
    canvas!.height = D;
    canvas!.style.width = `${G * pix}px`;
    canvas!.style.height = `${D * pix}px`;
    ctx!.imageSmoothingEnabled = false;
    ctx!.fillStyle = WATER[4];
    ctx!.fillRect(0, 0, G, D);
    if (was.G) {
      for (const f of fish) {
        f.x *= G / was.G;
        f.toX *= G / was.G;
      }
    }
    // The old scene doesn't fit this grid.
    plan = back = rocks = null;
    grown = { far: [], rock: [], mid: [], front: [], top: [] };
  }

  const ground = (): number => plan?.ground ?? Math.round(D * 0.88);

  /** Where a species swims, top and bottom, for its middle. */
  function zoneBand(s: Species, long: number): [number, number] {
    const tall = tallOf(s, long) / 2;
    const floor = ground();
    if (s.zone === 'bottom') return [floor - tall + D * 0.008, floor - tall + (D - floor) * 0.42];
    const [lo, hi] = s.zone === 'top' ? [D * 0.1, D * 0.28] : [D * 0.24, D * 0.76];
    const top = Math.max(lo, tall + D * 0.05);
    return [top, Math.max(top + 1, Math.min(hi, floor - tall - 2))];
  }

  function tallOf(s: Species, long: number): number {
    const box = FISH[s.id];
    return box ? (long * box[3]) / box[2] : long * 0.4;
  }

  /**
   * How long a fish is drawn. True to its size beside the others, though the
   * smallest get a little help, and smaller in a bigger tank.
   */
  function longOf(s: Species): number {
    const inch = 0.034 * G + 5.3;
    return Math.max(9, Math.round((0.6 + 0.62 * s.adultInches) * inch * zoomFor(gallons) * 0.93));
  }

  function rescaleFish(): void {
    for (const f of fish) {
      f.long = longOf(f.species);
      settle(f);
    }
  }

  /** Keep a fish where its kind lives, now the tank or the fish has changed. */
  function settle(f: Fish): void {
    const [lo, hi] = zoneBand(f.species, f.long);
    const y = Math.max(lo, Math.min(hi, f.baseY));
    if (!f.dive) f.y += y - f.baseY;
    f.baseY = y;
    f.toY = Math.max(lo, Math.min(hi, f.toY));
    const edge = Math.min(G / 2, f.long * 0.5);
    f.x = Math.max(edge, Math.min(G - edge, f.x));
  }

  function stockBubbles(): void {
    if (!plan) return;
    const count = 13;
    bubbles = Array.from({ length: count }, (_, i) => ({
      x: plan!.filter.x + ((i * 7) % 9) - 4,
      y: plan!.filter.y * (1 - i / count),
      size: i % 4 === 0 ? 3 : i % 2 ? 1 : 2,
      speed: (20 + ((i * 11) % 26)) / pix,
      phase: i * 1.3,
    }));
  }

  // ----------------------------------------------------------- stock model
  function addFish(species: Species, atX?: number, atY?: number, entry?: Entry): void {
    if (fish.length >= MAX_FISH) return;
    const long = longOf(species);
    const [yLo, yHi] = zoneBand(species, long);
    const baseY = atY != null ? Math.max(yLo, Math.min(yHi, atY)) : yLo + Math.random() * (yHi - yLo);
    const edge = Math.min(G / 2, long * 0.6);
    const slow = species.shape === 'snail' ? 1.2 : species.shape === 'shrimp' ? 7 : 12 + Math.random() * 7;
    const f: Fish = {
      species,
      x: atX != null ? Math.max(edge, Math.min(G - edge, atX)) : edge + Math.random() * (G - 2 * edge),
      y: baseY,
      baseY,
      dir: Math.random() < 0.5 ? -1 : 1,
      lane: 2,
      long,
      speed: 0,
      cruise: slow * (0.45 + G / 1000) * (reduceMotion ? 0.18 : 1),
      toX: 0,
      toY: baseY,
      think: 0,
      turn: null,
      phase: Math.random() * Math.PI * 2,
      beat: Math.random() * 4,
    };
    f.toX = f.x + f.dir * long;
    if (entry) {
      // In through the surface: it sinks to its depth, as fast as it hit the
      // water at first and slowing, nose levelling out as it goes.
      f.dir = entry.dir;
      f.y = 0;
      f.speed = f.cruise;
      f.toX = f.x + f.dir * long * 2;
      f.think = 1.6 + Math.random() * 2;
      f.dive = {
        t: 0,
        dur: Math.max(0.35, Math.min(1.2, (3 * baseY * pix) / Math.max(60, entry.speed))),
        tilt: entry.angle,
      };
      ripples.push({ x: f.x, t: 0 });
    } else {
      f.lane = species.zone === 'bottom' ? (Math.random() < 0.5 ? 1 : 2) : ((Math.floor(Math.random() * 2) + 1) as Lane);
    }
    fish.push(f);
    lastSpecies = species;
    syncUI();
  }

  function removeOne(speciesId: string): void {
    for (let i = fish.length - 1; i >= 0; i--) {
      if (fish[i].species.id === speciesId) {
        const [caught] = fish.splice(i, 1);
        // The net comes for the one it took off the list.
        if (!reduceMotion && running) {
          nets.push({ fish: caught, t: 0, x: caught.x * pix, y: caught.y * pix, side: caught.x < G / 2 ? 1 : -1 });
        }
        break;
      }
    }
    syncUI();
  }

  function reset(): void {
    jumps.clear();
    nets.length = 0;
    if (!reduceMotion && running && fish.length) {
      // Tip the tank out: everything in it pours over the low side.
      const side: 1 | -1 = Math.random() < 0.5 ? -1 : 1;
      const box = tank.getBoundingClientRect();
      const at = pin.getBoundingClientRect();
      tip = { start: performance.now(), side, dx: box.left - at.left, dy: box.top - at.top };
      for (const f of fish) {
        spilled.push({
          fish: f,
          x: f.x * pix,
          y: f.y * pix,
          vx: side * (40 + Math.random() * 80),
          vy: -20 - Math.random() * 40,
          spin: (Math.random() - 0.5) * 6,
          turn: 0,
        });
      }
      tank.classList.add('is-tipping');
      tank.style.transformOrigin = side > 0 ? '100% 100%' : '0% 100%';
    }
    fish.length = 0;
    fizz.length = 0;
    ripples.length = 0;
    // The tank moves first: emptying the list in the same frame held it up.
    if (tip) setTimeout(syncUI, 60);
    else syncUI();
  }

  function counts(): Map<string, number> {
    const m = new Map<string, number>();
    for (const f of fish) m.set(f.species.id, (m.get(f.species.id) ?? 0) + 1);
    return m;
  }

  function totalBioload(): number {
    let t = 0;
    for (const f of fish) t += f.species.bioload;
    return t;
  }

  // -------------------------------------------------------------- UI sync
  function syncUI(): void {
    const { pct, label } = stockingStatus(gallons, totalBioload());
    const empty = fish.length === 0;
    rollTo(bioloadPct!, empty ? 0 : Math.round(pct * 100));
    bioloadWord!.textContent = empty ? 'Empty' : label;
    setHair(bioloadBar!, empty ? 0 : Math.min(1, pct));

    // The rows are rebuilt on every change, which would drop keyboard focus
    // from a remove button. Remember it so it can land on the same species, or
    // the row that takes its place.
    const active = document.activeElement;
    const hadFocus = active instanceof HTMLElement && stockList!.contains(active);
    const focusId = hadFocus ? active.dataset.species : undefined;
    const focusRow = hadFocus ? Array.from(stockList!.children).findIndex((li) => li.contains(active)) : -1;

    const c = counts();
    stockList!.replaceChildren();
    let tooSmall: string | null = null;
    for (const s of SPECIES) {
      const n = c.get(s.id);
      if (!n) continue;
      if (s.minGallons > gallons && !tooSmall) tooSmall = `${s.name} likes ${s.minGallons}+ gallons`;
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'aq-stock-name';
      name.textContent = s.name;
      const count = document.createElement('span');
      count.className = 'aq-stock-n';
      count.textContent = `×${n}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'aq-stock-rm';
      remove.dataset.species = s.id;
      remove.setAttribute('aria-label', `Remove one ${s.name}`);
      remove.textContent = '−';
      remove.addEventListener('click', () => removeOne(s.id));
      li.append(name, count, remove);
      stockList!.append(li);
    }
    emptyNote!.hidden = !empty;
    warnNote!.textContent = tooSmall ?? '';
    warnNote!.hidden = !tooSmall;

    if (hadFocus) {
      const removes = Array.from(stockList!.querySelectorAll<HTMLButtonElement>('.aq-stock-rm'));
      const next =
        removes.find((b) => b.dataset.species === focusId) ?? removes[Math.min(focusRow, removes.length - 1)];
      (next ?? resetBtn!).focus();
    }
  }

  // --------------------------------------------------------------- the fish
  /** What a fish would be drawn over: its middle layers can only change where nothing hides it. */
  function clear(f: Fish): boolean {
    const w = f.long * 0.6;
    const h = tallOf(f.species, f.long) * 0.6;
    for (const layer of ['rock', 'mid', 'front'] as const) {
      for (const p of grown[layer]) {
        if (
          f.x + w > p.left && f.x - w < p.left + p.image.width &&
          f.y + h > p.top && f.y - h < p.top + p.image.height
        )
          return false;
      }
    }
    return true;
  }

  function shoalOf(f: Fish, now: number): Shoal {
    let s = shoals.get(f.species.id);
    if (!s || s.until < now) {
      const [lo, hi] = zoneBand(f.species, f.long);
      s = { x: G * (0.08 + Math.random() * 0.84), y: lo + Math.random() * (hi - lo), until: now + 5000 + Math.random() * 5000 };
      shoals.set(f.species.id, s);
    }
    return s;
  }

  /** Pick somewhere to go. */
  function ponder(f: Fish, now: number): void {
    const s = f.species;
    const [lo, hi] = zoneBand(s, f.long);
    const edge = f.long * 0.55;
    const within = (x: number) => Math.max(edge, Math.min(G - edge, x));
    if (s.shape === 'snail') {
      f.toX = within(f.x + (Math.random() - 0.5) * G * 0.5);
      f.think = 12 + Math.random() * 14;
      return;
    }
    const loose = SHOALS.has(s.id) ? 0.17 : 0;
    const shoal = loose ? shoalOf(f, now) : null;
    if (shoal) {
      f.toX = within(shoal.x + (Math.random() - 0.5) * 2 * loose * G);
      f.toY = Math.max(lo, Math.min(hi, shoal.y + (Math.random() - 0.5) * D * 0.26));
    } else {
      f.toX = within(edge + Math.random() * (G - 2 * edge));
      f.toY = lo + Math.random() * (hi - lo);
    }
    f.think = 2.4 + Math.random() * 4;
    if (s.zone === 'bottom') {
      // They stop to graze, then move on a little way.
      const rest = Math.random() < 0.55;
      if (rest) f.toX = f.x;
      else f.toX = within(f.x + Math.max(-G * 0.3, Math.min(G * 0.3, f.toX - f.x)));
      f.think = rest ? 1.6 + Math.random() * 4.5 : 1.4 + Math.random() * 2.6;
    }
    if (clear(f)) {
      const n = Math.random();
      f.lane = s.zone === 'bottom' ? (n < 0.4 ? 1 : 2) : n < 0.34 ? 0 : n < 0.72 ? 1 : 2;
    }
  }

  function swim(f: Fish, dt: number, now: number): void {
    f.think -= dt;
    if (f.think <= 0) ponder(f, now);
    const away = f.toX - f.x;
    const crawls = f.species.shape === 'snail';
    const near = f.long * (f.species.zone === 'bottom' ? 0.12 : 0.5);
    if (f.turn === null && away * f.dir < -near) f.turn = 0;
    if (f.turn !== null) {
      const before = f.turn;
      f.turn += dt / (crawls ? 1.2 : TURN);
      if (before < 0.5 && f.turn >= 0.5) f.dir = f.dir === 1 ? -1 : 1;
      if (f.turn >= 1) f.turn = null;
    }
    const idle = f.species.zone === 'bottom' || crawls ? 0 : 0.28;
    const push = Math.abs(away) < near ? idle : Math.min(1.35, 0.5 + Math.abs(away) / (G * 0.35));
    const want = f.cruise * push * (f.turn === null ? 1 : 0.35);
    f.speed += (want - f.speed) * Math.min(1, dt * (f.species.zone === 'bottom' ? 6 : 2.4));
    f.x += f.dir * f.speed * dt;
    const edge = Math.min(G / 2, f.long * 0.5);
    if (f.x < edge || f.x > G - edge) {
      f.x = Math.max(edge, Math.min(G - edge, f.x));
      f.think = Math.min(f.think, 0.2);
      if (f.turn === null && (f.x <= edge ? f.dir < 0 : f.dir > 0)) {
        f.toX = G / 2;
        f.turn = 0;
      }
    }
    if (!reduceMotion) f.beat += dt * (f.species.zone === 'bottom' ? f.speed * 0.6 : 3.4 + f.speed * 0.26);
    const rise = f.toY - f.baseY;
    f.baseY += Math.sign(rise) * Math.min(Math.abs(rise), (f.species.zone === 'bottom' ? 3 : 7) * dt * (reduceMotion ? 0.3 : 1));
    if (f.species.zone === 'bottom') f.y = f.baseY + (f.species.shape === 'shrimp' && f.speed > 1 ? Math.sin(now / 130 + f.phase) * 0.6 : 0);
    else f.y = f.baseY + Math.sin(now / 760 + f.phase) * (reduceMotion ? 0.4 : 1.7);
  }

  function drawFish(c: CanvasRenderingContext2D, f: Fish): void {
    const beat = f.species.zone === 'bottom' && f.speed < 1.5 ? 0 : Math.floor(f.beat) & 3;
    // Still coming in nose-first: the same pixels, turned.
    if (f.dive) {
      const k = Math.min(1, f.dive.t / f.dive.dur);
      const turn = f.dive.tilt * Math.pow(1 - k, 2);
      if (Math.abs(turn) > 0.03) {
        drawTurned(c, fishArt(f.species, f.long, beat, f.dir), f.x, f.y, turn);
        return;
      }
    }
    const art = fishArt(f.species, f.long, beat, f.dir);
    const y = Math.round(f.y - art.height / 2);
    if (f.turn === null) {
      c.drawImage(art, Math.round(f.x - art.width / 2), y);
      return;
    }
    // Coming about: it narrows until it's nose on, then opens the other way.
    const w = Math.max(3, Math.round(art.width * Math.max(0.2, Math.abs(Math.cos(Math.PI * f.turn)))));
    c.drawImage(art, Math.round(f.x - w / 2), y, w, art.height);
  }

  function drawTurned(c: CanvasRenderingContext2D, art: HTMLCanvasElement, x: number, y: number, turn: number): void {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.rotate(turn);
    c.drawImage(art, -Math.round(art.width / 2), -Math.round(art.height / 2));
    c.restore();
  }

  // -------------------------------------------------------------- drawing
  /** A plant in the current: rows that move alike are drawn together. */
  function drawPlant(c: CanvasRenderingContext2D, p: Grown, t: number): void {
    const w = p.image.width;
    const h = p.image.height;
    if (reduceMotion || p.sway < 0.4) {
      c.drawImage(p.image, p.left, p.top);
      return;
    }
    const lean = 0.62 * Math.sin(t * 0.85 + p.phase) + 0.38 * Math.sin(t * 0.37 + p.phase * 2.3);
    let from = 0;
    let was = NaN;
    for (let r = 0; r <= h; r++) {
      const f = r < h ? p.reach[r] : 0;
      const off = r < h ? Math.round(p.sway * f * (lean + 0.45 * Math.sin(t * 1.5 + p.phase - f * 2.6))) : NaN;
      if (off === was) continue;
      if (r > from) c.drawImage(p.image, 0, from, w, r - from, p.left + was, p.top + from, w, r - from);
      from = r;
      was = off;
    }
  }

  /** Light through the surface, moving over the gravel. */
  const net = document.createElement('canvas');
  const netCtx = net.getContext('2d', cpu);
  let netAt = -1;
  function drawLight(c: CanvasRenderingContext2D, now: number): void {
    if (!plan || !netCtx) return;
    const top = Math.round(plan.ground - 14 * plan.gravel);
    const deep = Math.round(33 * plan.gravel);
    const beat = reduceMotion ? 0 : Math.floor(now / 70);
    if (beat !== netAt || net.width !== G || net.height !== deep) {
      netAt = beat;
      if (net.width !== G || net.height !== deep) {
        net.width = G;
        net.height = deep;
      }
      const image = netCtx.createImageData(G, deep);
      const out = new Uint32Array(image.data.buffer);
      const t = beat * 0.07;
      for (let y = 0; y < deep; y++) {
        const v = y * 0.27 + 40 / (y + 14);
        const sway = 1.25 * Math.sin(v * 0.9 + t * 0.8);
        const fade = Math.min(1, (y + 3) / 9);
        for (let x = 0; x < G; x++) {
          const u = x * 0.085;
          const n = Math.sin(u + sway + t * 0.45) + Math.sin(u * 0.62 - v * 1.15 + 1.2 * Math.sin(u * 0.33 - t * 0.6));
          const d = Math.abs(n);
          if (d > 0.42) continue;
          const lit = (d < 0.2 ? 34 : 14) * fade;
          out[y * G + x] = (Math.round(lit) << 24) | 0xc4f2e6;
        }
      }
      netCtx.putImageData(image, 0, 0);
    }
    c.globalCompositeOperation = 'lighter';
    c.drawImage(net, 0, top);
    c.globalCompositeOperation = 'source-over';
  }

  /** The surface from below: a bright line with glints running along it. */
  function drawSurface(c: CanvasRenderingContext2D, now: number): void {
    c.fillStyle = '#6fa9b4';
    c.fillRect(0, 0, G, 1);
    const t = reduceMotion ? 0 : now / 900;
    c.fillStyle = '#d3eeee';
    for (let x = 0; x < G; x += 3) {
      const n = Math.sin(x * 0.11 + t) + Math.sin(x * 0.047 - t * 1.6);
      if (n > 0.95) c.fillRect(x, 0, 3, 1);
      else if (n < -1.25) c.fillRect(x, 1, 3, 1);
    }
  }

  function drawBubbles(c: CanvasRenderingContext2D): void {
    for (const b of bubbles) {
      const x = Math.round(b.x + Math.sin(b.y * 0.09 + b.phase) * 2);
      const y = Math.round(b.y);
      c.fillStyle = b.size === 3 ? 'rgba(150,200,210,0.55)' : 'rgba(190,224,230,0.75)';
      c.fillRect(x, y, b.size, b.size);
      if (b.size > 1) {
        c.fillStyle = '#eefafa';
        c.fillRect(x, y, 1, 1);
      }
    }
    c.fillStyle = 'rgba(214,238,242,0.75)';
    const s = Math.max(1, Math.round(3 / pix));
    for (const b of fizz) c.fillRect(Math.round(b.x), Math.round(b.y), s, s);
  }

  // ---------------------------------------------------------------- loop
  function update(dt: number, now: number): void {
    for (const f of fish) {
      if (f.dive) {
        const d = f.dive;
        d.t += dt;
        const k = Math.min(1, d.t / d.dur);
        f.x += f.dir * f.speed * dt;
        f.y = f.baseY * (1 - Math.pow(1 - k, 3));
        f.beat += dt * 14;
        // Bubbles knocked off it on the way down.
        if (Math.random() < dt * 16) {
          fizz.push({ x: f.x - f.dir * f.long * 0.3, y: f.y, vy: -(40 + Math.random() * 40) / pix, life: 1.2 });
        }
        if (k >= 1) {
          f.dive = undefined;
          // Start the bob from the middle of its swing, so it doesn't jump.
          f.phase = -now / 760;
        }
        const edge = f.long * 0.5;
        f.x = Math.max(edge, Math.min(G - edge, f.x));
        continue;
      }
      swim(f, dt, now);
    }
    for (let i = fizz.length - 1; i >= 0; i--) {
      const b = fizz[i];
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.y < 2) fizz.splice(i, 1);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].t += dt;
      if (ripples[i].t > 0.6) ripples.splice(i, 1);
    }
    for (let i = nets.length - 1; i >= 0; i--) {
      nets[i].t += dt;
      if (nets[i].t > NET_IN + NET_SCOOP + NET_OUT) nets.splice(i, 1);
    }
    if (tip) {
      const ms = now - tip.start;
      const lean = tipLean(ms, tip.side);
      tank.style.transform = lean ? `rotate(${lean}rad)` : '';
      const tilt = Math.abs(lean) / ((16 * Math.PI) / 180);
      const cos = Math.cos(lean);
      const sin = Math.sin(lean);
      // Tank pixels to page pixels, turned about the low bottom corner.
      const ox = tip.side < 0 ? 0 : W;
      const { left, top } = tankAt(tip.dx, tip.dy);
      const toPage = (x: number, y: number) => ({
        x: left + ox + (x - ox) * cos - (y - H) * sin,
        y: top + H + (x - ox) * sin + (y - H) * cos,
      });
      // Everything rushes for the low corner of the rim and pours out.
      const rimX = tip.side < 0 ? 0 : W;
      const rimY = 8;
      for (let i = spilled.length - 1; i >= 0; i--) {
        const s = spilled[i];
        const size = s.fish.long * pix;
        const dx = rimX - s.x;
        const dy = rimY - s.y;
        const d = Math.hypot(dx, dy) || 1;
        const pull = 3600 * tilt;
        s.vx += (dx / d) * pull * dt;
        s.vy += (dy / d) * pull * dt;
        s.vx *= 1 - Math.min(1, 1.2 * dt);
        s.vy *= 1 - Math.min(1, 1.2 * dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.turn += s.spin * dt;
        const over = tip.side < 0 ? s.x <= size * 0.2 : s.x >= W - size * 0.2;
        if (d < Math.min(48, size * 0.6) || (over && s.y < H * 0.3)) {
          jumps.fall(
            { species: s.fish.species, size, dir: s.fish.dir },
            toPage(s.x, s.y),
            { x: s.vx * cos - s.vy * sin, y: s.vx * sin + s.vy * cos },
            s.turn + lean,
          );
          spilled.splice(i, 1);
        }
      }
      if (tilt > 0.6 && Math.random() < dt * 30) jumps.pour(toPage(rimX, rimY), tip.side, 3);
      if (ms >= TIP_MS) {
        tip = null;
        spilled.length = 0;
        tank.style.transform = '';
        tank.classList.remove('is-tipping');
      }
    }
    if (!reduceMotion && plan) {
      for (const b of bubbles) {
        b.y -= b.speed * dt;
        if (b.y < 1) b.y = plan.filter.y;
      }
    }
  }

  /** Two dashes running out along the surface from where a fish went in. */
  function drawRipples(c: CanvasRenderingContext2D): void {
    const tall = Math.max(1, Math.round(3 / pix));
    const long = Math.round(9 / pix);
    for (const r of ripples) {
      const k = r.t / 0.6;
      const spread = (6 + 70 * (1 - Math.pow(1 - k, 3))) / pix;
      c.fillStyle = `rgba(222,246,250,${0.8 * (1 - k)})`;
      c.fillRect(Math.round(r.x - spread) - long, 0, long, tall);
      c.fillRect(Math.round(r.x + spread), 0, long, tall);
    }
  }

  /** A pixel net: a hoop of mesh on a handle, carrying its fish once caught. */
  function drawNet(c: CanvasRenderingContext2D, n: Net): void {
    const at = netPath(n.t, n.x, n.y, -24 - n.fish.long * pix * 0.5, n.side);
    const x0 = at.x / pix;
    const y0 = at.y / pix;
    const reach = Math.max(Math.round(20 / pix), Math.round(n.fish.long * 0.62));
    const rimY = Math.round(y0 - Math.max(reach * 0.5, tallOf(n.fish.species, n.fish.long) * 0.55));
    if (at.holding || n.t < NET_IN + NET_SCOOP) {
      const art = fishArt(n.fish.species, n.fish.long, Math.floor(n.t * 18) & 3, n.fish.dir);
      if (at.holding) drawTurned(c, art, x0, y0, 0.35 * n.side);
      else c.drawImage(art, Math.round(n.x / pix - art.width / 2), Math.round(n.y / pix - art.height / 2));
    }
    // Handle, from the rim's far edge up out of the tank, leaning away.
    for (let y = rimY; y > -2; y--) {
      const x = Math.round(x0 + n.side * reach + n.side * (rimY - y) * 0.45);
      c.fillStyle = '#5f4526';
      c.fillRect(x, y, 3, 1);
      c.fillStyle = '#a5814f';
      c.fillRect(x, y, 1, 1);
    }
    // Rim and mesh bag.
    c.fillStyle = 'rgba(236,243,238,0.95)';
    c.fillRect(Math.round(x0 - reach), rimY, reach * 2, 2);
    c.fillStyle = 'rgba(226,238,232,0.5)';
    const depth = reach * 1.15;
    for (let y = 2; y <= depth; y++) {
      const half = reach * Math.sqrt(Math.max(0, 1 - (y / depth) * (y / depth)));
      const row = rimY + y;
      if (y % 4 === 0) c.fillRect(Math.round(x0 - half), row, Math.round(half * 2), 1);
      else for (let x = Math.ceil(-half / 4) * 4; x <= half; x += 4) c.fillRect(Math.round(x0 + x), row, 1, 1);
      c.fillRect(Math.round(x0 - half), row, 1, 1);
      c.fillRect(Math.round(x0 + half), row, 1, 1);
    }
  }

  function render(now: number): void {
    const c = ctx!;
    const t = now / 1000;
    const lane = (n: Lane) => {
      if (!fishKnown) return;
      for (const f of fish) if (f.lane === n) drawFish(c, f);
    };
    if (!back || !rocks) {
      c.fillStyle = WATER[4];
      c.fillRect(0, 0, G, D);
    } else {
      c.drawImage(back, 0, 0);
      drawLight(c, now);
      for (const p of grown.far) drawPlant(c, p, t);
      lane(0);
      c.drawImage(rocks, 0, 0);
      for (const p of grown.mid) drawPlant(c, p, t);
      lane(1);
      for (const p of grown.front) drawPlant(c, p, t);
    }
    lane(2);
    if (!back) lane(1);
    for (const s of spilled)
      drawTurned(c, fishArt(s.fish.species, s.fish.long, 0, s.fish.dir), s.x / pix, s.y / pix, s.turn);
    for (const n of nets) drawNet(c, n);
    drawBubbles(c);
    for (const p of grown.top) drawPlant(c, p, t);
    drawSurface(c, now);
    drawRipples(c);
  }

  function step(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    painting = 0;
    update(dt, now);
    render(now);
    raf = requestAnimationFrame(step);
  }

  function start(): void {
    // Not under a scene that's still playing; it starts once that's gone.
    if (running || covered()) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(step);
  }

  function stop(): void {
    running = false;
    cancelAnimationFrame(raf);
  }

  // ------------------------------------------------------------- wiring
  const jumps = createJumps({
    tank: canvas,
    pin,
    pix: () => pix,
    sprite: spriteFor,
    onSplash(splash) {
      addFish(splash.species, splash.x / pix, splash.y / pix, splash);
    },
  });

  /**
   * Add a fish the way the visitor asked for it: leaping from the swatch they
   * tapped, or dropping in over the spot they tapped in the tank. Under
   * reduced motion it's just there.
   */
  function sendIn(species: Species, swatch?: Element | null, atX?: number, atY?: number): void {
    if (fish.length + jumps.pending >= MAX_FISH) return;
    lastSpecies = species;
    const long = longOf(species);
    const x = atX != null ? atX / pix : undefined;
    const y = atY != null ? atY / pix : undefined;
    if (reduceMotion) {
      addFish(species, x, y);
      return;
    }
    const [yLo, yHi] = zoneBand(species, long);
    const edge = Math.min(G / 2, long * 0.6);
    const into = x != null ? Math.max(edge, Math.min(G - edge, x)) : edge + Math.random() * Math.max(0, G - 2 * edge);
    const depth = y != null ? Math.max(yLo, Math.min(yHi, y)) : yLo + Math.random() * (yHi - yLo);
    const from = swatch?.getBoundingClientRect();
    const across = from
      ? canvas!.getBoundingClientRect().left + into * pix - (from.left + from.width / 2)
      : Math.random() - 0.5;
    jumps.launch({
      species,
      size: long * pix,
      dir: across < 0 ? -1 : 1,
      swatch: from,
      entryX: into * pix,
      depth: depth * pix,
    });
  }

  for (const btn of addButtons) {
    const s = SPECIES.find((x) => x.id === btn.dataset.aquariumAdd);
    if (s) btn.addEventListener('click', () => sendIn(s, btn.querySelector('.aq-sw')));
  }

  gallonsInput.addEventListener('input', () => {
    gallons = Number(gallonsInput.value) || 10;
    gallonsLabel.textContent = `${gallons} gal`;
    rescaleFish();
    build();
    syncUI();
  });
  resetBtn.addEventListener('click', reset);
  canvas.addEventListener('pointerdown', (e: PointerEvent) => {
    if (!lastSpecies) return;
    const rect = canvas.getBoundingClientRect();
    sendIn(lastSpecies, null, e.clientX - rect.left, e.clientY - rect.top);
  });

  const ro = new ResizeObserver(() => {
    if (tank.clientWidth === W && tank.clientHeight === H) return;
    fit();
    if (!running && onscreen && !document.hidden) render(performance.now());
  });
  ro.observe(tank);

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) onscreen = entry.isIntersecting;
      if (onscreen && !document.hidden) start();
      else stop();
    },
    { threshold: 0.05 },
  );
  io.observe(canvas);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (onscreen) start();
  });
  whenUncovered(() => {
    if (onscreen && !document.hidden) start();
  });

  // ------------------------------------------------------------- init
  fit();
  gallonsLabel.textContent = `${gallons} gal`;
  for (const [id, n] of STARTER) for (let i = 0; i < n; i++) addFish(byId(id));
  syncUI();
  void loadTank().then((sheet) => {
    tankSheet = sheet;
    build();
  });
  void loadFish().then((sheet) => {
    fishSheet = sheet;
    fishKnown = true;
    swimmers.clear();
    if (!running) render(performance.now());
  });
  start();
}
