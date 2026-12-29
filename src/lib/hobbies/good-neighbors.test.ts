import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dayOf } from "./puzzle-daily";
import raw from "./good-neighbors.json";
import {
  COUNTRIES,
  MAX_SCORE,
  fill,
  fold,
  fresh,
  moreOrder,
  named,
  offBy,
  pickOf,
  readProgress,
  shareLines,
  stateOf,
  suggest,
  todays,
  unpackShape,
  type Data,
  type Progress,
} from "./good-neighbors-core";

const data = raw as unknown as Data;
const EPOCH = dayOf(COUNTRIES.since);
const byCode = new Map(data.names.map((n) => [n.c, n]));
const roundOf = (c: string) => data.rounds.find((r) => r.c === c)!;
const play = (c: string, p: Partial<Progress>) =>
  stateOf(roundOf(c), { ...fresh(), ...p });
const dir = new URL("./good-neighbors-shapes/", import.meta.url);

describe("a round's score", () => {
  it("is everything for the country first time and every neighbor", () => {
    const s = play("NPL", { tries: ["NPL"], picks: ["CHN", "IND"] });
    expect(s).toMatchObject({ named: true, done: true, score: MAX_SCORE });
  });

  it("drops 500 a wrong country and 200 a wrong neighbor", () => {
    const s = play("PER", {
      tries: ["ARG", "PER"],
      picks: ["ECU", "COL", "PRY", "BRA", "BOL", "CHL"],
    });
    expect(s.misses).toEqual(["PRY"]);
    expect(s).toMatchObject({ country: 2500, borders: 1800, done: true });
  });

  it("counts a wrong guess at the country that touches it as found", () => {
    const s = play("PER", { tries: ["CHL", "PER"] });
    expect([...s.found]).toEqual(["CHL"]);
    expect(s).toMatchObject({ done: false, upTo: 4500 });
  });

  it("gives nothing for a country that had to be shown, and goes on", () => {
    const six = ["ARG", "BRA", "CHL", "BOL", "COL", "ECU"];
    for (const p of [{ tries: six }, { shown: true }])
      expect(play("NPL", p)).toMatchObject({
        known: true,
        named: false,
        country: 0,
        upTo: 2000,
        done: false,
      });
  });

  it("ends on the third miss, never below nothing", () => {
    const s = play("NPL", { shown: true, picks: ["BTN", "BGD", "PAK"] });
    expect(s).toMatchObject({ done: true, borders: 0, score: 0 });
  });

  it("costs nothing to name land that isn't drawn or is there already", () => {
    expect(pickOf(roundOf("FRA"), "BRA")).toBe("also");
    expect(pickOf(roundOf("DZA"), "ESH")).toBe("given");
    expect(play("FRA", { tries: ["FRA"], picks: ["BRA"] }).misses).toEqual([]);
  });
});

describe("how far off a guess is", () => {
  const off = (from: string, to: string) =>
    offBy(roundOf(to), byCode.get(from)!, byCode.get(to)!);

  it("points from the guess to the answer", () => {
    expect(off("ESP", "DEU").way).toBe(1);
    expect(off("CAN", "MEX").way).toBe(4);
  });

  it("goes the short way over the Pacific", () => {
    expect([1, 2, 3]).toContain(off("JPN", "USA").way);
  });

  it("says when the two touch", () => {
    expect(off("IND", "NPL")).toMatchObject({ touches: true, tier: 3 });
    expect(off("BTN", "NPL").touches).toBe(false);
  });
});

describe("typing a name", () => {
  const first = (q: string) => suggest(q, data.names)[0]?.name.c;

  it("finds it however it's known, accents or not", () => {
    expect(named("cote d'ivoire", data.names)?.c).toBe("CIV");
    expect(named("USA", data.names)?.c).toBe("USA");
    expect(named("the gambia", data.names)?.c).toBe("GMB");
    expect(first("burm")).toBe("MMR");
  });

  it("puts names that start with it before ones that contain it", () => {
    const names = suggest("ni", data.names).map(({ name }) => name.n);
    expect(names.slice(0, 3)).toEqual(["Nicaragua", "Niger", "Nigeria"]);
    // "an" is the start of Andorra, not the "and" in Bosnia and Herzegovina.
    const an = suggest("an", data.names).map(({ name }) => name.c);
    expect(an).toEqual(["AND", "AGO", "ATG"]);
  });

  it("forgives a slip, and skips what's been used", () => {
    expect(first("kyrgistan")).toBe("KGZ");
    expect(first("phillipines")).toBe("PHL");
    expect(first("zzzz")).toBeUndefined();
    const left = suggest("niger", data.names, new Set(["NER"]));
    expect(left.map(({ name }) => name.c)).toEqual(["NGA"]);
  });

  it("never has two countries answer to one name", () => {
    const seen = new Map<string, string>();
    for (const n of data.names)
      for (const t of new Set([n.n, n.s ?? n.n, ...(n.a ?? [])].map(fold))) {
        expect(seen.get(t) ?? n.c, t).toBe(n.c);
        seen.set(t, n.c);
      }
  });
});

describe("the days", () => {
  it("play every country once before one comes back", () => {
    expect(new Set(data.daily).size).toBe(data.daily.length);
    expect(todays(data, EPOCH).list).toBe(1);
    expect(todays(data, EPOCH + data.daily.length).round).toBe(
      todays(data, EPOCH).round,
    );
  });

  it("always have borders to name", () => {
    for (const i of data.daily)
      expect(data.rounds[i].n.length).toBeGreaterThan(1);
  });

  it("never follow a country with one it touches", () => {
    data.daily.slice(1).forEach((i, k) => {
      const before = data.rounds[data.daily[k]];
      expect(before.n.map((n) => n.c)).not.toContain(data.rounds[i].c);
    });
  });

  it("keep the coming weeks out of More countries, with plenty to deal", () => {
    for (const at of [0, 40, data.daily.length - 3]) {
      const order = moreOrder(data, EPOCH + at);
      expect(order.length).toBeGreaterThan(60);
      for (let d = at; d < at + 30; d++)
        expect(order).not.toContain(data.daily[d % data.daily.length]);
    }
  });
});

describe("the borders", () => {
  it("go both ways", () => {
    for (const r of data.rounds)
      for (const { c } of r.n) {
        const back = roundOf(c);
        if (back)
          expect(
            back.n.map((n) => n.c),
            `${r.c} touches ${c}`,
          ).toContain(r.c);
      }
  });

  it("have the ones that are easy to get wrong", () => {
    const near = (c: string) => roundOf(c).n.map((n) => n.c);
    expect(near("RUS")).toHaveLength(14);
    expect(near("CHN")).toHaveLength(14);
    // Lithuania and Poland by way of Kaliningrad, Morocco at Ceuta.
    expect(near("RUS")).toEqual(expect.arrayContaining(["LTU", "POL", "PRK"]));
    expect(near("ESP")).toContain("MAR");
    // 500 ft of the Zambezi, and a corner that only looks like one.
    expect(near("ZMB")).toContain("BWA");
    expect(near("NAM")).not.toContain("ZWE");
    expect(near("AZE")).toContain("TUR");
  });

  it("each have a length, and a line for every one that's let off", () => {
    for (const r of data.rounds) {
      for (const n of r.n) expect(n.km, `${r.c}-${n.c}`).toBeGreaterThan(0);
      for (const [c, why] of Object.entries(r.also ?? {})) {
        expect(byCode.has(c)).toBe(true);
        expect(why).toMatch(/^[A-Z].*\.$/);
        expect(why).not.toMatch(/\u2014|;/);
      }
    }
  });
});

describe("the shapes", () => {
  it("are all there, with every neighbor drawn", () => {
    expect(readdirSync(dir)).toHaveLength(data.rounds.length);
    for (const r of data.rounds) {
      const file = new URL(`${r.id}.json`, dir);
      expect(existsSync(file)).toBe(true);
      const shape = unpackShape(JSON.parse(readFileSync(file, "utf8")));
      expect(shape.own.length).toBeGreaterThan(0);
      for (const c of [...r.n.map((n) => n.c), ...(r.given ?? [])])
        expect(shape.near[c]?.[0]?.length, `${r.c}: ${c}`).toBeGreaterThan(5);
    }
  });

  it("leave a hole where another country is", () => {
    const shape = unpackShape(
      JSON.parse(
        readFileSync(new URL(`${roundOf("ZAF").id}.json`, dir), "utf8"),
      ),
    );
    const [W, H] = [200, 200];
    const mask = new Uint8Array(W * H);
    const { w, e, s, n } = shape.box;
    const t = {
      ax: W / (e - w),
      bx: (-w * W) / (e - w),
      ay: -H / (n - s),
      by: (n * H) / (n - s),
    };
    fill(mask, W, H, shape.own, t, 1);
    const at = (lon: number, lat: number) =>
      mask[Math.floor(lat * t.ay + t.by) * W + Math.floor(lon * t.ax + t.bx)];
    expect(at(24, -31)).toBe(1);
    expect(at(28.3, -29.5)).toBe(0);
  });
});

describe("what's kept and shared", () => {
  it("reads back only countries, and starts again on nonsense", () => {
    expect(
      readProgress({ tries: ["PER", "XXX", 4] }, data.names).tries,
    ).toEqual(["PER"]);
    expect(readProgress("no", data.names)).toEqual(fresh());
  });

  it("shares squares that don't say which country it was", () => {
    const p = {
      ...fresh(),
      tries: ["ARG", "CHL", "PER"],
      picks: ["ECU"],
      ended: true,
    };
    const lines = shareLines(roundOf("PER"), p, byCode);
    expect(lines).toEqual([
      "Country \u{1F7E8}\u{1F7E9}\u{1F3AF}",
      "Borders \u{1F7E9}\u{1F7E9}\u2B1B\u2B1B\u2B1B",
      "2,800 / 5,000",
    ]);
  });
});
