#!/usr/bin/env node
/**
 * Builds State lines' rounds: Good neighbors with the US states. Each state's
 * outline and the states it touches.
 *
 *   npm run build:state-lines    (downloads about 47 MB to its cache once)
 *
 * Shapes are Natural Earth 1:10m states and provinces with the lakes cut out,
 * v5.1.2, public domain. Two states touch when their shapes share an edge of
 * land or river, and that has to match a published list of neighbours and the
 * Census Bureau's county adjacency file, or the build stops. The Census
 * counts borders out in the water too, so those pairs (Michigan and Illinois)
 * are in ALSO with the four that only meet at the Four Corners: never asked
 * for, and naming one costs nothing.
 *
 * The District of Columbia is on the map with its name showing and never
 * asked for. Alaska and Hawaii touch no state, so they can be guessed and are
 * never the answer.
 *
 * After its borders a round asks for the state's capital and its biggest city.
 * The cities are the Census Bureau's (state-cities-lib.mjs), and each capital
 * has to be the one Natural Earth marks as the state's too. The fact on the
 * answer card is from state-lines-facts.json, kept by hand, and every number in
 * one has to be in the article it links to.
 *
 * Output (committed; Prettier skips them all):
 *   src/lib/hobbies/state-lines.json             names, rounds, daily order
 *   src/lib/hobbies/state-lines-shapes/<id>.json one round's shapes
 *   src/lib/hobbies/state-lines-cities/<id>.json its cities, the biggest first
 *   src/lib/hobbies/state-lines-cities/us.json   the bigger ones everywhere
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  areaOf,
  clockwise,
  drawRound,
  drawnPieces,
  middleOf,
  polygonsOf,
  seeded,
  sharedEdges,
} from "./borders-lib.mjs";
import { articleText, milesBetween, wikiPages } from "./on-the-spot-lib.mjs";
import { cityFile, elsewhere, plain, readCities } from "./state-cities-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE =
  process.env.GN_CACHE ?? join(homedir(), ".cache/puzzles/good-neighbors");
const OUT = join(root, "src/lib/hobbies/state-lines.json");
const SHAPES = join(root, "src/lib/hobbies/state-lines-shapes");
const CITIES = join(root, "src/lib/hobbies/state-lines-cities");
const FACTS = join(root, "scripts/state-lines-facts.json");
const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/";

/** Each state's capital. */
const CAPITALS = {
  AL: "Montgomery",
  AK: "Juneau",
  AZ: "Phoenix",
  AR: "Little Rock",
  CA: "Sacramento",
  CO: "Denver",
  CT: "Hartford",
  DE: "Dover",
  FL: "Tallahassee",
  GA: "Atlanta",
  HI: "Honolulu",
  ID: "Boise",
  IL: "Springfield",
  IN: "Indianapolis",
  IA: "Des Moines",
  KS: "Topeka",
  KY: "Frankfort",
  LA: "Baton Rouge",
  ME: "Augusta",
  MD: "Annapolis",
  MA: "Boston",
  MI: "Lansing",
  MN: "St. Paul",
  MS: "Jackson",
  MO: "Jefferson City",
  MT: "Helena",
  NE: "Lincoln",
  NV: "Carson City",
  NH: "Concord",
  NJ: "Trenton",
  NM: "Santa Fe",
  NY: "Albany",
  NC: "Raleigh",
  ND: "Bismarck",
  OH: "Columbus",
  OK: "Oklahoma City",
  OR: "Salem",
  PA: "Harrisburg",
  RI: "Providence",
  SC: "Columbia",
  SD: "Pierre",
  TN: "Nashville",
  TX: "Austin",
  UT: "Salt Lake City",
  VT: "Montpelier",
  VA: "Richmond",
  WA: "Olympia",
  WV: "Charleston",
  WI: "Madison",
  WY: "Cheyenne",
  DC: "",
};

const SHORT = {
  MA: "Mass.",
  NC: "N. Carolina",
  SC: "S. Carolina",
  ND: "N. Dakota",
  SD: "S. Dakota",
  NH: "N. Hampshire",
  WV: "W. Virginia",
  PA: "Penn.",
  DC: "DC",
};
const ALIASES = { DC: ["Washington DC", "D.C."], WA: ["Washington State"] };

/** On the map with its name there already. */
const GIVEN = ["DC"];

const POINT = "They only meet at a point, the Four Corners.";
/** Meets only at a point or out in the water, so it isn't asked for. */
const ALSO = {
  "AZ-CO": POINT,
  "NM-UT": POINT,
  "IL-MI": "Only out in the middle of Lake Michigan.",
  "MI-MN": "Only out in the middle of Lake Superior.",
  "NY-RI": "Only out in the water off Long Island.",
};

/** The first days, in order. */
const OPENING = ["OK", "MI", "ID", "WV", "LA", "MN", "NV", "TN", "NY", "TX"];

async function get(name, url) {
  const path = join(CACHE, name);
  if (!existsSync(path)) {
    mkdirSync(CACHE, { recursive: true });
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(path, "utf8");
}

const states = JSON.parse(
  await get(
    "ne_10m_admin_1_states_provinces_lakes.geojson",
    `${NE}ne_10m_admin_1_states_provinces_lakes.geojson`,
  ),
).features.filter((f) => f.properties.iso_a2 === "US");
const lakes = JSON.parse(
  await get("ne_10m_lakes.geojson", `${NE}ne_10m_lakes.geojson`),
).features;

const shapes = new Map();
const names = new Map();
for (const f of states) {
  const c = f.properties.postal;
  if (!(c in CAPITALS)) throw new Error(`Who is ${c}?`);
  names.set(c, f.properties.name);
  shapes.set(
    c,
    polygonsOf(f.geometry).map((rings) => ({ rings, ...areaOf(rings[0]) })),
  );
}
if (shapes.size !== 51) throw new Error(`${shapes.size} states`);

/* ------------------------------------------------ who touches whom, 3 ways */

const pairs = sharedEdges(shapes);
// Delaware owns two bits of land on New Jersey's bank of the river, Finns
// Point and Artificial Island, too small for the map to have.
if (pairs.has("DE-NJ")) throw new Error("DE-NJ is on the map after all");
pairs.set("DE-NJ", { km: 1, x: -75.56, y: 39.62 });
const ours = new Set(pairs.keys());

const listed = new Set();
for (const line of (
  await get(
    "neighbors-states.csv",
    "https://raw.githubusercontent.com/ubikuity/List-of-neighboring-states-for-each-US-state/master/neighbors-states.csv",
  )
)
  .trim()
  .split(/\r?\n/)
  .slice(1)) {
  const [a, b] = line.split(",").map((s) => s.trim());
  listed.add([a, b].sort().join("-"));
}

const census = new Set();
for (const line of (
  await get(
    "county_adjacency.txt",
    "https://www2.census.gov/geo/docs/reference/county_adjacency/county_adjacency2025.txt",
  )
)
  .trim()
  .split(/\r?\n/)
  .slice(1)) {
  const [a, , b] = line.split("|").map((s) => s.trim().slice(-2));
  if (a in CAPITALS && b in CAPITALS && a !== b)
    census.add([a, b].sort().join("-"));
}

const problems = [];
const stopIfAny = () => {
  if (!problems.length) return;
  console.error(problems.join("\n"));
  process.exit(1);
};
const compare = (label, theirs, fine) => {
  for (const id of theirs)
    if (!ours.has(id) && !fine(id))
      problems.push(`${label} has ${id} and the map doesn't`);
  for (const id of ours)
    if (!theirs.has(id) && !fine(id))
      problems.push(`the map has ${id} and ${label} doesn't`);
};
// The list puts Alaska beside Washington and Hawaii beside California, their
// nearest states, an ocean or a province away.
compare(
  "the list",
  listed,
  (id) => id in ALSO || id === "AK-WA" || id === "CA-HI",
);
compare("the Census", census, (id) => id in ALSO);
for (const id of Object.keys(ALSO))
  if (ours.has(id)) problems.push(`${id} is on the map after all`);
stopIfAny();

/* ----------------------------------------------- the cities and the facts */

const byState = await readCities(CAPITALS);
const marked = new Map(
  JSON.parse(
    await get(
      "ne_10m_populated_places_simple.geojson",
      `${NE}ne_10m_populated_places_simple.geojson`,
    ),
  )
    .features.map((f) => f.properties)
    .filter(
      (q) => q.adm0_a3 === "USA" && /^Admin-1 .*capital/.test(q.featurecla),
    )
    .map((q) => [q.adm1name, q]),
);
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
/** A city as a round keeps it, once two sources agree on where it is. */
function pinned(c, x) {
  const off = x.middle ? milesBetween(x.middle, x.at) : Infinity;
  // A city's middle and its land's can be this far apart (Oklahoma City).
  if (off > 13)
    problems.push(`${x.n}, ${c}: ${off.toFixed(1)} miles apart in two sources`);
  // Downtown on the water (Detroit) can be just past a coast drawn this simply.
  const near = shapes
    .get(c)
    .some(
      ({ rings }) =>
        inside(rings[0], x.middle) ||
        rings[0].some((q) => milesBetween(q, x.middle) < 3),
    );
  if (!near) problems.push(`${x.n} isn't inside ${c} on the map`);
  return { n: x.n, at: x.middle.map((v) => Number(v.toFixed(3))) };
}
function citiesOf(c) {
  const { cities } = byState.get(c);
  const seat = cities.find((x) => x.n === CAPITALS[c]);
  if (!seat) throw new Error(`${CAPITALS[c]} isn't a city in ${c}`);
  const theirs = marked.get(names.get(c));
  if (!theirs || plain(theirs.name) !== plain(CAPITALS[c]))
    problems.push(`${c}: Natural Earth's capital is ${theirs?.name}`);
  const [first, second] = cities;
  if (first.p - second.p < 500)
    problems.push(`${c}: ${first.n} and ${second.n} are too close to call`);
  return {
    capital: pinned(c, seat),
    biggest: { ...pinned(c, first), p: first.p },
  };
}

/** By state: [the fact, the Wikipedia article it links to, numbers found elsewhere]. */
const facts = JSON.parse(readFileSync(FACTS, "utf8"));
const pages = await wikiPages([
  ...new Set(Object.values(facts).map((f) => f[1])),
]);
const flat = (s) => s.replace(/(\d),(\d{3})/g, "$1$2");
for (const [c, [fact, article, elsewhereToo = []]] of Object.entries(facts)) {
  const page = pages[article];
  if (page.missing || page.many) {
    problems.push(`${c}: no article called ${article}`);
    continue;
  }
  if (/[\u2013\u2014;]/.test(fact) || !/[.!?]$/.test(fact))
    problems.push(`${c}: a dash, a semicolon or no full stop`);
  const text = flat(await articleText(page.title));
  for (const n of flat(fact).match(/\d+/g) ?? [])
    if (!text.includes(n) && !elsewhereToo.includes(n))
      problems.push(`${c}: ${n} isn't in ${article}`);
}

/* ----------------------------------------------------------- the rounds */

const drawn = new Map([...shapes].map(([c, p]) => [c, drawnPieces(p)]));
const water = lakes.flatMap((f) =>
  f.geometry ? polygonsOf(f.geometry).map((rings) => rings[0]) : [],
);
// Natural Earth cuts Saginaw Bay out of Michigan without giving it to Lake
// Huron. Roughly its shape: the state is drawn over whatever spills.
water.push([
  [-83.95, 43.62],
  [-83.88, 43.92],
  [-83.45, 44.1],
  [-83.2, 44.35],
  [-82.8, 44.1],
  [-83.0, 44.05],
  [-83.35, 43.9],
  [-83.6, 43.66],
  [-83.95, 43.62],
]);
const touching = (c) =>
  [...ours]
    .map((id) => id.split("-"))
    .filter((p) => p.includes(c))
    .map(([a, b]) => (a === c ? b : a));

const opaque = (c) =>
  createHash("sha1").update(`state lines ${c}`).digest("hex").slice(0, 8);
rmSync(SHAPES, { recursive: true, force: true });
mkdirSync(SHAPES, { recursive: true });
rmSync(CITIES, { recursive: true, force: true });
mkdirSync(CITIES, { recursive: true });

const codes = [...names.keys()].sort((a, b) =>
  names.get(a) < names.get(b) ? -1 : 1,
);
const rounds = [];
let bytes = 0;
for (const c of codes) {
  const all = touching(c);
  const asked = all.filter((n) => !GIVEN.includes(n));
  if (!asked.length || GIVEN.includes(c)) continue;
  asked.sort(clockwise(pairs, c, drawn));
  const given = all.filter((n) => GIVEN.includes(n));
  const id = opaque(c);
  const shape = drawRound(c, all, drawn, water);
  shape.near = Object.fromEntries(
    [...asked, ...given].map((n) => [n, shape.near[n]]),
  );
  const text = JSON.stringify(shape);
  bytes += text.length;
  writeFileSync(join(SHAPES, `${id}.json`), text);
  writeFileSync(
    join(CITIES, `${id}.json`),
    JSON.stringify(cityFile(byState.get(c))),
  );
  if (!facts[c]) problems.push(`${c} has no fact`);
  const also = Object.fromEntries(
    Object.entries(ALSO)
      .map(([pair, why]) => [pair.split("-"), why])
      .filter(([pair]) => pair.includes(c))
      .map(([[a, b], why]) => [a === c ? b : a, why]),
  );
  rounds.push({
    id,
    c,
    n: asked.map((n) => ({ c: n })),
    ...(given.length && { given }),
    ...(Object.keys(also).length && { also }),
    cities: citiesOf(c),
    fact: facts[c]?.[0],
    read: pages[facts[c]?.[1]]?.title,
  });
}
writeFileSync(
  join(CITIES, "us.json"),
  JSON.stringify(elsewhere(byState, CAPITALS)),
);
stopIfAny();

/* The opening days, then a shuffle where no state follows one it touches. */
const by = new Map(rounds.map((r) => [r.c, r]));
const order = [...OPENING];
const rand = seeded(1776);
const rest = rounds
  .filter((r) => r.n.length >= 2 && !OPENING.includes(r.c))
  .map((r) => ({ c: r.c, k: rand() }))
  .sort((a, b) => a.k - b.k)
  .map(({ c }) => c);
while (rest.length) {
  const near = (c) =>
    order.slice(-2).some((o) => by.get(o).n.some((n) => n.c === c));
  const i = rest.findIndex((c) => !near(c));
  order.push(...rest.splice(Math.max(0, i), 1));
}
order.slice(1).forEach((c, i) => {
  if (by.get(order[i]).n.some((n) => n.c === c))
    throw new Error(`${c} follows ${order[i]}, which it touches`);
});

const index = new Map(rounds.map((r, i) => [r.c, i]));
writeFileSync(
  OUT,
  `${JSON.stringify({
    names: codes.map((c) => {
      const m = middleOf(drawn.get(c));
      const also = [...(c === "DC" ? [] : [c]), ...(ALIASES[c] ?? [])];
      return {
        c,
        n: names.get(c),
        ...(SHORT[c] && { s: SHORT[c] }),
        ...(also.length && { a: also }),
        at: [Number(m.lon.toFixed(2)), Number(m.lat.toFixed(2))],
      };
    }),
    rounds,
    daily: order.map((c) => index.get(c)),
  })}\n`,
);
console.log(
  `${rounds.length} states to guess, ${order.length} days before one comes back`,
);
console.log(
  `${ours.size} borders, the same in the published list and the Census file`,
);
console.log(
  `Shapes: ${(bytes / 1024).toFixed(0)} KB in ${rounds.length} files`,
);
console.log(order.join(" "));
