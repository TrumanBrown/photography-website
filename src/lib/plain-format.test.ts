import { describe, expect, it } from "vitest";
import { commas, fullDateUtc, monthDay, weekdayDate } from "./plain-format";

describe("commas", () => {
  it("writes a number the way toLocaleString does", () => {
    for (const n of [
      0,
      7,
      999,
      1000,
      14410,
      999999,
      1234567,
      -180,
      -14410,
      0.5,
      1234.5678,
      2.0004,
      -0.0001,
      1e9,
      0.1 + 0.2,
    ])
      expect(commas(n), String(n)).toBe(
        n.toLocaleString("en-US").replace(/^-0$/, "0"),
      );
  });
});

describe("dates", () => {
  const days = Array.from(
    { length: 400 },
    (_, i) => new Date(Date.UTC(2026, 0, 1 + i, 12)),
  );
  const like = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", ...o });

  it("match the browser's own US English for a year and more", () => {
    const [short, long, full] = [
      like({}),
      like({ weekday: "long" }),
      like({ weekday: "long", year: "numeric", timeZone: "UTC" }),
    ];
    for (const at of days) {
      expect(monthDay(at)).toBe(short.format(at));
      expect(weekdayDate(at)).toBe(long.format(at));
      expect(fullDateUtc(at)).toBe(full.format(at));
    }
  });
});
