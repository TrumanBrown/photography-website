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
/** A description with no note of his behind it: one plain phrase. */
export const PLAIN_TARGET = 130;
export const PLAIN_MAX = 170;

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
 * line, since there the scene is the subject. Someone in the frame stays in
 * the alt text too: here the caption is the line written without them
 * (`shown` in lines.mjs), or just what's left, the animal or the place.
 */
export function shortCaptionFor(opts) {
  const text = shortLine(opts);
  const { session, max = CAPTION_MAX, place = placeLabel(session) } = opts;
  const { level, ctx, subject } = subjectParts({
    analysis: opts.analysis ?? {},
    taxon: opts.taxon ?? null,
    session,
    lexicon: opts.lexicon ?? [],
  });
  if (!mentionsSomeone(text, level ? subject : "")) return text;
  const shown = withoutPose(opts.line?.shown ?? "");
  const said =
    shown &&
    !mentionsSomeone(shown) &&
    clean(shown, { ...ctx, first: true }) &&
    !backdropIn(shown)
      ? shown
      : level ||
          (ANIMALS.has(opts.analysis?.group) && !mentionsSomeone(subject))
        ? subject
        : (opts.analysis?.landmark ?? "");
  if (!said) return place || text;
  const after = placeAfter(said, place, level ? subject : "").replace(
    /^Near\b/,
    "near",
  );
  const whole = tidy(after ? `${said}, ${after}` : said);
  return whole.length <= max ? whole : tidy(said);
}

function shortLine(opts) {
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

/**
 * Someone in a caption: "a hiker on the ridge", "beside a hand", "above
 * visitors". Never him or anyone else in what a visitor reads under a photo
 * ("dont ever say 'man at blank'", 2026-11-12). "Man-made", "dead man's
 * fingers" and the Old Man of Storr aren't people.
 */
const SOMEONE =
  /(?<!\b(?:old|dead) )\b(?:(?:m[ae]n|wom[ae]n)(?!-|'s fingers| o' ?war)|persons?|people|hikers?|climbers?|backpackers?|tourists?|visitors|kids?|child|children|boys?|girls?|fisherm[ae]n|photographers?|performers?|crowds?|someone|hands?(?!-))\b/i;

/** Whether a caption mentions someone; `subject` is a species name to ignore. */
export function mentionsSomeone(text, subject = "") {
  const said = String(text ?? "");
  return SOMEONE.test(subject ? said.replace(subject, " ") : said);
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

// A page with no note of his says what and where, and stops: a remark, an
// opinion or a second clause about a detail is the model talking. Every one of
// the 71 it wrote ended on one, and three in a row gave the site away
// (2026-12-22). A plain phrase has no "is", "has" or "looks" in it either.
const REMARK = new RegExp(
  `${OPINION.source}|\\b(?:I|my|such|so|even|almost|how|is|are|was|were|has|have|had|does|do|did|looks?|looked|gets?|got|makes?|made|feels?|felt)\\b`,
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
 * One text-only call per session. With a note of Truman's about the trip, the
 * description is his note. Without one it's a single plain phrase, the place
 * and two or three things there, because anything more would be made up.
 * `needTitle` / `needLocation` ask for those too, for a session nobody has
 * titled yet.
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
  const list = (items, fmt) =>
    items.length ? items.map(fmt).join("; ") : "(none)";
  const heading = [hasRealTitle(session) ? session.title : "", session.location]
    .filter(Boolean)
    .join(" · ");
  const facts = [
    `Identified on iNaturalist (the only species to name): ${list(digest.species, (s) => `${s.name}${s.count > 1 ? ` x${s.count}` : ""}`)}`,
    `Identified only to a group: ${list(digest.groups, (g) => `${g.name}${g.count > 1 ? ` x${g.count}` : ""}`)}`,
    `Settings: ${list(digest.settings, (x) => x.name)}`,
    `Light and weather that stood out: ${list(digest.conditions, (c) => c.name)}`,
  ];
  const limit = notes ? DESCRIPTION_TARGET : PLAIN_TARGET;
  const shape = [
    `"description": "${notes ? "1 or 2 short sentences" : "1 short sentence"}, under ${limit} characters"`,
    needTitle
      ? `"title": "Place, Region, Month Year, e.g. \\"Sauk Mountain, Washington, June 2026\\". Take the place from the folder name (${session.slug}) and the month from ${monthYear(session.date) || "the photos"}."`
      : "",
    needLocation
      ? `"location": "the broader region, e.g. \\"North Cascades, Washington\\" or \\"Limón Province, Costa Rica\\""`
      : "",
  ].filter(Boolean);
  const how = notes
    ? `- His notes are the description: keep almost his exact words, and add the place if they don't name it. Add nothing to them, no remark of your own.
- One or two sentences, under ${limit} characters. His notes can open it when they say what he did.
- Never a quip, wordplay or a punchline, and no "lol" on the website.`
    : `- One plain sentence with no verb: two or three things there, then the place ("Brick churches, wooden ships and barnacle geese in Stockholm, Sweden.", "Snowy peaks, alpine tarns and a gray-crowned rosy-finch on Gunn Peak, Washington."). Under ${limit} characters. The place is said once.
- Never a label and a list: no colon, and no "Stockholm, Sweden, with brick churches...". The title above already starts with the place.
- Nothing after it. No opinion, no remark, no detail about one animal, no "such a", "so", "I love", "I like", "crazy" or "cool", no "is", "has" or "looks". Only Truman can say what he thought of it, and he hasn't.
- Pick what there was the most of or what someone would come to the page for, landmarks and animals both when there are both. Only when one place is the whole point, start with it and join the rest with "and its" ("Crater Lake, Oregon, and its wooded island at twilight.").`;

  return `Write the line at the top of one trip's page on Truman's photography site. It's also the page's search snippet, and Google reads it to decide which searches the page and its photos show up for, so it has to say clearly what and where: the place, the landmarks and the main animals by name.${heading ? ` The page shows "${heading}" right above it.` : ""}

What he photographed (${digest.photos} photos), as captioned:
${digest.captions.map((c) => `- ${c}`).join("\n")}

A few of the best ones in more detail:
${digest.highlights
  .slice(0, 6)
  .map((h) => `- ${h}`)
  .join("\n")}

${facts.join("\n")}
${notes ? `His own notes about this trip, the only source for what he was doing, who with, or how it went: "${notes}"` : "He hasn't left notes about this trip."}

How to write it:
${how}
- Start with the landmarks, the animals or the place, the way a search result reads, not with what he did ("Saw", "Spotted", "Visited", "I photographed").${notes ? " Unless his notes do." : ""}
- Name two or three animals at most: the ones there were the most of. Never a list of everything, and no "along with..." tacked on the end.
- Never say where an animal sat or what it was on or in ("perched on branches", "in clear containers"). That's the picture, not the trip.
- An animal that isn't identified is left out, or named with a plain word for what it is ("a duck", "a heron"). Never a vague stand-in like "dark birds".
- The month is in the title right above it, so leave it out unless the season is the point ("snow still on the peaks in August").
- Plain words people search with ("tarn" for a small mountain lake, "fall colors", "wildflowers", "tide pools").
- Never mention a person in the photos ("a hiker", "people on the trail", "a street performer"). It might be him.
- Don't talk about photos as photos: no "these photos", "this session", "shots". Never describe a picture: not the background, the blur, the framing, which way something faces, poses, the flash or the light.
- Common names only, no scientific names in brackets. Mid-sentence they're lowercase except proper nouns: "a turquoise-browed motmot", "an Ecuadorian hermit crab". Name species only from the identified list.
- Only what the captions, the facts and his notes support. Don't invent events, weather, numbers, or anything off camera.
- No emoji, hashtags, exclamation marks, long dashes, questions or marketing words.
- Don't open with: ${avoidOpeners.length ? avoidOpeners.map((o) => `"${o}"`).join(", ") : "(nothing yet)"}.
${
  others.length
    ? `\nOther trips' pages, newest last. Don't start like them or reuse their phrasing:\n${others
        .slice(-10)
        .map((o) => `- ${o}`)
        .join("\n")}\n`
    : ""
}
${notes && voiceGuide ? `How Truman writes (follow it):\n${voiceGuide}\n\n` : ""}${voiceRules ? `The site's copy rules (follow them too):\n${voiceRules}\n\n` : ""}Reply with JSON only: { ${shape.join(", ")} }${feedback ? `\n\nYour previous draft was rejected: ${feedback} Fix that.` : ""}`;
}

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
  const longest = notes ? DESCRIPTION_MAX : PLAIN_MAX;
  if (text.length < 40) problems.push("It's too short.");
  if (text.length > longest)
    problems.push(
      `It's over ${longest} characters. Keep it to one ${notes ? "or two short sentences" : "short sentence"}.`,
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
  // Without a note of his, what and where is all there is to say.
  if (!notes) {
    if (text.split(/(?<=[.?!])\s+/).filter(Boolean).length > 1)
      problems.push(
        "It has a second sentence. Stop after the place and what was there.",
      );
    // Names aren't remarks: "a great blue heron", "Cool, California".
    const names = [
      ...(digest.species ?? []),
      ...(digest.groups ?? []),
      ...allowedNames(session).map((name) => ({ name })),
    ]
      .map((x) => String(x.name).replace(/\s*\(.*\)$/, ""))
      .filter(Boolean)
      .sort((x, y) => y.length - x.length);
    const bare = names.reduce(
      (acc, name) =>
        acc.replace(
          new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
          " ",
        ),
      text,
    );
    if (/:|,\s+with\b/.test(text))
      problems.push(
        'It reads as a label and a list. Say the things first and then the place: "Brick churches and wooden ships in Stockholm, Sweden."',
      );
    const remark = REMARK.exec(bare)?.[0];
    if (remark)
      problems.push(
        `It adds a remark ("${remark}"). Only the place and two or three things there, with nothing said about them.`,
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
