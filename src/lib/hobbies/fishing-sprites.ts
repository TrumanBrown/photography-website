/**
 * The pixel fish on the fishing page: on the maps, in a water's species list
 * and beside each photo of a catch.
 *
 * Each species is its own outline and colours, cut from a public-domain
 * painting by scripts/fish-sprites.py onto one sheet at 112 px long. Here it's
 * averaged down to the size it's wanted at and snapped to flat colours, with a
 * dark line round it, so it's a sprite at any size and reads on land and water.
 */
import sheet from "./fishing-sheet.json";

type Ctx = CanvasRenderingContext2D;
type Box = [x: number, y: number, w: number, h: number];

const FISH = sheet.fish as unknown as Record<string, Box>;

/**
 * How long each is beside the others: a sunfish against a sturgeon. Not to
 * scale, which would leave the small ones a few pixels long.
 */
const LENGTH: Record<string, number> = {
  bluegill: 0.68,
  "black-crappie": 0.74,
  "rock-bass": 0.72,
  "yellow-perch": 0.82,
  "white-bass": 0.88,
  kokanee: 0.88,
  "mountain-whitefish": 0.9,
  "chinook-salmon": 1.12,
  "northern-pike": 1.2,
  muskellunge: 1.24,
  "lake-sturgeon": 1.3,
  "white-sturgeon": 1.3,
};

/** Steps of colour per channel, and how much the average is pushed apart first. */
const LEVELS = 5;
const PUNCH = 1.25;
/** More of a pixel than this is fish, and it's fish. */
const SOLID = 0.42;
const LINE = [24, 34, 40, 255];

let pixels: ImageData | null = null;
let loading: Promise<void> | null = null;
const cache = new Map<string, HTMLCanvasElement>();

/** Fetch the sheet. Resolves once fish can be drawn, or never can. */
export function loadFish(): Promise<void> {
  loading ??= (async () => {
    const img = new Image();
    img.src = sheet.src;
    try {
      await img.decode();
    } catch {
      return;
    }
    const cv = document.createElement("canvas");
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const c = cv.getContext("2d", { willReadFrequently: true });
    if (!c) return;
    c.drawImage(img, 0, 0);
    pixels = c.getImageData(0, 0, cv.width, cv.height);
  })();
  return loading;
}

/**
 * One fish `w` px long as RGBA with a pixel to spare all round for its line.
 * `src` is the sheet, `box` where the fish is on it.
 */
export function shrink(
  src: { data: ArrayLike<number>; width: number },
  [bx, by, bw, bh]: Box,
  w: number,
  levels = LEVELS,
): { data: Uint8ClampedArray; w: number; h: number } {
  const h = Math.max(3, Math.round((bh * w) / bw));
  const W = w + 2;
  const H = h + 2;
  const out = new Uint8ClampedArray(W * H * 4);
  const sums: number[][] = [];
  const mean = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * bh) / h);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * bh) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * bw) / w);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * bw) / w));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = ((by + sy) * src.width + bx + sx) * 4;
          const alpha = src.data[i + 3];
          r += src.data[i] * alpha;
          g += src.data[i + 1] * alpha;
          b += src.data[i + 2] * alpha;
          a += alpha;
        }
      }
      if (a / 255 / ((y1 - y0) * (x1 - x0)) < SOLID) continue;
      const rgb = [r / a, g / a, b / a];
      sums.push([x, y, ...rgb]);
      rgb.forEach((v, i) => (mean[i] += v));
      count++;
    }
  }
  const step = 255 / levels;
  for (const [x, y, ...rgb] of sums) {
    const o = ((y + 1) * W + x + 1) * 4;
    rgb.forEach((v, i) => {
      const m = mean[i] / count;
      out[o + i] = Math.round((m + (v - m) * PUNCH) / step) * step;
    });
    out[o + 3] = 255;
  }
  // The line goes round the outside, so it never eats a fin.
  const solid = (x: number, y: number) =>
    x > 0 && y > 0 && x <= w && y <= h && out[(y * W + x) * 4 + 3] === 255;
  const line: number[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (
        !solid(x, y) &&
        (solid(x - 1, y) ||
          solid(x + 1, y) ||
          solid(x, y - 1) ||
          solid(x, y + 1))
      )
        line.push((y * W + x) * 4);
  for (const o of line) out.set(LINE, o);
  return { data: out, w: W, h: H };
}

/** One fish on its own canvas, `w` px long and facing left, or null until the sheet is in. */
export function fishCanvas(
  id: string,
  w: number,
  levels = LEVELS,
): HTMLCanvasElement | null {
  const box = FISH[id];
  if (!pixels || !box) return null;
  const key = `${id}|${w}|${levels}`;
  let cv = cache.get(key);
  if (!cv) {
    const fish = shrink(pixels, box, w, levels);
    cv = document.createElement("canvas");
    cv.width = fish.w;
    cv.height = fish.h;
    const into = cv.getContext("2d");
    if (!into) return null;
    const img = into.createImageData(fish.w, fish.h);
    img.data.set(fish.data);
    into.putImageData(img, 0, 0);
    cache.set(key, cv);
  }
  return cv;
}

/**
 * Draw a fish centred at (cx, cy), facing left, or right with `dir` 1. `u` is
 * the page's unit for a fish: an ordinary one is 15 of them long. Draws
 * nothing until the sheet is in (loadFish).
 */
export function drawFish(
  c: Ctx,
  id: string,
  cx: number,
  cy: number,
  u: number,
  dir: -1 | 1 = -1,
): void {
  const w = Math.max(10, Math.round(15 * u * (LENGTH[id] ?? 1)));
  const cv = fishCanvas(id, w);
  if (!cv) return;
  c.save();
  c.imageSmoothingEnabled = false;
  c.translate(Math.round(cx), Math.round(cy));
  if (dir > 0) c.scale(-1, 1);
  c.drawImage(cv, -Math.round(cv.width / 2), -Math.round(cv.height / 2));
  c.restore();
}
