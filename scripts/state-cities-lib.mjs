/**
 * State lines' cities (build-state-lines.mjs): every city in each state, the
 * biggest first, so a wrong answer can be told where it stands, with the
 * places people take for a city that aren't one, and the country's bigger
 * cities for a name from another state.
 *
 * - Cities and how many live inside their limits: the Census Bureau's July 1,
 *   2025 estimates (sub-est2025.csv), its incorporated places. Public domain.
 * - Where a capital and a biggest city are: GeoNames, which has the middle of
 *   town, checked against the Census Bureau's 2025 gazetteer, which has the
 *   middle of the land inside the limits (Boston's is by the harbor).
 * - What isn't a city of its own (Brooklyn, Metairie, Arlington, Virginia):
 *   the same estimates' towns and townships, and GeoNames' US places of 5,000
 *   people or more (geonames.org, CC BY 4.0).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";

const CACHE =
  process.env.SL_CACHE ?? join(homedir(), ".cache/puzzles/state-lines");
const CENSUS = "https://www2.census.gov";
/** A place smaller than this that isn't a city is only "no city by that name". */
const NOTABLE = 5000;
/** A city elsewhere has to be this big, or a capital, to be known by name. */
const KNOWN = 20000;

/** What else people type for a city. Census names are put right on the way in. */
const ALSO = {
  "CA:Los Angeles": ["LA"],
  "CA:San Francisco": ["SF", "San Fran"],
  "CA:Ventura": ["San Buenaventura"],
  "CA:Paso Robles": ["El Paso de Robles"],
  "DC:Washington": ["Washington, DC", "DC"],
  "GA:Atlanta": ["ATL"],
  "ID:Boise": ["Boise City"],
  "IN:Indianapolis": ["Indy"],
  "KS:Kansas City": ["KC", "KCK"],
  "KY:Lexington": ["Lexington-Fayette"],
  "KY:Louisville": ["Louisville/Jefferson County"],
  "LA:New Orleans": ["NOLA"],
  "MO:Kansas City": ["KC", "KCMO"],
  "MO:Jefferson City": ["Jeff City"],
  "NV:Las Vegas": ["Vegas"],
  "NY:New York City": ["New York", "NYC", "New York, New York"],
  "OK:Oklahoma City": ["OKC"],
  "PA:Philadelphia": ["Philly"],
  "PA:Pittsburgh": ["Pitt"],
  "TN:Nashville": ["Nashville-Davidson"],
  "TX:San Antonio": ["San Antone"],
  "UT:Salt Lake City": ["SLC", "Salt Lake"],
};
/** Census names that aren't what anyone calls the place. */
const CALLED = {
  "Athens-Clarke County": "Athens",
  "Augusta-Richmond County": "Augusta",
  "Macon-Bibb County": "Macon",
  "Cusseta-Chattahoochee County": "Cusseta",
  "Georgetown-Quitman County": "Georgetown",
  "Anaconda-Deer Lodge County": "Anaconda",
  "Butte-Silver Bow": "Butte",
  "Hartsville/Trousdale County": "Hartsville",
  "Lexington-Fayette": "Lexington",
  "Louisville/Jefferson County": "Louisville",
  "Lynchburg, Moore County": "Lynchburg",
  "Nashville-Davidson": "Nashville",
  "Boise City": "Boise",
  "New York": "New York City",
};

export const plain = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'\u2019.]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bst\b/g, "saint")
    .replace(/\bft\b/g, "fort")
    .replace(/\bmt\b/g, "mount");

async function fetched(name, url) {
  const path = join(CACHE, name);
  if (!existsSync(path)) {
    mkdirSync(CACHE, { recursive: true });
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return path;
}
/** The one text file in a zip, found from the list at its end. */
function unzipped(path) {
  const zip = readFileSync(path);
  const end = zip.lastIndexOf(Buffer.from("PK\u0005\u0006", "latin1"));
  const entry = zip.readUInt32LE(end + 16);
  const at = zip.readUInt32LE(entry + 42);
  const from = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
  return inflateRawSync(
    zip.subarray(from, from + zip.readUInt32LE(entry + 20)),
  ).toString("utf8");
}

/** "Paso Robles" from "El Paso de Robles (Paso Robles) city", null for a county. */
function cleaned(raw) {
  let name = raw.replace(/ \(balance\)$/, "");
  name = name.replace(
    / (city and borough|metropolitan government|metro government|consolidated government|unified government|urban county|municipality|corporation|borough|village|town|city)$/,
    "",
  );
  // "Carson City" and "Princeton" come with nothing after them.
  if (raw === "Carson City") name = raw;
  const inner = name.match(/^(.*) \((.*)\)$/);
  const known =
    inner && /^(El Paso de Robles|San Buenaventura)$/.test(inner[1])
      ? inner[2]
      : inner
        ? inner[1]
        : name;
  const called = CALLED[known.replace(/ urban$/, "")] ?? known;
  return /\bCounty$/.test(called) ? null : called;
}

/** One line of a CSV with quotes in it. */
const cells = (line) =>
  [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) =>
    m[1].replace(/^"|"$/g, "").replace(/""/g, '"'),
  );

/**
 * `capitals` is each state's, by its two letters. Gives back `byState`, a map
 * of { cities: [{ n, a, p, at }], others: [name] }, the biggest city first.
 */
export async function readCities(capitals) {
  const est = readFileSync(
    await fetched(
      "sub-est2025.csv",
      `${CENSUS}/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv`,
    ),
    "latin1",
  );
  const gaz = unzipped(
    await fetched(
      "gaz_place.zip",
      `${CENSUS}/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip`,
    ),
  );
  const names = unzipped(
    await fetched(
      "cities5000.zip",
      "https://download.geonames.org/export/dump/cities5000.zip",
    ),
  );

  const spots = new Map();
  const code = new Map();
  for (const line of gaz.split(/\r?\n/).slice(1)) {
    const c = line.split("|");
    if (c.length < 13) continue;
    code.set(c[1].slice(0, 2), c[0]);
    spots.set(c[1], [Number(c[12]), Number(c[11])]);
  }

  const [head, ...lines] = est.trim().split(/\r?\n/).map(cells);
  const col = Object.fromEntries(head.map((h, i) => [h, i]));
  const byState = new Map(
    Object.keys(capitals).map((c) => [c, { cities: [], others: [] }]),
  );
  const towns = [];
  for (const r of lines) {
    const fips = r[col.STATE].padStart(2, "0");
    const state = byState.get(code.get(fips));
    if (!state) continue;
    const p = Number(r[col.POPESTIMATE2025]);
    if (r[col.SUMLEV] === "162") {
      const n = cleaned(r[col.NAME]);
      if (!n) continue;
      const at = spots.get(fips + r[col.PLACE].padStart(5, "0"));
      state.cities.push({ n, p, at });
    } else if (r[col.SUMLEV] === "061" && p >= NOTABLE)
      towns.push([
        code.get(fips),
        r[col.NAME].replace(
          / (charter township|township|town|city|borough|village|municipality)$/,
          "",
        ),
      ]);
  }
  for (const [c, state] of byState) {
    state.cities.sort((a, b) => b.p - a.p || (a.n < b.n ? -1 : 1));
    // Two of a name in one state: the bigger one is the one people mean.
    const seen = new Set();
    state.cities = state.cities.filter(({ n }) => {
      const key = plain(n);
      return !seen.has(key) && seen.add(key);
    });
    for (const x of state.cities) {
      const a = ALSO[`${c}:${x.n}`];
      if (a) {
        x.a = a;
        a.forEach((t) => seen.add(plain(t)));
      }
    }
    state.seen = seen;
  }
  for (const key of Object.keys(ALSO)) {
    const [c, n] = key.split(":");
    if (byState.has(c) && !byState.get(c).cities.some((x) => x.n === n))
      throw new Error(`${key} isn't a city there`);
  }
  const middles = new Map();
  for (const line of names.trim().split("\n")) {
    const g = line.split("\t");
    if (g[8] !== "US" || Number(g[14]) < NOTABLE) continue;
    towns.push([g[10], g[1]]);
    const key = `${g[10]}:${plain(g[1])}`;
    if (!/^PPL(A|A2|C)?$/.test(g[7])) continue;
    const had = middles.get(key);
    if (!had || Number(g[14]) > had.p)
      middles.set(key, { p: Number(g[14]), at: [Number(g[5]), Number(g[4])] });
  }
  for (const [c, { cities }] of byState)
    for (const x of cities) x.middle = middles.get(`${c}:${plain(x.n)}`)?.at;
  for (const [c, n] of towns) {
    const state = byState.get(c);
    const key = plain(n);
    if (!state || state.seen.has(key) || /\d/.test(n)) continue;
    state.seen.add(key);
    state.others.push(n);
  }
  return byState;
}

const packed = ({ n, a = [] }) => [n, ...a].join("|");
/** What a page loads: one state's cities, and the ones it might mix them up with. */
export const cityFile = (state) => ({
  c: state.cities.map(packed),
  o: state.others.sort(),
});
/** "ME:Portland" and so on, the biggest first: a bare Portland is Oregon's. */
export const elsewhere = (byState, capitals) =>
  [...byState]
    .flatMap(([c, { cities }]) =>
      c === "HI"
        ? [{ c, p: 341868, text: "Honolulu" }]
        : cities
            .filter((x) => x.p >= KNOWN || x.n === capitals[c])
            .map((x) => ({ c, p: x.p, text: packed(x) })),
    )
    .sort((a, b) => b.p - a.p)
    .map(({ c, text }) => `${c}:${text}`);
