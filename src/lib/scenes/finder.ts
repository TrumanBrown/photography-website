import type { Painter } from "./engine";
import { backOut, lerp, seg, smootherstep } from "./stage";

const LOCK_MS = 180;
/** Half the box once it's locked on, card units. */
const BOX = 44;

/** Narrow nature's finder (globe.ts), closing on (x, y) and locking on with a label. */
export function finder(
  p: Painter,
  x: number,
  y: number,
  t: number,
  findFrom: number,
  lockAt: number,
  label: string,
  fade: number,
  from = 260,
) {
  const find = seg(t, findFrom, lockAt);
  if (find <= 0) return;
  const lock = seg(t, lockAt, lockAt + LOCK_MS);
  const pulse = 1 - 0.12 * Math.sin(Math.PI * lock);
  const half = lerp(from, BOX, backOut(find, 1.1)) * pulse;
  const alpha = smootherstep(find / 0.25) * fade;
  if (alpha <= 0) return;
  const arm = Math.min(half * 0.45, 12 + half * 0.1);
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const cx = x + sx * half;
    const cy = y + sy * half;
    p.line(
      [
        [cx, cy - sy * arm],
        [cx, cy],
        [cx - sx * arm, cy],
      ],
      { width: 2.5, color: "red", alpha, halo: 2 },
    );
  }
  const tick = smootherstep(lock / 0.6) * alpha;
  if (tick <= 0) return;
  const inner = half * lerp(1, 0.45, smootherstep(lock));
  for (const [a, b] of [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ])
    p.line(
      [
        [x + a * half, y + b * half],
        [x + a * inner, y + b * inner],
      ],
      { width: 2, color: "red", alpha: tick, halo: 1.5 },
    );
  p.label(label, x - half, y + half, { dy: 9, color: "red", alpha: tick });
}
