import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import daily from "./how-high.json";
import moreData from "./how-high-more.json";
import photos from "./how-high-photos.json";
import daylistSkipped from "./day-list-photos.json";
import { nameParts } from "./day-list-names";
import { speciesName } from "../species-name";
import { FLAG_MAX, FLAG_MIN, caption } from "./how-high-game";
import {
  MORE_PER_DAY,
  dayOrder,
  pickMore,
  readMore,
  startMore,
} from "./puzzle-daily";
import { cardsFor, type Round, type RoundSet } from "./how-high";

const DAILY = daily as unknown as RoundSet & {
  radiusKm: number;
  moreReady: boolean;
};
const MORE = moreData as unknown as RoundSet;
const SETS: [string, RoundSet][] = [
  ["daily", DAILY],
  ["more", MORE],
];
const all: [RoundSet, Round][] = SETS.flatMap(([, set]) =>
  set.rounds.map((r) => [set, r] as [RoundSet, Round]),
);
const ANIMALS = new Set([
  "Aves",
  "Mammalia",
  "Reptilia",
  "Amphibia",
  "Actinopterygii",
  "Insecta",
  "Arachnida",
  "Mollusca",
]);
const COMPASS = new Set([
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
]);
const FT = 3.28084;
const km = (a: Round, b: Round) => {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(b.lat * r) *
      Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
/** Words in a place's name that say what kind of place, not which. */
const GENERIC = new Set(
  "mount mountain mountains lake lakes river beach valley village park national state peak pass bay island islands falls springs creek meadows city town county region province district north south east west upper lower great little saint fort point harbor harbour forest canyon ridge hill hills gardens garden reserve".split(
    " ",
  ),
);
/** A number with a metric unit after it, as a visitor would read it. */
const METRIC = /\d\s?(km|m|cm|mm|kg)\b|°C|\bmetres? (high|tall|up)/;

describe("How high's sets", () => {
  it("hold at least the launch fortnight of daily spots", () => {
    expect(DAILY.rounds.length).toBeGreaterThanOrEqual(14);
    expect((daily as { epoch: string }).epoch).toBe("2026-11-28");
  });

  it("show More spots only once there are four months of days and 400 More", () => {
    expect(DAILY.moreReady).toBe(MORE.rounds.length >= 400);
    if (DAILY.moreReady)
      expect(DAILY.rounds.length).toBeGreaterThanOrEqual(120);
  });

  it("keep the launch rounds where they were", () => {
    expect(DAILY.rounds.slice(0, 15).map((r) => r.id)).toEqual([
      "paradise",
      "furnace-creek",
      "namche",
      "boulders",
      "machu-picchu",
      "summit-lake",
      "skukuza",
      "gornergrat",
      "yosemite",
      "pikes-peak",
      "monteverde",
      "tuolumne",
      "puno",
      "lake-louise",
      "monterey",
    ]);
  });

  it("never share a spot, so More can't spoil a future day", () => {
    const ids = all.map(([, r]) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const d = DAILY.rounds;
    for (const m of MORE.rounds)
      for (const r of d)
        expect(km(m, r), `${m.id} and ${r.id}`).toBeGreaterThanOrEqual(5);
  });

  it("run from below sea level to over 14,000 ft, with a share above 10,000 ft", () => {
    const ft = all.map(([, r]) => r.ft);
    expect(Math.min(...ft)).toBeLessThan(0);
    expect(Math.max(...ft)).toBeGreaterThan(14000);
    for (const [, set] of SETS) {
      if (set.rounds.length < 50) continue;
      const top = set.rounds.filter((r) => r.ft > 10000).length;
      expect(top / set.rounds.length).toBeGreaterThan(0.08);
    }
  });

  it("measure every spot from its published height, checked against the tiles", () => {
    for (const [, r] of all) {
      expect(r.ft, r.id).toBeGreaterThanOrEqual(FLAG_MIN);
      expect(r.ft, r.id).toBeLessThanOrEqual(FLAG_MAX);
      expect(Number.isInteger(r.ft), r.id).toBe(true);
      // Within 50 m, plus the rounding to feet.
      expect(Math.abs(r.ft / FT - r.tile), r.id).toBeLessThanOrEqual(52);
      // A figure converted from metres reads to the nearest 10 ft.
      if (r.pub.unit !== "ft") expect(Math.abs(r.ft % 10), r.id).toBe(0);
      expect(r.pub.src, r.id).toMatch(/^https:\/\//);
    }
    // More spots: within 100 ft, so a guess that matches the land under the
    // pin scores in full (the second audit's Brookmont sat 160 ft under it).
    for (const r of MORE.rounds)
      expect(Math.abs(r.ft - r.tile * FT), r.id).toBeLessThanOrEqual(100);
    // Daily spots from 2026-11-30 on answer within 100 ft of the ground at
    // the pin, with the ground's height where the published one isn't.
    // Punta Marguareis keeps its surveyed 2,651 m: the tiles read its sharp
    // top low, and France's 1 m survey puts the pin at 2,632 m, 65 ft under.
    const surveyed = new Set(["punta-marguareis"]);
    for (const r of DAILY.rounds.slice(2)) {
      if (surveyed.has(r.id)) continue;
      expect(Math.abs(r.ft - r.tile * FT), r.id).toBeLessThanOrEqual(100);
      if (r.pub.unit === "ground")
        expect(r.ft, r.id).toBe(Math.round((r.tile * FT) / 10) * 10);
    }
  });

  it("deal six animals a round, widest band first", () => {
    for (const [set, r] of all) {
      expect(r.six, r.id).toHaveLength(6);
      expect(new Set(r.six).size, r.id).toBe(6);
      expect(r.month).toBeGreaterThanOrEqual(1);
      expect(r.month).toBeLessThanOrEqual(12);
      const bands = r.six.map((id) => set.species[String(id)].band);
      const widths = bands.map((b) => b[1] - b[0]);
      for (let i = 1; i < 6; i++)
        expect(widths[i], `${r.id} ${i}`).toBeLessThanOrEqual(widths[i - 1]);
      for (const id of r.six) {
        const s = set.species[String(id)];
        expect(s, `${r.id} ${id}`).toBeTruthy();
        expect(ANIMALS.has(s.group), `${r.id} ${s.name}`).toBe(true);
        expect(s.band[0]).toBeLessThanOrEqual(s.band[1]);
      }
    }
    // At most four birds in a More round (the daily set keeps what it shipped).
    for (const r of MORE.rounds) {
      const birds = r.six.filter(
        (id) => MORE.species[String(id)].group === "Aves",
      ).length;
      expect(birds, r.id).toBeLessThanOrEqual(4);
    }
  });

  it("give a species the same band and photo in every round and set", () => {
    const seen = new Map<string, string>();
    for (const [, set] of SETS)
      for (const [id, s] of Object.entries(set.species)) {
        const key = JSON.stringify([s.band, s.photo]);
        expect(seen.get(id) ?? key, s.name).toBe(key);
        seen.set(id, key);
      }
  });

  it("show only photos looked at by eye, open-data and openly licensed", () => {
    const skip = new Set([
      ...Object.keys(photos.skip),
      ...Object.keys(daylistSkipped.skip),
    ]);
    const checked = new Set(Object.keys(photos.checked));
    for (const [set, r] of all)
      for (const c of cardsFor(set, r)) {
        expect(c.photo, c.name).toMatch(
          /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/medium\.(jpe?g|png|gif)$/i,
        );
        expect(["CC0", "CC BY", "CC BY-SA"]).toContain(c.licence);
        const id = /\/photos\/(\d+)\//.exec(c.photo)?.[1] ?? "";
        expect(skip.has(id), `${c.name} uses a turned-down photo`).toBe(false);
        expect(
          checked.has(id),
          `${c.name}'s photo ${id} wasn't looked at`,
        ).toBe(true);
        expect(c.by.length, c.name).toBeGreaterThan(0);
      }
  });

  it("write names in sentence case and never name the spot before the answer", () => {
    for (const [set, r] of all)
      for (const c of cardsFor(set, r)) {
        expect(speciesName(c.name)).toBe(c.name);
        expect(c.parts).toEqual(nameParts(c.name));
        const shown = new Set(
          c.parts
            .filter((p) => !p.hidden)
            .flatMap((p) => p.text.toLowerCase().split(/[\s-]+/)),
        );
        for (const word of `${r.name} ${r.region}`
          .toLowerCase()
          .split(/[\s,()-]+/)
          .filter((w) => w.length > 3 && !GENERIC.has(w)))
          expect(shown.has(word), `${c.name} shows ${word}`).toBe(false);
      }
  });

  it("draw the land through the spot and its named high point", () => {
    for (const [, r] of all) {
      const p = r.land;
      expect(p.h.length, r.id).toBe(241);
      expect(Number.isInteger(p.mi) && p.mi >= 5, r.id).toBe(true);
      expect(COMPASS.has(p.from) && COMPASS.has(p.to), r.id).toBe(true);
      expect(Math.abs(p.at)).toBeLessThanOrEqual(1);
      // The labelled high point is the highest land on the line, within
      // 100 ft, unless the spot is (Pikes Peak). Where nothing named stands
      // at the top, there's no label (Grand Canyon Village, whose line runs
      // on to the North Rim 1,040 ft above Alsap Butte).
      const near = (k: number) =>
        Math.max(...p.h.slice(Math.max(0, k - 3), k + 4));
      const highest = Math.max(...p.h);
      const spotTop = near(Math.round((p.h.length - 1) / 2)) >= highest - 30;
      if (!r.peak) continue;
      expect(r.peak.name.length).toBeGreaterThan(0);
      if (r.peak.unit === "m") expect(Math.abs(r.peak.ft % 10), r.id).toBe(0);
      // The label's height and the land drawn under it agree.
      const i = Math.round(((p.at + 1) / 2) * (p.h.length - 1));
      const top = near(i);
      expect(Math.abs(top - r.peak.m), r.id).toBeLessThanOrEqual(150);
      expect(
        spotTop || Math.max(top, r.peak.m) >= highest - 30,
        `${r.id}: the land rises to ${highest} m, ${r.peak.name} is ${r.peak.m} m`,
      ).toBe(true);
      expect(r.peak.src).toMatch(/^https:\/\//);
    }
  });

  it("keep every word the page shows to site-copy's rules, in feet and miles", () => {
    const words = all.flatMap(([set, r]) => [
      r.name,
      r.region,
      r.pub.name,
      ...(r.peak ? [r.peak.name] : []),
      caption(r.land.mi, r.land.from, r.land.to),
      ...r.six.map((id) => set.species[String(id)].name),
    ]);
    for (const w of words) {
      expect(w, w).not.toMatch(/\u2014|\u2013|;|!/);
      expect(w.trim(), w).toBe(w);
      expect(w, w).not.toMatch(METRIC);
    }
    // "Within a mile and a quarter", as How to play and the credits say.
    expect(DAILY.radiusKm * 0.621371).toBeLessThanOrEqual(1.25);
  });

  it("print no metric unit in the page's own words", () => {
    for (const file of [
      "./how-high.ts",
      "../../components/hobbies/HowHigh.astro",
    ]) {
      const src = readFileSync(
        fileURLToPath(new URL(file, import.meta.url)),
        "utf8",
      )
        // Comments aren't for visitors.
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "")
        .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "");
      const strings = src.match(/"[^"\n]*"|`[^`]*`|>[^<>{}]+</g) ?? [];
      for (const s of strings) expect(s, file).not.toMatch(METRIC);
    }
  });

  it("stay within the page's weight", () => {
    const gz = (v: unknown) => gzipSync(JSON.stringify(v)).length;
    expect(gz(daily)).toBeLessThan(150_000);
    expect(gz(moreData)).toBeLessThan(1_500_000);
  });

  it("deal every More spot once before any comes back", () => {
    let state = readMore(null, 21000);
    const met = new Set<number>();
    const days = Math.ceil(MORE.rounds.length / MORE_PER_DAY);
    for (let d = 0; d < days; d++) {
      state = readMore(state, 21000 + d);
      for (let k = 0; k < MORE_PER_DAY; k++) {
        const i = pickMore(dayOrder(MORE.rounds.length, 21000 + d), state);
        if (i == null) break;
        if (met.size < MORE.rounds.length) expect(met.has(i)).toBe(false);
        met.add(i);
        state = startMore(state, i);
        state.played = [...state.played, i];
      }
    }
    expect(met.size).toBe(MORE.rounds.length);
  });
});
