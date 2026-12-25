/**
 * The real view from each of How high's daily spots, for the answer.
 *
 *   node scripts/build-how-high-views.mjs [id ...] [--preview <dir>]
 *
 * For each spot it works out the skyline all the way round, finds the named
 * summits (Wikidata, with an English Wikipedia page) that stand on it, looks
 * the way that shows the best known of them, and draws what's there
 * (real-view.mjs). Pictures go to public/how-high/<v>/ under names that
 * don't say the place, and what they are to src/lib/hobbies/how-high-views.json.
 *
 * Every daily spot has one. Look at every picture after a rebuild: LOOK turns
 * a spot that faces a hillside, and NAMES fixes or drops a label.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { compass, heights, wikidata } from "./how-high-lib.mjs";
import { ATTRIBUTION, realView, skyline, summitsInView } from "./real-view.mjs";

const VERSION = 1;
const DIR = `public/how-high/v${VERSION}`;
const FILE = "src/lib/hobbies/how-high-views.json";
const W = 920;
const H = 430;
const PER = 6.4; // pixels a degree
const HORIZON = 205;
/** The column the page puts in the middle of the stage: the rest runs on under its panels. */
const FOCUS = 250;
/** How far either side of it shows on a laptop, degrees. */
const SHOWS = 16;
const LIFT = 25;

/** A way to look, where the builder's own pick was dull or blocked. */
const LOOK = {
  gornergrat: 263,
  "summit-lake": 205,
  "grand-canyon-village": 5,
  sitka: 60,
};
/**
 * Which trees, where the climate's guess is wrong ("tree" is a conifer). The
 * guess goes by warmth alone, so a desert town's street trees came out as a
 * leafy wood: these get small, dusty ones instead. They're the warm spots
 * with under 380 mm of rain a year (NASA POWER's climatology), and Windhoek,
 * whose hills are thorn trees.
 */
const TREES = {
  yosemite: "tree",
  ...Object.fromEntries(
    [
      "furnace-creek",
      "paradise-nevada",
      "morongo-valley",
      "arona",
      "scottsdale",
      "el-paso",
      "tijuana",
      "riverside",
      "carlsbad",
      "tucson",
      "long-beach",
      "alpine",
      "ramat-gan",
      "patagonia",
      "windhoek",
    ].map((id) => [id, "mesquite"]),
  ),
};
/** What a summit is called here, or null for a thing that isn't one. */
const NAMES = {
  "Temple Mount": null,
  "Valles Caldera": null,
  "Iron Hill, Delaware": "Iron Hill",
  Viso: "Monte Viso",
  "Cotopaxi volcano": "Cotopaxi",
};

const args = process.argv.slice(2);
const pi = args.indexOf("--preview");
const preview = pi >= 0 ? args.splice(pi, 2)[1] : null;
const { rounds } = JSON.parse(
  readFileSync("src/lib/hobbies/how-high.json", "utf8"),
);
const old = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf8")).views
  : {};
mkdirSync(DIR, { recursive: true });

const turn = (a, b) => ((a - b + 540) % 360) - 180;
const worth = (p) => p.links ** 0.6 * Math.max(0.2, p.deg) ** 0.4;

/** The way to look: at the best known summit, with another beside it if there's one, not into the hill next to you. */
function look(sky, peaks) {
  let best = { score: -Infinity, bearing: 0 };
  for (let b = 0; b < 360; b += 1) {
    const seen = peaks
      .map((p) => ({ p, off: Math.abs(turn(p.bearing, b)) }))
      .filter((v) => v.off < SHOWS - 4)
      .map((v) => worth(v.p) * (1 - (v.off / SHOWS) * 0.45))
      .sort((x, y) => y - x);
    const cols = [];
    for (let k = -SHOWS * 2; k <= SHOWS * 2; k += 2)
      cols.push(sky[(((b * 2 + k) % 720) + 720) % 720]);
    const wall =
      cols.filter((c) => c.km < 1.2 && c.deg > 9).length / cols.length;
    const degs = cols.map((c) => Math.min(16, Math.max(-1, c.deg)));
    const mean = degs.reduce((x, y) => x + y) / degs.length;
    const rough = Math.sqrt(
      degs.reduce((x, y) => x + (y - mean) ** 2, 0) / degs.length,
    );
    const score =
      (seen[0] ?? 0) +
      0.3 * (seen[1] ?? 0) +
      rough +
      Math.min(6, mean) * 0.5 -
      wall * 18;
    if (score > best.score) best = { score, bearing: b };
  }
  return best.bearing;
}

const views = {};
for (const r of rounds) {
  if (args.length && !args.includes(r.id)) {
    if (old[r.id]) views[r.id] = old[r.id];
    continue;
  }
  const eye = { lat: r.lat, lon: r.lon };
  const [ground] = await heights([eye], 14);
  const eyeH = ground + LIFT;
  const sky = await skyline(eye, eyeH);
  const peaks = await summitsInView(eye, eyeH, sky);
  const bearing = LOOK[r.id] ?? look(sky, peaks);
  const inView = peaks
    .filter((p) => Math.abs(turn(p.bearing, bearing)) < SHOWS)
    .sort((a, b) => worth(b) - worth(a));
  // The tallest land that shows is drawn about 95 pixels up.
  let top = 2;
  for (let k = -SHOWS * 2; k <= SHOWS * 2; k++)
    top = Math.max(top, sky[(((bearing * 2 + k) % 720) + 720) % 720].deg);
  const tall = Math.max(0.7, Math.min(1.7, 95 / PER / top));
  const centre = bearing + (W / 2 - FOCUS) / PER;
  const v = await realView({
    eye,
    ground,
    bearing: centre,
    W,
    H,
    span: W / PER,
    horizon: HORIZON,
    tall,
    lift: LIFT,
    trees: TREES[r.id],
  });
  const named = [];
  for (const p of inView) {
    const x = Math.round(FOCUS + turn(p.bearing, bearing) * PER);
    if (named.length > 1 || named.some((n) => Math.abs(n.x - x) < 55)) continue;
    const w = await wikidata(p.qid);
    const name = w.name in NAMES ? NAMES[w.name] : w.name;
    if (w.m == null || !name) continue;
    // Its top as drawn: the highest land within a few columns of it.
    let at = [x, H];
    for (let dx = -5; dx <= 5; dx++)
      for (let y = 0; y < H; y++)
        if (v.px[y * W + x + dx] >> 5) {
          if (y < at[1]) at = [x + dx, y];
          break;
        }
    // Something nearer stands in front of it: no label on the wrong hill.
    if (Math.abs(at[1] - v.rowOf(p.top, p.km)) > 6) continue;
    named.push({
      name,
      ft:
        (r.peak?.name === w.name ? r.peak.ft : w.ft) ??
        Math.round((w.m * 3.28084) / 10) * 10,
      x: at[0],
      y: at[1],
      src: w.source,
    });
  }
  const id = createHash("sha1")
    .update(`how-high-view:${r.id}`)
    .digest("hex")
    .slice(0, 10);
  const png = await sharp(Buffer.from(v.px), {
    raw: { width: W, height: H, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  writeFileSync(join(DIR, `${id}.webp`), png);
  views[r.id] = {
    id,
    facing: compass(bearing),
    kinds: v.kinds,
    tall: +tall.toFixed(2),
    top: +top.toFixed(1),
    peaks: named,
  };
  console.log(
    `${r.id}: ${compass(bearing)}, x${tall.toFixed(2)}, ${named.map((n) => `${n.name} ${n.ft}`).join(", ") || "no summit"}, ${v.kinds.join(" ")}, ${(png.length / 1024).toFixed(0)} KB`,
  );
  if (preview) {
    mkdirSync(preview, { recursive: true });
    writeFileSync(join(preview, `${r.id}.bin`), v.px);
  }
}
for (const [id, v] of Object.entries(old))
  if (!views[id]) rmSync(join(DIR, `${v.id}.webp`), { force: true });
writeFileSync(
  FILE,
  JSON.stringify({
    v: VERSION,
    width: W,
    height: H,
    horizon: HORIZON,
    focus: FOCUS,
    attribution: ATTRIBUTION,
    views,
  }) + "\n",
);
console.log(`${Object.keys(views).length} views`);
