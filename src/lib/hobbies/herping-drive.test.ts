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
import { SPECIES } from "./herping-species";
import { at as cutouts } from "./night/animals.json";
import * as night from "./night/road";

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

/* The 3D road (night/road.ts), which the dots above stand in for. */
describe("the 3D road", () => {
  // Hobby-pages lesson 9 again: the light has to bring the eyes up, not put
  // them out.
  it("shines eyes brightest in the middle of the beam", () => {
    const v = night.view(1104, 562, 0, 1);
    const at = { x: 400, y: 300 };
    const shine = (dx: number) => night.shineAt(v, at, 40, 30, at.x + dx, at.y);
    expect(shine(0)).toBe(1);
    for (let dx = 0; dx < 500; dx += 40)
      expect(shine(dx + 40)).toBeLessThanOrEqual(shine(dx) + 1e-9);
    // In the low beams, a glint far past where they light the road.
    expect(night.lampsAt(0, 62)).toBe(0);
    expect(night.shineAt(v, { x: 0, y: 560 }, 0, 62, 600, 250)).toBeGreaterThan(
      0.3,
    );
  });

  it("follows the real road without a jump", () => {
    const far = (night.POINTS - 2) * 4;
    for (let z = 0; z < 7300; z += 41) {
      const a = night.pathFrom(z, 1);
      const b = night.pathFrom(z + 0.05, 1);
      expect(Math.abs(a[far] - b[far])).toBeLessThan(0.6);
      expect(Math.abs(a[far + 1] - b[far + 1])).toBeLessThan(0.1);
    }
  });

  it("plants nothing on the road, and the same stretch every time", () => {
    for (let t = 0; t < 24; t++) {
      const { limbA, limbB, limbC, bough, ...ground } = night.plant(t, 2);
      const over = [limbA, limbB, limbC, bough].flat();
      expect(over.every((p) => p.h > 1.5)).toBe(true);
      for (const one of Object.values(ground).flat())
        expect(Math.abs(one.d)).toBeGreaterThan(night.HALF);
    }
    expect(night.plant(5, 2)).toEqual(night.plant(5, 2));
    expect(night.plant(5, 3)).not.toEqual(night.plant(5, 2));
  });

  // Nothing may be in the car's way as its front goes by.
  it.each(["salamander", "frog", "toad", "lizard"])(
    "never runs over a %s",
    (kind) => {
      for (let seed = 1; seed <= 300; seed++) {
        const a: night.Gait = {
          x: -3 + ((seed * 37) % 60) / 10,
          dir: seed % 2 ? 1 : -1,
          speed: 0.08 + ((seed * 13) % 20) / 100,
          seed: seed * 7919,
        };
        // Some turn up close, with the car already going.
        let ahead = seed % 5 ? 70 : 14;
        let speed = night.CRUISE;
        const dt = 1 / 60;
        for (let t = 0; t < 120 && ahead > 0; t += dt) {
          night.walkOn(a, kind, ahead, speed, dt);
          const on = [{ d: a.x, dir: a.dir, ahead }];
          speed = night.easeTo(speed, night.paceFor(on), dt);
          ahead -= speed * dt;
          if (ahead < 2.4)
            expect(a.x < 0.5 || a.x > 2.4, `${seed} at ${a.x}`).toBe(true);
        }
        // And the car gets past in the end.
        expect(ahead, `${seed} at ${a.x}`).toBeLessThanOrEqual(0);
      }
    },
  );

  it("has a cutout of every species, from a photo that needs no credit", () => {
    for (const { id } of SPECIES) {
      const c = cutouts[id as keyof typeof cutouts];
      expect(c, id).toBeTruthy();
      for (const k of c.eye) expect(k > 0 && k < 1, id).toBe(true);
      // His standing rule for a toy's artwork (stipple-plates, Rules).
      expect(["his own", "CC0", "public domain"], id).toContain(c.license);
      expect(c.source, id).toMatch(/^https:/);
    }
  });
});
