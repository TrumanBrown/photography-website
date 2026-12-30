#!/usr/bin/env node
/**
 * Builds Getting warmer: how far every country is from every other, edge to
 * edge, the world the globe draws, and the order the days go in.
 *
 *   npm run build:getting-warmer    (about a minute, after Good neighbors' files
 *                                    are in the cache: build that first)
 *
 * Shapes are the ones Good neighbors uses, Natural Earth 1:10m admin 0
 * countries, v5.1.2, public domain, in its US point of view. The names, and
 * what else people type, are Good neighbors' too, so both games know the same
 * 199.
 *
 * Miles run from the nearest edge of one country to the nearest edge of the
 * other, over a round earth. Alaska and Hawaii are the US and the Canaries are
 * Spain. Small islands far out at sea aren't counted (whatCounts), because a
 * speck nobody can see on the globe would put Chile 1,500 miles nearer to Fiji
 * than it looks, and neither is overseas France, whose lands have names of
 * their own. What counts is what the globe colours in.
 *
 * Two countries that share an edge touch, and are 0 apart. Those have to be the
 * ones Good neighbors has, which were checked against the CIA World Factbook,
 * and for the countries it leaves out, mledoze/countries. The gaps are then
 * checked against ones written down elsewhere (KNOWN), or the build stops.
 *
 * Output (committed; Prettier skips it):
 *   src/lib/hobbies/getting-warmer.json          names, rounds, daily order
 *   src/lib/hobbies/getting-warmer-world.json    every outline, for the globe
 *   src/lib/hobbies/getting-warmer-far/<id>.json one answer: miles and facts
 *   public/getting-warmer/<v>/relief.webp        how high the land is, in grey,
 *                                                from the tiles Narrow nature has
 * The ids say nothing, so a file name in the network panel isn't the answer.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

import {
  boxOf,
  countryShapes,
  km,
  keyOf,
  packRing,
  seeded,
  sharedEdges,
  simplifyTogether,
} from "./borders-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE =
  process.env.GN_CACHE ?? join(homedir(), ".cache/puzzles/good-neighbors");
const LIB = join(root, "src/lib/hobbies");
const OUT = join(LIB, "getting-warmer.json");
const WORLD = join(LIB, "getting-warmer-world.json");
const FAR = join(LIB, "getting-warmer-far");
/** Browsers keep it for good, so a new picture needs a new folder. */
const RELIEF = join(root, "public/getting-warmer/v1/relief.webp");
const TILES = join(root, "public/day-list/relief/v1/1");

const RAD = Math.PI / 180;
const EARTH_KM = 6371;
const MI = 0.621371;

/* ------------------------------------------------------ the hand-kept lists */

/** Typed and measured like any other, but never the answer: they aren't countries. */
const NEVER = ["ESH", "GUF"];

/** Overseas lands that are part of a country and have names of their own. */
const OVERSEAS = {
  // Réunion, Martinique, Guadeloupe and Mayotte. French Guiana is its own entry.
  FRA: ({ lon, lat }) => lat < 40 || lon < -10,
};

/** A piece this big counts wherever it is, sq km. */
const COUNTS_KM2 = 600;
/** A smaller one has to be this near to one that does, km, a chain at a time. */
const COUNTS_KM = 320;
/** The smallest link in such a chain, sq km: Miyako carries on to Ishigaki. */
const LINK_KM2 = 100;
/** A country this small is all small islands, and they all count, sq km. */
const ALL_COUNT_KM2 = 5000;

/** A border too short for the map to have it. */
const TOO_SHORT = [["BWA", "ZMB"]];

/** Where mledoze/countries differs from the shapes, and why that's fine. */
const EXPLAINED = {
  "ESP-GIB": "Gibraltar isn't Spain's or in the list",
  "LKA-IND": "Adam's Bridge, a line of shoals",
};

/**
 * Gaps somebody else has measured, in miles, with how far off this may be.
 * `less` leaves out pieces of the first so a strait can be checked on its own.
 */
const KNOWN = [
  ["USA", "RUS", 2.4, 0.3, "Little Diomede to Big Diomede"],
  [
    "ESP",
    "MAR",
    8.7,
    0.8,
    "the Strait of Gibraltar, 13 to 14 km",
    ([lon, lat]) => lat > 36 && lon > -10,
  ],
  ["GBR", "FRA", 20.6, 0.8, "the Strait of Dover"],
  ["USA", "CUB", 94, 4, "Key West to Cuba"],
  ["ITA", "ALB", 45, 4, "the Strait of Otranto"],
  ["CUB", "HTI", 50, 4, "the Windward Passage"],
  ["JPN", "KOR", 31, 3, "Tsushima to Busan"],
  ["YEM", "DJI", 12, 4, "the Bab-el-Mandeb, from Perim"],
  ["TTO", "VEN", 7, 2.5, "the Dragon's Mouths and the Serpent's"],
  ["AUS", "PNG", 2.5, 1.5, "Saibai and Boigu to New Guinea"],
  ["FIN", "EST", 31, 8, "the Gulf of Finland, islands and all"],
  ["DNK", "SWE", 2.5, 1, "Helsingor to Helsingborg"],
  ["AUS", "NZL", 930, 90, "Tasmania to the South Island"],
];

/** Where the capital takes more than "The capital is Lima." */
const CAPITAL = {
  ZAF: "It has three capitals: Pretoria, Cape Town and Bloemfontein.",
  BOL: "The capital is Sucre, and the government sits in La Paz.",
  BEN: "The capital is Porto-Novo, and the government sits in Cotonou.",
  CIV: "The capital is Yamoussoukro, and much of the government sits in Abidjan.",
  NLD: "The capital is Amsterdam, and the government sits in The Hague.",
  MYS: "The capital is Kuala Lumpur, and the government sits in Putrajaya.",
  LKA: "The capital is Sri Jayawardenepura Kotte, next to Colombo.",
  SWZ: "It has two capitals: Mbabane and Lobamba.",
  GNQ: "The capital moved from Malabo to Ciudad de la Paz in January 2026.",
  NRU: "It has no official capital. The government sits in Yaren.",
  ISR: "The government sits in Jerusalem.",
  PSE: "The government sits in Ramallah.",
  SGP: "The whole country is one city.",
  MCO: "The whole country is one city.",
  VAT: "It's the smallest country there is, inside the city of Rome.",
  SMR: "The capital is called San Marino too.",
  DJI: "The capital is called Djibouti too.",
  LUX: "The capital is called Luxembourg too.",
  KIR: "The capital is Tarawa.",
  MNG: "The capital is Ulaanbaatar.",
  MDA: "The capital is Chisinau.",
  USA: "The capital is Washington, D.C.",
};

/**
 * What a country touches, where the list alone would leave something out that
 * the globe does too.
 */
const TOUCHES = {
  BRA: "It touches 9 countries and French Guiana, and its longest border is with Bolivia.",
  CAN: "It only touches the United States, not counting Hans Island, which it shares with Greenland.",
  CYP: "Its only land borders are with the British bases on the island. The nearest country across the water is Turkey.",
  DNK: "It only touches Germany, not counting Greenland.",
  DZA: "It touches 6 countries and Western Sahara, and its longest border is with Morocco.",
  ESP: "It touches France, Andorra, Morocco and Portugal, and Gibraltar, which is British.",
  FRA: "It touches 8 countries in Europe, and its longest border there is with Spain.",
  GBR: "It only touches Ireland, not counting the land it has overseas.",
  NLD: "It touches Germany and Belgium, and shares the island of Saint Martin with France.",
  // Islands with people on them that belong to another country, and lie nearer
  // than the nearest country does.
  ATG: "It has no land borders. The nearest country is Saint Kitts and Nevis, not counting Montserrat, which is British.",
  BHS: "It has no land borders. The nearest country is Cuba, not counting the Turks and Caicos Islands, which are British.",
  COM: "It has no land borders. The nearest country is Mozambique, not counting Mayotte, which is French.",
  DMA: "It has no land borders. The nearest country is Saint Lucia, not counting Guadeloupe and Martinique, which are French.",
  FJI: "It has no land borders. The nearest country is Tonga, not counting Wallis and Futuna, which are French.",
  ISL: "It has no land borders. The nearest country is the United Kingdom, not counting Greenland and the Faroe Islands, which are Danish.",
  KNA: "It has no land borders. The nearest country is Antigua and Barbuda, not counting Sint Eustatius, which is Dutch.",
  LCA: "It has no land borders. The nearest country is Saint Vincent and the Grenadines, not counting Martinique, which is French.",
  MUS: "It has no land borders. The nearest country is the Seychelles, not counting Réunion, which is French.",
  TON: "It has no land borders. The nearest country is Fiji, not counting Wallis and Futuna, which are French.",
  WSM: "It has no land borders. The nearest country is Tonga, not counting American Samoa, which is part of the US.",
  // Rotuma, which isn't counted here, puts Fiji about as near as Kiribati.
  TUV: "It has no land borders. The nearest countries are Kiribati and Fiji.",
};

/** The ones that take a "the" in a sentence. */
const THE = [
  "ARE",
  "BHS",
  "CAF",
  "COG",
  "COM",
  "DOM",
  "GBR",
  "GMB",
  "MDV",
  "MHL",
  "NLD",
  "PHL",
  "SLB",
  "SYC",
  "USA",
];

/** What the continent hint says, where mledoze's region isn't the whole of it. */
const CONTINENT = {
  RUS: "Europe and Asia",
  TUR: "Europe and Asia",
  KAZ: "Asia and Europe",
  EGY: "Africa and Asia",
  AZE: "Asia or Europe",
  GEO: "Asia or Europe",
  ARM: "Asia or Europe",
  CYP: "Asia or Europe",
};

/** Where the globe faces and how many degrees it takes in, where the biggest piece isn't it. */
const FACING = { IDN: { at: [117, -2.3], w: 42 } };

/** The first two weeks, in order: places plenty of people can find on a globe. */
const OPENING = [
  "COL",
  "ISL",
  "IND",
  "GRC",
  "MDG",
  "POL",
  "CUB",
  "SAU",
  "NZL",
  "NGA",
  "PHL",
  "CHL",
  "UKR",
  "AUS",
];

/**
 * More only: they'd be a miserable day for most people, from size, from how
 * seldom anyone hears of them, or both.
 */
const MORE_ONLY = [
  // Too small to see without zooming in on the right sea.
  "AND ATG BHR BRB COM CPV DMA FSM GRD KIR KNA LCA LIE MCO MDV MHL MLT MUS NRU",
  "PLW SMR STP SYC TON TUV VAT VCT WSM",
  // Small and seldom in the news.
  "BDI BEN BLZ BRN BTN DJI ERI GAB GMB GNB GNQ GUY KGZ LSO MDA MKD MWI SLB SLE",
  "SLV SUR SWZ TGO TJK TLS TTO UNK VUT COG CAF MNE",
].flatMap((s) => s.split(" "));

/* ------------------------------------------------------------- the sources */

const read = (name) => {
  const path = join(CACHE, name);
  if (!existsSync(path))
    throw new Error(`No ${path}: run npm run build:good-neighbors first`);
  return JSON.parse(readFileSync(path, "utf8"));
};
const shapes = countryShapes(
  read("ne_10m_admin_0_countries_usa.geojson"),
  read("ne_10m_admin_0_disputed_areas.geojson"),
);
const meta = new Map(read("countries.json").map((c) => [c.cca3, c]));
const neighbors = JSON.parse(
  readFileSync(join(LIB, "good-neighbors.json"), "utf8"),
);
const names = neighbors.names;
const codes = names.map(({ c }) => c);
const nameOf = new Map(names.map((n) => [n.c, n.n]));

/* ---------------------------------------------------------- how far it is */

const STEP_KM = 3;
/** Every ring as points at most STEP_KM apart, on a ball of radius 1. */
function outline(pieces) {
  const xyz = [];
  const starts = [];
  const push = (lon, lat) => {
    const c = Math.cos(lat * RAD);
    xyz.push(
      c * Math.cos(lon * RAD),
      c * Math.sin(lon * RAD),
      Math.sin(lat * RAD),
    );
  };
  for (const { rings } of pieces)
    for (const ring of rings) {
      starts.push(xyz.length / 3);
      for (let i = 0; i + 1 < ring.length; i++) {
        const [a, b] = [ring[i], ring[i + 1]];
        // Straight on the map it came from, so along the parallel.
        const n = Math.max(1, Math.ceil(km(a, b) / STEP_KM));
        for (let k = 0; k < n; k++)
          push(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
      }
      push(...ring.at(-1));
    }
  return { p: Float64Array.from(xyz), starts: new Set(starts) };
}

/**
 * An outline's points as a tree of boxes, laid out in one array of indexes.
 * The boxes are what make it quick between countries far apart, where every
 * point is about as near as the next.
 */
function treeOf({ p }) {
  const n = p.length / 3;
  const at = Uint32Array.from({ length: n }, (_, i) => i);
  const boxes = new Float64Array(n * 6);
  const pick = (lo, hi, k, d) => {
    while (hi > lo) {
      const pivot = p[at[(lo + hi) >> 1] * 3 + d];
      let [i, j] = [lo, hi];
      while (i <= j) {
        while (p[at[i] * 3 + d] < pivot) i++;
        while (p[at[j] * 3 + d] > pivot) j--;
        if (i <= j) {
          const t = at[i];
          at[i++] = at[j];
          at[j--] = t;
        }
      }
      if (k <= j) hi = j;
      else if (k >= i) lo = i;
      else return;
    }
  };
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop();
    if (hi < lo) continue;
    const b = [2, 2, 2, -2, -2, -2];
    for (let i = lo; i <= hi; i++)
      for (let d = 0; d < 3; d++) {
        const v = p[at[i] * 3 + d];
        if (v < b[d]) b[d] = v;
        if (v > b[d + 3]) b[d + 3] = v;
      }
    let d = 0;
    for (let k = 1; k < 3; k++) if (b[k + 3] - b[k] > b[d + 3] - b[d]) d = k;
    const mid = (lo + hi) >> 1;
    pick(lo, hi, mid, d);
    boxes.set(b, mid * 6);
    stack.push([lo, mid - 1], [mid + 1, hi]);
  }
  return { p, at, boxes, n };
}

/* One question at a time, kept here so asking it makes no garbage. */
let [tree, qx, qy, qz, least, foundAt] = [null, 0, 0, 0, 0, -1];

/** From the question to the box round points `lo` to `hi`, chord squared. */
function toBox(lo, hi) {
  if (hi < lo) return Infinity;
  const k = ((lo + hi) >> 1) * 6;
  const b = tree.boxes;
  const dx = Math.max(b[k] - qx, 0, qx - b[k + 3]);
  const dy = Math.max(b[k + 1] - qy, 0, qy - b[k + 4]);
  const dz = Math.max(b[k + 2] - qz, 0, qz - b[k + 5]);
  return dx * dx + dy * dy + dz * dz;
}
function walk(lo, hi) {
  const mid = (lo + hi) >> 1;
  const i = tree.at[mid] * 3;
  const { p } = tree;
  const s = (p[i] - qx) ** 2 + (p[i + 1] - qy) ** 2 + (p[i + 2] - qz) ** 2;
  if (s < least) {
    least = s;
    foundAt = tree.at[mid];
  }
  const left = toBox(lo, mid - 1);
  const right = toBox(mid + 1, hi);
  if (left < right) {
    if (left < least) walk(lo, mid - 1);
    if (right < least) walk(mid + 1, hi);
  } else {
    if (right < least) walk(mid + 1, hi);
    if (left < least) walk(lo, mid - 1);
  }
}
/** The nearest point of `t` to (x, y, z), if it's under `best` (chord squared). */
function nearest(t, x, y, z, best) {
  tree = t;
  qx = x;
  qy = y;
  qz = z;
  least = best;
  foundAt = -1;
  if (toBox(0, t.n - 1) < best) walk(0, t.n - 1);
  return least;
}

const chordKm = (s) => 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s) / 2));
const kmChord = (d) => (2 * Math.sin(d / (2 * EARTH_KM))) ** 2;

/** From a point to a short piece of outline, both on the ball. */
function toPiece(p, q, i, j) {
  const [ax, ay, az] = [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]];
  const [ux, uy, uz] = [q[j * 3] - ax, q[j * 3 + 1] - ay, q[j * 3 + 2] - az];
  const len = ux * ux + uy * uy + uz * uz;
  const t = len
    ? Math.min(
        1,
        Math.max(
          0,
          ((p[0] - ax) * ux + (p[1] - ay) * uy + (p[2] - az) * uz) / len,
        ),
      )
    : 0;
  return (
    (ax + ux * t - p[0]) ** 2 +
    (ay + uy * t - p[1]) ** 2 +
    (az + uz * t - p[2]) ** 2
  );
}

/** Km between two outlines at their nearest. */
function gap(a, b) {
  const [s, t] = a.tree.n < b.tree.n ? [a, b] : [b, a];
  let best = 5;
  const ask = (i) => {
    best = nearest(t.tree, s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2], best);
  };
  const n = s.p.length / 3;
  for (let i = 0; i < n; i += 97) ask(i);
  for (let i = 0; i < n; i++) ask(i);
  let d = chordKm(best);
  // Two points are only the nearest of the points. Close to, measure to the
  // line between them as well, both ways round.
  if (d < 60) {
    const room = kmChord(d + STEP_KM);
    const close = (from, to) => {
      for (let i = 0; i < from.p.length / 3; i++) {
        const v = [from.p[i * 3], from.p[i * 3 + 1], from.p[i * 3 + 2]];
        if (nearest(to.tree, ...v, room) >= room) continue;
        const j = foundAt;
        for (const [k, l] of [
          [j - 1, j],
          [j, j + 1],
        ]) {
          if (k < 0 || l >= to.p.length / 3 || to.starts.has(l)) continue;
          const r = toPiece(v, to.p, k, l);
          if (r < best) best = r;
        }
      }
    };
    close(s, t);
    close(t, s);
    d = chordKm(best);
  }
  return d;
}

const treed = (o) => ({ ...o, tree: treeOf(o) });

/* ---------------------------------------------------------- what's counted */

/** Splits a country's pieces into the ones that count and the ones that don't. */
function whatCounts(code, pieces) {
  const own = pieces.filter((p) => !OVERSEAS[code]?.(p));
  const total = own.reduce((s, p) => s + p.km2, 0);
  if (total < ALL_COUNT_KM2) return own;
  const biggest = Math.max(...own.map((p) => p.km2));
  const yes = new Set(
    own.filter((p) => p.km2 >= Math.min(biggest, COUNTS_KM2)),
  );
  for (let links = [...yes]; links.length;) {
    const near = treed(outline(links));
    const more = own.filter(
      (p) => !yes.has(p) && gap(treed(outline([p])), near) < COUNTS_KM,
    );
    for (const p of more) yes.add(p);
    links = more.filter((p) => p.km2 >= LINK_KM2);
  }
  return own.filter((p) => yes.has(p));
}

/** The pieces that count, and the ones that are only drawn. */
const counted = new Map();
const plain = [];
for (const [code, pieces] of shapes) {
  if (!nameOf.has(code)) {
    plain.push(...pieces);
    continue;
  }
  const own = whatCounts(code, pieces);
  const left = pieces.filter((p) => !own.includes(p));
  counted.set(code, own);
  plain.push(...left);
  if (left.length)
    console.log(
      `  ${code} without ${left
        .map(
          (p) =>
            `${p.lat.toFixed(1)},${p.lon.toFixed(1)} (${Math.round(p.km2)})`,
        )
        .join(" ")}`,
    );
}
for (const c of codes) if (!counted.get(c)?.length) throw new Error(`No ${c}`);

/* --------------------------------------------------------- who touches whom */

const pairs = new Set(sharedEdges(counted).keys());
for (const pair of TOO_SHORT) pairs.add([...pair].sort().join("-"));
const touching = new Map(codes.map((c) => [c, []]));
for (const id of pairs) {
  const [a, b] = id.split("-");
  touching.get(a).push(b);
  touching.get(b).push(a);
}
{
  const wrong = [];
  const has = (a, b) => pairs.has([a, b].sort().join("-"));
  const rounds = new Map(neighbors.rounds.map((r) => [r.c, r]));
  for (const c of codes) {
    const r = rounds.get(c);
    const listed = r
      ? [...r.n.map((n) => n.c), ...(r.given ?? [])]
      : (meta.get(c)?.borders ?? []).filter((b) => nameOf.has(b));
    for (const n of listed)
      if (!has(c, n) && !EXPLAINED[`${c}-${n}`])
        wrong.push(`${c} should touch ${n}`);
    for (const n of touching.get(c))
      if (!listed.includes(n)) wrong.push(`${c} shouldn't touch ${n}`);
  }
  if (wrong.length) throw new Error(wrong.join("\n"));
  console.log(`${pairs.size} pairs touch, the same as the other lists have`);
}

/* ----------------------------------------------------------- the distances */

const outlines = new Map(codes.map((c) => [c, treed(outline(counted.get(c)))]));
const began = Date.now();
const miles = new Map(codes.map((c) => [c, new Map([[c, 0]])]));
for (let i = 0; i < codes.length; i++)
  for (let j = i + 1; j < codes.length; j++) {
    const [a, b] = [codes[i], codes[j]];
    const mi = pairs.has([a, b].sort().join("-"))
      ? 0
      : // Namibia and Zimbabwe come to the same point and don't share an edge.
        Math.max(0.1, gap(outlines.get(a), outlines.get(b)) * MI);
    miles.get(a).set(b, mi);
    miles.get(b).set(a, mi);
  }
console.log(`Distances in ${Math.round((Date.now() - began) / 1000)} s`);

{
  const bad = [];
  for (const [a, b, mi, slack, what, only] of KNOWN) {
    let got = miles.get(a).get(b);
    if (only) {
      const part = counted.get(a).filter((p) => only([p.lon, p.lat]));
      got = gap(treed(outline(part)), outlines.get(b)) * MI;
    }
    const line = `${nameOf.get(a)} to ${nameOf.get(b)}: ${got.toFixed(1)} mi, known as ${mi} (${what})`;
    console.log(line);
    if (Math.abs(got - mi) > slack) bad.push(line);
  }
  // Apart, and nearer than a stone's throw, is a border the shapes missed.
  for (const a of codes)
    for (const [b, mi] of miles.get(a))
      if (a < b && mi > 0 && mi < 1)
        console.log(`  under a mile: ${a} ${b} ${mi.toFixed(2)}`);
  if (bad.length) throw new Error(`Off:\n${bad.join("\n")}`);
}

/** As it's kept: a tenth of a mile close to, whole miles further off. */
const kept = (mi) => (mi < 100 ? Math.round(mi * 10) / 10 : Math.round(mi));

/* ------------------------------------------------------------ the answers */

const said = (c) => `${THE.includes(c) ? "the " : ""}${nameOf.get(c)}`;
const listed = (list) =>
  list.length < 2
    ? list.join("")
    : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
const roundOf = new Map(neighbors.rounds.map((r) => [r.c, r]));

function factsFor(c) {
  const capital = CAPITAL[c] ?? `The capital is ${meta.get(c).capital[0]}.`;
  // Good neighbors goes round the country from the north, so this does.
  const order = roundOf.get(c)?.n ?? [];
  const near = [
    ...order.map((n) => n.c),
    ...touching.get(c).filter((n) => !order.some((o) => o.c === n)),
  ];
  let touches = TOUCHES[c];
  if (touches) return [capital, touches];
  if (!near.length) {
    const [n] = [...miles.get(c)]
      .filter(([b]) => b !== c && !NEVER.includes(b))
      .sort((a, b) => a[1] - b[1])[0];
    // Not how far: the smallest cays aren't in these outlines, and close to
    // that can be most of the distance.
    touches = `It has no land borders. The nearest country is ${said(n)}.`;
  } else if (near.length === 1) touches = `It only touches ${said(near[0])}.`;
  else if (near.length <= 6) touches = `It touches ${listed(near.map(said))}.`;
  else {
    const longest = [...order].sort((a, b) => (b.km ?? 0) - (a.km ?? 0))[0];
    touches = `It touches ${near.length} countries, and its longest border is with ${said(longest.c)}.`;
  }
  return [capital, touches];
}

function continentOf(c) {
  if (CONTINENT[c]) return CONTINENT[c];
  const m = meta.get(c);
  if (m.region !== "Americas") return m.region;
  return m.subregion === "South America" ? "South America" : "North America";
}

const rounds = codes
  .filter((c) => !NEVER.includes(c))
  .map((c) => ({
    id: createHash("sha256")
      .update(`getting-warmer ${c}`)
      .digest("hex")
      .slice(0, 8),
    c,
  }));

/* --------------------------------------------------------------- the days */

/**
 * As many days as Good neighbors has, so the two lists come round together,
 * and what's true of one lap (never the same country within a week) is true of
 * them all.
 */
const theirs = neighbors.daily.map((i) => neighbors.rounds[i].c);
const LAP = theirs.length;
const WEEK = 7;
const pool = rounds.map(({ c }) => c).filter((c) => !MORE_ONLY.includes(c));
if (pool.length !== LAP)
  throw new Error(
    `${pool.length} countries could be a day and Good neighbors has ${LAP} days: move ${Math.abs(pool.length - LAP)} ${pool.length > LAP ? "to" : "out of"} MORE_ONLY\n${pool.join(" ")}`,
  );
const clash = (c, day) => {
  for (let k = -WEEK; k <= WEEK; k++)
    if (theirs[(day + k + LAP) % LAP] === c) return true;
  return false;
};
function deal() {
  const seat = (seed) => {
    const rand = seeded(seed);
    const left = pool.filter((c) => !OPENING.includes(c));
    const out = [...OPENING];
    while (left.length) {
      const day = out.length;
      const lastTwo = out.slice(-2).map(continentOf);
      // A different continent from the last two days while there's a choice.
      const fits = left.filter((c) => !clash(c, day));
      if (!fits.length) return null;
      const fresh = fits.filter((c) => !lastTwo.includes(continentOf(c)));
      const from = fresh.length ? fresh : fits;
      const c = from[Math.floor(rand() * from.length)];
      out.push(c);
      left.splice(left.indexOf(c), 1);
    }
    return out;
  };
  for (let seed = 1; seed < 5000; seed++) {
    const out = seat(seed);
    if (out) return out;
  }
  throw new Error("No order keeps clear of Good neighbors");
}
/** The order already out there stays, as long as it still holds. */
function daily() {
  if (existsSync(OUT) && !process.argv.includes("--deal")) {
    const old = JSON.parse(readFileSync(OUT, "utf8"));
    const was = old.daily.map((i) => old.rounds[i].c);
    const same =
      was.length === LAP &&
      pool.every((c) => was.includes(c)) &&
      was.every((c, day) => !clash(c, day));
    if (same) return was;
    throw new Error(
      "The daily order no longer holds. Deal it again with -- --deal, which changes the days to come",
    );
  }
  return deal();
}
const order = daily();
order.slice(0, OPENING.length).forEach((c, day) => {
  if (clash(c, day))
    throw new Error(`${c} on day ${day + 1} is too near Good neighbors' own`);
});

/* -------------------------------------------------------------- the globe */

/** Sq km a piece needs to be drawn, unless its country is mostly specks. */
const SPECK_KM2 = 40;
/** The tightest and loosest an outline is kept, km. */
const [TIGHT, LOOSE] = [0.4, 6];

function world() {
  const owned = [];
  const loose = new Map();
  const add = (owner, pieces) => {
    const total = pieces.reduce((s, p) => s + p.km2, 0);
    loose.set(owner, Math.min(LOOSE, Math.max(TIGHT, Math.sqrt(total) / 70)));
    const biggest = Math.max(...pieces.map((p) => p.km2));
    for (const p of pieces) {
      if (p.km2 < SPECK_KM2 && total > 3000 && p.km2 < biggest) continue;
      for (const points of p.rings) owned.push({ owner, points });
    }
  };
  for (const c of codes) add(c, counted.get(c));
  plain.forEach((p, i) => {
    if (p.km2 < 60) return;
    add(`-${i}`, [p]);
  });
  // A border is kept as well as the smaller of the two needs.
  const tol = new Map();
  for (const { owner, points } of owned)
    for (const p of points) {
      const k = keyOf(p);
      tol.set(k, Math.min(tol.get(k) ?? Infinity, loose.get(owner)));
    }
  const degrees = (k) => k / ((EARTH_KM * Math.PI) / 180);
  const simple = simplifyTogether(
    owned,
    (p) => degrees(tol.get(keyOf(p)) ?? LOOSE),
    (lat) => Math.max(0.02, Math.cos(lat * RAD)),
  );
  const scale = 200;
  const rings = codes.map(() => []);
  const rest = [];
  let points = 0;
  owned.forEach(({ owner }, i) => {
    if (simple[i].length < 3) return;
    const s = packRing(simple[i], scale);
    if (!s) return;
    points += simple[i].length;
    if (owner.startsWith("-")) rest.push(s);
    else rings[codes.indexOf(owner)].push(s);
  });
  // The big lakes, so Michigan isn't in the middle of a field.
  const lakes = read("ne_10m_lakes.geojson")
    .features.filter(
      (f) => f.geometry && !/Reservoir/.test(f.properties.featurecla),
    )
    .flatMap((f) =>
      (f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates
        : [f.geometry.coordinates]
      ).map((r) => r[0]),
    )
    .filter((ring) => {
      const b = boxOf(ring);
      const wide =
        (b[2] - b[0]) * Math.cos(((b[1] + b[3]) / 2) * RAD) * (b[3] - b[1]);
      return wide > 0.9;
    });
  const wet = simplifyTogether(
    lakes.map((ring, i) => ({
      owner: `lake ${i}`,
      points: ring.map(([x, y]) => [x, y]),
    })),
    () => degrees(LOOSE),
    (lat) => Math.cos(lat * RAD),
  )
    .map((r) => (r.length > 2 ? packRing(r, scale) : null))
    .filter(Boolean);
  // Too small to come through at this scale: a speck where it is.
  rings.forEach((list, i) => {
    if (list.length) return;
    const p = [...counted.get(codes[i])].sort((a, b) => b.km2 - a.km2)[0];
    const d = 1 / scale;
    list.push(
      packRing(
        [
          [p.lon, p.lat + d],
          [p.lon + d, p.lat - d],
          [p.lon - d, p.lat - d],
        ],
        scale,
      ),
    );
    console.log(`  a speck: ${codes[i]}`);
  });
  console.log(
    `The globe: ${points} points, ${rings.flat().length} outlines, ${rest.length} plain, ${wet.length} lakes`,
  );
  return { scale, rings, rest, wet };
}

/* ------------------------------------------------------------- the output */

rmSync(FAR, { recursive: true, force: true });
mkdirSync(FAR, { recursive: true });
for (const { id, c } of rounds)
  writeFileSync(
    join(FAR, `${id}.json`),
    `${JSON.stringify({
      mi: codes.map((b) => kept(miles.get(c).get(b))),
      in: continentOf(c),
      facts: factsFor(c),
    })}\n`,
  );
writeFileSync(
  OUT,
  `${JSON.stringify({
    names: names.map(({ c, n, s, a }) => {
      // Its biggest piece, which is where the globe turns to.
      const main = [...counted.get(c)].sort((x, y) => y.km2 - x.km2)[0];
      const box = boxOf(main.rings[0]);
      const wide = Math.max(
        (box[2] - box[0]) * Math.cos(main.lat * RAD),
        box[3] - box[1],
      );
      return {
        c,
        n,
        ...(s && { s }),
        ...(a && { a }),
        ...(THE.includes(c) && { the: 1 }),
        at: [Number(main.lon.toFixed(1)), Number(main.lat.toFixed(1))],
        // How many degrees across, so it knows how near to come.
        w: Number(Math.max(0.1, wide).toFixed(1)),
        ...FACING[c],
      };
    }),
    rounds,
    daily: order.map((c) => rounds.findIndex((r) => r.c === c)),
  })}\n`,
);
writeFileSync(WORLD, `${JSON.stringify(world())}\n`);

{
  // The world in one small picture, so the globe asks for one file.
  const [W, H, TILE] = [1350, 675, 256];
  const tiles = [];
  for (let x = 0; x * TILE < W; x++)
    for (let y = 0; y * TILE < H; y++) {
      const input = join(TILES, `${x}-${y}.webp`);
      if (existsSync(input))
        tiles.push({ input, left: x * TILE, top: y * TILE });
    }
  mkdirSync(dirname(RELIEF), { recursive: true });
  const whole = await sharp({
    create: { width: W, height: H, channels: 3, background: "#000" },
  })
    .composite(tiles)
    .png()
    .toBuffer();
  await sharp(whole)
    .resize(1080, 540, { kernel: "lanczos3" })
    .greyscale()
    .webp({ quality: 62 })
    .toFile(RELIEF);
}

const size = (path) => `${Math.round(readFileSync(path).length / 1024)} KB`;
console.log(
  `${size(OUT)} of names and days, ${size(WORLD)} of world, ${size(RELIEF)} of relief, ${readdirSync(FAR).length} answers`,
);
console.log(`The days: ${order.join(" ")}`);
const all = [];
for (const a of codes)
  for (const [b, mi] of miles.get(a)) if (a !== b) all.push(mi);
all.sort((x, y) => x - y);
console.log(
  `Miles, by tenths of all pairs: ${Array.from({ length: 11 }, (_, i) => Math.round(all[Math.min(all.length - 1, Math.floor((i * all.length) / 10))])).join(" ")}`,
);
if (process.argv.includes("--sheet"))
  for (const { c } of rounds)
    console.log(
      `${nameOf.get(c)} [${continentOf(c)}] ${factsFor(c).join(" ")}`,
    );
