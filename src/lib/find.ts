/**
 * Search over every photograph's caption, for the archive (find-page.ts) and
 * the session list (ArchiveRail.astro). Pure functions over the photo index
 * the build writes (src/pages/photographs/photos.json.ts), so all of it runs
 * in the visitor's browser and nothing they type is sent anywhere.
 *
 * What makes a photo match:
 *  - Every word typed has to be in its caption, the kinds its animal is in
 *    (kinds.ts), or its session's name and place.
 *  - At least one has to be about the photo itself. "costa rica" finds the ten
 *    sessions there, and "crab costa rica" the crabs in them.
 *  - A word that names a kind means that animal: "crab" leaves out the crab
 *    spider and the heron eating a crab, "spider" the spider monkey.
 *  - Whole words win. "ant" is ants when there are any, and only starts to
 *    mean "anthill" and "antelope" when there are none, or while typing.
 */

/** The index as it's sent: short keys and lists, since it's one file for 1,400 photos. */
export interface FindIndex {
  /** Each kind's heading, the words that mean it, and words that also find it. */
  kinds: [name: string, words: string[], also: string[]][];
  sessions: {
    slug: string;
    label: string;
    when: string;
    /** Its location, for the globe, and its date; it's found by both. */
    place: string;
    date: string;
  }[];
  photos: FindPhoto[];
}

export interface FindPhoto {
  /** Index into `sessions`, and the photo's place in that session from 1. */
  s: number;
  n: number;
  file: string;
  caption: string;
  /** Only when it says more than the caption. */
  alt?: string;
  w: number;
  h: number;
  /** Indexes into `kinds`. */
  k?: number[];
  /** 480, 800 and up to 1,600 px copies, then the original. */
  src: string[];
  full: string;
  exif?: string;
}

const NUMBER_WORDS =
  /^(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|some)\s+/i;
const ARTICLE = /^(?:an?|the)\s+/i;
const STOP = new Set(
  "a an and are at by for from in is of on or the to with".split(" "),
);

const IRREGULAR: Record<string, string> = {
  geese: "goose",
  mice: "mouse",
  wolves: "wolf",
  leaves: "leaf",
  butterflys: "butterfly",
  mt: "mount",
};

/** The same few hundred words come up in every caption, so each is worked out once. */
const singulars = new Map<string, string>();

/** One of something: "salamanders" and "salamander" are the same search. */
export function singular(word: string): string {
  let one = singulars.get(word);
  if (one === undefined) singulars.set(word, (one = toSingular(word)));
  return one;
}

function toSingular(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length < 4) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(?:ss|sh|ch|x|ntis)es$/.test(word)) return word.slice(0, -2);
  if (/(?:ss|us|is)$/.test(word) || !word.endsWith("s")) return word;
  return word.slice(0, -1);
}

/** Plain lowercase letters: "Åndalsnes" can be typed without a Norwegian keyboard. */
export function fold(text: string): string {
  const lower = text.toLowerCase();
  // Nearly every caption, and a good deal quicker.
  if (/^[a-z0-9 ,()-]*$/.test(lower)) return lower;
  return lower
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2019']s\b/g, "")
    .replace(/[\u2019']/g, "");
}

/** The words of a caption or a search, each in the singular. */
export function wordsOf(text: string): string[] {
  return fold(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(singular);
}

/** A caption's own part and the place after its last comma. */
export function splitCaption(caption: string): { what: string; place: string } {
  const comma = caption.lastIndexOf(",");
  return comma < 0
    ? { what: caption.trim(), place: "" }
    : {
        what: caption.slice(0, comma).trim(),
        place: caption.slice(comma + 1).trim(),
      };
}

/**
 * What a photo shows, to print under it: the animal when the caption names a
 * species ("Two keel-billed toucans"), and otherwise all of it but the place.
 */
export function shown(caption: string): string {
  const paren = caption.indexOf("(");
  return paren > 0
    ? caption.slice(0, paren).trim()
    : splitCaption(caption).what;
}

/** The species a caption names, one of it: "Keel-billed toucan". Empty without one. */
export function speciesOf(caption: string): string {
  if (caption.indexOf("(") <= 0) return "";
  const name = shown(caption);
  const several = NUMBER_WORDS.test(name);
  const bare = name.replace(NUMBER_WORDS, "").replace(ARTICLE, "");
  const one = several ? bare.replace(/[A-Za-z]+$/, singular) : bare;
  return one.charAt(0).toUpperCase() + one.slice(1);
}

interface Entry {
  photo: FindPhoto;
  /** Words about the photo itself, and words only about where it is. */
  own: Set<string>;
  place: Set<string>;
  /** Words of its name and kinds, which outrank the rest of the caption. */
  name: Set<string>;
  /** Words of its name alone. */
  called: Set<string>;
  /** Words that mean its kinds. */
  kinds: Set<string>;
  species: string;
}

export interface Finder {
  index: FindIndex;
  entries: Entry[];
  sessions: Set<string>[];
  /** Every word anything can be found by, to how many photos have it. */
  known: Map<string, number>;
  kindWords: Map<string, number>;
}

export interface Found {
  /** The words searched for. Empty when there's nothing to look for yet. */
  words: string[];
  photos: FindPhoto[];
  /** Sessions the words name, by index. */
  sessions: Set<number>;
  /** How many of each session's photos matched. */
  counts: Map<number, number>;
  /** The kind searched for, when that's all the search is ("Salamanders"). */
  kind?: string;
  /** What's in the results, most photographed first, when there's more than one. */
  species: { name: string; count: number }[];
}

export function createFinder(index: FindIndex): Finder {
  const kindWords = new Map<string, number>();
  index.kinds.forEach(([, words], i) =>
    words.forEach((word) => kindWords.set(word, i)),
  );
  const sessions = index.sessions.map(
    (session) =>
      new Set(
        wordsOf(
          `${session.label} ${session.when} ${session.place} ${session.date}`,
        ),
      ),
  );
  const known = new Map<string, number>();
  const entries = index.photos.map((photo): Entry => {
    const { what, place } = splitCaption(photo.caption);
    const kinds = new Set<string>();
    const called = new Set(wordsOf(shown(photo.caption)));
    const name = new Set(called);
    for (const k of photo.k ?? []) {
      const [, words, also] = index.kinds[k];
      for (const word of words) kinds.add(word);
      for (const word of [...words, ...also]) name.add(word);
    }
    const own = new Set([...wordsOf(what), ...name]);
    const where = new Set([...wordsOf(place), ...sessions[photo.s]]);
    for (const word of own) known.set(word, (known.get(word) ?? 0) + 1);
    for (const word of where)
      if (!own.has(word)) known.set(word, (known.get(word) ?? 0) + 1);
    return {
      photo,
      own,
      place: where,
      name,
      called,
      kinds,
      species: speciesOf(photo.caption),
    };
  });
  return { index, entries, sessions, known, kindWords };
}

/** The words to look for, without "in", "the" and the like unless that's all there is. */
export function searchWords(query: string): string[] {
  const words = [...new Set(wordsOf(query))];
  const kept = words.filter((word) => !STOP.has(word));
  return kept.filter((word) => word.length > 1);
}

export function find(finder: Finder, query: string): Found {
  const words = searchWords(query);
  const found: Found = {
    words,
    photos: [],
    sessions: new Set(),
    counts: new Map(),
    species: [],
  };
  if (!words.length) return found;

  const whole = words.map((word) => finder.known.has(word));
  const has = (set: Set<string>, i: number) => {
    if (whole[i]) return set.has(words[i]);
    for (const word of set) if (word.startsWith(words[i])) return true;
    return false;
  };
  const all = words.map((_, i) => i);
  const kindAt = all.filter((i) => finder.kindWords.has(words[i]));

  finder.sessions.forEach((session, s) => {
    if (all.every((i) => has(session, i))) found.sessions.add(s);
  });

  const first: Entry[] = [];
  const rest: Entry[] = [];
  for (const entry of finder.entries) {
    if (!all.every((i) => has(entry.own, i) || has(entry.place, i))) continue;
    const about = all.filter((i) => has(entry.own, i));
    if (!about.length) continue;
    // "costa rica" is ten sessions, not the photos of a Costa Rican coralsnake.
    if (found.sessions.size && about.length < all.length) continue;
    // A photo of some other animal that only mentions this one, unless it's
    // been asked for by its whole name ("tarantula-hawk wasp").
    if (
      kindAt.length &&
      entry.kinds.size &&
      !kindAt.some((i) => entry.kinds.has(words[i])) &&
      !(all.length > 1 && all.every((i) => has(entry.called, i)))
    )
      continue;
    (about.some((i) => has(entry.name, i)) ? first : rest).push(entry);
  }
  found.kind =
    words.length === 1 && kindAt.length
      ? finder.index.kinds[finder.kindWords.get(words[0])!][0]
      : finder.index.kinds.find(([name]) => {
          const named = wordsOf(name);
          return (
            named.length === words.length &&
            named.every((w) => words.includes(w))
          );
        })?.[0];

  // A species by its whole name is that one, not others from the place it's
  // named for: "Tapir Valley tree frog" isn't every tree frog in Tapir Valley.
  const isNamed = (entry: Entry) => {
    const own = new Set(searchWords(entry.species));
    return own.size === words.length && words.every((word) => own.has(word));
  };
  const named = found.kind ? [] : [...first, ...rest].filter(isNamed);
  const matched = named.length ? named : [...first, ...rest];
  found.photos = matched.map((entry) => entry.photo);
  for (const { s } of found.photos)
    found.counts.set(s, (found.counts.get(s) ?? 0) + 1);

  const species = new Map<string, number>();
  for (const entry of matched)
    if (entry.species)
      species.set(entry.species, (species.get(entry.species) ?? 0) + 1);
  // "Katydid" is as far as some captions go, and searching it finds them all again.
  for (const name of species.keys()) {
    const own = searchWords(name);
    if (own.length === 1 && finder.kindWords.has(own[0])) species.delete(name);
  }
  if (species.size > 1)
    found.species = [...species]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return found;
}

export interface More {
  /** What to search for: "Red-eyed tree frog". */
  animal: string;
  text: string;
  photos: FindPhoto[];
}

/**
 * Every photo of the animal a caption names, and how to say so: "See all 8
 * photographs of it", or "See all 12 katydids" where the caption goes no
 * further than the kind. Nothing when this photo is the only one.
 */
export function moreOf(finder: Finder, caption: string): More | undefined {
  const animal = speciesOf(caption);
  if (!animal) return undefined;
  const { photos, kind } = find(finder, animal);
  if (photos.length < 2) return undefined;
  const what = kind ? kind.toLowerCase() : "photographs of it";
  return { animal, text: `See all ${photos.length} ${what}`, photos };
}

/** Letters to change, add, drop or swap to turn one word into the other. */
function distance(a: string, b: string): number {
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

/** The search someone probably meant ("salamandar"), or "" when nothing's close. */
export function didYouMean(finder: Finder, query: string): string {
  const words = searchWords(query);
  let changed = false;
  const fixed = words.map((word) => {
    if (finder.known.has(word) || word.length < 4) return word;
    let best = "";
    let least = word.length > 5 ? 2.5 : 1.5;
    for (const [other, count] of finder.known) {
      if (Math.abs(other.length - word.length) > 2 || /\d/.test(other))
        continue;
      // The commoner word wins a tie.
      const d = distance(word, other) - Math.min(count, 400) / 1000;
      if (d < least) [best, least] = [other, d];
    }
    if (best) changed = true;
    return best || word;
  });
  if (!changed) return "";
  const text = fixed.join(" ");
  const found = find(finder, text);
  return found.photos.length || found.sessions.size ? text : "";
}

/**
 * Photos in rows that each add up to about `target` in width to height, with
 * never more than `most` in one.
 */
export function rowsOf<T extends { w: number; h: number }>(
  photos: T[],
  target: number,
  most = Infinity,
): { photos: T[]; pad: number }[] {
  const rows: { photos: T[]; pad: number }[] = [];
  let row: T[] = [];
  let sum = 0;
  for (const photo of photos) {
    row.push(photo);
    sum += photo.w / photo.h;
    if (sum >= target || row.length >= most) {
      rows.push({ photos: row, pad: 0 });
      row = [];
      sum = 0;
    }
  }
  if (row.length) rows.push({ photos: row, pad: Math.max(0, target - sum) });
  return rows;
}

interface Capitals {
  /** Words the captions write without a capital, so they're no place's alone. */
  common: Set<string>;
  /** Words written with one inside a caption: "Baker", "Napali". */
  names: Map<string, string>;
}
const capitals = new WeakMap<Finder, Capitals>();
function capitalsOf(finder: Finder): Capitals {
  let found = capitals.get(finder);
  if (!found) {
    found = { common: new Set(), names: new Map() };
    for (const { caption } of finder.index.photos)
      caption
        .replace(/\([^)]*\)/g, "")
        .split(/[^\p{L}\u2019']+/u)
        .forEach((word, i) => {
          if (/^\p{Ll}/u.test(word)) found!.common.add(fold(word));
          else if (i && word) found!.names.set(fold(word), word);
        });
    capitals.set(finder, found);
  }
  return found;
}

/**
 * A search as a heading: the places in it get their capitals and accents
 * ("crab costa rica" is "Crab Costa Rica", "andalsnes" is "Åndalsnes"). An
 * ordinary word only counts beside the rest of the place's name, so Joshua
 * Tree doesn't make it "Red-eyed Tree frog".
 */
export function headingFor(finder: Finder, query: string): string {
  const { common, names: said } = capitalsOf(finder);
  const names = new Map(said);
  const pairs = new Set<string>();
  for (const { label, place } of finder.index.sessions) {
    let before = "";
    for (const word of `${label} ${place}`.split(/[\s,]+/)) {
      const plain = fold(word);
      if (/^\p{Lu}/u.test(word)) names.set(plain, word);
      pairs.add(`${before} ${plain}`);
      before = plain;
    }
  }
  const words = query.trim().split(/\s+/);
  const plain = words.map(fold);
  const text = words
    .map((word, i) =>
      !common.has(plain[i]) ||
      pairs.has(`${plain[i - 1]} ${plain[i]}`) ||
      pairs.has(`${plain[i]} ${plain[i + 1]}`)
        ? (names.get(plain[i]) ?? word)
        : word,
    )
    .join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
