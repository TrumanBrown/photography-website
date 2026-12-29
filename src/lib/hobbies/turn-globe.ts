/**
 * A globe to turn, for On the spot: drag it round, let go and it runs on, pinch
 * or wheel to zoom in on what's under the fingers, and tap a place. North stays
 * up. It draws only when something changed.
 *
 * A tap is a finger or a button that came up where it went down. Anything that
 * moved turned the globe, so a drag can never put a pin down.
 *
 * globe-gl.ts draws it (globe-flat.ts where there's no WebGL), from outlines a
 * worker gets ready, and globe-math.ts has the sums.
 */
import { prefersReducedMotion } from "../motion";
import { hexRgb } from "./day-list-tints";
import { createFlatInk } from "./globe-flat";
import {
  createGlobeInk,
  type GlobeColors,
  type GlobeInk,
  type Ink,
} from "./globe-gl";
import {
  MAX_LAT,
  clamp,
  flight,
  holdBoth,
  project,
  turnOf,
  unproject,
  wrap,
  zoomAt,
  type LonLat,
  type View,
} from "./globe-math";
import type { Mesh } from "./globe-mesh";
import { isDark, palette, type RGB } from "./pixel-game";

export type { LonLat, View };

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface GlobeOptions {
  canvas: HTMLCanvasElement;
  /** What's touched. It's given `touch-action: none`. */
  surface: HTMLElement;
  /** How high the land is, in grey. */
  relief: string;
  /** CSS pixels to one of the globe's, before it's fitted to the screen's. */
  pixel(): number;
  /** What the panels cover, so the globe sits in the middle of the rest. */
  insets(): Insets;
  start: LonLat;
  onTap(at: LonLat): void;
  /** After each drawing, with where things are. */
  onDraw(globe: TurnGlobe): void;
  /** Where the zoom keys go: the pin, if there's one. */
  focus(): LonLat | null;
}
export interface TurnGlobe {
  readonly view: View;
  /** Resolves once the outlines are on it. */
  ready: Promise<void>;
  /** A place on the screen, in CSS pixels, and whether it's on this side. */
  at(place: LonLat): { x: number; y: number; z: number };
  /** The place under a point of the surface. */
  under(x: number, y: number): LonLat | null;
  /** Turn to a view. `ms` 0, or reduced motion, gets there at once. */
  fly(to: View, ms: number): Promise<void>;
  /** The view that holds two places, or one. */
  holding(a: LonLat, b?: LonLat, clear?: number): View;
  /** The whole globe, facing a place. */
  whole(at: LonLat): View;
  zoomBy(by: number): void;
  /** Turn by this many pixels, as a finger would. */
  turnBy(dx: number, dy: number): void;
  /** Back out to the whole globe, still facing where it is. */
  home(): void;
  isWhole(): boolean;
  /** Turn just enough to bring a place inside the open part. */
  show(place: LonLat): void;
  /** The dotted line, as places along it. */
  line(path: LonLat[] | null): void;
  /** Read the panels again: the open part changed. `later` leaves it to the next flight to move there. */
  measure(later?: boolean): void;
  redraw(): void;
  destroy(): void;
}

/** The closest it goes: a mile is about two pixels. */
const CLOSEST = 8000;
/** The closest it goes by itself. */
const FRAMED = 2600;
/** A finger may wander this far, in pixels, and still be tapping. */
const WANDER = 9;
/** How quickly a thrown globe slows, a second. */
const FRICTION = 3.4;

const ink = (c: RGB): Ink => [c[0] / 255, c[1] / 255, c[2] / 255];
const hex = (h: string): Ink => ink(hexRgb(h));
/** Behind the globe, and what the map's own palette hasn't got. */
const SKY = {
  day: {
    space: hex("#122a5b"),
    star: hex("#5577b8"),
    bright: hex("#b9c9de"),
    drop: hex("#0a1838"),
    border: hex("#2c5f36"),
    state: hex("#4f8f45"),
  },
  night: {
    space: hex("#071230"),
    star: hex("#1f3a72"),
    bright: hex("#8fa3c4"),
    drop: hex("#02060f"),
    border: hex("#0a1f1a"),
    state: hex("#143626"),
  },
};
/** The puzzles' own map, day and night. */
function colorsNow(): GlobeColors {
  const P = palette();
  return {
    ...SKY[isDark() ? "night" : "day"],
    ink: ink(P.ink),
    sea: ink(P.sea),
    dots: ink(P.dots),
    shallow: ink(P.shallow),
    coast: ink(P.coast),
    land: P.land.map(ink),
    line: ink(P.ring),
  };
}

/** The outlines, from a worker, or worked out here where one won't start. */
function meshed(): Promise<Mesh> {
  return new Promise<Mesh>((done, fail) => {
    const worker = new Worker(new URL("./globe-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (e: MessageEvent<Mesh>) => {
      worker.terminate();
      done(e.data);
    };
    worker.onerror = () => {
      worker.terminate();
      fail(new Error("the globe's worker stopped"));
    };
  }).catch(async () => {
    const [{ buildMesh }, { default: outlines }] = await Promise.all([
      import("./globe-mesh"),
      import("./globe-outlines.json"),
    ]);
    return buildMesh(outlines);
  });
}

async function pictureOf(src: string): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    const res = await fetch(src);
    if (!res.ok) throw new Error(String(res.status));
    return createImageBitmap(await res.blob());
  }
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export function createTurnGlobe(o: GlobeOptions): TurnGlobe {
  const { surface } = o;
  let canvas = o.canvas;
  /** Null once neither way to draw works: the rest of the page still runs. */
  let pen: GlobeInk | null = createGlobeInk(canvas) ?? createFlatInk(canvas);
  let mesh: Mesh | null = null;
  let picture: ImageBitmap | HTMLImageElement | null = null;

  let width = 1;
  let height = 1;
  let cx = 0;
  let cy = 0;
  /** Where the globe's middle is headed, when a flight is taking it there. */
  let goal = { x: 0, y: 0 };
  let base = 100;
  /** How much of the open part is each side of the globe's middle. */
  let room = { x: 100, y: 100 };
  let view: View = { ...o.start, r: 0 };
  let path: LonLat[] | null = null;

  let frame = 0;
  let last = 0;
  let stale = true;
  /**
   * One more frame after the last change. WebKit shows a WebGL frame when the
   * next one is drawn, so the land stayed off a globe nobody had touched.
   */
  let again = false;
  /** Bumped by whatever takes the globe over, so what had it lets go. */
  let trip = 0;
  let step: ((now: number, dt: number) => boolean) | null = null;

  const reduced = () => prefersReducedMotion();

  /* ------------------------------------------------------------ drawing */

  function draw(): void {
    stale = false;
    pen?.draw({
      view,
      cx,
      cy,
      base,
      colors: colorsNow(),
      path,
    });
    o.onDraw(self);
  }
  function tick(now: number): void {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const more = step?.(now, dt) ?? false;
    if (!more) step = null;
    again = step !== null || stale;
    draw();
    if (step || stale || again) wake();
  }
  function wake(): void {
    if (frame) return;
    if (!step) last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function redraw(): void {
    stale = true;
    wake();
  }
  const least = () => base;
  function put(next: View): void {
    view = {
      lon: wrap(next.lon),
      lat: clamp(next.lat, -MAX_LAT, MAX_LAT),
      r: clamp(next.r, least(), CLOSEST),
    };
    redraw();
  }

  /** A whole number of the screen's pixels to one of the globe's, or some come out wider than others. */
  function size(): void {
    const dpr = window.devicePixelRatio || 1;
    const cell = Math.max(1, Math.round(o.pixel() * dpr)) / dpr;
    const [w, h] = [Math.ceil(width / cell), Math.ceil(height / cell)];
    canvas.style.width = `${w * cell}px`;
    canvas.style.height = `${h * cell}px`;
    pen?.resize(w, h, 1 / cell);
  }

  /** Fit the globe to the part of the page the panels leave open. */
  function measure(later = false): void {
    const w = surface.clientWidth;
    const h = surface.clientHeight;
    if (!w || !h) return;
    const { top, right, bottom, left } = o.insets();
    const was = base;
    room = {
      x: Math.max(40, (w - left - right) / 2),
      y: Math.max(40, (h - top - bottom) / 2),
    };
    goal = { x: left + room.x, y: top + room.y };
    base = Math.max(60, Math.min(room.x, room.y) - 6);
    if (w !== width || h !== height) {
      width = w;
      height = h;
      size();
    }
    if (later && !reduced()) return;
    ({ x: cx, y: cy } = goal);
    put({ ...view, r: view.r ? (view.r / was) * base : base });
  }

  /* ------------------------------------------------------------- moving */

  function take(next: typeof step): number {
    step = next;
    last = performance.now();
    wake();
    return ++trip;
  }
  const stop = () => take(null);

  function fly(to: View, ms: number): Promise<void> {
    const target = {
      lon: to.lon,
      lat: clamp(to.lat, -MAX_LAT, MAX_LAT),
      r: clamp(to.r, least(), CLOSEST),
    };
    if (ms <= 0 || reduced()) {
      stop();
      ({ x: cx, y: cy } = goal);
      put(target);
      return Promise.resolve();
    }
    const from = view;
    const mid = { x: cx, y: cy };
    const end = goal;
    const start = performance.now();
    return new Promise((resolve) => {
      const mine = take((now) => {
        const k = clamp((now - start) / ms, 0, 1);
        const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
        view = flight(from, target, e, Math.min(from.r, least()));
        cx = mid.x + (end.x - mid.x) * e;
        cy = mid.y + (end.y - mid.y) * e;
        if (k < 1) return true;
        put(target);
        resolve();
        return false;
      });
      // Caught by a finger on the way: whoever's waiting still goes on.
      window.setTimeout(() => {
        if (trip !== mine) resolve();
      }, ms + 60);
    });
  }

  /** Zoom toward a point over a few frames, so a wheel's steps run together. */
  let aim: { r: number; x: number; y: number } | null = null;
  function ease(by: number, x: number, y: number): void {
    const from = aim && step ? aim.r : view.r;
    aim = { r: clamp(from * by, least(), CLOSEST), x, y };
    if (reduced()) {
      put(zoomAt(view, aim.r, x, y));
      return;
    }
    take((_, dt) => {
      const goal = aim!;
      const gap = Math.log(goal.r / view.r);
      const r =
        Math.abs(gap) < 0.002
          ? goal.r
          : view.r * Math.exp(gap * (1 - Math.exp(-dt * 16)));
      view = zoomAt(view, r, goal.x, goal.y);
      view.lat = clamp(view.lat, -MAX_LAT, MAX_LAT);
      return r !== goal.r;
    });
  }

  /* ----------------------------------------------------------- fingers */

  const fingers = new Map<number, { x: number; y: number }>();
  let tap: { id: number; x: number; y: number } | null = null;
  let grip: { x: number; y: number; wide: number } | null = null;
  let speed = { lon: 0, lat: 0 };
  let moved = 0;

  const local = (e: MouseEvent) => {
    const box = surface.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const held = () => {
    const [a, b] = [...fingers.values()];
    return b
      ? {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          wide: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)),
        }
      : { x: a.x, y: a.y, wide: 0 };
  };
  /** Turn by what a finger moved: what's under it in the middle stays there. */
  function turn(dx: number, dy: number): { lon: number; lat: number } {
    const deg = 180 / Math.PI / view.r;
    const by = {
      lon: (-dx * deg) / Math.max(0.34, Math.cos((view.lat * Math.PI) / 180)),
      lat: dy * deg,
    };
    put({ lon: view.lon + by.lon, lat: view.lat + by.lat, r: view.r });
    return by;
  }

  function down(e: PointerEvent): void {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = local(e);
    // A globe still running on is caught, and a catch isn't a tap.
    const running = step !== null;
    stop();
    aim = null;
    fingers.set(e.pointerId, p);
    tap = fingers.size === 1 && !running ? { id: e.pointerId, ...p } : null;
    grip = held();
    speed = { lon: 0, lat: 0 };
    moved = performance.now();
    surface.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent): void {
    if (!fingers.has(e.pointerId) || !grip) return;
    const p = local(e);
    fingers.set(e.pointerId, p);
    if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > WANDER) {
      tap = null;
      grip = held();
      surface.classList.add("is-panning");
    }
    if (tap) return;
    const next = held();
    if (next.wide && grip.wide) {
      const r = clamp((view.r * next.wide) / grip.wide, least(), CLOSEST);
      put(zoomAt(view, r, grip.x - cx, grip.y - cy));
    }
    const now = performance.now();
    const dt = Math.max(4, now - moved) / 1000;
    moved = now;
    const by = turn(next.x - grip.x, next.y - grip.y);
    const k = Math.min(1, dt * 30);
    speed = {
      lon: speed.lon * (1 - k) + (by.lon / dt) * k,
      lat: speed.lat * (1 - k) + (by.lat / dt) * k,
    };
    grip = next;
  }
  function up(e: PointerEvent): void {
    if (!fingers.delete(e.pointerId)) return;
    if (tap?.id === e.pointerId && e.type === "pointerup") {
      const at = unproject(view, tap.x - cx, tap.y - cy);
      tap = null;
      if (at) o.onTap(at);
      return;
    }
    tap = null;
    if (fingers.size) {
      // One finger of a pinch lifted: the other goes on turning from there.
      grip = held();
      speed = { lon: 0, lat: 0 };
      return;
    }
    grip = null;
    surface.classList.remove("is-panning");
    // A finger that stopped before it let go isn't throwing.
    const px = Math.hypot(speed.lon, speed.lat) * view.r * (Math.PI / 180);
    if (e.type !== "pointerup" || performance.now() - moved > 70 || px < 60)
      return;
    if (reduced()) return;
    const most = 2600 / (view.r * (Math.PI / 180));
    let lon = clamp(speed.lon, -most, most);
    let lat = clamp(speed.lat, -most, most);
    take((_, dt) => {
      put({ lon: view.lon + lon * dt, lat: view.lat + lat * dt, r: view.r });
      const slow = Math.exp(-dt * FRICTION);
      lon *= slow;
      lat *= slow;
      return Math.hypot(lon, lat) * view.r * (Math.PI / 180) > 6;
    });
  }
  function wheel(e: WheelEvent): void {
    e.preventDefault();
    const p = local(e);
    const lines = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 400 : 1;
    const by = clamp(e.deltaY * lines, -240, 240);
    ease(Math.exp(-by * (e.ctrlKey ? 0.01 : 0.0022)), p.x - cx, p.y - cy);
  }
  surface.style.touchAction = "none";
  surface.addEventListener("pointerdown", down);
  surface.addEventListener("pointermove", move);
  surface.addEventListener("pointerup", up);
  surface.addEventListener("pointercancel", up);
  surface.addEventListener("wheel", wheel, { passive: false });
  // Safari zooms the page on a trackpad pinch and a double tap unless told not to.
  surface.addEventListener("gesturestart", (e) => e.preventDefault());

  /* ------------------------------------------------------------- set up */

  function dress(): void {
    if (mesh) pen?.shape(mesh);
    if (picture) pen?.relief(picture);
    size();
    redraw();
  }
  const ready = meshed()
    .then((m) => {
      mesh = m;
      pen?.shape(m);
      redraw();
    })
    .catch(() => undefined);
  pictureOf(o.relief)
    .then((p) => {
      picture = p;
      pen?.relief(p);
      redraw();
    })
    .catch(() => undefined);

  // The browser can take a page's drawings away to save memory. A canvas that
  // lost its own can't be given another kind, so it starts again on a new one.
  function listen(): void {
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      const next = canvas.cloneNode() as HTMLCanvasElement;
      canvas.replaceWith(next);
      canvas = next;
      pen = createGlobeInk(canvas) ?? createFlatInk(canvas);
      listen();
      dress();
    });
  }
  listen();
  const theme = new MutationObserver(redraw);
  theme.observe(document.documentElement, { attributeFilter: ["class"] });

  /** Whether a view has enough coast in it to tell where on Earth it is. */
  function coastIn(v: View): boolean {
    if (!mesh) return true;
    const { coast } = mesh;
    const m = turnOf(v);
    let n = 0;
    for (let i = 0; i < coast.length; i += 4) {
      const [x, y, z] = [coast[i], coast[i + 1], coast[i + 2]];
      if (
        m[2][0] * x + m[2][1] * y + m[2][2] * z > 0 &&
        Math.abs(m[0][0] * x + m[0][1] * y + m[0][2] * z) * v.r < room.x &&
        Math.abs(m[1][0] * x + m[1][1] * y + m[1][2] * z) * v.r < room.y &&
        ++n > 60
      )
        return true;
    }
    return false;
  }

  const self: TurnGlobe = {
    get view() {
      return view;
    },
    ready,
    at(place) {
      const s = project(view, place);
      return { x: cx + s.x, y: cy + s.y, z: s.z };
    },
    under: (x, y) => unproject(view, x - cx, y - cy),
    fly,
    holding(a, b, clear = 64) {
      const inside = {
        x: Math.max(30, room.x - Math.min(70, room.x * 0.3)),
        y: Math.max(30, room.y - Math.min(clear, room.y * 0.5)),
      };
      let held = holdBoth(a, b ?? a, inside, base, FRAMED);
      // Two spots in open sea say nothing without a coast to place them by.
      for (let i = 0; i < 3 && held.r > base && !coastIn(held); i++)
        held = { ...held, r: Math.max(base, held.r * 0.66) };
      return held;
    },
    whole: (at) => ({ lon: at.lon, lat: clamp(at.lat, -60, 60), r: base }),
    zoomBy(by) {
      const at = o.focus();
      const s = at && project(view, at);
      // A pin that's on show is what it zooms on, and comes to the middle.
      if (s && s.z > 0.2) {
        const to = view.r * by;
        const pull = by > 1 ? 0.5 : 0;
        void fly(
          {
            ...zoomAt(view, to, s.x, s.y),
            ...(pull
              ? {
                  lon: view.lon + wrap(at.lon - view.lon) * 0.75,
                  lat: view.lat + (at.lat - view.lat) * 0.75,
                }
              : {}),
            r: to,
          },
          240,
        );
        return;
      }
      ease(by, 0, 0);
    },
    turnBy(dx, dy) {
      stop();
      turn(dx, dy);
    },
    home: () => void fly({ ...view, r: base }, 420),
    isWhole: () => view.r < base * 1.12,
    show(place) {
      const s = project(view, place);
      const near =
        s.z > 0.25 &&
        Math.abs(s.x) < room.x * 0.86 &&
        Math.abs(s.y) < room.y * 0.86;
      if (!near) void fly({ ...place, r: view.r }, 220);
    },
    line(next) {
      path = next;
      redraw();
    },
    measure,
    redraw,
    destroy() {
      cancelAnimationFrame(frame);
      theme.disconnect();
      pen?.destroy();
    },
  };
  return self;
}
