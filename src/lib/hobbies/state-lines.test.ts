import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import raw from "./state-lines.json";
import {
  STATES,
  moreOrder,
  named,
  pickOf,
  shareLines,
  unpackShape,
  type Data,
} from "./good-neighbors-core";
import { dayOf } from "./puzzle-daily";

const data = raw as unknown as Data;
const roundOf = (c: string) => data.rounds.find((r) => r.c === c)!;
const near = (c: string) => roundOf(c).n.map((n) => n.c);
const dir = new URL("./state-lines-shapes/", import.meta.url);

describe("State lines", () => {
  it("has the 48 states that touch another, and all 50 to guess", () => {
    expect(data.rounds).toHaveLength(48);
    expect(data.names.filter(({ k }) => k)).toHaveLength(50);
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

  it("shares under its own word", () => {
    const byCode = new Map(data.names.map((n) => [n.c, n]));
    const p = { tries: ["ME"], shown: false, picks: ["NH"], ended: false };
    expect(shareLines(roundOf("ME"), p, byCode, STATES)).toEqual([
      "State \u{1F3AF}",
      "Borders \u{1F7E9}",
      "5,000 / 5,000",
    ]);
  });
});
