/**
 * The same globe with no WebGL: flat land, with its coasts and borders. For an
 * old browser, or one that would draw 3D without a graphics chip.
 */
import { toV3, turnOf } from "./globe-math";
import type { GlobeInk, Ink, Scene } from "./globe-gl";
import type { Mesh, Strokes, Surface } from "./globe-mesh";

const css = (ink: Ink) =>
  `rgb(${ink.map((v) => Math.round(v * 255)).join(",")})`;

export function createFlatInk(canvas: HTMLCanvasElement): GlobeInk | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let mesh: Mesh | null = null;
  let scale = 1;
  let spots = new Float32Array(0);

  function stroke(
    s: Scene,
    m: ReturnType<typeof turnOf>,
    lines: Strokes,
    color: Ink,
    wide: number,
    every: number,
  ): void {
    const r = s.view.r * scale;
    const [cx, cy] = [s.cx * scale, s.cy * scale];
    ctx!.beginPath();
    let down = false;
    let gap = 0;
    for (let i = 0; i < lines.length; i += 4) {
      const ends = lines[i + 3] < 0.5;
      if (down && !ends && ++gap < every) continue;
      gap = 0;
      const [x, y, z] = [lines[i], lines[i + 1], lines[i + 2]];
      if (m[2][0] * x + m[2][1] * y + m[2][2] * z < 0) {
        down = false;
        continue;
      }
      const px = cx + r * (m[0][0] * x + m[0][1] * y + m[0][2] * z);
      const py = cy - r * (m[1][0] * x + m[1][1] * y + m[1][2] * z);
      if (down) ctx!.lineTo(px, py);
      else ctx!.moveTo(px, py);
      down = !ends;
    }
    ctx!.strokeStyle = css(color);
    ctx!.lineWidth = wide;
    ctx!.stroke();
  }

  /** Every triangle that faces this way, filled as one shape so no seams show. */
  function fill(
    s: Scene,
    m: ReturnType<typeof turnOf>,
    { points, index }: Surface,
    color: Ink,
  ): void {
    const r = s.view.r * scale;
    const [cx, cy] = [s.cx * scale, s.cy * scale];
    const n = points.length / 3;
    if (spots.length < n * 3) spots = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i += 3) {
      const [x, y, z] = [points[i], points[i + 1], points[i + 2]];
      spots[i] = cx + r * (m[0][0] * x + m[0][1] * y + m[0][2] * z);
      spots[i + 1] = cy - r * (m[1][0] * x + m[1][1] * y + m[1][2] * z);
      spots[i + 2] = m[2][0] * x + m[2][1] * y + m[2][2] * z;
    }
    const [W, H] = [canvas.width, canvas.height];
    ctx!.beginPath();
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      if (spots[a + 2] < -0.04 || spots[b + 2] < -0.04 || spots[c + 2] < -0.04)
        continue;
      const [ax, ay, bx, by] = [spots[a], spots[a + 1], spots[b], spots[b + 1]];
      const [dx, dy] = [spots[c], spots[c + 1]];
      if (
        Math.max(ax, bx, dx) < 0 ||
        Math.min(ax, bx, dx) > W ||
        Math.max(ay, by, dy) < 0 ||
        Math.min(ay, by, dy) > H
      )
        continue;
      ctx!.moveTo(ax, ay);
      ctx!.lineTo(bx, by);
      ctx!.lineTo(dx, dy);
    }
    ctx!.fillStyle = css(color);
    ctx!.fill();
  }

  return {
    resize(width, height, per) {
      scale = per;
      canvas.width = width;
      canvas.height = height;
    },
    shape(next) {
      mesh = next;
    },
    relief() {},
    draw(s) {
      const { view, colors } = s;
      const [cx, cy, r] = [s.cx * scale, s.cy * scale, view.r * scale];
      ctx.fillStyle = css(colors.space);
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const off = Math.max(3, Math.round(7 * scale));
      for (const [dx, radius, color] of [
        [off, r + 1.5, colors.drop],
        [0, r + 1.5, colors.ink],
        [0, r, colors.sea],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dx, radius, 0, Math.PI * 2);
        ctx.fillStyle = css(color);
        ctx.fill();
      }
      const m = turnOf(view);
      // Further out a point in four is plenty.
      const every = view.r < s.base * 1.8 ? 4 : view.r < s.base * 5 ? 2 : 1;
      if (mesh) {
        fill(s, m, mesh.land, colors.land[1]);
        fill(s, m, mesh.lakes, colors.sea);
        stroke(s, m, mesh.borders, colors.border, 1, every);
        stroke(s, m, mesh.shore, colors.coast, 1, every);
        stroke(s, m, mesh.coast, colors.coast, 1, every);
      }
      if (s.path && s.path.length > 1)
        stroke(
          s,
          m,
          Float32Array.from(
            s.path.flatMap((p, i) => [
              ...toV3(p),
              i === s.path!.length - 1 ? 0 : 1,
            ]),
          ),
          colors.line,
          2,
          1,
        );
    },
    destroy() {},
  };
}
