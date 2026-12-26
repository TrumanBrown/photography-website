import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { HULL, fold, step } from "./car";
import {
  pilot,
  putBack,
  shareText,
  startDrive,
  tick,
  type Drive,
  type Happened,
} from "./drive";
import { START, headingAt, heightAt, roadPoint } from "./road";
import { makeTerrain, type Terrain } from "./terrain";

let ground: Terrain;
beforeAll(async () => {
  const px = async (n: string) => {
    const { data, info } = await sharp(`public/trollstigen/v1/${n}.webp`)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { w: info.width, h: info.height, d: data };
  };
  ground = makeTerrain(await px("near"), await px("far"), await px("roadside"));
});
const seeded = (seed: number) => {
  let r = seed;
  return () => (r = (r * 16807) % 2147483647) / 2147483647;
};
function play(
  g: Drive,
  how: (g: Drive) => ReturnType<typeof pilot>,
  seconds: number,
  dt = 1 / 60,
) {
  const news: Happened[] = [];
  for (let t = 0; t < seconds && !g.done; t += dt) {
    news.push(...tick(g, ground, how(g), dt));
    expect(
      Number.isFinite(g.car.p[0] + g.car.p[2] + g.car.w[0] + g.car.f[0]),
    ).toBe(true);
    // It never ends up under the mountain.
    expect(g.car.p[2]).toBeGreaterThan(
      ground.height(g.car.p[0], g.car.p[1]) - 1.5,
    );
  }
  return news;
}
const off = { gas: 0, brake: 0, steer: 0, hand: false };

describe("the car", () => {
  it("stands still on its wheels at the start", () => {
    const g = startDrive(ground, () => 0.5);
    play(g, () => off, 3);
    expect(g.car.wheels.every((w) => w.on)).toBe(true);
    expect(Math.hypot(...g.car.v)).toBeLessThan(0.1);
    expect(Math.abs(g.s - START)).toBeLessThan(0.5);
    expect(g.time).toBe(0);
  });

  it("goes, brakes, and backs up", () => {
    const g = startDrive(ground, () => 0.5);
    play(g, (d) => ({ ...pilot(d, ground), gas: 1, brake: 0 }), 2.5);
    expect(g.car.speed).toBeGreaterThan(7);
    play(g, (d) => ({ ...pilot(d, ground), gas: 0, brake: 1 }), 1.4);
    play(g, () => ({ ...off, brake: 1 }), 2);
    expect(g.car.speed).toBeLessThan(-1);
  });

  it("goes over the edge if nobody steers, tumbles down, and can be put back", () => {
    const g = startDrive(ground, () => 0.5);
    const [x, y] = roadPoint(3300, 0.5);
    Object.assign(g.car.p, [x, y, heightAt(3300) + 0.5]);
    const h = headingAt(3300) + Math.PI / 2;
    // Pointed at the drop, foot down.
    Object.assign(g.car, {
      f: [Math.cos(h), Math.sin(h), 0],
      r: [Math.sin(h), -Math.cos(h), 0],
      u: [0, 0, 1],
      v: [Math.cos(h) * 9, Math.sin(h) * 9, 0],
    });
    const news = play(g, () => ({ ...off, gas: 1 }), 40);
    expect(news.some((n) => n.type === "over")).toBe(true);
    const down = g.fall ? g.fall.from - g.fall.low : g.drop;
    expect(down).toBeGreaterThan(20);
    putBack(g, ground);
    // It may land on a lower stretch and go over again.
    expect(g.falls).toBeGreaterThanOrEqual(1);
    expect(g.drop).toBeGreaterThan(20);
    expect(g.on).toBe(true);
    play(g, () => off, 1);
    expect(g.car.u[2]).toBeGreaterThan(0.9);
  });

  it("folds where it's hit, stays folded, and only so far", () => {
    const g = startDrive(ground, () => 0.5);
    // Nose first off a drop, onto the valley floor.
    const [x, y] = roadPoint(START, 0);
    g.car.p = [x, y, ground.height(x, y) + 9];
    Object.assign(g.car, { f: [0, 0, -1], u: [1, 0, 0], r: [0, -1, 0] });
    for (let t = 0; t < 720; t++) step(g.car, ground, off, 1 / 240);
    const nose = HULL[1][1] - g.car.hull[1][1];
    expect(nose).toBeGreaterThan(0.1);
    expect(nose).toBeLessThan(0.5);
    expect(g.car.dents.length).toBeGreaterThan(0);
    // The back of it isn't touched by a blow to the front.
    const first = g.car.dents[0];
    expect(first.at[1]).toBeGreaterThan(1);
    expect(first.by[1]).toBeLessThan(0);
    for (let k = 0; k < 40; k++)
      fold(g.car, 1, [-g.car.f[0], -g.car.f[1], -g.car.f[2]], 30);
    expect(HULL[1][1] - g.car.hull[1][1]).toBeLessThan(0.75);
    // It keeps its dents when it's put back, and gets straight wheels.
    const hull = g.car.hull[1][1];
    putBack(g, ground);
    expect(g.car.hull[1][1]).toBe(hull);
    expect(g.car.bent).toEqual([0, 0, 0, 0]);
  });

  it("doesn't dent in ordinary driving", () => {
    const g = startDrive(ground, () => 0.5);
    play(g, (d) => pilot(d, ground), 20);
    expect(Math.max(...g.car.folded)).toBe(0);
  });

  it("handles the same at 30 and 120 frames a second", () => {
    const [a, b] = [30, 120].map((fps) => {
      const g = startDrive(ground, () => 0.5);
      play(g, (d) => pilot(d, ground), 12, 1 / fps);
      return g.s;
    });
    expect(Math.abs(a - b)).toBeLessThan(6);
  });

  it("keeps out of the ground however it's dropped", () => {
    const random = seeded(7);
    for (let i = 0; i < 12; i++) {
      const g = startDrive(ground, random);
      g.car.p = [200 + random() * 1200, 300 + random() * 1300, 0];
      g.car.p[2] = ground.height(g.car.p[0], g.car.p[1]) + 12;
      g.car.w = [random() * 8 - 4, random() * 8 - 4, random() * 8 - 4];
      for (let t = 0; t < 1400; t++) step(g.car, ground, off, 1 / 240);
      expect(g.car.p[2]).toBeGreaterThan(
        ground.height(g.car.p[0], g.car.p[1]) - 0.6,
      );
    }
  });
});

describe("driving up Trollstigen", () => {
  it.each([3, 4242, 99991])(
    "gets a careful driver to the top past every truck (%i)",
    (seed) => {
      const g = startDrive(ground, seeded(seed));
      const news = play(g, (d) => pilot(d, ground), 900);
      expect(g.done).toBe(true);
      expect(g.passed).toBe(g.trucks.length);
      expect(g.falls).toBe(0);
      expect(
        news.filter((n) => n.type === "bend").length,
      ).toBeGreaterThanOrEqual(9);
      expect(g.time).toBeGreaterThan(150);
      expect(g.time).toBeLessThan(560);
    },
    60000,
  );

  it("never leaves you stuck behind a truck if you just sit there in the middle", () => {
    const g = startDrive(ground, seeded(12));
    play(
      g,
      (d) =>
        d.trucks.some(
          (t) =>
            ["coming", "backing"].includes(t.state) &&
            t.s > d.s &&
            t.s - d.s < 60,
        )
          ? { ...off, brake: d.car.speed > 0.5 ? 1 : 0, hand: true }
          : pilot(d, ground, -0.2),
      1200,
    );
    expect(g.passed).toBeGreaterThan(0);
  }, 60000);

  it("shares one plain line", () => {
    expect(
      shareText({ time: 1, passed: 5, falls: 2, drop: 200 }, "4:12", "u"),
    ).toBe(
      "Drove up Trollstigen in 4:12 and met 5 trucks. Went over the edge 2 times, 656 ft at the worst.\nu",
    );
  });
});
