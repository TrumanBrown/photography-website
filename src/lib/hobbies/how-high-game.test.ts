import { describe, expect, it } from "vitest";
import {
  FLAG_MAX,
  FLAG_MIN,
  TIER_FT,
  accuracy,
  bandFeet,
  bandText,
  capFor,
  caption,
  feetText,
  landView,
  overlap,
  readOldProgress,
  readProgress,
  scoreFor,
  shareText,
  snapFlag,
  tickStep,
  tierFor,
  todaysRound,
  viewAt,
} from "./how-high-game";
import { dayOf } from "./puzzle-daily";

describe("tierFor", () => {
  it("bands the miss in the round feet How to play names, the same either side", () => {
    expect(TIER_FT).toEqual([150, 800, 2500, 5000]);
    expect(
      [0, 150, 151, 800, 801, 2500, 2501, 5000, 5001].map(tierFor),
    ).toEqual([4, 4, 3, 3, 2, 2, 1, 1, 0]);
    expect(tierFor(-400)).toBe(3);
  });
});

describe("scoring", () => {
  it("takes 500 off the cap for every card after the first", () => {
    expect([1, 2, 6].map(capFor)).toEqual([5000, 4500, 2500]);
    expect(capFor(9)).toBe(2500);
    expect(capFor(0)).toBe(5000);
  });

  it("keeps the whole cap within 150 ft and eases off after", () => {
    expect(accuracy(150)).toBe(1);
    expect(accuracy(151)).toBeLessThan(1);
    expect(accuracy(3150)).toBeCloseTo(Math.exp(-1), 6);
    expect(scoreFor(1, 0)).toBe(5000);
    expect(scoreFor(4, 450)).toBe(3170);
    expect(scoreFor(6, 15000) % 10).toBe(0);
  });
});

describe("heights as the page prints them", () => {
  it("prints bands in feet, to 50 ft under 1,000 ft and to 100 ft above", () => {
    expect(bandFeet(89)).toBe(300);
    expect(bandFeet(1904)).toBe(6200);
    expect(bandText([89, 1904])).toBe("300 to 6,200 ft");
    expect(bandText([-60, 0])).toBe("\u2212200 to 0 ft");
  });

  it("writes below sea level with a minus sign", () => {
    expect(feetText(-190)).toBe("\u2212190 ft");
    expect(feetText(14410)).toBe("14,410 ft");
  });

  it("keeps the flag on the gauge in 50 ft steps", () => {
    expect(snapFlag(1234)).toBe(1250);
    expect(snapFlag(1220)).toBe(1200);
    expect(snapFlag(-90000)).toBe(FLAG_MIN);
    expect(snapFlag(90000)).toBe(FLAG_MAX);
    expect(FLAG_MIN).toBe(-1000);
  });
});

describe("overlap", () => {
  it("is where every band agrees, or nothing when two don't", () => {
    expect(
      overlap([
        [100, 2000],
        [800, 2400],
      ]),
    ).toEqual([800, 2000]);
    expect(
      overlap([
        [0, 100],
        [200, 300],
      ]),
    ).toBeNull();
  });
});

describe("todaysRound", () => {
  const epoch = "2026-11-28";
  it("plays list 1 on the launch day and wraps after the last round", () => {
    expect(todaysRound(dayOf(epoch), epoch, 14)).toEqual({ list: 1, index: 0 });
    expect(todaysRound(dayOf(epoch) + 15, epoch, 14)).toEqual({
      list: 16,
      index: 1,
    });
  });
});

describe("readProgress", () => {
  const day = 20500;
  it("restores today's round and ignores another day's", () => {
    expect(
      readProgress({ day, shown: 3, guess: 1234, done: false }, day),
    ).toEqual({
      shown: 3,
      guess: 1250,
      done: false,
    });
    expect(readProgress({ day: day - 1, shown: 3 }, day)).toBeNull();
  });

  it("reads a flag saved in metres before the page went to feet", () => {
    expect(
      readOldProgress({ day, shown: 2, guess: 1650, done: true }, day),
    ).toEqual({ shown: 2, guess: 5400, done: true });
  });

  it("never counts a round as locked in without a flag", () => {
    expect(
      readProgress({ day, shown: 2, guess: null, done: true }, day),
    ).toEqual({
      shown: 2,
      guess: null,
      done: false,
    });
    expect(readProgress({ day, shown: 9 }, day)).toBeNull();
    expect(readProgress("junk", day)).toBeNull();
  });
});

describe("shareText", () => {
  const text = shareText({
    list: 3,
    date: new Date(2026, 10, 30),
    off: 450,
    shown: 4,
    score: 3170,
    url: "trumanbrown.com/hobbies/how-high",
  });
  it("names the list and day first and ends with where to play", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("How high 3, November 30");
    expect(lines.at(-1)).toBe("trumanbrown.com/hobbies/how-high");
  });
  it("shows the cards read, the tier and the numbers", () => {
    expect(text).toContain(
      "\u{1F4D6}\u{1F4D6}\u{1F4D6}\u{1F4D6}\u2B1C\u2B1C \u{1F7E9}",
    );
    expect(text).toContain("450 ft off \u00b7 4/6 animals \u00b7 3,170");
  });
});

describe("the zoom to the land", () => {
  const land = [1200, 1600, 4380, 2000, 1500];
  const end = landView(land, [1651, 2720]);

  it("frames the land, the spot and the flag with room over the top", () => {
    expect(end.lo).toBeLessThan(1200);
    expect(end.hi).toBeGreaterThan(4380);
    expect(end.hi - 4380).toBeGreaterThan(1200 - end.lo);
  });

  it("starts and ends exactly on its views and never jumps back", () => {
    const start = { lo: -400, hi: 6400 };
    const first = viewAt(start, end, 0);
    expect(first.lo).toBeCloseTo(start.lo, 6);
    expect(first.hi).toBeCloseTo(start.hi, 6);
    const last = viewAt(start, end, 1);
    expect(last.lo).toBeCloseTo(end.lo, 6);
    expect(last.hi).toBeCloseTo(end.hi, 6);
    let span = Infinity;
    for (let k = 0; k <= 1; k += 0.01) {
      const v = viewAt(start, end, k);
      expect(v.hi - v.lo).toBeLessThanOrEqual(span + 1e-9);
      span = v.hi - v.lo;
    }
  });

  it("moves in whole steps, so land and ticks change together", () => {
    const start = { lo: -400, hi: 6400 };
    const seen = new Set<number>();
    for (let k = 0; k <= 1; k += 0.001)
      seen.add(Math.round(viewAt(start, end, k, 24).lo * 1000));
    expect(seen.size).toBe(25);
  });

  it("labels the gauge more finely as it zooms in", () => {
    expect(tickStep({ lo: -396, hi: 6401 }, 640)).toBe(2000);
    expect(tickStep({ lo: 1000, hi: 2000 }, 640)).toBe(500);
    expect(tickStep({ lo: 1000, hi: 1200 }, 640)).toBe(100);
  });

  it("says what the drawing is", () => {
    expect(caption(6, "west", "east")).toBe(
      "The land 6 miles either side, west to east",
    );
  });
});
