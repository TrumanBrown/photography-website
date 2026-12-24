/**
 * Where each captioned species sits in iNaturalist's tree, for the kinds the
 * archive's search knows (kinds.ts). species-tree.json has every species up
 * to December 24, 2026. One a newer session brings in is looked up while the
 * site builds and kept in Astro's cache folder, which CI saves between
 * builds, so nobody has to add it by hand.
 * If iNaturalist doesn't answer, the photo is still found by its caption.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import baked from "./species-tree.json";

const API = "https://api.inaturalist.org/v1/taxa";
const HEADERS = {
  Accept: "application/json",
  "User-Agent": "trumanbrown.com site build (+https://trumanbrown.com)",
};
/** iNaturalist asks for one request a second. */
const GAP_MS = 1100;
/** Most new species looked up in one build; the next build does the rest. */
const PER_BUILD = 40;
const CACHE = ".cache/astro/species-tree.json";

export type Trees = Record<string, string>;

interface Taxon {
  name?: string;
  is_active?: boolean;
  ancestor_ids?: number[];
}

/** The scientific name in a caption: "Snowcap (Microchera albocoronata), Bijagua". */
export function scientificName(caption: string | undefined): string {
  return /\(([A-Z][^()]+)\)/.exec(caption ?? "")?.[1].trim() ?? "";
}

/** "1/2/355675/20978/26718" as ids, root first and the species last. */
export const treeIds = (tree: string | undefined): number[] =>
  tree ? tree.split("/").map(Number) : [];

/** The one with exactly this name, the current one if it has been moved. */
export function pickTaxon(results: Taxon[], name: string): string {
  const same = results.filter((taxon) => taxon.name === name);
  const taxon = same.find((t) => t.is_active) ?? same[0];
  // 48460 is Life, over everything.
  return (taxon?.ancestor_ids ?? []).filter((id) => id !== 48460).join("/");
}

/** Each name's branch, stopping at the first request that fails. */
export async function lookUp(
  names: string[],
  { fetchFn = fetch, gapMs = GAP_MS } = {},
): Promise<Trees> {
  const trees: Trees = {};
  for (const [i, name] of names.entries()) {
    if (i) await new Promise((done) => setTimeout(done, gapMs));
    const url = `${API}?q=${encodeURIComponent(name)}&per_page=30`;
    try {
      const res = await fetchFn(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { results = [] } = (await res.json()) as { results?: Taxon[] };
      // Kept even when it isn't there, so it isn't asked for every build.
      trees[name] = pickTaxon(results, name);
    } catch (error) {
      console.warn(
        `[find] iNaturalist: ${(error as Error).message}. ${names.length - i} species wait for the next build.`,
      );
      break;
    }
  }
  return trees;
}

export async function speciesTrees(names: Iterable<string>): Promise<Trees> {
  let cached: Trees = {};
  try {
    cached = JSON.parse(await readFile(CACHE, "utf8"));
  } catch {
    /* nothing kept yet */
  }
  const trees: Trees = { ...cached, ...(baked as Trees) };
  const missing = [...new Set(names)].filter(
    (name) => name && !(name in trees),
  );
  if (!missing.length) return trees;
  const fresh = await lookUp(missing.slice(0, PER_BUILD));
  try {
    await mkdir(dirname(CACHE), { recursive: true });
    await writeFile(CACHE, JSON.stringify({ ...cached, ...fresh }));
  } catch (error) {
    console.warn(`[find] species not kept: ${(error as Error).message}`);
  }
  return { ...trees, ...fresh };
}
