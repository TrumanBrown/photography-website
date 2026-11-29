#!/usr/bin/env node
/**
 * Resolves Out of place's candidate places (out-of-place-candidates.mjs) to
 * real iNaturalist places and keeps the ones the puzzle can use:
 *
 *   node scripts/resolve-out-of-place-places.mjs
 *
 * For each name it asks iNaturalist's place search, takes the best match in
 * the right country, and reads how many research-grade animal records the
 * place has in each month (observations/histogram). It keeps a place when:
 *
 *  - its boundary box is between 3 and 900 km corner to corner, a place you
 *    can point at on a world map, not a dot and not half a continent;
 *  - its busiest month has at least MIN_MONTH research-grade animal records;
 *  - its box touches none of Narrow nature's daily places, nor the four it
 *    holds back, so Out of place never gives away a day of Narrow nature;
 *  - it doesn't sit on top of a place already kept (two candidates whose
 *    boxes overlap mostly are the same place to a player): the busier wins.
 *
 * Writes scripts/out-of-place-places.json (committed), every kept place with
 * its id, name, box, country code, region and records by month, and prints
 * what it dropped and why. Narrow nature's More lists places, which the
 * first fourteen days use, are added from day-list-extra.json as they are.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { CANDIDATES } from "./out-of-place-candidates.mjs";
import {
  CC_CONTINENT,
  REGIONS,
  api,
  boxOf,
  centre,
  diagonal,
  km,
  overlaps,
  readJson,
  root,
  stats,
} from "./out-of-place-inat.mjs";

const OUT = join(root, "scripts/out-of-place-places.json");

/**
 * Places iNaturalist has under a name a player shouldn't read on the
 * answer ("RB ESP 15. Reserva de la Biosfera Cabo de Gata - Níjar..."), by
 * place id, with the name to show. Each is the same ground, named as people
 * know it.
 */
const LABELS = {
  11134: "Souss-Massa-Drâa",
  159658: "Los Tuxtlas",
  180443: "Sierra de Guadarrama",
  174402: "iSimangaliso Wetland Park",
  67600: "Banks Peninsula",
  175366: "The Mornington Peninsula",
  224945: "Cévennes National Park",
  54827: "Calanques National Park",
  141371: "Sumaco Biosphere Reserve",
  133045: "Costanera Sur",
  143350: "The Vienna Woods",
  164294: "Lake Neusiedl",
  60655: "Ria Formosa",
  195145: "Mindo",
  27840: "Xishuangbanna",
  55243: "Cumbres de Monterrey",
  241528: "The Lüneburg Heath",
  64188: "Lanzarote",
  8187: "Gran Canaria",
  64186: "Fuerteventura",
  121014: "The Harz",
  129433: "The Cederberg",
  142910: "Mols Bjerge",
  237788: "The Po Delta",
  142099: "Ballons des Vosges",
  141796: "The Vercors",
  146912: "The Luberon",
  146940: "La Brenne",
  81714: "Fundy National Park",
  210245: "Lake Balaton",
  10061: "Arrábida",
  19096: "Noosa",
  180347: "Murramarang National Park",
  98382: "Berchtesgaden",
  148634: "Croajingolong",
  60631: "Sintra-Cascais",
  146690: "The Garden Route",
  178647: "Monte Baldo",
  200892: "Cabo de Gata",
  91238: "Palo Duro Canyon",
  91239: "Caprock Canyons",
  191345: "The Pale di San Martino",
  142599: "Lizard Island",
  189912: "Iron Range",
  55199: "Cabo Pulmo",
  163549: "Morton National Park",
  222277: "Île de Ré",
  181962: "Wilsons Promontory",
  40471: "Kaikōura",
  176434: "The Atherton Tablelands",
  133828: "The Hauraki Gulf",
  163276: "The Peak District",
  144109: "The Mount Lofty Ranges",
  200957: "Sierra de Grazalema",
  210513: "Munnar",
  55342: "Tehuacán-Cuicatlán",
  183985: "North Stradbroke Island",
  211870: "Mapungubwe",
  55336: "Sierra Gorda",
  55322: "Ría Celestún",
  131064: "Orkney",
  166538: "The Springbrook Plateau",
  217282: "The Bükk Mountains",
  215658: "Montseny",
  184588: "El Palmar",
  225734: "The Apuseni Mountains",
  57498: "Sam Houston National Forest",
  141509: "Enchanted Rock",
  121451: "The Waitākere Ranges",
  30476: "Shetland",
  98589: "Bitburg-Prüm",
  210477: "Mammoth Cave National Park",
  64340: "S'Albufera de Mallorca",
  197333: "Fitzgerald River",
  164465: "Podyjí",
  138752: "Lost Maples",
  180442: "Ordesa y Monte Perdido",
  143357: "Donau-Auen",
  200802: "The Isles of Scilly",
  14731: "The Grampians",
  131311: "Liwonde National Park",
  197330: "Kalbarri",
  203207: "The Lower Oder Valley",
  201552: "Somiedo",
  241338: "Kiskunság National Park",
  152162: "Chugach State Park",
  215820: "Pico Bonito",
  131982: "The Gargano",
  141797: "The Écrins",
  225549: "The Bucegi Mountains",
  131987: "The Foreste Casentinesi",
  210789: "Gifford Pinchot National Forest",
  211915: "San Isabel National Forest",
  68875: "Port-Cros",
  242137: "The Isle of Arran",
  98361: "Schwarzwald-Baar",
  222739: "Wuyishan",
  55334: "Sierra de San Pedro Mártir",
  70461: "The Monti Sibillini",
  55233: "Chamela-Cuixmala",
  205628: "Isla Isabel",
  184590: "Los Glaciares",
  68653: "Machalilla",
  60644: "Peneda-Gerês",
  189627: "The Forest of Fontainebleau",
  10290: "The Faroe Islands",
  69235: "Manuel Antonio National Park",
  98480: "Vorpommern-Rügen",
  90978: "Davis Mountains State Park",
  31899: "West Lombok",
  70611: "Alpine National Park",
  68638: "Carara National Park",
  69229: "Cahuita National Park",
  131205: "El Cielo",
  26980: "Puerto Princesa",
  4570: "Santa Catalina Island",
  210454: "Thattekad",
  72167: "Zuid-Kennemerland",
  46003: "Ko Chang",
  68872: "The Écrins",
  145949: "Gesäuse",
  70336: "Müritz National Park",
  71235: "The Lower Oder Valley",
  70334: "Šumava",
  70428: "Podyjí",
  69014: "Niokolo-Koba",
  72143: "The Eifel",
  70634: "The Gargano",
  69469: "The Dolomiti Bellunesi",
  123834: "Monongahela National Forest",
  68572: "El Palmar",
  69466: "Sierra de San Pedro Mártir",
  71811: "Cabo Pulmo",
  38078: "Celestún",
  55127: "Mapungubwe",
  184456: "Nahuel Huapi",
  68689: "Brownsberg",
};
/** Places that matched a name but aren't the place, or skew what's recorded. */
const SKIP = {
  164791: "a lodge's grounds, not Arenal Volcano National Park",
  119922: "takes in the Toronto Zoo",
  188522: "a sea slug census, nearly every record a sea slug",
  128237: "a hotel's grounds, not Machu Picchu",
};
const MIN_MONTH = 600;
/** Narrow nature's daily places it holds back from the rotation for now. */
const NN_HELD = [150778, 131079, 69564, 131063];

const fold = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const FILLER =
  /\b(national|park|parque|parc|nacional|nationalpark|reserve|reserva|forest|state|provincial|wildlife|refuge|area|the|de|del|la|le|des|di|do|da|dos|das|y|e|and|of|natural|nature|biosphere|biosfera|recreation|preserve|monument|seashore|lakeshore|conservation|sanctuary|np)\b/g;
const core = (s) => fold(s).replace(FILLER, " ").replace(/\s+/g, " ").trim();

/**
 * How well a search result matches the name asked for, or -1 if it's not
 * the place: it has to be in the right country. iNaturalist's display names
 * carry the country code ("Yosemite National Park, CA, US", or "Crater Lake
 * National Park, US, OR"); a community place often has none, and then only an
 * exact name inside that country's part of the world will do.
 */
function score(q, r, cc) {
  const name = fold(r.name);
  const want = fold(q);
  const tokens = (r.display_name || "").split(", ").map((t) => t.trim());
  const isCountry = r.admin_level === 0 && fold(r.name) === want;
  const coded = tokens.slice(1).some((t) => /^[A-Z]{2}$/.test(t));
  let s = 0;
  if (name === want) s = 6;
  else if (core(r.name) === core(q) && core(q)) s = 5;
  else if (name.startsWith(want) || want.startsWith(name)) s = 4;
  else if (name.includes(want)) s = 3;
  else if (core(r.name).includes(core(q)) && core(q)) s = 2;
  else return -1;
  if (isCountry || tokens.slice(1).includes(cc)) return s;
  if (coded || s < 5) return -1;
  const [lat, lon] = String(r.location || "")
    .split(",")
    .map(Number);
  const box = REGIONS[CC_CONTINENT[cc]];
  if (!box || !(lon >= box.w && lon <= box.e && lat >= box.s && lat <= box.n))
    return -1;
  return s - 0.5;
}

const nnDaily = readJson("src/lib/hobbies/day-list.json").rounds;
const nnExtra = readJson("src/lib/hobbies/day-list-extra.json").rounds;
const banned = nnDaily.map((r) => ({
  id: r.placeId,
  name: r.name,
  bbox: r.bbox,
}));
for (const id of NN_HELD) {
  const p = (await api(`places/${id}`)).results[0];
  banned.push({ id, name: p.name, bbox: boxOf(p.bounding_box_geojson) });
}

async function monthly(placeId) {
  const h = await api("observations/histogram", {
    place_id: String(placeId),
    quality_grade: "research",
    taxon_id: "1",
    interval: "month_of_year",
    date_field: "observed",
  });
  const m = h.results?.month_of_year ?? {};
  return Array.from({ length: 12 }, (_, i) => m[String(i + 1)] ?? 0);
}

const kept = [];
const dropped = [];
// Narrow nature's More lists places first: the first fourteen days use them.
for (const r of nnExtra) {
  kept.push({
    id: r.placeId,
    name: r.name,
    query: null,
    cc: null,
    region: r.region,
    bbox: r.bbox,
    months: await monthly(r.placeId),
    from: "narrow-nature",
  });
}
for (const [q, cc, label] of CANDIDATES) {
  const res = await api("places/autocomplete", { q, per_page: "10" });
  const options = (res.results || [])
    .map((r) => ({ r, s: score(q, r, cc), box: boxOf(r.bounding_box_geojson) }))
    .filter((o) => o.s > 0 && o.box)
    .map((o) => ({ ...o, d: diagonal(o.box) }))
    .filter((o) => o.d >= 3 && o.d <= 900)
    .sort((a, b) => b.s - a.s || b.d - a.d);
  if (!options.length) {
    dropped.push(`${q}: no match in ${cc} of a sensible size`);
    continue;
  }
  const { r, box } = options[0];
  if (SKIP[r.id]) {
    dropped.push(`${q}: ${r.name} is ${SKIP[r.id]}`);
    continue;
  }
  const hit = banned.find((b) => overlaps(b.bbox, box));
  if (hit) {
    dropped.push(`${q}: touches Narrow nature's ${hit.name}`);
    continue;
  }
  if (kept.some((k) => k.id === r.id)) {
    dropped.push(`${q}: same place as one kept (${r.name})`);
    continue;
  }
  const months = await monthly(r.id);
  const best = Math.max(...months);
  if (best < MIN_MONTH) {
    dropped.push(`${q}: ${best} records in its busiest month`);
    continue;
  }
  kept.push({
    id: r.id,
    name: LABELS[r.id] ?? label ?? r.name.trim(),
    inatName: r.name,
    query: q,
    cc,
    region: r.display_name,
    bbox: box,
    months,
    from: "candidates",
  });
  console.log(
    `${String(kept.length).padStart(4)} ${r.name} (${r.display_name}, ${Math.round(diagonal(box))} km, best ${best})`,
  );
}

// Two places whose boxes mostly overlap are one place to a player: keep the
// busier, or Narrow nature's.
const area = (b) => Math.max(1e-9, (b.e - b.w) * (b.n - b.s));
const shared = (a, b) =>
  Math.max(0, Math.min(a.e, b.e) - Math.max(a.w, b.w)) *
  Math.max(0, Math.min(a.n, b.n) - Math.max(a.s, b.s));
const out = [];
const total = (p) => p.months.reduce((s, v) => s + v, 0);
const order = [...kept].sort(
  (a, b) =>
    (b.from === "narrow-nature") - (a.from === "narrow-nature") ||
    total(b) - total(a),
);
for (const p of order) {
  const c = centre(p.bbox);
  const clash = out.find((o) => {
    const s = shared(o.bbox, p.bbox);
    const inside =
      c.lon >= o.bbox.w &&
      c.lon <= o.bbox.e &&
      c.lat >= o.bbox.s &&
      c.lat <= o.bbox.n;
    const oc = centre(o.bbox);
    const holds =
      oc.lon >= p.bbox.w &&
      oc.lon <= p.bbox.e &&
      oc.lat >= p.bbox.s &&
      oc.lat <= p.bbox.n;
    // Closer than 60 km, middle to middle, is the same ground to a player.
    return (
      s / Math.min(area(o.bbox), area(p.bbox)) > 0.4 ||
      inside ||
      holds ||
      km(c, oc) < 60
    );
  });
  if (clash && p.from !== "narrow-nature") {
    dropped.push(`${p.name}: overlaps ${clash.name}`);
    continue;
  }
  out.push(p);
}

writeFileSync(
  OUT,
  `${JSON.stringify({ built: new Date().toISOString().slice(0, 10), places: out }, null, 1)}\n`,
);
console.log(`\nKept ${out.length} places, dropped ${dropped.length}:`);
for (const d of dropped) console.log(`  ${d}`);
console.log(`(${stats.fetched} fetched, ${stats.cached} cached)`);
