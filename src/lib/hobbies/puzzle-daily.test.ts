import { describe, expect, it } from "vitest";
import {
  dailyRound,
  dayNumber,
  dayOf,
  dayOrder,
  daysInARow,
  nextMore,
  pickMore,
  readDay,
  readMore,
  readToday,
  runAfter,
  runLine,
  shareText,
  startMore,
  todayLine,
} from "./puzzle-daily";

describe("dayNumber", () => {
  it("turns at the visitor's own midnight", () => {
    const late = dayNumber(new Date(2026, 10, 28, 23, 59));
    const early = dayNumber(new Date(2026, 10, 29, 0, 1));
    expect(early - late).toBe(1);
    expect(late).toBe(dayOf("2026-11-28"));
  });
});

describe("dailyRound", () => {
  const epoch = dayOf("2026-11-28");

  it("plays list 1 on the launch day and counts up from there", () => {
    expect(dailyRound(epoch, epoch, 14)).toEqual({ list: 1, index: 0 });
    expect(dailyRound(epoch + 13, epoch, 14)).toEqual({ list: 14, index: 13 });
  });

  it("keeps every earlier day the same when rounds are added to the end", () => {
    for (let d = epoch; d < epoch + 14; d++) {
      expect(dailyRound(d, epoch, 14)).toEqual(dailyRound(d, epoch, 30));
    }
  });

  it("wraps round once every round has been played", () => {
    expect(dailyRound(epoch + 14, epoch, 14)).toEqual({ list: 15, index: 0 });
  });

  it("plays list 1 before the launch", () => {
    expect(dailyRound(epoch - 3, epoch, 14)).toEqual({ list: 1, index: 0 });
  });
});

describe("readDay", () => {
  const check = (s: Record<string, unknown>) =>
    typeof s.guess === "number" ? { guess: s.guess } : null;

  it("keeps today's progress and drops another day's", () => {
    expect(readDay({ day: 5, guess: 3 }, 5, check)).toEqual({ guess: 3 });
    expect(readDay({ day: 4, guess: 3 }, 5, check)).toBeNull();
    expect(readDay("junk", 5, check)).toBeNull();
    expect(readDay({ day: 5, guess: "x" }, 5, check)).toBeNull();
  });
});

describe("More rounds", () => {
  it("resets the count when the day turns but keeps what's been seen", () => {
    expect(
      readMore({ day: 4, played: [1, 2], scores: {}, seen: { 1: 4 } }, 5),
    ).toEqual({ day: 5, played: [], scores: {}, seen: { 1: 4 } });
    expect(
      readMore({ day: 5, played: [1, "x"], scores: { 1: 90 } }, 5),
    ).toEqual({ day: 5, played: [1], scores: { 1: 90 }, seen: {} });
  });

  it("deals rounds never seen first, then the one seen longest ago", () => {
    const order = [3, 0, 2, 1];
    let state = readMore(null, 10);
    state = startMore(state, 3);
    state = { ...state, played: [3] };
    expect(pickMore(order, state)).toBe(0);
    const old = {
      day: 12,
      played: [],
      scores: {},
      seen: { 0: 11, 1: 9, 2: 10, 3: 12 },
    };
    expect(pickMore(order, old)).toBe(1);
    expect(pickMore(order, { ...old, played: [0, 1, 2, 3] })).toBe(null);
    expect(pickMore(order, { ...old, played: [0] }, 1)).toBe(null);
  });

  it("deals unplayed rounds in the day's order and stops at the cap", () => {
    const order = dayOrder(8, 20000);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(dayOrder(8, 20000)).toEqual(order);
    expect(dayOrder(8, 20001)).not.toEqual(order);
    const state = { day: 20000, played: [order[0]], scores: {}, seen: {} };
    expect(nextMore(order, state, 5)).toBe(order[1]);
    expect(nextMore(order, { ...state, played: order.slice(0, 5) }, 5)).toBe(
      null,
    );
    expect(nextMore(order, { ...state, played: order }, 10)).toBe(null);
  });
});

describe("shareText", () => {
  it("names the list and the day and ends with where to play", () => {
    expect(
      shareText(
        "Out of place",
        3,
        new Date(2026, 10, 30),
        ["\u{1F7E9}\u{1F7E8}", "2,550"],
        "trumanbrown.com/hobbies/out-of-place",
      ),
    ).toBe(
      "Out of place 3, November 30\n\u{1F7E9}\u{1F7E8}\n2,550\ntrumanbrown.com/hobbies/out-of-place",
    );
  });
});

describe("the cards on Things to try", () => {
  it("show today's score, and start over the next day", () => {
    const raw = {
      day: 100,
      results: { "how-high": 3300, "out-of-place": "2 of 5 hands played" },
    };
    const today = readToday(raw, 100);
    expect(todayLine(today["how-high"])).toBe("Today: 3,300");
    expect(todayLine(today["out-of-place"])).toBe("2 of 5 hands played");
    expect(todayLine(today.downstream)).toBe("Not played yet");
    expect(readToday(raw, 101)).toEqual({});
  });

  it("count a round that scored nothing as played", () => {
    const today = readToday({ day: 1, results: { "earth-day": 0 } }, 1);
    expect(todayLine(today["earth-day"])).toBe("Today: 0");
  });

  it("read as unplayed when what's saved is broken", () => {
    for (const raw of [null, "x", { day: 1 }, { day: 1, results: "x" }])
      expect(readToday(raw, 1)).toEqual({});
  });
});

describe("days in a row", () => {
  it("goes up once a day, and starts over after a missed one", () => {
    let run = runAfter(null, 100);
    run = runAfter(run, 100);
    expect(daysInARow(run, 100)).toBe(1);
    run = runAfter(run, 101);
    run = runAfter(run, 102);
    expect(daysInARow(run, 102)).toBe(3);
    expect(daysInARow(runAfter(run, 104), 104)).toBe(1);
  });

  it("still stands the morning after, and is gone the day after that", () => {
    const run = { last: 100, days: 4 };
    expect(runLine(daysInARow(run, 101))).toBe("4 days in a row");
    expect(runLine(daysInARow(run, 102))).toBe("");
  });

  it("says nothing about a first day or a broken note", () => {
    expect(runLine(1)).toBe("");
    for (const raw of [null, "x", {}, { last: "a", days: 2 }])
      expect(daysInARow(raw, 1)).toBe(0);
  });
});
