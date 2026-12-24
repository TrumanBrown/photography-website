import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bestPossible } from "./day-list";
import { CAPS as DOWNSTREAM_CAPS } from "./downstream-core";
import { CAPS as EARTH_CAPS } from "./earth-day-rules";
import { MAX_SCORE } from "./how-high-game";
import { MAX, PER_DAY } from "./out-of-place-game";
import { BEST, nextAfter, playedOf, SET, setText, totalOf } from "./puzzle-set";

const ALL = {
  "narrow-nature": 5100,
  "out-of-place": 3300,
  "how-high": 2100,
  downstream: 0,
  "earth-day": 4980,
};

describe("today's five", () => {
  it("are the daily puzzles on Things to try, in that order", () => {
    const dir = new URL("../../content/hobbies/", import.meta.url);
    const puzzles = readdirSync(dir)
      .map((file) => ({
        slug: file.replace(/\.json$/, ""),
        ...JSON.parse(readFileSync(new URL(file, dir), "utf8")),
      }))
      .filter((hobby) => hobby.kind === "puzzle")
      .sort((a, b) => a.order - b.order);
    expect(SET.map(({ slug, name }) => [slug, name])).toEqual(
      puzzles.map(({ slug, title }) => [slug, title]),
    );
  });

  it("know the most each can score", () => {
    const best = Object.fromEntries(SET.map((p) => [p.slug, p.best]));
    expect(best).toEqual({
      "narrow-nature": bestPossible(1),
      "out-of-place": MAX * PER_DAY,
      "how-high": MAX_SCORE,
      downstream: DOWNSTREAM_CAPS[0],
      "earth-day": EARTH_CAPS[0],
    });
  });
});

describe("the next one to play", () => {
  it("is the first after this one that isn't finished", () => {
    expect(nextAfter("narrow-nature", { "narrow-nature": 1 })?.slug).toBe(
      "out-of-place",
    );
    expect(
      nextAfter("narrow-nature", { "narrow-nature": 1, "out-of-place": 0 })
        ?.slug,
    ).toBe("how-high");
  });

  it("goes round to the start, and back to a set left half played", () => {
    const results = {
      ...ALL,
      "out-of-place": "2 of 5 hands played",
    };
    expect(nextAfter("earth-day", results)?.slug).toBe("out-of-place");
    expect(playedOf(results)).toBe(4);
  });

  it("runs out once all five have a score, a zero included", () => {
    for (const { slug } of SET) expect(nextAfter(slug, ALL)).toBeNull();
    expect(playedOf(ALL)).toBe(5);
  });
});

describe("sharing all five", () => {
  it("has a square, a score each, the total and where to play", () => {
    expect(totalOf(ALL)).toBe(15480);
    expect(BEST).toBe(26000);
    expect(setText(ALL, new Date(2026, 11, 24))).toBe(
      [
        "Today's five puzzles, December 24",
        "\u{1F7E9}\u{1F7E8}\u{1F7E7}\u{1F7E5}\u{1F7E9}",
        "Narrow nature 5,100",
        "Out of place 3,300",
        "How high 2,100",
        "Downstream 0",
        "One day on Earth 4,980",
        "Total 15,480 / 26,000",
        "trumanbrown.com/hobbies",
      ].join("\n"),
    );
  });
});
