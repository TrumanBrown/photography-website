import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  across,
  bendAhead,
  buildTile,
  camera,
  critterArt,
  DITCH,
  eyeshine,
  FERNS,
  LIMBS,
  overCrest,
  parseDrive,
  project,
  rise,
  ROAD,
  spotDistance,
  TRUNKS,
} from "./herping-drive";

const load = (name: string) => {
  const b = readFileSync(
    fileURLToPath(
      new URL(`../../assets/hobbies/herping/${name}`, import.meta.url),
    ),
  );
  return parseDrive(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

describe("the roadside props", () => {
  const props = load("herping-drive-dark.bin");

  it("has every one the road asks for", () => {
    expect(props?.map((p) => p.name)).toEqual(
      expect.arrayContaining([...FERNS, ...TRUNKS, ...DITCH, ...LIMBS]),
    );
  });

  it("keep every dot inside its drawing, smallest size first", () => {
    for (const prop of props!) {
      expect(prop.mask.length).toBe(prop.maskW * prop.maskH);
      for (let k = 1; k < prop.sizes.length; k++)
        expect(prop.sizes[k].h).toBeGreaterThan(prop.sizes[k - 1].h);
      for (const s of prop.sizes) {
        expect(s.n).toBeGreaterThan(10);
        for (let i = 0; i < s.n; i += 37) {
          expect(s.x[i]).toBeLessThanOrEqual(s.w);
          expect(s.y[i]).toBeLessThanOrEqual(s.h);
        }
      }
    }
  });

  it("rejects anything that isn't a drive file", () => {
    expect(
      parseDrive(new TextEncoder().encode("<html>404</html>").buffer),
    ).toBeNull();
  });
});

describe("the road", () => {
  const props = [{ name: "fern" }, { name: "fir" }, { name: "bough" }];

  // The car drives through the same stretch for several seconds, and it's
  // rebuilt whenever it comes back into range, so it has to come out the same.
  it("is the same stretch each time it's built, and another after New road", () => {
    const a = buildTile(7, 1, props);
    const b = buildTile(7, 1, props);
    const c = buildTile(7, 2, props);
    expect(Array.from(a.marks)).toEqual(Array.from(b.marks));
    expect(a.placed).toEqual(b.placed);
    expect(a.canopy).toEqual(b.canopy);
    expect(Array.from(c.marks)).not.toEqual(Array.from(a.marks));
  });

  it("keeps ferns and trees off the road", () => {
    for (let t = 0; t < 30; t++)
      for (const p of buildTile(t, 1, props).placed)
        expect(Math.abs(p.x)).toBeGreaterThan(ROAD.half);
  });
});

describe("an animal's drawing", () => {
  // The drive keeps every outline dot of a far animal so it keeps its shape.
  it("lists its outline first, then the inside", () => {
    for (const kind of ["salamander", "frog", "snake"] as const) {
      const art = critterArt(kind, 64, 0.6, 3);
      expect(art.rim).toBeGreaterThan(20);
      expect(art.rim * 3).toBeLessThan(art.dots.length);
    }
  });
});

// Hobby-pages lesson 9: eyeshine once vanished when the light hit the
// animal. It has to be brightest with the beam on it.
describe("eyeshine", () => {
  it("is brightest where the spotlight is, with a glint past its rim", () => {
    const c = camera(1104, 562, 0);
    const beam = { x: 400, y: 330 };
    const at = (dx: number) => eyeshine(c, beam, 2, 30, beam.x + dx, beam.y);
    expect(at(0)).toBe(1);
    const steps = [0, 40, 80, 120, 160, 200, 260, 320];
    for (let i = 1; i < steps.length; i++)
      expect(at(steps[i])).toBeLessThanOrEqual(at(steps[i - 1]) + 1e-9);
    let x = 0;
    while (spotDistance(c, beam, beam.x + x, beam.y) < 1.2) x += 2;
    expect(at(x)).toBeGreaterThan(0.1);
  });
});

describe("the bends", () => {
  it("goes round for ever without a jump", () => {
    for (let z = 0; z < 7300; z += 37) {
      const a = bendAhead(z, 1);
      const b = bendAhead(z + 0.05, 1);
      // A frame's drive moves the road ahead by very little.
      expect(Math.abs(a.dx[60] - b.dx[60])).toBeLessThan(0.5);
      expect(Math.abs(a.dh[60] - b.dh[60])).toBeLessThan(0.1);
      expect(Math.abs(a.look)).toBeLessThan(0.8);
    }
  });

  it("puts the road where the dots, the animals and a tap all agree", () => {
    const c = camera(900, 560, 400, 2);
    for (const dz of [3, 12, 40, 80]) {
      const p = project(c, 1, 0, c.z + dz);
      expect(p.x).toBeCloseTo(c.cx + across(c, 1, dz) * (c.f / dz), 4);
      expect(p.y).toBeCloseTo(
        c.horizon + ((ROAD.camH - rise(c, dz)) * c.f) / dz,
        4,
      );
    }
  });

  it("hides what's over a crest and nothing in front of it", () => {
    let hidden = 0;
    for (let z = 0; z < 7000; z += 60) {
      const c = camera(900, 560, z, 1);
      expect(overCrest(c, project(c, 0, 0, z + 4).y, 4)).toBe(false);
      if (overCrest(c, project(c, 0, 0, z + 90).y, 90)) hidden++;
    }
    expect(hidden).toBeGreaterThan(0);
  });

  it("is straight and flat without a road", () => {
    const c = camera(900, 560, 0);
    expect([c.cx, across(c, ROAD.camX, 50), rise(c, 50)]).toEqual([450, 0, 0]);
  });
});
