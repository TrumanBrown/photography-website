/**
 * The walks on the hiking page: real trails I've hiked, as height profiles,
 * and the real view behind each one.
 *
 *   node scripts/build-hikes.mjs [id ...] [--preview <dir>]
 *
 * For each hike below it
 *   1. follows the trail through OpenStreetMap's paths from `route[0]` to the
 *      last point (© OpenStreetMap contributors, ODbL, credited on the page),
 *   2. reads the land's height along it from the AWS Terrain Tiles,
 *   3. looks out from `eye` toward `look` and draws what the land shows:
 *      a ray for every pixel of a panorama, against the same height tiles,
 *      saved as public/hiking/<v>/<id>.webp with one byte a pixel (what it is,
 *      how lit, how hazy). The page colours it for the light or dark theme.
 *
 * It writes src/lib/hobbies/hiking-walks.json. Only hikes whose photos show
 * which trail it was are here. No miles or gain: Truman gives those himself
 * (hobby-pages skill). Where a photo sits along the way (`at`, 0 to 1) is
 * the order he took them in, pinned where the photo shows the spot: a
 * summit, a lake, the beach.
 *
 * Trail data caches in ~/.cache/puzzles/hikes, tiles beside How high's.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import {
  UA,
  bearingTo,
  dest,
  heights,
  kmBetween,
  sleep,
} from "./how-high-lib.mjs";
import { realView } from "./real-view.mjs";

const VERSION = 1;
const CACHE = join(homedir(), ".cache/puzzles/hikes");
mkdirSync(CACHE, { recursive: true });
const OUT = `public/hiking/v${VERSION}`;
mkdirSync(OUT, { recursive: true });

/** Heights stored along each walk, and the panorama's size in pixels. */
const N = 420;
const PW = 760;
const PH = 250;
/** How much of the compass it covers, and the row the horizon sits on. */
const SPAN = 95;
const HORIZON = 128;

/**
 * `cover` is what grows where, from the photos: up to each height (m), the
 * kind of ground (hiking-scene.ts draws them), or up to each share of the
 * way with `by: "way"`. `far` is the same for the view:
 * trees below `tree`, snow above `snow`. `tall` stretches the view's heights,
 * `near` is where the view starts (km from the eye), and `down` marks a trail
 * that only goes down, `front` is the photo a postcard
 * starts with, `layers` draws a cliff's bands that many m apart: the height tiles can't see into a gorge this narrow.
 */
const HIKES = [
  {
    id: "easy-pass",
    session: "north-cascades-july-2026",
    name: "Easy Pass",
    where: "North Cascades, Washington",
    bbox: [48.56, -120.86, 48.605, -120.78],
    route: [
      [48.58817, -120.80298],
      [48.57217, -120.8439],
    ],
    from: 0.42,
    ends: ["Below the pass", "The pass"],
    eye: 1,
    look: 240,
    real: { tall: 1.15, trees: "tree" },
    cover: [
      [1560, "conifer"],
      [1800, "alpine"],
      [9999, "meadow"],
    ],
    front: "DSC03851.JPEG",
    stops: [
      [0.3, "DSC03923.JPEG"],
      [0.56, "DSC03897.JPEG"],
      [0.78, "DSC03841.JPEG"],
      [0.9, "DSC03851.JPEG"],
      [1, "DSC03890.JPEG"],
    ],
  },
  {
    id: "green-mountain",
    session: "north-cascades-july-2025",
    name: "Green Mountain",
    where: "Glacier Peak Wilderness, Washington",
    bbox: [48.265, -121.26, 48.3, -121.225],
    route: [
      [48.26803, -121.23705],
      [48.2916, -121.23861],
    ],
    ends: ["Trailhead", "The lookout"],
    eye: 1,
    look: 143,
    real: { tall: 1.5, trees: "tree" },
    cover: [
      [1330, "conifer"],
      [9999, "meadow"],
    ],
    front: "DSC04479.JPEG",
    stops: [
      [0.18, "DSC04403.JPEG"],
      [0.4, "DSC04418.JPEG"],
      [0.58, "DSC04428.JPEG"],
      [0.72, "DSC04449.JPG"],
      [0.84, "DSC04453.JPEG"],
      [0.92, "DSC04459.JPG"],
      [1, "DSC04479.JPEG"],
    ],
  },
  {
    id: "gunn-peak",
    session: "gunn-peak-june-2026",
    name: "Gunn Peak",
    where: "Central Cascades, Washington",
    bbox: [47.78, -121.52, 47.84, -121.41],
    route: [
      [47.79394, -121.46234],
      [47.811, -121.455],
    ],
    from: 0.3,
    ends: ["In the trees", "The ridge"],
    eye: 1,
    look: 157,
    real: { tall: 1.35, trees: "tree" },
    cover: [
      [1250, "conifer"],
      [1480, "meadow"],
      [9999, "alpine"],
    ],
    front: "DSC01993.JPEG",
    stops: [
      [0.24, "DSC01799.JPEG"],
      [0.42, "DSC01857.JPEG"],
      [0.56, "DSC01935.JPEG"],
      [0.68, "DSC01969.JPEG"],
      [0.79, "DSC01983.JPEG"],
      [0.9, "DSC01993.JPEG"],
      [1, "DSC02013.JPEG"],
    ],
  },
  {
    id: "white-chuck",
    session: "cascades-wa-aug-2025",
    name: "White Chuck Mountain",
    where: "Central Cascades, Washington",
    bbox: [48.19, -121.46, 48.235, -121.39],
    route: [
      [48.22192, -121.4439],
      [48.21144, -121.42358],
    ],
    ends: ["The road", "Under the summit"],
    eye: [48.2086, -121.4168],
    look: 140,
    real: { tall: 1.5, trees: "tree" },
    cover: [
      [1420, "conifer"],
      [1620, "meadow"],
      [9999, "alpine"],
    ],
    front: "DSC06013.JPEG",
    stops: [
      [0.2, "DSC05979.JPEG"],
      [0.4, "DSC05980.JPEG"],
      [0.58, "DSC06013.JPEG"],
      [0.7, "DSC06033.JPEG"],
      [0.84, "DSC06049.JPEG"],
      [1, "DSC06105.JPEG"],
    ],
  },
  {
    id: "granite-mountain",
    session: "late-winter-washington-hikes-and-birds-2026",
    name: "Granite Mountain",
    where: "Snoqualmie Pass, Washington",
    bbox: [47.39, -121.5, 47.425, -121.465],
    route: [
      [47.39784, -121.48649],
      [47.41769, -121.48135],
    ],
    from: 0.55,
    ends: ["Up in the snow", "The lookout"],
    eye: 1,
    look: 199,
    real: { tall: 1.7, trees: "tree", snowline: 900 },
    cover: [[9999, "deepsnow"]],
    front: "DSC05707.JPEG",
    stops: [
      [0.35, "DSC05574.JPEG"],
      [0.62, "DSC05613.JPEG"],
      [0.84, "DSC05672.JPEG"],
      [1, "DSC05707.JPEG"],
    ],
  },
  {
    id: "the-watchman",
    session: "crater-lake-oregon-sep-2025",
    name: "The Watchman",
    where: "Crater Lake, Oregon",
    bbox: [42.935, -122.19, 42.955, -122.155],
    route: [
      [42.94579, -122.16871],
      [42.94295, -122.1724],
    ],
    ends: ["The overlook", "The top"],
    eye: 1,
    look: 100,
    // Up a little, so the lake and Wizard Island show over the trail.
    dip: 36,
    real: { tall: 0.8, trees: "tree", bare: "tan" },
    cover: [[9999, "pumice"]],
    front: "DSC06490.JPEG",
    stops: [
      [0.3, "DSC06484.JPEG"],
      [0.68, "DSC06490.JPEG"],
      [1, "DSC06558.JPEG"],
    ],
  },
  {
    id: "litlefjellet",
    session: "andalsnes-norway-aug-2025",
    name: "Litlefjellet",
    where: "Romsdal, Norway",
    bbox: [62.49, 7.76, 62.525, 7.83],
    route: [
      [62.50525, 7.79799],
      [62.50727, 7.79119],
    ],
    ends: ["The start", "The top"],
    eye: 1,
    look: 215,
    real: { tall: 0.8, bare: "rock" },
    cover: [[9999, "fjell"]],
    sky: "haze",
    front: "DSC05745.JPEG",
    stops: [
      [0.3, "DSC05714.JPEG"],
      [0.55, "DSC05715.JPG"],
      [0.8, "DSC05745.JPEG"],
      [1, "DSC05763.JPEG"],
    ],
  },
  {
    id: "everest-north-side",
    session: "mt-everest-may-2026",
    name: "Everest's north side",
    where: "Rongbuk, Tibet",
    bbox: [28.13, 86.82, 28.21, 86.88],
    route: [
      [28.19823, 86.82658],
      [28.19594, 86.82598],
      [28.19271, 86.82777],
      [28.1913, 86.82859],
    ],
    join: 80,
    ends: ["The tents", "The monument"],
    eye: 1,
    look: 130,
    real: { tall: 1, bare: "tan", grass: "dry", snowline: 5900 },
    cover: [[9999, "moraine"]],
    front: "DSC09305.JPEG",
    stops: [
      [0.14, "DSC09282.JPEG"],
      [0.3, "DSC09296.JPEG"],
      [0.46, "DSC09305.JPEG"],
      [0.6, "DSC09327.JPEG"],
      [0.74, "DSC09339.JPEG"],
      [0.88, "DSC09351.JPEG"],
      [1, "DSC09387.JPEG"],
    ],
  },
  {
    id: "yellow-aster-butte",
    session: "mt-baker-fall-2026",
    name: "Yellow Aster Butte",
    where: "North Cascades, Washington",
    bbox: [48.93, -121.73, 48.97, -121.64],
    route: [
      [48.94341, -121.66272],
      [48.95449, -121.6819],
    ],
    ends: ["Trailhead", "The top"],
    eye: 1,
    look: [48.7767, -121.8144],
    tall: 1.75,
    cover: [
      [1420, "conifer"],
      [1640, "fall"],
      [9999, "alpine"],
    ],
    far: { tree: 1550, snow: 1950, scrub: "fall" },
    front: "DSC00511.JPEG",
    stops: [
      [0.05, "DSC00456.JPEG"],
      [0.36, "DSC00478.JPEG"],
      [0.48, "DSC00494.JPEG"],
      [0.62, "DSC00511.JPEG"],
      [0.8, "DSC00558.JPEG"],
      [0.9, "DSC00600.JPEG"],
      [1, "DSC00579.JPEG"],
    ],
  },
  {
    id: "burroughs-mountain",
    session: "sunrise-rainier-july-2026",
    name: "Burroughs Mountain",
    where: "Mount Rainier, Washington",
    bbox: [46.88, -121.73, 46.925, -121.63],
    route: [
      [46.9148, -121.6424],
      [46.9113, -121.6575],
      [46.91258, -121.67335],
      [46.90632, -121.68976],
      [46.90176, -121.71353],
    ],
    ends: ["Sunrise", "The top"],
    eye: 0.72,
    look: [46.8528, -121.7604],
    tall: 1,
    cover: [
      [1960, "conifer"],
      [2120, "meadow"],
      [9999, "tundra"],
    ],
    far: { tree: 1750, snow: 2420, scrub: "meadow" },
    front: "DSC03278.JPEG",
    stops: [
      [0.06, "DSC03134.JPEG"],
      [0.15, "DSC03139.JPEG"],
      [0.48, "DSC03231.JPEG"],
      [0.6, "DSC03236.JPEG"],
      [0.76, "DSC03255.JPEG"],
      [1, "DSC03278.JPEG"],
    ],
  },
  {
    id: "masca-gorge",
    session: "tenerife-masca-gorge-december-2026",
    name: "Masca Gorge",
    where: "Tenerife, Spain",
    bbox: [28.28, -16.875, 28.312, -16.832],
    route: [
      [28.3043, -16.8405],
      [28.28895, -16.8624],
    ],
    ends: ["The village", "The sea"],
    eye: 0.02,
    look: [28.2965, -16.8585],
    tall: 1.1,
    cover: [
      [30, "shingle"],
      [420, "gorge"],
      [9999, "palm"],
    ],
    far: { tree: 0, snow: 9000, bare: true, layers: 34, scrub: "dry" },
    sea: true,
    down: true,
    front: "DSC03065.JPEG",
    stops: [
      [0.04, "DSC02859.JPG"],
      [0.26, "DSC02913.JPG"],
      [0.4, "DSC02944.JPG"],
      [0.53, "DSC03045.JPG"],
      [0.66, "DSC03052.JPG"],
      [0.8, "DSC03065.JPEG"],
      [1, "DSC03088.JPG"],
    ],
  },
  {
    id: "sauk-mountain",
    session: "june-sauk-mtn-and-nearby",
    name: "Sauk Mountain",
    where: "North Cascades, Washington",
    bbox: [48.505, -121.625, 48.535, -121.58],
    route: [
      [48.5213, -121.6075],
      [48.52296, -121.6008],
    ],
    ends: ["Trailhead", "The top"],
    eye: 1,
    look: [48.65, -121.35],
    tall: 2,
    cover: [
      [1330, "conifer"],
      [1590, "meadow"],
      [9999, "alpine"],
    ],
    far: { tree: 1450, snow: 1850, scrub: "meadow" },
    front: "DSC02286.JPEG",
    stops: [
      [0.08, "DSC02198.JPEG"],
      [0.24, "DSC02202.JPG"],
      [0.5, "DSC02241.JPEG"],
      [0.62, "DSC02245.JPG"],
      [0.76, "DSC02257.JPEG"],
      [0.88, "DSC02286.JPEG"],
      [0.95, "DSC02322.JPG"],
      [1, "DSC02275.JPEG"],
    ],
  },
  {
    id: "guajara",
    session: "tenerife-teide-national-park-december-2026",
    name: "Guajara",
    where: "Teide National Park, Tenerife",
    bbox: [28.195, -16.65, 28.235, -16.585],
    route: [
      [28.2239, -16.6273],
      [28.21919, -16.59824],
      [28.21699, -16.61229],
    ],
    ends: ["Cañada Blanca", "The top"],
    eye: 1,
    look: [28.2724, -16.6425],
    tall: 1.5,
    cover: [
      [2230, "lava"],
      [9999, "broom"],
    ],
    far: { tree: 0, snow: 9000, bare: true, layers: 0, scrub: "lava" },
    front: "DSC02745.JPG",
    stops: [
      [0.3, "DSC02722.JPG"],
      [0.72, "DSC02730.JPG"],
      [0.95, "DSC02745.JPG"],
      [1, "DSC02739.JPG"],
    ],
  },
  {
    id: "roque-de-taborno",
    session: "tenerife-anaga-rural-park-december-2026",
    name: "Roque de Taborno",
    where: "Anaga, Tenerife",
    bbox: [28.545, -16.285, 28.58, -16.25],
    route: [
      [28.5545, -16.2652],
      [28.56942, -16.26552],
    ],
    ends: ["Taborno", "The far side"],
    eye: 0.55,
    look: [28.563, -16.19],
    tall: 1.3,
    cover: [[9999, "laurel"]],
    far: { tree: 0, snow: 9000, scrub: "laurel" },
    front: "DSC02396.JPG",
    stops: [
      [0.04, "DSC02313.JPG"],
      [0.16, "DSC02319.JPEG"],
      [0.38, "DSC02335.JPG"],
      [0.5, "DSC02343.JPG"],
      [0.64, "DSC02364.JPG"],
      [0.8, "DSC02396.JPG"],
      [0.92, "DSC02403.JPG"],
      [1, "DSC02525.JPG"],
    ],
  },
  {
    id: "tiger-leaping-gorge",
    session: "lijiang-may-2026",
    name: "Tiger Leaping Gorge",
    where: "Yunnan, China",
    bbox: [27.16, 100.02, 27.29, 100.18],
    route: [
      [27.17453, 100.07246],
      [27.2202, 100.12756],
      [27.24176, 100.1337],
      [27.2555, 100.1625],
    ],
    ends: ["The start", "Above the river"],
    eye: 0.62,
    look: [27.2, 100.175],
    tall: 1,
    cover: [
      [2080, "dry"],
      [2420, "pine"],
      [9999, "dry"],
    ],
    sky: "haze",
    far: { tree: 3300, snow: 4500, scrub: "dry" },
    front: "DSC07938.JPEG",
    stops: [
      [0.1, "DSC07591.JPEG"],
      [0.22, "DSC07615.JPEG"],
      [0.34, "DSC07635.JPEG"],
      [0.42, "DSC07723.JPEG"],
      [0.52, "DSC07761-1.JPEG"],
      [0.62, "DSC07780.JPEG"],
      [0.74, "DSC07847.JPEG"],
      [0.84, "DSC07884.JPEG"],
      [0.92, "DSC07926.JPEG"],
      [1, "DSC07938.JPEG"],
    ],
  },
  {
    id: "gods-thumb",
    session: "oregon-coast-gods-thumb-oct-2025",
    name: "Gods Thumb",
    where: "Lincoln City, Oregon",
    bbox: [44.99, -124.025, 45.035, -123.985],
    route: [
      [45.01091, -123.9977],
      [45.01691, -124.00269],
      [45.02319, -124.00013],
      [45.02834, -124.01075],
    ],
    ends: ["Trailhead", "The Thumb"],
    eye: 0.5,
    look: [45.04, -124.023],
    tall: 1.5,
    near: 0.3,
    cover: [
      [0.62, "spruce"],
      [1, "coast"],
    ],
    by: "way",
    sky: "haze",
    far: { tree: 9000, snow: 9000, scrub: "coast" },
    front: "DSC09287.JPEG",
    stops: [
      [0.18, "DSC09165.JPEG"],
      [0.34, "DSC09215.JPEG"],
      [0.5, "DSC09227.JPEG"],
      [0.88, "DSC09287.JPEG"],
    ],
  },
];

/* --------------------------------------------------------------- trails */

const OVERPASS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
async function paths(id, bbox) {
  const file = join(CACHE, `${id}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const q = `[out:json][timeout:90];way["highway"~"path|footway|track|steps|service|unclassified|residential|tertiary"](${bbox.join(",")});out body geom;`;
  for (let i = 0; i < 10; i++) {
    try {
      const res = await fetch(OVERPASS[i % OVERPASS.length], {
        method: "POST",
        headers: {
          "User-Agent": UA,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "data=" + encodeURIComponent(q),
        signal: AbortSignal.timeout(100_000),
      });
      if (!res.ok) throw new Error(res.status);
      const j = await res.json();
      writeFileSync(file, JSON.stringify(j));
      return j;
    } catch (e) {
      console.warn(`  ${id}: ${e.message}, trying again`);
      await sleep(6000);
    }
  }
  throw new Error(`no trails for ${id}`);
}

/** The shortest way along mapped paths through every point of the route. */
function follow(ways, route, join = 0) {
  const nodes = new Map();
  const edges = new Map();
  const join2 = (a, b, w) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push([b, w]);
  };
  for (const e of ways) {
    if (e.type !== "way" || !e.tags?.highway || !e.geometry) continue;
    if (e.tags.access === "private") continue;
    const road = /service|unclassified|residential|tertiary/.test(
      e.tags.highway,
    );
    e.highwayEnds = [e.nodes[0], e.nodes.at(-1)];
    e.nodes.forEach((n, i) => {
      nodes.set(n, { lat: e.geometry[i].lat, lon: e.geometry[i].lon });
      if (!i) return;
      const w =
        kmBetween(nodes.get(e.nodes[i - 1]), nodes.get(n)) * (road ? 4 : 1);
      join2(e.nodes[i - 1], n, w);
      join2(n, e.nodes[i - 1], w);
    });
  }
  // Paths mapped with a gap between them, where one starts beside another.
  if (join)
    for (const e of ways)
      for (const n of e.highwayEnds ?? [])
        for (const [m, at] of nodes) {
          const gap = kmBetween(nodes.get(n), at) * 1000;
          if (m !== n && gap < join) {
            join2(n, m, gap / 1000);
            join2(m, n, gap / 1000);
          }
        }
  // Only the network the start is on: a stray path beside a waypoint isn't it.
  const nearest = (p, among) => {
    let best = null;
    let d = Infinity;
    for (const n of among) {
      const k = kmBetween(nodes.get(n), p);
      if (k < d) [best, d] = [n, k];
    }
    return [best, d];
  };
  const points = route.map(([lat, lon]) => ({ lat, lon }));
  const reach = (from) => {
    const dist = new Map([[from, 0]]);
    const prev = new Map();
    const heap = [[0, from]];
    while (heap.length) {
      let m = 0;
      for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i;
      const [d, n] = heap.splice(m, 1)[0];
      if (d > dist.get(n)) continue;
      for (const [to, w] of edges.get(n) ?? [])
        if (d + w < (dist.get(to) ?? Infinity)) {
          dist.set(to, d + w);
          prev.set(to, n);
          heap.push([d + w, to]);
        }
    }
    return { dist, prev };
  };
  let at = nearest(
    points[0],
    [...nodes.keys()].filter((n) => edges.has(n)),
  )[0];
  const line = [nodes.get(at)];
  const off = [];
  for (const p of points.slice(1)) {
    const { dist, prev } = reach(at);
    const [goal, d] = nearest(p, dist.keys());
    off.push(Math.round(d * 1000));
    const leg = [];
    for (let n = goal; n !== at; n = prev.get(n)) leg.unshift(nodes.get(n));
    line.push(...leg);
    at = goal;
  }
  return { line, off };
}

/** `n` points evenly spaced along a line, and its length in km. */
function along(line, n) {
  const at = [0];
  for (let i = 1; i < line.length; i++)
    at.push(at[i - 1] + kmBetween(line[i - 1], line[i]));
  const km = at[at.length - 1];
  const out = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = (km * i) / (n - 1);
    while (j < line.length - 2 && at[j + 1] < d) j++;
    const t = Math.min(
      1,
      Math.max(0, (d - at[j]) / Math.max(1e-9, at[j + 1] - at[j])),
    );
    out.push({
      lat: line[j].lat + (line[j + 1].lat - line[j].lat) * t,
      lon: line[j].lon + (line[j + 1].lon - line[j].lon) * t,
    });
  }
  return { points: out, km };
}

/** Trail heights without the tiles' steps: a trail doesn't jump. */
function smooth(h, r) {
  return h.map((_, i) => {
    let sum = 0;
    let w = 0;
    for (let k = -r; k <= r; k++) {
      const v = h[Math.min(h.length - 1, Math.max(0, i + k))];
      const g = r + 1 - Math.abs(k);
      sum += v * g;
      w += g;
    }
    return sum / w;
  });
}

/** The nearest heights that never rise again. */
function downhill(h) {
  const runs = [];
  for (const v of h) {
    runs.push([v, 1]);
    while (runs.length > 1 && runs.at(-2)[0] < runs.at(-1)[0]) {
      const [b, n] = runs.pop();
      const [a, m] = runs.pop();
      runs.push([(a * m + b * n) / (m + n), m + n]);
    }
  }
  return smooth(
    runs.flatMap(([v, n]) => Array(n).fill(v)),
    12,
  );
}

/* ------------------------------------------------------------- the view */

/** A byte a pixel: kind (0 to 7) * 32 + light (0 to 3) * 8 + haze (0 to 7). */
export const KIND = { sky: 0, sea: 1, tree: 2, scrub: 3, rock: 4, snow: 5 };
const noise = (x, y) => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, -0.5 to 0.5. */
const patch = (x, y) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const ease = (t) => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - i), ease(y - j)];
  const row = (k) => noise(i, k) + (noise(i + 1, k) - noise(i, k)) * u;
  return row(j) + (row(j + 1) - row(j)) * v - 0.5;
};

async function view(h, eye, eyeH) {
  const centre = bearingTo(eye, { lat: h.look[0], lon: h.look[1] });
  // Steps out to 90 km, closer together near the eye, and the tile zoom that
  // matches each one's size on screen.
  const steps = [];
  for (let d = h.near ?? 0.35; d < 90; d *= 1.0105) steps.push(d);
  const zoomAt = (d) => (d < 5 ? 14 : d < 12 ? 12 : d < 30 ? 11 : 10);
  const perDeg = PW / SPAN;
  const grid = [];
  for (const z of [14, 12, 11, 10]) {
    const pts = [];
    const where = [];
    steps.forEach((d, j) => {
      if (zoomAt(d) !== z) return;
      for (let x = 0; x < PW; x++) {
        const b = centre + (x + 0.5) / perDeg - SPAN / 2;
        pts.push(dest(eye.lat, eye.lon, b, d));
        where.push([x, j]);
      }
    });
    const hs = await heights(pts, z);
    hs.forEach((v, i) => {
      const [x, j] = where[i];
      (grid[j] ??= new Float32Array(PW))[x] = v;
    });
  }
  const px = Buffer.alloc(PW * PH);
  // The sun is up over the left shoulder of the view.
  for (let x = 0; x < PW; x++) {
    let row = PH;
    for (let j = 0; j < steps.length && row > 0; j++) {
      const d = steps[j];
      const raw = grid[j][x];
      const sea = raw <= 0.5;
      const z = Math.max(0, raw);
      const drop = (d * 1000) ** 2 / (2 * 6371000 * 1.15);
      const deg = (Math.atan2(z - drop - eyeH, d * 1000) * 180) / Math.PI;
      const y = Math.round(HORIZON - deg * perDeg * h.tall);
      if (y >= row) continue;
      const xl = Math.max(0, x - 2);
      const xr = Math.min(PW - 1, x + 2);
      const across = ((d * 1000 * Math.PI) / 180 / perDeg) * (xr - xl);
      const dx = (grid[j][xr] - grid[j][xl]) / across;
      const j2 = Math.min(steps.length - 1, j + 1);
      const dz = (grid[j2][x] - raw) / ((steps[j2] - d) * 1000 || 1);
      const steep = Math.hypot(dx, dz);
      const len = Math.hypot(dx, dz, 1);
      // Light from the upper left, a little behind the viewer.
      const lit = (-dx * -0.62 + -dz * -0.35 + 0.7) / len;
      const light = lit > 0.92 ? 3 : lit > 0.66 ? 2 : lit > 0.36 ? 1 : 0;
      const haze = Math.min(7, Math.floor(7.6 * (1 - Math.exp(-d / 26))));
      for (let r = Math.max(0, y); r < Math.min(row, PH); r++) {
        const n = noise(x, r);
        // Borders wander in patches, with a few loose pixels.
        const m = z + patch(x / 7, r / 4) * 230 + (n - 0.5) * 40;
        let kind;
        if (sea) kind = KIND.sea;
        else if (m > h.far.snow + Math.max(0, steep - 0.7) * 900)
          kind = KIND.snow;
        else if (steep > 1.05 + patch(x / 5 + 40, r / 5) * 0.5)
          kind = KIND.rock;
        else if (h.far.bare && patch(x / 13, r / 5 + j / 30) > 0.12)
          kind = KIND.rock;
        else if (m < h.far.tree) kind = KIND.tree;
        else if (h.far.tree && m > h.far.tree + 450) kind = KIND.rock;
        else kind = KIND.scrub;
        let l = light;
        // Old lava flows lie in bands across a cut cliff.
        if (h.far.layers && kind !== KIND.sea) {
          const band =
            (z + patch(x / 22, 4) * 46 + patch(x / 6, j / 9) * 14) /
            h.far.layers;
          const into = band - Math.floor(band);
          if (into < 0.24) l = Math.max(0, l - 1);
          else if (into > 0.86) l = Math.min(3, l + 1);
          if (steep > 0.45 && noise(Math.floor(band), 7) > 0.55)
            kind = KIND.rock;
        }
        if (kind === KIND.sea) l = n > 0.86 ? 3 : 2;
        else if (n > 0.965 && l < 3) l++;
        else if (n < 0.035 && l > 0) l--;
        px[r * PW + x] = kind * 32 + l * 8 + haze;
      }
      row = Math.max(0, y);
    }
  }
  return px;
}

/* ------------------------------------------------------------------ run */

const args = process.argv.slice(2);
const pi = args.indexOf("--preview");
const preview = pi >= 0 ? args.splice(pi, 2)[1] : null;
const file = "src/lib/hobbies/hiking-walks.json";
const old = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8")).walks
  : [];
const walks = [];
for (const h of HIKES) {
  if (args.length && !args.includes(h.id)) {
    const kept = old.find((w) => w.id === h.id);
    if (kept) walks.push(kept);
    continue;
  }
  const ways = await paths(h.id, h.bbox);
  const { line, off } = follow(ways.elements, h.route, h.join);
  // `from` leaves out the start of a trail none of the photos are from.
  const whole = along(line, 2000);
  const { points, km } = h.from
    ? along(whole.points.slice(Math.round(h.from * 1999)), N)
    : along(line, N);
  const raw = (await heights(points, 14)).map((v) => Math.max(0, v));
  const hs = h.down ? downhill(raw) : smooth(raw, 3);
  let px;
  let kinds;
  if (h.real) {
    // The newer engine (real-view.mjs): land cover from a satellite map.
    const at = Array.isArray(h.eye)
      ? { lat: h.eye[0], lon: h.eye[1] }
      : points[Math.round(h.eye * (N - 1))];
    const [ground] = await heights([at], 14);
    const v = await realView({
      eye: at,
      ground,
      bearing: h.look,
      W: PW,
      H: PH,
      span: SPAN,
      horizon: HORIZON,
      near: 0.3,
      ...h.real,
    });
    px = Buffer.from(v.px);
    kinds = v.kinds;
  } else {
    const i = Math.round(h.eye * (N - 1));
    px = await view(h, points[i], hs[i] + 25);
  }
  const png = await sharp(px, { raw: { width: PW, height: PH, channels: 1 } })
    .webp({ lossless: true, quality: 100, effort: 6 })
    .toBuffer();
  writeFileSync(join(OUT, `${h.id}.webp`), png);
  const top = Math.max(...hs);
  console.log(
    `${h.id}: ${km.toFixed(1)} km, ${Math.round(hs[0])} to ${Math.round(hs[N - 1])} m, top ${Math.round(top)}, ends ${off.join(", ")} m off, view ${(png.length / 1024).toFixed(0)} KB`,
  );
  walks.push({
    id: h.id,
    session: h.session,
    name: h.name,
    where: h.where,
    ends: h.ends,
    view: `/${OUT.replace("public/", "")}/${h.id}.webp`,
    ...(kinds ? { kinds } : { scrub: h.far.scrub }),
    ...(h.sea ? { sea: true } : {}),
    // Only for the shape of the drawing: how steep the trail looks.
    metres: Math.round(km * 1000),
    cover: h.cover,
    ...(h.by ? { by: h.by } : {}),
    ...(h.sky ? { sky: h.sky } : {}),
    ...(h.dip ? { dip: h.dip } : {}),
    // To the metre, or finer on a trail with hardly a climb.
    heights: hs.map((v) =>
      top - Math.min(...hs) < 60 ? Math.round(v * 10) / 10 : Math.round(v),
    ),
    front: h.front,
    stops: h.stops.map(([at, photo]) => ({ at, photo })),
  });
  if (preview) {
    mkdirSync(preview, { recursive: true });
    const C = [
      [150, 190, 230],
      [60, 110, 170],
      [40, 90, 50],
      [150, 150, 80],
      [130, 120, 110],
      [245, 248, 252],
    ];
    const rgb = Buffer.alloc(PW * PH * 3);
    for (let k = 0; k < PW * PH; k++) {
      const c = C[px[k] >> 5];
      const l = [0.62, 0.8, 1, 1.12][(px[k] >> 3) & 3];
      const a = px[k] >> 5 ? (px[k] & 7) / 9 : 0;
      for (let q = 0; q < 3; q++)
        rgb[k * 3 + q] = Math.min(
          255,
          (px[k] >> 5 ? c[q] * l : c[q]) * (1 - a) + C[0][q] * a,
        );
    }
    await sharp(rgb, { raw: { width: PW, height: PH, channels: 3 } })
      .resize(PW * 2, PH * 2, { kernel: "nearest" })
      .png()
      .toFile(join(preview, `${h.id}.png`));
  }
}
// The picker's order: a mix, the strongest first.
const ORDER =
  "burroughs-mountain gunn-peak masca-gorge everest-north-side yellow-aster-butte the-watchman tiger-leaping-gorge green-mountain litlefjellet sauk-mountain granite-mountain guajara easy-pass roque-de-taborno white-chuck gods-thumb".split(
    " ",
  );
walks.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
writeFileSync(
  file,
  JSON.stringify({
    v: VERSION,
    width: PW,
    height: PH,
    horizon: HORIZON,
    walks,
  }) + "\n",
);
console.log(
  `${walks.length} walks, ${(readFileSync(file).length / 1024).toFixed(0)} KB`,
);
