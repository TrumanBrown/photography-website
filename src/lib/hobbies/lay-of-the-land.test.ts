import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import raw from "./lay-of-the-land.json";
import neighbors from "./good-neighbors.json";
import { LAND as KINDS } from "./real-view";
import { dayOf } from "./puzzle-daily";
import {
  LAND,
  MAX_SCORE,
  NEAR,
  PINS,
  cluesOf,
  fresh,
  milesOff,
  moreOrder,
  readProgress,
  shareLines,
  standing,
  stateOf,
  tierOff,
  todays,
  type Data,
  type Progress,
} from "./lay-of-the-land-core";

const data = raw as unknown as Data;
const SINCE = dayOf(LAND.since);
const fuji = data.rounds.find((r) => r.name === "Mount Fuji")!;
const [lon, lat] = fuji.at;
const HIT: [number, number] = [lon + 0.5, lat];
const PARIS: [number, number] = [2.35, 48.86];
const SEOUL: [number, number] = [126.98, 37.57];
const played = (...pins: [number, number][]): Progress => ({
  ...fresh(),
  pins,
});

describe("the scoring", () => {
  it("knows how far off a pin is", () => {
    expect(milesOff(fuji, { lon: 139.69, lat: 35.69 })).toBeLessThan(75);
    // Paris to Mount Fuji is about 6,080 miles.
    expect(milesOff(fuji, { lon: PARIS[0], lat: PARIS[1] })).toBeGreaterThan(
      5950,
    );
    expect(milesOff(fuji, { lon: PARIS[0], lat: PARIS[1] })).toBeLessThan(6200);
  });

  it("takes 1,000 off for each pin before the one that finds it", () => {
    expect(stateOf(fuji, played(HIT)).score).toBe(MAX_SCORE);
    const third = stateOf(fuji, played(PARIS, SEOUL, HIT));
    expect([third.score, third.found, third.done, third.tier]).toEqual([
      3000,
      true,
      true,
      2,
    ]);
  });

  it("ends on the fourth miss, with a little for a close one", () => {
    const three = stateOf(fuji, played(PARIS, PARIS, PARIS));
    expect([three.done, three.score, three.upTo]).toEqual([false, 0, 2000]);
    const far = stateOf(fuji, played(PARIS, PARIS, PARIS, PARIS));
    const close = stateOf(fuji, played(PARIS, PARIS, SEOUL, PARIS));
    expect([far.done, far.found]).toEqual([true, false]);
    expect(close.score).toBeGreaterThan(far.score);
    expect(close.score).toBeLessThan(MAX_SCORE - (PINS - 1) * 1000);
  });

  it("gives nothing for being shown it with no pins down", () => {
    const s = stateOf(fuji, { pins: [], shown: true });
    expect([s.done, s.score]).toEqual([true, 0]);
  });

  it("counts 200 miles as found", () => {
    expect([NEAR, NEAR + 1].map(tierOff)).toEqual([4, 3]);
  });
});

describe("the clues", () => {
  it("say less first: the height, the continent, the country", () => {
    expect(cluesOf(fuji)).toEqual([
      `You're ${fuji.ft.toLocaleString("en-US")} feet up, looking south`,
      "It's in Asia",
      "It's in Japan",
    ]);
  });

  it("say sea level rather than 0 feet up", () => {
    const pitons = data.rounds.find((r) => r.name === "The Pitons")!;
    expect(cluesOf(pitons)[0]).toBe("You're at sea level, looking south");
    expect(standing(pitons)).toMatch(
      / away and at sea level, looking south\.$/,
    );
  });
});

describe("the rounds", () => {
  const dir = new URL(
    `../../../public/lay-of-the-land/v${data.v}/`,
    import.meta.url,
  );

  it("each have a picture, under a name that says nothing", () => {
    const files = readdirSync(dir).sort();
    expect(files).toEqual(data.rounds.map((r) => `${r.id}.webp`).sort());
    for (const r of data.rounds) {
      expect(r.id).toMatch(/^[0-9a-f]{10}$/);
      for (const kind of r.kinds) expect(KINDS, r.name).toHaveProperty(kind);
    }
  });

  it("are where they say they are", () => {
    // Within reach of the middle of a country they're in. A typo in a
    // coordinate, or the wrong page's, lands them on another continent.
    const far: Record<string, number> = { Russia: 4200, Canada: 1800 };
    const alias: Record<string, string> = {
      "the US": "United States",
      "the Philippines": "Philippines",
      Scotland: "United Kingdom",
      Wales: "United Kingdom",
      Gibraltar: "Spain",
    };
    for (const r of data.rounds) {
      const country = r.where.split(/ and |, /)[0];
      if (country === "French Polynesia") continue;
      const name = neighbors.names.find(
        (n) => n.n === (alias[country] ?? country),
      );
      expect(name, `${r.name}: ${country}`).toBeDefined();
      const [x, y] = name!.at;
      const reach = country === "the US" ? 3900 : (far[country] ?? 1500);
      expect(
        milesOff(r, { lon: x, lat: y }),
        `${r.name} to ${country}`,
      ).toBeLessThan(reach);
    }
  });

  it("play once each, never two on one continent running", () => {
    expect(new Set(data.daily).size).toBe(data.rounds.length);
    const parts = data.daily.map((i) => data.rounds[i].part);
    const running = parts.filter((part, i) => i > 7 && part === parts[i - 1]);
    expect(running.length).toBeLessThan(6);
  });

  it("never have More give away one of the next 30 days", () => {
    for (const day of [SINCE, SINCE + 50, SINCE + 110]) {
      const order = moreOrder(data, day);
      expect(order.length).toBeGreaterThan(60);
      for (let i = 0; i <= 30; i++)
        expect(order).not.toContain(todays(data, day + i).i);
    }
  });

  it("leave out the place on the card", () => {
    const card = JSON.parse(
      readFileSync(
        new URL("../../content/hobbies/lay-of-the-land.json", import.meta.url),
        "utf8",
      ),
    );
    const [name] = card.plateNote.split(" · ");
    expect(data.rounds.map((r) => r.name)).not.toContain(name);
    expect(existsSync(dir)).toBe(true);
  });
});

describe("saving and sharing", () => {
  it("drops pins that aren't places", () => {
    expect(
      readProgress({ pins: [HIT, [1], ["a", 2], [0, 200], null], shown: 1 }),
    ).toEqual({ pins: [HIT], shown: false });
  });

  it("shares a square a pin and never the place", () => {
    const lines = shareLines(fuji, played(PARIS, SEOUL, HIT));
    expect(lines).toEqual(["🟥🟩🎯", "Found with pin 3 of 4", "3,000 / 5,000"]);
    const lost = shareLines(fuji, { ...played(PARIS), shown: true });
    expect(lost[0]).toBe("🟥⬛");
    expect(lines.concat(lost).join(" ")).not.toMatch(/Fuji|Japan/);
  });
});
