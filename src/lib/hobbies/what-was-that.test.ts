import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { speciesName } from "../species-name.js";
import {
  aName,
  askRect,
  deal,
  endLine,
  pairRects,
  PER_GAME,
  ROUNDS,
  shareLine,
  wallRows,
} from "./what-was-that-game";

const pictures = fileURLToPath(
  new URL("../../assets/hobbies/what-was-that/", import.meta.url),
);
const names = (game: number) => deal(game).map((d) => ROUNDS[d.index].name);

describe("the rounds", () => {
  it.each(ROUNDS.map((round) => [round.name, round] as const))(
    "%s has four different animals, one of them right",
    (name, { answers }) => {
      expect(new Set(answers).size).toBe(4);
      expect(answers).toHaveLength(4);
      expect(answers).toContain(name);
      for (const answer of answers) expect(speciesName(answer)).toBe(answer);
    },
  );

  it.each(ROUNDS.map((round) => [round.name, round] as const))(
    "%s has a clue in my voice: one short sentence",
    (name, { clue }) => {
      expect(clue).toMatch(/^[A-Z][^.!?;]*\.$/);
      expect(clue.split(" ").length).toBeLessThanOrEqual(10);
      expect(clue).not.toMatch(/[—–…’]|\s-\s/);
      // It's read under the animal's name, so it doesn't say it again.
      expect(clue.toLowerCase()).not.toContain(
        name.toLowerCase().split(" ").pop(),
      );
    },
  );

  it("points the ticks inside each photo", () => {
    for (const { at } of ROUNDS) {
      expect(at).toHaveLength(2);
      for (const v of at) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      }
    }
  });

  it("has every picture, each used once and none left over", () => {
    const used = ROUNDS.flatMap(({ bad, good }) =>
      [bad, good].flatMap((shot) => (shot ? [`${shot.file}.webp`] : [])),
    );
    expect(used.filter((file) => !existsSync(`${pictures}${file}`))).toEqual(
      [],
    );
    expect(readdirSync(pictures).sort()).toEqual([...used].sort());
  });

  it("names no picture after what's in it", () => {
    for (const { bad, good } of ROUNDS)
      for (const shot of [bad, good])
        if (shot) expect(shot.file).toMatch(/^[a-z0-9]{6}$/);
  });
});

describe("a game", () => {
  it("is the same ten in the same order the first time, for everyone", () => {
    expect(names(0)).toEqual([
      "Common merganser",
      "Eyelash viper",
      "Douglas's squirrel",
      "Cinnamon hummingbird",
      "White-breasted nuthatch",
      "Long-nosed armadillo",
      "Barred owl",
      "Green sea turtle",
      "California sea lion",
      "Northern harrier",
    ]);
    expect(deal(0).map((d) => d.answers)).toEqual(
      ROUNDS.slice(0, PER_GAME).map((round) => round.answers),
    );
  });

  it("never repeats the first game in the second", () => {
    const first = new Set(names(0));
    const second = names(1);
    expect(new Set(second).size).toBe(PER_GAME);
    expect(second.filter((name) => first.has(name))).toEqual([]);
  });

  it("comes back to the first ten after that, with the same four answers", () => {
    expect([...names(2)].sort()).toEqual([...names(0)].sort());
    for (const { index, answers } of deal(2))
      expect([...answers].sort()).toEqual([...ROUNDS[index].answers].sort());
  });
});

describe("what it says", () => {
  it("puts a name in a sentence", () => {
    expect(aName("Common merganser")).toBe("a common merganser");
    expect(aName("Eyelash viper")).toBe("an eyelash viper");
    expect(aName("Douglas's squirrel")).toBe("a Douglas's squirrel");
    expect(aName("Salt Creek pupfish")).toBe("a Salt Creek pupfish");
    expect(aName("American red squirrel")).toBe("an American red squirrel");
  });

  it("copies a line that says the score", () => {
    expect(shareLine(7, 10)).toBe(
      "I got 7 of Truman Brown's 10 worst animal photos.",
    );
  });

  it("only says all ten for all ten", () => {
    expect(endLine(10, 10)).toBe("All ten, from those.");
    expect(endLine(9, 10)).toBe(endLine(6, 10));
    expect(endLine(5, 10)).toBe(endLine(0, 10));
    expect(endLine(5, 10)).not.toBe(endLine(6, 10));
  });
});

describe("the layout", () => {
  const stages = [
    { w: 832, h: 683, cap: 26, phone: false },
    { w: 992, h: 783, cap: 26, phone: false },
    { w: 358, h: 330, cap: 20, phone: true },
  ];
  const shapes = [
    { w: 1500, h: 1000 },
    { w: 1125, h: 1500 },
    { w: 736, h: 1500 },
    { w: 1500, h: 844 },
    { w: 345, h: 230 },
  ];

  it("keeps every pair whole, in its own shape, inside the stage and apart", () => {
    for (const { cap, phone, ...stage } of stages)
      for (const small of shapes)
        for (const big of shapes) {
          const pair = pairRects(small, big, stage, cap, phone);
          for (const [rect, photo] of [
            [pair.small, small],
            [pair.big, big],
          ] as const) {
            expect(rect.x).toBeGreaterThanOrEqual(0);
            expect(rect.y).toBeGreaterThanOrEqual(0);
            expect(rect.x + rect.w).toBeLessThanOrEqual(stage.w + 1);
            expect(rect.y + rect.h + cap).toBeLessThanOrEqual(stage.h + 1);
            expect(rect.w / rect.h).toBeCloseTo(photo.w / photo.h, 1);
          }
          const { small: a, big: b } = pair;
          expect(a.x + a.w <= b.x || a.y + a.h <= b.y).toBe(true);
        }
  });

  it("puts the question in the middle, blown up at most half again", () => {
    const rect = askRect({ w: 345, h: 230 }, { w: 832, h: 683 }, 26);
    expect(rect.w).toBe(518);
    expect(rect.x * 2 + rect.w).toBe(832);
  });

  it("fits the wall's ten photos on the stage without overlapping", () => {
    const ratios = [0.75, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.78, 1.5, 1.5];
    const { boxes, height } = wallRows(ratios, 832, 683, 12, 26);
    expect(boxes).toHaveLength(10);
    expect(height).toBeLessThanOrEqual(684);
    boxes.forEach((a, i) => {
      expect(a.w / a.h).toBeCloseTo(ratios[i], 5);
      for (const b of boxes.slice(i + 1))
        expect(
          a.x + a.w <= b.x + 0.01 ||
            b.x + b.w <= a.x + 0.01 ||
            a.y + a.h <= b.y + 0.01 ||
            b.y + b.h <= a.y + 0.01,
        ).toBe(true);
    });
  });
});
