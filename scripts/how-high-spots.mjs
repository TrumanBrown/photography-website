#!/usr/bin/env node
/**
 * Finds spots for How high, the daily puzzle at /hobbies/how-high/, for the
 * builder (build-how-high.mjs) to turn into rounds. Each stage writes what it
 * kept to the cache (HOW_HIGH_CACHE, ~/.cache/puzzles/how-high by default),
 * so they run one after another and a rerun costs nothing.
 *
 *   node scripts/how-high-spots.mjs discover   Wikidata places with a published height
 *   node scripts/how-high-spots.mjs density    iNaturalist's research-grade animals round each
 *   node scripts/how-high-spots.mjs tiles      keep the busy ones the tiles agree with
 *   node scripts/how-high-spots.mjs peaks [n]  a named high point the tiles agree with, for the n most promising
 *   node scripts/how-high-spots.mjs regions    the state or province each sits in
 *   node scripts/how-high-spots.mjs spots      the ones that passed, as spots for how-high-spots.json
 *   node scripts/how-high-spots.mjs merge [n]  add n of them to the More list in how-high-spots.json
 *   node scripts/how-high-spots.mjs report     counts by height and country
 *
 * Wikidata (CC0) gives the places: mountain passes, lakes and reservoirs,
 * summits, towns and villages, and a few kinds of named site (gardens,
 * observatories, hot springs, huts, monasteries, ruins), each with an English
 * Wikipedia article, a position and a published height. Nothing here is
 * final: the builder applies every check again and makes the round, and the
 * spots it builds are listed in scripts/how-high-spots.json.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CACHE,
  FOOT,
  METRE,
  api,
  heights,
  kmBetween,
  qs,
  sparql,
  summitsNear,
  tileXY,
  wikidata,
} from "./how-high-lib.mjs";

const ANIMALS =
  "Aves,Mammalia,Reptilia,Amphibia,Actinopterygii,Insecta,Arachnida,Mollusca";
const V1 = "https://api.inaturalist.org/v1/";
const file = (name) => join(CACHE, name);
const read = (name) => JSON.parse(readFileSync(file(name), "utf8"));
const write = (name, v) => writeFileSync(file(name), JSON.stringify(v));

/** The kinds of place a spot can be, as Wikidata classes. */
const KINDS = {
  pass: ["Q133056"],
  lake: [
    "Q23397",
    "Q131681",
    "Q188025",
    "Q204324",
    "Q211302",
    "Q187223",
    "Q1140845",
  ],
  summit: ["Q8502", "Q54050", "Q8072", "Q207326"],
  site: [
    "Q839954",
    "Q167346",
    "Q62832",
    "Q177380",
    "Q83471",
    "Q182676",
    "Q44613",
    "Q570116",
    "Q1107656",
    "Q40080",
    "Q185113",
    "Q160742",
    "Q2116450",
    "Q27686",
  ],
  town: [
    "Q515",
    "Q3957",
    "Q532",
    "Q1549591",
    "Q5119",
    "Q486972",
    "Q1093829",
    "Q15127012",
    "Q498162",
    "Q17343829",
    "Q15078955",
    "Q484170",
    "Q747074",
    "Q70208",
    "Q262166",
    "Q2074737",
    "Q3184121",
    "Q1115575",
    "Q2989398",
    "Q5084",
    "Q1637706",
    "Q15284",
    "Q192287",
    "Q3558970",
    "Q1902776",
    "Q2514025",
    "Q735428",
    "Q378636",
    "Q1306755",
    "Q12081657",
    "Q1054813",
    "Q149621",
  ],
};

async function discover() {
  const byQid = new Map();
  for (const [kind, classes] of Object.entries(KINDS)) {
    for (const cls of classes) {
      const q = `SELECT ?item ?label ?coord ?amt ?unit ?rank ?sl WHERE {
  ?item wdt:P31 wd:${cls} ; wdt:P625 ?coord ; wikibase:sitelinks ?sl ; p:P2044 ?st .
  ?st psv:P2044 [ wikibase:quantityAmount ?amt ; wikibase:quantityUnit ?unit ] ; wikibase:rank ?rank .
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> .
  ?item rdfs:label ?label . FILTER(lang(?label) = "en")
}`;
      let rows;
      try {
        rows = await sparql(q);
      } catch (e) {
        console.warn(`${kind} ${cls}: ${e.message}`);
        continue;
      }
      let added = 0;
      for (const b of rows) {
        const qid = b.item.value.split("/").pop();
        const unit = b.unit.value;
        const amt = Number(b.amt.value);
        const rank = b.rank.value.split("#").pop();
        if (rank === "DeprecatedRank") continue;
        const m = unit === FOOT ? amt * 0.3048 : unit === METRE ? amt : null;
        if (m == null) continue;
        let c = byQid.get(qid);
        if (!c) {
          const [lon, lat] = b.coord.value
            .replace(/^Point\(|\)$/g, "")
            .split(" ")
            .map(Number);
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
          c = {
            qid,
            name: b.label.value,
            lat,
            lon,
            kind,
            sl: Number(b.sl.value),
            claims: [],
          };
          byQid.set(qid, c);
          added++;
        }
        if (!c.claims.some((x) => x.amt === amt && x.unit === unit))
          c.claims.push({
            amt,
            unit: unit === FOOT ? "ft" : "m",
            m,
            preferred: rank === "PreferredRank",
          });
      }
      console.log(`${kind} ${cls}: ${rows.length} rows, ${added} new`);
    }
  }
  const out = [...byQid.values()].map((c) => {
    const best = c.claims.find((x) => x.preferred) ?? c.claims[0];
    const ft = c.claims.find(
      (x) => x.unit === "ft" && Math.abs(x.m - best.m) <= 15,
    );
    return {
      qid: c.qid,
      name: c.name,
      lat: c.lat,
      lon: c.lon,
      kind: c.kind,
      sl: c.sl,
      m: Math.round(best.m),
      ft: ft ? Math.round(ft.amt) : null,
      many: c.claims.length,
    };
  });
  write("candidates.json", out);
  console.log(`${out.length} candidates`);
}

/**
 * Keep the places in busy cells whose published height the tiles roughly
 * agree with: at zoom 11 (about 60 m a pixel) and within 100 m here, so a
 * few thousand tiles cover them. The builder checks again at zoom 14 and
 * within 50 m.
 */
async function tiles() {
  const cs = read("density.json").filter((c) => c.cell >= 800);
  const out = [];
  const N = 2000;
  for (let i = 0; i < cs.length; i += N) {
    const part = cs.slice(i, i + N);
    const hs = await heights(part, 11);
    part.forEach((c, k) => {
      const h = hs[k];
      if (h == null) return;
      c.tile = Math.round(h);
      if (Math.abs(c.tile - c.m) <= 100) out.push(c);
    });
    console.log(
      `${Math.min(i + N, cs.length)} / ${cs.length}, kept ${out.length}`,
    );
  }
  write("tiles.json", out);
}

function decodeKey(ch) {
  let c = ch.charCodeAt(0);
  if (c >= 93) c--;
  if (c >= 35) c--;
  return c - 32;
}

/**
 * iNaturalist's research-grade animal records round each place, from its
 * map grid at zoom 7 (cells about 7 km across at mid latitudes): one request
 * covers a tile of about 300 km, so this costs a request per tile, not per
 * place. Only a way to choose which places to ask about properly.
 */
async function density() {
  const cs = read("candidates.json").filter(
    (c) => Math.abs(c.lat) < 84 && c.m > -500 && c.m < 6500,
  );
  const Z = 7;
  const byTile = new Map();
  for (const c of cs) {
    const t = tileXY(c.lat, c.lon, Z);
    const k = `${Math.floor(t.x)}/${Math.floor(t.y)}`;
    if (!byTile.has(k)) byTile.set(k, []);
    byTile.get(k).push([c, t]);
  }
  console.log(`${cs.length} places in ${byTile.size} tiles`);
  let n = 0;
  // Two at a time: each grid takes a couple of seconds to arrive, so starts
  // still come no closer than the 1.1 s api() keeps between them.
  const queue = [...byTile];
  async function worker() {
    while (queue.length) await one(...queue.shift());
  }
  await Promise.all([worker(), worker()]);
  async function one(k, list) {
    const [x, y] = k.split("/").map(Number);
    const j = await api(
      `${V1}grid/${Z}/${x}/${y}.grid.json?${qs({ quality_grade: "research", iconic_taxa: ANIMALS })}`,
    );
    for (const [c, t] of list) {
      const g = j.grid;
      const gx = Math.floor((t.x - x) * g[0].length);
      const gy = Math.floor((t.y - y) * g.length);
      let best = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const row = g[gy + dy];
          if (!row) continue;
          const ch = row[gx + dx];
          if (!ch) continue;
          const key = j.keys[decodeKey(ch)];
          const v = key ? j.data[key]?.cellCount : 0;
          if (v > best) best = v;
        }
      c.cell = best;
    }
    if (++n % 100 === 0) console.log(`${n} / ${byTile.size} tiles`);
    if (n % 500 === 0) write("density.json", cs);
  }
  write("density.json", cs);
  const rich = cs.filter((c) => c.cell >= 1000).length;
  console.log(`${rich} places in cells with 1,000+ records`);
}

/**
 * A named high point for each place that has the animals: the highest
 * Wikidata summit within 25 km, at least 60 m above the place, that the
 * tiles draw within 120 m of its published height. A wider search to 40 km
 * where nothing's nearer.
 */
async function peaks(limit) {
  const prev = existsSync(file("peaks.json")) ? read("peaks.json") : [];
  const done = new Map(prev.map((c) => [c.qid, c]));
  let n = 0;
  // HOW_HIGH_ONLY=Q1,Q2 looks up only these places (the high ones, say).
  const only = process.env.HOW_HIGH_ONLY?.split(",");
  for (const c of ranked(read("tiles.json"))) {
    if (n >= limit) break;
    if (only && !only.includes(c.qid)) continue;
    if (done.has(c.qid)) continue;
    let chosen = null;
    for (const km of [25, 40]) {
      const near = (await summitsNear(c.lat, c.lon, km)).filter(
        (s) =>
          s.qid !== c.qid &&
          s.m > c.m + 60 &&
          s.km > 0.3 &&
          !/^Q\d+$/.test(s.name),
      );
      if (!near.length) continue;
      const hs = await heights(near, 14);
      const ok = near
        .map((s, i) => ({ ...s, tile: Math.round(hs[i]) }))
        .filter((s) => Math.abs(s.tile - s.m) <= 120);
      // The highest that passes, but a near one with an article over a far
      // one only a little higher.
      ok.sort(
        (a, b) =>
          b.m -
          b.km * 8 +
          (b.wiki ? 150 : 0) -
          (a.m - a.km * 8 + (a.wiki ? 150 : 0)),
      );
      if (ok.length) {
        chosen = ok[0];
        break;
      }
    }
    done.set(c.qid, { ...c, peak: chosen });
    if (++n % 25 === 0) {
      write("peaks.json", [...done.values()]);
      console.log(`${n} looked up`);
    }
  }
  write("peaks.json", [...done.values()]);
  const ok = [...done.values()].filter((c) => c.peak);
  console.log(`${done.size} looked up, ${ok.length} with a high point`);
}

/**
 * Places in order of promise, spread over heights so the high ones, which
 * are rarer and less recorded, get their turn: within each band of height,
 * the busiest cells and the best-known places first.
 */
function ranked(cs) {
  const score = (c) => Math.log(1 + c.cell) + 0.5 * Math.log(1 + c.sl);
  const band = (m) =>
    m < 50 ? 0 : m < 600 ? 1 : m < 1500 ? 2 : m < 2500 ? 3 : m < 3500 ? 4 : 5;
  const queues = [[], [], [], [], [], []];
  for (const c of [...cs].sort((a, b) => score(b) - score(a)))
    queues[band(c.m)].push(c);
  const order = [];
  for (let i = 0; order.length < cs.length; i++)
    for (const q of queues) if (q[i]) order.push(q[i]);
  return order;
}

/**
 * The state or province each place with a high point sits in, its country
 * and any protected area it's in, from Wikidata, into regions.json (kept
 * apart from peaks.json, so the two stages can run side by side).
 */
async function regions() {
  const only = process.env.HOW_HIGH_ONLY?.split(",");
  const cs = read("peaks.json").filter(
    (c) => c.peak && (!only || only.includes(c.qid)),
  );
  const out = existsSync(file("regions.json")) ? read("regions.json") : {};
  const level1 = new Map();
  async function isFirstLevel(qid) {
    if (level1.has(qid)) return level1.get(qid);
    const q = `ASK { wd:${qid} wdt:P31/wdt:P279* wd:Q10864048 }`;
    const j = await api(
      `https://query.wikidata.org/sparql?${qs({ query: q, format: "json" })}`,
      { gap: 1200, accept: "application/sparql-results+json" },
    );
    level1.set(qid, Boolean(j.boolean));
    return level1.get(qid);
  }
  let n = 0;
  for (const c of cs) {
    if (out[c.qid]) continue;
    const w = await wikidata(c.qid);
    const countryId = w.country[0] ?? null;
    const r = {
      country: countryId ? (await wikidata(countryId)).name : null,
      park: w.parks[0] ? (await wikidata(w.parks[0])).name : null,
      state: null,
    };
    let up = w.within.slice(0, 2);
    for (let depth = 0; depth < 6 && up.length && !r.state; depth++) {
      const next = [];
      for (const id of up) {
        if (id === countryId) continue;
        // A border summit carries both countries' claims, so the state has
        // to be in the country picked (Fellhorn read "Vorarlberg, Germany").
        if (
          (await isFirstLevel(id)) &&
          (!countryId || (await wikidata(id)).country.includes(countryId))
        ) {
          r.state = (await wikidata(id)).name;
          break;
        }
        next.push(...(await wikidata(id)).within.slice(0, 1));
      }
      up = next;
    }
    out[c.qid] = r;
    if (++n % 50 === 0) {
      write("regions.json", out);
      console.log(`${n} placed`);
    }
  }
  write("regions.json", out);
  console.log(`${Object.keys(out).length} placed`);
}

/** Country names as the page prints them. */
const COUNTRY = {
  "United States of America": "United States",
  "People's Republic of China": "China",
  "Kingdom of the Netherlands": "Netherlands",
  "Republic of Ireland": "Ireland",
  "Kingdom of Denmark": "Denmark",
  "State of Palestine": "Palestine",
};
const slug = (t) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * The places that passed, as spots for scripts/how-high-spots.json, most
 * promising first: never within 5 km of a spot already listed or of each
 * other, and spread over heights so the high ones aren't crowded out.
 */
function spots() {
  const listed = JSON.parse(
    readFileSync(join(import.meta.dirname, "how-high-spots.json"), "utf8"),
  );
  const have = [...listed.daily, ...listed.more];
  const ids = new Set(have.map((s) => s.id));
  const places = new Set(have.map((s) => s.place));
  const where = existsSync(file("regions.json")) ? read("regions.json") : {};
  const cs = read("peaks.json")
    .filter(
      (c) =>
        c.peak &&
        !/^Q\d+$/.test(c.peak.name) &&
        where[c.qid] &&
        !places.has(c.qid),
    )
    .map((c) => ({ ...c, ...where[c.qid] }));
  const order = ranked(cs);
  const out = [];
  const taken = [...have];
  for (const c of order) {
    if (!c.country) continue;
    if (taken.some((t) => kmBetween(t, c) < 5)) continue;
    const country = COUNTRY[c.country] ?? c.country;
    const us = country === "United States";
    const state = c.state && c.state !== c.name ? c.state : null;
    const where = state ? (us ? state : `${state}, ${country}`) : country;
    const region =
      c.park && c.park !== c.name
        ? `${c.park}, ${us ? (state ?? country) : country}`
        : where;
    let id = slug(c.name);
    if (ids.has(id)) id = slug(`${c.name} ${state ?? country}`);
    if (ids.has(id)) id = `${id}-${c.qid.toLowerCase()}`;
    ids.add(id);
    const spot = {
      id,
      name: c.name,
      region,
      state: state ?? undefined,
      country,
      lat: Math.round(c.lat * 1e5) / 1e5,
      lon: Math.round(c.lon * 1e5) / 1e5,
      place: c.qid,
      peak: c.peak.qid,
      kind: c.kind,
    };
    out.push(spot);
    taken.push(spot);
  }
  write("spots.json", out);
  console.log(`${out.length} spots`);
}

/**
 * Adds up to `n` of the found spots to the More list in
 * scripts/how-high-spots.json for the builder. Daily spots are picked from
 * the built More rounds afterwards, by hand.
 */
function merge(n) {
  const f = join(import.meta.dirname, "how-high-spots.json");
  const listed = JSON.parse(readFileSync(f, "utf8"));
  const rejects = existsSync(file("rejects.json")) ? read("rejects.json") : {};
  const have = [...listed.daily, ...listed.more];
  const ids = new Set(have.map((s) => s.id));
  const places = new Set(have.map((s) => s.place));
  let added = 0;
  for (const s of read("spots.json")) {
    if (added >= n) break;
    if (ids.has(s.id) || places.has(s.place) || rejects[s.id]) continue;
    if (have.some((t) => kmBetween(t, s) < 5)) continue;
    listed.more.push(s);
    have.push(s);
    ids.add(s.id);
    places.add(s.place);
    added++;
  }
  writeFileSync(f, JSON.stringify(listed, null, 2) + "\n");
  console.log(
    `added ${added}; ${listed.daily.length} daily and ${listed.more.length} more listed`,
  );
}

/** How many spots each stage has kept, and their heights. */
function report() {
  const where = existsSync(file("regions.json")) ? read("regions.json") : {};
  const cs = existsSync(file("peaks.json"))
    ? read("peaks.json").filter((c) => c.peak)
    : [];
  const bins = [
    -500, 0, 30, 300, 900, 1500, 2100, 2700, 3300, 3900, 4300, 7000,
  ];
  for (let i = 0; i < bins.length - 1; i++) {
    const n = cs.filter((c) => c.m >= bins[i] && c.m < bins[i + 1]).length;
    console.log(
      `${String(bins[i]).padStart(5)} to ${String(bins[i + 1]).padStart(5)} m: ${n}`,
    );
  }
  const by = new Map();
  for (const c of cs) {
    const k = where[c.qid]?.country ?? "?";
    by.set(k, (by.get(k) ?? 0) + 1);
  }
  console.log(
    [...by]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([k, v]) => `${k} ${v}`)
      .join(", "),
  );
  console.log(
    `${cs.length} with a high point, ${Object.keys(where).length} placed`,
  );
}

const [stage, arg] = process.argv.slice(2);
if (stage === "discover") await discover();
else if (stage === "tiles") await tiles();
else if (stage === "density") await density();
else if (stage === "peaks") await peaks(Number(arg) || 1500);
else if (stage === "regions") await regions();
else if (stage === "report") report();
else if (stage === "spots") spots();
else if (stage === "merge") merge(Number(arg) || 100);
else
  console.log(
    "stages: discover, tiles, density, inat [n], peaks, regions, report",
  );

export { kmBetween };
