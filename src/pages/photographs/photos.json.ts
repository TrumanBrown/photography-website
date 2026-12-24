/**
 * Every photograph's caption, kinds and picture addresses in one file, for the
 * archive's search (src/lib/find.ts). Only fetched once someone goes to use
 * it. sync-variants.mjs points the /_astro/ addresses at Blob after the build,
 * as it does in the pages.
 */
import { getCollection } from "astro:content";
import { getImage } from "astro:assets";
import type { APIRoute } from "astro";
import type { ImageMetadata } from "astro";
import {
  singular,
  type FindIndex,
  type FindPhoto,
  splitCaption,
} from "@/lib/find";
import { KINDS, kindsOfTree, kindsOfWords } from "@/lib/kinds";
import {
  formatExif,
  sessionSlug,
  sortSessions,
  splitSessionTitle,
} from "@/lib/sessions";
import { scientificName, speciesTrees, treeIds } from "@/lib/species-tree";

const images = import.meta.glob<{ default: ImageMetadata }>(
  "/src/content/sessions/**/images/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}",
  { eager: true },
);

export const GET: APIRoute = async () => {
  const sessions = sortSessions(await getCollection("sessions"));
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

  const photos = await Promise.all(
    sessions.flatMap((session, s) =>
      session.data.images.map(async (image, i): Promise<FindPhoto | null> => {
        const slug = sessionSlug(session);
        const mod =
          images[`/src/content/sessions/${slug}/images/${image.file}`];
        if (!mod) return null;
        // The copies the session page already has, so this makes no new ones.
        const copies = await getImage({
          src: mod.default,
          widths: [480, 800],
          width: Math.min(1600, mod.default.width),
          format: "webp",
        });
        const caption = image.caption ?? "";
        const kinds = kindsOf(caption);
        const exif = formatExif(image.exif);
        return {
          s,
          n: i + 1,
          file: image.file,
          caption,
          ...(image.alt && image.alt !== caption && { alt: image.alt }),
          w: image.width,
          h: image.height,
          ...(kinds.length && { k: kinds }),
          src: [...copies.srcSet.values.map((v) => v.url), copies.src],
          full: image.fullUrl ?? mod.default.src,
          ...(exif && { exif }),
        };
      }),
    ),
  );

  const index: FindIndex = {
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
    photos: photos.filter((photo) => photo !== null),
  };
  return new Response(JSON.stringify(index), {
    headers: { "Content-Type": "application/json" },
  });
};
