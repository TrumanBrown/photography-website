/**
 * Website copy, rendered from the stored analysis. No photo is looked at here.
 *
 *   captionFor          one line per photo, built by code:
 *                       "<subject> <scene> <conditions>, <place>"
 *                       e.g. "Northwestern garter snake (Thamnophis ordinoides)
 *                       coiled on a mossy log, Sauk Mountain". This is the
 *                       photo's alt text and structured-data caption.
 *   shortCaptionFor     the caption a visitor reads under the photo: an
 *                       animal's name and the place, plus what it's doing
 *                       when it's doing something ("Northwestern garter
 *                       snake (Thamnophis ordinoides), Sauk Mountain")
 *   sessionDigest       everything known about a session's photos, condensed
 *   descriptionPrompt   one text-only call per session turns the digest into
 *                       the session description, in Truman's own voice
 *                       (.github/skills/truman-voice)
 *   descriptionProblems the checks a description has to pass before it's used
 *
 * The alt text stays literal and free of hashtags: the name, what it's doing
 * and where, and the place. The visible caption drops where it sits, because
 * "perched on a branch among green leaves" under every photo reads as alt
 * text. Photos of the same thing can share a caption; telling them apart by
 * pose is what a machine does, not a photographer.
 */
import { idLevel } from "./analyse.mjs";
import { ORGANISM_GROUPS } from "./groups.mjs";
import { fixPlaceWord } from "./placenames.mjs";
import {
  displayName,
  lint,
  tidy,
  ungroundedNames,
  unverifiedSpecies,
} from "./text.mjs";
import { OPINION, stockIn, unbackedClaim } from "./claims.mjs";

/** Screen readers and image search both favour alt text around this length. */
export const CAPTION_MAX = 125;
/**
 * A description is one or two short sentences. The prompt asks for this many
 * characters at most, and the check allows a little over.
 */
export const DESCRIPTION_TARGET = 240;
export const DESCRIPTION_MAX = 320;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_TAIL = new RegExp(
  `,?\\s*(?:${MONTHS.join("|")})\\s+\\d{4}\\s*$`,
  "i",
);
export const TITLE_SHAPE = new RegExp(`, (?:${MONTHS.join("|")}) \\d{4}$`);
const SLUG_NOISE =
  /^(?:\d+|jan|feb|mar|apr|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december|january|february|march|april|spring|summer|fall|autumn|winter|trip|day|days|part|pt|pics|photos|pictures|nearby)$/i;
// US state codes, dropped from the end of a folder name: "napali-coast-hi" is "Napali Coast".
const STATE_CODE =
  /^(?:al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)$/i;

/** What the build shows when nobody has titled a session: the folder name, tidied. */
export function humanize(slug) {
  return String(slug ?? "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function hasRealTitle(session) {
  const title = String(session.title ?? "").trim();
  return Boolean(title) && title !== humanize(session.slug);
}

/** "mt-baker-fall-2026" -> "Mount Baker": the place words in a folder name you chose, with swapped-letter typos in a state or country fixed ("oreogn" -> "Oregon"). */
export function slugPlace(slug) {
  const words = String(slug ?? "")
    .split(/[-_\s]+/)
    .filter((w) => w && !SLUG_NOISE.test(w))
    .map((w) =>
      /^mt$/i.test(w)
        ? "mount"
        : /^mtn$/i.test(w)
          ? "mountain"
          : (fixPlaceWord(w) ?? w),
    );
  // "fort-worden-and-nearby-wa": no state code or dangling "and" at the end.
  while (
    words.length > 1 &&
    (STATE_CODE.test(words.at(-1)) || /^(?:and|&)$/i.test(words.at(-1)))
  )
    words.pop();
  return words
    .map((w, i) =>
      i > 0 && /^and$/i.test(w)
        ? "and"
        : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");
}

/** The place and landmark names a caption may use: only ones you've written somewhere. */
export function allowedNames(session) {
  const title = hasRealTitle(session)
    ? String(session.title).replace(MONTH_TAIL, "")
    : "";
  const parts = [
    ...title.split(","),
    ...String(session.location ?? "").split(","),
    slugPlace(session.slug),
  ]
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set();
  return parts.filter((p) => {
    const k = p.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// What a session title says you did there rather than where: "Tortuguero
// night walk", "Eastern Washington macro".
const ACTIVITY_TAIL =
  /\s+(?:night walks?|walks?|macro|camping|hikes?|hiking|birding|wildlife|adventures?|weekend|trip|and nearby|and around)$/i;
// A habitat rather than a named place reads lowercase mid-sentence: "…, shrub-steppe, Eastern Washington".
export const HABITAT =
  /^(?:shrub-steppe|sagebrush steppe|steppe|desert|rainforest|cloud forest|tide ?pools?|wetlands?|grasslands?|old-growth forest)$/i;

/** The most specific place for a caption: "Yellow Aster Butte", "Tortuguero canals". */
export function placeLabel(session) {
  const first = (s) =>
    String(s ?? "")
      .split(",")[0]
      .trim();
  const fromTitle = hasRealTitle(session)
    ? first(String(session.title).replace(MONTH_TAIL, ""))
        .replace(ACTIVITY_TAIL, "")
        .trim()
    : "";
  if (HABITAT.test(fromTitle)) return fromTitle.toLowerCase();
  return fromTitle || first(session.location);
}

// "Western Washington" is Washington, and "Portland area" is Portland, for
// telling whether a session's spot is finer than its location.
const PLACE_REACH =
  /^(?:north|south|east|west|northern|southern|eastern|western|central|near)\s+|\s+(?:area|region)$/g;

/**
 * The session as a photo of an observation iNaturalist obscured may name it:
 * its location only (the broad place the globe pin uses), never the title's
 * spot or the folder name. "Tapir Valley, Costa Rica" with location "Bijagua,
 * Costa Rica" becomes "Bijagua, Costa Rica". Null when the session names
 * nothing finer than its location ("Nagqu, Tibet" in Nagqu), so it's used as
 * it is. Truman's rule, 2026-10-10.
 */
export function broadSession(session) {
  const parts = (text) =>
    String(text ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  const title = hasRealTitle(session)
    ? parts(String(session.title).replace(MONTH_TAIL, ""))
    : [];
  const location = parts(session.location).length
    ? parts(session.location)
    : title.slice(1);
  const spot = placeLabel(session);
  const reach = (p) => norm(p).replace(PLACE_REACH, "").trim();
  if (
    !spot ||
    HABITAT.test(spot) ||
    location.some((p) => reach(p) === reach(spot))
  )
    return null;
  const broad = location.join(", ");
  return { ...session, title: broad, location: broad, slug: "" };
}

const NUMBER_WORDS = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const IRREGULAR = {
  mouse: "mice",
  goose: "geese",
  louse: "lice",
  ox: "oxen",
  person: "people",
  child: "children",
  tooth: "teeth",
  foot: "feet",
};
const UNCHANGED =
  /(?:fish|sheep|deer|moose|bison|elk|salmon|trout|squid|shrimp|cod|swine|species|series|aircraft)$/i;

/** Plural of a name's last word: "garter snake" -> "garter snakes", "Canada goose" -> "Canada geese". */
export function plural(name) {
  const words = String(name).split(" ");
  const last = words.pop() ?? "";
  const lower = last.toLowerCase();
  let out;
  if (IRREGULAR[lower]) out = IRREGULAR[lower];
  else if (UNCHANGED.test(last)) out = last;
  else if (/[^aeiou]y$/i.test(last)) out = `${last.slice(0, -1)}ies`;
  else if (/(?:s|x|z|ch|sh)$/i.test(last)) out = `${last}es`;
  else out = `${last}s`;
  return [...words, out].join(" ");
}

const capitalise = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * "Northwestern garter snake (Thamnophis ordinoides)", "Two harbor seals (Phoca
 * vitulina)". A species with no English name is led by a plain word for what it
 * is, so people searching for it can find it: "Jumping spider (Corythalia opima)".
 */
export function speciesSubject(taxon, count = 1, plain = "") {
  const common = displayName(taxon.common);
  const name = common || plain;
  if (!name) return taxon.name;
  if (count >= 2) {
    const one = common
      ? displayName(taxon.common, { midSentence: true })
      : plain.charAt(0).toLowerCase() + plain.slice(1);
    const many = plural(one);
    const lead = count <= 10 ? `${NUMBER_WORDS[count]} ${many}` : many;
    return `${capitalise(lead)} (${taxon.name})`;
  }
  // iNaturalist has a few common names in lowercase ("rounded earthstar").
  return `${capitalise(name)} (${taxon.name})`;
}

/** Ranks worth a scientific name in brackets; "Bird (Aves)" says nothing useful. */
const BRACKETED_RANKS = new Set([
  "genus",
  "subgenus",
  "section",
  "subtribe",
  "tribe",
  "subfamily",
  "family",
  "superfamily",
  "infraorder",
  "suborder",
  "order",
]);

const FALLBACK = {
  frog: "Frog",
  toad: "Toad",
  salamander: "Salamander",
  snake: "Snake",
  lizard: "Lizard",
  turtle: "Turtle",
  bird: "Bird",
  mammal: "Animal",
  insect: "Insect",
  butterfly: "Butterfly",
  moth: "Moth",
  dragonfly: "Dragonfly",
  beetle: "Beetle",
  spider: "Spider",
  scorpion: "Scorpion",
  crab: "Crab",
  fish: "Fish",
  "marine-invertebrate": "Sea creature",
  fungus: "Fungus",
  plant: "Plant",
  flower: "Flower",
  mountain: "Mountain view",
  glacier: "Glacier",
  lake: "Lake",
  river: "River",
  waterfall: "Waterfall",
  coast: "Coastline",
  forest: "Forest",
  desert: "Desert",
  sky: "Sky",
  city: "Street scene",
  temple: "Temple",
  village: "Village",
  people: "People",
};

/** "Under direct light" is just how a flash looks; it says nothing about the scene. */
export function telling(conditions) {
  return !/\b(?:direct|bright|harsh|strong|hard|artificial)\s+(?:direct\s+)?light\b|^(?:under|in) (?:bright )?light$/i.test(
    String(conditions ?? ""),
  );
}

/** Every name the photo has a right to use: your session text plus the matched taxon. */
export function groundingText(session, taxon) {
  return [
    ...allowedNames(session),
    taxon?.name,
    taxon?.common,
    ...Object.values(taxon?.lineage ?? {}).flatMap((l) => [l.name, l.common]),
  ]
    .filter(Boolean)
    .join(" ");
}

const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** True when a fragment names nothing it isn't entitled to and passes the copy rules. */
function clean(fragment, { allowed, lexicon, taxonText, first = false }) {
  if (!fragment) return false;
  const probe = first ? fragment : `x ${fragment}`;
  return (
    !ungroundedNames(probe, allowed).length &&
    !unverifiedSpecies(fragment, lexicon, taxonText).length &&
    !lint(fragment).length
  );
}

const PLACE_GENERIC = new Set([
  "north",
  "south",
  "east",
  "west",
  "face",
  "canals",
  "night",
  "walk",
  "national",
  "park",
  "province",
  "valley",
  "mount",
  "mountain",
  "lake",
  "river",
  "forest",
]);

/**
 * The parts of a place a caption line hasn't already named: "Mount Everest
 * above the clouds" + "Everest north face, Tibet, China" -> "Tibet, China".
 * A part counts as named when the line has every telling word of it, or the
 * species name has the whole of it ("Tapir Valley tree frog"); a name that
 * only shares a word ("Baird's tapir", "Tibetan gazelle") doesn't count.
 */
export function placeAfter(phrase, place, subject = "") {
  const words = (s) =>
    norm(s)
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const said = new Set(words(phrase));
  return String(place ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .filter((p) => {
      if (
        subject &&
        ` ${words(subject).join(" ")} `.includes(` ${words(p).join(" ")} `)
      )
        return false;
      const telling = words(p).filter(
        (w) => w.length > 3 && !PLACE_GENERIC.has(w),
      );
      return telling.length
        ? !telling.every((w) => said.has(w))
        : !norm(phrase).includes(norm(p));
    })
    .join(", ");
}

/**
 * The website caption for one photo.
 *
 * @param analysis the stored analysis (analyse.mjs)
 * @param taxon    the matched iNaturalist taxon, or null
 * @param session  { slug, title, location }
 * @param lexicon  compiled species names (text.mjs compileLexicon), so a
 *                 caption can't name a species nobody identified
 * @param place    the place to end on; Instagram passes a fuller one
 * @param max      longest the line may be
 * @param line     the written first line (lines.mjs), used when it passes
 *                 the same checks; otherwise the line is built from the notes.
 *                 An empty action means the name and place say enough:
 *                 "Snowcap (Microchera albocoronata), Bijagua"
 * @param strict   return "" instead of building from the notes when `line`
 *                 fails (Instagram then falls back to the plain line)
 */
export function captionFor({
  analysis,
  taxon = null,
  session,
  lexicon = [],
  place = placeLabel(session),
  max = CAPTION_MAX,
  line = null,
  strict = false,
}) {
  const a = analysis ?? {};
  const { level, ctx, subject } = subjectParts({
    analysis: a,
    taxon,
    session,
    lexicon,
  });
  let phrase = "";
  let after = "";
  // A pose in a stored line comes out rather than costing the line.
  const lineAction =
    typeof line?.action === "string" ? withoutPose(line.action) : null;
  const lineText = line?.text ? withoutPose(line.text) : "";
  if (level && lineAction === "") {
    phrase = subject;
    after = placeAfter("", place, subject);
  } else if (
    level &&
    lineAction &&
    clean(lineAction, ctx) &&
    !backdropIn(lineAction)
  ) {
    // "Two otters resting with its forepaws" -> "with their forepaws".
    const action =
      (a.count ?? 1) > 1 ? lineAction.replace(/\bits\b/g, "their") : lineAction;
    phrase = `${subject} ${action}`;
    after = placeAfter(action, place, subject);
  } else if (
    !level &&
    lineText &&
    clean(lineText, { ...ctx, first: true }) &&
    !backdropIn(lineText)
  ) {
    phrase = lineText;
    after = placeAfter(lineText, place);
  }
  if (phrase) {
    // "Near Seattle" is a session title's opening; after a comma it's "near".
    after = after.replace(/^Near\b/, "near");
    const full = tidy(after ? `${phrase}, ${after}` : phrase);
    if (full.length <= max) return full;
    if (tidy(phrase).length <= max) return tidy(phrase);
  }
  if (strict) return "";

  // Built from the notes: their pose and background left out.
  const posed = clean(a.scene, ctx) ? withoutPose(a.scene) : "";
  const scene = posed && !backdropIn(posed) ? posed : "";
  const conditions =
    clean(a.conditions, ctx) && telling(a.conditions) ? a.conditions : "";
  const said = norm(`${subject} ${scene}`);
  const where =
    place && !said.includes(norm(place))
      ? place.replace(/^Near\b/, "near")
      : "";

  const build = (parts) =>
    tidy(
      [[subject, ...parts.slice(0, -1)].filter(Boolean).join(" "), parts.at(-1)]
        .filter(Boolean)
        .join(", "),
    );
  const tries = [
    [scene, conditions, where],
    [scene, "", where],
    [scene, "", ""],
    ["", "", where],
    ["", "", ""],
  ];
  for (const parts of tries) {
    const text = build(parts);
    if (text.length <= max) return text;
  }
  return build(["", "", ""])
    .slice(0, max)
    .replace(/\s+\S*$/, "");
}

/** What a caption leads with, and the names it may use. */
function subjectParts({ analysis: a, taxon, session, lexicon }) {
  const level = a.idCheck === "conflict" ? null : idLevel(taxon);
  const usedTaxon = level ? taxon : null;
  const allowed = groundingText(session, usedTaxon);
  const taxonText = usedTaxon ? groundingText({}, usedTaxon) : "";
  const ctx = { allowed, lexicon, taxonText };

  let subject;
  if (level === "species") {
    // The model's plain word for it ("Jumping spider") stands in for a missing
    // English name, unless it just repeats the scientific one.
    const plain =
      clean(a.subject, { ...ctx, first: true }) &&
      !norm(a.subject).includes(norm(taxon.name))
        ? a.subject
        : (FALLBACK[a.group] ?? "");
    subject = speciesSubject(taxon, a.count, plain);
  } else {
    subject = clean(a.subject, { ...ctx, first: true })
      ? a.subject
      : (FALLBACK[a.group] ?? "Photograph");
    if (
      level === "group" &&
      BRACKETED_RANKS.has(taxon.rank) &&
      !subject.includes(taxon.name)
    ) {
      subject = `${subject} (${taxon.name})`;
    }
  }
  return { level, ctx, subject };
}

/**
 * The caption a visitor reads under a photo. An animal gets its name and the
 * place, plus what it's doing when it's doing something ("holding a bee",
 * "in flight", "as embryos"); where it sits ("perched on a bare branch", "on
 * a fern frond") stays in the alt text, which is `captionFor`. An animal with
 * no identification keeps the words that describe it ("A beetle with yellow
 * spots") and loses the rest. Landscapes, plants and places keep the whole
 * line, since there the scene is the subject.
 */
export function shortCaptionFor(opts) {
  const full = captionFor(opts);
  const a = opts.analysis ?? {};
  const { session, max = CAPTION_MAX, place = placeLabel(session) } = opts;
  const { level, ctx, subject } = subjectParts({
    analysis: a,
    taxon: opts.taxon ?? null,
    session,
    lexicon: opts.lexicon ?? [],
  });
  const finish = (phrase, said) => {
    const after = placeAfter(said, place, level ? subject : "").replace(
      /^Near\b/,
      "near",
    );
    const text = tidy(after ? `${phrase}, ${after}` : phrase);
    return text.length <= max ? text : tidy(phrase);
  };

  if (level) {
    const written =
      typeof opts.line?.action === "string"
        ? withoutPose(opts.line.action)
        : "";
    const noted = withoutPose(a.scene ?? "");
    const action = [written, noted].find(
      (x) => x && clean(x, ctx) && !backdropIn(x),
    );
    let doing = doingOf(action ?? "");
    // "Two otters with its fish" -> "with their fish".
    if (doing && (a.count ?? 1) > 1) doing = doing.replace(/\bits\b/g, "their");
    return finish(doing ? `${subject} ${doing}` : subject, doing);
  }
  if (!ANIMALS.has(a.group)) return full;
  const line = opts.line?.text ? withoutPose(opts.line.text) : "";
  const described =
    line && clean(line, { ...ctx, first: true }) && !backdropIn(line)
      ? line
      : subject;
  const brief = beforeScene(described);
  return brief ? finish(brief, brief) : full;
}

/** Groups that are animals, whose captions lead with the animal. */
const ANIMALS = new Set(
  [...ORGANISM_GROUPS].filter(
    (g) => !["plant", "flower", "fungus"].includes(g),
  ),
);

/** An action that's something the animal is doing, rather than where it is. */
const DOING =
  /^(?:in flight\b|(?:holding|carrying|eating|feeding|preying|swallowing|catching|hunting|stalking|grazing|browsing|foraging|drinking|preening|bathing|calling|singing|displaying|courting|mating|fighting|chasing|flying|swimming|diving|running|walking|climbing|jumping|leaping|emerging|molting|moulting|shedding|hatching|nursing|peering|digging|building|spinning|guarding|probing|pecking|wading|soaring|hovering|spawning|sipping|munching|chewing)\b|with (?:a|an|some|two|three|four|five|several) |as (?:a |an )?(?:embryos?|eggs?|larvae?|tadpoles?|nymphs?|juveniles?|chicks?|caterpillars?)\b|(?:larvae?|nymphs?|juveniles?|tadpoles?|eggs?|chicks?|caterpillars?|egg mass)\b)/i;

/** Where the scene starts in a phrase: "holding a bee| on a lichen-covered twig". */
const SCENE_START =
  /\s(?:on|onto|in|into|among|amid|amongst|beside|above|below|beneath|under|underneath|over|against|near|by|at|across|along|around|between|behind|through|inside|within|atop|while)\s/i;
const AT_REST =
  /\s(?:resting|rested|perched|sitting|standing|clinging|lying|hanging|gripping|crouched|crouching|coiled|curled|draped|suspended|clustered|floating|reflected|held|cupped|partly|half|basking|nestled|tucked)\b/i;

/**
 * What an animal is doing, without where: "holding a bee on a twig" ->
 * "holding a bee", "feeding on a purple flower" stays (what it eats), "perched
 * on a bare branch" -> "". Empty when the action is only where it is.
 */
export function doingOf(action) {
  const text = String(action ?? "").trim();
  if (!DOING.test(text)) return "";
  if (/^in flight\b/i.test(text)) return "in flight";
  // "feeding on" names the food, so the scene starts after it.
  const lead = /^(?:feeding|preying|munching|chewing)\s+on\s/i.exec(text);
  const from = lead ? lead[0].length - 1 : text.search(/\s/);
  if (from < 0) return text;
  const tail = text.slice(from);
  const cut = tail.search(new RegExp(`${SCENE_START.source}|\\swith\\s`, "i"));
  return (cut < 0 ? text : text.slice(0, from + cut)).trim();
}

/**
 * An unidentified animal's words for itself, without where it is: "A hairy
 * spider on leaf litter" -> "A hairy spider", "A beetle with yellow spots
 * resting on a finger" -> "A beetle with yellow spots".
 */
export function beforeScene(phrase) {
  const text = String(phrase ?? "").trim();
  const first = text.search(/\s/);
  if (first < 0) return text;
  const tail = text.slice(first);
  const cuts = [SCENE_START, AT_REST]
    .map((re) => tail.search(re))
    .filter((i) => i >= 0);
  return (cuts.length ? text.slice(0, first + Math.min(...cuts)) : text)
    .replace(/[,\s]+$/, "")
    .trim();
}

/**
 * Describing the photo rather than the moment: the background, the framing
 * or the light. "against a dark background", "blurred leaves", "a bright
 * foreground ridge", "facing left", "a shadow falling to the left", "under
 * direct flash".
 */
const BACKDROP_WORDS =
  /\b(?:backgrounds?|backdrops?|blurred|blurry|foreground|bokeh|out of focus)\b|\bagainst the dark\b|\b(?:behind|beyond) (?:it|them)\b|\b(?:faces|facing|turned|turning|pointing|extending|looking|leaning|angled|falling|stretched|stretching|curved|curving|curled|curling|coiled|bent|bending|tilted|tilting)\s+(?:to(?:ward)?s?\s+the\s+)?(?:left|right)\b|\bto the (?:left|right)\b|\b(?:under|in|with)\s+(?:the\s+|a\s+)?(?:direct\s+|bright\s+)?flash\b/i;

// Pose and orientation: what a camera notices and a person doesn't say.
// "with its bill raised", "head turned", "facing the camera", "perched upright".
const BODY =
  "heads?|bills?|beaks?|necks?|tails?|wings?|legs?|feet|foot|ears?|bod(?:y|ies)|crests?";
const POSED =
  "raised|lowered|turned|tilted|upright|curved|curled|bent|angled|lifted|cocked";
const POSE_WORDS = new RegExp(
  `\\b(?:its|their|his|her|one)\\s+(?:[\\w-]+\\s+)?(?:${BODY})\\s+(?:${POSED})\\b|\\b(?:its|their)\\s+(?:[\\w-]+\\s+){0,2}(?:tails?|bod(?:y|ies))\\s+(?:curls?|curling|curves?|curving|hangs?|hanging|bends?|bending)\\b|\\bhead turned\\b|\\b(?:faces|facing|turned|looking|pointing)\\s+(?:(?:to(?:ward)?s?\\s+)?(?:the\\s+)?(?:camera|viewer|lens|forward|away)|opposite directions|outward|sideways)\\b|\\bperched upright\\b|\\bin profile\\b`,
  "i",
);

/** The first phrase in `text` that describes the photo rather than the moment, or null. */
export function backdropIn(text) {
  const t = String(text ?? "");
  return BACKDROP_WORDS.exec(t)?.[0] ?? POSE_WORDS.exec(t)?.[0] ?? null;
}

/**
 * A phrase with its pose taken out: "perched on a stem facing right" ->
 * "perched on a stem", "standing with its head turned" -> "standing".
 */
export function withoutPose(phrase) {
  return String(phrase ?? "")
    .replace(
      new RegExp(
        `(?:^|,?\\s+)with\\s+(?:its|their|his|her|one)\\s+(?:[\\w-]+\\s+)?(?:${BODY})\\s+(?:${POSED})\\b(?:\\s+(?:to(?:ward)?s?\\s+)?(?:the\\s+)?(?:left|right|up|down|back|forward|sideways|away))?`,
        "gi",
      ),
      "",
    )
    .replace(
      /(?:^|,?\s+)(?:faces|facing|turned|turning|looking|pointing)\s+(?:(?:to(?:ward)?s?\s+)?(?:the\s+)?(?:left|right|camera|viewer|lens|forward|away)|opposite directions|outward|sideways)\b/gi,
      "",
    )
    .replace(/\s+to(?:ward)?s?\s+the\s+(?:left|right)\b/gi, "")
    .replace(/\bperched upright\b/gi, "perched")
    .replace(/,?\s+in profile\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * A photo's stored description with the background and the framing left
 * out, for the session description to draw on: "...on its neck, against
 * blurred green leaves." becomes "...on its neck."
 */
export function withoutBackdrop(text) {
  return String(text ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((s) =>
      withoutPose(s)
        .replace(/,?\s+(?:set\s+)?against\s+[^,.;]+/gi, "")
        .replace(/,?\s+with\s+[^,.;]*\b(?:behind|beyond)\s+(?:it|them)\b/gi, "")
        .replace(
          /\s+(?:faces|facing|turned|turning|pointing|extending|looking|leaning|angled|falling)\s+(?:to(?:ward)?s?\s+the\s+)?(?:left|right)\b/gi,
          "",
        )
        .replace(/\s+to(?:ward)?s?\s+the\s+(?:left|right)\b/gi, "")
        .trim(),
    )
    .filter((s) => s && !backdropIn(s))
    .map((s) => (/[.!?]$/.test(s) ? s : `${s}.`))
    .join(" ");
}

/**
 * Everything the session description may draw on, condensed from its photos.
 * `shots` are catalog shots with analysis; `taxa` is the taxon cache.
 */
export function sessionDigest({ session, shots, taxa = {}, captions = [] }) {
  const species = new Map();
  const groups = new Map();
  const unnamed = new Map();
  const conditions = new Map();
  const settings = new Map();
  const bump = (map, key, extra) => {
    if (!key) return;
    const cur = map.get(key) ?? { count: 0, ...extra };
    cur.count++;
    map.set(key, cur);
  };
  const analysed = shots.filter((s) => s.analysis);
  for (const s of analysed) {
    const a = s.analysis;
    const taxon = s.inat ? taxa[s.inat.taxon] : null;
    const level = a.idCheck === "conflict" ? null : idLevel(taxon);
    if (level === "species") {
      bump(species, displayName(taxon.common) || taxon.name, {
        scientific: taxon.name,
        kind: taxon.lineage?.class?.common ?? taxon.iconic ?? "",
      });
    } else if (level === "group") {
      // From the taxon, never the model's subject, which could be too specific.
      bump(
        groups,
        `${displayName(taxon.common) || taxon.name} (${taxon.name})`,
      );
    } else if (a.group !== "other" && a.subject) {
      bump(unnamed, a.subject.toLowerCase());
    }
    if (telling(a.conditions)) bump(conditions, a.conditions);
    bump(settings, a.setting);
  }
  const top = (map, n) =>
    [...map.entries()]
      .sort((x, y) => y[1].count - x[1].count || x[0].localeCompare(y[0]))
      .slice(0, n);
  const highlights = [...analysed]
    .sort((x, y) => y.analysis.appeal - x.analysis.appeal)
    .slice(0, 14)
    .map((s) => withoutBackdrop(s.analysis.description))
    .filter(Boolean);
  const place = placeLabel(session);
  const tail = place ? `, ${place}` : null;
  const lines = [
    ...new Set(
      captions.map((c) =>
        tail && c.endsWith(tail) ? c.slice(0, -tail.length) : c,
      ),
    ),
  ];
  return {
    title: session.title,
    location: session.location,
    date: session.date,
    photos: shots.length,
    captions: lines.slice(0, 80),
    species: top(species, 25).map(([name, v]) => ({ name, ...v })),
    groups: top(groups, 12).map(([name, v]) => ({ name, count: v.count })),
    unnamed: top(unnamed, 15).map(([name, v]) => ({ name, count: v.count })),
    conditions: top(conditions, 6).map(([name, v]) => ({
      name,
      count: v.count,
    })),
    settings: top(settings, 8).map(([name, v]) => ({ name, count: v.count })),
    highlights,
  };
}

const monthYear = (date) => {
  const m = /^(\d{4})-(\d{2})/.exec(date ?? "");
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
};

/**
 * Shapes a description can take. Each session gets one, picked from its slug,
 * so sixty descriptions don't all walk the same steps.
 */
export const SHAPES = [
  "Two sentences: the place and the main subjects, then one thing he'd point out about them, said his way.",
  "One sentence: the place and the main subject, then his short reaction after a comma.",
  "Two sentences: the place and what it was like (the landmark, the season, the fog), then his take on the animal or sight that stood out.",
  'A short fragment naming the place and the main subject ("Mount Baker and the tarns at Yellow Aster Butte."), then one short sentence in his words.',
];

export function shapeFor(slug) {
  return SHAPES[slugHash(slug) % SHAPES.length];
}

function slugHash(text) {
  let h = 0;
  for (const ch of String(text ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * The kind of thing he says after the search part, picked per session like
 * the shape. Left to itself every draft reached for "such a", "I love", "so
 * cool" or "it's crazy how" about an animal's colours (v9, 2026-12-17), while
 * two of the ten targets he picked have none of those ("The old stone clock
 * towers look even better at night"). `plain` holds the formula words back.
 */
export const TAKES = [
  {
    id: "such",
    ask: 'His reaction to one specific thing, with "such a" or "so": "the tapir is such a unique looking animal, almost like a pig with a little trunk".',
    example:
      "Glass frogs along a stream in Guayacán. They're such strange frogs, you can see right through their bellies.",
  },
  {
    id: "love",
    ask: '"I love" and the specific thing he loves about the place or an animal: "I love the colored bands in the mountains, they almost look painted on".',
    example:
      "Granite spires and tarns at Gunn Peak in the Central Cascades. I love how blue the tarns get up there.",
  },
  {
    id: "plain",
    ask: 'Something he noticed, said plainly the way he would, with no "such", "so cool", "I love", "I like" or "crazy": "even with the clouds that low, the peaks still showed up in the tarns", "the old stone clock towers look even better at night". Say what about it, not that it "stood out".',
    example:
      "Stone bridges and canals in Bruges, Belgium. The old town looks even better at night with the lights on the water.",
  },
  {
    id: "doing",
    ask: 'Something an animal there was doing or does, in plain words, with at most a short "so cool" after it: "the clingfish holds onto the rocks with its belly, so cool".',
    example:
      "Black oystercatchers and harbor seals on the rocks at Cape Flattery. The oystercatchers pry limpets right off the rocks with their bills.",
  },
];

export function takeFor(slug) {
  return TAKES[slugHash(`take:${slug}`) % TAKES.length];
}

// The formula the `plain` take keeps out.
const FORMULA =
  /\b(?:such an?|so cool|i (?:really )?(?:love|like)|crazy|cool how)\b/i;

// His take, not a report of the scenery: an opinion word, or a plain
// judgement ("look even better", "still showed up").
const TAKE_WORDS = new RegExp(
  `${OPINION.source}|\\b(?:even|still|better|best|looks?|looked|right|straight|how)\\b`,
  "i",
);

// A species that couldn't be named, described instead of left out: "a duck
// and dark birds", "shaggy horned animals" (v9, 2026-12-17).
const VAGUE =
  /\b(?:dark|shaggy|horned|small|large|big|brown|black|white|gr[ae]y|colou?rful|various|other)\s+(?:horned\s+)?(?:birds|animals|creatures|critters|mammals|wildlife)\b/i;

const words = (text) =>
  norm(text)
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/** A run of `n` words the draft shares with any of `others`, or null. */
export function sharedPhrase(text, others = [], n = 6) {
  const grams = new Set();
  for (const other of others) {
    const w = words(other);
    for (let i = 0; i + n <= w.length; i++)
      grams.add(w.slice(i, i + n).join(" "));
  }
  const w = words(text);
  for (let i = 0; i + n <= w.length; i++) {
    const gram = w.slice(i, i + n).join(" ");
    if (grams.has(gram)) return gram;
  }
  return null;
}

/**
 * One text-only call per session, from every photo's caption plus the
 * identifications and Truman's own notes about the trip, written in his
 * voice. `needTitle` / `needLocation` ask for those too, for a session nobody
 * has titled yet.
 */
export function descriptionPrompt({
  session,
  digest,
  voiceRules = "",
  voiceGuide = "",
  notes = "",
  avoidOpeners = [],
  others = [],
  needTitle = false,
  needLocation = false,
  feedback = null,
}) {
  const overused = HABITS_ACROSS.filter(
    ([habit, share, , mine]) =>
      mine !== takeFor(session.slug).id &&
      others.length >= 3 &&
      others.filter((o) => habit.test(o)).length >= others.length * share,
  ).map(([, , said]) => `"${said}"`);
  const list = (items, fmt) =>
    items.length ? items.map(fmt).join("; ") : "(none)";
  const heading = [hasRealTitle(session) ? session.title : "", session.location]
    .filter(Boolean)
    .join(" · ");
  const facts = [
    `Identified on iNaturalist (the only species he may name): ${list(digest.species, (s) => `${s.name}${s.count > 1 ? ` x${s.count}` : ""}`)}`,
    `Identified only to a group: ${list(digest.groups, (g) => `${g.name}${g.count > 1 ? ` x${g.count}` : ""}`)}`,
    `Settings: ${list(digest.settings, (x) => x.name)}`,
    `Light and weather that stood out: ${list(digest.conditions, (c) => c.name)}`,
  ];
  const shape = [
    `"description": "1 or 2 short sentences, under ${DESCRIPTION_TARGET} characters"`,
    needTitle
      ? `"title": "Place, Region, Month Year, e.g. \\"Sauk Mountain, Washington, June 2026\\". Take the place from the folder name (${session.slug}) and the month from ${monthYear(session.date) || "the photos"}."`
      : "",
    needLocation
      ? `"location": "the broader region, e.g. \\"North Cascades, Washington\\" or \\"Limón Province, Costa Rica\\""`
      : "",
  ].filter(Boolean);

  return `Write the short paragraph at the top of one trip's page on Truman's photography site. It's also the page's search snippet, and Google reads it to decide which searches the page and its photos show up for, so it has to say clearly what and where: the place, the landmarks and the main animals by name. Then it says one thing the way Truman would tell a friend about the trip. Not like a brochure, alt text or an AI summary.${heading ? ` The page shows "${heading}" right above it.` : ""}

What he photographed (${digest.photos} photos), as captioned:
${digest.captions.map((c) => `- ${c}`).join("\n")}

A few of the best ones in more detail:
${digest.highlights
  .slice(0, 6)
  .map((h) => `- ${h}`)
  .join("\n")}

${facts.join("\n")}
${notes ? `His own notes about this trip, the only source for what he was doing, who with, or how it went: "${notes}"` : "He hasn't left notes about this trip, so say nothing about what he was doing beyond what the trip name and the captions show."}

How to write it:
- Keep it short: one or two sentences, under ${DESCRIPTION_TARGET} characters. The caption under each photo already names what's in it, so this only says what the trip was.
- The first sentence is what search results show: name the place and the main subjects in it ("Mount Baker and the tarns at Yellow Aster Butte", "Hummingbirds and red-eyed tree frogs in Bijagua").
- ${shapeFor(session.slug)} Don't walk through the photos one by one.
- Start with the place or the animals, the way a search result reads, not with what he did ("Saw", "Spotted", "Found", "Visited", "I photographed", "Got to see", "I love"). Swapping one of those for another on every page reads as generated.${notes ? " His notes can open it when they say what he did." : ""}
- Name two or three animals at most: the ones there were the most of, or the one that stood out. Never a list of everything, and no "There were also..." or "along with..." tacked on the end.
- Never say where an animal sat or what it was on or in ("perched on branches", "clung to leaves", "rested in hands", "in clear containers"). That's the picture, not the trip.${notes ? "\n- His notes are the description: keep almost his exact words, and add the place if they don't name it." : ""}
${notes ? "- Add nothing to his notes: no remark of your own after them." : `- Then one thing he'd point out about the place or an animal, from the captions. On this page: ${takeFor(session.slug).ask} Not an animal's colors or markings every time: the place, what an animal was doing, or how the trip went count too.`} Never a quip, wordplay or a punchline, never "beautiful", and no "lol" on the website.
- No sentence that only reports the scenery or the weather ("Low clouds hid the upper slopes", "The castle rises above rocky slopes covered in shrubs"). That's alt text. If the weather matters, say it as part of the trip ("mostly in fog").
- An animal that isn't identified is left out, or named with a plain word for what it is ("a duck", "a heron"). Never a vague stand-in like "dark birds" or "shaggy horned animals".
- The month is in the title right above it, so leave it out unless the season is the point ("snow still on the peaks in August").
- Plain words people search with ("tarn" for a small mountain lake, "fall colors", "wildflowers", "tide pools"). First person is fine.
- Never mention a person in the photos ("a hiker", "people on the trail", "a street performer"). It might be him.
- Don't talk about photos as photos: no "these photos", "this session", "frames", "shots", "images", "the rest". Never describe a picture: not the background, the blur, the framing, which way something faces, poses ("with its bill raised"), the flash or the light.
- Common names only, no scientific names in brackets (the caption under each photo has those). Mid-sentence they're lowercase except proper nouns: "a turquoise-browed motmot", "an Ecuadorian hermit crab". Name species only from the identified list. Anything else gets plain words ("a heron", "a small toad").
- One paragraph. No place line at the end like an Instagram post.
- Only what the captions, the facts and his notes support. Don't invent events, companions, waiting, weather, how long he was there, numbers, or anything off camera. No "today" or "last week".
- No emoji, hashtags, exclamation marks, long dashes, questions (a hedging "(?)" is fine), marketing words, or a last line that sums up.${overused.length ? `\n- Already said on enough other trips' pages, so not here: ${overused.join(", ")}.` : ""}
- Don't open with: ${avoidOpeners.length ? avoidOpeners.map((o) => `"${o}"`).join(", ") : "(nothing yet)"}.
${
  others.length
    ? `\nOther trips' pages, newest last. Don't start like them or reuse their phrasing:\n${others
        .slice(-10)
        .map((o) => `- ${o}`)
        .join("\n")}\n`
    : ""
}

An example of this page's kind, from a made-up trip (don't copy its wording):
- "${takeFor(session.slug).example}"

${voiceGuide ? `How Truman writes (follow it):\n${voiceGuide}\n\n` : ""}${voiceRules ? `The site's copy rules (follow them too):\n${voiceRules}\n\n` : ""}Reply with JSON only: { ${shape.join(", ")} }${feedback ? `\n\nYour previous draft was rejected: ${feedback} Fix that.` : ""}`;
}

// His habits, each on only some descriptions: [pattern, the most other
// sessions that may share it, how to name it in the feedback, the take it
// belongs to]. At v9's looser shares every page ended on one of them
// (2026-12-17).
const HABITS_ACROSS = [
  // His own words, which he repeats: fine on a good share of pages.
  // "I love" and "I like" are one habit: capped apart, the model swapped
  // one for the other (v10 draft, 2026-12-17).
  [/\bi (?:really )?(?:love|like)\b/i, 0.3, "I love", "love"],
  [/\bsuch an?\b/i, 0.35, "such a", "such"],
  // The model's, which turn into a template.
  [/\bcool\b/i, 0.15, "cool"],
  [/\bmy favou?rite\b/i, 0.15, "my favorite"],
  [/\balso saw\b/i, 0.2, "Also saw"],
  [/\balmost looks? like\b/i, 0.2, "almost looks like"],
  [/\blittle\b/i, 0.25, "little"],
  [/\b(?:can'?t|couldn'?t) get over\b/i, 0.1, "can't get over"],
  [/\bcrazy\b/i, 0.12, "crazy"],
  [/\b(?:st(?:and|ood)s?|sticks?) out\b/i, 0.08, "stands out"],
  [/\btoo\.(?:\s|$)/i, 0.25, "...too."],
];

// Talking about the pictures instead of the trip.
const PHOTO_TALK =
  /\b(?:these (?:photos|pictures|frames|shots|images)|this (?:session|set|gallery|collection)|(?:the|most) (?:frames|shots|images)|the rest (?:is|are))\b/i;

const EXTRA_BANNED =
  /\b(?:boasts?|nestled|dive in|serene|picturesque|myriad|plethora|teeming|bustling|a testament)\b/i;

// Opening on what he did, which the model swaps synonyms for page to page:
// "Saw", "Spotted", "Got to see", "I came across", "Had a look at".
const DID_OPENER =
  /^(?:i\s+)?(?:saw|spotted|found|came across|ran into|checked out|visited|went|got to \w+|got a (?:close )?look at|had a look at|photographed|captured|noticed|loved|love|was at|could see|took|shot|caught|enjoyed)\b/i;

// Someone in the photo, who might be Truman himself.
const PERSON =
  /\b(?:an?|the|one|two|some)\s+(?:(?:lone|street)\s+)?(?:hikers?|climbers?|man|woman|men|women|person|people|tourists?|kids?|child|children|boy|girl|fisherm[ae]n|photographers?|performers?|crowds?)\b/i;

// The end of an inventory: "There were also...", "along with a starry flounder".
const TACKED_ON = /\bthere (?:was|were|are|is) also\b|\balong with\b/i;

// How an animal was shown to the camera, which only the photo knows.
const HANDLED =
  /\b(?:rested|resting|held|sat|sitting|curled|lay|lying)\s+(?:in|on|between|above|over)\s+(?:an?\s+|his\s+|my\s+)?(?:open\s+)?(?:hands?|palms?|fingers?|fingertips?|thumbnail|boat deck)\b|\bin clear containers?\b|\bon a thumbnail\b/i;

/** Capitalised words that aren't sentence starts and aren't in `allowedText`. */
export function ungroundedInProse(text, allowedText) {
  const allowed = `${allowedText} ${MONTHS.join(" ")} I I'm I've I'd I'll`;
  return String(text ?? "")
    .split(/(?<=[.?!])\s+/)
    .flatMap((sentence) =>
      ungroundedNames(sentence.replace(/'s\b/g, ""), allowed),
    );
}

/**
 * Why a drafted description can't be used, as feedback the model can act on.
 * Empty means it passes.
 */
export function descriptionProblems(
  { description = "", title = "" },
  {
    session,
    digest,
    lexicon = [],
    openerCounts = new Map(),
    needTitle = false,
    others = [],
    notes = "",
  },
) {
  const problems = [];
  const text = String(description ?? "").trim();
  if (text.length < 60) problems.push("It's too short.");
  if (text.length > DESCRIPTION_MAX)
    problems.push(
      `It's over ${DESCRIPTION_MAX} characters. Keep it to one or two short sentences.`,
    );
  const did = notes ? null : DID_OPENER.exec(text)?.[0];
  if (did)
    problems.push(
      `It opens with what he did ("${did}"). Start with the place or the animals, the way a search result reads.`,
    );
  const tacked = TACKED_ON.exec(text)?.[0];
  if (tacked)
    problems.push(
      `It tacks on a list ("${tacked}"). Name two or three animals and stop.`,
    );
  const person = PERSON.exec(text)?.[0];
  if (person)
    problems.push(
      `It mentions someone in the photos ("${person}"). It might be Truman himself, so leave them out and talk about the place.`,
    );
  // His voice after the search part: the second sentence is his take, not a
  // report of the weather or the scenery. His notes are his voice already.
  if (!notes && text.length >= 60) {
    const sentences = text.split(/(?<=[.?!])\s+/).filter(Boolean);
    // On a `doing` page, a plain sentence about one of the trip's animals is
    // the take ("the clingfish holds onto the rocks with its belly").
    const heads = [
      ...(digest.species ?? []),
      ...(digest.groups ?? []),
      ...(digest.unnamed ?? []),
    ]
      .map((s) =>
        norm(String(s.name).replace(/\s*\(.*\)$/, ""))
          .split(/\s+/)
          .pop()
          ?.replace(/(?:es|s)$/, ""),
      )
      .filter((w) => w && w.length >= 3);
    const aboutAnimal = (x) =>
      takeFor(session?.slug).id === "doing" &&
      heads.some((h) => norm(x).includes(h));
    const flat = sentences
      .slice(1)
      .find((x) => !TAKE_WORDS.test(x) && !aboutAnimal(x));
    if (flat)
      problems.push(
        `"${flat}" only reports the scenery or the weather, which reads like alt text. Say what he thought of something specific instead, the way he would, or leave it out.`,
      );
    else if (!TAKE_WORDS.test(text) && !sentences.slice(1).some(aboutAnimal))
      problems.push(
        `There's nothing of Truman in it. After the place and the main animal, add one thing he'd point out: ${takeFor(session?.slug).ask}`,
      );
    const formula =
      takeFor(session?.slug).id === "plain" && FORMULA.exec(text)?.[0];
    if (formula)
      problems.push(
        `It says "${formula}", and this page's take is plain: what stood out, said without "such", "so cool", "I love" or "crazy".`,
      );
  }
  const vague = VAGUE.exec(text)?.[0];
  if (vague)
    problems.push(
      `It says "${vague}". Leave out an animal that isn't identified, or call it what it is in a plain word ("a duck", "a heron").`,
    );
  const handled = HANDLED.exec(text)?.[0];
  if (handled)
    problems.push(
      `It says where an animal was put or held ("${handled}"). That's the picture, not the trip.`,
    );
  const found = lint(text);
  if (found.length) problems.push(`It ${found.join(", ")}.`);
  if (EXTRA_BANNED.test(text))
    problems.push(`It uses "${EXTRA_BANNED.exec(text)[0]}".`);
  const backdrop = backdropIn(text);
  if (backdrop)
    problems.push(
      `It describes the photo rather than the moment ("${backdrop}"). Say what the animals are doing or what the place is like instead.`,
    );
  const opener = openerOf(text);
  if (opener && (openerCounts.get(opener) ?? 0) >= 3)
    problems.push(`Three other sessions already open with "${opener}".`);
  if (/!/.test(text)) problems.push("It has an exclamation mark.");
  if (/\?/.test(text.replace(/\(\?\)/g, "")))
    problems.push("It asks a question.");
  const stock = stockIn(text);
  if (stock) problems.push(`It says "${stock}", which reads as generated.`);
  const photoTalk = PHOTO_TALK.exec(text)?.[0];
  if (photoTalk)
    problems.push(
      `It talks about the photos ("${photoTalk}"). Talk about the trip: what he saw and what he thought.`,
    );
  // Search results show this paragraph, and the place is what people search for.
  const placeWords = new Set(
    allowedNames(session)
      .flatMap((p) => norm(p).split(/[^a-z0-9]+/))
      .filter((w) => w.length >= 4 && !PLACE_GENERIC.has(w)),
  );
  const said = new Set(norm(text).split(/[^a-z0-9]+/));
  if (placeWords.size && ![...placeWords].some((w) => said.has(w)))
    problems.push(
      `It doesn't say where it was. Name the place (for example "${placeLabel(session) || allowedNames(session)[0]}"): search results show this paragraph, and the place is what people search for.`,
    );
  const grounding = [
    session.title,
    session.location,
    String(session.slug ?? "").replace(/-/g, " "),
    ...digest.captions,
    ...digest.highlights,
    ...digest.settings.map((x) => x.name),
    ...digest.conditions.map((x) => x.name),
  ].join(" ");
  const claim = unbackedClaim(text, { grounding, notes });
  if (claim)
    problems.push(
      `It says "${claim}", which nothing about this trip backs up. Leave it out unless his notes say so.`,
    );
  if (/\n/.test(text))
    problems.push(
      "It has more than one paragraph. Write one, with no place line at the end.",
    );
  if (/\((?:[A-Z][a-z]+)(?: [a-z][a-z-]+){1,2}\)/.test(text))
    problems.push(
      "It has scientific names in brackets. Use common names only; the captions have the rest.",
    );
  // His habits, spread out across sessions like across posts.
  // A page is never turned away for the remark it was asked for, and the
  // way out is this page's kind of remark, not a synonym.
  const take = takeFor(session?.slug);
  for (const [habit, share, said, mine] of HABITS_ACROSS) {
    if (
      mine !== take.id &&
      habit.test(text) &&
      others.length >= 3 &&
      others.filter((o) => habit.test(o)).length >= others.length * share
    )
      problems.push(
        `Enough other sessions already say "${said}". On this page: ${take.ask}`,
      );
  }
  const littles = (text.match(/\blittle\b/gi) ?? []).length;
  if (littles > 1)
    problems.push(`It says "little" ${littles} times; once at most.`);
  const lols = (text.match(/\b(?:lol|haha\w*)\b/gi) ?? []).length;
  if (lols) problems.push('It says "lol". Not on the website, only Instagram.');
  const speciesNames = digest.species
    .flatMap((s) => [s.name, s.scientific])
    .concat(digest.groups.map((g) => g.name))
    .join(" ");
  const named = unverifiedSpecies(text, lexicon, speciesNames);
  if (named.length)
    problems.push(
      `It names ${named.slice(0, 3).join(", ")}, which isn't identified in this session.`,
    );
  const listed = [
    ...digest.species.map((s) => s.name),
    ...digest.groups.map((g) => String(g.name).replace(/\s*\(.*\)$/, "")),
  ].filter((n) => n && norm(text).includes(norm(n))).length;
  if (listed > 3)
    problems.push(
      `It names ${listed} animals. Pick the two or three that stood out; the captions have the rest.`,
    );
  const allowed = [
    session.title,
    session.location,
    slugPlace(session.slug),
    speciesNames,
    title,
  ].join(" ");
  const strangers = [...new Set(ungroundedInProse(text, allowed))];
  if (strangers.length)
    problems.push(
      `It names ${strangers.slice(0, 4).join(", ")}, which the facts don't mention.`,
    );
  // Species names are facts, not phrasing: two sessions with the same bee
  // on the same twig can both say "a Hunt's bumble bee on a twig".
  const nameList = [
    ...digest.species.flatMap((x) => [x.name, x.scientific]),
    ...digest.groups.map((g) => g.name),
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const unnamed = (t) =>
    nameList.reduce(
      (acc, name) =>
        acc.replace(
          new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
          " ",
        ),
      String(t ?? ""),
    );
  const repeated = sharedPhrase(unnamed(text), others.map(unnamed));
  if (repeated)
    problems.push(
      `It repeats "${repeated}" from another session's description. Word it differently.`,
    );
  if (needTitle && title && !TITLE_SHAPE.test(title))
    problems.push(
      'The title must follow "Place, Region, Month Year", for example "Sauk Mountain, Washington, June 2026".',
    );
  return problems;
}

/**
 * How a description starts, for keeping openers varied across sessions: its
 * first word, or the first two when that's "I" ("i saw", "i love").
 */
export function openerOf(text) {
  const [first = "", second = ""] = String(text ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z']/g, ""));
  return first === "i" && second ? `i ${second}` : first;
}
