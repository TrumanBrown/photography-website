/**
 * Runs Sea to Everest: the page's own scroll is the climb, one CSS pixel to
 * the foot. The picture (gl.ts) and the photos hung over it are moved in the
 * same frame from the same height, so they never slip against each other.
 *
 * Nothing is painted here. The cliff, the clouds and the hiker come from the
 * worker, the real views from public/sea-to-everest/, and each frame only
 * places them and lights them for the height.
 */
import { commas } from "../plain-format";
import { covered } from "../covered";
import { prefersReducedMotion } from "../motion";
import { mix, type RGB } from "../hobbies/real-view";
import {
  doneSound,
  isMuted,
  soundKey,
  stampSound,
  tickSound,
  unlockSound,
} from "../hobbies/puzzle-sound";
import animals from "./animals.json";
import { BACK_PACE, SLICE, type Line } from "./cliff";
import { MOST_DOTS, Picture, type Tex } from "./gl";
import {
  CAPTION,
  dip,
  hang,
  lineOf,
  type Frame,
  type Photo,
  type Row,
} from "./hang";
import { MAN, POSE, POSES, STEPS } from "./hiker";
import views from "./views.json";
import { keyOf, type Ask, type Done, type Job } from "./worker";
import {
  ANIMALS,
  CAMPS,
  FLOOR,
  KITS,
  LOW,
  STRETCHES,
  TOP,
  airAt,
  clamp,
  degreesAt,
  hourAt,
  kitAt,
  lightAt,
  perchOf,
  sideAt,
  spineAt,
  stretchAt,
  through,
  trailAt,
  type Light,
  type Shape,
} from "./world";
import summits from "./photos.json";

const ART = "/sea-to-everest/v1/";
const FT = 0.3048;

interface ViewInfo {
  up: number;
  span: number;
  layers: { near: number; far: number; kinds: string[] }[];
  marks: { name: string; ft: number; x: number; y: number; layer: number }[];
}
const VIEWS = views.views as unknown as Record<string, ViewInfo>;

type Sprite = {
  x: number;
  y: number;
  w: number;
  h: number;
  foot: number[];
  faces: string;
};
const SPRITES = animals.at as unknown as Record<string, Sprite>;

/** One thing floating at a height, that slides at its own pace. */
interface Puff {
  key: string;
  job: Job;
  x: number;
  ft: number;
  /** Art px above (-) or below its height. */
  off: number;
  w: number;
  h: number;
  pace: number;
  drift: number;
  flip: boolean;
}

interface CardEl {
  el: HTMLElement;
  row: number;
  x: number;
  w: number;
  h: number;
  photos: HTMLElement[];
  /** Where each was taken, for the panel. Empty for a note and for Everest. */
  spots: { ft: number; place: string }[];
  shown: number;
  turnAt: number;
  /** Its swing: angle and speed, and which way it goes first. */
  a: number;
  v: number;
  way: number;
  on: boolean;
  near: boolean;
  /** Not laid out yet. */
  bare: boolean;
}

const need = <T extends HTMLElement>(root: HTMLElement, name: string): T => {
  const el = root.querySelector<T>(`[data-ev-${name}]`);
  if (!el) throw new Error(`sea to everest: no ${name}`);
  return el;
};

const number = (n: number) =>
  (n < 0 ? "−" : "") + commas(Math.abs(Math.round(n)));

/**
 * Changes an element's words in the same text node every time. A new node, as
 * textContent makes, has the browser check every html:has() rule again and
 * restyle the whole page for it.
 */
const words = new Map<HTMLElement, Text>();
function write(el: HTMLElement, text: string): void {
  let node = words.get(el);
  if (!node) {
    node = document.createTextNode("");
    el.replaceChildren(node);
    words.set(el, node);
  }
  if (node.data !== text) node.data = text;
}

export function initClimb(root: HTMLElement): void {
  const canvas = need<HTMLCanvasElement>(root, "canvas");
  const tall = document.querySelector<HTMLElement>("[data-ev-tall]")!;
  const board = need(root, "prints");
  const marks = need(root, "marks");
  const ftEl = need(root, "ft");
  const whereEl = need(root, "where");
  const airEl = need(root, "air");
  const viewEl = need(root, "view");
  const go = need<HTMLButtonElement>(root, "go");
  const goWord = need(root, "go-word");
  const rail = need(root, "rail");
  const knob = need(root, "knob");
  const ticks = need(root, "ticks");
  const seenEl = need(root, "seen");
  const end = need(root, "end");
  const tookEl = need(root, "took");
  const copy = need<HTMLButtonElement>(root, "copy");
  const said = need(root, "said");
  const flash = need(root, "flash");
  const calm = prefersReducedMotion();
  const figures = [...board.querySelectorAll<HTMLElement>("[data-ev-photo]")];
  const heightsOf = figures.map((el) => Number(el.dataset.ft));
  const notes = [...board.querySelectorAll<HTMLElement>("[data-ev-note]")];
  need(root, "sound").replaceWith(soundKey());

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  let picture: Picture | null = null;
  try {
    picture = new Picture(canvas);
  } catch {
    // No WebGL2: the photos still hang at their heights over a plain sky.
    root.classList.add("is-plain");
  }

  /* ---------------------------------------------------------- the size */

  let d = 1;
  let VW = 1;
  let VH = 1;
  let EYE = 1;
  let shape: Shape = { W: 1, H: 1, U: 2, phone: false };
  let frame: Frame = { VW, VH, shape };
  /** Device px to a pixel of the cliff, and to a pixel of the views. */
  let unit = 2;
  let viewUnit = 2;
  let rows: Row[] = [];
  let lines: Line[] = [];
  let cards: CardEl[] = [];
  let puffs: Puff[] = [];
  let perches: {
    a: (typeof ANIMALS)[number];
    s: Sprite;
    x: number;
    row: number;
    side: -1 | 1;
  }[] = [];

  let eye = 0;
  let vel = 0;
  let clock = 0;

  /* --------------------------------------------------------- the paint */

  const art = new Map<string, Tex>();
  let turn = 0;
  let sheet: Tex | null = null;
  let man: Tex | null = null;
  const worker = picture
    ? new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
    : null;
  /** Painted slices waiting for their turn on the GPU, a few a frame. */
  let arrived: Done[] = [];
  if (worker)
    worker.onmessage = (e: MessageEvent<Done>) => {
      if (e.data.turn !== turn && !e.data.key.startsWith("man")) return;
      arrived.push(e.data);
      wake();
    };
  const ask = (m: Ask) => worker?.postMessage(m);

  function takeIn(most: number): void {
    if (!picture || !arrived.length) return;
    for (const m of arrived.splice(0, most)) {
      const t = picture.texture(m.w, m.h, m.data);
      if (m.key.startsWith("man")) man = t;
      else {
        const old = art.get(m.key);
        if (old) picture.drop(old);
        art.set(m.key, t);
      }
    }
  }

  const layers = new Map<string, Tex | null>();
  /** Pictures for the graphics chip, one a frame: a view is up to five big ones. */
  const coming: (() => void)[] = [];
  async function loadBytes(url: string): Promise<ImageBitmap> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return createImageBitmap(await res.blob(), {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
  }
  function loadView(i: number): void {
    const s = STRETCHES[i];
    if (!s || !picture) return;
    VIEWS[s.id].layers.forEach((_, j) => {
      const key = `${s.id}-${j}`;
      if (layers.has(key)) return;
      layers.set(key, null);
      loadBytes(`${ART}${key}.webp`)
        .then((b) => {
          coming.push(() => {
            layers.set(key, picture.bitmap(b, true));
            b.close();
          });
          wake();
        })
        .catch(() => layers.delete(key));
    });
  }
  if (picture)
    loadBytes(`${ART}animals.webp`)
      .then((b) => {
        coming.push(() => {
          sheet = picture.bitmap(b, false);
          b.close();
        });
        wake();
      })
      .catch(() => {});

  /** What to paint next: what's on screen, then what's coming, nearest first. */
  let lastWant = "";
  function want(): void {
    if (!worker) return;
    const jobs: { j: Job; far: number }[] = [];
    const lead = clamp(vel * 0.55, -2600, 2600);
    const slices = (kind: "near" | "back", pace: number) => {
      const mid = ((TOP - eye) * pace) / shape.U;
      const high = EYE / shape.U;
      const low = (VH - EYE) / shape.U;
      const from = mid - high - 130 - Math.max(0, (lead * pace) / shape.U);
      const to = mid + low + 130 + Math.max(0, (-lead * pace) / shape.U);
      for (let k = Math.floor(from / SLICE); k <= Math.floor(to / SLICE); k++) {
        if (k * SLICE > (TOP - FLOOR) / shape.U + 420 || k < -2) continue;
        const key = `${kind}:${k}`;
        if (art.has(key)) continue;
        const at = (k + 0.5) * SLICE;
        const seen = at > mid - high - SLICE / 2 && at < mid + low + SLICE / 2;
        jobs.push({
          j: { kind, k },
          far:
            Math.abs(at - mid) + (seen ? 0 : 900) + (kind === "back" ? 200 : 0),
        });
      }
      for (const [key, t] of art) {
        if (!key.startsWith(`${kind}:`)) continue;
        const at = (Number(key.slice(kind.length + 1)) + 0.5) * SLICE;
        if (at < from - 900 || at > to + 900) {
          picture!.drop(t);
          art.delete(key);
        }
      }
    };
    slices("near", 1);
    slices("back", BACK_PACE);
    for (const p of puffs) {
      if (art.has(p.key)) continue;
      const far = Math.abs(p.ft - eye);
      if (far < 3400) jobs.push({ j: p.job, far: far / shape.U + 300 });
    }
    jobs.sort((a, b) => a.far - b.far);
    const list: Job[] = [];
    const had = new Set<string>();
    for (const { j } of jobs) {
      const key = keyOf(j);
      // Already painted and on its way to the GPU.
      if (had.has(key) || arrived.some((m) => m.key === key)) continue;
      had.add(key);
      list.push(j);
    }
    const now = list.map(keyOf).join();
    if (now === lastWant) return;
    lastWant = now;
    if (list.length) ask({ type: "paint", jobs: list });
  }

  /* --------------------------------------------------- clouds and kelp */

  const CLOUDS = [
    [150, 54],
    [118, 44],
    [92, 36],
    [70, 27],
    [172, 60],
    [52, 20],
  ];
  function floats(): Puff[] {
    const out: Puff[] = [];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const cloud = (
      n: number,
      x: number,
      ft: number,
      off: number,
      pace: number,
    ) => {
      const [w, h] = CLOUDS[n];
      out.push({
        key: `cloud:${n}`,
        job: { kind: "cloud", k: n, w, h },
        x,
        ft,
        off,
        w,
        h,
        pace,
        drift: (0.6 + rnd()) * (rnd() > 0.5 ? 1 : -1) * 1.4,
        flip: rnd() > 0.5,
      });
    };
    for (const s of STRETCHES) {
      if (s.veil === "none") continue;
      if (s.veil === "canopy") {
        for (const [k, pace, off] of [
          [1, 0.86, -16],
          [0, 1, 0],
        ])
          out.push({
            key: `canopy:${k}`,
            job: { kind: "canopy", k, w: shape.W + 4, h: 112 },
            x: -2,
            ft: s.from,
            off: off - 56,
            w: shape.W + 4,
            h: 112,
            pace,
            drift: 0,
            flip: false,
          });
        continue;
      }
      const thick = s.veil === "deck" ? 3 : 2;
      // Loose ones ahead and behind, then the bank that hides the change.
      for (let k = 0; k < (shape.phone ? 5 : 9); k++)
        cloud(
          Math.floor(rnd() * 6),
          rnd() * shape.W * 1.1 - 40,
          s.from,
          (rnd() - 0.5) * 330,
          0.72,
        );
      for (let r = 0; r < thick; r++)
        for (let x = -50; x < shape.W + 30; x += 62)
          cloud(
            rnd() > 0.5 ? 4 : 0,
            x + rnd() * 24,
            s.from,
            (r - (thick - 1) / 2) * 27 - 30 + (rnd() - 0.5) * 14,
            1,
          );
      for (let k = 0; k < (shape.phone ? 2 : 5); k++)
        cloud(
          Math.floor(rnd() * 5),
          rnd() * shape.W * 1.1 - 40,
          s.from,
          (rnd() - 0.5) * 300,
          1.28,
        );
    }
    // Fair-weather clouds on the way, far behind the cliff.
    for (let ft = 1100; ft < 17000; ft += 420)
      if (!STRETCHES.some((s) => Math.abs(s.from - ft) < 300))
        cloud(
          1 + Math.floor(rnd() * 5),
          rnd() * shape.W - 30,
          ft + rnd() * 300,
          0,
          0.34 + rnd() * 0.2,
        );
    // Kelp behind the cliff and in front of it.
    const n = shape.phone ? 5 : 11;
    for (let k = 0; k < n; k++) {
      const front = k % 4 === 3;
      out.push({
        key: `kelp:${k % 4}`,
        job: { kind: "kelp", k: k % 4, w: 64, h: [172, 140, 196, 120][k % 4] },
        x: ((k + 0.3 + rnd() * 0.5) / n) * shape.W - 32,
        ft: FLOOR,
        off: -[172, 140, 196, 120][k % 4] + 6,
        w: 64,
        h: [172, 140, 196, 120][k % 4],
        pace: front ? 1.14 : 0.82,
        drift: 0,
        flip: rnd() > 0.5,
      });
    }
    return out;
  }

  /* ------------------------------------------------------ the photos */

  function hangAll(): void {
    const photos: Photo[] = figures.map((el) => ({
      id: el.dataset.evPhoto!,
      ft: Number(el.dataset.ft),
      ratio: Number(el.dataset.ratio),
      top: el.dataset.top === "true",
    }));
    const facts = notes.map(
      (el) => [Number(el.dataset.ft), ""] as [number, string],
    );
    rows = hang(photos, facts, frame);
    lines = rows.map((r) => ({ ...lineOf(r, frame), kind: "rope" as const }));
    // The last one hangs from the pole at the top.
    const last_ = lines[lines.length - 1];
    if (last_ && !shape.phone)
      Object.assign(last_, {
        x0: spineAt(TOP - 2, shape).c + (shape.phone ? 12 : 15),
        y0: -22,
      });
    for (const c of cards) {
      // The photos go back to the page until they're hung again.
      board.append(...c.photos);
      c.el.remove();
    }
    cards = rows.flatMap((r, i) =>
      r.cards.map((c, j) => {
        const el = document.createElement("div");
        const isNote = c.note !== undefined;
        // Bare: not laid out until its turn, so the first frame only lays out
        // what's on the screen (placeCards).
        el.className = "ev-card is-out is-bare";
        // The card only moves. What hangs in it is a child with its own
        // styles, or every move would restyle the whole print.
        const print = document.createElement("div");
        print.className = "ev-hung";
        el.append(print);
        el.style.width = `${c.w + 14}px`;
        const drop = Math.max(
          8,
          (rowUp(r.line) - dip(lines[i], (c.x + c.w / 2 + 7) / shape.U)) *
            shape.U -
            7,
        );
        print.style.setProperty("--drop", `${Math.round(drop)}px`);
        el.style.transformOrigin = `50% ${-Math.round(drop)}px`;
        const photosIn = isNote
          ? [notes[c.note!]]
          : c.photos.map((p) =>
              figures.find((f) => f.dataset.evPhoto === p.id)!,
            );
        if (photosIn.length > 1) print.classList.add("is-stack");
        photosIn.forEach((f, n) => {
          f.classList.toggle("is-on", n === 0);
          const link = f.querySelector("a");
          if (link) {
            link.style.width = `${c.w}px`;
            link.style.height = `${c.h}px`;
            link.tabIndex = n === 0 ? 0 : -1;
          }
          const count = f.querySelector<HTMLElement>("[data-ev-count]");
          if (count) {
            count.hidden = photosIn.length < 2;
            count.textContent = `${n + 1} of ${photosIn.length}`;
          }
          print.append(f);
        });
        board.append(el);
        return {
          el,
          row: i,
          x: c.x,
          w: c.w,
          h: c.h,
          photos: photosIn,
          spots:
            isNote || c.photos[0].top
              ? []
              : photosIn.map((f) => ({
                  ft: Number(f.dataset.ft),
                  place: f.dataset.place!,
                })),
          shown: 0,
          turnAt: 0,
          a: 0,
          v: 0,
          way: (i + j) % 2 ? 1 : -1,
          on: false,
          near: false,
          bare: true,
        };
      }),
    );
  }
  const rowUp = (ft: number) => (TOP - ft) / shape.U;

  /** Photos on their way from the network. */
  let loading = 0;
  function load(f: HTMLElement, wide: number, first: boolean): void {
    const img = f.querySelector<HTMLImageElement>("img[data-src]")!;
    img.fetchPriority = first ? "high" : "low";
    img.sizes = `${wide}px`;
    if (img.dataset.srcset) img.srcset = img.dataset.srcset;
    img.src = img.dataset.src!;
    delete img.dataset.src;
    loading++;
    const on = () => {
      loading--;
      img.classList.add("is-in");
    };
    img.decode().then(on, on);
  }
  const unasked = (f: HTMLElement) => f.querySelector("img[data-src]") !== null;

  function face(c: CardEl, n: number): void {
    c.shown = n;
    c.photos.forEach((f, i) => {
      f.classList.toggle("is-on", i === n);
      const link = f.querySelector("a");
      if (link) link.tabIndex = i === n ? 0 : -1;
    });
  }

  let moving = false;
  /** Photos still to be asked for, or cards still to be laid out. */
  let waiting = false;
  /** Everything on the screen has its photo, so what's off it can be fetched. */
  let settled = false;
  function placeCards(dt: number): void {
    waiting = false;
    const base = Math.round((EYE + eye - TOP) * d) / d;
    const ahead = VH * 1.3 + Math.abs(vel) * 0.5;
    moving = false;
    let hung = 0;
    let bare: CardEl | null = null;
    let bareAt = Infinity;
    // The next photo to ask for: the ones you're looking at, then the rest of
    // their stacks, then the nearest off the screen.
    let next: { f: HTMLElement; w: number; first: boolean } | null = null;
    let nextAt = Infinity;
    settled = true;
    const flying = Math.abs(vel) > 3900;
    for (const c of cards) {
      const r = rows[c.row];
      const y = base + TOP - r.line;
      const near = y < VH + 40 && y + c.h + CAPTION + 40 > -40;
      // Flying past, a photo would only be asked for and thrown away, so they
      // wait until he slows down, and then come a few at a time.
      const off = Math.max(0, y - VH, -(y + c.h));
      if (Math.abs(vel) < 3000 && off < ahead)
        for (const [n, f] of c.photos.slice(0, near ? 9 : 1).entries()) {
          const shows = near && n === c.shown;
          if (!unasked(f)) {
            if (shows && !f.querySelector("img.is-in")) settled = false;
            continue;
          }
          if (shows) settled = false;
          const at = shows ? 0 : near ? 1 + n : 20 + off;
          if (at < nextAt) [next, nextAt] = [{ f, w: c.w, first: shows }, at];
        }
      if (c.bare && off < bareAt) [bare, bareAt] = [c, off];
      // Its neighbours stay in the page so Tab can reach them.
      // Sliding back to the sea, nothing new is hung: it's a blur anyway.
      const keep = flying ? c.on && near : near || Math.abs(y - EYE) < VH * 1.6;
      const fresh = keep && !c.on;
      if (c.bare && near) lay(c);
      if (c.on !== keep) {
        // One a frame, so nothing ever lays out a screenful at once.
        if (keep && ++hung > 1) {
          waiting = true;
          continue;
        }
        c.on = keep;
        c.el.classList.toggle("is-out", !keep);
      }
      // Off the screen it waits where it was put, and only moves in view.
      if (!keep || (!near && !c.near && !fresh)) continue;
      c.near = near;
      if (near && !calm) {
        // It lags the climb, then swings until it settles.
        const push =
          clamp(-vel / 5200, -0.17, 0.17) * c.way +
          Math.sin(clock * 0.9 + c.x) * 0.006;
        c.v += ((push - c.a) * 46 - c.v * 3.1) * dt;
        c.a += c.v * dt;
        if (Math.abs(c.v) > 0.01 || Math.abs(c.a) > 0.012) moving = true;
        if (c.photos.length > 1 && clock > c.turnAt) {
          if (c.turnAt && !c.el.matches(":hover, :focus-within"))
            face(c, (c.shown + 1) % c.photos.length);
          c.turnAt = clock + 2.8;
        }
      } else c.a = c.v = 0;
      c.el.style.transform = `translate3d(${c.x}px,${y.toFixed(3)}px,0) rotate(${(c.a * 57.3).toFixed(2)}deg)`;
    }
    // One of each a frame, and never enough at once to hold up what's in view.
    if (next && (next.first || loading < 3)) {
      load(next.f, next.w, next.first);
      waiting = true;
    }
    if (bare?.bare && settled) {
      lay(bare);
      waiting = true;
    }
  }
  function lay(c: CardEl): void {
    c.bare = false;
    c.el.classList.remove("is-bare");
  }

  /* ---------------------------------------------------- the picture */

  const dots = new Float32Array(MOST_DOTS * 8);
  let dotN = 0;
  const dot = (x: number, y: number, size: number, c: RGB, a: number) => {
    if (dotN >= MOST_DOTS || y < -20 || y > VH + 20) return;
    // Snapped to the picture's own pixels.
    const s = Math.max(1, Math.round(size)) * unit;
    dots.set(
      [
        Math.round((x * d) / unit) * unit + s / 2,
        Math.round((y * d) / unit) * unit + s / 2,
        s,
        0,
        c[0] / 255,
        c[1] / 255,
        c[2] / 255,
        a,
      ],
      dotN * 8,
    );
    dotN++;
  };

  interface Mote {
    x: number;
    y: number;
    s: number;
    k: number;
  }
  const motes: Mote[] = Array.from({ length: 150 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    s: 0.6 + Math.random() * 0.7,
    k: i / 150,
  }));
  interface Bit {
    x: number;
    ft: number;
    vx: number;
    vy: number;
    life: number;
    c: RGB;
    size: number;
    kind: "bubble" | "drop";
  }
  let bits: Bit[] = [];

  /** Bubbles, pollen, leaves, snow and wind, by height. */
  function weather(dt: number, l: Light): void {
    const moved = vel * dt;
    const night = l.night;
    const streak = clamp((Math.abs(vel) - 1300) / 2600, 0, 1);
    for (const m of motes) {
      const pace = m.s;
      let vx = 0;
      let vy = 0;
      let c: RGB = [255, 255, 255];
      let a = 0;
      let size = 1;
      if (eye < -30) {
        vy = -34 * m.s;
        vx = Math.sin(clock * 2 + m.k * 50) * 9;
        a = m.k < 0.5 ? 0.4 : 0;
        c = [190, 235, 245];
        size = m.k < 0.1 ? 2 : 1;
      } else if (eye > 640 && eye < 2330) {
        // Leaves let go, and pollen hangs in the light.
        const leaf = m.k < 0.12;
        vy = leaf ? 38 * m.s : -3;
        vx = Math.sin(clock * 1.3 + m.k * 90) * (leaf ? 34 : 8);
        a = leaf ? 0.95 : m.k < 0.45 ? 0.45 : 0;
        c = leaf
          ? m.k < 0.05
            ? [200, 120, 50]
            : [104, 158, 62]
          : [255, 246, 190];
        size = leaf ? 2 : 1;
      } else if (eye > 2330 && eye < 13800) {
        vx = 10 * m.s;
        vy = Math.sin(clock + m.k * 70) * 5;
        a = m.k < 0.2 ? 0.4 : 0;
        c = [255, 252, 226];
      } else if (eye >= 13800 && eye < 19000) {
        const k = clamp((eye - 13800) / 2400, 0, 1);
        vy = 46 * m.s;
        vx = 16 + Math.sin(clock * 0.8 + m.k * 60) * 16;
        a = m.k < 0.2 + k * 0.55 ? 0.85 : 0;
        size = m.k < 0.16 ? 2 : 1;
      } else if (eye >= 19000 && eye < 28100) {
        // Spindrift: thin, flat and fast.
        vx = (240 + m.k * 380) * (0.75 + 0.25 * Math.sin(clock * 0.6));
        vy = 14 + Math.sin(clock * 3 + m.k * 30) * 16;
        a = m.k < 0.7 ? 0.62 : 0;
        c = [205, 220, 246];
      } else if (eye >= 28100) {
        // Diamond dust in the first sun.
        vx = 26 * m.s;
        vy = 6;
        a =
          m.k < 0.4 ? (Math.sin(clock * 5 + m.k * 200) > 0.2 ? 0.9 : 0.15) : 0;
        c = [255, 238, 200];
      }
      m.x = (m.x + (vx * dt) / VW + 1) % 1;
      m.y = (((m.y + (vy * dt + moved * pace) / VH) % 1) + 1) % 1;
      if (a <= 0 && streak <= 0) continue;
      const x = m.x * VW;
      const y = m.y * VH;
      if (streak > 0 && m.k < 0.5) {
        for (let q = 0; q < 1 + streak * 8; q++)
          dot(
            x,
            y + q * shape.U,
            1,
            mix(l.sky[1], [255, 255, 255], 0.6),
            0.5 * streak,
          );
        continue;
      }
      if (a > 0) {
        dot(
          x,
          y,
          size,
          night > 0.3 && eye < 28100 ? mix(c, [150, 170, 220], 0.3) : c,
          a,
        );
        if (eye >= 19000 && eye < 28100) {
          dot(x - shape.U, y, 1, c, a * 0.5);
          dot(x - shape.U * 2, y, 1, c, a * 0.25);
        }
      }
    }
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) {
      b.x += b.vx * dt;
      b.ft += b.vy * dt;
      if (b.kind === "drop") {
        b.vy -= 620 * dt;
        if (b.ft < 0) b.life = 0;
      } else {
        b.x += Math.sin(clock * 6 + b.life * 9) * 14 * dt;
        if (b.ft > -8) b.life = 0;
      }
      dot(b.x, EYE + eye - b.ft, b.size, b.c, 0.9);
    }
  }

  function splash(x: number, hard: number): void {
    for (let i = 0; i < 26 * hard; i++)
      bits.push({
        x: x + (Math.random() - 0.5) * 34,
        ft: 2,
        vx: (Math.random() - 0.5) * 190 * hard,
        vy: 90 + Math.random() * 240 * hard,
        life: 1.4,
        c: Math.random() > 0.4 ? [255, 255, 255] : [170, 220, 236],
        size: Math.random() > 0.7 ? 2 : 1,
        kind: "drop",
      });
  }

  let coloured = 1e9;
  let light = lightAt(0);
  function draw(dt: number): void {
    if (!picture?.ready) return;
    fresh = false;
    const p = picture;
    const H = canvas.height;
    const base = Math.round((EYE + eye - TOP) * d);
    const at = (ft: number, pace = 1) =>
      pace === 1
        ? base + (TOP - ft) * d
        : Math.round(EYE * d + (eye - ft) * pace * d);
    light = lightAt(eye);
    const sea = Math.round(at(0));
    p.unit = unit;
    p.water = [sea < H ? sea : 1e9, 520 * d];
    const hx = trailAt(eye, shape);
    const lamp = clamp((light.night - 0.25) / 0.4, 0, 1);
    p.lamp = [hx * unit, (EYE - 26 * shape.U) * d, lamp ? 82 * unit : 0, lamp];
    p.start(clock);

    // The day, then each real view between the veils it lies between.
    p.drawSky(light, EYE * d);
    const low = stretchAt(eye - (VH - EYE) - 40);
    const high = stretchAt(eye + EYE + 40);
    const recolour = Math.abs(coloured - eye) > 5;
    if (recolour) coloured = eye;
    for (let i = low; i <= high; i++) {
      const s = STRETCHES[i];
      if (Math.abs(vel) < 6000) loadView(i);
      const v = VIEWS[s.id];
      const top = STRETCHES[i + 1] ? at(STRETCHES[i + 1].from) : -1e9;
      const bottom = Math.min(i ? at(s.from) : 1e9, sea);
      const row0 = (i % 4) * 4;
      if (recolour)
        v.layers.forEach((l, j) => p.colour(row0 + j, l.kinds, light, s.water));
      if (!p.between(top, bottom)) continue;
      const x = viewX(i);
      v.layers.forEach((l, j) => {
        const t = layers.get(`${s.id}-${j}`);
        const y = viewY(i, j);
        if (t) p.drawView(t, row0 + j, x, y, viewUnit);
        if (s.id === "lhasa" && sheet && v.marks[0].layer === j) {
          const q = SPRITES.potala;
          const m = v.marks[0];
          p.unit = viewUnit;
          p.drawPaint(
            sheet,
            x + (m.x - q.w / 2) * viewUnit,
            y + (m.y + 14 - q.h) * viewUnit,
            q.w * viewUnit,
            q.h * viewUnit,
            {
              tint: light.land,
              haze: light.sky[2],
              far: 0.1,
              uv: uvOf(q, false),
            },
          );
          p.unit = unit;
        }
      });
    }
    p.between(0, H);

    const near: RGB = light.near;
    const pale = mix([255, 255, 255], [70, 84, 130], light.night * 0.8);
    const tint = [
      (near[0] * pale[0]) / 255,
      (near[1] * pale[1]) / 255,
      (near[2] * pale[2]) / 255,
    ] as RGB;
    const air = mix(light.sky[2], light.sky[3], 0.5);
    float(p, at, tint, air, 0, 0.6);

    if (sea < H)
      p.drawSea(
        sea - 4 * unit,
        mix([52, 146, 170], light.sky[2], 0.22),
        [6, 30, 56],
      );

    // The cliff across the way, then the clouds behind his.
    const backBase = Math.round((EYE - (TOP - eye) * BACK_PACE) * d);
    const hazy = eye < 0 ? 0.1 : 0.4;
    slices(p, "back", backBase, H, { tint: light.land, haze: air, far: hazy });
    float(p, at, tint, air, 0.6, 0.999);
    slices(p, "near", base, H, { tint: near });

    animalsOn(p, at, near, dt);
    hiker(p, at, near);
    float(p, at, tint, air, 0.999, 9);

    dotN = 0;
    if (!calm) weather(dt, light);
    p.drawDots(dots, dotN);
    canvas.dataset.ready = "true";
  }

  function viewX(i: number): number {
    const s = STRETCHES[i];
    const mid = (Math.max(0, s.from) + (STRETCHES[i + 1]?.from ?? TOP)) / 2;
    const want = shape.phone ? 0.62 : sideAt(mid) < 0.5 ? 0.62 : 0.4;
    const wide = views.W * viewUnit;
    return Math.round(
      clamp(canvas.width * want - s.hero * wide, canvas.width - wide, 0),
    );
  }
  function viewY(i: number, j: number): number {
    const v = VIEWS[STRETCHES[i].id];
    const l = v.layers[j];
    const long = views.W / ((v.span * Math.PI) / 180);
    const away = Math.sqrt(l.near * Math.min(l.far, l.near * 4)) * 1000;
    const drop = (through(i, eye) * v.up * FT * long) / away;
    return Math.round(EYE * d + (drop - views.horizon) * viewUnit);
  }

  function slices(
    p: Picture,
    kind: "near" | "back",
    base: number,
    H: number,
    o: Parameters<Picture["drawPaint"]>[5],
  ): void {
    const tallOne = SLICE * unit;
    for (
      let k = Math.floor(-base / tallOne);
      k <= Math.floor((H - base) / tallOne);
      k++
    ) {
      const t = art.get(`${kind}:${k}`);
      if (t) p.drawPaint(t, 0, base + k * tallOne, t.w * unit, t.h * unit, o);
    }
  }

  /** Whatever floats at a pace between two others. */
  function float(
    p: Picture,
    at: (ft: number, pace?: number) => number,
    tint: RGB,
    air: RGB,
    from: number,
    to: number,
  ): void {
    for (const f of puffs) {
      if (f.pace < from || f.pace >= to) continue;
      const y = at(f.ft, f.pace) + f.off * unit;
      if (y > canvas.height || y + f.h * unit < 0) continue;
      const t = art.get(f.key);
      if (!t) continue;
      const span = shape.W + f.w;
      const x = f.drift
        ? ((((f.x + f.drift * clock + f.w) % span) + span) % span) - f.w
        : f.x;
      const kelp = f.key[0] === "k";
      p.drawPaint(
        t,
        Math.round((x * unit) / (f.drift ? 1 : unit)) * (f.drift ? 1 : unit),
        y,
        f.w * unit,
        f.h * unit,
        {
          tint: kelp || f.key[1] === "a" ? light.near : tint,
          haze: kelp ? [20, 70, 96] : air,
          far: kelp
            ? f.pace < 1
              ? 0.35
              : 0
            : f.key[1] === "a"
              ? f.pace < 1
                ? 0.25
                : 0
              : f.pace < 0.6
                ? 0.42
                : f.pace < 1
                  ? 0.16
                  : 0,
          sway: kelp && !calm ? 1 + f.x : 0,
          uv: f.flip ? [1, 0, 0, 1] : [0, 0, 1, 1],
        },
      );
    }
  }

  const uvOf = (s: Sprite, flip: boolean): [number, number, number, number] => {
    const [a, b] = [s.x / animals.w, (s.x + s.w) / animals.w];
    return [
      flip ? b : a,
      s.y / animals.h,
      flip ? a : b,
      (s.y + s.h) / animals.h,
    ];
  };

  /** The middle of the open water by the cliff, art px. */
  let leap = 0;
  const hops = new Map<string, number>();
  function animalsOn(
    p: Picture,
    at: (ft: number, pace?: number) => number,
    near: RGB,
    _dt: number,
  ): void {
    if (!sheet) return;
    const man_ = trailAt(eye, shape);
    for (const { a, s, x, row, side } of perches) {
      const y = base0() + row * unit;
      if (a.how !== "leap" && (y < -80 * unit || y > canvas.height + 60 * unit))
        continue;
      const w = s.w * unit;
      const h = s.h * unit;
      if (a.how === "leap") {
        // A phone's prints cover the water.
        if (eye > 620 || eye < -420 || calm || shape.phone) continue;
        // Under, up through the surface, over, and back in.
        const every = 7.5;
        const t = clock % every;
        const pass = Math.floor(clock / every);
        const over = 1.5;
        if (t > over + 0.05) continue;
        const u = t / over;
        const way = pass % 2 ? -1 : 1;
        const x0 = leap - way * 26;
        const cx = x0 + way * u * 52;
        const up = Math.sin(u * Math.PI) * 66 - 18;
        const lean = Math.cos(u * Math.PI) * 0.8 * -way;
        const cy = at(0) - up * unit;
        if (
          Math.abs(up) < 5 &&
          !bits.some((b) => b.kind === "drop" && b.life > 1.2)
        )
          splash((cx * unit) / d, 0.6);
        p.drawPaint(sheet, cx * unit - w / 2, cy - h / 2, w, h, {
          tint: near,
          turn: lean,
          uv: uvOf(s, way < 0),
        });
        continue;
      }
      if (a.how === "glide") {
        if (calm) continue;
        const t = (clock * 0.055 + a.ft * 0.13) % 1;
        const way = s.faces === "left" ? -1 : 1;
        const cx =
          way > 0
            ? -60 + t * (shape.W + 120)
            : shape.W + 60 - t * (shape.W + 120);
        const bob = Math.sin(clock * 1.1) * 5 + Math.sin(t * Math.PI * 2) * 14;
        p.drawPaint(
          sheet,
          Math.round(cx * unit - w / 2),
          Math.round(y + bob * unit),
          w,
          h,
          {
            tint: near,
            turn: Math.sin(clock * 0.7) * 0.05,
            uv: uvOf(s, false),
          },
        );
        continue;
      }
      // It turns to look at him, and hops as he goes by.
      const by = Math.abs(eye - a.ft) < 70;
      if (by && !hops.has(a.key)) hops.set(a.key, clock);
      if (Math.abs(eye - a.ft) > VH) hops.delete(a.key);
      const since = clock - (hops.get(a.key) ?? -9);
      const wall = a.how !== "ledge";
      const jump =
        !calm && !wall && since < 0.75
          ? Math.abs(Math.sin((since / 0.75) * Math.PI * 2)) *
            7 *
            (1 - since / 0.75)
          : 0;
      const breath =
        !calm && !wall && Math.sin(clock * 2.1 + a.ft) > 0.55 ? 1 : 0;
      const left = man_ < x;
      const flip = s.faces === "front" ? false : (s.faces === "left") !== left;
      p.drawPaint(
        sheet,
        Math.round(x) * unit - Math.round(w / 2),
        y -
          h +
          unit * (wall ? s.h / 2 : 2) -
          Math.round(jump) * unit +
          breath * unit,
        w,
        h - breath * unit,
        {
          tint: near,
          uv: uvOf(s, side < 0 && s.faces === "front" ? false : flip),
        },
      );
    }
  }
  const base0 = () => Math.round((EYE + eye - TOP) * d);

  /* ---------------------------------------------------------- the hiker */

  let stride = 0;
  let flashAt = "";
  let step = 0;
  let stopped = 0;
  /** The row he last took a photo of. */
  let shot = -1;
  let shooting = 0;
  function pose(dt: number): void {
    const speed = Math.abs(vel);
    if (speed > 12) {
      stopped = 0;
      shooting = 0;
      // As fast as he can go, however fast the page does.
      stride += Math.min(speed / 22, 17) * dt * Math.sign(vel);
      step = ((Math.floor(stride) % STEPS) + STEPS) % STEPS;
      // Coming down that fast there's nothing to do but put your arms up.
      if (vel < -1800) step = clock % 0.3 < 0.15 ? POSE.cheer : POSE.cheer2;
      return;
    }
    stopped += dt;
    if (eye >= TOP - 1) step = clock % 0.7 < 0.35 ? POSE.cheer : POSE.cheer2;
    else if (shooting > 0) {
      shooting -= dt;
      step = POSE.camera;
    } else if (stopped > 0.25) {
      step = POSE.stand;
      if (stopped > 0.55 && !calm) {
        const i = rows.findIndex(
          (r) =>
            r.cards[0].photos.length &&
            eye < r.line + 90 &&
            eye > r.line - r.tall - 40,
        );
        if (i >= 0 && i !== shot && eye > -6) {
          shot = i;
          shooting = 1.1;
          step = POSE.camera;
          setTimeout(() => {
            if (shooting <= 0) return;
            flash.style.transform = flashAt;
            flash.classList.remove("is-on");
            void flash.offsetWidth;
            flash.classList.add("is-on");
            if (!isMuted()) stampSound();
          }, 380);
        }
      }
    }
  }
  function hiker(p: Picture, at: (ft: number) => number, near: RGB): void {
    if (!man) return;
    const x = trailAt(eye, shape);
    const kit = KITS.indexOf(kitAt(eye));
    const open = shape.phone || sideAt(eye) < 0.5;
    const flip = step === POSE.camera && !open;
    const [w, h] = [MAN.W * unit, MAN.H * unit];
    const u0 = (step * MAN.W) / (POSES * MAN.W);
    const u1 = ((step + 1) * MAN.W) / (POSES * MAN.W);
    const bob =
      kit === 0 && !calm ? Math.round(Math.sin(clock * 1.7) * 2) * unit : 0;
    p.drawPaint(
      man,
      Math.round(x) * unit - Math.round(w / 2) + unit,
      Math.round(at(eye)) - MAN.foot * unit + bob,
      w,
      h,
      {
        tint: near,
        uv: [
          flip ? u1 : u0,
          (kit * MAN.H) / (KITS.length * MAN.H),
          flip ? u0 : u1,
          ((kit + 1) * MAN.H) / (KITS.length * MAN.H),
        ],
      },
    );
    flashAt = `translate3d(${((x + (open ? 11 : -9)) * unit) / d}px,${EYE - 33 * shape.U}px,0)`;
  }

  /* ------------------------------------------------------- the panels */

  const LABELS: {
    el: HTMLElement;
    i: number;
    j: number;
    m: ViewInfo["marks"][number];
    on: boolean;
  }[] = [];
  STRETCHES.forEach((s, i) =>
    VIEWS[s.id].marks.forEach((m) => {
      const el = document.createElement("span");
      el.className = "ev-mark dl-px15";
      el.innerHTML = `<b></b><i></i>`;
      el.firstElementChild!.textContent = m.name;
      el.lastElementChild!.textContent = `${number(m.ft)} ft`;
      el.hidden = true;
      marks.append(el);
      LABELS.push({ el, i, j: m.layer, m, on: false });
    }),
  );
  const TENTS = CAMPS.filter((c) => c.name).map((c) => {
    const el = document.createElement("span");
    el.className = "ev-camp dl-px15";
    el.textContent = c.name!;
    el.hidden = true;
    marks.append(el);
    return { el, ft: c.ft, x: 0, on: false };
  });
  function label(): void {
    const now = stretchAt(eye);
    for (const l of LABELS) {
      let on = l.i === now && Math.abs(vel) < 2600;
      let x = 0;
      let y = 0;
      if (on) {
        x = (viewX(l.i) + l.m.x * viewUnit) / d;
        // The Potala stands on its mark, so its name goes over the roof.
        const over = l.m.name === "Potala Palace" ? SPRITES.potala.h - 14 : 0;
        y = (viewY(l.i, l.j) + (l.m.y - over) * viewUnit) / d;
        const { c, half } = spineAt(eye + EYE - y, shape);
        const clear = Math.abs(x / shape.U - c) > half + 10;
        const top = STRETCHES[l.i + 1]?.from ?? 1e9;
        const behind = cards.some((c) => {
          if (!c.on) return false;
          const top_ = EYE + eye - rows[c.row].line;
          return (
            x > c.x - 66 &&
            x < c.x + c.w + 66 &&
            y > top_ - 44 &&
            y < top_ + c.h + CAPTION + 54
          );
        });
        on =
          !behind &&
          clear &&
          x > 40 &&
          x < VW - 40 &&
          eye + EYE - y < top - 90 &&
          eye + EYE - y > STRETCHES[l.i].from - 400;
      }
      if (on !== l.on) {
        l.on = on;
        l.el.hidden = !on;
      }
      if (on)
        l.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
    }
    for (const t of TENTS) {
      const y = EYE + eye - t.ft;
      const on = y > 90 && y < VH - 70;
      if (on !== t.on) {
        t.on = on;
        t.el.hidden = !on;
      }
      if (on)
        t.el.style.transform = `translate3d(${t.x}px,${(Math.round(y * d) / d).toFixed(3)}px,0) translate(-50%,0)`;
    }
  }

  const heights = summits.summits as [string, number][];
  function whereAt(ft: number): string {
    if (ft >= TOP - 0.5) return "The top of Everest";
    if (Math.abs(ft) < 30) return "Sea level";
    for (const [name, h] of heights)
      if (Math.abs(h - ft) < 130) return `As high as ${name}`;
    let best = "";
    let near = 240;
    for (const c of cards) {
      const p = c.spots[c.shown];
      if (!p) continue;
      const off = Math.abs(p.ft - ft);
      if (off < near) [near, best] = [off, p.place];
    }
    if (best) return best;
    if (ft < 0) return "Below the sea";
    if (ft > 19000) return "The north side of Everest";
    return `${number(TOP - ft)} ft to go`;
  }

  let started = 0;
  let reached = false;
  let lowest = 0;
  let highest = 0;
  const said_: Record<string, string> = {};
  const say = (el: HTMLElement, key: string, text: string) => {
    if (said_[key] === text) return;
    said_[key] = text;
    write(el, text);
  };
  let ariaAt = 0;
  let thousand = 0;
  let wet = false;
  function panels(): void {
    const n = Math.round(eye);
    say(ftEl, "ft", number(n));
    say(whereEl, "where", whereAt(eye));
    const air = Math.round(airAt(eye) * 100);
    const h = hourAt(eye);
    const hour = Math.floor(h);
    const time = `${((hour + 11) % 12) + 1}:${String(Math.floor((h - hour) * 6) * 10).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
    say(
      airEl,
      "air",
      eye < -10
        ? `${number(-eye)} ft under · ${time}`
        : `${Math.round(degreesAt(eye))}°F · ${air}% of the air · ${time}`,
    );
    say(
      viewEl,
      "view",
      eye < -120 ? "Under Puget Sound" : STRETCHES[stretchAt(eye)].name,
    );
    knob.style.transform = `translate3d(0,${(((TOP - eye) / (TOP - LOW)) * railH).toFixed(1)}px,0)`;
    lowest = Math.min(lowest, eye);
    highest = Math.max(highest, eye);
    let got = 0;
    for (const ft of heightsOf)
      if (ft >= lowest - 20 && ft <= highest + 20) got++;
    say(seenEl, "seen", `${got} of ${heightsOf.length} photos`);
    const away = eye > 170 || eye < -120;
    root.classList.toggle("is-away", away);
    if (n > 90 && !started) started = performance.now();
    if (n < 40 && !reached) started = 0;
    const under = eye < -3;
    if (under !== wet) {
      wet = under;
      if (!calm && picture)
        splash(
          (trailAt(0, shape) * unit) / d,
          clamp(Math.abs(vel) / 500, 0.4, 1.4),
        );
    }
    const k = Math.floor(eye / 1000);
    if (k !== thousand) {
      if (climbing && k > thousand) tickSound(eye / TOP, true);
      thousand = k;
    }
    const done = eye >= TOP - 0.5;
    if (done !== root.classList.contains("is-done")) {
      root.classList.toggle("is-done", done);
      end.hidden = !done;
      if (done) {
        const secs = started
          ? Math.round((performance.now() - started) / 1000)
          : 0;
        if (!reached) {
          reached = true;
          took =
            secs < 3
              ? ""
              : secs < 60
                ? ` in ${secs} seconds`
                : ` in ${Math.floor(secs / 60)} min ${secs % 60} s`;
          doneSound();
        }
        write(tookEl, `${number(TOP)} ft${took}`);
        stop();
      } else write(said, "");
      word();
    }
    const t = performance.now();
    if (t > ariaAt) {
      ariaAt = t + 400;
      rail.setAttribute("aria-valuenow", String(n));
      rail.setAttribute("aria-valuetext", `${number(n)} feet, ${said_.where}`);
    }
  }
  let took = "";

  let railH = 1;
  function buildRail(): void {
    const y = (ft: number) => ((TOP - ft) / (TOP - LOW)) * 100;
    let html = "";
    for (const r of rows)
      html += `<s style="top:${y(r.line).toFixed(2)}%"></s>`;
    for (let k = 0; k <= 25000; k += 5000)
      html += `<b style="top:${y(k).toFixed(2)}%"><i>${number(k)}</i></b>`;
    ticks.innerHTML = html;
  }

  /* ------------------------------------------------------- climbing */

  let climbing = 0;
  let pos = 0;
  let fast = false;
  let glide: { a: number; b: number; t: number; d: number } | null = null;
  function word(): void {
    const w = root.classList.contains("is-done")
      ? "Back to the sea"
      : climbing && !glide
        ? "Stop"
        : "Climb";
    write(goWord, w);
    go.classList.toggle("is-on", climbing > 0 && !glide);
  }
  function pace(): number {
    // Slower past photos, quicker where there's only mountain.
    const near = rows.some(
      (r) =>
        r.cards[0].photos.length &&
        r.line > eye - VH * 0.3 &&
        r.line - r.tall < eye + VH * 0.42,
    );
    return (
      (fast ? (near ? 1500 : 3600) : near ? 250 : eye > 18600 ? 720 : 900) *
      clamp(VH / 800, 0.85, 1.3)
    );
  }
  function start(): void {
    if (climbing) return;
    pos = eye;
    climbing = 1;
    word();
    wake();
  }
  function stop(): void {
    if (climbing && Math.abs(TOP - window.scrollY - pos) > 0.5) scrollTo_(pos);
    climbing = 0;
    glide = null;
    fast = false;
    word();
  }
  const scrollTo_ = (ft: number) =>
    window.scrollTo({ top: TOP - ft, behavior: "instant" });
  function travel(ft: number, secs: number): void {
    stop();
    if (calm) {
      scrollTo_(ft);
      eye = ft;
      wake();
      return;
    }
    pos = eye;
    glide = { a: eye, b: ft, t: 0, d: secs };
    loadView(stretchAt(ft));
    climbing = 1;
    word();
    wake();
  }
  /** Reduced motion: each press goes straight to the next row up. */
  function hop(): void {
    const next =
      rows.map((r) => r.line - r.tall * 0.5).find((ft) => ft > eye + 40) ?? TOP;
    scrollTo_(Math.min(TOP, next));
    wake();
  }
  let speed = 0;
  function advance(dt: number): void {
    if (glide) {
      glide.t += dt;
      const u = clamp(glide.t / glide.d, 0, 1);
      const k = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
      pos = glide.a + (glide.b - glide.a) * k;
      if (u >= 1) stop();
    } else {
      const goal = pace();
      speed += (goal - speed) * (1 - Math.exp(-dt * (goal > speed ? 5 : 7)));
      // The last feet go slowly.
      if (TOP - pos < 900) speed = Math.min(speed, 60 + (TOP - pos) * 0.95);
      pos = Math.min(TOP, pos + speed * dt);
      if (pos >= TOP) stop();
    }
    // Moving the page's own scroll makes the browser lay the page out, so it
    // follows a few frames behind and catches up when he stops.
    if (!climbing || Math.abs(TOP - window.scrollY - pos) > (glide ? 6000 : 90))
      scrollTo_(pos);
  }

  let press: "go" | "stop" | "hold" | "sea" | "hop" | null = null;
  let holdT = 0;
  function down(): void {
    unlockSound();
    if (root.classList.contains("is-done")) press = "sea";
    else if (calm) press = "hop";
    else {
      press = climbing && !glide ? "stop" : "go";
      if (press === "go") {
        if (glide) stop();
        speed = 0;
        start();
      }
      holdT = window.setTimeout(() => {
        press = "hold";
        if (!climbing) start();
        fast = true;
      }, 280);
    }
  }
  function up(cancel = false): void {
    clearTimeout(holdT);
    const was = press;
    press = null;
    if (was === "sea" && !cancel) {
      reached = false;
      started = 0;
      travel(0, 3.4);
    } else if (was === "hop" && !cancel) hop();
    else if (was === "hold") fast = false;
    else if (was === "stop") stop();
  }
  go.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    go.setPointerCapture(e.pointerId);
    go.classList.add("is-down");
    down();
  });
  for (const [name, cancel] of [
    ["pointerup", false],
    ["pointercancel", true],
  ] as const)
    go.addEventListener(name, () => {
      go.classList.remove("is-down");
      if (press) up(cancel);
    });
  go.addEventListener("contextmenu", (e) => e.preventDefault());
  // A screen reader's press arrives as a click with no pointer behind it.
  go.addEventListener("click", (e) => {
    if (e.detail === 0 && !press) {
      down();
      up();
    }
  });
  const viewing = () => document.querySelector(".pswp") !== null;
  window.addEventListener("keydown", (e) => {
    if (viewing()) wake();
    if (viewing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const on = (e.target as HTMLElement).closest?.("button,a,[role=slider]");
    if (
      (e.key === " " && (!on || on === go)) ||
      (e.key === "Enter" && on === go)
    ) {
      e.preventDefault();
      if (!e.repeat && !press) {
        go.classList.add("is-down");
        down();
      }
      return;
    }
    if (on === rail) return;
    const by = {
      ArrowUp: 130,
      ArrowDown: -130,
      PageUp: VH * 0.8,
      PageDown: -VH * 0.8,
    }[e.key];
    if (by) {
      e.preventDefault();
      if (climbing) stop();
      window.scrollBy({ top: -by, behavior: "instant" });
      wake();
    } else if (e.key === "Home" || e.key === "End") {
      // Home is where you set out from, End is the top.
      e.preventDefault();
      travel(e.key === "Home" ? 0 : TOP, 3);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (press && (e.key === " " || e.key === "Enter")) {
      e.preventDefault();
      go.classList.remove("is-down");
      up();
    }
  });
  window.addEventListener("pointerup", () => viewing() && wake());
  window.addEventListener("wheel", () => climbing && stop(), { passive: true });
  window.addEventListener(
    "touchstart",
    (e) => {
      if (climbing && !go.contains(e.target as Node)) stop();
    },
    { passive: true },
  );
  window.addEventListener("blur", () => press && up(true));

  let dragging = false;
  const drag = (e: PointerEvent) => {
    const r = rail.getBoundingClientRect();
    scrollTo_(TOP - clamp((e.clientY - r.top) / r.height, 0, 1) * (TOP - LOW));
    wake();
  };
  rail.addEventListener("pointerdown", (e) => {
    stop();
    dragging = true;
    rail.setPointerCapture(e.pointerId);
    drag(e);
  });
  rail.addEventListener("pointermove", (e) => dragging && drag(e));
  for (const n of ["pointerup", "pointercancel"])
    rail.addEventListener(n, () => (dragging = false));
  rail.addEventListener("keydown", (e) => {
    const by = {
      ArrowUp: 100,
      ArrowRight: 100,
      ArrowDown: -100,
      ArrowLeft: -100,
      PageUp: 1000,
      PageDown: -1000,
    }[e.key];
    if (by) {
      e.preventDefault();
      stop();
      window.scrollBy({ top: -by, behavior: "instant" });
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      stop();
      scrollTo_(e.key === "End" ? TOP : LOW);
    }
    wake();
  });

  // Tab goes up the cliff: a photo off the screen brings the page to it.
  board.addEventListener("focusin", (e) => {
    const c = cards.find((q) => q.el.contains(e.target as Node));
    if (!c || !(e.target as HTMLElement).matches(":focus-visible")) return;
    const r = rows[c.row];
    const y = EYE + eye - r.line;
    if (y < 70 || y + c.h + CAPTION > VH - 40)
      travel(clamp(r.line - c.h * 0.45, LOW, TOP), 0.5);
  });

  copy.addEventListener("click", async () => {
    const text = `I climbed from the sea to the top of Everest past Truman's photos: 29,032 ft${took}, one pixel to the foot. ${location.origin}${location.pathname}`;
    let ok = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
    }
    write(
      said,
      ok ? "Copied. Send it to someone." : "Couldn't copy. Please try again.",
    );
  });

  /* ------------------------------------------------------ every frame */

  let raf = 0;
  let last = 0;
  let idle = 0;
  /** Something new to show since the last time it was drawn. */
  let fresh = true;
  function wake(): void {
    idle = 0;
    fresh = true;
    if (!raf && ready) raf = requestAnimationFrame(tick);
  }
  window.addEventListener("scroll", wake, { passive: true });

  /**
   * Behind the photo viewer, go to whichever photo it's on (it keeps the
   * number in the address), so closing it lands on that print.
   */
  let viewed = "";
  function follow(): void {
    const n = /^#photo-(\d+)$/.exec(location.hash)?.[1] ?? "";
    if (n === viewed) return;
    const first = viewed === "";
    viewed = n;
    const links = board.querySelectorAll<HTMLElement>("a[data-pswp-width]");
    const link = links[Number(n) - 1];
    const f = link?.closest<HTMLElement>("[data-ev-photo]");
    const c = f && cards.find((q) => q.photos.includes(f));
    // The one just pressed is already here.
    if (!f || !c || (first && c.near)) return;
    face(c, c.photos.indexOf(f));
    c.turnAt = clock + 6;
    const r = rows[c.row];
    const y = EYE + eye - r.line;
    if (y > 96 && y + c.h + CAPTION < VH - 60) return;
    stop();
    eye = clamp(r.line - c.h * 0.45, LOW, TOP);
    vel = 0;
    scrollTo_(eye);
  }

  let skipped = 0;
  function tick(now: number): void {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - (last || now - 16)) / 1000);
    if (viewing()) follow();
    else viewed = "";
    const still =
      !climbing &&
      Math.abs(TOP - window.scrollY - eye) < 0.05 &&
      Math.abs(vel) < 1 &&
      !moving &&
      !bits.length;
    // Standing still, the picture only needs to breathe.
    if (still && !arrived.length && !coming.length && !waiting) {
      // Under the card's opening scene it holds still, once it's drawn.
      if (covered() && !fresh) {
        last = now;
        return;
      }
      if (!fresh) idle += dt;
      if (calm && idle > 0.4 && !viewing()) {
        cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
        return;
      }
      if ((skipped += now - last) < (viewing() ? 120 : 45)) {
        last = now;
        return;
      }
    }
    const step_ = still ? Math.min(0.1, (skipped || dt * 1000) / 1000) : dt;
    skipped = 0;
    last = now;
    clock += calm ? 0 : step_;
    const was = eye;
    if (climbing) {
      advance(dt);
      eye = pos;
    } else {
      const goal = clamp(TOP - window.scrollY, LOW, TOP);
      eye = calm ? goal : eye + (goal - eye) * (1 - Math.exp(-dt * 15));
      if (Math.abs(goal - eye) < 0.05) eye = goal;
    }
    const v = dt > 0 ? (eye - was) / dt : 0;
    vel += (v - vel) * (1 - Math.exp(-dt * 18));
    takeIn(Math.abs(vel) > 200 ? 3 : 6);
    coming.shift()?.();
    pose(dt);
    want();
    draw(step_);
    placeCards(dt);
    label();
    panels();
    if (now > viewsAt && !covered() && (settled || Math.abs(vel) > 40)) {
      viewsAt = now + 300;
      const i = stretchAt(eye);
      loadView(i + 1);
      if (i > 0) loadView(i - 1);
    }
  }
  /** When to fetch the views either side: once this one has been up a moment. */
  let viewsAt = performance.now() + 1200;
  let ready = false;

  function setUp(): void {
    d = window.devicePixelRatio || 1;
    VW = root.clientWidth;
    VH = root.clientHeight;
    // Read before anything below changes the page, so it's laid out once.
    railH = rail.clientHeight;
    const inner = window.innerHeight;
    const phone = VW < 760;
    let css = 2;
    if (!phone) while (VW / css > 820 || VH / css > 500) css++;
    unit = Math.max(1, Math.round(css * d));
    const U = unit / d;
    // A phone sees more of each view, in finer pixels: it's far away.
    viewUnit = phone ? Math.max(1, Math.round(unit * 0.6)) : unit;
    while (views.W * viewUnit < VW * d) viewUnit++;
    shape = { W: Math.ceil(VW / U), H: Math.ceil(VH / U), U, phone };
    frame = { VW, VH, shape };
    EYE = Math.round(VH * (phone ? 0.57 : 0.55));
    root.style.setProperty("--eye", `${EYE}px`);
    tall.style.height = `${TOP - LOW + inner}px`;
    picture?.resize(Math.round(VW * d), Math.round(VH * d));
    hangAll();
    perches = ANIMALS.map((a) => {
      const s = SPRITES[a.key];
      const at = perchOf(a, s.w, shape);
      const { c, half } = spineAt(a.ft, shape);
      const seed = (a.ft * 7) % 11;
      const x =
        a.how === "wall"
          ? c + (shape.phone ? 14 : (seed > 5 ? 1 : -1) * half * 0.52)
          : a.how === "floor"
            ? shape.W * 0.64
            : at.x;
      return { a, s, x, row: at.row, side: at.side, out: at.out };
    });
    for (const t of TENTS) {
      const { c, half } = spineAt(t.ft, shape);
      const side = phone || sideAt(t.ft) < 0.5 ? 1 : -1;
      t.x = Math.round((c + side * (half + (phone ? 16 : 28))) * U);
    }
    const sea = rows.find((r) => r.line > 0 && r.line < 300);
    const shore = spineAt(0, shape);
    leap = (shore.c + shore.half + (sea ? sea.cards[0].x / U : shape.W)) / 2;
    turn++;
    for (const [key, t] of art)
      if (!key.startsWith("cloud")) {
        picture?.drop(t);
        art.delete(key);
      }
    arrived = [];
    lastWant = "";
    puffs = floats();
    ask({
      type: "shape",
      turn,
      shape,
      lines,
      perches: ANIMALS.filter((a) => a.how === "ledge").map((a) =>
        perchOf(a, SPRITES[a.key].w, shape),
      ),
    });
    if (!man) ask({ type: "paint", jobs: [{ kind: "man", k: 0 }] });
    buildRail();
    coloured = 1e9;
  }

  setUp();
  // Coming back to the page, or reloading it, carries on from the same height.
  const hash = /^#(-?\d+)$/.exec(location.hash);
  const came = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  const was_ = (history.state as { climb?: number } | null)?.climb;
  if (hash) eye = clamp(Number(hash[1]), LOW, TOP);
  else if (typeof was_ === "number" && came && came.type !== "navigate")
    eye = clamp(was_, LOW, TOP);
  window.addEventListener("pagehide", () =>
    history.replaceState({ ...history.state, climb: Math.round(eye) }, ""),
  );
  lowest = highest = eye;
  scrollTo_(eye);
  ready = true;
  loadView(stretchAt(eye));
  wake();
  root.classList.add("is-ready");

  /** The strip a phone's address bar covers, which the keys stay above. */
  function foot(): void {
    root.style.setProperty(
      "--foot",
      `${Math.max(0, root.clientHeight - window.innerHeight)}px`,
    );
  }
  foot();

  let resizeT = 0;
  window.addEventListener("resize", () => {
    foot();
    clearTimeout(resizeT);
    resizeT = window.setTimeout(() => {
      // A phone's address bar sliding away isn't a new screen.
      if (
        root.clientWidth === VW &&
        Math.abs(root.clientHeight - VH) < (shape.phone ? 140 : 1)
      )
        return;
      const keep = eye;
      stop();
      setUp();
      eye = keep;
      scrollTo_(eye);
      wake();
    }, 120);
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) wake();
  });

  if (import.meta.env.DEV || location.search.includes("climb"))
    Object.assign(window, {
      __climb: {
        get eye() {
          return eye;
        },
        to(ft: number) {
          stop();
          scrollTo_(ft);
          eye = ft;
          vel = 0;
          wake();
        },
        get painted() {
          return arrived.length === 0 && lastWant === "";
        },
        travel,
        rows: () => rows,
        set clock(t: number) {
          clock = t;
        },
      },
    });
}
