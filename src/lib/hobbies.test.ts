import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sortHobbies, thingsToTryLine } from "./hobbies";

type Entry = Parameters<typeof sortHobbies>[0][number];
const entry = (id: string, kind: string, order?: number) =>
  ({ id: `${id}.json`, data: { title: id, kind, order } }) as unknown as Entry;
const many = (n: number, kind: string) =>
  Array.from({ length: n }, (_, i) => entry(`${kind}-${i}`, kind));

describe("sortHobbies", () => {
  it("puts the puzzles first and my photos last, whatever their order says", () => {
    const sorted = sortHobbies([
      entry("photo game", "photos", 1),
      entry("hiking", "hobby", 6),
      entry("birding", "hobby", 2),
      entry("out of place", "puzzle", 9),
    ]);
    expect(sorted.map((e) => e.data.title)).toEqual([
      "out of place",
      "birding",
      "hiking",
      "photo game",
    ]);
  });
});

describe("thingsToTryLine", () => {
  const line = (hobbies: number, puzzles: number, photos: number) =>
    thingsToTryLine([
      ...many(photos, "photos"),
      ...many(hobbies, "hobby"),
      ...many(puzzles, "puzzle"),
    ]);

  it("counts each group on its own", () => {
    expect(line(6, 5, 1)).toBe("6 hobbies, 5 daily puzzles and a photo game");
    expect(line(6, 5, 2)).toBe("6 hobbies, 5 daily puzzles and 2 photo games");
  });

  it("leaves out a group with nothing in it", () => {
    expect(line(6, 5, 0)).toBe("6 hobbies and 5 daily puzzles");
    expect(line(1, 1, 0)).toBe("1 hobby and a daily puzzle");
    expect(line(6, 0, 0)).toBe("6 hobbies");
  });
});

// A merge once dropped a game from the page while its card stayed up, so the
// page was live with nothing on it (2026-12-24).
describe("the hobby page", () => {
  const page = readFileSync("src/pages/hobbies/[slug].astro", "utf8");
  const dir = "src/content/hobbies/";
  const islands = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(dir + f, "utf8")).interactive)
    .filter(Boolean) as string[];

  it.each(islands)("mounts %s", (name) => {
    expect(page).toContain(`interactive === "${name}"`);
  });
});
