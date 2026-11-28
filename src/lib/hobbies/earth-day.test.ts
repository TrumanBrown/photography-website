import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CAPS,
  checkSaved,
  dayIndex,
  daysOff,
  frameFor,
  keyStep,
  offsetDays,
  paths,
  percentFor,
  scoreGuess,
  shareResult,
  shortDay,
  tierFor,
  type EarthData,
} from "./earth-day-rules";
import { dailyRound, dayOf } from "./puzzle-daily";
import built from "./earth-day.json";

const data = built as EarthData;
const source = JSON.parse(
  readFileSync(join(process.cwd(), "scripts/earth-day-days.json"), "utf8"),
) as { epoch: string; days: { date: string }[] };

describe("the year dial", () => {
  it("counts days of the year from January 1, with February 29 as the 28th", () => {
    expect(dayIndex("2023-01-01")).toBe(0);
    expect(dayIndex("2023-12-31")).toBe(364);
    expect(dayIndex("2024-03-14")).toBe(dayIndex("2023-03-14"));
    expect(dayIndex("2024-02-29")).toBe(dayIndex("2024-02-28"));
    expect(shortDay(dayIndex("2023-09-19"))).toBe("Sep 19");
  });

  it("measures a guess the short way round the year", () => {
    const jan2 = dayIndex("2024-01-02");
    expect(offsetDays(dayIndex("2023-12-30"), jan2)).toBe(-3);
    expect(offsetDays(jan2, dayIndex("2023-12-30"))).toBe(3);
    expect(Math.abs(offsetDays(0, 182))).toBe(182);
  });

  it("steps by a day, a week with Shift, and a month with Page keys", () => {
    expect(keyStep("ArrowRight", false, null)).toBe(0);
    expect(keyStep("ArrowLeft", false, null)).toBe(364);
    expect(keyStep("ArrowRight", false, 364)).toBe(0);
    expect(keyStep("ArrowUp", true, 10)).toBe(17);
    expect(keyStep("PageUp", false, dayIndex("2023-01-31"))).toBe(
      dayIndex("2023-02-28"),
    );
    expect(keyStep("PageDown", false, dayIndex("2023-01-15"))).toBe(
      dayIndex("2023-12-15"),
    );
    expect(keyStep("a", false, 4)).toBeNull();
  });
});

describe("scoring", () => {
  it("bands the verdict at 3, 14, 45 and 90 days", () => {
    expect([0, 3, 4, 14, 15, 45, 46, 90, 91].map(tierFor)).toEqual([
      4, 4, 3, 3, 2, 2, 1, 1, 0,
    ]);
  });

  it("keeps everything for a day off and falls away from there", () => {
    expect(percentFor(0)).toBe(100);
    expect(percentFor(1)).toBe(100);
    expect(percentFor(14)).toBe(72);
    expect(percentFor(182)).toBe(1);
  });

  it("scores the most a round still allows, after the close-ups bought", () => {
    const t = dayIndex("2023-09-19");
    const r = scoreGuess(dayIndex("2023-09-09"), t, 2);
    expect(r).toMatchObject({ days: 10, tier: 3, cap: CAPS[2], pct: 80 });
    expect(r.score).toBe(3040);
    expect(scoreGuess(t, t, 0).score).toBe(5000);
    expect(daysOff(r.days)).toBe("10 days off");
    expect(daysOff(0)).toBe("The very day");
  });
});

describe("saved progress", () => {
  it("takes only the shape the page writes", () => {
    expect(checkSaved({ used: 2, guess: 40, done: true })).toEqual({
      used: 2,
      guess: 40,
      done: true,
    });
    expect(checkSaved({ used: 1, guess: null, done: false })).toEqual({
      used: 1,
      guess: null,
      done: false,
    });
    expect(checkSaved({ used: 4, guess: 40, done: false })).toBeNull();
    expect(checkSaved({ used: 1, guess: 365, done: false })).toBeNull();
    expect(checkSaved({ used: 1, guess: null, done: true })).toBeNull();
  });
});

describe("the share text", () => {
  it("names the list and the date, then the squares, then where to play", () => {
    const r = scoreGuess(dayIndex("2023-09-09"), dayIndex("2023-09-19"), 2);
    const text = shareResult(
      3,
      new Date(2026, 10, 30),
      r,
      "trumanbrown.com/hobbies/earth-day",
    );
    expect(text.split("\n")).toEqual([
      "One day on Earth 3, November 30",
      "\u{1F30D}\u{1F50D}\u{1F50D}\u2B1C",
      "\u{1F7E9} 10 days off \u00b7 2/3 close-ups \u00b7 3,040",
      "trumanbrown.com/hobbies/earth-day",
    ]);
  });
});

describe("the scrub's weekly pictures", () => {
  it("finds the week nearest a day, round the year's end too", () => {
    const frames = ["2023-01-01", "2023-01-08", "2023-12-24", "2023-12-31"];
    expect(frameFor(frames, dayIndex("2023-01-06"))).toBe("2023-01-08");
    expect(frameFor(frames, dayIndex("2023-12-26"))).toBe("2023-12-24");
    expect(frameFor([], 4)).toBeNull();
  });
});

// The built set, checked the way day-list.test.ts checks Narrow nature's.
describe("the built rounds", () => {
  const STOCK_OPENER =
    /^(did you know|fun fact|interestingly|believe it or not)\b/i;
  const BANNED =
    /\b(discover|explore|dive in|embark|unleash|elevate|immerse|journey through|unlock|stunning|breathtaking|vibrant|captivating|seamless|robust|rich|powerful|moreover|furthermore|additionally|in conclusion|ultimately|not just|isn't just|more than just)\b/i;

  it("has at least two weeks of days, in two years or more, as the source lists them", () => {
    expect(data.rounds.length).toBeGreaterThanOrEqual(14);
    expect(
      new Set(data.rounds.map((r) => r.date.slice(0, 4))).size,
    ).toBeGreaterThanOrEqual(2);
    expect(data.rounds.map((r) => r.date)).toEqual(
      source.days.map((d) => d.date),
    );
    expect(data.epoch).toBe(source.epoch);
    expect(
      dailyRound(dayOf(data.epoch), dayOf(data.epoch), data.rounds.length),
    ).toEqual({
      list: 1,
      index: 0,
    });
  });

  it("never repeats a day or lands on February 29", () => {
    const dates = data.rounds.map((r) => r.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect(dates.filter((d) => d.endsWith("-02-29"))).toEqual([]);
  });

  it("covers every season", () => {
    const months = new Set(data.rounds.map((r) => Number(r.date.slice(5, 7))));
    for (const season of [
      [12, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [9, 10, 11],
    ]) {
      expect(season.some((m) => months.has(m))).toBe(true);
    }
  });

  it("opens on both poles, then a continent, then a telling place, each 2:1", () => {
    for (const r of data.rounds) {
      expect(r.clues).toHaveLength(3);
      expect(r.clues[0].view).toBe("poles");
      for (const c of r.clues.slice(1)) {
        const [s, w, n, e] = c.box ?? [0, 0, 0, 0];
        expect(n).toBeGreaterThan(s);
        expect((e - w) / (n - s)).toBeCloseTo(2, 5);
        expect(c.label.length).toBeGreaterThan(2);
      }
    }
  });

  it("has two or three notes a day, each with its source", () => {
    for (const r of data.rounds) {
      expect(r.notes.length).toBeGreaterThanOrEqual(2);
      expect(r.notes.length).toBeLessThanOrEqual(3);
      for (const n of r.notes) {
        expect(n.source.length).toBeGreaterThan(8);
        expect(n.url).toMatch(/^https:\/\//);
      }
    }
  });

  it("writes every note to site-copy's rules", () => {
    const notes = data.rounds.flatMap((r) => r.notes.map((n) => n.text));
    expect(notes.filter((t) => /[\u2014\u2013;]/.test(t))).toEqual([]);
    expect(notes.filter((t) => STOCK_OPENER.test(t) || BANNED.test(t))).toEqual(
      [],
    );
    expect(notes.filter((t) => /!|\.\.\.|\u2026/.test(t))).toEqual([]);
    expect(notes.filter((t) => !/^[A-Z]/.test(t) || !/\.$/.test(t))).toEqual(
      [],
    );
    expect(notes.filter((t) => t.split(/\s+/).length > 30)).toEqual([]);
  });

  it("has every picture it names, from NASA only", () => {
    expect(data.credit).toBe("NASA EOSDIS GIBS / Worldview");
    expect(data.layer).toBe("VIIRS_NOAA20_CorrectedReflectance_TrueColor");
    const P = paths(data.version);
    const files: string[] = [];
    for (const r of data.rounds) {
      for (const z of ["l", "s"] as const) {
        files.push(P.day(r.date, z));
        r.clues.forEach((_, i) => files.push(P.clue(r.date, i + 1, z)));
      }
      expect(data.frames[r.date.slice(0, 4)]?.length).toBeGreaterThan(40);
    }
    for (const year of Object.values(data.frames))
      for (const f of year) files.push(P.frame(f, "l"), P.frame(f, "s"));
    for (const h of data.howto) files.push(P.howto(h));
    expect(
      files.filter((f) => !existsSync(join(process.cwd(), "public", f))),
    ).toEqual([]);
  });

  it("keeps the How to play pictures off the rounds' years", () => {
    const years = new Set(data.rounds.map((r) => r.date.slice(0, 4)));
    expect(data.howto.filter((h) => years.has(h.slice(0, 4)))).toEqual([]);
  });
});
