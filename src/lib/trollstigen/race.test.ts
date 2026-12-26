import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { pilot, putBack, startDrive, tick } from "./drive";
import {
  apart,
  carAt,
  codeIn,
  linkFor,
  newRun,
  pack,
  record,
  unpack,
  whenAt,
  whereAt,
  type Run,
} from "./race";
import { FINISH, START } from "./road";
import { makeTerrain, type V3 } from "./terrain";

/** A whole drive up the real road, off the edge once, and where the car really was. */
let run: Run;
const seen: { t: number; p: V3; s: number; on: boolean }[] = [];
beforeAll(async () => {
  const px = async (n: string) => {
    const { data, info } = await sharp(`public/trollstigen/v1/${n}.webp`)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return { w: info.width, h: info.height, d: data };
  };
  const ground = makeTerrain(
    await px("near"),
    await px("far"),
    await px("roadside"),
  );
  const g = startDrive(ground, () => 0.5);
  run = newRun();
  let fell = 0;
  for (let i = 0; i < 60 * 1100 && !g.done; i++) {
    const straight = !fell && g.s > 3300;
    if (straight && !g.on && g.fall && g.fall.from - g.fall.low > 6) {
      fell = g.time + 3;
    }
    if (fell && g.time > fell && g.fall) putBack(g, ground);
    tick(
      g,
      ground,
      straight ? { gas: 1, brake: 0, steer: 0, hand: false } : pilot(g, ground),
      1 / 60,
    );
    record(run, g);
    seen.push({ t: g.time, p: [...g.car.p], s: g.s, on: g.on });
  }
  expect(g.done).toBe(true);
  expect(g.falls).toBe(1);
}, 60_000);

describe("a drive in a link", () => {
  it("comes out where the car really was, all the way up", () => {
    const back = unpack(pack(run)!)!;
    expect(back.time).toBeCloseTo(run.time, 1);
    let far = 0;
    let compared = 0;
    for (const { t, p, on } of seen) {
      const at = carAt(back, t);
      if (!at || !on || t > back.time - 0.1) continue;
      compared++;
      far = Math.max(far, Math.hypot(at.p[0] - p[0], at.p[1] - p[1]));
    }
    expect(compared / seen.length).toBeGreaterThan(0.9);
    expect(far).toBeLessThan(3);
  });

  it("is gone while that car was over the edge", () => {
    const back = unpack(pack(run)!)!;
    const over = seen.filter((x) => !x.on);
    expect(over.length).toBeGreaterThan(60);
    const middle = over[Math.floor(over.length / 2)];
    expect(whereAt(back, middle.t)).toBeNull();
  });

  it("is short enough to send", () => {
    expect(pack(run)!.length).toBeLessThan(run.time + 30);
  });

  it("goes after the #, so it never reaches a server", () => {
    const link = linkFor("https://x.test/trollstigen/", pack(run));
    expect(new URL(link).search).toBe("");
    expect(unpack(codeIn(new URL(link).hash)!)).not.toBeNull();
    expect(linkFor("https://x.test/", null)).toBe("https://x.test/");
  });

  it("won't take anything that isn't a drive to the top", () => {
    const code = pack(run)!;
    const cut = pack({
      ...run,
      s: run.s.slice(0, 20),
      d: run.d.slice(0, 20),
    })!;
    for (const bad of [
      "",
      "1",
      "hello",
      code.slice(0, 60),
      code.slice(0, -1),
      `2${code.slice(1)}`,
      cut,
      "1" + "_".repeat(300),
      "<script>",
    ])
      expect(unpack(bad)).toBeNull();
    expect(pack({ ...run, time: 5000 })).toBeNull();
    expect(codeIn("#race=<img>")).toBeNull();
  });
});

describe("the gap", () => {
  it("is nothing against yourself", () => {
    for (const { t, s, on } of seen)
      if (on && s > START + 20 && s < 3200)
        expect(Math.abs(whenAt(run, s) - t)).toBeLessThan(1.2);
    expect(whenAt(run, FINISH)).toBeCloseTo(run.time, 1);
  });

  it("is said in seconds, then minutes", () => {
    expect([1, -8.4, 80].map(apart)).toEqual(["1 second", "8 seconds", "1:20"]);
  });
});
