import { describe, expect, it } from "vitest";
import {
  CAPS,
  accuracy,
  cluesFor,
  errorKm,
  inLake,
  km,
  pointAt,
  readSaved,
  scoreGuess,
  shareLines,
  theSea,
  tierOf,
  todays,
  waterAt,
  type Data,
  type Round,
} from "./downstream-core";
import { dayOf } from "./puzzle-daily";
import built from "./downstream.json";

const data = built as unknown as Data;
const rounds = data.rounds;
const at = (r: Round, i: number) => ({
  lon: r.path[i * 3],
  lat: r.path[i * 3 + 1],
  km: r.path[i * 3 + 2],
});

describe("the built rounds", () => {
  it("hold at least two weeks of daily rounds from the launch day", () => {
    expect(rounds.length).toBeGreaterThanOrEqual(14);
    expect(data.epoch).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Set(rounds.map((r) => r.id)).size).toBe(rounds.length);
    expect(new Set(rounds.map((r) => r.drop.join())).size).toBe(rounds.length);
  });

  it("are complete: a place, a height, a mouth, waters, clues and a fact", () => {
    for (const r of rounds) {
      expect(r.place, r.id).toBeTruthy();
      expect(r.region, r.id).toBeTruthy();
      expect(r.heightM, r.id).toBeGreaterThan(-100);
      expect(["sea", "sink"]).toContain(r.end.kind);
      expect(r.end.sea, r.id).toBeTruthy();
      expect(r.end.at, r.id).toBeTruthy();
      expect(r.waters.length, r.id).toBeGreaterThan(0);
      expect(r.firstStream.name, r.id).toBeTruthy();
      expect(r.clueKm[0], r.id).toBeLessThan(r.clueKm[1]);
      expect(r.clueKm[1], r.id).toBeLessThan(r.totalKm);
      expect(r.factUrl, r.id).toMatch(
        /^https:\/\/(en\.wikipedia\.org|www\.nps\.gov)\//,
      );
    }
  });

  it("run from the drop to the mouth without a jump, with km growing", () => {
    for (const r of rounds) {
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
  });

  it("name every water after the first, in the order the drop reaches them", () => {
    for (const r of rounds) {
      const names = r.waters.map((w) => w.name);
      expect(new Set(names).size, r.id).toBe(names.length);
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
    }
  });

  it("vary their mouths and include basins that never reach the sea", () => {
    const seas = new Set(rounds.map((r) => r.end.sea));
    expect(seas.size).toBeGreaterThanOrEqual(8);
    const sinks = rounds.filter((r) => r.end.kind === "sink");
    expect(sinks.length).toBeGreaterThanOrEqual(3);
    // Never two days in a row ending in the same water.
    for (let i = 1; i < rounds.length; i++)
      expect(rounds[i].end.sea, rounds[i].id).not.toBe(rounds[i - 1].end.sea);
    // Every sink has its lake's outline, and the route ends at its shore.
    for (const r of sinks) {
      const lake = data.lakes[r.end.lake ?? -1];
      expect(lake?.n, r.id).toBe(r.end.sea);
      expect(
        errorKm(r, data.lakes, { lon: r.end.lon, lat: r.end.lat }),
        r.id,
      ).toBeLessThan(3);
    }
  });

  it("say the Gulf of Mexico the way Wikipedia and international maps do", () => {
    for (const r of rounds) expect(r.end.sea).not.toMatch(/Gulf of America/);
  });

  // site-copy.instructions.md, "Species facts and data blurbs" and "Do not write".
  it("keep each fact to one checked sentence of 12 to 25 words", () => {
    const banned =
      /\b(discover|explore|dive in|embark|unleash|elevate|immerse|journey through|unlock|stunning|breathtaking|vibrant|captivating|seamless|robust|rich|powerful|moreover|furthermore|additionally|in conclusion|ultimately|not just|isn't just|more than just)\b/i;
    for (const r of rounds) {
      const f = r.fact;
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
    const notes = rounds.filter((r) => r.note);
    expect(notes.map((r) => r.id).sort()).toEqual(["chicago", "tioga"]);
    for (const r of notes) {
      expect(r.note!.split(/\s+/).length, r.id).toBeLessThanOrEqual(35);
      expect(r.note, r.id).not.toMatch(/[\u2014\u2013;!]|\s-\s/);
    }
  });

  it("draw lakes as closed rings", () => {
    for (const l of data.lakes) {
      expect(l.b[0]).toBeLessThanOrEqual(l.b[2]);
      expect(l.b[1]).toBeLessThanOrEqual(l.b[3]);
      for (const ring of l.r) {
        expect(ring.length % 2).toBe(0);
        expect(ring.length).toBeGreaterThanOrEqual(8);
      }
    }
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

  it("offers three clues, the last the river it ends in or how far it runs", () => {
    const c = cluesFor(r);
    expect(c).toHaveLength(3);
    expect(c[0].name).toBe("Chicago River");
    expect(c[0].km).toBe(r.clueKm[0]);
    expect(c[1].km).toBe(r.clueKm[1]);
    expect(c[2].name).toBe("Mississippi River");
    const tioga = rounds.find((x) => x.id === "tioga")!;
    expect(cluesFor(tioga)[2].label).toBe("How far it runs");
  });
});

describe("scoring", () => {
  const sea = rounds.find((r) => r.end.kind === "sea")!;
  const sink = rounds.find((r) => r.end.kind === "sink")!;
  const lakes = data.lakes;
  const mouth = { lon: sea.end.lon, lat: sea.end.lat };

  it("bands a guess by how far it is from the mouth", () => {
    expect([0, 30, 31, 120, 121, 400, 401, 1500, 1501].map(tierOf)).toEqual([
      4, 4, 3, 3, 2, 2, 1, 1, 0,
    ]);
    expect(accuracy(10)).toBe(1);
    expect(accuracy(230)).toBeCloseTo(Math.exp(-1), 5);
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
    expect(errorKm(sink, lakes, inside!)).toBe(0);
    expect(scoreGuess(sink, lakes, { pin: inside, never: false }, 0).tier).toBe(
      4,
    );
  });
});

describe("the share text", () => {
  it("shows a drop per clue read, the result's square and the numbers", () => {
    const res = scoreGuess(
      rounds[0],
      data.lakes,
      { pin: { lon: rounds[0].end.lon, lat: rounds[0].end.lat }, never: false },
      2,
    );
    const [squares, line] = shareLines(res, 2, false);
    expect([...squares]).toHaveLength(5);
    expect(squares.startsWith("\u{1F4A7}\u{1F4A7}\u2B1C")).toBe(true);
    expect(line).toBe(`${res.off} \u00b7 2/3 clues \u00b7 3,000`);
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
});
