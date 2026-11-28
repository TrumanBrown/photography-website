import { describe, expect, it } from "vitest";
import {
  FLAG_MAX,
  FLAG_MIN,
  accuracy,
  bandText,
  capFor,
  caption,
  landView,
  metres,
  overlap,
  readProgress,
  roundH,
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
  it("bands the miss in metres, the same either side", () => {
    expect([0, 50, 51, 250, 251, 700, 701, 1500, 1501].map(tierFor)).toEqual([
      4, 4, 3, 3, 2, 2, 1, 1, 0,
    ]);
    expect(tierFor(-120)).toBe(3);
  });
});

describe("scoring", () => {
  it("takes 500 off the cap for every card after the first", () => {
    expect([1, 2, 6].map(capFor)).toEqual([5000, 4500, 2500]);
    expect(capFor(9)).toBe(2500);
    expect(capFor(0)).toBe(5000);
  });

  it("keeps the whole cap within 50 m and eases off after", () => {
    expect(accuracy(50)).toBe(1);
    expect(accuracy(950)).toBeCloseTo(Math.exp(-1), 6);
    expect(scoreFor(1, 0)).toBe(5000);
    expect(scoreFor(4, 149)).toBe(3140);
    expect(scoreFor(6, 5000) % 10).toBe(0);
  });
});

describe("heights as the page prints them", () => {
  it("rounds to 10 m under 1,000 m and to 50 m above", () => {
    expect(roundH(87)).toBe(90);
    expect(roundH(1878)).toBe(1900);
    expect(bandText([87, 1878])).toBe("90 to 1,900 m");
  });

  it("writes below sea level with a minus sign", () => {
    expect(metres(-58)).toBe("\u221258 m");
    expect(metres(1651)).toBe("1,651 m");
  });

  it("keeps the flag on the gauge in 10 m steps", () => {
    expect(snapFlag(1234)).toBe(1230);
    expect(snapFlag(-9000)).toBe(FLAG_MIN);
    expect(snapFlag(9000)).toBe(FLAG_MAX);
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
      guess: 1230,
      done: false,
    });
    expect(readProgress({ day: day - 1, shown: 3 }, day)).toBeNull();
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
    off: 149,
    shown: 4,
    score: 3140,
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
    expect(text).toContain("149 m off \u00b7 4/6 animals \u00b7 3,140");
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
    expect(tickStep({ lo: -400, hi: 6400 }, 640)).toBe(1000);
    expect(tickStep({ lo: 1000, hi: 2000 }, 640)).toBe(100);
  });

  it("says what the drawing is", () => {
    expect(caption(12, "west", "east")).toBe(
      "The land 12 km either side, west to east",
    );
  });
});
