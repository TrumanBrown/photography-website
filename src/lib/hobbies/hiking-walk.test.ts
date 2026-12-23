import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import hiking from "../../content/hobbies/hiking.json";
import {
  CORE,
  EDGE,
  HIKER,
  drawHiker,
  layGround,
  paintGround,
  type Walk,
} from "./hiking-scene";
import { printBox } from "./hiking-postcard";
import { feetText, reached, shortCaption, step, stopAt } from "./hiking-walk";
import data from "./hiking-walks.json";

const walks = data.walks as unknown as Walk[];

describe("the walks", () => {
  it.each(walks.map((w) => [w.id, w] as const))("%s can be walked", (_, w) => {
    expect(hiking.trails.hikes.map((h) => h.session)).toContain(w.session);
    expect(existsSync(`public${w.view}`)).toBe(true);
    expect(w.stops.map((s) => s.at)).toEqual(
      [...w.stops.map((s) => s.at)].sort((a, b) => a - b),
    );
    expect(w.stops.every((s) => s.at > 0 && s.at <= 1)).toBe(true);
    expect(w.stops.map((s) => s.photo)).toContain(w.front);
    // No step in the land a hiker couldn't take.
    const g = layGround(w);
    for (let x = EDGE; x < EDGE + CORE; x++)
      expect(Math.abs(g.y[x + 1] - g.y[x])).toBeLessThan(2.2);
  });

  it("says nothing about miles or gain, which are Truman's to give", () => {
    const page = readFileSync("src/components/hobbies/PixelHike.astro", "utf8");
    expect(page).not.toMatch(/\bmiles?\b|\bgain\b/i);
  });
});

describe("walking", () => {
  const stops = [{ at: 0.1 }, { at: 0.5 }, { at: 1 }];
  it("stops at every photo and ends at the end, however slow the frames", () => {
    for (const ms of [4, 16, 400]) {
      let pos = 0;
      const met: number[] = [];
      for (let i = 0; i < 20000 && pos < 1; i++) {
        const next = step(stops, pos, ms);
        expect(next.pos).toBeGreaterThan(pos);
        pos = next.pos;
        if (next.stop !== null) met.push(next.stop);
      }
      expect([pos, met]).toEqual([1, [0, 1, 2]]);
    }
  });
  it("counts the photos passed and finds the one you've dragged to", () => {
    expect([0, 0.1, 0.49, 1].map((p) => reached(stops, p))).toEqual([
      0, 1, 1, 3,
    ]);
    expect([0.05, 0.105, 0.5].map((p) => stopAt(stops, p))).toEqual([
      null,
      0,
      1,
    ]);
  });
  it("reads heights in feet and drops only a place off a caption", () => {
    expect(feetText(1908)).toBe("6,260 ft");
    expect(shortCaption("Hoary marmot (Marmota caligata), Sauk Mountain")).toBe(
      "Hoary marmot (Marmota caligata)",
    );
    expect(shortCaption("Rocks, shrubs and trees")).toBe(
      "Rocks, shrubs and trees",
    );
  });
});

describe("the drawing", () => {
  it("paints every column of ground, once, in slices", () => {
    const w = walks[0];
    const g = layGround(w);
    const f = { W: g.W, H: g.H, d: new Uint8ClampedArray(g.W * g.H * 4) };
    const slices = [...paintGround(f, g, w, false)];
    expect(slices.length).toBeGreaterThan(20);
    for (let x = 0; x < g.W; x += 7)
      expect(f.d[((g.H - 1) * g.W + x) * 4 + 3]).toBe(255);
  });
  it("keeps his feet on the ground in every pose", () => {
    for (const pose of [0, 3, 6, "stand", "camera", "cheer"] as const) {
      const f = {
        W: HIKER.W,
        H: HIKER.H,
        d: new Uint8ClampedArray(HIKER.W * HIKER.H * 4),
      };
      drawHiker(f, pose, false);
      const rows = [...Array(HIKER.H).keys()].filter((y) =>
        f.d.slice(y * HIKER.W * 4, (y + 1) * HIKER.W * 4).some((v) => v),
      );
      expect(Math.max(...rows)).toBe(HIKER.foot);
      expect(Math.min(...rows)).toBeGreaterThanOrEqual(0);
    }
  });
  it("puts a whole photo on the postcard, tall or wide", () => {
    for (const size of [
      [6192, 4128],
      [4128, 6192],
      [3000, 700],
    ] as [number, number][]) {
      const b = printBox(size);
      expect(b.w / b.h).toBeCloseTo(size[0] / size[1], 1);
      expect(b.x - 26).toBeGreaterThan(700);
      expect(b.x + b.w + 26).toBeLessThan(2400);
      expect(b.y - 26).toBeGreaterThan(0);
      expect(b.y + b.h + 26).toBeLessThan(1330);
    }
  });
});
