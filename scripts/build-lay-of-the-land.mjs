#!/usr/bin/env node
/**
 * Builds Lay of the land's rounds: famous landscapes drawn from real terrain,
 * each as what you'd see standing in front of it.
 *
 *   npm run build:lay-of-the-land                  draw what isn't drawn yet
 *   npm run build:lay-of-the-land -- --write       and write the rounds
 *   npm run build:lay-of-the-land -- fuji uluru    only these again
 *   npm run build:lay-of-the-land -- --sheets DIR  contact sheets to look at
 *
 * The places are scripts/lay-of-the-land-places.mjs. Each one's coordinates
 * are its English Wikipedia page's. The viewpoint is worked out: the builder
 * tries the ground round where you're meant to stand and keeps a spot the
 * thing really shows from, low and open. real-view.mjs draws it.
 *
 * Pictures go to public/lay-of-the-land/v<n>/ under names that don't say the
 * place, and what they are, with the order the days play them in, to
 * src/lib/hobbies/lay-of-the-land.json. The days keep the order they have and
 * new places go on the end (--deal starts them again, for before anyone's
 * played).
 *
 * LOOK AT EVERY PICTURE after a build. The land is right, but a place can be
 * dull from there, or face the wrong thing.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  UA,
  bearingTo,
  compass,
  dest,
  heights,
  kmBetween,
} from "./how-high-lib.mjs";
import { ATTRIBUTION, realView } from "./real-view.mjs";
import { seeded } from "./borders-lib.mjs";
import { PLACES } from "./lay-of-the-land-places.mjs";

/** Wider than any screen shows, so a wide one gets more to look at. */
const W = 600;
/** The middle this many are what the picture's framed by. */
const FRAME = 460;
const H = 230;
const HORIZON = 140;
const LIFT = 25;
const WORK = join(homedir(), ".cache/puzzles/lay-of-the-land");
mkdirSync(WORK, { recursive: true });

const args = process.argv.slice(2);
const si = args.indexOf("--sheets");
const sheets = si >= 0 ? args.splice(si, 2)[1] : null;
const only = args.filter((a) => !a.startsWith("--"));

/* ------------------------------------------------------- where things are */

const COORDS = join(WORK, "coords.json");
const coords = existsSync(COORDS)
  ? JSON.parse(readFileSync(COORDS, "utf8"))
  : {};
/** A page with no coordinates of its own usually has them on Wikidata. */
async function wikidataPin(qid) {
  if (!qid) return null;
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=P625&format=json`,
    { headers: { "User-Agent": UA } },
  );
  const v = (await res.json()).claims?.P625?.[0]?.mainsnak?.datavalue?.value;
  return v ? { lat: v.latitude, lon: v.longitude } : null;
}
async function locate(titles) {
  const need = [...new Set(titles)].filter((t) => !(t in coords));
  for (let i = 0; i < need.length; i += 40) {
    const part = need.slice(i, i + 40);
    const url = `https://en.wikipedia.org/w/api.php?${new URLSearchParams({
      action: "query",
      prop: "coordinates|info|pageprops",
      ppprop: "wikibase_item",
      inprop: "url",
      colimit: "max",
      redirects: "1",
      format: "json",
      formatversion: "2",
      titles: part.join("|"),
    })}`;
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`Wikipedia ${res.status}`);
    const { query } = await res.json();
    const to = new Map();
    for (const r of [...(query.normalized ?? []), ...(query.redirects ?? [])])
      to.set(r.from, r.to);
    const pages = new Map(query.pages.map((p) => [p.title, p]));
    for (const t of part) {
      let name = t;
      for (let k = 0; k < 3 && to.has(name); k++) name = to.get(name);
      const p = pages.get(name);
      const c =
        p?.coordinates?.[0] ?? (await wikidataPin(p?.pageprops?.wikibase_item));
      coords[t] = c
        ? { title: p.title, url: p.fullurl, lat: c.lat, lon: c.lon }
        : null;
    }
    writeFileSync(COORDS, JSON.stringify(coords, null, 1));
  }
}

/* -------------------------------------------------------- where to stand */

const drop = (km) => (km * 1000) ** 2 / (2 * 6371000 * 1.15);
const angle = (z, eyeH, km) =>
  (Math.atan2(z - drop(km) - eyeH, km * 1000) * 180) / Math.PI;
const zoomAt = (d) => (d < 4 ? 14 : d < 10 ? 13 : d < 22 ? 12 : 11);

/** The highest ground within `r` km of a page's pin, which is rarely right on the top. */
async function topOf(p, r) {
  const pts = [p];
  for (const k of [0.15, 0.3, 0.45, 0.6, 0.8, 1])
    for (let b = 0; b < 360; b += 20) pts.push(dest(p.lat, p.lon, b, r * k));
  const hs = await heights(pts, r > 1.5 ? 12 : 13);
  let i = 0;
  hs.forEach((h, k) => h > hs[i] && (i = k));
  return { ...pts[i], h: hs[i] };
}

async function stand(place) {
  const what = coords[place.what];
  if (!what) throw new Error(`no coordinates for ${place.what}`);
  const near = typeof place.from === "string" ? coords[place.from] : null;
  if (typeof place.from === "string" && !near)
    throw new Error(`no coordinates for ${place.from}`);
  const far = near ? kmBetween(near, what) : place.km;
  const top = await topOf(what, Math.min(1.2, far * 0.12));
  const eyes = [];
  if (near) {
    eyes.push(near);
    for (const r of place.fix ? [] : [0.4, 0.8, 1.4, 2.2])
      for (let b = 0; b < 360; b += 30)
        eyes.push(dest(near.lat, near.lon, b, r));
  } else
    for (let db = -24; db <= 24; db += 6)
      for (const k of [0.78, 0.88, 1, 1.12, 1.25])
        eyes.push(dest(what.lat, what.lon, place.from + db, far * k));
  const hs = await heights(eyes, 13);
  const low = Math.min(...hs.map((h) => Math.max(0, h)));
  let best = null;
  for (const [i, eye] of eyes.entries()) {
    const ground = Math.max(0, hs[i]);
    const eyeH = ground + LIFT;
    const km = kmBetween(eye, top);
    const bearing = bearingTo(eye, top);
    const own = angle(top.h, eyeH, km);
    // What stands in the way, and how much of a wall the first mile is.
    const ds = [];
    for (let d = 0.12; d < km * 0.93; d *= 1.06) ds.push(d);
    const between = await heights(
      ds.map((d) => dest(eye.lat, eye.lon, bearing, d)),
      zoomAt(km),
    );
    let block = -9;
    let wall = 0;
    ds.forEach((d, k) => {
      const a = angle(Math.max(0, between[k]), eyeH, d);
      block = Math.max(block, a);
      if (d < 1.6) wall = Math.max(wall, a);
    });
    const open = Math.min(own - block, 3);
    const sides = await heights(
      [-28, -20, -12, 12, 20, 28].flatMap((b) =>
        [0.2, 0.5, 1].map((d) => dest(eye.lat, eye.lon, bearing + b, d)),
      ),
      14,
    );
    sides.forEach((h, k) => {
      wall = Math.max(
        wall,
        angle(Math.max(0, h), eyeH, [0.2, 0.5, 1][k % 3]) * 0.85,
      );
    });
    const score =
      open * 4 -
      Math.max(0, wall - 1) * 1.3 -
      (5 * (ground - low)) / Math.max(120, top.h - low) -
      Math.abs(Math.log(km / far)) * 1.5;
    if (!best || score > best.score)
      best = { score, eye, ground, bearing, km, own, open: own - block, wall };
  }
  return { ...best, top, what };
}

/* ---------------------------------------------------------- the pictures */

async function draw(place) {
  const s = await stand(place);
  // About 88 pixels from the horizon to the top, by looking closer at what's
  // low and only then by stretching it: a shape people know can't take much.
  const span =
    place.span ?? Math.max(38, Math.min(64, (FRAME * s.own * 1.2) / 88));
  const perDeg = FRAME / span;
  const bearing = s.bearing + (place.turn ?? 0);
  const tall =
    place.tall ??
    Math.max(0.8, Math.min(1.4, 88 / perDeg / Math.max(2, s.own)));
  const v = await realView({
    eye: s.eye,
    ground: s.ground,
    bearing,
    W,
    H,
    span: W / perDeg,
    horizon: HORIZON,
    tall,
    lift: LIFT,
    trees: place.trees,
    bare: place.bare,
    grass: place.grass,
    snowline: place.snowline,
    despike: true,
  });
  const file = join(WORK, place.id);
  writeFileSync(`${file}.bin`, v.px);
  // The highest land in the middle of the picture, and the thing's own top.
  let high = H;
  for (let x = (W - FRAME) / 2; x < (W + FRAME) / 2; x++)
    for (let y = 0; y < high; y++) if (v.px[y * W + x] >> 5) high = y;
  let own = H;
  const mid = Math.round(W / 2 - (place.turn ?? 0) * perDeg);
  for (let x = mid - 4; x <= mid + 4; x++)
    for (let y = 0; y < own; y++) if (v.px[y * W + x] >> 5) own = y;
  const made = {
    id: place.id,
    high,
    y: own,
    kinds: v.kinds,
    lat: +s.top.lat.toFixed(4),
    lon: +s.top.lon.toFixed(4),
    eye: [+s.eye.lat.toFixed(4), +s.eye.lon.toFixed(4)],
    ground: Math.round(s.ground),
    km: +s.km.toFixed(1),
    facing: compass(bearing),
    span: Math.round(span),
    own: +s.own.toFixed(1),
    open: +s.open.toFixed(1),
    tall: +tall.toFixed(2),
    url: s.what.url,
  };
  writeFileSync(`${file}.json`, JSON.stringify(made));
  return made;
}

const wanted = PLACES.filter((p) => !only.length || only.includes(p.id));
await locate(
  PLACES.flatMap((p) => [
    p.what,
    ...(typeof p.from === "string" ? [p.from] : []),
  ]),
);
const lost = Object.entries(coords)
  .filter(([, c]) => !c)
  .map(([t]) => t);
if (lost.length) console.log("no coordinates:", lost.join(", "));
for (const place of wanted) {
  if (!only.length && existsSync(join(WORK, `${place.id}.json`))) continue;
  const t = Date.now();
  try {
    const m = await draw(place);
    console.log(
      `${place.id}: ${m.km} km, ${m.facing}, ${m.own}° up, ${m.open}° clear, ground ${m.ground} m, x${m.tall}, ${m.kinds.join(" ")}, ${((Date.now() - t) / 1000).toFixed(1)} s`,
    );
  } catch (e) {
    console.log(`${place.id}: FAILED ${String(e).slice(0, 200)}`);
  }
}

/* ------------------------------------------------------- contact sheets */

if (sheets) {
  const { paintKinds, mix, hex } =
    await import("../src/lib/hobbies/real-view.ts");
  mkdirSync(sheets, { recursive: true });
  const done = wanted.filter((p) => existsSync(join(WORK, `${p.id}.bin`)));
  const COLS = 3;
  const ROWS = 4;
  for (let n = 0; n * COLS * ROWS < done.length; n++) {
    const tiles = [];
    for (const [i, p] of done
      .slice(n * COLS * ROWS, (n + 1) * COLS * ROWS)
      .entries()) {
      const px = readFileSync(join(WORK, `${p.id}.bin`));
      const m = JSON.parse(readFileSync(join(WORK, `${p.id}.json`), "utf8"));
      const d = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) {
        const c = mix(hex("#5fa3e0"), hex("#cfe4f2"), Math.min(1, y / HORIZON));
        for (let x = 0; x < W; x++) d.set([...c, 255], (y * W + x) * 4);
      }
      paintKinds(px, 1, { W, H, d }, m.kinds, hex("#b9d3ea"), false);
      const left = (i % COLS) * (W + 8);
      const topY = Math.floor(i / COLS) * (H + 26);
      tiles.push({
        input: Buffer.from(d.buffer),
        raw: { width: W, height: H, channels: 4 },
        left,
        top: topY + 20,
      });
      tiles.push({
        input: Buffer.from(
          `<svg width="${W}" height="20"><text x="4" y="15" font-family="sans-serif" font-size="14" fill="#fff">${p.id} · ${m.km} km ${m.facing}</text></svg>`,
        ),
        left,
        top: topY,
      });
    }
    await sharp({
      create: {
        width: COLS * (W + 8),
        height: ROWS * (H + 26),
        channels: 3,
        background: "#222",
      },
    })
      .composite(tiles)
      .png()
      .toFile(join(sheets, `sheet-${n + 1}.png`));
  }
  console.log(
    `${done.length} on ${Math.ceil(done.length / COLS / ROWS)} sheets in ${sheets}`,
  );
}

/* ----------------------------------------------------------- the rounds */

if (args.includes("--write")) {
  const VERSION = 1;
  const DIR = `public/lay-of-the-land/v${VERSION}`;
  const FILE = "src/lib/hobbies/lay-of-the-land.json";
  /** The first week, picked by hand: ones most people know. */
  const FIRST = [
    "fuji",
    "table-mountain",
    "matterhorn",
    "uluru",
    "monument-valley",
    "kilimanjaro",
    "sugarloaf",
  ];
  const none = PLACES.filter((p) => !existsSync(join(WORK, `${p.id}.bin`)));
  if (none.length) {
    console.log(
      `not written: no picture yet for ${none.map((p) => p.id).join(", ")}`,
    );
    process.exit(1);
  }
  const codeOf = (id) =>
    createHash("sha1")
      .update(`lay-of-the-land:${id}`)
      .digest("hex")
      .slice(0, 10);
  mkdirSync(DIR, { recursive: true });
  const rounds = [];
  let bytes = 0;
  for (const p of PLACES.filter((x) => !x.plate)) {
    const m = JSON.parse(readFileSync(join(WORK, `${p.id}.json`), "utf8"));
    const webp = await sharp(readFileSync(join(WORK, `${p.id}.bin`)), {
      raw: { width: W, height: H, channels: 1 },
    })
      .webp({ lossless: true, effort: 6 })
      .toBuffer();
    bytes += webp.length;
    writeFileSync(join(DIR, `${codeOf(p.id)}.webp`), webp);
    rounds.push({
      id: codeOf(p.id),
      name: p.name ?? p.what.replace(/ \(.*\)$/, ""),
      where: p.where,
      part: p.part,
      at: [m.lon, m.lat],
      ft: Math.round((m.ground * 3.28084) / 10) * 10,
      mi: +(m.km * 0.621371).toFixed(1),
      facing: m.facing,
      kinds: m.kinds,
      high: m.high,
      y: m.y,
      url: m.url,
    });
  }
  const used = new Set(rounds.map((r) => `${r.id}.webp`));
  for (const f of readdirSync(DIR)) if (!used.has(f)) rmSync(join(DIR, f));

  // The days: no two on one continent running, and the continents spread out.
  const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : null;
  const kept = (
    old && !args.includes("--deal")
      ? old.daily.map((i) => old.rounds[i].id)
      : FIRST.map(codeOf)
  ).filter((id) => rounds.some((r) => r.id === id));
  const order = kept.map((id) => rounds.find((r) => r.id === id));
  const left = new Set(rounds.filter((r) => !kept.includes(r.id)));
  const rand = seeded(7);
  while (left.size) {
    const parts = {};
    for (const r of left) parts[r.part] = (parts[r.part] ?? 0) + 1;
    const back = (test) => {
      for (let i = 1; i <= order.length; i++)
        if (test(order[order.length - i])) return i;
      return 99;
    };
    let best = null;
    for (const r of left) {
      const price =
        rand() * 2 -
        (8 * parts[r.part]) / left.size +
        (back((x) => x.part === r.part) < 2 ? 12 : 0) +
        (back((x) => x.where === r.where) < 6 ? 6 : 0);
      if (!best || price < best.price) best = { r, price };
    }
    order.push(best.r);
    left.delete(best.r);
  }
  const text = JSON.stringify({
    v: VERSION,
    width: W,
    height: H,
    horizon: HORIZON,
    attribution: ATTRIBUTION,
    rounds,
    daily: order.map((r) => rounds.indexOf(r)),
  });
  writeFileSync(FILE, `${text.replace(/(\{"id":)/g, "\n$1")}\n`);
  console.log(
    `${rounds.length} rounds, ${(bytes / 1024 / 1024).toFixed(1)} MB of pictures`,
  );
}
