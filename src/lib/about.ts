/**
 * Everything About me says (src/components/about/AboutSheet.astro, the page
 * under the title screen at /#about): the camera and lenses, the notes, the
 * three side projects and the links. My favorite animals are in animals.ts.
 * My phone number and personal email are left out on purpose: the repo and
 * the site are public, so contact goes through "Write to me".
 */

export interface Project {
  name: string;
  /** The repository under github.com/TrumanBrown. */
  repo: string;
  lang: string;
  /** "YYYY-MM", when I started it. */
  since: string;
  blurb: string;
  /** Which live piece sits beside it on the page. */
  media: "site" | "video" | "radar";
}

/** The line under About me on the title screen. */
export const ABOUT_LINE = "My camera, favorite animals and side projects";

export const HOME = "Seattle, Washington";

/** My iNaturalist account, for the species count on About me. */
export const INATURALIST_USER = "trumanbrown";

/** My camera, as the photos' EXIF names it. */
export const CAMERA = { name: "Sony a6700", exif: "ILCE-6700" };
/** The camera before it, named in the line under the lenses. */
export const FIRST_CAMERA = { name: "Sony ZV-E10", exif: "ZV-E10" };

export interface Lens {
  /** The model in camera.ts. */
  id: "18-135" | "90" | "70-350";
  /** On the lens's key. */
  short: string;
  /** As the photos' EXIF names it, which is how its photos are counted. */
  exif: string;
}

export const LENSES: Lens[] = [
  { id: "18-135", short: "18-135mm", exif: "E 18-135mm F3.5-5.6 OSS" },
  { id: "90", short: "90mm macro", exif: "FE 90mm F2.8 Macro G OSS" },
  { id: "70-350", short: "70-350mm", exif: "E 70-350mm F4.5-6.3 G OSS" },
];

/**
 * Notes under the camera. The spark bird is the first paragraph of the story
 * on the birding page (src/content/hobbies/birding.json), read from there so
 * the words stay the same in both places.
 */
export const SALAMANDER_NOTE =
  "I grew up searching for tiger salamanders in Minnesota as a kid, then didn't touch herping for years. Moving to Washington and seeing all the salamanders here is what got me back into it.";

export const LINKS = [
  { label: "GitHub", href: "https://github.com/TrumanBrown" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/trumanbrown/" },
  {
    label: "iNaturalist",
    href: "https://www.inaturalist.org/people/trumanbrown",
  },
] as const;

/** The three side projects pinned on my GitHub, in the order shown. */
export const PROJECTS: Project[] = [
  {
    name: "trumanbrown.com",
    repo: "photography-website",
    lang: "TypeScript",
    since: "2026-06",
    media: "site",
    blurb:
      "I wanted a place to share my photos at full res with friends and family, and to get coding again. It also pulls the species from my iNaturalist and runs my Instagram posts.",
  },
  {
    name: "cozy-vibe-vids",
    repo: "cozy-vibe-vids-public",
    lang: "Python",
    since: "2026-10",
    media: "video",
    blurb:
      "I put cozy videos on the TV while I work from home, so I started making my own. My code generates a whole Minecraft world, builds a railway through it with towns and a castle along the way, then records the train going around it in the game. The cozy rooms are paintings I animate in code.",
  },
  {
    name: "balcFlights-LED",
    repo: "balcFlights-LED",
    lang: "Python",
    since: "2026-08",
    media: "radar",
    blurb:
      "A 64×64 LED panel that shows the planes flying over Seattle. The radar here is the same one, running in your browser.",
  },
];

/** The newest cozy-vibe-vids upload, shown beside it and played only when pressed. */
export const COZY_VIDEO = {
  youtubeId: "_9GOToPG_aQ",
  title: "Calm train ride through my Minecraft kingdom",
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "2025-09" → "Sep 2025". */
export function monthLabel(ym: string): string {
  const [year, month] = ym.split("-");
  const name = MONTHS[Number(month) - 1];
  if (!name || !/^\d{4}$/.test(year ?? "")) {
    throw new Error(`Not a YYYY-MM month: ${ym}`);
  }
  return `${name} ${year}`;
}
