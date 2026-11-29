/**
 * What How high's builder (build-how-high.mjs) and its spot finder
 * (how-high-spots.mjs) share: the polite cached fetch, the AWS Terrain Tiles,
 * a little spherical geometry and Wikidata.
 *
 * Everything fetched is cached on disk under HOW_HIGH_CACHE (by default
 * ~/.cache/puzzles/how-high, outside the repo) and kept until it's deleted,
 * because iNaturalist's random samples change on every call and a rebuild
 * should give the same rounds. `--fresh` on either script ignores the cache.
 */
import sharp from "sharp";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const CACHE =
  process.env.HOW_HIGH_CACHE || join(homedir(), ".cache/puzzles/how-high");
mkdirSync(join(CACHE, "api"), { recursive: true });
mkdirSync(join(CACHE, "tiles"), { recursive: true });
export const UA =
  "trumanbrown.com how-high builder (+https://trumanbrown.com; about 1 request/s)";
const FRESH = process.argv.includes("--fresh");

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const qs = (o) =>
  Object.entries(o)
    .filter(([, v]) => v != null)
    .map(([k, v]) => k + "=" + encodeURIComponent(v))
    .join("&");

/** Each host gets its own pace: iNaturalist about one a second, Wikidata quicker. */
const lastBy = new Map();
/**
 * How much a host has asked us to slow down: every 429 adds 400 ms to the
 * gap, up to 3 s more, and each success eases it back. Builders on one
 * machine share iNaturalist's cap of 100 a minute per address.
 */
const slowBy = new Map();
const INAT = "api.inaturalist.org";
/**
 * iNaturalist asks for about 60 requests a minute from an address. Run
 * alone, a second apart is fine; beside other builders on the same machine,
 * set INAT_GAP_MS so the total stays near 60 (3000 for three).
 */
const INAT_GAP = Number(process.env.INAT_GAP_MS) || 1100;
/**
 * iNaturalist 429s in a row before a run gives up, because retrying keeps
 * the limiter shut for everyone on the address. The run saves and stops;
 * the cache keeps what it had.
 */
const INAT_STOP_AFTER = Number(process.env.INAT_STOP_AFTER) || 3;
let inat429 = 0;
/**
 * `--offline`: never send iNaturalist an observation search (the endpoints
 * its daily cap counts); a round that needs one waits for a later run.
 * Taxon lookups still go.
 */
const OFFLINE = process.argv.includes("--offline");
export class NotCached extends Error {
  constructor(url) {
    super(`not cached: ${url}`);
    this.name = "NotCached";
  }
}
export class Throttled extends Error {
  constructor() {
    super("iNaturalist is throttling this address");
    this.name = "Throttled";
  }
}
export let fetched = 0;

/**
 * A JSON GET, cached on disk, paced per host, retried with a widening pause
 * on a dropped socket, a 429 or a 5xx. `maxAge` (ms) refetches older copies.
 */
export async function api(
  url,
  { gap: minGap = 1100, maxAge = Infinity, accept } = {},
) {
  let gap = minGap;
  const key = createHash("sha1").update(url).digest("hex");
  const file = join(CACHE, "api", key + ".json");
  if (
    !FRESH &&
    existsSync(file) &&
    Date.now() - statSync(file).mtimeMs < maxAge
  )
    return JSON.parse(readFileSync(file, "utf8"));
  const host = new URL(url).host;
  if (host === INAT && OFFLINE && /\/observations/.test(url))
    throw new NotCached(url);
  if (host === INAT) gap = Math.max(gap, INAT_GAP);
  for (let attempt = 0; attempt < 9; attempt++) {
    // Take the next slot before waiting, so callers running side by side
    // still start at least `gap` apart.
    const at = Math.max(
      Date.now(),
      (lastBy.get(host) ?? 0) + gap + (slowBy.get(host) ?? 0),
    );
    lastBy.set(host, at);
    if (at > Date.now()) await sleep(at - Date.now());
    let res;
    try {
      res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: accept ?? "application/json" },
        signal: AbortSignal.timeout(90_000),
      });
    } catch {
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    if (res.ok) {
      const j = await res.json();
      writeFileSync(file, JSON.stringify(j));
      fetched++;
      slowBy.set(host, Math.max(0, (slowBy.get(host) ?? 0) - 25));
      if (host === INAT) inat429 = 0;
      return j;
    }
    if (res.status === 429 && host === INAT && ++inat429 >= INAT_STOP_AFTER)
      throw new Throttled();
    if (res.status === 429) {
      slowBy.set(host, Math.min(3000, (slowBy.get(host) ?? 0) + 400));
      await sleep(3000 * 2 ** Math.min(attempt, 4));
      continue;
    }
    if (res.status >= 500) {
      await sleep(5000 * 2 ** attempt);
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error("gave up on " + url);
}

/** Whether a GET is on disk already. */
export function cached(url) {
  const key = createHash("sha1").update(url).digest("hex");
  return existsSync(join(CACHE, "api", key + ".json"));
}

/* ------------------------------------------------------- terrain tiles */

async function tileFile(z, x, y) {
  const file = join(CACHE, "tiles", `${z}-${x}-${y}.png`);
  if (existsSync(file)) return file;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const res = await fetch(
        `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
        { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(60_000) },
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

/** A few hundred decoded tiles kept in memory, since spots cluster. */
const decoded = new Map();
async function decodeTile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (decoded.has(k)) return decoded.get(k);
  const file = await tileFile(z, x, y);
  const { data } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const e = new Float32Array(65536);
  for (let i = 0; i < 65536; i++)
    e[i] = data[i * 3] * 256 + data[i * 3 + 1] + data[i * 3 + 2] / 256 - 32768;
  decoded.set(k, e);
  if (decoded.size > 400) decoded.delete(decoded.keys().next().value);
  return e;
}

export function tileXY(lat, lon, z) {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n,
  };
}

/** Heights for many points at zoom z, bilinear inside each tile. */
export async function heights(points, z) {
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
  await Promise.all(Array.from({ length: 12 }, worker));
  return out;
}

/**
 * Land below sea level, where a height under 0 is real ground. Anywhere else
 * a height under 0 is the sea beside a shore record, so it counts as 0.
 */
export const BASINS = [
  [35.5, 37.2, -117.6, -116.2], // Death Valley
  [32.5, 33.8, -116.4, -115.0], // Salton Sea and the Imperial Valley
  [30.9, 33.0, 35.2, 35.8], // Dead Sea and the Jordan
  [36.0, 47.5, 46.0, 55.5], // Caspian
  [42.4, 43.3, 88.3, 90.2], // Turpan
  [28.5, 31.0, 25.0, 30.0], // Qattara
  [11.0, 15.5, 39.5, 43.0], // Danakil and Assal
];
export const inBasin = (p) =>
  BASINS.some(
    ([s, n, w, e]) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e,
  );
export const landHeight = (p, h) => (h < 0 && !inBasin(p) ? 0 : h);

export function pct(sorted, q) {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/* ------------------------------------------------------------ geometry */

/** The point `km` from (lat, lon) along `bearing` degrees, on a sphere. */
export function dest(lat, lon, bearing, km) {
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
export function kmBetween(a, b) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(b.lat * r) *
      Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function bearingTo(a, b) {
  const r = Math.PI / 180;
  const y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
  const x =
    Math.cos(a.lat * r) * Math.sin(b.lat * r) -
    Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/* ------------------------------------------------------------ Wikidata */

export const WD = "https://www.wikidata.org/";
export const FOOT = "http://www.wikidata.org/entity/Q3710";
export const METRE = "http://www.wikidata.org/entity/Q11573";
export const FT_PER_M = 3.28084;

function best(claims) {
  if (!claims?.length) return null;
  return (
    claims.find((c) => c.rank === "preferred") ??
    claims.find((c) => c.rank === "normal") ??
    null
  );
}

/**
 * An item's English name, published height (m, and as published: the
 * figure and its unit), position, country and Wikipedia page. A US feature
 * whose best claim is in metres but which also carries a claim in feet (from
 * GNIS, mostly) shows the feet figure, as long as the two agree within 15 m.
 */
export async function wikidata(qid) {
  const j = await api(`${WD}wiki/Special:EntityData/${qid}.json`, { gap: 300 });
  const e = j.entities[qid] ?? Object.values(j.entities)[0];
  const claims = e.claims ?? {};
  const pick = best(claims.P2044);
  const el = pick?.mainsnak.datavalue?.value;
  const co = best(claims.P625)?.mainsnak.datavalue?.value;
  const toM = (v) =>
    v.unit === FOOT
      ? Number(v.amount) * 0.3048
      : v.unit === METRE
        ? Number(v.amount)
        : null;
  const m = el ? toM(el) : null;
  let ft = null;
  if (el?.unit === FOOT) ft = Math.round(Number(el.amount));
  else if (m != null) {
    const feetClaim = (claims.P2044 ?? [])
      .filter((c) => c.rank !== "deprecated")
      .map((c) => c.mainsnak.datavalue?.value)
      .find((v) => v?.unit === FOOT && Math.abs(toM(v) - m) <= 15);
    if (feetClaim) ft = Math.round(Number(feetClaim.amount));
  }
  const wiki = e.sitelinks?.enwiki?.title;
  // What it's in now: not a claim that has ended (a city's old kingdoms),
  // the preferred one first.
  const ids = (p) =>
    (claims[p] ?? [])
      .filter((c) => c.rank !== "deprecated" && !c.qualifiers?.P582)
      .sort((a, b) => (b.rank === "preferred") - (a.rank === "preferred"))
      .map((c) => c.mainsnak.datavalue?.value?.id)
      .filter(Boolean);
  return {
    qid,
    // Many items now carry one label for every language ("mul").
    name: e.labels?.en?.value ?? e.labels?.mul?.value ?? qid,
    m: m == null ? null : Math.round(m),
    ft,
    unit: el?.unit === FOOT ? "ft" : "m",
    raw: el ? Number(el.amount) : null,
    lat: co?.latitude ?? null,
    lon: co?.longitude ?? null,
    country: ids("P17"),
    within: ids("P131"),
    parks: ids("P3018"),
    kinds: ids("P31"),
    sitelinks: Object.keys(e.sitelinks ?? {}).length,
    source: `${WD}wiki/${qid}`,
    wiki: wiki
      ? `https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.replace(/ /g, "_"))}`
      : null,
  };
}

/** A SPARQL SELECT's bindings, cached. */
export async function sparql(query) {
  const j = await api(
    `https://query.wikidata.org/sparql?${qs({ query, format: "json" })}`,
    { gap: 1500, accept: "application/sparql-results+json" },
  );
  return j.results.bindings;
}

/** Named summits with a published height within `km` of a point, highest first. */
export async function summitsNear(lat, lon, km) {
  const q = `SELECT ?item ?itemLabel ?elev ?dist ?coord ?article WHERE {
  SERVICE wikibase:around { ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${km}" . bd:serviceParam wikibase:distance ?dist . }
  ?item wdt:P31/wdt:P279* wd:Q8502 .
  ?item p:P2044/psn:P2044/wikibase:quantityAmount ?elev .
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} ORDER BY DESC(?elev) LIMIT 40`;
  const rows = await sparql(q);
  const seen = new Set();
  const out = [];
  for (const b of rows) {
    const qid = b.item.value.split("/").pop();
    if (seen.has(qid)) continue;
    seen.add(qid);
    const [lo, la] = b.coord.value
      .replace(/^Point\(|\)$/g, "")
      .split(" ")
      .map(Number);
    out.push({
      qid,
      name: b.itemLabel.value,
      m: Number(b.elev.value),
      km: Number(b.dist.value),
      lat: la,
      lon: lo,
      wiki: Boolean(b.article),
    });
  }
  return out;
}

export const COMPASS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
export const compass = (b) =>
  COMPASS[Math.round((((b % 360) + 360) % 360) / 45) % 8];

/**
 * The height in feet an English Wikipedia article's infobox gives, where it
 * gives one in feet (`elevation_ft = 5400`, or `{{convert|8846|ft|...}}`).
 * US articles mostly take theirs from GNIS, USGS or the park. Null when it
 * gives metres or nothing.
 */
export async function wikiFeet(wikiUrl) {
  if (!wikiUrl) return null;
  const title = decodeURIComponent(wikiUrl.split("/wiki/")[1] ?? "");
  if (!title) return null;
  let j;
  try {
    j = await api(
      `https://en.wikipedia.org/w/api.php?${qs({ action: "parse", page: title, prop: "wikitext", section: 0, format: "json", redirects: 1 })}`,
      { gap: 300 },
    );
  } catch {
    return null;
  }
  const w = j.parse?.wikitext?.["*"];
  if (!w) return null;
  const num = (s) => Number(s.replace(/,/g, "").replace("\u2212", "-"));
  const a =
    /\|\s*elevation_ft\s*=\s*([\u2212-]?[\d,]+(?:\.\d+)?)\s*(?:\||\n|<|$)/.exec(
      w,
    );
  if (a) return num(a[1]);
  const b =
    /\|\s*elevation\s*=\s*\{\{\s*convert\s*\|\s*([\u2212-]?[\d,]+(?:\.\d+)?)\s*\|\s*(?:ft|feet)\s*[|}]/i.exec(
      w,
    );
  if (b) return num(b[1]);
  return null;
}
