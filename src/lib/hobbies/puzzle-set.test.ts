import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bestPossible } from "./day-list";
import { CAPS as DOWNSTREAM_CAPS } from "./downstream-core";
import {
  COUNTRIES,
  MAX_SCORE as NEIGHBORS_MAX,
  maxOf,
  STATES,
} from "./good-neighbors-core";
import { MAX_SCORE as WARMER_MAX, WARMER } from "./getting-warmer-core";
import { MAX_SCORE } from "./how-high-game";
import { MAX, PER_DAY } from "./out-of-place-game";
import { dayOf } from "./puzzle-daily";
import { MAX_SCORE as SPOT_MAX, SPOT } from "./on-the-spot-core";
import { MAX_SCORE as TOP_TEN_MAX, TOP_TEN } from "./top-ten-core";
import {
  BEST,
  nextAfter,
  playedOf,
  SET,
  setOn,
  setText,
  totalOf,
} from "./puzzle-set";

const ALL = {
  "narrow-nature": 5100,
  "out-of-place": 3300,
  "how-high": 2100,
  downstream: 0,
  "good-neighbors": 4300,
  "state-lines": 4980,
  "top-ten": 3900,
  "getting-warmer": 3250,
  "on-the-spot": 4200,
};

describe("today's set", () => {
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
      "good-neighbors": NEIGHBORS_MAX,
      "state-lines": maxOf({ cities: true }),
      "top-ten": TOP_TEN_MAX,
      "getting-warmer": WARMER_MAX,
      "on-the-spot": SPOT_MAX,
    });
  });

  it("leaves a new puzzle out of the days before it", () => {
    for (const { slug, since } of [COUNTRIES, STATES, TOP_TEN, WARMER, SPOT])
      expect(SET.find((p) => p.slug === slug)?.since).toBe(since);
    const slugs = (day: number) => setOn(day).map(({ slug }) => slug);
    expect(slugs(dayOf(STATES.since))).toContain("state-lines");
    expect(slugs(dayOf(COUNTRIES.since) - 1)).toEqual([
      "narrow-nature",
      "out-of-place",
      "how-high",
      "downstream",
    ]);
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
    expect(nextAfter("on-the-spot", results)?.slug).toBe("out-of-place");
    expect(playedOf(results)).toBe(8);
  });

  it("runs out once they all have a score, a zero included", () => {
    for (const { slug } of SET) expect(nextAfter(slug, ALL)).toBeNull();
    expect(playedOf(ALL)).toBe(9);
  });
});

describe("sharing them all", () => {
  it("has a square, a score each, the total and where to play", () => {
    expect(totalOf(ALL)).toBe(31130);
    expect(BEST).toBe(47000);
    expect(setText(ALL, new Date(2026, 11, 24))).toBe(
      [
        "Today's nine puzzles, December 24",
        "\u{1F7E9}\u{1F7E8}\u{1F7E7}\u{1F7E5}\u{1F7E9}\u{1F7E9}\u{1F7E8}\u{1F7E8}\u{1F7E9}",
        "Narrow nature 5,100",
        "Out of place 3,300",
        "How high 2,100",
        "Downstream 0",
        "Good neighbors 4,300",
        "State lines 4,980",
        "Top ten 3,900",
        "Getting warmer 3,250",
        "On the spot 4,200",
        "Total 31,130 / 47,000",
        "trumanbrown.com/hobbies",
      ].join("\n"),
    );
  });
});
