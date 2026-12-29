/**
 * A globe for the daily puzzles: every country's outline on a ball you can turn,
 * in their pixels and their palettes, with any country filled in any color.
 * Getting warmer is played on it. It knows nothing of the game: the outlines,
 * the colors and what's drawn on top are handed to it.
 *
 * Each frame is worked out from scratch on the CPU, a pixel of its own at a
 * time. Every outline that faces us is turned, laid flat and filled into a grid
 * of ids (which country is each pixel in), and then the grid is painted: sea,
 * coast, five steps of land from the relief, borders, and heat. That's a few
 * milliseconds, it can't smear or shimmer the way a stretched picture does, and
 * it's as sharp close up as it is far off.
 */
import { prefersReducedMotion } from "../motion";
import { unpackCoords } from "./downstream-core";
import { hexRgb, type RGB } from "./day-list-tints";
import {
  clamp,
  isDark,
  now,
  palette,
  type Frame,
  type PixelPalette,
} from "./pixel-game";

const RAD = Math.PI / 180;

/** The world as scripts/build-getting-warmer.mjs writes it: packed rings. */
export interface PackedWorld {
  scale: number;
  /** Each country's, in the order of its name. */
  rings: string[][];
  /** Land that's nobody's to guess. */
  rest: string[];
  wet: string[];
}

/** Land that isn't one of the countries, and lakes, in the grid of ids. */
const PLAIN = 255;
const LAKE = 254;

/** Every outline as points on a ball of radius 1, the biggest drawn first. */
interface Outlines {
  xyz: Float32Array;
  start: Int32Array;
  size: Int32Array;
  id: Uint8Array;
  /** The middle of each, and the sine of how far it reaches from there. */
  mid: Float32Array;
  reach: Float32Array;
}

export function unpackWorld(p: PackedWorld): Outlines {
  const rings: { id: number; pts: number[]; mid: number[]; reach: number }[] =
    [];
  const add = (packed: string, id: number) => {
    const flat = unpackCoords(packed, p.scale);
    const pts: number[] = [];
    const n = flat.length / 2;
    const put = (lon: number, lat: number) => {
      const c = Math.cos(lat * RAD);
      pts.push(
        c * Math.sin(lon * RAD),
        Math.sin(lat * RAD),
        c * Math.cos(lon * RAD),
      );
    };
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const [x0, y0, x1, y1] = [
        flat[2 * i],
        flat[2 * i + 1],
        flat[2 * j],
        flat[2 * j + 1],
      ];
      // A long straight border runs along its parallel, not across the ball.
      const cuts = Math.max(
        1,
        Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 2),
      );
      for (let k = 0; k < cuts; k++)
        put(x0 + ((x1 - x0) * k) / cuts, y0 + ((y1 - y0) * k) / cuts);
    }
    const mid = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) mid[i % 3] += pts[i];
    const len = Math.hypot(...mid) || 1;
    for (let d = 0; d < 3; d++) mid[d] /= len;
    let least = 1;
    for (let i = 0; i < pts.length; i += 3)
      least = Math.min(
        least,
        pts[i] * mid[0] + pts[i + 1] * mid[1] + pts[i + 2] * mid[2],
      );
    rings.push({
      id,
      pts,
      mid,
      reach: Math.sqrt(Math.max(0, 1 - Math.max(0, least) ** 2)),
    });
  };
  p.rings.forEach((list, i) => list.forEach((r) => add(r, i + 1)));
  for (const r of p.rest) add(r, PLAIN);
  // Big ones first, so a country inside another (Lesotho) goes on top of it.
  rings.sort((a, b) => b.reach - a.reach);
  for (const r of p.wet) add(r, LAKE);

  const total = rings.reduce((s, r) => s + r.pts.length, 0);
  const out: Outlines = {
    xyz: new Float32Array(total),
    start: new Int32Array(rings.length),
    size: new Int32Array(rings.length),
    id: new Uint8Array(rings.length),
    mid: new Float32Array(rings.length * 3),
    reach: new Float32Array(rings.length),
  };
  let at = 0;
  rings.forEach((r, i) => {
    out.xyz.set(r.pts, at);
    out.start[i] = at;
    out.size[i] = r.pts.length / 3;
    out.id[i] = r.id;
    out.mid.set(r.mid, i * 3);
    out.reach[i] = r.reach;
    at += r.pts.length;
  });
  return out;
}

/** Which way the globe faces, and how near it is: 1 is all of it. */
export interface View {
  lon: number;
  lat: number;
  zoom: number;
}

/** A ball facing (lon, lat), `R` across from its middle at (cx, cy). */
export interface Ball {
  lon: number;
  lat: number;
  R: number;
  cx: number;
  cy: number;
}

/** Where a place is on a ball, and whether it's on the near side. */
export function onBall(
  b: Ball,
  lon: number,
  lat: number,
): { x: number; y: number; front: boolean } {
  const [p, q] = [lat * RAD, b.lat * RAD];
  const d = (lon - b.lon) * RAD;
  const c = Math.cos(p) * Math.cos(d);
  return {
    x: b.cx + b.R * Math.cos(p) * Math.sin(d),
    y: b.cy - b.R * (Math.sin(p) * Math.cos(q) - c * Math.sin(q)),
    front: Math.sin(p) * Math.sin(q) + c * Math.cos(q) > 0,
  };
}

/** The place under a point of a ball, or null past its edge. */
export function underBall(
  b: Ball,
  x: number,
  y: number,
): { lon: number; lat: number } | null {
  const nx = (x - b.cx) / b.R;
  const ny = (b.cy - y) / b.R;
  const r2 = nx * nx + ny * ny;
  if (r2 >= 1) return null;
  const nz = Math.sqrt(1 - r2);
  const q = b.lat * RAD;
  const lat = Math.asin(clamp(ny * Math.cos(q) + nz * Math.sin(q), -1, 1));
  const lon = b.lon + Math.atan2(nx, nz * Math.cos(q) - ny * Math.sin(q)) / RAD;
  return { lon: wrap(lon), lat: lat / RAD };
}

/** The same turn, between -180 and 180. */
export const wrap = (deg: number): number =>
  ((((deg + 180) % 360) + 360) % 360) - 180;

/** The most crossings one outline can have on one row. */
const CROSSINGS = 256;

/** The grid of ids, and what's needed to fill it, kept from frame to frame. */
export class Grid {
  W = 0;
  H = 0;
  ids = new Uint8Array(0);
  /** Pixels each country came out as, by id. */
  counts = new Int32Array(256);
  private xs = new Float32Array(1024);
  private ys = new Float32Array(1024);
  private rowX = new Float32Array(0);
  private rowN = new Uint16Array(0);

  size(W: number, H: number): void {
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.ids = new Uint8Array(W * H);
    this.rowX = new Float32Array(H * CROSSINGS);
    this.rowN = new Uint16Array(H);
  }

  /** Every outline that faces us and is on the frame, filled in. */
  fill(o: Outlines, b: Ball): void {
    const { W, H, ids, counts, rowX, rowN } = this;
    ids.fill(0);
    counts.fill(0);
    const { R, cx, cy } = b;
    const [sL, cL] = [Math.sin(b.lon * RAD), Math.cos(b.lon * RAD)];
    const [sP, cP] = [Math.sin(b.lat * RAD), Math.cos(b.lat * RAD)];
    for (let r = 0; r < o.start.length; r++) {
      const wide = o.reach[r] * R;
      // Too small to show at this size.
      if (wide < 0.3) continue;
      const [mx, my, mz] = [o.mid[r * 3], o.mid[r * 3 + 1], o.mid[r * 3 + 2]];
      const turned = mz * cL + mx * sL;
      const depth = my * sP + turned * cP;
      if (depth < -o.reach[r]) continue;
      const px = cx + R * (mx * cL - mz * sL);
      const py = cy - R * (my * cP - turned * sP);
      if (px + wide < 0 || px - wide > W || py + wide < 0 || py - wide > H)
        continue;
      const id = o.id[r];
      const n = o.size[r];
      let filled = 0;
      if (wide > 0.75) {
        if (n > this.xs.length) {
          this.xs = new Float32Array(n * 2);
          this.ys = new Float32Array(n * 2);
        }
        const { xs, ys } = this;
        let top = Infinity;
        let bottom = -Infinity;
        for (let i = 0, k = o.start[r]; i < n; i++, k += 3) {
          const vx = o.xyz[k];
          const vy = o.xyz[k + 1];
          const vz = o.xyz[k + 2];
          const t = vz * cL + vx * sL;
          let sx = vx * cL - vz * sL;
          let sy = vy * cP - t * sP;
          if (vy * sP + t * cP < 0) {
            // Round the back: out to the edge it went over.
            const l = Math.sqrt(sx * sx + sy * sy) || 1;
            sx /= l;
            sy /= l;
          }
          xs[i] = cx + R * sx;
          const y = cy - R * sy;
          ys[i] = y;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
        const y0 = Math.max(0, Math.floor(top));
        const y1 = Math.min(H - 1, Math.ceil(bottom));
        for (let i = 0, j = n - 1; i < n; j = i++) {
          const ya = ys[j];
          const yb = ys[i];
          const lo = Math.ceil((ya < yb ? ya : yb) - 0.5);
          const hi = Math.ceil((ya < yb ? yb : ya) - 0.5) - 1;
          if (hi < lo) continue;
          const xa = xs[j];
          const slope = (xs[i] - xa) / (yb - ya);
          for (let y = lo < y0 ? y0 : lo; y <= hi && y <= y1; y++) {
            const m = rowN[y];
            if (m === CROSSINGS) continue;
            rowX[y * CROSSINGS + m] = xa + (y + 0.5 - ya) * slope;
            rowN[y] = m + 1;
          }
        }
        for (let y = y0; y <= y1; y++) {
          const m = rowN[y];
          if (!m) continue;
          rowN[y] = 0;
          const row = y * CROSSINGS;
          for (let i = 1; i < m; i++) {
            const v = rowX[row + i];
            let k = i - 1;
            while (k >= 0 && rowX[row + k] > v) {
              rowX[row + k + 1] = rowX[row + k];
              k--;
            }
            rowX[row + k + 1] = v;
          }
          for (let i = 0; i + 1 < m; i += 2) {
            let from = Math.ceil(rowX[row + i] - 0.5);
            let to = Math.ceil(rowX[row + i + 1] - 0.5);
            if (from < 0) from = 0;
            if (to > W) to = W;
            if (to <= from) continue;
            ids.fill(id, y * W + from, y * W + to);
            filled += to - from;
          }
        }
      }
      if (!filled && depth > 0 && id !== LAKE) {
        // An island that fell between the pixels still gets one.
        const [x, y] = [Math.floor(px), Math.floor(py)];
        if (x >= 0 && y >= 0 && x < W && y < H && !ids[y * W + x]) {
          ids[y * W + x] = id;
          filled = 1;
        }
      }
      counts[id] += filled;
    }
  }
}

/* ------------------------------------------------------------- the colours */

/** What's behind the globe, the crease of its shadow, and its borders. */
const SKY = {
  day: {
    space: hexRgb("#122a5b"),
    star: hexRgb("#5577b8"),
    bright: hexRgb("#b9c9de"),
    drop: hexRgb("#0a1838"),
    border: hexRgb("#2c5f36"),
  },
  night: {
    space: hexRgb("#071230"),
    star: hexRgb("#1f3a72"),
    bright: hexRgb("#8fa3c4"),
    drop: hexRgb("#02060f"),
    border: hexRgb("#0a1f1a"),
  },
};

const packed = (c: RGB): number =>
  new Uint32Array(Uint8ClampedArray.of(c[0], c[1], c[2], 255).buffer)[0];
const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
const hash = (x: number, y: number): number => {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** How a country is filled in: one of the page's colors, or the game's amber. */
export type Fill = number | "amber";

interface Paint {
  fill: Fill;
  /** Its colour over each step of land. */
  land: Uint32Array;
  /** When it was filled in, for the colour running out over it. */
  at: number;
}

/** Where each step of land starts, by the relief's grey. */
const STEPS = [128, 160, 192, 206];
const FLOOD_MS = 420;
/** Sines of latitude to rows of the relief. */
const ROWS = 2048;

export interface WarmFrame extends Frame {
  ball: Ball;
  /** Frame pixels per CSS pixel. */
  s: number;
}

export interface GlobeOptions {
  canvas: HTMLCanvasElement;
  surface: HTMLElement;
  world: PackedWorld;
  /** Each country's middle, in the order of its name. */
  at: readonly [number, number][];
  /** The colors a country can be filled in with, as hex. */
  colors: readonly string[];
  /** How high the land is, as one grey picture of the world. */
  relief: string;
  /** CSS pixels to one of the globe's, before it's fitted to the screen's. */
  pixel: () => number;
  onTap?: (country: number | null) => void;
  /** After every frame, for the labels. */
  onDraw?: () => void;
  /** Draw on top. True while something's still moving. */
  over?: (f: WarmFrame, t: number) => boolean;
}

export interface WarmGlobe {
  readonly view: View;
  /** The part of the screen the whole globe is fitted to, CSS px. */
  setRoom(room: { x: number; y: number; r: number }, animate?: boolean): void;
  turnTo(to: Partial<View>, ms?: number): Promise<void>;
  zoomBy(k: number): void;
  turnBy(dx: number, dy: number): void;
  home(): void;
  /** Fill a country in, its color running out over it after `wait` ms, or at once. */
  fill(country: number, how: Fill, wait: number | null): void;
  clear(): void;
  /** On the screen, CSS px. */
  project(lon: number, lat: number): { x: number; y: number; front: boolean };
  redraw(): void;
  measure(): void;
  /** How big the whole of it is now, middle to edge, CSS px. */
  readonly radius: number;
  /** How long the last frame took to work out, ms, for the checks. */
  readonly cost: number;
}

export const MAX_ZOOM = 20;
const MAX_LAT = 84;

export function createWarmGlobe(o: GlobeOptions): WarmGlobe | null {
  const { canvas, surface } = o;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const world = unpackWorld(o.world);
  const colors = o.colors.map(hexRgb);
  const grid = new Grid();
  let img: ImageData | null = null;
  let out = new Uint32Array(0);

  const view: View = { lon: 12, lat: 18, zoom: 1 };
  let room = { x: 0, y: 0, r: 100 };
  /** Frame pixels per CSS pixel. */
  let s = 0.5;
  let cost = 0;

  const ballCss = (): Ball => ({
    lon: view.lon,
    lat: view.lat,
    R: room.r * view.zoom,
    cx: room.x,
    cy: room.y,
  });

  /* --------------------------------------------------------- the relief */

  let grey: Uint8Array | null = null;
  let [gw, gh] = [0, 0];
  const rowOf = new Float32Array(ROWS + 1);
  void (async () => {
    try {
      const im = new Image();
      im.src = o.relief;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = im.naturalWidth;
      c.height = im.naturalHeight;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const px = new Uint8Array(c.width * c.height);
      for (let i = 0; i < px.length; i++) px[i] = d[i * 4];
      [gw, gh] = [c.width, c.height];
      for (let i = 0; i <= ROWS; i++)
        rowOf[i] = clamp(
          (0.5 - Math.asin((i / ROWS) * 2 - 1) / Math.PI) * gh - 0.5,
          0,
          gh - 1.001,
        );
      grey = px;
      redraw();
    } catch {
      /* the land stays one green, and the game plays the same */
    }
  })();

  /* --------------------------------------------------------- the painting */

  const paints = new Map<number, Paint>();
  const byId: (Paint | undefined)[] = new Array(256);
  /** Pixels of each that came out in its color, by id, this frame. */
  const shown = new Int32Array(256);

  interface Inks {
    dark: boolean;
    P: PixelPalette;
    sea: number;
    shallow: number;
    coast: number;
    dots: number;
    ink: number;
    border: number;
    land: Uint32Array;
    space: number;
    star: number;
    bright: number;
    drop: number;
  }
  let inks: Inks | null = null;
  function inksNow(): Inks {
    const dark = isDark();
    if (inks?.dark === dark) return inks;
    const P = palette();
    const sky = dark ? SKY.night : SKY.day;
    inks = {
      dark,
      P,
      sea: packed(P.sea),
      shallow: packed(P.shallow),
      coast: packed(P.coast),
      dots: packed(P.dots),
      ink: packed(P.ink),
      border: packed(sky.border),
      land: Uint32Array.from(P.land.map(packed)),
      space: packed(sky.space),
      star: packed(sky.star),
      bright: packed(sky.bright),
      drop: packed(sky.drop),
    };
    for (const p of paints.values()) dress(p, P);
    return inks;
  }
  function dress(p: Paint, P: PixelPalette): void {
    const col = p.fill === "amber" ? P.pin : colors[p.fill];
    // The ground shows through a little, so it's still the same map.
    p.land = Uint32Array.from(P.land.map((l) => packed(mix(col, l, 0.1))));
  }

  /** Behind the globe: space, a few stars, and the globe's own hard drop. */
  function paintSpace(b: Ball, k: Inks): void {
    const { W, H } = grid;
    out.fill(k.space);
    // A star to each big square of sky, put anywhere in it.
    const step = 34;
    for (let y = 0; y < H; y += step)
      for (let x = 0; x < W; x += step) {
        const r = hash(x, y);
        if (r > 0.62) continue;
        const px = x + Math.floor(hash(x + 1, y) * step);
        const py = y + Math.floor(hash(x, y + 1) * step);
        if (px >= W || py >= H) continue;
        out[py * W + px] = r < 0.12 ? k.bright : k.star;
      }
    const off = Math.max(3, Math.round(7 * s));
    const R = b.R + 1.5;
    disc(b.cx + off, b.cy + off, R, k.drop);
    disc(b.cx, b.cy, R, k.ink);
  }
  function disc(cx: number, cy: number, R: number, col: number): void {
    const { W, H } = grid;
    const y1 = Math.min(H - 1, Math.floor(cy + R));
    for (let y = Math.max(0, Math.floor(cy - R)); y <= y1; y++) {
      const dy = y + 0.5 - cy;
      const half = Math.sqrt(R * R - dy * dy);
      if (!(half > 0)) continue;
      const x0 = Math.max(0, Math.ceil(cx - half - 0.5));
      const x1 = Math.min(W, Math.ceil(cx + half - 0.5));
      if (x1 > x0) out.fill(col, y * W + x0, y * W + x1);
    }
  }

  /** The globe itself, from the grid of ids. True while a colour's running out. */
  function paintBall(b: Ball, k: Inks, t: number): boolean {
    const { W, H, ids } = grid;
    const { R, cx, cy } = b;
    const [sP, cP] = [Math.sin(b.lat * RAD), Math.cos(b.lat * RAD)];
    const { sea, shallow, coast, border, land } = k;
    let moving = false;
    shown.fill(0);
    /** How far each one's colour has run, squared, and from where. */
    const run = new Map<number, { r2: number; x: number; y: number }>();
    for (const [i, p] of paints) {
      const e = (t - p.at) / FLOOD_MS;
      if (e >= 1) continue;
      moving = true;
      const q = onBall(b, ...o.at[i]);
      const far = Math.max(W, H) * 0.7;
      run.set(i + 1, {
        r2: (far * Math.max(0, e) ** 1.7) ** 2,
        x: q.x,
        y: q.y,
      });
    }
    const g = grey;
    const perLon = gw / (2 * Math.PI);
    const lon0 = (b.lon * RAD + Math.PI) * perLon - 0.5;
    const last = Math.min(H - 1, Math.floor(cy + R));
    const inv = 1 / R;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= last; y++) {
      const ny = (cy - y - 0.5) * inv;
      const flat = 1 - ny * ny;
      if (flat <= 0) continue;
      const half = Math.sqrt(flat) * R;
      const x0 = Math.max(0, Math.ceil(cx - half - 0.5));
      const x1 = Math.min(W - 1, Math.ceil(cx + half - 0.5) - 1);
      for (let x = x0, i = y * W + x0; x <= x1; x++, i++) {
        const v = ids[i];
        const right = x < x1 ? ids[i + 1] : v;
        const below = y < last ? ids[i + W] : v;
        const nx = (x + 0.5 - cx) * inv;
        const nz = Math.sqrt(Math.max(0, flat - nx * nx));
        let c: number;
        if (v === 0 || v === LAKE) {
          const left = x > x0 ? ids[i - 1] : v;
          const above = y > 0 ? ids[i - W] : v;
          const pr = byId[right];
          const pb = byId[below];
          if ((pr && !run.has(right)) || (pb && !run.has(below))) c = k.ink;
          else
            c =
              (right !== 0 && right !== LAKE) ||
              (below !== 0 && below !== LAKE) ||
              (left !== 0 && left !== LAKE) ||
              (above !== 0 && above !== LAKE)
                ? shallow
                : sea;
        } else {
          let p = byId[v];
          if (p && run.size) {
            const f = run.get(v);
            if (f && (x - f.x) ** 2 + (y - f.y) ** 2 > f.r2) p = undefined;
          }
          if (v !== right || v !== below) {
            const other = v !== right ? right : below;
            const wet = other === 0 || other === LAKE;
            const inked =
              (byId[v] && !run.has(v)) ||
              (byId[right] && !run.has(right)) ||
              (byId[below] && !run.has(below));
            if (inked) c = k.ink;
            else c = wet ? coast : border;
          } else {
            const left = x > x0 ? ids[i - 1] : v;
            const above = y > 0 ? ids[i - W] : v;
            if (!p && (left === 0 || above === 0)) c = coast;
            else {
              let step = 1;
              if (g) {
                const sinLat = ny * cP + nz * sP;
                const lon = lon0 + Math.atan2(nx, nz * cP - ny * sP) * perLon;
                const fy = rowOf[((sinLat + 1) * 0.5 * ROWS) | 0];
                const u = lon < 0 ? lon + gw : lon >= gw ? lon - gw : lon;
                const gx = u | 0;
                const gy = fy | 0;
                const a = u - gx;
                const e = fy - gy;
                const n = gx + 1 >= gw ? gx + 1 - gw : gx + 1;
                const q = gy * gw;
                const h =
                  (g[q + gx] * (1 - a) + g[q + n] * a) * (1 - e) +
                  (g[q + gw + gx] * (1 - a) + g[q + gw + n] * a) * e;
                step =
                  h < STEPS[0]
                    ? 0
                    : h < STEPS[1]
                      ? 1
                      : h < STEPS[2]
                        ? 2
                        : h < STEPS[3]
                          ? 3
                          : 4;
              }
              if (p) shown[v]++;
              c = p ? p.land[step] : land[step];
            }
          }
        }
        // The side away from the light, in two steps with a dithered edge.
        const lit = nz * 0.74 - nx * 0.42 + ny * 0.52;
        if (lit < 0.3 || (lit < 0.4 && (x + y) % 2 === 0))
          c = ((c - ((c >>> 3) & 0x1f1f1f1f)) | 0xff000000) >>> 0;
        out[i] = c;
      }
    }
    return moving;
  }

  /** Lines of longitude and latitude as dots over the sea. */
  function paintGraticule(b: Ball, k: Inks): void {
    const { W, H, ids } = grid;
    const [sP, cP] = [Math.sin(b.lat * RAD), Math.cos(b.lat * RAD)];
    // A dot about every four pixels, wherever they are.
    const step = Math.max(0.12, 230 / b.R);
    const put = (lat: number, dLon: number) => {
      const [sin, cos] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
      const c = cos * Math.cos(dLon);
      if (sin * sP + c * cP <= 0) return;
      const x = Math.floor(b.cx + b.R * cos * Math.sin(dLon));
      const y = Math.floor(b.cy - b.R * (sin * cP - c * sP));
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      if (ids[i] === 0 && out[i] === k.sea) out[i] = k.dots;
    };
    for (let lon = 0; lon < 360; lon += 30) {
      const d = (lon - b.lon) * RAD;
      for (let lat = -80; lat <= 80; lat += step) put(lat, d);
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const along = step / Math.cos(lat * RAD);
      for (let lon = 0; lon < 360; lon += along) put(lat, (lon - b.lon) * RAD);
    }
  }

  /** The ones too small to see from here, as a square where they are. */
  function paintSpecks(b: Ball, k: Inks): void {
    const { W, H } = grid;
    for (const [i, p] of paints) {
      // By what's in its color: a country of small islands (the Maldives) can
      // be a hundred pixels and every one of them coast.
      if (shown[i + 1] > 9) continue;
      const q = onBall(b, ...o.at[i]);
      if (!q.front) continue;
      const [x, y] = [Math.floor(q.x), Math.floor(q.y)];
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (Math.abs(dx) === 2 && Math.abs(dy) === 2) continue;
          const [px, py] = [x + dx, y + dy];
          if (px < 0 || py < 0 || px >= W || py >= H) continue;
          const edge = Math.abs(dx) === 2 || Math.abs(dy) === 2;
          out[py * W + px] = edge ? k.ink : p.land[1];
        }
    }
  }

  function draw(t: number): boolean {
    if (!grid.W || !img) return false;
    const began = now();
    const k = inksNow();
    const css = ballCss();
    const b: Ball = { ...css, R: css.R * s, cx: css.cx * s, cy: css.cy * s };
    grid.fill(world, b);
    paintSpace(b, k);
    let moving = paintBall(b, k, t);
    paintGraticule(b, k);
    paintSpecks(b, k);
    if (o.over) {
      const f: WarmFrame = {
        d: img.data,
        W: grid.W,
        H: grid.H,
        P: k.P,
        ball: b,
        s,
      };
      if (o.over(f, t)) moving = true;
    }
    ctx!.putImageData(img, 0, 0);
    cost = now() - began;
    o.onDraw?.();
    return moving;
  }

  /* --------------------------------------------------------- the frames */

  let asked = 0;
  function redraw(): void {
    if (asked) return;
    asked = requestAnimationFrame(tick);
  }
  /** What's moving the globe: a planned turn, or the throw it was let go with. */
  let turn: ((t: number) => boolean) | null = null;
  let done: (() => void) | null = null;
  function tick(t: number): void {
    asked = 0;
    let moving = false;
    if (turn) {
      if (turn(t)) moving = true;
      else stop();
    }
    if (draw(t)) moving = true;
    if (moving) redraw();
  }
  function stop(): void {
    turn = null;
    const end = done;
    done = null;
    end?.();
  }
  const ease = (x: number) =>
    x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;

  function turnTo(to: Partial<View>, ms = 700): Promise<void> {
    stop();
    const from = { ...view };
    const dLon = to.lon === undefined ? 0 : wrap(to.lon - from.lon);
    const lat = clamp(to.lat ?? from.lat, -MAX_LAT, MAX_LAT);
    const zoom = clamp(to.zoom ?? from.zoom, 1, MAX_ZOOM);
    const land = () => {
      view.lon = wrap(from.lon + dLon);
      view.lat = lat;
      view.zoom = zoom;
    };
    if (ms <= 0 || prefersReducedMotion()) {
      land();
      redraw();
      return Promise.resolve();
    }
    const start = now();
    // Close up, a long way round pulls back to see where it's going.
    const far = Math.hypot(
      dLon * Math.cos(((from.lat + lat) / 2) * RAD),
      lat - from.lat,
    );
    const dip =
      Math.min(from.zoom, zoom) > 1.4 ? clamp((far - 20) / 60, 0, 1) : 0;
    return new Promise((resolve) => {
      done = resolve;
      turn = (t) => {
        const k = clamp((t - start) / ms, 0, 1);
        if (k >= 1) {
          land();
          return false;
        }
        const e = ease(k);
        view.lon = wrap(from.lon + dLon * e);
        view.lat = from.lat + (lat - from.lat) * e;
        const near = Math.exp(
          Math.log(from.zoom) + (Math.log(zoom) - Math.log(from.zoom)) * e,
        );
        view.zoom = Math.max(1, near * (1 - 0.6 * dip * Math.sin(Math.PI * e)));
        return true;
      };
      redraw();
    });
  }

  function fling(vLon: number, vLat: number): void {
    if (prefersReducedMotion() || Math.hypot(vLon, vLat) < 14) return;
    let last = now();
    turn = (t) => {
      const dt = clamp((t - last) / 1000, 0, 0.05);
      last = t;
      view.lon = wrap(view.lon + vLon * dt);
      view.lat = clamp(view.lat + vLat * dt, -MAX_LAT, MAX_LAT);
      const slow = Math.exp(-dt * 3.4);
      vLon *= slow;
      vLat *= slow;
      return Math.hypot(vLon, vLat) > 1.5 / view.zoom;
    };
    redraw();
  }

  /** Come nearer or go back, keeping what's under (x, y) under it. */
  function zoomAt(k: number, x: number, y: number): void {
    const before = underBall(ballCss(), x, y);
    view.zoom = clamp(view.zoom * k, 1, MAX_ZOOM);
    if (before && view.zoom > 1.02) {
      const after = underBall(ballCss(), x, y);
      if (after) {
        view.lon = wrap(view.lon + wrap(before.lon - after.lon));
        view.lat = clamp(view.lat + before.lat - after.lat, -MAX_LAT, MAX_LAT);
      }
    }
    surface.classList.toggle("is-zoomed", view.zoom > 1.02);
    redraw();
  }
  function turnBy(dx: number, dy: number): void {
    const per = 1 / (room.r * view.zoom * RAD);
    const squeeze = Math.max(0.35, Math.cos(view.lat * RAD));
    view.lon = wrap(view.lon - (dx * per) / squeeze);
    view.lat = clamp(view.lat + dy * per, -MAX_LAT, MAX_LAT);
    redraw();
  }

  /* --------------------------------------------------------- the hand */

  const points = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  let speed = { x: 0, y: 0, t: 0 };
  const where = (e: PointerEvent) => {
    const r = surface.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  surface.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stop();
    try {
      surface.setPointerCapture(e.pointerId);
    } catch {
      /* already gone */
    }
    points.set(e.pointerId, where(e));
    if (points.size === 1) {
      moved = 0;
      speed = { x: 0, y: 0, t: now() };
    } else if (points.size === 2) {
      const [a, b] = [...points.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      moved = 99;
    }
  });
  surface.addEventListener("pointermove", (e) => {
    const was = points.get(e.pointerId);
    if (!was) return;
    const at = where(e);
    const [dx, dy] = [at.x - was.x, at.y - was.y];
    points.set(e.pointerId, at);
    if (points.size >= 2) {
      const [a, b] = [...points.values()];
      const wide = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && wide > 0)
        zoomAt(wide / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = wide;
      turnBy(dx / 2, dy / 2);
      return;
    }
    moved += Math.hypot(dx, dy);
    if (moved < (e.pointerType === "mouse" ? 3 : 8)) return;
    surface.classList.add("is-panning");
    const t = now();
    const dt = Math.max(8, t - speed.t) / 1000;
    speed = {
      x: speed.x * 0.6 + (dx / dt) * 0.4,
      y: speed.y * 0.6 + (dy / dt) * 0.4,
      t,
    };
    turnBy(dx, dy);
  });
  const lift = (e: PointerEvent, tap: boolean) => {
    if (!points.delete(e.pointerId)) return;
    if (points.size) return;
    surface.classList.remove("is-panning");
    pinch = 0;
    if (moved < (e.pointerType === "mouse" ? 3 : 8)) {
      if (!tap || !o.onTap) return;
      const at = where(e);
      const i = Math.floor(at.y * s) * grid.W + Math.floor(at.x * s);
      const id = grid.ids[i];
      o.onTap(id && id < LAKE ? id - 1 : null);
      return;
    }
    if (now() - speed.t > 80 || moved === 99) return;
    const per = 1 / (room.r * view.zoom * RAD);
    fling(clamp(-speed.x * per, -420, 420), clamp(speed.y * per, -200, 200));
  };
  surface.addEventListener("pointerup", (e) => lift(e, true));
  surface.addEventListener("pointercancel", (e) => lift(e, false));
  surface.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      stop();
      const by = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      const r = surface.getBoundingClientRect();
      // A pinch on a trackpad comes as a wheel with Ctrl, in small steps.
      zoomAt(
        Math.exp(-clamp(by, -160, 160) * (e.ctrlKey ? 0.011 : 0.0022)),
        e.clientX - r.left,
        e.clientY - r.top,
      );
    },
    { passive: false },
  );

  /* --------------------------------------------------------- the size */

  function measure(): void {
    const [w, h] = [surface.clientWidth, surface.clientHeight];
    if (!w || !h) return;
    // A whole number of the screen's pixels to one of the globe's, or some
    // come out wider than others.
    const dpr = window.devicePixelRatio || 1;
    const cell = Math.max(1, Math.round(o.pixel() * dpr)) / dpr;
    s = 1 / cell;
    const [W, H] = [Math.ceil(w * s), Math.ceil(h * s)];
    canvas.style.width = `${W * cell}px`;
    canvas.style.height = `${H * cell}px`;
    if (W !== grid.W || H !== grid.H || !img) {
      canvas.width = W;
      canvas.height = H;
      grid.size(W, H);
      img = ctx!.createImageData(W, H);
      out = new Uint32Array(img.data.buffer);
      draw(now());
    }
  }

  let slide = 0;
  function setRoom(
    to: { x: number; y: number; r: number },
    animate = false,
  ): void {
    const run = ++slide;
    if (!animate || prefersReducedMotion()) {
      room = to;
      redraw();
      return;
    }
    const from = room;
    const start = now();
    const step = () => {
      if (run !== slide) return;
      const k = clamp((now() - start) / 620, 0, 1);
      const e = ease(k);
      room = {
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
        r: from.r + (to.r - from.r) * e,
      };
      redraw();
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }

  new MutationObserver(redraw).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });

  return {
    view,
    setRoom,
    turnTo,
    zoomBy(k) {
      stop();
      if (prefersReducedMotion()) zoomAt(k, room.x, room.y);
      else void turnTo({ zoom: view.zoom * k }, 220);
      surface.classList.toggle("is-zoomed", view.zoom * k > 1.02);
    },
    turnBy(dx, dy) {
      stop();
      turnBy(dx, dy);
    },
    home() {
      void turnTo({ zoom: 1 }, 420);
    },
    fill(country, how, wait) {
      const p: Paint = {
        fill: how,
        land: new Uint32Array(0),
        at: wait === null ? -1e9 : now() + wait,
      };
      dress(p, inksNow().P);
      paints.set(country, p);
      byId[country + 1] = p;
      redraw();
    },
    clear() {
      paints.clear();
      byId.fill(undefined);
      redraw();
    },
    project: (lon, lat) => onBall(ballCss(), lon, lat),
    redraw,
    measure,
    get radius() {
      return room.r * view.zoom;
    },
    get cost() {
      return cost;
    },
  };
}
