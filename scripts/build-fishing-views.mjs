/**
 * The real view from each water on the fishing page, for its bank.
 *
 *   node scripts/build-fishing-views.mjs [id ...]
 *
 * EYES says where each one is seen from. A lake is seen from the water a few
 * hundred metres off a wooded shore, found on the land cover map, so its own
 * shoreline and trees stand across the picture. A river is seen from the
 * middle of it with the ground nearer than 300 m left off, since the page
 * draws its far bank. Heights and land cover come from real-view.mjs.
 * Pictures go to public/fishing/v<n>/ and what's in them to
 * src/lib/hobbies/fishing-views.json. Look at every one after a rebuild.
 *
 * The small river isn't here: it has no view, on purpose.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { compass, dest, heights } from "./how-high-lib.mjs";
import { ATTRIBUTION, landCover, realView, skyline } from "./real-view.mjs";

const VERSION = 1;
const DIR = `public/fishing/v${VERSION}`;
const FILE = "src/lib/hobbies/fishing-views.json";
const W = 640;
const H = 100;
const HORIZON = 80;
const PER = 6.4; // pixels a degree
/** The column the page puts in the middle of what's across the water. */
const FOCUS = 320;
/** The tallest land that shows is drawn about this many pixels up. */
const TALL = 47;

/**
 * lat, lon: where from. look: which way (left out, the way with the best
 * skyline, or for a `shore` lake the nearest woods). river: leave the near
 * ground to the page. shore: move to this many km off the shore first.
 */
const EYES = {
  "lake-of-the-woods": { lat: 49.32, lon: -94.86, shore: 0.4, trees: "tree" },
  "lake-superior": { lat: 47.3125, lon: -91.2195, look: 42, trees: "tree" },
  "red-lake": { lat: 47.97, lon: -94.95, shore: 0.4, trees: "broadleaf" },
  "leech-lake": { lat: 47.12, lon: -94.4, shore: 0.4, trees: "tree" },
  winnibigoshish: { lat: 47.41, lon: -94.27, shore: 0.4, trees: "tree" },
  "mille-lacs": { lat: 46.16, lon: -93.72, shore: 0.4, trees: "broadleaf" },
  "lake-vermilion": { lat: 47.88, lon: -92.35, shore: 0.35, trees: "tree" },
  "rainy-lake": { lat: 48.61, lon: -93.1, shore: 0.35, trees: "tree" },
  "lake-minnetonka": { lat: 44.93, lon: -93.59, shore: 0.35 },
  "bde-maka-ska": { lat: 44.942, lon: -93.312, shore: 0.4 },
  "white-bear-lake": { lat: 45.075, lon: -92.98, shore: 0.4 },
  "forest-lake": { lat: 45.27, lon: -92.95, shore: 0.35 },
  "lake-waconia": { lat: 44.865, lon: -93.785, shore: 0.4 },
  "lake-pepin": { lat: 44.5, lon: -92.29 },
  "mississippi-river": { lat: 45.31, lon: -93.62, river: true },
  "minnesota-river": { lat: 44.52, lon: -93.9, river: true },
  "st-croix-river": { lat: 45.385, lon: -92.668, river: true, near: 0.13 },
  "columbia-river": { lat: 46.045, lon: -118.95, look: 190 },
  "snake-river": { lat: 46.585, lon: -118.21 },
  "yakima-river": { lat: 46.72, lon: -120.465, river: true, near: 0.13 },
  "skagit-river": { lat: 48.485, lon: -121.6, river: true, near: 0.16 },
  "snoqualmie-river": { lat: 47.522, lon: -121.785, look: 118, river: true },
  "cowlitz-river": { lat: 46.47, lon: -122.75, river: true },
  "spokane-river": { lat: 47.697, lon: -117.497, river: true, near: 0.13 },
  "lake-washington": { lat: 47.685, lon: -122.235, look: 160 },
  "lake-chelan": { lat: 47.872, lon: -120.17, look: 318 },
  "lake-roosevelt": { lat: 47.95, lon: -118.35 },
  "lake-wenatchee": { lat: 47.812, lon: -120.76, look: 288 },
  "potholes-reservoir": { lat: 46.985, lon: -119.3 },
  "moses-lake": { lat: 47.135, lon: -119.345, look: 330 },
  "puget-sound": { lat: 47.66, lon: -122.45, look: 284 },
  "hood-canal": { lat: 47.655, lon: -122.89, look: 272 },
  "sammamish-river": { lat: 47.71, lon: -122.143, river: true },
  "skykomish-river": { lat: 47.817, lon: -121.563, look: 200, river: true },
  "sauk-river": { lat: 48.262, lon: -121.588, look: 230, river: true },
  "trout-lake": { lat: 46.003, lon: -121.533, look: 6, river: true },
};

const only = process.argv.slice(2);
const old = existsSync(FILE)
  ? JSON.parse(readFileSync(FILE, "utf8")).views
  : {};
mkdirSync(DIR, { recursive: true });

const WET = 80;
const WOODS = 10;

/**
 * The nearest water to a point, by rings out to `far` km. A river too narrow
 * for the land cover map keeps the point it was given.
 */
async function toWater(p, far, river) {
  const ring = [p];
  for (let r = 0.03; r < far; r *= 1.2)
    for (let b = 0; b < 360; b += 12) ring.push(dest(p.lat, p.lon, b, r));
  const cls = await landCover(ring, 10);
  const i = cls.indexOf(WET);
  if (i < 0 && !river) throw new Error("no water near");
  return ring[Math.max(0, i)];
}

/** Off the nearest long wooded shore, looking at it a little aslant. */
async function offShore(p, back) {
  const steps = Array.from({ length: 160 }, (_, i) => 0.05 + i * 0.05);
  const pts = [];
  for (let b = 0; b < 360; b += 10)
    for (const d of steps) pts.push(dest(p.lat, p.lon, b, d));
  const cls = await landCover(pts, 20);
  let best = null;
  for (let k = 0; k < 36; k++) {
    const row = cls.subarray(k * steps.length, (k + 1) * steps.length);
    const land = row.findIndex((c, i) => c !== WET && row[i + 1] !== WET);
    if (land < 0 || steps[land] < back) continue;
    const woods =
      [...row.subarray(land, land + 8)].filter((c) => c === WOODS).length / 8;
    const score = woods * 3 - steps[land] / 6;
    if (!best || score > best.score)
      best = { score, bearing: k * 10, km: steps[land] };
  }
  if (!best) throw new Error("no shore");
  return {
    eye: dest(p.lat, p.lon, best.bearing, best.km - back),
    look: best.bearing + 14,
  };
}

/** The way with the best skyline. */
function best(sky) {
  let top = { score: -Infinity, bearing: 0 };
  for (let b = 0; b < 360; b += 2) {
    const degs = [];
    for (let k = -40; k <= 40; k += 2)
      degs.push(
        Math.max(-1, Math.min(14, sky[(((b * 2 + k) % 720) + 720) % 720].deg)),
      );
    const mean = degs.reduce((x, y) => x + y) / degs.length;
    const rough = Math.sqrt(
      degs.reduce((x, y) => x + (y - mean) ** 2, 0) / degs.length,
    );
    const score = Math.min(7, mean) * 0.6 + rough;
    if (score > top.score) top = { score, bearing: b };
  }
  return top.bearing;
}

const views = { ...old };
for (const [id, e] of Object.entries(EYES)) {
  if (only.length && !only.includes(id)) continue;
  let eye = await toWater(e, e.river ? 0.8 : 9, e.river);
  let look = e.look;
  if (e.shore) ({ eye, look } = await offShore(eye, e.shore));
  if (e.look != null) look = e.look;
  const [ground] = await heights([eye], 14);
  const lift = e.river ? 8 : 5;
  const near = e.near ?? (e.river ? 0.3 : 0.05);
  const sky = await skyline(eye, ground + lift, e.river ? 0.4 : 0.3);
  look ??= best(sky);
  let top = 1;
  for (let k = -50; k <= 50; k++)
    top = Math.max(
      top,
      sky[(((Math.round(look) * 2 + k) % 720) + 720) % 720].deg,
    );
  // Trees across a lake stand higher than the ground the skyline knows.
  if (e.shore) top = Math.max(top, 2.6);
  const tall = Math.max(0.55, Math.min(2.4, TALL / PER / top));
  const v = await realView({
    eye,
    ground,
    bearing: look + (W / 2 - FOCUS) / PER,
    W,
    H,
    span: W / PER,
    horizon: HORIZON,
    tall,
    lift,
    near,
    trees: e.trees,
  });
  const file = await sharp(Buffer.from(v.px), {
    raw: { width: W, height: H, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  writeFileSync(join(DIR, `${id}.webp`), file);
  views[id] = { kinds: v.kinds, facing: compass(((look % 360) + 360) % 360) };
  console.log(
    `${id}: ${compass(((look % 360) + 360) % 360)} from ${eye.lat.toFixed(3)},${eye.lon.toFixed(3)}, top ${top.toFixed(1)} deg x${tall.toFixed(2)}, ${v.kinds.join(" ")}, ${(file.length / 1024).toFixed(0)} KB`,
  );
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
}
