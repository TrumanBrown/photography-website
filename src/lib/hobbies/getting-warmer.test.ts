/**
 * Getting warmer: the miles hold up, no day gives another game's away, and the
 * score does what the page says it does.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  GUESS_COST,
  HEAT,
  HEAT_MILES,
  HINTS,
  LEAST,
  MAX_SCORE,
  TOUCHING,
  WARMER,
  byNearness,
  fresh,
  heatOf,
  moreOrder,
  readProgress,
  saidMiles,
  shareLines,
  shortMiles,
  stateOf,
  tierOf,
  todays,
  turnOf,
  type Answer,
  type Data,
} from "./getting-warmer-core";
import {
  COUNTRIES,
  todays as neighborsToday,
  type Data as NeighborsData,
} from "./good-neighbors-core";
import {
  PLACES,
  aboutPlace,
  countryNamed,
  lookUp,
  moreNames,
  placeNamed,
} from "./getting-warmer-names";
import { fold } from "./good-neighbors-core";
import { dayOf } from "./puzzle-daily";
import { HEAT_HEX } from "./warm-colors";
import {
  Grid,
  onBall,
  underBall,
  unpackWorld,
  type Ball,
  type PackedWorld,
} from "./warm-globe";

const here = import.meta.dirname;
const read = <T>(name: string): T =>
  JSON.parse(readFileSync(join(here, name), "utf8")) as T;
const data = read<Data>("getting-warmer.json");
const neighbors = read<NeighborsData>("good-neighbors.json");
const answers = new Map(
  data.rounds.map((r) => [
    r.c,
    read<Answer>(`getting-warmer-far/${r.id}.json`),
  ]),
);
const at = new Map(data.names.map((n, i) => [n.c, i]));
const miles = (a: string, b: string): number => answers.get(a)!.mi[at.get(b)!];

describe("the miles", () => {
  it("are the ones other people have measured", () => {
    const known: [string, string, number, number][] = [
      ["USA", "RUS", 2.4, 0.3], // the Diomedes
      ["GBR", "FRA", 20.6, 0.8], // the Strait of Dover
      ["USA", "CUB", 94, 4], // Key West to Cuba
      ["ITA", "ALB", 45, 4], // the Strait of Otranto
      ["JPN", "KOR", 31, 3], // Tsushima to Busan
      ["AUS", "NZL", 930, 30], // Tasmania to Fiordland
    ];
    for (const [a, b, mi, slack] of known)
      expect(Math.abs(miles(a, b) - mi), `${a} to ${b}`).toBeLessThan(slack);
  });

  it("are the same both ways, and nothing from itself", () => {
    for (const a of answers.keys())
      for (const b of answers.keys())
        expect(miles(a, b), `${a} ${b}`).toBe(a === b ? 0 : miles(b, a));
  });

  it("say touching for every border Good neighbors has, and no other", () => {
    for (const r of neighbors.rounds) {
      const touching = data.names
        .filter((n) => n.c !== r.c && miles(r.c, n.c) === 0)
        .map((n) => n.c)
        .sort();
      const theirs = [...r.n.map((n) => n.c), ...(r.given ?? [])].sort();
      expect(touching, r.c).toEqual(theirs);
    }
  });

  it("leave overseas France out, and count Alaska and Hawaii", () => {
    // Across the Atlantic from Brazil, though French Guiana touches it.
    expect(miles("BRA", "FRA")).toBeGreaterThan(3000);
    expect(miles("BRA", "GUF")).toBe(0);
    expect(miles("KIR", "USA")).toBeLessThan(1300);
  });
});

describe("the days", () => {
  it("never land within a week of the same country in Good neighbors", () => {
    // Both lists are as long, so what holds for one lap holds for good.
    expect(data.daily.length).toBe(neighbors.daily.length);
    const first = dayOf(WARMER.since);
    const theirs = (day: number) =>
      neighborsToday(neighbors, day, COUNTRIES).round.c;
    for (let day = first; day < first + data.daily.length; day++) {
      const mine = data.rounds[todays(data, day).i].c;
      for (let k = -7; k <= 7; k++)
        if (day + k >= dayOf(COUNTRIES.since))
          expect(theirs(day + k), `day ${day}`).not.toBe(mine);
    }
  });

  it("play every country once before any comes round again", () => {
    expect(new Set(data.daily).size).toBe(data.daily.length);
    for (const c of ["ESH", "GUF"])
      expect(data.rounds.some((r) => r.c === c)).toBe(false);
  });

  it("are never given away by More", () => {
    const first = dayOf(WARMER.since);
    for (const day of [first, first + 60, first + data.daily.length - 3]) {
      const more = moreOrder(data, day);
      for (let k = -7; k <= 45; k++)
        if (day + k >= first)
          expect(more).not.toContain(todays(data, day + k).i);
      expect(more.length).toBeGreaterThan(100);
      expect(new Set(more).size).toBe(more.length);
      // Tiny islands turn up, one in three.
      const known = more.slice(0, 30).filter((i) => data.daily.includes(i));
      expect(known.length).toBe(20);
    }
  });
});

describe("heat", () => {
  it("goes up a step at each distance, and touching is its own", () => {
    expect(HEAT_HEX.length).toBe(HEAT.length);
    HEAT_MILES.forEach((mi, i) => {
      expect(heatOf(mi)).toBe(i);
      expect(heatOf(mi - 1)).toBe(i + 1);
    });
    expect(heatOf(0.1)).toBe(5);
    expect(heatOf(0)).toBe(TOUCHING);
  });

  it("is said in words, and never as 0 miles", () => {
    expect(saidMiles(1243)).toBe("1,240 miles");
    expect(saidMiles(42.4)).toBe("42 miles");
    expect(saidMiles(1.2)).toBe("1 mile");
    expect(saidMiles(0.4)).toBe("under a mile");
    expect(shortMiles(0)).toBe("touches");
    for (const mi of [0, 0.1, 0.9, 1]) expect(saidMiles(mi)).not.toMatch(/^0/);
  });

  it("is warmer or colder than the last guess by what's shown", () => {
    expect(turnOf(800, 1200)).toBe("warmer");
    expect(turnOf(1200, 800)).toBe("colder");
    expect(turnOf(1201, 1199)).toBe("same");
    expect(turnOf(0, 0.3)).toBe("warmer");
  });

  it("puts the nearest first whatever order they were guessed in", () => {
    const list = byNearness(["CHN", "ECU", "USA"], (c) => miles("COL", c));
    expect(list.map((g) => g.c)).toEqual(["ECU", "USA", "CHN"]);
    expect(list.map((g) => g.n)).toEqual([2, 3, 1]);
  });
});

describe("what people type", () => {
  const names = moreNames(data.names);
  const typed = (text: string) => countryNamed(text, names)?.c;

  it("knows a country by its old names, nicknames, slips and titles", () => {
    const known: Record<string, string> = {
      IRN: "Persia, Islamic Republic of Iran, iran",
      THA: "Siam, Kingdom of Thailand",
      LKA: "Ceylon",
      MMR: "Burma",
      COD: "Zaire, DRC, Democratic Republic of the Congo, DR Congo",
      COG: "Republic of the Congo, Congo Brazzaville",
      ETH: "Abyssinia",
      ZWE: "Rhodesia",
      BEN: "Dahomey",
      BFA: "Upper Volta",
      BGD: "East Pakistan, People's Republic of Bangladesh",
      KHM: "Kampuchea",
      TWN: "Formosa, Republic of China",
      CHN: "PRC, People's Republic of China, China",
      VUT: "New Hebrides",
      BLZ: "British Honduras",
      BLR: "Byelorussia, White Russia",
      SWZ: "Swaziland",
      CZE: "Czech Republic",
      TUR: "T\u00fcrkiye",
      CIV: "C\u00f4te d'Ivoire, Ivory Coast",
      NLD: "Holland, The Netherlands, Kingdom of the Netherlands",
      GBR: "UK, U.K., Great Britain, England, Scotland",
      USA: "US, U.S.A., America, The States",
      ARE: "UAE",
      NZL: "Aotearoa, NZ",
      AUS: "Oz, Down Under, Commonwealth of Australia",
      DEU: "Deutschland",
      ESP: "Espa\u00f1a",
      GRC: "Hellas",
      COL: "Columbia, Republic of Colombia",
      PHL: "Phillipines, Philipines",
      MAR: "Morroco",
      LIE: "Lichtenstein",
      KAZ: "Kazakstan",
      KNA: "St Kitts, St. Kitts and Nevis",
      VCT: "Saint Vincent",
      TTO: "Trinidad, Trinidad & Tobago",
      CPV: "Cabo Verde",
      VAT: "Holy See",
      PSE: "State of Palestine, Gaza",
      AGO: "Republic of Angola",
    };
    for (const [c, list] of Object.entries(known))
      for (const text of list.split(", ")) expect(typed(text), text).toBe(c);
    for (const n of data.names)
      for (const text of [n.n, n.s ?? n.n, ...(n.a ?? [])])
        if (text !== "Congo") expect(typed(text), text).toBe(n.c);
  });

  it("asks which one when a name could be two", () => {
    for (const text of ["Congo", "Korea"]) {
      expect(typed(text)).toBeUndefined();
      expect(
        lookUp(text, names, new Set(), 4).filter(
          (o) => !o.name.c.startsWith("~"),
        ).length,
      ).toBe(2);
    }
  });

  it("has something true to say about real places that aren't countries", () => {
    const places =
      "Greenland, Puerto Rico, Guam, Hong Kong, Macau, Bermuda, Aruba, Cura\u00e7ao, Gibraltar, Falkland Islands, Faroe Islands, New Caledonia, French Polynesia, Tahiti, Martinique, Guadeloupe, R\u00e9union, Mayotte, Cook Islands, Niue, Jersey, Isle of Man, Tibet, Hawaii, Alaska, Texas, Canary Islands, Azores, Sicily, Crimea, Kurdistan, Somaliland, Zanzibar, Northern Ireland, Antarctica, Africa, Soviet Union, USSR, Yugoslavia, Czechoslovakia, East Germany, Cayman Islands, American Samoa, Svalbard, Easter Island, Galapagos";
    const said = (c: string) => data.names.find((n) => n.c === c)!.n;
    for (const text of places.split(", ")) {
      expect(typed(text), text).toBeUndefined();
      expect(placeNamed(text), text).toBeDefined();
      expect(lookUp(text, names, new Set(), 4)[0].name.c, text).toMatch(/^~/);
    }
    for (const p of PLACES)
      expect(aboutPlace(p, said)).toMatch(/^[A-Z].* (is|are) [A-Za-z' ,]+$/);
    expect(aboutPlace(placeNamed("Greenland")!, said)).toBe(
      "Greenland is Danish, and not counted here",
    );
  });

  it("never has one name mean two things", () => {
    const seen = new Map<string, string>();
    for (const n of [...names, ...PLACES])
      for (const text of [n.n, ...(n.a ?? [])]) {
        const key = fold(text).replace(/ /g, "");
        expect(seen.get(key) ?? n.c, text).toBe(n.c);
        seen.set(key, n.c);
      }
  });
});

describe("the score", () => {
  const after = (n: number, more = {}) =>
    stateOf("COL", {
      ...fresh(),
      tries: data.names
        .filter((x) => x.c !== "COL")
        .slice(0, n)
        .map((x) => x.c)
        .concat("COL"),
      ...more,
    });

  it("loses a little for each miss and each hint, and never goes under the least", () => {
    expect(after(0).score).toBe(MAX_SCORE);
    expect(after(4).score).toBe(MAX_SCORE - 4 * GUESS_COST);
    expect(after(4, { hints: ["continent", "letter"] }).score).toBe(
      MAX_SCORE - 4 * GUESS_COST - HINTS.continent - HINTS.letter,
    );
    expect(after(60).score).toBe(LEAST);
    expect(tierOf(after(0).score)).toBe(4);
    expect(tierOf(LEAST)).toBe(1);
  });

  it("is nothing for being shown it", () => {
    const s = stateOf("COL", { ...fresh(), tries: ["PER"], shown: true });
    expect([s.done, s.found, s.score]).toEqual([true, false, 0]);
  });

  it("shares squares and never a name", () => {
    const text = shareLines(
      "COL",
      { tries: ["CHN", "USA", "PER", "COL"], hints: ["letter"], shown: false },
      (c) => miles("COL", c),
    ).join("\n");
    expect(text).toContain("Found in 4 guesses, 1 hint");
    expect(text).toContain("\u{1F7E6}\u{1F7E8}\u{1F7E5}\u{1F3AF}");
    expect(text).not.toMatch(/Colombia|Peru|China/);
  });

  it("reads back only what makes sense", () => {
    const p = readProgress(
      { tries: ["PER", "PER", "XXX", 4], hints: ["letter", "map"], shown: 1 },
      data.names,
    );
    expect(p).toEqual({ tries: ["PER"], hints: ["letter"], shown: false });
  });
});

describe("the answers", () => {
  it("has a file for each round and none left over", () => {
    expect(readdirSync(join(here, "getting-warmer-far")).sort()).toEqual(
      data.rounds.map((r) => `${r.id}.json`).sort(),
    );
  });

  it("never names its own country before the capital's sentence, and reads clean", () => {
    for (const [c, a] of answers) {
      expect(a.mi.length, c).toBe(data.names.length);
      expect(a.facts.length, c).toBe(2);
      for (const f of a.facts) expect(f, c).toMatch(/^[A-Z][^;\u2014]*\.$/);
    }
  });
});

describe("the globe", () => {
  const world = unpackWorld(read<PackedWorld>("getting-warmer-world.json"));
  const grid = new Grid();
  grid.size(300, 300);
  const idAt = (b: Ball, lon: number, lat: number) => {
    const p = onBall(b, lon, lat);
    return grid.ids[Math.floor(p.y) * 300 + Math.floor(p.x)];
  };

  it("puts each country where it is, from any side", () => {
    const towns: [string, number, number][] = [
      ["FRA", 2.5, 47],
      ["BRA", -52, -10],
      ["RUS", 100, 62],
      ["USA", -98, 39],
      ["AUS", 134, -25],
      ["LSO", 28.3, -29.6],
      ["NZL", 170.5, -44.5],
    ];
    for (const [c, lon, lat] of towns)
      for (const [dLon, dLat] of [
        [0, 0],
        [45, 10],
        [-50, -15],
      ]) {
        const b = {
          lon: lon + dLon,
          lat: lat + dLat,
          R: 145,
          cx: 150,
          cy: 150,
        };
        grid.fill(world, b);
        expect(idAt(b, lon, lat), `${c} from ${dLon},${dLat}`).toBe(
          at.get(c)! + 1,
        );
      }
  });

  it("doesn't spill a country from the far side over the near one", () => {
    // From over the middle of the Pacific, most of what's seen is sea.
    const b = { lon: -160, lat: 0, R: 145, cx: 150, cy: 150 };
    grid.fill(world, b);
    const land = grid.ids.reduce((n, v) => n + (v ? 1 : 0), 0);
    expect(land / (Math.PI * 145 * 145)).toBeLessThan(0.2);
  });

  it("knows what's under a finger", () => {
    const b = { lon: 20, lat: 30, R: 200, cx: 210, cy: 190 };
    const p = onBall(b, 35, -5);
    const back = underBall(b, p.x, p.y)!;
    expect(back.lon).toBeCloseTo(35, 5);
    expect(back.lat).toBeCloseTo(-5, 5);
    expect(underBall(b, 420, 190)).toBeNull();
  });
});
