import { join } from "node:path";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { buffersOf, layGround, type Groundwork } from "./groundwork";
import { N, STEP, headingAt, roadPoint } from "./road";
import road from "./road.json";
import { makeTerrain, type Terrain } from "./terrain";

const px = async (name: string) => {
  const { data, info } = await sharp(
    join(process.cwd(), `public/trollstigen/v${road.v}/${name}.webp`),
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, d: new Uint8Array(data) };
};
let ground: Terrain;
let laid: Groundwork;
beforeAll(async () => {
  const [near, far, strip] = await Promise.all(
    ["near", "far", "roadside"].map(px),
  );
  ground = makeTerrain(near, far, strip);
  laid = layGround(near, far, strip, false);
});

describe("where the road is", () => {
  /** Every point of the road looked at, with no squares to go wrong. */
  const slowly = (x: number, y: number) => {
    let [best, at] = [26 * 26, -1];
    for (let i = 0; i < N; i++) {
      const m = (road.x[i] - x) ** 2 + (road.y[i] - y) ** 2;
      if (m < best) [best, at] = [m, i];
    }
    if (at < 0) return null;
    const h = headingAt(at * STEP);
    const [dx, dy] = [x - road.x[at], y - road.y[at]];
    return {
      s: at * STEP + dx * Math.cos(h) + dy * Math.sin(h),
      d: dx * Math.sin(h) - dy * Math.cos(h),
    };
  };

  it("finds the nearest point anywhere near the road", () => {
    for (let i = 0; i < N; i += 7)
      for (const off of [-23, -9, -2, 0, 3, 11, 23]) {
        const [x, y] = roadPoint(i * STEP, off);
        const [got, want] = [ground.onRoad(x, y), slowly(x, y)];
        expect(got?.d).toBeCloseTo(want!.d, 9);
      }
  });

  it("says no off it, off the map and far away", () => {
    for (const [x, y] of [
      [5, 5],
      [-900, 40],
      [road.box.w - 5, road.box.h - 5],
      [1e6, -1e6],
      [Math.min(...road.x) - 40, road.y[0]],
    ])
      expect(ground.onRoad(x, y)).toBeNull();
  });
});

describe("the mountain, worked out", () => {
  it("stands every stone and tree on the ground, clear of the road", () => {
    const { poses } = laid.lying;
    for (let o = laid.guards.length * 16; o < poses.length; o += 16) {
      const [x, y, z] = poses.subarray(o + 12, o + 15);
      expect(Math.abs(z - ground.height(x, y))).toBeLessThan(0.2);
      const on = ground.onRoad(x, y);
      if (on) expect(Math.abs(on.d)).toBeGreaterThan(6.9);
    }
  });

  it("gives each far block of trees to squares it really covers", () => {
    const small = laid.crowds.filter((c) => c.block !== undefined);
    expect(small.length).toBeGreaterThan(20);
    for (const c of small) expect(laid.crowds[c.block!].what).toBe("wood");
  });

  it("only points at corners that are there", () => {
    for (const { p, patches } of [laid.walls, laid.strip])
      for (const { index } of patches) {
        let most = 0;
        for (const i of index) most = Math.max(most, i);
        expect(most).toBeLessThan(p.length / 3);
      }
  });

  it("hands over every array once", () => {
    const all = buffersOf(laid);
    expect(all.size).toBeGreaterThan(20);
    expect(all.has(laid.raw.buffer as ArrayBuffer)).toBe(true);
    expect(all.has(laid.crowds[0].poses.buffer as ArrayBuffer)).toBe(true);
  });

  it("puts out fewer things where the machine is slow", async () => {
    const [near, far, strip] = await Promise.all(
      ["near", "far", "roadside"].map(px),
    );
    const lite = layGround(near, far, strip, true);
    expect(lite.lying.tones.length).toBeLessThanOrEqual(
      laid.lying.tones.length,
    );
    expect(lite.solid.length).toBeLessThan(laid.solid.length);
  });
});
