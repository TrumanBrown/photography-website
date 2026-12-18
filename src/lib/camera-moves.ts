/**
 * How the About me camera's parts move when they're pressed, as functions of
 * time (ms since the press), kept apart from three.js so they can be tested
 * (camera-moves.test.ts). camera3d.ts plays them in its own frame loop.
 */

export const PRESS_MS = 170;
export const FLASH_MS = 260;
export const REVIEW_MS = 900;
export const HINGE_MS = 300;
export const DIAL_MS = 160;
/** No more than three flashes a second (WCAG 2.3.1), however fast it's pressed. */
export const FLASH_GAP_MS = 340;
/** How far the screen swings out on its hinge, in radians. */
export const SCREEN_OPEN = -Math.PI * 0.62;
/** One click of the mode dial. */
export const DIAL_STEP = (Math.PI * 2) / 8;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** How far the shutter button is pushed in, 0 to 1: quickly down, back up. */
export function pressDepth(t: number): number {
  if (t <= 0 || t >= PRESS_MS) return 0;
  const down = PRESS_MS * 0.3;
  return t < down
    ? easeOut(t / down)
    : 1 - easeOut((t - down) / (PRESS_MS - down));
}

/** The flash, 0 to 1: all at once, then gone. */
export function flashLevel(t: number): number {
  if (t < 0 || t >= FLASH_MS) return 0;
  return Math.pow(1 - t / FLASH_MS, 2);
}

/** The rear screen showing the shot, 0 to 1: on after the flash, then off. */
export function reviewLevel(t: number): number {
  if (t < 60 || t >= REVIEW_MS) return 0;
  const k = (t - 60) / (REVIEW_MS - 60);
  return k < 0.8 ? 1 : 1 - (k - 0.8) / 0.2;
}

/**
 * The screen's angle on its hinge, from where it was when pressed to where
 * it's going. A press mid-swing re-aims from wherever it is.
 */
export function hingeAngle(from: number, to: number, t: number): number {
  const span = Math.abs(to - from) / Math.abs(SCREEN_OPEN);
  const ms = Math.max(120, HINGE_MS * span);
  return from + (to - from) * easeInOut(clamp(t / ms));
}

/** The mode dial's angle, turning from where it was towards its target. */
export function dialAngle(from: number, to: number, t: number): number {
  const steps = Math.max(1, Math.abs(to - from) / DIAL_STEP);
  return from + (to - from) * easeOut(clamp(t / (DIAL_MS * Math.sqrt(steps))));
}
