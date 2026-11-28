#!/usr/bin/env node
/**
 * Builds the rounds for How high, the daily puzzle at /hobbies/how-high/:
 * six animals recorded round one spot in one month, and you guess how high
 * the spot is.
 *
 *   npm run build:how-high                       the rounds -> src/lib/hobbies/how-high.json
 *   npm run build:how-high -- --probe [--only=a,b]  the candidates round each spot
 *   npm run build:how-high -- --find "Furnace Creek"  Wikidata ids for a place or peak
 *
 * What it fetches, and from where:
 *
 *  - iNaturalist API v1 and v2 (https://api.inaturalist.org/): the animals
 *    recorded within 2 km of each spot in its busiest month (research grade,
 *    at least two records each), and for every candidate a random sample of
 *    its research-grade records worldwide with open coordinates accurate to
 *    1 km. About one request a second, with a descriptive User-Agent, retried
 *    with a widening pause, and cached in .cache/how-high/api for a week.
 *  - AWS Terrain Tiles (terrarium PNGs, https://registry.opendata.aws/terrain-tiles/,
 *    built by Mapzen's joerd from SRTM, USGS 3DEP, GMTED2010, ETOPO1 and
 *    national models). Height = R*256 + G + B/256 - 32768 metres. Their
 *    attribution page (github.com/tilezen/joerd/blob/master/docs/attribution.md)
 *    asks for the credit list in ATTRIBUTION below, which the page shows in
 *    its closed footnote. Cached in .cache/how-high/tiles.
 *  - Wikidata (CC0): each spot's published height and each high point's
 *    name, height and position (P2044 elevation above sea level, P625
 *    coordinates). The build refuses a spot whose height from the tiles is
 *    more than 50 m from the published figure, and records both.
 *  - Photos from the iNaturalist open-data bucket under CC0, CC BY or
 *    CC BY-SA only, never NC or ND. Photos turned down by eye are listed with
 *    why in src/lib/hobbies/how-high-photos.json and never used.
 *
 * A species' band is the middle half (25th to 75th percentile) of the
 * heights of its records, after thinning them to one record per 0.1 degree
 * cell, so a hotspot where most of its records come from (Monteverde, say)
 * counts once and can't make a widespread animal's band look narrow.
 *
 * The six for a spot are chosen from the animals recorded there that month:
 * bands near the spot's height first, at most four birds, then played from
 * the widest band to the narrowest. `picks` on a spot overrides the choice.
 *
 * The land drawn on the answer is a straight line through the spot towards
 * its named high point, out past the high point, heights from the same tiles.
 *
 * Rounds play in the order of SPOTS, one a day from the puzzle's launch
 * (`epoch` in the JSON). Add new spots to the end only, so nobody's today
 * changes (src/lib/hobbies/puzzle-daily.ts).
 */
import sharp from "sharp";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "src/lib/hobbies/how-high.json");
const CACHE = join(root, ".cache/how-high");
mkdirSync(join(CACHE, "api"), { recursive: true });
mkdirSync(join(CACHE, "tiles"), { recursive: true });
const UA =
  "trumanbrown.com how-high builder (+https://trumanbrown.com; about 1 request/s)";
const WEEK = 7 * 86_400_000;
const EPOCH = "2026-11-28";

const { speciesName } = await import(join(root, "src/lib/species-name.js"));

/** Turned-down photos, by photo id, each with why. */
const SKIPPED = JSON.parse(
  readFileSync(join(root, "src/lib/hobbies/how-high-photos.json"), "utf8"),
).skip;
/** Narrow nature's turned-down photos too: writing on the photo, mostly. */
const DAYLIST_SKIPPED = JSON.parse(
  readFileSync(join(root, "src/lib/hobbies/day-list-photos.json"), "utf8"),
).skip;

const ANIMALS =
  "Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca";
const RADIUS_KM = 2;
/** Fewest 0.1 degree cells a species needs for its band to mean something. */
const MIN_CELLS = 40;
/**
 * Never a clue: people and animals kept by people (the honey bee included),
 * and animals whose openly licensed photos all failed a look by eye (a hand,
 * eggs or larvae, a close-up of the head, an animal lost in its background):
 * 82043 white-spotted sawyer, 226266 Melissa arctic, 145276 Wilson's warbler
 * and 83958 California oak moth (2026-11-28).
 */
const SKIP_TAXA = new Set([
  43584, 47144, 118552, 42413, 74113, 3017, 1474, 6930, 47219, 82043, 226266,
  145276, 83958,
]);
const SKIP_NAME = /domestic|feral|human/i;
const LICENCE = { cc0: "CC0", "cc-by": "CC BY", "cc-by-sa": "CC BY-SA" };

export const ATTRIBUTION = [
  "ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736",
  "Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017",
  "Austria terrain data © offene Daten Österreichs, Digitales Geländemodell (DGM) Österreich",
  "Canada terrain data contains information licensed under the Open Government Licence, Canada",
  "Europe terrain data produced using Copernicus data and information funded by the European Union, EU-DEM layers",
  "Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration",
  "Mexico terrain data source: INEGI, Continental relief, 2016",
  "New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)",
  "Norway terrain data © Kartverket",
  "United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved",
  "United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey",
];

/**
 * The spots, in the order they play. `place` is the Wikidata item whose
 * published height the spot is checked against, `peak` the named high point
 * the answer's land runs through. `sea` treats ground under 0 as the sea.
 * `picks` are taxon ids in play order, when the automatic choice needs help.
 */
const SPOTS = [
  {
    id: "paradise",
    name: "Paradise",
    region: "Mount Rainier, Washington",
    country: "United States",
    lat: 46.786,
    lon: -121.7353,
    place: "Q7134195",
    peak: "Q194057",
  },
  {
    id: "furnace-creek",
    name: "Furnace Creek",
    region: "Death Valley, California",
    country: "United States",
    lat: 36.4614,
    lon: -116.8669,
    place: "Q967966",
    peak: "Q916811",
  },
  {
    id: "namche",
    name: "Namche Bazaar",
    region: "Khumbu, Nepal",
    country: "Nepal",
    lat: 27.8044,
    lon: 86.71,
    place: "Q376123",
    peak: "Q1410514",
  },
  {
    id: "boulders",
    name: "Boulders Beach",
    region: "Simon's Town, Cape Town",
    country: "South Africa",
    lat: -34.197,
    lon: 18.451,
    sea: true,
    place: "Q895056",
    peak: "Q3431166",
  },
  {
    id: "machu-picchu",
    name: "Machu Picchu",
    region: "Cusco, Peru",
    country: "Peru",
    lat: -13.1633,
    lon: -72.5456,
    place: "Q676203",
    // Huayna Picchu is nearer, but the tiles miss its needle by 280 m.
    peak: "Q45776914",
  },
  {
    id: "summit-lake",
    name: "Summit Lake",
    region: "Mount Blue Sky, Colorado",
    country: "United States",
    lat: 39.5986,
    lon: -105.6442,
    place: "Q1495864",
    // Wikidata has 3,963 m; the article it links gives 12,836 ft (3,912 m).
    published: {
      m: 3912,
      raw: 12836,
      unit: "ft",
      name: "Summit Lake",
      source: "https://en.wikipedia.org/wiki/Summit_Lake_Park",
    },
    peak: "Q1950460",
  },
  {
    id: "skukuza",
    name: "Skukuza",
    region: "Kruger National Park",
    country: "South Africa",
    lat: -24.9608,
    lon: 31.5886,
    place: "Q15278121",
    peak: "Q31691043",
  },
  {
    id: "gornergrat",
    name: "Gornergrat",
    region: "Zermatt, Switzerland",
    country: "Switzerland",
    lat: 45.9833,
    lon: 7.7822,
    place: "Q15221896",
    // The tiles round the Matterhorn's summit off by 200 m; Breithorn's
    // broad top they get within 120.
    peak: "Q16540",
  },
  {
    id: "yosemite",
    name: "Yosemite Village",
    region: "Yosemite Valley, California",
    country: "United States",
    lat: 37.7453,
    lon: -119.5983,
    place: "Q8055944",
    peak: "Q925252",
  },
  {
    id: "pikes-peak",
    name: "Pikes Peak",
    region: "Colorado Springs, Colorado",
    country: "United States",
    lat: 38.8406,
    lon: -105.0442,
    place: "Q665321",
    peak: "Q8536170",
  },
  {
    id: "monteverde",
    name: "Monteverde",
    region: "Cordillera de Tilarán, Costa Rica",
    country: "Costa Rica",
    // Moved 900 m west of the district's point, where the tiles agree with
    // its published 1,330 m: the slope climbs 100 m in that distance.
    lat: 10.3091,
    lon: -84.8176,
    place: "Q3046917",
    peak: "Q641588",
  },
  {
    id: "tuolumne",
    name: "Tuolumne Meadows",
    region: "Yosemite, California",
    country: "United States",
    lat: 37.8773,
    lon: -119.3329,
    place: "Q96351691",
    peak: "Q1862168",
  },
  {
    id: "puno",
    name: "Puno",
    region: "Lake Titicaca, Peru",
    country: "Peru",
    lat: -15.8433,
    lon: -70.0236,
    place: "Q232842",
    peak: "Q19421493",
  },
  {
    id: "lake-louise",
    name: "Lake Louise",
    region: "Banff, Alberta",
    country: "Canada",
    lat: 51.4117,
    lon: -116.2281,
    place: "Q1367398",
    peak: "Q6924433",
  },
  {
    id: "monterey",
    name: "Monterey",
    region: "Monterey Bay, California",
    country: "United States",
    lat: 36.6002,
    lon: -121.8947,
    sea: true,
    place: "Q487315",
    peak: "Q7920222",
  },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const qs = (o) =>
  Object.entries(o)
    .filter(([, v]) => v != null)
    .map(([k, v]) => k + "=" + encodeURIComponent(v))
    .join("&");
const V1 = "https://api.inaturalist.org/v1/";
const V2 = "https://api.inaturalist.org/v2/";

let last = 0;
/** A JSON GET, cached for a week, about one a second, retried with a widening pause. */
async function api(url, { gap = 1100 } = {}) {
  const key = createHash("sha1").update(url).digest("hex");
  const file = join(CACHE, "api", key + ".json");
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < WEEK)
    return JSON.parse(readFileSync(file, "utf8"));
  for (let attempt = 0; attempt < 7; attempt++) {
    const wait = last + gap - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let res;
    try {
      res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
    } catch {
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const j = await res.json();
      writeFileSync(file, JSON.stringify(j));
      return j;
    }
    if (res.status === 429 || res.status >= 500) {
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error("gave up on " + url);
}

/* ------------------------------------------------------- terrain tiles */

async function tileFile(z, x, y) {
  const file = join(CACHE, "tiles", `${z}-${x}-${y}.png`);
  if (existsSync(file)) return file;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(
        `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
        { headers: { "User-Agent": UA } },
      );
      if (!res.ok) throw new Error("tile " + res.status);
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      return file;
    } catch {
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw new Error(`tile ${z}/${x}/${y}`);
}

async function decodeTile(z, x, y) {
  const file = await tileFile(z, x, y);
  const { data } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const e = new Float32Array(65536);
  for (let i = 0; i < 65536; i++)
    e[i] = data[i * 3] * 256 + data[i * 3 + 1] + data[i * 3 + 2] / 256 - 32768;
  return e;
}

function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n,
  };
}

/** Heights for many points at zoom z, bilinear inside each tile. */
async function heights(points, z) {
  const groups = new Map();
  points.forEach((p, i) => {
    const t = tileXY(p.lat, p.lon, z);
    const k = `${Math.floor(t.x)}/${Math.floor(t.y)}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push([i, t]);
  });
  const out = new Array(points.length).fill(null);
  const keys = [...groups.keys()];
  let next = 0;
  async function worker() {
    while (next < keys.length) {
      const k = keys[next++];
      const [x, y] = k.split("/").map(Number);
      const e = await decodeTile(z, x, y);
      for (const [i, t] of groups.get(k)) {
        const fx = Math.min(254.999, Math.max(0, (t.x - x) * 256 - 0.5));
        const fy = Math.min(254.999, Math.max(0, (t.y - y) * 256 - 0.5));
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const ax = fx - x0;
        const ay = fy - y0;
        const v = (xx, yy) => e[yy * 256 + xx];
        out[i] =
          v(x0, y0) * (1 - ax) * (1 - ay) +
          v(x0 + 1, y0) * ax * (1 - ay) +
          v(x0, y0 + 1) * (1 - ax) * ay +
          v(x0 + 1, y0 + 1) * ax * ay;
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  return out;
}

/**
 * Land below sea level, where a height under 0 is real ground. Anywhere else
 * a height under 0 is the sea beside a shore record, so it counts as 0.
 */
const BASINS = [
  [35.5, 37.2, -117.6, -116.2], // Death Valley
  [32.8, 33.8, -116.4, -115.3], // Salton Sea
  [30.9, 33.0, 35.2, 35.8], // Dead Sea and the Jordan
  [36.0, 47.5, 46.0, 55.5], // Caspian
  [42.4, 43.3, 88.3, 90.2], // Turpan
  [28.5, 31.0, 25.0, 30.0], // Qattara
  [11.0, 15.5, 39.5, 43.0], // Danakil and Assal
];
const inBasin = (p) =>
  BASINS.some(
    ([s, n, w, e]) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e,
  );
const landHeight = (p, h) => (h < 0 && !inBasin(p) ? 0 : h);

function pct(sorted, q) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/** The point `km` from (lat, lon) along `bearing` degrees, on a sphere. */
function dest(lat, lon, bearing, km) {
  const R = 6371;
  const d = km / R;
  const b = (bearing * Math.PI) / 180;
  const p1 = (lat * Math.PI) / 180;
  const l1 = (lon * Math.PI) / 180;
  const p2 = Math.asin(
    Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b),
  );
  const l2 =
    l1 +
    Math.atan2(
      Math.sin(b) * Math.sin(d) * Math.cos(p1),
      Math.cos(d) - Math.sin(p1) * Math.sin(p2),
    );
  return {
    lat: (p2 * 180) / Math.PI,
    lon: (((l2 * 180) / Math.PI + 540) % 360) - 180,
  };
}
function kmBetween(a, b) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(b.lat * r) *
      Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function bearingTo(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
  const x =
    Math.cos(a.lat * r) * Math.sin(b.lat * r) -
    Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/* ------------------------------------------------------------ Wikidata */

const WD = "https://www.wikidata.org/";
const FOOT = "http://www.wikidata.org/entity/Q3710";
const METRE = "http://www.wikidata.org/entity/Q11573";

function best(claims) {
  if (!claims?.length) return null;
  return (
    claims.find((c) => c.rank === "preferred") ??
    claims.find((c) => c.rank === "normal") ??
    null
  );
}

/** An item's English name, published height (m), position and Wikipedia page. */
async function wikidata(qid) {
  const j = await api(`${WD}wiki/Special:EntityData/${qid}.json`, { gap: 400 });
  const e = j.entities[qid] ?? Object.values(j.entities)[0];
  const el = best(e.claims.P2044)?.mainsnak.datavalue?.value;
  const co = best(e.claims.P625)?.mainsnak.datavalue?.value;
  let m = null;
  if (el) {
    const v = Number(el.amount);
    m = el.unit === FOOT ? v * 0.3048 : el.unit === METRE ? v : null;
  }
  const wiki = e.sitelinks?.enwiki?.title;
  return {
    qid,
    name: e.labels?.en?.value ?? qid,
    m: m == null ? null : Math.round(m),
    unit: el?.unit === FOOT ? "ft" : "m",
    raw: el ? Number(el.amount) : null,
    lat: co?.latitude ?? null,
    lon: co?.longitude ?? null,
    source: `${WD}wiki/${qid}`,
    wiki: wiki
      ? `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.replace(/ /g, "_"))}`
      : null,
  };
}

async function find(text) {
  const j = await api(
    `${WD}w/api.php?${qs({ action: "wbsearchentities", search: text, language: "en", limit: 8, format: "json" })}`,
    { gap: 400 },
  );
  for (const r of j.search) {
    const w = await wikidata(r.id);
    console.log(
      `${r.id.padEnd(11)} ${(r.label ?? "").padEnd(32)} ${String(w.m ?? "-").padStart(6)} m  ${w.lat?.toFixed(4) ?? "-"},${w.lon?.toFixed(4) ?? "-"}  ${r.description ?? ""}`,
    );
  }
}

/** Named summits with a published height within `km` of a point, highest first. */
async function peaksNear(lat, lon, km) {
  const q = `SELECT ?item ?itemLabel ?elev ?dist ?article WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${km}" . bd:serviceParam wikibase:distance ?dist . }
  ?item wdt:P31/wdt:P279* wd:Q8502 .
  ?item p:P2044/psn:P2044/wikibase:quantityAmount ?elev .
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} ORDER BY DESC(?elev) LIMIT 25`;
  const j = await api(
    `https://query.wikidata.org/sparql?${qs({ query: q, format: "json" })}`,
    { gap: 1000 },
  );
  for (const b of j.results.bindings) {
    console.log(
      `${b.item.value.split("/").pop().padEnd(11)} ${b.itemLabel.value.slice(0, 34).padEnd(34)} ${String(Math.round(Number(b.elev.value))).padStart(6)} m  ${Number(b.dist.value).toFixed(1).padStart(5)} km  ${b.article ? "wiki" : ""}`,
    );
  }
}

/* --------------------------------------------------------- iNaturalist */

async function busiestMonth(spot) {
  const j = await api(
    V1 +
      "observations/histogram?" +
      qs({
        lat: spot.lat,
        lng: spot.lon,
        radius: RADIUS_KM,
        quality_grade: "research",
        iconic_taxa: ANIMALS,
        date_field: "observed",
        interval: "month_of_year",
      }),
  );
  const m = j.results.month_of_year;
  return Object.entries(m).sort((a, b) => b[1] - a[1])[0][0] | 0;
}

async function speciesHere(spot, month) {
  const j = await api(
    V1 +
      "observations/species_counts?" +
      qs({
        lat: spot.lat,
        lng: spot.lon,
        radius: RADIUS_KM,
        month,
        quality_grade: "research",
        iconic_taxa: ANIMALS,
        per_page: 80,
      }),
  );
  return j.results
    .filter((r) => r.count >= 2 && r.taxon.rank === "species")
    .filter(
      (r) =>
        !SKIP_TAXA.has(r.taxon.id) &&
        !SKIP_NAME.test(r.taxon.preferred_common_name || ""),
    )
    .map((r) => ({
      id: r.taxon.id,
      count: r.count,
      sci: r.taxon.name,
      common: r.taxon.preferred_common_name || r.taxon.name,
      group: r.taxon.iconic_taxon_name,
    }));
}

/**
 * A species' records worldwide with open coordinates accurate to 1 km: two
 * random pages of 200, thinned to one record per 0.1 degree cell (the
 * lowest record id in each), so a hotspot counts once.
 */
async function cells(taxonId) {
  const seen = new Map();
  for (const page of [1, 2]) {
    const j = await api(
      V2 +
        "observations?" +
        qs({
          taxon_id: taxonId,
          quality_grade: "research",
          geoprivacy: "open",
          taxon_geoprivacy: "open",
          acc_below: 1000,
          order_by: "random",
          page,
          per_page: 200,
          fields: "id,location",
        }),
    );
    for (const r of j.results) {
      if (!r.location) continue;
      const [lat, lon] = r.location.split(",").map(Number);
      const k = `${Math.floor(lat * 10)}/${Math.floor(lon * 10)}`;
      const had = seen.get(k);
      if (!had || r.id < had.id) seen.set(k, { id: r.id, lat, lon });
    }
    if (j.results.length < 200) break;
  }
  return [...seen.values()];
}

async function band(taxonId) {
  const pts = await cells(taxonId);
  const hs = await heights(pts, 10);
  const vals = pts
    .map((p, i) => landHeight(p, hs[i]))
    .filter((h) => h != null)
    .sort((a, b) => a - b);
  return {
    n: vals.length,
    p25: pct(vals, 0.25),
    p50: pct(vals, 0.5),
    p75: pct(vals, 0.75),
  };
}

/** Heights of the six's own records round the spot that month. */
async function localHeights(spot, month, ids) {
  const j = await api(
    V2 +
      "observations?" +
      qs({
        lat: spot.lat,
        lng: spot.lon,
        radius: RADIUS_KM,
        month,
        quality_grade: "research",
        taxon_id: ids.join(","),
        geoprivacy: "open",
        taxon_geoprivacy: "open",
        per_page: 200,
        fields: "id,location",
      }),
  );
  const pts = j.results
    .filter((r) => r.location)
    .map((r) => {
      const [lat, lon] = r.location.split(",").map(Number);
      return { lat, lon };
    });
  const hs = (await heights(pts, 13))
    .map((h, i) => (spot.sea ? Math.max(0, h) : landHeight(pts[i], h)))
    .sort((a, b) => a - b);
  return { n: hs.length, p10: pct(hs, 0.1), p90: pct(hs, 0.9) };
}

const usable = (p) =>
  p &&
  LICENCE[p.license_code] &&
  /inaturalist-open-data/.test(p.url) &&
  !SKIPPED[String(p.id)] &&
  !DAYLIST_SKIPPED[String(p.id)];

/**
 * The species' photo: its own taxon photos first, then the most-faved
 * research-grade records' first photos. CC0, CC BY or CC BY-SA only.
 */
async function photoFor(taxonId) {
  const j = await api(V1 + "taxa/" + taxonId);
  const t = j.results[0];
  let photo = (t.taxon_photos || []).map((tp) => tp.photo).find(usable);
  if (!photo) {
    const o = await api(
      V1 +
        "observations?" +
        qs({
          taxon_id: taxonId,
          quality_grade: "research",
          photo_license: "cc0,cc-by,cc-by-sa",
          order_by: "votes",
          per_page: 30,
        }),
    );
    for (const ob of o.results) {
      const first = (ob.photos || [])[0];
      if (usable(first)) {
        photo = first;
        break;
      }
    }
  }
  return { photo, wiki: t.wikipedia_url || null };
}

/* -------------------------------------------------------------- spots */

async function spotHeight(spot) {
  const [h] = await heights([spot], 14);
  return spot.sea ? Math.max(0, h) : h;
}

/** Wikidata's published height for the spot, checked against the tiles. */
async function published(spot, height) {
  if (!spot.place) return null;
  const w = await wikidata(spot.place);
  // Where Wikidata's figure disagrees with the article it comes from, the
  // spot names the published figure and its source by hand.
  if (spot.published) {
    Object.assign(w, spot.published);
    w.raw = spot.published.raw ?? w.m;
  }
  if (w.m == null)
    throw new Error(`${spot.id}: ${spot.place} has no published height`);
  if (Math.abs(w.m - height) > 50)
    throw new Error(
      `${spot.id}: tiles say ${Math.round(height)} m, ${w.name} is published at ${w.m} m`,
    );
  return {
    m: w.m,
    as: `${w.raw} ${w.unit}`,
    name: w.name,
    source: w.source,
    wiki: w.wiki,
  };
}

const COMPASS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
const compass = (b) => COMPASS[Math.round((((b % 360) + 360) % 360) / 45) % 8];

/**
 * The land through the spot, out past its named high point and as far the
 * other way. Drawn west to east where it can be: the end further west on
 * the left.
 */
async function profile(spot, peak) {
  const toPeak = bearingTo(spot, peak);
  const away = kmBetween(spot, peak);
  const half = Math.max(8, Math.ceil((away * 1.15) / 2) * 2);
  // Left end: whichever end lies further west.
  const eastward = Math.sin((toPeak * Math.PI) / 180) >= 0;
  const bearing = eastward ? toPeak : (toPeak + 180) % 360;
  const N = 241;
  const pts = [];
  for (let i = 0; i < N; i++)
    pts.push(
      dest(spot.lat, spot.lon, bearing, -half + (2 * half * i) / (N - 1)),
    );
  const hs = (await heights(pts, 13)).map((h, i) =>
    Math.round(spot.sea ? h : landHeight(pts[i], h)),
  );
  const [ph] = await heights([peak], 14);
  if (peak.m != null && Math.abs(ph - peak.m) > 120)
    throw new Error(
      `${spot.id}: ${peak.name} is published at ${peak.m} m but the tiles draw ${Math.round(ph)} m there`,
    );
  return {
    bearing: Math.round(bearing),
    from: compass(bearing + 180),
    to: compass(bearing),
    half,
    heights: hs,
    peakAt: Math.round(((eastward ? away : -away) / half) * 1000) / 1000,
    peakTile: Math.round(ph),
  };
}

/* -------------------------------------------------------------- choose */

/**
 * Six from the candidates, played from the widest band to the narrowest:
 * the widest one that's fair first, so the opener points at the right part
 * of the gauge without naming the height, the narrowest last, and four
 * spread evenly between. A band that misses the spot by more than half its
 * own width (and 350 m) would mislead more than help, so it's only used if
 * six fair ones aren't there. At most four birds.
 */
function choose(cands, height) {
  const all = cands.map((c) => {
    const miss =
      height < c.band[0]
        ? c.band[0] - height
        : height > c.band[1]
          ? height - c.band[1]
          : 0;
    return { ...c, miss, width: c.band[1] - c.band[0] };
  });
  const fair = (c) => c.miss <= Math.max(350, c.width * 0.5);
  const pool = all.filter(fair).sort((a, b) => b.width - a.width);
  const out = [];
  const birds = () => out.filter((o) => o.group === "Aves").length;
  const n = pool.length;
  for (let k = 0; k < 6 && k < n; k++) {
    const want = Math.round((k / 5) * (n - 1));
    let best = null;
    for (let d = 0; d < n && !best; d++)
      for (const i of [want + d, want - d]) {
        const c = pool[i];
        if (!c || out.includes(c)) continue;
        if (c.group === "Aves" && birds() >= 4) continue;
        best = c;
        break;
      }
    if (best) out.push(best);
  }
  // Too few: the next fair ones whatever they are, then the nearest misses.
  for (const c of [
    ...pool,
    ...all.filter((c) => !fair(c)).sort((a, b) => a.miss - b.miss),
  ]) {
    if (out.length >= 6) break;
    if (!out.includes(c)) out.push(c);
  }
  return out.sort((a, b) => b.width - a.width);
}

const fmt = (v) => (v == null ? "?" : Math.round(v).toLocaleString("en-US"));

async function candidates(spot, month, max = 24) {
  const here = await speciesHere(spot, month);
  const out = [];
  for (const s of here.slice(0, max)) {
    const b = await band(s.id);
    if (b.n < MIN_CELLS) continue;
    out.push({ ...s, here: s.count, n: b.n, band: [b.p25, b.p75], mid: b.p50 });
  }
  return out;
}

async function probe(spots) {
  for (const spot of spots) {
    const month = spot.month || (await busiestMonth(spot));
    const h = await spotHeight(spot);
    let pub = "";
    try {
      const p = await published(spot, h);
      if (p) pub = ` (published ${p.m} m, ${p.name})`;
    } catch (e) {
      pub = ` (${e.message})`;
    }
    const cs = await candidates(spot, month);
    console.log(
      `\n== ${spot.id} ${spot.name}: ${fmt(h)} m${pub}, month ${month}, ${cs.length} candidates`,
    );
    for (const c of cs) {
      console.log(
        `  ${String(c.id).padStart(8)} ${String(c.here).padStart(4)}  ${c.group.padEnd(14)} ${(c.common + " (" + c.sci + ")").slice(0, 56).padEnd(56)} cells ${String(c.n).padStart(3)}  ${fmt(c.band[0])}..${fmt(c.band[1])}`,
      );
    }
    const six = choose(cs, h);
    console.log("  picks: [" + six.map((c) => c.id).join(", ") + "]");
  }
}

/* --------------------------------------------------------------- build */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

async function build(spots) {
  const { nameParts } = await import(
    join(root, "src/lib/hobbies/day-list-names.ts")
  );
  const rounds = [];
  for (const spot of spots) {
    const month = spot.month || (await busiestMonth(spot));
    const height = Math.round(await spotHeight(spot));
    const pub = await published(spot, height);
    const cs = await candidates(spot, month);
    let six;
    if (spot.picks) {
      six = spot.picks.map((id) => {
        const c = cs.find((x) => x.id === id);
        if (!c)
          throw new Error(
            `${spot.id}: ${id} isn't a candidate here in month ${month}`,
          );
        return c;
      });
    } else six = choose(cs, height);
    if (six.length < 6)
      throw new Error(`${spot.id}: only ${six.length} animals`);
    const species = [];
    for (const c of six) {
      const p = await photoFor(c.id);
      if (!p.photo)
        throw new Error(
          `${spot.id}: no CC0, CC BY or CC BY-SA photo for ${c.id}`,
        );
      const name = speciesName(c.common);
      species.push({
        id: c.id,
        name,
        parts: nameParts(name),
        sci: c.sci,
        group: c.group,
        here: c.here,
        cells: c.n,
        band: [Math.round(c.band[0]), Math.round(c.band[1])],
        mid: Math.round(c.mid),
        photo: p.photo.url.replace(/\/square\./, "/medium."),
        photoId: p.photo.id,
        by: (p.photo.attribution || "")
          .replace(/^\(c\)\s*/i, "")
          .replace(/,?\s*some rights reserved.*$/i, "")
          .replace(/\s*\((CC[^)]*)\)\s*$/, "")
          .trim(),
        licence: LICENCE[p.photo.license_code],
        photoSource: `https://www.inaturalist.org/photos/${p.photo.id}`,
        wiki: p.wiki,
      });
    }
    // Widest first, as the cards print them.
    species.sort((a, b) => b.band[1] - b.band[0] - (a.band[1] - a.band[0]));
    const local = await localHeights(
      spot,
      month,
      six.map((c) => c.id),
    );
    const peakW = spot.peak ? await wikidata(spot.peak) : null;
    if (!peakW?.lat)
      throw new Error(`${spot.id}: no high point with a position`);
    const prof = await profile(spot, peakW);
    console.log(
      `${spot.id}: ${height} m (published ${pub?.m ?? "?"}), month ${month}, local ${fmt(local.p10)}..${fmt(local.p90)} (n ${local.n}); land ${prof.from} to ${prof.to}, ${prof.half} km either side; ${peakW.name} ${peakW.m} m (tiles ${prof.peakTile})`,
    );
    for (const s of species)
      console.log(
        `   ${s.name.padEnd(40)} ${fmt(s.band[0])}..${fmt(s.band[1])}  cells ${s.cells}  here ${s.here}  ${s.licence}`,
      );
    rounds.push({
      id: spot.id,
      name: spot.name,
      region: spot.region,
      country: spot.country,
      lat: spot.lat,
      lon: spot.lon,
      sea: Boolean(spot.sea),
      month,
      monthName: MONTHS[month - 1],
      height,
      published: pub,
      local: {
        from: Math.round(local.p10),
        to: Math.round(local.p90),
        n: local.n,
      },
      peak: {
        name: spot.peakName ?? peakW.name,
        m: peakW.m,
        source: peakW.source,
        wiki: peakW.wiki,
      },
      profile: prof,
      species,
    });
  }
  if (rounds.length < 14)
    console.warn(`only ${rounds.length} rounds: a daily set wants at least 14`);
  const data = {
    built: new Date().toISOString().slice(0, 10),
    epoch: EPOCH,
    radiusKm: RADIUS_KM,
    attribution: ATTRIBUTION,
    rounds,
  };
  // Written as Prettier would, so a rebuild's diff is only what changed.
  const prettier = await import("prettier");
  writeFileSync(
    OUT,
    await prettier.format(JSON.stringify(data), { parser: "json" }),
  );
  console.log(`wrote ${rounds.length} rounds to ${OUT}`);
}

const arg = (name) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
if (process.argv.includes("--find")) {
  await find(process.argv[process.argv.indexOf("--find") + 1]);
} else if (process.argv.includes("--check")) {
  // A Wikidata item's published height against the tiles at its position.
  for (const qid of process.argv.slice(process.argv.indexOf("--check") + 1)) {
    const w = await wikidata(qid);
    const [h] = await heights([w], 14);
    console.log(
      `${qid} ${w.name}: published ${w.m} m, tiles ${Math.round(h)} m`,
    );
  }
} else if (process.argv.includes("--grid")) {
  // Heights round a point every 0.002 degrees, to put a spot where its
  // published height is.
  const [lat, lon] = process.argv
    .slice(process.argv.indexOf("--grid") + 1)
    .map(Number);
  const pts = [];
  for (let dy = 4; dy >= -4; dy--)
    for (let dx = -4; dx <= 4; dx++)
      pts.push({ lat: lat + dy * 0.002, lon: lon + dx * 0.002 });
  const hs = await heights(pts, 14);
  for (let r = 0; r < 9; r++)
    console.log(
      (lat + (4 - r) * 0.002).toFixed(4),
      hs
        .slice(r * 9, r * 9 + 9)
        .map((h) => String(Math.round(h)).padStart(6))
        .join(""),
    );
} else if (process.argv.includes("--peaks")) {
  const [lat, lon, km] = process.argv
    .slice(process.argv.indexOf("--peaks") + 1)
    .map(Number);
  await peaksNear(lat, lon, km || 25);
} else if (process.argv.includes("--probe")) {
  const only = arg("only")?.split(",");
  await probe(only ? SPOTS.filter((s) => only.includes(s.id)) : SPOTS);
} else {
  const only = arg("only")?.split(",");
  await build(
    only
      ? SPOTS.filter((s) => only.includes(s.id))
      : SPOTS.filter((s) => !s.spare),
  );
}
