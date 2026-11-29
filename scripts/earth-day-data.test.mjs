import { describe, expect, it } from "vitest";
import {
  areaText,
  darkSentence,
  declination,
  fiveDay,
  gapShare,
  iceNote,
  msOf,
  mph,
  namedOn,
  nearestEvent,
  noteProblems,
  overpassHour,
  parseEspenak,
  polarDark,
  polarLat,
  polesWhere,
  boxWhere,
  regionNote,
  stereo,
  stormBox,
  stormNote,
  stormPlace,
  stormsOn,
  sunNote,
  yearExtremes,
} from "./earth-day-data.mjs";

// Three rows of Fred Espenak's table, as the page prints them (UTC).
const ESPENAK = `<pre>
 2022      Mar 20  15:33     Jun 21  09:14     Sep 23  01:04     Dec 21  21:48
 2023      Mar 20  21:25     Jun 21  14:58     Sep 23  06:50     Dec 22  03:28
 2024      Mar 20  03:07     Jun 20  20:51     Sep 22  12:44     Dec 21  09:20
</pre>`;
const events = parseEspenak(ESPENAK);
const at = (date, time) => msOf(date) + Date.parse(`1970-01-01T${time}:00Z`);

describe("the sun", () => {
  it("reads Espenak's table into twelve events", () => {
    expect(events).toHaveLength(12);
    expect(events[5]).toEqual({
      event: "June solstice",
      date: "2023-06-21",
      time: "14:58",
    });
  });

  it("puts the sun over the equator at an equinox and the tropics at a solstice", () => {
    for (const e of events) {
      const d = declination(at(e.date, e.time));
      if (e.event.includes("equinox")) expect(Math.abs(d)).toBeLessThan(0.02);
      else expect(Math.abs(Math.abs(d) - 23.44)).toBeLessThan(0.02);
    }
  });

  it("finds the nearest event, before or after", () => {
    expect(nearestEvent("2023-09-19", events)).toMatchObject({
      event: "September equinox",
      days: 4,
    });
    expect(nearestEvent("2024-01-15", events)).toMatchObject({
      event: "December solstice",
      days: -24,
    });
  });

  it("says how far the black reached, in one sentence", () => {
    expect(darkSentence({ north: 57.4, south: 90 })).toBe(
      "Antarctica was lit all round, and black reached down to about 57° N.",
    );
    expect(darkSentence({ north: 84, south: 77.4 })).toBe(
      "Black round the poles reached about 84° N and 77° S.",
    );
    const n = sunNote("2023-09-19", events, { north: 84, south: 74 });
    expect(n.text).toBe(
      "The sun was overhead at 1.5° N at noon UTC, 4 days before the September equinox. Black round the poles reached about 84° N and 74° S.",
    );
    expect(noteProblems(n.text)).toEqual([]);
  });
});

/** A series of `value(day)` for every day of `year`, in million km². */
function series(year, value) {
  const s = new Map();
  for (let k = 0; k < 366; k++) {
    const d = new Date(Date.UTC(year, 0, 1 + k)).toISOString().slice(0, 10);
    if (d.startsWith(String(year))) s.set(d, value(k));
  }
  return s;
}

describe("sea ice", () => {
  it("averages the five days NSIDC averages, and finds a year's turn", () => {
    const s = series(
      2021,
      (k) => 10 + Math.cos(((k - 70) / 365) * 2 * Math.PI) * 5,
    );
    expect(fiveDay(s, "2021-01-03")).toBeNull();
    const ex = yearExtremes(s, 2021);
    expect(ex.max.date).toBe("2021-03-14");
    expect(ex.min.date).toBe("2021-09-13");
  });

  it("prints areas in square miles", () => {
    expect(areaText(4.23e6)).toBe("1.63 million sq mi");
    expect(areaText(1.79e6)).toBe("691,000 sq mi");
    expect(areaText(25_000)).toBe("9,700 sq mi");
  });

  it("names the year's smallest on the day, and a trend otherwise", () => {
    const N = series(
      2021,
      (k) => 10 + Math.cos(((k - 70) / 365) * 2 * Math.PI) * 5,
    );
    const S = series(2021, () => 12);
    expect(iceNote("2021-09-13", { N, S })?.text).toBe(
      "Arctic sea ice was at its smallest of 2021 that day, 1.93 million sq mi on NSIDC's five-day average.",
    );
    expect(iceNote("2021-06-01", { N, S })?.text).toMatch(
      /^Arctic sea ice covered [\d.]+ million sq mi and was shrinking by about [\d,]+ sq mi a day that week\.$/,
    );
  });

  it("puts a sea's ice beside a month before", () => {
    const n = regionNote(
      {
        label: "Hudson Bay",
        region: "Hudson",
        now: 700e3,
        before: 1.17e6,
        change: -0.38,
      },
      "2024-06-20",
    );
    expect(n.text).toBe(
      "Hudson Bay had about 270,000 sq mi of ice, down from 452,000 sq mi a month before.",
    );
    // NSIDC's St. Lawrence region is bigger than the Gulf itself.
    const g = regionNote(
      {
        label: "The Gulf of St. Lawrence",
        region: "St-Lawrence",
        now: 270e3,
        before: 150e3,
        change: 0.4,
      },
      "2019-03-01",
    );
    expect(g.text).toBe(
      "The Gulf of St. Lawrence region had about 104,000 sq mi of ice, up from 58,000 sq mi a month before.",
    );
  });
});

describe("storms", () => {
  const rec = (h, wind, extra = {}) => ({
    sid: "2022266N12294",
    name: "IAN",
    basin: "NA",
    sub: "GM",
    time: msOf("2022-09-28") + h * 3600e3,
    lat: 26.7,
    lon: -82.2,
    wind,
    sshs: wind >= 113 ? 4 : 3,
    nature: "TS",
    land: 0,
    track: "main",
    ...extra,
  });

  it("finds where a storm was when the satellite passed over it", () => {
    expect(overpassHour(-82.2)).toBeCloseTo(18.9, 1);
    const records = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => rec(h, 100 + h));
    const [s] = stormsOn("2022-09-28", records);
    expect(s).toMatchObject({
      name: "Ian",
      wind: 118,
      time: "2022-09-28 18:00",
    });
    expect(mph(130)).toBe(150);
  });

  it("names the close-up from IBTrACS's own basin", () => {
    expect(stormPlace({ basin: "NA", sub: "GM", lon: -85 })).toBe(
      "The Gulf of Mexico",
    );
    expect(stormPlace({ basin: "WP", sub: "MM", lon: 130 })).toBe(
      "The western Pacific",
    );
    expect(stormPlace({ basin: "SP", sub: "EA", lon: 150 })).toBe(
      "Northeast Australia",
    );
    expect(stormPlace({ basin: "SP", sub: "EA", lon: 138 })).toBe(
      "Northern Australia",
    );
    expect(stormBox({ lat: 15.4, lon: 175 })).toBeNull();
    expect(stormBox({ lat: 15.4, lon: 130.6 })).toEqual([5, 111, 25, 151]);
    // A small storm gets a closer look: Oscar's outer isobar was 60 nmi.
    expect(stormBox({ lat: 21.6, lon: -74.2, roci: 60 })).toEqual([
      18, -82, 26, -66,
    ]);
  });

  it("writes the storm note in mph, with the others that day", () => {
    const s = {
      ...rec(18, 130),
      name: "Ian",
      time: "2022-09-28 19:05",
      sshs: 4,
    };
    const others = [
      s,
      { sid: "x", name: "Orlene", basin: "EP", peak: 45, tropical: true },
    ];
    const n = stormNote(s, "The Gulf of Mexico", others);
    expect(n.text).toBe(
      "The Gulf of Mexico close-up is centered on Hurricane Ian, a category 4 with 150 mph winds. Tropical Storm Orlene was also out, with winds up to 50 mph.",
    );
    expect(noteProblems(n.text)).toEqual([]);
    expect(n.source).toMatch(
      /34 knots or more .* at any time that UTC day, provisional tracks included/,
    );
  });

  it("counts every storm named and at 34 knots at any time that UTC day", () => {
    const day = msOf("2024-11-14");
    const r = (sid, name, h, nature, wind, wmo, track = "main") => ({
      sid,
      name,
      basin: "SI",
      time: day + h * 3600e3,
      nature,
      wind,
      wmo,
      track,
    });
    const records = [
      // Tropical at its peak, extratropical by the satellite's pass.
      r("a", "FRANKLIN", 0, "TS", 75, 70),
      r("a", "FRANKLIN", 18, "ET", 65, 60),
      // A provisional track with only the WMO agency's wind.
      r("b", "BHEKI", 6, "TS", null, 40, "US-PROVISIONAL"),
      // Subtropical only.
      r("c", "DEBBY", 12, "SS", 35, 35),
      // Never 34 knots that day.
      r("d", "WEAK", 12, "TS", 30, 30),
      // 34 knots, but the day before.
      r("e", "GONE", -3, "TS", 40, 40),
    ];
    const named = namedOn("2024-11-14", records);
    expect(named.map((s) => [s.name, s.peak, s.tropical])).toEqual([
      ["Franklin", 75, true],
      ["Bheki", 40, true],
      ["Debby", 35, false],
    ]);
    const main = {
      ...records[0],
      sid: "z",
      name: "Usagi",
      basin: "WP",
      wind: 100,
      time: "2024-11-14 06:00",
    };
    expect(stormNote(main, "The western Pacific", named).text).toBe(
      "The western Pacific close-up is centered on Typhoon Usagi, with 115 mph winds. Three other named storms were active that day.",
    );
    expect(stormNote(main, "The western Pacific", [named[2]]).text).toBe(
      "The western Pacific close-up is centered on Typhoon Usagi, with 115 mph winds. Subtropical Storm Debby was also out, with winds up to 40 mph.",
    );
  });
});

describe("missing swaths", () => {
  const W = 360;
  const H = 180;
  /** A grey Earth, black above 70° N (night), and black in `holes`. */
  function picture(holes) {
    const d = Buffer.alloc(W * H * 3, 90);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const lat = 90 - (y + 0.5);
        const hole = holes.some(
          ([x0, y0, w, h]) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h,
        );
        if (lat > 70 || hole) d.fill(0, (y * W + x) * 3, (y * W + x) * 3 + 3);
      }
    return d;
  }
  const where = boxWhere([-90, -180, 90, 180], W, H);

  it("measures the dark round each pole", () => {
    const dark = polarDark(picture([]), W, H);
    expect(dark.north).toBeCloseTo(70.5, 0);
    expect(dark.south).toBe(90);
  });

  it("counts black where it can't be night, and ignores specks", () => {
    const night = picture([]);
    const dark = polarDark(night, W, H);
    expect(gapShare(night, W, H, where, dark).share).toBe(0);
    const swath = picture([[100, 60, 20, 30]]);
    expect(gapShare(swath, W, H, where, dark).share).toBeCloseTo(
      600 / (W * H),
      6,
    );
    const speck = picture([[100, 60, 5, 5]]);
    expect(gapShare(speck, W, H, where, dark).share).toBe(0);
  });

  it("places polar pixels by latitude and draws a cap as a disc", () => {
    expect(polarLat(0, 70)).toBe(90);
    expect(polarLat(4194304, 70)).toBeCloseTo(52.6, 1);
    const p = polesWhere(64, 4194304);
    expect(p(32, 32)[0]).toBeGreaterThan(85);
    expect(p(96, 32)[0]).toBeLessThan(-85);
    // A cap that's white south of 80° N and black beyond draws a black disc.
    const cw = 360;
    const ch = 55;
    const cap = Buffer.alloc(cw * ch * 3, 200);
    for (let y = 0; y < 10; y++) cap.fill(0, y * cw * 3, (y + 1) * cw * 3);
    const disc = stereo(cap, cw, ch, [35, -180, 90, 180], 64, 4194304, false);
    expect(disc[(32 * 64 + 32) * 3]).toBe(0);
    expect(disc[(2 * 64 + 2) * 3]).toBe(200);
  });
});

describe("the copy check", () => {
  it("turns away metric units, dashes and run-ons", () => {
    expect(noteProblems("Arctic sea ice covered 4.23 million km².")).toContain(
      "metric unit",
    );
    expect(noteProblems("Its pressure fell to 942 mb.")).toContain(
      "metric unit",
    );
    expect(noteProblems("Winds reached 120 knots.")).toContain("metric unit");
    expect(noteProblems("A swirl 400 km wide.")).toContain("metric unit");
    expect(noteProblems("Ice, then more ice; then sea.")).toContain(
      "dash or semicolon",
    );
    expect(noteProblems("Hudson Bay had 270,000 sq mi of ice.")).toEqual([]);
  });
});
