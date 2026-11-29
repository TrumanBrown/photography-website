import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  BANDS_MI,
  CAPS,
  accuracy,
  clueKm,
  cluesFor,
  errorKm,
  errorMiles,
  inLake,
  km,
  pointAt,
  readCurrent,
  readSaved,
  scoreGuess,
  shareLines,
  theSea,
  tierOf,
  todays,
  unpackInts,
  unpackSet,
  waterAt,
  type Data,
  type MoreData,
  type Round,
} from "./downstream-core";
import { dayOf } from "./puzzle-daily";
import { milesToKm } from "../units";
import builtDaily from "./downstream.json";
import builtMore from "./downstream-more.json";

const data: Data = unpackSet(builtDaily as unknown as Data);
const more: MoreData = unpackSet(builtMore as unknown as MoreData);
const rounds = data.rounds;
const pool = more.rounds;
const everyRound = [...rounds, ...pool];
const lakes = [...data.lakes, ...more.lakes];
const at = (r: Round, i: number) => ({
  lon: r.path[i * 3],
  lat: r.path[i * 3 + 1],
  km: r.path[i * 3 + 2],
});

/** The first 16 rounds went live on 2026-11-28 and keep their days. */
const LAUNCH = [
  "hyak",
  "chicago",
  "hayden",
  "sunrise",
  "tioga",
  "triple-divide",
  "grant-park",
  "hurricane-hill",
  "echo-summit-east",
  "lakes-of-the-clouds",
  "two-ocean-pass",
  "issaquah",
  "palm-springs",
  "boone",
  "box-canyon",
  "echo-summit-west",
];

describe("the built rounds", () => {
  it("hold 120 days of today's drops and 400 More drops", () => {
    expect(rounds.length).toBeGreaterThanOrEqual(120);
    expect(pool.length).toBeGreaterThanOrEqual(400);
    expect(data.epoch).toBe("2026-11-28");
    expect(rounds.slice(0, LAUNCH.length).map((r) => r.id)).toEqual(LAUNCH);
  });

  it("never share a spot between today's drops and More drops", () => {
    expect(new Set(everyRound.map((r) => r.id)).size).toBe(everyRound.length);
    expect(new Set(everyRound.map((r) => r.drop.join())).size).toBe(
      everyRound.length,
    );
  });

  it("are complete: a place, a height, a mouth, waters and clues", () => {
    for (const r of everyRound) {
      expect(r.place, r.id).toBeTruthy();
      expect(r.region, r.id).toBeTruthy();
      // To the nearest 10 ft, or to the foot under 50 ft.
      if (Math.abs(r.heightFt) >= 50)
        expect(Math.abs(r.heightFt % 10), r.id).toBe(0);
      expect(Number.isInteger(r.heightFt), r.id).toBe(true);
      expect(r.heightFt, r.id).toBeGreaterThan(-300);
      expect(["sea", "sink"]).toContain(r.end.kind);
      expect(r.end.sea, r.id).toBeTruthy();
      expect(r.end.at, r.id).toBeTruthy();
      expect(r.waters.length, r.id).toBeGreaterThan(0);
      expect(r.firstStream.name, r.id).toBeTruthy();
      expect(r.clueMi[0], r.id).toBeLessThan(r.clueMi[1]);
      expect(r.clueMi[1], r.id).toBeLessThanOrEqual(100);
      expect(milesToKm(r.clueMi[1]), r.id).toBeLessThan(r.totalKm);
      expect(
        Number.isInteger(r.clueMi[0]) && Number.isInteger(r.clueMi[1]),
      ).toBe(true);
      if (r.fact)
        expect(r.factUrl, r.id).toMatch(
          /^https:\/\/(en\.wikipedia\.org|www\.nps\.gov)\//,
        );
    }
  });

  // Every vertex of 590 rounds: slow on a busy machine.
  it(
    "run from the drop to the mouth without a jump, with km growing",
    { timeout: 60_000 },
    () => {
      for (const r of everyRound) {
        const n = r.path.length / 3;
        expect(r.path.length % 3, r.id).toBe(0);
        expect(at(r, 0).lon).toBeCloseTo(r.drop[0], 3);
        expect(at(r, 0).lat).toBeCloseTo(r.drop[1], 3);
        expect(at(r, n - 1).lon).toBeCloseTo(r.end.lon, 3);
        expect(at(r, n - 1).lat).toBeCloseTo(r.end.lat, 3);
        expect(Math.abs(at(r, n - 1).km - r.totalKm), r.id).toBeLessThan(1);
        for (let i = 1; i < n; i++) {
          const a = at(r, i - 1);
          const b = at(r, i);
          expect(b.km, `${r.id} vertex ${i}`).toBeGreaterThanOrEqual(a.km);
          // A straight step between vertices is never longer than the river
          // between them, give or take the rounding.
          expect(km(a, b), `${r.id} vertex ${i}`).toBeLessThanOrEqual(
            b.km - a.km + 0.2,
          );
        }
      }
    },
  );

  it("name every water after the first, in the order the drop reaches them", () => {
    for (const r of everyRound) {
      const names = r.waters.map((w) => w.name);
      // A river comes back only below a lake on it (the American River
      // below Lake Natoma).
      names.forEach((nm, i) => {
        if (names.indexOf(nm) === i) return;
        expect(names[i - 1], `${r.id} ${nm}`).toMatch(
          /^Lake\b|\b(Lake|Reservoir|Pond)$/,
        );
        expect(names[i - 1], `${r.id} ${nm}`).not.toBe(nm);
      });
      for (let i = 1; i < r.waters.length; i++)
        expect(r.waters[i].km, r.id).toBeGreaterThanOrEqual(r.waters[i - 1].km);
      const first = r.runs.findIndex(([, nm]) => nm);
      expect(
        r.runs.slice(first).every(([, nm]) => nm),
        r.id,
      ).toBe(true);
      expect(names, r.id).toContain(r.firstStream.name);
      if (r.lastClue.kind === "river")
        expect(names, r.id).toContain(r.lastClue.name);
      // The tape names the same water the card does where each one starts.
      for (const w of r.waters.slice(1))
        expect(waterAt(r, w.km + 0.05), `${r.id} ${w.name}`).toBe(w.name);
    }
  });

  it("vary their mouths and include basins that never reach the sea", () => {
    for (const set of [rounds, pool]) {
      const seas = new Set(set.map((r) => r.end.sea));
      expect(seas.size).toBeGreaterThanOrEqual(10);
      const sinks = set.filter((r) => r.end.kind === "sink");
      expect(sinks.length).toBeGreaterThanOrEqual(5);
    }
    // Never two days in a row ending in the same water.
    for (let i = 1; i < rounds.length; i++)
      expect(rounds[i].end.sea, rounds[i].id).not.toBe(rounds[i - 1].end.sea);
    // Nor the last day and day 1, which follows it when the list wraps.
    expect(rounds.at(-1)!.end.sea).not.toBe(rounds[0].end.sea);
    // A sink's lake outline, where Natural Earth has one, scores a pin in it.
    for (const r of everyRound.filter((x) => x.end.kind === "sink")) {
      if (r.end.lake == null) continue;
      expect(lakes[r.end.lake]?.n, r.id).toBe(r.end.sea);
      expect(
        errorKm(r, lakes, { lon: r.end.lon, lat: r.end.lat }),
        r.id,
      ).toBeLessThan(3);
    }
  });

  it("say the Gulf of Mexico the way Wikipedia and international maps do", () => {
    for (const r of everyRound) {
      expect(r.end.sea).not.toMatch(/Gulf of America/);
      expect(r.end.at).not.toMatch(/Gulf of America/);
    }
  });

  // site-copy.instructions.md, "Species facts and data blurbs" and "Do not write".
  it("keep each fact to one checked sentence of 12 to 25 words", () => {
    const banned =
      /\b(discover|explore|dive in|embark|unleash|elevate|immerse|journey through|unlock|stunning|breathtaking|vibrant|captivating|seamless|robust|rich|powerful|moreover|furthermore|additionally|in conclusion|ultimately|not just|isn't just|more than just)\b/i;
    const facts = everyRound.filter((r) => r.fact);
    // Facts are written by hand and checked; only the first rounds have them.
    expect(facts.map((r) => r.id).sort()).toEqual([...LAUNCH].sort());
    for (const r of facts) {
      const f = r.fact!;
      const words = f.split(/\s+/).filter(Boolean).length;
      expect(words, r.id).toBeGreaterThanOrEqual(12);
      expect(words, r.id).toBeLessThanOrEqual(25);
      expect(f, r.id).toMatch(/^[A-Z].*\.$/);
      expect(f.slice(0, -1), r.id).not.toMatch(/[.!?]\s/);
      expect(f, r.id).not.toMatch(/[\u2014\u2013;!]|\s-\s/);
      expect(f, r.id).not.toMatch(
        /^(did you know|fun fact|interestingly|believe it or not)\b/i,
      );
      expect(f, r.id).not.toMatch(banned);
    }
  });

  it("keep each note on why an answer stands short and plain", () => {
    const notes = everyRound.filter((r) => r.note);
    expect(notes.map((r) => r.id)).toContain("chicago");
    expect(notes.map((r) => r.id)).toContain("tioga");
    // A closed basin that's dry most years says so (DIVERTED in the builder),
    // and so does a river that reaches its basin only in rare floods.
    for (const r of everyRound)
      if (
        /^(Sevier Lake|Humboldt Sink|Carson Sink|Badwater Basin)$/.test(
          r.end.sea,
        ) ||
        (r.end.sea === "Salton Sea" &&
          r.waters.some((w) => w.name === "Whitewater River"))
      )
        expect(r.note, r.id).toBeTruthy();
    // A reservoir a note names is on the card (Schoharie Reservoir).
    for (const r of notes)
      for (const m of r.note!.matchAll(/\b([A-Z]\w+ Reservoir)\b/g))
        expect(
          r.waters.map((w) => w.name),
          r.id,
        ).toContain(m[1]);
    for (const r of notes) {
      expect(r.note!.split(/\s+/).length, r.id).toBeLessThanOrEqual(35);
      expect(r.note, r.id).not.toMatch(/[\u2014\u2013;!]|\s-\s/);
    }
  });

  it("put nothing a player reads in metric units", () => {
    const metric =
      /\d\s?(km|m|cm|mm|kg)\b|°C|\b(metres?|meters?|kilomet(re|er)s?)\b/i;
    for (const r of everyRound)
      for (const text of [
        r.place,
        r.region,
        r.end.sea,
        r.end.at,
        r.fact ?? "",
        r.note ?? "",
        ...r.waters.map((w) => w.name),
      ])
        expect(text, r.id).not.toMatch(metric);
  });

  it("draw lakes as closed rings", () => {
    for (const l of lakes) {
      expect(l.b[0]).toBeLessThanOrEqual(l.b[2]);
      expect(l.b[1]).toBeLessThanOrEqual(l.b[3]);
      for (const ring of l.r) {
        expect(ring.length % 2).toBe(0);
        expect(ring.length).toBeGreaterThanOrEqual(8);
      }
    }
  });
});

describe("what the page says", () => {
  // Every number a visitor reads is in feet and miles (MORE.md, US units).
  const metric =
    /\d\s?(km|m|cm|mm|kg)\b|°C|\b(metres?|meters?|kilomet(re|er)s?)\b|\$\{[^}]*\}\s?(km|m)\b/i;

  it("has no metric units in the component's copy", () => {
    const astro = readFileSync(
      new URL("../../components/hobbies/Downstream.astro", import.meta.url),
      "utf8",
    );
    const markup = astro
      .slice(astro.indexOf("---", 3) + 3, astro.indexOf("<script>"))
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<[^>]+>/g, " ");
    expect(markup).not.toMatch(metric);
  });

  it("has no metric units in the strings the engine writes", () => {
    const ts = readFileSync(new URL("./downstream.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    const strings = ts.match(/(["'`])(?:\\.|(?!\1)[^\\])*\1/g) ?? [];
    for (const s of strings) expect(s).not.toMatch(metric);
  });
});

describe("the day's round", () => {
  it("plays round 1 on the launch day and the next round each day after", () => {
    const e = dayOf(data.epoch);
    expect(todays(data, e)).toEqual({ list: 1, index: 0 });
    expect(todays(data, e + 3)).toEqual({ list: 4, index: 3 });
    expect(todays(data, e + rounds.length).index).toBe(0);
  });
});

describe("the route", () => {
  const r = rounds.find((x) => x.id === "chicago")!;

  it("finds the point a given distance down, between its vertices", () => {
    expect(pointAt(r, 0)).toMatchObject({ lon: r.drop[0], lat: r.drop[1] });
    const end = pointAt(r, r.totalKm + 50);
    expect(end.lon).toBeCloseTo(r.end.lon, 4);
    const mid = pointAt(r, 1000);
    expect(mid.i).toBeGreaterThan(0);
    expect(r.path[mid.i * 3 + 2]).toBeLessThanOrEqual(1000);
    expect(r.path[(mid.i + 1) * 3 + 2]).toBeGreaterThan(1000);
  });

  it("names the water the drop is in", () => {
    expect(waterAt(r, 0.3)).toBe("Chicago River");
    expect(waterAt(r, 3)).toBe("South Branch Chicago River");
    expect(waterAt(r, 300)).toBe("Illinois River");
    expect(waterAt(r, 2000)).toBe("Mississippi River");
  });

  it("offers three clues in round miles, the last the river it ends in or how far it runs", () => {
    const c = cluesFor(r);
    expect(c).toHaveLength(3);
    expect(c[0].name).toBe("Chicago River");
    expect(c[0].sub).toBe("20 mi drawn");
    expect(c[1].key).toBe("First 100 mi");
    expect(c[0].km).toBe(milesToKm(20));
    expect(c[1].km).toBe(milesToKm(100));
    expect(clueKm(r)).toEqual([c[0].km, c[1].km]);
    expect(c[2].name).toBe("Mississippi River");
    const tioga = rounds.find((x) => x.id === "tioga")!;
    expect(cluesFor(tioga)[2].label).toBe("How far it runs");
    expect(cluesFor(tioga)[2].name).toMatch(/^\d+ mi$/);
  });
});

describe("scoring", () => {
  const sea = rounds.find((r) => r.end.kind === "sea")!;
  const sink = rounds.find((r) => r.end.kind === "sink" && r.end.lake != null)!;
  const mouth = { lon: sea.end.lon, lat: sea.end.lat };

  it("bands a guess by whole miles from the mouth, the bands the page names", () => {
    expect(BANDS_MI).toEqual([20, 75, 250, 1000]);
    expect([0, 20, 21, 75, 76, 250, 251, 1000, 1001].map(tierOf)).toEqual([
      4, 4, 3, 3, 2, 2, 1, 1, 0,
    ]);
    expect(accuracy(10)).toBe(1);
    expect(accuracy(145)).toBeCloseTo(Math.exp(-1), 5);
  });

  it("scores the same whole miles the verdict prints", () => {
    // 20.4 miles rounds to 20: spot on, and the line says 20 mi off.
    const pin = { lon: mouth.lon, lat: mouth.lat + milesToKm(20.4) / 111.2 };
    const res = scoreGuess(sea, lakes, { pin, never: false }, 0);
    expect(errorMiles(sea, lakes, pin)).toBe(20);
    expect(res.off).toBe("20 mi off");
    expect(res.tier).toBe(4);
  });

  it("scores a pin on the mouth in full, less each clue read", () => {
    for (let read = 0; read <= 3; read++)
      expect(
        scoreGuess(sea, lakes, { pin: mouth, never: false }, read).score,
      ).toBe(CAPS[read]);
  });

  it("never scores more than the clues leave, and falls with distance", () => {
    let last = Infinity;
    for (const d of [0, 1, 2, 5, 10]) {
      const s = scoreGuess(
        sea,
        lakes,
        { pin: { lon: mouth.lon + d, lat: mouth.lat }, never: false },
        1,
      );
      expect(s.score).toBeLessThanOrEqual(CAPS[1]);
      expect(s.score).toBeLessThanOrEqual(last);
      last = s.score;
    }
  });

  it("puts 'the' before an ocean, a sea, a gulf or a strait", () => {
    expect(theSea("Pacific Ocean")).toBe("the Pacific Ocean");
    expect(theSea("Gulf of Mexico")).toBe("the Gulf of Mexico");
    expect(theSea("Strait of Juan de Fuca")).toBe("the Strait of Juan de Fuca");
    expect(theSea("Salton Sea")).toBe("the Salton Sea");
    expect(theSea("Puget Sound")).toBe("Puget Sound");
    expect(theSea("Great Salt Lake")).toBe("Great Salt Lake");
  });

  it("gives 'It never gets there' full marks for a sink and none for the sea", () => {
    expect(
      scoreGuess(sink, lakes, { pin: null, never: true }, 2),
    ).toMatchObject({ tier: 4, score: CAPS[2] });
    expect(scoreGuess(sea, lakes, { pin: null, never: true }, 0)).toMatchObject(
      { tier: 0, score: 0 },
    );
  });

  it("counts a pin anywhere in a sink's lake as spot on", () => {
    const lake = lakes[sink.end.lake!];
    const [w, s, e, n] = lake.b;
    let inside = null;
    for (let i = 1; i < 20 && !inside; i++)
      for (let j = 1; j < 20 && !inside; j++) {
        const p = { lon: w + ((e - w) * i) / 20, lat: s + ((n - s) * j) / 20 };
        if (inLake(lake, p)) inside = p;
      }
    expect(inside).not.toBeNull();
    expect(errorMiles(sink, lakes, inside!)).toBe(0);
    expect(scoreGuess(sink, lakes, { pin: inside, never: false }, 0).tier).toBe(
      4,
    );
  });
});

describe("the packed data", () => {
  it("unpacks the builder's whole numbers, signs and all", () => {
    // Google's polyline example: -179.9832104 as 1e5 integers.
    expect(unpackInts("`~oia@")).toEqual([-17998321]);
    expect(unpackInts("??_ibE")).toEqual([0, 0, 1e5]);
  });
});

describe("the share text", () => {
  it("shows a drop per clue read, the result's square and the numbers in miles", () => {
    const res = scoreGuess(
      rounds[0],
      lakes,
      {
        pin: { lon: rounds[0].end.lon + 1, lat: rounds[0].end.lat },
        never: false,
      },
      2,
    );
    const [squares, line] = shareLines(res, 2, false);
    expect([...squares]).toHaveLength(5);
    expect(squares.startsWith("\u{1F4A7}\u{1F4A7}\u2B1C")).toBe(true);
    expect(line).toMatch(/^\d+ mi off \u00b7 2\/3 clues \u00b7 [\d,]+$/);
    expect(shareLines(res, 0, true)[1]).toMatch(/^Said it never gets there/);
  });
});

describe("saved progress", () => {
  it("keeps today's and drops another day's or a broken one", () => {
    expect(
      readSaved({ day: 5, read: 2, pin: [1, 2], never: false, done: true }, 5),
    ).toEqual({
      day: 5,
      read: 2,
      pin: [1, 2],
      never: false,
      done: true,
    });
    expect(
      readSaved({ day: 4, read: 2, pin: null, never: true, done: true }, 5),
    ).toBeNull();
    expect(readSaved({ day: 5, read: 7, pin: null }, 5)).toBeNull();
    expect(
      readSaved(
        { day: 5, read: 1, pin: ["x", 2], never: false, done: true },
        5,
      ),
    ).toMatchObject({
      pin: null,
      done: false,
    });
  });

  it("keeps the More drop in progress only while it's a round in the pool", () => {
    const cur = { i: 3, read: 1, pin: [1, 2], never: false, done: false };
    expect(readCurrent({ current: cur }, 10)).toEqual(cur);
    expect(readCurrent({ current: { ...cur, i: 10 } }, 10)).toBeNull();
    expect(readCurrent({ current: null }, 10)).toBeNull();
    expect(readCurrent(null, 10)).toBeNull();
  });
});
