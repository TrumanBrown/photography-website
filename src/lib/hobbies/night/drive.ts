/**
 * What the night drive's game (herping.ts) needs from whatever draws it: the 3D
 * road (road-drive.ts), or the stippled one where that can't run
 * (herping-dots.ts).
 */
import type { HerpSpecies } from "../herping-species";
import type { HopSprite } from "../journal-hop";

export interface Animal {
  sp: HerpSpecies;
  /** Across the road and along it, metres. */
  x: number;
  z: number;
  /** Which way it's crossing, and how fast. */
  dir: number;
  speed: number;
  /** Heading on the ground, radians, 0 toward +x. */
  ang: number;
  seed: number;
  /** Where it is on screen this frame, and how long. */
  sx: number;
  sy: number;
  len: number;
  /** Set on reveal, decays: drives the little shimmy. */
  wiggle: number;
  sway: number;
  found: boolean;
}

/** What the game and its drawing share, one object the whole time. */
export interface World {
  W: number;
  H: number;
  /** Where the car is along the road, metres, and which road. */
  carZ: number;
  speed: number;
  salt: number;
  animals: Animal[];
  /** The spotlight now, and where it's gliding to, px. */
  beam: { x: number; y: number };
  aim: { x: number; y: number };
  still: boolean;
  /** A card is open, so the car stands still. */
  stopped: boolean;
}

export interface Drive {
  /** What it draws on. It may swap the canvas for a fresh one before it's ready. */
  readonly canvas: HTMLCanvasElement;
  /** Whether there's a road to look at yet. */
  readonly ready: boolean;
  /** Resolves once everything it draws has come in. */
  readonly whole: Promise<unknown>;
  /** The frame changed size. */
  fit(): void;
  newRoad(): void;
  /** Where a new animal goes. `near` fills the road at the start. */
  spawn(
    near: boolean,
    index: number,
    shoulder: boolean,
  ): { x: number; z: number; dir: number };
  /** Move one along, and the car. */
  walk(a: Animal, dt: number): void;
  drive(dt: number): void;
  /** Work out where one is on screen (sx, sy, len). Returns how far ahead it is, or 0 if it can't be seen. */
  place(a: Animal): number;
  /** How lit it is with the light at `at`: its body, and its eyes. */
  seen(a: Animal, at: { x: number; y: number }): { body: number; eyes: number };
  /** How far it is from the middle of the spotlight, 1 at the rim. */
  off(a: Animal): number;
  /** Anything nearer than this is out of sight, metres. */
  behind(): number;
  render(now: number, dt: number): void;
  /** How long to draw the animal the reveal lifts, px, however small it is on the road. */
  readonly sharp: number;
  /** Its height over its length, for the shadow under it when it's lifted. */
  tall(a: Animal): number;
  /** The animal by itself, for the reveal and for the hop into the journal. */
  sprite(a: Animal, len: number): HopSprite;
}
