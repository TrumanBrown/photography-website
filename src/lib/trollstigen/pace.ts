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
  ...PIXELS.map((ratio) => ({ ratio, every: 2 as const })),
];
const PLAIN: Step[] = PIXELS.map((ratio) => ({ ratio, every: 1 }));
/** Frames looked at before deciding. */
const LOOK = 48;

/**
 * Milliseconds between refreshes with nothing being drawn, so a screen held at
 * 30 by a battery saver isn't taken for a slow machine.
 */
export function restingRefresh(): Promise<number> {
  return new Promise((done) => {
    // A hidden page gets no frames at all.
    const late = setTimeout(() => done(1000 / 60), 400);
    const gaps: number[] = [];
    let last = 0;
    const look = (now: number) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 6) requestAnimationFrame(look);
      else {
        clearTimeout(late);
        done(gaps.sort((a, b) => a - b)[2]);
      }
    };
    requestAnimationFrame(look);
  });
}

/** Starts from the screen's resting refresh, in milliseconds. */
export function makePace(resting = 1000 / 60) {
  let gaps: number[] = [];
  let refresh = Math.max(4, Math.min(34, resting));
  let steps = refresh < 12 ? FAST : PLAIN;
  let at = 0;
  // A page that has just loaded always stumbles a little.
  let skip = 60;
  /** Where it stood before cutting pixels, to see whether that helped. */
  let before: { at: number; mid: number; late: number } | null = null;
  /** Seconds left of leaving it alone, and how long the next spell is. */
  let hold = 0;
  let spell = 30;
  let bad = 0;
  let good = 0;
  /** Seconds of ease before trying for more. Longer each time that fails. */
  let ease = 5;
  let trying = false;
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
      if (gap > 250 || skip-- > 0) return false;
      hold -= gap / 1000;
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
      if (late > 0.15 || mid > Math.max(21, refresh * 1.25)) {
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
        if (hold > 0) return false;
        // Fewer pixels don't always help: a battery saver may hold the screen
        // back, or something else may be keeping the chip busy. Frames land on
        // whole refreshes, so it takes two cuts to tell.
        if (before && at - before.at >= 2) {
          if (mid > before.mid * 0.92 && late > before.late * 0.75) {
            hold = spell;
            spell *= 3;
            go(before.at);
            before = null;
            return true;
          }
          before = null;
        }
        if (at === steps.length - 1) return false;
        if (steps[at + 1].ratio < steps[at].ratio) before ??= { at, mid, late };
        go(at + 1);
        return true;
      }
      before = null;
      bad = 0;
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
