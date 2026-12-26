import { describe, expect, it } from "vitest";
import { FISH, PIECES, fishAt, shrink, type Pixels } from "./aquarium-art";
import { scape, type Placed } from "./aquarium-scape";
import { SPECIES } from "./aquarium-species";

/** The grid on a desktop, his own window, an iPhone and a full screen. */
const FRAMES = [
  [552, 231],
  [688, 288],
  [268, 167],
  [800, 330],
] as const;
const SIZES = Array.from({ length: 15 }, (_, i) => 5 + i * 5);

const name = (p: Placed) => `${p.layer} ${p.piece} ${p.flip} ${p.dim}`;

describe("scape", () => {
  it("only ever adds to the tank as it gets bigger", () => {
    for (const [w, h] of FRAMES) {
      let before: string[] = [];
      for (const gallons of SIZES) {
        const now = scape(gallons, w, h).pieces.map(name);
        const left = [...now];
        for (const piece of before) {
          expect(left, `${piece} at ${gallons} gal`).toContain(piece);
          left.splice(left.indexOf(piece), 1);
        }
        before = now;
      }
      expect(before.length).toBeGreaterThan(scape(10, w, h).pieces.length);
    }
  });

  it("draws the same tank the same way every time", () => {
    expect(scape(40, 552, 231)).toEqual(scape(40, 552, 231));
  });

  it("makes the rock smaller in a bigger tank and keeps it in the frame", () => {
    for (const [w, h] of FRAMES) {
      const rocks = SIZES.map((g) =>
        scape(g, w, h).pieces.find((p) => p.piece === "rock")!,
      );
      rocks.forEach((rock, i) => {
        if (i) expect(rock.k).toBeLessThanOrEqual(rocks[i - 1].k);
        const wide = PIECES.rock[2] * rock.k;
        expect(rock.x - wide / 2).toBeGreaterThan(0);
        expect(rock.x + wide / 2).toBeLessThan(w);
      });
    }
  });

  it("keeps everything on the gravel under the surface", () => {
    for (const [w, h] of FRAMES)
      for (const gallons of SIZES)
        for (const p of scape(gallons, w, h).pieces)
          if (p.layer !== "top")
            expect(
              p.y - PIECES[p.piece][3] * p.k,
              `${name(p)} at ${gallons}`,
            ).toBeGreaterThan(-4);
  });
});

describe("the pictures", () => {
  /** A 40 x 20 orange block in the middle of a 60 x 30 sheet. */
  const sheet: Pixels = {
    data: new Uint8ClampedArray(60 * 30 * 4),
    width: 60,
    height: 30,
  };
  for (let y = 5; y < 25; y++)
    for (let x = 10; x < 50; x++)
      sheet.data.set([230, 120, 40, 255], (y * 60 + x) * 4);
  const spans = (from: number, long: number, n: number) =>
    Array.from(
      { length: n },
      (_, i) => [from + (i * long) / n, from + ((i + 1) * long) / n] as const,
    );

  it("shrinks without losing or growing the shape, and lines it outside", () => {
    const bare = shrink(sheet, spans(0, 60, 24), spans(0, 30, 12), {
      own: true,
    });
    const lined = shrink(sheet, spans(0, 60, 24), spans(0, 30, 12), {
      own: true,
      line: true,
    });
    const solid = (a: Pixels) =>
      a.data.filter((v, i) => i % 4 === 3 && v === 255).length;
    expect([bare.width, bare.height]).toEqual([26, 14]);
    expect(solid(bare)).toBe(16 * 8);
    // One pixel more all round, corners left off.
    expect(solid(lined)).toBe(16 * 8 + 2 * (16 + 8));
  });

  it("has a fish for every species in the picker", () => {
    for (const s of SPECIES) expect(FISH[s.id], s.id).toBeDefined();
    expect(Object.keys(FISH)).toHaveLength(SPECIES.length);
  });

  it("folds a tail without moving the nose", () => {
    const [x, y, w, h] = FISH["neon-tetra"];
    const wide: Pixels = {
      data: new Uint8ClampedArray((x + w) * (y + h) * 4).fill(255),
      width: x + w,
      height: y + h,
    };
    const still = fishAt(wide, "neon-tetra", 40);
    const beat = fishAt(wide, "neon-tetra", 40, 0.66);
    expect(beat.width).toBe(still.width);
    const row = (a: Pixels) => {
      const at = Math.floor(a.height / 2) * a.width * 4;
      return Array.from(
        { length: a.width },
        (_, i) => a.data[at + i * 4 + 3] > 0,
      );
    };
    expect(row(beat).lastIndexOf(true)).toBe(row(still).lastIndexOf(true));
    expect(row(beat).indexOf(true)).toBeGreaterThan(row(still).indexOf(true));
  });
});
