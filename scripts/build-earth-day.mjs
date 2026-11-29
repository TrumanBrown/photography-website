#!/usr/bin/env node
/**
 * Builds the pictures and the rounds for One day on Earth, the daily puzzle
 * at /hobbies/earth-day/: the daily set the page bundles and the More days
 * pool it loads on demand.
 *
 *   npm run build:earth-day                       both sets
 *   npm run build:earth-day -- --daily            the daily set only
 *   npm run build:earth-day -- --more             the More pool only
 *   npm run build:earth-day -- --pick-daily 120   choose 120 more daily days
 *   npm run build:earth-day -- --pick-more 1000   grow the More pool to 1,000
 *   npm run build:earth-day -- --repair-daily     swap failing days not yet played
 *   npm run build:earth-day -- --repair-more      the same for the More pool, before it ships
 *   npm run build:earth-day -- --fresh            re-encode every picture
 *   npm run build:earth-day -- --plan 2021-09-01  what a day would get, or why not
 *
 * The game shows the whole Earth as NOAA-20's VIIRS camera saw it on one day
 * and asks for the date. A round is a date, three close-ups (both poles, a
 * continent, one telling place) and two or three notes, each with its
 * source.
 *
 * Where the rounds come from:
 *
 * - scripts/earth-day-days.json is the daily set, in the order it plays.
 *   The first 15 days were chosen by hand, with hand-checked notes. Every
 *   day after them is `{ "date": ... }` only, chosen by --pick-daily, and
 *   its close-ups and notes are computed here from data. Days are only ever
 *   appended, so the list number a visitor plays never moves.
 * - scripts/earth-day-more.json is the More pool, dates only, chosen by
 *   --pick-more from other years than the daily set's, appended to the end.
 *   The page remembers More rounds by their place in this list.
 *
 * A computed day's close-ups and notes come from four sources, each
 * downloaded once into ~/.cache/puzzles/earth-day/src/:
 *
 * - NOAA NCEI's IBTrACS v04r01 best tracks: the named storms active that
 *   day, with their one-minute winds from the US agencies (NHC, CPHC, JTWC).
 *   The strongest hurricane-strength storm, if any, is the telling place.
 * - NSIDC's Sea Ice Index version 4: daily Arctic and Antarctic extent (and
 *   its five-day average, which NSIDC announces minimums and maximums on),
 *   and the regional five-day extent of Hudson Bay, the Sea of Okhotsk and
 *   the Gulf of St. Lawrence, the telling place when no storm is.
 * - The sun's declination from NOAA's solar equations, and the day's
 *   nearest solstice or equinox from Fred Espenak's table (AstroPixels).
 * - The picture itself: how far the black reaches round each pole.
 *
 * Every picture of every round, and every weekly picture of the answer's
 * scrub, is checked for missing swaths (`gapShare` in earth-day-data.mjs):
 * black where it can't be night, in blobs big enough to see. A day with
 * any is never picked; a week takes the cleanest day within four.
 *
 * What it fetches: NASA GIBS WMS (no key), layer
 * VIIRS_NOAA20_CorrectedReflectance_TrueColor, true colour, never
 * recoloured, all equirectangular (EPSG:4326): the whole Earth, the boxes,
 * and each polar cap from 35°, which `stereo` turns into a disc laid out
 * like the polar grids (EPSG:3413, EPSG:3031). GIBS's own Antarctic grid
 * draws open ocean black, which a player would read as night. NASA imagery has no copyright and NASA asks for
 * the credit, which the game's footnote gives. Responses are cached in
 * ~/.cache/puzzles/earth-day/gibs/, at most two requests a second, with a
 * widening pause on a retry.
 *
 * What it writes:
 *
 *   src/lib/hobbies/earth-day.json            the daily set (bundled)
 *   src/lib/hobbies/earth-day-more.json       the More pool (its own chunk)
 *   public/earth-day/<VERSION>/               the daily set's pictures
 *   ~/.cache/puzzles/earth-day/out/<MORE_VERSION>/
 *                                             the More pool's pictures, for
 *                                             the site's Blob container at
 *                                             hobby-media/earth-day/<MORE_VERSION>/
 *
 * Each folder has day/ (each round's whole Earth and three close-ups),
 * frames/ (one picture a week of each year a round falls in, 512 and 320
 * wide) and, for the daily set, howto/. Every file is named by an opaque
 * id (`picId`: 12 hex of a salted hash of its date and kind), so a picture
 * opened on its own, or seen in the network tab, doesn't say its date; the
 * ids are in the rounds' data. Both folders are served immutable, so bump
 * the version whenever a picture changes. The build refuses to write if the two sets
 * share a day, or if the daily pictures pass the puzzle's share of the
 * deploy (20 MB, 1,500 files).
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
  createReadStream,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  CAPS,
  CAP_SIZE,
  addDays,
  boxWhere,
  continentsFor,
  daysBetween,
  gapShare,
  iceNote,
  iceRegionsOn,
  namedOn,
  noteProblems,
  parseEspenak,
  parseExtentCsv,
  parseRegional,
  polarDark,
  polesWhere,
  regionNote,
  stormBox,
  stormNote,
  stormPlace,
  stormRecord,
  stormsOn,
  stereo,
  sunNote,
} from "./earth-day-data.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The daily set's pictures in public/. */
const VERSION = "v3";
/**
 * The More pool's pictures; MORE_VERSION in earth-day-rules.ts and
 * scripts/upload-earth-day.mjs must match.
 */
const MORE_VERSION = "v2";
/** Salts the picture ids. Changing it renames every picture: bump both versions. */
const PIC_SALT = "one day on earth: no peeking";
const LAYER = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
const CREDIT = "NASA EOSDIS GIBS / Worldview";
const UA =
  "trumanbrown.com earth-day builder (one request a second; github.com/TrumanBrown/photography-website)";
const DAYS = join(root, "scripts/earth-day-days.json");
const MORE = join(root, "scripts/earth-day-more.json");
const OUT_DAILY = join(root, "src/lib/hobbies/earth-day.json");
const OUT_MORE = join(root, "src/lib/hobbies/earth-day-more.json");
const PUB_ROOT = join(root, "public/earth-day");
const PUB = join(PUB_ROOT, VERSION);
const HOME = join(homedir(), ".cache/puzzles/earth-day");
const GIBS = join(HOME, "gibs");
const SRC = join(HOME, "src");
const MORE_OUT = join(HOME, "out", MORE_VERSION);
/** The full extent of GIBS's polar grids, in metres. */
const POLAR = 4194304;
/** Every picture of a round, one size: a laptop's view draws about 400 to 570 px. */
const PIC = { w: 576, h: 288, q: 56 };
/** The weekly frames flash past in the scrub, so they're smaller and lighter. */
const FL = { w: 512, h: 256, q: 45 };
const FS = { w: 320, h: 160, q: 45 };
const HOWTO = { w: 256, h: 128, q: 60 };
/** Missing swaths allowed in any picture: 0.02% of its pixels. */
const GAP_OK = 0.0002;
/** The daily set's years; the More pool's are the rest NOAA-20 has. */
const DAILY_YEARS = [2023, 2024];
const MORE_YEARS = [2018, 2019, 2020, 2021, 2022];
/** NOAA-20's first full day on GIBS. */
const FIRST_DAY = "2018-01-05";
/** The puzzle's share of the deploy. */
const BUDGET = { bytes: 20e6, files: 1500 };

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const value = (f) => {
  const i = args.indexOf(f);
  return i >= 0 ? Number(args[i + 1]) : null;
};
const FRESH = flag("--fresh");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Requests start at most two a second, however many are waiting. */
const GAP_MS = 500;
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + GAP_MS;
  if (at > now) await sleep(at - now);
}

async function download(url, path, ok = () => true) {
  mkdirSync(dirname(path), { recursive: true });
  for (let attempt = 0; attempt < 5; attempt++) {
    await slot();
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || !ok(type)) {
        throw new Error(
          `${res.status} ${type} ${(await res.text()).slice(0, 200)}`,
        );
      }
      const body = Buffer.from(await res.arrayBuffer());
      writeFileSync(path, body);
      return body;
    } catch (error) {
      console.warn(`  retry ${url.slice(0, 90)}: ${error.message}`);
      await sleep(2000 * (attempt + 1) ** 2);
    }
  }
  throw new Error(`failed: ${url}`);
}

async function cached(url, name, ok) {
  const path = join(SRC, name);
  if (existsSync(path)) return readFileSync(path);
  console.log(`downloading ${name}`);
  return download(url, path, ok);
}

const ENDPOINT = {
  "EPSG:4326": "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi",
  "EPSG:3413": "https://gibs.earthdata.nasa.gov/wms/epsg3413/best/wms.cgi",
  "EPSG:3031": "https://gibs.earthdata.nasa.gov/wms/epsg3031/best/wms.cgi",
};

let fetched = 0;
/** One GIBS WMS picture (JPEG), from the cache when it's there. */
async function wms(crs, bbox, w, h, date) {
  const name = `${crs.replace(":", "")}_${bbox.join("_")}_${w}x${h}_${date}.jpg`;
  const path = join(GIBS, name);
  if (existsSync(path)) return readFileSync(path);
  fetched++;
  const url =
    `${ENDPOINT[crs]}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${LAYER}` +
    `&CRS=${crs}&BBOX=${bbox.join(",")}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/jpeg&TIME=${date}`;
  return download(url, path, (t) => t.startsWith("image/"));
}

/** The whole Earth that day, 1280 x 640. WMS 1.3.0 in 4326 is lat,lon. */
const globe = (date) => wms("EPSG:4326", [-90, -180, 90, 180], 1280, 640, date);
/** A box [south, west, north, east], 1280 x 640. */
const box = (b, date) => wms("EPSG:4326", b, 1280, 640, date);

/**
 * Both poles side by side, north on the left, 1280 x 640, as PNG: each a
 * polar stereographic disc drawn from the same day's equirectangular cap.
 */
async function poles(date) {
  const half = [];
  for (const south of [false, true]) {
    const cap = south ? CAPS.south : CAPS.north;
    const jpg = await wms("EPSG:4326", cap, CAP_SIZE.w, CAP_SIZE.h, date);
    const { data, info } = await raw(jpg);
    half.push(
      await sharp(
        stereo(
          data,
          info.width,
          info.height,
          cap,
          640,
          POLAR,
          south,
          info.channels,
        ),
        { raw: { width: 640, height: 640, channels: 3 } },
      )
        .png()
        .toBuffer(),
    );
  }
  return sharp({
    create: { width: 1280, height: 640, channels: 3, background: "#000" },
  })
    .composite([
      { input: half[0], left: 0, top: 0 },
      { input: half[1], left: 640, top: 0 },
    ])
    .png()
    .toBuffer();
}

const raw = (buf) => sharp(buf).raw().toBuffer({ resolveWithObject: true });

/** The day's dark edges and the whole Earth's missing swaths. */
const globeChecks = new Map();
async function checkGlobe(date) {
  if (globeChecks.has(date)) return globeChecks.get(date);
  const buf = await globe(date);
  const { data, info } = await raw(buf);
  const dark = polarDark(data, info.width, info.height, info.channels);
  const g = gapShare(
    data,
    info.width,
    info.height,
    boxWhere([-90, -180, 90, 180], info.width, info.height),
    dark,
    info.channels,
  );
  const out = { buf, dark, gap: g.share, biggest: g.biggest };
  globeChecks.set(date, out);
  return out;
}

async function checkBox(buf, b, dark) {
  const { data, info } = await raw(buf);
  const g = gapShare(
    data,
    info.width,
    info.height,
    boxWhere(b, info.width, info.height),
    dark,
    info.channels,
  );
  let night = 0;
  for (let i = 0; i < data.length; i += info.channels)
    if (data[i] < 6 && data[i + 1] < 6 && data[i + 2] < 6) night++;
  return { gap: g.share, black: night / (info.width * info.height) };
}

async function checkPoles(buf, dark) {
  const { data, info } = await raw(buf);
  return gapShare(
    data,
    info.width,
    info.height,
    polesWhere(info.width / 2, POLAR),
    dark,
    info.channels,
  ).share;
}

/* ------------------------------------------------------------- sources */

async function loadSources() {
  const espenak = parseEspenak(
    (
      await cached(
        "https://www.astropixels.com/ephemeris/soleq2001.html",
        "soleq2001.html",
      )
    ).toString("utf8"),
  );
  const base = "https://noaadata.apps.nsidc.org/NOAA/G02135";
  const ice = {
    N: parseExtentCsv(
      (
        await cached(
          `${base}/north/daily/data/N_seaice_extent_daily_v4.0.csv`,
          "N_seaice_extent_daily_v4.0.csv",
        )
      ).toString("utf8"),
    ),
    S: parseExtentCsv(
      (
        await cached(
          `${base}/south/daily/data/S_seaice_extent_daily_v4.0.csv`,
          "S_seaice_extent_daily_v4.0.csv",
        )
      ).toString("utf8"),
    ),
  };
  const regional = parseRegional(
    await cached(
      `${base}/seaice_analysis/N_Sea_Ice_Index_Regional_Daily_Data_G02135_v4.0.xlsx`,
      "N_Sea_Ice_Index_Regional_Daily_Data_G02135_v4.0.xlsx",
    ),
  );
  const storms = await loadStorms();
  return { espenak, ice, regional, storms };
}

/** IBTrACS records for the years in play, parsed once into the cache. */
async function loadStorms() {
  const json = join(SRC, "storms-v04r01.json");
  if (existsSync(json)) return JSON.parse(readFileSync(json, "utf8"));
  const csv = join(SRC, "ibtracs.since1980.list.v04r01.csv");
  if (!existsSync(csv)) {
    console.log("downloading IBTrACS (about 150 MB)");
    await download(
      "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.since1980.list.v04r01.csv",
      csv,
    );
  }
  const out = [];
  let col = null;
  let line = 0;
  for await (const text of createInterface({ input: createReadStream(csv) })) {
    line++;
    const f = text.split(",");
    if (line === 1) {
      col = Object.fromEntries(f.map((k, i) => [k, i]));
      continue;
    }
    if (line === 2) continue;
    const season = Number(f[col.SEASON]);
    if (season < 2017 || season > 2025) continue;
    const r = stormRecord(f, col);
    if (r) out.push(r);
  }
  writeFileSync(json, JSON.stringify(out));
  return out;
}

/* ------------------------------------------------------------ planning */

/**
 * Everything a computed day needs, or why it can't be one: its pictures pass
 * the swath check, a telling place shows (a storm, else a sea's ice on the
 * move), and every note passes the copy check.
 */
const plans = new Map();
function planAuto(date, src) {
  if (!plans.has(date)) plans.set(date, planDay(date, src));
  return plans.get(date);
}

async function planDay(date, src) {
  const g = await checkGlobe(date);
  if (g.gap > GAP_OK) return { reject: "missing swaths, whole Earth" };
  const storms = stormsOn(date, src.storms);
  const named = storms.filter((s) => s.nature === "TS" && s.wind >= 34);
  const usable = named.filter((s) => Math.abs(s.lat) <= 40 && stormBox(s));
  const places = [
    ...usable
      .filter((s) => s.wind >= 64)
      .map((s) => ({
        kind: "storm",
        s,
        box: stormBox(s),
        label: stormPlace(s),
      })),
    ...iceRegionsOn(date, src.regional).map((r) => ({
      kind: "ice",
      r,
      box: r.box,
      label: r.label,
    })),
    ...usable
      .filter((s) => s.wind >= 50 && s.wind < 64)
      .map((s) => ({
        kind: "storm",
        s,
        box: stormBox(s),
        label: stormPlace(s),
      })),
  ];
  if (!places.length) return { reject: "no telling place" };
  let place = null;
  let why = "";
  for (const p of places) {
    const c = await checkBox(await box(p.box, date), p.box, g.dark);
    if (c.gap > GAP_OK) {
      why = "missing swaths, telling place";
      continue;
    }
    // A close-up a third or more in the polar night shows too little of the
    // place; the dark itself is the poles' clue.
    if (c.black > 0.3) {
      why = "telling place in the dark";
      continue;
    }
    place = p;
    break;
  }
  if (!place) return { reject: why };
  let continent = null;
  for (const c of continentsFor(date, place.box)) {
    const cc = await checkBox(await box(c.box, date), c.box, g.dark);
    if (cc.gap <= GAP_OK) {
      continent = c;
      break;
    }
  }
  if (!continent) return { reject: "missing swaths, continent" };
  const pg = await checkPoles(await poles(date), g.dark);
  if (pg > GAP_OK) return { reject: "missing swaths, poles" };

  const notes = [sunNote(date, src.espenak, g.dark)];
  const ice = iceNote(date, src.ice);
  if (ice) notes.push(ice);
  notes.push(
    place.kind === "storm"
      ? stormNote(place.s, place.label, namedOn(date, src.storms))
      : regionNote(place.r, date),
  );
  for (const n of notes) {
    const bad = noteProblems(n.text);
    if (bad.length) return { reject: `note: ${bad.join(", ")}: ${n.text}` };
  }
  return {
    date,
    clues: [
      { label: "Both poles", view: "poles" },
      { label: continent.label, box: continent.box },
      { label: place.label, box: place.box },
    ],
    notes,
    place: place.kind,
    storm: place.kind === "storm" ? place.s.wind : 0,
    gaps: g.gap,
  };
}

/** A hand-picked day: its own close-ups and notes, through the same checks. */
async function planHand(day) {
  const g = await checkGlobe(day.date);
  const problems = [];
  if (g.gap > GAP_OK) problems.push(`whole Earth ${(g.gap * 100).toFixed(3)}%`);
  for (const c of day.clues.slice(1)) {
    const k = await checkBox(await box(c.box, day.date), c.box, g.dark);
    if (k.gap > GAP_OK)
      problems.push(`${c.label} ${(k.gap * 100).toFixed(3)}%`);
  }
  const pg = await checkPoles(await poles(day.date), g.dark);
  if (pg > GAP_OK) problems.push(`poles ${(pg * 100).toFixed(3)}%`);
  for (const n of day.notes) {
    const bad = noteProblems(n.text);
    if (bad.length) problems.push(`note: ${bad.join(", ")}: ${n.text}`);
  }
  return { date: day.date, clues: day.clues, notes: day.notes, problems };
}

/* ------------------------------------------------------------- picking */

const doy = (date) => daysBetween(`${date.slice(0, 4)}-01-01`, date);
const yearDays = (y) => {
  const out = [];
  for (let d = `${y}-01-01`; d.startsWith(String(y)); d = addDays(d, 1))
    if (!d.endsWith("-02-29") && d >= FIRST_DAY) out.push(d);
  return out;
};

/** mulberry32, so a pick is the same every run. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rejects = {};
function rejected(set, date, reason) {
  const key = reason.startsWith("note:")
    ? "note failed the copy check"
    : reason;
  rejects[set] ??= {};
  rejects[set][key] ??= [];
  rejects[set][key].push(date);
}

/**
 * Daily days spread round the year: one for each of `n` even slots, the
 * clean day nearest the slot's middle in either year (a strong storm wins
 * a tie), then dealt in an order that jumps about a season between lists.
 */
async function pickDaily(n, src, source, more) {
  const taken = new Set([...source.days.map((d) => d.date), ...more.days]);
  const byDoy = new Map();
  for (const y of DAILY_YEARS)
    for (const d of yearDays(y)) {
      if (taken.has(d)) continue;
      const k = doy(d);
      if (!byDoy.has(k)) byDoy.set(k, []);
      byDoy.get(k).push(d);
    }
  const handDoys = source.days.map((d) => doy(d.date));
  const picks = [];
  for (let i = 0; i < n; i++) {
    const target = Math.round(((i + 0.5) * 365) / n);
    let got = null;
    for (let off = 0; off <= 6 && !got; off++) {
      const tries = [];
      for (const k of off ? [target - off, target + off] : [target]) {
        const kk = ((k % 365) + 365) % 365;
        // A hand day's date already plays; keep a new one off its week.
        if (handDoys.some((h) => Math.abs(h - kk) <= 3)) continue;
        for (const d of byDoy.get(kk) ?? []) tries.push(d);
      }
      const plans = [];
      for (const d of tries) {
        if (picks.some((p) => p.date === d)) continue;
        const p = await planAuto(d, src);
        if (p.reject) rejected("daily", d, p.reject);
        else plans.push(p);
      }
      plans.sort((a, b) => b.storm - a.storm);
      got = plans[0] ?? null;
    }
    if (got) picks.push(got);
    else console.warn(`  no clean day near day ${target} of the year`);
    if ((i + 1) % 10 === 0) console.log(`  picked ${picks.length} of ${n}`);
  }
  // Deal them a season apart: step through the slots by a stride near 3/10
  // of the year that shares no factor with the count.
  const m = picks.length;
  let stride = Math.round(m * 0.3);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  while (gcd(stride, m) !== 1) stride++;
  const order = Array.from({ length: m }, (_, k) => picks[(k * stride) % m]);
  for (const p of order) source.days.push({ date: p.date });
  writeFileSync(DAYS, `${JSON.stringify(source, null, 2)}\n`);
  console.log(`added ${m} daily days`);
}

/**
 * Swap each computed daily day that no longer passes (after a check got
 * stricter) for the passing day nearest it in the year, in its place in the
 * list. Days the list has already reached are never touched.
 */
async function repairDaily(src, source, more) {
  const reached =
    daysBetween(source.epoch, new Date().toISOString().slice(0, 10)) + 1;
  const taken = new Set([...source.days.map((d) => d.date), ...more.days]);
  for (const [i, day] of source.days.entries()) {
    if (day.notes) continue;
    const p = await planAuto(day.date, src);
    if (!p.reject) continue;
    if (i < reached)
      throw new Error(
        `daily day ${i + 1}, ${day.date} has played and fails: ${p.reject}`,
      );
    const k = doy(day.date);
    let got = null;
    for (let off = 1; off <= 10 && !got; off++) {
      for (const kk of [k - off, k + off]) {
        for (const y of DAILY_YEARS) {
          const d = addDays(`${y}-01-01`, ((kk % 365) + 365) % 365);
          if (taken.has(d) || d.endsWith("-02-29")) continue;
          const q = await planAuto(d, src);
          if (!q.reject) {
            got = d;
            break;
          }
        }
        if (got) break;
      }
    }
    if (!got) throw new Error(`no day to swap for ${day.date}`);
    console.log(
      `  daily day ${i + 1}: ${day.date} (${p.reject}) is now ${got}`,
    );
    taken.add(got);
    source.days[i] = { date: got };
  }
  writeFileSync(DAYS, `${JSON.stringify(source, null, 2)}\n`);
}

/**
 * The same for the More pool, before it ships: each day that no longer
 * passes gives its place in the list to the passing day nearest it in the
 * year. Once the pool is live, grow it with --pick-more instead.
 */
async function repairMore(src, source, more) {
  const taken = new Set([...source.days.map((d) => d.date), ...more.days]);
  for (const [i, date] of more.days.entries()) {
    const p = await planAuto(date, src);
    if (!p.reject) continue;
    const k = doy(date);
    let got = null;
    for (let off = 0; off <= 10 && !got; off++) {
      for (const kk of off ? [k - off, k + off] : [k]) {
        for (const y of MORE_YEARS) {
          const d = addDays(`${y}-01-01`, ((kk % 365) + 365) % 365);
          if (taken.has(d) || d.endsWith("-02-29") || d < FIRST_DAY) continue;
          if (!(await planAuto(d, src)).reject) {
            got = d;
            break;
          }
        }
        if (got) break;
      }
    }
    if (!got) throw new Error(`no day to swap for More ${date}`);
    console.log(`  More day ${i}: ${date} (${p.reject}) is now ${got}`);
    taken.add(got);
    more.days[i] = got;
  }
  writeFileSync(MORE, `${JSON.stringify(more, null, 2)}\n`);
}

/**
 * More days, as even round the year as the clean days allow: a pass over
 * every day of the year takes one day from a year not used for it yet,
 * until the pool holds `n`.
 */
async function pickMore(n, src, source, more) {
  const taken = new Set([...source.days.map((d) => d.date), ...more.days]);
  const rand = seeded(20261128);
  const byDoy = new Map();
  for (const y of MORE_YEARS)
    for (const d of yearDays(y)) {
      if (taken.has(d)) continue;
      const k = doy(d);
      if (!byDoy.has(k)) byDoy.set(k, []);
      byDoy.get(k).push(d);
    }
  for (const list of byDoy.values()) list.sort(() => rand() - 0.5);
  // Plan the next few candidates while one is checked, so the pictures
  // download while the last ones are measured.
  const ahead = (k) => {
    for (let j = 1; j <= 3; j++) {
      const next = byDoy.get((k + j) % 365);
      if (next?.length) void planAuto(next[0], src).catch(() => {});
    }
  };
  const added = [];
  let pass = 0;
  while (more.days.length + added.length < n && pass < MORE_YEARS.length) {
    let any = false;
    for (let k = 0; k < 365; k++) {
      if (more.days.length + added.length >= n) break;
      const list = byDoy.get(k) ?? [];
      ahead(k);
      while (list.length) {
        const d = list.shift();
        const p = await planAuto(d, src);
        if (p.reject) {
          rejected("more", d, p.reject);
          continue;
        }
        added.push(d);
        any = true;
        break;
      }
    }
    pass++;
    console.log(
      `  pass ${pass}: ${more.days.length + added.length} in the pool, ${fetched} fetched`,
    );
    if (!any) break;
  }
  more.days.push(...added.sort());
  writeFileSync(MORE, `${JSON.stringify(more, null, 2)}\n`);
  console.log(`added ${added.length} More days`);
}

/* ------------------------------------------------------------ building */

const written = new Set();
/** Encodes run a few at a time; `settle()` waits for the lot. */
const running = new Set();
const ENCODERS = 6;
/**
 * What each picture was made from, kept beside the cache (never in the
 * folders that ship): a close-up whose box changed gets made again, one
 * that didn't is left alone.
 */
const MANIFEST = join(HOME, "made.json");
const made = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, "utf8"))
  : {};
async function encode(buf, path, size, what) {
  written.add(path);
  const key = `${what} ${size.w}x${size.h} q${size.q}`;
  if (!FRESH && existsSync(path) && made[path] === key) return;
  made[path] = key;
  while (running.size >= ENCODERS) await Promise.race(running);
  mkdirSync(dirname(path), { recursive: true });
  // Effort 2 is as sharp as 7 at this size and quality, and 30 times faster.
  const job = sharp(buf)
    .resize(size.w, size.h, { fit: "fill", kernel: "lanczos3" })
    .avif({ quality: size.q, effort: 2 })
    .toFile(path)
    .finally(() => running.delete(job));
  running.add(job);
}
async function settle() {
  await Promise.all([...running]);
  writeFileSync(MANIFEST, `${JSON.stringify(made)}\n`);
}

/** Remove what this run didn't write, so a folder holds exactly the set. */
function prune(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) {
      prune(p);
      if (!readdirSync(p).length) rmSync(p, { recursive: true });
    } else if (!written.has(p)) unlinkSync(p);
  }
}

function weigh(dir) {
  let bytes = 0;
  let files = 0;
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      const s = statSync(p);
      if (s.isDirectory()) walk(p);
      else {
        bytes += s.size;
        files++;
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return { bytes, files };
}

/**
 * A picture's file name: 12 hex of a salted hash of its date and kind
 * ("earth", "c1" to "c3", "frame-l", "frame-s", "howto").
 */
const picId = (date, kind) =>
  createHash("sha256")
    .update(`${PIC_SALT}|${date}|${kind}`)
    .digest("hex")
    .slice(0, 12);

/** A year's weekly pictures from January 1, each the cleanest day within four. */
async function frames(year, out) {
  const list = [];
  for (let k = 0; k < 53; k++) {
    const want = addDays(`${year}-01-01`, 7 * k);
    if (Number(want.slice(0, 4)) !== year) break;
    let best = null;
    for (const nudge of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
      const date = addDays(want, nudge);
      if (Number(date.slice(0, 4)) !== year || date < FIRST_DAY) continue;
      if (list.includes(date)) continue;
      const g = await checkGlobe(date);
      if (!best || g.gap < best.gap) best = { ...g, date };
      if (g.gap <= GAP_OK) break;
    }
    if (!best || best.gap > GAP_OK) {
      // The scrub holds the weeks either side a little longer instead.
      console.warn(`  frames ${want}: left out, no clean day within four`);
      continue;
    }
    const l = picId(best.date, "frame-l");
    const sm = picId(best.date, "frame-s");
    await encode(
      best.buf,
      join(out, "frames", `${l}.avif`),
      FL,
      `globe ${best.date}`,
    );
    await encode(
      best.buf,
      join(out, "frames", `${sm}.avif`),
      FS,
      `globe ${best.date}`,
    );
    list.push({ date: best.date, l, s: sm });
  }
  return list;
}

async function render(r, out) {
  const date = r.date;
  await encode(
    await globe(date),
    join(out, "day", `${picId(date, "earth")}.avif`),
    PIC,
    `globe ${date}`,
  );
  for (let i = 0; i < r.clues.length; i++) {
    const c = r.clues[i];
    const buf = c.view === "poles" ? await poles(date) : await box(c.box, date);
    const what =
      c.view === "poles" ? `poles ${date}` : `box ${c.box.join(",")} ${date}`;
    await encode(
      buf,
      join(out, "day", `${picId(date, `c${i + 1}`)}.avif`),
      PIC,
      what,
    );
  }
}

const slim = (r) => ({
  date: r.date,
  // The whole Earth's picture, then each close-up's, by id.
  pics: ["earth", "c1", "c2", "c3"].map((k) => picId(r.date, k)),
  clues: r.clues.map((c) =>
    c.view === "poles"
      ? { label: c.label, view: "poles" }
      : { label: c.label, box: c.box },
  ),
  notes: r.notes.map((n) => ({ text: n.text, source: n.source, url: n.url })),
});

async function buildDaily(src, source) {
  const rounds = [];
  const problems = [];
  const failed = [];
  for (const [i, day] of source.days.entries()) {
    if (day.notes) {
      const p = await planHand(day);
      if (p.problems.length)
        problems.push(`${day.date} (hand): ${p.problems.join("; ")}`);
      rounds.push(p);
    } else {
      const p = await planAuto(day.date, src);
      // A listed day must keep its place, or every later list moves.
      if (p.reject) failed.push(`daily day ${i + 1}, ${day.date}: ${p.reject}`);
      rounds.push(p);
    }
    if ((i + 1) % 20 === 0)
      console.log(`  daily ${i + 1} of ${source.days.length}`);
  }
  if (failed.length)
    throw new Error(`days that no longer pass:\n${failed.join("\n")}`);
  if (problems.length) {
    console.warn(
      "hand days that fail an automatic check (kept, see the report):",
    );
    for (const p of problems) console.warn(`  ${p}`);
  }
  for (const r of rounds) await render(r, PUB);
  const years = [
    ...new Set(rounds.map((r) => Number(r.date.slice(0, 4)))),
  ].sort();
  const fr = {};
  for (const y of years) fr[y] = await frames(y, PUB);
  const howto = [];
  for (const date of source.howto) {
    const g = await checkGlobe(date);
    if (g.gap > GAP_OK)
      throw new Error(`How to play ${date} has missing swaths`);
    const id = picId(date, "howto");
    await encode(
      g.buf,
      join(PUB, "howto", `${id}.avif`),
      HOWTO,
      `globe ${date}`,
    );
    howto.push({ date, id });
  }
  await settle();
  // Older versions in public/ are dead weight once this one is written.
  for (const f of readdirSync(PUB_ROOT))
    if (f !== VERSION) rmSync(join(PUB_ROOT, f), { recursive: true });
  prune(PUB);
  const w = weigh(PUB_ROOT);
  if (w.bytes > BUDGET.bytes || w.files > BUDGET.files) {
    throw new Error(
      `public/earth-day is ${(w.bytes / 1e6).toFixed(1)} MB in ${w.files} files, past the puzzle's ${BUDGET.bytes / 1e6} MB and ${BUDGET.files} files`,
    );
  }
  writeFileSync(
    OUT_DAILY,
    `${JSON.stringify(
      {
        built: new Date().toISOString().slice(0, 10),
        version: VERSION,
        epoch: source.epoch,
        layer: LAYER,
        credit: CREDIT,
        frames: fr,
        howto,
        rounds: rounds.map(slim),
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `daily: ${rounds.length} rounds, ${w.files} pictures, ${(w.bytes / 1e6).toFixed(2)} MB in public/earth-day/${VERSION}`,
  );
  return { rounds, problems, weight: w };
}

async function buildMore(src, more) {
  const rounds = [];
  const failed = [];
  for (const [i, date] of more.days.entries()) {
    const p = await planAuto(date, src);
    if (p.reject) {
      failed.push(`More day ${i}, ${date}: ${p.reject}`);
      continue;
    }
    rounds.push(p);
    await render(p, MORE_OUT);
    if ((i + 1) % 50 === 0)
      console.log(`  More ${i + 1} of ${more.days.length}, ${fetched} fetched`);
  }
  if (failed.length)
    throw new Error(`days that no longer pass:\n${failed.join("\n")}`);
  const years = [
    ...new Set(rounds.map((r) => Number(r.date.slice(0, 4)))),
  ].sort();
  const fr = {};
  for (const y of years) fr[y] = await frames(y, MORE_OUT);
  await settle();
  prune(MORE_OUT);
  const w = weigh(MORE_OUT);
  writeFileSync(
    OUT_MORE,
    `${JSON.stringify({
      built: new Date().toISOString().slice(0, 10),
      version: MORE_VERSION,
      frames: fr,
      rounds: rounds.map(slim),
    })}\n`,
  );
  console.log(
    `More: ${rounds.length} rounds, ${w.files} pictures, ${(w.bytes / 1e6).toFixed(1)} MB in ${MORE_OUT}`,
  );
  return { rounds, weight: w };
}

/* ----------------------------------------------------------------- main */

function checkSource(source, more) {
  const seen = new Set();
  for (const day of source.days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date))
      throw new Error(`bad date ${day.date}`);
    if (seen.has(day.date)) throw new Error(`${day.date} is in twice`);
    seen.add(day.date);
    if (!day.notes) continue;
    if (day.clues.length !== 3)
      throw new Error(`${day.date}: three close-ups, please`);
    if (day.clues[0].view !== "poles")
      throw new Error(`${day.date}: the first close-up is the poles`);
    for (const c of day.clues.slice(1)) {
      const [s, w, n, e] = c.box;
      if (Math.abs((e - w) / (n - s) - 2) > 0.001)
        throw new Error(`${day.date}: ${c.label} isn't twice as wide as tall`);
    }
    if (day.notes.length < 2 || day.notes.length > 3)
      throw new Error(`${day.date}: two or three notes`);
    for (const n of day.notes)
      if (!n.text || !n.source || !n.url)
        throw new Error(`${day.date}: a note needs text, source and url`);
  }
  const pool = new Set();
  for (const d of more.days) {
    if (pool.has(d)) throw new Error(`More: ${d} is in twice`);
    pool.add(d);
    // An extra must never spoil a daily round.
    if (seen.has(d)) throw new Error(`${d} is in both the daily set and More`);
  }
  for (const h of source.howto) {
    const y = Number(h.slice(0, 4));
    if (DAILY_YEARS.includes(y) || MORE_YEARS.includes(y))
      throw new Error(`How to play's ${h} is in a year rounds use`);
  }
}

async function main() {
  const source = JSON.parse(readFileSync(DAYS, "utf8"));
  const more = existsSync(MORE)
    ? JSON.parse(readFileSync(MORE, "utf8"))
    : { days: [] };
  checkSource(source, more);
  const src = await loadSources();
  const plan = args[args.indexOf("--plan") + 1];
  if (flag("--plan")) {
    console.log(JSON.stringify(await planAuto(plan, src), null, 2));
    return;
  }
  const onlyDaily = flag("--daily");
  const onlyMore = flag("--more");
  const pd = value("--pick-daily");
  const pm = value("--pick-more");
  if (pd) await pickDaily(pd, src, source, more);
  if (flag("--repair-daily")) await repairDaily(src, source, more);
  if (flag("--repair-more")) await repairMore(src, source, more);
  if (pm) await pickMore(pm, src, source, more);
  checkSource(source, more);
  const report = { built: new Date().toISOString() };
  if (!onlyMore) report.daily = await buildDaily(src, source);
  if (!onlyDaily && more.days.length) report.more = await buildMore(src, more);
  const summary = {
    built: report.built,
    rejects,
    daily: report.daily && {
      rounds: report.daily.rounds.length,
      handProblems: report.daily.problems,
      weight: report.daily.weight,
      places: count(report.daily.rounds),
    },
    more: report.more && {
      rounds: report.more.rounds.length,
      weight: report.more.weight,
      out: MORE_OUT,
      places: count(report.more.rounds),
    },
  };
  // One report per set, so building one doesn't overwrite the other's.
  mkdirSync(HOME, { recursive: true });
  const name = onlyMore
    ? "report-more.json"
    : onlyDaily
      ? "report-daily.json"
      : "report.json";
  writeFileSync(join(HOME, name), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(`report in ${join(HOME, name)}, ${fetched} fetched this run`);
}

function count(rounds) {
  const out = {};
  for (const r of rounds) {
    const k = r.place ?? "hand";
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
