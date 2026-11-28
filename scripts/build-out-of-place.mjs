#!/usr/bin/env node
/**
 * Builds the hands for Out of place, the daily puzzle at
 * /hobbies/out-of-place/.
 *
 *   npm run build:out-of-place                  build and check every hand
 *   npm run build:out-of-place -- --candidates  list, for each place, the
 *                                               locals on offer and the
 *                                               stowaways that could pass
 *
 * A hand is six animal photos. Five were recorded at one real iNaturalist
 * place in one month. The sixth, the stowaway, has never been recorded
 * anywhere near it. Five hands make a day's set, the same for everyone.
 *
 * What it fetches, from the iNaturalist API (api.inaturalist.org/v1), about
 * one request a second with a descriptive User-Agent, retrying with a
 * widening pause, and caching every response in .cache/out-of-place/
 * (gitignored) so a rerun makes no requests:
 *
 *  - species_counts at each place in its month, research grade, for every
 *    species in the pool below: which of them were recorded there, and how
 *    often. A local needs at least two research-grade records, Narrow
 *    nature's rule: a single record is often a vagrant, an escape or a
 *    misidentification.
 *  - species_counts with introduced, native and endemic set, for the
 *    locals' standing at the place, by the majority of the place's own
 *    flagged records (build-day-list.mjs `standings`), and the stowaway's at
 *    its home, which has to be a place it wasn't brought to.
 *  - observations counts round each place for its stowaway: research grade,
 *    wild of any grade, and captive, within a circle that takes in the
 *    place's boundary box plus MARGIN_KM. A stowaway needs no research-grade
 *    and no wild record in that circle, in any month. Captive records (zoos,
 *    wildlife parks) are allowed and the hand says so.
 *  - the stowaway's own records at its home place in its home month.
 *
 * Sources and licences. Species, places, months, boundary boxes, facts and
 * photos come from Narrow nature's two sets (src/lib/hobbies/day-list.json
 * and day-list-extra.json), whose photos were checked by eye for writing and
 * for showing the whole animal clearly (narrow-nature lesson 13). Only
 * animals are used, and no photo whose licence has ND (no derivatives) or
 * that day-list-photos.json skips. Most photos are CC BY-NC, as Narrow
 * nature's are; the rest are CC0, CC BY, CC BY-SA and CC BY-NC-SA. Every
 * photo's photographer and licence ship with it for the credits footnote.
 * iNaturalist observation data is CC BY-NC as a whole; the counts here are
 * facts about it. Facts are hand-written from Wikipedia (day-list-facts.json).
 *
 * Narrow nature's daily set is off limits, as places and as stowaways' homes,
 * so Out of place never spoils a day of Narrow nature. Its More lists places
 * are fine.
 *
 * Rules the build enforces (and out-of-place.test.ts checks again on the
 * JSON): five locals and one stowaway in every hand, no place twice in a
 * day, a place at most twice in the whole set and with different species
 * each time, every local with two or more research-grade records at the
 * place in the month, every stowaway with none round it.
 *
 * Writes src/lib/hobbies/out-of-place.json (committed). The set's order is
 * the order the days play from `epoch`, the launch day. Add days to the end
 * of DAYS before the list reaches them, never in the middle, so nobody's
 * today changes.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { speciesName } from "../src/lib/species-name.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "src/lib/hobbies/out-of-place.json");
const CACHE = join(root, ".cache/out-of-place");
const CANDIDATES = process.argv.includes("--candidates");
const EPOCH = "2026-11-28";
const PER_DAY = 5;
/** How far past the place's boundary a stowaway may never have been recorded. */
const MARGIN_KM = 300;
const THROTTLE = 1100;
const UA = {
  "User-Agent":
    "trumanbrown.com Out of place builder (+https://trumanbrown.com; one request a second)",
  Accept: "application/json",
};
const MONTHS =
  "January February March April May June July August September October November December".split(
    " ",
  );
const NOT_ANIMALS = new Set(["Plantae", "Fungi", "Chromista", "Protozoa"]);

const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
const DAILY = read("src/lib/hobbies/day-list.json").rounds;
const EXTRA = read("src/lib/hobbies/day-list-extra.json").rounds;
const SKIP = read("src/lib/hobbies/day-list-photos.json").skip;
const photoId = (url) => (/\/photos\/(\d+)\//.exec(url) || [])[1] || "";

/* ------------------------------------------------------------ the API */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
async function api(path, params = {}) {
  const q = new URLSearchParams(params);
  const url = `https://api.inaturalist.org/v1/${path}?${q}`;
  const key = createHash("sha1").update(url).digest("hex").slice(0, 20);
  const file = join(CACHE, `${key}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")).body;
  for (let attempt = 1; ; attempt++) {
    const wait = last + THROTTLE - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    try {
      const res = await fetch(url, { headers: UA });
      if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
      const body = await res.json();
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, JSON.stringify({ url, body }));
      return body;
    } catch (error) {
      if (attempt >= 5) throw error;
      console.warn(`  ${error.message}, retrying`);
      await sleep(THROTTLE * attempt * 3);
    }
  }
}

/** The public link for an observations query, for "How we know". */
const explore = (params) =>
  `https://www.inaturalist.org/observations?${new URLSearchParams(params)}`;

/* ------------------------------------------------------------ geometry */

const RAD = Math.PI / 180;
function km(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const centre = (b) => ({ lon: (b.w + b.e) / 2, lat: (b.s + b.n) / 2 });
const round4 = (v) => Math.round(v * 1e4) / 1e4;

/**
 * The Region clue: the part of the world a place is in, and the box the map
 * frames for it. Every place's middle has to sit inside its box.
 */
const REGIONS = {
  "North America": { w: -170, e: -52, s: 7, n: 72 },
  "South America": { w: -92, e: -32, s: -56, n: 13 },
  Europe: { w: -32, e: 45, s: 27, n: 72 },
  Africa: { w: -19, e: 64, s: -36, n: 38 },
  Asia: { w: 40, e: 150, s: -11, n: 62 },
  Oceania: { w: 110, e: 180, s: -48, n: -8 },
};
const COUNTRY_REGION = {
  "United States": "North America",
  Canada: "North America",
  Mexico: "North America",
  "Quintana Roo, Mexico": "North America",
  Guatemala: "North America",
  "Costa Rica": "North America",
  Argentina: "South America",
  Brazil: "South America",
  Ecuador: "South America",
  England: "Europe",
  Spain: "Europe",
  Portugal: "Europe",
  Switzerland: "Europe",
  Italy: "Europe",
  Germany: "Europe",
  Poland: "Europe",
  Hungary: "Europe",
  Greece: "Europe",
  Norway: "Europe",
  "Swedish Lapland": "Europe",
  Uganda: "Africa",
  Kenya: "Africa",
  Zambia: "Africa",
  Zimbabwe: "Africa",
  "South Africa": "Africa",
  "South Africa and Botswana": "Africa",
  "Indian Ocean": "Africa",
  Nepal: "Asia",
  India: "Asia",
  Thailand: "Asia",
  Malaysia: "Asia",
  Borneo: "Asia",
  Taiwan: "Asia",
  "South Korea": "Asia",
  Australia: "Oceania",
  "South Australia": "Oceania",
  "New Zealand": "Oceania",
};
function regionOf(round) {
  const parts = round.region.split(", ");
  const name =
    COUNTRY_REGION[round.region] ?? COUNTRY_REGION[parts[parts.length - 1]];
  if (!name) throw new Error(`No region for ${round.name} (${round.region})`);
  const box = REGIONS[name];
  const c = centre(round.bbox);
  if (c.lon < box.w || c.lon > box.e || c.lat < box.s || c.lat > box.n) {
    throw new Error(`${round.name} sits outside ${name}'s box`);
  }
  return name;
}

/* ------------------------------------------------------------ the pool */

const isAnimal = (c) => !NOT_ANIMALS.has(c.group);
const usable = (c) =>
  isAnimal(c) &&
  !/ND/.test(c.licence) &&
  !SKIP[photoId(c.photo)] &&
  c.photo.startsWith("https://inaturalist-open-data.s3.amazonaws.com/");

/** Every animal Narrow nature has a checked photo of, by taxon id. */
const POOL = new Map();
for (const round of [...EXTRA, ...DAILY]) {
  for (const c of round.clues)
    if (usable(c) && !POOL.has(c.id)) POOL.set(c.id, c);
}
const DAILY_IDS = new Set(DAILY.map((r) => r.placeId));
const PLACES = new Map(EXTRA.map((r) => [r.name, r]));
for (const r of EXTRA) {
  if (DAILY_IDS.has(r.placeId)) throw new Error(`${r.name} is a daily place`);
}
const poolByName = (name) => {
  const want = name.toLowerCase();
  for (const c of POOL.values()) if (c.name.toLowerCase() === want) return c;
  throw new Error(`No usable photo of "${name}" in Narrow nature's sets`);
};

/* ------------------------------------------------------------ surveys */

/** Research-grade records of every pool species at a place in a month. */
async function survey(placeId, month) {
  const ids = [...POOL.keys()];
  const counts = new Map();
  // A few hundred ids at a time keeps the URL a sensible length.
  for (let i = 0; i < ids.length; i += 200) {
    const data = await api("observations/species_counts", {
      place_id: String(placeId),
      month: String(month),
      quality_grade: "research",
      taxon_id: ids.slice(i, i + 200).join(","),
      per_page: "500",
    });
    for (const row of data.results || []) counts.set(row.taxon.id, row.count);
  }
  return counts;
}

async function flagged(placeId, ids, flag) {
  const data = await api("observations/species_counts", {
    place_id: String(placeId),
    taxon_id: ids.join(","),
    quality_grade: "research",
    per_page: "200",
    [flag]: "true",
  });
  return new Map((data.results || []).map((r) => [r.taxon.id, r.count]));
}

async function endemicShare(id) {
  const all = await api("observations", {
    taxon_id: String(id),
    quality_grade: "research",
    per_page: "0",
  });
  const only = await api("observations", {
    taxon_id: String(id),
    quality_grade: "research",
    endemic: "true",
    per_page: "0",
  });
  return all.total_results ? only.total_results / all.total_results : 0;
}

/** Native, introduced or endemic at a place, as build-day-list.mjs decides. */
async function standings(placeId, ids) {
  const intro = await flagged(placeId, ids, "introduced");
  const native = await flagged(placeId, ids, "native");
  const endemic = await flagged(placeId, ids, "endemic");
  const out = new Map();
  for (const id of ids) {
    const i = intro.get(id) || 0;
    const n = native.get(id) || 0;
    const e = endemic.get(id) || 0;
    let label = i > n ? "introduced" : "native";
    if (label === "native" && e > 0 && e * 2 >= n) {
      label = (await endemicShare(id)) >= 0.5 ? "endemic" : "native";
    }
    out.set(id, label);
  }
  return out;
}

/**
 * A stowaway's record round a place: the circle from the place's middle that
 * takes in its whole boundary box plus MARGIN_KM.
 */
async function nearby(taxonId, place) {
  const at = centre(place.bbox);
  const corner = Math.max(
    ...[
      [place.bbox.w, place.bbox.n],
      [place.bbox.e, place.bbox.n],
      [place.bbox.w, place.bbox.s],
      [place.bbox.e, place.bbox.s],
    ].map(([lon, lat]) => km(at, { lon, lat })),
  );
  const radius = Math.ceil((corner + MARGIN_KM) / 10) * 10;
  const where = {
    taxon_id: String(taxonId),
    lat: String(round4(at.lat)),
    lng: String(round4(at.lon)),
    radius: String(radius),
  };
  const count = async (extra) =>
    (await api("observations", { ...where, ...extra, per_page: "0" }))
      .total_results;
  return {
    radius,
    margin: MARGIN_KM,
    research: await count({ quality_grade: "research" }),
    wild: await count({ captive: "false" }),
    captive: await count({ captive: "true" }),
    url: explore({ ...where, quality_grade: "research" }),
    allUrl: explore(where),
  };
}

/* -------------------------------------------------------- candidates */

if (CANDIDATES) {
  for (const round of EXTRA) {
    const counts = await survey(round.placeId, round.month);
    const own = round.clues.filter(usable).map((c) => c.id);
    const here = [...counts.entries()]
      .filter(([id, n]) => n >= 2 && !own.includes(id))
      .sort((a, b) => b[1] - a[1])
      .map(
        ([id, n]) =>
          `${POOL.get(id).name} (${POOL.get(id).group.slice(0, 4)}, ${n})`,
      );
    const ownList = round.clues
      .filter(usable)
      .map(
        (c) => `${c.name} (${c.group.slice(0, 4)}, ${counts.get(c.id) ?? 0})`,
      );
    console.log(
      `\n${round.name} · ${MONTHS[round.month - 1]} · ${regionOf(round)}\n  own: ${ownList.join(", ")}\n  more: ${here.join(", ") || "none"}`,
    );
  }
  process.exit(0);
}

/* ------------------------------------------------------------ the days */

/**
 * Each hand: the place (a More lists round), its five locals by name, and
 * the stowaway with any alternates, tried in order until one passes the
 * check. The stowaway's home is found from the surveys: the More lists place
 * with the most research-grade records of it in that place's month, never a
 * place played the same day. A stowaway should pass at a glance: the same
 * kind of animal as some of the locals and a look or habitat that fits.
 */
const L = (place, locals, ...stow) => ({ place, locals, stow });
const DAYS = [
  [
    L(
      "Channel Islands National Park",
      [
        "Ochre Sea Star",
        "California Quail",
        "Western Gull",
        "California Seahare",
        "Island Fox",
      ],
      "Yellow-legged Gull",
      "Silver Gull",
    ),
    L(
      "The Swiss National Park",
      [
        "Northern Wheatear",
        "European Common Frog",
        "Swiss Brassy Ringlet",
        "Red Deer",
        "Northern Chamois",
      ],
      "Yellow-bellied Marmot",
      "Hoary Marmot",
    ),
    L(
      "Amboseli",
      [
        "Impala",
        "Gray Crowned-Crane",
        "Superb Starling",
        "Thomson's Gazelle",
        "Spotted Hyena",
      ],
      "Springbok",
      "Gemsbok",
    ),
    L(
      "Bako National Park",
      [
        "Brahminy Kite",
        "Bornean Keeled Pit Viper",
        "Common Water Monitor",
        "Brown Marsh Frog",
        "Bornean Copper-cheeked Frog",
      ],
      "Lace Monitor",
      "Carpet Python",
    ),
    L(
      "Kangaroo Island",
      [
        "Western Grey Kangaroo",
        "Tammar Wallaby",
        "Koala",
        "Wild Turkey",
        "Silver Gull",
      ],
      "Black-headed Gull",
      "Western Gull",
    ),
  ],
  [
    L(
      "Acadia National Park",
      [
        "Monarch",
        "White-tailed Deer",
        "North American Green Frog",
        "Northern Acorn Barnacle",
        "Jonah Crab",
      ],
      "Ochre Sea Star",
      "Aggregating Anemone",
    ),
    L(
      "The Pantanal",
      [
        "Southern Lapwing",
        "Capybara",
        "Hyacinth Macaw",
        "Chestnut-bellied Guan",
        "Great Kiskadee",
      ],
      "Marabou Stork",
      "Hadada Ibis",
    ),
    L(
      "Crete",
      [
        "Old World Swallowtail",
        "Chocolate-band Snail",
        "Middle Eastern Flower Scarab",
        "Western Caspian Turtle",
        "Cretan Wall Lizard",
      ],
      "Florida Red-bellied Cooter",
      "Indian Roofed Turtle",
    ),
    L(
      "Chitwan National Park",
      [
        "Rhesus Macaque",
        "Tiger",
        "Gharial",
        "Terai Sacred Langur",
        "Indian Rhinoceros",
      ],
      "American Alligator",
      "Maroon Leaf Monkey",
    ),
    L(
      "Lamington National Park",
      [
        "Australian Magpie",
        "Laughing Kookaburra",
        "Koala",
        "Pied Currawong",
        "Carpet Python",
      ],
      "Pied Crow",
      "Hooded Crow",
    ),
  ],
  [
    L(
      "Yosemite National Park",
      [
        "Steller's Jay",
        "Western Fence Lizard",
        "White-headed Woodpecker",
        "Yosemite Toad",
        "Pacific chorus frog",
      ],
      "Great Spotted Woodpecker",
      "Japanese Tree Frog",
    ),
    L(
      "Corcovado National Park",
      [
        "Black Spiny-tailed Iguana",
        "Brown-throated Three-toed Sloth",
        "Central American White-faced Capuchin",
        "Many-scaled Anole",
        "Bare-throated Tiger-Heron",
      ],
      "Ecuadorian Squirrel Monkey",
      "Black Agouti",
    ),
    L(
      "The Biebrza Marshes",
      [
        "White Wagtail",
        "Hooded Crow",
        "grass snake",
        "European Fire-Bellied Toad",
        "Aquatic Warbler",
      ],
      "Large-billed Crow",
      "Pied Crow",
    ),
    L(
      "Hwange National Park",
      [
        "Southern Giraffe",
        "African Savanna Elephant",
        "Southern Yellow-billed Hornbill",
        "Impala",
        "Common Ostrich",
      ],
      "Maasai Giraffe",
      "Grant's Gazelle",
    ),
    L(
      "Uluru-Kata Tjuta",
      [
        "Zebra Finch",
        "Central Netted Dragon",
        "Western Bowerbird",
        "Inland Hooded Snake",
        "Centralian Earless Dragon",
      ],
      "Desert Spiny Lizard",
      "Roughtail Rock Agama",
    ),
  ],
  [
    L(
      "Grand Canyon National Park",
      [
        "American Robin",
        "Mule Deer",
        "Gopher Snake",
        "Common Side-blotched Lizard",
        "Plateau Fence Lizard",
      ],
      "Roughtail Rock Agama",
      "Iberian Rock Lizard",
    ),
    L(
      "Iguazú National Park",
      [
        "Rufous Hornero",
        "Plush-crested Jay",
        "Western Collared Spiny Lizard",
        "South American Coati",
        "Saffron Finch",
      ],
      "Blue-gray Tanager",
      "Common Raccoon",
    ),
    L(
      "The New Forest",
      [
        "European Robin",
        "Great Spotted Woodpecker",
        "Gatekeeper",
        "Brimstone Moth",
        "Eastern Gray Squirrel",
      ],
      "American Robin",
      "Oriental Magpie-Robin",
      "North Island Robin",
    ),
    L(
      "Jeju Island",
      [
        "Oriental Turtle-Dove",
        "Japanese Tree Frog",
        "Jeju Salamander",
        "Brown-eared Bulbul",
        "Eastern Spot-billed Duck",
      ],
      "Pacific chorus frog",
      "White-winged Dove",
    ),
    L(
      "Kosciuszko National Park",
      [
        "Red-necked Wallaby",
        "Australian Wood Duck",
        "Yellow-bellied Water Skink",
        "Chameleon Grasshopper",
        "Bare-nosed Wombat",
      ],
      "Eastern Spot-billed Duck",
      "Crested Duck",
    ),
  ],
  [
    L(
      "The Okefenokee Swamp",
      [
        "Northern Cardinal",
        "Green Anole",
        "American Alligator",
        "Pygmy Rattlesnake",
        "Florida Woods Cockroach",
      ],
      "Saltwater Crocodile",
      "Common Water Monitor",
    ),
    L(
      "Monteverde",
      [
        "Social Flycatcher",
        "Giant Toad",
        "Mantled Howler Monkey",
        "Green-crowned Brilliant",
        "Malachite",
      ],
      "Ornate Sunbird",
      "Great Blue Turaco",
    ),
    L(
      "Hortobágy",
      [
        "European Goldfinch",
        "Eurasian Kestrel",
        "European Tree Frog",
        "Danube Crested Newt",
        "Western Marsh Harrier",
      ],
      "Dickinson's Kestrel",
      "Red-tailed Hawk",
    ),
    L(
      "South Luangwa",
      [
        "African Savanna Elephant",
        "Puku",
        "Lilian's Lovebird",
        "Hadada Ibis",
        "Common Hippopotamus",
      ],
      "Indian Rhinoceros",
      "Gharial",
    ),
    L(
      "Taroko Gorge",
      [
        "Large-billed Crow",
        "White-whiskered Laughingthrush",
        "Formosan Rock Macaque",
        "Indian Red Admiral",
        "Common Mapwing",
      ],
      "Vervet Monkey",
      "Terai Sacred Langur",
    ),
  ],
  [
    L(
      "Rocky Mountain National Park",
      [
        "Coyote",
        "Yellow-bellied Marmot",
        "Broad-tailed Hummingbird",
        "Brown-capped Rosy-Finch",
        "Wyoming Ground Squirrel",
      ],
      "Green-crowned Brilliant",
      "Red Deer",
    ),
    L(
      "Península Valdés",
      [
        "South American Sea Lion",
        "Black-faced Smooth-throated Lizard",
        "Guanaco",
        "Imperial Shag",
        "Dolphin Gull",
      ],
      "Common Ostrich",
      "Silver Gull",
    ),
    L(
      "Lofoten",
      [
        "European Edible Sea Urchin",
        "Common Moon Jelly",
        "Lion's Mane Jelly",
        "Hooded Crow",
        "Atlantic Puffin",
      ],
      "Naked Green Sea Urchin",
      "Festive Nudibranch",
    ),
    L(
      "Danum Valley",
      [
        "Dark-eared Tree Frog",
        "Prevost's Squirrel",
        "Maroon Leaf Monkey",
        "Common Water Monitor",
        "Bornean Keeled Pit Viper",
      ],
      "Terai Sacred Langur",
      "Ecuadorian Squirrel Monkey",
    ),
    L(
      "The Daintree",
      [
        "Australian Brushturkey",
        "Southern Cassowary",
        "Orange-footed Scrubfowl",
        "Australian Spectacled Monarch",
        "Saltwater Crocodile",
      ],
      "Malayan Crested Fireback",
      "Southern Crested Guineafowl",
    ),
  ],
  [
    L(
      "Point Pelee National Park",
      [
        "Red-tailed Hawk",
        "Canada Goose",
        "Eastern Gray Squirrel",
        "Eastern Warbling Vireo",
        "Eastern Comma",
      ],
      "Pallas' Squirrel",
      "Northern Gray-bellied Squirrel",
    ),
    L(
      "Tikal",
      [
        "Little Blue Heron",
        "Northern Jacana",
        "Morelet's Seedeater",
        "Black-throated Shrike-Tanager",
        "Social Flycatcher",
      ],
      "Plush-crested Jay",
      "Green-headed Tanager",
    ),
    L(
      "The western Canary Islands",
      [
        "Yellow-legged Gull",
        "Barbary Partridge",
        "Island Canary",
        "Tenerife Lizard",
        "East Atlantic Sally Lightfoot Crab",
      ],
      "Madeira Lizard",
      "Ornate Day Gecko",
    ),
    L(
      "Bwindi Impenetrable Forest",
      [
        "Common Bulbul",
        "Olive Baboon",
        "Great Blue Turaco",
        "Uganda blue-headed tree agama",
        "Johnston's Chameleon",
      ],
      "Panther Chameleon",
      "Taiwan Japalure",
      "Rhesus Macaque",
    ),
    L(
      "Fiordland",
      [
        "New Zealand Pigeon",
        "Tomtit",
        "Northern Chamois",
        "Red Deer",
        "Canada Goose",
      ],
      "Mule Deer",
      "Puku",
    ),
  ],
  [
    L(
      "Death Valley National Park",
      [
        "Turkey Vulture",
        "White-crowned Sparrow",
        "Anna's Hummingbird",
        "Panamint Rattlesnake",
        "Death Valley Pupfish",
      ],
      "Cape Sparrow",
      "Zebra Finch",
    ),
    L(
      "Yasuní National Park",
      [
        "Great Kiskadee",
        "South American Common Toad",
        "Ecuadorian Squirrel Monkey",
        "Ecuador Poison Frog",
        "Hoatzin",
      ],
      "Maroon Leaf Monkey",
      "Vervet Monkey",
    ),
    L(
      "The Lake District",
      [
        "Common Chaffinch",
        "Black-headed Gull",
        "Common Darter",
        "Cinnabar moth",
        "European Minnow",
      ],
      "Island Canary",
      "Rufous-collared Sparrow",
      "Light-vented Bulbul",
    ),
    L(
      "Khao Yai",
      [
        "Common Water Monitor",
        "Forest Garden Lizard",
        "Northern Gray-bellied Squirrel",
        "Variable Squirrel",
        "Black-crested Bulbul",
      ],
      "Prevost's Squirrel",
      "Eastern Gray Squirrel",
    ),
    L(
      "K'gari",
      [
        "White-faced Heron",
        "Rainbow Lorikeet",
        "Lace Monitor",
        "Carpet Python",
        "Tiger Spider",
      ],
      "Little Blue Heron",
      "Green Heron",
    ),
  ],
  [
    L(
      "Shenandoah National Park",
      [
        "Dark-eyed Junco",
        "Wild Turkey",
        "Common Box Turtle",
        "Shenandoah Salamander",
        "Common Eastern Bumble Bee",
      ],
      "Jeju Salamander",
      "Danube Crested Newt",
    ),
    L(
      "Sian Ka'an",
      [
        "Double-crested Cormorant",
        "Brown Anole",
        "Collared Aracari",
        "Turquoise-browed Motmot",
        "Yucatan Vireo",
      ],
      "Gray-headed Kingfisher",
      "Great Blue Turaco",
    ),
    L(
      "Gran Paradiso",
      [
        "Whinchat",
        "Silver-washed Fritillary",
        "Northern Chamois",
        "Marbled Ringlet",
        "European Common Frog",
      ],
      "Anicia Checkerspot",
      "Lorquin's Admiral",
    ),
    L(
      "Kgalagadi Transfrontier Park",
      [
        "Common Ostrich",
        "Sociable Weaver",
        "Cape Sparrow",
        "Gemsbok",
        "Springbok",
      ],
      "Zebra Finch",
      "Saffron Finch",
    ),
    L(
      "Yangmingshan",
      [
        "Light-vented Bulbul",
        "Pallas' Squirrel",
        "Taiwan Japalure",
        "Taiwan Common Toad",
        "Chestnut Tiger",
      ],
      "Variable Squirrel",
      "Eastern Gray Squirrel",
    ),
  ],
  [
    L(
      "Glacier National Park",
      [
        "Steller's Jay",
        "Lorquin's Admiral",
        "Columbia Spotted Frog",
        "Columbian Ground Squirrel",
        "Hoary Marmot",
      ],
      "Northern Chamois",
      "Red Deer",
    ),
    L(
      "Tijuca National Park",
      [
        "South American Coati",
        "African Hermit Spider",
        "Rock River Frog",
        "Santa Catarina Tree Toad",
        "Amazon Green Anole",
      ],
      "Ecuador Poison Frog",
      "Many-scaled Anole",
    ),
    L(
      "Madeira",
      [
        "Speckled Wood",
        "Iberian Green Frog",
        "Berthelot's Pipit",
        "Island Darter",
        "Madeira Lizard",
      ],
      "Guttural Toad",
      "Brown Marsh Frog",
      "Ornate Day Gecko",
    ),
    L(
      "Hluhluwe-iMfolozi Park",
      [
        "African Buffalo",
        "Vervet Monkey",
        "Nyala",
        "Southern Crested Guineafowl",
        "Common Warthog",
      ],
      "Rhesus Macaque",
      "Olive Baboon",
    ),
    L(
      "The Blue Mountains",
      [
        "Superb Fairywren",
        "Eastern Water Skink",
        "Bogong Moth",
        "Sacred Kingfisher",
        "Pied Currawong",
      ],
      "Common Sun Skink",
      "Bojer's Skink",
      "Karasburg Tree Skink",
    ),
  ],
  [
    L(
      "Cape Cod National Seashore",
      [
        "Osprey",
        "American Herring Gull",
        "Longfin Inshore Squid",
        "Well-ribbed Dove Snail",
        "Double-crested Cormorant",
      ],
      "Silver Gull",
      "Dolphin Gull",
    ),
    L(
      "Padre Island",
      [
        "Great-tailed Grackle",
        "Western Ribbon Snake",
        "Keeled Earless Lizard",
        "Common Raccoon",
        "Texas Glowing Click Beetle",
      ],
      "Centralian Earless Dragon",
      "Black-faced Smooth-throated Lizard",
    ),
    L(
      "Lesbos",
      [
        "Small Copper",
        "Scarce Swallowtail",
        "Roughtail Rock Agama",
        "East Aegean Green Lizard",
        "Mytilene Bright Bush-Cricket",
      ],
      "Forest Garden Lizard",
      "Taiwan Japalure",
    ),
    L(
      "Doi Inthanon",
      [
        "Black-crested Bulbul",
        "Yunnan Fulvetta",
        "Lanna Green Pitviper",
        "Taiga Flycatcher",
        "Pallas' Squirrel",
      ],
      "Light-vented Bulbul",
      "Common Bulbul",
    ),
    L(
      "Tongariro National Park",
      [
        "New Zealand Fantail",
        "North Island Robin",
        "Tomtit",
        "Common Chaffinch",
        "Sigaus piliferus",
      ],
      "European Robin",
      "Australian Spectacled Monarch",
      "Taiga Flycatcher",
    ),
  ],
  [
    L(
      "Zion National Park",
      [
        "Great Blue Heron",
        "Spotted Towhee",
        "Desert Spiny Lizard",
        "Mule Deer",
        "Wild Turkey",
      ],
      "Barbary Partridge",
      "Southern Crested Guineafowl",
    ),
    L(
      "Itatiaia National Park",
      [
        "Rufous-collared Sparrow",
        "White-eyed Parakeet",
        "Green-headed Tanager",
        "Itatiaia Spinetail",
        "Saffron Finch",
      ],
      "Black-throated Shrike-Tanager",
      "Blue-gray Tanager",
    ),
    L(
      "Abisko",
      [
        "Green-veined White",
        "Cranberry Blue",
        "Bombus balteatus",
        "European Common Frog",
        "Northern Wheatear",
      ],
      "Black-tailed Bumble Bee",
      "Common Eastern Bumble Bee",
    ),
    L(
      "Lake Nakuru",
      [
        "Common Warthog",
        "Marabou Stork",
        "Grant's Gazelle",
        "Olive Baboon",
        "Hadada Ibis",
      ],
      "Nyala",
      "Puku",
    ),
    L(
      "Lord Howe Island",
      [
        "Bluespot Butterflyfish",
        "Threeband Butterflyfish",
        "Bluetail Wrasse",
        "Festive Nudibranch",
        "Pied Currawong",
      ],
      "California Seahare",
      "Naked Green Sea Urchin",
    ),
  ],
  [
    L(
      "Santa Ana Wildlife Refuge",
      [
        "Great Kiskadee",
        "White-winged Dove",
        "Pond Slider",
        "Gulf Fritillary",
        "Sickle-winged Skipper",
      ],
      "Social Flycatcher",
      "Rufous Hornero",
    ),
    L(
      "Pacific Rim National Park",
      [
        "Bald Eagle",
        "California Gull",
        "Aggregating Anemone",
        "Pacific Banana Slug",
        "Salish Sea Sandpirate",
      ],
      "European Edible Sea Urchin",
      "Naked Green Sea Urchin",
    ),
    L(
      "Picos de Europa",
      [
        "Common Buzzard",
        "Eurasian Griffon",
        "Iberian Rock Lizard",
        "Common Blue",
        "Common Chaffinch",
      ],
      "Turkey Vulture",
      "Red-tailed Hawk",
    ),
    L(
      "Mauritius",
      [
        "Guttural Toad",
        "Redleg Orbweaver",
        "Tailless Tenrec",
        "Mascarene Paradise-Flycatcher",
        "Ornate Day Gecko",
      ],
      "Many-scaled Anole",
      "Amazon Green Anole",
    ),
    L(
      "Taman Negara",
      [
        "Common Sun Skink",
        "Black-thighed Falconet",
        "Malayan Crested Fireback",
        "Giant Golden Orbweaver",
        "Oriental Magpie-Robin",
      ],
      "Orange-footed Scrubfowl",
      "Australian Brushturkey",
    ),
  ],
  [
    L(
      "Isle Royale",
      [
        "Cedar Waxwing",
        "American Toad",
        "Chalk-fronted Corporal",
        "Trumpeter Swan",
        "Diervilla Clearwing",
      ],
      "Common Darter",
      "Crimson Marsh Glider",
    ),
    L(
      "Point Pelee National Park",
      [
        "Red-winged Blackbird",
        "Wild Turkey",
        "American Toad",
        "Common Raccoon",
        "Green Heron",
      ],
      "European Toad",
      "Guttural Toad",
    ),
    L(
      "The Lake District",
      [
        "European Toad",
        "Viviparous Lizard",
        "Speckled Wood",
        "European Robin",
        "Common Buzzard",
      ],
      "Red-tailed Hawk",
      "Dickinson's Kestrel",
    ),
    L(
      "The Bavarian Forest",
      [
        "Viviparous Lizard",
        "European Comma",
        "Common Slowworm",
        "Ash-black Slug",
        "Pine Hawkmoth",
      ],
      "Eastern Comma",
      "Pacific Banana Slug",
    ),
    L(
      "Kaziranga",
      [
        "Dusky Eagle-Owl",
        "Indian Pied Starling",
        "Grey-backed Shrike",
        "Indian Roofed Turtle",
        "White Wagtail",
      ],
      "Great Horned Owl",
      "Superb Starling",
    ),
  ],
];

/* ------------------------------------------------------------ the build */

/** A fixed shuffle per hand, so the stowaway sits in a different slot each time. */
function shuffle(items, seed) {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const placeOut = (round) => ({
  placeId: round.placeId,
  name: round.name,
  region: round.region,
  month: round.month,
  bbox: round.bbox,
  at: {
    lon: round4(centre(round.bbox).lon),
    lat: round4(centre(round.bbox).lat),
  },
  url: `https://www.inaturalist.org/places/${round.placeId}`,
});

const card = (c, extra) => ({
  id: c.id,
  name: speciesName(c.name),
  sci: c.sci,
  group: c.group,
  standing: "native",
  fact: c.fact || "",
  wiki: c.wiki || "",
  photo: c.photo,
  by: c.by,
  licence: c.licence,
  photoSource: c.photoSource,
  ...extra,
});

const surveys = new Map();
async function surveyOf(round) {
  const key = `${round.placeId}-${round.month}`;
  if (!surveys.has(key)) {
    surveys.set(key, await survey(round.placeId, round.month));
  }
  return surveys.get(key);
}

const problems = [];
const days = [];
const seenPlaces = new Map();
const usedStow = new Set();
let n = 0;
for (const [d, dayHands] of DAYS.entries()) {
  if (dayHands.length !== PER_DAY) {
    throw new Error(`Day ${d + 1} has ${dayHands.length} hands`);
  }
  const todays = new Set(dayHands.map((h) => h.place));
  if (todays.size !== PER_DAY) throw new Error(`Day ${d + 1} repeats a place`);
  const out = [];
  for (const h of dayHands) {
    n++;
    const round = PLACES.get(h.place);
    if (!round) throw new Error(`${h.place} isn't a More lists place`);
    const counts = await surveyOf(round);
    const locals = h.locals.map(poolByName);
    if (new Set(locals.map((c) => c.id)).size !== 5) {
      throw new Error(`${h.place}: locals repeat`);
    }
    for (const c of locals) {
      const got = counts.get(c.id) ?? 0;
      if (got < 2) problems.push(`${h.place}: ${c.name} has ${got} records`);
    }
    const before = seenPlaces.get(h.place);
    if (before) {
      const shared = locals.filter((c) => before.includes(c.id));
      if (shared.length) {
        problems.push(
          `${h.place} again with ${shared.map((c) => c.name).join(", ")}`,
        );
      }
    }
    seenPlaces.set(h.place, [...(before ?? []), ...locals.map((c) => c.id)]);
    const standing = await standings(
      round.placeId,
      locals.map((c) => c.id),
    );

    // The stowaway: the first that's never been recorded near the place
    // and has a home among the More lists places.
    let stow = null;
    for (const name of h.stow) {
      const c = poolByName(name);
      if (locals.some((x) => x.id === c.id)) continue;
      // Home is where it lives on its own: the place with the most records
      // of it that month, passing over any where people brought it (the
      // guttural toad and panther chameleon on Mauritius).
      const homes = [];
      for (const r of EXTRA) {
        if (r.name === h.place || todays.has(r.name)) continue;
        const k = (await surveyOf(r)).get(c.id) ?? 0;
        if (k >= 2) homes.push({ r, k });
      }
      homes.sort((a, b) => b.k - a.k);
      let home = null;
      let best = 0;
      for (const { r, k } of homes) {
        const label = (await standings(r.placeId, [c.id])).get(c.id);
        if (label === "introduced") {
          console.log(`  ${name} was brought to ${r.name}, not its home`);
          continue;
        }
        home = r;
        best = k;
        break;
      }
      if (!home) {
        console.log(`  ${h.place}: ${name} has no home among the More lists`);
        continue;
      }
      const ev = await nearby(c.id, round);
      if (ev.research || ev.wild) {
        console.log(
          `  ${h.place}: ${name} fails (${ev.research} research grade, ${ev.wild} wild within ${ev.radius} km)`,
        );
        continue;
      }
      stow = { c, home, records: best, ev };
      break;
    }
    if (!stow) {
      problems.push(`${h.place}: no stowaway passed`);
      continue;
    }
    if (usedStow.has(stow.c.id)) {
      console.log(`  note: ${stow.c.name} is a stowaway twice`);
    }
    usedStow.add(stow.c.id);

    const homeOut = placeOut(stow.home);
    const placeInfo = placeOut(round);
    const continent = regionOf(round);
    const homeKm = Math.round(km(placeInfo.at, homeOut.at));
    const cards = shuffle(
      [
        ...locals.map((c) =>
          card(c, {
            standing: standing.get(c.id),
            records: counts.get(c.id),
            stow: false,
          }),
        ),
        card(stow.c, { records: stow.records, stow: true }),
      ],
      n * 7919 + 17,
    );
    out.push({
      place: { ...placeInfo, continent, regionBox: REGIONS[continent] },
      home: { ...homeOut, km: homeKm },
      cards,
      evidence: stow.ev,
      check: explore({
        place_id: String(round.placeId),
        month: String(round.month),
        quality_grade: "research",
        taxon_ids: locals.map((c) => c.id).join(","),
      }),
    });
    const intro = cards
      .filter((c) => c.standing === "introduced")
      .map((c) => c.name);
    console.log(
      `${String(n).padStart(2)}. ${round.name} (${MONTHS[round.month - 1]}): ${stow.c.name} from ${stow.home.name}, ${homeKm} km; none within ${stow.ev.radius} km, ${stow.ev.captive} captive${intro.length ? `; introduced: ${intro.join(", ")}` : ""}`,
    );
  }
  days.push(out);
}

if (problems.length) {
  console.error(`\n${problems.length} problems:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
const uses = new Map();
for (const day of days) {
  for (const h of day)
    uses.set(h.place.name, (uses.get(h.place.name) ?? 0) + 1);
}
const often = [...uses].filter(([, k]) => k > 2);
if (often.length) {
  throw new Error(`More than twice: ${often.map(([p]) => p).join(", ")}`);
}

writeFileSync(
  OUT,
  `${JSON.stringify(
    {
      built: new Date().toISOString().slice(0, 10),
      epoch: EPOCH,
      perDay: PER_DAY,
      margin: MARGIN_KM,
      days,
    },
    null,
    2,
  )}\n`,
);
const lic = {};
for (const day of days) {
  for (const h of day) {
    for (const c of h.cards) lic[c.licence] = (lic[c.licence] ?? 0) + 1;
  }
}
console.log(`\nWrote ${days.length} days, ${n} hands, to ${OUT}`);
console.log("Licences:", JSON.stringify(lic));
