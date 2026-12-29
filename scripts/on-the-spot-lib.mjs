/**
 * What On the spot's builder reads and checks its places with: the list
 * itself, Wikipedia and Wikidata (kept in a cache outside the checkout), and
 * Natural Earth's countries and states.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { UA } from "./how-high-lib.mjs";

export const CACHE =
  process.env.OTS_CACHE ?? join(homedir(), ".cache/puzzles/on-the-spot");
mkdirSync(CACHE, { recursive: true });

const RAD = Math.PI / 180;
export const MI_PER_KM = 0.621371;

/** Miles between two [lon, lat] points. */
export function milesBetween(a, b) {
  const h =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) *
      Math.cos(b[1] * RAD) *
      Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h))) * MI_PER_KM;
}

/* -------------------------------------------------------------- the list */

export const KINDS = [
  "city",
  "landmark",
  "nature",
  "history",
  "science",
  "sport",
  "music",
  "film",
  "food",
];

/**
 * One place a line: article | kind | name | where | fact | question | source.
 * The article is the place's own on English Wikipedia, which its coordinates
 * come from. The question is only there when it isn't "Where is <name>?", and
 * the source when the fact is in another article.
 */
export function readPlaces(file) {
  return readFileSync(file, "utf8")
    .split("\n")
    .map((line, i) => ({ line: line.trim(), n: i + 1 }))
    .filter(({ line }) => line && !line.startsWith("#"))
    .map(({ line, n }) => {
      const [article, kind, name, where, fact, ask, source, ...rest] = line
        .split("|")
        .map((s) => s.trim());
      if (!fact || rest.length) throw new Error(`line ${n}: ${line}`);
      return {
        n,
        article,
        kind,
        name,
        where,
        fact,
        ask: ask || null,
        source: source || article,
      };
    });
}

/* ----------------------------------------------------------- the sources */

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url, gap = 250) {
  for (let i = 0; ; i++) {
    await sleep(gap);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return await res.json();
      if (res.status === 404) return null;
      if (i > 5) throw new Error(`${res.status} ${url}`);
    } catch (error) {
      if (i > 5) throw error;
    }
    await sleep(2000 * (i + 1));
  }
}

function store(name) {
  const path = join(CACHE, `${name}.json`);
  const data = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
  return {
    data,
    save: () => writeFileSync(path, JSON.stringify(data)),
  };
}

const chunks = (list, n) =>
  Array.from({ length: Math.ceil(list.length / n) }, (_, i) =>
    list.slice(i * n, i * n + n),
  );

const WIKI = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2";

/** Each article's own title, coordinates and Wikidata item. */
export async function wikiPages(titles) {
  const { data, save } = store("wiki");
  for (const some of chunks(
    titles.filter((t) => !data[t]),
    40,
  )) {
    const got = await getJson(
      `${WIKI}&action=query&redirects=1&prop=coordinates|pageprops&coprimary=primary&colimit=max&ppprop=wikibase_item|disambiguation&titles=${encodeURIComponent(some.join("|"))}`,
    );
    const q = got.query;
    const step = (t) =>
      q.normalized?.find((r) => r.from === t)?.to ??
      q.redirects?.find((r) => r.from === t)?.to;
    for (const t of some) {
      let title = t;
      for (let i = 0, to; i < 4 && (to = step(title)); i++) title = to;
      const page = q.pages.find((p) => p.title === title);
      const c = page?.coordinates?.[0];
      data[t] =
        !page || page.missing
          ? { missing: true }
          : {
              title: page.title,
              at: c ? [c.lon, c.lat] : null,
              item: page.pageprops?.wikibase_item ?? null,
              many: page.pageprops?.disambiguation !== undefined,
            };
    }
    save();
  }
  return data;
}

/** Each Wikidata item's coordinates, countries and number of Wikipedias. */
export async function wikidata(items) {
  const { data, save } = store("wikidata");
  for (const some of chunks(
    items.filter((id) => id && !data[id]),
    40,
  )) {
    const got = await getJson(
      `https://www.wikidata.org/w/api.php?format=json&action=wbgetentities&props=claims|sitelinks&ids=${some.join("|")}`,
      600,
    );
    for (const id of some) {
      const e = got.entities[id];
      const best = (p) => {
        const all = (e?.claims?.[p] ?? []).filter(
          (c) => c.rank !== "deprecated" && c.mainsnak.datavalue,
        );
        const top = all.filter((c) => c.rank === "preferred");
        return (top.length ? top : all).map((c) => c.mainsnak.datavalue.value);
      };
      data[id] = {
        at: best("P625")
          .filter((v) => v.globe?.endsWith("/Q2"))
          .map((v) => [v.longitude, v.latitude]),
        country: best("P17").map((v) => v.id),
        wikis: Object.keys(e?.sitelinks ?? {}).filter(
          (k) => k.endsWith("wiki") && !/^(commons|species|meta)/.test(k),
        ).length,
      };
    }
    save();
  }
  return data;
}

/** Views a month on English Wikipedia, over the last year. */
export async function pageviews(titles) {
  const { data, save } = store("views");
  let n = 0;
  for (const t of titles.filter((x) => data[x] === undefined)) {
    const got = await getJson(
      `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(t.replaceAll(" ", "_"))}/monthly/20251201/20261130`,
      90,
    );
    const items = got?.items ?? [];
    data[t] = items.length
      ? Math.round(items.reduce((s, x) => s + x.views, 0) / items.length)
      : 0;
    if (++n % 50 === 0) save();
  }
  save();
  return data;
}

/** An article's whole text, for checking what's said about it. */
export async function articleText(title) {
  const dir = join(CACHE, "text");
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${encodeURIComponent(title).slice(0, 180)}.txt`);
  if (existsSync(path)) return readFileSync(path, "utf8");
  const got = await getJson(
    `${WIKI}&action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(title)}`,
    200,
  );
  const text = got.query.pages[0].extract ?? "";
  writeFileSync(path, text);
  return text;
}
