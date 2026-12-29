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
 * Output (committed; Prettier skips both):
 *   src/lib/hobbies/state-lines.json             names, rounds, daily order
 *   src/lib/hobbies/state-lines-shapes/<id>.json one round's shapes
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

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE =
  process.env.GN_CACHE ?? join(homedir(), ".cache/puzzles/good-neighbors");
const OUT = join(root, "src/lib/hobbies/state-lines.json");
const SHAPES = join(root, "src/lib/hobbies/state-lines-shapes");
const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/";

/** Each state's capital, for the answer card. */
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
  MN: "Saint Paul",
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
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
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
  });
}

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
        ...(CAPITALS[c] && { k: CAPITALS[c] }),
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
