/**
 * Fishing one of the waters: a bank with the real view across it, one key,
 * and whatever lives there. Press to cast (hold to throw further), wait for
 * the rod tip to dip, press again, and it's on.
 *
 * The bank is painted once (fishing-bank.ts) on a canvas that never changes.
 * Everything that moves goes on a second one over it at the screen's own
 * resolution: him, his rod and line, the fish, the splashes and the catch.
 * The rules are in fishing-game.ts.
 *
 * Everything is timed on the toy's own clock, which only runs while frames
 * do. A stall or a hidden tab never eats into the time you have to press.
 */
import { covered, whenUncovered } from "../covered";
import { prefersReducedMotion, stamp } from "../motion";
import { ANGLER, GRIP, POSES, drawAngler, type Pose } from "./fishing-angler";
import {
  layBank,
  paintBank,
  standAt,
  surfaceOf,
  waterFor,
  type Lay,
  type Pixels,
  type RGB,
  type View,
} from "./fishing-bank";
import {
  BANKS,
  VIEW,
  VIEWS,
  WATERS,
  viewUrl,
  type Bank,
  type FishingWater,
} from "./fishing-banks";
import {
  fightAt,
  fightTime,
  inches,
  judge,
  keepCaught,
  lengthOf,
  odds,
  pickFish,
  planVisit,
  readCaught,
  turnsAway,
  type Visit,
} from "./fishing-game";
import {
  dropAt,
  ringAt,
  ringPixels,
  splashDrops,
  type Drop,
} from "./fishing-leap";
import {
  playCue,
  setSound,
  soundOn,
  stopReel,
  wakeSound,
} from "./fishing-sound";
import { FISH, FISH_BY_ID } from "./fishing-species";
import { drawFish, fishCanvas, loadFish } from "./fishing-sprites";
import { mix } from "./real-view";

/** One of my catches, as Fishing.astro builds it. */
export interface Catch {
  fish: string;
  state: string;
  where: string;
  when: string;
  src: string;
  focus: string;
  /** Wider than it's tall, so it gets a wider place on the card. */
  wide: boolean;
  alt: string;
  /** The gallery's link to it, which the lightbox opens. */
  href: string;
}

type Mode =
  | "ready"
  | "aim"
  | "fly"
  | "sink"
  | "work"
  | "bite"
  | "fight"
  | "land"
  | "caught"
  | "miss";

const KIND: Record<string, string> = {
  lake: "Lake",
  river: "River",
  sound: "Saltwater",
};
const KEY: Record<Mode, string> = {
  ready: "Cast",
  aim: "Let go",
  fly: "Wait...",
  sink: "Wait...",
  work: "Wait...",
  bite: "Now",
  fight: "Reeling...",
  land: "Reeling...",
  caught: "Let it go",
  miss: "Cast again",
};
/** A full throw, held this long. */
const HOLD = 0.85;
/** How long a bank waits for its view. */
const LATE_MS = 2500;
/** Swimming poses for one fish. */
const BEATS = 8;

interface Swimmer {
  id: string;
  len: number;
  x: number;
  y: number;
  /** Which way it faces, and how far it is through turning round. */
  dir: -1 | 1;
  turn: number;
  /** How well you can make it out, 0 to 1. */
  seen: number;
  beat: number;
  pace: number;
  tilt: number;
  vx: number;
  vy: number;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const css = (c: RGB, a = 1) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
/** Changes the words without putting a new node in the page, which would restyle all of it. */
function write(el: HTMLElement, text: string): void {
  const node = el.firstChild;
  if (node instanceof Text) {
    if (node.data !== text) node.data = text;
  } else el.textContent = text;
}

/** The panoramas' bytes, kept once read. */
const views = new Map<string, Promise<View | null>>();
function loadView(id: string): Promise<View | null> {
  const url = viewUrl(id);
  if (!url) return Promise.resolve(null);
  let got = views.get(id);
  if (!got) {
    got = (async () => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = VIEW.width;
      c.height = VIEW.height;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, c.width, c.height);
      return { ...VIEW, bytes: data, stride: 4, kinds: VIEWS[id].kinds };
    })();
    got.catch(() => views.delete(id));
    views.set(id, got);
  }
  return got.catch(() => null);
}

const need = <T extends HTMLElement>(root: HTMLElement, name: string): T => {
  const el = root.querySelector<T>(`[data-bank-${name}]`);
  if (!el) throw new Error(`fishing: no ${name}`);
  return el;
};
/**
 * A turn for everything else, once the next frame is out. If frames stop
 * coming it carries on without one, so a bank can't get stuck half painted.
 */
const breathe = () =>
  new Promise<void>((r) => {
    setTimeout(r, document.hidden ? 0 : 150);
    if (!document.hidden) requestAnimationFrame(() => setTimeout(r, 0));
  });

export interface Toy {
  /** Fetch what a water needs, ahead of a tap that looks likely. */
  warm(id: string): void;
  /** Paint a water's bank and show it. False if another was asked for meanwhile. */
  open(id: string, show: () => void): Promise<boolean>;
  close(): void;
}

export function initCast(root: HTMLElement, onClose: () => void): Toy {
  const frame = need(root, "frame");
  const back = need<HTMLCanvasElement>(root, "back");
  const live = need<HTMLCanvasElement>(root, "live");
  const key = need<HTMLButtonElement>(root, "key");
  const say = need(root, "say");
  const card = need(root, "card");
  const slot = need(root, "slot");
  const mark = need(root, "mark");
  const photo = need<HTMLButtonElement>(root, "photo");
  const photoBy = need(root, "photo-by");
  const list = need(root, "list");
  const said = need(root, "live-text");
  const ctx = live.getContext("2d")!;
  const catches = JSON.parse(root.dataset.catches ?? "[]") as Catch[];
  const isDark = () => document.documentElement.classList.contains("dark");
  const caught = readCaught(FISH.map((f) => f.id));

  let water: FishingWater = WATERS["small-river"];
  let bank: Bank = BANKS["small-river"];
  let lay: Lay = layBank(10, 10, false);
  let shades: RGB[] = [];
  let glow = "";
  let dark = false;
  let open = false;
  let job = 0;

  /* --------------------------------------------------------- the frame */

  /** CSS px to a scene px, and device px to one. */
  let unit = 3;
  let S = 3;
  function measure(): { W: number; H: number } {
    const d = window.devicePixelRatio || 1;
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    S = Math.max(1, Math.round((w < 700 ? 2 : w < 1500 ? 3 : 4) * d));
    unit = S / d;
    return { W: Math.ceil(w / unit), H: Math.ceil(h / unit) };
  }
  const scaled = () => (lay.W < 260 ? 0.86 : 1);

  let painted = "";
  async function paint(mine: number): Promise<boolean> {
    const { W, H } = measure();
    dark = isDark();
    const next = [water.id, W, H, S, dark].join();
    if (painted === next) return true;
    // A view that's slow to come doesn't hold the bank up: it's painted
    // without one, and again once it's in.
    const coming = loadView(water.id);
    const view = await Promise.race([
      coming,
      new Promise<"late">((r) => setTimeout(() => r("late"), LATE_MS)),
    ]);
    if (view === "late")
      void coming.then((v) => {
        if (!v || !open || !painted.startsWith(`${next},`)) return;
        painted = "";
        again();
      });
    await loadFish();
    if (mine !== job) return false;
    const l = layBank(W, H, Boolean(bank.dock));
    const f: Pixels = { W, H, d: new Uint8ClampedArray(W * H * 4) };
    let since = performance.now();
    for (const _ of paintBank(
      f,
      l,
      bank,
      view === "late" ? null : view,
      dark,
    )) {
      if (performance.now() - since < 7) continue;
      await breathe();
      if (mine !== job) return false;
      since = performance.now();
    }
    await breathe();
    if (mine !== job) return false;
    lay = l;
    painted = view === "late" ? `${next},late` : next;
    shades = waterFor(bank, dark);
    glow = css(
      mix(
        surfaceOf(bank, dark),
        dark ? [170, 195, 230] : [255, 255, 255],
        dark ? 0.3 : 0.6,
      ),
    );
    back.width = W;
    back.height = H;
    back
      .getContext("2d")!
      .putImageData(new ImageData(f.d as ImageDataArray, W, H), 0, 0);
    back.style.width = `${W * unit}px`;
    back.style.height = `${H * unit}px`;
    live.width = W * S;
    live.height = H * S;
    live.style.width = `${W * unit}px`;
    live.style.height = `${H * unit}px`;
    poses.clear();
    frames.clear();
    chores.length = 0;
    const was = card.hidden;
    card.hidden = false;
    place = slotAt();
    card.hidden = was;
    // His poses, so the first cast has nothing to draw for the first time.
    for (const p of POSES) angler(p);
    setGlints();
    return true;
  }

  /* ------------------------------------------------------------ sprites */

  const poses = new Map<Pose, HTMLCanvasElement>();
  function angler(p: Pose): HTMLCanvasElement {
    let cv = poses.get(p);
    if (!cv) {
      const f: Pixels = {
        W: ANGLER.W,
        H: ANGLER.H,
        d: new Uint8ClampedArray(ANGLER.W * ANGLER.H * 4),
      };
      drawAngler(f, p, Boolean(bank.fly), dark);
      cv = document.createElement("canvas");
      cv.width = f.W;
      cv.height = f.H;
      cv.getContext("2d")!.putImageData(
        new ImageData(f.d as ImageDataArray, f.W, f.H),
        0,
        0,
      );
      poses.set(p, cv);
    }
    return cv;
  }

  type Look = "air" | "lit" | "shape";
  const frames = new Map<string, HTMLCanvasElement>();
  /** One beat of a fish swimming, facing left: its tail sweeps away and back, and the rest follows a little. */
  function swim(
    id: string,
    len: number,
    beat: number,
    look: Look,
  ): HTMLCanvasElement | null {
    const at = `${id}|${len}|${beat}|${look}`;
    let cv = frames.get(at);
    if (cv) return cv;
    const img = fishCanvas(id, len, len > 34 ? 9 : 6);
    if (!img) return null;
    cv = document.createElement("canvas");
    const w = img.width;
    const h = img.height;
    cv.width = w;
    cv.height = h + 6;
    const c = cv.getContext("2d")!;
    const t = (beat / BEATS) * Math.PI * 2;
    const reach = Math.max(0.7, len / 34);
    // Where the tail starts to fold, and how much shorter it looks folded.
    const fold = Math.floor(w * 0.68);
    const short = 1 - 0.26 * (0.5 + 0.5 * Math.sin(t - 0.6));
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const dy = Math.round(
        Math.sin(t - u * 3.4) * Math.max(0, u - 0.3) ** 1.4 * 2.6 * reach,
      );
      const to = x < fold ? x : Math.round(fold + (x - fold) * short);
      c.drawImage(img, x, 0, 1, h, to, 3 + dy, 1, h);
    }
    if (look !== "air") {
      c.globalCompositeOperation = "source-atop";
      const tint =
        look === "lit"
          ? mix(shades[1], shades[2], 0.6)
          : mix(shades[5], shades[4], 0.35);
      c.fillStyle = css(tint, look === "lit" ? 0.2 : 0.96);
      c.fillRect(0, 0, w, h + 6);
      if (dark && look === "lit") {
        c.fillStyle = "rgba(8,18,44,0.1)";
        c.fillRect(0, 0, w, h + 6);
      }
    } else if (dark) {
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = "rgba(10,20,48,0.16)";
      c.fillRect(0, 0, w, h + 6);
    }
    frames.set(at, cv);
    return cv;
  }
  const spin = document.createElement("canvas");
  const sctx = spin.getContext("2d")!;
  /** Turned on the art's own grid, so its pixels stay square. */
  function turned(img: HTMLCanvasElement, angle: number): number {
    const D = 2 * Math.ceil(Math.hypot(img.width, img.height) / 2) + 2;
    if (spin.width < D) spin.width = spin.height = D;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, spin.width, spin.height);
    sctx.imageSmoothingEnabled = false;
    sctx.translate(D / 2, D / 2);
    sctx.rotate(angle);
    sctx.drawImage(img, -img.width / 2, -img.height / 2);
    return D;
  }
  /** Whole device px, so a slow fish glides without shimmering. */
  const snap = (v: number) => Math.round(v * S) / S;
  function drawSprite(
    img: HTMLCanvasElement,
    x: number,
    y: number,
    angle: number,
    wide: number,
    alpha: number,
    scale = 1,
  ): void {
    if (alpha <= 0.01) return;
    let src: CanvasImageSource = img;
    let w = img.width;
    let h = img.height;
    if (Math.abs(angle) > 0.05) {
      w = h = turned(img, angle);
      src = spin;
    }
    ctx.globalAlpha = alpha;
    ctx.save();
    ctx.translate(snap(x), snap(y));
    ctx.scale(wide * scale, scale);
    ctx.drawImage(
      src,
      0,
      0,
      w,
      h,
      -Math.round(w / 2),
      -Math.round(h / 2),
      w,
      h,
    );
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawSwimmer(s: Swimmer): void {
    if (s.seen <= 0) return;
    const beat = calm ? 0 : Math.floor(s.beat) % BEATS;
    // Art faces left. Turning round, it narrows and comes back the other way.
    const wide =
      -s.dir *
      (s.turn < 0.5 ? -1 : 1) *
      Math.max(0.18, Math.abs(1 - s.turn * 2));
    const face = s.turn < 0.5 ? s.dir : (-s.dir as -1 | 1);
    const w = face === -1 ? Math.abs(wide) : -Math.abs(wide);
    const angle = clamp(s.tilt, -0.9, 0.9);
    const shape = swim(s.id, s.len, beat, "shape");
    const lit = swim(s.id, s.len, beat, "lit");
    if (!shape || !lit) return;
    const clear = smooth(0.4, 0.95, s.seen);
    if (clear < 1)
      drawSprite(shape, s.x, s.y, angle, w, Math.min(1, s.seen * 1.7) * 0.8);
    drawSprite(lit, s.x, s.y, angle, w, clear);
  }

  /* -------------------------------------------------------- what moves */

  let calm = prefersReducedMotion();
  let mode: Mode = "ready";
  /** The toy's clock, s, and when this mode began. */
  let clock = 0;
  let since = 0;
  let power = 0;
  let casts = 0;
  let early = 0;
  let last: string | null = null;

  /** The rod: its angle (up is positive, 0 is straight out) and how bent it is. */
  let rodA = 0.95;
  let bend = 0.06;
  const lure = { x: 0, y: 0, vy: 0, seed: 0 };
  let castFrom = { x: 0, y: 0 };
  let castTo = 0;
  let deep = 0;
  let nudge = 0;

  let fish: Swimmer | null = null;
  let plan: Visit | null = null;
  /** When it shows up, when it stops following, and when it bit. */
  let shows = 0;
  let decides = 0;
  let bitAt = -1;
  let away = false;
  let hookAt = { x: 0, y: 0 };
  const others: Swimmer[] = [];
  const leaving: { s: Swimmer; born: number }[] = [];
  /** The catch in the air, on its way to the card or back to the water. */
  let air: {
    id: string;
    len: number;
    big: number;
    born: number;
    from: { x: number; y: number };
    to: { x: number; y: number };
    time: number;
    out: boolean;
    done: boolean;
  } | null = null;

  const rings: {
    x: number;
    born: number;
    delay: number;
    life: number;
    reach: number;
  }[] = [];
  const drops: { x: number; y: number; born: number; d: Drop }[] = [];
  let glints: { x: number; y: number; w: number; k: number }[] = [];
  let motes: { x: number; y: number; k: number }[] = [];

  function setGlints(): void {
    glints = [];
    const { W, line, horizon } = lay;
    for (let k = 0; k < W / 5; k++) {
      const near = Math.random() ** 0.8;
      const x = Math.floor(Math.random() * W);
      const y = Math.round(horizon + 2 + near * (line - horizon - 3));
      if (y <= lay.edge[x] + 1 || (x < lay.shore + 8 && y > lay.ground - 4))
        continue;
      glints.push({
        x,
        y,
        w: 2 + Math.round(near * 7 * Math.random() + near * 2),
        k: Math.random() * 6.3,
      });
    }
    motes = Array.from({ length: Math.round(W / 14) }, () => ({
      x: lay.shore + Math.random() * (W - lay.shore),
      y: line + 6 + Math.random() * (lay.bed - line - 12),
      k: Math.random() * 6.3,
    }));
  }

  const swimmer = (
    id: string,
    x: number,
    y: number,
    dir: -1 | 1,
    small = 1,
  ): Swimmer => ({
    id,
    len: lengthOf(id, scaled() * small),
    x,
    y,
    dir,
    turn: 0,
    seen: 0,
    beat: Math.random() * BEATS,
    pace: 1,
    tilt: 0,
    vx: 0,
    vy: 0,
  });
  /** A few of what lives here, going about their day in the deep. */
  function stock(): void {
    others.length = 0;
    const { W, shore, line, bed } = lay;
    const pool = [...water.species]
      .sort((a, b) => inches(a) - inches(b))
      .slice(0, 4);
    const n = W < 260 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const s = swimmer(
        pool[i % pool.length],
        shore + 60 + ((i + 0.15 + Math.random() * 0.7) / n) * (W - shore - 80),
        line + (bed - line) * (0.52 + 0.14 * i),
        dir,
        0.8,
      );
      s.seen = 0.3 - i * 0.05;
      s.pace = 5 + Math.random() * 5;
      others.push(s);
    }
  }

  const go = (m: Mode) => {
    mode = m;
    since = clock;
    write(key, KEY[m]);
    key.classList.toggle(
      "btn-ink",
      m === "ready" ||
        m === "aim" ||
        m === "bite" ||
        m === "caught" ||
        m === "miss",
    );
    key.classList.toggle("is-now", m === "bite");
  };
  const tell = (text: string) => {
    said.textContent = text;
  };
  /** Words on a scrap of paper, over a spot in the scene. */
  function note(text: string, x: number, y: number): void {
    write(say, text);
    say.hidden = false;
    const w = say.offsetWidth;
    const h = say.offsetHeight;
    const px = clamp(x * unit - w / 2, 10, frame.clientWidth - w - 10);
    const py = clamp(y * unit - h, 62, frame.clientHeight - h - 70);
    say.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px)`;
    if (!calm)
      say.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 160,
        easing: "ease-out",
      });
  }
  const hush = () => {
    if (!say.hidden) say.hidden = true;
  };

  function splash(x: number, count: number, strength: number, lean = 0): void {
    if (calm) return;
    const c = [
      css(shades[0]),
      glow,
      css(mix(shades[0], [255, 255, 255], 0.7)),
      glow,
    ];
    for (const d of splashDrops(count, strength, lean, c))
      drops.push({ x, y: lay.line, born: clock, d });
  }
  const ring = (x: number, reach: number, life = 0.8, delay = 0) => {
    if (!calm) rings.push({ x, born: clock, delay, life, reach });
  };

  /* --------------------------------------------------- the rod and line */

  const rodLong = () => (bank.fly ? 50 : 40) * scaled();
  let pose: Pose = "rest";
  const grip = () => ({
    x: standAt(lay) + GRIP[pose][0],
    y: lay.ground + GRIP[pose][1] + 2,
  });
  /** The rod's points from the grip to the tip. */
  function rod(): [number, number][] {
    const g = grip();
    const long = rodLong();
    const n = 16;
    const out: [number, number][] = [[g.x, g.y]];
    let { x, y } = g;
    for (let i = 1; i <= n; i++) {
      const a = rodA - bend * (i / n) ** 1.7 * 1.9;
      x += (Math.cos(a) * long) / n;
      y -= (Math.sin(a) * long) / n;
      out.push([x, y]);
    }
    return out;
  }
  const tipOf = (pts: [number, number][]) => ({
    x: pts[pts.length - 1][0],
    y: pts[pts.length - 1][1],
  });

  /* ---------------------------------------------------------- presses */

  let held = false;
  function press(): void {
    if (!open || held) return;
    held = true;
    wakeSound();
    if (mode === "ready" || mode === "miss") {
      hush();
      power = 0;
      reelIn(true);
      go("aim");
    } else if (mode === "caught") release();
    else if (mode === "work") {
      if (fish) spook();
      else {
        // Nothing's there yet, so it's only a twitch of the lure.
        nudge = 1;
        ring(lineAt().x, 7, 0.5);
        shows = Math.min(shows, clock + 0.6);
        if (casts <= 2 && !early)
          note("Wait for the rod tip to dip.", lure.x, lay.line - 8);
      }
    } else if (mode === "bite") {
      if (judge(clock - bitAt, plan!.window) === "on") hook();
    }
  }
  function lift(): void {
    if (!held) return;
    held = false;
    if (mode === "aim") fling();
  }
  /** The finger slid off to scroll the page: no cast. */
  function drop(): void {
    if (!held) return;
    held = false;
    if (mode === "aim") go("ready");
  }

  function fling(): void {
    const p = Math.min(1, (clock - since) / HOLD);
    power = p < 0.16 ? 0 : p;
    casts++;
    pose = "throw";
    go("fly");
    const { W, shore } = lay;
    const near = shore + (W - shore) * (0.42 + Math.random() * 0.06);
    const far = W - Math.max(26, W * 0.13);
    castTo = near + (far - near) * power;
    castFrom = { ...lure };
    playCue("cast");
    tell("Cast. Wait for the rod tip to dip.");
  }

  /** Puts the lure back on the rod tip, at once when the next cast needs it. */
  let reelT = -1;
  let reelFrom = { x: 0, y: 0 };
  function reelIn(now = false): void {
    if (now) {
      reelT = -1;
      return;
    }
    reelT = clock;
    reelFrom = { x: lure.x, y: lure.y };
  }

  function visit(): void {
    const { W, bed, shore } = lay;
    const far = clamp((lure.x - shore) / (W - shore), 0, 1);
    const id = pickFish(odds(water.species, far, caught, last));
    last = id;
    away = turnsAway(id);
    plan = planVisit(id, caught.size === 0 && casts <= 2, calm);
    // Coming to a cast that's sat a while, a fish shows up either way.
    shows = clock + plan.wait;
    const len = lengthOf(id, scaled());
    fish = null;
    pendingFish = swimmer(
      id,
      Math.min(W + len * 0.5, lure.x + len / 2 + 88),
      Math.min(bed - 8, lure.y + (bed - lure.y) * 0.6),
      -1,
    );
    for (let i = 0; i < BEATS; i++)
      for (const look of ["shape", "lit"] as const)
        chores.push(() => swim(id, len, i, look));
    // Its photo, if I've had one, is in by the time the fish is.
    const mine = mineOf(id);
    if (mine) {
      const img = photo.querySelector("img")!;
      img.src = mine.src;
      void img.decode().catch(() => {});
    }
  }
  let pendingFish: Swimmer | null = null;

  /** My photo of one, from this water's state if there is one. */
  function mineOf(id: string): Catch | null {
    const all = catches.filter((c) => c.fish === id);
    return (
      all.find((c) => c.where === water.name) ??
      all.find((c) => c.state === water.state) ??
      all[0] ??
      null
    );
  }

  function letGo(s: Swimmer): void {
    if (s.dir === -1 && s.turn === 0) s.turn = 0.001;
    leaving.push({ s, born: clock });
    fish = null;
  }
  function spook(): void {
    const s = fish!;
    early++;
    letGo(s);
    miss("Too early. Wait for the rod tip to dip.");
  }
  function miss(why: string): void {
    note(why, lure.x, lay.line - 8);
    tell(why);
    go("miss");
    reelIn();
  }

  function hook(): void {
    const s = fish!;
    hush();
    playCue("reel");
    hookAt = { x: s.x, y: s.y };
    s.seen = 1;
    go("fight");
    splash(lineAt().x, 5, 0.5);
    ring(lineAt().x, 10);
    tell("It's on.");
    // It's about to be shown big: have that ready before it's out.
    chores.push(() => shownAt(s.id, s.len, place));
    for (let i = 0; i < BEATS; i++)
      chores.push(() => swim(s.id, shownAt(s.id, s.len, place), i, "air"));
  }

  /** The card's empty place for the fish, in scene px. */
  function slotAt(): { x: number; y: number; w: number; h: number } {
    const a = frame.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    return {
      x: (b.left + b.width / 2 - a.left - frame.clientLeft) / unit,
      y: (b.top + b.height / 2 - a.top - frame.clientTop) / unit,
      w: b.width / unit,
      h: b.height / unit,
    };
  }

  /** As big as its place on the card, or as its picture: 112 px. */
  function shownAt(
    id: string,
    len: number,
    to: { w: number; h: number },
  ): number {
    const shape = fishCanvas(id, 112, 9);
    const tall = shape ? shape.height / shape.width : 0.4;
    return Math.round(
      Math.min(clamp(len * 2.4, 84, 112), to.w - 6, (to.h - 5) / tall),
    );
  }
  /** The size of the card's place for the fish, from its own rules, while it's hidden. */
  let place = { w: 120, h: 50 };

  function land(): void {
    const s = fish!;
    const f = FISH_BY_ID[s.id];
    stopReel();
    playCue("splash");
    const isNew = !caught.has(s.id);
    caught.add(s.id);
    if (isNew) keepCaught(caught);
    fillCard(s.id, isNew);
    go("land");
    const to = slotAt();
    const big = shownAt(s.id, s.len, to);
    air = {
      id: s.id,
      len: s.len,
      big,
      born: clock,
      from: { x: s.x, y: lay.line },
      to,
      time: calm ? 0 : 0.62,
      out: true,
      done: false,
    };
    splash(s.x, 30, 1.25, 0.4);
    ring(s.x, 22, 1);
    ring(s.x, 13, 0.8, 0.14);
    fish = null;
    tell(
      `${f.common}. ${isNew ? `New, ${caught.size} of ${FISH.length} species caught. ` : ""}${f.note}`,
    );
    window.setTimeout(paintCount, 700);
  }

  function release(): void {
    if (!air) return;
    const { W, shore, line } = lay;
    const x = clamp(air.to.x, shore + 50, W - 40);
    air = {
      ...air,
      born: clock,
      from: { x: air.to.x, y: air.to.y },
      to: { x, y: line },
      time: calm ? 0 : 0.4,
      out: false,
      done: false,
    };
    closeCard();
    tell("You let it go.");
    go("ready");
  }

  /* ----------------------------------------------------------- the card */

  let cardBox: { x: number; y: number; w: number; h: number } | null = null;
  function boxCard(): void {
    cardBox = card.hidden
      ? null
      : {
          x: card.offsetLeft / unit,
          y: card.offsetTop / unit,
          w: card.offsetWidth / unit,
          h: card.offsetHeight / unit,
        };
  }

  let fresh = false;
  function fillCard(id: string, isNew: boolean): void {
    const f = FISH_BY_ID[id];
    fresh = isNew;
    card.dataset.fish = id;
    card.classList.remove("is-in");
    write(need(root, "name"), f.common);
    write(need(root, "note"), f.note);
    write(need(root, "tally"), `${caught.size} of ${FISH.length} caught`);
    mark.replaceChildren();
    const mine = mineOf(id);
    photo.hidden = !mine;
    card.classList.toggle("has-photo", Boolean(mine));
    card.classList.toggle("is-wide", Boolean(mine?.wide));
    if (mine) {
      const img = photo.querySelector("img")!;
      img.src = mine.src;
      img.alt = mine.alt;
      img.style.objectPosition = mine.focus || "center";
      photo.dataset.href = mine.href;
      photo.setAttribute("aria-label", `Open photo: ${mine.alt}`);
      write(
        photoBy,
        `Mine, ${mine.where.replace(/^(A|Near) /, (m) => m.toLowerCase())}${mine.when ? ` · ${mine.when}` : ""}`,
      );
    }
    card.hidden = false;
    boxCard();
    if (!calm)
      card.animate(
        [
          { opacity: 0, transform: "translateY(14px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 240, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
      );
  }
  /** The fish is on it: the words and my photo come up, then the stamp. */
  function finishCard(): void {
    card.classList.add("is-in");
    if (!fresh) return;
    const mine = card.dataset.fish;
    window.setTimeout(
      () => {
        if (!card.hidden && card.dataset.fish === mine)
          stamp(mark, "New", { stay: true, className: "stamp-ink" });
      },
      calm ? 0 : 260,
    );
  }
  function closeCard(): void {
    card.hidden = true;
    cardBox = null;
  }
  photo.addEventListener("click", () => {
    const link = [
      ...document.querySelectorAll<HTMLAnchorElement>("#fishing-catches a"),
    ].find((a) => a.getAttribute("href") === photo.dataset.href);
    link?.click();
  });

  function paintCount(): void {
    for (const el of document.querySelectorAll<HTMLElement>(
      "[data-fish-count]",
    )) {
      write(el, `${caught.size} of ${FISH.length} caught`);
      el.hidden = caught.size === 0 && !root.contains(el);
    }
    for (const row of list.querySelectorAll<HTMLElement>("[data-species]"))
      row.querySelector<HTMLElement>("[data-had]")!.hidden = !caught.has(
        row.dataset.species!,
      );
  }
  async function fillList(mine: number): Promise<void> {
    const rows: HTMLElement[] = [];
    for (const id of water.species) {
      const f = FISH_BY_ID[id];
      const row = document.createElement("li");
      row.dataset.species = id;
      const cv = document.createElement("canvas");
      cv.width = 44;
      cv.height = 22;
      cv.setAttribute("aria-hidden", "true");
      const c = cv.getContext("2d");
      if (c) drawFish(c, id, 22, 11, 2.05);
      const words = document.createElement("div");
      const name = document.createElement("p");
      name.className = "bank-fishname";
      name.textContent = f.common;
      const had = document.createElement("span");
      had.className = "u-label";
      had.dataset.had = "";
      had.textContent = "Caught";
      had.hidden = !caught.has(id);
      name.append(had);
      const fact = document.createElement("p");
      fact.textContent = f.note;
      words.append(name, fact);
      row.append(cv, words);
      rows.push(row);
      if (rows.length % 2 === 0) await breathe();
      if (mine !== job) return;
    }
    list.replaceChildren(...rows);
  }

  /* ---------------------------------------------------------- the loop */

  /** Where the line goes into the water. */
  function lineAt(): { x: number; y: number } {
    const t = tipOf(rod());
    const { line } = lay;
    if (lure.y <= line || t.y >= line) return { x: lure.x, y: line };
    const k = clamp((line - t.y) / (lure.y - t.y), 0, 1);
    // It goes in closer to the lure than a straight line would.
    return { x: t.x + (lure.x - t.x) * (0.35 + 0.65 * k), y: line };
  }

  const toward = (from: number, to: number, rate: number, dt: number) =>
    from + (to - from) * (1 - Math.exp(-rate * dt));

  function steer(
    s: Swimmer,
    x: number,
    y: number,
    speed: number,
    dt: number,
  ): void {
    const px = s.x;
    const py = s.y;
    s.x = toward(s.x, x, speed, dt);
    s.y = toward(s.y, y, speed, dt);
    s.vx = (s.x - px) / Math.max(dt, 0.001);
    s.vy = (s.y - py) / Math.max(dt, 0.001);
    const fast = Math.min(1.6, Math.hypot(s.vx, s.vy) / 60);
    s.beat += dt * (5 + fast * 13);
    const nose = clamp(s.vy / (Math.abs(s.vx) + 40), -0.5, 0.5);
    s.tilt = toward(s.tilt, -nose * 0.8, 9, dt);
  }

  function step(dt: number): void {
    clock += dt;
    const t = clock - since;
    const { W, line, bed, shore } = lay;

    // Everyone else.
    for (const s of others) {
      if (s.turn > 0) {
        s.turn += dt * 2.6;
        if (s.turn >= 1) {
          s.turn = 0;
          s.dir = -s.dir as -1 | 1;
        }
      } else if (
        (s.dir < 0 && s.x < shore + 46 + s.len / 2 + (s.y - line) * 0.3) ||
        (s.dir > 0 && s.x > W + s.len)
      )
        s.turn = 0.001;
      if (!calm) {
        s.x += s.dir * s.pace * dt * (s.turn > 0 ? 0.3 : 1);
        s.beat += dt * 5;
      }
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const { s, born } = leaving[i];
      const a = clock - born;
      if (s.turn > 0 && s.turn < 1) {
        s.turn += dt * 6.5;
        if (s.turn >= 1) {
          s.turn = 0;
          s.dir = -s.dir as -1 | 1;
        }
      }
      const v = 60 + a * 190;
      s.x += v * dt * (s.turn ? 0.3 : 1);
      s.y = Math.min(bed - 4, s.y + (22 + a * 26) * dt);
      s.tilt = toward(s.tilt, 0.22, 8, dt);
      s.beat += dt * 22;
      s.seen = Math.max(0, s.seen - dt * 1.25);
      if (s.seen <= 0 || s.x > W + s.len) leaving.splice(i, 1);
    }

    /* The rod, and what's on the end of the line. */
    let wantA = 0.95;
    let wantB = 0.06;
    let quick = 9;
    if (mode === "ready") {
      pose = "rest";
      const tip = tipOf(rod());
      lure.x = toward(lure.x, tip.x, 14, dt);
      lure.y = toward(lure.y, tip.y + 9, 14, dt);
    } else if (mode === "aim") {
      pose = t > 0.08 ? "back" : "rest";
      power = Math.min(1, t / HOLD);
      wantA = 1.9 + 0.75 * smooth(0, 1, power);
      wantB = -0.1 - power * 0.16;
      quick = 12;
      const tip = tipOf(rod());
      lure.x = toward(lure.x, tip.x - 2, 12, dt);
      lure.y = toward(lure.y, tip.y + 9, 12, dt);
      if (power >= 1 && !calm) wantA += Math.sin(clock * 22) * 0.02;
    } else if (mode === "fly") {
      wantA = 0.42;
      quick = 19;
      wantB = t < 0.14 ? 0.5 : 0.05;
      const time = calm ? 0.01 : 0.62 + power * 0.26;
      const k = clamp((t - 0.09) / time, 0, 1);
      if (t < 0.09 && !calm) {
        const tip = tipOf(rod());
        castFrom = { x: tip.x - 3, y: tip.y + 5 };
        lure.x = castFrom.x;
        lure.y = castFrom.y;
      } else {
        const high = 20 + power * 26;
        lure.x = castFrom.x + (castTo - castFrom.x) * (1 - (1 - k) ** 1.35);
        lure.y =
          castFrom.y +
          (line - castFrom.y) * k ** 1.6 -
          Math.sin(Math.PI * k) * high;
      }
      if (k >= 1) {
        lure.y = line;
        splash(lure.x, 18, 0.95);
        ring(lure.x, 17, 0.95);
        ring(lure.x, 9, 0.7, 0.16);
        playCue("plop");
        deep = line + (bed - line) * (0.3 + power * 0.16);
        visit();
        shows += calm ? 0 : 0.75;
        go("sink");
      }
    } else if (mode === "sink" || mode === "work") {
      pose = "low";
      wantA = 0.62;
      lure.y = toward(lure.y, deep, 2.3, dt);
      if (mode === "sink") {
        lure.x += Math.sin(clock * 9) * dt * 6;
        if (t > (calm ? 0 : 0.75)) go("work");
      } else {
        // Brought back slowly, with a hop now and then.
        if (!fish && t % 1.3 < dt && !calm) nudge = 0.7;
        const pull = fish ? 7 : 5;
        if (lure.x > shore + 44 + (deep - line) * 0.5)
          lure.x -= (pull + nudge * 26) * dt;
        if (nudge > 0) {
          lure.y -= nudge * 34 * dt;
          wantA += nudge * 0.16;
          wantB += nudge * 0.16;
          nudge = Math.max(0, nudge - dt * 3.4);
        }
        if (!fish && pendingFish && clock >= shows) {
          fish = pendingFish;
          pendingFish = null;
          decides = clock + plan!.come + plan!.follow;
        }
        if (fish) follow(dt);
      }
    } else if (mode === "bite") {
      const b = clock - bitAt;
      pose = "low";
      // Two hard dips, then it keeps pulling.
      const jerk = Math.abs(Math.sin(b * 8.5)) * Math.exp(-b * 1.1);
      wantA = 0.3 - jerk * 0.3;
      wantB = 0.42 + jerk * 0.5;
      quick = 24;
      const s = fish!;
      steer(
        s,
        hookAt.x + b * 9 + (calm ? 0 : Math.sin(b * 17) * 2.4),
        hookAt.y + b * 7 + (calm ? 0 : Math.sin(b * 11) * 2),
        14,
        dt,
      );
      s.beat += dt * 8;
      mouth(s);
      if (!calm && b % 0.3 < dt) ring(lineAt().x, 9, 0.5);
      if (judge(b, plan!.window) === "late") {
        letGo(s);
        miss("Too late. It let go.");
      }
    } else if (mode === "fight") {
      const s = fish!;
      const time = calm ? 0.6 : fightTime(s.id);
      const k = clamp(t / time, 0, 1);
      const big = clamp(inches(s.id) / 42, 0.2, 1.4);
      const at = fightAt(k, big);
      const x1 = Math.max(shore + 34, tipOf(rod()).x - 8) + s.len * 0.3;
      const y1 = line + 6;
      const px = s.x;
      steer(
        s,
        hookAt.x + (x1 - hookAt.x) * at.along,
        hookAt.y + (y1 - hookAt.y) * at.along + at.down * (bed - line) * 0.3,
        16,
        dt,
      );
      // It turns and runs when it's heading out.
      const out = s.x - px > 26 * dt;
      if (s.turn > 0) {
        s.turn += dt * 8;
        if (s.turn >= 1) {
          s.turn = 0;
          s.dir = -s.dir as -1 | 1;
        }
      } else if (
        !calm &&
        k < 0.8 &&
        ((out && s.dir < 0) || (!out && s.dir > 0)) &&
        t > 0.1
      )
        s.turn = 0.001;
      else if (k >= 0.8 && s.dir > 0) s.turn = 0.001;
      mouth(s);
      pose = at.pull > 0.72 ? "strike" : "reel";
      wantA = 1.35 + (calm ? 0 : Math.sin(t * 7) * 0.06);
      wantB = 0.42 + at.pull * 0.52;
      quick = 15;
      if (!calm && k > 0.7 && s.y - line < 16 && Math.random() < dt * 14) {
        splash(s.x + (Math.random() - 0.5) * s.len * 0.6, 4, 0.55);
        ring(s.x, 12, 0.6);
      }
      if (k >= 1) land();
    } else if (mode === "land" || mode === "caught") {
      pose = "strike";
      wantA = 1.2;
      const tip = tipOf(rod());
      lure.x = toward(lure.x, tip.x, 8, dt);
      lure.y = toward(lure.y, tip.y + 10, 8, dt);
      if (mode === "land" && air && clock - air.born >= air.time) {
        go("caught");
        finishCard();
      }
    } else if (mode === "miss") {
      pose = "rest";
      const k = reelT < 0 ? 1 : clamp((clock - reelT) / 0.7, 0, 1);
      const tip = tipOf(rod());
      const e = k * k * (3 - 2 * k);
      lure.x = reelFrom.x + (tip.x - reelFrom.x) * e;
      lure.y = reelFrom.y + (tip.y + 9 - reelFrom.y) * e;
      if (k < 1) wantB = 0.2;
    }
    rodA = toward(rodA, wantA, quick, dt);
    bend = toward(bend, wantB, quick * 1.2, dt);

    // The catch, on its way.
    if (air && !air.out && !air.done && clock - air.born >= air.time) {
      air.done = true;
      splash(air.to.x, 24, 1.05);
      ring(air.to.x, 20, 1);
      ring(air.to.x, 12, 0.8, 0.15);
      playCue("splash");
      const s = swimmer(air.id, air.to.x, line + 8, -1);
      s.len = air.len;
      s.seen = 1;
      s.turn = 0.001;
      leaving.push({ s, born: clock });
      air = null;
    }
    if (air?.out && !calm) {
      const a = clock - air.born - air.time;
      // It drips for a second or so.
      if (a > 0 && a < 1.3 && Math.random() < dt * 16) {
        const c = [css(shades[0]), glow];
        const d = splashDrops(1, 0.05, 0, c)[0];
        drops.push({
          x: air.to.x + (Math.random() - 0.5) * air.big * 0.8,
          y: air.to.y + air.big * 0.12,
          born: clock,
          d: { ...d, vx: 0, floor: 60, life: 0.5 },
        });
      }
    }
  }

  const mouth = (s: Swimmer) => {
    const face = s.turn < 0.5 ? s.dir : -s.dir;
    lure.x = s.x + face * (s.len / 2 - 1);
    lure.y = s.y + s.tilt * face * s.len * 0.3 + s.len * 0.02;
  };

  function follow(dt: number): void {
    const s = fish!;
    const since0 = clock - (decides - plan!.come - plan!.follow);
    const half = s.len / 2;
    const near = smooth(0, plan!.come, since0);
    const gap = 26 - 17 * near + (calm ? 0 : Math.sin(clock * 3.1) * 2.6);
    if (clock < decides) {
      steer(
        s,
        lure.x + gap + half,
        lure.y + 3 + (1 - near) * 16 + (calm ? 0 : Math.sin(clock * 2.3) * 1.6),
        1.6 + near * 3.6,
        dt,
      );
      s.seen = Math.min(
        0.92,
        near * 0.55 + smooth(plan!.come, plan!.come + 0.7, since0) * 0.4,
      );
      return;
    }
    if (away) {
      letGo(s);
      miss("It followed, then turned away. Muskies do that.");
      return;
    }
    // One quick lunge, and it has it.
    steer(s, lure.x + half - 1, lure.y, 26, dt);
    s.seen = 1;
    if (s.x - half - lure.x < 1.6 || clock - decides > 0.3) {
      hookAt = { x: s.x, y: s.y };
      bitAt = clock;
      go("bite");
      hush();
      ring(lineAt().x, 12, 0.6);
      tell("Bite. Press now.");
    }
  }

  /* --------------------------------------------------------- the drawing */

  /** A line of whole scene px. */
  function pixels(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    wide = 1,
  ): void {
    const n = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))),
    );
    let lx = NaN;
    let ly = NaN;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      if (x === lx && y === ly) continue;
      lx = x;
      ly = y;
      ctx.fillRect(x, y, wide, 1);
    }
  }
  function curve(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
  ): void {
    const n = 9;
    let px = x0;
    let py = y0;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const x = (1 - k) ** 2 * x0 + 2 * (1 - k) * k * cx + k * k * x1;
      const y = (1 - k) ** 2 * y0 + 2 * (1 - k) * k * cy + k * k * y1;
      pixels(px, py, x, y);
      px = x;
      py = y;
    }
  }

  const tone = (day: string, night: string) => (dark ? night : day);
  function drawLure(): void {
    if (fish && (mode === "bite" || mode === "fight")) return;
    const x = Math.round(lure.x);
    const y = Math.round(lure.y);
    if (bank.fly) {
      ctx.fillStyle = tone("#3a2a1c", "#1d1a24");
      ctx.fillRect(x, y, 3, 1);
      ctx.fillStyle = tone("#d9772f", "#9a6a4a");
      ctx.fillRect(x + 1, y - 1, 2, 1);
      ctx.fillRect(x + 1, y + 1, 1, 1);
      return;
    }
    // A red and white spoon, turning over as it's drawn along.
    const flash = calm ? 0 : Math.sin(clock * 11);
    const h = flash > -0.3 ? 3 : 1;
    ctx.fillStyle = tone("#c9322b", "#8f3a44");
    ctx.fillRect(x, y - (h >> 1), 7, h);
    ctx.fillStyle = tone("#f7f3e8", "#b9c4d8");
    ctx.fillRect(x + 2, y - (h >> 1), 3, h);
    if (h > 1 && flash > 0.5) ctx.fillRect(x + 4, y - 1, 1, 1);
    ctx.fillStyle = tone("#4a4a4a", "#3a4254");
    ctx.fillRect(x + 7, y, 1, 2);
  }

  function draw(): void {
    const { W, line, shore } = lay;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, live.width, live.height);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Light on the far water, drifting down a river.
    ctx.fillStyle = glow;
    const flow = water.kind === "river" ? 9 : 0;
    for (const g of glints) {
      const v = calm ? 0.8 : Math.sin(clock * 1.5 + g.k);
      if (v < 0.35) continue;
      const w = Math.round(g.w * (v - 0.2));
      const x = Math.round(flow ? (g.x + clock * flow) % W : g.x);
      if (
        flow &&
        (lay.edge[x] >= g.y || (x < shore + 8 && g.y > lay.ground - 4))
      )
        continue;
      ctx.fillRect(x, g.y, w, 1);
    }

    for (const s of others) drawSwimmer(s);
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = css(shades[0]);
    for (const m of motes) {
      const x = m.x + (calm ? 0 : Math.sin(clock * 0.3 + m.k) * 6);
      const y = m.y + (calm ? 0 : Math.sin(clock * 0.21 + m.k * 2) * 5);
      if (y < lay.floor[clamp(Math.round(x), 0, W - 1)] - 2)
        ctx.fillRect(snap(x), snap(y), 1, 1);
    }
    ctx.globalAlpha = 1;
    for (const l of leaving) drawSwimmer(l.s);

    // The line, over and under the surface.
    const pts = rod();
    const tip = tipOf(pts);
    const wet = lure.y > line;
    const thread = bank.fly
      ? tone("#e9e39a", "#a9ab8c")
      : tone("#f4f4ee", "#a9b8d2");
    const into = lineAt();
    if (wet) {
      ctx.fillStyle = thread;
      ctx.globalAlpha = 0.62;
      pixels(into.x, line + 1, lure.x, lure.y);
      ctx.globalAlpha = 1;
      drawLure();
    }
    if (fish) drawSwimmer(fish);

    // Little waves along the cut.
    if (!calm) {
      ctx.fillStyle = glow;
      let from = -1;
      for (let x = shore; x <= W; x++) {
        const up =
          x < W &&
          Math.sin(x / 8 + clock * 1.7) + Math.sin(x / 21 - clock * 1.1) > 0.75;
        if (up && from < 0) from = x;
        else if (!up && from >= 0) {
          if (from > shore + 8 || !bank.dock)
            ctx.fillRect(from, line - 1, x - from, 1);
          from = -1;
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const g = rings[i];
        const a = ringAt(g, clock - g.born);
        if (!a) {
          if (clock - g.born >= g.delay + g.life) rings.splice(i, 1);
          continue;
        }
        const cx = Math.round(g.x);
        ringPixels(a.rx, Math.min(a.ry * 0.7, 6)).forEach(([dx, dy], j) => {
          if (dy > 0 || j % a.every) return;
          ctx.fillRect(cx + dx, line - 1 + dy, 1, 1);
        });
      }
    }

    // Him, then his rod and the line off it.
    const who = angler(pose);
    ctx.drawImage(who, standAt(lay) - ANGLER.hip, lay.ground - ANGLER.foot);
    const wood = tone(
      bank.fly ? "#7a4a24" : "#2c2a2e",
      bank.fly ? "#8a6a52" : "#6d7690",
    );
    const light = tone(
      bank.fly ? "#b9793f" : "#5d5a62",
      bank.fly ? "#b59272" : "#98a2bd",
    );
    for (let i = 1; i < pts.length; i++) {
      ctx.fillStyle = i < 4 ? wood : i % 4 === 0 ? light : wood;
      pixels(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], i < 6 ? 2 : 1);
    }
    // The reel, under his hand.
    ctx.fillStyle = tone("#b9b4a8", "#69738c");
    const g = grip();
    ctx.fillRect(Math.round(g.x) - 1, Math.round(g.y) + 1, 3, 2);
    ctx.fillStyle = thread;
    if (
      mode === "land" ||
      mode === "caught" ||
      mode === "ready" ||
      mode === "aim"
    ) {
      pixels(tip.x, tip.y, lure.x + 1, lure.y);
      drawLure();
    } else if (!wet) {
      ctx.globalAlpha = 0.9;
      const sag = mode === "fly" ? -9 : 8;
      curve(
        tip.x,
        tip.y,
        (tip.x + lure.x) / 2,
        (tip.y + lure.y) / 2 + sag,
        lure.x,
        lure.y,
      );
      ctx.globalAlpha = 1;
      drawLure();
    } else {
      const tight = mode === "fight" || mode === "bite" ? 0 : 7;
      ctx.globalAlpha = 0.9;
      curve(
        tip.x,
        tip.y,
        (tip.x + into.x) / 2,
        (tip.y + into.y) / 2 + tight,
        into.x,
        into.y,
      );
      ctx.globalAlpha = 1;
    }

    // The card is over the water, so nothing in the water shows on it.
    if (cardBox) ctx.clearRect(cardBox.x, cardBox.y, cardBox.w, cardBox.h);
    if (air) drawAir(air);
    for (let i = drops.length - 1; i >= 0; i--) {
      const e = drops[i];
      const at = dropAt(e.d, clock - e.born);
      if (!at) {
        if (clock > e.born) drops.splice(i, 1);
        continue;
      }
      ctx.fillStyle = e.d.color;
      ctx.fillRect(
        Math.round(e.x + at.x / unit),
        Math.round(e.y + at.y / unit),
        e.d.size,
        e.d.size,
      );
    }
  }

  function drawAir(a: NonNullable<typeof air>): void {
    const k = a.time ? clamp((clock - a.born) / a.time, 0, 1) : 1;
    const after = clock - a.born - a.time;
    // It flaps a few times once it's out, then lies still.
    const flap = calm ? 0 : a.out && after > 0.9 ? 0 : 20;
    const beat = Math.floor(clock * flap) % BEATS;
    const img = swim(a.id, a.big, beat, "air");
    if (!img) return;
    const small = a.len / a.big;
    let x: number;
    let y: number;
    let angle: number;
    let scale: number;
    if (a.out) {
      const lift = Math.max(14, 30 - Math.abs(a.to.y - a.from.y) * 0.2);
      x = a.from.x + (a.to.x - a.from.x) * k;
      y = a.from.y + (a.to.y - a.from.y) * k - Math.sin(Math.PI * k) * lift;
      angle = (1 - k) * 0.95 + Math.sin(k * Math.PI) * 0.25;
      scale = small + (1 - small) * smooth(0, 1, k);
      if (k >= 1) {
        angle =
          after < 0.5 ? Math.sin(after * 22) * 0.09 * (1 - after / 0.5) : 0;
        scale = 1;
      }
    } else {
      x = a.from.x + (a.to.x - a.from.x) * k;
      y = a.from.y + (a.to.y - a.from.y) * k ** 1.9 - Math.sin(Math.PI * k) * 6;
      angle = -k * 0.75;
      scale = 1 + (small - 1) * k;
    }
    drawSprite(img, x, y, angle, 1, 1, scale);
  }

  /** Sprites the next moment needs, one made a frame while nothing's waiting on them. */
  const chores: (() => void)[] = [];
  let raf = 0;
  let before = 0;
  let onscreen = true;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
    before = now;
    step(dt);
    draw();
    chores.shift()?.();
  };
  function run(): void {
    const on = open && onscreen && !document.hidden && !covered();
    if (on && !raf) {
      before = performance.now();
      raf = requestAnimationFrame(tick);
    } else if (!on && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }
  new IntersectionObserver((es) => {
    onscreen = es[es.length - 1].isIntersecting;
    run();
  }).observe(frame);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopReel();
    run();
  });
  whenUncovered(run);

  function reset(): void {
    fish = null;
    pendingFish = null;
    air = null;
    leaving.length = drops.length = rings.length = 0;
    held = false;
    reelT = -1;
    rodA = 0.95;
    bend = 0.06;
    pose = "rest";
    stopReel();
    closeCard();
    hush();
    go("ready");
    const tip = tipOf(rod());
    lure.x = tip.x;
    lure.y = tip.y + 9;
    stock();
  }

  /* ------------------------------------------------------------- input */

  // A press counts the moment it lands, since the fish won't wait for the
  // finger to come up. The whole picture is the key too.
  let touch = -1;
  const down = (e: PointerEvent) => {
    if (e.button || touch >= 0) return;
    if (
      e.currentTarget === frame &&
      (e.target as Element).closest("button, a, [data-bank-card]")
    )
      return;
    touch = e.pointerId;
    press();
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== touch) return;
    touch = -1;
    lift();
    // A press on the picture leaves the key ready for Space.
    if (open && document.activeElement === document.body)
      key.focus({ preventScroll: true });
  };
  key.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    down(e);
  });
  frame.addEventListener("pointerdown", down);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", (e) => {
    if (e.pointerId !== touch) return;
    touch = -1;
    drop();
  });
  key.addEventListener("contextmenu", (e) => e.preventDefault());
  let keyed = false;
  key.addEventListener("keydown", (e) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return;
    keyed = true;
    press();
  });
  key.addEventListener("keyup", (e) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    keyed = false;
    lift();
  });
  key.addEventListener("blur", () => {
    if (keyed) lift();
    keyed = false;
  });
  // A click with no press before it comes from a screen reader or a switch.
  key.addEventListener("click", (e) => {
    if (e.detail === 0 && !held) {
      press();
      lift();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (open && e.key === "Escape" && !document.querySelector(".pswp"))
      onClose();
  });
  const speaker = need<HTMLButtonElement>(root, "sound");
  const showSound = () =>
    write(
      speaker.firstElementChild as HTMLElement,
      soundOn() ? "Turn sound off" : "Turn sound on",
    );
  speaker.addEventListener("click", () => {
    setSound(!soundOn());
    showSound();
  });
  showSound();
  need(root, "leave").addEventListener("click", onClose);

  /* ------------------------------------------------- size and theme */

  let settle = 0;
  const again = () => {
    clearTimeout(settle);
    settle = window.setTimeout(async () => {
      if (!open) return;
      const { W, H } = lay;
      if (!(await paint(++job))) return;
      if (lay.W !== W || lay.H !== H) {
        if (air?.out && mode === "caught") {
          boxCard();
          air.to = slotAt();
        } else reset();
      }
    }, 90);
  };
  new ResizeObserver(() => {
    if (open) again();
  }).observe(frame);
  new MutationObserver(() => {
    if (open && isDark() !== dark) again();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  paintCount();

  return {
    warm(id) {
      void loadView(id);
      void loadFish();
    },
    async open(id, show) {
      const mine = ++job;
      water = WATERS[id];
      bank = BANKS[id];
      calm = prefersReducedMotion();
      write(need(root, "water"), water.name);
      write(
        need(root, "kind"),
        `${KIND[water.kind] ?? ""} · ${water.species.length} species`,
      );
      if (!(await paint(mine))) return false;
      // Everything's in place before it shows, a piece at a time.
      await fillList(mine);
      if (mine !== job) return false;
      paintCount();
      clock = 0;
      casts = 0;
      early = 0;
      reset();
      draw();
      await breathe();
      if (mine !== job) return false;
      show();
      open = true;
      run();
      if (caught.size === 0)
        note(
          "Hold to throw further.",
          (key.offsetLeft + key.offsetWidth / 2) / unit,
          (key.offsetTop - 8) / unit,
        );
      return true;
    },
    close() {
      job++;
      open = false;
      stopReel();
      run();
    },
  };
}
