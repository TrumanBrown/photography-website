import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import raw from "./state-lines.json";
import {
  STATES,
  fresh,
  moreOrder,
  named,
  pickOf,
  readProgress,
  shareLines,
  stateOf,
  unpackShape,
  type CityKey,
  type Data,
  type Progress,
} from "./good-neighbors-core";
import {
  findCity,
  judge,
  offerCities,
  openBook,
  type PackedCities,
  type PackedElsewhere,
} from "./state-cities";
import { dayOf } from "./puzzle-daily";

const data = raw as unknown as Data;
const roundOf = (c: string) => data.rounds.find((r) => r.c === c)!;
const near = (c: string) => roundOf(c).n.map((n) => n.c);
const dir = new URL("./state-lines-shapes/", import.meta.url);

describe("State lines", () => {
  it("has the 48 states that touch another, and all 50 to guess", () => {
    expect(data.rounds).toHaveLength(48);
    expect(data.names.filter(({ c }) => c !== "DC")).toHaveLength(50);
    for (const c of ["AK", "HI", "DC"]) expect(roundOf(c)).toBeUndefined();
    expect(named("wa", data.names)?.n).toBe("Washington");
  });

  it("has borders that go both ways, 105 of them", () => {
    let ends = 0;
    for (const r of data.rounds)
      for (const { c } of r.n) {
        ends++;
        expect(near(c), `${r.c} touches ${c}`).toContain(r.c);
      }
    expect(ends / 2).toBe(105);
  });

  it("gets the ones people argue about right", () => {
    expect(near("TN")).toHaveLength(8);
    expect(near("MO")).toHaveLength(8);
    expect(near("ME")).toEqual(["NH"]);
    // Two scraps of Delaware on New Jersey's side of the river.
    expect(near("NJ")).toContain("DE");
    // A point, and the middle of a lake.
    expect(pickOf(roundOf("AZ"), "CO")).toBe("also");
    expect(pickOf(roundOf("UT"), "NM")).toBe("also");
    expect(pickOf(roundOf("MI"), "IL")).toBe("also");
    expect(pickOf(roundOf("VA"), "DC")).toBe("given");
  });

  it("never plays a state the day after one it touches", () => {
    data.daily.slice(1).forEach((i, k) => {
      expect(near(data.rounds[data.daily[k]].c)).not.toContain(
        data.rounds[i].c,
      );
    });
  });

  it("keeps the coming fortnight out of More, with plenty to deal", () => {
    for (const at of [0, 30, 46]) {
      const order = moreOrder(data, dayOf(STATES.since) + at, STATES);
      expect(order.length).toBeGreaterThan(25);
      for (let d = at; d <= at + 14; d++)
        expect(order).not.toContain(data.daily[d % data.daily.length]);
    }
  });

  it("draws every state it asks for, with the Great Lakes round Michigan", () => {
    expect(readdirSync(dir)).toHaveLength(48);
    for (const r of data.rounds) {
      const shape = unpackShape(
        JSON.parse(readFileSync(new URL(`${r.id}.json`, dir), "utf8")),
      );
      for (const c of near(r.c))
        expect(shape.near[c]?.[0]?.length, `${r.c}: ${c}`).toBeGreaterThan(5);
      if (r.c === "MI") expect(shape.water.length).toBeGreaterThan(3);
    }
  });

  it("shares under its own word, and names nothing", () => {
    const byCode = new Map(data.names.map((n) => [n.c, n]));
    const p = {
      tries: ["ME"],
      shown: false,
      picks: ["NH"],
      ended: false,
      cities: {
        capital: { tries: ["Bangor", "Augusta"], shown: false },
        biggest: { tries: [], shown: true },
      },
    };
    expect(shareLines(roundOf("ME"), p, byCode, STATES)).toEqual([
      "State \u{1F3AF}",
      "Borders \u{1F7E9}",
      "Cities \u{1F7E9}\u2B1B",
      "5,300 / 6,000",
    ]);
  });
});

describe("a state's cities", () => {
  const cityDir = new URL("./state-lines-cities/", import.meta.url);
  const json = <T>(name: string): T =>
    JSON.parse(readFileSync(new URL(`${name}.json`, cityDir), "utf8")) as T;
  const far = json<PackedElsewhere>("us");
  const bookOf = (c: string) =>
    openBook(c, json<PackedCities>(roundOf(c).id), far, data.names);
  const nameOf = (c: string) => data.names.find((n) => n.c === c)!.n;
  const judged = (c: string, typed: string, key: CityKey) => {
    const city = findCity(typed, bookOf(c));
    return city && judge(city, key, roundOf(c), nameOf(c), nameOf);
  };

  it("come after the borders, a guess at a time", () => {
    const round = roundOf("ME");
    const p: Progress = { ...fresh(), tries: ["ME"], picks: ["NH"] };
    expect(stateOf(round, p)).toMatchObject({ stage: "capital", upTo: 6000 });
    p.cities = { capital: { tries: ["Bangor"], shown: false } };
    expect(stateOf(round, p)).toMatchObject({ stage: "capital", upTo: 5800 });
    p.cities.capital!.tries.push("Portland", "Lewiston");
    expect(stateOf(round, p)).toMatchObject({ stage: "biggest", upTo: 5500 });
    p.cities.biggest = { tries: ["Portland"], shown: false };
    expect(stateOf(round, p)).toMatchObject({
      stage: "done",
      done: true,
      score: 5500,
    });
  });

  it("are asked for in a round saved before there were any", () => {
    const old = { tries: ["ME"], shown: false, picks: ["NH"], ended: false };
    const p = readProgress(old, data.names);
    expect(stateOf(roundOf("ME"), p)).toMatchObject({
      stage: "capital",
      done: false,
    });
    const odd = { ...old, cities: { capital: { tries: [1, "Bangor"] } } };
    expect(readProgress(odd, data.names).cities).toEqual({
      capital: { tries: ["Bangor"], shown: false },
    });
  });

  it("can all be typed, every capital and every biggest one", () => {
    for (const r of data.rounds) {
      expect(r.cities!.biggest.n).toBe(bookOf(r.c).cities[0].n);
      for (const key of ["capital", "biggest"] as const) {
        const { n } = r.cities![key];
        expect(judged(r.c, n, key)?.how, `${n}, ${r.c}`).toBe("right");
        expect(judged(r.c, `${n}, ${nameOf(r.c)}`, key)?.how).toBe("right");
        const offers = offerCities(n.slice(0, 5), bookOf(r.c), n);
        expect(
          offers.map((c) => c.n),
          `${n}, ${r.c}`,
        ).toContain(n);
      }
    }
  });

  it("take nicknames and slips", () => {
    for (const [c, typed, key] of [
      ["NY", "nyc", "biggest"],
      ["NY", "New York", "biggest"],
      ["CA", "LA", "biggest"],
      ["MN", "saint paul", "capital"],
      ["OK", "OKC", "capital"],
      ["KY", "Louisville", "biggest"],
      ["TN", "nashville", "biggest"],
      ["ID", "Boise City", "biggest"],
      ["PA", "Philly", "biggest"],
      ["IN", "Indy", "capital"],
    ] as const)
      expect(judged(c, typed, key)?.how, `${typed}, ${c}`).toBe("right");
    const slip = offerCities("Talahassee", bookOf("FL"), "Tallahassee");
    expect(slip[0].n).toBe("Tallahassee");
  });

  it("say where a wrong one stands, and never that a real one doesn't exist", () => {
    expect(judged("WA", "Spokane", "biggest")).toEqual({
      how: "wrong",
      say: "Spokane is 2nd in Washington",
    });
    expect(judged("IL", "Springfield", "biggest")?.say).toMatch(
      /^Springfield is \d+(st|nd|rd|th) in Illinois$/,
    );
    expect(judged("WA", "Spokane", "capital")?.say).toBe(
      "Spokane isn't the capital",
    );
    // A bare name is the biggest one of it, unless the state is given.
    expect(judged("WA", "Portland", "capital")?.say).toBe(
      "Portland is in Oregon",
    );
    expect(judged("WA", "Portland, Maine", "capital")?.say).toBe(
      "Portland is in Maine",
    );
    expect(judged("VA", "Washington DC", "biggest")?.say).toBe(
      "Washington, DC isn't in Virginia",
    );
    // Real places that aren't cities cost nothing.
    for (const [c, typed] of [
      ["NY", "Brooklyn"],
      ["VA", "Arlington"],
      ["LA", "Metairie"],
      ["NV", "Paradise"],
      ["CA", "Hollywood"],
    ])
      expect(judged(c, typed, "biggest"), `${typed}, ${c}`).toEqual({
        how: "free",
        say: `${typed} isn't a city of its own`,
      });
    for (const typed of (
      "Buffalo Miami Orlando Tampa Dallas Austin Memphis Cleveland Cincinnati " +
      "Pittsburgh Tucson Reno Honolulu Anchorage Omaha Tulsa Boulder Eugene " +
      "Provo Savannah Birmingham Wichita Toledo Spokane Fargo Billings"
    ).split(" "))
      expect(findCity(typed, bookOf("WY")), typed).toBeDefined();
    expect(findCity("Nowhereville", bookOf("WY"))).toBeUndefined();
  });

  it("don't give the biggest away by listing it first", () => {
    const first = data.rounds.filter((r) => {
      const { n } = r.cities!.biggest;
      const book = bookOf(r.c);
      return offerCities(n.slice(0, 2), book, r.cities!.capital.n)[0]?.n !== n;
    });
    expect(first.length).toBeGreaterThan(8);
  });

  it("have a fact each, with something to read", () => {
    const said = data.rounds.map((r) => r.fact!);
    expect(new Set(said).size).toBe(48);
    for (const r of data.rounds) {
      const words = r.fact!.split(" ").length;
      expect(words, r.fact).toBeGreaterThanOrEqual(7);
      expect(words, r.fact).toBeLessThanOrEqual(26);
      expect(r.read, r.c).toBeTruthy();
    }
  });
});
