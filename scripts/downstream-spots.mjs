/**
 * Candidate spots for Downstream (scripts/build-downstream.mjs --spots):
 * named places in the lower 48 that have a GNIS feature and an English
 * Wikipedia article, so a player has a chance of knowing them and every spot
 * can be checked against two sources.
 *
 *  - Wikidata (query.wikidata.org): items with a GNIS ID (P590) and an
 *    English Wikipedia article, by kind (mountains and summits, passes,
 *    lakes and reservoirs, parks, towns with at least 2,500 people), with
 *    Wikipedia's coordinates (P625) and how many wikis have an article.
 *  - The USGS GNIS national file (DomesticNames_National_Text.zip, 2026):
 *    the official name, class, state and point for each GNIS ID. A spot is
 *    always named and placed by GNIS; Wikidata only says it's notable and
 *    gives a second set of coordinates to check the point against.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { CACHE, get, UA } from "./downstream-fetch.mjs";

const GNIS_ZIP =
  "https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_National_Text.zip";

/** The lower 48 and DC, the states NHDPlus V2 covers end to end. */
export const LOWER48 = new Set([
  "Alabama",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "District of Columbia",
  "Florida",
  "Georgia",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
]);

const KINDS = {
  summit: { cls: ["Q8502", "Q207326", "Q54050", "Q8072"], gnis: ["Summit"] },
  pass: { cls: ["Q133056"], gnis: ["Gap"] },
  lake: { cls: ["Q23397", "Q131681"], gnis: ["Lake", "Reservoir"] },
  park: {
    cls: ["Q46169", "Q1761072", "Q22698", "Q22746", "Q893775"],
    gnis: ["Park"],
  },
  town: {
    cls: ["Q1093829", "Q15127012", "Q751708", "Q4946305", "Q498162"],
    gnis: ["Populated Place", "Civil", "Census"],
    pop: 2500,
  },
};

function sparql(kind, cls, digit) {
  const k = KINDS[kind];
  return `SELECT ?item ?gnis ?title ?coord ?sl ${k.pop ? "?pop" : ""} WHERE {
  ?item wdt:P31 wd:${cls} ; wdt:P590 ?gnis ; wikibase:sitelinks ?sl .
  ${digit ? `FILTER(STRSTARTS(?gnis, "${digit}"))` : ""}
  ${k.pop ? `?item wdt:P1082 ?pop . FILTER(?pop >= ${k.pop})` : ""}
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  OPTIONAL { ?item wdt:P625 ?coord }
}`;
}

/** One class's rows, split by the GNIS ID's first digit if it's too big. */
async function wikidataClass(kind, cls, digit = "") {
  const url =
    "https://query.wikidata.org/sparql?format=json&query=" +
    encodeURIComponent(sparql(kind, cls, digit));
  try {
    return (await get(url, { tries: 2 })).results.bindings;
  } catch (err) {
    if (digit.length >= 2) throw err;
    console.log(`  Wikidata ${cls} ${digit || "all"} too big, splitting`);
    const out = [];
    for (const d of "0123456789")
      out.push(...(await wikidataClass(kind, cls, digit + d)));
    return out;
  }
}

async function wikidata(kind) {
  const rows = [];
  for (const cls of KINDS[kind].cls)
    rows.push(...(await wikidataClass(kind, cls)));
  return rows.map((b) => {
    const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.coord?.value ?? "");
    return {
      qid: b.item.value.split("/").pop(),
      gnis: Number(b.gnis.value),
      title: b.title.value,
      sl: Number(b.sl.value),
      pop: b.pop ? Number(b.pop.value) : null,
      wd: m ? [Number(m[1]), Number(m[2])] : null,
    };
  });
}

/**
 * The GNIS national file, by feature ID: the IDs asked for, every feature of
 * the classes asked for, or (with neither) the waters and the kinds of spot
 * the puzzle uses.
 */
export async function gnisFile(ids, classes) {
  const dir = join(CACHE, "gnis");
  const txt = join(dir, "Text", "DomesticNames_National.txt");
  if (!existsSync(txt)) {
    mkdirSync(dir, { recursive: true });
    const zip = await get(GNIS_ZIP, { json: false });
    writeFileSync(join(dir, "DomesticNames_National_Text.zip"), zip);
    const { execFileSync } = await import("node:child_process");
    execFileSync("python3", [
      "-c",
      `import zipfile; zipfile.ZipFile(${JSON.stringify(join(dir, "DomesticNames_National_Text.zip"))}).extractall(${JSON.stringify(dir)})`,
    ]);
  }
  const want = ids ? new Set(ids) : null;
  const cls = new Set(
    classes ??
      (ids
        ? []
        : [
            "Stream",
            "Lake",
            "Reservoir",
            "Canal",
            "Bay",
            "Channel",
            "Gut",
            "Swamp",
            "Sea",
            "Rapids",
            "Falls",
            "Summit",
            "Gap",
            "Populated Place",
            "Valley",
            "Civil",
            "Census",
          ]),
  );
  const out = new Map();
  const text = readFileSync(txt, "utf8");
  let start = text.indexOf("\n") + 1;
  while (start < text.length) {
    let end = text.indexOf("\n", start);
    if (end < 0) end = text.length;
    const line = text.slice(start, end);
    start = end + 1;
    const bar = line.indexOf("|");
    const id = Number(line.slice(0, bar));
    const bar2 = line.indexOf("|", line.indexOf("|", bar + 1) + 1);
    const c = line.slice(line.indexOf("|", bar + 1) + 1, bar2);
    if (!(want?.has(id) || cls.has(c))) continue;
    const f = line.replace(/\r$/, "").split("|");
    out.set(id, {
      id,
      name: f[1],
      cls: f[2],
      state: f[3],
      county: f[5],
      lat: Number(f[15]),
      lon: Number(f[16]),
      // A stream's source, where GNIS has one.
      ...(f[19] ? { slat: Number(f[19]), slon: Number(f[20]) } : {}),
    });
  }
  return out;
}

/** Every candidate, joined to GNIS, in the lower 48. */
export async function candidates() {
  const all = [];
  for (const kind of Object.keys(KINDS)) {
    const rows = await wikidata(kind);
    console.log(`  Wikidata ${kind}: ${rows.length} rows`);
    for (const r of rows) all.push({ ...r, kind });
  }
  const g = await gnisFile(all.map((r) => r.gnis));
  // Wikidata often gives a town the GNIS ID of its government ("City of
  // Seattle", a Civil feature); the spot is the town itself, GNIS's
  // Populated Place of the same name nearby.
  const places = new Map();
  for (const f of (await gnisFile(null, ["Populated Place"])).values()) {
    const k = `${f.name}|${f.state}`;
    if (!places.has(k)) places.set(k, []);
    places.get(k).push(f);
  }
  const placeFor = (f) => {
    const name = f.name.replace(
      /^(City|Town|Village|Borough|Township|Charter Township|Municipality|Town and Village|City and County|Consolidated City|Metropolitan Government) of /,
      "",
    );
    const near = (places.get(`${name}|${f.state}`) ?? [])
      .map((p) => ({ p, d: Math.hypot(p.lon - f.lon, p.lat - f.lat) }))
      .sort((a, b) => a.d - b.d)[0];
    return near && near.d < 0.15 ? near.p : null;
  };
  const seen = new Map();
  for (const r of all) {
    let f = g.get(r.gnis);
    if (f && r.kind === "town" && f.cls !== "Populated Place") {
      const p = placeFor(f);
      if (!p) continue;
      f = p;
      r.gnis = p.id;
    }
    if (!f || !LOWER48.has(f.state)) continue;
    // A lake drained or a town gone keeps its GNIS name with "(historical)".
    if (/\(historical\)/i.test(f.name)) continue;
    if (!KINDS[r.kind].gnis.includes(f.cls)) continue;
    if (!f.lat || !f.lon) continue;
    const prev = seen.get(r.gnis);
    if (prev && (prev.pop ?? 0) >= (r.pop ?? 0)) continue;
    seen.set(r.gnis, { ...r, f });
  }
  return [...seen.values()];
}

export { UA };
