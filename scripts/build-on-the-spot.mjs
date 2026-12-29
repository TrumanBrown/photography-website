#!/usr/bin/env node
/**
 * Builds On the spot's places and days from the list in
 * scripts/on-the-spot-places.txt:
 *
 *   npm run build:on-the-spot                check everything and write
 *   npm run build:on-the-spot -- --sheet     and print every row to proofread
 *   npm run build:on-the-spot -- --deal      and deal the days again from the
 *                                            first (before anyone's played)
 *
 * A place's coordinates are its English Wikipedia article's, or Wikidata's
 * where the article has none, and where both have them they have to agree. The
 * point then has to fall in the country the list says it's in, by Natural
 * Earth's 1:10m countries, and in the right state for the US. How hard it is
 * comes from how many people read its article and how many languages have one.
 * Anything that fails stops the build, unless EXPLAINED says why it's right.
 *
 * It writes src/lib/hobbies/on-the-spot.json (the places and the days) and
 * on-the-spot-facts.json (what's said about each one and where that's from).
 * Places keep the order of the list, and new ones go on the end of it, so what
 * a browser has saved still means the same place. The days already dealt stay.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { seeded } from "./borders-lib.mjs";
import {
  KINDS,
  articleText,
  milesBetween,
  pageviews,
  readPlaces,
  wikiPages,
  wikidata,
} from "./on-the-spot-lib.mjs";

const LIST = "scripts/on-the-spot-places.txt";
const OUT = "src/lib/hobbies/on-the-spot.json";
const FACTS = "src/lib/hobbies/on-the-spot-facts.json";
const NE = join(homedir(), ".cache/puzzles/good-neighbors");
const args = process.argv.slice(2);
const DAYS = 150;

/** Rows a check would stop on, and why they're right anyway. */
const EXPLAINED = JSON.parse(
  readFileSync("scripts/on-the-spot-explained.json", "utf8"),
);
/** How well known, moved by hand after reading the days: -1 is easier. */
const NUDGE = EXPLAINED.nudge ?? {};
/** The first week, by hand: articles, easiest first. */
const FIRST = EXPLAINED.first ?? [];

const list = readPlaces(LIST);
const problems = [];
const bad = (p, why) => problems.push(`line ${p.n} ${p.name}: ${why}`);

/* ----------------------------------------------------------- the reading */

const pages = await wikiPages([
  ...new Set(list.flatMap((p) => [p.article, p.source])),
]);
const items = await wikidata([
  ...new Set(list.map((p) => pages[p.article].item).filter(Boolean)),
]);
const views = await pageviews([
  ...new Set(list.map((p) => pages[p.article].title).filter(Boolean)),
]);

/* --------------------------------------------------- where it really is */

const inside = (ring, [x, y]) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      odd = !odd;
  }
  return odd;
};
/** Named areas out of a Natural Earth file, each with the box round its pieces. */
function areas(file, name) {
  return JSON.parse(readFileSync(join(NE, file), "utf8")).features.map((f) => ({
    name: name(f.properties),
    pieces: (f.geometry.type === "MultiPolygon"
      ? f.geometry.coordinates
      : [f.geometry.coordinates]
    ).map((rings) => ({
      rings,
      box: rings[0].reduce(
        (b, [x, y]) => [
          Math.min(b[0], x),
          Math.min(b[1], y),
          Math.max(b[2], x),
          Math.max(b[3], y),
        ],
        [Infinity, Infinity, -Infinity, -Infinity],
      ),
    })),
  }));
}
/** The areas a point is in, or within `slack` miles of the shore of. */
function areasAt(all, at, slack) {
  const [x, y] = at;
  const pad = slack / 50;
  const hit = [];
  for (const a of all) {
    let near = Infinity;
    for (const { rings, box } of a.pieces) {
      if (x < box[0] - pad * 3 || x > box[2] + pad * 3) continue;
      if (y < box[1] - pad || y > box[3] + pad) continue;
      if (inside(rings[0], at) && !rings.slice(1).some((r) => inside(r, at)))
        near = 0;
      else for (const p of rings[0]) near = Math.min(near, milesBetween(p, at));
      if (!near) break;
    }
    if (near <= slack) hit.push({ name: a.name, mi: near });
  }
  return hit.sort((a, b) => a.mi - b.mi);
}
const countries = areas(
  "ne_10m_admin_0_countries_usa.geojson",
  (p) => p.NAME_LONG ?? p.NAME,
);
const units = areas(
  "ne_10m_admin_0_map_units.geojson",
  (p) => p.NAME_LONG ?? p.NAME,
);
const states = areas(
  "ne_10m_admin_1_states_provinces_lakes.geojson",
  (p) => `${p.name}|${p.adm0_a3}`,
).filter((s) => s.name.endsWith("|USA"));
const STATES = new Set(states.map((s) => s.name.split("|")[0]));

/** What the list calls a country, as Natural Earth does. */
const ALSO = {
  "Bosnia and Herzegovina": "Bosnia and Herz.|Bosnia and Herzegovina",
  "Czech Republic": "Czech Republic|Czechia",
  "DR Congo": "Democratic Republic of the Congo",
  "Hong Kong": "Hong Kong",
  "Ivory Coast": "Côte d'Ivoire|Ivory Coast",
  Laos: "Lao PDR|Laos",
  Macau: "Macao|Macau",
  "North Korea": "Dem. Rep. Korea|North Korea",
  "South Korea": "Republic of Korea|South Korea",
  Russia: "Russian Federation|Russia",
  "Timor-Leste": "Timor-Leste",
  "The Gambia": "The Gambia",
  "US Virgin Islands": "United States Virgin Islands",
  "Vatican City": "Vatican",
  Brunei: "Brunei Darussalam|Brunei",
  Curaçao: "Curaçao",
  "Faroe Islands": "Faeroe Islands|Faroe Islands",
  Tanzania: "Tanzania|Zanzibar",
  "Cape Verde": "Republic of Cabo Verde|Cape Verde|Cabo Verde",
  "North Macedonia": "North Macedonia|Macedonia",
  Micronesia: "Federated States of Micronesia",
  England: "England",
  Scotland: "Scotland",
  Wales: "Wales",
  "Northern Ireland": "Northern Ireland",
  "Tristan da Cunha": "Saint Helena|Tristan da Cunha",
  Bahamas: "Bahamas|The Bahamas",
  Serbia: "Serbia",
};
const US_WORDS = {
  "Washington State": "Washington",
  "Washington, D.C.": "District of Columbia",
  "New York City": "New York",
  "New York Harbor": "New York",
  "San Francisco Bay": "California",
};

/** Which places it says it's in: countries, or states as "Texas, US". */
function saidIn(where) {
  const found = new Set();
  const text = where.replace(/, USA$/, "");
  if (US_WORDS[text]) return new Set([`US:${US_WORDS[text]}`]);
  const words = text
    .split(/, |^where |^near |^off | meet$/)
    .filter(Boolean)
    .flatMap((w) => [w, ...w.split(" and ")]);
  for (const raw of [text, ...words]) {
    const w = US_WORDS[raw] ?? raw;
    if (STATES.has(w) && !(w === "Georgia" && !/USA$/.test(where)))
      found.add(`US:${w}`);
    else {
      const names = (ALSO[w] ?? w).split("|");
      if ([...countries, ...units].some((c) => names.includes(c.name)))
        names.forEach((n) => found.add(n));
    }
  }
  return found;
}

const rows = [];
for (const p of list) {
  const page = pages[p.article];
  const said = EXPLAINED.where?.[p.article];
  if (!KINDS.includes(p.kind)) bad(p, `no such kind: ${p.kind}`);
  if (page.missing || page.many || pages[p.source].missing) {
    bad(p, "no such article");
    continue;
  }
  const item = items[page.item];
  const data = item?.at ?? [];
  const at = EXPLAINED.at?.[p.article] ?? page.at ?? data[0];
  if (!at) {
    bad(p, "no coordinates");
    continue;
  }
  // Two sources: a city's middle can be a few miles apart, a building can't.
  if (page.at && data.length) {
    const off = Math.min(...data.map((d) => milesBetween(page.at, d)));
    const slack = p.kind === "city" ? 9 : 6;
    if (off > slack && !EXPLAINED.apart?.[p.article])
      bad(
        p,
        `Wikipedia and Wikidata are ${off.toFixed(1)} miles apart: ${page.at} and ${data[0]}`,
      );
  }
  if (!said) {
    const want = saidIn(p.where);
    const got = [
      ...areasAt(countries, at, 8).map((a) => a.name),
      ...areasAt(units, at, 8).map((a) => a.name),
      ...areasAt(states, at, 5).map((a) => `US:${a.name.split("|")[0]}`),
    ];
    // Off the coast: then the nearest shore has to be the right one.
    if (!got.length)
      got.push(
        ...areasAt([...units, ...countries], at, 60)
          .slice(0, 1)
          .map((a) => a.name),
      );
    if (!want.size)
      bad(
        p,
        `"${p.where}" isn't a country or a state (it's in ${[...new Set(got)].slice(0, 4).join(", ")})`,
      );
    else if (![...want].some((w) => got.includes(w)))
      bad(
        p,
        `says ${p.where}, but ${at} is in ${[...new Set(got)].slice(0, 5).join(", ") || "the sea"}`,
      );
  }
  rows.push({
    ...p,
    title: page.title,
    at: at.map((v) => Number(v.toFixed(3))),
    views: views[page.title] ?? 0,
    wikis: item?.wikis ?? 0,
  });
}
// The same spot twice, or two so close that knowing one is knowing the other.
for (let i = 0; i < rows.length; i++)
  for (let j = 0; j < i; j++) {
    const mi = milesBetween(rows[i].at, rows[j].at);
    if (mi < 1.2) bad(rows[i], `${mi.toFixed(1)} miles from ${rows[j].name}`);
  }
const names = new Set();
for (const r of rows) {
  if (names.has(r.name)) bad(r, "that name is there twice");
  names.add(r.name);
}

/* ------------------------------------------------------------- the words */

const plain = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d),(\d{3})/g, "$1$2");
for (const r of rows) {
  const { fact } = r;
  if (/[\u2013\u2014;]/.test(fact + (r.ask ?? "")))
    bad(r, "a dash or a semicolon");
  if (!/[.!?]$/.test(fact)) bad(r, "the fact isn't a sentence");
  const words = fact.split(" ").length;
  if (words < 4 || words > 32) bad(r, `the fact is ${words} words`);
  if (r.ask && !/^Wh.*\?$/.test(r.ask)) bad(r, "the question isn't one");
  // Every number in the fact has to be in the article it's from.
  const text = plain(await articleText(pages[r.source].title));
  for (const n of plain(fact).match(/\d[\d.]*\d|\d/g) ?? [])
    if (!text.includes(n) && !EXPLAINED.numbers?.[r.article]?.includes(n))
      bad(r, `${n} isn't in ${r.source}`);
}

/* --------------------------------------------------------------- how hard */

const names2 = (r) => plain(r.name.replace(/^the /, ""));
const fame = (r) => {
  const known =
    Math.log10(Math.max(20, r.views)) + 0.55 * Math.log10(Math.max(3, r.wikis));
  // A question that doesn't name the place has to be known twice over.
  const hidden = r.ask && !plain(r.ask).includes(names2(r)) ? 0.28 : 0;
  return known - hidden - 0.33 * (NUDGE[r.article] ?? 0);
};
const ranked = rows
  .map((r, i) => ({ i, f: fame(r) }))
  .sort((a, b) => b.f - a.f);
ranked.forEach(({ i }, k) => {
  rows[i].level = 1 + Math.floor((k * 5) / ranked.length);
});

/* --------------------------------------------------------------- the days */

const home = (r) => {
  const w = r.where.split(", ").at(-1);
  return STATES.has(w) || US_WORDS[r.where] || /US|Ohio|D\.C\./.test(w)
    ? "US"
    : w;
};
const code = (r) => r.title;
const old =
  existsSync(OUT) && !args.includes("--deal")
    ? JSON.parse(readFileSync(OUT, "utf8"))
    : null;
const oldFacts =
  old && existsSync(FACTS) ? JSON.parse(readFileSync(FACTS, "utf8")) : null;
const byTitle = new Map(rows.map((r, i) => [code(r), i]));
const days = old
  ? old.daily.map((set) => set.map((i) => byTitle.get(oldFacts.articles[i])))
  : FIRST.map((set) =>
      set.map((t) => {
        const i = rows.findIndex((r) => r.article === t);
        if (i < 0) problems.push(`the first week has no ${t}`);
        return i;
      }),
    );
if (days.some((d) => d.some((i) => i === undefined || i < 0)))
  problems.push("a day that's dealt has lost a place");
const used = new Set(days.flat());
const rand = seeded(11);
const left = [1, 2, 3, 4, 5].map((level) =>
  rows
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => r.level === level && !used.has(i)),
);
const lastSeen = new Map();
days.forEach((set, d) => set.forEach((i) => lastSeen.set(home(rows[i]), d)));
while (days.length < DAYS && left.every((l) => l.length)) {
  const d = days.length;
  const set = [];
  for (const pool of left) {
    let best = null;
    for (const c of pool) {
      let price = rand() * 3;
      for (const i of set) {
        const o = rows[i];
        if (home(o) === home(c.r)) price += 40;
        const mi = milesBetween(o.at, c.r.at);
        if (mi < 1500) price += (1500 - mi) / 60;
        if (o.kind === c.r.kind) price += 7;
      }
      // Countries come round evenly, a big share of the list a bit sooner.
      const share =
        pool.filter((x) => home(x.r) === home(c.r)).length / pool.length;
      price +=
        Math.max(0, 6 - (d - (lastSeen.get(home(c.r)) ?? -9))) *
          (1 - share * 3) -
        share * 8;
      if (!best || price < best.price) best = { ...c, price };
    }
    set.push(best.i);
    pool.splice(
      pool.findIndex((c) => c.i === best.i),
      1,
    );
  }
  set.forEach((i) => lastSeen.set(home(rows[i]), d));
  days.push(set);
}

/* ---------------------------------------------------------------- writing */

if (args.includes("--sheet"))
  days.forEach((set, d) => {
    console.log(`\nDay ${d + 1}`);
    for (const i of set) {
      const r = rows[i];
      console.log(
        `  ${r.level} ${r.ask ?? `Where is ${r.name}?`} -> ${r.name}, ${r.where} [${r.at}] ${r.fact}`,
      );
    }
  });
if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`${problems.length} problems, nothing written`);
  process.exit(1);
}
const lines = (list) =>
  `[\n${list.map((x) => JSON.stringify(x)).join(",\n")}\n]`;
writeFileSync(
  OUT,
  `{"places":${lines(rows.map((r) => [r.name, r.where, r.at[0], r.at[1], r.level, ...(r.ask ? [r.ask] : [])]))},\n"daily":${lines(days)}}\n`,
);
writeFileSync(
  FACTS,
  `{"facts":${lines(rows.map((r) => r.fact))},\n"articles":${lines(rows.map((r) => r.title))},\n"sources":${JSON.stringify(
    Object.fromEntries(
      rows.flatMap((r, i) =>
        pages[r.source].title === r.title ? [] : [[i, pages[r.source].title]],
      ),
    ),
  )}}\n`,
);
const parts = {};
for (const r of rows) parts[r.kind] = (parts[r.kind] ?? 0) + 1;
console.log(
  `${rows.length} places, ${days.length} days, ${rows.length - new Set(days.flat()).size} more. ${JSON.stringify(parts)}`,
);
