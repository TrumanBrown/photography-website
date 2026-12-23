import { describe, expect, it } from "vitest";
import geo from "./fishing-geo.json";
import sheet from "./fishing-sheet.json";
import waters from "./fishing-waters.json";
import { FISH } from "./fishing-species";
import { shrink } from "./fishing-sprites";

describe("the pixel fish", () => {
  it("has a drawing of every species on the page", () => {
    expect(Object.keys(sheet.fish).sort()).toEqual(
      FISH.map((f) => f.id).sort(),
    );
  });

  it("keeps the fish's shape and colours, with a dark line outside it", () => {
    // A red bar, 8 by 4, with nothing round it.
    const src = { width: 12, data: new Uint8ClampedArray(12 * 8 * 4) };
    for (let y = 2; y < 6; y++)
      for (let x = 2; x < 10; x++)
        src.data.set([204, 51, 0, 255], (y * 12 + x) * 4);
    const { data, w, h } = shrink(src, [2, 2, 8, 4], 4);
    // Half the size, with a pixel to spare each side for the line.
    expect([w, h]).toEqual([6, 5]);
    const at = (x: number, y: number) => [
      ...data.slice((y * w + x) * 4, (y * w + x) * 4 + 4),
    ];
    expect(at(1, 1)).toEqual([204, 51, 0, 255]);
    expect(at(4, 3)).toEqual([204, 51, 0, 255]);
    expect(at(0, 1)).toEqual([24, 34, 40, 255]);
    expect(at(0, 0)[3]).toBe(0);
  });
});

describe("the fishing maps", () => {
  it("puts every water on exactly one map", () => {
    const on = [...Object.values(geo.states), ...Object.values(geo.insets)]
      .flatMap((m) => m.markers.map((k) => k.id))
      .sort();
    expect(on).toEqual(waters.waters.map((w) => w.id).sort());
  });

  it("sits the fish around Seattle on their own water", () => {
    const { gw, gh, H, cells, markers } = geo.insets.seattle;
    const kind = Object.fromEntries(waters.waters.map((w) => [w.id, w.kind]));
    for (const m of markers) {
      const x = Math.floor((m.fx / 100) * gw);
      const y = Math.floor((m.fy / H) * gh);
      expect([m.id, cells[y * gw + x]]).toEqual([
        m.id,
        { lake: "2", river: "3", sound: "4" }[kind[m.id]],
      ]);
    }
  });
});
