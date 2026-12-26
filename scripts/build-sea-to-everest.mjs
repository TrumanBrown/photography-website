/**
 * The land behind Sea to Everest (/hobbies/sea-to-everest/): thirteen real
 * views, each from a real spot at about the height you've climbed to, drawn
 * by real-view.mjs. Each view is cut into layers by distance, so near land
 * can slide past far land as you climb the way it does for real.
 *
 * Writes public/sea-to-everest/v1/<view>-<layer>.webp (a byte a pixel, what
 * the ground is, how lit and how far off) and
 * src/lib/everest/views.json.
 *
 *   node scripts/build-sea-to-everest.mjs            every view
 *   node scripts/build-sea-to-everest.mjs shore rongbuk
 *   node scripts/build-sea-to-everest.mjs --sheet    also a contact sheet
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { realView } from "./real-view.mjs";

/** Pixels across and down a layer, and the row the horizon sits on. */
const W = 820;
const H = 640;
const HORIZON = 300;
const SPAN = 64;
const FT = 0.3048;

const OUT = new URL("../public/sea-to-everest/v1/", import.meta.url).pathname;
const JSON_AT = new URL("../src/lib/everest/views.json", import.meta.url)
  .pathname;
const SHEET = join(homedir(), ".cache/sea-to-everest");

/**
 * `at` the spot, `eye` the height in feet the picture is drawn from (the
 * middle of the stretch of the climb it's behind), `look` the bearing and
 * `cuts` the distances in km where one layer ends and the next starts.
 */
const EVEREST = { bare: "rock", crag: 0.95, band: [8200, 8560, "tan"] };
export const VIEWS = {
  // The Olympics across Puget Sound.
  shore: {
    at: [47.6905, -122.4065],
    eye: 260,
    up: 260,
    look: 268,
    cuts: [4, 34, 120],
  },
  // Arenal, above La Fortuna.
  volcano: {
    at: [10.472, -84.643],
    eye: 1460,
    up: 420,
    look: 262,
    cuts: [0.6, 2.4, 5, 110],
    real: { trees: "jungle" },
  },
  // Geirangerfjord.
  fjord: {
    at: [62.1143, 7.1275],
    eye: 2900,
    up: 420,
    look: 96,
    cuts: [0.6, 2, 6, 110],
  },
  // The Napali cliffs above Kalalau.
  kalalau: {
    at: [22.164, -159.656],
    eye: 3700,
    up: 450,
    look: 58,
    cuts: [0.9, 1.9, 4, 110],
    real: { bare: "tan" },
  },
  // Mount Baker from above Artist Point.
  baker: {
    at: [48.8465, -121.693],
    eye: 6000,
    up: 500,
    look: 222,
    cuts: [1.2, 4, 9, 110],
    real: { crag: 1.1 },
  },
  // Mount Rainier from Sunrise.
  rainier: {
    at: [46.9146, -121.643],
    eye: 7000,
    up: 500,
    look: 232,
    cuts: [1, 3, 8, 110],
    real: { crag: 1 },
  },
  // Tiger Leaping Gorge.
  gorge: {
    at: [27.255, 100.155],
    eye: 8300,
    up: 450,
    look: 198,
    cuts: [1, 3, 6, 110],
    real: { crag: 0.9 },
  },
  // Teide from Guajara.
  teide: {
    at: [28.2163, -16.6106],
    eye: 9400,
    up: 450,
    look: 338,
    cuts: [1.3, 3, 5.5, 110],
    real: { relief: 2.2 },
  },
  // Lhasa, with the hill the Potala stands on.
  lhasa: {
    at: [29.6433, 91.1085],
    eye: 12500,
    up: 450,
    look: 20,
    cuts: [0.6, 2.4, 8, 110],
    real: { relief: 1.5 },
  },
  // Yamdrok Lake.
  yamdrok: {
    at: [29.1888, 90.6152],
    eye: 15500,
    up: 600,
    look: 228,
    cuts: [1, 4, 14, 120],
    real: { relief: 1.7 },
  },
  // Everest's north face, up the Rongbuk valley.
  rongbuk: {
    at: [28.1405, 86.8515],
    eye: 17700,
    up: 600,
    look: 158,
    span: 46,
    cuts: [1.2, 4, 11, 110],
    real: EVEREST,
  },
  // Everest and the North Col from the East Rongbuk glacier.
  northcol: {
    at: [28.058, 86.972],
    eye: 21900,
    up: 450,
    look: 210,
    cuts: [0.8, 2.4, 4.6, 110],
    real: EVEREST,
  },
  // Cho Oyu and its neighbors, west of the north ridge.
  ridge: {
    at: [28.01, 86.924],
    eye: 25200,
    up: 900,
    look: 296,
    cuts: [1.4, 5, 16, 120],
    real: EVEREST,
  },
  // East from the top: Makalu, and Kangchenjunga on the skyline.
  summit: {
    at: [27.9881, 86.925],
    eye: 28800,
    up: 700,
    look: 118,
    cuts: [1.6, 8, 30, 140],
    real: EVEREST,
  },
};

/** What's named on each view: name, feet, latitude, longitude. */
const MARKS = {
  shore: [
    ["The Brothers", 6842, 47.6532, -123.1407],
    ["Mount Constance", 7756, 47.7731, -123.1282],
  ],
  volcano: [["Arenal Volcano", 5479, 10.4626, -84.7032]],
  fjord: [],
  kalalau: [],
  baker: [["Mount Baker", 10781, 48.7767, -121.8144]],
  rainier: [["Mount Rainier", 14410, 46.8523, -121.7603]],
  gorge: [],
  teide: [["Teide", 12188, 28.2724, -16.6425]],
  lhasa: [["Potala Palace", 12000, 29.6578, 91.1169]],
  yamdrok: [["Nojin Kangsang", 23641, 28.95, 90.1783]],
  rongbuk: [["Everest", 29032, 27.9881, 86.925]],
  northcol: [["Everest", 29032, 27.9881, 86.925]],
  ridge: [
    ["Cho Oyu", 26864, 28.0942, 86.6608],
    ["Gyachung Kang", 26089, 28.0981, 86.7422],
  ],
  summit: [
    ["Makalu", 27838, 27.8894, 87.0886],
    ["Kangchenjunga", 28169, 27.7025, 88.1475],
  ],
};
const DEG = Math.PI / 180;

/** Where something is on a view: its column, its row, and the layer it's in. */
function spot(v, ft, lat, lon) {
  const [la, lo] = v.at;
  const x = (lon - lo) * Math.cos(((la + lat) / 2) * DEG) * 111.32;
  const y = (lat - la) * 110.57;
  const km = Math.hypot(x, y);
  const turn = ((Math.atan2(x, y) / DEG - v.look + 540) % 360) - 180;
  const drop = (km * 1000) ** 2 / (2 * 6371000 * 1.15);
  const perDeg = W / (v.span ?? SPAN);
  const up = Math.atan2(ft * FT - drop - v.eye * FT, km * 1000) / DEG;
  return {
    x: Math.round(W / 2 + turn * perDeg),
    y: Math.round(HORIZON - up * perDeg),
    km,
  };
}

export async function layersOf(v) {
  const out = [];
  const eye = v.eye * FT;
  for (let i = v.cuts.length - 1; i > 0; i--) {
    const [near, far] = [v.cuts[i - 1], v.cuts[i]];
    const pic = await realView({
      eye: { lat: v.at[0], lon: v.at[1] },
      ground: 0,
      lift: eye,
      bearing: v.look,
      W,
      H,
      span: v.span ?? SPAN,
      horizon: HORIZON,
      // Past its near edge, for when the layer in front drops away.
      near: near * (i > 1 ? 0.55 : 0.6),
      far,
      ...v.real,
    });
    out.push({ near, far, px: pic.px, kinds: pic.kinds });
  }
  return out;
}

const COLOURS = {
  sea: ["#2f68b5", "#3a74bf", "#3f7fcf", "#8fbbe9"],
  tree: ["#163a20", "#21502c", "#2e6438", "#3f8040"],
  broadleaf: ["#274a1f", "#38662a", "#4d8236", "#6fa04a"],
  jungle: ["#12401f", "#1d5a2a", "#2d7836", "#53994a"],
  scrub: ["#454d2b", "#626b3a", "#7f884b", "#9da563"],
  sage: ["#5b5a40", "#7b7855", "#99946b", "#b7b184"],
  meadow: ["#4d6a30", "#6b8b3c", "#8aa84a", "#a9c25c"],
  pasture: ["#5f6632", "#7f8641", "#9fa253", "#bcbb6c"],
  dry: ["#6f5f36", "#948048", "#b69d5d", "#d2ba79"],
  rock: ["#4b4a4c", "#6a6663", "#8f887c", "#b1a896"],
  tan: ["#6a5642", "#8f765a", "#b39873", "#d2ba92"],
  red: ["#6b3a2a", "#94543a", "#b9734e", "#d6966c"],
  basalt: ["#2e2b2c", "#45403f", "#5f5853", "#7d746b"],
  salt: ["#a59c84", "#c6bca0", "#e2d9bf", "#f3ecd8"],
  snow: ["#9db3d6", "#c3d3ea", "#e9f0f9", "#ffffff"],
  built: ["#55565c", "#85827f", "#b5aea4", "#ddd6ca"],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** The layers stacked as they'd look `up` feet above the height they're drawn from. */
function stack(layers, up, span = SPAN) {
  const VH = 450;
  const top = HORIZON - 240;
  const b = Buffer.alloc(W * VH * 3);
  for (let i = 0; i < W * VH; i++) b.set([150, 190, 225], i * 3);
  for (const l of layers) {
    const f = W / ((span * Math.PI) / 180);
    const d = Math.sqrt(l.near * Math.min(l.far, l.near * 4));
    const dy = Math.round((up * FT * f) / (d * 1000));
    for (let y = 0; y < VH; y++) {
      const sy = y + top - dy;
      if (sy < 0) continue;
      for (let x = 0; x < W; x++) {
        const p = l.px[Math.min(H - 1, sy) * W + x];
        if (p < 32) continue;
        const c = rgb(COLOURS[l.kinds[(p >> 5) - 1]][(p >> 3) & 3]);
        const k = ((p & 7) / 7) * 0.72;
        b.set(
          [0, 1, 2].map((q) => c[q] + ([150, 190, 225][q] - c[q]) * k),
          (y * W + x) * 3,
        );
      }
    }
  }
  return sharp(b, { raw: { width: W, height: VH, channels: 3 } })
    .png()
    .toBuffer();
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (process.argv[2] === "--try") {
    const list = JSON.parse(process.argv[3]);
    const cols = 2;
    const frames = [];
    for (const v of list)
      frames.push(await stack(await layersOf(v), v.up ?? 0, v.span));
    await sharp({
      create: {
        width: cols * 830,
        height: Math.ceil(list.length / cols) * 460,
        channels: 3,
        background: "#222",
      },
    })
      .composite(
        frames.map((input, i) => ({
          input,
          left: (i % cols) * 830,
          top: Math.floor(i / cols) * 460,
        })),
      )
      .png()
      .toFile("/tmp/try.png");
    process.exit(0);
  }
  const want = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const sheet = process.argv.includes("--sheet");
  mkdirSync(OUT, { recursive: true });
  mkdirSync(SHEET, { recursive: true });
  for (const [id, v] of Object.entries(VIEWS)) {
    if (want.length && !want.includes(id)) continue;
    const t = Date.now();
    const layers = await layersOf(v);
    const info = [];
    for (const [i, l] of layers.entries()) {
      await sharp(Buffer.from(l.px), {
        raw: { width: W, height: H, channels: 1 },
      })
        .webp({ lossless: true, quality: 100, effort: 6 })
        .toFile(`${OUT}${id}-${i}.webp`);
      info.push({ near: l.near, far: l.far, kinds: l.kinds });
    }
    const all = existsSync(JSON_AT)
      ? JSON.parse(readFileSync(JSON_AT))
      : { W, H, horizon: HORIZON, span: SPAN, views: {} };
    const marks = MARKS[id].map(([name, ft, lat, lon]) => {
      const { km, x, y } = spot(v, ft, lat, lon);
      // Layers run far to near.
      return {
        name,
        ft,
        x,
        y,
        layer: layers.findIndex((l) => km >= l.near && km < l.far),
      };
    });
    all.views[id] = { up: v.up, span: v.span ?? SPAN, layers: info, marks };
    all.views = Object.fromEntries(
      Object.keys(VIEWS)
        .filter((k) => all.views[k])
        .map((k) => [k, all.views[k]]),
    );
    writeFileSync(JSON_AT, JSON.stringify(all, null, 1) + "\n");
    if (sheet) {
      const frames = await Promise.all(
        [1, 0, -1].map((k) => stack(layers, k * (v.up ?? 900), v.span)),
      );
      await sharp({
        create: { width: W, height: 1350, channels: 3, background: "#fff" },
      })
        .composite(frames.map((input, i) => ({ input, left: 0, top: i * 450 })))
        .png()
        .toFile(join(SHEET, `${id}.png`));
    }
    console.log(
      id,
      layers.map((l) => l.kinds.join(",")).join(" | "),
      `${((Date.now() - t) / 1000).toFixed(0)} s`,
    );
  }
}
