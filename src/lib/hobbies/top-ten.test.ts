import { describe, expect, it } from "vitest";
import raw from "./top-ten.json";
import { fold, named, suggest } from "./good-neighbors-core";
import { dayOf } from "./puzzle-daily";
import {
  MAX_SCORE,
  MISSES,
  MISS_COST,
  TEN,
  TOP_TEN,
  boardOf,
  fresh,
  lettersOf,
  moreOrder,
  ordinal,
  readProgress,
  shareLines,
  stateOf,
  todays,
  worthOf,
  type Data,
} from "./top-ten-core";

const data = raw as unknown as Data;
const SINCE = dayOf(TOP_TEN.since);
const boardFor = (id: string) =>
  boardOf(
    data.lists.find((l) => l.id === id)!,
    data.pools,
  );
const chains = boardFor("fast-food");
const ten = chains.ten.map(({ c }) => c);

describe("the scoring", () => {
  it("adds up to 5,000 for all ten, the tenth worth the most", () => {
    const all = Array.from({ length: TEN }, (_, i) => worthOf(i + 1));
    expect(all.reduce((a, b) => a + b, 0)).toBe(MAX_SCORE);
    const s = stateOf(chains, { ...fresh(), picks: ten });
    expect([s.score, s.done]).toEqual([MAX_SCORE, true]);
  });

  it("takes a miss off, never below nothing, and ends on the fifth", () => {
    const wrong = chains.list.rest.map(({ n }) => n);
    const one = { ...fresh(), picks: ["McDonald's", wrong[0]] };
    expect(stateOf(chains, one).score).toBe(worthOf(1) - MISS_COST);
    const over = { ...fresh(), picks: [...wrong.slice(0, MISSES), ten[0]] };
    const s = stateOf(chains, over);
    expect([s.score, s.done, s.found.size]).toEqual([0, true, 0]);
  });

  it("pays half for one whose letters were bought", () => {
    const s = stateOf(chains, { ...fresh(), picks: ["Subway"], hints: [10] });
    expect(s.score).toBe(worthOf(10) / 2);
  });
});

describe("typing", () => {
  it("takes a name however it's spelled", () => {
    for (const [typed, n] of [
      ["mcdonalds", "McDonald's"],
      ["Chick fil a", "Chick-fil-A"],
      ["chickfila", "Chick-fil-A"],
      ["dominos pizza", "Domino's"],
      ["BK", "Burger King"],
    ])
      expect(named(typed, chains.names)?.n).toBe(n);
  });

  it("offers a name from its first few letters, spaces or not", () => {
    expect(suggest("chickf", chains.names)[0].name.n).toBe("Chick-fil-A");
    const people = boardFor("people");
    expect(suggest("unitedst", people.names)[0].name.c).toBe("USA");
  });

  it("knows every country for a list of countries, ranked or not", () => {
    const people = boardFor("people");
    expect(named("Tuvalu", people.names)?.c).toBe("TUV");
    expect(people.rank.get("IND")).toBe(1);
    expect(people.rank.has("TUV")).toBe(false);
  });

  it("shows first letters and leaves gaps for the rest", () => {
    expect(lettersOf("Burger King")).toEqual([
      ["B", 5],
      ["K", 3],
    ]);
    expect(lettersOf("Dunkin'")).toEqual([["D", 5]]);
    expect([1, 2, 3, 11, 12, 13, 21, 22, 40].map(ordinal)).toEqual(
      "1st 2nd 3rd 11th 12th 13th 21st 22nd 40th".split(" "),
    );
  });
});

describe("the lists", () => {
  it("are all fair: ten, a source and a date, and every name one answer", () => {
    for (const list of data.lists) {
      const { names, ten: top } = boardOf(list, data.pools);
      expect(top.filter(Boolean), list.id).toHaveLength(TEN);
      expect(list.url, list.id).toMatch(/^https:\/\//);
      expect(list.date, list.id).toMatch(/\d{4}$/);
      const typed = new Map<string, string>();
      for (const { c, n, a = [] } of names)
        for (const text of [n, ...a]) {
          const key = fold(text).replace(/ /g, "");
          expect(typed.get(key) ?? c, `${list.id}: ${text}`).toBe(c);
          typed.set(key, c);
        }
    }
  });

  it("play once each before any comes round again, starting with fast food", () => {
    expect(new Set(data.daily).size).toBe(data.lists.length);
    expect(data.lists[todays(data, SINCE).i].id).toBe("fast-food");
    expect(todays(data, SINCE + data.daily.length)).toEqual({
      list: data.daily.length + 1,
      i: data.daily[0],
    });
  });

  it("never have More give away one of the next 30 days", () => {
    for (const day of [SINCE, SINCE + 40, SINCE + 80]) {
      const order = moreOrder(data, day);
      expect(order.length).toBeGreaterThan(40);
      for (let i = 0; i <= 30; i++)
        expect(order).not.toContain(todays(data, day + i).i);
    }
  });
});

describe("saving and sharing", () => {
  it("drops anything saved that isn't on the list", () => {
    expect(
      readProgress(
        { picks: ["Wendy's", "Wendy's", "Nope", 4], hints: [3, 11, "2"] },
        chains,
      ),
    ).toEqual({ picks: ["Wendy's"], hints: [3], shown: false });
  });

  it("shares the ten as squares without naming any", () => {
    const p = {
      picks: ["McDonald's", "KFC", "Taco Bell"],
      hints: [4],
      shown: true,
    };
    const [title, squares, line, score] = shareLines(chains, p);
    expect(title).toBe(chains.list.title);
    expect([...squares].slice(0, 5)).toEqual([..."🟩⬛⬛🟨⬛"]);
    expect(line).toBe("2 of 10, 1 miss");
    expect(score).toBe("440 / 5,000");
  });
});
