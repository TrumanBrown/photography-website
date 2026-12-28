#!/usr/bin/env node
/**
 * Builds the puzzle data for the Day list island.
 *
 *   npm run build:day-list
 *
 * The game asks you to read a *community* rather than a single organism: six
 * species that were all recorded at one real place in one month, revealed from
 * the one that ranges widest around the place to the most local, so each line
 * narrows the map further.
 *
 * Accuracy rules, because this is aimed at people who know the species:
 *
 *  - Locations are real iNaturalist places with published boundaries, not
 *    arbitrary circles. The answer names the place and links to it.
 *  - Every clue is a research-grade record from that place in that month.
 *  - Each species is labelled native / introduced *for that place*,
 *    taken from iNaturalist's own establishment means. This matters: a
 *    Buff-tailed Bumble Bee in Tasmania is introduced, and presenting it as a
 *    native indicator would be wrong. iNaturalist flags each record against
 *    every place that contains it, and a stray listing somewhere (a user-made
 *    place that calls Mallards introduced) shouldn't outvote the rest. So the
 *    label goes with the majority of the place's own flagged records.
 *  - Endemic ("Found nowhere else") comes only from day-list-endemics.json,
 *    checked by hand against each article and the place's boundary, because
 *    iNaturalist's endemic flag means a whole country or state.
 *  - Facts come from day-list-facts.json, one sentence per species written
 *    from its Wikipedia article, and ship with the article link so a player
 *    can check them. A species without one gets the first sentence of its
 *    Wikipedia summary that isn't taxonomy, if that sentence is short enough,
 *    and the build lists it so a fact gets written.
 *  - Photos are openly licensed only, and the licence and photographer travel
 *    with the photo so the UI can credit them. CC BY and CC BY-NC both require
 *    attribution. Photos in day-list-photos.json are never used: mostly ones
 *    with a name or a caption written on them. Nor are photos from
 *    observations marked captive (checkCaptive).
 *  - Clue ordering uses each species' reach: the distance from the place
 *    that holds half of its research-grade records worldwide (see reachOf).
 *    Worldwide record counts used to order them, but a count measures how
 *    often a species is recorded, not where, so the first four lines were
 *    Mallards and House Sparrows that ruled out nothing (2026-11-24).
 *
 * Two sets come out of this. PLACES is the daily rotation, one list a day for
 * everyone. EXTRA_PLACES feeds "More lists", up to ten a day per player. They
 * never share a place, so playing extras can't spoil a future daily list.
 *
 *   npm run build:day-list                      rebuild every daily round
 *                                               -> day-list.json (don't: it
 *                                               changes rounds people have
 *                                               played. Use --append)
 *   npm run build:day-list -- --extra           extras -> day-list-extra.json
 *   npm run build:day-list -- --retag [--extra] refresh the native/introduced
 *                                               labels only, same species
 *   npm run build:day-list -- --facts [--extra] refresh the facts and their
 *                                               links only, same species
 *   npm run build:day-list -- --photos [--extra] swap any photo listed in
 *                                               day-list-photos.json or from
 *                                               a captive animal, same species
 *   npm run build:day-list -- --swap-bugs [--extra] bring every round over the
 *                                               limit of two insects or
 *                                               spiders back under it, and
 *                                               change nothing else
 *   npm run build:day-list -- --endemics [--extra] label endemic only what
 *                                               day-list-endemics.json lists,
 *                                               no network
 *   npm run build:day-list -- --append [--extra] [--batch N]
 *                                               keep every round already in
 *                                               the set and build only the new
 *                                               places, N at a time, onto the end
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nearNames, namedIn } from "./day-list-near.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const EXTRA = process.argv.includes("--extra");
const RETAG = process.argv.includes("--retag");
const FACTS = process.argv.includes("--facts");
const PHOTOS = process.argv.includes("--photos");
const SWAP_BUGS = process.argv.includes("--swap-bugs");
const ENDEMICS_ONLY = process.argv.includes("--endemics");
const APPEND = process.argv.includes("--append");
const BATCH = (() => {
  const i = process.argv.indexOf("--batch");
  return i > -1 ? Number(process.argv[i + 1]) : Infinity;
})();
const OUT = join(
  root,
  EXTRA
    ? "src/lib/hobbies/day-list-extra.json"
    : "src/lib/hobbies/day-list.json",
);
/** The written facts, by iNaturalist taxon id. */
const WRITTEN = JSON.parse(
  readFileSync(join(root, "src/lib/hobbies/day-list-facts.json"), "utf8"),
).facts;
/**
 * Photos never to use, by iNaturalist photo id, each with why: mostly a
 * photographer's name, a web address or a caption written on the photo,
 * which can give the place away as a credit line can (2026-11-26).
 */
const SKIPPED = JSON.parse(
  readFileSync(join(root, "src/lib/hobbies/day-list-photos.json"), "utf8"),
).skip;
/** "https://.../photos/64197228/medium.jpg" -> "64197228". */
const photoId = (url) => (/\/photos\/(\d+)\//.exec(url) || [])[1] || "";
/** Species checked by hand as living nowhere else, by "placeId:taxonId". */
const ENDEMICS = JSON.parse(
  readFileSync(join(root, "src/lib/hobbies/day-list-endemics.json"), "utf8"),
).endemic;

/** Responses and counts are cached so a rerun doesn't cost another hour. */
const CACHE_DIR = join(root, ".cache/day-list");
const CACHE_DAYS = 7;

const UA = {
  "User-Agent": "trumanbrown.com day-list builder (+https://trumanbrown.com)",
  Accept: "application/json",
};

/**
 * iNaturalist asks for no more than one request a second. The gap is counted
 * from when each request starts, so a survey can have a few in flight. When
 * the API answers 429 (too many, which other tools on the same network can
 * cause too) the gap widens, and it narrows back slowly as calls go through.
 * Its cap is per network, so when another builder shares the connection,
 * set INAT_GAP_MS=3000 and the two together stay under it.
 */
const THROTTLE = Number(process.env.INAT_GAP_MS || 1100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let gap = THROTTLE;
let nextTurn = 0;
let fine = 0;
/** Requests that reached iNaturalist this run, and 429s in a row. */
let calls = 0;
let refusals = 0;
async function turn() {
  const now = Date.now();
  const at = Math.max(now, nextTurn);
  nextTurn = at + gap;
  if (at > now) await sleep(at - now);
}
function slowDown() {
  gap = Math.min(Math.max(3000, THROTTLE * 2), Math.round(gap * 1.5));
  fine = 0;
  nextTurn = Date.now() + 15_000;
}
function wentThrough() {
  if (++fine >= 20 && gap > THROTTLE) {
    gap = Math.max(THROTTLE, Math.round(gap * 0.85));
    fine = 0;
  }
}

/**
 * Photo hosts to take clue photos from. The page reads each photo's pixels
 * for its ring colour, so it loads them with CORS, and only the open-data
 * bucket sends a CORS header: a photo from static.inaturalist.org (also in
 * the CSP) wouldn't load at all.
 */
const PHOTO_HOSTS = ["https://inaturalist-open-data.s3.amazonaws.com/"];

/** Licences that permit republication with credit. No rights-reserved photos. */
const OPEN_LICENCES = new Map([
  ["cc0", "CC0"],
  ["cc-by", "CC BY"],
  ["cc-by-sa", "CC BY-SA"],
  ["cc-by-nc", "CC BY-NC"],
  ["cc-by-nc-sa", "CC BY-NC-SA"],
  ["cc-by-nd", "CC BY-ND"],
  ["cc-by-nc-nd", "CC BY-NC-ND"],
]);

/**
 * The places, in scripts/day-list-places.json: `daily` is the daily rotation,
 * `extra` the More lists pool. Each is a real iNaturalist place ID, resolved
 * and data-checked with scripts/resolve-day-list-places.mjs, and a month,
 * the one when that place is busiest with research-grade records, which is
 * also when somebody would realistically have been out keeping a list.
 *
 * `label` and `region` are set there rather than taken from the API because
 * some official place names are unusable in a reveal ("RB ESP 04. Reserva de
 * la Biosfera Donana. Andalucia. Espana."). The place id still anchors every
 * query, so the data stays exactly as authoritative.
 *
 * The daily list plays its rounds in order from its launch day, so a new
 * daily place goes on the end and every earlier day keeps its round. Places
 * right next to a place in the other set (Jasper beside Banff, Hawaii
 * Volcanoes beside Haleakala) are left out, because their lists would give
 * that one away; see checkSpacing.
 */
const { daily: PLACES, extra: EXTRA_PLACES } = JSON.parse(
  readFileSync(join(root, "scripts/day-list-places.json"), "utf8"),
);

{
  const daily = new Set(PLACES.map((p) => p.id));
  const shared = EXTRA_PLACES.filter((p) => daily.has(p.id));
  if (shared.length) {
    throw new Error(
      `Daily and extra sets share ${shared.map((p) => p.label).join(", ")}; an extra list would spoil a daily one.`,
    );
  }
}

/**
 * A full build is well over a thousand requests, so a dropped socket or a
 * momentary 503 is a matter of when, not if. Retry with a widening pause rather
 * than throwing away twenty minutes of work.
 *
 * Every response is kept on disk by its URL (CACHE_DIR/http) for CACHE_DAYS,
 * so a rerun, a retune of the bands or a build in batches doesn't ask
 * iNaturalist again for what it already answered.
 */
async function api(path, params = {}, attempt = 1) {
  const q = new URLSearchParams(params);
  const url = `https://api.inaturalist.org/v1/${path}${q.toString() ? `?${q}` : ""}`;
  const file = join(
    CACHE_DIR,
    "http",
    `${createHash("sha1").update(url).digest("hex")}.json`,
  );
  if (existsSync(file)) {
    const cached = JSON.parse(readFileSync(file, "utf8"));
    const age = (Date.now() - Date.parse(cached.fetched)) / 86_400_000;
    if (age < CACHE_DAYS) return cached.body;
  }
  try {
    await turn();
    calls++;
    const res = await fetch(url, { headers: UA });
    if (res.status !== 429) refusals = 0;
    if (res.status === 429) {
      // Three in a row means the network's cap is spent: stop rather than
      // wait it out, and let the next run start from the cache (2026-11-29).
      if (++refusals >= 3) {
        console.error(`Three 429s in a row after ${calls} requests; stopping.`);
        process.exit(2);
      }
      slowDown();
      console.error(
        `429 from iNaturalist on ${path}, now ${gap} ms between requests`,
      );
    }
    if (res.status === 429 || res.status >= 500) {
      throw new Error(`${path} HTTP ${res.status}`);
    }
    if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
    wentThrough();
    const body = await res.json();
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ url, fetched: new Date().toISOString(), body }),
    );
    return body;
  } catch (error) {
    // A 429 is iNaturalist asking to wait, not a failure, so it gets more
    // tries than a dropped socket does.
    const busy = String(error?.message).endsWith("429");
    if (attempt >= (busy ? 12 : 6)) throw error;
    await sleep(THROTTLE * attempt * 3);
    return api(path, params, attempt + 1);
  }
}

function stripHtml(value) {
  // Strip until nothing's left, so a tag split by another tag can't survive.
  let text = String(value || "");
  for (let previous = ""; previous !== text;) {
    previous = text;
    text = text.replace(/<[^>]*>/g, "");
  }
  return text.replace(/\s+/g, " ").trim();
}

// A sentence about classification rather than the animal: "is a species of
// moth in the family ...", "was described by ...".
const TAXONOMY =
  /\b(?:is|was|are) (?:a|an|the) (?:\w+ )?(?:species|genus|subspecies) of\b|\bdescribed by\b|\bfamily [A-Z]/;
// Words a period can follow without ending the sentence: an initial ("P.
// aethiopicus"), a dotted short form ("U.S.") or a common abbreviation.
const ABBREVIATION =
  /(?:^|[\s(])(?:[A-Za-z]|(?:[A-Za-z]\.)+[A-Za-z]|approx|ca|cf|etc|var|subsp|ssp|spp?|vs|St|Mt|Mr|Mrs|Ms|Dr|Jr|Sr|No|Fr|Ft)$/;
const MAX_FACT_WORDS = 25;

/** Split text into sentences, without breaking at an abbreviation. */
function sentences(text) {
  const out = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?]['")\]]*\s+(?=["'(]?[A-Z0-9])/g)) {
    const before = text.slice(start, match.index);
    if (match[0][0] === "." && ABBREVIATION.test(before)) continue;
    out.push(text.slice(start, match.index + match[0].trimEnd().length));
    start = match.index + match[0].length;
  }
  out.push(text.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

/**
 * A fact from a Wikipedia summary, for a species with no written one: the
 * first sentence that isn't taxonomy, or nothing when that sentence runs
 * over 25 words or stops at an abbreviation or "...".
 */
function factFrom(summary) {
  const sentence = sentences(stripHtml(summary)).find((s) => !TAXONOMY.test(s));
  if (!sentence) return "";
  if (sentence.split(/\s+/).length > MAX_FACT_WORDS) return "";
  if (/(\.\.\.|\u2026)$/.test(sentence)) return "";
  if (ABBREVIATION.test(sentence.slice(0, -1))) return "";
  return sentence;
}

/**
 * The fact and link for a species: the written one, else from Wikipedia.
 * Without a taxon (--facts on a written species), the link it has stays.
 */
function factFor(id, taxon, link = "") {
  const written = WRITTEN[String(id)];
  const wiki = taxon ? wikiUrl(taxon.wikipedia_url) : link;
  // More lists show a fact only where one was written and checked, so a
  // species new to them shows none rather than a summary nobody read.
  if (!written) {
    return { fact: EXTRA ? "" : factFrom(taxon?.wikipedia_summary), wiki };
  }
  return { fact: written.fact, wiki: written.wiki ?? wiki };
}

/** Species on the daily board that still need a fact written. */
function unwritten(rounds) {
  if (EXTRA) return new Map();
  const missing = new Map();
  for (const round of rounds) {
    for (const clue of round.clues) {
      if (!WRITTEN[String(clue.id)]) missing.set(clue.id, clue.name);
    }
  }
  return missing;
}

function reportUnwritten(rounds) {
  const missing = unwritten(rounds);
  if (!missing.size) return;
  console.log(
    `\n${missing.size} species have no written fact in src/lib/hobbies/day-list-facts.json yet:`,
  );
  for (const [id, name] of missing) console.log(`  - ${id} ${name}`);
}

/**
 * iNaturalist returns Wikipedia URLs with raw spaces in the title, which do not
 * resolve. Normalise to underscores and force https.
 */
function wikiUrl(raw) {
  if (!raw) return "";
  const url = String(raw)
    .trim()
    .replace(/^http:/, "https:");
  const cut = url.indexOf("/wiki/");
  if (cut === -1) return url.includes(" ") ? url.replace(/ /g, "_") : url;
  const base = url.slice(0, cut + "/wiki/".length);
  const title = url.slice(cut + "/wiki/".length).replace(/ /g, "_");
  return base + title;
}

/**
 * The photos a taxon offers, its default first: the best-known species often
 * have an all-rights-reserved lead image, and dropping the clue over that
 * would gut the puzzle set.
 */
function photosOf(taxon) {
  return [
    taxon?.default_photo,
    ...(taxon?.taxon_photos || []).map((tp) => tp.photo),
  ].filter(Boolean);
}

async function usablePhoto(taxon) {
  const candidates = photosOf(taxon);
  await checkCaptive(candidates.map((photo) => photo.id));

  for (const photo of candidates) {
    if (!photo.url) continue;
    if (SKIPPED[String(photo.id)]) continue;
    if (CAPTIVE[String(photo.id)]) continue;
    const licence = OPEN_LICENCES.get(
      String(photo.license_code || "").toLowerCase(),
    );
    if (!licence) continue;
    // square -> medium is roughly 500px on the long edge.
    const url = photo.url.replace("/square.", "/medium.");
    if (!PHOTO_HOSTS.some((host) => url.startsWith(host))) continue;

    // iNaturalist's attribution string is wordy; keep the photographer's name.
    const raw = stripHtml(photo.attribution);
    const name = raw
      .replace(/^\(c\)\s*/i, "")
      .replace(/,?\s*(all|some) rights reserved.*$/i, "")
      .replace(/,?\s*uploaded by.*$/i, "")
      .trim();

    return {
      url,
      licence,
      by: name || "Unknown",
      source: photo.id ? `https://www.inaturalist.org/photos/${photo.id}` : "",
    };
  }
  return null;
}

function bboxOf(place) {
  const ring =
    place.bounding_box_geojson &&
    place.bounding_box_geojson.coordinates &&
    place.bounding_box_geojson.coordinates[0];
  if (!ring || ring.length < 4) return null;
  const lons = ring.map((c) => c[0]);
  const lats = ring.map((c) => c[1]);
  return {
    w: Math.min(...lons),
    e: Math.max(...lons),
    s: Math.min(...lats),
    n: Math.max(...lats),
  };
}

/** Research-grade records of these taxa in a place that carry `flag`. */
async function flaggedCounts(placeId, ids, flag) {
  const data = await api("observations/species_counts", {
    place_id: String(placeId),
    taxon_id: ids.join(","),
    quality_grade: "research",
    per_page: String(Math.max(ids.length * 2, 20)),
    [flag]: "true",
  });
  const counts = new Map();
  for (const row of data.results || []) counts.set(row.taxon.id, row.count);
  return counts;
}

/** The hand-checked endemics entry for a species at a place, or undefined. */
const endemicAt = (placeId, id) => ENDEMICS[`${placeId}:${id}`];

/** Give each clue its endemic label from day-list-endemics.json, or none. */
function labelEndemics(placeId, clues) {
  for (const clue of clues) {
    const entry = endemicAt(placeId, clue.id);
    if (entry) {
      clue.standing = "endemic";
      clue.endemicLabel = entry.label;
    } else {
      if (clue.standing === "endemic") clue.standing = "native";
      delete clue.endemicLabel;
    }
  }
}

/**
 * Native or introduced for each taxon, by majority of the place's own flagged
 * records. 175 native Mallard records in the Danube Delta outvote the 3 that
 * a stray listing calls introduced; all 11 Kookaburra records at Cradle
 * Mountain are introduced, because Tasmania lists them that way.
 *
 * Endemic comes only from day-list-endemics.json. iNaturalist flags a species
 * endemic to a whole country or state, so its flag called the koala and the
 * American alligator found nowhere else, wrong on 72 of 91 cards (2026-11-28).
 * Its flag is printed as a hint of what to check by hand.
 */
async function standings(placeId, ids, label = placeId) {
  const introduced = await flaggedCounts(placeId, ids, "introduced");
  const native = await flaggedCounts(placeId, ids, "native");
  const endemic = await flaggedCounts(placeId, ids, "endemic");
  const out = new Map();
  for (const id of ids) {
    const i = introduced.get(id) || 0;
    const n = native.get(id) || 0;
    const e = endemic.get(id) || 0;
    if (endemicAt(placeId, id)) {
      out.set(id, "endemic");
      continue;
    }
    const byHand = STANDING_BY_HAND[`${placeId}:${id}`];
    if (byHand) {
      out.set(id, byHand);
      continue;
    }
    if (i <= n && e > 0 && e * 2 >= n) {
      console.log(
        `  ${label}: iNaturalist flags taxon ${id} endemic here. Check its article and the place before adding it to day-list-endemics.json.`,
      );
    }
    out.set(id, i > n ? "introduced" : "native");
  }
  return out;
}

/**
 * Rings around the place, in km, about √2 apart. Each is one species_counts
 * call that counts every candidate at once.
 */
const RINGS = [
  25, 35, 50, 70, 100, 140, 200, 280, 400, 560, 800, 1100, 1600, 2200, 3200,
  4500, 6400,
];
/**
 * A species with at least 80% of its records within 4,500 km of the place
 * belongs to this part of the world. Mallards don't anywhere: from Olympic
 * National Park 58% are within 4,500 km, against 99% of American Robins.
 * 3,200 km was too tight for a place in a corner of its continent, where it
 * left out the robin and let the Mallard back in as the opener.
 */
const NEAR_KM = 4500;
const NEAR_SHARE = 0.8;
/** The fewest species with two local records a place can make a round from. */
const MIN_CANDIDATES = 30;
/**
 * Livestock, never a clue: iNaturalist lets a herd that roams free reach
 * research grade, and Lake Titicaca's first build drew the llama and the
 * alpaca (2026-11-29), the same mistake as the domestic horse and cat in
 * lesson 3. By taxon id.
 */
const DOMESTIC = new Set([121026, 319688]);
/**
 * Species never to use as a clue at one place, by place id, each with why.
 * Records there are real, but the card would send players to the wrong part
 * of the world (independent audit of lists 86 to 113, 2026-11-29).
 */
const EXCLUDED = {
  // Mariana monitor on Kosrae: Weijola et al. 2020 confine Varanus
  // tsukamotoi to the Marianas, about 2,000 km away.
  10594: [1127986],
  // Emu on the Chatham Islands: a feral flock from a failed farm, and as the
  // first card it points everyone at Australia.
  11507: [20504],
  // Atlantic mackerel at Forillon: every open photo is a caught or dead
  // fish, in a hand or on a counter (2026-11-29).
  112652: [118678],
  // More lists with no clean photo left (2026-11-29): Langtang's spotted
  // laughingthrush (every one has a photographer's credit), the Badlands'
  // Prionus fissicornis (pinned or studio specimens), Wichita's southern
  // plains crayfish (always in a hand).
  185014: [339831],
  72792: [228713],
  119679: [110536],
  // Warbling white-eye and chukar on Haleakala: both brought to Hawaii, and
  // their other records are in East Asia and the Mountain West (2026-12-28).
  56788: [980262, 846],
  // Muscovy duck on Barbados: the domestic form, with no wild birds there.
  10285: [7120],
};
/**
 * Native or introduced set by hand where iNaturalist's flags are wrong, by
 * "placeId:taxonId", each with its source. standings() uses these over the
 * flags, so --retag and a rebuild keep them.
 */
const STANDING_BY_HAND = {
  // Western spiny-tailed iguana on Isla Clarión: Mulcahy et al. 2025
  // (Ecology and Evolution, doi 10.1002/ece3.72366) date the population to
  // about 425,600 years ago and call it part of the island's native fauna.
  "55202:35306": "native",
};

/**
 * INAT_OPEN=1 reads the world and ring counts from the local copy of
 * iNaturalist's open data (~/.cache/puzzles/inat-open, or the folder it
 * names) through scripts/day-list-rings.py, one taxon at a time, instead of
 * 18 species_counts calls a place. It holds only records with an openly
 * licensed photo, so its counts are lower bounds, but reach is a share of a
 * species' own records and reads the same. The species list and the labels
 * still come from the API. Queries take the folder's lock, one at a time
 * across every builder on the machine, capped at 2 GB (2026-11-29).
 */
const INAT_OPEN = process.env.INAT_OPEN
  ? process.env.INAT_OPEN === "1"
    ? join(homedir(), ".cache/puzzles/inat-open")
    : process.env.INAT_OPEN
  : "";
function localRings(centre, ids) {
  const run = spawnSync(
    "flock",
    [
      join(INAT_OPEN, ".lock"),
      "python3",
      join(root, "scripts/day-list-rings.py"),
      join(INAT_OPEN, "inat.duckdb"),
      String(centre.lat),
      String(centre.lng),
      ids.join(","),
      RINGS.join(","),
    ],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: {
        ...process.env,
        PYTHONPATH: join(homedir(), ".cache/puzzles/pylib"),
      },
    },
  );
  if (run.status !== 0) {
    throw new Error(`local ring counts failed: ${run.stderr.slice(-300)}`);
  }
  return JSON.parse(run.stdout);
}

/**
 * Photos from observations marked captive, by photo id. A zoo or rescue
 * centre's animal says nothing about the place: the sun bear on Kaeng
 * Krachan's list was a captive bear at a bear centre in Borneo (2026-11-29).
 * The open data maps each photo to its observation (it has no captive flag
 * itself), and one observations call per hundred asks iNaturalist which are
 * marked captive. Answers are kept on disk for good. Without the local copy
 * the check is skipped with a warning, and the photos rely on the look by eye.
 */
const OPEN_DATA =
  INAT_OPEN ||
  (existsSync(join(homedir(), ".cache/puzzles/inat-open/inat.duckdb"))
    ? join(homedir(), ".cache/puzzles/inat-open")
    : "");
const CAPTIVE_FILE = join(CACHE_DIR, "captive-photos.json");
const CAPTIVE = existsSync(CAPTIVE_FILE)
  ? JSON.parse(readFileSync(CAPTIVE_FILE, "utf8"))
  : {};
/** Photos the open data doesn't hold, asked about once a run. */
const UNMAPPED = new Set();
async function checkCaptive(ids) {
  const want = [...new Set(ids.map(String))].filter(
    (id) => /^\d+$/.test(id) && !(id in CAPTIVE) && !UNMAPPED.has(id),
  );
  if (!want.length) return;
  if (!OPEN_DATA) {
    if (!UNMAPPED.has("warned")) {
      console.warn(
        "No local open data, so photos aren't checked for captive animals.",
      );
    }
    UNMAPPED.add("warned");
    return;
  }
  const run = spawnSync(
    "flock",
    [
      join(OPEN_DATA, ".lock"),
      "python3",
      join(root, "scripts/day-list-photo-obs.py"),
      join(OPEN_DATA, "inat.duckdb"),
      want.join(","),
    ],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env: {
        ...process.env,
        PYTHONPATH: join(homedir(), ".cache/puzzles/pylib"),
      },
    },
  );
  if (run.status !== 0) {
    throw new Error(`photo lookup failed: ${run.stderr.slice(-300)}`);
  }
  const obs = JSON.parse(run.stdout);
  const uuids = [...new Set(Object.values(obs))];
  const captive = new Set();
  for (let i = 0; i < uuids.length; i += 100) {
    const data = await api("observations", {
      uuid: uuids.slice(i, i + 100).join(","),
      captive: "true",
      per_page: 200,
    });
    for (const o of data.results || []) captive.add(o.uuid);
  }
  for (const id of want) {
    if (obs[id]) CAPTIVE[id] = captive.has(obs[id]);
    else UNMAPPED.add(id);
  }
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(CAPTIVE_FILE, `${JSON.stringify(CAPTIVE)}\n`);
}

/** Research-grade counts for these taxa, by id, with any extra filter. */
async function countsFor(ids, extra = {}) {
  const data = await api("observations/species_counts", {
    taxon_id: ids.join(","),
    quality_grade: "research",
    per_page: "500",
    ...extra,
  });
  const counts = {};
  for (const row of data.results || []) counts[row.taxon.id] = row.count;
  return counts;
}

/**
 * The radius around the place that holds half of a species' research-grade
 * records worldwide, read between rings on a log scale. Infinity when fewer
 * than half are within the widest ring.
 */
function reachFrom(shares, rings = RINGS) {
  for (let i = 0; i < rings.length; i++) {
    if (shares[i] < 0.5) continue;
    if (i === 0) return rings[0];
    const [s0, s1] = [shares[i - 1], shares[i]];
    const t = (0.5 - s0) / (s1 - s0);
    const [l0, l1] = [Math.log(rings[i - 1]), Math.log(rings[i])];
    return Math.exp(l0 + t * (l1 - l0));
  }
  return Infinity;
}

/**
 * The place and the species recorded there that month, each with its reach
 * and its share of records within NEAR_KM, from the cache when it's fresh.
 */
async function survey(entry, days = CACHE_DAYS) {
  const file = join(CACHE_DIR, `${entry.id}-${entry.month}.json`);
  if (existsSync(file)) {
    const cached = JSON.parse(readFileSync(file, "utf8"));
    const age = (Date.now() - Date.parse(cached.fetched)) / 86_400_000;
    if (age < days && cached.rings.join() === RINGS.join()) {
      return measure(cached, entry.id);
    }
  }

  const data = await api(`places/${entry.id}`);
  const place = (data.results || [])[0];
  if (!place) throw new Error(`place ${entry.id} not found`);
  const [lat, lng] = String(place.location || "")
    .split(",")
    .map(Number);
  const box = bboxOf(place);
  const centre =
    Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : box && { lat: (box.s + box.n) / 2, lng: (box.w + box.e) / 2 };
  if (!centre) throw new Error("no centre or bounding box");

  const listed = await api("observations/species_counts", {
    place_id: String(entry.id),
    month: String(entry.month),
    quality_grade: "research",
    per_page: "200",
    locale: "en",
  });
  const candidates = (listed.results || [])
    .filter((r) => r.taxon.rank === "species" && r.taxon.observations_count > 0)
    .map((r) => ({
      id: r.taxon.id,
      local: r.count,
      global: r.taxon.observations_count,
      name: r.taxon.preferred_common_name || r.taxon.name,
      common: Boolean(r.taxon.preferred_common_name),
      sci: r.taxon.name,
      group: r.taxon.iconic_taxon_name || "",
    }))
    // Two or more local records: a single record is often a vagrant,
    // an escape, or a misidentification, none of which belong in a puzzle
    // that claims to describe a place.
    .filter((s) => s.local >= 2)
    .filter((s) => !DOMESTIC.has(s.id));
  // Six bands of reach need a list to choose from. Under this many there's
  // no round in it, so don't spend the ring counts finding that out.
  if (candidates.length < MIN_CANDIDATES) {
    throw new Error(
      `only ${candidates.length} species with two records in month ${entry.month}`,
    );
  }

  const ids = candidates.map((c) => c.id);
  if (INAT_OPEN) {
    const local = localRings(centre, ids);
    const fresh = {
      fetched: new Date().toISOString(),
      rings: RINGS,
      ringsFrom: "inat-open",
      place: {
        display_name: place.display_name,
        bounding_box_geojson: place.bounding_box_geojson,
      },
      centre,
      candidates,
      world: local.world,
      counts: local.counts,
    };
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(file, JSON.stringify(fresh));
    return measure(fresh, entry.id);
  }
  const world = ids.length ? await countsFor(ids) : {};
  const rings = [];
  for (const radius of RINGS) {
    rings.push(
      ids.length
        ? await countsFor(ids, {
            lat: String(centre.lat),
            lng: String(centre.lng),
            radius: String(radius),
          })
        : {},
    );
  }

  const fresh = {
    fetched: new Date().toISOString(),
    rings: RINGS,
    place: {
      display_name: place.display_name,
      bounding_box_geojson: place.bounding_box_geojson,
    },
    centre,
    candidates,
    world,
    counts: rings,
  };
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, JSON.stringify(fresh));
  return measure(fresh, entry.id);
}

function measure(surveyed, placeId) {
  const near = RINGS.indexOf(NEAR_KM);
  // Surveys cached before DOMESTIC existed still hold livestock.
  const live = surveyed.candidates.filter(
    (c) => !DOMESTIC.has(c.id) && !EXCLUDED[placeId]?.includes(c.id),
  );
  const candidates = live.map((c) => {
    const total = surveyed.world[c.id] || 0;
    const shares = surveyed.counts.map((ring) =>
      total ? Math.min(1, (ring[c.id] || 0) / total) : 0,
    );
    return { ...c, reach: reachFrom(shares), near: shares[near] };
  });
  return { place: surveyed.place, candidates };
}

/**
 * Six clues stepping from "this part of the world" down to "this is the
 * spot", one from each band of reach in km. The opener used to be a species
 * recorded nearly everywhere, and with four of those in a row nobody had a
 * chance (2026-11-24).
 */
const BANDS = [
  [1500, 6400],
  [900, 1500],
  [500, 900],
  [250, 500],
  [100, 250],
  [0, 100],
];
/** What an empty band is refilled towards, km. */
const BAND_AIM = [2200, 1150, 670, 350, 160, 50];

/** Up to this many candidates are tried per band before giving up on it. */
const TRIES_PER_BAND = 8;

/**
 * Animals make better clues than plants. A birder can picture a kookaburra and
 * reason about where it lives; "Parry's Townsend-daisy" is a dead end for all
 * but a handful of botanists. So the puzzle is animal-first: plants and fungi
 * are allowed, but only where they actually say something about the place, and
 * never more than two in a list.
 */
const BOTANICAL = new Set(["Plantae", "Fungi", "Chromista", "Protozoa"]);
const MAX_BOTANICAL_PER_ROUND = 2;

/**
 * Insects and spiders, at most two a round. They're often the most local
 * animals a place has, so they earn the last lines, but five of them read as
 * a list of moths and dragonflies that only an entomologist can place
 * (2026-12-28: 44 of 208 rounds had three or more).
 */
const BUGS = new Set(["Insecta", "Arachnida"]);
const MAX_BUGS_PER_ROUND = 2;
/** Other animals first, then insects and spiders, then plants. */
const kind = (s) => (BOTANICAL.has(s.group) ? 2 : BUGS.has(s.group) ? 1 : 0);

/**
 * Species already on the board in an earlier round of this set. Every round
 * opening on American Robin would get old fast, so a band takes one it hasn't
 * used when it has the choice.
 */
const onBoard = new Set();

/**
 * Inside a band: species that belong to this part of the world first, then
 * animals (insects and spiders after the rest), then ones this set hasn't used, then ones with a common name, then
 * the best known. When none belong, the one with most of its records nearby,
 * not the most recorded, which would be a Mallard.
 */
function preferred(a, b) {
  const an = a.near >= NEAR_SHARE;
  const bn = b.near >= NEAR_SHARE;
  if (an !== bn) return an ? -1 : 1;
  if (kind(a) !== kind(b)) return kind(a) - kind(b);
  if (!an && a.near !== b.near) return b.near - a.near;
  const au = onBoard.has(a.id);
  const bu = onBoard.has(b.id);
  if (au !== bu) return au ? 1 : -1;
  if (a.common !== b.common) return a.common ? -1 : 1;
  return b.global - a.global;
}

/** Taxa by id: their photos, Wikipedia summary and conservation rank. */
const TAXA = new Map();
const TAXA_DIR = join(CACHE_DIR, "taxa");

/**
 * Fetches taxa thirty to a request (the most iNaturalist's taxa endpoint
 * returns at once), and keeps each on disk for CACHE_DAYS, so a species met
 * at a second place costs nothing.
 */
async function prefetchTaxa(ids) {
  const want = [];
  for (const id of new Set(ids)) {
    if (TAXA.has(id)) continue;
    const file = join(TAXA_DIR, `${id}.json`);
    if (existsSync(file)) {
      const cached = JSON.parse(readFileSync(file, "utf8"));
      const age = (Date.now() - Date.parse(cached.fetched)) / 86_400_000;
      if (age < CACHE_DAYS) {
        TAXA.set(id, cached.taxon);
        continue;
      }
    }
    want.push(id);
  }
  mkdirSync(TAXA_DIR, { recursive: true });
  for (let i = 0; i < want.length; i += 30) {
    const batch = want.slice(i, i + 30);
    const data = await api(`taxa/${batch.join(",")}`, { locale: "en" });
    const fetched = new Date().toISOString();
    for (const taxon of data.results || []) {
      TAXA.set(taxon.id, taxon);
      writeFileSync(
        join(TAXA_DIR, `${taxon.id}.json`),
        JSON.stringify({ fetched, taxon }),
      );
    }
  }
}

async function taxonOf(id) {
  if (!TAXA.has(id)) {
    try {
      await prefetchTaxa([id]);
    } catch {
      return null;
    }
  }
  return TAXA.get(id) || null;
}

/**
 * Fetches the fact, citation and credited photo for a species. Returns null
 * when the species has no openly-licensed photo, so the caller can try the
 * next candidate in the same band. Standing is filled in once all six are
 * picked (see standings()).
 */
async function enrich(clue) {
  const taxon = await taxonOf(clue.id);
  if (!taxon) return null;

  const photo = await usablePhoto(taxon);
  if (!photo) return null;

  return {
    id: clue.id,
    name: clue.name,
    sci: clue.sci,
    group: clue.group,
    global: clue.global,
    local: clue.local,
    reach: Number.isFinite(clue.reach) ? Math.round(clue.reach) : null,
    standing: "native",
    ...factFor(clue.id, taxon),
    rank: taxon.conservation_status
      ? taxon.conservation_status.status_name || ""
      : "",
    photo: photo.url,
    by: photo.by,
    licence: photo.licence,
    photoSource: photo.source,
  };
}

/**
 * Walks each band of reach, enriching candidates until one sticks. Doing the
 * enrichment inside the pick (rather than picking first and enriching after)
 * means a species with no usable photo costs a request, not a whole round.
 */
async function buildClues(list) {
  const pool = list.filter((s) => Number.isFinite(s.reach));
  const used = new Set();
  const picked = [];
  const empty = [];
  let botanical = 0;
  let bugs = 0;

  // Plants only in the wide bands (500 km and up), so the last lines, the
  // ones that give the place away, are animals: somebody can reason from a
  // honeyeater, not from a sedge.
  const allowed = (s, band) =>
    !used.has(s.id) &&
    (!BUGS.has(s.group) || bugs < MAX_BUGS_PER_ROUND) &&
    (!BOTANICAL.has(s.group) ||
      (band <= 2 && botanical < MAX_BOTANICAL_PER_ROUND));

  async function take(candidates) {
    for (const candidate of candidates.slice(0, TRIES_PER_BAND)) {
      const clue = await enrich(candidate);
      if (!clue) continue;
      used.add(candidate.id);
      picked.push(clue);
      if (BOTANICAL.has(candidate.group)) botanical += 1;
      if (BUGS.has(candidate.group)) bugs += 1;
      return true;
    }
    return false;
  }

  // The candidates each band would try first, fetched in one or two
  // requests rather than one each.
  const likely = BANDS.flatMap(([lo, hi], band) =>
    pool
      .filter((s) => s.reach >= lo && s.reach < hi && allowed(s, band))
      .sort(preferred)
      .slice(0, TRIES_PER_BAND),
  );
  try {
    await prefetchTaxa(likely.map((s) => s.id));
    await checkCaptive(
      likely.flatMap((s) => photosOf(TAXA.get(s.id)).map((p) => p.id)),
    );
  } catch {
    /* each one is fetched on its own as it's tried */
  }

  // The narrowest band first, so the two insects a round may have go where
  // nothing else is as local.
  for (let band = BANDS.length - 1; band >= 0; band--) {
    const [lo, hi] = BANDS[band];
    const inBand = pool
      .filter((s) => s.reach >= lo && s.reach < hi && allowed(s, band))
      .sort(preferred);
    if (!(await take(inBand))) empty.push(band);
  }

  // An empty band takes the nearest fit from what's left, so the steps stay
  // as even as the place allows. Iceland in June has nothing under 900 km but
  // plants and one dolphin, so its middle bands take a whelk, a puffin and a
  // goose that reach 1,670 to 1,830 km.
  for (const band of empty) {
    const aim = Math.log(BAND_AIM[band]);
    const off = (s) => Math.abs(Math.log(s.reach) - aim);
    const nearest = pool
      .filter((s) => allowed(s, band))
      .sort((a, b) => {
        const an = a.near >= NEAR_SHARE ? 0 : 1;
        const bn = b.near >= NEAR_SHARE ? 0 : 1;
        if (an !== bn) return an - bn;
        const ab = BOTANICAL.has(a.group) ? 1 : 0;
        const bb = BOTANICAL.has(b.group) ? 1 : 0;
        if (ab !== bb) return ab - bb;
        return off(a) - off(b) || b.global - a.global;
      });
    await take(nearest);
  }

  // Last resort, so a place never drops out of the rotation: anything left,
  // animals first, most local first.
  const byReach = (a, b) => (a === b ? 0 : a - b);
  const rest = list.slice().sort((a, b) => {
    const ab = BOTANICAL.has(a.group) ? 1 : 0;
    const bb = BOTANICAL.has(b.group) ? 1 : 0;
    return ab - bb || byReach(a.reach, b.reach);
  });
  while (picked.length < 6) {
    if (!(await take(rest.filter((s) => allowed(s, 0))))) break;
  }

  const widest = (c) => c.reach ?? Infinity;
  picked.sort((a, b) => byReach(widest(b), widest(a)) || b.global - a.global);
  return picked.length === 6 ? picked : null;
}

/**
 * --retag: keep every round's species, refresh only the native / introduced /
 * endemic labels. Safe to run on the live set mid-day, because nothing a
 * player has already guessed against changes.
 */
if (RETAG) {
  const set = JSON.parse(readFileSync(OUT, "utf8"));
  let changed = 0;
  for (const round of set.rounds) {
    const ids = round.clues.map((c) => c.id);
    const labels = await standings(round.placeId, ids, round.name);
    for (const clue of round.clues) {
      const next = labels.get(clue.id) || "native";
      if (next !== clue.standing) {
        console.log(`${round.name}: ${clue.name} ${clue.standing} -> ${next}`);
        clue.standing = next;
        changed++;
      }
    }
    labelEndemics(round.placeId, round.clues);
  }
  writeFileSync(OUT, `${JSON.stringify(set, null, 2)}\n`);
  console.log(`\nRelabelled ${changed} species in ${OUT}.`);
  process.exit(0);
}

/**
 * --endemics: keep everything else, and label endemic only the species
 * day-list-endemics.json lists for that place. No network, so it's the way
 * to apply a hand-checked addition.
 */
if (ENDEMICS_ONLY) {
  const set = JSON.parse(readFileSync(OUT, "utf8"));
  let changed = 0;
  for (const round of set.rounds) {
    const before = round.clues.map((c) => `${c.standing}:${c.endemicLabel}`);
    labelEndemics(round.placeId, round.clues);
    round.clues.forEach((c, j) => {
      if (before[j] === `${c.standing}:${c.endemicLabel}`) return;
      console.log(
        `${round.name}: ${c.name} -> ${c.endemicLabel || c.standing}`,
      );
      changed++;
    });
  }
  writeFileSync(OUT, `${JSON.stringify(set, null, 2)}\n`);
  console.log(`\nRelabelled ${changed} species in ${OUT}.`);
  process.exit(0);
}

/**
 * --facts: keep every round's species, refresh only the facts and their
 * links from day-list-facts.json, fetching a summary only for a species that
 * has no written fact. Safe to run on the live set any time, like --retag.
 */
if (FACTS) {
  const set = JSON.parse(readFileSync(OUT, "utf8"));
  let changed = 0;
  for (const round of set.rounds) {
    for (const clue of round.clues) {
      let taxon = null;
      if (!WRITTEN[String(clue.id)] && !EXTRA) {
        taxon = await taxonOf(clue.id);
        // Without its summary there's nothing better to put there.
        if (!taxon) continue;
      }
      const next = factFor(clue.id, taxon, clue.wiki);
      if (next.fact !== clue.fact || next.wiki !== clue.wiki) {
        Object.assign(clue, next);
        changed++;
      }
    }
  }
  writeFileSync(OUT, `${JSON.stringify(set, null, 2)}\n`);
  console.log(`Refreshed ${changed} facts in ${OUT}.`);
  reportUnwritten(set.rounds);
  process.exit(0);
}

/**
 * --photos: keep every round's species, and give any clue whose photo is in
 * day-list-photos.json, or from an observation marked captive, the next
 * usable one, with its credit. Safe to run on
 * the live set any time, like --retag: the species and their order stay.
 */
if (PHOTOS) {
  const set = JSON.parse(readFileSync(OUT, "utf8"));
  let changed = 0;
  const stuck = [];
  const picked = new Map();
  const clues = set.rounds.flatMap((round) => round.clues);
  await checkCaptive(clues.map((clue) => photoId(clue.photo)));
  const turnedAway = (clue) =>
    SKIPPED[photoId(clue.photo)] || CAPTIVE[photoId(clue.photo)];
  const swaps = [...new Set(clues.filter(turnedAway).map((clue) => clue.id))];
  await prefetchTaxa(swaps);
  await checkCaptive(
    swaps.flatMap((id) => photosOf(TAXA.get(id)).map((p) => p.id)),
  );
  for (const round of set.rounds) {
    for (const clue of round.clues) {
      if (!turnedAway(clue)) continue;
      let photo = picked.get(clue.id);
      if (photo === undefined) {
        const taxon = await taxonOf(clue.id);
        photo = taxon ? await usablePhoto(taxon) : null;
        picked.set(clue.id, photo);
      }
      if (!photo) {
        stuck.push(`${round.name}: ${clue.name}`);
        continue;
      }
      console.log(
        `${round.name}: ${clue.name} ${photoId(clue.photo)} -> ${photoId(photo.url)}`,
      );
      Object.assign(clue, {
        photo: photo.url,
        by: photo.by,
        licence: photo.licence,
        photoSource: photo.source,
      });
      changed++;
    }
  }
  writeFileSync(OUT, `${JSON.stringify(set, null, 2)}\n`);
  console.log(`\nSwapped ${changed} photos in ${OUT}.`);
  if (stuck.length) {
    console.log(
      `\nNo other usable photo, so these keep a skipped one:\n  ${stuck.join("\n  ")}`,
    );
  }
  process.exit(0);
}

/**
 * --swap-bugs picks made by hand, by place id: the insects to drop and what
 * takes their place.
 */
const SWAP_BY_HAND = {
  // Haleakala: a wasp and a beetle for ohia lehua and mamane, the two trees
  // its honeycreepers feed on, since no other animal there points at Hawaii.
  56788: {
    drop: [568268, 500625],
    add: [60447, 70036],
  },
  // Itasca: the next choice was a rock bass, and every open photo of one is in
  // a tank or a hand.
  117396: {
    drop: [120215, 107662],
    add: [4457, 6915],
  },
  // Xishuangbanna: a butterfly for the banded wolf snake. The next choice was
  // a land snail with no common name.
  27840: { drop: [465796], add: [29569] },
};

/** Every way to take `n` of `list`. */
function* choose(list, n, from = 0) {
  if (n === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= list.length - n; i++) {
    for (const rest of choose(list, n - 1, i + 1)) yield [list[i], ...rest];
  }
}

/**
 * --swap-bugs: a round over the limit of insects and spiders keeps two of
 * them and every other clue, and the rest give way to other animals from the
 * place's saved survey, whatever its age (the records in it are as real as
 * they were). It takes the mix whose six reaches step down most evenly.
 * Rounds under the limit aren't touched. It changes clues, so check no round
 * it lists is a daily one being played.
 */
if (SWAP_BUGS) {
  const set = JSON.parse(readFileSync(OUT, "utf8"));
  const over = set.rounds.filter(
    (r) => r.clues.filter((c) => BUGS.has(c.group)).length > MAX_BUGS_PER_ROUND,
  );
  for (const r of set.rounds) for (const c of r.clues) onBoard.add(c.id);

  // How far a round's reaches are from the steps the bands aim for, the last
  // two counting most, with a little more for a clue that's a poorer one to
  // be given: from far off, with no common name, a shell or a crab, or on
  // the board already.
  const WEIGHT = [1, 1, 1, 1, 1.5, 2];
  const poor = (s) =>
    (s.near >= NEAR_SHARE ? 0 : 1) +
    (s.common ? 0 : 0.5) +
    (s.group === "Mollusca" || s.group === "Animalia" ? 0.35 : 0) +
    (onBoard.has(s.id) ? 0.3 : 0) -
    Math.min(0.5, Math.log10(Math.max(1, s.global)) / 10);
  const cost = (clues, added) => {
    const reaches = clues
      .map((c) => c.reach ?? RINGS.at(-1))
      .sort((a, b) => b - a);
    const birds = clues.filter((c) => c.group === "Aves").length;
    return (
      reaches.reduce(
        (sum, r, i) => sum + WEIGHT[i] * Math.abs(Math.log(r / BAND_AIM[i])),
        0,
      ) +
      added.reduce((sum, s) => sum + poor(s), 0) +
      Math.max(0, birds - 3) * 0.3
    );
  };

  /** The two insects a round keeps and what replaces the rest, or null. */
  function plan({ round, candidates, noPhoto }) {
    const stay = round.clues.filter((c) => !BUGS.has(c.group));
    const bugs = round.clues.filter((c) => BUGS.has(c.group));
    const need = bugs.length - MAX_BUGS_PER_ROUND;
    const hand = SWAP_BY_HAND[round.placeId];
    if (hand) {
      return {
        stay,
        bugs,
        kept: bugs.filter((c) => !hand.drop.includes(c.id)),
        added: candidates.filter((s) => hand.add.includes(s.id)),
      };
    }
    const has = new Set([...round.clues.map((c) => c.id), ...noPhoto]);
    const others = candidates.filter(
      (s) => kind(s) === 0 && Number.isFinite(s.reach) && !has.has(s.id),
    );
    // The best few near each step, so every mix can be tried.
    const few = (list) => [
      ...new Set(
        BAND_AIM.flatMap((aim) => {
          const off = (s) => Math.abs(Math.log(s.reach / aim)) + poor(s);
          return list
            .slice()
            .sort((a, b) => off(a) - off(b))
            .slice(0, 6);
        }),
      ),
    ];
    const pool = few(others);
    let best = null;
    for (const kept of choose(bugs, MAX_BUGS_PER_ROUND)) {
      for (const added of choose(pool, need)) {
        const c = cost([...stay, ...kept, ...added], added);
        if (!best || c < best.c) best = { c, stay, bugs, kept, added };
      }
    }
    return best;
  }

  // Every round is planned before any photo is checked: the captive check
  // reads the whole photo table, 40 seconds a time, so it runs once for all.
  let todo = [];
  for (const round of over) {
    const { candidates } = await survey(
      { id: round.placeId, month: round.month },
      Infinity,
    );
    todo.push({ round, candidates, noPhoto: new Set() });
  }
  let changed = 0;
  while (todo.length) {
    const plans = [];
    for (const job of todo) {
      const best = plan(job);
      if (best) {
        plans.push({ ...job, ...best });
        for (const s of best.added) onBoard.add(s.id);
      } else
        console.log(`${job.round.name}: not enough others, left as it was`);
    }
    const ids = plans.flatMap((p) => p.added.map((s) => s.id));
    await prefetchTaxa(ids);
    await checkCaptive(
      ids.flatMap((id) => photosOf(TAXA.get(id)).map((p) => p.id)),
    );
    todo = [];
    for (const { round, candidates, noPhoto, ...best } of plans) {
      const fresh = [];
      for (const s of best.added) {
        const clue = await enrich(s);
        if (clue) fresh.push(clue);
        else noPhoto.add(s.id);
      }
      if (fresh.length < best.added.length) {
        todo.push({ round, candidates, noPhoto });
        continue;
      }
      const labels = await standings(
        round.placeId,
        fresh.map((c) => c.id),
        round.name,
      );
      for (const clue of fresh) {
        clue.standing = labels.get(clue.id) || "native";
        onBoard.add(clue.id);
        const named = namedIn(clue.name, round.near || []);
        if (named.length) {
          console.log(
            `  ${round.name}: ${clue.name} names ${named.join(", ")}, nearby; check it's hidden`,
          );
        }
      }
      labelEndemics(round.placeId, fresh);
      const gone = best.bugs.filter((c) => !best.kept.includes(c));
      round.clues = [...best.stay, ...best.kept, ...fresh].sort(
        (a, b) =>
          (b.reach ?? Infinity) - (a.reach ?? Infinity) || b.global - a.global,
      );
      console.log(
        `${round.name}: ${gone.map((c) => c.name).join(", ")} -> ${fresh
          .map((c) => `${c.name} (${c.reach})`)
          .join(
            ", ",
          )}; ${round.clues.map((c) => c.reach ?? "far").join(" > ")}`,
      );
      changed += fresh.length;
      writeFileSync(OUT, `${JSON.stringify(set, null, 2)}\n`);
    }
  }
  console.log(`\nSwapped ${changed} clues in ${over.length} rounds in ${OUT}.`);
  reportUnwritten(set.rounds);
  process.exit(0);
}

/**
 * Places a guess is scored against must be places, not half a hemisphere: a
 * pin anywhere in the box scores as exact. Madagascar, the biggest so far, is
 * about 7 by 13 degrees.
 */
const MAX_BOX = { w: 20, h: 15 };
/**
 * How far apart two places' boundaries must be, km. A More list beside a
 * daily one would give it away, since their local species are the same
 * animals; two places in one set that close would read as the same list.
 */
const SPACING = { across: 100, within: 40 };
/**
 * Pairs that were picked by hand before the spacing check, kept as they
 * were: Pacific Rim is across the strait from Olympic, the Biebrza marshes a
 * few km from Bialowieza, Ngorongoro beside the Serengeti, Zion just north of
 * the Grand Canyon.
 */
const SPACED_BY_HAND = new Set([
  "69094:68850",
  "138717:119785",
  "69054:188740",
  "69216:50634",
]);

/** Km between the nearest points of two boxes, 0 when they meet. */
function boxGap(a, b) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lat = clamp((a.s + a.n) / 2, b.s, b.n);
  const lon = clamp((a.w + a.e) / 2, b.w, b.e);
  const p = { lat: clamp(lat, a.s, a.n), lon: clamp(lon, a.w, a.e) };
  const q = { lat: clamp(p.lat, b.s, b.n), lon: clamp(p.lon, b.w, b.e) };
  const p2 = { lat: clamp(q.lat, a.s, a.n), lon: clamp(q.lon, a.w, a.e) };
  const r = Math.PI / 180;
  const h =
    Math.sin(((q.lat - p2.lat) * r) / 2) ** 2 +
    Math.cos(p2.lat * r) *
      Math.cos(q.lat * r) *
      Math.sin(((q.lon - p2.lon) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const byHand = (a, b) =>
  SPACED_BY_HAND.has(`${a}:${b}`) || SPACED_BY_HAND.has(`${b}:${a}`);

/** Why a place is too close to one already in a set, or null. */
function tooClose(placeId, bbox, own, other) {
  for (const [set, gap] of [
    [other, SPACING.across],
    [own, SPACING.within],
  ]) {
    for (const r of set) {
      if (r.placeId === placeId || byHand(placeId, r.placeId)) continue;
      const km = boxGap(bbox, r.bbox);
      if (km < gap) return `${Math.round(km)} km from ${r.name}`;
    }
  }
  return null;
}

/**
 * Out of place's daily places and homes (out-of-place.json), which a More
 * list must not use: the same id, boxes that share any ground, or either
 * middle inside the other's box. The mirror of Out of place's own rule that
 * its More sets never use a Narrow nature daily place, so neither puzzle's
 * extras can give away the other's day (2026-11-30). Out of place's More
 * places stay allowed.
 */
const OOP_DAILY = (() => {
  const file = join(root, "src/lib/hobbies/out-of-place.json");
  if (!existsSync(file)) return [];
  return Object.entries(JSON.parse(readFileSync(file, "utf8")).places).map(
    ([id, [name, w, e, s, n]]) => ({
      id: Number(id),
      name,
      box: { w, e, s, n },
    }),
  );
})();

/** The Out of place daily place a More place would share ground with, or null. */
function outOfPlaceDaily(placeId, bbox) {
  const inside = (b, x) =>
    (b.w + b.e) / 2 >= x.w &&
    (b.w + b.e) / 2 <= x.e &&
    (b.s + b.n) / 2 >= x.s &&
    (b.s + b.n) / 2 <= x.n;
  const overlap = (a, b) =>
    a.w <= b.e && b.w <= a.e && a.s <= b.n && b.s <= a.n;
  return (
    OOP_DAILY.find(
      (o) =>
        o.id === placeId ||
        overlap(bbox, o.box) ||
        inside(bbox, o.box) ||
        inside(o.box, bbox),
    )?.name ?? null
  );
}

/** The other set, which a new place must keep its distance from. */
const OTHER = join(
  root,
  EXTRA
    ? "src/lib/hobbies/day-list.json"
    : "src/lib/hobbies/day-list-extra.json",
);
const otherRounds = existsSync(OTHER)
  ? JSON.parse(readFileSync(OTHER, "utf8")).rounds
  : [];

/**
 * --append keeps every round already in the set, where it is, and builds
 * only the places that aren't in it yet. The daily list plays its rounds in
 * order from its launch day, so this is how it grows without changing any
 * day that has already been played.
 */
const kept =
  APPEND && existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")).rounds : [];
const keptIds = new Set(kept.map((r) => r.placeId));
for (const round of kept) for (const clue of round.clues) onBoard.add(clue.id);

const rounds = [];
const problems = [];
const notes = [];
const entries = (EXTRA ? EXTRA_PLACES : PLACES)
  .filter((entry) => !keptIds.has(entry.id))
  .slice(0, BATCH);

// The surveys are most of the requests, and a ring count can take ten
// seconds to answer, so several run at once (still one request a second
// between them) before the rounds are put together in order. A failure
// here is reported when its round comes up.
const SURVEYS = Number(process.env.SURVEYS || 2);
{
  const queue = entries.slice();
  const work = async () => {
    while (queue.length) {
      const entry = queue.shift();
      try {
        await survey(entry);
      } catch {
        /* reported below */
      }
    }
  };
  await Promise.all(Array.from({ length: SURVEYS }, work));
}

for (const entry of entries) {
  let surveyed;
  try {
    surveyed = await survey(entry);
  } catch (error) {
    problems.push(`${entry.label}: survey failed (${error.message})`);
    continue;
  }
  const { place, candidates } = surveyed;

  const bbox = bboxOf(place);
  if (!bbox) {
    problems.push(`${entry.label}: no bounding box`);
    continue;
  }
  if (bbox.e - bbox.w > MAX_BOX.w || bbox.n - bbox.s > MAX_BOX.h) {
    problems.push(
      `${entry.label}: boundary too big (${(bbox.e - bbox.w).toFixed(1)} by ${(bbox.n - bbox.s).toFixed(1)} degrees)`,
    );
    continue;
  }
  const close = tooClose(entry.id, bbox, [...kept, ...rounds], otherRounds);
  if (close) {
    problems.push(`${entry.label}: ${close}`);
    continue;
  }
  const oop = EXTRA ? outOfPlaceDaily(entry.id, bbox) : null;
  if (oop) {
    problems.push(`${entry.label}: shares ground with Out of place's ${oop}`);
    continue;
  }

  const enriched = await buildClues(candidates);
  if (!enriched) {
    problems.push(
      `${entry.label}: could not assemble 6 clues from ${candidates.length} species in month ${entry.month}`,
    );
    continue;
  }
  // An island of endemics can start close to solved. Worth knowing, not a
  // reason to drop the place: dropping a daily round moves every later day.
  if ((enriched[0].reach ?? Infinity) < BANDS[1][0]) {
    notes.push(
      `${entry.label}: opens narrow, the first species reaches ${enriched[0].reach} km`,
    );
  }
  if (BOTANICAL.has(enriched[5].group)) {
    notes.push(
      `${entry.label}: the last species is a ${enriched[5].group} one`,
    );
  }
  const labels = await standings(
    entry.id,
    enriched.map((c) => c.id),
    entry.label,
  );
  for (const clue of enriched) clue.standing = labels.get(clue.id) || "native";
  labelEndemics(entry.id, enriched);
  for (const clue of enriched) onBoard.add(clue.id);

  // Countries and states within about 100 km: day-list.test.ts fails while
  // a card still shows one, so its word goes into day-list-names.ts.
  const near = nearNames(bbox);
  for (const clue of enriched) {
    const named = namedIn(clue.name, near);
    if (named.length) {
      notes.push(
        `${entry.label}: ${clue.name} names ${named.join(", ")}, nearby; check it's hidden`,
      );
    }
  }

  rounds.push({
    placeId: entry.id,
    name: entry.label,
    region: entry.region,
    // A display name a visitor can't read as metric ("Harz National Park (100m
    // buffer)", "..., CM" for Cameroon) is set in the places file.
    official: entry.official || place.display_name,
    month: entry.month,
    bbox,
    clues: enriched,
    ...(near.length ? { near } : {}),
  });

  const summary = enriched
    .map(
      (c) =>
        `${c.reach ?? "far"}${c.standing === "native" ? "" : c.standing[0]}`,
    )
    .join(" > ");
  console.log(
    `${entry.label.slice(0, 30).padEnd(31)}m${String(entry.month).padStart(2)}  ${summary} km`,
  );
}

if (notes.length) {
  console.log("\nNotes:");
  for (const n of notes) console.log(`  - ${n}`);
}

if (problems.length) {
  console.log("\nSkipped:");
  for (const p of problems) console.log(`  - ${p}`);
}

const all = [...kept, ...rounds];
if (all.length < 10) {
  console.error(
    `\nOnly ${all.length} rounds built; refusing to write a thin puzzle set.`,
  );
  process.exit(1);
}

// The same checks over the whole set, kept rounds and all, so a hand edit
// to either file can't slip a near neighbour in.
{
  const otherIds = new Set(otherRounds.map((r) => r.placeId));
  const shared = all.filter((r) => otherIds.has(r.placeId));
  if (shared.length) {
    throw new Error(
      `Daily and extra sets share ${shared.map((r) => r.name).join(", ")}; an extra list would spoil a daily one.`,
    );
  }
  const crowded = [];
  all.forEach((r, i) => {
    const close = tooClose(r.placeId, r.bbox, all.slice(0, i), otherRounds);
    if (close) crowded.push(`${r.name}: ${close}`);
  });
  if (crowded.length) {
    throw new Error(`Places too close together:\n  ${crowded.join("\n  ")}`);
  }
}

const payload = {
  built: new Date().toISOString().slice(0, 10),
  source: "iNaturalist research-grade observations",
  rounds: all,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`);
console.log(
  `\nWrote ${OUT} with ${all.length} rounds (${rounds.length} new, ${entries.length - rounds.length} skipped), ${calls} requests to iNaturalist.`,
);
reportUnwritten(all);
