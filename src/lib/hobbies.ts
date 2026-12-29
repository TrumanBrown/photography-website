import type { CollectionEntry } from "astro:content";

type Hobby = CollectionEntry<"hobbies">;

/** Slug derived from the JSON filename (mirrors sessionSlug). */
export function hobbySlug(entry: Hobby): string {
  return entry.id.replace(/\.(json|ya?ml)$/i, "");
}

/** Where its card goes: its page under /hobbies/, or one of its own. */
export function hobbyHref(entry: Hobby): string {
  return entry.data.page ?? `/hobbies/${hobbySlug(entry)}/`;
}

/** A daily puzzle (Narrow nature and the ones after it) rather than a hobby. */
export function isPuzzle(entry: Hobby): boolean {
  return entry.data.kind === "puzzle";
}

/** A game made of my own photos (What was that?) rather than a hobby. */
export function isPhotoGame(entry: Hobby): boolean {
  return entry.data.kind === "photos";
}

/** Something I actually do: neither a puzzle nor a game of my photos. */
export function isHobby(entry: Hobby): boolean {
  return entry.data.kind === "hobby";
}

const GROUPS: Hobby["data"]["kind"][] = ["puzzle", "hobby", "photos"];

/**
 * Sort policy for the hobbies landing page: the daily puzzles first, then
 * the hobbies, then the games made of my photos. Within each, entries with an
 * explicit `order` come first (ascending), then the rest alphabetically by
 * title.
 */
export function sortHobbies(entries: Hobby[]): Hobby[] {
  const list = [...entries];
  list.sort((a, b) => {
    const group = GROUPS.indexOf(a.data.kind) - GROUPS.indexOf(b.data.kind);
    if (group) return group;
    const ao = a.data.order;
    const bo = b.data.order;
    if (ao != null && bo != null) return ao - bo;
    if (ao != null) return -1;
    if (bo != null) return 1;
    return a.data.title.localeCompare(b.data.title);
  });
  return list;
}

/**
 * The verb at the foot of each hobby card, on the home band and on /hobbies/,
 * so a card says it can be played and names the world rather than the widget.
 */
const VERBS: Record<string, string> = {
  "narrow-nature": "Guess where",
  "out-of-place": "Find the stowaway",
  "how-high": "Guess the height",
  downstream: "Follow the drop",
  "aquarium-keeping": "Plan a tank",
  "tide-pooling": "Walk the beach",
  fishing: "Cast a line",
  birding: "Make a bird",
  herping: "Take the wheel",
  hiking: "Walk a trail",
  "good-neighbors": "Name the country",
  "state-lines": "Name the state",
  "top-ten": "Name all ten",
  "getting-warmer": "Find the country",
  "on-the-spot": "Drop your pin",
  "what-was-that": "Take a guess",
  "leaf-or-bug": "Take a look",
  "sea-to-everest": "Start climbing",
  trollstigen: "Drive up",
};

export function hobbyVerb(slug: string): string {
  return VERBS[slug] ?? "Try it";
}

/**
 * What's in Things to try, said the same way everywhere it's counted: "6
 * hobbies, 5 daily puzzles and a photo game". A group with nothing in it is
 * left out, and one of something is "a daily puzzle", not "1 daily puzzles".
 */
export function thingsToTryLine(entries: Hobby[]): string {
  const hobbies = entries.filter(isHobby).length;
  const some = (n: number, one: string) =>
    n ? [n === 1 ? `a ${one}` : `${n} ${one}s`] : [];
  const parts = [
    `${hobbies} ${hobbies === 1 ? "hobby" : "hobbies"}`,
    ...some(entries.filter(isPuzzle).length, "daily puzzle"),
    ...some(entries.filter(isPhotoGame).length, "photo game"),
  ];
  const last = parts.pop();
  return parts.length ? `${parts.join(", ")} and ${last}` : `${last}`;
}
