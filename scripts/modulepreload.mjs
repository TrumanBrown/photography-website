/**
 * Lists every script a page's module scripts import in that page's <head>, as
 * <link rel="modulepreload">, so the browser fetches them all at once.
 *
 * Without it the browser learns what a script imports only once that script
 * has arrived, so a page's scripts load in rounds: four on Narrow nature,
 * which held its opening reveal about 85 ms on the live site (2026-12-17).
 * Only static imports are listed. A dynamic import() stays lazy, as its
 * author meant (the About me camera's three.js, the hobby scenes). A page can
 * still ask for one early: data-chunk="camera3d" becomes the built chunk's
 * address, and the page's script preloads it when it's about to be needed.
 *
 * Runs at the end of `astro build` (the integration in astro.config.mjs).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const STATIC_IMPORT =
  /(?:^|[;}\s/])(?:import|export)\s*(?:[\w$*{}\s,]*?\s*from\s*)?["']\.\/([\w.-]+\.js)["']/g;
const MODULE_SCRIPT = /<script type="module" src="\/_astro\/([\w.-]+\.js)"/g;

/** The chunks a built chunk imports statically, by file name. */
export function chunkImports(code) {
  return [...new Set([...code.matchAll(STATIC_IMPORT)].map((m) => m[1]))];
}

/** Everything the entries import, directly or not, in the order found. */
export function preloadsFor(entries, importsOf) {
  const seen = new Set(entries);
  const found = [];
  const queue = [...entries];
  while (queue.length) {
    for (const dep of importsOf(queue.shift())) {
      if (seen.has(dep)) continue;
      seen.add(dep);
      found.push(dep);
      queue.push(dep);
    }
  }
  return found;
}

/** The page with a modulepreload for each script its scripts import. */
export function addPreloads(html, importsOf) {
  const entries = [...html.matchAll(MODULE_SCRIPT)].map((m) => m[1]);
  const deps = preloadsFor(entries, importsOf).filter(
    (dep) => !html.includes(`"/_astro/${dep}"`),
  );
  if (!deps.length || !html.includes("</head>")) return html;
  const links = deps
    .map((dep) => `<link rel="modulepreload" href="/_astro/${dep}">`)
    .join("");
  return html.replace("</head>", `${links}</head>`);
}

const CHUNK_REF = /\bdata-chunk="([\w-]+)"/g;

/** Each data-chunk="name" made the address of the one built chunk by that name. */
export function addChunkRefs(html, files) {
  return html.replace(CHUNK_REF, (whole, name) => {
    const found = files.filter(
      (f) => f.startsWith(`${name}.`) && f.endsWith(".js"),
    );
    return found.length === 1 ? `data-chunk="/_astro/${found[0]}"` : whole;
  });
}

function* htmlFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(path);
    else if (entry.name.endsWith(".html")) yield path;
  }
}

/** Add the preloads to every page in a built site. */
export function addModulePreloads(dist) {
  const cache = new Map();
  const importsOf = (name) => {
    if (!cache.has(name)) {
      let code = "";
      try {
        code = readFileSync(join(dist, "_astro", name), "utf8");
      } catch {
        // Not a file here: nothing to follow.
      }
      cache.set(name, chunkImports(code));
    }
    return cache.get(name);
  };
  let files = [];
  try {
    files = readdirSync(join(dist, "_astro"));
  } catch {
    // No scripts built: nothing to point at.
  }
  let pages = 0;
  for (const file of htmlFiles(dist)) {
    const html = readFileSync(file, "utf8");
    const next = addChunkRefs(addPreloads(html, importsOf), files);
    if (next === html) continue;
    writeFileSync(file, next);
    pages++;
  }
  return pages;
}
