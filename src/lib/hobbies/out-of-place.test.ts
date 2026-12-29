import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  MAX,
  PER_DAY,
  RING_KM,
  RING_MILES,
  currentHand,
  pointsOf,
  priceNow,
  readLogs,
  readMoreSet,
  ringFor,
  setTotal,
  shareLines,
  tierOf,
  unpackSet,
  worth,
  type Hand,
  type HandLog,
  type PackedData,
} from "./out-of-place-game";
import { km, TIER_SQUARE } from "./pixel-game";
import type { Box, LonLat } from "./day-list-map";
import { nameParts } from "./day-list-names";
import { speciesName } from "../species-name";
import { milesToKm } from "../units";
import dailyData from "./out-of-place.json";
import moreData from "./out-of-place-more.json";
import nnDaily from "./day-list.json";
import nnExtra from "./day-list-extra.json";
import nnPhotos from "./day-list-photos.json";
import nnWritten from "./day-list-facts.json";
import ownPhotos from "./out-of-place-photos.json";
import plan from "../../../scripts/out-of-place-plan.json";
import nnPlaces from "../../../scripts/day-list-places.json";

const DAILY = dailyData as unknown as PackedData;
const MORE = moreData as unknown as PackedData;
const days = DAILY.sets.map((_, i) => unpackSet(DAILY, i));
const extras = MORE.sets.map((_, i) => unpackSet(MORE, i));
const everyHand = [...days.flat(), ...extras.flat()];
const log = (wrong: number[], clues: HandLog["clues"] = [], done = true) => ({
  wrong,
  clues,
  done,
});
const stowOf = (h: Hand) => h.cards.find((c) => c.stow)!;
const localsOf = (h: Hand) => h.cards.filter((c) => !c.stow);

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
  it("is the round number of miles a player reads, and always holds the place", () => {
    expect(RING_MILES).toEqual([1000, 300]);
    expect(RING_KM.map((k) => Math.round(k))).toEqual([1609, 483]);
    for (const h of everyHand.slice(0, 40)) {
      const a = ringFor(h.place.at, 3, 1);
      const b = ringFor(h.place.at, 3, 2);
      expect(a.km).toBeCloseTo(milesToKm(1000));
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

  it("keeps the More set in progress beside the More memory, and only one that fits", () => {
    const raw = {
      day: 1,
      played: [3],
      scores: {},
      seen: { 3: 1 },
      current: { set: 3, at: 4, hands: [{ wrong: [], clues: [], done: true }] },
    };
    const cur = readMoreSet(raw, 10)!;
    expect(cur.set).toBe(3);
    // It can't be on a hand past the first one left to play.
    expect(cur.at).toBe(1);
    expect(readMoreSet(raw, 3)).toBeNull();
    expect(readMoreSet({ current: { set: "x" } }, 10)).toBeNull();
    expect(readMoreSet(null, 10)).toBeNull();
    expect(setTotal([log([]), log([1]), log([0, 1, 2])])).toBe(1500);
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

describe("how many", () => {
  it("runs the daily sets 120 days from the launch day without a repeat", () => {
    expect(DAILY.epoch).toBe("2026-11-28");
    expect(DAILY.sets.length).toBeGreaterThanOrEqual(120);
    for (const day of days) expect(day).toHaveLength(PER_DAY);
    expect(MAX).toBe(1000);
  });

  // 104 sets on 2026-11-28, ten days of ten: as many as photos checked by
  // eye could fill (docs/out-of-place-data.md).
  it("deals More sets from a pool of its own", () => {
    expect(MORE.sets.length).toBeGreaterThanOrEqual(100);
    for (const set of extras) expect(set).toHaveLength(PER_DAY);
  });

  // The first fourteen days were live before the pools grew; they stay as
  // they were, hand for hand.
  it("keeps the first fourteen days where they were", () => {
    const first = (plan as { daily: { p: number; s: number }[][] }).daily;
    expect(days[0].map((h) => h.place.name)).toEqual([
      "Channel Islands National Park",
      "The Swiss National Park",
      "Amboseli",
      "Bako National Park",
      "Kangaroo Island",
    ]);
    expect(stowOf(days[0][0]).name).toBe("Yellow-legged gull");
    for (let d = 0; d < 14; d++) {
      expect(days[d].map((h) => h.place.placeId)).toEqual(
        first[d].map((h) => h.p),
      );
      expect(days[d].map((h) => stowOf(h).id)).toEqual(
        first[d].map((h) => h.s),
      );
    }
  });

  it("stays light: daily in the page under 150 KB gzipped, More under 1.5 MB", () => {
    const size = (p: string) =>
      gzipSync(readFileSync(new URL(p, import.meta.url))).length;
    expect(size("./out-of-place.json")).toBeLessThan(150_000);
    expect(size("./out-of-place-more.json")).toBeLessThan(1_500_000);
  });
});

describe("the hands", () => {
  const nnRounds = (
    nnDaily as {
      rounds: { placeId: number; name: string; bbox?: Box; at?: LonLat }[];
    }
  ).rounds;
  // Places queued for Narrow nature's daily list have no round, so no box, yet.
  const nnQueued = new Set(nnPlaces.daily.map((p) => p.id));
  const inside = (pt: LonLat | undefined, b: Box | undefined) =>
    !!pt &&
    !!b &&
    pt.lon >= b.w &&
    pt.lon <= b.e &&
    pt.lat >= b.s &&
    pt.lat <= b.n;
  const overlap = (a: Box, b: Box) =>
    a.w <= b.e && b.w <= a.e && a.s <= b.n && b.s <= a.n;
  // The same place to a player: the same id, boxes that share any ground, or
  // a middle inside the other's box. Five slipped past a test of ids alone.
  const nnTouching = (p: { placeId: number; bbox: Box; at: LonLat }) =>
    nnQueued.has(p.placeId)
      ? `queued ${p.placeId}`
      : nnRounds.find(
          (r) =>
            r.placeId === p.placeId ||
            (r.bbox && overlap(r.bbox, p.bbox)) ||
            inside(p.at, r.bbox) ||
            inside(r.at, p.bbox),
        )?.name;

  it("have five locals and one stowaway, all different animals", () => {
    for (const h of everyHand) {
      expect(h.cards).toHaveLength(6);
      expect(h.cards.filter((c) => c.stow)).toHaveLength(1);
      expect(new Set(h.cards.map((c) => c.id)).size).toBe(6);
      for (const c of h.cards) {
        expect(["Plantae", "Fungi", "Chromista", "Protozoa"]).not.toContain(
          c.group,
        );
        expect(c.name, `${c.id}`).not.toBe("");
      }
    }
  });

  // A butterfly from the wrong continent among butterflies takes a
  // specialist, and a third of the hands asked for one (2026-12-29). The 33
  // days already played, or on the board that day, stay as they were.
  it("never make an insect or a spider the stowaway, nor deal more than two", () => {
    const bug = (c: { group: string }) => /^(Insecta|Arachnida)$/.test(c.group);
    expect(
      [...days.slice(33).flat(), ...extras.flat()]
        .filter((h) => bug(stowOf(h)) || h.cards.filter(bug).length > 2)
        .map((h) => `${h.place.name}: ${stowOf(h).name}`),
    ).toEqual([]);
  });

  it("put the stowaway in different slots", () => {
    const slots = new Map<number, number>();
    for (const h of everyHand) {
      const i = h.cards.findIndex((c) => c.stow);
      slots.set(i, (slots.get(i) ?? 0) + 1);
    }
    expect(slots.size).toBe(6);
    for (const n of slots.values())
      expect(n).toBeGreaterThan(everyHand.length / 12);
  });

  // So Out of place never gives away a day of Narrow nature.
  it("never use Narrow nature's daily places, as a place or a home", () => {
    expect(
      everyHand.flatMap((h) =>
        [h.place, h.home].flatMap((p) => {
          const nn = nnTouching(p);
          return nn ? [`${h.place.name}: ${p.name} is ${nn}`] : [];
        }),
      ),
    ).toEqual([]);
  });

  // So an extra can never spoil a future day.
  it("keep More sets to places the daily sets never use", () => {
    const daily = new Set(days.flat().map((h) => h.place.placeId));
    expect(
      extras
        .flat()
        .filter((h) => daily.has(h.place.placeId))
        .map((h) => h.place.name),
    ).toEqual([]);
  });

  it("never repeat a place or a stowaway in a set, nor yesterday's stowaway", () => {
    for (const sets of [days, extras]) {
      sets.forEach((set, i) => {
        const places = set.map((h) => h.place.placeId);
        expect(new Set(places).size).toBe(PER_DAY);
        const stows = set.map((h) => stowOf(h).id);
        expect(new Set(stows).size).toBe(PER_DAY);
        for (const h of set) expect(places).not.toContain(h.home.placeId);
        if (sets === days && i > 0) {
          const before = days[i - 1].map((h) => stowOf(h).id);
          expect(stows.filter((s) => before.includes(s))).toEqual([]);
        }
      });
    }
  });

  it("show no species twice in a set, since the fourteen days picked by hand", () => {
    const sets = [...days.slice(14), ...extras];
    for (const set of sets) {
      const ids = set.flatMap((h) => h.cards.map((c) => c.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("bring a place back only with five new locals", () => {
    for (const sets of [days, extras]) {
      const seen = new Map<number, Set<number>>();
      for (const h of sets.flat()) {
        const before = seen.get(h.place.placeId) ?? new Set<number>();
        const locals = localsOf(h).map((c) => c.id);
        expect(
          locals.filter((id) => before.has(id)),
          h.place.name,
        ).toEqual([]);
        locals.forEach((id) => before.add(id));
        seen.set(h.place.placeId, before);
      }
    }
  });

  it("have locals with two or more records at the place in the month", () => {
    for (const h of everyHand) {
      for (const c of localsOf(h)) {
        expect(
          c.records,
          `${c.name} at ${h.place.name}`,
        ).toBeGreaterThanOrEqual(2);
        expect(["native", "introduced", "endemic"]).toContain(c.standing);
      }
      expect(h.check).toContain(`place_id=${h.place.placeId}`);
      expect(h.check).toContain(`month=${h.place.month}`);
    }
  });

  it("have stowaways never recorded in the wild within 200 miles of the place", () => {
    expect(DAILY.marginMiles).toBe(200);
    expect(MORE.marginMiles).toBe(200);
    const margin = milesToKm(200);
    for (const h of everyHand) {
      const ev = h.evidence;
      const s = stowOf(h);
      expect(ev.research, s.name).toBe(0);
      expect(ev.wild, s.name).toBe(0);
      expect(ev.url).toContain(`taxon_id=${s.id}`);
      expect(ev.url).toContain(`radius=${ev.radius}`);
      // The circle round the place's middle holds its whole box plus 200 miles.
      const b = h.place.bbox;
      for (const [lon, lat] of [
        [b.w, b.n],
        [b.e, b.s],
        [b.w, b.s],
        [b.e, b.n],
      ]) {
        expect(km(h.place.at, { lon, lat }) + margin).toBeLessThanOrEqual(
          ev.radius,
        );
      }
      expect(s.records).toBeGreaterThanOrEqual(2);
    }
  });

  it("send each stowaway home to another place, the right distance away", () => {
    for (const h of everyHand) {
      expect(h.home.placeId).not.toBe(h.place.placeId);
      expect(Math.abs(km(h.place.at, h.home.at) - h.home.km)).toBeLessThan(1);
      expect(h.home.km).toBeGreaterThan(milesToKm(200));
    }
  });

  it("frame each place inside its region", () => {
    for (const h of everyHand) {
      const r = h.place.regionBox;
      expect(r, h.place.name).toBeTruthy();
      expect(h.place.at.lon).toBeGreaterThanOrEqual(r.w);
      expect(h.place.at.lon).toBeLessThanOrEqual(r.e);
      expect(h.place.at.lat).toBeGreaterThanOrEqual(r.s);
      expect(h.place.at.lat).toBeLessThanOrEqual(r.n);
    }
  });

  // Never ND, never a photo with writing on it, only from the open-data
  // bucket the CSP allows, and one photo a species everywhere it shows.
  it("use checked photos under open licences, one per species", () => {
    const nnSkip = nnPhotos.skip as Record<string, string>;
    const own = ownPhotos as {
      checked: Record<string, number>;
      skip: Record<string, string>;
    };
    const nnPhoto = new Map<number, Set<string>>();
    for (const r of [
      ...(nnDaily as { rounds: { clues: { id: number; photo: string }[] }[] })
        .rounds,
      ...(nnExtra as { rounds: { clues: { id: number; photo: string }[] }[] })
        .rounds,
    ])
      for (const c of r.clues) {
        if (!nnPhoto.has(c.id)) nnPhoto.set(c.id, new Set());
        nnPhoto.get(c.id)!.add(c.photo);
      }
    const allowed = ["CC0", "CC BY", "CC BY-SA", "CC BY-NC", "CC BY-NC-SA"];
    const photoOf = new Map<number, string>();
    for (const h of everyHand) {
      for (const c of h.cards) {
        expect(allowed, c.name).toContain(c.licence);
        expect(c.photo).toMatch(
          /^https:\/\/inaturalist-open-data\.s3\.amazonaws\.com\/photos\/\d+\/medium\.\w*$/,
        );
        const id = /\/photos\/(\d+)\//.exec(c.photo)![1];
        expect(nnSkip[id], c.name).toBeUndefined();
        expect(own.skip[id], c.name).toBeUndefined();
        expect(
          Boolean(nnPhoto.get(c.id)?.has(c.photo)) || own.checked[id] === c.id,
          `${c.name}: photo ${id} checked`,
        ).toBe(true);
        expect(c.by.trim()).not.toBe("");
        expect(c.by).not.toMatch(/Ã|Â/);
        const before = photoOf.get(c.id);
        if (before) expect(c.photo, c.name).toBe(before);
        photoOf.set(c.id, c.photo);
      }
    }
  });

  it("carry Narrow nature's written facts on daily stowaways only, to site-copy's rule", () => {
    const facts = (nnWritten as { facts: Record<string, { fact: string }> })
      .facts;
    const words = (f: string) => f.split(/\s+/).filter(Boolean).length;
    for (const h of days.flat()) {
      // Only the stowaway's fact is shown.
      for (const c of h.cards.filter((x) => x.stow)) {
        if (!c.fact) continue;
        expect(facts[c.id]?.fact, c.name).toBeTruthy();
        expect(words(c.fact)).toBeGreaterThanOrEqual(12);
        expect(words(c.fact)).toBeLessThanOrEqual(25);
        expect(c.fact).toMatch(/\.['"]?$/);
        expect(c.fact).not.toMatch(/[.?!]['"]? +[A-Z]|[\u2013\u2014]| - /);
        expect(c.fact).not.toMatch(
          /^(did you know|fun fact|interestingly|believe it or not)\b/i,
        );
      }
    }
    // Nothing in More sets is written by hand.
    for (const h of extras.flat())
      for (const c of h.cards) expect(c.fact).toBe("");
  });

  it("hide every place in a name until the answer", () => {
    const left: string[] = [];
    for (const h of everyHand) {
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
    expect([...new Set(left)]).toEqual([]);
  });

  it("name species in sentence case", () => {
    for (const h of everyHand) {
      for (const c of h.cards) expect(c.name).toBe(speciesName(c.name));
    }
  });
});

// Every number a visitor reads is in US units; the data stays metric inside.
describe("US units", () => {
  const metric =
    /\d\s?(km|m|cm|mm|kg|ha)\b|\bkm\b|kilomet|centimet|millimet|\bmetres?\b|\bmeters?\b|kilograms?|\bgrams?\b|hectares?|°C|celsius/i;
  const page = readFileSync(
    new URL("../../components/hobbies/OutOfPlace.astro", import.meta.url),
    "utf8",
  );
  const script = readFileSync(
    new URL("./out-of-place.ts", import.meta.url),
    "utf8",
  );

  it("say the stowaway's distance the way the data checks it", () => {
    expect(page).toContain(`within ${DAILY.marginMiles} miles`);
    expect(page).not.toMatch(/within \d+ km/);
  });

  it("leave no km or metres in the markup or in strings the page builds", () => {
    // The markup outside its style block, and every template or quoted
    // string in the script (code comments aside).
    const markup = page
      .replace(/<style[\s\S]*?<\/style>/, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    const visible = markup.replace(/<[^>]+>/g, " ");
    expect(visible).not.toMatch(metric);
    const strings = script
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
      .match(/`[^`]*`|"[^"\n]*"/g)!;
    // What a template prints, without the code inside its ${...}.
    const bad = strings
      .map((s) => s.replace(/\$\{[^}]*\}/g, ""))
      .filter((s) => /\bkm\b|kilomet|\d\s?m\b/.test(s));
    expect(bad).toEqual([]);
  });

  it("leave none in the data's words: names and facts", () => {
    for (const data of [DAILY, MORE]) {
      for (const [name] of Object.values(data.places))
        expect(name).not.toMatch(metric);
      for (const sp of Object.values(data.species)) {
        expect(String(sp[0])).not.toMatch(metric);
        if (sp[5]) expect(String(sp[5]), String(sp[0])).not.toMatch(metric);
      }
    }
  });
});
