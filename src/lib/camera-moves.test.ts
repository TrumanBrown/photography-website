import { describe, expect, it } from "vitest";
import {
  DIAL_STEP,
  FLASH_GAP_MS,
  FLASH_MS,
  PRESS_MS,
  REVIEW_MS,
  SCREEN_OPEN,
  dialAngle,
  flashLevel,
  hingeAngle,
  pressDepth,
  reviewLevel,
} from "./camera-moves";

const steps = (ms: number, f: (t: number) => number) =>
  Array.from({ length: Math.ceil(ms / 8) + 2 }, (_, i) => f(i * 8));
const biggestJump = (xs: number[]) =>
  Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i])));

describe("camera moves", () => {
  it("pushes the shutter in and lets it back out, with no jumps", () => {
    expect(pressDepth(0)).toBe(0);
    expect(pressDepth(PRESS_MS)).toBe(0);
    const depths = steps(PRESS_MS, pressDepth);
    expect(Math.max(...depths)).toBeGreaterThan(0.95);
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(0);
    expect(biggestJump(depths)).toBeLessThan(0.5);
  });

  it("flashes at once and fades out, at most three times a second", () => {
    expect(flashLevel(0)).toBe(1);
    expect(flashLevel(FLASH_MS)).toBe(0);
    const levels = steps(FLASH_MS, flashLevel);
    expect(levels.every((x, i) => i === 0 || x <= levels[i - 1])).toBe(true);
    expect(FLASH_GAP_MS).toBeGreaterThanOrEqual(1000 / 3);
  });

  it("shows the shot on the screen after the flash, then turns it off", () => {
    expect(reviewLevel(0)).toBe(0);
    expect(reviewLevel(REVIEW_MS / 2)).toBe(1);
    expect(reviewLevel(REVIEW_MS)).toBe(0);
    expect(biggestJump(steps(REVIEW_MS, reviewLevel))).toBeLessThanOrEqual(1);
  });

  it("swings the screen out and back, and re-aims from mid-swing", () => {
    expect(hingeAngle(0, SCREEN_OPEN, 0)).toBe(0);
    expect(hingeAngle(0, SCREEN_OPEN, 1000)).toBeCloseTo(SCREEN_OPEN);
    const out = steps(400, (t) => hingeAngle(0, SCREEN_OPEN, t));
    expect(biggestJump(out)).toBeLessThan(Math.abs(SCREEN_OPEN) / 6);
    // Pressed again a third of the way out: back from there, not from open.
    const mid = hingeAngle(0, SCREEN_OPEN, 100);
    expect(hingeAngle(mid, 0, 0)).toBe(mid);
    expect(hingeAngle(mid, 0, 1000)).toBe(0);
  });

  it("turns the mode dial a click at a time, and catches up with a run of presses", () => {
    expect(dialAngle(0, DIAL_STEP, 0)).toBe(0);
    expect(dialAngle(0, DIAL_STEP, 1000)).toBeCloseTo(DIAL_STEP);
    expect(dialAngle(DIAL_STEP / 2, DIAL_STEP * 4, 1000)).toBeCloseTo(
      DIAL_STEP * 4,
    );
  });
});
