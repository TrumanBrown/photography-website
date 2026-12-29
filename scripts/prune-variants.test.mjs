import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX,
  MIN_AGE_DAYS,
  MIN_IN_USE,
  parseArgs,
  refusal,
  staleVariants,
} from "./prune-variants.mjs";

const now = Date.parse("2027-01-10T00:00:00Z");
const daysAgo = (n) => new Date(now - n * 24 * 60 * 60 * 1000);
const inUse = Array.from({ length: MIN_IN_USE }, (_, i) => `used-${i}.webp`);
const stored = inUse.map((name) => ({
  name,
  size: 1,
  lastModified: daysAgo(90),
}));

describe("staleVariants", () => {
  it("takes old images no page uses, and nothing else", () => {
    const blobs = [
      { name: "in-use.webp", lastModified: daysAgo(90) },
      { name: "old.webp", lastModified: daysAgo(MIN_AGE_DAYS + 1) },
      {
        name: "a-preview-may-use-it.webp",
        lastModified: daysAgo(MIN_AGE_DAYS - 1),
      },
    ];
    expect(
      staleVariants(blobs, ["in-use.webp"], now).map((b) => b.name),
    ).toEqual(["old.webp"]);
  });
});

describe("refusal", () => {
  it("lets an ordinary cleanup through", () => {
    expect(
      refusal({ inUse, blobs: stored, stale: [{}], max: DEFAULT_MAX }),
    ).toBe("");
  });

  it("stops when the build's list is short", () => {
    const short = inUse.slice(1);
    expect(
      refusal({ inUse: short, blobs: stored, stale: [], max: DEFAULT_MAX }),
    ).toMatch(/only/);
  });

  it("stops when storage is missing an image the build uses", () => {
    const blobs = stored.slice(1);
    expect(refusal({ inUse, blobs, stale: [], max: DEFAULT_MAX })).toMatch(
      /aren't in storage/,
    );
  });

  it("stops at the limit", () => {
    const stale = Array.from({ length: 3 }, () => ({}));
    expect(refusal({ inUse, blobs: stored, stale, max: 2 })).toMatch(
      /over the limit/,
    );
  });
});

describe("parseArgs", () => {
  it("deletes only when asked", () => {
    expect(parseArgs([])).toEqual({ apply: false, max: DEFAULT_MAX });
    expect(parseArgs(["--apply", "--max", "25000"])).toEqual({
      apply: true,
      max: 25000,
    });
  });

  it("won't guess at a limit it can't read", () => {
    expect(() => parseArgs(["--max", "lots"])).toThrow();
  });
});
