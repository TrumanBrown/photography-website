/**
 * Keeps the drive smooth on whatever draws it. It watches the gaps between
 * frames, works out how fast the screen refreshes, and picks how many pixels
 * to draw and whether to draw on every refresh or every second one. An even 60
 * frames a second looks smoother than 120 with some missing.
 */
export interface Step {
  /** Share of full resolution, each way. */
  ratio: number;
  /** Draw on every refresh, or every second one. */
  every: 1 | 2;
}
const PIXELS = [1, 0.86, 0.74, 0.64, 0.55];
const FAST: Step[] = [
  { ratio: 1, every: 1 },
  { ratio: 0.86, every: 1 },
  ...PIXELS.map((ratio) => ({ ratio, every: 2 as const })),
];
const PLAIN: Step[] = PIXELS.map((ratio) => ({ ratio, every: 1 }));
/** Frames looked at before deciding. */
const LOOK = 48;

export function makePace() {
  let gaps: number[] = [];
  /** Milliseconds between refreshes. */
  let refresh = 1000 / 60;
  let steps = PLAIN;
  let at = 0;
  // A page that has just loaded always stumbles a little.
  let skip = 60;
  let before = 0;
  let worse = 0;
  let bad = 0;
  let good = 0;
  /** Seconds of ease before trying for more. Longer each time that fails. */
  let ease = 5;
  let trying = false;
  let capped = false;
  const go = (n: number) => {
    at = Math.max(0, Math.min(steps.length - 1, n));
    // The first frames after a change are still settling.
    skip = 8;
    good = bad = 0;
  };
  return {
    get step(): Step {
      return steps[at];
    },
    get refresh(): number {
      return refresh;
    },
    /** Whether a refresh this long after the last drawn frame should draw. */
    due(gap: number): boolean {
      return steps[at].every === 1 || gap > refresh * 1.5;
    },
    /** Told each drawn frame's gap in ms. True when the step changed. */
    saw(gap: number): boolean {
      if (capped || gap > 250 || skip-- > 0) return false;
      gaps.push(gap);
      if (gaps.length < LOOK) return false;
      const sorted = gaps.sort((a, b) => a - b);
      gaps = [];
      const was = steps[at];
      const mid = sorted[LOOK / 2];
      // The quickest few say how often the screen refreshes.
      refresh = Math.max(4, Math.min(refresh, sorted[4]));
      const list = refresh < 12 ? FAST : PLAIN;
      if (list !== steps) {
        steps = list;
        at = Math.max(
          0,
          list.findIndex((s) => s.ratio === was.ratio && s.every === was.every),
        );
      }
      const goal = refresh * steps[at].every;
      const late = sorted.filter((g) => g > goal * 1.4).length / LOOK;
      if (late > 0.15 || mid > 21) {
        good = 0;
        // One hiccup is the machine's own business. Two in a row is a pattern.
        if (++bad < 2 && late < 0.6) return false;
        if (trying) {
          // It was as good as it gets a step down.
          trying = false;
          ease *= 2.5;
          go(at + 1);
          return true;
        }
        // Fewer pixels don't help when a battery saver holds the screen back.
        worse = before && mid > before * 0.9 && mid > 21 ? worse + 1 : 0;
        before = mid;
        if (worse >= 2) {
          capped = true;
          go(0);
          return true;
        }
        if (at === steps.length - 1) return false;
        go(at + (late > 0.6 && mid > 1.8 * goal ? 2 : 1));
        return true;
      }
      before = worse = bad = 0;
      good = late < 0.05 ? good + (LOOK * mid) / 1000 : 0;
      if (good > 3) trying = false;
      if (at > 0 && good > ease) {
        trying = true;
        go(at - 1);
        return true;
      }
      return false;
    },
  };
}
export type Pace = ReturnType<typeof makePace>;
