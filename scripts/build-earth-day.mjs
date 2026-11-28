#!/usr/bin/env node
/**
 * Builds the pictures and the round data for One day on Earth, the daily
 * puzzle at /hobbies/earth-day/.
 *
 *   npm run build:earth-day
 *
 * The game shows the whole Earth as NOAA-20's VIIRS camera saw it on one day
 * and asks for the date. Every round is one entry in
 * scripts/earth-day-days.json: the date, its three close-ups (both poles, a
 * continent, one telling place, each a lat/lon box twice as wide as tall) and
 * two or three notes, each with the source it was checked against. Adding a
 * day is one entry there and a rerun.
 *
 * What it fetches: NASA GIBS WMS (no key), layer
 * VIIRS_NOAA20_CorrectedReflectance_TrueColor, true colour, never recoloured.
 * Equirectangular (EPSG:4326) for the whole Earth and the boxes, and the
 * Arctic and Antarctic polar stereographic grids (EPSG:3413, EPSG:3031) for
 * the poles. Imagery is NASA EOSDIS GIBS / Worldview: NASA imagery has no
 * copyright, and NASA asks for the credit, which the game's footnote gives.
 * The notes' facts come from the sources listed with each one (NSIDC, NHC
 * Tropical Cyclone Reports, Fred Espenak's solstice and equinox table, NASA
 * Earth Observatory, IMD); only the facts are used, none of their text.
 *
 * What it writes:
 *
 *   public/earth-day/<VERSION>/day/<date>-{l,s}.webp       the whole Earth
 *   public/earth-day/<VERSION>/day/<date>-c<n>-{l,s}.webp  the close-ups
 *   public/earth-day/<VERSION>/frames/<date>-{l,s}.webp    a year's weeks
 *   public/earth-day/<VERSION>/howto/<date>.webp           How to play
 *   src/lib/hobbies/earth-day.json                         the rounds
 *
 * `l` is 640 x 320, which the view draws at up to 3 CSS px a pixel on a
 * 2,560 px screen (about 600 pixels across), and `s` is 320 x 160 for a
 * phone's view (about 250). The weekly frames' `l` is 512 x 256.
 * Each year a round falls in gets one picture a week from January 1, and
 * every round in that year shares them for the answer's scrub. When a week's
 * day has missing swaths (black blocks between 50 S and 50 N) the nearest
 * clean day within four is used and recorded, and a week with none clean is
 * left out.
 *
 * `/earth-day/*` is served immutable, so bump VERSION whenever any picture
 * changes. Responses are cached in .cache/earth-day/gibs/, so a rerun only
 * fetches what's new. About one request a second, with a widening pause on
 * a retry.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = "v1";
const LAYER = "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
const UA =
  "trumanbrown.com earth-day builder (one request a second; github.com/TrumanBrown/photography-website)";
const SOURCE = join(root, "scripts/earth-day-days.json");
const OUT_JSON = join(root, "src/lib/hobbies/earth-day.json");
const PUB = join(root, "public/earth-day", VERSION);
const CACHE = join(root, ".cache/earth-day/gibs");
/** The full extent of GIBS's polar grids, in metres. */
const POLAR = 4194304;
const L = { w: 640, h: 320, q: 82 };
const S = { w: 320, h: 160, q: 78 };
/**
 * The weekly frames flash past in the scrub and give way to the day itself,
 * so they're a little smaller (drawn up 1.2 times at most) and lighter.
 */
const FL = { w: 512, h: 256, q: 72 };
const FS = { w: 320, h: 160, q: 70 };
/** Missing swaths allowed between 50 S and 50 N before trying another day. */
const GAP_OK = 0.002;

const source = JSON.parse(readFileSync(SOURCE, "utf8"));

let last = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchCached(url, name) {
  const path = join(CACHE, name);
  if (existsSync(path)) return readFileSync(path);
  mkdirSync(CACHE, { recursive: true });
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = 1000 - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      const type = res.headers.get("content-type") || "";
      if (!res.ok || !type.startsWith("image/")) {
        throw new Error(
          `${res.status} ${type} ${(await res.text()).slice(0, 200)}`,
        );
      }
      const body = Buffer.from(await res.arrayBuffer());
      writeFileSync(path, body);
      return body;
    } catch (error) {
      console.warn(`  retry ${name}: ${error.message}`);
      await sleep(2000 * (attempt + 1) ** 2);
    }
  }
  throw new Error(`failed: ${url}`);
}

const ENDPOINT = {
  "EPSG:4326": "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi",
  "EPSG:3413": "https://gibs.earthdata.nasa.gov/wms/epsg3413/best/wms.cgi",
  "EPSG:3031": "https://gibs.earthdata.nasa.gov/wms/epsg3031/best/wms.cgi",
};

/** One GIBS WMS picture as a PNG-free raw buffer (JPEG from GIBS). */
function wms(crs, bbox, w, h, date) {
  const b = bbox.join(",");
  const url =
    `${ENDPOINT[crs]}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${LAYER}` +
    `&CRS=${crs}&BBOX=${b}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/jpeg&TIME=${date}`;
  const name = `${crs.replace(":", "")}_${bbox.join("_")}_${w}x${h}_${date}.jpg`;
  return fetchCached(url, name);
}

/** The whole Earth that day, 1280 x 640 from GIBS. WMS 1.3.0 in 4326 is lat,lon. */
const globe = (date) => wms("EPSG:4326", [-90, -180, 90, 180], 1280, 640, date);

/** A box [south, west, north, east], 1280 x 640 from GIBS. */
const box = (b, date) => wms("EPSG:4326", b, 1280, 640, date);

/** Both poles side by side, north on the left, 1280 x 640. */
async function poles(date) {
  const ext = [-POLAR, -POLAR, POLAR, POLAR];
  const [n, s] = await Promise.all([
    wms("EPSG:3413", ext, 640, 640, date),
    wms("EPSG:3031", ext, 640, 640, date),
  ]);
  return sharp({
    create: { width: 1280, height: 640, channels: 3, background: "#000" },
  })
    .composite([
      { input: n, left: 0, top: 0 },
      { input: s, left: 640, top: 0 },
    ])
    .png()
    .toBuffer();
}

/** Share of near-black pixels between 50 S and 50 N: missing swaths, not polar night. */
async function gapShare(jpeg) {
  const { data, info } = await sharp(jpeg)
    .extract({
      left: 0,
      top: Math.round((640 * 40) / 180),
      width: 1280,
      height: Math.round((640 * 100) / 180),
    })
    .raw()
    .toBuffer({ resolveWithObject: true });
  let dark = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i] < 6 && data[i + 1] < 6 && data[i + 2] < 6) dark++;
  }
  return dark / (data.length / info.channels);
}

async function save(buf, path, size, q) {
  mkdirSync(dirname(path), { recursive: true });
  await sharp(buf)
    .resize(size.w, size.h, { fit: "fill", kernel: "lanczos3" })
    .webp({ quality: q, effort: 6, smartSubsample: true })
    .toFile(path);
}

async function both(buf, base, big = L, small = S) {
  await save(buf, `${base}-l.webp`, big, big.q);
  await save(buf, `${base}-s.webp`, small, small.q);
}

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (date, n) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

function checkSource() {
  const seen = new Set();
  for (const day of source.days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date))
      throw new Error(`bad date ${day.date}`);
    if (seen.has(day.date)) throw new Error(`${day.date} is in twice`);
    seen.add(day.date);
    if (day.clues.length !== 3)
      throw new Error(`${day.date}: three close-ups, please`);
    if (day.clues[0].view !== "poles")
      throw new Error(`${day.date}: the first close-up is the poles`);
    for (const c of day.clues.slice(1)) {
      const [s, w, n, e] = c.box;
      if (Math.abs((e - w) / (n - s) - 2) > 0.001) {
        throw new Error(`${day.date}: ${c.label} isn't twice as wide as tall`);
      }
    }
    if (day.notes.length < 2 || day.notes.length > 3)
      throw new Error(`${day.date}: two or three notes`);
    for (const n of day.notes) {
      if (!n.text || !n.source || !n.url)
        throw new Error(`${day.date}: a note needs text, source and url`);
    }
  }
}

async function main() {
  checkSource();
  rmSync(PUB, { recursive: true, force: true });
  const years = [
    ...new Set(source.days.map((d) => Number(d.date.slice(0, 4)))),
  ].sort();
  const frames = {};
  for (const year of years) {
    console.log(`frames ${year}`);
    frames[year] = [];
    for (let k = 0; k < 53; k++) {
      const want = addDays(`${year}-01-01`, 7 * k);
      if (Number(want.slice(0, 4)) !== year) break;
      let best = null;
      for (const nudge of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
        const date = addDays(want, nudge);
        if (Number(date.slice(0, 4)) !== year || frames[year].includes(date))
          continue;
        const img = await globe(date);
        const share = await gapShare(img);
        if (!best || share < best.share) best = { share, img, date };
        if (share <= GAP_OK) break;
      }
      if (best.share > GAP_OK) {
        // The scrub holds the weeks either side a little longer instead.
        console.warn(
          `  ${want}: left out, ${(best.share * 100).toFixed(2)}% missing at best`,
        );
        continue;
      }
      if (best.date !== want) console.log(`  ${want}: used ${best.date}`);
      await both(best.img, join(PUB, "frames", best.date), FL, FS);
      frames[year].push(best.date);
    }
  }

  const rounds = [];
  for (const day of source.days) {
    console.log(`day ${day.date}`);
    const img = await globe(day.date);
    const share = await gapShare(img);
    if (share > GAP_OK)
      console.warn(`  ${day.date} has ${(share * 100).toFixed(2)}% missing`);
    await both(img, join(PUB, "day", day.date));
    for (let i = 0; i < day.clues.length; i++) {
      const c = day.clues[i];
      const buf =
        c.view === "poles" ? await poles(day.date) : await box(c.box, day.date);
      await both(buf, join(PUB, "day", `${day.date}-c${i + 1}`));
    }
    rounds.push({
      date: day.date,
      clues: day.clues.map((c) =>
        c.view === "poles"
          ? { label: c.label, view: "poles" }
          : { label: c.label, box: c.box },
      ),
      notes: day.notes.map((n) => ({
        text: n.text,
        source: n.source,
        url: n.url,
      })),
    });
  }

  for (const date of source.howto) {
    const img = await globe(date);
    mkdirSync(join(PUB, "howto"), { recursive: true });
    await sharp(img)
      .resize(256, 128, { kernel: "lanczos3" })
      .webp({ quality: 80, effort: 6 })
      .toFile(join(PUB, "howto", `${date}.webp`));
  }

  const out = {
    built: new Date().toISOString().slice(0, 10),
    version: VERSION,
    epoch: source.epoch,
    layer: LAYER,
    credit: "NASA EOSDIS GIBS / Worldview",
    frames,
    howto: source.howto,
    rounds,
  };
  writeFileSync(OUT_JSON, `${JSON.stringify(out, null, 2)}\n`);

  let total = 0;
  let files = 0;
  const { readdirSync, statSync } = await import("node:fs");
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else {
        total += statSync(p).size;
        files++;
      }
    }
  };
  walk(PUB);
  console.log(
    `${rounds.length} rounds, ${files} pictures, ${(total / 1e6).toFixed(1)} MB in public/earth-day/${VERSION}`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
