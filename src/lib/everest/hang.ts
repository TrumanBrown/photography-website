/**
 * Where each photo hangs. A row of prints hangs from a line at one height, and
 * every photo in it covers the height it was taken at, one CSS pixel to the
 * foot. Where too many were taken at about the same height, prints share a
 * peg as a stack, so none is left out.
 */
import { TOP, clamp, rowOf, spineAt, type Shape } from "./world";

export interface Photo {
  id: string;
  ft: number;
  /** Width over height. */
  ratio: number;
  /** Everest itself, which hangs at the top. */
  top?: boolean;
}

export interface Card {
  /** The photos on this peg, lowest first. Empty for a note. */
  photos: Photo[];
  /** A fact, for the stretch above the highest photo. */
  note?: number;
  /** Left edge from the left of the screen, and the picture's size, CSS px. */
  x: number;
  w: number;
  h: number;
}

export interface Row {
  /** The height of the line, which is also the top of every picture on it. */
  line: number;
  /** Which side of the cliff it hangs on. */
  side: -1 | 1;
  cards: Card[];
  /** From the cliff to where the line ends, CSS px. */
  from: number;
  to: number;
  /** The highest and lowest it may be. */
  lo: number;
  hi: number;
  /** Tallest card with its caption. */
  tall: number;
  /** Below 1 where the heights are too crowded for full-size prints. */
  scale: number;
}

export interface Frame {
  VW: number;
  VH: number;
  shape: Shape;
}

/** Under a picture: its name, height and place. */
export const CAPTION = 46;
export const NOTE = { w: 236, h: 104 };
const PAD = 7;
/** How far the title panel reaches from the left on a wide screen. */
const TITLE = 336;
/** Between prints on one line, wide enough to see the view through. */
const GAP = 44;

type Room = { side: -1 | 1; from: number; to: number; wide: number };
/** Every way to cut the rows asks for the same few hundred heights. */
const rooms = new WeakMap<Frame, Map<number, Room>>();

/** The gap between the cliff and the edge of the screen round a height, CSS px. */
export function room(ft: number, f: Frame): Room {
  let known = rooms.get(f);
  if (!known) rooms.set(f, (known = new Map()));
  let found = known.get(ft);
  if (!found) known.set(ft, (found = measure(ft, f)));
  return found;
}

function measure(ft: number, f: Frame, span = 170): Room {
  const { shape: s } = f;
  const beside = s.phone ? 8 : 34;
  const ruler = s.phone ? 30 : 74;
  let l = Infinity;
  let r = -Infinity;
  for (const d of [-1, -0.5, 0, 0.5, 1]) {
    const { c, half } = spineAt(ft + d * span, s);
    l = Math.min(l, c - half);
    r = Math.max(r, c + half);
  }
  const left = { from: (l - beside) * s.U, to: 16 };
  const right = { from: (r + beside) * s.U, to: f.VW - ruler };
  const [a, b] = [left.from - left.to, right.to - right.from];
  return a > b
    ? { side: -1, ...left, wide: a }
    : { side: 1, ...right, wide: b };
}

const most = (f: Frame) => (f.shape.phone ? 1 : 3);

/** A row's sizes for the room it has, and how high its line may be. */
function lay(cards: Card[], f: Frame, scale = 1): Row {
  const phone = f.shape.phone;
  const about = cards.flatMap((c) => c.photos.map((p) => p.ft));
  const at = about.length ? (Math.max(...about) + Math.min(...about)) / 2 : 0;
  const gap = phone ? 12 : GAP;
  const n = cards.length;
  const space = room(at, f);
  const ideal =
    (phone
      ? 250
      : clamp(f.VH * (n === 1 ? 0.35 : n === 2 ? 0.27 : 0.215), 168, 360)) *
    scale;
  const wideOf = (c: Card, h: number) =>
    c.note === undefined
      ? h * Math.max(...c.photos.map((p) => p.ratio))
      : NOTE.w;
  let h = ideal;
  const total = () =>
    cards.reduce((a, c) => a + wideOf(c, h) + PAD * 2, 0) + (n - 1) * gap;
  const most = Math.min(space.wide, phone ? 262 : 1100);
  if (total() > most)
    h *=
      (most - (n - 1) * gap - n * PAD * 2) /
      (total() - (n - 1) * gap - n * PAD * 2);
  const laid = cards.map((c) => ({
    ...c,
    w: Math.round(wideOf(c, h)),
    h: Math.round(c.note === undefined ? h : NOTE.h),
  }));
  // A picture narrower than its stack still covers its own height.
  const lo = Math.max(...laid.flatMap((c) => c.photos.map((p) => p.ft)), -1e9);
  const hi = Math.min(
    ...laid.flatMap((c) => c.photos.map((p) => p.ft + c.h)),
    1e9,
  );
  return {
    cards: laid,
    line: 0,
    side: space.side,
    from: space.from,
    to: space.to,
    lo,
    hi,
    tall: h + CAPTION + PAD,
    scale,
  };
}

/** Put the card with the closest neighbour on that one's peg. */
function stacked(cards: Card[]): Card[] {
  const list = cards
    .filter((c) => c.note === undefined)
    .sort((a, b) => a.photos[0].ft - b.photos[0].ft);
  let best = 0;
  let near = Infinity;
  for (let i = 0; i + 1 < list.length; i++) {
    const [a, b] = [list[i].photos, list[i + 1].photos];
    const apart =
      b[b.length - 1].ft -
      a[0].ft +
      (a.length + b.length) * 14 +
      Math.abs(a[0].ratio - b[0].ratio) * 60;
    if (apart < near) [near, best] = [apart, i];
  }
  const joined = {
    ...list[best],
    photos: [...list[best].photos, ...list[best + 1].photos],
  };
  return [...list.slice(0, best), joined, ...list.slice(best + 2)];
}

/**
 * Every photo and note on its line. On the narrowest screens the prints are too
 * small for every height to fit, so `slack` lets one sit a little off its own.
 */
export function hang(
  photos: Photo[],
  notes: [ft: number, text: string][],
  f: Frame,
  slack = 0,
): Row[] {
  const phone = f.shape.phone;
  const G = phone ? 34 : 44;
  const max = most(f);
  const list = photos.filter((p) => !p.top).sort((a, b) => a.ft - b.ft);
  /**
   * The photos in order of height, cut into rows. `best[j]` holds the ways to
   * hang the first j: how high each ends and what it costs in shared pegs and
   * small prints. Low and cheap both matter, so a few of each are kept.
   */
  interface Way {
    end: number;
    cost: number;
    row: Row | null;
    was: Way | null;
  }
  const best: Way[][] = [[{ end: -1e9, cost: 0, row: null, was: null }]];
  for (let j = 1; j <= list.length; j++) {
    const ways: Way[] = [];
    for (let i = j - 1; i >= 0 && list[j - 1].ft - list[i].ft < 300; i--) {
      if (!best[i].length) continue;
      const run = list
        .slice(i, j)
        .map((p) => ({ photos: [p], x: 0, w: 0, h: 0 }));
      for (const scale of [1, 0.88, 0.76]) {
        let row = lay(run, f, scale);
        while (
          row.cards.length > max ||
          (row.lo > row.hi + slack && row.cards.length > 1)
        )
          row = lay(stacked(row.cards), f, scale);
        if (row.lo > row.hi + slack) continue;
        // A run spread over a wide band looks better as two rows.
        const cost =
          (j - i - row.cards.length) * 1.2 +
          (1 - scale) * 8 +
          (list[j - 1].ft - list[i].ft > 120 ? 0.4 : 0);
        for (const w of best[i]) {
          const line = Math.max(Math.min(row.lo, row.hi), w.end + row.tall + G);
          if (line <= row.hi + slack)
            ways.push({ end: line, cost: w.cost + cost, row, was: w });
        }
      }
    }
    // Keep the ways nothing beats on both counts.
    ways.sort((a, b) => a.cost - b.cost || a.end - b.end);
    const keep: Way[] = [];
    for (const w of ways)
      if (!keep.length || w.end < keep[keep.length - 1].end - 1) keep.push(w);
    best.push(keep.slice(0, 24));
  }
  const rows: Row[] = [];
  for (let w: Way | null = best[list.length][0] ?? null; w?.row; w = w.was)
    rows.unshift({ ...w.row, line: w.end });
  if (list.length && !rows.length) {
    if (slack > 300) throw new Error("sea to everest: the photos don't fit");
    return hang(photos, notes, f, slack + 30);
  }
  // Settle each toward the middle of what it can be, without pushing the next.
  for (let i = rows.length - 1; i >= 0; i--) {
    const next = rows[i + 1];
    const top = Math.min(
      rows[i].hi,
      next ? next.line - next.tall - G : Infinity,
    );
    // The row over the sea's hangs as high as it can, so the first screen
    // has the dawn in it.
    const first = rows[i].lo > 300 && rows[i].lo < 800;
    const mid = first ? rows[i].hi : (rows[i].lo + rows[i].hi) / 2;
    rows[i].line = Math.round(
      clamp(mid, rows[i].line, Math.max(rows[i].line, top)),
    );
  }
  const highest = rows.length ? rows[rows.length - 1].line : 0;
  notes.forEach(([ft], i) => {
    const line = Math.max(ft, highest + (i + 1) * 170);
    const space = room(ft, f);
    rows.push({
      cards: [
        {
          photos: [],
          note: i,
          x: 0,
          w: Math.round(Math.min(NOTE.w, space.wide - PAD * 2)),
          h: NOTE.h,
        },
      ],
      line,
      side: space.side,
      from: space.from,
      to: space.to,
      lo: line,
      hi: line,
      tall: NOTE.h,
      scale: 1,
    });
  });
  // Everest hangs with its summit at the real summit's height, or on a phone
  // in the sky over him, where the panel doesn't cover it.
  const top = photos.find((p) => p.top);
  if (top) {
    const w = Math.round(phone ? f.VW * 0.58 : clamp(f.VW * 0.34, 320, 620));
    const h = Math.round(w / top.ratio);
    const x = Math.round(phone ? f.VW - w - 44 : f.VW * 0.56);
    const from = spineAt(TOP, f.shape).c * f.shape.U;
    rows.push({
      cards: [{ photos: [top], x, w, h }],
      line: Math.round(TOP + (phone ? h + CAPTION + 96 : h * 0.162)),
      side: 1,
      from,
      to: f.VW,
      lo: TOP,
      hi: TOP,
      tall: h,
      scale: 1,
    });
  }
  rows.forEach((r, i) => {
    if (r.cards.some((c) => c.photos[0]?.top)) return;
    const gap = phone ? 12 : GAP;
    const wide =
      r.cards.reduce((a, c) => a + c.w + PAD * 2, 0) +
      (r.cards.length - 1) * gap;
    const free = Math.max(0, Math.abs(r.to - r.from) - wide);
    // Rows sit nearer the cliff and farther by turns, so the view opens up.
    // The sea's row leaves the water by the cliff open, for the dolphin.
    const sea = r.line > 0 && r.line < 300;
    const lean = phone ? 0.5 : sea ? 1 : [0.12, 0.72, 0.38, 0.9, 0.24][i % 5];
    let x =
      (r.side > 0 ? r.from : r.to) + (r.side > 0 ? lean : 1 - lean) * free;
    // Clear of the title panel where there's room.
    if (r.side < 0) x = Math.min(r.to + free, Math.max(x, TITLE));
    for (const c of r.cards) {
      c.x = Math.round(x);
      x += c.w + PAD * 2 + gap;
    }
  });
  return rows;
}

/** A row's line, in the cliff's own pixels, from the rock to past the last print. */
export function lineOf(r: Row, f: Frame) {
  const U = f.shape.U;
  const y = rowOf(r.line, U);
  // Over the summit on a phone: right across the sky.
  if (r.line > TOP + 90)
    return { x0: -6, y0: y - 13, x1: f.shape.W + 6, y1: y - 15, sag: 5 };
  const { c, half } = spineAt(r.line, f.shape);
  const root = c + r.side * (half - 3);
  const last = r.side > 0 ? f.shape.W + 6 : -6;
  const long = Math.abs(last - root);
  return {
    x0: root,
    y0: y - 13,
    x1: last,
    y1: y - 15,
    sag: Math.min(9, long * 0.022),
  };
}

/** How far down a line is at a point along it, art px. */
export function dip(
  l: { x0: number; y0: number; x1: number; y1: number; sag: number },
  x: number,
): number {
  const t = clamp((x - l.x0) / (l.x1 - l.x0 || 1), 0, 1);
  return l.y0 + (l.y1 - l.y0) * t + 4 * l.sag * t * (1 - t);
}
