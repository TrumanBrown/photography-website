import type { CollectionEntry } from 'astro:content';

type Hobby = CollectionEntry<'hobbies'>;

/** Slug derived from the JSON filename (mirrors sessionSlug). */
export function hobbySlug(entry: Hobby): string {
  return entry.id.replace(/\.(json|ya?ml)$/i, '');
}

/** A daily puzzle (Narrow nature and the ones after it) rather than a hobby. */
export function isPuzzle(entry: Hobby): boolean {
  return entry.data.kind === 'puzzle';
}

/**
 * Sort policy for the hobbies landing page: the daily puzzles first, then
 * the hobbies. Within each, entries with an explicit `order` come first
 * (ascending), then the rest alphabetically by title.
 */
export function sortHobbies(entries: Hobby[]): Hobby[] {
  const list = [...entries];
  list.sort((a, b) => {
    const ap = isPuzzle(a);
    if (ap !== isPuzzle(b)) return ap ? -1 : 1;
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
 * The plates the front door's Things to try row shows: Narrow nature and
 * the hobbies. Eleven plates in one row would be too small to read, so the
 * newer puzzles are left to /hobbies/. Each keeps the view transition name
 * of its card there (`plate-<n>`, by its place in sortHobbies), so it lands
 * on its own card.
 */
export function frontDoorPlates(
  entries: Hobby[],
): { entry: Hobby; vt: string }[] {
  return sortHobbies(entries)
    .map((entry, i) => ({ entry, vt: `plate-${i + 1}` }))
    .filter(
      ({ entry }) => !isPuzzle(entry) || hobbySlug(entry) === 'narrow-nature',
    );
}

/**
 * The verb at the foot of each hobby card, on the home band and on /hobbies/,
 * so a card says it can be played and names the world rather than the widget.
 */
const VERBS: Record<string, string> = {
  'narrow-nature': 'Guess where',
  'out-of-place': 'Find the stowaway',
  'how-high': 'Guess the height',
  downstream: 'Follow the drop',
  'aquarium-keeping': 'Plan a tank',
  'tide-pooling': 'Walk the beach',
  fishing: 'Open the maps',
  birding: 'Make a bird',
  herping: 'Take the wheel',
  hiking: 'Build a trail',
  'earth-day': 'Guess the date',
};

export function hobbyVerb(slug: string): string {
  return VERBS[slug] ?? 'Try it';
}

/**
 * What's in Things to try, said the same way everywhere it's counted: "6
 * hobbies and 5 daily puzzles", or "6 hobbies and a daily puzzle" while
 * there's only one.
 */
export function thingsToTryLine(entries: Hobby[]): string {
  const puzzles = entries.filter(isPuzzle).length;
  const hobbies = entries.length - puzzles;
  const noun = hobbies === 1 ? 'hobby' : 'hobbies';
  if (!puzzles) return `${hobbies} ${noun}`;
  const daily = puzzles === 1 ? 'a daily puzzle' : `${puzzles} daily puzzles`;
  return `${hobbies} ${noun} and ${daily}`;
}
