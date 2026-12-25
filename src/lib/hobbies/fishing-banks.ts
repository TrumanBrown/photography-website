/**
 * What it's like at each water on the fishing page: what's across it, the
 * ground he stands on, the colour of the water and what's on the bottom.
 *
 * Every named water has its own real view (scripts/build-fishing-views.mjs)
 * but the Vermillion River, a small stream that gets trees right across.
 * The near side is drawn: a dock on the lakes with docks, granite up north,
 * cobble on the mountain rivers, a beach on the Sound.
 *
 * The small river has no view and isn't on the maps. It stands for the ones
 * I don't name, so nothing here says where it is.
 */
import watersJson from "./fishing-waters.json";
import viewsJson from "./fishing-views.json";

export interface Bank {
  water: "tea" | "clear" | "green" | "sea" | "jade" | "emerald" | "mud";
  bed: "sand" | "mud" | "cobble" | "granite" | "shell";
  soil: "grass" | "granite" | "gravel" | "beach" | "dry" | "creek";
  sky: "blue" | "haze" | "grey" | "dawn";
  /** A river's far side: what grows there, shortest and tallest. */
  far?: [kind: string, low: number, high: number];
  /** The far trees stand right across, with no gap for a view. */
  closed?: boolean;
  /** Trees over his shoulder. */
  woods?: [kind: string, low: number, high: number];
  dock?: boolean;
  reeds?: "cattail" | "bulrush";
  /** A log on the bank, and one on the bottom. */
  log?: boolean;
  sunk?: boolean;
  kelp?: boolean;
  /** A fly rod, as he fishes the small streams. Everywhere else throws a spoon. */
  fly?: boolean;
}

export interface FishingWater {
  id: string;
  state: string;
  name: string;
  kind: string;
  species: string[];
}

/** The rivers and streams I don't name. */
export const SMALL_RIVER: FishingWater = {
  id: "small-river",
  state: "wa",
  name: "A small river",
  kind: "river",
  species: [
    "coho-salmon",
    "rainbow-trout",
    "cutthroat-trout",
    "chum-salmon",
    "brook-trout",
  ],
};

export const WATERS: Record<string, FishingWater> = Object.fromEntries(
  [...(watersJson.waters as FishingWater[]), SMALL_RIVER].map((w) => [w.id, w]),
);

export const VIEWS = viewsJson.views as Record<
  string,
  { kinds: string[]; facing: string }
>;
export const viewUrl = (id: string): string | null =>
  VIEWS[id] ? `/fishing/v${viewsJson.v}/${id}.webp` : null;
export const VIEW = {
  width: viewsJson.width,
  height: viewsJson.height,
  horizon: viewsJson.horizon,
  focus: viewsJson.focus,
};

const north: Bank = {
  water: "tea",
  bed: "granite",
  soil: "granite",
  sky: "blue",
  woods: ["pine", 34, 74],
  sunk: true,
};
const dock: Bank = {
  water: "green",
  bed: "mud",
  soil: "grass",
  sky: "blue",
  dock: true,
  woods: ["leaf", 30, 66],
  reeds: "cattail",
};
const mountain: Bank = {
  water: "emerald",
  bed: "cobble",
  soil: "gravel",
  sky: "blue",
  far: ["fir", 9, 34],
  woods: ["fir", 34, 82],
  fly: true,
};
const desert: Bank = {
  water: "clear",
  bed: "cobble",
  soil: "dry",
  sky: "blue",
};
const prairie: Bank = {
  water: "mud",
  bed: "mud",
  soil: "grass",
  sky: "haze",
  far: ["leaf", 10, 26],
  woods: ["leaf", 30, 62],
  sunk: true,
};
const sound: Bank = {
  water: "sea",
  bed: "shell",
  soil: "beach",
  sky: "blue",
  log: true,
  kelp: true,
};

export const BANKS: Record<string, Bank> = {
  "lake-of-the-woods": north,
  "lake-superior": {
    ...north,
    water: "clear",
    bed: "cobble",
    woods: ["fir", 30, 66],
    sunk: false,
  },
  "rainy-lake": { ...north, sky: "haze" },
  "lake-vermilion": north,
  "red-lake": { ...dock, water: "tea", bed: "sand", reeds: "bulrush" },
  "leech-lake": { ...dock, bed: "sand", woods: ["pine", 34, 70] },
  winnibigoshish: {
    ...dock,
    bed: "sand",
    reeds: "bulrush",
    woods: ["pine", 34, 70],
  },
  "mille-lacs": { ...dock, bed: "cobble", sky: "haze", reeds: undefined },
  "lake-minnetonka": dock,
  "bde-maka-ska": { ...dock, sky: "haze" },
  "white-bear-lake": { ...dock, bed: "sand" },
  "forest-lake": dock,
  "lake-waconia": { ...dock, sky: "haze" },
  "lake-pepin": {
    ...dock,
    bed: "sand",
    dock: false,
    soil: "beach",
    log: true,
    reeds: undefined,
  },
  "mississippi-river": prairie,
  "minnesota-river": prairie,
  "st-croix-river": {
    ...prairie,
    water: "tea",
    bed: "sand",
    far: ["fir", 9, 26],
    sky: "blue",
  },
  "vermillion-river": {
    ...prairie,
    water: "green",
    bed: "cobble",
    soil: "creek",
    far: ["leaf", 16, 34],
    closed: true,
    sky: "blue",
    fly: true,
  },

  "columbia-river": desert,
  "snake-river": { ...desert, water: "emerald" },
  "yakima-river": {
    ...desert,
    water: "emerald",
    far: ["bush", 5, 11],
    fly: true,
  },
  "skagit-river": { ...mountain, water: "jade" },
  "snoqualmie-river": mountain,
  "cowlitz-river": { ...mountain, sky: "grey", fly: false },
  "spokane-river": {
    ...mountain,
    far: ["pine", 10, 32],
    woods: ["pine", 34, 78],
  },
  "lake-washington": {
    ...dock,
    water: "emerald",
    bed: "mud",
    woods: ["fir", 34, 78],
    reeds: undefined,
  },
  "lake-chelan": { ...desert, bed: "granite", woods: ["pine", 30, 70] },
  "lake-roosevelt": { ...desert, water: "green", woods: ["pine", 30, 66] },
  "lake-wenatchee": {
    ...mountain,
    water: "clear",
    far: undefined,
    sunk: true,
    fly: false,
  },
  "potholes-reservoir": {
    ...desert,
    water: "green",
    bed: "sand",
    reeds: "cattail",
  },
  "moses-lake": {
    ...desert,
    water: "green",
    bed: "mud",
    reeds: "cattail",
    sky: "haze",
  },
  "puget-sound": sound,
  "hood-canal": { ...sound, woods: ["fir", 30, 74], kelp: false },
  "sammamish-river": {
    ...prairie,
    water: "green",
    far: ["leaf", 8, 22],
    fly: false,
  },
  "skykomish-river": mountain,
  "sauk-river": { ...mountain, water: "jade" },
  "trout-lake": {
    ...mountain,
    bed: "sand",
    soil: "grass",
    water: "clear",
    far: ["fir", 6, 26],
    reeds: "bulrush",
  },
  [SMALL_RIVER.id]: {
    ...mountain,
    water: "clear",
    soil: "creek",
    sky: "grey",
    far: ["fir", 30, 62],
    closed: true,
    log: true,
    sunk: true,
  },
};
