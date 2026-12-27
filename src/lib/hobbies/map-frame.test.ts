import { describe, expect, it, vi } from "vitest";
import type { WorldMap } from "./day-list-map";
import { PALETTES } from "./day-list-pixel";
import { createMapFrames } from "./map-frame";

const W = 6;
const H = 4;
const P = PALETTES.day;

/** A canvas of open sea with land from column `from` on. */
function canvas(from: number) {
  const read = vi.fn(() => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const g = i % W >= from ? 140 : 0;
      data.set([g, g, g, 255], i * 4);
    }
    return { data } as ImageData;
  });
  return {
    read,
    ctx: {
      canvas: { width: W, height: H },
      getImageData: read,
    } as unknown as CanvasRenderingContext2D,
  };
}

const map = {
  width: W,
  height: H,
  worldWidth: W,
  project: () => ({ x: 0, y: 99 }),
  unproject: (x: number) => ({ lon: x ? 1 : 2, lat: x ? 2 : 1 }),
} as unknown as WorldMap;

describe("the map's kept frame", () => {
  it("starts each frame clean, without reading or painting the map again", () => {
    const under = vi.fn();
    const frame = createMapFrames(under);
    const { ctx, read } = canvas(3);
    const first = frame(ctx, map, P, false).f;
    const clean = Array.from(first.d);
    first.d.fill(9);
    expect(Array.from(frame(ctx, map, P, true).f.d)).toEqual(clean);
    expect(read).toHaveBeenCalledTimes(1);
    expect(under).toHaveBeenCalledTimes(1);
  });

  it("takes the new map once something under the game has changed", () => {
    const frame = createMapFrames();
    const before = Array.from(frame(canvas(3).ctx, map, P, false).f.d);
    const { ctx } = canvas(1);
    const after = Array.from(frame(ctx, map, P, false).f.d);
    expect(after).not.toEqual(before);
    expect(Array.from(frame(ctx, map, P, true).f.d)).toEqual(after);
  });
});
