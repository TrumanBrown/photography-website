/**
 * On the spot: the miles and points hold up, More never plays what a day is
 * about to, the list has no trick questions, and the globe gets its land.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  MAX_SCORE,
  PLACES,
  SPOT,
  dealMore,
  linkOf,
  milesOff,
  placeOf,
  pointsFor,
  readGuesses,
  shareLines,
  soon,
  stateOf,
  todays,
  type Data,
  type Facts,
  type Guess,
} from "./on-the-spot-core";
import { holdBoth, milesApart, project, unproject } from "./globe-math";
import { buildMesh, type Outlines } from "./globe-mesh";
import { dayOf } from "./puzzle-daily";

const here = import.meta.dirname;
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(join(here, name), "utf8")) as T;
const data = read<Data>("on-the-spot.json");
const facts = read<Facts>("on-the-spot-facts.json");
const first = dayOf(SPOT.since);
const all = data.places.map((_, i) => placeOf(data, i));

describe("a guess", () => {
  it("is measured the short way round, over the ground", () => {
    const [seattle, tokyo] = [
      { lon: -122.33, lat: 47.61 },
      { lon: 139.69, lat: 35.69 },
    ];
    expect(milesOff(seattle, tokyo)).toBeGreaterThan(4760);
    expect(milesOff(seattle, tokyo)).toBeLessThan(4800);
    expect(milesOff({ lon: 179.9, lat: 0 }, { lon: -179.9, lat: 0 })).toBe(14);
    expect(milesOff({ lon: 120, lat: 90 }, { lon: -40, lat: 90 })).toBe(0);
  });

  it("is worth all of it within 25 miles, and half for every 500 after", () => {
    expect([0, 25, 525, 1025, 6000].map(pointsFor)).toEqual([
      1000, 1000, 500, 250, 0,
    ]);
    const curve = Array.from({ length: 8000 }, (_, mi) => pointsFor(mi));
    expect(curve.every((p, i) => !i || p <= curve[i - 1])).toBe(true);
  });

  it("adds up to 5,000 for five on the spot, and shares nothing of where", () => {
    const { five } = todays(data, first);
    const guesses = five.map((i): Guess => {
      const { at } = placeOf(data, i);
      return [at.lon, at.lat];
    });
    const s = stateOf(data, five, guesses);
    expect(s).toMatchObject({ score: MAX_SCORE, done: true });
    const text = shareLines(s).join("\n");
    for (const r of s.rows) expect(text).not.toContain(r.place.name);
  });

  it("comes back from a browser only as far as it makes sense", () => {
    expect(
      readGuesses([
        [1, 2],
        [3, 95],
        [4, 5],
      ]),
    ).toEqual([[1, 2]]);
    expect(readGuesses([[1, 2], "x"])).toEqual([[1, 2]]);
    expect(readGuesses({})).toEqual([]);
  });
});

describe("the days", () => {
  it("play five different places each, and no place twice", () => {
    expect(data.daily.length).toBeGreaterThanOrEqual(120);
    const played = data.daily.flat();
    expect(data.daily.every((d) => d.length === PLACES)).toBe(true);
    expect(new Set(played).size).toBe(played.length);
  });

  it("go from easy to hard", () => {
    for (const d of data.daily)
      expect(d.map((i) => data.places[i][4])).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("More places", () => {
  it("leaves out what the days are about to play, and plays for hours", () => {
    const seen: Record<string, number> = {};
    const asked = new Set<number>();
    for (let round = 0; round < 60; round++) {
      const five = dealMore(data, first, seen);
      const coming = soon(data, first);
      for (const i of five) {
        expect(coming.has(i)).toBe(false);
        expect(asked.has(i), all[i].name).toBe(false);
        asked.add(i);
        seen[String(i)] = first;
      }
    }
  });
});

describe("the list", () => {
  it("has each place and each question once", () => {
    for (const key of ["name", "ask"] as const)
      expect(new Set(all.map((p) => p[key])).size).toBe(all.length);
  });

  it("asks where a plural thing are, not is", () => {
    const odd = all.filter((p) =>
      /^Where is the (?!Bahamas|Netherlands|Philippines)[^,]*\b(Falls|Caves|Pyramids|Baths|Pitons|Temples|temples|Towers|Lines|Hills|Flats|flats|Gardens|gardens|windmills|Pits|Steps|steps|Locks|Lakes|Cliffs|cliffs|monasteries|tombs|pyramids)\b/.test(
        p.ask,
      ),
    );
    expect(
      odd.map((p) => p.ask).filter((a) => !/Falls|Eden Gardens/.test(a)),
    ).toEqual([]);
  });

  it("says which one when a famous name is in two places", () => {
    const shared =
      /^Where is (Portland|Charleston|Cartagena|St\. John's|George Town|Hamilton|Victoria|San José|Birmingham|Georgetown|Santiago|Springfield|Alexandria|Valencia|Córdoba|Mérida|Granada|León|Trinidad|Tripoli|Panama City|Marathon|Mount Olympus)\?$/;
    expect(all.map((p) => p.ask).filter((a) => shared.test(a))).toEqual([]);
  });

  it("isn't a score to be had out of people being killed", () => {
    const grim =
      /Auschwitz|Dachau|Treblinka|Wounded Knee|Hiroshima|Jonestown|Bhopal|Lockerbie|Srebrenica|My Lai|killing field|death camp|slave/i;
    expect(
      all
        .filter((p) => grim.test(p.name + p.ask + facts.facts[p.i]))
        .map((p) => p.name),
    ).toEqual([]);
  });

  it("has a fact and an article to read for every place", () => {
    expect(facts.facts.length).toBe(all.length);
    expect(facts.articles.length).toBe(all.length);
    for (const p of all) expect(linkOf(facts, p.i)).not.toContain(" ");
  });
});

describe("the globe", () => {
  it("finds the place under a tap", () => {
    const view = { lon: 140, lat: -30, r: 400 };
    for (const at of [
      { lon: 151, lat: -33 },
      { lon: 179.5, lat: -18 },
      { lon: -176, lat: -44 },
    ]) {
      const s = project(view, at);
      expect(milesApart(unproject(view, s.x, s.y)!, at)).toBeLessThan(0.01);
    }
    expect(unproject(view, 401, 0)).toBeNull();
  });

  it("holds a guess and the place at once, across the date line too", () => {
    const [fiji, samoa] = [
      { lon: 178, lat: -18 },
      { lon: -172, lat: -14 },
    ];
    const room = { x: 180, y: 120 };
    const view = holdBoth(fiji, samoa, room, 150, 2600);
    for (const p of [fiji, samoa]) {
      const s = project(view, p);
      expect(s.z).toBeGreaterThan(0);
      expect(Math.abs(s.x)).toBeLessThan(room.x + 1);
      expect(Math.abs(s.y)).toBeLessThan(room.y + 1);
    }
  });

  // Antarctica's edge across the bottom of the flat map is no length at all on
  // the ball, and the triangles beside it were once cut for ever.
  it("cuts all the land into triangles, and stops", { timeout: 5000 }, () => {
    const mesh = buildMesh(read<Outlines>("globe-outlines.json"));
    const triangles = mesh.land.index.length / 3;
    expect(triangles).toBeGreaterThan(20_000);
    expect(triangles).toBeLessThan(90_000);
    expect(mesh.coast.length / 4).toBeGreaterThan(20_000);
  });
});
