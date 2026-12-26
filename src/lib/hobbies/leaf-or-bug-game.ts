/**
 * Leaf or bug?: the rounds and everything about a game that doesn't touch the
 * page, so it can be tested. The page itself is ./leaf-or-bug.ts, and how a
 * round is added is in docs/hobbies.md.
 */
import data from "./leaf-or-bug.json";

export type Answer = "leaf" | "bug";
export interface Round {
  answer: Answer;
  /** What you were looking at, said once you've picked. */
  says: string;
  /** The animal in the photo, whichever the piece is of. */
  name: string;
  when: string;
  /** My photo, as "<session>/<file>". */
  from: string;
  /** Pictures in src/assets/hobbies/leaf-or-bug/, named so the address gives nothing away. */
  piece: string;
  whole: string;
  /** Where the piece is in the photo: left, top, width and height, 0 to 1. */
  rect: number[];
}

export const ROUNDS = data.rounds as Round[];
export const PER_GAME = 10;
export const OPENING = "It's a small piece of one of my photos.";

/**
 * The rounds of a visit's nth game, from 0, by their place in ROUNDS.
 * Everyone's first game is the same ten in the same order, so two people can
 * compare. After that the tens take turns, shuffled.
 */
export function deal(
  game: number,
  random: () => number = Math.random,
): number[] {
  const from = (game % Math.floor(ROUNDS.length / PER_GAME)) * PER_GAME;
  const set = Array.from({ length: PER_GAME }, (_, i) => from + i);
  if (game === 0) return set;
  for (let i = set.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [set[i], set[j]] = [set[j], set[i]];
  }
  return set;
}

export function verdict(answer: Answer, right: boolean): string {
  return `${right ? "Yep" : "Nope"}, ${answer === "bug" ? "a bug" : "a leaf"}`;
}

/** What to send someone: the score, and how many got past you. */
export function scoreLine(
  rounds: { answer: Answer; right: boolean }[],
): string {
  const right = rounds.filter((r) => r.right).length;
  const past = rounds.filter((r) => !r.right && r.answer === "bug").length;
  const wrong = rounds.length - right - past;
  const score = `I got ${right} out of ${rounds.length}`;
  if (past)
    return `${score}, and ${past} bug${past === 1 ? "" : "s"} got past me.`;
  if (wrong)
    return `${score}, and called ${wrong === 1 ? "a leaf a bug" : `${wrong} leaves bugs`}.`;
  return `${score}.`;
}
export function endLine(right: number): string {
  if (right === PER_GAME) return "Nothing got past you.";
  if (right >= 7) return "That's good, they really do look like leaves.";
  if (right >= 5) return "About what you'd get with your eyes shut lol.";
  return "The bugs win.";
}

/* --------------------------------------------------------- pulling back */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The biggest box this shape that fits, in the middle. */
export function fit(shape: { w: number; h: number }, room: Box): Box {
  const k = Math.min(room.w / shape.w, room.h / shape.h);
  const [w, h] = [shape.w * k, shape.h * k];
  return { x: room.x + (room.w - w) / 2, y: room.y + (room.h - h) / 2, w, h };
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The view `k` of the way from the piece (0) to the whole photo (1): the frame
 * on screen, and which part of the photo is in it. The zoom is even to the
 * eye, each moment pulling back by the same share, and it stays aimed so the
 * piece shrinks into its own place in the photo.
 */
export function pullBack(
  k: number,
  piece: Box,
  photo: { w: number; h: number },
  room: Box,
): { frame: Box; view: Box } {
  const [from, to] = [fit({ w: 1, h: 1 }, room), fit(photo, room)];
  const frame = {
    x: mix(from.x, to.x, k),
    y: mix(from.y, to.y, k),
    w: mix(from.w, to.w, k),
    h: mix(from.h, to.h, k),
  };
  const w = Math.min(photo.w, piece.w * (photo.w / piece.w) ** k);
  const h = Math.min(photo.h, (w * frame.h) / frame.w);
  const p = (w - piece.w) / Math.max(1, photo.w - piece.w);
  const middle = (a: number, size: number, all: number, now: number) =>
    Math.max(0, Math.min(all - now, mix(a + size / 2, all / 2, p) - now / 2));
  return {
    frame,
    view: {
      x: middle(piece.x, piece.w, photo.w, w),
      y: middle(piece.y, piece.h, photo.h, h),
      w,
      h,
    },
  };
}
