import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import data from "./how-high.json";
import views from "./how-high-views.json";
import { LAND } from "./real-view";

type View = {
  id: string;
  facing: string;
  kinds: string[];
  peaks: { name: string; ft: number; x: number; y: number; src: string }[];
};
const all = views.views as Record<string, View>;

describe("How high's real views", () => {
  it("has one for every daily spot, and none left over", () => {
    expect(Object.keys(all).sort()).toEqual(
      data.rounds.map((r) => r.id).sort(),
    );
  });

  it("doesn't name the place in the picture's address", () => {
    for (const v of Object.values(all)) expect(v.id).toMatch(/^[0-9a-f]{10}$/);
    expect(new Set(Object.values(all).map((v) => v.id)).size).toBe(
      data.rounds.length,
    );
  });

  it("draws ground below sea level as land", () => {
    const low = data.rounds.filter((r) => r.ft < 0);
    expect(low.length).toBeGreaterThan(0);
    // The kinds run from most of the picture to least.
    for (const r of low)
      expect([r.id, all[r.id].kinds[0]]).not.toContain("sea");
  });

  it("names each summit where the picture draws the skyline", async () => {
    for (const r of data.rounds) {
      const v = all[r.id];
      const { data: d, info } = await sharp(
        readFileSync(`public/how-high/v${views.v}/${v.id}.webp`),
      )
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height]).toEqual([views.width, views.height]);
      const kind = (x: number, y: number) =>
        d[(y * info.width + x) * info.channels] >> 5;
      for (const p of v.peaks) {
        // Land at the marker and only sky over it.
        expect([r.id, p.name, kind(p.x, p.y) > 0]).toEqual([
          r.id,
          p.name,
          true,
        ]);
        for (let y = 0; y < p.y; y++) expect(kind(p.x, y)).toBe(0);
        // The same summit has one height on the page.
        if (r.peak?.name === p.name) expect(p.ft).toBe(r.peak.ft);
      }
      for (const k of v.kinds) expect(Object.keys(LAND)).toContain(k);
      expect(v.kinds.length).toBeLessThanOrEqual(7);
    }
  }, 60_000);
});
