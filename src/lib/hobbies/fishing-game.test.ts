import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layBank, paintBank, type Pixels } from "./fishing-bank";
import { BANKS, SMALL_RIVER, WATERS, viewUrl } from "./fishing-banks";
import {
  fightAt,
  fightTime,
  judge,
  lengthOf,
  odds,
  pickFish,
  planVisit,
  turnsAway,
} from "./fishing-game";
import { FISH } from "./fishing-species";
import watersJson from "./fishing-waters.json";

/** The same numbers every run. */
function dice(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
const none = new Set<string>();

describe("what bites", () => {
  it("lets every species be caught somewhere", () => {
    const all = new Set(Object.values(WATERS).flatMap((w) => w.species));
    expect(FISH.map((f) => f.id).filter((id) => !all.has(id))).toEqual([]);
  });

  it("only brings what lives in that water, the common ones most", () => {
    const rand = dice();
    const water = WATERS["lake-of-the-woods"];
    const got: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const id = pickFish(odds(water.species, 0.5, none, null), rand);
      got[id] = (got[id] ?? 0) + 1;
    }
    expect(Object.keys(got).sort()).toEqual([...water.species].sort());
    expect(got.walleye).toBeGreaterThan(got.muskellunge * 1.8);
    expect(got.muskellunge).toBeGreaterThan(got["lake-sturgeon"] * 1.8);
    expect(got["lake-sturgeon"]).toBeGreaterThan(60);
  });

  it("finds the deep ones further out", () => {
    const share = (far: number) => {
      const t = odds(WATERS["lake-minnetonka"].species, far, none, null);
      const all = t.reduce((s, [, w]) => s + w, 0);
      return t.find(([id]) => id === "walleye")![1] / all;
    };
    expect(share(1)).toBeGreaterThan(share(0.3) * 1.3);
  });

  it("has a muskie turn away more often than it takes, and nothing else", () => {
    const rand = dice();
    let away = 0;
    for (let i = 0; i < 1000; i++) if (turnsAway("muskellunge", rand)) away++;
    expect(away).toBeGreaterThan(520);
    expect(away).toBeLessThan(720);
    expect(turnsAway("walleye", () => 0)).toBe(false);
  });
});

describe("the press", () => {
  it("is on only while the rod tip is down", () => {
    expect(judge(-0.01, 1)).toBe("early");
    expect(judge(0, 1)).toBe("on");
    expect(judge(1, 1)).toBe("on");
    expect(judge(1.2, 1)).toBe("late");
  });

  it("gives a first bite, and anyone with motion turned down, longer", () => {
    const usual = planVisit("walleye", false, false).window;
    expect(usual).toBeGreaterThanOrEqual(0.9);
    expect(planVisit("walleye", true, false).window).toBeGreaterThan(usual);
    expect(planVisit("walleye", false, true).window).toBeGreaterThan(usual * 2);
  });

  it("never keeps anyone waiting more than a few seconds for a fish", () => {
    const rand = dice();
    for (let i = 0; i < 500; i++) {
      const v = planVisit(
        i % 2 ? "walleye" : "muskellunge",
        false,
        false,
        rand,
      );
      expect(v.wait + v.come + v.follow).toBeLessThan(6.5);
    }
  });
});

describe("the fight", () => {
  it("starts where it was hooked, ends at the bank and never jumps", () => {
    for (const { id } of FISH) {
      const time = fightTime(id);
      expect(time).toBeGreaterThan(1.3);
      expect(time).toBeLessThan(2.8);
      expect(fightAt(0, 1).along).toBeCloseTo(0, 2);
      expect(fightAt(1, 1).along).toBeCloseTo(1, 5);
      expect(fightAt(1, 1).down).toBeCloseTo(0, 5);
      let last = fightAt(0, 1).along;
      const steps = Math.round(time * 60);
      for (let i = 1; i <= steps; i++) {
        const { along } = fightAt(i / steps, 1);
        expect(Math.abs(along - last)).toBeLessThan(0.05);
        last = along;
      }
    }
  });

  it("draws a sturgeon much longer than a bluegill, and both big enough to see", () => {
    expect(lengthOf("white-sturgeon")).toBeGreaterThan(
      lengthOf("bluegill") * 2.8,
    );
    expect(lengthOf("bluegill", 0.86)).toBeGreaterThanOrEqual(19);
    expect(lengthOf("white-sturgeon")).toBeLessThanOrEqual(76);
  });
});

describe("the banks", () => {
  it("has one for every water, with its own view", () => {
    for (const id of Object.keys(WATERS)) {
      expect(BANKS[id], id).toBeTruthy();
      // Down among trees there's nothing across the water but more of them.
      if (BANKS[id].closed) continue;
      expect(viewUrl(id), id).toBeTruthy();
      expect(existsSync(`public${viewUrl(id)}`), id).toBe(true);
    }
  });

  it("keeps the small river off the map, with no view that could place it", () => {
    expect(watersJson.waters.some((w) => w.id === SMALL_RIVER.id)).toBe(false);
    expect(viewUrl(SMALL_RIVER.id)).toBeNull();
    expect(BANKS[SMALL_RIVER.id].closed).toBe(true);
    expect(Object.keys(SMALL_RIVER)).not.toContain("lat");
  });

  it.each([
    [179, 270],
    [368, 213],
    [660, 300],
  ])("fills a %i by %i frame with no holes", (W, H) => {
    for (const id of ["small-river", "lake-minnetonka"]) {
      const f: Pixels = { W, H, d: new Uint8ClampedArray(W * H * 4) };
      const lay = layBank(W, H, Boolean(BANKS[id].dock));
      for (const _ of paintBank(f, lay, BANKS[id], null, false));
      let holes = 0;
      for (let i = 3; i < f.d.length; i += 4) if (f.d[i] !== 255) holes++;
      expect(holes, id).toBe(0);
      expect(lay.horizon).toBeLessThan(lay.line);
      expect(lay.line).toBeLessThan(lay.bed);
    }
  });
});
