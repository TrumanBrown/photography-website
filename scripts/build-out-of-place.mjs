#!/usr/bin/env node
/**
 * Builds the hands for Out of place, the daily puzzle at
 * /hobbies/out-of-place/: today's set for everyone, and the More sets pool.
 *
 *   npm run build:out-of-place                 grow both to their targets,
 *                                              check every hand, write
 *   npm run build:out-of-place -- --days=120 --more=400
 *   npm run build:out-of-place -- --check      check and write, add nothing
 *   npm run build:out-of-place -- --repair --check
 *                                              re-home or re-deal hands that
 *                                              use a new Narrow nature daily
 *                                              place, then check and write
 *   npm run build:out-of-place -- --swap-bugs --check
 *                                              deal again, in its own slot,
 *                                              every hand over the limit on
 *                                              insects and spiders
 *   npm run build:out-of-place -- --photos     list the photos still to be
 *                                              checked by eye (see below)
 *
 * A hand is six animal photos. Five were recorded at one real iNaturalist
 * place in one month (the locals). The sixth, the stowaway, has never been
 * recorded anywhere near it. Five hands make a set. Today's set is the same
 * for everyone; More sets deals up to ten more a day per browser, from places
 * the daily sets never use, so playing extras can't spoil a future day.
 *
 * Every hand ever made is kept in scripts/out-of-place-plan.json, in the
 * order the sets play: the place, the month, the five locals, the stowaway
 * and its home. A build only ever adds sets to the end, so nobody's today
 * changes, and every hand in the plan, old or new, is checked again against
 * iNaturalist before anything is written. The first fourteen days were
 * picked by hand from Narrow nature's places on 2026-11-28; the rest are
 * made here by the rules below.
 *
 * What it fetches, from the iNaturalist API (api.inaturalist.org/v1), one
 * request every 3 s by default (INAT_GAP_MS in out-of-place-inat.mjs, which
 * also backs off on 429s), every response cached:
 *
 *  - species_counts at each place in each of its busiest months, research
 *    grade, animals only: who's there and how often. A local needs at least
 *    two research-grade records, Narrow nature's rule: a single record is
 *    often a vagrant, an escape or a misidentification.
 *  - species_counts with introduced and endemic set at each place, and the
 *    native counts of those species, for each species' standing there by the
 *    majority of the place's own flagged records (build-day-list.mjs
 *    `standings`). Locals are labelled with it, and a stowaway's home is
 *    never a place it was brought to.
 *  - the ranks and names of every candidate's ancestors (taxa), to match a
 *    stowaway to the locals by family and genus.
 *  - for each place, one species_counts search over its 150 likeliest
 *    stowaways (kin of what's recorded there, by genus or family) within a
 *    circle round the place's middle that takes in its whole box plus
 *    MARGIN_MILES (200 miles): any grade, wild or captive, any month. Its
 *    hands only take stowaways with no record there at all. The first
 *    fourteen days, picked by hand, are asked one by one instead
 *    (observations/quality_grades): none research grade or wild, captive
 *    allowed and said. `--verify=N` asks the same of N dealt hands.
 *  - taxon photos for species whose default photo can't be used.
 *
 * Places come from scripts/out-of-place-places.json, built by
 * resolve-out-of-place-places.mjs: Narrow nature's More lists places (the
 * daily sets) and Out of place's own, from iNaturalist places with enough
 * research-grade records (More sets). None of Narrow nature's daily places is
 * used, as a place or as a stowaway's home.
 *
 * Photos: one per species, the same everywhere it appears. A species
 * Narrow nature uses keeps Narrow nature's photo, checked by eye for writing
 * (narrow-nature lesson 13), unless out-of-place-photos.json's skip list turns
 * it away. Any other photo has to be listed as checked in
 * src/lib/hobbies/out-of-place-photos.json, after OCR on its top and bottom
 * fifths and a look at it on a contact sheet, or the build won't write. A
 * photo with writing on it, or a scene that points somewhere, goes in that
 * file's skip list with why, and the species takes its next photo. Never a
 * licence with ND, never all rights reserved, and only from the open-data
 * bucket the CSP allows.
 *
 * Facts: a daily stowaway shows Narrow nature's hand-written fact
 * (day-list-facts.json) when it has one, in US units (FACT_US). More sets
 * show none: nothing there is written by hand.
 *
 * Writes src/lib/hobbies/out-of-place.json (the daily sets, in the page
 * bundle) and out-of-place-more.json (More sets, loaded only when opened),
 * both compact: places and species once each, and hands that point at them.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  CACHE,
  CC_CONTINENT,
  Offline,
  CONTINENTS,
  REGIONS,
  api,
  apiUrl,
  centre,
  circleOf,
  isCached,
  km,
  narrowNatureAll,
  narrowNatureTaken,
  readJson,
  root,
  round4,
  stats,
  touching,
} from "./out-of-place-inat.mjs";
import { speciesName } from "../src/lib/species-name.js";
import { nameParts } from "../src/lib/hobbies/day-list-names.ts";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, fallback) => {
  const a = args.find((x) => x.startsWith(`--${name}=`));
  return a ? Number(a.split("=")[1]) : fallback;
};
const CHECK_ONLY = flag("check");
/** Write even with photos still to check, to try the page; never commit one. */
const DRAFT = flag("draft");
/**
 * Deal species whose photo hasn't been checked yet (to grow the pool; then
 * --photos lists them for checking). Without it, a hand takes only species
 * whose photo is checked: Narrow nature's or one in out-of-place-photos.json.
 */
const NEW_PHOTOS = flag("new-photos");
const PHOTO_LIST = flag("photos");
const DAILY_DAYS = opt("days", 120);
/** Hands to ask iNaturalist about again, one call each, to confirm the deal's evidence. */
const VERIFY = opt("verify", 0);
const MORE_SETS = opt("more", 400);

const OUT_DAILY = join(root, "src/lib/hobbies/out-of-place.json");
const OUT_MORE = join(root, "src/lib/hobbies/out-of-place-more.json");
const PLAN_FILE = join(root, "scripts/out-of-place-plan.json");
const PHOTO_FILE = join(root, "src/lib/hobbies/out-of-place-photos.json");
const EPOCH = "2026-11-28";
const PER_DAY = 5;
/** How far past the place's boundary a stowaway may never have been recorded. */
export const MARGIN_MILES = 200;
const MARGIN_KM = MARGIN_MILES / 0.621371;
const NOT_ANIMALS = new Set(["Plantae", "Fungi", "Chromista", "Protozoa"]);

/* -------------------------------------------------------------- rules */

/** A local needs this many research-grade records at the place in the month. */
const LOCAL_MIN = 2;
/** A stowaway needs this many at home, so home is somewhere it really lives. */
const HOME_MIN = 3;
/**
 * Records worldwide (any grade) a local needs, so it's a species people
 * know, and a stowaway, so its absence round the place means something.
 */
const LOCAL_FAME = 250;
const STOW_FAME = 800;
/** A place's busiest months are surveyed if they hold at least this many records. */
const MONTH_MIN = 600;
/** Hands a place can deal at most, and how many sets apart. */
const PLACE_USES = { daily: 8, more: 10 };
const PLACE_GAP = { daily: 8, more: 12 };
const PLACE_GAP_LEAST = 5;
/** How often one species may be a local, and a stowaway, in each pool. */
const LOCAL_USES = { daily: 8, more: 12 };
const STOW_USES = { daily: 3, more: 6 };
/** Days between a daily stowaway's turns, now that it can have three. */
const STOW_GAP = 14;
/** Days before a daily local can be dealt again. */
const LOCAL_GAP = 2;
/** Places in one set are at least this far apart. */
const SET_SPREAD_KM = 300;
/**
 * A daily stowaway is never a More stowaway within this distance of the
 * daily place, so an extra can't tell a player what a future day's odd one
 * out is.
 */
const CROSS_KM = 1500;
/**
 * Stowaways some lists still lump with a species of the place's continent, so
 * a player there could fairly say it lives there: the common bluebottle and
 * Australia's blue triangle were long one species (second audit, 2026-11-28).
 */
const NOT_STOW_IN = new Map([
  [125936, ["Oceania"]],
  // Names Australians use for animals of their own: the maned duck, and the
  // small Carlia skinks (2026-12-29).
  [7107, ["Oceania"]],
  [1630133, ["Oceania"]],
  // Loggerheads swim in every warm sea.
  [39665, ["Oceania", "Asia", "Africa", "North America", "South America"]],
]);
const notStowIn = (id, p) => (NOT_STOW_IN.get(id) ?? []).includes(p.continent);
/**
 * Stowaways turned away by eye at one place, by "place:taxon", each with why:
 * iNaturalist has no record of it near there, but it does turn up, so a
 * player who knows the animal could fairly say it belongs (2026-12-29).
 */
const NOT_STOW_AT = new Map([
  ["69891:12992", "common redstarts winter in East Africa"],
  ["8425:5043", "Malayan night herons winter in Sri Lanka"],
  ["8359:144502", "Bonaparte's gulls wander to the southern Caribbean"],
  ["6693:34615", "tokay geckos have been brought to Oahu"],
  ["7357:6990", "goldeneyes winter in the Gulf"],
  ["69537:104226", "mourning geckos live along Vietnam's coast"],
  ["51932:145275", "Canada warblers pass through the Caribbean"],
  ["71957:38302", "it lives across the Torres Strait"],
  ["49231:72458", "spotted sandpipers winter in Chile"],
  ["1333:34615", "tokay geckos have been brought to Hawaii"],
  ["51932:3950", "Hudsonian godwits pass through the Caribbean"],
  ["51932:144497", "Wilson's phalaropes pass through the Caribbean"],
  ["10282:322417", "cellar slugs live round people across the Baltic"],
  ["68785:210121", "the name fits Tasmania's own cushion stars"],
]);
/**
 * Homes turned away by eye, by "place:taxon": the Indian garden lizard may
 * have been brought to the Maldives (third audit), and a few Eurasian wigeon
 * reach Kauai in winter, far from where they live.
 */
const NOT_HOME_AT = new Set(["8425:31281", "1333:558441"]);
/** At most this many locals brought to the place by people. */
const INTRO_MAX = 2;

/**
 * Insects and spiders: at most two in a hand, and never the stowaway. Telling
 * a butterfly from the wrong continent among butterflies takes a specialist,
 * and 465 of the 1,345 hands asked for it (Truman, 2026-12-29: "the moth and
 * butterfly ones are too hard"). Daily sets already played, and the ones on
 * the board when the rule came in, stay as they were (BUG_RULE_FROM, by
 * index: day 34 is December 31).
 */
const BUGS = new Set(["Insecta", "Arachnida"]);
const BUGS_MAX = 2;
const BUG_RULE_FROM = { daily: 33, more: 0 };
const SWAP_BUGS = flag("swap-bugs");

/** Too everywhere, or not wild: never a local or a stowaway. */
const NEVER = new Set(
  [
    "Homo sapiens",
    "Canis familiaris",
    "Felis catus",
    "Bos taurus",
    "Bos indicus",
    "Bos frontalis",
    "Bubalus bubalis",
    "Equus caballus",
    "Equus asinus",
    "Ovis aries",
    "Capra hircus",
    "Sus domesticus",
    "Camelus dromedarius",
    "Lama glama",
    "Vicugna pacos",
    "Cavia porcellus",
    "Columba livia",
    "Passer domesticus",
    "Apis mellifera",
    "Gallus gallus",
    "Anas platyrhynchos domesticus",
    "Numida meleagris domestica",
  ].map((s) => s.toLowerCase()),
);

/* ----------------------------------------------------- regions (clue) */

/** Narrow nature's places, by the region string it gives them. */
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
function continentOf(p) {
  let name;
  if (p.from === "narrow-nature") {
    const parts = p.region.split(", ");
    name = COUNTRY_REGION[p.region] ?? COUNTRY_REGION[parts[parts.length - 1]];
  } else if (p.cc === "RU") {
    name = centre(p.bbox).lon < 60 ? "Europe" : "Asia";
  } else name = CC_CONTINENT[p.cc];
  if (!name) return null;
  const box = REGIONS[name];
  const c = centre(p.bbox);
  if (c.lon < box.w || c.lon > box.e || c.lat < box.s || c.lat > box.n)
    return null;
  return name;
}

/* --------------------------------------------------- Narrow nature data */

const NN_DAILY = readJson("src/lib/hobbies/day-list.json").rounds;
const NN_EXTRA = readJson("src/lib/hobbies/day-list-extra.json").rounds;
const NN_SKIP = readJson("src/lib/hobbies/day-list-photos.json").skip;
const NN_FACTS = readJson("src/lib/hobbies/day-list-facts.json").facts;
/**
 * Places Out of place can't use, by id, with the Narrow nature place each
 * one is or touches: Narrow nature's daily places, built or queued, and any
 * of Out of place's whose box shares ground with one (narrowNatureTaken).
 */
const NN_TAKEN = await narrowNatureTaken();
const TAKEN = new Map(NN_TAKEN.map((t) => [t.id, t.name]));
for (const p of readJson("scripts/out-of-place-places.json").places) {
  const t = touching(NN_TAKEN, p);
  if (t) TAKEN.set(p.id, t.name);
}
/**
 * Places More sets can't use, as a place or a home: any that is or touches
 * one of Narrow nature's places, daily or More lists, built or queued
 * (narrowNatureAll). The daily sets were built on Narrow nature's More lists
 * places and keep them.
 */
const NN_ALL = await narrowNatureAll();
const MORE_TAKEN = new Map();
for (const p of readJson("scripts/out-of-place-places.json").places) {
  const t = touching(NN_ALL, p);
  if (t && !TAKEN.has(p.id)) MORE_TAKEN.set(p.id, t.name);
}
/**
 * More sets 1 to 105 were dealt before Narrow nature's More lists places
 * counted (MORE_TAKEN); a hand there that uses one is listed, not refused,
 * until `--repair --more-lists` deals it again. Every later set keeps clear of them.
 */
const MORE_CLEAR_FROM = 105;
/** Cards and hands in the frozen sets that the newer rules would refuse. */
const OLD_RULES = {
  photo: { daily: 0, more: 0 },
  genus: { daily: 0, more: 0 },
};
const OLD_MORE_TOUCHING = [];
/** What a pool can't use: More sets keep clear of MORE_TAKEN too. */
const takenFor = (pool) =>
  pool === "more" ? [...TAKEN.keys(), ...MORE_TAKEN.keys()] : [...TAKEN.keys()];
/** The part of the world each place TAKEN put out was in, for a re-deal. */
const TAKEN_CONTINENT = new Map();
const photoIdOf = (url) => (/\/photos\/(\d+)\//.exec(url) || [])[1] || "";
const OPEN = "https://inaturalist-open-data.s3.amazonaws.com/";
/** Every animal Narrow nature has a checked photo of, by taxon id. */
const NN_POOL = new Map();
for (const round of [...NN_EXTRA, ...NN_DAILY]) {
  for (const c of round.clues) {
    if (
      !NOT_ANIMALS.has(c.group) &&
      !/ND/.test(c.licence) &&
      !NN_SKIP[photoIdOf(c.photo)] &&
      c.photo.startsWith(OPEN) &&
      !NN_POOL.has(c.id)
    ) {
      NN_POOL.set(c.id, c);
    }
  }
}

/**
 * Narrow nature's facts that carried metric units, as a visitor reads them
 * here: in US units, with the precision of the original, in Narrow nature's
 * own converted wording where it had one (2026-11-28). Keyed by the metric
 * fact, so once day-list-facts.json itself is in US units these stop
 * matching and its text is used as it is; then this table can go.
 */
const FACT_US = {
  "Only the size of a chicken, it builds nest mounds of sand and leaf litter up to 4.5 meters tall and 9 meters across.":
    "Only the size of a chicken, it builds nest mounds of sand and leaf litter up to 15 feet tall and 30 feet across.",
  "It has nested at 6,500 meters, higher than any other bird, and has been seen following climbers on Mount Everest at 8,200 meters.":
    "It has nested at 21,300 feet, higher than any other bird, and has been seen following climbers on Mount Everest at 26,900 feet.",
  "Tomtits on the Snares Islands are entirely black and weigh about 20 grams, almost twice as much as birds on the main islands.":
    "Tomtits on the Snares Islands are entirely black and weigh about 0.7 ounces, almost twice as much as birds on the main islands.",
  "Its eyes are the largest of any land vertebrate, 50 millimetres across, which helps it spot predators at a great distance.":
    "Its eyes are the largest of any land vertebrate, 2 inches across, which helps it spot predators at a great distance.",
  "Its flights cover only about 500 meters, and a botched takeoff can end in a fatal crash into a branch or wire.":
    "Its flights cover only about a third of a mile, and a botched takeoff can end in a fatal crash into a branch or wire.",
  "Males measure about 25 to 28 mm from snout to vent, with a brown or gray back marked with stripes and a white belly.":
    "Males measure about 1 to 1.1 inches from snout to vent, with a brown or gray back marked with stripes and a white belly.",
  "Also called the tiger rattlesnake, it gives birth to live young in July and August, each about 25 centimetres long.":
    "Also called the tiger rattlesnake, it gives birth to live young in July and August, each about 10 inches long.",
  "Smaller ones can sprint about 10 to 20 meters across water without sinking, opening flaps on their hind feet for extra surface area.":
    "Smaller ones can sprint about 30 to 65 feet across water without sinking, opening flaps on their hind feet for extra surface area.",
  "The Guinness Book of World Records lists it as the world's fastest lizard, with a top sprint speed of 34.6 kilometers per hour.":
    "The Guinness Book of World Records lists it as the world's fastest lizard, with a top sprint speed of 21.5 miles per hour.",
  "First spotted in Taiwan in 1992, it has spread through the island's western lowlands but its poor cold tolerance keeps it below 500 meters.":
    "First spotted in Taiwan in 1992, it has spread through the island's western lowlands but its poor cold tolerance keeps it below about 1,600 feet.",
  "In the breeding season males sing a long, warbling trill that ends in a moan and can be heard over 30 km away underwater.":
    "In the breeding season males sing a long, warbling trill that ends in a moan and can be heard over 18 miles away underwater.",
  "During droughts, millions of migrating springbok once formed herds hundreds of kilometers long that could take several days to pass a town.":
    "During droughts, millions of migrating springbok once formed herds over a hundred miles long that could take several days to pass a town.",
  "Besides leaving cube-shaped dung, it digs burrows up to 20 meters long that echidnas, wallabies, birds and even koalas also use.":
    "Besides leaving cube-shaped dung, it digs burrows up to 65 feet long that echidnas, wallabies, birds and even koalas also use.",
  "Almost thumbless, with a gripping tail up to a meter long, it moves through the trees with an agility only Asia's gibbons can match.":
    "Almost thumbless, with a gripping tail up to about 3 feet long, it moves through the trees with an agility only Asia's gibbons can match.",
  "Since the early 1900s its range in Japan and the Russian Far East has spread over 500 kilometers north, possibly because of global warming.":
    "Since the early 1900s its range in Japan and the Russian Far East has spread over 300 miles north, possibly because of global warming.",
  "Named for the Serra do Itatiaia, it usually lives above the tree line, from 1,850 to 2,800 meters up.":
    "Named for the Serra do Itatiaia, it usually lives above the tree line, from about 6,100 to 9,200 feet up.",
  "Swiss botanist Henri Vaucher is honored in its scientific name, and it lives from sea level up to 3,100 meters.":
    "Swiss botanist Henri Vaucher is honored in its scientific name, and it lives from sea level up to about 10,200 feet.",
  "Females can reach 96 cm, more than twice a male's maximum of 46 cm, and give birth to live young.":
    "Females can reach 38 inches, more than twice a male's maximum of 18 inches, and give birth to live young.",
  "The pot-shaped knob on a male's snout, the ghara behind its name, lets him make a hiss that can be heard 75 meters away.":
    "The pot-shaped knob on a male's snout, the ghara behind its name, lets him make a hiss that can be heard 250 feet away.",
  "Unusually for a butterfly, the female lays her eggs in tree bark a meter or two up, close to the violets her caterpillars eat.":
    "Unusually for a butterfly, the female lays her eggs in tree bark 3 to 6 feet up, close to the violets her caterpillars eat.",
  "The world's largest land slug can grow past 30 centimeters, but it mostly eats mushrooms and algae and isn't considered a pest.":
    "The world's largest land slug can grow past a foot long, but it mostly eats mushrooms and algae and isn't considered a pest.",
  "A yearling female tagged on Svalbard crossed the polar ice to Greenland and on to Canada, covering 3,506 km in 76 days.":
    "A yearling female tagged on Svalbard crossed the polar ice to Greenland and on to Canada, covering 2,179 miles in 76 days.",
  "Not shy around people, it often flits within a few meters of them to catch insects stirred up by their walking or digging.":
    "Not shy around people, it often flits within a few yards of them to catch insects stirred up by their walking or digging.",
  "When alarmed, adults can shoot a foul-smelling spray up to a meter, which is why it's also called the Florida skunk roach.":
    "When alarmed, adults can shoot a foul-smelling spray up to 3 feet, which is why it's also called the Florida skunk roach.",
  "Females turn into males when they reach 12.7 cm long, and the switch takes 20 to 39 days to finish.":
    "Females turn into males when they reach 5 inches long, and the switch takes 20 to 39 days to finish.",
  "Feeding close to shore along kelp beds, it typically dives only about 5 meters, leaving deeper water further out to the imperial shag.":
    "Feeding close to shore along kelp beds, it typically dives only about 16 feet, leaving deeper water further out to the imperial shag.",
  "The caterpillars eat four kinds of Lepidosperma as well as Phlebocarya ciliata, and adults have a wingspan of about 35 millimeters.":
    "The caterpillars eat four kinds of Lepidosperma as well as Phlebocarya ciliata, and adults have a wingspan of about 1.4 inches.",
  "A courting male may run several meters to the hen to present her with a particular morsel.":
    "A courting male may run several yards to the hen to present her with a particular morsel.",
  "Using grass, moss, lichens and spider webs, the female builds a hanging nest up to 60 cm long with a hooded side entrance.":
    "Using grass, moss, lichens and spider webs, the female builds a hanging nest up to 2 feet long with a hooded side entrance.",
  "At 34 to 44 cm, its tail is longer than its head and body put together.":
    "At 13 to 17 inches, its tail is longer than its head and body put together.",
  "Only about 9 to 11 centimetres long, it has a large head with a bold face pattern, a stubby tail and a wide, flat bill.":
    "Only about 3.5 to 4.5 inches long, it has a large head with a bold face pattern, a stubby tail and a wide, flat bill.",
  "Just 35 to 44 millimetres long, it's among the smallest salamanders in the world and has no free-living larval stage.":
    "Just 1.4 to 1.7 inches long, it's among the smallest salamanders in the world and has no free-living larval stage.",
  "It dives deeper and longer than any other fur seal, with males reaching about 380 meters for around 15 minutes.":
    "It dives deeper and longer than any other fur seal, with males reaching about 1,250 feet for around 15 minutes.",
  "Males stake out a territory about 15 meters across that holds caterpillar food plants and aggressively defend it from other insects.":
    "Males stake out a territory about 50 feet across that holds caterpillar food plants and aggressively defend it from other insects.",
  "Living up to 79 years, it rarely strays more than 10 meters from its crevice, sometimes shared with a giant Pacific octopus.":
    "Living up to 79 years, it rarely strays more than about 30 feet from its crevice, sometimes shared with a giant Pacific octopus.",
  "Native to Florida and southern Alabama, Georgia and South Carolina, its females grow up to 90 millimeters long.":
    "Native to Florida and southern Alabama, Georgia and South Carolina, its females grow up to about 3.5 inches long.",
  "Up to 23 millimeters long, it's the largest pleasing fungus beetle across its range in eastern North America.":
    "Up to nearly an inch long, it's the largest pleasing fungus beetle across its range in eastern North America.",
  "Basking on stones or tree trunks with its wings lowered, it can warm its body as much as 7 degrees Celsius above the air.":
    "Basking on stones or tree trunks with its wings lowered, it can warm its body as much as 13°F above the air.",
  "Its tongue runs about 15 millimeters, so long that it often flies with it sticking out while gathering nectar.":
    "Its tongue runs more than half an inch, so long that it often flies with it sticking out while gathering nectar.",
  "Found from the British Isles east to Siberia and south to Morocco, it lives from sea level up to about 2,500 meters.":
    "Found from the British Isles east to Siberia and south to Morocco, it lives from sea level up to about 8,200 feet.",
  "About the weight of a ballpoint pen, it flies nonstop over open water for an average of 2,500 kilometers each fall.":
    "About the weight of a ballpoint pen, it flies nonstop over open water for an average of 1,550 miles each fall.",
  "Colors vary from black with yellow spots to all black, and it can be anywhere from 6 to 15 millimeters long.":
    "Colors vary from black with yellow spots to all black, and it can be anywhere from a quarter inch to over half an inch long.",
  "It's one of the few partly warm-blooded lizards, running up to 10 degrees Celsius warmer than its surroundings at night in breeding season.":
    "It's one of the few partly warm-blooded lizards, running up to 18°F warmer than its surroundings at night in breeding season.",
};
const METRIC =
  /\d[\d,.]*\s?(km|m|cm|mm|kg|g|ha)\b|kilomet|centimet|millimet|\bmetres?\b|\bmeters?\b|kilogram|\bgrams?\b|hectare|\blitres?\b|\bliters?\b|°C|celsius/i;

/** A daily stowaway's fact, in US units; none if it still needs converting. */
function factFor(id) {
  const f = NN_FACTS[String(id)]?.fact ?? "";
  if (!f) return "";
  if (FACT_US[f]) return FACT_US[f];
  return METRIC.test(f) ? "" : f;
}

/* ------------------------------------------------------------ photos */

const OPEN_LICENCES = new Map([
  ["cc0", "CC0"],
  ["cc-by", "CC BY"],
  ["cc-by-sa", "CC BY-SA"],
  ["cc-by-nc", "CC BY-NC"],
  ["cc-by-nc-sa", "CC BY-NC-SA"],
]);
const PHOTOS = existsSync(PHOTO_FILE)
  ? JSON.parse(readFileSync(PHOTO_FILE, "utf8"))
  : { checked: {}, skip: {} };

/** iNaturalist's attribution can arrive double-encoded ("JÃ¶rg"). */
/**
 * Where each photo comes from (scripts/out-of-place-photo-obs.py, in the
 * local copy of iNaturalist's open data): a card photo has to belong to a
 * research-grade observation of its taxon or something below it. A taxon's
 * photo list held a pond amberwing from Panama as the eastern amberwing's
 * photo (third audit, 2026-11-29), and two photos whose observations were
 * named only to genus. A photo the local copy can't trace doesn't pass.
 */
const TRACE_FILE = join(CACHE, "local/photo-obs.json");
const TRACED = existsSync(TRACE_FILE)
  ? JSON.parse(readFileSync(TRACE_FILE, "utf8"))
  : {};
const traced = (photoId) => Boolean(TRACED[String(photoId)]?.ok);
/** Photos turned away for a species after this many, it's passed over. */
const PHOTO_TRIES = 3;

/**
 * The daily sets and More sets 1 to MORE_FROZEN keep the photos they were
 * built with, byte for byte, whatever the rules learn later; a species they
 * share with a later More set shows the same photo there, so a later hand
 * that would need it changed is dealt again instead.
 */
const MORE_FROZEN = 105;
const FROZEN = { daily: new Map(), more: new Map() };
{
  const daily = JSON.parse(readFileSync(OUT_DAILY, "utf8"));
  for (const [id, v] of Object.entries(daily.species))
    FROZEN.daily.set(Number(id), v);
  const more = JSON.parse(readFileSync(OUT_MORE, "utf8"));
  for (const set of more.sets.slice(0, MORE_FROZEN))
    for (const h of set)
      for (const [id] of h[10]) FROZEN.more.set(id, more.species[String(id)]);
}
const frozenPhotoId = (v) => String(v[2]).split(".")[0];
/**
 * A frozen species' card, unless its photo has since been skip-listed: the
 * one change the older sets take (the Siberian stonechat's watermark,
 * 2026-11-29), and then the species takes its next checked photo everywhere.
 */
const frozenOf = (pool, id) => {
  const v = (pool === "daily" ? FROZEN.daily : FROZEN.more).get(id);
  return v && !PHOTOS.skip[frozenPhotoId(v)] ? v : null;
};

function fixText(s) {
  const t = String(s || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/[ÃÂ][\u0080-\u00ff]/.test(t)) return t;
  const fixed = Buffer.from(t, "latin1").toString("utf8");
  return fixed.includes("\ufffd") ? t : fixed;
}
// The licence part can come in the uploader's language ("Юрий Янкевич, זכויות
// יוצרים חלקיות (CC BY-NC), הועלה על ידי ..."), so cut at the comma before it.
const byOf = (photo) =>
  fixText(photo.attribution)
    .replace(/^\(c\)\s*/i, "")
    .replace(/,[^,]*\((cc[^)]*|c)\).*$/i, "")
    .replace(/,?\s*(all|some) rights reserved.*$/i, "")
    .replace(/,?\s*uploaded by.*$/i, "")
    .trim() || "Unknown";

/**
 * The photos a species could use, in order, each with whether it's allowed:
 * its default, its other taxon photos, then any picked from its observations
 * by hand (the photo file's `extra`) when none of those would do.
 */
function photoOptions(t) {
  const list = [
    t.photo,
    ...(t.more ?? []),
    ...(PHOTOS.extra?.[t.id] ?? []),
  ].filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const p of list) {
    if (!p?.url || seen.has(p.id)) continue;
    seen.add(p.id);
    const licence = OPEN_LICENCES.get(
      String(p.license_code || "").toLowerCase(),
    );
    const url = p.url.replace(/\/(square|small|thumb)\./, "/medium.");
    if (!licence || !url.startsWith(OPEN)) continue;
    if (NN_SKIP[String(p.id)] || PHOTOS.skip[String(p.id)]) continue;
    if (!traced(p.id)) continue;
    out.push({
      id: String(p.id),
      url,
      licence,
      by: byOf(p),
      checked: Boolean(PHOTOS.checked[String(p.id)]),
    });
  }
  return out;
}

/**
 * Narrow nature's photo for a species, unless it's in Out of place's own skip
 * list: the second audit (2026-11-28) found 19 of them with writing on or an
 * animal in a hand.
 */
const nnSkipped = (id) => {
  const nn = NN_POOL.get(id);
  return Boolean(nn && PHOTOS.skip[photoIdOf(nn.photo)]);
};

/**
 * A species' photo: Narrow nature's if it has one that isn't skipped, else
 * the first checked photo, else the first one waiting to be checked (pending).
 */
function photoFor(id) {
  const nn = NN_POOL.get(id);
  if (nn && !nnSkipped(id) && traced(photoIdOf(nn.photo))) {
    return {
      id: photoIdOf(nn.photo),
      url: nn.photo,
      licence: nn.licence,
      by: fixText(nn.by),
      checked: true,
      nn: true,
    };
  }
  const t = TAXA.get(id);
  if (!t) return null;
  const opts = photoOptions(t);
  return (
    opts.find((o) => o.checked) ??
    (opts[0] ? { ...opts[0], pending: true } : null)
  );
}

/* ------------------------------------------------------- dictionaries */

/**
 * English words, to tell a species name's ordinary words from proper nouns
 * the site's name casing (species-name.js) doesn't know. LibreOffice's
 * Hunspell dictionaries, fetched once into the cache.
 */
async function dictionary() {
  const lower = new Set();
  const proper = new Set();
  for (const lang of ["en_US", "en_GB"]) {
    const file = join(CACHE, `dict-${lang}.dic`);
    if (!existsSync(file)) {
      const res = await fetch(
        `https://raw.githubusercontent.com/LibreOffice/dictionaries/master/en/${lang}.dic`,
      );
      writeFileSync(file, await res.text());
    }
    for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
      const w = line.split("/")[0].trim();
      if (!w) continue;
      if (/^\p{Ll}/u.test(w)) lower.add(w.toLowerCase());
      else if (/^\p{Lu}/u.test(w)) proper.add(w.toLowerCase());
    }
  }
  for (const w of lower) proper.delete(w);
  return { lower, proper };
}
const DICT = await dictionary();

/**
 * Whether a species' name reads right on the site: every proper noun in it
 * either keeps its capital (speciesName knows it) or is someone's name, and
 * every place in it is hidden until the answer (nameParts), as the test
 * checks. A word the dictionary doesn't know is fine as the last word (the
 * kind of animal: "kiskadee") and not as a modifier, where it's more likely
 * a place nobody listed.
 */
function nameOk(common) {
  if (!common || /[\d()/&,]/.test(common)) return false;
  const words = common.trim().split(/\s+/);
  const mid = speciesName(common, { midSentence: true }).split(" ");
  for (let i = 0; i < words.length; i++) {
    const kept = /^\p{Lu}/u.test(mid[i] ?? "");
    for (const part of words[i].split("-")) {
      const bare = part.replace(/['\u2019]s?$/, "").replace(/[^\p{L}]/gu, "");
      if (!bare) continue;
      if (/['\u2019]s?$/.test(part)) continue;
      if (kept) continue;
      const w = bare.toLowerCase();
      if (DICT.lower.has(w)) continue;
      if (DICT.proper.has(w)) return false;
      if (i < words.length - 1) return false;
    }
  }
  const visible = nameParts(speciesName(common, { midSentence: true }))
    .filter((p) => !p.hidden)
    .flatMap((p) => p.text.trim().split(" "));
  return !visible.some(
    (w) => /^\p{Lu}/u.test(w) && !/['\u2019]s?$/.test(w) && w !== "Mormon",
  );
}

/* ------------------------------------------------------------ places */

/**
 * Out of place's own places in each part of the world, at most, busiest
 * first (the list is in that order). North America and Europe have far more
 * than the sets need, and each place surveyed costs about five requests.
 */
const OWN_PLACES = { "North America": 60, Europe: 60 };
const PLACES = new Map();
const own = new Map();
/**
 * Every place the plan uses, as a place or a home, stays in the list
 * whatever the caps say, so a change to Narrow nature's places elsewhere in
 * the list can't drop one. One More sets can't use any more (MORE_TAKEN) and
 * the plan doesn't use is left out.
 */
const IN_PLAN = new Set();
{
  const planNow = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  for (const h of [...planNow.daily, ...planNow.more].flat())
    IN_PLAN.add(h.p).add(h.h);
}
for (const p of readJson("scripts/out-of-place-places.json").places) {
  if (TAKEN.has(p.id)) {
    TAKEN_CONTINENT.set(p.id, continentOf(p));
    continue;
  }
  if (p.from !== "narrow-nature") {
    const c =
      p.cc === "RU"
        ? centre(p.bbox).lon < 60
          ? "Europe"
          : "Asia"
        : CC_CONTINENT[p.cc];
    own.set(c, (own.get(c) ?? 0) + 1);
    if (own.get(c) > (OWN_PLACES[c] ?? Infinity) && !IN_PLAN.has(p.id))
      continue;
    if (MORE_TAKEN.has(p.id) && !IN_PLAN.has(p.id)) continue;
  }
  const bbox = {
    w: round4(p.bbox.w),
    e: round4(p.bbox.e),
    s: round4(p.bbox.s),
    n: round4(p.bbox.n),
  };
  const continent = continentOf({ ...p, bbox });
  if (!continent) {
    console.log(`  skip ${p.name}: no region box holds it`);
    continue;
  }
  const c = centre(bbox);
  PLACES.set(p.id, {
    ...p,
    bbox,
    at: { lon: round4(c.lon), lat: round4(c.lat) },
    continent,
    pool: p.from === "narrow-nature" ? "daily" : "more",
    nnMonth: NN_EXTRA.find((r) => r.placeId === p.id)?.month,
  });
}

/**
 * The daily sets take Narrow nature's More lists places, which the first
 * fourteen days already use, topped up in each part of the world to
 * DAILY_PLACES with the busiest of Out of place's own. Every other place is
 * More sets'. A place never moves pools once a set has used it.
 */
const DAILY_PLACES = 16;
{
  const planned = new Map();
  const planNow = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  for (const pool of ["daily", "more"])
    for (const set of planNow[pool])
      for (const h of set) planned.set(h.p, pool);
  const total = (p) => p.months.reduce((s, v) => s + v, 0);
  for (const c of CONTINENTS) {
    const here = [...PLACES.values()].filter((p) => p.continent === c);
    for (const p of here) if (planned.has(p.id)) p.pool = planned.get(p.id);
    let daily = here.filter((p) => p.pool === "daily").length;
    for (const p of here
      .filter((q) => q.pool === "more" && !planned.has(q.id))
      .sort((a, b) => total(b) - total(a) || a.id - b.id)) {
      if (daily >= DAILY_PLACES) break;
      p.pool = "daily";
      daily++;
    }
  }
}

/** A place's busiest months, at least two apart, Narrow nature's own first. */
function monthsOf(p) {
  const best = Math.max(...p.months);
  const room = best >= 5000 ? 3 : best >= 1500 ? 2 : 1;
  const gap = (a, b) => Math.min((a - b + 12) % 12, (b - a + 12) % 12);
  const out = p.nnMonth ? [p.nnMonth] : [];
  const order = p.months
    .map((n, i) => ({ n, m: i + 1 }))
    .sort((a, b) => b.n - a.n);
  for (const { n, m } of order) {
    if (out.length >= room) break;
    if (n < Math.max(MONTH_MIN, best * 0.45)) break;
    if (out.some((x) => gap(x, m) < 2)) continue;
    out.push(m);
  }
  return out;
}

/* ------------------------------------------------------------ surveys */

/** Every species seen, by taxon id. */
const TAXA = new Map();
function register(t) {
  if (!t?.id) return;
  const have = TAXA.get(t.id);
  if (have) return;
  TAXA.set(t.id, {
    id: t.id,
    sci: t.name,
    common: t.preferred_common_name ?? "",
    iconic: t.iconic_taxon_name ?? "Animalia",
    rank: t.rank,
    anc: t.ancestor_ids ?? [],
    obs: t.observations_count ?? 0,
    photo: t.default_photo ?? null,
    wiki: t.wikipedia_url ?? "",
  });
}

/** Research-grade animal records at a place in a month, by taxon id. */
const SURVEY = new Map();
async function surveyAt(pid, month) {
  const key = `${pid}-${month}`;
  if (SURVEY.has(key)) return SURVEY.get(key);
  const data = await api("observations/species_counts", {
    place_id: String(pid),
    month: String(month),
    quality_grade: "research",
    taxon_id: "1",
    per_page: "500",
    locale: "en",
  });
  const counts = new Map();
  for (const row of data.results || []) {
    if (row.taxon?.rank !== "species") continue;
    register(row.taxon);
    counts.set(row.taxon.id, row.count);
  }
  SURVEY.set(key, counts);
  return counts;
}

/** Records of particular species at a place in a month, for ones a survey's top 500 missed. */
async function countsAt(pid, month, ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const data = await api("observations/species_counts", {
      place_id: String(pid),
      month: String(month),
      quality_grade: "research",
      taxon_id: ids.slice(i, i + 100).join(","),
      per_page: "200",
      locale: "en",
    });
    for (const row of data.results || []) {
      register(row.taxon);
      out.set(row.taxon.id, row.count);
    }
  }
  return out;
}

async function flaggedAll(pid, flagName) {
  const out = new Map();
  for (let page = 1; page <= 6; page++) {
    const data = await api("observations/species_counts", {
      place_id: String(pid),
      quality_grade: "research",
      taxon_id: "1",
      per_page: "500",
      page: String(page),
      [flagName]: "true",
    });
    for (const row of data.results || []) out.set(row.taxon.id, row.count);
    if ((data.results || []).length < 500) break;
  }
  return out;
}

/**
 * Native, introduced or endemic at a place, as build-day-list.mjs decides:
 * introduced when more of the place's research-grade records of it are
 * flagged introduced than native; endemic when at least half the native
 * ones are flagged endemic and at least half its records worldwide are too.
 * Anything never flagged is native.
 */
const STANDING = new Map();
async function standingsAt(pid) {
  if (STANDING.has(pid)) return STANDING.get(pid);
  const intro = await flaggedAll(pid, "introduced");
  const endemic = await flaggedAll(pid, "endemic");
  const ids = [...new Set([...intro.keys(), ...endemic.keys()])];
  const native = new Map();
  for (let i = 0; i < ids.length; i += 150) {
    const data = await api("observations/species_counts", {
      place_id: String(pid),
      quality_grade: "research",
      taxon_id: ids.slice(i, i + 150).join(","),
      per_page: "500",
      native: "true",
    });
    for (const row of data.results || []) native.set(row.taxon.id, row.count);
  }
  const out = new Map();
  for (const id of ids) {
    out.set(id, {
      i: intro.get(id) || 0,
      n: native.get(id) || 0,
      e: endemic.get(id) || 0,
    });
  }
  STANDING.set(pid, out);
  return out;
}
/** Introduced or not, from the flags alone: enough to pick a hand. */
function standingOf(pid, id) {
  const f = STANDING.get(pid)?.get(id);
  return f && f.i > f.n ? "introduced" : "native";
}
/**
 * A local's label: introduced or native. Narrow nature also marks endemics
 * (two more requests a species, for its worldwide share), but Out of place
 * never shows that word, only who was brought, so it isn't worked out here.
 */
async function labelOf(pid, id) {
  await standingsAt(pid);
  return standingOf(pid, id);
}

/* -------------------------------------------------- ancestors and kin */

/**
 * Which of a candidate's ancestors are its family and its order, by taxon id,
 * from iNaturalist's open data taxa table (taxa.csv.gz on the open-data
 * bucket, refreshed monthly: id, ancestry, rank, name), fetched once into the
 * cache. No API calls, which mattered on 2026-11-28 when the API was
 * throttling the address this ran from.
 */
const RANKS = new Map();
async function loadRanks(ids) {
  const want = new Set(ids);
  const file = join(CACHE, "taxa.csv.gz");
  if (!existsSync(file)) {
    const res = await fetch(
      "https://inaturalist-open-data.s3.amazonaws.com/taxa.csv.gz",
      { headers: { "Accept-Encoding": "identity" } },
    );
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const raw = readFileSync(file);
  // Gzipped as stored; plain if a fetch already undid the gzip.
  const text = (
    raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw
  ).toString("utf8");
  for (const line of text.split("\n")) {
    const tab = line.indexOf("\t");
    const id = Number(line.slice(0, tab));
    if (!want.has(id)) continue;
    const [, , , rank, name] = line.split("\t");
    if (rank === "family" || rank === "order") RANKS.set(id, { rank, name });
  }
}
const ancestorAt = (t, rank) =>
  t.anc.find((a) => RANKS.get(a)?.rank === rank) ?? null;
const genusOf = (t) => (t.genus ??= t.sci.split(" ")[0]);
const familyOf = (t) =>
  t.family !== undefined ? t.family : (t.family = ancestorAt(t, "family"));
const orderOf = (t) =>
  t.order !== undefined ? t.order : (t.order = ancestorAt(t, "order"));

/** How a species reads as a card: the kind of animal it is, for mixing a hand. */
function weightOf(t) {
  const fam = RANKS.get(familyOf(t))?.name ?? "";
  const ord = RANKS.get(orderOf(t))?.name ?? "";
  switch (t.iconic) {
    case "Mammalia":
      return 1.15;
    case "Aves":
      return 1;
    case "Reptilia":
    case "Amphibia":
      return 1.05;
    case "Actinopterygii":
      return 0.85;
    case "Mollusca":
      return 0.7;
    case "Arachnida":
      return ord === "Araneae" ? 0.5 : 0.25;
    case "Insecta":
      if (
        /^(Papilionidae|Pieridae|Nymphalidae|Lycaenidae|Hesperiidae|Riodinidae)$/.test(
          fam,
        )
      )
        return 0.95;
      if (ord === "Odonata") return 0.9;
      if (ord === "Lepidoptera") return 0.75;
      if (/^(Coleoptera|Mantodea|Orthoptera|Hymenoptera|Hemiptera)$/.test(ord))
        return 0.6;
      return 0.45;
    default:
      return 0.8;
  }
}

/** A species that can be a card at all. */
function isCard(t) {
  return (
    t &&
    t.rank === "species" &&
    !NOT_ANIMALS.has(t.iconic) &&
    !NEVER.has(t.sci.toLowerCase()) &&
    !/^(domestic|feral) /i.test(t.common) &&
    nameOk(t.common)
  );
}

/** Insects and spiders, with the centipedes and millipedes people take for them. */
const MANY_LEGS = new Set([49556, 47735]);
const isBug = (id) => {
  const t = TAXA.get(id);
  return (
    BUGS.has(t?.iconic ?? NN_POOL.get(id)?.group ?? "") ||
    Boolean(t?.anc?.some((a) => MANY_LEGS.has(a)))
  );
};
/** Whether a hand breaks the rule on insects and spiders. */
const buggy = (pool, i, h) =>
  i >= BUG_RULE_FROM[pool] &&
  (isBug(h.s) || h.o.filter(isBug).length > BUGS_MAX);

const TALLY_NAMES = { rejected: 0 };

/* ------------------------------------------------------------ the plan */

const plan = JSON.parse(readFileSync(PLAN_FILE, "utf8"));

/* ------------------------------------------------------------ fetch all */

console.log(`${PLACES.size} places`);
let done = 0;
for (const p of PLACES.values()) {
  p.surveyed = monthsOf(p);
  for (const m of p.surveyed) await surveyAt(p.id, m);
  await standingsAt(p.id);
  if (++done % 25 === 0)
    console.log(`  surveyed ${done} places (${stats.fetched} fetched)`);
}
// Planned hands may use a month the survey didn't pick (the first fourteen days).
for (const set of [...plan.daily, ...plan.more]) {
  for (const h of set) {
    const p = PLACES.get(h.p);
    if (p && !p.surveyed.includes(h.m)) {
      p.surveyed.push(h.m);
      await surveyAt(h.p, h.m);
    }
  }
}

/** Where each species was recorded: place, month, count. */
const SEEN = new Map();
for (const [key, counts] of SURVEY) {
  const [pid, m] = key.split("-").map(Number);
  for (const [id, n] of counts) {
    if (!SEEN.has(id)) SEEN.set(id, []);
    SEEN.get(id).push({ pid, m, n });
  }
}
// A card is one of the most recorded animals somewhere: among the top
// TOP_AT of some place's month. That's every local a hand would reach for and
// every stowaway worth meeting, and it keeps the lookups below to a few hundred.
const TOP_AT = 60;
const TOPSET = new Set();
for (const counts of SURVEY.values()) {
  let k = 0;
  for (const [id, n] of [...counts].sort((a, b) => b[1] - a[1])) {
    if (k >= TOP_AT || n < LOCAL_MIN) break;
    const t = TAXA.get(id);
    if (!isCard(t) || t.obs < LOCAL_FAME) continue;
    TOPSET.add(id);
    k++;
  }
}
const candidates = [...TOPSET].map((id) => TAXA.get(id));
TALLY_NAMES.rejected = [...TAXA.values()].filter(
  (t) =>
    t.rank === "species" &&
    !NOT_ANIMALS.has(t.iconic) &&
    t.obs >= LOCAL_FAME &&
    t.common &&
    !nameOk(t.common),
).length;
await loadRanks(candidates.flatMap((t) => t.anc.slice(-14, -1)));
console.log(`${TAXA.size} species seen, ${candidates.length} could be cards`);

// Species whose default photo can't be used need their other photos. Asked
// for in sorted batches of 30, so a rerun asks the same questions and the
// cache answers them.
async function morePhotos(ids) {
  const want = ids
    .filter((id) => {
      const t = TAXA.get(id);
      // A Narrow nature species no survey here met is looked up from scratch.
      if (!t) return nnSkipped(id);
      return !t.more && (!NN_POOL.has(id) || nnSkipped(id));
    })
    .sort((a, b) => a - b);
  for (let i = 0; i < want.length; i += 30) {
    const chunk = want.slice(i, i + 30);
    const data = await api(`taxa/${chunk.join(",")}`, { locale: "en" });
    for (const r of data.results || []) {
      register(r);
      const t = TAXA.get(r.id);
      if (t) t.more = (r.taxon_photos || []).map((tp) => tp.photo);
    }
    for (const id of chunk) {
      const t = TAXA.get(id);
      if (t && !t.more) t.more = [];
    }
  }
}

// A species takes Narrow nature's photo, or its own default photo when that's
// openly licensed on the open-data bucket. Its other photos are asked for
// only when the default was turned away on a contact sheet: one call each.
// Only worth asking when new photos may be dealt: another photo would need
// checking before it could be used.
// A Narrow nature photo turned away always needs them, so the species can
// keep a checked photo of its own.
// So does a species already in the plan whose own photo was turned away
// later, and the plan's species count even when a hand-picked day holds one
// that's no longer among the candidates.
{
  const planned = JSON.parse(readFileSync(PLAN_FILE, "utf8"));
  const inPlan = [...planned.daily, ...planned.more].flat().flatMap((h) => h.o);
  await morePhotos([
    ...new Set([
      ...candidates
        .filter(
          (t) =>
            nnSkipped(t.id) ||
            (NEW_PHOTOS &&
              !NN_POOL.has(t.id) &&
              PHOTOS.skip[String(t.photo?.id)]),
        )
        .map((t) => t.id),
      ...inPlan.filter(
        (id) =>
          nnSkipped(id) ||
          (!NN_POOL.has(id) && PHOTOS.skip[String(TAXA.get(id)?.photo?.id)]),
      ),
    ]),
  ]);
}
for (const t of candidates) if (!t.more) t.more = [];

/* ------------------------------------------------------------ evidence */

const EVIDENCE = new Map();
/**
 * A stowaway's records round a place, in the circle from the place's middle
 * that takes in its whole box plus MARGIN_KM: every record by quality grade
 * (observations/quality_grades). None at all is the usual answer, and then
 * there's nothing wild, research grade or captive. Only when there are some
 * does it ask again for the wild ones (not captive) and the captive count.
 * New hands need none at all; the first fourteen days allow captive ones.
 */
async function evidenceFor(taxonId, place) {
  const key = `${taxonId}@${place.id}`;
  if (EVIDENCE.has(key)) return EVIDENCE.get(key);
  const { at, radius } = circleOf(place.bbox, MARGIN_KM);
  const where = {
    taxon_id: String(taxonId),
    lat: String(at.lat),
    lng: String(at.lon),
    radius: String(radius),
  };
  const any = await api("observations/quality_grades", where);
  const total = (any.results || []).reduce((s, r) => s + r.count, 0);
  let ev = { radius, research: 0, wild: 0, captive: 0, total };
  if (total) {
    const grades = await api("observations/quality_grades", {
      ...where,
      captive: "false",
    });
    let wild = 0;
    let research = 0;
    for (const r of grades.results || []) {
      wild += r.count;
      if (r.quality_grade === "research") research += r.count;
    }
    const captive = (
      await api("observations", { ...where, captive: "true", per_page: "0" })
    ).total_results;
    ev = { radius, research, wild, captive, total };
  }
  EVIDENCE.set(key, ev);
  return ev;
}

/**
 * Which of `ids` have any record at all round a place, wild or captive, any
 * grade, any month: one species_counts call for the whole shortlist, in the
 * circle evidenceFor searches. A row counts for a candidate if it's the
 * candidate or anything below it (a subspecies), so a record named only to
 * subspecies still rules the species out. A candidate with no row has no
 * record there at all, which is the stowaway rule; `--verify` asks
 * observations/quality_grades again for a sample of hands to confirm it.
 */
async function presentNear(ids, place) {
  if (!ids.length) return new Set();
  const { at, radius } = circleOf(place.bbox, MARGIN_KM);
  const params = {
    taxon_id: ids.join(","),
    lat: String(at.lat),
    lng: String(at.lon),
    radius: String(radius),
    per_page: "500",
  };
  if (LOCAL && !isCached("observations/species_counts", params)) {
    const key = apiUrl("observations/species_counts", params);
    if (!LOCAL_PRESENT.has(key)) throw new Offline(key);
    LOCAL_SCREENED.add(place.id);
    return new Set(LOCAL_PRESENT.get(key).filter((id) => ids.includes(id)));
  }
  const data = await api("observations/species_counts", params);
  const want = new Set(ids);
  const out = new Set();
  for (const r of data.results || []) {
    for (const a of [r.taxon.id, ...(r.taxon.ancestor_ids ?? [])])
      if (want.has(a)) out.add(a);
  }
  return out;
}

/*
 * --local screens a place's shortlist against the local copy of
 * iNaturalist's open data (~/.cache/puzzles/inat-open, README there) instead
 * of the API's species_counts, when the API's answer isn't cached: every
 * record of a shortlisted species, or anything below it, in the same circle.
 * The local copy holds only records with an open photo, so a stowaway it
 * passes is then asked of the API once (evidenceFor), and dealt only when
 * that comes back empty too. All places' shortlists go to DuckDB in one run,
 * under the shared lock, so builders never query it at the same time.
 */
const LOCAL = flag("local");
const LOCAL_PRESENT = new Map();
const LOCAL_SCREENED = new Set();
async function screenLocally(places) {
  const want = [];
  for (const p of places) {
    const ids = shortlistOf(p).map((x) => x.id);
    if (!ids.length) continue;
    const { at, radius } = circleOf(p.bbox, MARGIN_KM);
    const params = {
      taxon_id: ids.join(","),
      lat: String(at.lat),
      lng: String(at.lon),
      radius: String(radius),
      per_page: "500",
    };
    if (isCached("observations/species_counts", params)) continue;
    want.push({
      key: apiUrl("observations/species_counts", params),
      ids,
      at,
      radius,
    });
  }
  if (!want.length) return;
  const dir = join(CACHE, "local");
  mkdirSync(dir, { recursive: true });
  const reqFile = join(dir, "requests.json");
  const outFile = join(dir, "present.json");
  const done = existsSync(outFile)
    ? JSON.parse(readFileSync(outFile, "utf8"))
    : {};
  const todo = want.filter((w) => !done[w.key]);
  if (todo.length) {
    writeFileSync(reqFile, JSON.stringify(todo));
    const home = homedir();
    console.log(`  screening ${todo.length} places in the local copy`);
    execFileSync(
      "flock",
      [
        join(home, ".cache/puzzles/inat-open/.lock"),
        "env",
        `PYTHONPATH=${join(home, ".cache/puzzles/pylib")}`,
        "python3",
        join(root, "scripts/out-of-place-local.py"),
        reqFile,
        outFile,
      ],
      { stdio: "inherit" },
    );
  }
  const got = JSON.parse(readFileSync(outFile, "utf8"));
  for (const w of want) if (got[w.key]) LOCAL_PRESENT.set(w.key, got[w.key]);
}

/*
 * A stowaway whose genus has research-grade records inside its circle is
 * refused: next to the Po Delta's sacred ibises, an Australian ibis reads as
 * a local (third audit, 2026-11-29). The local copy counts them
 * (scripts/out-of-place-genus-near.py, by place: {species: [genus, count]});
 * when it finds none, the API is asked once for the genus in the circle.
 */
const GENUS_FILE = join(CACHE, "local/genus-near.json");
let GENUS_NEAR = existsSync(GENUS_FILE)
  ? JSON.parse(readFileSync(GENUS_FILE, "utf8"))
  : {};
/** Research-grade records of the stowaway's genus near the place; -1 unknown. */
const genusNear = (pid, sid) =>
  GENUS_NEAR[String(pid)]?.[String(sid)]?.[1] ?? -1;
async function genusNearApi(p, sid) {
  const row = GENUS_NEAR[String(p.id)]?.[String(sid)];
  if (!row || row[1] !== 0) return row ? row[1] > 0 : true;
  if (!row[0]) return false;
  const { at, radius } = circleOf(p.bbox, MARGIN_KM);
  const data = await api("observations", {
    taxon_id: String(row[0]),
    lat: String(at.lat),
    lng: String(at.lon),
    radius: String(radius),
    quality_grade: "research",
    per_page: "0",
  });
  return data.total_results > 0;
}
function runLocal(script, requests, outFile, what) {
  if (!requests.length) return;
  const dir = join(CACHE, "local");
  mkdirSync(dir, { recursive: true });
  const reqFile = join(dir, `${what}-requests.json`);
  writeFileSync(reqFile, JSON.stringify(requests));
  const home = homedir();
  console.log(`  ${what}: ${requests.length} to look up in the local copy`);
  execFileSync(
    "flock",
    [
      join(home, ".cache/puzzles/inat-open/.lock"),
      "env",
      `PYTHONPATH=${join(home, ".cache/puzzles/pylib")}`,
      "python3",
      join(root, "scripts", script),
      reqFile,
      outFile,
    ],
    { stdio: "inherit" },
  );
}
/** Genus counts for the places' likely stowaways and the plan's own. */
function genusLocally(places) {
  const want = new Map();
  const add = (p, sid) => {
    if (genusNear(p.id, sid) !== -1) return;
    if (!want.has(p.id)) want.set(p.id, { p, species: new Set() });
    want.get(p.id).species.add(sid);
  };
  for (const p of places) for (const t of shortlistOf(p)) add(p, t.id);
  for (const h of [...plan.daily, ...plan.more].flat()) {
    const p = PLACES.get(h.p);
    if (p) add(p, h.s);
  }
  runLocal(
    "out-of-place-genus-near.py",
    [...want.values()].map(({ p, species }) => {
      const { at, radius } = circleOf(p.bbox, MARGIN_KM);
      return { key: String(p.id), at, radius, species: [...species] };
    }),
    GENUS_FILE,
    "genera",
  );
  if (existsSync(GENUS_FILE))
    GENUS_NEAR = JSON.parse(readFileSync(GENUS_FILE, "utf8"));
}
/** Trace every photo a card could take, so photoOptions can filter them. */
function traceLocally(ids) {
  const want = new Map();
  const note = (p, taxon) => {
    const pid = String(p?.id ?? "");
    if (pid && !(pid in TRACED)) want.set(pid, taxon);
  };
  for (const id of ids) {
    const t = TAXA.get(id);
    if (t)
      for (const p of [
        t.photo,
        ...(t.more ?? []),
        ...(PHOTOS.extra?.[id] ?? []),
      ])
        note(p, id);
    const nn = NN_POOL.get(id);
    if (nn) note({ id: photoIdOf(nn.photo) }, id);
  }
  runLocal(
    "out-of-place-photo-obs.py",
    [...want].map(([p, t]) => [Number(p), t]),
    TRACE_FILE,
    "photos",
  );
  if (existsSync(TRACE_FILE))
    Object.assign(TRACED, JSON.parse(readFileSync(TRACE_FILE, "utf8")));
}

/* ------------------------------------------------------------ dealing */

/** What the automatic checks turned away while dealing, for the data report. */
const TALLY = {
  stowNear: 0,
  stowWild: 0,
  stowNoHome: 0,
  stowIntroducedHome: 0,
  stowNoPhoto: 0,
  handNoStow: 0,
  handFewLocals: 0,
  namesRejected: 0,
  photosSkipped: 0,
};

/** The places a species could call home: busiest first, never where people brought it. */
function homesOf(id, avoid) {
  return (SEEN.get(id) ?? [])
    .filter(
      ({ pid, n }) =>
        n >= HOME_MIN &&
        !avoid.has(pid) &&
        !NOT_HOME_AT.has(`${pid}:${id}`) &&
        standingOf(pid, id) !== "introduced",
    )
    .sort((a, b) => b.n - a.n || a.pid - b.pid);
}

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
const hash = (...xs) => {
  let h = 2166136261;
  for (const x of xs.join("|")) {
    h ^= x.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
};

/** Usage so far, for one pool. */
function tally(sets) {
  const t = {
    placeUses: new Map(),
    placeLast: new Map(),
    placeMonth: new Map(),
    localAt: new Map(),
    localUses: new Map(),
    localLast: new Map(),
    stowUses: new Map(),
    stowLast: new Map(),
    stowAt: new Map(),
  };
  sets.forEach((set, i) => record(t, set, i));
  return t;
}
function record(t, set, i) {
  for (const h of set) {
    for (const id of h.o) DEALT.add(id);
    t.placeUses.set(h.p, (t.placeUses.get(h.p) ?? 0) + 1);
    t.placeLast.set(h.p, i);
    const pm = `${h.p}-${h.m}`;
    t.placeMonth.set(pm, (t.placeMonth.get(pm) ?? 0) + 1);
    if (!t.localAt.has(h.p)) t.localAt.set(h.p, new Set());
    for (const id of h.l) {
      t.localAt.get(h.p).add(id);
      t.localUses.set(id, (t.localUses.get(id) ?? 0) + 1);
      t.localLast.set(id, i);
    }
    t.stowUses.set(h.s, (t.stowUses.get(h.s) ?? 0) + 1);
    t.stowLast.set(h.s, i);
    if (!t.stowAt.has(h.p)) t.stowAt.set(h.p, new Set());
    t.stowAt.get(h.p).add(h.s);
  }
}

/** A species whose photo is Narrow nature's, checked by eye here, or already in a hand. */
const DEALT = new Set();
const seenPhoto = (id) =>
  NN_POOL.has(id) ||
  DEALT.has(id) ||
  Boolean(PHOTOS.checked[String(TAXA.get(id)?.photo?.id)]);

const turnedAway = (id) => {
  const t = TAXA.get(id);
  if (!t) return 0;
  return [t.photo, ...(t.more ?? [])].filter(
    (p) => p && PHOTOS.skip[String(p.id)],
  ).length;
};
/**
 * A species a hand may deal: its photo checked by eye and traced to a
 * research-grade observation of it. In More, a species that sets 1 to
 * MORE_FROZEN already show keeps their photo, so it has to pass as it is.
 * With --new-photos, a species with PHOTO_TRIES photos turned away is passed
 * over rather than offered again, so a deal never waits on one species.
 */
const usable = (id, pool = "more") => {
  const frozen = pool === "more" ? frozenOf("more", id) : null;
  if (frozen) return traced(frozenPhotoId(frozen));
  const ph = photoFor(id);
  if (!ph) return false;
  if (ph.checked) return true;
  return NEW_PHOTOS && turnedAway(id) < PHOTO_TRIES;
};

/**
 * Every stowaway a place could have, worked out once per place: species from
 * the candidates with 800 records worldwide and a home elsewhere that look
 * like something recorded here (the same genus or family as one of its 40
 * most recorded animals, or the same genus as anything recorded here), best
 * matched first. The top 150 are searched round the place in one call
 * (presentNear), and only those with no record there at all are kept. Hands
 * at the place then deal from that list, so a place costs one request
 * however many hands it deals: the API was throttling to about one request
 * in 15 s on 2026-11-28.
 */
const PLACE_STOW = new Map();
const PLACE_SHORTLIST = 150;
async function placeStowaways(p) {
  if (PLACE_STOW.has(p.id)) return PLACE_STOW.get(p.id);
  const { list, allGenera } = shortlistOf(p, true);
  const present = await presentNear(
    list.map((x) => x.id),
    p,
  );
  TALLY.stowNear += present.size;
  const out = {
    absent: list.filter((x) => !present.has(x.id)),
    genera: allGenera,
  };
  PLACE_STOW.set(p.id, out);
  return out;
}

/** The 150 likeliest stowaways at a place, best matched first. */
function shortlistOf(p, withGenera = false) {
  const here = new Map();
  for (const mm of p.surveyed) {
    for (const [id, n] of SURVEY.get(`${p.id}-${mm}`) ?? [])
      here.set(id, Math.max(n, here.get(id) ?? 0));
  }
  const best = [...here]
    .filter(([id, n]) => n >= LOCAL_MIN && TOPSET.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([id]) => TAXA.get(id));
  const genera = new Set(best.map(genusOf));
  const families = new Set(best.map(familyOf).filter(Boolean));
  const allGenera = new Set(
    [...here.keys()]
      .map((id) => TAXA.get(id))
      .filter(Boolean)
      .map(genusOf),
  );
  const scored = [];
  for (const s of candidates) {
    // Not filtered on photos here, so turning a photo away later doesn't
    // change the search's URL and the cache still answers it.
    if (here.has(s.id) || s.obs < STOW_FAME) continue;
    if (isBug(s.id)) continue;
    // A swap deals only checked photos, so its 150 are all ones it can use.
    if (SWAP_BUGS && !usable(s.id, p.pool)) continue;
    const g = genusOf(s);
    const f = familyOf(s);
    const match = genera.has(g)
      ? 4
      : f && families.has(f)
        ? 3
        : allGenera.has(g)
          ? 2.5
          : 0;
    if (!match) continue;
    if (!homesOf(s.id, new Set([p.id])).length) continue;
    const fact = p.pool === "daily" && factFor(s.id) ? 1.5 : 0;
    scored.push({
      s,
      score: match + fact + 0.5 * Math.log10(s.obs) + 0.3 * hash(s.id, p.id),
    });
  }
  scored.sort((a, b) => b.score - a.score);
  const list = scored.slice(0, PLACE_SHORTLIST).map((x) => x.s);
  return withGenera ? { list, allGenera } : list;
}

/**
 * One hand at place `p` in month `m`: the stowaway first (it has to look
 * like it belongs), then five locals with one it resembles among them.
 */
async function dealHand(pool, p, m, t, setIdx, inSet, avoidHomes, homesInSet) {
  const counts = SURVEY.get(`${p.id}-${m}`);
  const here = new Set();
  for (const mm of p.surveyed) {
    for (const [id] of SURVEY.get(`${p.id}-${mm}`) ?? []) here.add(id);
  }
  const usedHere = t.localAt.get(p.id) ?? new Set();
  let bugs = 0;
  const locals = [...counts]
    .filter(([id, n]) => {
      const tx = TAXA.get(id);
      return (
        n >= LOCAL_MIN &&
        TOPSET.has(id) &&
        isCard(tx) &&
        tx.obs >= LOCAL_FAME &&
        !usedHere.has(id) &&
        !inSet.has(id) &&
        // A local isn't back within three days of the last time.
        !(
          pool === "daily" &&
          setIdx - (t.localLast.get(id) ?? -1e9) <= LOCAL_GAP
        ) &&
        (t.localUses.get(id) ?? 0) < LOCAL_USES[pool]
      );
    })
    .map(([id, n]) => {
      const tx = TAXA.get(id);
      // A species whose photo has been checked by eye already (Narrow
      // nature's, or one dealt before) goes a little ahead, so the sets
      // reuse checked photos rather than each bringing new ones.
      const score =
        weightOf(tx) * (Math.log10(n + 1) + 0.8 * Math.log10(tx.obs)) +
        (seenPhoto(id) ? 0.6 : 0) +
        0.05 * hash(id, setIdx);
      return { id, n, tx, score };
    })
    .sort((a, b) => b.score - a.score)
    // A hand takes two insects at most, so a few to choose from is enough;
    // more would push out the birds and lizards it needs.
    .filter((x) => !isBug(x.id) || ++bugs <= 3 * BUGS_MAX)
    .slice(0, 40);
  if (locals.length < 8) return null;
  await morePhotos(locals.map((x) => x.id));
  const top = locals.filter((x) => usable(x.id, pool)).slice(0, 25);
  if (top.length < 8) return null;

  // Stowaway candidates: the same genus or family as a top local, or the
  // same genus as anything recorded here, from somewhere else, and never
  // recorded round here at all (placeStowaways). A hand then keeps every
  // local out of the stowaway's genus.
  const byGenus = new Map();
  const byFamily = new Map();
  for (const x of top) {
    const g = genusOf(x.tx);
    const f = familyOf(x.tx);
    if (!byGenus.has(g)) byGenus.set(g, x);
    if (f && !byFamily.has(f)) byFamily.set(f, x);
  }
  const ps = await placeStowaways(p);
  const cands = [];
  for (const s of ps.absent) {
    if (inSet.has(s.id) || !usable(s.id, pool)) continue;
    if (genusNear(p.id, s.id) > 0) {
      TALLY.stowGenusNear = (TALLY.stowGenusNear ?? 0) + 1;
      continue;
    }
    if (notStowIn(s.id, p) || NOT_STOW_AT.has(`${p.id}:${s.id}`)) continue;
    // Never the same stowaway at a place twice, or the second is a giveaway.
    if (t.stowAt.get(p.id)?.has(s.id)) continue;
    if (
      pool === "more" &&
      (DAILY_STOW.get(s.id) ?? []).some((q) => km(q, p.at) < CROSS_KM)
    )
      continue;
    if ((t.stowUses.get(s.id) ?? 0) >= STOW_USES[pool]) continue;
    const last = t.stowLast.get(s.id);
    if (
      last !== undefined &&
      setIdx - last <= (pool === "daily" ? STOW_GAP : 1)
    )
      continue;
    // Kin by family, never by genus: a stowaway in a genus with one of the
    // locals reads as the same animal (western and eastern cattle-egret).
    const g = genusOf(s);
    const f = familyOf(s);
    let match = 0;
    let anchor = null;
    const famAnchor = f
      ? top.find((x) => familyOf(x.tx) === f && genusOf(x.tx) !== g)
      : null;
    if (famAnchor) {
      match = 3;
      anchor = famAnchor;
    } else if (byGenus.has(g) || ps.genera.has(g)) match = 2.5;
    if (!match) continue;
    let homes = homesOf(s.id, avoidHomes);
    if (!homes.length) {
      TALLY.stowNoHome++;
      continue;
    }
    // Home is where it's most recorded; if that's already another hand's
    // home today, the next place where it's nearly as common, so a set
    // doesn't send three stowaways to the same place.
    if (homesInSet.has(homes[0].pid)) {
      const alt = homes.find(
        (x) => !homesInSet.has(x.pid) && x.n * 2 >= homes[0].n,
      );
      if (alt) homes = [alt];
    }
    const home = PLACES.get(homes[0].pid);
    if (!home) continue;
    const far = home.continent !== p.continent ? 0.6 : 0;
    const fact = pool === "daily" && factFor(s.id) ? 1.5 : 0;
    const score =
      match +
      far +
      fact +
      (seenPhoto(s.id) ? 0.6 : 0) +
      0.5 * Math.log10(s.obs) -
      0.8 * (t.stowUses.get(s.id) ?? 0) +
      0.1 * hash(s.id, p.id, setIdx);
    cands.push({ s, anchor, home: homes[0], score });
  }
  cands.sort((a, b) => b.score - a.score);
  if (!cands.length) {
    TALLY.handNoStow++;
    return null;
  }
  const { radius } = circleOf(p.bbox, MARGIN_KM);
  for (const c of cands.slice(0, 60)) {
    // No record of any kind in the circle: nothing research grade, wild or
    // captive. Kept with the hand, so checking it again costs nothing.
    const ev = { radius, research: 0, wild: 0, captive: 0, total: 0 };
    // Five locals: the one it resembles, then the best of the rest, no more
    // than three of a kind, two of a family or two brought here by people.
    const pick = [];
    const kinds = new Map();
    const fams = new Map();
    let intro = 0;
    const add = (x) => {
      pick.push(x);
      kinds.set(x.tx.iconic, (kinds.get(x.tx.iconic) ?? 0) + 1);
      const f = familyOf(x.tx);
      fams.set(f, (fams.get(f) ?? 0) + 1);
      if (standingOf(p.id, x.id) === "introduced") intro++;
    };
    if (c.anchor) add(c.anchor);
    else {
      // A stowaway like something that lives here, but not like anything in
      // the hand, still needs one of its own kind beside it, or it's the odd
      // one out by type rather than by place.
      const kin = top.find(
        (x) => x.tx.iconic === c.s.iconic && genusOf(x.tx) !== genusOf(c.s),
      );
      if (!kin) continue;
      add(kin);
    }
    for (const x of top) {
      if (pick.length >= 5) break;
      if (pick.includes(x)) continue;
      if ((kinds.get(x.tx.iconic) ?? 0) >= 3) continue;
      if (isBug(x.id) && pick.filter((y) => isBug(y.id)).length >= BUGS_MAX)
        continue;
      if ((fams.get(familyOf(x.tx)) ?? 0) >= 2) continue;
      if (standingOf(p.id, x.id) === "introduced" && intro >= INTRO_MAX)
        continue;
      if (genusOf(x.tx) === genusOf(c.s)) continue;
      add(x);
    }
    if (pick.length < 5 || kinds.size < 2) {
      TALLY.handFewLocals++;
      continue;
    }
    // Its genus: the local copy found none of it round here; the API has
    // the last word, one call.
    if ((pool === "more" || SWAP_BUGS) && (await genusNearApi(p, c.s.id))) {
      TALLY.stowGenusNear = (TALLY.stowGenusNear ?? 0) + 1;
      continue;
    }
    // Screened in the local copy, which holds only records with an open
    // photo: the API has the last word, one call for the stowaway.
    if (LOCAL_SCREENED.has(p.id)) {
      const asked = await evidenceFor(c.s.id, p);
      if (asked.total) {
        TALLY.stowNearApi = (TALLY.stowNearApi ?? 0) + 1;
        continue;
      }
    }
    return {
      p: p.id,
      m,
      l: pick.map((x) => x.id),
      s: c.s.id,
      h: c.home.pid,
      hm: c.home.m,
      ev: [ev.radius, ev.research, ev.wild, ev.captive],
    };
  }
  return null;
}

/** Offline, a place whose stowaway search isn't cached can't be dealt. */
async function reachable(p) {
  try {
    await placeStowaways(p);
    return true;
  } catch (error) {
    if (error instanceof Offline) return false;
    throw error;
  }
}

/** A new set for `pool`: five places, spread over the world, each a hand. */
async function dealSet(pool, sets, t) {
  const setIdx = sets.length;
  const prev = sets[setIdx - 1] ?? [];
  const inSet = new Set();
  const placesInSet = [];
  const hands = [];
  const pool_places = [...PLACES.values()].filter((p) => p.pool === pool);
  const free = (p) =>
    !(pool === "more" && MORE_TAKEN.has(p.id)) &&
    (t.placeUses.get(p.id) ?? 0) < PLACE_USES[pool] &&
    !(setIdx - (t.placeLast.get(p.id) ?? -1e9) <= PLACE_GAP[pool]) &&
    !placesInSet.some((q) => q.id === p.id || km(q.at, p.at) < SET_SPREAD_KM);
  // Continents least seen lately go first, so each set spans the world.
  const recent = new Map(CONTINENTS.map((c) => [c, 0]));
  for (const set of sets.slice(-6)) {
    for (const h of set) {
      const c = PLACES.get(h.p)?.continent;
      if (c) recent.set(c, recent.get(c) + 1);
    }
  }
  const order = [...CONTINENTS].sort(
    (a, b) =>
      recent.get(a) - recent.get(b) || hash(a, setIdx) - hash(b, setIdx),
  );
  const tried = new Set();
  for (let round = 0; round < 2 && hands.length < PER_DAY; round++) {
    for (const cont of order) {
      if (hands.length >= PER_DAY) break;
      if (round === 0 && hands.some((h) => PLACES.get(h.p).continent === cont))
        continue;
      const options = pool_places
        .filter((p) => p.continent === cont && free(p) && !tried.has(p.id))
        .sort(
          (a, b) =>
            (t.placeUses.get(a.id) ?? 0) - (t.placeUses.get(b.id) ?? 0) ||
            hash(a.id, setIdx) - hash(b.id, setIdx),
        );
      for (const p of options.slice(0, 6)) {
        tried.add(p.id);
        const months = [...p.surveyed].sort(
          (a, b) =>
            (t.placeMonth.get(`${p.id}-${a}`) ?? 0) -
              (t.placeMonth.get(`${p.id}-${b}`) ?? 0) || a - b,
        );
        let hand = null;
        const avoid = new Set([
          p.id,
          ...placesInSet.map((q) => q.id),
          ...takenFor(pool),
        ]);
        for (const m of months) {
          if (!(await reachable(p))) break;
          hand = await dealHand(
            pool,
            p,
            m,
            t,
            setIdx,
            inSet,
            avoid,
            new Set(hands.map((x) => x.h)),
          );
          if (hand) break;
        }
        if (!hand) continue;
        // Nor may an earlier hand's stowaway call this place home.
        if (hands.some((h) => h.h === p.id)) continue;
        hands.push(hand);
        placesInSet.push(p);
        for (const id of [...hand.l, hand.s]) inSet.add(id);
        break;
      }
    }
  }
  if (hands.length < PER_DAY) return null;
  // Yesterday's stowaways stay out of today's set.
  if (pool === "daily" && hands.some((h) => prev.some((x) => x.s === h.s)))
    return null;
  return hands.map((h, i) => ({
    ...h,
    o: shuffle(
      [...h.l, h.s],
      (setIdx * PER_DAY + i) * 7919 + (pool === "more" ? 31 : 17),
    ),
  }));
}

/** Where each daily stowaway is dealt, for CROSS_KM. */
const DAILY_STOW = new Map();
function noteDailyStows() {
  DAILY_STOW.clear();
  for (const set of plan.daily) {
    for (const h of set) {
      const at = PLACES.get(h.p)?.at;
      if (!at) continue;
      if (!DAILY_STOW.has(h.s)) DAILY_STOW.set(h.s, []);
      DAILY_STOW.get(h.s).push(at);
    }
  }
}

/**
 * Narrow nature's daily lists grow, and a place Out of place already uses can
 * become one of them (ten more lists on 2026-11-29 took six). `--repair`
 * moves a stowaway that calls such a place home to its next-best home, and
 * deals a hand played at one again in its own slot, under the same rules, so
 * the rest of the plan stays as it was. The first fourteen days, picked by
 * hand, are never touched: the build stops instead.
 */
const repaired = { rehomed: 0, redealt: 0 };

/** Usage as `tally` has it, but for dealing slot `i` in the middle of a pool. */
function tallyAround(sets, i, near) {
  const t = tally(sets);
  t.stowLast = new Map();
  sets.forEach((set, k) => {
    if (Math.abs(k - i) > near) return;
    for (const h of set) t.stowLast.set(h.s, i - 1);
  });
  t.localLast = new Map();
  sets.forEach((set, k) => {
    if (Math.abs(k - i) > LOCAL_GAP) return;
    for (const h of set) for (const id of h.l) t.localLast.set(id, i);
  });
  return t;
}

async function dealSlot(
  pool,
  sets,
  i,
  j,
  was,
  { stay = false, gap = PLACE_GAP[pool] } = {},
) {
  const set = sets[i];
  const others = set.filter((_, k) => k !== j);
  const t = tallyAround(
    sets.map((s, k) => (k === i ? others : s)),
    i,
    pool === "daily" ? STOW_GAP : 1,
  );
  const inSet = new Set(others.flatMap((h) => h.o));
  for (const k of [i - 1, i + 1])
    for (const h of sets[k] ?? []) if (pool === "daily") inSet.add(h.s);
  // A hand still waiting for its own re-deal has no place in PLACES.
  const placesInSet = others.map((h) => PLACES.get(h.p)).filter(Boolean);
  const usesOf = (pid) =>
    sets.flatMap((s, k) => (s.some((h) => h.p === pid) ? [k] : []));
  const free = (p) =>
    p.pool === pool &&
    !(pool === "more" && MORE_TAKEN.has(p.id)) &&
    usesOf(p.id).length < PLACE_USES[pool] &&
    usesOf(p.id).every((k) => Math.abs(k - i) > gap) &&
    !others.some((h) => h.h === p.id) &&
    !placesInSet.some((q) => q.id === p.id || km(q.at, p.at) < SET_SPREAD_KM);
  const cont = PLACES.get(was.p)?.continent ?? TAKEN_CONTINENT.get(was.p);
  const options = [...PLACES.values()]
    .filter(free)
    .sort(
      (a, b) =>
        (a.continent === cont ? 0 : 1) - (b.continent === cont ? 0 : 1) ||
        usesOf(a.id).length - usesOf(b.id).length ||
        hash(a.id, i) - hash(b.id, i),
    );
  // The hand's own place first, when only its animals need changing.
  if (stay && PLACES.has(was.p)) options.unshift(PLACES.get(was.p));
  if (!options.length)
    console.log(`  ${pool} ${i + 1}.${j + 1}: no place free`);
  for (const p of options) {
    const avoid = new Set([
      p.id,
      ...placesInSet.map((q) => q.id),
      ...takenFor(pool),
    ]);
    const own = (m) => (p.id === was.p && m === was.m ? 0 : 1);
    for (const m of [...p.surveyed].sort((a, b) => own(a) - own(b) || a - b)) {
      if (!(await reachable(p))) break;
      const hand = await dealHand(
        pool,
        p,
        m,
        t,
        i,
        inSet,
        avoid,
        new Set(others.map((x) => x.h)),
      );
      if (!hand) continue;
      // A daily stowaway can't be a More stowaway within CROSS_KM, either way.
      if (
        pool === "daily" &&
        plan.more
          .flat()
          .some(
            (x) =>
              x.s === hand.s &&
              PLACES.has(x.p) &&
              km(PLACES.get(x.p).at, p.at) < CROSS_KM,
          )
      )
        continue;
      return {
        ...hand,
        o: shuffle(
          [...hand.l, hand.s],
          (i * PER_DAY + j) * 7919 + (pool === "more" ? 31 : 17),
        ),
      };
    }
  }
  return null;
}

if (SWAP_BUGS) {
  traceLocally(candidates.map((t) => t.id));
  genusLocally([...PLACES.values()]);
  const left = [];
  for (const pool of ["daily", "more"]) {
    if (pool === "more") noteDailyStows();
    const sets = plan[pool];
    const count = { hands: 0, stayed: 0 };
    for (const [i, set] of sets.entries()) {
      for (const [j, h] of set.entries()) {
        const p = PLACES.get(h.p);
        const misled =
          i >= BUG_RULE_FROM[pool] &&
          p &&
          (notStowIn(h.s, p) || NOT_STOW_AT.has(`${h.p}:${h.s}`));
        if (!misled && !buggy(pool, i, h)) continue;
        const before = { ...TALLY };
        // A daily hand nothing fits may use a place from six days away.
        const hand =
          (await dealSlot(pool, sets, i, j, h, { stay: true })) ??
          (await dealSlot(pool, sets, i, j, h, { gap: PLACE_GAP_LEAST }));
        if (!hand) {
          const why = (k) => (TALLY[k] ?? 0) - (before[k] ?? 0);
          left.push(
            `${pool} ${i + 1}.${j + 1} (no stowaway ${why("handNoStow")}, too few locals ${why("handFewLocals")})`,
          );
          continue;
        }
        set[j] = hand;
        count.hands++;
        if (hand.p === h.p) count.stayed++;
        if (count.hands % 20 === 0) {
          console.log(
            `  ${pool}: ${count.hands} dealt again (${stats.fetched} fetched)`,
          );
          writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
        }
      }
    }
    console.log(
      `${pool}: ${count.hands} hands dealt again, ${count.stayed} at the same place`,
    );
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
  if (left.length) console.log(`No hand fits: ${left.join(", ")}`);
}
if (LOCAL) {
  const free = [...PLACES.values()].filter(
    (p) => p.pool === "more" && !MORE_TAKEN.has(p.id),
  );
  if (!PHOTO_LIST) await screenLocally(free);
  traceLocally([
    ...new Set([
      ...candidates.map((t) => t.id),
      ...[...plan.daily, ...plan.more].flat().flatMap((h) => h.o),
    ]),
  ]);
  genusLocally(free);
}
if (flag("repair")) {
  for (const pool of ["daily", "more"]) {
    if (pool === "more") noteDailyStows();
    const sets = plan[pool];
    for (const [i, set] of sets.entries()) {
      for (const [j, h] of set.entries()) {
        const off = (id) =>
          TAKEN.has(id) ||
          (pool === "more" &&
            (i >= MORE_CLEAR_FROM || flag("more-lists")) &&
            MORE_TAKEN.has(id));
        const redeal = off(h.p);
        if (!redeal && !off(h.h)) continue;
        if (pool === "daily" && i < 14)
          throw new Error(`daily ${i + 1}.${j + 1} was picked by hand`);
        if (!redeal) {
          const ps = new Set(set.map((x) => x.p));
          const taken = new Set(set.filter((x) => x !== h).map((x) => x.h));
          let homes = homesOf(h.s, new Set([...ps, ...takenFor(pool)]));
          if (homes.length && taken.has(homes[0].pid)) {
            const alt = homes.find(
              (x) => !taken.has(x.pid) && x.n * 2 >= homes[0].n,
            );
            if (alt) homes = [alt];
          }
          if (homes.length && PLACES.has(homes[0].pid)) {
            h.h = homes[0].pid;
            h.hm = homes[0].m;
            repaired.rehomed++;
            continue;
          }
        }
        const hand = await dealSlot(pool, sets, i, j, h);
        if (!hand) throw new Error(`${pool} ${i + 1}.${j + 1}: no hand fits`);
        set[j] = hand;
        repaired.redealt++;
        console.log(
          `  ${pool} ${i + 1}.${j + 1}: ${PLACES.get(hand.p).name}, was ${h.p}`,
        );
      }
    }
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
  console.log(
    `Repaired: ${repaired.rehomed} hands re-homed, ${repaired.redealt} dealt again`,
  );
}

/**
 * --fix deals again, in its own slot, every hand in More sets after
 * MORE_FROZEN that the newer rules refuse (a stowaway's genus near the place,
 * a card photo not traced to a research-grade record of it or not checked),
 * and the hands an audit turned away by eye (FIX_HANDS). FIX_HOMES moves a
 * stowaway's home to its best place in the listed countries. Daily sets and
 * More sets up to MORE_FROZEN are never touched.
 */
const FIX_HANDS = new Map([
  ["137.5", 1583256], // brown goshawk beside a Eurasian sparrowhawk (third audit)
  ["144.3", 56776], // silvery blue beside a northern blue (third audit)
]);
const FIX_HOMES = new Map([
  ["149.1", [31281, ["IN", "LK"]]], // the Maldives may have the lizard by introduction
]);
if (flag("fix")) {
  noteDailyStows();
  const sets = plan.more;
  let redealt = 0;
  let rehomed = 0;
  for (let i = MORE_FROZEN; i < sets.length; i++) {
    for (let j = 0; j < sets[i].length; j++) {
      const h = sets[i][j];
      const label = `${i + 1}.${j + 1}`;
      const p = PLACES.get(h.p);
      const bad =
        FIX_HANDS.get(label) === h.s ||
        !p ||
        genusNear(h.p, h.s) !== 0 ||
        (await genusNearApi(p, h.s)) ||
        h.o.some((id) => !usable(id, "more"));
      const [homeFor, ccs] = FIX_HOMES.get(label) ?? [];
      if (!bad && homeFor === h.s && !ccs.includes(PLACES.get(h.h)?.cc)) {
        const others = new Set(sets[i].map((x) => x.p));
        const home = homesOf(
          h.s,
          new Set([...others, ...takenFor("more")]),
        ).find((x) => ccs.includes(PLACES.get(x.pid)?.cc));
        if (home) {
          h.h = home.pid;
          h.hm = home.m;
          rehomed++;
          console.log(`  More ${label}: home now ${PLACES.get(home.pid).name}`);
          continue;
        }
        // No home there: deal the hand again rather than keep a doubtful one.
        console.log(`  More ${label}: no home in ${ccs.join(", ")}`);
      } else if (!bad) continue;
      const hand = await dealSlot("more", sets, i, j, h);
      if (!hand) {
        console.log(`  More ${label}: no hand fits`);
        continue;
      }
      sets[i][j] = hand;
      redealt++;
      console.log(
        `  More ${label}: ${PLACES.get(hand.p).name}, was ${p?.name ?? h.p}`,
      );
    }
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
  console.log(`Fixed: ${redealt} hands dealt again, ${rehomed} re-homed`);
}

if (!CHECK_ONLY && !PHOTO_LIST) {
  for (const [pool, target] of [
    ["daily", DAILY_DAYS],
    ["more", MORE_SETS],
  ]) {
    if (pool === "more") noteDailyStows();
    const sets = plan[pool];
    const t = tally(sets);
    while (sets.length < target) {
      const set = await dealSet(pool, sets, t);
      if (!set) {
        console.log(`  ${pool}: no more sets after ${sets.length}`);
        break;
      }
      sets.push(set);
      record(t, set, sets.length - 1);
      if (sets.length % 10 === 0) {
        console.log(
          `  ${pool}: ${sets.length} sets (${stats.fetched} fetched, ${stats.cached} cached)`,
        );
        writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
      }
    }
  }
  writeFileSync(PLAN_FILE, `${JSON.stringify(plan)}\n`);
}

/* ------------------------------------------------------- photo list */

const allIds = new Set();
for (const set of [...plan.daily, ...plan.more])
  for (const h of set) for (const id of h.o) allIds.add(id);
if (NEW_PHOTOS) await morePhotos([...allIds]);

if (PHOTO_LIST) {
  const pending = [];
  for (const id of allIds) {
    const ph = photoFor(id);
    if (ph && !ph.checked) {
      const t = TAXA.get(id);
      pending.push({
        taxon: id,
        name: speciesName(t?.common),
        photo: ph.id,
        url: ph.url,
      });
    }
  }
  const file = join(CACHE, "photos-pending.json");
  writeFileSync(file, JSON.stringify(pending, null, 1));
  console.log(`${pending.length} photos to check, listed in ${file}`);
  process.exit(0);
}

/* ------------------------------------------------------------ checks */

const problems = [];
const SPECIES_OUT = { daily: new Map(), more: new Map() };
const PLACES_OUT = { daily: new Map(), more: new Map() };

async function checkHand(pool, h, label, handPicked, setIdx = 0) {
  const p = PLACES.get(h.p);
  if (!p) return problems.push(`${label}: place ${h.p} isn't in the list`);
  for (const id of [h.p, h.h]) {
    if (TAKEN.has(id))
      problems.push(
        `${label}: ${id} is or touches Narrow nature's ${TAKEN.get(id)}`,
      );
    else if (pool === "more" && MORE_TAKEN.has(id))
      (setIdx >= MORE_CLEAR_FROM ? problems : OLD_MORE_TOUCHING).push(
        `${label}: ${id} is or touches Narrow nature's ${MORE_TAKEN.get(id)}`,
      );
  }
  if (p.pool !== pool)
    problems.push(`${label}: ${p.name} belongs to ${p.pool}`);
  if (buggy(pool, setIdx, h))
    problems.push(
      `${label}: an insect or spider is the stowaway, or more than ${BUGS_MAX} in the hand (--swap-bugs)`,
    );
  if (new Set(h.o).size !== 6 || h.l.length !== 5 || !h.o.includes(h.s))
    problems.push(`${label}: not five locals and a stowaway`);
  let counts = SURVEY.get(`${h.p}-${h.m}`) ?? new Map();
  const missing = h.l.filter((id) => !counts.has(id));
  if (missing.length) {
    const extra = await countsAt(h.p, h.m, missing);
    counts = new Map([...counts, ...extra]);
  }
  await standingsAt(h.p);
  const stand = new Map();
  for (const id of h.l) stand.set(id, await labelOf(h.p, id));
  for (const id of h.l) {
    const n = counts.get(id) ?? 0;
    if (n < LOCAL_MIN)
      problems.push(`${label}: local ${id} has ${n} records at ${p.name}`);
  }
  const brought = h.l.filter((id) => stand.get(id) === "introduced").length;
  if (brought > INTRO_MAX)
    problems.push(`${label}: ${brought} locals were brought to ${p.name}`);
  if (NOT_STOW_AT.has(`${h.p}:${h.s}`))
    problems.push(
      `${label}: stowaway ${h.s} was turned away: ${NOT_STOW_AT.get(`${h.p}:${h.s}`)}`,
    );
  if (notStowIn(h.s, p))
    problems.push(`${label}: stowaway ${h.s} is lumped with a local species`);
  // The first fourteen days were picked by hand before the genus rule.
  const genus = (id) =>
    (TAXA.get(id)?.sci ?? NN_POOL.get(id)?.sci ?? "").split(" ")[0];
  if (!handPicked && h.l.some((id) => genus(id) === genus(h.s)))
    problems.push(`${label}: a local shares the stowaway's genus`);
  const home = PLACES.get(h.h);
  if (!home) return problems.push(`${label}: home ${h.h} isn't in the list`);
  if (h.h === h.p) problems.push(`${label}: home is the place`);
  let homeCounts = SURVEY.get(`${h.h}-${h.hm}`) ?? new Map();
  if (!homeCounts.has(h.s)) homeCounts = await countsAt(h.h, h.hm, [h.s]);
  const homeN = homeCounts.get(h.s) ?? 0;
  if (homeN < 2)
    problems.push(`${label}: stowaway has ${homeN} records at ${home.name}`);
  await standingsAt(h.h);
  if (standingOf(h.h, h.s) === "introduced")
    problems.push(`${label}: stowaway was brought to ${home.name}`);
  // A dealt hand carries the counts the deal found (none at all); the first
  // fourteen days, picked by hand, are asked again.
  const ev =
    h.ev && h.ev[0] === circleOf(p.bbox, MARGIN_KM).radius
      ? { radius: h.ev[0], research: h.ev[1], wild: h.ev[2], captive: h.ev[3] }
      : await evidenceFor(h.s, p);
  if (ev.research || ev.wild)
    problems.push(
      `${label}: stowaway has ${ev.research} research grade, ${ev.wild} wild near ${p.name}`,
    );
  // The newer rules: More sets from MORE_FROZEN on are held to them, the
  // older sets are counted (OLD_RULES) and left as they are.
  const held = pool === "more" && setIdx >= MORE_FROZEN;
  const near = genusNear(h.p, h.s);
  if (held && (near > 0 || (await genusNearApi(p, h.s))))
    problems.push(
      `${label}: the stowaway's genus has research-grade records near ${p.name}`,
    );
  else if (!held && near > 0) OLD_RULES.genus[pool]++;
  for (const id of h.o) {
    const frozen = frozenOf(pool, id);
    if (frozen) {
      if (!traced(frozenPhotoId(frozen))) {
        if (held)
          problems.push(
            `${label}: photo ${frozenPhotoId(frozen)} of ${frozen[0]} isn't from a research-grade record of it`,
          );
        else OLD_RULES.photo[pool]++;
      }
      // Its card stays as it was, with its fact added the first time it's a
      // daily stowaway: until then it was only a local, which shows none.
      const late =
        pool === "daily" && id === h.s && !frozen[5] ? factFor(id) : "";
      if (late && METRIC.test(late))
        problems.push(`${label}: fact for ${frozen[0]} is in metric: ${late}`);
      if (late) SPECIES_OUT[pool].set(id, [...frozen.slice(0, 5), late]);
      else if (!SPECIES_OUT[pool].has(id)) SPECIES_OUT[pool].set(id, frozen);
      continue;
    }
    const tx = TAXA.get(id) ?? null;
    const nn = NN_POOL.get(id);
    const common = nn?.name ?? tx?.common;
    if (!common) {
      problems.push(`${label}: no name for ${id}`);
      continue;
    }
    if (!nn && !isCard(tx))
      problems.push(`${label}: ${common} can't be a card`);
    const ph = photoFor(id);
    if (!ph) problems.push(`${label}: no usable photo of ${common}`);
    else if (!ph.checked && !DRAFT)
      problems.push(`${label}: photo ${ph.id} of ${common} not checked yet`);
    // Only a daily stowaway's fact is shown; a species keeps it wherever else it's dealt.
    const fact =
      (pool === "daily" && id === h.s ? factFor(id) : "") ||
      (SPECIES_OUT[pool].get(id)?.[5] ?? "");
    if (fact && METRIC.test(fact))
      problems.push(`${label}: fact for ${common} is in metric: ${fact}`);
    SPECIES_OUT[pool].set(id, [
      speciesName(common),
      nn?.group ?? tx.iconic,
      ph
        ? ph.url.endsWith(".jpg")
          ? ph.id
          : `${ph.id}.${ph.url.split(".").pop()}`
        : "",
      ph?.by ?? "",
      ph?.licence ?? "",
      ...(fact ? [fact] : []),
    ]);
  }
  for (const q of [p, home]) {
    PLACES_OUT[pool].set(q.id, [
      q.name,
      q.bbox.w,
      q.bbox.e,
      q.bbox.s,
      q.bbox.n,
      CONTINENTS.indexOf(q.continent),
    ]);
  }
  const code = { native: 0, introduced: 1, endemic: 2 };
  const cards = h.o.map((id) =>
    id === h.s
      ? [id, homeN, 0]
      : [id, counts.get(id) ?? 0, code[stand.get(id) ?? "native"]],
  );
  return [
    h.p,
    h.m,
    h.h,
    h.hm,
    Math.round(km(p.at, home.at)),
    ev.radius,
    ev.research,
    ev.wild,
    ev.captive ?? 0,
    h.o.indexOf(h.s),
    cards,
  ];
}

function checkSets(pool, sets) {
  sets.forEach((set, i) => {
    const label = `${pool} ${i + 1}`;
    if (set.length !== PER_DAY) problems.push(`${label}: ${set.length} hands`);
    const ps = set.map((h) => h.p);
    if (new Set(ps).size !== ps.length)
      problems.push(`${label}: repeats a place`);
    const stows = set.map((h) => h.s);
    if (new Set(stows).size !== stows.length)
      problems.push(`${label}: repeats a stowaway`);
    if (pool === "daily" && i > 0) {
      const before = new Set(sets[i - 1].map((h) => h.s));
      if (stows.some((s) => before.has(s)))
        problems.push(`${label}: yesterday's stowaway again`);
    }
    for (const h of set) {
      if (ps.includes(h.h))
        problems.push(`${label}: a stowaway's home is played the same day`);
    }
    // The first fourteen days were picked by hand before this rule.
    if (pool === "more" || i >= 14) {
      const all = set.flatMap((h) => h.o);
      if (new Set(all).size !== all.length)
        problems.push(`${label}: a species shows twice`);
    }
  });
  // A place again only with five new locals.
  const seen = new Map();
  for (const set of sets) {
    for (const h of set) {
      const before = seen.get(h.p) ?? new Set();
      if (h.l.some((id) => before.has(id)))
        problems.push(
          `${pool}: ${PLACES.get(h.p)?.name} again with a local it had`,
        );
      h.l.forEach((id) => before.add(id));
      seen.set(h.p, before);
    }
  }
}

checkSets("daily", plan.daily);
checkSets("more", plan.more);
noteDailyStows();
for (const h of plan.more.flat()) {
  const at = PLACES.get(h.p)?.at;
  if (at && (DAILY_STOW.get(h.s) ?? []).some((q) => km(q, at) < CROSS_KM))
    problems.push(`More stowaway ${h.s} near where it's a daily stowaway`);
}
const dailyPlaces = new Set(plan.daily.flat().map((h) => h.p));
for (const h of plan.more.flat()) {
  if (dailyPlaces.has(h.p))
    problems.push(`More shares ${PLACES.get(h.p)?.name} with the daily sets`);
}

const out = { daily: [], more: [] };
for (const pool of ["daily", "more"]) {
  for (const [i, set] of plan[pool].entries()) {
    const hands = [];
    for (const [j, h] of set.entries())
      hands.push(
        await checkHand(
          pool,
          h,
          `${pool} ${i + 1}.${j + 1}`,
          pool === "daily" && i < 14,
          i,
        ),
      );
    out[pool].push(hands);
  }
}

// The deal took "no row in the circle's species_counts" for "no record".
// Ask again for a seeded sample, by quality grade, the way the first
// fourteen days were checked.
if (VERIFY) {
  const dealt = [...plan.daily, ...plan.more].flat().filter((h) => h.ev);
  let seed = 20261128;
  const rand = () =>
    (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const sample = new Set();
  while (sample.size < Math.min(VERIFY, dealt.length))
    sample.add(dealt[Math.floor(rand() * dealt.length)]);
  let ok = 0;
  for (const h of sample) {
    const ev = await evidenceFor(h.s, PLACES.get(h.p));
    if (ev.total)
      problems.push(
        `verify: stowaway ${h.s} has ${ev.total} records near ${PLACES.get(h.p).name}`,
      );
    else ok++;
  }
  console.log(
    `Verified ${ok} of ${sample.size} dealt hands: no record near the place`,
  );
}

console.log(
  `Older sets the newer rules would refuse, left as they are: cards whose photo isn't traced to a research-grade record of it, daily ${OLD_RULES.photo.daily} and More 1 to ${MORE_FROZEN} ${OLD_RULES.photo.more}; hands whose stowaway's genus has research-grade records in the circle (local copy), daily ${OLD_RULES.genus.daily} and More ${OLD_RULES.genus.more}`,
);
if (OLD_MORE_TOUCHING.length)
  console.log(
    `${OLD_MORE_TOUCHING.length} places or homes in More sets 1 to ${MORE_CLEAR_FROM} are or touch Narrow nature's More lists places (--repair --more-lists deals them again)`,
  );
if (problems.length) {
  console.error(
    `\n${problems.length} problems:\n  ${problems.slice(0, 80).join("\n  ")}`,
  );
  process.exit(1);
}

const write = (file, pool, extra) =>
  writeFileSync(
    file,
    `${JSON.stringify({
      built: new Date().toISOString().slice(0, 10),
      ...extra,
      perDay: PER_DAY,
      marginMiles: MARGIN_MILES,
      regions: REGIONS,
      continents: CONTINENTS,
      places: Object.fromEntries(PLACES_OUT[pool]),
      species: Object.fromEntries(SPECIES_OUT[pool]),
      sets: out[pool],
    })}\n`,
  );
write(OUT_DAILY, "daily", { epoch: EPOCH });
write(OUT_MORE, "more", {});
const n = (pool) => plan[pool].flat().length;
{
  const species = (pool) => new Set(plan[pool].flat().flatMap((h) => h.o));
  const places = (pool) => new Set(plan[pool].flat().map((h) => h.p));
  const stows = (pool) => new Set(plan[pool].flat().map((h) => h.s));
  const all = new Set([...species("daily"), ...species("more")]);
  const own = [...all].filter((id) => !NN_POOL.has(id));
  writeFileSync(
    join(CACHE, "build-stats.json"),
    JSON.stringify(
      {
        places: PLACES.size,
        placesUsed: { daily: places("daily").size, more: places("more").size },
        species: {
          daily: species("daily").size,
          more: species("more").size,
          all: all.size,
          ownPhotos: own.length,
        },
        stowaways: { daily: stows("daily").size, more: stows("more").size },
        seen: TAXA.size,
        candidates: candidates.length,
        namesRejected: TALLY_NAMES.rejected,
        tally: TALLY,
        facts: plan.daily.flat().filter((h) => factFor(h.s)).length,
      },
      null,
      1,
    ),
  );
}
console.log(
  `\nWrote ${plan.daily.length} daily sets (${n("daily")} hands) and ${plan.more.length} More sets (${n("more")} hands)`,
);
console.log(`(${stats.fetched} fetched, ${stats.cached} cached)`);
