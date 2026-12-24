/**
 * What was that?: the rounds and everything about a game that doesn't touch
 * the page, so it can be tested. The page itself is ./what-was-that.ts, and
 * how the rounds were picked is in docs/hobbies.md.
 */
import { speciesName } from "../species-name.js";
import data from "./what-was-that.json";

/** A picture in src/assets/hobbies/what-was-that/, named so the address gives nothing away. */
export interface Shot {
  file: string;
  /** Where and when, as the line under it says it. */
  when: string;
}

export interface Round {
  name: string;
  /** The four to pick from, in the order the first game shows them. */
  answers: string[];
  /** What you were looking at, said once you've picked. */
  clue: string;
  /** Where the animal is in the bad photo (0 to 1), for the ticks in the margin. */
  at: number[];
  bad: Shot;
  /** The good photo I got in the end, if I ever did. */
  good: Shot | null;
  /** The bad one is all there is, and it's in the archive all the same. */
  onSite?: boolean;
}

export const ROUNDS: Round[] = data.rounds;
export const PER_GAME = 10;
/** The line under the first question of a game. */
export const OPENING = "Ten of my worst animal photos. Pick the animal.";

export interface Dealt {
  /** Its place in ROUNDS. */
  index: number;
  answers: string[];
}

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The rounds of a visit's nth game, counted from 0. Everyone's first game is
 * the same ten in the same order, so two people can compare. The next game is
 * the other ten, and after that they take turns, shuffled.
 */
export function deal(
  game: number,
  random: () => number = Math.random,
): Dealt[] {
  const from = (game % Math.floor(ROUNDS.length / PER_GAME)) * PER_GAME;
  const set = ROUNDS.slice(from, from + PER_GAME).map((round, i) => ({
    index: from + i,
    answers: round.answers,
  }));
  if (game === 0) return set;
  return shuffled(set, random).map((round) => ({
    ...round,
    answers: shuffled(round.answers, random),
  }));
}

/** "a common merganser", "an American pika", "a Steller's jay". */
export function aName(name: string): string {
  return `${/^[aeiou]/i.test(name) ? "an" : "a"} ${speciesName(name, { midSentence: true })}`;
}

export function endLine(right: number, of: number): string {
  if (right === of) return "All ten, from those.";
  return right >= of * 0.6
    ? "That's good, considering."
    : "Fair enough. Look at them.";
}

/** The line to copy, up to the address. */
export function shareLine(right: number, of: number): string {
  return `I got ${right} of Truman Brown's ${of} worst animal photos.`;
}

/* ---------- Where the pictures go ---------- */

export interface Size {
  w: number;
  h: number;
}
export interface Rect extends Size {
  x: number;
  y: number;
}

/** The biggest whole picture that fits, blown up at most half again. */
export function fit(ratio: number, w: number, h: number, natural = 0): Size {
  let width = Math.min(w, h * ratio);
  if (natural) width = Math.min(width, natural * 1.5);
  return { w: Math.round(width), h: Math.round(width / ratio) };
}

/** The question: one photo in the middle of the stage, its line under it. */
export function askRect(photo: Size, stage: Size, cap: number): Rect {
  const size = fit(photo.w / photo.h, stage.w, stage.h - cap, photo.w);
  return {
    x: Math.round((stage.w - size.w) / 2),
    y: Math.round((stage.h - cap - size.h) / 2),
    ...size,
  };
}

/**
 * The answer: a small photo and a big one, each whole and in its own shape,
 * side by side or one above the other, whichever shows more picture.
 */
export function pairRects(
  small: Size,
  big: Size,
  stage: Size,
  cap: number,
  phone: boolean,
): { small: Rect; big: Rect; beside: boolean } {
  const { w: W, h: H } = stage;
  const gap = phone ? 14 : 32;
  const rs = small.w / small.h;
  const rb = big.w / big.h;
  let best = { score: -1, s: fit(rs, 1, 1), b: fit(rb, 1, 1), beside: true };
  const consider = (s: Size, b: Size, beside: boolean, most: number) => {
    if (s.w * s.h > most * b.w * b.h) return;
    const lean = beside || phone ? 1 : 0.94;
    const score = (b.w * b.h + 1.6 * s.w * s.h) * lean;
    if (score > best.score) best = { score, s, b, beside };
  };
  for (let k = 0.2; k <= 0.46; k += 0.02) {
    const s = fit(rs, W * k, (H - cap) * 0.72);
    consider(s, fit(rb, W - gap - s.w, H - cap, big.w), true, 0.6);
  }
  for (let k = phone ? 0.2 : 0.25; k <= 0.42; k += 0.02) {
    const s = fit(rs, W * 0.56, (H - cap) * k);
    consider(s, fit(rb, W, H - cap - gap - s.h, big.w), false, 0.45);
  }
  const { s, b, beside } = best;
  if (beside) {
    const h = Math.max(s.h, b.h);
    const x = Math.round((W - s.w - gap - b.w) / 2);
    const y = Math.round((H - cap - h) / 2);
    return {
      small: { x, y: y + h - s.h, ...s },
      big: { x: x + s.w + gap, y: y + h - b.h, ...b },
      beside,
    };
  }
  const x = Math.round((W - Math.max(b.w, s.w)) / 2);
  const y = Math.round((H - cap - s.h - gap - b.h) / 2);
  return {
    small: { x, y, ...s },
    big: { x, y: y + s.h + gap, ...b },
    beside,
  };
}

/**
 * The wall: rows of whole photos, every row the full width. Tries one to five
 * rows and keeps the one that fills the height best without passing it.
 * `full` keeps the full width whatever the height comes to.
 */
export function wallRows(
  ratios: number[],
  width: number,
  height: number,
  gap: number,
  under: number,
  full = false,
): { boxes: Rect[]; height: number } {
  const total = ratios.reduce((a, b) => a + b, 0);
  let best: {
    score: number;
    rows: number[][];
    hs: number[];
    k: number;
  } | null = null;
  for (let n = 1; n <= 5; n++) {
    const rows: number[][] = [];
    let row: number[] = [];
    let sum = 0;
    let used = 0;
    ratios.forEach((ratio, i) => {
      const left = n - rows.length;
      if (row.length && left > 1 && sum + ratio / 2 > (total - used) / left) {
        rows.push(row);
        used += sum;
        row = [];
        sum = 0;
      }
      row.push(i);
      sum += ratio;
    });
    rows.push(row);
    if (rows.length !== n) continue;
    const hs = rows.map(
      (r) =>
        (width - gap * (r.length - 1)) / r.reduce((a, i) => a + ratios[i], 0),
    );
    const photos = hs.reduce((a, b) => a + b, 0);
    const rest = n * under + gap * (n - 1);
    const k = full ? 1 : Math.min(1, (height - rest) / photos);
    const score = full
      ? -Math.abs(photos + rest - height)
      : k * Math.min(1, (photos + rest) / height);
    if (!best || score > best.score) best = { score, rows, hs, k };
  }
  const boxes: Rect[] = [];
  if (!best) return { boxes, height: 0 };
  const { rows, hs, k } = best;
  let y = 0;
  rows.forEach((row, j) => {
    const h = hs[j] * k;
    const gaps = gap * (row.length - 1);
    let x = (width - (width - gaps) * k - gaps) / 2;
    for (const i of row) {
      boxes[i] = { x, y, w: h * ratios[i], h };
      x += h * ratios[i] + gap;
    }
    y += h + under + gap;
  });
  return { boxes, height: y - gap };
}
