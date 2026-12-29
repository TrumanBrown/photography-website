#!/usr/bin/env node
/**
 * Builds Good neighbors' rounds: each country's outline, the countries it
 * touches by land and how long each border is.
 *
 *   npm run build:good-neighbors    (downloads about 20 MB to its cache once)
 *
 * Shapes are Natural Earth 1:10m admin 0 countries, v5.1.2, public domain, in
 * its US point of view: Crimea is Ukraine's, Somaliland Somalia's, and Kosovo,
 * Palestine and Western Sahara are drawn on their own.
 *
 * Who touches whom is worked out from the shapes (two countries that share an
 * edge) and then has to match two lists made by other people, or the build
 * stops: the CIA World Factbook's land boundaries and mledoze/countries. What
 * they're known to disagree on is in EXPLAINED, with why. Border lengths are
 * the Factbook's.
 *
 * A country can be the answer if it's a UN member, a UN observer (Palestine,
 * Vatican City) or Kosovo, touches at least one other, and covers 2,000 sq km:
 * under that (Monaco, San Marino, Vatican City, Liechtenstein, Andorra) the
 * 1:10m outline is a handful of points. A daily one touches at least two.
 *
 * Outlines are the country itself, not lands far from it (DRAWN_WITHOUT, and
 * small islands far off). Borders that are only true of those lands
 * (France and Brazil, at French Guiana) aren't asked for, and naming one costs
 * nothing: they're in ALSO, with the line the page shows.
 *
 * Output (committed; Prettier skips the shapes):
 *   src/lib/hobbies/good-neighbors.json             names, rounds, daily order
 *   src/lib/hobbies/good-neighbors-shapes/<id>.json one round's shapes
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

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE =
  process.env.GN_CACHE ?? join(homedir(), ".cache/puzzles/good-neighbors");
const OUT = join(root, "src/lib/hobbies/good-neighbors.json");
const SHAPES = join(root, "src/lib/hobbies/good-neighbors-shapes");

const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/";
const FACTBOOK =
  "https://raw.githubusercontent.com/factbook/factbook.json/master/";
const SOURCES = {
  "ne_10m_admin_0_countries_usa.geojson": `${NE}ne_10m_admin_0_countries_usa.geojson`,
  "ne_10m_admin_0_disputed_areas.geojson": `${NE}ne_10m_admin_0_disputed_areas.geojson`,
  "countries.json":
    "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
};

/* ------------------------------------------------------ the hand-kept lists */

/** Guessable as well as the UN's members and observers. */
const EXTRA_NAMES = ["UNK", "TWN", "ESH", "GUF"];

/** What the page calls them, where it isn't mledoze's common name. */
const NAMES = {
  COD: "DR Congo",
  COG: "Republic of the Congo",
  CIV: "Ivory Coast",
  TUR: "Turkey",
  SWZ: "Eswatini",
  STP: "Sao Tome and Principe",
  BIH: "Bosnia and Herzegovina",
};

/** For the small keys and the map, where the whole name won't fit. */
const SHORT = {
  BIH: "Bosnia",
  CAF: "C. African Rep.",
  COG: "Congo Republic",
  ARE: "UAE",
  GBR: "UK",
  USA: "US",
  PNG: "Papua N. Guinea",
  GNQ: "Eq. Guinea",
  DOM: "Dominican Rep.",
  MKD: "N. Macedonia",
};

/** What people also type. */
const ALIASES = {
  USA: ["USA", "US", "America", "United States of America"],
  GBR: ["UK", "Great Britain", "Britain", "England", "Scotland", "Wales"],
  ARE: ["UAE", "Emirates"],
  COD: [
    "Democratic Republic of the Congo",
    "Democratic Republic of Congo",
    "DRC",
    "Congo Kinshasa",
    "Zaire",
  ],
  COG: ["Congo", "Congo Republic", "Congo Brazzaville"],
  CAF: ["CAR"],
  CIV: ["Cote d'Ivoire"],
  MMR: ["Burma"],
  CZE: ["Czech Republic"],
  SWZ: ["Swaziland"],
  MKD: ["Macedonia", "FYROM"],
  TUR: ["Türkiye", "Turkiye"],
  TLS: ["East Timor"],
  CPV: ["Cabo Verde"],
  NLD: ["Holland"],
  BIH: ["Bosnia", "BiH", "Herzegovina"],
  VAT: ["Holy See", "Vatican"],
  PRK: ["DPRK"],
  KOR: ["Republic of Korea"],
  LAO: ["Lao PDR"],
  RUS: ["Russian Federation"],
  SYR: ["Syrian Arab Republic"],
  PSE: ["West Bank", "Gaza", "Palestinian Territories"],
  ESH: ["Sahrawi Republic", "SADR"],
  GUF: ["Guyane"],
  CHN: ["PRC"],
  TWN: ["Republic of China"],
  BGD: ["Bangla Desh"],
  IRL: ["Eire", "Republic of Ireland"],
  KGZ: ["Kirghizia"],
  LKA: ["Ceylon"],
  PNG: ["PNG"],
  GMB: ["The Gambia"],
  BHS: ["The Bahamas"],
};

/** Natural Earth's own codes to ISO's. */
const CODES = { KOS: "UNK", PSX: "PSE", SDS: "SSD", SAH: "ESH" };

/** Parts Natural Earth draws on their own that belong to a round's country. */
const PART_OF = { HKG: "CHN", MAC: "CHN", ALA: "FIN" };

/**
 * Holes the US point of view leaves, filled from the disputed areas file the
 * way Natural Earth's own map has them.
 */
const HOLES = {
  Abyei: "SDN",
  "Siachen Glacier": "IND",
  "Ilemi Triangle": "KEN",
};

/** Lands left out of an outline though they're too big for the 500 km rule. */
const DRAWN_WITHOUT = {
  // Svalbard, an eighth the size of the mainland and 400 miles off.
  NOR: ([, lat]) => lat > 72,
};

/** A border too short for the map to have it. */
const TOO_SHORT = [
  // 150 m of the Zambezi at Kazungula, which the bridge there crosses.
  ["BWA", "ZMB"],
];

/**
 * Shown on the map with its name already there: nobody's asked to name it, and
 * naming it costs nothing.
 */
const GIVEN = ["ESH"];

/**
 * True, but only of land the outline leaves out or land that's claimed, so
 * it isn't asked for and costs nothing. The page shows the line.
 */
const ALSO = {
  FRA: {
    BRA: "Brazil only touches French Guiana, which isn't drawn here.",
    SUR: "Suriname only touches French Guiana, which isn't drawn here.",
    NLD: "They only meet on the island of Saint Martin, which isn't drawn here.",
  },
  NLD: {
    FRA: "They only meet on the island of Saint Martin, which isn't drawn here.",
  },
  BRA: { FRA: "That's French Guiana, which has its own spot here." },
  SUR: { FRA: "That's French Guiana, which has its own spot here." },
  ESP: { GBR: "That's Gibraltar, too small to ask for." },
  GBR: {
    ESP: "Only at Gibraltar, which isn't drawn here.",
    CYP: "Only at the bases on Cyprus, which aren't drawn here.",
  },
  DNK: { CAN: "Only on Hans Island, off Greenland, which isn't drawn here." },
  CAN: { DNK: "Only on Hans Island, off Greenland, since 2022." },
  SRB: { ALB: "Kosovo is between them on this map." },
  ALB: { SRB: "Kosovo is between them on this map." },
  IND: { AFG: "Only through land India claims in Kashmir." },
  AFG: { IND: "Only through land India claims in Kashmir." },
  MAR: { MRT: "Western Sahara is between them on this map." },
  MRT: { MAR: "Western Sahara is between them on this map." },
};

/** Where the lists differ from the shapes, and why that's fine. */
const EXPLAINED = {
  // The Factbook has counted Western Sahara as Morocco since 2020.
  factbook: {
    "MAR-MRT": "Western Sahara counted as Morocco",
    "DZA-ESH": "Western Sahara counted as Morocco",
    "ESH-MAR": "Western Sahara counted as Morocco",
    "ESH-MRT": "Western Sahara counted as Morocco",
    "CAN-DNK": "Hans Island, by way of Greenland",
    "ESP-GIB": "Gibraltar",
  },
  mledoze: { "ESP-GIB": "Gibraltar" },
};

/** The first two weeks, in order: outlines plenty of people will know. */
const OPENING = [
  "THA",
  "PER",
  "NOR",
  "ZAF",
  "NPL",
  "MEX",
  "EGY",
  "DEU",
  "VNM",
  "ARG",
  "KEN",
  "ESP",
  "MNG",
  "TUR",
];

const SMALLEST_KM2 = 2000;
const NEAR_KM = 500;

/* ------------------------------------------------------------------ files */

async function get(name, url) {
  const path = join(CACHE, name);
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(path, "utf8"));
}

/* --------------------------------------------------------------- geometry */

const RAD = Math.PI / 180;
const EARTH_KM = 6371;

function km(a, b) {
  const h =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) *
      Math.cos(b[1] * RAD) *
      Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Square km inside a ring, and its middle, on an equal-area projection. */
function areaOf(ring) {
  let twice = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const [x0, y0] = [ring[i][0] * RAD, Math.sin(ring[i][1] * RAD)];
    const [x1, y1] = [ring[i + 1][0] * RAD, Math.sin(ring[i + 1][1] * RAD)];
    const cross = x0 * y1 - x1 * y0;
    twice += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  return {
    km2: (Math.abs(twice) / 2) * EARTH_KM * EARTH_KM,
    lon: twice ? cx / (3 * twice) / RAD : ring[0][0],
    lat: twice ? Math.asin(cy / (3 * twice)) / RAD : ring[0][1],
  };
}

const polygonsOf = (geometry) =>
  (geometry.type === "MultiPolygon"
    ? geometry.coordinates
    : [geometry.coordinates]
  ).map((rings) => rings.map((ring) => ring.map(([x, y]) => [x, y])));

const boxOf = (points) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  return b;
};

/** The nearest two shorelines get, near enough for a 500 km rule. */
function gapKm(a, b) {
  const thin = (ring) => {
    const step = Math.max(1, Math.floor(ring.length / 160));
    return ring.filter((_, i) => i % step === 0);
  };
  let best = Infinity;
  const near = thin(b);
  for (const p of thin(a))
    for (const q of near) best = Math.min(best, km(p, q));
  return best;
}

/** A country's pieces as it's drawn: the mainland and what's near it. */
function drawnPieces(code, pieces) {
  const sorted = [...pieces].sort((a, b) => b.km2 - a.km2);
  const main = sorted[0];
  const skip = DRAWN_WITHOUT[code];
  // Across the date line, carry on past 180 rather than coming back round.
  for (const p of sorted) {
    const turn =
      p.lon - main.lon > 180 ? -360 : main.lon - p.lon > 180 ? 360 : 0;
    if (!turn) continue;
    p.lon += turn;
    p.rings = p.rings.map((ring) => ring.map(([x, y]) => [x + turn, y]));
  }
  const allowed = sorted.filter((p) => !skip?.([p.lon, p.lat]));
  const big = allowed.filter((p) => p.km2 >= main.km2 * 0.05);
  // The smaller the island, the nearer it has to be: a speck far out (Cocos
  // Island, 300 miles off Costa Rica) only makes the country itself smaller.
  const reach = (p) => {
    const share = p.km2 / main.km2;
    return share < 0.0002
      ? 0
      : share < 0.001
        ? 100
        : share < 0.005
          ? 200
          : NEAR_KM;
  };
  return allowed.filter(
    (p) =>
      big.includes(p) ||
      big.some((b) => gapKm(p.rings[0], b.rings[0]) < reach(p)),
  );
}

/* --------------------------------------------------------- simplification */

const keyOf = ([x, y]) => `${x.toFixed(7)},${y.toFixed(7)}`;

/**
 * Douglas-Peucker with a tolerance that depends on where a point is, so a
 * neighbour's far coast costs a few points and the shared border keeps all it
 * needs. `sx` squeezes longitude to the round's own latitude.
 */
function simplify(points, tolAt, sx) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = [points[a][0] * sx, points[a][1]];
    const [dx, dy] = [points[b][0] * sx - ax, points[b][1] - ay];
    const len2 = dx * dx + dy * dy;
    let worst = 1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [points[i][0] * sx - ax, points[i][1] - ay];
      const t = len2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
      const off = Math.hypot(px - t * dx, py - t * dy) / tolAt(points[i]);
      if (off > worst) {
        worst = off;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplifies every ring, with borders two countries share simplified once. */
function simplifyTogether(rings, tolAt, sx) {
  // Who runs through each point: where that changes, a border starts or ends.
  const who = new Map();
  rings.forEach(({ owner, points }) => {
    for (const p of points) {
      const k = keyOf(p);
      const set = who.get(k);
      if (!set) who.set(k, new Set([owner]));
      else set.add(owner);
    }
  });
  const name = (p) => [...who.get(keyOf(p))].sort().join("+");
  const done = new Map();
  const arc = (points) => {
    const [a, b] = [keyOf(points[0]), keyOf(points.at(-1))];
    const flip = a > b || (a === b && keyOf(points[1]) > keyOf(points.at(-2)));
    const way = flip ? [...points].reverse() : points;
    const id = `${keyOf(way[0])}|${keyOf(way[1])}|${keyOf(way.at(-1))}|${way.length}`;
    let out = done.get(id);
    if (!out) done.set(id, (out = simplify(way, tolAt, sx)));
    return flip ? [...out].reverse() : out;
  };
  return rings.map(({ points }) => {
    let open = points.slice(0, -1);
    const names = open.map(name);
    const nodes = [];
    open.forEach((_, i) => {
      const before = names[(i + names.length - 1) % names.length];
      const after = names[(i + 1) % names.length];
      if (names[i] !== before && names[i].length >= before.length)
        nodes.push(i);
      else if (names[i] !== after && names[i].length >= after.length)
        nodes.push(i);
    });
    if (nodes.length < 2) {
      // An island, or a country inside another: cut it at two far points.
      let first = 0;
      open.forEach((p, i) => {
        if (keyOf(p) < keyOf(open[first])) first = i;
      });
      open = [...open.slice(first), ...open.slice(0, first)];
      let far = 0;
      let best = -1;
      open.forEach((p, i) => {
        const d = Math.hypot((p[0] - open[0][0]) * sx, p[1] - open[0][1]);
        if (d > best) [best, far] = [d, i];
      });
      if (far === 0) return [];
      const a = arc(open.slice(0, far + 1));
      const b = arc([...open.slice(far), open[0]]);
      return [...a, ...b.slice(1, -1)];
    }
    const out = [];
    nodes.forEach((from, i) => {
      const to = nodes[(i + 1) % nodes.length];
      const run =
        to > from
          ? open.slice(from, to + 1)
          : [...open.slice(from), ...open.slice(0, to + 1)];
      out.push(...arc(run).slice(0, -1));
    });
    return out;
  });
}

/* ------------------------------------------------------------- packing */

/** Google's polyline numbers, which downstream-core's unpackInts reads. */
function pack(ints) {
  let out = "";
  for (const n of ints) {
    let v = n < 0 ? ~(n << 1) : n << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>>= 5;
    }
    out += String.fromCharCode(v + 63);
  }
  return out;
}

function packRing(points, scale) {
  const ints = [];
  let [x, y] = [0, 0];
  let last = "";
  let count = 0;
  for (const p of points) {
    const [nx, ny] = [Math.round(p[0] * scale), Math.round(p[1] * scale)];
    if (`${nx},${ny}` === last) continue;
    last = `${nx},${ny}`;
    ints.push(nx - x, ny - y);
    [x, y] = [nx, ny];
    count++;
  }
  return count >= 3 ? pack(ints) : null;
}

/* ------------------------------------------------------------ the sources */

function readShapes(countries, disputed) {
  const shapes = new Map();
  const add = (code, geometry) => {
    const list = shapes.get(code) ?? [];
    for (const rings of polygonsOf(geometry))
      list.push({ rings, ...areaOf(rings[0]) });
    shapes.set(code, list);
  };
  for (const f of countries.features) {
    const p = f.properties;
    const iso = p.ISO_A3_EH === "-99" ? p.ADM0_A3 : p.ISO_A3_EH;
    const code = CODES[p.ADM0_A3] ?? CODES[iso] ?? iso;
    add(PART_OF[code] ?? code, f.geometry);
  }
  for (const [name, code] of Object.entries(HOLES)) {
    const f = disputed.features.find((g) => g.properties.BRK_NAME === name);
    if (!f) throw new Error(`No ${name} in the disputed areas`);
    add(code, f.geometry);
  }
  // French Guiana is part of France there, and has its own neighbours here.
  const guiana = (p) => p.lon < -50 && p.lon > -56 && p.lat < 7 && p.lat > 1;
  const france = shapes.get("FRA");
  shapes.set("GUF", france.filter(guiana));
  shapes.set(
    "FRA",
    france.filter((p) => !guiana(p)),
  );
  return shapes;
}

/** Every pair that shares an edge, with a point in the middle of what they share. */
function sharedEdges(shapes) {
  const edges = new Map();
  for (const [code, pieces] of shapes)
    for (const { rings } of pieces)
      for (const ring of rings)
        for (let i = 0; i + 1 < ring.length; i++) {
          const [a, b] = [keyOf(ring[i]), keyOf(ring[i + 1])];
          if (a === b) continue;
          const k = a < b ? `${a}|${b}` : `${b}|${a}`;
          const at = edges.get(k);
          if (at) at.codes.add(code);
          else
            edges.set(k, {
              codes: new Set([code]),
              p: ring[i],
              q: ring[i + 1],
            });
        }
  const pairs = new Map();
  for (const { codes, p, q } of edges.values()) {
    if (codes.size < 2) continue;
    const list = [...codes].sort();
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const id = `${list[i]}-${list[j]}`;
        const at = pairs.get(id) ?? { km: 0, x: 0, y: 0 };
        const d = km(p, q);
        at.km += d;
        at.x += d * (p[0] + q[0]) * 0.5;
        at.y += d * (p[1] + q[1]) * 0.5;
        pairs.set(id, at);
      }
  }
  return pairs;
}

const FACTBOOK_NAMES = {
  Burma: "MMR",
  DRC: "COD",
  "C&ocirc;te d'Ivoire": "CIV",
  Dominican: "DOM",
  Macedonia: "MKD",
  "Central African Republic": "CAF",
  US: "USA",
  UK: "GBR",
  UAE: "ARE",
  "Gaza Strip": "PSE",
  "West Bank": "PSE",
  "Cote d'Ivoire": "CIV",
  "Democratic Republic of the Congo": "COD",
  "Republic of the Congo": "COG",
  "Holy See (Vatican City)": "VAT",
  "Holy See": "VAT",
  Turkey: "TUR",
  "Turkey (Turkiye)": "TUR",
  "The Gambia": "GMB",
  "Timor-Leste": "TLS",
  "Czech Republic": "CZE",
  Macau: "MAC",
  "Hong Kong": "HKG",
  Gibraltar: "GIB",
  Czechia: "CZE",
  "North Macedonia": "MKD",
  Kosovo: "UNK",
  "French Guiana": "GUF",
  "Western Sahara": "ESH",
};

/** The Factbook's borders: "CMR-TCD" to km, both ways round added up. */
async function readFactbook(nameToCode) {
  const dir = join(CACHE, "factbook");
  if (!existsSync(dir))
    throw new Error(
      `Clone it first: git clone --depth 1 https://github.com/factbook/factbook.json ${dir} (${FACTBOOK})`,
    );
  const borders = new Map();
  const unknown = new Set();
  const codeOf = (raw) => {
    const name = raw
      .replace(/\([^)]*\)/g, (m) => (/(Vatican|Turkiye)/.test(m) ? m : ""))
      .replace(/^(and|the) /i, "")
      .trim();
    const code = FACTBOOK_NAMES[name] ?? nameToCode.get(name);
    if (!code) unknown.add(name);
    return code;
  };
  for (const region of readdirSync(dir, { withFileTypes: true })) {
    if (
      !region.isDirectory() ||
      /^(meta|world|oceans|\.git)$/.test(region.name)
    )
      continue;
    for (const file of readdirSync(join(dir, region.name))) {
      if (!file.endsWith(".json")) continue;
      const d = JSON.parse(readFileSync(join(dir, region.name, file), "utf8"));
      const land = d.Geography?.["Land boundaries"];
      const key = Object.keys(land ?? {}).find((k) =>
        k.startsWith("border countr"),
      );
      if (!key) continue;
      const names = d.Government?.["Country name"] ?? {};
      const short = names["conventional short form"]?.text ?? "none";
      const own =
        short === "none"
          ? (names["conventional long form"]?.text ?? "")
          : short;
      const area = { gz: "PSE", we: "PSE", hk: "HKG", mc: "MAC", kv: "UNK" };
      const code = area[file.slice(0, 2)] ?? codeOf(own);
      if (!code) continue;
      const text = land[key].text.replace(/<[^>]+>/g, " ");
      const sums = new Map();
      for (const m of text.matchAll(
        /([A-Z][A-Za-z'. -]*(?:\([^)]*\))?)\s+([\d,.]+)\s*km/g,
      )) {
        const other = codeOf(m[1].replace(/^\s*and\s+/, ""));
        if (!other || other === code) continue;
        const v = Number(m[2].replace(/,/g, ""));
        sums.set(other, (sums.get(other) ?? 0) + v);
      }
      for (const [other, v] of sums) {
        const id = [code, other].sort().join("-");
        const at = borders.get(id) ?? [];
        at.push(v);
        borders.set(id, at);
      }
    }
  }
  if (unknown.size) console.log("Factbook names not matched:", [...unknown]);
  return borders;
}

/* --------------------------------------------------------- the daily order */

/** mulberry32: the same order every time it's built. */
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The opening fortnight, then a shuffle where no two days running are on the
 * same continent, nothing follows a country it touches within three days, and
 * the hard ones (small populations) are spread out.
 */
function dailyOrder(rounds, meta) {
  const by = new Map(rounds.map((r) => [r.c, r]));
  const order = OPENING.map((c) => {
    if (!by.has(c)) throw new Error(`${c} can't open the set`);
    return c;
  });
  const rand = seeded(20261229);
  const rest = rounds
    .filter((r) => r.n.length >= 2 && !OPENING.includes(r.c))
    .map((r) => r.c)
    .map((c) => ({ c, k: rand() }))
    .sort((a, b) => a.k - b.k)
    .map(({ c }) => c);
  const hard = (c) => meta.get(c).pop < 9e6;
  const share = rest.filter(hard).length / rest.length;
  let hardSoFar = 0;
  let placed = 0;
  while (rest.length) {
    const cost = (c, i) => {
      const last = order.at(-1);
      let v = i * 0.01;
      if (meta.get(c).continent === meta.get(last).continent) v += 10;
      if (order.slice(-3).some((o) => by.get(o).n.some((x) => x.c === c)))
        v += 20;
      const want = share * (placed + 1);
      if (hard(c) ? hardSoFar + 1 > want + 0.8 : hardSoFar < want - 0.8) v += 3;
      return v;
    };
    // The continent with the most left goes first, or it's all that's left.
    const left = new Map();
    for (const c of rest) {
      const k = meta.get(c).continent;
      left.set(k, (left.get(k) ?? 0) + 1);
    }
    let best = 0;
    let low = Infinity;
    rest.forEach((c, i) => {
      const v =
        cost(c, i) - (2.5 * left.get(meta.get(c).continent)) / rest.length;
      if (v < low) [low, best] = [v, i];
    });
    const [c] = rest.splice(best, 1);
    if (hard(c)) hardSoFar++;
    placed++;
    order.push(c);
  }
  return order;
}

/* ------------------------------------------------------------------- main */

const [countries, disputed, list] = await Promise.all(
  Object.entries(SOURCES).map(([name, url]) => get(name, url)),
);
const shapes = readShapes(countries, disputed);

const meta = new Map();
const nameToCode = new Map();
for (const c of list) {
  nameToCode.set(c.name.common, c.cca3);
  meta.set(c.cca3, {
    name: NAMES[c.cca3] ?? c.name.common,
    continent: c.region === "Americas" ? c.subregion : c.region,
    member: c.unMember,
    borders: c.borders,
  });
}
for (const f of countries.features) {
  const p = f.properties;
  const iso = p.ISO_A3_EH === "-99" ? p.ADM0_A3 : p.ISO_A3_EH;
  const m = meta.get(CODES[p.ADM0_A3] ?? CODES[iso] ?? iso);
  if (m) m.pop = Number(p.POP_EST);
}
const isCountry = (c) =>
  meta.get(c)?.member || c === "VAT" || c === "PSE" || c === "UNK";

const pairs = sharedEdges(shapes);
for (const pair of TOO_SHORT) {
  const id = [...pair].sort().join("-");
  if (pairs.has(id)) throw new Error(`${id} is on the map after all`);
  const [a, b] = pair.map((c) => shapes.get(c));
  // Where the two come nearest each other.
  let best = Infinity;
  let at = null;
  for (const p of a[0].rings[0])
    for (const q of b[0].rings[0]) {
      const d = km(p, q);
      if (d < best) [best, at] = [d, p];
    }
  pairs.set(id, { km: 0.15, x: at[0] * 0.15, y: at[1] * 0.15 });
}

const names = [...meta.keys()]
  .filter((c) => isCountry(c) || EXTRA_NAMES.includes(c))
  .sort((a, b) => (meta.get(a).name < meta.get(b).name ? -1 : 1));
const known = new Set(names);
const drawn = new Map(
  names.map((c) => {
    const pieces = shapes.get(c);
    if (!pieces) throw new Error(`No shape for ${c}`);
    return [c, drawnPieces(c, pieces)];
  }),
);
const middle = (c) => {
  const main = drawn.get(c);
  const sum = main.reduce(
    (s, p) => ({
      a: s.a + p.km2,
      x: s.x + p.km2 * p.lon,
      y: s.y + p.km2 * p.lat,
    }),
    { a: 0, x: 0, y: 0 },
  );
  let lon = sum.x / sum.a;
  if (lon > 180) lon -= 360;
  return { lon, lat: sum.y / sum.a, km2: sum.a };
};

/* The three lists of who touches whom. */
const neighbours = new Map(names.map((c) => [c, new Set()]));
for (const id of pairs.keys()) {
  const [a, b] = id.split("-");
  if (!known.has(a) || !known.has(b)) continue;
  neighbours.get(a).add(b);
  neighbours.get(b).add(a);
}
const factbook = await readFactbook(nameToCode);
const problems = [];
const ours = new Set(
  [...pairs.keys()].filter((id) => id.split("-").every((c) => known.has(c))),
);
const compare = (label, theirs) => {
  const inScope = [...theirs].filter((id) => {
    const [a, b] = id.split("-");
    return (
      a !== b && (known.has(a) || a === "GIB") && (known.has(b) || b === "GIB")
    );
  });
  for (const id of inScope)
    if (!ours.has(id) && !EXPLAINED[label][id])
      problems.push(`${label} has ${id} and the map doesn't`);
  for (const id of ours)
    if (!theirs.has(id) && !EXPLAINED[label][id])
      problems.push(`the map has ${id} and ${label} doesn't`);
};
compare("factbook", new Set(factbook.keys()));
compare(
  "mledoze",
  new Set(
    list.flatMap((c) => c.borders.map((b) => [c.cca3, b].sort().join("-"))),
  ),
);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}

const opaque = (c) =>
  createHash("sha1").update(`good neighbors ${c}`).digest("hex").slice(0, 8);

rmSync(SHAPES, { recursive: true, force: true });
mkdirSync(SHAPES, { recursive: true });

const rounds = [];
let bytes = 0;
for (const c of names) {
  if (!isCountry(c)) continue;
  const all = [...neighbours.get(c)];
  const asked = all.filter((n) => !GIVEN.includes(n));
  const { km2, lon, lat } = middle(c);
  if (!asked.length || km2 < SMALLEST_KM2) continue;

  const pieces = drawn.get(c);
  const box = boxOf(pieces.flatMap((p) => p.rings[0]));
  // Equal scales both ways at the country's own latitude.
  const lat0 = (box[1] + box[3]) / 2;
  const sx = Math.cos(lat0 * RAD);
  const extent = Math.max((box[2] - box[0]) * sx, box[3] - box[1]);
  const base = extent / 560;
  const tolAt = ([x, y]) => {
    const dx = Math.max(box[0] - x, 0, x - box[2]) * sx;
    const dy = Math.max(box[1] - y, 0, y - box[3]);
    return base * (1 + Math.min(60, (Math.hypot(dx, dy) / extent) * 26));
  };

  // A neighbour the other side of the date line from here comes with it.
  const turnOf = (n) => {
    const d = middle(n).lon - (lon < box[0] ? lon + 360 : lon);
    return d > 180 ? -360 : d < -180 ? 360 : 0;
  };
  const owners = [c, ...all];
  const rings = owners.flatMap((o) => {
    const turn = o === c ? 0 : turnOf(o);
    return drawn.get(o).flatMap((p) =>
      p.rings.map((points) => ({
        owner: o,
        points: turn ? points.map(([x, y]) => [x + turn, y]) : points,
      })),
    );
  });
  const simple = simplifyTogether(rings, tolAt, sx);
  const scale = Math.min(1e5, Math.max(100, Math.ceil(3 / base)));
  const packed = new Map(owners.map((o) => [o, []]));
  rings.forEach(({ owner }, i) => {
    const points = simple[i];
    if (points.length < 3) return;
    // Specks nobody could see at this size, unless it's all there is.
    const b = boxOf(points);
    const size = Math.max((b[2] - b[0]) * sx, b[3] - b[1]);
    if (size < 2.4 * tolAt([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])) {
      if (packed.get(owner).length || drawn.get(owner).length > 1) return;
    }
    const s = packRing(points, scale);
    if (s) packed.get(owner).push(s);
  });

  // Too small to have a shape at this size (Vatican City in Italy): a speck
  // where it is, which the page marks.
  for (const o of all) {
    if (packed.get(o).length) continue;
    const { lon: x, lat: y } = middle(o);
    const d = 1 / scale;
    const speck = [
      [x, y + d],
      [x + d, y - d],
      [x - d, y - d],
    ];
    packed.get(o).push(packRing(speck, scale));
  }

  // Numbered clockwise from the north, by where each border runs.
  const bearing = (n) => {
    const at = pairs.get([c, n].sort().join("-"));
    let x = at.x / at.km;
    if (x < box[0] - 180) x += 360;
    const cx = lon < box[0] - 1 ? lon + 360 : lon;
    const a = Math.atan2((x - cx) * sx, at.y / at.km - lat);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  asked.sort((a, b) => bearing(a) - bearing(b));
  const given = all.filter((n) => GIVEN.includes(n));

  const id = opaque(c);
  const shape = {
    scale,
    lat: Number(lat0.toFixed(2)),
    box: box.map((v) => Number(v.toFixed(3))),
    own: packed.get(c),
    near: Object.fromEntries(
      [...asked, ...given].map((n) => [n, packed.get(n)]),
    ),
  };
  const text = JSON.stringify(shape);
  bytes += text.length;
  writeFileSync(join(SHAPES, `${id}.json`), text);

  const kmOf = (n) => {
    const v = factbook.get([c, n].sort().join("-"));
    // Each country's own page gives its figure; they rarely differ by much.
    return v ? Math.max(...v) : null;
  };
  rounds.push({
    id,
    c,
    n: asked.map((n) => ({ c: n, km: kmOf(n) })),
    ...(given.length && { given }),
    ...(ALSO[c] && { also: ALSO[c] }),
  });
}

for (const [c, also] of Object.entries(ALSO))
  for (const n of Object.keys(also)) {
    const r = rounds.find((x) => x.c === c);
    if (r?.n.some((x) => x.c === n))
      throw new Error(`${c} is asked for ${n} and forgiven it`);
  }

const order = dailyOrder(rounds, meta);
const index = new Map(rounds.map((r, i) => [r.c, i]));
const data = {
  names: names.map((c) => {
    const m = middle(c);
    return {
      c,
      n: meta.get(c).name,
      ...(SHORT[c] && { s: SHORT[c] }),
      ...(ALIASES[c] && { a: ALIASES[c] }),
      at: [Number(m.lon.toFixed(2)), Number(m.lat.toFixed(2))],
    };
  }),
  rounds,
  daily: order.map((c) => index.get(c)),
};
writeFileSync(OUT, `${JSON.stringify(data)}\n`);

const missing = rounds.flatMap((r) =>
  r.n.filter((n) => n.km == null).map((n) => `${r.c}-${n.c}`),
);
console.log(
  `${names.length} names, ${rounds.length} countries to guess, ${order.length} days before one comes back`,
);
console.log(
  `${ours.size} borders, the same in the Factbook and mledoze/countries`,
);
console.log(`No length for: ${missing.join(", ") || "none"}`);
console.log(
  `Shapes: ${(bytes / 1024).toFixed(0)} KB in ${rounds.length} files, ${(bytes / rounds.length / 1024).toFixed(1)} KB each`,
);
console.log(order.slice(0, 45).join(" "));
