import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inSpan, nameFor, readCells, seenAt, type Coast } from "./spot";
import { curve, sunTimes, turnovers } from "./tides";

const coast = JSON.parse(
  readFileSync("public/tide-coast/v1/coast.json", "utf8"),
) as Coast;
const cells = readCells(
  new Uint8Array(readFileSync("public/tide-coast/v1/counts.bin")),
);

/** NOAA's published highs and lows (Greenwich time, feet above mean lower low water). */
const NOAA: [string, string, [string, number, string][]][] = [
  [
    "9447130",
    "Seattle, three years on",
    [
      ["2030-01-10 04:49", 8.32, "H"],
      ["2030-01-10 10:30", 3.44, "L"],
      ["2030-01-10 17:15", 11.98, "H"],
      ["2030-01-11 00:12", 3.1, "L"],
      ["2030-01-11 06:09", 7.95, "H"],
      ["2030-01-11 11:17", 5.08, "L"],
      ["2030-01-11 17:52", 11.53, "H"],
      ["2030-01-12 01:05", 2.45, "L"],
      ["2030-01-12 07:53", 8.03, "H"],
      ["2030-01-12 12:16", 6.57, "L"],
      ["2030-01-12 18:32", 11.06, "H"],
    ],
  ],
  [
    "9442396",
    "La Push, three years on",
    [
      ["2030-01-10 06:03", 1.81, "L"],
      ["2030-01-10 12:42", 8.7, "H"],
      ["2030-01-10 19:10", 2.76, "L"],
      ["2030-01-11 00:55", 6.58, "H"],
      ["2030-01-11 06:43", 2.71, "L"],
      ["2030-01-11 13:25", 8.49, "H"],
      ["2030-01-11 20:15", 2.65, "L"],
      ["2030-01-12 02:09", 5.99, "H"],
      ["2030-01-12 07:29", 3.52, "L"],
      ["2030-01-12 14:12", 8.33, "H"],
      ["2030-01-12 21:24", 2.38, "L"],
    ],
  ],
  [
    "9443826",
    "Crescent Bay, borrowed from Port Townsend",
    [
      ["2027-06-15 00:04", 4.62, "L"],
      ["2027-06-15 05:15", 6.79, "H"],
      ["2027-06-15 13:29", -0.83, "L"],
      ["2027-06-15 21:07", 6.14, "H"],
      ["2027-06-16 01:15", 5.25, "L"],
      ["2027-06-16 05:44", 6.62, "H"],
      ["2027-06-16 14:03", -1.28, "L"],
      ["2027-06-16 21:54", 6.7, "H"],
      ["2027-06-17 02:20", 5.59, "L"],
      ["2027-06-17 06:15", 6.44, "H"],
      ["2027-06-17 14:37", -1.53, "L"],
      ["2027-06-17 22:36", 7.03, "H"],
    ],
  ],
  [
    "9445017",
    "Port Ludlow, borrowed from Seattle",
    [
      ["2027-06-15 03:16", 6.32, "L"],
      ["2027-06-15 08:43", 9.75, "H"],
      ["2027-06-15 16:05", -1.04, "L"],
      ["2027-06-15 23:51", 8.96, "H"],
      ["2027-06-16 04:31", 6.98, "L"],
      ["2027-06-16 09:22", 9.43, "H"],
      ["2027-06-16 16:43", -1.62, "L"],
      ["2027-06-17 00:42", 9.62, "H"],
      ["2027-06-17 05:35", 7.29, "L"],
      ["2027-06-17 10:01", 9.12, "H"],
      ["2027-06-17 17:20", -1.93, "L"],
    ],
  ],
];

describe("the tide", () => {
  it.each(NOAA)("matches NOAA at %s (%s)", (id, _, table) => {
    const s = coast.stations.find((x) => x.id === id)!;
    const ms = table.map(([t]) => Date.parse(`${t.replace(" ", "T")}Z`));
    const mine = turnovers(
      coast.refs,
      s,
      ms[0] - 3600000,
      ms[ms.length - 1] + 3600000,
    );
    expect(mine.length).toBe(table.length);
    table.forEach(([, ft, kind], i) => {
      expect(mine[i].high).toBe(kind === "H");
      expect(Math.abs(mine[i].ft - ft)).toBeLessThan(0.12);
      expect(Math.abs(mine[i].at - ms[i])).toBeLessThan(6 * 60000);
    });
  });

  it("draws a borrowed station's curve through its own highs and lows", () => {
    const s = coast.stations.find((x) => x.id === "9443826")!;
    const t0 = Date.UTC(2027, 5, 15);
    const turns = turnovers(coast.refs, s, t0, t0 + 86400000);
    const v = curve(coast.refs, s, t0, t0 + 86400000, 1441);
    for (const t of turns)
      expect(v[Math.round((t.at - t0) / 60000)]).toBeCloseTo(t.ft, 1);
  });

  it("knows a summer day from a winter one at Neah Bay", () => {
    const hours = (ms: number) => {
      const s = sunTimes(ms, 48.37, -124.6);
      return (s.set - s.rise) / 3600000;
    };
    // The Naval Observatory's lengths of day at 48.4 north.
    expect(hours(Date.UTC(2027, 5, 21, 20))).toBeCloseTo(16.1, 0);
    expect(hours(Date.UTC(2027, 11, 21, 20))).toBeCloseTo(8.3, 0);
  });
});

describe("a spot on the coast", () => {
  it("counts a span of months over the new year", () => {
    expect([11, 12, 1, 2].every((m) => inSpan(m, 11, 2))).toBe(true);
    expect(inSpan(6, 11, 2)).toBe(false);
  });

  it("finds ochre stars at Tongue Point in summer and names the place", () => {
    const got = seenAt(coast, cells, 48.1663, -123.7015, 5, 8);
    expect(got.within).toBe(1);
    expect(
      got.list.some(({ a }) => coast.animals[a].s === "Pisaster ochraceus"),
    ).toBe(true);
    expect(nameFor(coast, 48.1663, -123.7015).name).toBe("Tongue Point");
    const all = seenAt(coast, cells, 48.1663, -123.7015, 1, 12);
    expect(all.records).toBeGreaterThan(got.records);
  });

  it("never lists an animal iNaturalist hides", () => {
    expect(coast.animals.some((a) => /Haliotis/.test(a.s))).toBe(false);
  });

  it("gives every stretch of shore a tide station", () => {
    for (const c of cells.values())
      expect(coast.stations[c.station]).toBeDefined();
  });
});
