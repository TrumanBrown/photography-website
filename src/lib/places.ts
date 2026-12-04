import type { CollectionEntry } from "astro:content";

type Session = CollectionEntry<"sessions">;

/**
 * Group sessions by the place they were shot, so the archive has a way in
 * besides "newest first".
 *
 * The region is the last comma-separated part of a session's `location`, which
 * is written broadest-last ("Limón Province, Costa Rica" → Costa Rica,
 * "Eastern Washington" → Washington). That keeps the grouping driven by the
 * metadata rather than a hand-maintained list that drifts as sessions are added.
 */
export function regionOf(location: string): string | undefined {
  const last = location.split(",").pop()?.trim();
  if (!last) return undefined;
  // "Eastern Washington" and "Washington" should land in the same bucket.
  const words = last.split(/\s+/);
  const tail =
    words.length > 1 && /^(eastern|western|northern|southern)$/i.test(words[0])
      ? words.slice(1).join(" ")
      : last;
  return tail || undefined;
}

const US_STATES = new Set(
  (
    "alabama alaska arizona arkansas california colorado connecticut delaware " +
    "florida georgia hawaii idaho illinois indiana iowa kansas kentucky " +
    "louisiana maine maryland massachusetts michigan minnesota mississippi " +
    "missouri montana nebraska nevada new-hampshire new-jersey new-mexico " +
    "new-york north-carolina north-dakota ohio oklahoma oregon pennsylvania " +
    "rhode-island south-carolina south-dakota tennessee texas utah vermont " +
    "virginia washington west-virginia wisconsin wyoming"
  )
    .split(" ")
    .map((state) => state.replace(/-/g, " ")),
);
const UK = new Set(["scotland", "england", "wales", "northern ireland"]);

const names = (set: Set<string>) => new RegExp(`\\b(${[...set].join("|")})\\b`);
const IN_US = names(new Set([...US_STATES, "usa", "united states"]));
const IN_UK = names(new Set([...UK, "united kingdom"]));

/**
 * The country a session was in, from its region: one naming a US state
 * ("Central Oregon", "California and Arizona", "Washington coast") is the
 * United States, Scotland is the United Kingdom, and anything else is
 * already a country ("Tibet, China" is China).
 */
export function countryOf(location: string): string | undefined {
  const region = regionOf(location);
  if (!region) return undefined;
  const key = region.toLowerCase();
  if (IN_US.test(key)) return "United States";
  if (IN_UK.test(key)) return "United Kingdom";
  return region;
}

export function regionSlug(region: string): string {
  return region
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export type RegionGroup = {
  region: string;
  slug: string;
  sessions: Session[];
};

/**
 * Build one group per region, largest first. Regions with a single session are
 * dropped: a hub page listing one link adds a crawlable URL with no content of
 * its own, which is the thin-content pattern worth avoiding.
 */
export function groupByRegion(
  sessions: Session[],
  minSessions = 2,
): RegionGroup[] {
  const byRegion = new Map<string, Session[]>();
  for (const entry of sessions) {
    const region = regionOf(entry.data.location ?? "");
    if (!region) continue;
    const bucket = byRegion.get(region) ?? [];
    bucket.push(entry);
    byRegion.set(region, bucket);
  }

  return [...byRegion.entries()]
    .filter(([, list]) => list.length >= minSessions)
    .map(([region, list]) => ({
      region,
      slug: regionSlug(region),
      sessions: list,
    }))
    .sort(
      (a, b) =>
        b.sessions.length - a.sessions.length ||
        a.region.localeCompare(b.region),
    );
}

export function countLine(group: RegionGroup): string {
  const photos = group.sessions.reduce(
    (total, s) => total + s.data.images.length,
    0,
  );
  const sessionWord = group.sessions.length === 1 ? "session" : "sessions";
  const photoWord = photos === 1 ? "photograph" : "photographs";
  return `${group.sessions.length} ${sessionWord} · ${photos} ${photoWord}`;
}
