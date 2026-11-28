import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MAX,
  PER_DAY,
  currentHand,
  pointsOf,
  priceNow,
  readLogs,
  ringFor,
  shareLines,
  tierOf,
  worth,
  type HandLog,
  type OutOfPlaceData,
} from "./out-of-place-game";
import { km, TIER_SQUARE } from "./pixel-game";
import { nameParts } from "./day-list-names";
import { speciesName } from "../species-name";
import data from "./out-of-place.json";
import daily from "./day-list.json";
import photos from "./day-list-photos.json";
import written from "./day-list-facts.json";

const D = data as unknown as OutOfPlaceData;
const hands = D.days.flat();
const log = (wrong: number[], clues: HandLog["clues"] = [], done = true) => ({
  wrong,
  clues,
  done,
});

describe("what a hand is worth", () => {
  it("halves with each wrong card and takes each clue's price", () => {
    expect(worth([], 0)).toBe(1000);
    expect(worth([], 1)).toBe(500);
    expect(worth([], 2)).toBe(250);
    expect(worth([], 3)).toBe(0);
    expect(worth(["region"], 0)).toBe(800);
    expect(worth(["region", "month"], 0)).toBe(700);
    expect(worth(["month"], 1)).toBe(450);
  });

  it("prices a clue at what it takes off, whenever it's bought", () => {
    for (const wrongs of [0, 1, 2]) {
      expect(worth([], wrongs) - worth(["region"], wrongs)).toBe(
        priceNow("region", wrongs),
      );
      expect(worth([], wrongs) - worth(["month"], wrongs)).toBe(
        priceNow("month", wrongs),
      );
    }
  });

  it("gives the verdict by tries, and spot on only without clues", () => {
    expect(tierOf(log([]))).toBe(4);
    expect(tierOf(log([], ["month"]))).toBe(3);
    expect(tierOf(log([2]))).toBe(2);
    expect(tierOf(log([2, 4], ["region"]))).toBe(1);
    expect(tierOf(log([0, 1, 2]))).toBe(0);
    expect(pointsOf(log([0, 1, 2]))).toBe(0);
    expect(pointsOf(log([1], ["region"]))).toBe(400);
    expect(pointsOf(log([1], [], false))).toBe(0);
  });
});

describe("the ring a wrong card draws", () => {
  it("always holds the place, and the second is smaller", () => {
    for (const h of hands.slice(0, 20)) {
      const a = ringFor(h.place.at, 3, 1);
      const b = ringFor(h.place.at, 3, 2);
      expect(km(a.c, h.place.at)).toBeLessThan(a.km);
      expect(km(b.c, h.place.at)).toBeLessThan(b.km);
      expect(b.km).toBeLessThan(a.km);
    }
  });
});

describe("saved progress", () => {
  it("reads today's play and drops junk", () => {
    const logs = readLogs({
      hands: [
        { wrong: [1, 1, 9, -1], clues: ["month", "nope"], done: true },
        { wrong: [0, 2, 3, 4] },
        "junk",
      ],
    });
    expect(logs).toHaveLength(PER_DAY);
    expect(logs[0]).toEqual({ wrong: [1], clues: ["month"], done: true });
    expect(logs[1]).toEqual({ wrong: [0, 2, 3], clues: [], done: true });
    expect(logs[2]).toEqual({ wrong: [], clues: [], done: false });
    expect(readLogs("nonsense")[0].done).toBe(false);
  });

  it("plays the first hand not finished, or ends the set", () => {
    const logs = readLogs(null);
    expect(currentHand(logs)).toBe(0);
    logs[0].done = true;
    logs[1].done = true;
    expect(currentHand(logs)).toBe(2);
    for (const l of logs) l.done = true;
    expect(currentHand(logs)).toBe(PER_DAY);
  });

  it("shares a square per hand, the total and the clues", () => {
    const logs = [
      log([]),
      log([], ["region"]),
      log([3]),
      log([0, 1]),
      log([0, 1, 2]),
    ];
    expect(shareLines(logs, TIER_SQUARE)).toEqual([
      "\u{1F3AF}\u{1F7E9}\u{1F7E8}\u{1F7E7}\u{1F7E5}",
      `${(1000 + 800 + 500 + 250).toLocaleString("en-US")} / 5,000 \u00b7 1 clue`,
    ]);
  });
});

describe("the hands", () => {
  const dailyIds = new Set(
    (daily as { rounds: { placeId: number }[] }).rounds.map((r) => r.placeId),
  );

  it("make at least two weeks of five, from the launch day", () => {
    expect(D.epoch).toBe("2026-11-28");
    expect(D.days.length).toBeGreaterThanOrEqual(14);
    for (const day of D.days) expect(day).toHaveLength(PER_DAY);
    expect(MAX).toBe(1000);
  });

  it("have five locals and one stowaway, all different animals", () => {
    for (const h of hands) {
      expect(h.cards).toHaveLength(6);
      expect(h.cards.filter((c) => c.stow)).toHaveLength(1);
      expect(new Set(h.cards.map((c) => c.id)).size).toBe(6);
      for (const c of h.cards) {
        expect(["Plantae", "Fungi", "Chromista", "Protozoa"]).not.toContain(
          c.group,
        );
      }
    }
  });

  it("put the stowaway in different slots", () => {
    const slots = new Set(hands.map((h) => h.cards.findIndex((c) => c.stow)));
    expect(slots.size).toBeGreaterThanOrEqual(5);
  });

  // So Out of place never gives away a day of Narrow nature.
  it("never use Narrow nature's daily places, as a place or a home", () => {
    expect(
      hands
        .filter(
          (h) => dailyIds.has(h.place.placeId) || dailyIds.has(h.home.placeId),
        )
        .map((h) => h.place.name),
    ).toEqual([]);
  });

  it("never repeat a place in a day, and use one twice at most with new species", () => {
    const seen = new Map<number, Set<number>>();
    for (const day of D.days) {
      expect(new Set(day.map((h) => h.place.placeId)).size).toBe(day.length);
      for (const h of day) {
        const before = seen.get(h.place.placeId) ?? new Set<number>();
        const locals = h.cards.filter((c) => !c.stow).map((c) => c.id);
        expect(locals.filter((id) => before.has(id))).toEqual([]);
        expect(before.size).toBeLessThanOrEqual(5);
        locals.forEach((id) => before.add(id));
        seen.set(h.place.placeId, before);
      }
    }
  });

  it("have locals with two or more records at the place in the month", () => {
    for (const h of hands) {
      for (const c of h.cards.filter((x) => !x.stow)) {
        expect(
          c.records,
          `${c.name} at ${h.place.name}`,
        ).toBeGreaterThanOrEqual(2);
        expect(["native", "introduced", "endemic"]).toContain(c.standing);
      }
      expect(h.check).toContain(`place_id=${h.place.placeId}`);
    }
  });

  it("have stowaways never recorded in the wild within 300 km of the place", () => {
    for (const h of hands) {
      const ev = h.evidence;
      const s = h.cards.find((c) => c.stow)!;
      expect(ev.research, s.name).toBe(0);
      expect(ev.wild, s.name).toBe(0);
      expect(ev.margin).toBe(300);
      expect(ev.radius).toBeGreaterThanOrEqual(300);
      expect(ev.url).toContain(`taxon_id=${s.id}`);
      expect(ev.url).toContain(`radius=${ev.radius}`);
      // The circle round the place's middle holds its whole box plus 300 km.
      const b = h.place.bbox;
      for (const [lon, lat] of [
        [b.w, b.n],
        [b.e, b.s],
        [b.w, b.s],
        [b.e, b.n],
      ]) {
        expect(km(h.place.at, { lon, lat }) + 300).toBeLessThanOrEqual(
          ev.radius,
        );
      }
      expect(s.records).toBeGreaterThanOrEqual(2);
    }
  });

  it("send each stowaway home to another place, the right distance away", () => {
    for (const h of hands) {
      expect(h.home.placeId).not.toBe(h.place.placeId);
      expect(Math.abs(km(h.place.at, h.home.at) - h.home.km)).toBeLessThan(1);
    }
  });

  it("frame each place inside its region", () => {
    for (const h of hands) {
      const r = h.place.regionBox;
      expect(h.place.at.lon).toBeGreaterThanOrEqual(r.w);
      expect(h.place.at.lon).toBeLessThanOrEqual(r.e);
      expect(h.place.at.lat).toBeGreaterThanOrEqual(r.s);
      expect(h.place.at.lat).toBeLessThanOrEqual(r.n);
    }
  });

  // Never ND, never a photo Narrow nature skips for writing on it, and only
  // from the open-data bucket the CSP allows.
  it("use checked photos under open licences", () => {
    const skip = photos.skip as Record<string, string>;
    const allowed = ["CC0", "CC BY", "CC BY-SA", "CC BY-NC", "CC BY-NC-SA"];
    for (const h of hands) {
      for (const c of h.cards) {
        expect(allowed, c.name).toContain(c.licence);
        expect(c.photo).toMatch(
          /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/medium\.\w+$/,
        );
        expect(skip[/\/photos\/(\d+)\//.exec(c.photo)![1]]).toBeUndefined();
        expect(c.by.trim()).not.toBe("");
      }
    }
  });

  it("carry Narrow nature's written facts, to site-copy's rule", () => {
    const facts = (
      written as { facts: Record<string, { fact: string; why?: string }> }
    ).facts;
    const words = (f: string) => f.split(/\s+/).filter(Boolean).length;
    for (const h of hands) {
      for (const c of h.cards) {
        if (!c.fact) {
          expect(facts[c.id]?.why, c.name).toBeTruthy();
          continue;
        }
        expect(c.fact, c.name).toBe(facts[c.id]?.fact ?? c.fact);
        expect(words(c.fact)).toBeGreaterThanOrEqual(12);
        expect(words(c.fact)).toBeLessThanOrEqual(25);
        expect(c.fact).toMatch(/\.['"]?$/);
        expect(c.fact).not.toMatch(/[.?!]['"]? +[A-Z]|[\u2013\u2014]| - /);
        expect(c.fact).not.toMatch(
          /^(did you know|fun fact|interestingly|believe it or not)\b/i,
        );
      }
    }
  });

  it("hide every place in a name until the answer", () => {
    const left: string[] = [];
    for (const h of hands) {
      for (const c of h.cards) {
        const words = nameParts(speciesName(c.name, { midSentence: true }))
          .filter((p) => !p.hidden)
          .flatMap((p) => p.text.trim().split(" "));
        for (const w of words) {
          if (/^\p{Lu}/u.test(w) && !/['\u2019]s?$/.test(w) && w !== "Mormon") {
            left.push(`${c.name} (${h.place.name})`);
          }
        }
      }
    }
    expect(left).toEqual([]);
  });

  it("name species in sentence case", () => {
    for (const h of hands) {
      for (const c of h.cards) expect(c.name).toBe(speciesName(c.name));
    }
  });
});

describe("the page's words", () => {
  const page = readFileSync(
    new URL("../../components/hobbies/OutOfPlace.astro", import.meta.url),
    "utf8",
  );
  it("say the stowaway's distance the way the data checks it", () => {
    expect(page).toContain(`within ${D.margin} km`);
  });
});
