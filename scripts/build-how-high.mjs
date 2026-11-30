#!/usr/bin/env node
/**
 * Builds the rounds for How high, the daily puzzle at /hobbies/how-high/:
 * six animals recorded round one spot in one month, and you guess how high
 * the spot is.
 *
 *   npm run build:how-high                      both sets -> src/lib/hobbies/how-high.json (daily)
 *                                               and how-high-more.json (More spots)
 *   npm run build:how-high -- --set=more        one set only
 *   npm run build:how-high -- --only=a,b        only these spots (the rest kept as built)
 *   npm run build:how-high -- --limit=40        build at most 40 new rounds this run
 *   npm run build:how-high -- --probe --only=a  the candidates round a spot and the six it would pick
 *   npm run build:how-high -- --find "Furnace Creek"  Wikidata ids for a place or peak
 *   npm run build:how-high -- --peaks <lat> <lon> [km] named summits near a point
 *   npm run build:how-high -- --check <Q...>    published heights against the tiles
 *   npm run build:how-high -- --grid <lat> <lon>  tile heights round a point
 *
 * The spots are listed in scripts/how-high-spots.json: `daily` in the order
 * they play, one a day from the puzzle's launch (`epoch`), and `more`, the
 * pool More spots deals from, which the daily rotation never uses. Add daily
 * spots to the end only, so nobody's today changes
 * (src/lib/hobbies/puzzle-daily.ts). scripts/how-high-spots.mjs finds
 * candidates.
 *
 * A round that's already built keeps its six animals, their bands and their
 * photos: the builder reads them back from the JSON it wrote, so a rebuild
 * never changes a round someone may be playing. Only its land, heights and
 * names are drawn again. `--rebuild` starts the listed spots from scratch.
 *
 * What it fetches, and from where:
 *
 *  - iNaturalist API v1 and v2 (https://api.inaturalist.org/): the animals
 *    recorded within 2 km of each spot in its busiest month (research grade,
 *    at least two records each), and for every candidate a random sample of
 *    its research-grade records worldwide with open coordinates accurate to
 *    1 km. About one request a second, with a descriptive User-Agent, retried
 *    with a widening pause, and cached on disk (scripts/how-high-lib.mjs).
 *  - AWS Terrain Tiles (terrarium PNGs, https://registry.opendata.aws/terrain-tiles/,
 *    built by Mapzen's joerd from SRTM, USGS 3DEP, GMTED2010, ETOPO1 and
 *    national models). Height = R*256 + G + B/256 - 32768 metres. Their
 *    attribution page (github.com/tilezen/joerd/blob/master/docs/attribution.md)
 *    asks for the credit list in ATTRIBUTION below, which the page shows in
 *    its closed footnote.
 *  - Wikidata (CC0): each spot's published height and each high point's
 *    name, height and position (P2044 elevation above sea level, P625
 *    coordinates). The build refuses a spot whose height from the tiles is
 *    more than 50 m from the published figure (100 ft for More spots), and
 *    a More town whose pin is more than 1 km from its Wikidata point.
 *  - Photos from the iNaturalist open-data bucket under CC0, CC BY or
 *    CC BY-SA only, never NC or ND. One photo per species, used in every
 *    round it's in. Every photo is looked at by eye before it ships: the
 *    ones that pass are listed in `checked`, and the ones turned down in
 *    `skip` with why, in src/lib/hobbies/how-high-photos.json.
 *
 * Heights are shown in feet. A spot's or a high point's height is its
 * published figure: as published where that's in feet (GNIS, mostly, through
 * Wikidata), otherwise converted from metres to the nearest 10 ft. That
 * figure is the answer the score is measured from.
 *
 * A species' band is the middle half (25th to 75th percentile) of the
 * heights of its records, after thinning them to one record per 0.1 degree
 * cell, so a hotspot where most of its records come from (Monteverde, say)
 * counts once and can't make a widespread animal's band look narrow.
 *
 * The six for a spot are chosen from the animals recorded there that month:
 * bands near the spot's height first, at most four birds (a spot without
 * two other animals to make six is left out), never one whose name gives
 * the place away, then played from the widest band to the narrowest.
 * `picks` on a spot overrides the choice.
 *
 * The land drawn on the answer is a straight line through the spot towards
 * its named high point, out past the high point, heights from the same tiles.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CACHE,
  FT_PER_M,
  api,
  bearingTo,
  cached,
  compass,
  dest,
  fetched,
  heights,
  inBasin,
  kmBetween,
  landHeight,
  pct,
  qs,
  summitsNear,
  wikiFeet,
  wikidata,
} from "./how-high-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = {
  daily: join(root, "src/lib/hobbies/how-high.json"),
  more: join(root, "src/lib/hobbies/how-high-more.json"),
};
const SPOTS_FILE = join(root, "scripts/how-high-spots.json");
const PHOTOS_FILE = join(root, "src/lib/hobbies/how-high-photos.json");
/** The full record of each round, for the data report and an audit. */
const RECORD = join(CACHE, "built.json");
const EPOCH = "2026-11-28";

const { speciesName } = await import(join(root, "src/lib/species-name.js"));
const { nameParts } = await import(
  join(root, "src/lib/hobbies/day-list-names.ts")
);

const PHOTOS = JSON.parse(readFileSync(PHOTOS_FILE, "utf8"));
/** Turned-down photos, by photo id, each with why. */
const SKIPPED = PHOTOS.skip;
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
 * More spots goes live once its pool holds this many: forty days of ten
 * before a keen player meets a repeat. Below it the page shows today's
 * spot only, and the builder keeps growing the pool on each run.
 */
const MORE_READY = 400;
/** The most species a new spot measures, beyond those already in the table. */
const NEW_PER_SPOT = 4;
/** Two spots closer than this would play as the same round. */
const MIN_APART_KM = 5;
/**
 * The spot's height has to sit within this of the middle 80% of the six
 * animals' own records round it, or the records come from somewhere else
 * (the slopes above a town, a summit above a pass).
 */
const LOCAL_SLACK = 120;
/**
 * More spots' answer may sit at most 100 ft from the tiles at the pin, so a
 * guess that matches the land under the pin scores in full (Brookmont's
 * 121 ft sat 160 ft under its pin). The daily set keeps the older 50 m.
 */
const MORE_TILE_FT = 100;
/** A More town's pin within this of its Wikidata point, in km (Coquitlam's sat in Port Coquitlam). */
const PIN_KM = 1;
/** At most this many birds in a round's six. */
const MAX_BIRDS = 4;
/**
 * Never a clue: people and animals kept by people (the honey bee included),
 * and animals whose openly licensed photos all failed a look by eye (a hand,
 * eggs or larvae, a close-up of the head, an animal lost in its background):
 * 82043 white-spotted sawyer, 226266 Melissa arctic, 145276 Wilson's warbler
 * and 83958 California oak moth (2026-11-28).
 */
const SKIP_TAXA = new Set([
  43584,
  47144,
  118552,
  42413,
  74113,
  3017,
  1474,
  6930,
  47219,
  82043,
  226266,
  145276,
  83958,
  ...(PHOTOS.skipTaxa ?? []).map(Number),
]);
const SKIP_NAME = /domestic|feral|human/i;
const LICENCE = { cc0: "CC0", "cc-by": "CC BY", "cc-by-sa": "CC BY-SA" };
const MI_KM = 1.609344;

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

const V1 = "https://api.inaturalist.org/v1/";
const V2 = "https://api.inaturalist.org/v2/";

/* ----------------------------------------------- local iNaturalist copy */

/**
 * `--local`: read the records from iNaturalist's open-data copy instead of
 * its API (scripts-local/hh-local/ writes these files from the DuckDB
 * copy in ~/.cache/puzzles/inat-open): every research-grade animal record
 * within 2 km of each queued spot (here.json: counts by month and species,
 * near/<spot>.json: the busiest month's points), and a random 200 of each
 * species' records worldwide accurate to 1 km (cells/<taxon>.json). The copy
 * holds only records with an openly licensed photo, so its counts are lower
 * bounds: "at least two records" still holds. Names and lead photos come
 * from the API, thirty taxa a request (names.json).
 */
const LOCAL = process.argv.includes("--local");
const LDIR = join(CACHE, "local");
const readJson = (f, d) =>
  existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d;
const HERE = LOCAL ? readJson(join(LDIR, "here.json"), {}) : {};
const NAMES = LOCAL ? readJson(join(LDIR, "names.json"), {}) : {};

async function namesFor(ids) {
  const todo = ids.filter((id) => !NAMES[id]);
  for (let i = 0; i < todo.length; i += 30) {
    const batch = todo.slice(i, i + 30);
    const j = await api(`${V1}taxa/${batch.join(",")}?per_page=30`);
    for (const t of j.results)
      NAMES[t.id] = {
        common: t.preferred_common_name || null,
        sci: t.name,
        rank: t.rank,
        group: t.iconic_taxon_name,
        lead: t.default_photo
          ? {
              id: t.default_photo.id,
              license_code: t.default_photo.license_code,
              url: t.default_photo.url,
              attribution: t.default_photo.attribution,
            }
          : null,
        wiki: t.wikipedia_url || null,
      };
    for (const id of batch) NAMES[id] ??= { missing: true };
    writeFileSync(join(LDIR, "names.json"), JSON.stringify(NAMES));
  }
}

function localHere(spot) {
  const h = HERE[spot.id];
  if (!h) throw new Error("no records within 2 km in the local copy");
  return h;
}

/* --------------------------------------------------------- iNaturalist */

async function busiestMonth(spot) {
  return (await monthsRanked(spot))[0];
}

/** The months with records round the spot, busiest first. */
async function monthsRanked(spot) {
  // Too few local records to tell the months apart: ask the API once.
  const seen = HERE[spot.id]?.months.reduce((a, b) => a + b, 0) ?? 0;
  if (LOCAL && seen >= 50) {
    const m = localHere(spot).months;
    return [...Array(12).keys()]
      .map((i) => i + 1)
      .filter((i) => m[i] > 0)
      .sort((a, b) => m[b] - m[a] || a - b);
  }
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
  return Object.entries(m)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k | 0);
}

async function speciesHere(spot, month) {
  // The local copy holds only records with an open photo, so a spot it
  // shows fewer than six animals at asks the API once instead.
  const local = LOCAL
    ? Object.entries(HERE[spot.id]?.species[month] ?? {}).filter(
        ([id, n]) => n >= 2 && !SKIP_TAXA.has(Number(id)),
      )
    : [];
  if (local.length >= 6) {
    const counts = Object.entries(localHere(spot).species[month] ?? {})
      .map(([id, n]) => ({ id: Number(id), count: n }))
      .filter((r) => r.count >= 2 && !SKIP_TAXA.has(r.id))
      .sort((a, b) => b.count - a.count || a.id - b.id)
      .slice(0, 80);
    // Sixty deep, so a spot with four birds can find other animals.
    await namesFor(counts.slice(0, 60).map((r) => r.id));
    return counts
      .filter((r) => NAMES[r.id] && !NAMES[r.id].missing)
      .filter((r) => NAMES[r.id].rank === "species")
      .filter((r) => !SKIP_NAME.test(NAMES[r.id].common || ""))
      .map((r) => {
        const t = NAMES[r.id];
        return {
          id: r.id,
          count: r.count,
          sci: t.sci,
          common: t.common || t.sci,
          group: t.group,
          lead: t.lead,
          wiki: t.wiki,
        };
      });
  }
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
      // The taxon's lead photo comes with the list, so a species whose lead
      // photo is openly licensed costs no request of its own.
      lead: r.taxon.default_photo ?? null,
      wiki: r.taxon.wikipedia_url ?? null,
    }));
}

/**
 * A species' records worldwide with open coordinates accurate to 1 km: a
 * random page of 200, thinned to one record per 0.1 degree cell (the lowest
 * record id in each), so a hotspot counts once. The launch set's species
 * took two pages; one is plenty for a middle half and halves what a new
 * species costs iNaturalist.
 */
async function cells(taxonId) {
  if (LOCAL) {
    const f = join(LDIR, "cells", `${taxonId}.json`);
    if (!existsSync(f)) {
      writeFileSync(join(LDIR, "one.json"), JSON.stringify([taxonId]));
      execFileSync(
        "flock",
        [
          join(homedir(), ".cache/puzzles/inat-open/.lock"),
          "python3",
          join(LDIR, "sample.py"),
          join(LDIR, "one.json"),
        ],
        {
          cwd: LDIR,
          env: {
            ...process.env,
            PYTHONPATH: join(homedir(), ".cache/puzzles/pylib"),
          },
        },
      );
    }
    return JSON.parse(readFileSync(f, "utf8")).pts;
  }
  const seen = new Map();
  for (const page of [1]) {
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

/** Whether a species' records are on disk already, so measuring it is free. */
function hasCells(taxonId) {
  // Measuring from the local copy is free, but each new species is one
  // more photo to look at by eye, so --local keeps the limit.
  if (LOCAL) return false;
  return cached(
    V2 +
      "observations?" +
      qs({
        taxon_id: taxonId,
        quality_grade: "research",
        geoprivacy: "open",
        taxon_geoprivacy: "open",
        acc_below: 1000,
        order_by: "random",
        page: 1,
        per_page: 200,
        fields: "id,location",
      }),
  );
}

async function band(taxonId, pts) {
  pts ??= await cells(taxonId);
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
  let pts;
  if (LOCAL) {
    const f = join(LDIR, "near", `${spot.id}.json`);
    const near = readJson(f, null);
    const want = new Set(ids);
    pts = (near?.[month] ?? [])
      .filter(([id]) => want.has(id))
      .map(([, lat, lon]) => ({ lat, lon }));
    // Too few for the check to mean anything: ask the API once.
    if (pts.length < 10) pts = null;
  }
  const j = pts
    ? null
    : await api(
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
  pts ??= j.results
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
  if (LOCAL) {
    // Biggest openly licensed first photos of research-grade records, from
    // the open-data copy's photos table (scripts-local/hh-local-photos.py).
    const list = readJson(join(LDIR, "photos.json"), {})[taxonId] ?? [];
    const photo = list
      .map((p) => ({
        id: p.id,
        license_code: p.license.toLowerCase(),
        url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${p.id}/medium.${p.ext}`,
        attribution: `(c) ${p.by}, some rights reserved (${p.license.replace("-", " ")})`,
      }))
      .filter(usable);
    // One photo per species everywhere: one already passed by eye first.
    const pick = photo.find((p) => PHOTOS.checked[String(p.id)]) ?? photo[0];
    return { photo: pick ?? null, wiki: NAMES[taxonId]?.wiki ?? null };
  }
  const j = await api(V1 + "taxa/" + taxonId);
  const t = j.results[0];
  const own = (t.taxon_photos || []).map((tp) => tp.photo).filter(usable);
  let photo = own.find((p) => PHOTOS.checked[String(p.id)]) ?? own[0];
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

const credit = (p) =>
  (p.attribution || "")
    .replace(/^\(c\)\s*/i, "")
    .replace(/,?\s*some rights reserved.*$/i, "")
    .replace(/\s*\((CC[^)]*)\)\s*$/, "")
    .trim();

/* -------------------------------------------------------------- heights */

const round10 = (ft) => Math.round(ft / 10) * 10;
const fmt = (v) => (v == null ? "?" : Math.round(v).toLocaleString("en-US"));

/**
 * A height as the page shows it: the published figure as given where it's
 * in feet, otherwise metres converted to the nearest 10 ft. `over` names a
 * published figure by hand (where Wikidata disagrees with what it cites, or
 * a US feature whose park publishes its own).
 */
async function figure(w, over) {
  if (over?.ft != null)
    return {
      ft: over.ft,
      m: over.m ?? Math.round(over.ft * 0.3048),
      unit: "ft",
      src: over.source,
    };
  if (over?.m != null)
    return {
      ft: round10(over.m * FT_PER_M),
      m: over.m,
      unit: "m",
      src: over.source,
    };
  if (w.ft != null)
    return {
      ft: w.ft,
      m: Math.round(w.ft * 0.3048),
      unit: "ft",
      src: w.source,
    };
  if (w.m == null) return null;
  // A US feature whose Wikipedia article gives the same height in feet
  // (within 5 m) shows that figure, as the park or GNIS publishes it.
  if (w.country.includes("Q30")) {
    const ft = await wikiFeet(w.wiki);
    if (ft != null && Math.abs(ft * 0.3048 - w.m) <= 5)
      return {
        ft: Math.round(ft),
        m: Math.round(ft * 0.3048),
        unit: "ft",
        src: w.wiki,
      };
  }
  return { ft: round10(w.m * FT_PER_M), m: w.m, unit: "m", src: w.source };
}

/**
 * Whether the land round a low spot runs into the sea, so the answer draws
 * ground under 0 as water. The tiles carry the sea floor (ETOPO1); a lake
 * sits flat at its surface, so only the sea reads below 0 outside a basin.
 */
async function nearSea(spot, m) {
  if (m > 40 || inBasin(spot)) return false;
  const pts = [];
  for (const km of [1.5, 3, 5, 8])
    for (let b = 0; b < 360; b += 30) pts.push(dest(spot.lat, spot.lon, b, km));
  const hs = await heights(pts, 12);
  return hs.some((h) => h != null && h < -5);
}

async function spotTile(spot) {
  const [h] = await heights([spot], 14);
  return spot.sea ? Math.max(0, h) : h;
}

/** The spot's published height, checked against the tiles. */
async function published(spot, tile) {
  const w = await wikidata(spot.place);
  const f = await figure(w, spot.published);
  if (!f) throw new Error(`${spot.place} has no published height`);
  // A daily spot whose published height is more than 100 ft from the ground
  // at its pin answers with the ground there instead, to the nearest 10 ft
  // (the second audit; the launch days had already been played).
  if (spot.answer === "ground")
    return {
      ft: round10(tile * FT_PER_M),
      m: Math.round(tile),
      unit: "ground",
      src: f.src,
      name: spot.published?.name ?? w.name,
      wiki: w.wiki,
    };
  // A coastal city "published" at 0 is usually a placeholder.
  if (f.m === 0 && tile > 15)
    throw new Error(`published at 0 but the tiles say ${Math.round(tile)} m`);
  if (Math.abs(f.m - tile) > 50)
    throw new Error(
      `tiles say ${Math.round(tile)} m, ${w.name} is published at ${f.m} m`,
    );
  if (spot.set === "more" && Math.abs(f.ft - tile * FT_PER_M) > MORE_TILE_FT)
    throw new Error(
      `tiles say ${fmt(tile * FT_PER_M)} ft, ${w.name} is published at ${fmt(f.ft)} ft, more than ${MORE_TILE_FT} ft apart`,
    );
  if (
    spot.set === "more" &&
    spot.kind === "town" &&
    w.lat != null &&
    kmBetween(spot, w) > PIN_KM
  )
    throw new Error(
      `the pin is ${kmBetween(spot, w).toFixed(1)} km from ${w.name}'s point on Wikidata`,
    );
  return { ...f, name: spot.published?.name ?? w.name, wiki: w.wiki };
}

/**
 * The land through the spot, out past its named high point and as far the
 * other way, at least 5 miles either side and a whole number of miles.
 * Drawn west to east where it can be: the end further west on the left.
 */
async function profile(spot, peak) {
  const toPeak = bearingTo(spot, peak);
  const away = kmBetween(spot, peak);
  const mi = Math.max(5, Math.ceil((away * 1.15) / MI_KM));
  const half = mi * MI_KM;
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
  return {
    bearing: Math.round(bearing),
    from: compass(bearing + 180),
    to: compass(bearing),
    mi,
    heights: hs,
    at: Math.round(((eastward ? away : -away) / half) * 1000) / 1000,
    peakTile: Math.round(ph),
    pts,
  };
}

/** How near the drawn top a named summit has to be to name it, in km. */
const TOP_KM = 2;
/** How far under the line's top the labelled high point may be, in m (100 ft). */
const TOP_SLACK = 30;

/**
 * The high point the answer labels: the highest land drawn on the line.
 * The line still runs towards the spot's listed high point, so a round
 * keeps its look, but where the land rises higher somewhere else on it
 * (the North Rim beyond Alsap Butte, from Grand Canyon Village), the label
 * moves to that top and names the nearest named summit within 2 km of it
 * whose published height the drawing agrees with, or there's no label.
 * A spot that's the top of its own line (Pikes Peak) keeps its listed one.
 */
async function highPoint(spot, prof, peakW, peakF) {
  const H = prof.heights;
  const N = H.length;
  const near = (i) =>
    Math.max(...H.slice(Math.max(0, i - 3), Math.min(N, i + 4)));
  const top = Math.max(...H);
  const listedOk = (m) => m >= top - TOP_SLACK;
  const listed = {
    qid: spot.peak,
    w: peakW,
    f: peakF,
    at: prof.at,
    tile: prof.peakTile,
  };
  const atListed = Math.round(((prof.at + 1) / 2) * (N - 1));
  // The listed one stands if it's as high as anything drawn: its own
  // published height or the land drawn under its label.
  if (
    listedOk(Math.max(peakF.m, near(atListed))) ||
    listedOk(near(Math.round((N - 1) / 2)))
  )
    return listed;
  const iTop = H.indexOf(top);
  const pt = prof.pts[iTop];
  const named = (await summitsNear(pt.lat, pt.lon, TOP_KM))
    .filter((c) => !/^Q\d+$|^Peak \d+$/.test(c.name))
    .sort((a, b) => a.km - b.km);
  for (const c of named) {
    const w = await wikidata(c.qid);
    const f = w.lat == null ? null : await figure(w);
    if (!f || Math.abs(f.m - top) > 150) continue;
    const [tile] = await heights([w], 14);
    if (Math.abs(tile - f.m) > 120) continue;
    return {
      qid: c.qid,
      w,
      f,
      at: Math.round(((2 * iTop) / (N - 1) - 1) * 1000) / 1000,
      tile: Math.round(tile),
    };
  }
  return null;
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
        if (c.group === "Aves" && birds() >= MAX_BIRDS) continue;
        best = c;
        break;
      }
    if (best) out.push(best);
  }
  // Too few: the next fair ones, then the nearest misses, still at most
  // four birds.
  for (const c of [
    ...pool,
    ...all.filter((c) => !fair(c)).sort((a, b) => a.miss - b.miss),
  ]) {
    if (out.length >= 6) break;
    if (out.includes(c)) continue;
    if (c.group === "Aves" && birds() >= MAX_BIRDS) continue;
    out.push(c);
  }
  return out.sort((a, b) => b.width - a.width);
}

/**
 * Names as the page may print them: Wikidata's en and em dashes become
 * hyphens (Wasatch–Cache National Forest), and a semicolon a comma, so a
 * place name can't break site-copy's punctuation rules and drop a spot.
 */
const plain = (t) =>
  t
    .replace(/\s*[\u2013\u2014]\s*/g, "-")
    .replace(/;/g, ",")
    .replace(/!/g, "");

/** Words in a place's name that say what kind of place, not which. */
const GENERIC = new Set(
  "mount mountain mountains lake lakes river beach valley village park national state peak pass bay island islands falls springs creek meadows city town county region province district north south east west upper lower great little saint fort point harbor harbour forest canyon ridge hill hills gardens garden reserve".split(
    " ",
  ),
);
/** The words a species' shown name mustn't carry: the spot's and its region's. */
function giveaways(spot) {
  return `${spot.name} ${spot.region} ${spot.state ?? ""} ${spot.country ?? ""}`
    .toLowerCase()
    .split(/[\s,()-]+/)
    .filter((w) => w.length > 3 && !GENERIC.has(w));
}
function namesPlace(name, words) {
  const shown = new Set(
    nameParts(name)
      .filter((p) => !p.hidden)
      .flatMap((p) => p.text.toLowerCase().split(/[\s-]+/)),
  );
  return words.some((w) => shown.has(w));
}

/** The species table both sets share: one band and one photo per species. */
const table = new Map();

/**
 * Above about 8,000 ft the most recorded animals are often lowland
 * generalists, and the alpine ones whose bands sit near the spot come
 * further down the list, so a high spot looks as deep as the launch set did
 * (24) and may measure ten new species. Measuring is free from the local
 * copy; each new species is one more photo to look at.
 */
const DEEP_M = 2500;

async function candidates(spot, month, deep = false) {
  const max = spot.launch || deep ? 24 : 14;
  const fresh0 = deep ? 10 : LOCAL ? 6 : NEW_PER_SPOT;
  const here = await speciesHere(spot, month);
  // Too few to deal six from: no need to measure any of them.
  if (here.length < 6) throw new Error(`only ${here.length} animals there`);
  const words = giveaways(spot);
  // The records come one paced request at a time; the tiles under them are
  // read while the next species' records arrive. Species already in the
  // table cost nothing; at most NEW_PER_SPOT more are measured, because
  // iNaturalist allows an address about 10,000 requests a day.
  const jobs = [];
  let fresh = 0;
  // Beyond the first `max`, up to six of the spot's other animals that
  // aren't birds, so a round held to four birds can still make six.
  const extra = here
    .slice(max)
    .filter((s) => s.group !== "Aves")
    .slice(0, 6);
  for (const s of [...here.slice(0, max), ...extra]) {
    const name = speciesName(s.common);
    if (namesPlace(name, words)) continue;
    const known = table.get(s.id);
    if (known) {
      jobs.push(
        Promise.resolve({
          ...s,
          here: s.count,
          n: known.cells,
          band: known.band,
        }),
      );
      continue;
    }
    if (
      !spot.launch &&
      fresh >= fresh0 + (extra.includes(s) ? extra.length : 0) &&
      !hasCells(s.id)
    )
      continue;
    fresh++;
    const pts = await cells(s.id);
    jobs.push(
      band(s.id, pts).then((b) =>
        b.n < MIN_CELLS
          ? null
          : {
              ...s,
              here: s.count,
              n: b.n,
              band: [Math.round(b.p25), Math.round(b.p75)],
            },
      ),
    );
  }
  return (await Promise.all(jobs)).filter(Boolean);
}

async function probe(spots) {
  for (const spot of spots) {
    const month = spot.month || (await busiestMonth(spot));
    const h = await spotTile(spot);
    let pub = "";
    try {
      const p = await published(spot, h);
      pub = ` (published ${fmt(p.ft)} ft, ${p.name})`;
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

/* --------------------------------------------------------- what's built */

/**
 * The rounds already built, by spot id, with their species, so a rebuild
 * keeps them. Reads both the shape this builder writes (a species table and
 * six ids per round) and the first set's, which carried the species in
 * each round.
 */
function readBuilt() {
  const rounds = new Map();
  for (const set of ["daily", "more"]) {
    if (!existsSync(OUT[set])) continue;
    const d = JSON.parse(readFileSync(OUT[set], "utf8"));
    const sp = d.species ?? {};
    for (const r of d.rounds) {
      const six = (r.six ?? r.species).map((s) => {
        if (typeof s === "number") return { id: s, ...sp[s] };
        return {
          id: s.id,
          name: s.name,
          sci: s.sci,
          group: s.group,
          band: s.band,
          cells: s.cells,
          photo: s.photoId,
          ext: /\.(\w+)$/.exec(s.photo)?.[1] ?? "jpg",
          by: s.by,
          licence: s.licence,
        };
      });
      rounds.set(r.id, {
        month: r.month,
        six,
        local: r.local
          ? { p10: r.local.from, p90: r.local.to, n: r.local.n }
          : null,
      });
      for (const s of six)
        if (!table.has(s.id))
          table.set(s.id, {
            name: s.name,
            sci: s.sci,
            group: s.group,
            band: s.band,
            cells: s.cells ?? sp[s.id]?.cells ?? null,
            photo: s.photo,
            ext: s.ext,
            by: s.by,
            licence: s.licence,
          });
    }
  }
  return rounds;
}

/** The species' entry in the table, with a photo that hasn't been turned down. */
async function entry(c) {
  const had = table.get(c.id);
  if (had && had.photo && !SKIPPED[String(had.photo)]) return had;
  const lead = c.lead && usable(c.lead) ? c.lead : null;
  const p = lead ? { photo: lead, wiki: c.wiki ?? null } : await photoFor(c.id);
  if (!p.photo) return null;
  const e = {
    name: had?.name ?? speciesName(c.common),
    sci: had?.sci ?? c.sci,
    group: had?.group ?? c.group,
    band: had?.band ?? c.band,
    cells: had?.cells ?? c.n,
    photo: p.photo.id,
    ext: /\.(\w+)(\?|$)/.exec(p.photo.url)?.[1] ?? "jpg",
    by: credit(p.photo),
    licence: LICENCE[p.photo.license_code],
    wiki: p.wiki,
  };
  table.set(c.id, e);
  return e;
}

/* --------------------------------------------------------------- build */

/** Everything the tiles and Wikidata can check, which comes before iNaturalist. */
async function preflight(spot) {
  const tile = Math.round(await spotTile(spot));
  const pub = await published(spot, tile);
  const peakW = await wikidata(spot.peak);
  if (!peakW?.lat) throw new Error(`no high point with a position`);
  const peakF = await figure(peakW, spot.peakFigure);
  const [peakTile] = await heights([peakW], 14);
  if (Math.abs(peakTile - peakF.m) > 120)
    throw new Error(
      `${peakW.name} is published at ${peakF.m} m but the tiles draw ${Math.round(peakTile)} m there`,
    );
  return { tile, pub, peakW, peakF };
}

/** Natural Earth's admin-1 areas, loaded once a build. */
let AREAS = null;

async function buildRound(spot, built) {
  const keep = !REBUILD.has(spot.id) && built.get(spot.id);
  const wrong = regionProblems(AREAS, spot);
  if (wrong.length) throw new Error(wrong.join("; "));
  if (spot.sea === undefined) {
    const w = await wikidata(spot.place);
    spot = { ...spot, sea: await nearSea(spot, w.m ?? 9999) };
  }
  const { tile, pub, peakW, peakF } = await preflight(spot);
  const month = keep?.month ?? spot.month ?? (await busiestMonth(spot));
  let six;
  if (keep) six = keep.six.map((s) => ({ ...s, ...table.get(s.id) }));
  else {
    const cs = await candidates(spot, month, LOCAL && pub.m >= DEEP_M);
    let chosen;
    if (spot.picks) {
      chosen = spot.picks.map((id) => {
        const c = cs.find((x) => x.id === id);
        if (!c) throw new Error(`${id} isn't a candidate in month ${month}`);
        return c;
      });
    } else chosen = choose(cs, pub.m);
    // A species with no usable photo gives its place to the next fit.
    six = [];
    const tried = new Set();
    let pool = chosen;
    while (six.length < 6) {
      const c = pool.find((x) => !tried.has(x.id));
      if (!c) break;
      tried.add(c.id);
      const e = await entry(c);
      if (e) six.push({ id: c.id, here: c.here, ...e });
      if (six.length < 6 && !pool.some((x) => !tried.has(x.id)))
        pool = choose(
          cs.filter((x) => !tried.has(x.id)),
          pub.m,
        );
    }
    if (six.length < 6) throw new Error(`only ${six.length} animals`);
  }
  // The daily set keeps the six it shipped with.
  const birdCount = six.filter((c) => c.group === "Aves").length;
  if (spot.set === "more" && !spot.picks && birdCount > MAX_BIRDS)
    throw new Error(
      `${birdCount} birds in the six, and not two other animals to swap in`,
    );
  for (const s of six) {
    const e = await entry(s);
    if (!e) throw new Error(`no usable photo for ${s.name}`);
    Object.assign(s, e);
  }
  six.sort((a, b) => b.band[1] - b.band[0] - (a.band[1] - a.band[0]));
  // Most of the six have to point near the answer, or the round misleads
  // (Cades Cove, where every band sat a few hundred metres under the cove).
  const fair = six.filter((c) => {
    const miss = Math.max(0, c.band[0] - pub.m, pub.m - c.band[1]);
    return miss <= Math.max(350, (c.band[1] - c.band[0]) * 0.5);
  }).length;
  // The launch set's rounds are kept as they shipped; every other round
  // meets every check on every build.
  const strict = !(keep && spot.launch);
  if (strict && fair < 4)
    throw new Error(`only ${fair} of the six bands point near ${pub.m} m`);
  const was = RECORDED[spot.id]?.local;
  const local =
    (keep &&
      (keep.local ?? (was && { p10: was.from, p90: was.to, n: was.n }))) ||
    (await localHeights(
      spot,
      month,
      six.map((c) => c.id),
    ));
  if (
    strict &&
    local.n >= 10 &&
    (pub.m < local.p10 - LOCAL_SLACK || pub.m > local.p90 + LOCAL_SLACK)
  )
    throw new Error(
      `the six's records sit at ${fmt(local.p10)} to ${fmt(local.p90)} m, the spot at ${pub.m} m`,
    );
  const prof = await profile(spot, peakW);
  const hp = await highPoint(spot, prof, peakW, peakF);
  return {
    round: {
      id: spot.id,
      name: plain(spot.name),
      region: plain(spot.region),
      lat: spot.lat,
      lon: spot.lon,
      sea: Boolean(spot.sea),
      month,
      ft: pub.ft,
      tile,
      pub: { unit: pub.unit, name: pub.name, src: pub.src },
      peak: hp && {
        name: plain(
          hp.w === peakW ? (spot.peakName ?? peakW.name) : hp.w.name,
        ).replace(/\s*\([^)]*\)$/, ""),
        ft: hp.f.ft,
        m: hp.f.m,
        unit: hp.f.unit,
        src: hp.f.src,
      },
      land: {
        from: prof.from,
        to: prof.to,
        mi: prof.mi,
        at: hp?.at ?? prof.at,
        h: prof.heights,
      },
      six: six.map((s) => s.id),
    },
    record: {
      id: spot.id,
      place: spot.place,
      peakQid: hp?.qid ?? null,
      listedPeak: spot.peak,
      country: spot.country,
      published: pub,
      peakTile: hp?.tile ?? null,
      bearing: prof.bearing,
      local: {
        from: Math.round(local.p10),
        to: Math.round(local.p90),
        n: local.n,
      },
      here: Object.fromEntries(six.map((s) => [s.id, s.here ?? null])),
      wiki: pub.wiki,
      peakWiki: hp?.w.wiki ?? null,
    },
  };
}

/* ------------------------------------------------------------- regions */

/**
 * Natural Earth's states and provinces (admin-1, 1:10m), the same file
 * Narrow nature's borders are cut from, to check each spot's region
 * against where its pin really is.
 */
const NE_ADMIN1 = "ne_10m_admin_1_states_provinces";
/** Natural Earth's country names where the page prints them otherwise. */
const NE_COUNTRY = {
  "United States of America": "United States",
  "Hong Kong S.A.R.": "China",
  "Republic of Serbia": "Serbia",
  "United Republic of Tanzania": "Tanzania",
  "The Bahamas": "Bahamas",
  eSwatini: "Eswatini",
  Macedonia: "North Macedonia",
  "Macau S.A.R": "China",
  Gibraltar: "United Kingdom",
  "Puerto Rico": "United States",
  "West Bank": "Palestine",
};

async function admin1() {
  const dir = join(root, ".cache/natural-earth");
  const file = join(dir, `${NE_ADMIN1}.geojson`);
  if (!existsSync(file)) {
    console.log(`Downloading ${NE_ADMIN1}`);
    const res = await fetch(
      `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/${NE_ADMIN1}.geojson`,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${NE_ADMIN1}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, "utf8")).features.map((f) => {
    const p = f.properties;
    const polys =
      f.geometry.type === "Polygon"
        ? [f.geometry.coordinates]
        : f.geometry.coordinates;
    let box = [180, 90, -180, -90];
    for (const poly of polys)
      for (const [x, y] of poly[0])
        box = [
          Math.min(box[0], x),
          Math.min(box[1], y),
          Math.max(box[2], x),
          Math.max(box[3], y),
        ];
    const names = [p.name, p.name_en, p.woe_name, p.gn_name]
      .concat((p.name_alt ?? "").split("|"))
      .filter(Boolean)
      .map((n) => fold(n));
    return {
      country: NE_COUNTRY[p.admin] ?? p.admin,
      state: p.name_en ?? p.name,
      names: new Set(names),
      polys,
      box,
    };
  });
}

const fold = (t) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(
      /\b(region|province|state|department|district|community of)\b/g,
      "",
    )
    .replace(/[^a-z]+/g, "");

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      inside = !inside;
  }
  return inside;
}

/** The admin-1 areas a point is in, or, on a border or a coast, within 3 km of. */
function placesAt(areas, p) {
  const at = (q) =>
    areas.filter(
      (a) =>
        q.lon >= a.box[0] &&
        q.lon <= a.box[2] &&
        q.lat >= a.box[1] &&
        q.lat <= a.box[3] &&
        a.polys.some(
          (poly) =>
            inRing(q.lon, q.lat, poly[0]) &&
            !poly.slice(1).some((hole) => inRing(q.lon, q.lat, hole)),
        ),
    );
  const here = at(p);
  const near = [];
  for (const km of [1, 3])
    for (let b = 0; b < 360; b += 30)
      near.push(...at(dest(p.lat, p.lon, b, km)));
  return { here, near: [...new Set([...here, ...near])] };
}

/**
 * How a spot's region disagrees with its pin, if it does: a country the pin isn't
 * in (nor within 3 km of, for a summit on a border), or a state or province
 * that Natural Earth only knows in another country (Fellhorn, listed as
 * "Vorarlberg, Germany" because a border summit carries both countries'
 * claims on Wikidata and the regions stage read the two lists apart).
 */
function regionProblems(areas, s) {
  const out = [];
  const { here, near } = placesAt(areas, s);
  if (!near.length) return [`no state or province within 3 km of the pin`];
  const pinned = (here.length ? here : near).map((a) => a.country);
  if (!near.some((a) => a.country === s.country))
    out.push(
      `"${s.region}" says ${s.country}, the pin is in ${[...new Set(pinned)].join(" or ")}`,
    );
  if (s.state) {
    const named = areas.filter((a) => a.names.has(fold(s.state)));
    const where = new Set(named.map((a) => a.country));
    // A name used in one other country only ("Central Province" is in fifteen).
    if (where.size === 1 && !where.has(s.country))
      out.push(
        `"${s.region}" puts ${s.state} in ${s.country}, but ${s.state} is in ${[...where][0]}`,
      );
  }
  return out;
}

const arg = (name) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const REBUILD = new Set(arg("rebuild")?.split(",") ?? []);
const RECORDED = existsSync(RECORD)
  ? JSON.parse(readFileSync(RECORD, "utf8"))
  : {};

async function build() {
  const spots = JSON.parse(readFileSync(SPOTS_FILE, "utf8"));
  AREAS = await admin1();
  const built = readBuilt();
  const only = arg("only")?.split(",");
  const sets = arg("set") ? [arg("set")] : ["daily", "more"];
  const limit = Number(arg("limit") ?? Infinity);
  const record = existsSync(RECORD)
    ? JSON.parse(readFileSync(RECORD, "utf8"))
    : {};
  const rejects = existsSync(join(CACHE, "rejects.json"))
    ? JSON.parse(readFileSync(join(CACHE, "rejects.json"), "utf8"))
    : {};
  const ids = new Set();
  const all = [...spots.daily, ...spots.more];
  for (const s of all) {
    if (ids.has(s.id)) throw new Error(`${s.id} is listed twice`);
    ids.add(s.id);
  }
  // No two spots so close that they'd play as one, within a set or across.
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      if (kmBetween(all[i], all[j]) < MIN_APART_KM)
        throw new Error(
          `${all[i].id} and ${all[j].id} are ${kmBetween(all[i], all[j]).toFixed(1)} km apart`,
        );
  const places = new Set();
  for (const s of all) {
    if (places.has(s.place)) throw new Error(`${s.place} is used twice`);
    places.add(s.place);
  }

  let made = 0;
  const out = {};
  for (const set of ["daily", "more"]) {
    const prev = existsSync(OUT[set])
      ? JSON.parse(readFileSync(OUT[set], "utf8")).rounds
      : [];
    const byId = new Map(prev.map((r) => [r.id, r]));
    const rounds = [];
    for (const [at, spot] of spots[set].entries()) {
      // What's saved mid-run: the rounds so far, then those built before
      // that this run hasn't reached yet, so stopping a run loses nothing.
      const sofar = () => [
        ...rounds,
        ...spots[set]
          .slice(at + 1)
          .map((s) => byId.get(s.id))
          .filter((r) => r?.six),
      ];
      const want =
        sets.includes(set) &&
        (!only || only.includes(spot.id)) &&
        (built.has(spot.id) ? true : made < limit);
      if (!want) {
        const r = byId.get(spot.id);
        if (r?.six) rounds.push(r);
        continue;
      }
      const fresh = !built.has(spot.id) || REBUILD.has(spot.id);
      try {
        let res;
        try {
          res = await buildRound({ ...spot, set }, built);
        } catch (e) {
          // A More spot whose busiest month can't make six with at most
          // four birds tries its next two busiest months.
          if (
            set !== "more" ||
            spot.month ||
            !/birds in the six/.test(e.message)
          )
            throw e;
          for (const m of (await monthsRanked(spot)).slice(1, 3)) {
            try {
              res = await buildRound({ ...spot, set, month: m }, built);
              break;
            } catch (e2) {
              if (["NotCached", "Throttled"].includes(e2.name)) throw e2;
            }
          }
          if (!res) throw e;
        }
        const { round, record: rec } = res;
        rounds.push(round);
        record[spot.id] = rec;
        delete rejects[spot.id];
        if (fresh) {
          made++;
          console.log(
            `${set} ${spot.id}: ${fmt(round.ft)} ft (tiles ${fmt(round.tile * FT_PER_M)} ft), month ${round.month}, ${round.six.map((id) => table.get(id).name).join(", ")}  [${fetched} fetched]`,
          );
        }
      } catch (e) {
        if (e.name === "NotCached") {
          // Offline: leave it for a run that may ask iNaturalist, as it
          // was, unless one of its photos has since been turned down.
          const r = byId.get(spot.id);
          const ok = r?.six?.every(
            (id) => !SKIPPED[String(table.get(id)?.photo)],
          );
          if (ok) rounds.push(r);
          continue;
        }
        if (e.name === "Throttled") {
          // Keep everything so far, and the rounds not reached yet, and stop.
          out[set] = [
            ...rounds,
            ...spots[set]
              .slice(at)
              .map((s) => byId.get(s.id))
              .filter((r) => r?.six),
          ];
          for (const other of ["daily", "more"])
            if (!out[other])
              out[other] = existsSync(OUT[other])
                ? JSON.parse(readFileSync(OUT[other], "utf8")).rounds
                : [];
          await save(out, null, null, record, rejects);
          console.log(`stopped: ${e.message}; ${made} new this run`);
          process.exit(2);
        }
        // A daily round someone may be playing never drops out quietly.
        if (set === "daily" && built.has(spot.id) && !REBUILD.has(spot.id))
          throw new Error(`${spot.id}: ${e.message}`);
        rejects[spot.id] = e.message;
        console.log(`${set} ${spot.id}: left out, ${e.message}`);
      }
      if (fresh && made % 5 === 0)
        await save(out, set, sofar(), record, rejects);
    }
    out[set] = rounds;
  }
  await save(out, null, null, record, rejects);
  console.log(
    `daily ${out.daily.length} rounds, more ${out.more.length}; ${made} new; ${Object.keys(rejects).length} left out`,
  );
}

/** Written as Prettier would, so a rebuild's diff is only what changed. */
async function save(out, set, rounds, record, rejects) {
  const prettier = await import("prettier");
  const sets = { ...out };
  if (set) sets[set] = rounds;
  const dailyIds = new Set((sets.daily ?? []).flatMap((r) => [r.id]));
  for (const r of sets.more ?? [])
    if (dailyIds.has(r.id))
      throw new Error(`${r.id} is in both the daily set and More spots`);
  for (const s of ["daily", "more"]) {
    if (!sets[s]) continue;
    const used = new Set(sets[s].flatMap((r) => r.six));
    const species = {};
    for (const id of [...used].sort((a, b) => a - b)) {
      const e = table.get(id);
      species[id] = {
        name: e.name,
        sci: e.sci,
        group: e.group,
        band: e.band,
        photo: e.photo,
        ext: e.ext,
        by: e.by,
        licence: e.licence,
      };
    }
    const data =
      s === "daily"
        ? {
            built: new Date().toISOString().slice(0, 10),
            epoch: EPOCH,
            radiusKm: RADIUS_KM,
            moreReady: (sets.more?.length ?? 0) >= MORE_READY,
            attribution: ATTRIBUTION,
            species,
            rounds: sets[s],
          }
        : {
            built: new Date().toISOString().slice(0, 10),
            species,
            rounds: sets[s],
          };
    writeFileSync(
      OUT[s],
      await prettier.format(JSON.stringify(data), { parser: "json" }),
    );
  }
  const cells = Object.fromEntries(
    [...table].map(([id, e]) => [id, { cells: e.cells, wiki: e.wiki ?? null }]),
  );
  writeFileSync(RECORD, JSON.stringify({ ...record, _species: cells }));
  writeFileSync(join(CACHE, "rejects.json"), JSON.stringify(rejects, null, 1));
}

/* ------------------------------------------------------------- helpers */

async function find(text) {
  const j = await api(
    `https://www.wikidata.org/w/api.php?${qs({ action: "wbsearchentities", search: text, language: "en", limit: 8, format: "json" })}`,
    { gap: 400 },
  );
  for (const r of j.search) {
    const w = await wikidata(r.id);
    console.log(
      `${r.id.padEnd(11)} ${(r.label ?? "").padEnd(32)} ${String(w.m ?? "-").padStart(6)} m ${w.ft ? `(${w.ft} ft)` : ""} ${w.lat?.toFixed(4) ?? "-"},${w.lon?.toFixed(4) ?? "-"}  ${r.description ?? ""}`,
    );
  }
}

if (process.argv.includes("--find")) {
  await find(process.argv[process.argv.indexOf("--find") + 1]);
} else if (process.argv.includes("--check")) {
  for (const qid of process.argv.slice(process.argv.indexOf("--check") + 1)) {
    const w = await wikidata(qid);
    const [h] = await heights([w], 14);
    console.log(
      `${qid} ${w.name}: published ${w.m} m${w.ft ? ` (${w.ft} ft)` : ""}, tiles ${Math.round(h)} m`,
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
  for (const s of await summitsNear(lat, lon, km || 25))
    console.log(
      `${s.qid.padEnd(11)} ${s.name.slice(0, 34).padEnd(34)} ${String(Math.round(s.m)).padStart(6)} m  ${s.km.toFixed(1).padStart(5)} km  ${s.wiki ? "wiki" : ""}`,
    );
} else if (process.argv.includes("--precheck")) {
  // The checks that need no iNaturalist, for every listed spot not built yet.
  const spots = JSON.parse(readFileSync(SPOTS_FILE, "utf8"));
  const built = readBuilt();
  const file = join(CACHE, "rejects.json");
  const rejects = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8"))
    : {};
  let n = 0;
  let bad = 0;
  for (const spot of spots.more) {
    if (built.has(spot.id) || rejects[spot.id]) continue;
    try {
      await preflight(spot);
    } catch (e) {
      rejects[spot.id] = e.message;
      bad++;
    }
    if (++n % 50 === 0) {
      writeFileSync(file, JSON.stringify(rejects, null, 1));
      console.log(`${n} checked, ${bad} left out`);
    }
  }
  writeFileSync(file, JSON.stringify(rejects, null, 1));
  console.log(`${n} checked, ${bad} left out`);
} else if (process.argv.includes("--regions")) {
  // Every built round whose region disagrees with its pin (--all: every
  // listed spot).
  const spots = JSON.parse(readFileSync(SPOTS_FILE, "utf8"));
  const areas = await admin1();
  const built = new Set(
    Object.values(OUT).flatMap((f) =>
      JSON.parse(readFileSync(f, "utf8")).rounds.map((r) => r.id),
    ),
  );
  let n = 0;
  const all = process.argv.includes("--all");
  for (const s of [...spots.daily, ...spots.more].filter(
    (s) => all || built.has(s.id),
  ))
    for (const p of regionProblems(areas, s)) {
      console.log(`${s.id}: ${p}`);
      n++;
    }
  console.log(`${n} found`);
} else if (process.argv.includes("--probe")) {
  const spots = JSON.parse(readFileSync(SPOTS_FILE, "utf8"));
  readBuilt();
  const only = arg("only")?.split(",");
  const all = [...spots.daily, ...spots.more];
  await probe(only ? all.filter((s) => only.includes(s.id)) : all);
} else {
  await build();
}
