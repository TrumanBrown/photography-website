/** What's at a spot on the coast. Pure, so it's tested (tide-coast.test.ts). */
import type { Reference, Station } from "./tides";

export interface Animal {
  id: number;
  n: string;
  s: string;
  by?: string;
}
export interface Coast {
  box: { w: number; s: number; e: number; n: number };
  cell: { x: number; y: number };
  nx: number;
  shore: number[][];
  beyond: number[][];
  counties: string[];
  /** Name, east and north of the box's corner in ten-thousandths of a degree, kind, county. */
  places: [string, number, number, number, number][];
  refs: Reference[];
  stations: Station[];
  animals: Animal[];
}
export interface Cell {
  station: number;
  /** Animal, month, count, three at a time. */
  seen: Uint8Array;
}

export function readCells(bytes: Uint8Array): Map<number, Cell> {
  const out = new Map<number, Cell>();
  for (let i = 0; i < bytes.length;) {
    const n = bytes[i + 3] | (bytes[i + 4] << 8);
    out.set(bytes[i] | (bytes[i + 1] << 8), {
      station: bytes[i + 2],
      seen: bytes.subarray(i + 5, i + 5 + n * 3),
    });
    i += 5 + n * 3;
  }
  return out;
}

/** Miles between two points this close together. */
export function miles(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  return Math.hypot(
    (aLat - bLat) * 69.1,
    (aLng - bLng) * 69.17 * Math.cos((((aLat + bLat) / 2) * Math.PI) / 180),
  );
}

/** Is a month in a span that may run over the new year (November to February)? */
export const inSpan = (m: number, first: number, last: number): boolean =>
  first <= last ? m >= first && m <= last : m >= first || m <= last;

export interface Seen {
  /** Miles out it had to look. */
  within: number;
  records: number;
  /** Which animals, most logged first. */
  list: { a: number; n: number }[];
}
/** Everything logged near a spot in those months, looking further out where few people have been. */
export function seenAt(
  c: Coast,
  cells: Map<number, Cell>,
  lat: number,
  lng: number,
  first: number,
  last: number,
): Seen {
  let got: Seen = { within: 1, records: 0, list: [] };
  for (const within of [1, 3, 6]) {
    const by = new Map<number, number>();
    const [rx, ry] = [
      Math.ceil(within / 46 / c.cell.x) + 1,
      Math.ceil(within / 69 / c.cell.y) + 1,
    ];
    const x0 = Math.floor((lng - c.box.w) / c.cell.x);
    const y0 = Math.floor((lat - c.box.s) / c.cell.y);
    let records = 0;
    for (let y = y0 - ry; y <= y0 + ry; y++)
      for (
        let x = Math.max(0, x0 - rx);
        x <= Math.min(c.nx - 1, x0 + rx);
        x++
      ) {
        const cell = cells.get(y * c.nx + x);
        if (
          !cell ||
          miles(
            lat,
            lng,
            c.box.s + (y + 0.5) * c.cell.y,
            c.box.w + (x + 0.5) * c.cell.x,
          ) > within
        )
          continue;
        for (let i = 0; i < cell.seen.length; i += 3) {
          if (!inSpan(cell.seen[i + 1], first, last)) continue;
          by.set(cell.seen[i], (by.get(cell.seen[i]) ?? 0) + cell.seen[i + 2]);
          records += cell.seen[i + 2];
        }
      }
    got = {
      within,
      records,
      list: [...by]
        .map(([a, n]) => ({ a, n }))
        .sort((p, q) => q.n - p.n || p.a - q.a),
    };
    if (got.list.length >= 10) break;
  }
  return got;
}

/** What to call a spot: a beach or a point by name where there's one close. */
export function nameFor(
  c: Coast,
  lat: number,
  lng: number,
): { name: string; near: boolean; county: string } {
  const WEIGHT = [1, 1.15, 1.9, 1.8, 1.5];
  let best = { cost: Infinity, d: 0, p: c.places[0] };
  for (const p of c.places) {
    const d = miles(lat, lng, c.box.s + p[2] / 1e4, c.box.w + p[1] / 1e4);
    const cost = (d + 0.15) * WEIGHT[p[3]];
    if (cost < best.cost) best = { cost, d, p };
  }
  return { name: best.p[0], near: best.d > 0.7, county: c.counties[best.p[4]] };
}
