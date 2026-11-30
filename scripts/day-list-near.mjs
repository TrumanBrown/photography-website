#!/usr/bin/env node
/**
 * Countries and states (Natural Earth admin-1, with each one's country) that
 * come within about 100 km of a place's box. A species named for one of
 * them gives the answer away as surely as one named for the place: the
 * Bhutan laughingthrush showed "Bhutan" on Eaglenest's list, about 25 km
 * from the border (audit 4, 2026-11-30). build-day-list.mjs stores the
 * names on each new round as `near`, and day-list.test.ts fails while any
 * of them still shows on a card, so the word goes into day-list-names.ts.
 *
 *   node scripts/day-list-near.mjs [--extra]   list cards in the built set
 *                                              that name a neighbour
 *
 * Needs .cache/natural-earth/ne_10m_admin_1_states_provinces.geojson, which
 * build-day-list-borders.mjs downloads. Without it the names are skipped.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(
  root,
  ".cache/natural-earth/ne_10m_admin_1_states_provinces.geojson",
);
export const NEAR_KM = 100;
/**
 * Admin-1 names that are only a compass word or a kind of place (Zambia's
 * Southern Province, Kenya's Coast), which name a direction, not where.
 */
const GENERIC = new Set(
  "Central Coast Eastern Northern North Southern South Western West Island Islands Lake Lakes Mountain Mountains River Valley Capital Upper Lower".split(
    " ",
  ),
);

let shapes = null;
function load() {
  if (shapes) return shapes;
  if (!existsSync(FILE)) return (shapes = []);
  const data = JSON.parse(readFileSync(FILE, "utf8"));
  shapes = data.features.map((f) => {
    const pts = [];
    const walk = (c) =>
      typeof c[0] === "number" ? pts.push(c) : c.forEach(walk);
    walk(f.geometry?.coordinates ?? []);
    let w = 180,
      e = -180,
      s = 90,
      n = -90;
    for (const [x, y] of pts) {
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    }
    return {
      state: f.properties.name || "",
      country: f.properties.admin || "",
      box: { w, e, s, n },
      pts,
    };
  });
  return shapes;
}

/** Km from a point to the nearest point of a box, 0 inside it. */
function kmToBox(x, y, b) {
  const cx = Math.min(b.e, Math.max(b.w, x));
  const cy = Math.min(b.n, Math.max(b.s, y));
  const r = Math.PI / 180;
  const h =
    Math.sin(((cy - y) * r) / 2) ** 2 +
    Math.cos(y * r) * Math.cos(cy * r) * Math.sin(((cx - x) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** State and country names within NEAR_KM of the box, sorted. */
export function nearNames(bbox) {
  const pad = NEAR_KM / 111 + 0.2;
  const lonPad =
    pad / Math.max(0.2, Math.cos(((bbox.s + bbox.n) / 2) * (Math.PI / 180)));
  const out = new Set();
  for (const s of load()) {
    if (
      s.box.e < bbox.w - lonPad ||
      s.box.w > bbox.e + lonPad ||
      s.box.n < bbox.s - pad ||
      s.box.s > bbox.n + pad
    )
      continue;
    if (s.pts.some(([x, y]) => kmToBox(x, y, bbox) <= NEAR_KM)) {
      for (const name of [s.state, s.country]) {
        if (name && !GENERIC.has(name)) out.add(name);
      }
    }
  }
  return [...out].sort();
}

/** The names a species' name contains, with simple demonyms (Bhutanese). */
export function namedIn(speciesName, names) {
  const words = speciesName.toLowerCase();
  return names.filter((n) => {
    const base = n.toLowerCase();
    return [base, `${base}n`, `${base}an`, `${base}ian`, `${base}ese`].some(
      (form) =>
        new RegExp(
          `(^|[^\\p{L}])${form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`,
          "u",
        ).test(words),
    );
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const extra = process.argv.includes("--extra");
  const set = JSON.parse(
    readFileSync(
      join(
        root,
        "src/lib/hobbies",
        extra ? "day-list-extra.json" : "day-list.json",
      ),
      "utf8",
    ),
  );
  if (!load().length) console.warn(`No ${FILE}, so nothing to check.`);
  set.rounds.forEach((r, i) => {
    const names = nearNames(r.bbox);
    for (const c of r.clues) {
      const hit = namedIn(c.name, names);
      if (hit.length)
        console.log(`${i + 1} ${r.name}: ${c.name} names ${hit.join(", ")}`);
    }
  });
}
