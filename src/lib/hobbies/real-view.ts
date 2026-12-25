/**
 * Colours the real views the build scripts make (scripts/real-view.mjs), for
 * the light or the dark theme. A view is one byte a pixel: what it is, how
 * lit and how far off.
 */
export type RGB = [number, number, number];
export interface Pixels {
  W: number;
  H: number;
  d: Uint8ClampedArray;
  /** The row the first one stands for, when these are a slice of something taller. */
  y0?: number;
}

export const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
export const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
export const NAVY: RGB = [10, 20, 48];
/** The same colour by moonlight. */
export const moon = (c: RGB, bright = 1): RGB =>
  mix(
    [c[0] * 0.48 * bright, c[1] * 0.56 * bright, c[2] * 0.72 * bright],
    NAVY,
    0.24,
  );

/** Dark, shaded, plain and lit, for each kind of land. */
export const LAND: Record<string, string[]> = {
  sea: ["#2f68b5", "#3a74bf", "#3f7fcf", "#8fbbe9"],
  tree: ["#163a20", "#21502c", "#2e6438", "#3f8040"],
  broadleaf: ["#274a1f", "#38662a", "#4d8236", "#6fa04a"],
  /** Desert trees: mesquite, palo verde, thorn. */
  mesquite: ["#4a4f30", "#666c42", "#858a57", "#a8a974"],
  jungle: ["#12401f", "#1d5a2a", "#2d7836", "#53994a"],
  scrub: ["#454d2b", "#626b3a", "#7f884b", "#9da563"],
  sage: ["#5b5a40", "#7b7855", "#99946b", "#b7b184"],
  meadow: ["#4d6a30", "#6b8b3c", "#8aa84a", "#a9c25c"],
  pasture: ["#5f6632", "#7f8641", "#9fa253", "#bcbb6c"],
  dry: ["#6f5f36", "#948048", "#b69d5d", "#d2ba79"],
  /** Tenerife's cliffs and Tiger Leaping Gorge, on the hiking page. */
  dusty: ["#51472f", "#76693f", "#968654", "#b7a56c"],
  rock: ["#4b4a4c", "#6a6663", "#8f887c", "#b1a896"],
  tan: ["#6a5642", "#8f765a", "#b39873", "#d2ba92"],
  red: ["#6b3a2a", "#94543a", "#b9734e", "#d6966c"],
  basalt: ["#2e2b2c", "#45403f", "#5f5853", "#7d746b"],
  salt: ["#a59c84", "#c6bca0", "#e2d9bf", "#f3ecd8"],
  snow: ["#9db3d6", "#c3d3ea", "#e9f0f9", "#ffffff"],
  built: ["#55565c", "#85827f", "#b5aea4", "#ddd6ca"],
  fall: ["#5d3a26", "#8a4a2b", "#a9662f", "#c08a3e"],
  lava: ["#5a4a40", "#80685a", "#a68a72", "#c5a988"],
  laurel: ["#2c4a26", "#3f6a30", "#55843b", "#76a04a"],
  coast: ["#3c5a33", "#557a3f", "#74984c", "#97b562"],
};

/**
 * Colours a view's bytes (kind * 32 + light * 8 + haze) into `f`, leaving
 * the sky clear. `air` is the colour distance fades to.
 */
export function paintKinds(
  bytes: ArrayLike<number>,
  stride: number,
  f: Pixels,
  kinds: readonly string[],
  air: RGB,
  dark: boolean,
): void {
  const lut: (RGB | null)[] = [];
  for (let b = 0; b < 256; b++) {
    const ramp = LAND[kinds[(b >> 5) - 1]];
    if (!ramp) {
      lut.push(null);
      continue;
    }
    const c = hex(ramp[(b >> 3) & 3]);
    lut.push(mix(dark ? moon(c, 1.3) : c, air, ((b & 7) / 7) * 0.72));
  }
  for (let i = 0; i < f.W * f.H; i++) {
    const c = lut[bytes[i * stride]];
    if (!c) continue;
    f.d[i * 4] = c[0];
    f.d[i * 4 + 1] = c[1];
    f.d[i * 4 + 2] = c[2];
    f.d[i * 4 + 3] = 255;
  }
}
