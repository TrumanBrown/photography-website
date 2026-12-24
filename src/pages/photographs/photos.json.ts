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
import type { FindPhoto } from "@/lib/find";
import { captionIndex } from "@/lib/find-build";
import { formatExif, sessionSlug, sortSessions } from "@/lib/sessions";

const images = import.meta.glob<{ default: ImageMetadata }>(
  "/src/content/sessions/**/images/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}",
  { eager: true },
);

export const GET: APIRoute = async () => {
  const sessions = sortSessions(await getCollection("sessions"));
  const index = await captionIndex(sessions);

  const photos = await Promise.all(
    index.photos.map(async (photo): Promise<FindPhoto | null> => {
      const session = sessions[photo.s];
      const image = session.data.images[photo.n - 1];
      const path = `/src/content/sessions/${sessionSlug(session)}/images/${image.file}`;
      const mod = images[path];
      if (!mod) return null;
      // The copies the session page already has, so this makes no new ones.
      const copies = await getImage({
        src: mod.default,
        widths: [480, 800],
        width: Math.min(1600, mod.default.width),
        format: "webp",
      });
      const exif = formatExif(image.exif);
      return {
        ...photo,
        src: [...copies.srcSet.values.map((v) => v.url), copies.src],
        full: image.fullUrl ?? mod.default.src,
        ...(exif && { exif }),
      };
    }),
  );

  return new Response(
    JSON.stringify({ ...index, photos: photos.filter((p) => p !== null) }),
    { headers: { "Content-Type": "application/json" } },
  );
};
