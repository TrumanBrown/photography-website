/**
 * The car: a small hatchback modelled in code, not any real make. Its skin is
 * drawn through cross-sections along its length, with the back end shaped
 * separately so its tailgate, bumper and lamps curve round the corners. The
 * back's details (lamps, shut lines, the plate's recess, the bumper) are
 * painted on in metres, with their depth and shine.
 *
 * It folds: `dent` pushes the metal in where the physics (car.ts) says it was
 * hit, crinkles it, scuffs the paint, cracks the glass, and knocks off what's
 * loose. x right, y forward, z up, from its centre of mass.
 */
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  Quaternion,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
  type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { HUBS, WHEEL, type Dent } from "./car";
import { joined, move, wheel } from "./models";
import type { V3 } from "./terrain";

type Curve = [at: number, v: number][];
/** A smooth line through points, flat past its ends (monotone, so it never overshoots). */
function along(c: Curve, x: number): number {
  if (x <= c[0][0]) return c[0][1];
  const n = c.length - 1;
  if (x >= c[n][0]) return c[n][1];
  let i = 0;
  while (x > c[i + 1][0]) i++;
  const m = (k: number) => (c[k + 1][1] - c[k][1]) / (c[k + 1][0] - c[k][0]);
  const tan = (k: number) => {
    if (k === 0) return m(0);
    if (k === n) return m(n - 1);
    const [a, b] = [m(k - 1), m(k)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = c[i + 1][0] - c[i][0];
  const t = (x - c[i][0]) / h;
  const [t2, t3] = [t * t, t * t * t];
  return (
    (2 * t3 - 3 * t2 + 1) * c[i][1] +
    (t3 - 2 * t2 + t) * h * tan(i) +
    (-2 * t3 + 3 * t2) * c[i + 1][1] +
    (t3 - t2) * h * tan(i + 1)
  );
}

/* The car's lines, front at +2: half its width, its underside, its shoulder and its middle on top. Heights from the road. */
// prettier-ignore
const WIDE: Curve = [[-2, 0.79], [-1.8, 0.835], [-1.3, 0.865], [0, 0.87], [1.25, 0.86], [1.65, 0.82], [1.88, 0.73], [1.98, 0.6], [2, 0.52]];
// prettier-ignore
const UNDER: Curve = [[-2, 0.27], [-1.6, 0.23], [1.5, 0.2], [1.88, 0.24], [2, 0.34]];
// prettier-ignore
const SHOULDER: Curve = [[-2, 0.955], [-1.3, 0.965], [0, 0.93], [0.85, 0.9], [1.35, 0.85], [1.75, 0.76], [1.93, 0.67], [2, 0.6]];
// prettier-ignore
const TOP: Curve = [[-2, 1.37], [-1.66, 1.405], [-1.2, 1.445], [-0.5, 1.475], [0, 1.45], [0.14, 1.415], [0.34, 1.3], [0.82, 1.0], [0.92, 0.965], [1.3, 0.915], [1.7, 0.825], [1.92, 0.71], [2, 0.62]];
/** How far back the rear goes at each height: the bumper, the step above it, the tailgate, the window. */
// prettier-ignore
const REAR: Curve = [[0.24, -1.79], [0.29, -1.88], [0.35, -1.95], [0.43, -1.982], [0.56, -1.992], [0.61, -1.982], [0.636, -1.95], [0.652, -1.925], [0.8, -1.925], [0.94, -1.905], [1.0, -1.888], [1.05, -1.862], [1.3, -1.705], [1.36, -1.672]];
const COM = 0.5;
/** Where the sides hand over to the back. */
const SEAM = -1.3;
const ROOF_END = -1.67;
const FINE = 3;

const ARCH = 0.375;
type Skin = "paint" | "glass" | "trim" | "lamp" | "rear";
const RED = "#8e1216";

/** Half a slice across the car, from the middle underneath round to the middle on top. */
function slice(y: number): [number, number][] {
  const w = along(WIDE, y);
  const b = along(UNDER, y);
  const s = along(SHOULDER, y);
  const t = Math.max(s + 0.012, along(TOP, y));
  const lean = (z: number) => w * 0.955 - Math.max(0, z - s) * 0.46;
  const zr = Math.max(s + 0.01, t - 0.075);
  const zw = Math.min(zr, s + 0.03);
  const raw: [number, number][] = [
    [0, b],
    [w * 0.74, b],
    [w * 0.93, b + 0.045],
    [w * 0.985, b + 0.15],
    [w, b + (s - b) * 0.52],
    [w, b + (s - b) * 0.72],
    [w * 0.985, s - 0.045],
    [w * 0.962, s],
    [lean(zw), zw],
    [lean((zw + zr) / 2), (zw + zr) / 2],
    [lean(zr), zr],
    [lean(zr) - 0.035, t - 0.032],
    [lean(zr) * 0.72, t - 0.008],
    [lean(zr) * 0.36, t],
    [0, t + 0.002],
  ];
  const t0 = t;
  const line = new CatmullRomCurve3(
    raw.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    "centripetal",
  );
  const n = (raw.length - 1) * FINE;
  return Array.from({ length: n + 1 }, (_, i) => {
    const k = Math.min(raw.length - 2, Math.floor(i / FINE));
    const t = i / FINE - k;
    const [a, b] = [raw[k], raw[k + 1]];
    // Where the hood has no window over it these points bunch up, and a curve would loop.
    if (k > 5 && k < 12 && t0 - s < 0.14)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const p = line.getPoint(i / n);
    return [i === 0 || i === n ? 0 : p.x, p.z];
  });
}
/** How far out the side is at a height, on the slice at `y`. */
function sideAt(s: [number, number][], z: number): number {
  let k = 2 * FINE;
  while (k < 10 * FINE - 1 && s[k + 1][1] < z) k++;
  const [a, b] = [s[k], s[k + 1]];
  const t = Math.max(0, Math.min(1, (z - a[1]) / Math.max(1e-4, b[1] - a[1])));
  return a[0] + (b[0] - a[0]) * t;
}

/** A skin's points, all its triangles (for its curve), and the ones each material draws. */
interface Sheet {
  pos: number[];
  uv: number[];
  all: number[];
  faces: Partial<Record<Skin, number[]>>;
}

function sides(): Sheet {
  // prettier-ignore
  const ys = new Set<number>([-1.72, ROOF_END, SEAM, -1.22, -0.5, -0.42, 0.14, 0.34, 0.82, 0.92, 1.98, 1.992, 2]);
  for (let y = -1.62; y < 1.97; y += 0.05)
    if (![...ys].some((v) => Math.abs(v - y) < 0.02))
      ys.add(Math.round(y * 1000) / 1000);
  const Y = [...ys].sort((a, b) => a - b);
  const half = Y.map(slice);
  const K = half[0].length;
  const W = K * 2 - 1;
  const pos: number[] = [];
  const uv: number[] = [];
  Y.forEach((y, i) => {
    for (let c = 0; c < W; c++) {
      const k = c < K ? c : W - 1 - c;
      const [x, z] = half[i][k];
      pos.push(c < K ? x : -x, y, z - COM);
      uv.push(0, 0);
    }
  });
  const skin = (y: number, k: number): Skin | null => {
    if (y < SEAM && k < 10) return null;
    if (y < ROOF_END) return null;
    const cabin = along(TOP, y) - along(SHOULDER, y) > 0.14;
    const door = cabin && y > -1.22 && y < 0.72;
    if (k <= 1) return "trim";
    if (k === 2 && y < 1.9) return "trim";
    if ((k === 8 || k === 9) && door)
      return y < -0.42 && y > -0.5 ? "trim" : "glass";
    if (k === 7 && door) return "trim";
    if (k >= 11 && y > 0.14 && y < 0.82) return "glass";
    if (k >= 11 && y > 0.82 && y < 0.92) return "trim";
    if ((k === 5 || k === 6) && y > 1.56 && y < 1.93) return "lamp";
    return "paint";
  };
  const all: number[] = [];
  const faces: Record<string, number[]> = {
    paint: [],
    glass: [],
    trim: [],
    lamp: [],
  };
  for (let i = 0; i < Y.length - 1; i++)
    for (let c = 0; c < W - 1; c++) {
      const k = Math.floor((c < K - 1 ? c : W - 2 - c) / FINE);
      const [a, b, d, e] = [
        i * W + c,
        i * W + c + 1,
        (i + 1) * W + c + 1,
        (i + 1) * W + c,
      ];
      const f = [a, d, b, a, e, d];
      all.push(...f);
      const s = skin((Y[i] + Y[i + 1]) / 2, k);
      if (s) faces[s].push(...f);
    }
  // Its flat nose.
  const last = Y.length - 1;
  const mid = pos.length / 3;
  pos.push(0, 2, (half[last][0][1] + half[last][K - 1][1]) / 2 - COM);
  uv.push(0, 0);
  for (let c = 0; c < W - 1; c++) {
    const f = [mid, last * W + c + 1, last * W + c];
    all.push(...f);
    faces[Math.min(c, W - 2 - c) < 3 * FINE ? "trim" : "paint"].push(...f);
  }
  return { pos, uv, all, faces };
}

/** The painted back's size in metres: right round it, and from its foot to the roof. */
const PAINTED = { w: 3, z0: 0.22, h: 1.16 };

function back(): Sheet {
  // prettier-ignore
  const Z = [0.255, 0.27, 0.29, 0.31, 0.335, 0.36, 0.395, 0.43, 0.47, 0.51, 0.555, 0.59, 0.61, 0.625, 0.638, 0.652, 0.675, 0.71, 0.75, 0.79, 0.83, 0.87, 0.905, 0.94, 0.97, 1.0, 1.025, 1.05, 1.09, 1.13, 1.17, 1.21, 1.25, 1.28, 1.305, 1.33];
  const [SIDE, ARC, FACE] = [10, 8, 13];
  const cols = SIDE + ARC + FACE;
  const gutter = (y: number) => slice(y)[10 * FINE];
  const top = gutter(-1.6)[1];
  /** One half of a row, from the overlap on the side round to the middle. */
  const rows = Z.map((z, j) => {
    const end = along(REAR, z);
    // Rounder at the bumper, nearly square up under the spoiler.
    const r = z < 0.64 ? 0.24 : z < 1 ? 0.19 : 0.17 - (z - 1) * 0.36;
    const p: V3[] = [];
    const corner = end + r;
    for (let c = 0; c < SIDE; c++) {
      const y = -1.22 + ((corner + 1.22) * c) / SIDE;
      const s = slice(y);
      const high = s[10 * FINE][1];
      const zz =
        j === Z.length - 1
          ? high
          : z > 1
            ? 1 + ((z - 1) * (high - 1)) / (top - 1 + 0.001)
            : z;
      p.push([sideAt(s, zz), y, Math.min(zz, high)]);
    }
    const s = slice(corner);
    const zz = j === Z.length - 1 ? s[10 * FINE][1] : z;
    const w = sideAt(s, Math.min(zz, s[10 * FINE][1]));
    for (let c = 0; c < ARC; c++) {
      const a = (c / ARC) * (Math.PI / 2);
      p.push([
        w - r + r * Math.cos(a),
        corner - r * Math.sin(a),
        Math.min(zz, top),
      ]);
    }
    const flat = w - r;
    for (let c = 0; c <= FACE; c++) {
      const x = flat * (1 - c / FACE);
      p.push([x, end - 0.03 * (1 - (x / flat) ** 2), Math.min(zz, top)]);
    }
    return p;
  });
  // Metres round from the middle, measured along the tailgate, for every row.
  const mid = rows[20];
  const U = mid.map(() => 0);
  for (let c = cols - 1; c >= 0; c--)
    U[c] =
      U[c + 1] +
      Math.hypot(mid[c][0] - mid[c + 1][0], mid[c][1] - mid[c + 1][1]);
  const W = cols * 2 + 1;
  const pos: number[] = [];
  const uv: number[] = [];
  Z.forEach((z, j) => {
    for (let c = 0; c < W; c++) {
      const k = c <= cols ? c : W - 1 - c;
      const [x, y, h] = rows[j][k];
      pos.push(c <= cols ? x : -x, y, h - COM);
      uv.push(
        0.5 + ((c <= cols ? 1 : -1) * U[k]) / PAINTED.w,
        (z - PAINTED.z0) / PAINTED.h,
      );
    }
  });
  const all: number[] = [];
  const faces = { rear: [] as number[], glass: [] as number[] };
  for (let j = 0; j < Z.length - 1; j++)
    for (let c = 0; c < W - 1; c++) {
      const a = j * W + c;
      const f = [a, a + W + 1, a + 1, a, a + W, a + W + 1];
      all.push(...f);
      const k = c < cols ? c : W - 2 - c;
      const z = (Z[j] + Z[j + 1]) / 2;
      if (k < 1) continue;
      faces[
        Math.min(U[k], U[k + 1] + 0.001) < 0.55 && z > 1.05 && z < 1.28
          ? "glass"
          : "rear"
      ].push(...f);
    }
  return { pos, uv, all, faces };
}

/* ------------------------------------------------- what's painted on it */

interface Painted {
  colour: Texture;
  /** Red: lacquered. Green: rough. Blue: metal. */
  finish: Texture;
  bumps: Texture;
  lit: Texture;
}
function paintBack(): Painted {
  const [PX, PY] = [2048, 1024];
  const sheet = (fill: string) => {
    const c = document.createElement("canvas");
    c.width = PX;
    c.height = PY;
    const x = c.getContext("2d")!;
    x.fillStyle = fill;
    x.fillRect(0, 0, PX, PY);
    return x;
  };
  const colour = sheet(RED);
  const finish = sheet("rgb(255,120,0)");
  const bumps = sheet("#808080");
  const lit = sheet("#000");
  const X = (u: number) => (0.5 + u / PAINTED.w) * PX;
  const Y = (z: number) => (1 - (z - PAINTED.z0) / PAINTED.h) * PY;
  const M = PX / PAINTED.w;
  type Pen = CanvasRenderingContext2D;
  type P = [u: number, z: number];
  const path = (x: Pen, p: P[], shut = true, round = 0) => {
    x.beginPath();
    const n = p.length;
    if (!round)
      p.forEach(([u, z], i) =>
        i ? x.lineTo(X(u), Y(z)) : x.moveTo(X(u), Y(z)),
      );
    else {
      const m = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s = m(p[n - 1], p[0]);
      x.moveTo(X(s[0]), Y(s[1]));
      p.forEach((q, i) => {
        const e = m(q, p[(i + 1) % n]);
        x.arcTo(X(q[0]), Y(q[1]), X(e[0]), Y(e[1]), round * M);
      });
    }
    if (shut) x.closePath();
  };
  const fill = (x: Pen, c: string | CanvasGradient, p: P[], round = 0) => {
    path(x, p, true, round);
    x.fillStyle = c;
    x.fill();
  };
  const line = (
    x: Pen,
    c: string,
    w: number,
    p: P[],
    shut = false,
    round = 0,
  ) => {
    path(x, p, shut, round);
    x.strokeStyle = c;
    x.lineWidth = w * M;
    x.lineJoin = "round";
    x.stroke();
  };
  const both = (f: (q: 1 | -1) => void) => {
    f(1);
    f(-1);
  };
  const box = (u0: number, z0: number, u1: number, z1: number): P[] => [
    [u0, z0],
    [u1, z0],
    [u1, z1],
    [u0, z1],
  ];
  /** A gap between two panels. */
  const gap = (p: P[], shut = false, round = 0) => {
    line(colour, "#150405", 0.006, p, shut, round);
    bumps.filter = "blur(2px)";
    line(bumps, "#202020", 0.009, p, shut, round);
    bumps.filter = "none";
    line(finish, "rgb(0,230,0)", 0.006, p, shut, round);
  };

  // The panel under the shoulder catches a little less light.
  const tone = colour.createLinearGradient(0, Y(0.99), 0, Y(0.62));
  tone.addColorStop(0, "rgba(0,0,0,0)");
  tone.addColorStop(1, "rgba(0,0,0,0.16)");
  fill(colour, tone, box(-1.5, 0.62, 1.5, 0.99));

  // The bumper's black lower half, higher in the middle, with fins under it.
  const lower: P[] = [
    [-1.5, 0.2],
    [1.5, 0.2],
    [1.5, 0.335],
    [0.93, 0.34],
    [0.8, 0.385],
    [0.55, 0.392],
    [0.46, 0.475],
    [-0.46, 0.475],
    [-0.55, 0.392],
    [-0.8, 0.385],
    [-0.93, 0.34],
    [-1.5, 0.335],
  ];
  fill(colour, "#141617", lower);
  fill(finish, "rgb(0,185,0)", lower);
  bumps.filter = "blur(3px)";
  fill(bumps, "#5a5a5a", lower);
  bumps.filter = "none";
  const grain = colour.createLinearGradient(0, Y(0.475), 0, Y(0.25));
  grain.addColorStop(0, "#1d2022");
  grain.addColorStop(1, "#08090a");
  fill(colour, grain, box(-0.43, 0.24, 0.43, 0.455), 0.02);
  for (const u of [-0.3, -0.1, 0.1, 0.3]) {
    line(colour, "#2a2e30", 0.008, [
      [u, 0.25],
      [u, 0.37],
    ]);
    line(bumps, "#c8c8c8", 0.012, [
      [u, 0.25],
      [u, 0.37],
    ]);
  }
  // Fog lamp, reversing lamp and the reflectors.
  fill(colour, "#5b0a0d", box(-0.4, 0.405, -0.24, 0.44), 0.01);
  fill(finish, "rgb(255,25,0)", box(-0.4, 0.405, -0.24, 0.44), 0.01);
  fill(colour, "#a9adad", box(0.24, 0.405, 0.4, 0.44), 0.01);
  fill(finish, "rgb(255,25,60)", box(0.24, 0.405, 0.4, 0.44), 0.01);
  both((q) => {
    fill(colour, "#7c0d10", box(q * 0.58, 0.425, q * 0.78, 0.447), 0.006);
    fill(finish, "rgb(255,30,0)", box(q * 0.58, 0.425, q * 0.78, 0.447), 0.006);
    // Parking sensors.
    for (const u of [0.3, 0.68]) {
      colour.beginPath();
      colour.arc(X(q * u), Y(0.545), 0.0115 * M, 0, 7);
      colour.strokeStyle = "#4a090b";
      colour.lineWidth = 2.5;
      colour.stroke();
    }
  });
  // Where the bumper meets the wing, forward to the wheel.
  both((q) =>
    gap([
      [q * 0.62, 0.648],
      [q * 0.9, 0.648],
      [q * 1.5, 0.63],
    ]),
  );
  // Dark in the step above the bumper.
  const step = colour.createLinearGradient(0, Y(0.668), 0, Y(0.628));
  step.addColorStop(0, "rgba(10,2,3,0)");
  step.addColorStop(0.45, "rgba(10,2,3,0.8)");
  step.addColorStop(1, "rgba(10,2,3,0)");
  fill(colour, step, box(-0.72, 0.628, 0.72, 0.668));

  // The plate's recess, its handle and the lights over it.
  const recess: P[] = [
    [-0.33, 0.675],
    [0.33, 0.675],
    [0.36, 0.83],
    [-0.36, 0.83],
  ];
  bumps.filter = "blur(7px)";
  fill(bumps, "#3c3c3c", recess, 0.03);
  bumps.filter = "none";
  const sunk = colour.createLinearGradient(0, Y(0.83), 0, Y(0.675));
  sunk.addColorStop(0, "#1c0304");
  sunk.addColorStop(0.35, "#5f0c0f");
  sunk.addColorStop(1, "#86110f");
  fill(colour, sunk, recess, 0.03);
  fill(colour, "#0c0d0e", box(-0.3, 0.806, 0.3, 0.832), 0.008);
  fill(finish, "rgb(0,170,0)", box(-0.3, 0.806, 0.3, 0.832), 0.008);
  both((q) => {
    fill(colour, "#e9e5d6", box(q * 0.12, 0.808, q * 0.17, 0.818), 0.002);
    fill(lit, "#3a3a34", box(q * 0.12, 0.808, q * 0.17, 0.818), 0.002);
  });

  // The lamps: dark lenses that wrap round the corner, with a bright line in them.
  both((q) => {
    const lens: P[] = [
      [q * 0.37, 0.868],
      [q * 0.4, 0.95],
      [q * 0.7, 0.985],
      [q * 1.02, 0.968],
      [q * 1.1, 0.93],
      [q * 0.98, 0.862],
      [q * 0.72, 0.805],
      [q * 0.56, 0.812],
    ];
    bumps.filter = "blur(2px)";
    line(bumps, "#262626", 0.012, lens, true, 0.02);
    bumps.filter = "none";
    line(colour, "#120304", 0.01, lens, true, 0.02);
    const g = colour.createLinearGradient(0, Y(0.985), 0, Y(0.8));
    g.addColorStop(0, "#3a0406");
    g.addColorStop(0.45, "#7d0a0e");
    g.addColorStop(1, "#29030a");
    fill(colour, g, lens, 0.02);
    fill(finish, "rgb(255,18,0)", lens, 0.02);
    colour.save();
    lit.save();
    for (const x of [colour, lit]) {
      path(x, lens, true, 0.02);
      x.clip();
    }
    // Fine ribs in the glass.
    colour.globalAlpha = 0.28;
    for (let u = 0.38; u < 1.1; u += 0.011)
      line(colour, "#1a0204", 0.003, [
        [q * u, 0.8],
        [q * u, 0.99],
      ]);
    colour.globalAlpha = 1;
    fill(lit, "#1c1c1c", box(q * 0.36, 0.8, q * 1.12, 0.99));
    // The light line: along the top, round the outside, and back underneath.
    const bar: P[] = [
      [q * 0.45, 0.929],
      [q * 0.7, 0.955],
      [q * 0.97, 0.94],
      [q * 1.03, 0.922],
      [q * 0.95, 0.884],
      [q * 0.72, 0.846],
      [q * 0.6, 0.85],
    ];
    line(colour, "#d3201d", 0.017, bar);
    line(colour, "#ff6a58", 0.006, bar);
    line(lit, "#fff", 0.015, bar);
    // The indicator and the reversing light inside it.
    fill(colour, "#a4541a", box(q * 0.66, 0.884, q * 0.9, 0.907), 0.006);
    fill(colour, "#8d8a87", box(q * 0.48, 0.88, q * 0.61, 0.897), 0.006);
    colour.restore();
    lit.restore();
  });
  // A dark strip joins them, with a mountain for a badge.
  const strip = box(-0.385, 0.905, 0.385, 0.932);
  fill(colour, "#0d0e10", strip);
  fill(finish, "rgb(255,30,0)", strip);
  line(bumps, "#404040", 0.006, strip, true);
  for (const [x, a, b] of [
    [colour, "#d6dadd", "#15181a"],
    [finish, "rgb(120,60,235)", "rgb(255,60,0)"],
  ] as const) {
    x.beginPath();
    x.arc(X(0), Y(0.918), 0.043 * M, 0, 7);
    x.fillStyle = a;
    x.fill();
    x.beginPath();
    x.arc(X(0), Y(0.918), 0.036 * M, 0, 7);
    x.fillStyle = b;
    x.fill();
    fill(x, a, [
      [-0.029, 0.901],
      [-0.008, 0.935],
      [0.002, 0.918],
      [0.011, 0.929],
      [0.029, 0.901],
    ]);
  }
  // "1.2", because it's a somewhat small car.
  for (const [x, c] of [
    [colour, "#cfd3d6"],
    [finish, "rgb(80,70,240)"],
    [bumps, "#b8b8b8"],
  ] as const) {
    x.save();
    x.font = `500 ${(0.042 * PY) / PAINTED.h}px 'Libre Franklin', sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = c;
    x.fillText("1.2", X(0.55), Y(0.745));
    x.restore();
  }
  // The tailgate's own edge, down past the lamps and along the bumper.
  gap([
    [-0.66, 1.335],
    [-0.69, 1.0],
    [-0.67, 0.7],
    [-0.62, 0.656],
    [0.62, 0.656],
    [0.67, 0.7],
    [0.69, 1.0],
    [0.66, 1.335],
  ]);
  // The window's black border, printed on the inside of the glass.
  const border: P[] = [
    [-0.6, 1.02],
    [0.6, 1.02],
    [0.605, 1.32],
    [-0.605, 1.32],
  ];
  fill(colour, "#060708", border, 0.045);
  fill(finish, "rgb(255,8,0)", border, 0.045);
  line(bumps, "#333", 0.008, border, true, 0.045);
  // A day's worth of wet road up the back of it.
  const dirt = colour.createLinearGradient(0, Y(0.24), 0, Y(0.72));
  dirt.addColorStop(0, "rgba(112,104,92,0.42)");
  dirt.addColorStop(0.5, "rgba(112,104,92,0.13)");
  dirt.addColorStop(1, "rgba(112,104,92,0)");
  fill(colour, dirt, box(-1.5, 0.2, 1.5, 0.72));

  const done = (x: Pen, srgb: boolean) => {
    const t = new CanvasTexture(x.canvas);
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return {
    colour: done(colour, true),
    finish: done(finish, false),
    bumps: done(bumps, false),
    lit: done(lit, true),
  };
}

function plate(text: string): Texture {
  const c = document.createElement("canvas");
  c.width = 520;
  c.height = 112;
  const x = c.getContext("2d")!;
  x.fillStyle = "#1a1c1d";
  x.fillRect(0, 0, 520, 112);
  x.fillStyle = "#f1f1ec";
  x.fillRect(6, 6, 508, 100);
  x.fillStyle = "#1c3f94";
  x.fillRect(6, 6, 46, 100);
  x.fillStyle = "#f1f1ec";
  x.font = "500 24px 'Libre Franklin', sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("N", 29, 82);
  x.fillStyle = "#121314";
  x.font = "500 84px 'Libre Franklin', sans-serif";
  x.fillText(text, 286, 60);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------- how it's shaded */

const HURT_VS = (s: string) =>
  s
    .replace(
      "#include <common>",
      "#include <common>\nattribute vec3 aWas; attribute float aHurt; varying vec3 vCar; varying float vHurt;",
    )
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvCar=aWas; vHurt=aHurt;",
    );
/** Wheel arches cut out, shut lines drawn, and paint that scuffs where it's folded. `soft` comes with the fog. */
function skinned<T extends Material>(
  mat: T,
  kind: "paint" | "rear" | "trim",
): T {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = HURT_VS(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vCar; varying float vHurt;",
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  float arch=min(length(vec2(vCar.y-1.26,vCar.z+0.19)),length(vec2(vCar.y+1.27,vCar.z+0.19))); if(arch<${ARCH}&&abs(vCar.x)>0.45) discard;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  float scuffed=0.0;
  ${
    kind === "paint"
      ? `{ float side=step(0.6,abs(vCar.x)); float z=vCar.z; float l=1.0; float in1=step(-0.2,z);
    l=min(l,1.0-side*in1*(1.0-smoothstep(0.003,0.008,abs(vCar.y-0.74-0.05*z))));
    l=min(l,1.0-side*in1*(1.0-smoothstep(0.003,0.008,abs(vCar.y+0.45))));
    l=min(l,1.0-side*in1*step(z,0.44)*(1.0-smoothstep(0.003,0.008,abs(vCar.y+1.18-0.35*max(0.0,0.1-z)))));
    l=min(l,1.0-side*step(-1.18,vCar.y)*step(vCar.y,0.74)*(1.0-smoothstep(0.003,0.008,abs(z+0.2))));
    float hood=step(0.93,vCar.y)*step(0.3,z); l=min(l,1.0-hood*step(vCar.y,1.86)*(1.0-smoothstep(0.003,0.007,abs(abs(vCar.x)-0.7+max(0.0,vCar.y-1.4)*0.2))));
    diffuseColor.rgb*=mix(0.12,1.0,l); }`
      : ""
  }
  if(arch<${ARCH + 0.035}&&abs(vCar.x)>0.45) diffuseColor.rgb=vec3(0.02);
  if(vHurt>0.03){ float h=min(1.0,vHurt); vec2 q=vec2(vCar.y*1.1+vCar.x*0.4,vCar.z+vCar.x*0.8);
    // Long scrapes, and chips where it folded hardest, down to primer and here and there to metal.
    float scrape=soft(q*vec2(5.0,95.0))*0.6+soft(q*vec2(17.0,210.0)+7.0)*0.4; float where=soft(q*7.0+3.0)*0.6+soft(q*19.0)*0.4;
    scuffed=max(smoothstep(0.80,0.90,scrape*0.55+where*0.4+h*0.20),smoothstep(0.86,0.94,soft(q*46.0)*0.45+where*0.45+h*0.16));
    vec3 bare=mix(vec3(0.035,0.03,0.03),vec3(0.20,0.20,0.21),smoothstep(0.45,0.8,soft(q*31.0+9.0)));
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.0-0.34*h),bare,scuffed*0.8); }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,0.7,scuffed);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.0-smoothstep(0.3,0.5,vHurt);",
      )
      .replace(
        "#include <lights_physical_fragment>",
        "#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.0-scuffed;\n#endif",
      );
  };
  mat.customProgramCacheKey = () => `car ${kind}`;
  return mat;
}
/** Glass that crazes, then falls out in pieces. */
function brittle<T extends Material>(mat: T): T {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = HURT_VS(s.vertexShader);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vCar; varying float vHurt;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  if(vHurt>0.05){ vec2 q=vec2(vCar.y*1.3+vCar.z*0.7,vCar.x+vCar.z*0.9)*9.0; vec2 c=floor(q); float a=9.0,b=9.0; vec2 who=c;
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=c+vec2(i,j); vec2 o=g+vec2(soft(g),soft(g+71.0))*0.9+0.05; float d=length(q-o); if(d<a){ b=a; a=d; who=g; } else if(d<b) b=d; }
    if(vHurt>0.34+0.5*soft(who+31.0)) discard;
    float crack=1.0-smoothstep(0.035,0.10+0.10*vHurt,b-a); diffuseColor=mix(diffuseColor,vec4(0.62,0.68,0.70,0.95),crack*smoothstep(0.05,0.2,vHurt)); diffuseColor=mix(diffuseColor,vec4(0.45,0.5,0.52,0.9),0.5*smoothstep(0.15,0.5,vHurt)); }`,
      );
  };
  mat.customProgramCacheKey = () => "car glass";
  return mat;
}

/* --------------------------------------------------------- putting it together */

/** Something that can come off. */
export interface Loose {
  mesh: Mesh;
  at: V3;
  /** How much folding round it shakes it off, metres. */
  holds: number;
  hurt: number;
  off: boolean;
}
export interface CarModel {
  group: Group;
  /** The four wheels, each a pivot that steers holding one that turns. */
  wheels: { pivot: Group; turning: Group }[];
  tails: MeshStandardMaterial[];
  lamp: MeshStandardMaterial;
  /** Folds it. Returns what came off, and how much glass broke (0 to 1). */
  dent(list: Dent[]): { off: Loose[]; glass: number };
  /** Good as new. */
  mend(): void;
}

export function makeCar(env: Texture): CarModel {
  const group = new Group();
  const shiny = { envMap: env, envMapIntensity: 0.62 };
  const lacquer = {
    roughness: 0.5,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    ...shiny,
  };
  const paint = skinned(
    new MeshPhysicalMaterial({ color: RED, ...lacquer }),
    "paint",
  );
  const art = paintBack();
  const rear = skinned(
    new MeshPhysicalMaterial({
      map: art.colour,
      ...lacquer,
      roughness: 1,
      roughnessMap: art.finish,
      metalness: 1,
      metalnessMap: art.finish,
      clearcoatMap: art.finish,
      bumpMap: art.bumps,
      bumpScale: 2.2,
      emissive: new Color("#ff1b12"),
      emissiveMap: art.lit,
      emissiveIntensity: 0.12,
    }),
    "rear",
  );
  const trim = skinned(
    new MeshStandardMaterial({ color: "#17191b", roughness: 0.62, ...shiny }),
    "trim",
  );
  const glass = brittle(
    new MeshPhysicalMaterial({
      color: "#05080a",
      roughness: 0.03,
      clearcoat: 1,
      clearcoatRoughness: 0,
      ...shiny,
      transparent: true,
      opacity: 0.66,
    }),
  );
  const housing = new MeshPhysicalMaterial({
    color: "#1b1f22",
    roughness: 0.12,
    metalness: 0.6,
    clearcoat: 1,
    ...shiny,
    envMapIntensity: 0.9,
  });
  const lamp = new MeshStandardMaterial({
    color: "#f3f5f4",
    roughness: 0.1,
    emissive: new Color("#fff3d6"),
    emissiveIntensity: 0.35,
    ...shiny,
  });
  const red = new MeshStandardMaterial({
    color: "#8d0c10",
    roughness: 0.12,
    emissive: new Color("#ff1b12"),
    emissiveIntensity: 0.12,
    ...shiny,
  });
  const black = new MeshStandardMaterial({
    color: "#0b0c0d",
    roughness: 0.85,
    ...shiny,
    envMapIntensity: 0.35,
  });
  const metal = new MeshStandardMaterial({
    color: "#b9bec2",
    roughness: 0.28,
    metalness: 0.9,
    ...shiny,
    envMapIntensity: 1,
  });
  const plain = new MeshPhysicalMaterial({ color: RED, ...lacquer });
  const inside = new MeshBasicMaterial({ color: "#08090a", side: DoubleSide });
  const lining = new MeshBasicMaterial({ color: "#0a0b0c", side: BackSide });
  const cloth = new MeshStandardMaterial({ color: "#2b2d30", roughness: 0.95 });

  /** Everything that folds: its points now, as they were, and how hurt each is. */
  const metalwork: {
    now: BufferAttribute;
    was: Float32Array;
    hurt: BufferAttribute;
    curve: BufferGeometry | null;
    glass: boolean;
  }[] = [];
  const add = (g: BufferGeometry, m: Material, shadow = true): Mesh => {
    const mesh = new Mesh(g, m);
    mesh.castShadow = shadow;
    group.add(mesh);
    return mesh;
  };
  const folds = (
    g: BufferGeometry,
    curve: BufferGeometry | null,
    isGlass = false,
  ) => {
    const now = g.getAttribute("position") as BufferAttribute;
    const was = Float32Array.from(now.array);
    const hurt = new BufferAttribute(new Float32Array(now.count), 1);
    g.setAttribute("aWas", new BufferAttribute(was, 3));
    g.setAttribute("aHurt", hurt);
    metalwork.push({ now, was, hurt, curve, glass: isGlass });
  };
  for (const s of [sides(), back()]) {
    const whole = new BufferGeometry();
    whole.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(s.pos), 3),
    );
    whole.setAttribute("uv", new BufferAttribute(new Float32Array(s.uv), 2));
    whole.setIndex(s.all);
    whole.computeVertexNormals();
    folds(whole, whole, true);
    const draw = (k: Skin, m: Material, shadow = true) => {
      const g = new BufferGeometry();
      for (const n of ["position", "normal", "uv", "aWas", "aHurt"])
        g.setAttribute(n, whole.getAttribute(n));
      g.setIndex(s.faces[k]!);
      const mesh = add(g, m, shadow);
      if (k === "glass") mesh.renderOrder = 2;
      // Its lining, so you never see through it from inside.
      else if (k !== "lamp") add(g, skinned(lining.clone(), "trim"), false);
    };
    for (const [k, m] of [
      ["paint", paint],
      ["rear", rear],
      ["trim", trim],
      ["lamp", housing],
      ["glass", glass],
    ] as const)
      if (s.faces[k]) draw(k, m);
  }
  const part = (list: BufferGeometry[], m: Material, shadow = false) => {
    const g = joined(list);
    folds(g, null);
    return add(g, m, shadow);
  };
  /** The window's own line, for the wiper. */
  const onGlass = (z: number) => along(REAR, z) - 0.03;

  // The spoiler: the roof carried on past the window, with the third brake light in its lip.
  {
    const cut: [number, number][] = [[-1.6, 1.4], [-1.64, 1.404], [-1.66, 1.408], [-1.74, 1.402], [-1.8, 1.39], [-1.812, 1.38], [-1.808, 1.364], [-1.77, 1.352], [-1.72, 1.338], [-1.68, 1.318], [-1.62, 1.318]]; // prettier-ignore
    const N = 28;
    const pos: number[] = [];
    const idx: number[] = [];
    // It starts just under the roof's back edge and follows its curve across.
    const roof = slice(ROOF_END).slice(10 * FINE);
    const reach = roof[0][0];
    const over = (x: number) => {
      let k = roof.length - 2;
      while (k > 0 && roof[k][0] < x) k--;
      const [a, b] = [roof[k], roof[k + 1]];
      return a[1] + ((b[1] - a[1]) * (a[0] - x)) / Math.max(1e-4, a[0] - b[0]);
    };
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1;
      const x = u * reach;
      const down = over(Math.abs(x)) - 1.41;
      const round = Math.max(0, Math.abs(u) - 0.8) / 0.2;
      for (const [y, z] of cut)
        pos.push(
          x,
          y + Math.max(0, -1.66 - y) * round * round * 0.75,
          (z > 1.36 ? z + down : Math.min(z, 1.41 + down - 0.012)) - COM,
        );
    }
    const n = cut.length;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < n - 1; k++) {
        const a = i * n + k;
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    for (const i of [0, N])
      for (let k = 1; k < n - 1; k++)
        idx.push(...(i ? [i * n, i * n + k, i * n + k + 1] : [0, k + 1, k]));
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    folds(g, g);
    plain.side = DoubleSide;
    add(g, plain);
  }
  part(
    [
      move(
        new RoundedBoxGeometry(0.36, 0.014, 0.014, 2, 0.005),
        0,
        -1.811,
        0.873,
      ),
    ],
    red,
  );
  // A fin for the aerial.
  {
    const s = new Shape();
    s.moveTo(-0.1, 0);
    s.quadraticCurveTo(-0.075, 0.062, -0.055, 0.062);
    s.quadraticCurveTo(0.02, 0.045, 0.1, 0);
    const g = new ExtrudeGeometry(s, { depth: 0.012, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 4 }); // prettier-ignore
    // Lying along the roof: its length to y, its height to z.
    for (const n of ["position", "normal"]) {
      const p = g.getAttribute(n);
      for (let i = 0; i < p.count; i++)
        p.setXYZ(i, p.getZ(i), p.getX(i), p.getY(i));
    }
    part([g.translate(-0.006, -1.2, 0.943)], plain);
  }
  // Grille, wipers, the exhaust, and what's underneath.
  part(
    [
      move(new RoundedBoxGeometry(0.92, 0.05, 0.13, 3, 0.02), 0, 1.985, -0.06),
      move(new RoundedBoxGeometry(0.62, 0.05, 0.045, 3, 0.015), 0, 1.97, 0.075),
      move(new BoxGeometry(0.02, 0.5, 0.012), 0.28, 0.66, 0.605, -0.53, 0, 0.9),
      move(
        new BoxGeometry(0.02, 0.5, 0.012),
        -0.22,
        0.66,
        0.605,
        -0.53,
        0,
        0.9,
      ),
      move(
        new CylinderGeometry(0.022, 0.026, 0.03, 16),
        0,
        onGlass(1.045) - 0.012,
        1.045 - COM,
      ),
      move(
        new RoundedBoxGeometry(0.4, 0.014, 0.016, 2, 0.006),
        0.19,
        onGlass(1.06) - 0.02,
        1.064 - COM,
        0,
        -0.05,
      ),
      move(
        new BoxGeometry(0.36, 0.012, 0.007),
        0.22,
        onGlass(1.075) - 0.012,
        1.079 - COM,
        0,
        -0.05,
      ),
      move(new BoxGeometry(0.88, 3.6, 0.16), 0, 0.02, -0.2),
      move(new CylinderGeometry(0.03, 0.03, 0.09, 18), 0.44, -1.945, -0.2),
    ],
    black,
  );
  part(
    [
      move(
        new CylinderGeometry(0.037, 0.037, 0.13, 22, 1, true),
        0.44,
        -1.935,
        -0.2,
      ),
      move(
        new TorusGeometry(0.035, 0.0045, 8, 24),
        0.44,
        -2.0,
        -0.2,
        Math.PI / 2,
      ),
    ],
    metal,
  );
  part(
    [-1, 1].flatMap((q) => [
      move(new SphereGeometry(0.055, 18, 12), q * 0.675, 1.845, 0.165),
      move(new SphereGeometry(0.04, 18, 12), q * 0.555, 1.93, 0.13),
    ]),
    lamp,
  );
  part(
    [-1, 1].flatMap((q) =>
      [-0.33, -1.06].map((y) =>
        move(
          new RoundedBoxGeometry(0.03, 0.17, 0.028, 2, 0.012),
          q * 0.872,
          y,
          0.29,
        ),
      ),
    ),
    plain,
  );
  // Seats, the dashboard and the wheel, seen through the glass.
  part(
    [
      ...[-0.36, 0.36].flatMap((x) => [
        move(new RoundedBoxGeometry(0.46, 0.5, 0.16, 3, 0.05), x, -0.02, -0.02),
        move(
          new RoundedBoxGeometry(0.46, 0.13, 0.58, 3, 0.05),
          x,
          -0.3,
          0.3,
          0.2,
        ),
        move(
          new RoundedBoxGeometry(0.25, 0.09, 0.15, 3, 0.04),
          x,
          -0.4,
          0.68,
          0.2,
        ),
      ]),
      move(new RoundedBoxGeometry(1.2, 0.48, 0.16, 3, 0.05), 0, -0.85, 0),
      move(
        new RoundedBoxGeometry(1.2, 0.13, 0.52, 3, 0.05),
        0,
        -1.16,
        0.3,
        0.22,
      ),
      ...[-0.4, 0.4].map((x) =>
        move(
          new RoundedBoxGeometry(0.24, 0.08, 0.13, 3, 0.035),
          x,
          -1.26,
          0.63,
          0.22,
        ),
      ),
      move(new RoundedBoxGeometry(1.36, 0.36, 0.2, 4, 0.07), 0, 0.7, 0.34),
      move(new TorusGeometry(0.17, 0.016, 8, 28), -0.36, 0.44, 0.42, 1.15),
    ],
    cloth,
  );
  // The dark inside each arch: its upper half, and the wall behind the wheel.
  for (const [x, y] of HUBS) {
    const q = Math.sign(x);
    add(
      move(
        new CylinderGeometry(
          0.385,
          0.385,
          0.42,
          24,
          1,
          true,
          -Math.PI / 2,
          Math.PI,
        ),
        q * 0.6,
        y,
        -0.19,
        0,
        0,
        Math.PI / 2,
      ),
      inside,
      false,
    );
    add(
      move(new BoxGeometry(0.02, 0.8, 0.42), q * 0.42, y, 0.01),
      inside,
      false,
    );
  }

  /* What can come off: the mirrors and the plates. */
  const loose: Loose[] = [];
  const hang = (parts: [BufferGeometry, Material][], at: V3, holds: number) => {
    const mesh = new Mesh(parts[0][0], parts[0][1]);
    for (const [g, m] of parts.slice(1)) mesh.add(new Mesh(g, m));
    mesh.castShadow = true;
    mesh.position.set(...at);
    group.add(mesh);
    loose.push({ mesh, at, holds, hurt: 0, off: false });
  };
  for (const q of [-1, 1]) {
    const shell = new SphereGeometry(0.1, 24, 16);
    shell.scale(1.15, 0.72, 0.72);
    hang(
      [
        [
          joined([
            shell,
            move(new BoxGeometry(0.14, 0.05, 0.035), q * -0.09, 0, -0.04),
          ]),
          plain,
        ],
        [
          move(
            new CylinderGeometry(0.064, 0.064, 0.01, 24).scale(1.25, 1, 0.82),
            q * 0.005,
            -0.07,
            0,
          ),
          metal,
        ],
      ],
      [q * 0.96, 0.6, 0.5],
      0.05,
    );
  }
  const sign = new MeshStandardMaterial({
    map: plate("TB 19825"),
    roughness: 0.4,
  });
  for (const [y, z, turn] of [
    [along(REAR, 0.735) - 0.036, 0.735 - COM, -1],
    [2.012, -0.17, 1],
  ] as const) {
    const g = new BoxGeometry(0.52, 0.012, 0.112);
    const uv = g.getAttribute("uv");
    const p = g.getAttribute("position");
    // Only its face carries the number, the right way round.
    const face = turn < 0 ? 12 : 8;
    for (let i = 0; i < 24; i++)
      uv.setXY(
        i,
        i >= face && i < face + 4
          ? p.getX(i) > 0 === turn < 0
            ? 1
            : 0
          : 0.002,
        i >= face && i < face + 4 ? (p.getZ(i) > 0 ? 1 : 0) : 0.002,
      );
    hang([[g, sign]], [0, y, z], 0.11);
  }

  const w = wheel(WHEEL, 0.2, 5);
  const rubber = new MeshStandardMaterial({
    color: "#1a1b1c",
    roughness: 0.9,
    ...shiny,
    envMapIntensity: 0.25,
  });
  const wheels = HUBS.map(([x, y]) => {
    const pivot = new Group();
    const turning = new Group();
    const face = new Group();
    if (x < 0) face.rotation.z = Math.PI;
    for (const [g, m] of [
      [w.tyre, rubber],
      [w.rim, metal],
      [w.dark, black],
    ] as const) {
      const mesh = new Mesh(g, m);
      mesh.castShadow = m === rubber;
      face.add(mesh);
    }
    turning.add(face);
    pivot.add(turning);
    pivot.position.set(x, y, -0.19);
    group.add(pivot);
    return { pivot, turning };
  });

  /* ------------------------------------------------------------ folding */

  const NEAR = 0.7;
  /** Up and down in straight lines, so it folds sharply instead of rippling. */
  const crease = (v: number) => (Math.asin(Math.sin(v)) * 2) / Math.PI;
  const MOST = 0.62;
  let whole = true;
  function dent(list: Dent[]) {
    whole = false;
    const off: Loose[] = [];
    let broke = 0;
    for (const { at, by } of list) {
      const deep = Math.hypot(...by);
      const reach = NEAR + deep * 0.9;
      const n: V3 = [by[0] / deep, by[1] / deep, by[2] / deep];
      for (const m of metalwork) {
        const p = m.now.array as Float32Array;
        const hurt = m.hurt.array as Float32Array;
        for (let i = 0; i < p.length; i += 3) {
          const [x, y, z] = [m.was[i], m.was[i + 1], m.was[i + 2]];
          const d2 = (x - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2;
          if (d2 > reach * reach) continue;
          const k = (1 - d2 / (reach * reach)) ** 2;
          // Metal doesn't squash evenly: it buckles into folds across the blow.
          const fold =
            crease(x * 13 + z * 9 + at[1] * 9) * 0.55 +
            crease(y * 14 - z * 11 + x * 5 + at[0] * 13) * 0.6 +
            crease((x - y) * 25 + z * 19 + at[2] * 7) * 0.24;
          const far = deep * k * (1 + fold * 0.55);
          let [a, b, c] = [
            p[i] + n[0] * far + fold * deep * k * 0.3 * (1 - Math.abs(n[0])),
            p[i + 1] + n[1] * far,
            p[i + 2] +
              n[2] * far +
              fold * deep * k * 0.34 * (1 - Math.abs(n[2])),
          ];
          const [ox, oy, oz] = [a - x, b - y, c - z];
          const o = Math.hypot(ox, oy, oz);
          if (o > MOST)
            [a, b, c] = [
              x + (ox / o) * MOST,
              y + (oy / o) * MOST,
              z + (oz / o) * MOST,
            ];
          p[i] = a;
          p[i + 1] = b;
          p[i + 2] = c;
          const h = Math.min(1.4, hurt[i / 3] + deep * k * 2.6);
          if (m.glass && z > 0.45) broke = Math.max(broke, h);
          hurt[i / 3] = h;
        }
      }
      for (const l of loose) {
        if (l.off) continue;
        const d = Math.hypot(l.at[0] - at[0], l.at[1] - at[1], l.at[2] - at[2]);
        if (d > 0.95) continue;
        const k = (1 - (d / 0.95) ** 2) ** 2;
        l.hurt += deep * k;
        for (let q = 0; q < 3; q++)
          l.mesh.position.setComponent(
            q,
            l.mesh.position.getComponent(q) + by[q] * k,
          );
        if (l.hurt > l.holds) {
          l.off = true;
          off.push(l);
        }
      }
    }
    refresh();
    return { off, glass: Math.min(1, broke) };
  }
  function refresh() {
    for (const m of metalwork) {
      m.now.needsUpdate = m.hurt.needsUpdate = true;
      m.curve?.computeVertexNormals();
    }
  }
  function mend() {
    // Its whole body is worked out again, which a first drive shouldn't wait for.
    if (whole) return;
    whole = true;
    for (const m of metalwork) {
      (m.now.array as Float32Array).set(m.was);
      (m.hurt.array as Float32Array).fill(0);
    }
    for (const l of loose) {
      if (l.mesh.parent !== group) group.add(l.mesh);
      l.mesh.position.set(...l.at);
      l.mesh.quaternion.copy(new Quaternion());
      l.hurt = 0;
      l.off = false;
    }
    refresh();
  }
  return { group, wheels, tails: [rear, red], lamp, dent, mend };
}
