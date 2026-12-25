/**
 * Paints Sea to Everest off the page's own thread: slices of the two cliffs,
 * clouds, the forest's roof and kelp, each once, sent back as plain pixels.
 */
import {
  SLICE,
  backCliff,
  mainCliff,
  paintCanopy,
  paintCliff,
  paintCloud,
  paintKelp,
  type Cliff,
  type Line,
} from "./cliff";
import { manSheet } from "./hiker";
import type { Pixels } from "../hobbies/hiking-scene";
import type { Perch, Shape } from "./world";

export type Job =
  | { kind: "near" | "back"; k: number }
  | { kind: "cloud" | "canopy" | "kelp"; k: number; w: number; h: number }
  | { kind: "man"; k: number };

export type Ask =
  | {
      type: "shape";
      turn: number;
      shape: Shape;
      lines: Line[];
      perches: Perch[];
    }
  | { type: "paint"; jobs: Job[] };

export interface Done {
  turn: number;
  key: string;
  w: number;
  h: number;
  data: Uint8ClampedArray;
}

export const keyOf = (j: Job): string => `${j.kind}:${j.k}`;

let turn = 0;
let shape: Shape | null = null;
let near: Cliff | null = null;
let back: Cliff | null = null;
let queue: Job[] = [];
let busy = false;

function paint(j: Job): Pixels {
  if (j.kind === "man") return manSheet();
  const [w, h] = "w" in j ? [j.w, j.h] : [shape!.W, SLICE];
  const f: Pixels = { W: w, H: h, d: new Uint8ClampedArray(w * h * 4) };
  if (j.kind === "near" || j.kind === "back") {
    f.y0 = j.k * SLICE;
    paintCliff(f, j.kind === "near" ? near! : back!);
  } else if (j.kind === "cloud") paintCloud(f, j.k * 31);
  else if (j.kind === "canopy") paintCanopy(f, j.k * 97);
  else paintKelp(f, j.k * 13);
  return f;
}

/** One at a time, so a newer list of what's wanted first can cut in. */
function next(): void {
  const j = queue.shift();
  if (!j) {
    busy = false;
    return;
  }
  busy = true;
  const f = paint(j);
  const done: Done = { turn, key: keyOf(j), w: f.W, h: f.H, data: f.d };
  (self as unknown as Worker).postMessage(done, [f.d.buffer]);
  setTimeout(next, 0);
}

self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data;
  if (m.type === "shape") {
    turn = m.turn;
    shape = m.shape;
    near = { ...mainCliff(m.shape, m.lines), perches: m.perches };
    back = backCliff(m.shape);
    queue = [];
  } else {
    // Only what's still wanted, in the order it's wanted.
    queue = m.jobs;
    if (!busy) next();
  }
};
