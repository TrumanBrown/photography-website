import { describe, expect, it } from "vitest";
import { tierFor } from "./day-list-reveal";
import {
  TIER_RGB,
  TIER_SQUARE,
  entryFraction,
  km,
  kmToBox,
  planForTier,
} from "./pixel-game";

describe("planForTier", () => {
  it("plays each tier at the pace Narrow nature gives it", () => {
    for (const tier of [0, 1, 2, 3, 4]) {
      expect(planForTier(tier).tier).toBe(tier);
    }
    // Out of range rounds to the nearest end.
    expect(planForTier(9).tier).toBe(4);
    expect(planForTier(-2).tier).toBe(0);
  });

  it("matches the km tiers' colours and squares one for one", () => {
    expect(TIER_RGB.day).toHaveLength(5);
    expect(TIER_RGB.night).toHaveLength(5);
    expect(TIER_SQUARE).toHaveLength(5);
    expect(tierFor(0)).toBe(4);
  });
});

describe("km and boxes", () => {
  const box = { w: -122, e: -121, s: 46, n: 47 };

  it("measures a degree of latitude as about 111 km", () => {
    expect(km({ lon: 0, lat: 0 }, { lon: 0, lat: 1 })).toBeCloseTo(111.2, 0);
  });

  it("counts a pin inside the box as no distance at all", () => {
    expect(kmToBox({ lon: -121.5, lat: 46.5 }, box)).toBe(0);
    expect(kmToBox({ lon: -121.5, lat: 48 }, box)).toBeCloseTo(111.2, 0);
  });

  it("stops the line where it enters the box", () => {
    const pin = { lon: -121.5, lat: 49 };
    const to = { lon: -121.5, lat: 46.5 };
    expect(entryFraction(pin, to, box)).toBeCloseTo(0.8, 6);
    expect(entryFraction(to, to, box)).toBe(0);
  });
});
