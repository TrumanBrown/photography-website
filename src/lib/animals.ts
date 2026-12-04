/**
 * My favorite animals (About me, src/components/about/AboutSheet.astro) and
 * the page of every photo of each (src/pages/animals/[slug].astro).
 *
 * A photo belongs to a group when the animal its caption names matches the
 * group's words. Captions name the animal first ("Helmet crab (Telmessus
 * cheiragonus), Western Washington"), so only that part is read: a heron
 * "eating a crab" stays a heron. The captions pipeline names a species only
 * when it was identified, and otherwise a plain word ("A crab"), which still
 * counts.
 */
import type { CollectionEntry } from "astro:content";

type Session = CollectionEntry<"sessions">;
type Image = Session["data"]["images"][number];

export interface AnimalGroup {
  slug: string;
  name: string;
  /** Words in the caption's animal that put a photo in this group. */
  words: RegExp;
  /** Words that keep a photo out, like crab spiders. */
  not?: RegExp;
  /** The photo on the About me card and the page's banner. */
  cover: {
    session: string;
    file: string;
    /** CSS object-position for the square card. */
    focus: string;
    /** How far the card zooms in, and round which point, for a small animal. */
    zoom?: number;
    zoomAt?: string;
    /** CSS object-position for the animal page's wide banner, if not focus. */
    banner?: string;
  };
}

export const ANIMALS: AnimalGroup[] = [
  {
    slug: "crabs",
    name: "Crabs",
    words: /\bcrabs?\b/i,
    not: /spider|apple|horseshoe/i,
    cover: {
      session: "western-washington-tidepooling-jan-2026",
      file: "DSC02313",
      focus: "56% 45%",
    },
  },
  {
    slug: "salamanders",
    name: "Salamanders",
    words: /salamander|\bnewts?\b|ensatina|axolotl/i,
    cover: {
      session: "costa-rica-amphibian-research-center-crarc-august-2026",
      file: "DSC09163",
      focus: "58% 55%",
    },
  },
  {
    slug: "mimic-insects",
    name: "Mimic insects",
    words: /katydid|stick insect|walking ?stick|leaf insect|mantis|mantid/i,
    cover: {
      session: "costa-rica-tapir-valley-august-2026",
      file: "DSC07495",
      // A portrait photo: the card zooms onto the body, the banner shows it whole.
      focus: "50% 0%",
      zoom: 1.45,
      zoomAt: "52% 63%",
      banner: "50% 40%",
    },
  },
];

/** The animal a caption names: the words before the scientific name or the place. */
export function captionAnimal(caption: string): string {
  const paren = caption.indexOf("(");
  return (paren > 0 ? caption.slice(0, paren) : caption.split(",")[0]).trim();
}

export function inGroup(group: AnimalGroup, caption: string | undefined) {
  if (!caption) return false;
  const animal = captionAnimal(caption);
  return group.words.test(animal) && !group.not?.test(animal);
}

export interface AnimalPhoto {
  session: Session;
  image: Image;
}

/** Every photo of a group, newest session first, in each session's own order. */
export function photosOf(group: AnimalGroup, sessions: Session[]) {
  return sessions.flatMap((session) =>
    session.data.images
      .filter((image) => inGroup(group, image.caption))
      .map((image) => ({ session, image })),
  );
}

/** "DSC02313.JPG" and "DSC02313" name the same photo. */
export function sameFile(file: string, name: string): boolean {
  return file.split(".")[0] === name.split(".")[0];
}
