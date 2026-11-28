import { describe, expect, it } from "vitest";
import data from "./how-high.json";
import skipped from "./how-high-photos.json";
import daylistSkipped from "./day-list-photos.json";
import { nameParts } from "./day-list-names";
import { speciesName } from "../species-name";
import { caption } from "./how-high-game";
import type { Round } from "./how-high";

const rounds = data.rounds as unknown as Round[];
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
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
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

describe("How high's daily set", () => {
  it("holds two weeks of rounds from a launch day", () => {
    expect(rounds.length).toBeGreaterThanOrEqual(14);
    expect(data.epoch).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("never plays a spot twice", () => {
    expect(new Set(rounds.map((r) => r.id)).size).toBe(rounds.length);
    expect(new Set(rounds.map((r) => r.name)).size).toBe(rounds.length);
  });

  it("runs from sea level to above 4,000 m", () => {
    const hs = rounds.map((r) => r.height);
    expect(Math.min(...hs)).toBeLessThanOrEqual(10);
    expect(Math.max(...hs)).toBeGreaterThan(4000);
  });

  it("checks every spot's height against a published figure", () => {
    for (const r of rounds) {
      expect(r.published, r.id).toBeTruthy();
      expect(Math.abs(r.published!.m - r.height), r.id).toBeLessThanOrEqual(50);
      expect(r.published!.source, r.id).toMatch(/^https:\/\//);
    }
  });

  it("gives every round six animals, widest band first", () => {
    for (const r of rounds) {
      expect(r.species, r.id).toHaveLength(6);
      expect(new Set(r.species.map((s) => s.id)).size, r.id).toBe(6);
      expect(r.month).toBeGreaterThanOrEqual(1);
      expect(r.month).toBeLessThanOrEqual(12);
      expect(r.monthName).toBe(MONTHS[r.month - 1]);
      const widths = r.species.map((s) => s.band[1] - s.band[0]);
      for (let i = 1; i < 6; i++)
        expect(widths[i], `${r.id} ${i}`).toBeLessThanOrEqual(widths[i - 1]);
      for (const s of r.species) {
        expect(ANIMALS.has(s.group), `${r.id} ${s.name}`).toBe(true);
        expect(s.band[0]).toBeLessThanOrEqual(s.band[1]);
      }
    }
  });

  it("takes photos from iNaturalist's open-data bucket under CC0, CC BY or CC BY-SA", () => {
    const skip = new Set([
      ...Object.keys(skipped.skip),
      ...Object.keys(daylistSkipped.skip),
    ]);
    for (const r of rounds)
      for (const s of r.species) {
        expect(s.photo, s.name).toMatch(
          /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/medium\./,
        );
        expect(["CC0", "CC BY", "CC BY-SA"]).toContain(s.licence);
        const id = /\/photos\/(\d+)\//.exec(s.photo)?.[1] ?? "";
        expect(skip.has(id), `${s.name} uses a turned-down photo`).toBe(false);
        expect(s.by.length, s.name).toBeGreaterThan(0);
      }
  });

  it("writes names in sentence case and hides any place in them", () => {
    for (const r of rounds)
      for (const s of r.species) {
        expect(speciesName(s.name)).toBe(s.name);
        expect(s.parts).toEqual(nameParts(s.name));
        const shown = s.parts
          .filter((p) => !p.hidden)
          .map((p) => p.text)
          .join("");
        for (const word of r.name.split(/[\s,]+/).filter((w) => w.length > 3))
          expect(shown.includes(word), `${s.name} shows ${word}`).toBe(false);
      }
  });

  it("draws the land through the spot and its named high point", () => {
    for (const r of rounds) {
      const p = r.profile;
      expect(p.heights.length, r.id).toBeGreaterThan(100);
      expect(p.half).toBeGreaterThan(0);
      expect(COMPASS.has(p.from) && COMPASS.has(p.to), r.id).toBe(true);
      expect(Math.abs(p.peakAt)).toBeLessThanOrEqual(1);
      expect(r.peak.name.length).toBeGreaterThan(0);
      // The label's height and the land drawn under it agree.
      expect(Math.abs(p.peakTile - r.peak.m), r.id).toBeLessThanOrEqual(120);
      expect(r.peak.source).toMatch(/^https:\/\/www\.wikidata\.org\//);
    }
  });

  it("keeps every word the page shows to site-copy's rules", () => {
    const words = rounds.flatMap((r) => [
      r.name,
      r.region,
      r.country,
      r.peak.name,
      caption(r.profile.half, r.profile.from, r.profile.to),
      ...r.species.map((s) => s.name),
    ]);
    for (const w of words) {
      expect(w, w).not.toMatch(/\u2014|\u2013|;|!/);
      expect(w.trim(), w).toBe(w);
    }
  });
});
