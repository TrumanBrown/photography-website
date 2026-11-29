/**
 * What Out of place's scripts share: the iNaturalist API, politely, with every
 * response cached on disk, and the geometry the checks use.
 *
 * The API: one request every 3 s by default (INAT_GAP_MS), with a
 * descriptive User-Agent. iNaturalist asks for no more than 60 a minute from
 * one address, and on 2026-11-28 three builders shared one, so each took 20.
 * Failed calls retry with a widening pause, and a 429 (too many requests)
 * waits longer and keeps trying: a long build is thousands of requests, and
 * a dropped socket or a 429 is a matter of when.
 * Every response is cached in .cache/out-of-place/ (gitignored, or a link to
 * a cache kept elsewhere), keyed by its URL, so a rerun makes no requests.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const CACHE = join(root, ".cache/out-of-place");
const THROTTLE = Number(process.env.INAT_GAP_MS ?? 3000);
const UA = {
  "User-Agent":
    "trumanbrown.com Out of place builder (+https://trumanbrown.com; one request every few seconds)",
  Accept: "application/json",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
/** The pause between requests: one a second, longer for a while after a 429. */
let gap = THROTTLE;
export const stats = { fetched: 0, cached: 0 };

/** Where a URL's response lives in the cache. */
const fileFor = (url) =>
  join(
    CACHE,
    `${createHash("sha1").update(url).digest("hex").slice(0, 20)}.json`,
  );

export function apiUrl(path, params = {}) {
  return `https://api.inaturalist.org/v1/${path}?${new URLSearchParams(params)}`;
}

/** Whether a call is cached already, so a plan can count what it will cost. */
export const isCached = (path, params = {}) =>
  existsSync(fileFor(apiUrl(path, params)));

/**
 * OUT_OF_PLACE_OFFLINE=1 answers from the cache only: a call that isn't
 * cached throws `Offline`, so a rebuild after the API work is done (photo
 * checks, a tweak to the deal) can't send a request by accident.
 */
export class Offline extends Error {}
const OFFLINE = Boolean(process.env.OUT_OF_PLACE_OFFLINE);

export async function api(path, params = {}) {
  const url = apiUrl(path, params);
  const file = fileFor(url);
  if (existsSync(file)) {
    stats.cached++;
    return JSON.parse(readFileSync(file, "utf8")).body;
  }
  if (OFFLINE) throw new Offline(url);
  for (let attempt = 1, busy = 0; ; attempt++) {
    const wait = last + gap - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(url, { headers: UA });
      if (res.status === 429) {
        // Find the pace the limiter allows rather than knock at it: half as
        // long again after each 429, a little quicker after each answer.
        gap = Math.min(20_000, gap * 1.5);
        busy++;
        if (busy > 40) throw new Error(`${path} HTTP 429, ${busy} times`);
        console.warn(`  ${path} HTTP 429, waiting`);
        await sleep(Math.min(60_000, gap * busy));
        attempt--;
        continue;
      }
      gap = Math.max(THROTTLE, gap * 0.97);
      if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
      const body = await res.json();
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, JSON.stringify({ url, body }));
      stats.fetched++;
      return body;
    } catch (error) {
      if (attempt >= 8) throw error;
      console.warn(`  ${error.message}, retrying`);
      await sleep(THROTTLE * attempt * 4);
    }
  }
}

/** The public link for an observations query, for "How we know". */
export const explore = (params) =>
  `https://www.inaturalist.org/observations?${new URLSearchParams(params)}`;

const RAD = Math.PI / 180;
export function km(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const centre = (b) => ({ lon: (b.w + b.e) / 2, lat: (b.s + b.n) / 2 });
export const round4 = (v) => Math.round(v * 1e4) / 1e4;
/** The box's corner-to-corner length, for "is this a sensible size". */
export const diagonal = (b) =>
  km({ lon: b.w, lat: b.s }, { lon: b.e, lat: b.n });
/** Do two boxes share any ground. */
export const overlaps = (a, b) =>
  a.w <= b.e && b.w <= a.e && a.s <= b.n && b.s <= a.n;
/** The box from iNaturalist's bounding_box_geojson. */
export function boxOf(geojson) {
  const pts = geojson?.coordinates?.[0];
  if (!pts?.length) return null;
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  return {
    w: Math.min(...lons),
    e: Math.max(...lons),
    s: Math.min(...lats),
    n: Math.max(...lats),
  };
}

/**
 * The circle a stowaway may never have been recorded in: from the place's
 * middle, out past the farthest corner of its box by `margin` km, in whole
 * tens of km.
 */
export function circleOf(bbox, margin) {
  // From the middle as the page rounds it, so its check of the circle agrees.
  const c = centre(bbox);
  const at = { lon: round4(c.lon), lat: round4(c.lat) };
  const corner = Math.max(
    ...[
      [bbox.w, bbox.n],
      [bbox.e, bbox.n],
      [bbox.w, bbox.s],
      [bbox.e, bbox.s],
    ].map(([lon, lat]) => km(at, { lon, lat })),
  );
  return { at, radius: Math.ceil((corner + margin) / 10) * 10 };
}

export const readJson = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));

/**
 * The Region clue: the part of the world a place is in, and the box the map
 * frames for it. Every place's middle has to sit inside its box.
 */
export const REGIONS = {
  "North America": { w: -170, e: -52, s: 7, n: 72 },
  "South America": { w: -92, e: -32, s: -56, n: 13 },
  Europe: { w: -32, e: 45, s: 27, n: 72 },
  Africa: { w: -19, e: 64, s: -36, n: 38 },
  Asia: { w: 40, e: 150, s: -11, n: 62 },
  Oceania: { w: 110, e: 180, s: -48, n: -8 },
};
export const CONTINENTS = Object.keys(REGIONS);
/** Out of place's own places, by country code. The Caribbean goes with North America, as iNaturalist has it. */
const CC = {
  "North America":
    "US CA MX BZ GT HN NI CR PA PR JM TT DM GP MQ BQ KY CU DO VI BM BS AW CW BB LC GD",
  "South America": "BR AR CL PE EC CO VE GY SR BO PY UY FK GS",
  Europe:
    "GB IM JE GG IE FR ES PT IT AT DE NL BE DK SE NO FI AX EE LV LT PL CZ SK HU RO BG GR HR SI ME BA RS MK AL CY MT UA FO GI CH",
  Africa:
    "KE TZ UG RW ET ZA NA BW ZW ZM MW MZ SC RE MU YT SN GM GH CI NG CM GA SL BJ MA TN EG ST GQ",
  Asia: "IN LK NP BD TH MY SG ID PH VN KH CN HK MO TW KR JP MN KZ KG UZ OM IR QA BH MV YE",
  Oceania: "AU NZ NC VU PG SB",
};
export const CC_CONTINENT = Object.fromEntries(
  Object.entries(CC).flatMap(([c, list]) => list.split(" ").map((k) => [k, c])),
);
