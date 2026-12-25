/**
 * The angler on the fishing page's bank: the hiking page's hiker with a vest
 * and a rod. The rod and line bend and swing, so they're drawn every frame
 * (fishing-cast.ts); he's one of a few still poses.
 */
import { put, type Pixels, type RGB } from "./hiking-scene";
import { NAVY, hex, mix } from "./real-view";

export const ANGLER = { W: 34, H: 34, foot: 31, hip: 14 };
export const POSES = [
  "rest",
  "back",
  "throw",
  "strike",
  "reel",
  "low",
] as const;
export type Pose = (typeof POSES)[number];

/** Where the rod leaves his hands in each pose, from the middle of his feet. */
export const GRIP: Record<Pose, [x: number, y: number]> = {
  rest: [7, -17],
  back: [-1, -24],
  throw: [10, -20],
  strike: [2, -22],
  reel: [5, -18],
  low: [8, -15],
};

/** Him facing right in `pose`, his feet on row `ANGLER.foot`. */
export function drawAngler(
  f: Pixels,
  pose: Pose,
  waders: boolean,
  dark: boolean,
): void {
  f.d.fill(0);
  const c = (h: string) => (dark ? mix(hex(h), NAVY, 0.28) : hex(h));
  const ink = c("#1d1a18");
  const skin = c("#e3a983");
  const hair = c("#5b3a24");
  const hairLo = c("#452a19");
  const shirt = c("#e9e2d2");
  const shirtLo = c("#c4b9a4");
  const vest = c("#7b8052");
  const vestLo = c("#5b6040");
  const pants = c(waders ? "#6b6a50" : "#3b4048");
  const pantsLo = c(waders ? "#4e4e3b" : "#272b31");
  const boot = c(waders ? "#3a3a30" : "#7a4a2b");
  const lean =
    pose === "strike" || pose === "reel" ? -2 : pose === "throw" ? 2 : 0;
  const { hip, foot } = ANGLER;
  const hipY = foot - 9;
  const line = (a: number[], b: number[], col: RGB, wide = 1) => {
    const n = Math.max(
      1,
      Math.round(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))),
    );
    for (let i = 0; i <= n; i++)
      for (let k = 0; k < wide; k++)
        put(
          f,
          Math.round(a[0] + ((b[0] - a[0]) * i) / n) + k,
          Math.round(a[1] + ((b[1] - a[1]) * i) / n),
          col,
        );
  };
  const leg = (dx: number, col: RGB) => {
    line([hip, hipY], [hip + dx * 0.6 + 0.6, hipY + 5], col, 3);
    line([hip + dx * 0.6 + 0.6, hipY + 5], [hip + dx, foot - 1], col, 2);
    line([hip + dx, foot], [hip + dx + 3, foot], boot);
  };
  leg(-3, pantsLo);
  leg(3, pants);
  // Body, a touch wider at the shoulders, leaning with the pose.
  const at = (y: number) => hip + Math.round((lean * -y) / 11);
  const hand: [number, number] = [hip + GRIP[pose][0], foot + GRIP[pose][1]];
  const arm = (from: number[], to: number[], sleeve: RGB) => {
    const elbow = [
      (from[0] + to[0]) / 2 + (pose === "back" ? 2 : -0.5),
      (from[1] + to[1]) / 2 + 2.4,
    ];
    line(from, elbow, sleeve, 2);
    line(elbow, to, sleeve, 2);
    put(f, Math.round(to[0]), Math.round(to[1]), skin);
    put(f, Math.round(to[0]) + 1, Math.round(to[1]), skin);
    put(f, Math.round(to[0]) + 1, Math.round(to[1]) - 1, skin);
  };
  arm([at(-9) + 2, hipY - 9], [hand[0] - 2, hand[1] + 2], shirtLo);
  for (let y = -11; y <= 0; y++) {
    const x = at(y);
    for (let k = 0; k <= 4; k++) {
      let col = k === 0 ? vestLo : k === 4 ? shirt : vest;
      if (y <= -10) col = k === 0 ? shirtLo : shirt;
      if (y === -4 && k > 0 && k < 3) col = vestLo;
      if (y === -7 && k === 2) col = shirtLo;
      if (waders && y > -4) col = k === 0 ? pantsLo : pants;
      put(f, x + k, hipY + y, col);
    }
  }
  // His head: brown curls over the back and top.
  const hx = at(-12) + 1;
  const hy = hipY - 17;
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 4; x++) put(f, hx + x, hy + y, skin);
  put(f, hx + 1, hy + 5, skin);
  put(f, hx + 2, hy + 5, skin);
  for (let x = -1; x <= 3; x++) put(f, hx + x, hy - 1, hair);
  for (let x = 0; x <= 2; x++) put(f, hx + x, hy - 2, x === 1 ? hair : hairLo);
  for (let y = 0; y < 4; y++) put(f, hx - 1, hy + y, y % 2 ? hairLo : hair);
  put(f, hx, hy, hair);
  put(f, hx + 1, hy, hair);
  put(f, hx, hy + 1, hair);
  put(f, hx + 3, hy + 2, ink);
  put(f, hx + 4, hy + 3, skin);
  arm([at(-9) + 2, hipY - 9], hand, shirt);
}
