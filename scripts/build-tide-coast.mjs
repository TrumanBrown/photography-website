#!/usr/bin/env node
/**
 * Builds public/tide-coast/v1/ for the tide pooling page's coast: pick any
 * point on Washington's shore, see its tide and what's been recorded there.
 *
 *  - Shoreline: US Census generalized state boundary (TIGERweb, public
 *    domain). Canada and Oregon behind it: Natural Earth (public domain).
 *  - Names: USGS GNIS (public domain).
 *  - Tides: NOAA CO-OPS harmonic constituents for the bigger stations, and
 *    NOAA's differences for the small ones. src/lib/tide-coast/tides.ts turns
 *    them into heights in the browser.
 *  - Animals: research-grade and unconfirmed records in iNaturalist's open
 *    data, for the same groups as the page's own grid, placed to within 500 m
 *    and within 600 m of the shore. Counts are kept per square of about 0.7
 *    by 0.7 miles, so no record's exact spot is in the file. iNaturalist hides
 *    where protected animals are (pinto abalone here), and those are left out.
 *
 * Needs ~/.cache/puzzles/inat-open (docs/hobbies.md) the first time. Downloads
 * are kept in ~/.cache/tide-coast.
 *
 *   node scripts/build-tide-coast.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const VERSION = 1;
const HOME = process.env.HOME;
const DIR = `${HOME}/.cache/tide-coast/`;
const OUT = `public/tide-coast/v${VERSION}/`;
mkdirSync(DIR + "noaa", { recursive: true });
mkdirSync(DIR + "photos", { recursive: true });
mkdirSync(OUT + "animals", { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function kept(name, url, raw = false) {
  const f = DIR + name;
  if (!existsSync(f)) {
    let ok = false;
    for (let i = 0; i < 4 && !ok; i++) {
      const r = await fetch(url, {
        headers: { "User-Agent": "trumanbrown.com build" },
      }).catch(() => null);
      if (r?.ok) {
        writeFileSync(f, Buffer.from(await r.arrayBuffer()));
        ok = true;
      } else await wait(1500 * (i + 1));
    }
    if (!ok) throw new Error(`couldn't fetch ${url}`);
  }
  return raw ? readFileSync(f) : JSON.parse(readFileSync(f, "utf8"));
}

/* ------------------------------------------------------------- the shore */

/** What the map covers, and the squares counts are kept in. */
const BOX = { w: -124.9, s: 46.2, e: -122.1, n: 49.03 };
const CELL = { x: 0.015, y: 0.01 };
const NX = Math.ceil((BOX.e - BOX.w) / CELL.x);
const NY = Math.ceil((BOX.n - BOX.s) / CELL.y);
const KX = Math.cos((47.8 * Math.PI) / 180) * 111.32;
const KY = 111.2;
const tiger =
  "https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2023/State_County/MapServer/7/query?" +
  new URLSearchParams({
    where: "STATE='53'",
    outFields: "NAME",
    f: "geojson",
    outSR: "4326",
    geometryPrecision: "5",
  });
const land = (await kept("wa-land-full.json", tiger)).features[0].geometry
  .coordinates;
const near = await kept(
  "ne-land.json",
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson",
);

/** Cuts a ring to a box, so nothing far away ships. */
function clip(ring, b) {
  const sides = [
    [
      (p) => p[0] >= b.w,
      (p, q) => [b.w, p[1] + ((q[1] - p[1]) * (b.w - p[0])) / (q[0] - p[0])],
    ],
    [
      (p) => p[0] <= b.e,
      (p, q) => [b.e, p[1] + ((q[1] - p[1]) * (b.e - p[0])) / (q[0] - p[0])],
    ],
    [
      (p) => p[1] >= b.s,
      (p, q) => [p[0] + ((q[0] - p[0]) * (b.s - p[1])) / (q[1] - p[1]), b.s],
    ],
    [
      (p) => p[1] <= b.n,
      (p, q) => [p[0] + ((q[0] - p[0]) * (b.n - p[1])) / (q[1] - p[1]), b.n],
    ],
  ];
  let r = ring;
  for (const [inside, cut] of sides) {
    const out = [];
    for (let i = 0; i < r.length; i++) {
      const [p, q] = [r[i], r[(i + 1) % r.length]];
      if (inside(p)) out.push(p);
      if (inside(p) !== inside(q)) out.push(cut(p, q));
    }
    r = out;
  }
  return r;
}
const wide = { w: BOX.w - 0.6, s: BOX.s - 0.5, e: BOX.e + 1.6, n: BOX.n + 0.5 };
const shore = land
  .flat()
  .map((r) => clip(r, wide))
  .filter((r) => r.length > 3);
const beyond = near.features
  .flatMap((f) =>
    f.geometry.type === "MultiPolygon"
      ? f.geometry.coordinates
      : [f.geometry.coordinates],
  )
  .flatMap(([r]) => {
    // Only what isn't Washington, or its rougher outline shows round the edges
    // of the Census one: the mainland past each border, and Canada's islands.
    if (r.length > 5000)
      return [clip(r, { ...wide, s: 49.0 }), clip(r, { ...wide, n: 46.23 })];
    const mid = r.reduce(
      (t, p) => [t[0] + p[0] / r.length, t[1] + p[1] / r.length],
      [0, 0],
    );
    return mid[1] > 48.99 || (mid[0] < -123.2 && mid[1] > 48.3)
      ? [clip(r, wide)]
      : [];
  })
  .filter((r) => r.length > 3);
/** Rings as whole ten-thousandths of a degree (about 30 feet), each point from the last. */
const packed = (rings) =>
  rings.map((r) => {
    const out = [];
    let [px, py] = [0, 0];
    for (const [x, y] of r) {
      const q = [Math.round((x - BOX.w) * 1e4), Math.round((y - BOX.s) * 1e4)];
      if (out.length && q[0] === px && q[1] === py) continue;
      out.push(q[0] - px, q[1] - py);
      [px, py] = q;
    }
    return out;
  });

/* Shore segments in kilometres, without the straight borders with Canada, Idaho and the box. */
const segs = [];
const edge = (v, e) => Math.abs(v - e) < 1e-6;
for (const r of shore)
  for (let i = 0; i < r.length; i++) {
    const [a, b] = [r[i], r[(i + 1) % r.length]];
    if (
      (edge(a[0], wide.e) && edge(b[0], wide.e)) ||
      Math.max(a[0], b[0]) > -122.0
    )
      continue;
    if (Math.min(a[1], b[1]) > 48.99 && Math.abs(a[0] - b[0]) > 0.02) continue;
    segs.push([a[0] * KX, a[1] * KY, b[0] * KX, b[1] * KY]);
  }
const G = 5;
const grid = new Map();
segs.forEach((s, i) => {
  for (
    let x = Math.floor(Math.min(s[0], s[2]) / G) - 1;
    x <= Math.floor(Math.max(s[0], s[2]) / G) + 1;
    x++
  )
    for (
      let y = Math.floor(Math.min(s[1], s[3]) / G) - 1;
      y <= Math.floor(Math.max(s[1], s[3]) / G) + 1;
      y++
    ) {
      const k = `${x},${y}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    }
});
/** Kilometres to the shore, or Infinity past about 5. */
function toShore(lng, lat) {
  const [x, y] = [lng * KX, lat * KY];
  let best = Infinity;
  for (const i of grid.get(`${Math.floor(x / G)},${Math.floor(y / G)}`) ?? []) {
    const [ax, ay, bx, by] = segs[i];
    const l = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l),
    );
    best = Math.min(
      best,
      Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y),
    );
  }
  return best;
}
const onLand = (lng, lat) => {
  let hit = false;
  for (const r of shore)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (
        r[i][1] > lat !== r[j][1] > lat &&
        lng <
          ((r[j][0] - r[i][0]) * (lat - r[i][1])) / (r[j][1] - r[i][1]) +
            r[i][0]
      )
        hit = !hit;
  return hit;
};
const MASK = 0.005;
const MW = Math.ceil((BOX.e - BOX.w) / MASK);
const MH = Math.ceil((BOX.n - BOX.s) / MASK);
const dry = new Uint8Array(MW * MH);
for (let y = 0; y < MH; y++)
  for (let x = 0; x < MW; x++)
    dry[y * MW + x] = onLand(BOX.w + (x + 0.5) * MASK, BOX.s + (y + 0.5) * MASK)
      ? 1
      : 0;

/* ------------------------------------------------------------- the tides */

const NOAA = "https://api.tidesandcurrents.noaa.gov/";
const all = (
  await kept(
    "st.json",
    `${NOAA}mdapi/prod/webapi/stations.json?type=tidepredictions`,
  )
).stations;
const inBox = all.filter(
  (s) => s.lat >= BOX.s && s.lat <= BOX.n && s.lng >= BOX.w && s.lng <= BOX.e,
);
writeFileSync(DIR + "names.txt", inBox.map((s) => s.name).join("\n"));
const { CONSTITUENTS, heights } =
  await import("../src/lib/tide-coast/tides.ts");
const tidy = (n) =>
  n
    .replace(/,? (Wash\.?|Oreg\.?|Oregon|PUGET SOUND|Puget Sound)$/i, "")
    .replace(/\s*\(.*?\)/g, "")
    .split(",")[0]
    .toLowerCase()
    .replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
    .replace(/'S\b/g, "'s")
    .replace(/\bNas\b/, "NAS")
    .replace(/\bSt\. Park\b/, "State Park")
    .trim();
const refs = [];
const refAt = new Map();
const stations = [];
async function reference(id, name) {
  if (refAt.has(id)) return refAt.get(id);
  const har = (
    await kept(
      `noaa/har-${id}.json`,
      `${NOAA}mdapi/prod/webapi/stations/${id}/harcon.json?units=english`,
    )
  ).HarmonicConstituents;
  const hr = (
    await kept(
      `noaa/hr-${id}.json`,
      `${NOAA}api/prod/datagetter?begin_date=20270301&end_date=20270331&station=${id}&product=predictions&datum=MLLW&time_zone=gmt&interval=h&units=english&format=json&application=trumanbrown.com`,
    )
  ).predictions;
  if (!har?.length || !hr?.length) return -1;
  const by = new Map(har.map((h) => [h.name, h]));
  const r = {
    id,
    name: tidy(name),
    z0: 0,
    amp: CONSTITUENTS.map(([n]) => by.get(n)?.amplitude ?? 0),
    lag: CONSTITUENTS.map(([n]) => by.get(n)?.phase_GMT ?? 0),
  };
  // NOAA doesn't give every station's mean sea level, so it's what's left over from its own predictions.
  const mine = heights(
    r,
    Date.parse(hr[0].t.replace(" ", "T") + "Z"),
    3600000,
    hr.length,
  );
  const left = hr.map((x, i) => Number(x.v) - mine[i]);
  r.z0 =
    Math.round((left.reduce((a, b) => a + b, 0) / left.length) * 1000) / 1000;
  const worst = Math.max(...left.map((v) => Math.abs(v - r.z0)));
  if (worst > 0.12) console.log("  off by", worst.toFixed(2), "ft:", r.name);
  refAt.set(id, refs.push(r) - 1);
  return refs.length - 1;
}
for (const s of inBox) {
  const at = [Math.round(s.lat * 1e4) / 1e4, Math.round(s.lng * 1e4) / 1e4];
  if (s.type === "R") {
    const ref = await reference(s.id, s.name);
    if (ref >= 0) stations.push({ id: s.id, name: tidy(s.name), at, ref });
  } else {
    const o = await kept(
      `noaa/off-${s.id}.json`,
      `${NOAA}mdapi/prod/webapi/stations/${s.id}/tidepredoffsets.json`,
    );
    const from = all.find((x) => x.id === o.refStationId);
    const ref = from ? await reference(from.id, from.name) : -1;
    if (ref < 0) continue;
    stations.push({
      id: s.id,
      name: tidy(s.name),
      at,
      ref,
      off: {
        hi: o.timeOffsetHighTide,
        lo: o.timeOffsetLowTide,
        up: o.heightOffsetHighTide,
        down: o.heightOffsetLowTide,
        times: o.heightAdjustedType === "R",
      },
    });
  }
}
/** The station a stretch of shore follows: near it, by water if it can be. */
function stationFor(lng, lat) {
  let best = [Infinity, 0];
  stations.forEach((s, i) => {
    const [dx, dy] = [(s.at[1] - lng) * KX, (s.at[0] - lat) * KY];
    const d = Math.hypot(dx, dy);
    if (d >= best[0]) return;
    const n = Math.ceil(d / 0.4);
    let over = 0;
    for (let k = 1; k < n; k++) {
      const x = Math.floor((lng + ((s.at[1] - lng) * k) / n - BOX.w) / MASK);
      const y = Math.floor((lat + ((s.at[0] - lat) * k) / n - BOX.s) / MASK);
      if (x >= 0 && y >= 0 && x < MW && y < MH) over += dry[y * MW + x];
    }
    const cost = d + (over / Math.max(1, n)) * d * 5;
    if (cost < best[0]) best = [cost, i];
  });
  return best[1];
}

/* ------------------------------------------------------------ the animals */

if (!existsSync(DIR + "obs.csv")) {
  const c = JSON.parse(
    readFileSync("src/content/hobbies/tide-pooling.json", "utf8"),
  ).inaturalist;
  const list = (l) =>
    JSON.stringify(l.map((t) => String(t.id))).replaceAll('"', "'");
  const line = "string_split(ancestry||'/'||taxon_id,'/')";
  execFileSync(
    "python3",
    [
      "-c",
      `
import duckdb
con=duckdb.connect('${HOME}/.cache/puzzles/inat-open/inat.duckdb',read_only=True)
con.execute("PRAGMA threads=4; PRAGMA memory_limit='2GB'; PRAGMA temp_directory='${DIR}tmp'")
con.execute("""CREATE TEMP TABLE tx AS SELECT taxon_id,name,rank,rank_level,ancestry FROM taxa WHERE list_has_any(${line},${list(c.taxa)}) AND NOT list_has_any(${line},${list(c.withoutTaxa)})""")
con.execute("""COPY (SELECT o.taxon_id,tx.name,tx.rank,tx.rank_level,tx.ancestry,round(o.lat,5) lat,round(o.lng,5) lng,o.acc,o.grade,o.month,o.year,o.observer_id FROM obs o JOIN tx USING(taxon_id) WHERE o.lat BETWEEN ${BOX.s} AND ${BOX.n} AND o.lng BETWEEN ${BOX.w} AND ${BOX.e} AND o.grade IN ('research','needs_id')) TO '${DIR}obs.csv' (HEADER)""")`,
    ],
    {
      env: { ...process.env, PYTHONPATH: `${HOME}/.cache/puzzles/pylib` },
      stdio: "inherit",
    },
  );
}
const [head, ...lines] = readFileSync(DIR + "obs.csv", "utf8")
  .trim()
  .split("\n");
const col = Object.fromEntries(head.split(",").map((h, i) => [h, i]));
const LEFT_OUT = new Set(["Haliotis kamtschatkana"]);
const total = new Map();
const tally = new Map();
let used = 0;
for (const l of lines) {
  const c = l.split(",");
  if (
    c[col.rank] !== "species" ||
    !c[col.acc] ||
    Number(c[col.acc]) > 500 ||
    !c[col.month] ||
    LEFT_OUT.has(c[col.name])
  )
    continue;
  const [lat, lng] = [Number(c[col.lat]), Number(c[col.lng])];
  if (toShore(lng, lat) > 0.6) continue;
  used++;
  const id = Number(c[col.taxon_id]);
  total.set(id, (total.get(id) ?? 0) + 1);
  const cell =
    Math.floor((lat - BOX.s) / CELL.y) * NX +
    Math.floor((lng - BOX.w) / CELL.x);
  const k = `${cell},${id},${c[col.month]}`;
  tally.set(k, (tally.get(k) ?? 0) + 1);
}
const ids = [...total]
  .filter(([, n]) => n >= 60)
  .sort((a, b) => b[1] - a[1])
  .map(([id]) => id);
const taxa = [];
for (let i = 0; i < ids.length; i += 30)
  taxa.push(
    ...(
      await kept(
        `taxa-${VERSION}-${i}.json`,
        `https://api.inaturalist.org/v1/taxa/${ids.slice(i, i + 30).join(",")}?locale=en`,
      )
    ).results,
  );
const FREE = new Set(["cc0", "cc-by"]);
/** Picked by eye, where the usual photo hid the animal, had a person or writing in it, or was a gull eating it. */
const PICKS = {
  84265: 206415147,
  69170: 732651771,
  786996: 23262597,
  62806: 582779591,
  49163: 5654222,
  63679: 30720892,
  60021: 531916150,
  48479: 404714011,
  201707: 560315697,
  1595307: 667247262,
  126927: 471924168,
  1668630: 10702044,
};
const { speciesName } = await import("../src/lib/species-name.js");
const animals = [];
for (const id of ids) {
  const t = taxa.find((x) => x.id === id);
  if (!t) continue;
  let photo = t.default_photo;
  if (PICKS[id] || !FREE.has(photo?.license_code)) {
    const more = await kept(
      `photo${PICKS[id] ? "s" : ""}-${id}.json`,
      `https://api.inaturalist.org/v1/observations?taxon_id=${id}&quality_grade=research&photo_license=cc0,cc-by&order_by=votes&per_page=14`,
    );
    photo = more.results
      .flatMap((o) => o.photos ?? [])
      .find((p) => (PICKS[id] ? p.id === PICKS[id] : FREE.has(p.license_code)));
  }
  if (!photo) continue;
  const jpg = await kept(
    `photos/${photo.id}.jpg`,
    photo.url.replace("square", "small"),
    true,
  );
  await sharp(jpg)
    .resize(128, 128, { fit: "cover", position: "attention" })
    .webp({ quality: 74 })
    .toFile(`${OUT}animals/${id}.webp`);
  const by = /^\(c\) ([^,]+)/.exec(photo.attribution ?? "")?.[1];
  animals.push({
    id,
    n: t.preferred_common_name ? speciesName(t.preferred_common_name) : t.name,
    s: t.name,
    ...(photo.license_code === "cc-by" && by ? { by } : {}),
  });
}
const place = new Map(animals.map((a, i) => [a.id, i]));

/* Each square on the shore: its number, its tide station, then its counts by animal and month. */
const cells = new Map();
for (let y = 0; y < NY; y++)
  for (let x = 0; x < NX; x++)
    if (toShore(BOX.w + (x + 0.5) * CELL.x, BOX.s + (y + 0.5) * CELL.y) < 1.3)
      cells.set(y * NX + x, []);
for (const [k, n] of tally) {
  const [cell, id, month] = k.split(",").map(Number);
  if (!place.has(id)) continue;
  if (!cells.has(cell)) cells.set(cell, []);
  cells.get(cell).push([place.get(id), month, Math.min(255, n)]);
}
const bytes = [];
for (const [cell, list] of [...cells].sort((a, b) => a[0] - b[0])) {
  const lng = BOX.w + ((cell % NX) + 0.5) * CELL.x;
  const lat = BOX.s + (Math.floor(cell / NX) + 0.5) * CELL.y;
  bytes.push(
    cell & 255,
    cell >> 8,
    stationFor(lng, lat),
    list.length & 255,
    list.length >> 8,
  );
  for (const t of list.sort((a, b) => a[0] - b[0] || a[1] - b[1]))
    bytes.push(...t);
}
writeFileSync(OUT + "counts.bin", Uint8Array.from(bytes));

/* ------------------------------------------------------------- the names */

const zip =
  "https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_WA_Text.zip";
if (!existsSync(DIR + "gnis.txt"))
  throw new Error(`unzip DomesticNames_WA.txt from ${zip} to ${DIR}gnis.txt`);
const KINDS = { Beach: 0, Cape: 1, Island: 2, Bay: 3, "Populated Place": 4 };
const names = new Map();
for (const l of readFileSync(DIR + "gnis.txt", "utf8")
  .split("\n")
  .slice(1)) {
  const c = l.split("|");
  const kind = KINDS[c[2]];
  const [lat, lng] = [Number(c[15]), Number(c[16])];
  if (
    kind === undefined ||
    !(lat > BOX.s && lat < BOX.n && lng > BOX.w && lng < BOX.e) ||
    /\(historical\)/i.test(c[1])
  )
    continue;
  if (toShore(lng, lat) > (kind === 2 || kind === 3 ? 2.5 : 1.2)) continue;
  const key = `${c[1]}|${c[5]}`;
  if (!names.has(key) || names.get(key)[3] > kind)
    names.set(key, [
      c[1],
      Math.round((lng - BOX.w) * 1e4),
      Math.round((lat - BOX.s) * 1e4),
      kind,
      c[5],
    ]);
}
const counties = [...new Set([...names.values()].map((n) => n[4]))].sort();

writeFileSync(
  OUT + "coast.json",
  JSON.stringify({
    box: BOX,
    cell: CELL,
    nx: NX,
    shore: packed(shore),
    beyond: packed(beyond),
    counties,
    places: [...names.values()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map((n) => [n[0], n[1], n[2], n[3], counties.indexOf(n[4])]),
    refs: refs.map((r) => ({
      ...r,
      lag: r.lag.map((v) => Math.round(v * 10) / 10),
    })),
    stations,
    animals,
  }),
);
console.log(
  `${used} records, ${animals.length} animals, ${cells.size} squares, ${stations.length} stations, ${names.size} names, ${shore.length} rings`,
);
console.log(
  `coast.json ${(readFileSync(OUT + "coast.json").length / 1024).toFixed(0)} KB, counts.bin ${(bytes.length / 1024).toFixed(0)} KB`,
);
