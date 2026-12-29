/**
 * Turns the globe's outlines (globe-outlines.json) into what a graphics chip
 * draws: the land and lakes as triangles that hug the ball, and every coast
 * and border as a run of points. It's a few tens of thousands of points, so it
 * runs in a worker (globe-worker.ts) while the page gets on. Pure.
 */
import earcut from "three/src/extras/lib/earcut.js";

export interface Outlines {
  /** Points to a degree. */
  grid: number;
  land: string;
  lakes: string;
  borders: string;
  states: string;
}
export interface Surface {
  points: Float32Array;
  index: Uint32Array;
}
/** Four numbers a point: x, y, z, and 1 if a line goes on to the next one. */
export type Strokes = Float32Array;
export interface Mesh {
  land: Surface;
  lakes: Surface;
  coast: Strokes;
  shore: Strokes;
  borders: Strokes;
  states: Strokes;
}

type P = [number, number];
const RAD = Math.PI / 180;
/** No edge of a triangle longer than this, or it would cut through the ball. */
const EDGE = 0.07;

/** Lines back from their packed string, each a list of [lon, lat]. */
export function unpack(text: string, grid: number): P[][] {
  const lines: P[][] = [];
  let line: P[] = [];
  let [x, y, i] = [0, 0, 0];
  const next = () => {
    let [n, shift, b] = [0, 0, 0];
    do {
      b = text.charCodeAt(i++) - 63;
      n |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return n & 1 ? ~(n >> 1) : n >> 1;
  };
  while (i < text.length) {
    if (text.charCodeAt(i) === 32) {
      lines.push(line);
      line = [];
      i++;
      continue;
    }
    x += next();
    y += next();
    line.push([x / grid, y / grid]);
  }
  if (line.length) lines.push(line);
  return lines;
}
/** Polygons, each its outer ring and then its holes. */
export const unpackPolygons = (text: string, grid: number): P[][][] =>
  text.split("\n").map((one) => unpack(one, grid));

const put = (out: number[], [lon, lat]: P): void => {
  const c = Math.cos(lat * RAD);
  out.push(
    c * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
    c * Math.cos(lon * RAD),
  );
};

/** Triangles over every polygon, cut small enough to lie on the ball. */
export function surface(polygons: P[][][]): Surface {
  const at: P[] = [];
  const xyz: number[] = [];
  const index: number[] = [];
  const add = (p: P) => {
    at.push(p);
    put(xyz, p);
    return at.length - 1;
  };
  // Measured the way they're halved, across the flat map. Antarctica's edge runs
  // from 180 west to 180 east, no distance at all on the ball, and by that
  // measure the triangles beside it were cut for ever.
  const long = (a: number, b: number) => {
    const wide = Math.max(Math.cos(at[a][1] * RAD), Math.cos(at[b][1] * RAD));
    const dx = (at[a][0] - at[b][0]) * RAD * wide;
    const dy = (at[a][1] - at[b][1]) * RAD;
    return dx * dx + dy * dy;
  };
  const middles = new Map<number, number>();
  const middle = (a: number, b: number) => {
    const key = Math.min(a, b) * 1e7 + Math.max(a, b);
    let m = middles.get(key);
    if (m === undefined) {
      m = add([(at[a][0] + at[b][0]) / 2, (at[a][1] + at[b][1]) / 2]);
      middles.set(key, m);
    }
    return m;
  };
  for (const rings of polygons) {
    const flat: number[] = [];
    const holes: number[] = [];
    const ids: number[] = [];
    rings.forEach((ring, r) => {
      if (r) holes.push(flat.length / 2);
      for (const p of ring) {
        flat.push(p[0], p[1]);
        ids.push(add(p));
      }
    });
    const cut: number[] = earcut(flat, holes, 2);
    const todo = cut.map((i) => ids[i]);
    while (todo.length) {
      const c = todo.pop()!;
      const b = todo.pop()!;
      const a = todo.pop()!;
      const [ab, bc, ca] = [long(a, b), long(b, c), long(c, a)];
      const most = Math.max(ab, bc, ca);
      if (most < EDGE * EDGE) {
        index.push(a, b, c);
      } else if (most === ab) {
        const m = middle(a, b);
        todo.push(a, m, c, m, b, c);
      } else if (most === bc) {
        const m = middle(b, c);
        todo.push(a, b, m, a, m, c);
      } else {
        const m = middle(c, a);
        todo.push(a, b, m, m, b, c);
      }
    }
  }
  return {
    points: Float32Array.from(xyz),
    index: Uint32Array.from(index),
  };
}

/** The map's own edges, where it was cut to lie flat: no coast runs there. */
const seam = (a: P, b: P) =>
  (Math.abs(a[0]) > 179.98 && Math.abs(b[0]) > 179.98) ||
  (a[1] < -89.9 && b[1] < -89.9);

export function strokes(lines: P[][], closed: boolean): Strokes {
  const out: number[] = [];
  for (const line of lines) {
    const n = line.length;
    const run = closed ? [...line, line[0]] : line;
    run.forEach((p, i) => {
      put(out, p);
      const last = i === (closed ? n : n - 1);
      out.push(last || seam(p, run[i + 1]) ? 0 : 1);
    });
  }
  return Float32Array.from(out);
}

export function buildMesh(o: Outlines): Mesh {
  const land = unpackPolygons(o.land, o.grid);
  const lakes = unpackPolygons(o.lakes, o.grid);
  return {
    land: surface(land),
    lakes: surface(lakes),
    coast: strokes(land.flat(), true),
    shore: strokes(lakes.flat(), true),
    borders: strokes(unpack(o.borders, o.grid), false),
    states: strokes(unpack(o.states, o.grid), false),
  };
}
