import { describe, expect, it } from "vitest";
import { inside } from "./draw-piece";

const pic = { width: 2400, height: 1500 };
/** What Safari checks before it draws a piece of an ImageBitmap. */
const drawn = ([x, y, w, h]: number[]) => {
  const f = Math.fround;
  return (
    x >= 0 &&
    y >= 0 &&
    f(f(x) + f(w)) <= pic.width &&
    f(f(y) + f(h)) <= pic.height
  );
};

describe("a piece of a picture", () => {
  it("leaves one that fits alone", () => {
    expect(inside(pic, [0, 0, 2400, 1500, 5, 6, 700, 400])).toEqual([
      0, 0, 2400, 1500, 5, 6, 700, 400,
    ]);
    expect(inside(pic, [10, 20, 100, 50, 0, 0, 200, 100])).toEqual([
      10, 20, 100, 50, 0, 0, 200, 100,
    ]);
  });

  it("is always one Safari will draw", () => {
    for (let w = 300; w < 2000; w += 7) {
      const s = w / 2400;
      const h = Math.round(w * 0.625);
      for (const at of [0, 0.3, 1]) {
        const long = Math.min(2400, 380 / s);
        const part = inside(pic, [
          (2400 - long) * at,
          0,
          long,
          h / s,
          0,
          0,
          w,
          h,
        ])!;
        expect(drawn(part), `${w} px, ${at}`).toBe(true);
      }
    }
  });

  it("moves what's left to where it would have been", () => {
    const [sx, , sw, , dx, , dw] = inside(
      pic,
      [-100, 0, 400, 100, 0, 0, 800, 200],
    )!;
    expect([sx, sw, dx, dw]).toEqual([0, 300, 200, 600]);
  });

  it("is nothing when it's all outside", () => {
    expect(inside(pic, [2500, 0, 50, 50, 0, 0, 1, 1])).toBeNull();
  });
});
