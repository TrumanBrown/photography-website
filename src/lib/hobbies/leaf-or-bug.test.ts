import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  deal,
  fit,
  PER_GAME,
  pullBack,
  ROUNDS,
  scoreLine,
} from "./leaf-or-bug-game";

describe("the rounds", () => {
  const games = Array.from({ length: ROUNDS.length / PER_GAME }, (_, g) =>
    ROUNDS.slice(g * PER_GAME, (g + 1) * PER_GAME),
  );

  it("fill whole games, and no photo comes up twice in one", () => {
    for (const game of games) {
      expect(game).toHaveLength(PER_GAME);
      expect(new Set(game.map((r) => r.from)).size).toBe(PER_GAME);
    }
  });

  it("can't be won by pressing one key", () => {
    for (const game of games) {
      const bugs = game.filter((r) => r.answer === "bug").length;
      expect(bugs).toBeGreaterThanOrEqual(4);
      expect(bugs).toBeLessThanOrEqual(6);
    }
  });

  it("have every picture, with none left over and no name that gives it away", () => {
    const files = readdirSync(
      fileURLToPath(
        new URL("../../assets/hobbies/leaf-or-bug/", import.meta.url),
      ),
    );
    const used = ROUNDS.flatMap((r) => [r.piece, r.whole]);
    expect(files.sort()).toEqual(
      [...new Set(used)].map((f) => `${f}.webp`).sort(),
    );
    for (const f of used) expect(f).toMatch(/^[a-z0-9]{6}$/);
  });

  it("say it in short plain sentences", () => {
    for (const { says } of ROUNDS) {
      expect(says).toMatch(/^[A-Z].*\.$/);
      expect(says).not.toMatch(/[—–;…’]|\s-\s/);
    }
  });
});

describe("a game", () => {
  it("starts the same for everyone, then goes through the rest", () => {
    expect(deal(0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const all = [0, 1, 2].flatMap((g) => deal(g, () => 0.3));
    expect(new Set(all).size).toBe(ROUNDS.length);
  });

  it("says how many bugs got past you", () => {
    const of = (...r: ["leaf" | "bug", boolean][]) =>
      scoreLine(r.map(([answer, right]) => ({ answer, right })));
    expect(of(["bug", false], ["leaf", false], ["bug", true])).toBe(
      "I got 1 out of 3, and 1 bug got past me.",
    );
    expect(of(["leaf", false], ["bug", true])).toBe(
      "I got 1 out of 2, and called a leaf a bug.",
    );
    expect(of(["leaf", true])).toBe("I got 1 out of 1.");
  });
});

describe("pulling back", () => {
  const room = { x: 0, y: 0, w: 390, h: 500 };
  it("goes from the piece to the whole photo without leaving the photo", () => {
    for (const { rect } of ROUNDS) {
      const photo = { w: 1600, h: Math.round((1600 * rect[2]) / rect[3]) };
      const piece = {
        x: rect[0] * photo.w,
        y: rect[1] * photo.h,
        w: rect[2] * photo.w,
        h: rect[3] * photo.h,
      };
      const start = pullBack(0, piece, photo, room);
      expect(start.view.x).toBeCloseTo(piece.x, 0);
      expect(start.view.y).toBeCloseTo(piece.y, 0);
      expect(start.view.w).toBeCloseTo(piece.w, 0);
      const end = pullBack(1, piece, photo, room);
      expect(end.frame).toEqual(fit(photo, room));
      expect(end.view.w).toBeCloseTo(photo.w, 0);
      for (let k = 0; k <= 1; k += 0.05) {
        const { view, frame } = pullBack(k, piece, photo, room);
        expect(Math.min(view.x, view.y)).toBeGreaterThanOrEqual(-0.01);
        expect(view.x + view.w).toBeLessThanOrEqual(photo.w + 0.01);
        expect(view.y + view.h).toBeLessThanOrEqual(photo.h + 0.01);
        // Never squashed.
        expect(view.w / view.h).toBeCloseTo(frame.w / frame.h, 1);
      }
    }
  });
});
