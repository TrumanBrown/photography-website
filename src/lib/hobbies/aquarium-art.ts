/**
 * The aquarium's pictures: pieces of my own tank cut from a photo of it
 * (scripts/aquarium/tank.py) and the fish (scripts/aquarium/fish.py), each on
 * one sheet. Here they're brought down to the tank's pixel grid at whatever
 * size the tank needs, so a rock in a 75 gallon and the same rock in a 10 are
 * both drawn in whole pixels.
 *
 * Shrinking a photo and stopping there is mush. After averaging, each pixel
 * is pushed away from its neighbours, snapped to the tank's own few dozen
 * colours, and leaves and fish get a dark line round them.
 */
import fishSheet from "./aquarium-fish.json";
import tankSheet from "./aquarium-tank.json";

type Rgb = readonly [number, number, number];

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

type Piece = [
  x: number,
  y: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
];
type FishBox = [x: number, y: number, w: number, h: number, root: number];

export const PIECES = tankSheet.pieces as unknown as Record<string, Piece>;
export const FISH = fishSheet.fish as unknown as Record<string, FishBox>;
/** Sheet pixels to one pixel of the photo, 3000 across. */
export const SHEET_SCALE = tankSheet.scale;

const hex = (c: string): Rgb => [
  parseInt(c.slice(1, 3), 16),
  parseInt(c.slice(3, 5), 16),
  parseInt(c.slice(5, 7), 16),
];

/** The water, top to bottom. */
export const WATER = [
  "#35697a",
  "#295567",
  "#204556",
  "#193747",
  "#132b39",
  "#0e212c",
  "#0a1820",
] as const;
/** What things far back in the water fade to. */
const DEEP: Rgb = [19, 43, 57];
/** The tank's colours from the photo, its water, and greens seen through it. */
const COLOURS: Rgb[] = [
  ...tankSheet.colours,
  ...WATER,
  "#1b3f36",
  "#22513c",
  "#2d6644",
].map(hex);
/** The line round a leaf or a fish is its own colour, this dark. */
const LINE = 0.3;

/** Steps of colour per channel for a fish, which keeps its own colours. */
const FISH_STEP = 255 / 11;
/** More of a pixel than this is covered, and it's solid. */
const SOLID = 0.45;

// ------------------------------------------------------------------- colour
function lab([r, g, b]: Rgb): [number, number, number] {
  const line = (v: number) =>
    v > 10.3 ? Math.pow((v / 255 + 0.055) / 1.055, 2.4) : v / 255 / 12.92;
  const R = line(r);
  const G = line(g);
  const B = line(b);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const LAB = COLOURS.map(lab);
/** The nearest tank colour for each of 32 x 32 x 32 colours, once asked for. */
const nearest = new Uint8Array(32768).fill(255);

function snapColour(r: number, g: number, b: number): Rgb {
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  if (nearest[key] === 255) {
    const [l, a, c] = lab([(r & 248) + 4, (g & 248) + 4, (b & 248) + 4]);
    let best = Infinity;
    LAB.forEach((p, i) => {
      const d = (p[0] - l) ** 2 + (p[1] - a) ** 2 + (p[2] - c) ** 2;
      if (d < best) {
        best = d;
        nearest[key] = i;
      }
    });
  }
  return COLOURS[nearest[key]];
}

// ---------------------------------------------------------------- shrinking
/** The stretch of the sheet each pixel of a sprite covers, or nothing. */
type Spans = Array<readonly [number, number] | null>;

function even(from: number, long: number, n: number): Spans {
  return Array.from({ length: n }, (_, i) => [
    from + (i * long) / n,
    from + ((i + 1) * long) / n,
  ]);
}

export interface ShrinkOptions {
  /** How hard each pixel is pushed away from its neighbours. */
  crisp?: number;
  /** A dark line round the outside. */
  line?: boolean;
  /** 0 to 1: how far back in the water it is. */
  dim?: number;
  /** Keep its own colours, in steps, rather than the tank's. */
  own?: boolean;
}

/**
 * Bring part of a sheet down to `cols.length` by `rows.length` pixels, with
 * one to spare all round for its line. Averages by area in two passes, so
 * nothing on the sheet is skipped or counted twice.
 */
export function shrink(
  src: Pixels,
  cols: Spans,
  rows: Spans,
  options: ShrinkOptions = {},
): Pixels {
  return finish(shrinking(src, cols, rows, options));
}

/** Runs something that stops for breath straight through. */
export function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** The same, a few rows at a time: the big rock takes a fifth of a second. */
function* shrinking(
  src: Pixels,
  cols: Spans,
  rows: Spans,
  { crisp = 0.7, line = false, dim = 0, own = false }: ShrinkOptions = {},
): Generator<void, Pixels> {
  const w = cols.length;
  const h = rows.length;
  const y0 = Math.max(0, Math.floor(rows[0]?.[0] ?? 0));
  const y1 = Math.min(src.height, Math.ceil(rows[h - 1]?.[1] ?? 0));
  // Across: colour times cover, and cover, for every row of the sheet.
  const wide = new Float32Array((y1 - y0) * w * 4);
  // Which of the sheet's columns go into which of ours, and how much of each.
  const parts: number[] = [];
  for (let x = 0; x < w; x++) {
    const span = cols[x];
    if (!span) continue;
    const to = Math.min(src.width, Math.ceil(span[1]));
    const long = span[1] - span[0];
    for (let sx = Math.floor(span[0]); sx < to; sx++) {
      const part = (Math.min(sx + 1, span[1]) - Math.max(sx, span[0])) / long;
      if (part > 0) parts.push(sx * 4, x * 4, part);
    }
  }
  for (let sy = y0; sy < y1; sy++) {
    const at = sy * src.width * 4;
    const to = (sy - y0) * w * 4;
    for (let p = 0; p < parts.length; p += 3) {
      const i = at + parts[p];
      const a = src.data[i + 3];
      if (!a) continue;
      const k = (a / 255) * parts[p + 2];
      const o = to + parts[p + 1];
      wide[o] += src.data[i] * k;
      wide[o + 1] += src.data[i + 1] * k;
      wide[o + 2] += src.data[i + 2] * k;
      wide[o + 3] += k;
    }
    if (sy % 32 === 0) yield;
  }
  // Down.
  const sum = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const span = rows[y];
    if (!span) continue;
    const long = span[1] - span[0];
    for (
      let sy = Math.max(y0, Math.floor(span[0]));
      sy < Math.min(y1, Math.ceil(span[1]));
      sy++
    ) {
      const part = (Math.min(sy + 1, span[1]) - Math.max(sy, span[0])) / long;
      if (part <= 0) continue;
      const from = (sy - y0) * w * 4;
      const to = y * w * 4;
      for (let i = 0; i < w * 4; i++) sum[to + i] += wide[from + i] * part;
    }
    if (y % 32 === 0) yield;
  }
  // What's round each pixel: a soft blur, there and back.
  const across = blur(sum, w, h, 4, w * 4);
  yield;
  const soft = blur(across, w, h, w * 4, 4);
  yield;

  const W = w + 2;
  const H = h + 2;
  const out = new Uint8ClampedArray(W * H * 4);
  const c = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = sum[i + 3];
      if (a < SOLID) continue;
      const near = Math.max(0.01, soft[i + 3]);
      let grey = 0;
      for (let n = 0; n < 3; n++) {
        const v = sum[i + n] / a;
        c[n] = v + (v - soft[i + n] / near) * crisp;
        grey += c[n] / 3;
      }
      for (let n = 0; n < 3; n++) {
        const v = grey + (c[n] - grey) * 1.12;
        c[n] = Math.max(0, Math.min(255, v + (DEEP[n] - v) * dim));
      }
      const o = ((y + 1) * W + x + 1) * 4;
      if (own)
        for (let n = 0; n < 3; n++)
          out[o + n] = Math.round(c[n] / FISH_STEP) * FISH_STEP;
      else {
        const snapped = snapColour(c[0], c[1], c[2]);
        out[o] = snapped[0];
        out[o + 1] = snapped[1];
        out[o + 2] = snapped[2];
      }
      out[o + 3] = 255;
    }
    if (y % 16 === 0) yield;
  }
  if (line) outline(out, W, H);
  return { data: out, width: W, height: H };
}

/** One pass of 1 4 6 4 1 along `step`, across lines `other` apart. */
function blur(
  src: Float32Array,
  w: number,
  h: number,
  step: number,
  other: number,
): Float32Array {
  const out = new Float32Array(src.length);
  const n = step === 4 ? w : h;
  const lines = step === 4 ? h : w;
  for (let l = 0; l < lines; l++) {
    for (let i = 0; i < n; i++) {
      const at = l * other + i * step;
      const b = i > 0 ? at - step : at;
      const a = i > 1 ? at - 2 * step : b;
      const d = i < n - 1 ? at + step : at;
      const e = i < n - 2 ? at + 2 * step : d;
      for (let c = 0; c < 4; c++)
        out[at + c] =
          (src[a + c] +
            src[e + c] +
            4 * (src[b + c] + src[d + c]) +
            6 * src[at + c]) /
          16;
    }
  }
  return out;
}

/**
 * The line goes round the outside, so it never eats a fin. It's a dark shade
 * of what it runs along: a black one made every leaf look cut out and stuck on.
 */
function outline(data: Uint8ClampedArray, w: number, h: number): void {
  const edge: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3]) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (const [on, at] of [
        [x > 0, i - 4],
        [x < w - 1, i + 4],
        [y > 0, i - w * 4],
        [y < h - 1, i + w * 4],
      ] as const) {
        if (!on || !data[at + 3]) continue;
        r += data[at];
        g += data[at + 1];
        b += data[at + 2];
        n++;
      }
      if (n) edge.push(i, (r / n) * LINE, (g / n) * LINE, (b / n) * LINE);
    }
  }
  for (let e = 0; e < edge.length; e += 4) {
    data[edge[e]] = edge[e + 1];
    data[edge[e] + 1] = edge[e + 2];
    data[edge[e] + 2] = edge[e + 3] + 4;
    data[edge[e] + 3] = 255;
  }
}

/** A piece of the tank at `k` grid pixels to a sheet pixel. */
export function pieceAt(
  src: Pixels,
  name: string,
  k: number,
  options: ShrinkOptions,
): Generator<void, Pixels> {
  const [x, y, w, h] = PIECES[name];
  return shrinking(
    src,
    even(x, w, Math.max(1, Math.round(w * k))),
    even(y, h, Math.max(1, Math.round(h * k))),
    options,
  );
}

/** How far each beat of the tail folds it, seen from the side. */
export const TAIL = [1, 0.84, 0.66, 0.84] as const;

/**
 * A fish `long` pixels from nose to tail, facing right, with its tail folded
 * to `fold` of its length. The nose stays put, so beats line up.
 */
export function fishAt(
  src: Pixels,
  id: string,
  long: number,
  fold = 1,
): Pixels {
  const [x, y, w, h, root] = FISH[id];
  const cols: Spans = [];
  for (let i = 0; i < long; i++) {
    const at = (e: number) => {
      const u = e / long;
      return u >= root ? u : root - (root - u) / fold;
    };
    const a = Math.max(0, at(i));
    const b = at(i + 1);
    cols.push(b <= 0.002 ? null : [x + a * w, x + b * w]);
  }
  return shrink(
    src,
    cols,
    even(y, h, Math.max(3, Math.round((h * long) / w))),
    {
      crisp: 0.55,
      line: true,
      own: true,
    },
  );
}

// ------------------------------------------------------------------ loading
/**
 * A sheet's pixels, or null if it can't be had. Tries twice, for a line that
 * drops out. Don't preload these with as="fetch": on a slow line Chromium
 * hands the unfinished preload to fetch() and then fails its body, and the
 * tank never appears (2026-12-25).
 */
async function pixels(url: string, tries = 2): Promise<Pixels | null> {
  try {
    const answer = await fetch(url);
    if (!answer.ok) return null;
    const blob = await answer.blob();
    // Decoded off the page's own thread, so a scene playing over it isn't held up.
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    if (!c) return null;
    c.drawImage(bitmap, 0, 0);
    bitmap.close();
    return c.getImageData(0, 0, canvas.width, canvas.height);
  } catch {
    if (tries < 2) return null;
    await new Promise((done) => setTimeout(done, 1200));
    return pixels(url, tries - 1);
  }
}

export const loadTank = () => pixels(tankSheet.src);
export const loadFish = () => pixels(fishSheet.src);

/** A sprite on its own canvas, kept with the pixels the tank is drawn from. */
export function toCanvas(art: Pixels, flip = false): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = art.width;
  canvas.height = art.height;
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) return canvas;
  const image = c.createImageData(art.width, art.height);
  if (flip) {
    const from = new Uint32Array(art.data.buffer);
    const to = new Uint32Array(image.data.buffer);
    for (let y = 0; y < art.height; y++)
      for (let x = 0; x < art.width; x++)
        to[y * art.width + x] = from[(y + 1) * art.width - 1 - x];
  } else image.data.set(art.data);
  c.putImageData(image, 0, 0);
  return canvas;
}
