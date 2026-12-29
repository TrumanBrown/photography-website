import { describe, expect, it } from "vitest";
import guesses from "../../../scripts/top-ten-guesses.json";
import raw from "./top-ten.json";
import { dayOf } from "./puzzle-daily";
import {
  MAX_SCORE,
  MISSES,
  MISS_COST,
  TEN,
  TOP_TEN,
  boardOf,
  find,
  fresh,
  keyOf,
  lettersOf,
  missLine,
  moreOrder,
  offersFor,
  ordinal,
  readProgress,
  shareLines,
  stateOf,
  todays,
  worthOf,
  type Board,
  type Data,
  type Names,
} from "./top-ten-core";

const data = raw as unknown as Data;
const SINCE = dayOf(TOP_TEN.since);
const files = import.meta.glob<Names>("./top-ten-names/*.json", {
  eager: true,
  import: "default",
});
const boardFor = (id: string) =>
  boardOf(
    data.lists.find((l) => l.id === id)!,
    data.pools,
    files[`./top-ten-names/${id}.json`],
  );
/** What a guess is told, or undefined when the game has never heard of it. */
const told = (text: string, board: Board) => {
  const c = find(text, board)?.c;
  return c && (board.free.get(c) ?? missLine(board, c));
};
const offered = (text: string, board: Board) =>
  offersFor(text, board, new Set(), 40).map(({ name }) => name.n);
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
    const wrong = [...chains.rank.keys()].slice(TEN);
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
    for (const [typed, id, n] of [
      ["mcdonalds", "fast-food", "McDonald's"],
      ["Chick fil a", "fast-food", "Chick-fil-A"],
      ["dominos pizza", "fast-food", "Domino's"],
      ["BK", "fast-food", "Burger King"],
      ["mt everest", "mountains", "Mount Everest"],
      ["mississippi river", "rivers", "Mississippi and Missouri"],
      ["raccoons", "us-mammals", "Common Raccoon"],
      ["ohare airport", "us-airports", "Chicago O'Hare"],
      ["pele", "home-runs", undefined],
    ])
      expect(find(typed!, boardFor(id!))?.n, typed).toBe(n);
  });

  it("offers a name from its first letters, or one that's nearly right", () => {
    expect(offered("chickf", chains)[0]).toBe("Chick-fil-A");
    expect(offered("unitedst", boardFor("people"))[0]).toBe("United States");
    const cities = boardFor("us-cities");
    expect(offered("pheonix", cities)[0]).toBe("Phoenix");
    expect(offered("new", cities).slice(0, 4)).toEqual(
      "New Braunfels,New Haven,New Orleans,New York".split(","),
    );
  });

  it("never offers names in the order of the list", () => {
    for (const { id } of data.lists) {
      const board = boardFor(id);
      if (board.names.length < 60) continue;
      const own = offersFor("ma", board, new Set(), 40)
        .filter(({ name, via }) => !via && /^ma/i.test(name.n))
        .map(({ name }) => name.n);
      if (board.deep < 800)
        expect(own, id).toEqual(
          own.toSorted((a, b) => a.localeCompare(b, "en")),
        );
    }
  });
});

describe("a wrong guess", () => {
  it("is told where it really came", () => {
    const cities = boardFor("us-cities");
    expect(told("boston", cities)).toBe("Boston is 25th");
    expect(told("atlanta", cities)).toBe("Atlanta is 36th");
    expect(told("denmark", boardFor("land"))).toMatch(/^Denmark is 1\d\dth$/);
    expect(told("the philippines", boardFor("people"))).toBe(
      "The Philippines is 14th",
    );
    expect(told("denali", boardFor("mountains"))).toBe(
      "Denali isn't in the top 108",
    );
  });

  it("costs nothing when it would be fair to try and doesn't count", () => {
    for (const [text, id] of [
      ["washington dc", "states-dense"],
      ["puerto rico", "states-people"],
      ["greenland", "coastlines"],
      ["eiffel tower", "buildings"],
      ["lebron", "nba-points"],
      ["ps5", "consoles"],
      ["owl", "us-birds"],
      ["golden gate", "parks-visited"],
    ]) {
      const board = boardFor(id);
      expect(board.free.has(find(text, board)!.c), text).toBe(true);
    }
  });

  it("is something the game has heard of", () => {
    // Written by somebody who had only seen the questions.
    const unknown = Object.entries(guesses).flatMap(([id, all]) => {
      const board = boardFor(id);
      return all
        .filter((text) => !find(text, board) && !offered(text, board).length)
        .map((text) => `${id}: ${text}`);
    });
    expect(unknown).toEqual([]);
  });
});

describe("the letters", () => {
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
      const { names, rank, ten: top } = boardFor(list.id);
      expect(top.filter(Boolean), list.id).toHaveLength(TEN);
      expect([...rank.keys()].slice(0, TEN)).toEqual(list.top.map((r) => r.n));
      expect(list.url, list.id).toMatch(/^https:\/\//);
      expect(list.date, list.id).toMatch(/\d{4}$/);
      const typed = new Map<string, string>();
      for (const { c, n, a = [] } of names)
        for (const text of [n, ...a]) {
          const key = keyOf(text).replace(/ /g, "");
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
