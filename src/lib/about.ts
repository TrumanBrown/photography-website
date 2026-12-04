/**
 * Everything the page under the title screen says about me
 * (src/pages/index.astro, /#projects): my line, the three side projects and
 * the links. My phone number and personal email are left out on purpose: the
 * repo and the site are public, so contact goes through "Write to me".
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

/** The line over the side projects, in my own words. */
export const INTRO =
  "I try to keep the weekends busy and full of adventures. Typically, that's on a trail or the tides somewhere in the beautiful state of Washington. The other times, I'm building projects like this site.";

/** The line under Side projects on the title screen. */
export const PROJECTS_LINE = "This site, cozy videos and an LED flight radar";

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
      "I put cozy videos on the TV while I work from home, so I started making my own, exactly the way I like them. Each one is 10 hours of one calm place, animated in code.",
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

/** The cozy-vibe-vids upload shown beside it, played only when pressed. */
export const COZY_VIDEO = {
  youtubeId: "wBFn90W5qh4",
  title: "welcome home, critter. PNW friends in the rain",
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
