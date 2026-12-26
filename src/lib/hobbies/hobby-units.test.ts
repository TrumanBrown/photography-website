import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Every number a visitor reads under Things to try is in US units: feet,
 * miles, inches, pounds, gallons, °F, mph (Truman, 2026-11-28: "put anything
 * in feet not meters, this is based in the USA"). Internals stay metric (the
 * night drive's metres a second, each tide pool cutout's `cm`), so this reads
 * only what can reach the page: the strings in each hobby's code and markup,
 * never its comments, and the string values of its JSON, never its keys.
 * The daily puzzles have their own files and checks.
 */
const HOBBIES: Record<string, string[]> = {
  section: [
    "src/pages/hobbies/index.astro",
    "src/layouts/HobbyLayout.astro",
    "src/layouts/GameLayout.astro",
    "src/components/HobbyCard.astro",
    "src/components/HobbyBand.astro",
    "src/lib/hobbies.ts",
    "src/lib/hobby-facts.ts",
    "src/components/hobbies/FieldJournal.astro",
    "src/components/hobbies/SpecimenCard.astro",
    "src/lib/hobbies/specimen.ts",
    "src/lib/hobbies/specimen-reveal.ts",
    "src/lib/hobbies/journal-hop.ts",
    "src/lib/hobbies/inaturalist.ts",
    "src/lib/hobbies/inat-place.ts",
    "src/lib/hobbies/inat-query.ts",
  ],
  "aquarium-keeping": [
    "src/content/hobbies/aquarium-keeping.json",
    "src/components/hobbies/AquariumTank.astro",
    "src/components/hobbies/HobbyVideo.astro",
    "src/lib/hobbies/aquarium.ts",
    "src/lib/hobbies/aquarium-jump.ts",
    "src/lib/hobbies/aquarium-species.ts",
    "src/lib/hobbies/stocking.ts",
    "src/lib/hobbies/hobby-video.ts",
  ],
  "tide-pooling": [
    "src/content/hobbies/tide-pooling.json",
    "src/components/hobbies/TidePool.astro",
    "src/components/hobbies/INatObservations.astro",
    "src/lib/hobbies/tidepool.ts",
    "src/lib/hobbies/tidepool-beaches.ts",
    "src/lib/hobbies/tidepool-species.ts",
    "src/lib/hobbies/tidepool-water.ts",
    "src/lib/hobbies/tidepool-motion.ts",
    "src/lib/hobbies/tidepool-photos.json",
    "src/lib/hobbies/tidepool-animals.json",
  ],
  fishing: [
    "src/content/hobbies/fishing.json",
    "src/components/hobbies/Fishing.astro",
    "src/lib/hobbies/fishing.ts",
    "src/lib/hobbies/fishing-leap.ts",
    "src/lib/hobbies/fishing-species.ts",
    "src/lib/hobbies/fishing-sprites.ts",
    "src/lib/hobbies/fishing-waters.json",
    "src/lib/hobbies/fishing-catches.json",
    "src/lib/hobbies/fishing-geo.json",
  ],
  birding: [
    "src/content/hobbies/birding.json",
    "src/components/hobbies/Birding.astro",
    "src/components/hobbies/BirdingSpark.astro",
    "src/components/hobbies/BirdingLifeList.astro",
    "src/lib/hobbies/birding.ts",
    "src/lib/hobbies/birding-bird.ts",
    "src/lib/hobbies/bird-ink.ts",
    "src/lib/hobbies/birding-inat.ts",
    "src/lib/hobbies/birding-life-list.ts",
    "src/lib/hobbies/birding-life-markup.ts",
    "src/lib/hobbies/birding-spark.ts",
    "src/lib/hobbies/bird-families.json",
  ],
  herping: [
    "src/content/hobbies/herping.json",
    "src/components/hobbies/HerpingNight.astro",
    "src/components/hobbies/INatHerpMap.astro",
    "src/lib/hobbies/herping.ts",
    "src/lib/hobbies/herping-drive.ts",
    "src/lib/hobbies/herping-species.ts",
    "src/lib/hobbies/inat-herp-map.ts",
    "src/lib/hobbies/herping-photos.json",
    "src/lib/hobbies/herp-geo.json",
  ],
  hiking: [
    "src/content/hobbies/hiking.json",
    "src/components/hobbies/PixelHike.astro",
    "src/components/hobbies/TrailsWalked.astro",
    "src/lib/hobbies/hiking.ts",
    "src/lib/hobbies/hiking-walk.ts",
    "src/lib/hobbies/hiking-postcard.ts",
    "src/lib/hobbies/hiking-trails.ts",
  ],
  "what-was-that": [
    "src/content/hobbies/what-was-that.json",
    "src/components/hobbies/WhatWasThat.astro",
    "src/lib/hobbies/what-was-that.ts",
    "src/lib/hobbies/what-was-that-game.ts",
    "src/lib/hobbies/what-was-that.json",
  ],
  "leaf-or-bug": [
    "src/content/hobbies/leaf-or-bug.json",
    "src/components/hobbies/LeafOrBug.astro",
    "src/lib/hobbies/leaf-or-bug.ts",
    "src/lib/hobbies/leaf-or-bug-game.ts",
    "src/lib/hobbies/leaf-or-bug.json",
  ],
};

const NUMBER = String.raw`\d(?:[\d,.]*\d)?`;
const COUNT = String.raw`(?:${NUMBER}|a|one|two|three|four|five|six|seven|eight|nine|ten|few|several|hundred|thousand)`;
/** A metric unit as a visitor would read it. "Bioload meter" is a gauge, so
 *  "meter" counts only after a number; "metre" is only ever the unit. */
const METRIC = [
  new RegExp(String.raw`${NUMBER}\s?(?:km|m|cm|mm|kg)\b`),
  new RegExp(String.raw`\b${COUNT}[\s-]meters?\b`, "i"),
  /\b(?:kilo|centi|milli)?metres?\b/i,
  /\b(?:kilo|centi|milli)meters?\b/i,
  /\bkilo(?:gram)?s?\b/i,
  /°\s?C\b|\bcelsius\b/i,
];

const sayMetric = (text: string): boolean => METRIC.some((re) => re.test(text));

/** Every string literal in TypeScript source, a template's `${...}` read as 0. */
function codeStrings(source: string, file: string): string[] {
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      out.push(node.text);
    } else if (ts.isTemplateExpression(node)) {
      out.push(
        node.head.text +
          node.templateSpans.map((span) => `0${span.literal.text}`).join(""),
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      false,
      ts.ScriptKind.TS,
    ),
  );
  return out;
}

/** An .astro file's frontmatter and scripts as code, its markup as text with
 *  styles, comments and SVG path data taken out. */
function astroStrings(source: string, file: string): string[] {
  const fence = /^---\n([\s\S]*?)\n---/.exec(source);
  const front = fence?.[1] ?? "";
  let markup = source.slice(fence ? fence[0].length : 0);
  const scripts: string[] = [];
  markup = markup
    .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (_, js: string) => {
      scripts.push(js);
      return "";
    })
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "")
    .replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\s(?:d|points|viewBox)="[^"]*"/g, "");
  return [
    ...codeStrings(front, file),
    ...scripts.flatMap((js) => codeStrings(js, file)),
    ...markup.split("\n"),
  ];
}

/** The string values of JSON, leaving out `$comment` notes. */
function jsonStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(jsonStrings);
  if (value && typeof value === "object") {
    return Object.entries(value)
      .filter(([key]) => !key.startsWith("$"))
      .flatMap(([, v]) => jsonStrings(v));
  }
  return [];
}

function visibleStrings(file: string): string[] {
  const source = readFileSync(file, "utf8");
  if (file.endsWith(".json")) return jsonStrings(JSON.parse(source));
  if (file.endsWith(".astro")) return astroStrings(source, file);
  return codeStrings(source, file);
}

describe("hobby units", () => {
  it("catches metric the way copy writes it, and leaves the rest", () => {
    for (const bad of [
      "growing to as much as 30 m long",
      "a worm a few millimetres long",
      "about 12 km/h",
      "1,500 km across",
      "a 2 m wide road",
      "0 cm",
      "water at 20°C",
      "ten meters down",
    ]) {
      expect(sayMetric(bad), bad).toBe(true);
    }
    for (const fine of [
      "The bioload meter is just for fun",
      "9.2 mi · 3 mountains · 3,050 ft",
      "20 gal",
      "13 or 14 inches long",
      "transition: opacity 300ms",
      "mt-1 text-[10px]",
    ]) {
      expect(sayMetric(fine), fine).toBe(false);
    }
  });

  it.each(Object.entries(HOBBIES))("%s shows no metric units", (_, files) => {
    const found = files.flatMap((file) => {
      const strings = visibleStrings(file);
      expect(strings.length, file).toBeGreaterThan(0);
      return strings
        .filter(sayMetric)
        .map((text) => `${file}: ${text.trim().slice(0, 160)}`);
    });
    expect(found).toEqual([]);
  });
});
