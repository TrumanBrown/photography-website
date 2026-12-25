/**
 * The hiker on Sea to Everest: the hiking page's (hiking-scene.ts), seen from
 * behind as he climbs, in what he'd be wearing at that height. All of it is
 * drawn once onto one sheet, a row for each outfit.
 */
import { put, type Pixels } from "../hobbies/hiking-scene";
import { hex, type RGB } from "../hobbies/real-view";
import { LIT } from "./cliff";
import { KITS, type Kit } from "./world";

export const MAN = { W: 34, H: 40, foot: 35 };
/** Eight frames of climbing, then standing, taking a photo, and at the top. */
export const STEPS = 8;
export const POSE = { stand: 8, camera: 9, cheer: 10, cheer2: 11 };
export const POSES = 12;

interface Colours {
  top: string[];
  legs: string[];
  pack: string[];
  hat: string[];
  boot: string;
  hand: string;
}
const WEAR: Record<Kit, Colours> = {
  diver: {
    top: ["#14202c", "#223446", "#35506a"],
    legs: ["#14202c", "#1c2b3a", "#2b4257"],
    pack: ["#a77a12", "#e0a820", "#f6cf5c"],
    hat: ["#14202c", "#223446", "#35506a"],
    boot: "#f0b52c",
    hand: "#e3a983",
  },
  hiker: {
    top: ["#b0a48e", "#d9d0bd", "#f1ebdd"],
    legs: ["#272b31", "#3b4048", "#525963"],
    pack: ["#15595f", "#1f7f86", "#35a5ab"],
    hat: ["#3c2618", "#5b3a24", "#7d5434"],
    boot: "#7a4a2b",
    hand: "#e3a983",
  },
  jacket: {
    top: ["#1c3f86", "#2c5db8", "#5489dc"],
    legs: ["#272b31", "#3b4048", "#525963"],
    pack: ["#15595f", "#1f7f86", "#35a5ab"],
    hat: ["#8f2a1c", "#cf4327", "#f0714c"],
    boot: "#7a4a2b",
    hand: "#33383f",
  },
  suit: {
    top: ["#9c2f12", "#dc5320", "#ff8a4a"],
    legs: ["#9c2f12", "#d24c1c", "#f0743a"],
    pack: ["#15595f", "#1f7f86", "#35a5ab"],
    hat: ["#a9b2bf", "#dfe5ec", "#ffffff"],
    boot: "#f2c230",
    hand: "#23272d",
  },
  oxygen: {
    top: ["#9c2f12", "#dc5320", "#ff8a4a"],
    legs: ["#9c2f12", "#d24c1c", "#f0743a"],
    pack: ["#15595f", "#1f7f86", "#35a5ab"],
    hat: ["#a9b2bf", "#dfe5ec", "#ffffff"],
    boot: "#f2c230",
    hand: "#23272d",
  },
};

export function drawMan(
  f: Pixels,
  x0: number,
  y0: number,
  kit: Kit,
  pose: number,
): void {
  const k = WEAR[kit];
  const [top, legs, pack, hat] = [k.top, k.legs, k.pack, k.hat].map((s) =>
    s.map(hex),
  );
  const boot = hex(k.boot);
  const hand = hex(k.hand);
  const skin = hex("#e3a983");
  const ink = hex("#1d1a18");
  const climbing = pose < STEPS;
  const cheer = pose === POSE.cheer || pose === POSE.cheer2;
  const t = (pose / STEPS) * Math.PI * 2;
  const wet = kit === "diver";
  const p = (x: number, y: number, c: RGB) => put(f, x0 + x, y0 + y, c);
  const line = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    c: RGB[],
    wide = 2,
  ) => {
    const n = Math.max(
      1,
      Math.round(Math.max(Math.abs(bx - ax), Math.abs(by - ay))),
    );
    for (let i = 0; i <= n; i++) {
      const x = Math.round(ax + ((bx - ax) * i) / n);
      const y = Math.round(ay + ((by - ay) * i) / n);
      for (let w = 0; w < wide; w++)
        p(x + w, y, c[w === wide - 1 ? 0 : wide === 3 && w === 0 ? 2 : 1]);
    }
  };
  const bob = climbing
    ? Math.round(Math.abs(Math.sin(t)) * 1.4)
    : cheer && pose === POSE.cheer2
      ? 1
      : 0;
  const cx = 16;
  const hip = 23 - bob;
  const neck = hip - 13;

  // Legs: one pushes while the other steps up.
  for (const side of [-1, 1]) {
    const up = climbing
      ? side < 0
        ? Math.max(0, Math.sin(t))
        : Math.max(0, -Math.sin(t))
      : 0;
    const hx = cx + side * 2 - (side < 0 ? 1 : 0);
    const fy = MAN.foot - 1 - up * 7;
    const fx = hx + side * (climbing ? 1 + up * 1.6 : 1);
    const ky = (hip + fy) / 2 - up * 1.5;
    const kx = (hx + fx) / 2 + side * up * 2.6;
    line(hx, hip, kx, ky, legs, 3);
    line(kx, ky, fx, fy, legs, 3);
    if (wet) {
      for (let r = 0; r < 6; r++)
        for (let d = -1; d <= 2; d++)
          p(
            Math.round(fx + d + side * r * 0.2),
            Math.round(fy) + r,
            d < 1 ? boot : hex("#b98414"),
          );
    } else
      for (let d = 0; d <= 3; d++) {
        p(Math.round(fx + d) - (side < 0 ? 1 : 0), Math.round(fy) + 1, boot);
        p(
          Math.round(fx + d) - (side < 0 ? 1 : 0),
          Math.round(fy),
          d === 3 ? ink : boot,
        );
      }
  }
  // Arms: they reach by turns, opposite the legs.
  const arm = (side: number, hx: number, hy: number, bend = 2) => {
    const sx = cx + side * 5 - (side < 0 ? 1 : 0);
    const sy = neck + 2;
    const ex = (sx + hx) / 2 + side * bend;
    const ey = (sy + hy) / 2;
    line(sx, sy, ex, ey, top, 3);
    line(ex, ey, hx, hy, top, 2);
    p(Math.round(hx), Math.round(hy) - 1, hand);
    p(Math.round(hx) + 1, Math.round(hy) - 1, hand);
    p(Math.round(hx), Math.round(hy) - 2, hand);
  };
  if (climbing)
    for (const side of [-1, 1]) {
      const up = side < 0 ? Math.sin(t + Math.PI) : Math.sin(t);
      arm(side, cx + side * (5 + (wet ? 3 : 1)), neck - 1 - up * 5, 2.4);
    }
  else if (cheer) {
    arm(-1, cx - 9, neck - 8, 1);
    arm(1, cx + 9, neck - (pose === POSE.cheer2 ? 10 : 8), 1);
    if (kit === "oxygen" || kit === "suit") {
      // The ice axe, over his head.
      const y = neck - (pose === POSE.cheer2 ? 19 : 17);
      for (let r = 0; r < 9; r++) p(cx + 10, y + r, hex("#c9a05a"));
      for (let d = -3; d <= 3; d++)
        p(cx + 10 + d, y - 1, hex(d < 0 ? "#e6ebef" : "#9aa3ad"));
    }
  } else if (pose === POSE.camera) {
    arm(-1, cx - 6, hip - 1, 1);
    line(cx + 5, neck + 2, cx + 9, neck + 1, top, 2);
    line(cx + 9, neck + 1, cx + 9, neck - 3, top, 2);
  } else {
    arm(-1, cx - 6, hip - 1, 1);
    arm(1, cx + 5, hip - 1, 1);
  }

  // His back, then the pack over it.
  for (let y = neck; y <= hip; y++)
    for (let d = -5; d <= 5; d++) {
      if ((y === neck || y === hip) && Math.abs(d) > 3) continue;
      p(cx + d, y, top[d < -2 ? 2 : d < 3 ? 1 : 0]);
    }
  if (cheer) {
    // Turned round to face you, straps and all.
    for (let y = neck + 1; y < hip - 3; y++) {
      p(cx - 3, y, pack[1]);
      p(cx + 3, y, pack[0]);
    }
    for (let d = -4; d <= 4; d++) p(cx + d, hip - 3, pack[0]);
  } else if (wet) {
    // One yellow tank.
    for (let y = neck + 1; y <= hip - 1; y++)
      for (let d = -2; d <= 2; d++)
        if (!(y === neck + 1 && Math.abs(d) === 2))
          p(cx + d, y, pack[d < 0 ? 2 : d < 2 ? 1 : 0]);
    p(cx, neck, hex("#9aa3ad"));
    p(cx + 1, neck, hex("#5b636d"));
  } else {
    for (let y = neck + 1; y <= hip + 1; y++)
      for (let d = -4; d <= 4; d++) {
        if ((y === neck + 1 || y === hip + 1) && Math.abs(d) === 4) continue;
        const flap = y === neck + 4 || y === hip - 3;
        p(cx + d, y, pack[flap ? 0 : d < -1 ? 2 : d < 3 ? 1 : 0]);
      }
    // The sleeping pad, or the oxygen.
    if (kit === "oxygen")
      for (let y = neck - 1; y <= hip - 1; y++)
        for (let d = 1; d <= 3; d++)
          p(
            cx + d,
            y,
            hex(d === 1 ? "#ffc24a" : d === 2 ? "#e89418" : "#a8640c"),
          );
    else
      for (let d = -4; d <= 4; d++) {
        p(cx + d, hip + 2, hex("#d9b04a"));
        p(cx + d, hip + 3, hex("#9a7626"));
      }
  }

  // His head.
  const hy = neck - 7;
  for (let y = 0; y < 7; y++)
    for (let d = -3; d <= 3; d++) {
      if ((y === 0 || y === 6) && Math.abs(d) === 3) continue;
      p(cx + d, hy + y, hat[d < -1 ? 2 : d < 2 ? 1 : 0]);
    }
  if (cheer) {
    for (let y = 3; y < 7; y++)
      for (let d = -2; d <= 2; d++) p(cx + d, hy + y, skin);
    if (kit === "oxygen" || kit === "suit")
      for (let d = -2; d <= 2; d++)
        p(cx + d, hy + 3, hex(d < 0 ? "#f0a03a" : "#7a3f10"));
    else {
      p(cx - 1, hy + 4, ink);
      p(cx + 1, hy + 4, ink);
    }
    p(cx, hy + 6, hex("#b8705a"));
  } else if (kit === "hiker" || kit === "jacket")
    for (let d = -2; d <= 2; d++) p(cx + d, hy + 6, skin);
  if (kit === "hiker") {
    p(cx - 4, hy + 3, hat[1]);
    p(cx + 3, hy + 1, hat[0]);
    p(cx - 2, hy - 1, hat[1]);
    p(cx, hy - 1, hat[1]);
    p(cx + 1, hy - 1, hat[0]);
  }
  if (kit === "jacket") {
    p(cx, hy - 1, hex("#f7f0e2"));
    p(cx + 1, hy - 1, hex("#d8cfbb"));
    p(cx, hy - 2, hex("#f7f0e2"));
    for (let d = -3; d <= 3; d++) p(cx + d, hy + 4, hex("#f7f0e2"));
  }
  if (kit === "suit" || kit === "oxygen") {
    // Helmet, and a headlamp once it's dark.
    for (let d = -3; d <= 3; d++) p(cx + d, hy + 5, top[d < 0 ? 1 : 0]);
    p(cx + (cheer ? 0 : 3), hy + 1, [255, 246, 200]);
    const i =
      ((y0 + hy + 1 - (f.y0 ?? 0)) * f.W + x0 + cx + (cheer ? 0 : 3)) * 4 + 3;
    f.d[i] = LIT;
  }
  if (wet) {
    for (let d = -3; d <= 3; d++) p(cx + d, hy + 3, hex("#0b1118"));
    for (let r = -4; r < 3; r++)
      p(cx + 4, hy + r, hex(r < -2 ? "#ff8a3a" : "#e6ebef"));
  }
  if (pose === POSE.camera) {
    for (let y = 0; y < 5; y++)
      for (let d = 0; d < 6; d++)
        p(cx + 7 + d, hy + 2 + y, d === 0 || y === 4 ? ink : hex("#33363c"));
    p(cx + 9, hy + 1, ink);
    p(cx + 10, hy + 1, ink);
    p(cx + 10, hy + 4, hex("#8fb6dc"));
    p(cx + 11, hy + 4, hex("#5b86b8"));
    p(cx + 8, hy + 7, hand);
    p(cx + 9, hy + 7, hand);
  }
}

/** Every outfit in every pose, on one sheet. */
export function manSheet(): Pixels {
  const f: Pixels = {
    W: MAN.W * POSES,
    H: MAN.H * KITS.length,
    d: new Uint8ClampedArray(MAN.W * POSES * MAN.H * KITS.length * 4),
  };
  KITS.forEach((kit, j) => {
    for (let i = 0; i < POSES; i++) drawMan(f, i * MAN.W, j * MAN.H, kit, i);
  });
  return f;
}
