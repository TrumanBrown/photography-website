import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { siteConfig } from "../../../site.config";
import {
  CAPS,
  MORE_BLOB,
  MORE_VERSION,
  checkSaved,
  dailyBase,
  dayIndex,
  daysOff,
  frameFor,
  keyStep,
  moreLine,
  offsetDays,
  paths,
  percentFor,
  readMoreSaved,
  scoreGuess,
  shareResult,
  shortDay,
  tierFor,
  type EarthData,
  type EarthMore,
} from "./earth-day-rules";
import {
  dailyRound,
  dayOf,
  dayOrder,
  pickMore,
  startMore,
} from "./puzzle-daily";
import built from "./earth-day.json";
import builtMore from "./earth-day-more.json";

const data = built as EarthData;
const pool = builtMore as unknown as EarthMore;
const source = JSON.parse(
  readFileSync(join(process.cwd(), "scripts/earth-day-days.json"), "utf8"),
) as { epoch: string; days: { date: string }[] };
const moreSource = JSON.parse(
  readFileSync(join(process.cwd(), "scripts/earth-day-more.json"), "utf8"),
) as { days: string[] };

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

describe("More days", () => {
  it("loads its pictures from the site's Blob container, version and all", () => {
    expect(MORE_BLOB).toBe(
      `https://${siteConfig.blobHost}/hobby-media/earth-day/${MORE_VERSION}`,
    );
    expect(pool.version).toBe(MORE_VERSION);
  });

  it("remembers the round on the board and carries a half-played one over", () => {
    const day = 20_500;
    const saved = {
      day,
      played: [4, 9],
      scores: { 4: 3200 },
      seen: { 4: day, 9: day },
      current: { i: 9, used: 1, guess: 40, done: false },
    };
    const today = readMoreSaved(saved, day, 50);
    expect(today.current).toEqual({ i: 9, used: 1, guess: 40, done: false });
    expect(today.played).toEqual([4, 9]);
    expect(moreLine(today)).toBe("2 of 10 played today \u00b7 3,200 points");
    const tomorrow = readMoreSaved(saved, day + 1, 50);
    expect(tomorrow.played).toEqual([9]);
    expect(tomorrow.scores).toEqual({});
    expect(tomorrow.seen).toEqual(saved.seen);
    const done = readMoreSaved(
      { ...saved, current: { ...saved.current, done: true } },
      day + 1,
      50,
    );
    expect(done.current).toBeNull();
    expect(
      readMoreSaved(
        { ...saved, current: { i: 99, used: 0, guess: null, done: false } },
        day,
        50,
      ).current,
    ).toBeNull();
  });

  it("says when the day's ten are used up", () => {
    const m = readMoreSaved(
      {
        day: 1,
        played: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        scores: { 0: 31_000, 1: 200 },
        seen: {},
      },
      1,
      20,
    );
    expect(moreLine(m)).toBe(
      "That's all ten for today, 31,200 points. Ten more turn up tomorrow",
    );
  });

  it("deals ten a day from the pool before any repeat", () => {
    let m = readMoreSaved(null, 100, pool.rounds.length);
    const met = new Set<number>();
    for (
      let day = 100;
      day < 100 + Math.floor(pool.rounds.length / 10);
      day++
    ) {
      m = { ...readMoreSaved(m, day, pool.rounds.length), current: null };
      for (let k = 0; k < 10; k++) {
        const i = pickMore(dayOrder(pool.rounds.length, day), m);
        expect(i).not.toBeNull();
        expect(met.has(i as number)).toBe(false);
        met.add(i as number);
        m = { ...startMore(m, i as number), current: null };
        m.played = [...m.played, i as number];
      }
      expect(pickMore(dayOrder(pool.rounds.length, day), m)).toBeNull();
    }
  });
});

// The built sets, checked the way day-list.test.ts checks Narrow nature's.
describe("the built rounds", () => {
  const STOCK_OPENER =
    /^(did you know|fun fact|interestingly|believe it or not)\b/i;
  const BANNED =
    /\b(discover|explore|dive in|embark|unleash|elevate|immerse|journey through|unlock|stunning|breathtaking|vibrant|captivating|seamless|robust|rich|powerful|moreover|furthermore|additionally|in conclusion|ultimately|not just|isn't just|more than just)\b/i;
  /** Units a visitor must never read: the page is US units only. */
  const METRIC =
    /\b(km|kilomet\w*|met(?:er|re)s?|cm|mm|kg|mb|hPa|knots?|kt)\b|°C|\d\s*m\b/i;
  const sets = [
    ["daily", data.rounds],
    ["More", pool.rounds],
  ] as const;

  it("plays 120 days or more before a repeat, as the source lists them", () => {
    expect(data.rounds.length).toBeGreaterThanOrEqual(120);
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

  it("keeps the first fifteen days where they launched", () => {
    expect(data.rounds.slice(0, 15).map((r) => r.date)).toEqual([
      "2023-09-19",
      "2024-01-15",
      "2024-07-01",
      "2023-03-22",
      "2024-10-09",
      "2023-05-14",
      "2024-12-21",
      "2023-06-07",
      "2024-03-14",
      "2024-11-19",
      "2023-02-21",
      "2024-08-15",
      "2024-04-24",
      "2023-11-02",
      "2024-06-20",
    ]);
  });

  it("holds 400 More days or more, none of them a daily day", () => {
    expect(pool.rounds.length).toBeGreaterThanOrEqual(400);
    expect(pool.rounds.map((r) => r.date)).toEqual(moreSource.days);
    const daily = new Set(data.rounds.map((r) => r.date));
    expect(pool.rounds.filter((r) => daily.has(r.date))).toEqual([]);
  });

  it("never repeats a day or lands on February 29", () => {
    for (const [, rounds] of sets) {
      const dates = rounds.map((r) => r.date);
      expect(new Set(dates).size).toBe(dates.length);
      expect(dates.filter((d) => d.endsWith("-02-29"))).toEqual([]);
    }
  });

  it("covers every month, in both sets", () => {
    for (const [, rounds] of sets) {
      const months = new Set(rounds.map((r) => Number(r.date.slice(5, 7))));
      expect(months.size).toBe(12);
    }
  });

  it("opens on both poles, then a continent, then a telling place, each 2:1", () => {
    for (const [, rounds] of sets) {
      for (const r of rounds) {
        expect(r.clues).toHaveLength(3);
        expect(r.clues[0].view).toBe("poles");
        for (const c of r.clues.slice(1)) {
          const [s, w, n, e] = c.box ?? [0, 0, 0, 0];
          expect(n).toBeGreaterThan(s);
          expect((e - w) / (n - s)).toBeCloseTo(2, 5);
          expect(c.label.length).toBeGreaterThan(2);
        }
      }
    }
  });

  it("has two or three notes a day, each with its source", () => {
    for (const [, rounds] of sets) {
      for (const r of rounds) {
        expect(r.notes.length).toBeGreaterThanOrEqual(2);
        expect(r.notes.length).toBeLessThanOrEqual(3);
        for (const n of r.notes) {
          expect(n.source.length).toBeGreaterThan(8);
          expect(n.url).toMatch(/^https:\/\//);
        }
      }
    }
  });

  it("writes every note to site-copy's rules, in US units", () => {
    for (const [, rounds] of sets) {
      const notes = rounds.flatMap((r) => r.notes.map((n) => n.text));
      const labels = rounds.flatMap((r) => r.clues.map((c) => c.label));
      expect(notes.filter((t) => /[\u2014\u2013;]/.test(t))).toEqual([]);
      expect(
        notes.filter((t) => STOCK_OPENER.test(t) || BANNED.test(t)),
      ).toEqual([]);
      expect(notes.filter((t) => /!|\.\.\.|\u2026/.test(t))).toEqual([]);
      expect(notes.filter((t) => !/^[A-Z]/.test(t) || !/\.$/.test(t))).toEqual(
        [],
      );
      expect(notes.filter((t) => t.split(/\s+/).length > 30)).toEqual([]);
      expect([...notes, ...labels].filter((t) => METRIC.test(t))).toEqual([]);
    }
  });

  it("shows no metric unit anywhere on the page", () => {
    const astro = readFileSync(
      join(process.cwd(), "src/components/hobbies/EarthDay.astro"),
      "utf8",
    );
    const markup = astro.split("<style")[0].split("---").slice(2).join("---");
    const text = markup
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<[^>]*>/g, " ");
    expect(text.match(METRIC)).toBeNull();
    // Every string literal the page script can put on screen.
    for (const file of ["earth-day.ts", "earth-day-rules.ts"]) {
      const ts = readFileSync(
        join(process.cwd(), "src/lib/hobbies", file),
        "utf8",
      )
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      const strings = ts.match(/"[^"\n]*"|`[^`]*`/g) ?? [];
      expect(strings.filter((t) => METRIC.test(t))).toEqual([]);
    }
  });

  it("names no picture by its date: every file is an opaque id", () => {
    const ids: string[] = [];
    for (const set of [data, pool]) {
      for (const r of set.rounds) ids.push(...r.pics);
      for (const year of Object.values(set.frames))
        for (const f of year) ids.push(f.l, f.s);
    }
    for (const h of data.howto) ids.push(h.id);
    expect(ids.filter((id) => !/^[0-9a-f]{12}$/.test(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of [...data.rounds, ...pool.rounds])
      expect(r.pics).toHaveLength(4);
    const P = paths(MORE_BLOB);
    expect(P.pic(pool.rounds[0], 0)).toMatch(
      /^https:\/\/[^/]+\/hobby-media\/earth-day\/v2\/day\/[0-9a-f]{12}\.avif$/,
    );
  });

  it("has every daily picture it names, from NASA only", () => {
    expect(data.credit).toBe("NASA EOSDIS GIBS / Worldview");
    expect(data.layer).toBe("VIIRS_NOAA20_CorrectedReflectance_TrueColor");
    const P = paths(dailyBase(data.version));
    const files: string[] = [];
    for (const r of data.rounds) {
      for (let n = 0; n < 4; n++) files.push(P.pic(r, n));
      expect(data.frames[r.date.slice(0, 4)]?.length).toBeGreaterThan(40);
    }
    for (const year of Object.values(data.frames))
      for (const f of year) files.push(P.frame(f, "l"), P.frame(f, "s"));
    for (const h of data.howto) files.push(P.howto(h));
    expect(
      files.filter((f) => !existsSync(join(process.cwd(), "public", f))),
    ).toEqual([]);
  });

  // The More pictures live outside the repo until they're uploaded; this
  // checks the builder's folder wherever it has been built.
  const out = join(homedir(), ".cache/puzzles/earth-day/out", MORE_VERSION);
  it.skipIf(!existsSync(out))("has every More picture it names", () => {
    const P = paths(out);
    const files: string[] = [];
    for (const r of pool.rounds) {
      for (let n = 0; n < 4; n++) files.push(P.pic(r, n));
      expect(pool.frames[r.date.slice(0, 4)]?.length).toBeGreaterThan(40);
    }
    for (const year of Object.values(pool.frames))
      for (const f of year) files.push(P.frame(f, "l"), P.frame(f, "s"));
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
  });

  it("keeps the How to play pictures off every round's year", () => {
    const years = new Set(
      [...data.rounds, ...pool.rounds].map((r) => r.date.slice(0, 4)),
    );
    expect(data.howto.filter((h) => years.has(h.date.slice(0, 4)))).toEqual([]);
  });
});
