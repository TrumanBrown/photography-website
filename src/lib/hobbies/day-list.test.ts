import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import {
  EPOCH,
  EXTRA_PER_DAY,
  bestPossible,
  coords,
  entryFraction,
  photoCredits,
  pickExtra,
  readDaily,
  readExtra,
  reachLine,
  reachMiles,
  scoreGuess,
  shareText,
  standingLabel,
  tidyFact,
  verdictFor,
  type Round,
} from "./day-list";
import { nameParts } from "./day-list-names";
import { dailyRound, dayOf } from "./puzzle-daily";
import { milesToKm } from "../units";
import { speciesName } from "../species-name";
import puzzles from "./day-list.json";
import extras from "./day-list-extra.json";
import facts from "./day-list-facts.json";
import photos from "./day-list-photos.json";
import endemics from "./day-list-endemics.json";
import oopDaily from "./out-of-place.json";

const daily = puzzles.rounds as Round[];
const extra = extras.rounds as Round[];

describe("the two puzzle sets", () => {
  it("never share a place, so an extra list can't spoil a daily one", () => {
    const ids = new Set(daily.map((r) => r.placeId));
    expect(extra.filter((r) => ids.has(r.placeId))).toEqual([]);
  });

  // The mirror of Out of place's rule for its More sets: a More list never
  // uses an Out of place daily place or home, by id, shared ground, or a
  // middle inside the other's box (2026-11-30). More lists 1 to 68 came
  // first and Out of place built its days from many of them, so the rule
  // holds from list 69 on.
  it("keep More lists off Out of place's daily places", () => {
    type B = { w: number; e: number; s: number; n: number };
    const places = Object.entries(
      (oopDaily as { places: Record<string, (string | number)[]> }).places,
    ).map(([id, [name, w, e, s, n]]) => ({
      id: Number(id),
      name: String(name),
      box: { w, e, s, n } as B,
    }));
    const overlap = (a: B, b: B) =>
      a.w <= b.e && b.w <= a.e && a.s <= b.n && b.s <= a.n;
    const middleIn = (a: B, b: B) => {
      const x = (a.w + a.e) / 2;
      const y = (a.s + a.n) / 2;
      return x >= b.w && x <= b.e && y >= b.s && y <= b.n;
    };
    expect(
      extra
        .slice(68)
        .flatMap((r) =>
          places
            .filter(
              (p) =>
                p.id === r.placeId ||
                overlap(r.bbox, p.box) ||
                middleIn(r.bbox, p.box) ||
                middleIn(p.box, r.bbox),
            )
            .map((p) => `${r.name}: ${p.name}`),
        ),
    ).toEqual([]);
  });

  it("have six species and a real boundary in every round", () => {
    for (const round of [...daily, ...extra]) {
      expect(round.clues).toHaveLength(6);
      expect(round.bbox.w).toBeLessThanOrEqual(round.bbox.e);
      expect(round.bbox.s).toBeLessThanOrEqual(round.bbox.n);
      expect(round.month).toBeGreaterThanOrEqual(1);
      expect(round.month).toBeLessThanOrEqual(12);
    }
  });

  // Abisko opened on two butterflies, a dragonfly and two bumble bees, and 44
  // of the 208 rounds had three insects or more (2026-12-28).
  it("give no round more than two insects or spiders", () => {
    const over = [...daily, ...extra]
      .map((r) => ({
        name: r.name,
        bugs: r.clues.filter((c) => /^(Insecta|Arachnida)$/.test(c.group))
          .length,
      }))
      .filter((r) => r.bugs > 2);
    expect(over).toEqual([]);
  });

  it("hold enough extra places for a week of ten a day", () => {
    expect(new Set(extra.map((r) => r.placeId)).size).toBeGreaterThanOrEqual(
      EXTRA_PER_DAY * 6,
    );
  });

  it("never repeat a daily place", () => {
    expect(new Set(daily.map((r) => r.placeId)).size).toBe(daily.length);
  });

  // A pin anywhere in the box scores as exact, so a box has to be a place.
  // Svalbard's takes in the sea out to Jan Mayen; it was picked before this
  // check and stays.
  it("keep every boundary to a place, not half a hemisphere", () => {
    const big = [...daily, ...extra].filter(
      (r) =>
        r.name !== "Svalbard" &&
        (r.bbox.e - r.bbox.w > 20 || r.bbox.n - r.bbox.s > 15),
    );
    expect(big.map((r) => r.name)).toEqual([]);
  });

  // A More list beside a daily one would give it away, since their local
  // species are the same animals. The builder refuses these too.
  it("keep places apart: 100 km across the two sets, 40 km within one", () => {
    const clamp = (v: number, lo: number, hi: number) =>
      Math.min(hi, Math.max(lo, v));
    const gap = (a: Round["bbox"], b: Round["bbox"]) => {
      const p = {
        lat: clamp(clamp((a.s + a.n) / 2, b.s, b.n), a.s, a.n),
        lon: clamp(clamp((a.w + a.e) / 2, b.w, b.e), a.w, a.e),
      };
      const q = { lat: clamp(p.lat, b.s, b.n), lon: clamp(p.lon, b.w, b.e) };
      const p2 = { lat: clamp(q.lat, a.s, a.n), lon: clamp(q.lon, a.w, a.e) };
      const r = Math.PI / 180;
      const h =
        Math.sin(((q.lat - p2.lat) * r) / 2) ** 2 +
        Math.cos(p2.lat * r) *
          Math.cos(q.lat * r) *
          Math.sin(((q.lon - p2.lon) * r) / 2) ** 2;
      return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
    };
    // Picked by hand before the check: Pacific Rim and Olympic, Biebrza and
    // Bialowieza, Ngorongoro and the Serengeti, Zion and the Grand Canyon.
    const byHand = new Set([
      "68850:69094",
      "119785:138717",
      "69054:188740",
      "50634:69216",
    ]);
    const pair = (a: Round, b: Round) =>
      [a.placeId, b.placeId].sort((x, y) => x - y).join(":");
    const close: string[] = [];
    const sets: [Round[], Round[], number][] = [
      [daily, extra, 100],
      [daily, daily, 40],
      [extra, extra, 40],
    ];
    for (const [one, two, km] of sets) {
      one.forEach((a, i) =>
        two.forEach((b, j) => {
          if (one === two && j <= i) return;
          if (byHand.has(pair(a, b))) return;
          const d = gap(a.bbox, b.bbox);
          if (d < km) close.push(`${a.name} ~ ${b.name} ${Math.round(d)} km`);
        }),
      );
    }
    expect(close).toEqual([]);
  });

  // Ordered by worldwide record count, the first four were Mallards and
  // House Sparrows that ruled nothing out (2026-11-24).
  it("run from the most widespread species to the most local", () => {
    const unordered = [...daily, ...extra].filter((round) =>
      round.clues.some(
        (c, i) =>
          typeof c.reach !== "number" ||
          (i > 0 && c.reach > (round.clues[i - 1].reach ?? 0)),
      ),
    );
    expect(unordered.map((r) => r.name)).toEqual([]);
  });

  // The page reads every photo's pixels for its ring colour, so each loads
  // with CORS, and static.inaturalist.org sends no CORS header: a photo from
  // there wouldn't load at all.
  it("take every photo from iNaturalist's open-data bucket", () => {
    const elsewhere = [...daily, ...extra].flatMap((round) =>
      round.clues
        .map((c) => c.photo)
        .filter(
          (src) =>
            !src.startsWith("https://inaturalist-open-data.s3.amazonaws.com/"),
        ),
    );
    expect(elsewhere).toEqual([]);
  });

  // A name or a caption on a photo can give the place away, as a credit line
  // can: the Oriental turtle-dove carried its Chinese name (2026-11-26).
  it("use no photo listed in day-list-photos.json", () => {
    const skip = photos.skip as Record<string, string>;
    const used = [...daily, ...extra].flatMap((round) =>
      round.clues
        .filter((c) => skip[/\/photos\/(\d+)\//.exec(c.photo)?.[1] ?? ""])
        .map((c) => `${c.name} (${round.name})`),
    );
    expect(used).toEqual([]);
  });

  // iNaturalist flags a species endemic to a whole country or state, so its
  // flag put "Found nowhere else" on the koala at the Great Otway and the
  // alligator in the Everglades: wrong on 72 of 91 cards (2026-11-28).
  it("say a species lives nowhere else only where it was checked by hand", () => {
    const checked = endemics.endemic as Record<string, { label: string }>;
    const wrong = [...daily, ...extra].flatMap((round) =>
      round.clues
        .filter((c) => {
          const entry = checked[`${round.placeId}:${c.id}`];
          const shown = standingLabel(c);
          if (entry) return c.standing !== "endemic" || shown !== entry.label;
          return (
            c.standing === "endemic" || (shown && shown !== "Introduced here")
          );
        })
        .map((c) => `${c.name} (${round.name}): ${standingLabel(c)}`),
    );
    expect(wrong).toEqual([]);
  });
});

// A quarter of the cards named a place: "American robin" on the free first
// card, "Yosemite toad" on Yosemite's last (2026-11-26).
describe("place names in species names", () => {
  const shown = (name: string) =>
    nameParts(name)
      .map((p) => (p.hidden ? "#" : p.text))
      .join("");

  it("hides the place and keeps the kind of animal", () => {
    expect(shown("Australian magpie")).toBe("# magpie");
    expect(shown("South American coati")).toBe("# coati");
    expect(shown("Death Valley pupfish")).toBe("# pupfish");
    expect(shown("Indo-Pacific bottlenose dolphin")).toBe(
      "# bottlenose dolphin",
    );
    expect(shown("Cape robin-chat")).toBe("# robin-chat");
    expect(shown("Western Australian magpie")).toBe("Western # magpie");
    // Sentence case lowercases "Sea", so a phrase has to be known by name.
    expect(shown("Red sea goatfish")).toBe("# goatfish");
    expect(shown("Christmas island red crab")).toBe("# red crab");
  });

  it("leaves people, compass words, habitats and the animal's own name", () => {
    for (const name of [
      "Steller's jay",
      "Eastern spot-billed duck",
      "Austral thrush",
      "Island canary",
      "Alpine coral-fern",
      "Blue-fronted Amazon",
      "Common Mormon swallowtail",
      "Gharial",
    ]) {
      expect(shown(name)).toBe(name);
    }
  });

  // A rebuild can bring in a species named for a place this list doesn't
  // know. Add the word to day-list-names.ts.
  it("leaves no place showing on any card in either list", () => {
    const left: string[] = [];
    for (const round of [...daily, ...extra]) {
      for (const clue of round.clues) {
        const words = nameParts(speciesName(clue.name, { midSentence: true }))
          .filter((p) => !p.hidden)
          .flatMap((p) => p.text.trim().split(" "));
        // Still capitalised mid-sentence and not someone's name: a place.
        // A saint's name ("St. Andrew's cotton stainer", for the cross on its
        // back) and a group's own name kept capitalised as the last word (the
        // amazon parrots, the sierra-finches) aren't places either.
        words.forEach((w, j) => {
          if (w === "St." && /['\u2019]s$/.test(words[j + 1] ?? "")) return;
          if (
            /^\p{Lu}/u.test(w) &&
            !/['\u2019]s?$/.test(w) &&
            w !== "Mormon" &&
            // The color isabelline, not a place.
            w !== "Isabella" &&
            !(/^(Amazon|Sierra-finch)$/.test(w) && j === words.length - 1)
          ) {
            left.push(`${clue.name} (${round.name})`);
          }
        });
      }
    }
    expect(left).toEqual([]);
  });

  // Rounds built since 2026-11-30 carry the countries and states within
  // about 100 km (scripts/day-list-near.mjs). None may show on a card: the
  // Bhutan laughingthrush showed "Bhutan" 25 km from the border.
  it("hides the neighbouring countries and states a round lists", () => {
    const left: string[] = [];
    for (const round of [...daily, ...extra] as (Round & {
      near?: string[];
    })[]) {
      for (const clue of round.clues) {
        const shown = nameParts(speciesName(clue.name, { midSentence: true }))
          .filter((p) => !p.hidden)
          .map((p) => p.text.toLowerCase())
          .join(" ");
        for (const n of round.near ?? []) {
          if (new RegExp(`(^|[^\\p{L}])${n.toLowerCase()}`, "u").test(shown)) {
            left.push(`${clue.name} (${round.name}): ${n}`);
          }
        }
      }
    }
    expect(left).toEqual([]);
  });

  it("leaves no word of the list's own place showing", () => {
    // Words a place's name shares with species names without naming it: the
    // canary of the Canary Islands, a kangaroo on Kangaroo Island.
    const GENERIC = new Set(
      (
        "park national provincial united states forest island islands mount mountain " +
        "mountains valley lake delta point great northern southern western eastern " +
        "north south west east central territory canary kangaroo"
      ).split(" "),
    );
    const fold = (w: string) =>
      w
        .normalize("NFKD")
        .replace(/[^\p{L}]/gu, "")
        .toLowerCase();
    const left: string[] = [];
    for (const round of [...daily, ...extra]) {
      const own = new Set(
        `${round.name} ${round.region}`
          .split(/[\s,()/–-]+/)
          .map(fold)
          .filter((w) => w.length >= 4 && !GENERIC.has(w)),
      );
      for (const clue of round.clues) {
        const words = nameParts(speciesName(clue.name))
          .filter((p) => !p.hidden)
          .flatMap((p) => p.text.trim().split(/[\s-]+/))
          .map(fold);
        if (words.some((w) => own.has(w))) {
          left.push(`${clue.name} (${round.name})`);
        }
      }
    }
    expect(left).toEqual([]);
  });
});

describe("reachLine", () => {
  it("rounds up to two figures in miles, so half its sightings really are within it", () => {
    // 3,229 km is 2,006 miles, 747 km is 464 and 25 km is 15.5.
    expect(reachLine({ reach: 3229, global: 1 })).toBe(
      "Half its sightings within 2,100 miles of the spot",
    );
    expect(reachLine({ reach: 747, global: 1 })).toContain("within 470 miles");
    expect(reachLine({ reach: 25, global: 1 })).toContain("within 16 miles");
  });

  it("draws the ring at the figure the card gives, never inside the reach", () => {
    for (const km of [25, 99, 160.9344, 747, 3229, 6100]) {
      const mi = reachMiles(km);
      expect(milesToKm(mi)).toBeGreaterThanOrEqual(km - 1e-9);
      expect(String(mi).replace(/^(\d\d)0*$/, "$1")).toMatch(/^\d{1,2}$/);
    }
    expect(reachMiles(160.9344)).toBe(100);
  });

  it("falls back to the worldwide count for a species with no reach", () => {
    expect(reachLine({ reach: null, global: 971861 })).toBe(
      "971,861 sightings worldwide",
    );
  });
});

describe("scoreGuess", () => {
  const round = { bbox: { w: 10, e: 12, s: 40, n: 42 }, month: 6 };

  it("pays everything for a pin inside the place in the right month", () => {
    const hit = scoreGuess(round, { lat: 41, lon: 11, month: 5, lines: 1 });
    expect(hit).toMatchObject({ km: 0, off: 0, score: 6000 });
    const late = scoreGuess(round, { lat: 41, lon: 11, month: 5, lines: 6 });
    expect(late.score).toBe(bestPossible(6));
  });

  it("measures to the nearest edge and wraps months round the year", () => {
    const miss = scoreGuess(round, { lat: 41, lon: 13, month: 11, lines: 1 });
    expect(miss.km).toBeGreaterThan(80);
    expect(miss.km).toBeLessThan(90);
    expect(miss.off).toBe(6);
    expect(miss.monthPoints).toBe(0);
  });
});

describe("readDaily", () => {
  const day = 20738;

  it("treats a save from before rounds were remembered as locked in", () => {
    const old = { day, lines: 3, lat: 45, lon: 29, month: 4 };
    expect(readDaily(old, day)).toMatchObject({ lines: 3, done: true });
  });

  it("restores a round in progress without locking it in", () => {
    const half = { day, lines: 2, lat: 45, lon: 29, done: false };
    expect(readDaily(half, day)).toMatchObject({ lines: 2, done: false });
    expect(readDaily({ day, lines: 4 }, day)).toMatchObject({ done: false });
  });

  it("ignores another day's save and junk", () => {
    expect(readDaily({ day: day - 1, lines: 6 }, day)).toBeNull();
    expect(readDaily("nonsense", day)).toBeNull();
  });
});

describe("readExtra", () => {
  const day = 20738;

  it("keeps today's count and scores", () => {
    const saved = {
      day,
      played: [1, 2],
      scores: { "1": 900 },
      seen: [1, 2],
      current: { placeId: 2, lines: 1, done: false },
    };
    expect(readExtra(saved, day)).toEqual(saved);
  });

  it("starts a new day at zero but remembers every place seen", () => {
    const yesterday = {
      day: day - 1,
      played: [1, 2, 3],
      scores: { "1": 900, "2": 10, "3": 4000 },
      seen: [1, 2, 3],
      current: { placeId: 3, lines: 6, done: true },
    };
    expect(readExtra(yesterday, day)).toEqual({
      day,
      played: [],
      scores: {},
      seen: [1, 2, 3],
      current: null,
    });
  });

  it("carries a list left half-played into the new day", () => {
    const yesterday = {
      day: day - 1,
      played: [4],
      scores: {},
      seen: [4],
      current: { placeId: 4, lines: 2, done: false },
    };
    const today = readExtra(yesterday, day);
    expect(today.played).toEqual([4]);
    expect(today.current).toMatchObject({ placeId: 4, lines: 2 });
  });
});

describe("pickExtra", () => {
  it("deals a place this browser hasn't started", () => {
    expect(pickExtra([1, 2, 3], [1, 3], () => 0.99)).toBe(2);
  });

  it("goes back to the one started longest ago once all are seen", () => {
    expect(pickExtra([1, 2, 3], [2, 3, 1])).toBe(2);
  });
});

describe("shareText", () => {
  const text = shareText({
    list: 22,
    date: new Date(2026, 10, 12),
    km: 8024,
    off: 4,
    used: 4,
    total: 6,
    score: 371,
  });

  it("names the list on the first line and ends with where to play", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("Narrow nature list 22, November 12");
    expect(lines.at(-1)).toBe("trumanbrown.com/hobbies/narrow-nature");
  });

  it("keeps the grid and the numbers, the distance in miles", () => {
    expect(text).toContain("\u{1F4D6}".repeat(4) + "\u2B1C".repeat(2));
    expect(text).toContain("4,986 mi off \u00b7 4/6 species \u00b7 371");
  });
});

describe("verdictFor", () => {
  it("changes at 250, 1,000 and 3,000 miles, the bands the share squares use", () => {
    const at = (mi: number) => verdictFor(milesToKm(mi));
    expect([0, 1, 249.9, 250, 999.9, 1000, 2999.9, 3000].map(at)).toEqual([
      "Spot on",
      "Near enough",
      "Near enough",
      "Right part of the world",
      "Right part of the world",
      "Not quite",
      "Not quite",
      "Wrong side of the planet",
    ]);
  });
});

describe("the daily list", () => {
  const old = 39;

  it("plays every day up to the change as the old day-number modulo did", () => {
    for (let day = EPOCH; day < EPOCH + old; day++) {
      const now = dailyRound(day, EPOCH, daily.length);
      expect(now.index).toBe(day % old);
      expect(now.list).toBe((day % old) + 1);
    }
    // November 28, 2026, the day the set began to grow: list 38.
    expect(dailyRound(dayOf("2026-11-28"), EPOCH, daily.length)).toEqual({
      list: 38,
      index: 37,
    });
  });

  it("plays the new rounds in order after the old set, before any repeat", () => {
    const first = dailyRound(EPOCH + old, EPOCH, daily.length);
    expect(first.index).toBe(daily.length > old ? old : 0);
    const seen = new Set<number>();
    for (let day = EPOCH; day < EPOCH + daily.length; day++) {
      seen.add(dailyRound(day, EPOCH, daily.length).index);
    }
    expect(seen.size).toBe(daily.length);
  });

  it("plays 120 different rounds in the 120 days from November 24, 2026", () => {
    const start = dayOf("2026-11-24");
    const seen = new Set<number>();
    for (let day = start; day < start + 120; day++) {
      seen.add(dailyRound(day, EPOCH, daily.length).index);
    }
    expect(seen.size).toBe(120);
  });
});

describe("coords", () => {
  it("labels a spot the way the hobby scene's finder box does", () => {
    expect(coords({ lat: 43.45, lon: 142.62 })).toBe("43.5° N · 142.6° E");
    expect(coords({ lat: -33.9, lon: -70.04 })).toBe("33.9° S · 70.0° W");
  });
});

describe("entryFraction", () => {
  const box = { w: 10, e: 20, s: 40, n: 50 };
  const middle = { lat: 45, lon: 15 };

  it("stops the line where it meets the boundary", () => {
    expect(entryFraction({ lat: 45, lon: 0 }, middle, box)).toBeCloseTo(2 / 3);
    expect(entryFraction({ lat: 65, lon: 15 }, middle, box)).toBeCloseTo(0.75);
  });

  it("draws no line from a pin inside the place", () => {
    expect(entryFraction({ lat: 42, lon: 12 }, middle, box)).toBe(0);
  });
});

describe("photoCredits", () => {
  const clues = daily[0].clues.map((clue, i) => ({
    ...clue,
    by: `Photographer ${i + 1}`,
  }));

  it("credits only the photos on the board, since a name can give the place away", () => {
    const two = photoCredits(clues, 2);
    expect(two.match(/<li>/g)).toHaveLength(2);
    expect(two).toContain("Photographer 2");
    expect(two).not.toContain("Photographer 3");
    expect(photoCredits(clues, 6).match(/<li>/g)).toHaveLength(6);
  });

  it("escapes the photographer's name", () => {
    const html = photoCredits([{ ...clues[0], by: "<b>A&B</b>" }], 1);
    expect(html).toContain("&lt;b&gt;A&amp;B&lt;/b&gt;");
    expect(html).not.toContain("<b>");
  });
});

describe("bestPossible", () => {
  it("drops with every species shown", () => {
    const ceilings = [1, 2, 3, 4, 5, 6].map(bestPossible);
    expect(ceilings).toEqual([6000, 5400, 4800, 4250, 3750, 3300]);
  });

  it("matches the ceiling the page renders before the script runs", () => {
    const markup = readFileSync(
      new URL("../../components/hobbies/DayList.astro", import.meta.url),
      "utf8",
    );
    expect(markup).toContain(
      `>${bestPossible(1).toLocaleString("en-US")}</span>`,
    );
  });

  it("clamps out-of-range counts from old saved games", () => {
    expect(bestPossible(0)).toBe(bestPossible(1));
    expect(bestPossible(9)).toBe(bestPossible(6));
  });
});

describe("the full list's facts", () => {
  const written = (
    facts as { facts: Record<string, { fact: string; why?: string }> }
  ).facts;
  const clues = [...daily, ...extra].flatMap((r) => r.clues);
  const offenders = (bad: (fact: string) => boolean) =>
    clues
      .filter((c) => c.fact && bad(c.fact))
      .map((c) => `${c.id} ${c.name}: ${c.fact}`);
  const words = (fact: string) => fact.split(/\s+/).filter(Boolean).length;

  it("give every daily species a fact, unless the facts file says why not", () => {
    expect(
      daily
        .flatMap((r) => r.clues)
        .filter((c) => !c.fact.trim() && !written[c.id]?.why)
        .map((c) => `${c.id} ${c.name}`),
    ).toEqual([]);
  });

  // A More list shows only facts that were written and checked, or none.
  it("give a More list species its written fact or none", () => {
    expect(
      extra
        .flatMap((r) => r.clues)
        .filter((c) => c.fact && written[c.id]?.fact !== c.fact)
        .map((c) => `${c.id} ${c.name}`),
    ).toEqual([]);
  });

  it("match the written facts the builder copies in", () => {
    expect(
      clues
        .filter((c) => written[c.id] && written[c.id].fact !== c.fact)
        .map((c) => `${c.id} ${c.name}`),
    ).toEqual([]);
  });

  it("keep their Wikipedia link, unless the facts file drops it", () => {
    const entries = written as Record<string, { fact: string; wiki?: string }>;
    expect(
      clues
        .filter((c) => {
          const entry = entries[c.id];
          if (entry && "wiki" in entry) return c.wiki !== entry.wiki;
          return Boolean(c.fact) && !c.wiki;
        })
        .map((c) => `${c.id} ${c.name}`),
    ).toEqual([]);
  });

  it("keep each to one sentence of 12 to 25 words", () => {
    expect(
      offenders(
        (f) =>
          words(f) < 12 ||
          words(f) > 25 ||
          !/\.['"]?$/.test(f) ||
          /[.?!]['"]? +[A-Z]/.test(f),
      ),
    ).toEqual([]);
  });

  it("leave out taxonomy", () => {
    expect(
      offenders((f) =>
        /\b(?:is|was|are) (?:a|an|the) (?:\w+ )?(?:species|genus|subspecies) of\b|\bdescribed by\b|\bfamily [A-Z]/.test(
          f,
        ),
      ),
    ).toEqual([]);
  });

  it("never stop at '...' or an abbreviation", () => {
    expect(
      offenders(
        (f) =>
          /(\.\.\.|\u2026)$/.test(f) ||
          /(?:^|[\s(])(?:[A-Za-z]|(?:[A-Za-z]\.)+[A-Za-z]|etc|sp|spp|var|ca|St|Mt)\.$/.test(
            f,
          ),
      ),
    ).toEqual([]);
  });

  it("never join clauses with a dash", () => {
    expect(offenders((f) => /[\u2013\u2014]| -- | - /.test(f))).toEqual([]);
  });
});

describe("tidyFact", () => {
  it("drops a bracketed pronunciation and the repeated Latin name", () => {
    expect(
      tidyFact(
        "The mallard (/ˈmælɑːrd/ or /ˈmælərd/) (Anas platyrhynchos) is a dabbling duck.",
        "Anas platyrhynchos",
      ),
    ).toBe("The mallard is a dabbling duck.");
  });

  it("drops a bare pronunciation", () => {
    expect(
      tidyFact(
        "Achillea millefolium, commonly known as yarrow /ˈjæroʊ/ or common yarrow, is a flowering plant.",
        "Achillea millefolium",
      ),
    ).toBe(
      "Achillea millefolium, commonly known as yarrow or common yarrow, is a flowering plant.",
    );
  });

  it("keeps brackets that aren't a pronunciation or the Latin name", () => {
    expect(
      tidyFact(
        "The hooded crow (Corvus cornix) (also called hoodie) flies at 40 km/h (25 mi/h).",
        "Corvus cornix",
      ),
    ).toBe("The hooded crow (also called hoodie) flies at 40 km/h (25 mi/h).");
  });

  it("drops an audio link nested in the pronunciation", () => {
    expect(
      tidyFact(
        "The Carolina anole (Anolis carolinensis) (US: /əˈnoʊ.li/ ( listen)) is an arboreal lizard.",
        "Anolis carolinensis",
      ),
    ).toBe("The Carolina anole is an arboreal lizard.");
  });

  it("drops a Latin name with stray spaces in its bracket", () => {
    expect(
      tidyFact(
        "The crevice spiny lizard (Sceloporus poinsettii ) is a species of small lizard.",
        "Sceloporus poinsettii",
      ),
    ).toBe("The crevice spiny lizard is a species of small lizard.");
  });

  it("leaves no pronunciation or repeated Latin name in the puzzle set", () => {
    for (const round of puzzles.rounds) {
      for (const clue of round.clues) {
        const tidy = tidyFact(clue.fact, clue.sci);
        expect(tidy).not.toMatch(/\/[^/\s]*[ˈˌːə][^/\s]*\//);
        expect(tidy).not.toMatch(/\(\s*listen\s*\)/i);
        expect(tidy).not.toMatch(/\(\s*\)/);
        // A bracket holding only the Latin name. "(Anaxyrus boreas,
        // formerly Bufo boreas)" says something new, so it stays.
        expect(tidy).not.toMatch(new RegExp(`\\(\\s*${clue.sci}\\s*\\)`));
      }
    }
  });

  it("shows only the first sentence", () => {
    expect(
      tidyFact(
        "The Namaqua dove (Oena capensis) is a small pigeon. It is the only species in the genus Oena.",
        "Oena capensis",
      ),
    ).toBe("The Namaqua dove is a small pigeon.");
  });

  it("doesn't end a sentence at an initial or a short form", () => {
    expect(
      tidyFact(
        "It was once treated as a subspecies of P. aethiopicus, found across the U.S. and Mexico. It digs.",
        "Phacochoerus africanus",
      ),
    ).toBe(
      "It was once treated as a subspecies of P. aethiopicus, found across the U.S. and Mexico.",
    );
  });

  it("hides a stub or a sentence cut off with dots", () => {
    expect(tidyFact("...", "Trichostetha capensis")).toBe("");
    expect(tidyFact("A beetle.", "Trichostetha capensis")).toBe("");
    expect(
      tidyFact(
        "It has been introduced to New Zealand, Australia, Peru, Brazil...",
        "Anas platyrhynchos",
      ),
    ).toBe("");
  });

  it("leaves no stub or cut-off fact on either full list", () => {
    for (const round of [...daily, ...extra]) {
      for (const clue of round.clues) {
        const tidy = tidyFact(clue.fact, clue.sci);
        if (!tidy) continue;
        expect(tidy.length).toBeGreaterThanOrEqual(15);
        expect(tidy).not.toMatch(/(\.\.\.|\u2026)$/);
      }
    }
  });
});

// The puzzle is played in the US: nothing a visitor reads says km, m, cm,
// mm, kg or °C (2026-11-28), spelled out or not: "10 degrees Celsius" and
// "20 grams" got past the first version of this check. Data stays metric
// inside.
describe("US units", () => {
  const METRIC =
    /\d[\d,.]*\s?(?:km|m|cm|mm|kg|g|ml|l|ha|°C)\b|\b(?:km|cm|mm|kg|ml)\b|°C|\b(?:kilomet|metre|meter|centimet|millimet|kilogram|grams?\b|grammes?\b|litre|liter|millilit|hectare|tonnes?\b|celsius|centigrade)/i;
  const read = (path: string) =>
    readFileSync(new URL(path, import.meta.url), "utf8");

  it("catches metric units spelled out", () => {
    for (const text of [
      "up to 10 degrees Celsius warmer",
      "7 degrees centigrade",
      "weigh about 20 grams",
      "3 kilograms",
      "2 litres of water",
      "holds a liter",
      "5 metres long",
      "eight kilometers away",
      "a 20 g bird",
    ])
      expect(text).toMatch(METRIC);
    for (const text of [
      "a barometer of rain",
      "Instagram",
      "18 degrees Fahrenheit",
    ])
      expect(text).not.toMatch(METRIC);
  });

  it("in every fact and label in both sets, and the facts file", () => {
    const texts = [...daily, ...extra].flatMap((r) => [
      r.name,
      r.region,
      r.official,
      ...r.clues.flatMap((c) => [
        c.name,
        c.fact,
        c.rank,
        c.group,
        standingLabel(c),
      ]),
    ]);
    const all = Object.values(
      (facts as { facts: Record<string, { fact: string }> }).facts,
    ).map((e) => e.fact);
    expect([...texts, ...all].filter((t) => METRIC.test(t))).toEqual([]);
  });

  it("in the page's markup", () => {
    const markup = read("../../components/hobbies/DayList.astro")
      .replace(/<style[\s\S]*?<\/style>/g, "")
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
      .replace(/^---[\s\S]*?---/, "")
      .replace(/<[^>]*>/g, " ");
    expect(markup.match(METRIC)).toBeNull();
  });

  // Every string the engine writes into the page, with the code inside a
  // template's ${...} and the comments taken out.
  it("in the strings the engine writes", () => {
    const source = read("./day-list.ts")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    const strings = [
      ...source.matchAll(/`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"/g),
    ].map((m) => m[0].replace(/\$\{[^}]*\}/g, " "));
    expect(strings.filter((t) => METRIC.test(t))).toEqual([]);
  });

  it("in the verdict, the reach and the share text", () => {
    expect(reachLine({ reach: 3229, global: 1 })).not.toMatch(METRIC);
    const text = shareText({
      list: 40,
      date: new Date(2026, 10, 30),
      km: 37,
      off: 0,
      used: 6,
      total: 6,
      score: 4200,
    });
    expect(text).toContain("23 mi off");
    expect(text).not.toMatch(METRIC);
  });
});
