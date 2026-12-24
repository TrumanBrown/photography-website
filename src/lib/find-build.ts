/**
 * The archive's search index as the site is built: what every photo's caption
 * says and the kinds its animal is in (find.ts, kinds.ts). photos.json.ts adds
 * the picture addresses and sends it to the browser. The galleries use it here
 * to know how many photos there are of an animal, so the number the viewer
 * gives is the number the search finds.
 */
import type { CollectionEntry } from "astro:content";
import {
  createFinder,
  moreOf,
  singular,
  speciesOf,
  splitCaption,
  type FindIndex,
  type More,
} from "./find";
import { KINDS, kindsOfTree, kindsOfWords } from "./kinds";
import { sessionSlug, splitSessionTitle } from "./sessions";
import { scientificName, speciesTrees, treeIds } from "./species-tree";

type Session = CollectionEntry<"sessions">;

/** Everything but the pictures, which photos.json.ts fills in. */
export async function captionIndex(sessions: Session[]): Promise<FindIndex> {
  const trees = await speciesTrees(
    sessions.flatMap((s) =>
      s.data.images.map((i) => scientificName(i.caption)),
    ),
  );
  const kindIndex = new Map(KINDS.map((kind, i) => [kind.key, i]));
  const kindsOf = (caption: string) => {
    const tree = treeIds(trees[scientificName(caption)]);
    const keys = tree.length
      ? kindsOfTree(tree)
      : kindsOfWords(splitCaption(caption).what, singular);
    return keys.map((key) => kindIndex.get(key)!);
  };

  return {
    kinds: KINDS.map((kind) => [kind.name, kind.words, kind.also ?? []]),
    sessions: sessions.map((session) => {
      const { label, period } = splitSessionTitle(session.data.title);
      return {
        slug: sessionSlug(session),
        label,
        when: period,
        place: session.data.location,
        date: session.data.date,
      };
    }),
    photos: sessions.flatMap((session, s) =>
      session.data.images.map((image, i) => {
        const caption = image.caption ?? "";
        const kinds = kindsOf(caption);
        return {
          s,
          n: i + 1,
          file: image.file,
          caption,
          ...(image.alt && image.alt !== caption && { alt: image.alt }),
          w: image.width,
          h: image.height,
          ...(kinds.length && { k: kinds }),
          src: [],
          full: "",
        };
      }),
    ),
  };
}

type MoreOf = (caption?: string) => More | undefined;
let answer: Promise<MoreOf> | null = null;

/** moreOf (find.ts) over the whole archive, each animal worked out once a build. */
export function moreOfAnimal(sessions: Session[]): Promise<MoreOf> {
  answer ??= captionIndex(sessions).then((index) => {
    const finder = createFinder(index);
    const known = new Map<string, More | undefined>();
    return (caption = "") => {
      const animal = speciesOf(caption);
      if (!known.has(animal)) known.set(animal, moreOf(finder, caption));
      return known.get(animal);
    };
  });
  return answer;
}
