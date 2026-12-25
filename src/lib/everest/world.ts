/**
 * Sea to Everest's world: one cliff from the sea floor to the summit, one CSS
 * pixel to the foot. This file is what stands at each height: which real view
 * is behind, what the cliff is made of, the light, the air, and where the
 * cliff and the way up it are. Nothing here touches the page.
 *
 * Heights are feet. "Art" pixels are the picture's own, `U` CSS px (so `U`
 * feet) each, and rows count down from the summit.
 */
import { grain } from "../hobbies/how-high-scene";
import { hex, mix, type RGB } from "../hobbies/real-view";

export const TOP = 29032;
/** As far down as the page goes: the height of Badwater Basin. */
export const LOW = -282;
/** The sea floor, just under that. */
export const FLOOR = -330;

export interface Shape {
  /** The screen in art px. */
  W: number;
  H: number;
  /** CSS px, and feet, to an art px. */
  U: number;
  /** A narrow screen: the cliff keeps to the left the whole way up. */
  phone: boolean;
}

export const rowOf = (ft: number, U: number): number => (TOP - ft) / U;
export const feetAt = (row: number, U: number): number => TOP - row * U;
export const clamp = (v: number, a: number, b: number): number =>
  Math.min(b, Math.max(a, v));
export const ease = (t: number): number => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};

/* ------------------------------------------------------- what's behind */

export interface Stretch {
  /** Its view in views.json. */
  id: string;
  /** Where it takes over from the one below, ft. */
  from: number;
  /** What the picture is of, for the panel. */
  name: string;
  /** The column of its picture that should be seen on a narrow screen, 0 to 1. */
  hero: number;
  /** What hides the change to it. */
  veil: "canopy" | "cloud" | "deck" | "snow" | "none";
  /** Water in this view, if it isn't plain blue. */
  water?: string[];
}

export const STRETCHES: Stretch[] = [
  {
    id: "shore",
    from: -9999,
    name: "The Olympics across Puget Sound",
    hero: 0.62,
    veil: "none",
  },
  {
    id: "volcano",
    from: 575,
    name: "Arenal Volcano, Costa Rica",
    hero: 0.47,
    veil: "canopy",
  },
  {
    id: "fjord",
    from: 2360,
    name: "Geirangerfjord, Norway",
    hero: 0.42,
    veil: "cloud",
    water: ["#1d5e78", "#27728a", "#33889c", "#8fd0d8"],
  },
  {
    id: "kalalau",
    from: 3560,
    name: "The Napali Coast, Kauai",
    hero: 0.5,
    veil: "cloud",
  },
  {
    id: "baker",
    from: 4600,
    name: "Mount Baker, Washington",
    hero: 0.6,
    veil: "cloud",
  },
  {
    id: "rainier",
    from: 6130,
    name: "Mount Rainier from Sunrise",
    hero: 0.5,
    veil: "cloud",
  },
  {
    id: "gorge",
    from: 7300,
    name: "Tiger Leaping Gorge, China",
    hero: 0.55,
    veil: "cloud",
    water: ["#4d7f6d", "#5f9480", "#74a993", "#c3dccb"],
  },
  {
    id: "teide",
    from: 8680,
    name: "Teide from Guajara, Tenerife",
    hero: 0.44,
    veil: "deck",
  },
  {
    id: "lhasa",
    from: 11300,
    name: "Lhasa, Tibet",
    hero: 0.5,
    veil: "cloud",
  },
  {
    id: "yamdrok",
    from: 13400,
    name: "Yamdrok Lake, Tibet",
    hero: 0.62,
    veil: "cloud",
    water: ["#12808f", "#1b9aa6", "#2bb3ba", "#9be4df"],
  },
  {
    id: "rongbuk",
    from: 16060,
    name: "Everest from Rongbuk",
    hero: 0.48,
    veil: "snow",
  },
  {
    id: "northcol",
    from: 19300,
    name: "Everest from the East Rongbuk Glacier",
    hero: 0.5,
    veil: "snow",
  },
  {
    id: "ridge",
    from: 22750,
    name: "Cho Oyu from the North Ridge",
    hero: 0.42,
    veil: "deck",
  },
  {
    id: "summit",
    from: 27250,
    name: "East from the top: Makalu and Kangchenjunga",
    hero: 0.6,
    veil: "cloud",
  },
];

/** The stretch a height is in. */
export function stretchAt(ft: number): number {
  let i = STRETCHES.length - 1;
  while (i > 0 && ft < STRETCHES[i].from) i--;
  return i;
}

/** How far a stretch's camera is through its climb, -1 at the foot to 1 at the top. */
export function through(i: number, ft: number): number {
  const lo = i ? STRETCHES[i].from : 0;
  const hi = STRETCHES[i + 1]?.from ?? TOP;
  return clamp(((ft - lo) / (hi - lo)) * 2 - 1, -1.35, 1.35);
}

/* ----------------------------------------------------------- the light */

/**
 * The climb takes a day: dawn at low tide, noon in the Cascades, sunset under
 * Everest, the summit push by headlamp and sunrise at the top.
 */
export interface Light {
  /** The sky from the top of the screen to the horizon, and just under it. */
  sky: RGB[];
  /** What daylight is multiplied by, on the land and on the cliff. */
  land: RGB;
  near: RGB;
  /** How much of the night palette to use, 0 to 1. */
  night: number;
  stars: number;
  /** The sun: across the screen, above the horizon (both 0 to 1), size, colour. */
  sun: [number, number, number];
  glow: RGB;
}

type Key = [
  ft: number,
  sky: [string, string, string, string],
  land: [number, number, number],
  near: [number, number, number],
  night: number,
  stars: number,
  sun: [number, number, number],
  glow: string,
];

const DAY: Key[] = [
  [
    -300,
    ["#35508f", "#7d7bb4", "#e79a8f", "#ffd9a0"],
    [0.86, 0.76, 0.84],
    [0.92, 0.86, 0.9],
    0,
    0.12,
    [0.16, 0.04, 1],
    "#ffe2ab",
  ],
  [
    120,
    ["#3f66a8", "#8b93c6", "#f0ab94", "#ffe0a8"],
    [0.92, 0.82, 0.84],
    [0.95, 0.9, 0.92],
    0,
    0.05,
    [0.16, 0.07, 1],
    "#ffe9b8",
  ],
  [
    900,
    ["#4a8ad0", "#83b4e4", "#cfd9e4", "#ffe6bd"],
    [1, 0.95, 0.88],
    [1, 0.97, 0.93],
    0,
    0,
    [0.14, 0.34, 0.9],
    "#fff3cf",
  ],
  [
    2400,
    ["#3b83d3", "#6ba8e4", "#a9d0f0", "#def0f8"],
    [1, 1, 1],
    [1, 1, 1],
    0,
    0,
    [0.16, 0.7, 0.8],
    "#fffbe6",
  ],
  [
    7000,
    ["#2f77cf", "#5c9ee2", "#9cc9ef", "#d6ebf7"],
    [1, 1, 1],
    [1, 1, 1],
    0,
    0,
    [0.4, 1, 0.8],
    "#fffdf0",
  ],
  [
    11500,
    ["#2264bd", "#4a8ed8", "#8dbfea", "#cfe6f4"],
    [1.02, 1, 0.96],
    [1.02, 1, 0.96],
    0,
    0,
    [0.7, 0.86, 0.8],
    "#fffbe6",
  ],
  [
    14600,
    ["#1f57a8", "#4b83c6", "#a2c0dc", "#f0dfb8"],
    [1.06, 0.98, 0.86],
    [1.05, 0.98, 0.88],
    0,
    0,
    [0.84, 0.46, 0.9],
    "#ffeec2",
  ],
  [
    16800,
    ["#28498f", "#6d79b4", "#d9a49a", "#ffcf96"],
    [1.1, 0.86, 0.72],
    [1.06, 0.88, 0.8],
    0,
    0,
    [0.88, 0.13, 1.05],
    "#ffdc9a",
  ],
  [
    18400,
    ["#232d68", "#5b4f8e", "#b8698c", "#f7a27c"],
    [0.98, 0.64, 0.66],
    [0.9, 0.72, 0.78],
    0.12,
    0.08,
    [0.9, -0.06, 1.1],
    "#ffb27a",
  ],
  [
    20400,
    ["#121a44", "#2f2f68", "#6a4a7e", "#a7667f"],
    [0.66, 0.58, 0.8],
    [0.68, 0.64, 0.84],
    0.45,
    0.5,
    [0.9, -0.3, 1],
    "#c07a7a",
  ],
  [
    22400,
    ["#070d28", "#0f1a42", "#1f2c5e", "#33406f"],
    [0.62, 0.68, 0.94],
    [0.56, 0.62, 0.86],
    0.85,
    1,
    [0.9, -0.6, 1],
    "#33406f",
  ],
  [
    26800,
    ["#050a22", "#0b1538", "#182654", "#2b3866"],
    [0.62, 0.68, 0.94],
    [0.54, 0.6, 0.84],
    0.9,
    1,
    [0.3, -0.6, 1],
    "#33406f",
  ],
  [
    28100,
    ["#0a1538", "#1f2f66", "#5d4a80", "#c86f72"],
    [0.68, 0.64, 0.86],
    [0.62, 0.62, 0.84],
    0.55,
    0.6,
    [0.36, -0.14, 1],
    "#f08a60",
  ],
  [
    28750,
    ["#1d3f86", "#5a6fae", "#d9938c", "#ffbe7c"],
    [0.98, 0.76, 0.74],
    [0.92, 0.8, 0.82],
    0.1,
    0.12,
    [0.36, -0.01, 1.1],
    "#ffc27e",
  ],
  [
    29032,
    ["#2a5cab", "#7a93c8", "#f0ab8e", "#ffd892"],
    [1.1, 0.9, 0.78],
    [1.06, 0.94, 0.86],
    0,
    0.03,
    [0.36, 0.055, 1.2],
    "#ffe4a2",
  ],
];

const SKIES = DAY.map((k) => k[1].map(hex));
const GLOWS = DAY.map((k) => hex(k[7]));
const lerp3 = (a: number[], b: number[], k: number) =>
  a.map((v, i) => v + (b[i] - v) * k) as RGB;

export function lightAt(ft: number): Light {
  let i = 0;
  while (i < DAY.length - 2 && ft > DAY[i + 1][0]) i++;
  const [a, b] = [DAY[i], DAY[i + 1]];
  const k = clamp((ft - a[0]) / (b[0] - a[0]), 0, 1);
  return {
    sky: SKIES[i].map((c, j) => mix(c, SKIES[i + 1][j], k)),
    land: lerp3(a[2], b[2], k),
    near: lerp3(a[3], b[3], k),
    night: a[4] + (b[4] - a[4]) * k,
    stars: a[5] + (b[5] - a[5]) * k,
    sun: lerp3(a[6], b[6], k),
    glow: mix(GLOWS[i], GLOWS[i + 1], k),
  };
}

/** The clock on that day, for the panel: 24-hour hours. */
export function hourAt(ft: number): number {
  const H: [number, number][] = [
    [-282, 5.6],
    [120, 6],
    [2400, 9],
    [7000, 12.5],
    [11500, 15],
    [14600, 16.8],
    [18400, 19.1],
    [20400, 20],
    [22400, 22.5],
    [26800, 26.5],
    [28100, 28.6],
    [29032, 29.7],
  ];
  let i = 0;
  while (i < H.length - 2 && ft > H[i + 1][0]) i++;
  const k = clamp((ft - H[i][0]) / (H[i + 1][0] - H[i][0]), 0, 1);
  return (H[i][1] + (H[i + 1][1] - H[i][1]) * k) % 24;
}

/** Share of sea level's air, and the usual temperature in °F, from the standard atmosphere. */
export const airAt = (ft: number): number =>
  ft <= 0 ? 1 : (1 - 6.8756e-6 * ft) ** 5.2559;
export const degreesAt = (ft: number): number => 59 - 0.003566 * ft;

/* ----------------------------------------------------------- the cliff */

/** Where the cliff crosses from one side of a wide screen to the other, ft. */
const CROSSINGS: [from: number, to: number][] = [
  [2720, 3260],
  [9560, 10400],
  [12700, 13900],
  [17900, 19200],
];

/** 0 with the cliff on the left, 1 on the right. */
export function sideAt(ft: number): number {
  let s = 0;
  CROSSINGS.forEach(([a, b], i) => {
    const k = ease((ft - a) / (b - a));
    s = i % 2 ? s - k : s + k;
  });
  return s;
}

const wave = (ft: number, long: number, seed: number) =>
  Math.sin(ft / long + seed) * 0.6 +
  Math.sin(ft / (long * 0.37) + seed * 3) * 0.4;

/** The cliff's middle and half its width at a height, art px, before its rough edge. */
export function spineAt(ft: number, s: Shape): { c: number; half: number } {
  const half = s.phone ? 31 : clamp(s.W * 0.108, 56, 82);
  // The last thousand feet narrow to the summit, which stands in the middle.
  const peak = ease((ft - 27200) / 1500);
  const taper = clamp((TOP - ft) / 1150, 0, 1) ** 0.62;
  const left = s.phone ? 24 : s.W * 0.175;
  const right = s.W * 0.825;
  const side = s.phone ? 0 : sideAt(ft);
  const home = left + (right - left) * side;
  const c =
    home +
    (s.W * 0.36 - home) * peak +
    wave(ft, 640, 1) * (s.phone ? 3 : 13) * (1 - peak * 0.6);
  return { c, half: ft > TOP ? 0 : 5 + (half - 5) * Math.min(1, taper * 1.02) };
}

/** Ladders, whatever the way up is around them: the sea's, and the one on the Second Step. */
export const LADDERS: [from: number, to: number][] = [
  [-26, 44],
  [1500, 1610],
  [3420, 3530],
  [22700, 22860],
  [28160, 28262],
];

/** The way up: how far across the hiker is at a height, art px. */
export function trailAt(ft: number, s: Shape): number {
  const at = (h: number) => {
    const { c, half } = spineAt(h, s);
    if (s.phone) return c + (8 + wave(h, 210, 2) * 7) * Math.min(1, half / 31);
    return c + wave(h, 260, 2) * half * 0.42;
  };
  // Ladders stand straight, and the way bends to meet them.
  for (const [a, b] of LADDERS) {
    if (ft < a - 90 || ft > b + 90) continue;
    const near = ft < a ? (a - ft) / 90 : ft > b ? (ft - b) / 90 : 0;
    const k = ease(1 - near);
    return at(ft) + (at((a + b) / 2) - at(ft)) * k;
  }
  return at(ft);
}

export interface Ledge {
  /** Its row and which edge it juts from (-1 left, 1 right). */
  row: number;
  side: -1 | 1;
  /** How far past the edge, art px. */
  out: number;
  seed: number;
}

/** Ledges come about every this many rows, by turns on each side. */
const EVERY = 58;

export function ledge(k: number, s: Shape): Ledge {
  const seed = grain(k, 41);
  const side = k % 2 ? 1 : -1;
  const row = Math.round(k * EVERY + (grain(k, 42) - 0.5) * 26);
  const reach = s.phone ? [5, 13] : [12, 40];
  return { row, side, out: reach[0] + (reach[1] - reach[0]) * seed, seed };
}

export function ledgesIn(from: number, to: number, s: Shape): Ledge[] {
  const out: Ledge[] = [];
  for (
    let k = Math.floor(from / EVERY) - 1;
    k <= Math.ceil(to / EVERY) + 1;
    k++
  ) {
    const l = ledge(k, s);
    if (l.row >= from && l.row <= to && l.row * s.U > 160) out.push(l);
  }
  return out;
}

/* ---------------------------------------------------- what it's made of */

export type Face = "blocks" | "strata" | "columns" | "ice";
/** How the hiker gets up it. */
export type Way = "swim" | "steps" | "roots" | "ladder" | "rope";

export interface Cover {
  /** It starts here, ft. */
  from: number;
  /** The rock: dark, shaded, plain, lit. */
  rock: string[];
  face: Face;
  /** What lies on the ledges, the same way, and how deep it lies, art px. */
  turf: string[];
  deep: number;
  /** Turf creeping over the rock, 0 to 1. */
  creep: number;
  flecks: string[];
  /** What grows on the ledges: kind, how thick, how tall from and to (art px). */
  plants: [kind: string, chance: number, low: number, high: number][];
  way: Way;
  /** Hanging from the undersides. */
  hangs?: "vines" | "ice" | "roots" | "weed";
}

export const COVERS: Cover[] = [
  {
    from: -9999,
    rock: ["#17303f", "#22485a", "#336274", "#4f8290"],
    face: "blocks",
    turf: ["#5b4a3c", "#80694f", "#a78a66", "#c9ad83"],
    deep: 2,
    creep: 0.12,
    flecks: ["#7fa3a6", "#a4525c", "#c98a4b", "#5c7f4a"],
    plants: [
      ["weed", 0.2, 10, 34],
      ["anemone", 0.05, 3, 5],
    ],
    way: "swim",
    hangs: "weed",
  },
  {
    // The tide's reach: barnacles and weed.
    from: -26,
    rock: ["#2e3230", "#4b4f49", "#757568", "#a5a28e"],
    face: "blocks",
    turf: ["#4c5630", "#66723a", "#838f49", "#a5ad63"],
    deep: 2,
    creep: 0.3,
    flecks: ["#d9d4c2", "#b9b5a3", "#5f6b36"],
    plants: [["tuft", 0.12, 2, 4]],
    way: "ladder",
  },
  {
    from: 40,
    rock: ["#4a4038", "#6f6153", "#978570", "#bda98d"],
    face: "strata",
    turf: ["#4f6d33", "#6d8c3f", "#8da951", "#b1c26a"],
    deep: 4,
    creep: 0.22,
    flecks: ["#cdbf9c", "#5d4f42", "#7f8a4a"],
    plants: [
      ["tuft", 0.3, 3, 6],
      ["fir", 0.06, 22, 46],
      ["bush", 0.08, 4, 9],
    ],
    way: "steps",
  },
  {
    from: 330,
    rock: ["#2f3a2c", "#48583c", "#697a50", "#8d9a68"],
    face: "blocks",
    turf: ["#25442a", "#35602f", "#4d7d38", "#74a04a"],
    deep: 5,
    creep: 0.52,
    flecks: ["#83a455", "#24331f", "#8a7250"],
    plants: [
      ["fir", 0.13, 28, 62],
      ["fern", 0.2, 4, 8],
    ],
    way: "roots",
    hangs: "vines",
  },
  {
    from: 620,
    rock: ["#26302a", "#3d4c3b", "#5a6b4c", "#7d8b62"],
    face: "blocks",
    turf: ["#164423", "#22602c", "#358039", "#5fa64a"],
    deep: 6,
    creep: 0.6,
    flecks: ["#6fae4c", "#1b3320", "#d96f3a", "#8a7250"],
    plants: [
      ["palm", 0.07, 26, 46],
      ["fern", 0.22, 5, 10],
      ["leaf", 0.12, 6, 12],
      ["jungle", 0.05, 24, 44],
    ],
    way: "roots",
    hangs: "vines",
  },
  {
    from: 2380,
    rock: ["#33383d", "#51575b", "#767b7c", "#a0a29d"],
    face: "blocks",
    turf: ["#46602f", "#5f7f3a", "#7f9c48", "#a7bb62"],
    deep: 4,
    creep: 0.24,
    flecks: ["#b9b8ae", "#2a2f33", "#8b9a52"],
    plants: [
      ["fir", 0.07, 16, 38],
      ["tuft", 0.26, 2, 5],
      ["boulder", 0.05, 4, 10],
      ["flower", 0.06, 3, 5],
    ],
    way: "steps",
  },
  {
    from: 3580,
    rock: ["#4f2519", "#7d3d28", "#ab603c", "#d08a5a"],
    face: "strata",
    turf: ["#365a2c", "#4d7a37", "#699646", "#92b85a"],
    deep: 4,
    creep: 0.28,
    flecks: ["#e0a471", "#3f1c14", "#7d9348"],
    plants: [
      ["bush", 0.24, 5, 11],
      ["spike", 0.08, 6, 12],
      ["palm", 0.03, 22, 36],
      ["fern", 0.1, 4, 8],
    ],
    way: "steps",
  },
  {
    from: 4620,
    rock: ["#3b3d42", "#5d5e60", "#86837d", "#b4aea2"],
    face: "blocks",
    turf: ["#4f7434", "#6b9140", "#88ab4e", "#aac766"],
    deep: 4,
    creep: 0.22,
    flecks: ["#c9c3b6", "#2f3136", "#7f9a48"],
    plants: [
      ["fir", 0.12, 20, 50],
      ["flower", 0.2, 3, 5],
      ["boulder", 0.05, 4, 10],
      ["snow", 0.02, 6, 12],
    ],
    way: "steps",
  },
  {
    from: 6150,
    rock: ["#3f3835", "#645952", "#8d8074", "#b8aa99"],
    face: "blocks",
    turf: ["#66655a", "#8a8a55", "#a6a565", "#c5c184"],
    deep: 3,
    creep: 0.12,
    flecks: ["#d3c8b6", "#322d2b", "#8b9a52"],
    plants: [
      ["fir", 0.05, 10, 26],
      ["flower", 0.16, 3, 5],
      ["snow", 0.06, 6, 16],
      ["boulder", 0.08, 4, 9],
    ],
    way: "steps",
  },
  {
    from: 7320,
    rock: ["#2c2825", "#4a423b", "#6e6256", "#97897a"],
    face: "blocks",
    turf: ["#5f5f2f", "#7f7f3e", "#9f9b52", "#bfb871"],
    deep: 3,
    creep: 0.2,
    flecks: ["#ab9e8c", "#1f1c1a", "#7f8f42"],
    plants: [
      ["pine", 0.1, 24, 48],
      ["bush", 0.18, 4, 9],
      ["boulder", 0.05, 4, 10],
    ],
    way: "steps",
  },
  {
    from: 8700,
    rock: ["#33211d", "#573930", "#825844", "#b08162"],
    face: "columns",
    turf: ["#7a5a45", "#a07a5b", "#c49c76", "#dfbf97"],
    deep: 3,
    creep: 0.1,
    flecks: ["#c99c78", "#2a1b18", "#8b8f62"],
    plants: [
      ["broom", 0.24, 5, 11],
      ["boulder", 0.1, 4, 11],
      ["red", 0.05, 8, 15],
    ],
    way: "steps",
  },
  {
    from: 11320,
    rock: ["#5a4631", "#836845", "#ad8f60", "#d2b885"],
    face: "strata",
    turf: ["#7a6a3a", "#9c8a4c", "#bba862", "#d6c581"],
    deep: 3,
    creep: 0.14,
    flecks: ["#e0caa0", "#473625", "#8b8a4a"],
    plants: [
      ["tuft", 0.24, 2, 5],
      ["boulder", 0.08, 4, 10],
      ["bush", 0.05, 4, 7],
      ["cairn", 0.02, 9, 13],
    ],
    way: "steps",
  },
  {
    from: 13420,
    rock: ["#4c4a42", "#726f60", "#9b9780", "#c4bfa3"],
    face: "blocks",
    turf: ["#6f6a3c", "#908a50", "#b0a968", "#cfc78a"],
    deep: 3,
    creep: 0.12,
    flecks: ["#d8d3b9", "#3d3b34", "#a3743c"],
    plants: [
      ["tuft", 0.22, 2, 4],
      ["boulder", 0.1, 4, 10],
      ["cairn", 0.03, 9, 14],
      ["snow", 0.02, 6, 14],
    ],
    way: "steps",
  },
  {
    from: 16080,
    rock: ["#37322f", "#5a514a", "#82776a", "#ada08f"],
    face: "blocks",
    turf: ["#a4b6d4", "#c9d7eb", "#ecf2fa", "#ffffff"],
    deep: 3,
    creep: 0.12,
    flecks: ["#c9bba0", "#2b2724", "#dfe8f4"],
    plants: [
      ["boulder", 0.16, 4, 12],
      ["snow", 0.12, 6, 16],
      ["cairn", 0.04, 9, 15],
    ],
    way: "steps",
  },
  {
    from: 18700,
    rock: ["#33343a", "#53555d", "#7a7b80", "#a5a5a3"],
    face: "blocks",
    turf: ["#9fb4d6", "#c4d4ea", "#e9f0f9", "#ffffff"],
    deep: 6,
    creep: 0.4,
    flecks: ["#dfe8f4", "#24262c"],
    plants: [
      ["snow", 0.2, 6, 16],
      ["boulder", 0.05, 4, 9],
      ["serac", 0.05, 12, 26],
    ],
    way: "rope",
    hangs: "ice",
  },
  {
    // The wall under the North Col.
    from: 20700,
    rock: ["#4a79ad", "#7fabd6", "#b8d5ee", "#eef6fd"],
    face: "ice",
    turf: ["#a9c2e2", "#cfdef1", "#f0f5fc", "#ffffff"],
    deep: 6,
    creep: 0.2,
    flecks: ["#ffffff", "#6f9fce"],
    plants: [
      ["serac", 0.12, 12, 30],
      ["snow", 0.16, 6, 14],
    ],
    way: "rope",
    hangs: "ice",
  },
  {
    from: 23060,
    rock: ["#25272f", "#3f424c", "#62656e", "#8f9299"],
    face: "blocks",
    turf: ["#a4b6d4", "#c9d7eb", "#ecf2fa", "#ffffff"],
    deep: 5,
    creep: 0.36,
    flecks: ["#c9d7eb", "#1b1d23"],
    plants: [
      ["snow", 0.18, 6, 16],
      ["boulder", 0.06, 4, 9],
    ],
    way: "rope",
    hangs: "ice",
  },
  {
    // The Yellow Band: marble that was once a sea floor.
    from: 26750,
    rock: ["#6b5128", "#987440", "#c39c5a", "#e6c98b"],
    face: "strata",
    turf: ["#a4b6d4", "#c9d7eb", "#ecf2fa", "#ffffff"],
    deep: 4,
    creep: 0.2,
    flecks: ["#f0dcae", "#553f1f", "#dfe8f4"],
    plants: [["snow", 0.14, 6, 12]],
    way: "rope",
    hangs: "ice",
  },
  {
    from: 27900,
    rock: ["#2d2e35", "#4b4c53", "#6f6f74", "#9b9a99"],
    face: "strata",
    turf: ["#a4b6d4", "#c9d7eb", "#ecf2fa", "#ffffff"],
    deep: 5,
    creep: 0.34,
    flecks: ["#c9d7eb", "#212228"],
    plants: [["snow", 0.16, 6, 14]],
    way: "rope",
    hangs: "ice",
  },
];

export function coverAt(ft: number): number {
  let i = COVERS.length - 1;
  while (i > 0 && ft < COVERS[i].from) i--;
  return i;
}

export function wayAt(ft: number): Way {
  if (LADDERS.some(([a, b]) => ft >= a && ft <= b)) return "ladder";
  return COVERS[coverAt(ft)].way;
}

/** What he's wearing. */
export type Kit = "diver" | "hiker" | "jacket" | "suit" | "oxygen";
export const KITS: Kit[] = ["diver", "hiker", "jacket", "suit", "oxygen"];
export const kitAt = (ft: number): Kit =>
  ft < -6
    ? "diver"
    : ft < 13400
      ? "hiker"
      : ft < 19300
        ? "jacket"
        : ft < 24600
          ? "suit"
          : "oxygen";

/** Things people have put on the way up: kind, height, and which way off the cliff (-1, 1, 0 on the way). */
export const CAMPS: {
  kind: "tents" | "flags" | "chorten";
  ft: number;
  name?: string;
}[] = [
  { kind: "flags", ft: 11780 },
  { kind: "chorten", ft: 12240 },
  { kind: "flags", ft: 13250 },
  { kind: "flags", ft: 14900 },
  { kind: "chorten", ft: 16290 },
  { kind: "flags", ft: 16330 },
  { kind: "flags", ft: 17260 },
  { kind: "tents", ft: 17680, name: "Base Camp" },
  { kind: "tents", ft: 21280, name: "Advanced Base Camp" },
  { kind: "tents", ft: 23050, name: "Camp 1" },
  { kind: "tents", ft: 25260, name: "Camp 2" },
  { kind: "tents", ft: 27230, name: "Camp 3" },
];

/* ------------------------------------------------------------- animals */

/**
 * Animals from my photos, at the heights I saw them. The ones on the cliff
 * stand on their own ledge on the side away from the photos.
 */
export interface Animal {
  key: string;
  ft: number;
  how: "ledge" | "wall" | "floor" | "leap" | "glide";
}
export const ANIMALS: Animal[] = [
  { key: "crab", ft: FLOOR, how: "floor" },
  { key: "anemone", ft: -236, how: "wall" },
  { key: "hermit", ft: -150, how: "wall" },
  { key: "seastar", ft: -70, how: "wall" },
  { key: "dolphin", ft: 0, how: "leap" },
  { key: "basilisk", ft: 107, how: "ledge" },
  { key: "owl", ft: 214, how: "ledge" },
  { key: "toucan", ft: 1420, how: "glide" },
  { key: "dartfrog", ft: 1666, how: "ledge" },
  { key: "treefrog", ft: 2040, how: "ledge" },
  { key: "tapir", ft: 2230, how: "ledge" },
  { key: "monkey", ft: 3300, how: "ledge" },
  { key: "marmot", ft: 5541, how: "ledge" },
  { key: "goshawk", ft: 6100, how: "glide" },
  { key: "goat", ft: 7446, how: "ledge" },
  { key: "gull", ft: 14567, how: "ledge" },
  { key: "bharal", ft: 15480, how: "ledge" },
  { key: "snowfinch", ft: 15690, how: "ledge" },
  { key: "yak", ft: 16438, how: "ledge" },
];

/** Where an animal's ledge is: its row, which edge, and how far out. */
export interface Perch {
  row: number;
  side: -1 | 1;
  out: number;
  /** The middle of what stands on it, art px across. */
  x: number;
}
export function perchOf(a: Animal, wide: number, s: Shape): Perch {
  const row = Math.round(rowOf(a.ft, s.U));
  const { c, half } = spineAt(a.ft, s);
  // On a phone the far side is off the screen, so it looks out from the face.
  if (s.phone)
    return {
      row,
      side: -1,
      out: 0,
      x: Math.round(trailAt(a.ft, s) - 9 - wide / 2),
    };
  const side = sideAt(a.ft) < 0.5 ? -1 : 1;
  const edge = c + side * half;
  const out = Math.min(wide * 0.72 + 4, 44);
  const x = edge + side * (out * 0.5 - 4);
  return {
    row,
    side,
    out,
    x: Math.round(clamp(x, wide / 2 + 2, s.W - wide / 2 - 2)),
  };
}
