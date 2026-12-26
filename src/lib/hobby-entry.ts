import { getCollection } from "astro:content";
import { hobbySlug } from "./hobbies";

/** A hobby's file by its slug, for its own page. */
export async function hobbyEntry(slug: string) {
  const entry = (await getCollection("hobbies")).find(
    (e) => hobbySlug(e) === slug,
  );
  if (!entry) throw new Error(`No hobby called ${slug}`);
  return entry;
}
