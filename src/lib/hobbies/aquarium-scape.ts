/**
 * Where everything stands in the tank, for any size of tank and any frame.
 *
 * Ten gallons is my tank as it is in the photo: the lava rock in the middle
 * with its moss and anubias, stems and clover on the left, sword plants on
 * the right, floating plants under the light. A 5 gallon is a corner of it,
 * closer up. The frame never changes size, so a bigger tank is the same view
 * from further back: everything gets smaller and there's room for more of it.
 *
 * What shows depends on that room alone, each piece keeps its own place, and
 * nothing is random, so dragging the slider grows the tank without
 * reshuffling it.
 */
import { PIECES, SHEET_SCALE } from "./aquarium-art";

/** Back to front. Fish swim behind the rock, in front of it, or right up at the glass. */
export type Layer = "far" | "rock" | "mid" | "front" | "top";

export interface Placed {
  piece: string;
  layer: Layer;
  /** Middle, in grid pixels from the left. */
  x: number;
  /** Its foot (or, for floating plants, its top), in grid pixels. */
  y: number;
  /** Grid pixels to a sheet pixel. */
  k: number;
  flip: boolean;
  /** How far the top (or a root's tip) moves in the current, grid pixels. */
  sway: number;
  dim: number;
}

export interface Scape {
  pieces: Placed[];
  /** Where the gravel starts, and how big its pellets are. */
  ground: number;
  gravel: number;
  /** Where the filter's bubbles come up. */
  filter: { x: number; y: number };
}

/** How big things look beside a 10 gallon: 5 is close up, 75 about half. */
export function zoomFor(gallons: number): number {
  return Math.max(0.46, Math.min(1.3, Math.pow(10 / gallons, 0.36)));
}

/**
 * A place in the tank. `l` and `r` are photo pixels from that end, `c` from
 * the middle of the rock, `u` a share of the whole width.
 */
type At = { l: number } | { r: number } | { c: number } | { u: number };

interface Plan {
  piece: string;
  layer: Layer;
  at: At;
  /** Shows once this many photo widths fit across the tank. */
  room?: number;
  /** Bigger or smaller than it is in the photo. */
  size?: number;
  flip?: boolean;
  dim?: number;
  sway?: number;
  /** Height over the gravel, photo pixels, when it isn't where the photo has it. */
  up?: number;
  /** Grows this much taller than the rest as the tank does. */
  tall?: number;
}

const PLAN: Plan[] = [
  { piece: "filter", layer: "far", at: { r: 300 }, dim: 0.42 },
  // Long grass at the back.
  {
    piece: "grass1",
    layer: "far",
    at: { l: 640 },
    dim: 0.35,
    sway: 3.2,
    tall: 0.85,
  },
  {
    piece: "grass2",
    layer: "far",
    at: { l: 330 },
    dim: 0.5,
    sway: 3,
    tall: 0.85,
  },
  {
    piece: "grass3",
    layer: "far",
    at: { l: 60 },
    dim: 0.42,
    sway: 2.6,
    tall: 0.85,
  },
  {
    piece: "grass2",
    layer: "far",
    at: { r: 900 },
    dim: 0.4,
    sway: 3,
    flip: true,
    tall: 0.85,
  },
  {
    piece: "grass3",
    layer: "far",
    at: { r: 1040 },
    dim: 0.55,
    sway: 2.4,
    tall: 0.85,
  },
  {
    piece: "grass1",
    layer: "far",
    at: { u: 0.29 },
    room: 1.3,
    dim: 0.5,
    sway: 3.2,
    flip: true,
    tall: 0.85,
  },
  {
    piece: "grass1",
    layer: "far",
    at: { u: 0.655 },
    room: 1.42,
    dim: 0.42,
    sway: 3.2,
    tall: 0.85,
  },
  {
    piece: "grass3",
    layer: "far",
    at: { u: 0.36 },
    room: 1.7,
    dim: 0.35,
    sway: 2.6,
    tall: 0.85,
  },
  {
    piece: "grass2",
    layer: "far",
    at: { u: 0.8 },
    room: 1.9,
    dim: 0.5,
    sway: 3,
    tall: 0.85,
  },
  {
    piece: "grass2",
    layer: "far",
    at: { u: 0.45 },
    room: 1.5,
    dim: 0.55,
    sway: 3,
    tall: 0.95,
  },
  {
    piece: "grass1",
    layer: "far",
    at: { u: 0.545 },
    room: 1.75,
    dim: 0.48,
    sway: 3.2,
    flip: true,
    tall: 0.95,
  },
  {
    piece: "grass1",
    layer: "far",
    at: { u: 0.93 },
    room: 2.0,
    dim: 0.5,
    sway: 3.2,
    tall: 0.95,
  },
  {
    piece: "grass1",
    layer: "far",
    at: { u: 0.13 },
    room: 2.1,
    dim: 0.45,
    sway: 3.2,
    tall: 0.85,
  },
  {
    piece: "stem",
    layer: "far",
    at: { l: 250 },
    dim: 0.5,
    sway: 1.8,
    size: 0.86,
    flip: true,
    tall: 0.42,
  },
  {
    piece: "stem",
    layer: "far",
    at: { u: 0.735 },
    room: 1.55,
    dim: 0.4,
    sway: 1.8,
    size: 0.9,
    tall: 0.42,
  },
  {
    piece: "stem",
    layer: "far",
    at: { u: 0.79 },
    room: 1.95,
    dim: 0.52,
    sway: 1.8,
    size: 0.8,
    flip: true,
    tall: 0.42,
  },
  {
    piece: "sword2",
    layer: "far",
    at: { u: 0.31 },
    room: 1.85,
    dim: 0.32,
    sway: 1.2,
    size: 0.8,
    flip: true,
  },

  // More rock as there's room for it, then the one from the photo.
  {
    piece: "rock3",
    layer: "rock",
    at: { u: 0.7 },
    room: 1.62,
    size: 1.05,
    flip: true,
  },
  {
    piece: "rock2",
    layer: "rock",
    at: { u: 0.2 },
    room: 1.42,
    size: 0.62,
    flip: true,
  },
  {
    piece: "anubias2",
    layer: "rock",
    at: { u: 0.185 },
    room: 1.42,
    size: 0.62,
    up: 250,
  },
  {
    piece: "mosstop",
    layer: "rock",
    at: { u: 0.215 },
    room: 1.42,
    size: 0.8,
    up: 330,
  },
  { piece: "rock2", layer: "rock", at: { u: 0.855 }, room: 2.05, size: 0.66 },
  {
    piece: "anubias",
    layer: "rock",
    at: { u: 0.845 },
    room: 2.05,
    size: 0.7,
    up: 320,
  },
  { piece: "rock", layer: "rock", at: { c: 101 } },
  {
    piece: "mosstop",
    layer: "rock",
    at: { c: 190 },
    room: 1.25,
    size: 0.85,
    up: 1010,
    flip: true,
  },

  {
    piece: "stem",
    layer: "mid",
    at: { u: 0.245 },
    room: 1.08,
    sway: 1.9,
    size: 0.84,
    flip: true,
    dim: 0.12,
    tall: 0.42,
  },
  { piece: "stem", layer: "mid", at: { l: 466 }, sway: 2.2, tall: 0.42 },
  {
    piece: "stem2",
    layer: "mid",
    at: { l: 225 },
    sway: 1.6,
    size: 1.12,
    tall: 0.42,
  },
  {
    piece: "stem2",
    layer: "mid",
    at: { l: 90 },
    sway: 1.6,
    size: 1.24,
    flip: true,
    tall: 0.42,
  },
  {
    piece: "stem2",
    layer: "mid",
    at: { l: 340 },
    room: 1.25,
    sway: 1.6,
    size: 0.9,
    flip: true,
    tall: 0.42,
  },
  {
    piece: "sword2",
    layer: "mid",
    at: { u: 0.715 },
    room: 1.36,
    size: 0.66,
    sway: 1.1,
  },
  {
    piece: "stem",
    layer: "mid",
    at: { u: 0.6 },
    room: 2.0,
    size: 0.7,
    sway: 1.9,
    tall: 0.42,
  },

  { piece: "sword", layer: "front", at: { r: 448 }, sway: 1.5 },
  {
    piece: "sword2",
    layer: "front",
    at: { u: 0.115 },
    room: 1.98,
    size: 0.7,
    sway: 1.2,
    flip: true,
  },
  { piece: "clover", layer: "front", at: { l: 590 }, sway: 1.5 },
  {
    piece: "clover",
    layer: "front",
    at: { u: 0.655 },
    room: 1.52,
    size: 0.86,
    sway: 1.4,
    flip: true,
  },
  {
    piece: "clover",
    layer: "front",
    at: { u: 0.37 },
    room: 2.2,
    size: 0.8,
    sway: 1.4,
  },
  { piece: "tuft", layer: "front", at: { c: -413 }, sway: 1 },
  { piece: "moss", layer: "front", at: { c: 227 }, sway: 0.7 },
  { piece: "tuft2", layer: "front", at: { c: 650 }, sway: 1 },
  { piece: "carpet", layer: "front", at: { c: -165 } },
  { piece: "carpet2", layer: "front", at: { c: 887 } },
  { piece: "tuft3", layer: "front", at: { l: 300 }, sway: 1 },
  {
    piece: "tuft",
    layer: "front",
    at: { r: 760 },
    room: 1.12,
    size: 0.8,
    sway: 1,
    flip: true,
  },
  {
    piece: "carpet2",
    layer: "front",
    at: { u: 0.185 },
    room: 1.36,
    size: 0.9,
    flip: true,
  },
  {
    piece: "carpet",
    layer: "front",
    at: { u: 0.8 },
    room: 1.6,
    size: 0.9,
    flip: true,
  },
  { piece: "tuft2", layer: "front", at: { u: 0.265 }, room: 1.5, sway: 1 },
  {
    piece: "carpet2",
    layer: "front",
    at: { u: 0.61 },
    room: 1.85,
    size: 0.8,
    flip: true,
  },
  {
    piece: "moss",
    layer: "front",
    at: { u: 0.84 },
    room: 2.05,
    size: 0.7,
    sway: 0.7,
    flip: true,
  },
  { piece: "carpet", layer: "front", at: { u: 0.06 }, room: 2.1, size: 0.9 },

  { piece: "floaters", layer: "top", at: { c: 170 }, sway: 2.4 },
  { piece: "floaters2", layer: "top", at: { l: 380 }, sway: 2 },
  {
    piece: "floaters2",
    layer: "top",
    at: { u: 0.8 },
    room: 1.3,
    sway: 2,
    flip: true,
  },
  {
    piece: "floaters",
    layer: "top",
    at: { u: 0.24 },
    room: 1.7,
    size: 0.9,
    sway: 2.2,
    flip: true,
  },
  { piece: "floaters2", layer: "top", at: { u: 0.655 }, room: 1.95, sway: 2 },
  {
    piece: "floaters",
    layer: "top",
    at: { u: 0.9 },
    room: 2.2,
    size: 0.9,
    sway: 2.2,
  },
];

/** Lay the tank out on a grid `w` by `h`. */
export function scape(gallons: number, w: number, h: number): Scape {
  const zoom = zoomFor(gallons);
  // Grid pixels to a photo pixel, with my tank filling the frame at 10.
  const unit = Math.min(h * 0.00067, w / 2750) * zoom;
  const room = w / (unit * 3000);
  const ground = Math.round(h * 0.88);
  // A bigger tank gets a bigger rock, and taller plants, up to the surface.
  const more = Math.max(0, room - 1.1);
  const rock = Math.min(unit * (1 + 0.3 * more), (ground - h * 0.03) / 1165);
  const middle = w * (zoom > 1 ? 0.46 - (zoom - 1) * 0.42 : 0.46);

  const pieces: Placed[] = [];
  let filter = { x: w * 0.85, y: ground * 0.5 };
  for (const p of PLAN) {
    if (room < (p.room ?? 0)) continue;
    const box = PIECES[p.piece];
    const onRock = "c" in p.at;
    const own =
      p.layer === "rock" || onRock ? rock : unit * (1 + (p.tall ?? 0) * more);
    // Never through the surface.
    const tallest = p.layer === "top" ? Infinity : (ground - 6) / box[3];
    const k = Math.min((own * (p.size ?? 1)) / SHEET_SCALE, tallest);
    const x =
      "l" in p.at
        ? p.at.l * unit
        : "r" in p.at
          ? w - p.at.r * unit
          : "u" in p.at
            ? p.at.u * w
            : middle + p.at.c * rock;
    // Grass and stems at the back stand a little way up the slope of gravel.
    const drop =
      p.up !== undefined
        ? -p.up
        : p.layer === "far"
          ? -28
          : Math.max(p.piece.startsWith("stem") ? 0 : -20, box[5]);
    // Floating plants hang from the surface, and so does the filter.
    const y =
      p.layer === "top"
        ? 0
        : p.piece === "filter"
          ? Math.round(h * 0.05 + box[3] * k)
          : Math.round(ground + drop * own);
    if (p.piece === "filter") filter = { x: x - box[2] * k * 0.24, y };
    pieces.push({
      piece: p.piece,
      layer: p.layer,
      x: Math.round(x),
      y,
      k,
      flip: p.flip ?? false,
      sway: (p.sway ?? 0) * Math.min(1.25, 0.45 + (k * h) / 230),
      dim: p.dim ?? 0,
    });
  }
  return {
    pieces,
    ground,
    gravel: Math.max(0.42, unit / SHEET_SCALE),
    filter,
  };
}
