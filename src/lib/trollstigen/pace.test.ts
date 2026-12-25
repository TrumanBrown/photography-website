import { describe, expect, it } from "vitest";
import { makePace } from "./pace";

/** A machine: how long a frame takes at full size, on a screen of some rate. */
function play(
  hz: number,
  cost: (seconds: number, pixels: number) => number,
  seconds: number,
  resting?: number,
) {
  const pace = makePace(resting);
  const refresh = 1000 / hz;
  const seen: string[] = [];
  let [now, last, free] = [0, 0, 0];
  const gaps: { at: number; gap: number }[] = [];
  while (now < seconds * 1000) {
    now += refresh;
    if (now + 0.01 < free || !pace.due(now - last)) continue;
    const gap = now - last;
    last = now;
    free = now + cost(now / 1000, pace.step.ratio ** 2);
    gaps.push({ at: now / 1000, gap });
    if (pace.saw(gap)) seen.push(`${pace.step.ratio}/${pace.step.every}`);
  }
  const end = gaps
    .filter((g) => g.at > 4)
    .map((g) => g.gap)
    .sort((a, b) => a - b);
  // Trying for more now and then costs a few late frames, so not the very worst.
  const at = (k: number) => end[Math.floor(end.length * k)];
  return { pace, seen, best: at(0.1), worst: at(0.85) };
}

describe("the drive's pace", () => {
  it("leaves a fast machine alone", () => {
    for (const hz of [60, 120, 144]) {
      const r = play(hz, () => 4, 20);
      expect(r.seen).toEqual([]);
      expect(r.pace.step).toEqual({ ratio: 1, every: 1 });
    }
  });
  it("holds an even 60 on a 120 Hz screen that can't keep up", () => {
    // Some frames make it in one refresh and some don't, which is what judders.
    const r = play(120, (t, px) => (7 + 7 * ((t * 7.3) % 1)) * px, 30);
    expect(r.seen).toContain("1/2");
    expect(r.worst - r.best).toBeLessThan(1);
  });
  it("draws fewer pixels until a slow chip keeps up", () => {
    const r = play(60, (_, px) => 3 + 24 * px, 20);
    expect(r.pace.step.ratio).toBeLessThan(0.8);
    expect(r.worst).toBeLessThan(17);
  });
  it("shrugs off one hiccup", () => {
    const r = play(120, (t) => (t > 5 && t < 5.2 ? 30 : 4), 12);
    expect(r.seen).toEqual([]);
  });
  it("knows a battery saver from a slow machine", () => {
    expect(play(30, () => 4, 20, 1000 / 30).seen).toEqual([]);
  });
  it("stops trying when a battery saver holds the screen at 30", () => {
    const r = play(30, () => 4, 20);
    expect(r.pace.step.ratio).toBe(1);
  });
  it("doesn't blur the picture when something else is hogging the chip", () => {
    const r = play(120, () => 28, 30);
    expect(r.pace.step.ratio).toBe(1);
    expect(r.seen.filter((x) => !x.startsWith("1/")).length).toBeLessThan(6);
  });
  it("gets its pixels back once a busy spell is over", () => {
    const r = play(60, (t, px) => (t < 4 ? 26 : 6) * px, 40);
    expect(r.seen.length).toBeGreaterThan(1);
    expect(r.pace.step.ratio).toBe(1);
  });
});
