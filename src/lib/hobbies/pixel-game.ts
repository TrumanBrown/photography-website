/**
 * The daily puzzles' shared pixel world: Narrow nature's map, recoloured in
 * its day and night palettes at a quarter of the screen's resolution, with a
 * hook each puzzle draws its own game into, plus the drawing parts the
 * answers share (the pin, the dotted line, the finder, the hold's dark, the
 * flash and the ripples in a result's tier colour).
 *
 * Narrow nature (day-list.ts) still draws its own frame; it takes the tier
 * colours and `entryFraction` from here. The answer's pacing is
 * ./day-list-reveal (`revealPlan`), and `planForTier` lends it to a puzzle
 * whose error isn't in km.
 */
import { commas } from "../plain-format";
import {
  createWorldMap,
  graticuleStep,
  type Box,
  type LonLat,
  type WorldMap,
} from "./day-list-map";
import {
  ENCODED,
  PALETTES,
  PIN,
  PIN_PRESS,
  PIN_SQUASH,
  circle,
  line,
  outlined,
  px,
  recolour,
  shade,
  sprite,
  type Frame,
  type Grid,
  type PixelPalette,
} from "./day-list-pixel";
import { hexRgb, type RGB } from "./day-list-tints";
import type { createPinMotion } from "./pin-drop";
import { revealPlan, shadeAt, type RevealPlan } from "./day-list-reveal";
import { prefersReducedMotion } from "../motion";

export type { Box, LonLat, WorldMap, Frame, PixelPalette, RGB };

/* ------------------------------------------------------------- numbers */

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
export const easeOut = (t: number): number =>
  1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInOut = (t: number): number => {
  const k = clamp(t, 0, 1);
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
};
export const easeOutBack = (t: number, s = 1.4): number =>
  1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
export const count = (v: number): string => commas(Math.round(v));

/* -------------------------------------------------------------- timing */

const reduced = () => prefersReducedMotion();
export const now = (): number => performance.now();
/** A duration, or none under reduced motion. */
export const dur = (n: number): number => (reduced() ? 0 : n);
export const wait = (n: number): Promise<void> =>
  new Promise((r) => setTimeout(r, dur(n)));

/** Tween over `ms`, stepping an eased 0 to 1; at once under reduced motion. */
export function tween(
  ms: number,
  step: (k: number) => void,
  ease: (t: number) => number = easeOut,
): Promise<void> {
  const d = dur(ms);
  if (d <= 0) {
    step(1);
    return Promise.resolve();
  }
  const start = now();
  return new Promise((resolve) => {
    const frame = (t: number) => {
      const k = Math.min(1, (t - start) / d);
      step(ease(k));
      if (k < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

/* ----------------------------------------------------------------- geo */

/** Great-circle distance in km. */
export function km(a: LonLat, b: LonLat): number {
  const R = 6371;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Km from a pin to the nearest point of a box (0 inside it). */
export function kmToBox(pin: LonLat, box: Box): number {
  const edge = {
    lat: clamp(pin.lat, box.s, box.n),
    lon: clamp(pin.lon, box.w, box.e),
  };
  return edge.lat === pin.lat && edge.lon === pin.lon ? 0 : km(pin, edge);
}

/**
 * Where the straight line from a pin to a place's middle crosses into its
 * boundary, as a share of the way (0 when the pin is already inside). The
 * line an answer draws stops there, since the distance is measured to the
 * boundary.
 */
export function entryFraction(pin: LonLat, to: LonLat, box: Box): number {
  const axis = (a: number, q: number, lo: number, hi: number) =>
    a < lo ? (lo - a) / (q - a) : a > hi ? (hi - a) / (q - a) : 0;
  return clamp(
    Math.max(
      0,
      axis(pin.lon, to.lon, box.w, box.e),
      axis(pin.lat, to.lat, box.s, box.n),
    ),
    0,
    1,
  );
}

/* ------------------------------------------------------------- the tiers */

export const isDark = (): boolean =>
  document.documentElement.classList.contains("dark");
export const palette = (): PixelPalette =>
  isDark() ? PALETTES.night : PALETTES.day;

/**
 * Each result's colour, by tier (0 a world away to 4 spot on), matching the
 * share squares: red, orange, yellow, green, and the game's amber inside.
 * The verdict banner uses the same ones (`.dl-banner[data-tier]` in
 * src/styles/pixel-game.css and DayList.astro).
 */
export const TIER_RGB: Record<"day" | "night", RGB[]> = {
  day: ["#c8352c", "#ef7f22", "#f0d43a", "#4fae3c", "#ffb000"].map(hexRgb),
  night: ["#f0584f", "#f59238", "#f5dc4a", "#62c44c", "#ffb000"].map(hexRgb),
};
export const tierRgb = (tier: number): RGB =>
  TIER_RGB[isDark() ? "night" : "day"][clamp(Math.round(tier), 0, 4)];

/** The share squares by tier, the same as Narrow nature's. */
export const TIER_SQUARE = [
  "\u{1F7E5}",
  "\u{1F7E7}",
  "\u{1F7E8}",
  "\u{1F7E9}",
  "\u{1F3AF}",
] as const;

/**
 * The reveal's plan for a tier, for a puzzle whose error isn't in km (metres,
 * days): work out the tier in the puzzle's own units, then play it at that
 * tier's pace.
 */
export function planForTier(tier: number): RevealPlan {
  return revealPlan([9000, 2400, 900, 120, 0][clamp(Math.round(tier), 0, 4)]);
}

/* ------------------------------------------------------------ the map */

/** A recoloured frame of the map, with frame pixels per CSS pixel. */
export interface MapFrame extends Frame {
  s: number;
}

export interface DrawGeo {
  /** A place in whole frame pixels. */
  at(lon: number, lat: number): { x: number; y: number };
  map: WorldMap;
  P: PixelPalette;
  /** Frame pixels per CSS pixel. */
  s: number;
}

export interface PixelMapOptions {
  canvas: HTMLCanvasElement;
  surface: HTMLElement;
  onTap?: (at: LonLat) => void;
  focusPoint?: () => LonLat | null;
  onView?: (map: WorldMap) => void;
  /** Draw the game into the recoloured frame. True while still moving. */
  draw?: (f: MapFrame, g: DrawGeo) => boolean | void;
  /** Frame pixels per CSS pixel: 0.25 on a laptop, 0.5 on a phone. */
  pixelScale?: () => number;
  /** The widest the world is drawn, width over height. */
  maxAspect?: number;
  /** The narrowest the world is drawn; a narrower canvas shows its middle. */
  minAspect?: number;
  shownWidth?: () => number;
}

/** The world map in Narrow nature's pixel world, with a hook to draw on it. */
export function pixelMap(o: PixelMapOptions): WorldMap | null {
  // The draw pass reads its frame back every time, so the canvas keeps its
  // pixels where the CPU can reach them.
  o.canvas.getContext("2d", { willReadFrequently: true });
  let classes: Uint8Array | null = null;
  let grid: Grid | null = null;

  function gridFor(wm: WorldMap, W: number, H: number, s: number): Grid {
    const cols =
      grid?.cols.length === W ? grid.cols.fill(0) : new Uint8Array(W);
    const rows =
      grid?.rows.length === H ? grid.rows.fill(0) : new Uint8Array(H);
    const step = graticuleStep(wm.worldWidth / 360);
    const nw = wm.unproject(0, 0);
    const se = wm.unproject(wm.width, wm.height);
    for (
      let lon = Math.ceil(nw.lon / step) * step;
      lon <= se.lon;
      lon += step
    ) {
      if (Math.abs(lon) % 360 === 180) continue;
      const x = Math.floor((Math.round(wm.project(lon, 0).x) + 0.5) * s);
      if (x >= 0 && x < W) cols[x] = 1;
    }
    for (
      let lat = Math.ceil(se.lat / step) * step;
      lat <= nw.lat;
      lat += step
    ) {
      if (Math.abs(lat) >= 90) continue;
      const y = Math.floor((Math.round(wm.project(0, lat).y) + 0.5) * s);
      if (y >= 0 && y < H) rows[y] = 1;
    }
    grid = { cols, rows };
    return grid;
  }

  return createWorldMap({
    canvas: o.canvas,
    surface: o.surface,
    onTap: o.onTap,
    focusPoint: o.focusPoint,
    onView: o.onView,
    wheelZoom: true,
    colours: () => ENCODED,
    pixelScale: o.pixelScale ?? (() => 0.25),
    maxAspect: o.maxAspect ?? 2,
    minAspect: o.minAspect,
    shownWidth: o.shownWidth,
    drawOverlay(ctx, wm) {
      const c = ctx.canvas;
      const W = c.width;
      const H = c.height;
      if (!W || !H || !wm.width) return;
      const P = palette();
      const img = ctx.getImageData(0, 0, W, H);
      if (!classes || classes.length !== W * H) classes = new Uint8Array(W * H);
      const s = W / wm.width;
      const f: MapFrame = { d: img.data, W, H, P, s };
      recolour(f, classes, wm.project(0, -90).y * s, gridFor(wm, W, H, s));
      const at = (lon: number, lat: number) => {
        const p = wm.project(lon, lat);
        return { x: Math.floor(p.x * s), y: Math.floor(p.y * s) };
      };
      const busy = o.draw ? o.draw(f, { at, map: wm, P, s }) : false;
      ctx.putImageData(img, 0, 0);
      if (busy) wm.redraw();
    },
  });
}

/* --------------------------------------------------- drawing the answer */

/**
 * The hold's darkening: the frame darkens towards the palette's ink in
 * three steps round a pool of light at (cx, cy), the light reaching `inner`
 * frame pixels and the dark full by `outer`.
 */
export function darken(
  f: Frame,
  cx: number,
  cy: number,
  inner: number,
  outer: number,
  amount: number,
): void {
  if (amount <= 0) return;
  const [ir, ig, ib] = f.P.ink;
  const d = f.d;
  for (let y = 0; y < f.H; y++) {
    const dy = (y - cy) ** 2;
    for (let x = 0; x < f.W; x++) {
      const k = shadeAt(Math.sqrt((x - cx) ** 2 + dy), inner, outer, amount);
      if (!k) continue;
      const i = (y * f.W + x) * 4;
      d[i] += (ir - d[i]) * k;
      d[i + 1] += (ig - d[i + 1]) * k;
      d[i + 2] += (ib - d[i + 2]) * k;
    }
  }
}

/** Mix the whole frame towards `col` by `k`: the flash at the hit. */
export function flashFrame(f: Frame, col: RGB, k: number): void {
  if (k <= 0) return;
  const d = f.d;
  for (let i = 0; i < d.length; i += 4) {
    d[i] += (col[0] - d[i]) * k;
    d[i + 1] += (col[1] - d[i + 1]) * k;
    d[i + 2] += (col[2] - d[i + 2]) * k;
  }
}

/** A ripple ring in `col` with ink either side, so it reads on any ground. */
export function ripple(
  f: Frame,
  x: number,
  y: number,
  r: number,
  col: RGB,
  dotted = false,
): void {
  circle(f, x, y, r + 1, f.P.ink, dotted);
  if (r > 1) circle(f, x, y, r - 1, f.P.ink, dotted);
  circle(f, x, y, r, col, dotted);
}

/** A dotted line in `col` with an ink shadow under it, marching by `phase`. */
export function dotted(
  f: Frame,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: RGB,
  phase = 0,
): void {
  const pts = line(x0, y0, x1, y1);
  for (let i = 0; i < pts.length; i++) {
    if ((i + 4 - (phase % 4)) % 4 < 2) {
      px(f, pts[i][0], pts[i][1] + 1, f.P.ink);
      px(f, pts[i][0], pts[i][1], col);
    }
  }
}

/** The amber pin at (x, y), standing on its point. */
export function pin(
  f: Frame,
  x: number,
  y: number,
  pose: "stand" | "press" = "stand",
): void {
  const P = f.P;
  const key = { o: P.ink, a: P.pin, h: P.pinHi, d: P.pinLo };
  shade(f, x - 1, y + 1, 0.55);
  shade(f, x, y + 1, 0.55);
  shade(f, x + 1, y + 1, 0.55);
  if (pose === "press") sprite(f, PIN_PRESS, 3, 6, x, y, key);
  else sprite(f, PIN, 3, 7, x, y, key);
}

/**
 * The pin as Narrow nature draws it, in its pose from `createPinMotion`:
 * landing rings, an old pin lifting out, and the pin itself. True while
 * anything still moves.
 */
export function drawPinMotion(
  f: MapFrame,
  g: DrawGeo,
  pins: ReturnType<typeof createPinMotion>,
  at: LonLat | null,
): boolean {
  const P = f.P;
  const key = { o: P.ink, a: P.pin, h: P.pinHi, d: P.pinLo };
  const pf = pins.frame(at);
  const u = f.s;
  for (const r of pf.rings) {
    const p = g.at(r.at.lon, r.at.lat);
    const rr = Math.max(2, Math.round(r.r * u * 1.3));
    circle(f, p.x, p.y, rr, r.alpha > 0.3 ? P.ring : P.dots, r.alpha < 0.42);
  }
  for (const l of pf.lifting) {
    if (l.pose.alpha < 0.3) continue;
    const p = g.at(l.at.lon, l.at.lat);
    sprite(
      f,
      PIN,
      3,
      7,
      p.x + Math.round(l.pose.x * u),
      p.y + Math.round(l.pose.y * u),
      { o: P.ink, a: P.pinLo, h: P.pin, d: P.pinLo },
    );
  }
  if (at && pf.pin) {
    const p = g.at(at.lon, at.lat);
    const pose = pf.pin;
    shade(f, p.x - 1, p.y + 1, 0.55);
    shade(f, p.x, p.y + 1, 0.55);
    shade(f, p.x + 1, p.y + 1, 0.55);
    const x = p.x + Math.round(pose.x * u);
    const y = p.y + Math.round(pose.y * u);
    if (pose.alpha < 0.15) {
      // Still too high and faint to show.
    } else if (pose.sx > 1.05 && pose.sy < 0.95) {
      sprite(f, PIN_SQUASH, 4, 5, x, y, key);
    } else if (pose.sx < 0.94) {
      sprite(f, PIN_PRESS, 3, 6, x, y, key);
    } else {
      sprite(f, PIN, 3, 7, x, y, key);
    }
  }
  return pf.busy;
}

/**
 * The red finder from the globe's opening scene: four brackets round a box,
 * `k` from 0 (far out) to 1 (locked on), squeezed by `pulse` pixels.
 */
export function finder(
  f: Frame,
  box: { x0: number; y0: number; x1: number; y1: number },
  k: number,
  pulse = 0,
  overshoot = 1.6,
): void {
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const tw = Math.max(4, (box.x1 - box.x0) / 2 + 3);
  const th = Math.max(4, (box.y1 - box.y0) / 2 + 3);
  const start = Math.max(f.W, f.H) * 0.62;
  const e = easeOutBack(k, overshoot);
  // The snap past the place is two pixels at most, so it never swallows it.
  const hw = Math.round(Math.max(tw - 2, lerp(start, tw, e))) - pulse;
  const hh = Math.round(Math.max(th - 2, lerp(start, th, e))) - pulse;
  const arm = Math.round(clamp(Math.min(hw, hh) * 0.45, 2, 5));
  const pts: [number, number][] = [];
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const x = Math.round(cx + sx * hw);
    const y = Math.round(cy + sy * hh);
    for (let q = 0; q <= arm; q++) {
      pts.push([x - sx * q, y]);
      if (q) pts.push([x, y - sy * q]);
    }
  }
  outlined(f, pts, f.P.box);
}
