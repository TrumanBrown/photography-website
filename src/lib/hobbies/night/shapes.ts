/**
 * The night drive's plants and posts as triangles, built once from the pictures
 * in plants.webp (scripts/night-drive/build.py lays that sheet out). Each is in
 * its own space: x across, y up, z along the road, its foot at the origin.
 */
import { rng } from "../herping-drive";

/** Numbers a vertex: x, y, z, normal, u, v, and which picture or how loose. */
export const STRIDE = 9;
export interface Shape {
  data: Float32Array;
  count: number;
}
type V3 = [number, number, number];

const SHEET = 1024;

function builder() {
  const out: number[] = [];
  const add = (p: V3, n: V3, u: number, v: number, w: number) =>
    out.push(...p, ...n, u, v, w);
  return {
    add,
    /** Two triangles from four corners, in order round. */
    quad(c: [V3, V3, V3, V3], n: V3[], uv: [number, number][], w: number[]) {
      for (const i of [0, 1, 2, 0, 2, 3])
        add(c[i], n[i % n.length], uv[i][0], uv[i][1], w[i % w.length]);
    },
    done(): Shape {
      return { data: Float32Array.from(out), count: out.length / STRIDE };
    },
  };
}
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

interface Blade {
  from: V3;
  /** Which way it goes, radians round, how steeply it starts and ends. */
  round: number;
  rise: number;
  fall: number;
  long: number;
  wide: number;
  /** How far its two halves fold up from the rib. */
  fold: number;
  steps: number;
  /** Its place in the sheet, px: foot at the bottom, tip at the top. */
  at: [number, number, number, number];
}
/** One frond: a strip that arches over, folded along its rib. */
function blade(b: ReturnType<typeof builder>, f: Blade): void {
  const side: V3 = [-Math.sin(f.round), 0, Math.cos(f.round)];
  let p = [...f.from] as V3;
  const [u0, v0, uw, vh] = f.at;
  const row = (t: number, at: V3) => {
    const e = f.rise + (f.fall - f.rise) * t ** 0.85;
    const along: V3 = [
      Math.cos(f.round) * Math.cos(e),
      Math.sin(e),
      Math.sin(f.round) * Math.cos(e),
    ];
    const up = unit(cross(side, along));
    const w = f.wide / 2;
    const edge = (k: number): V3 => [
      at[0] + side[0] * w * k + up[0] * w * f.fold,
      at[1] + side[1] * w * k + up[1] * w * f.fold,
      at[2] + side[2] * w * k + up[2] * w * f.fold,
    ];
    const lean = (k: number): V3 =>
      unit([
        up[0] - side[0] * k * f.fold,
        up[1] - side[1] * k * f.fold,
        up[2] - side[2] * k * f.fold,
      ]);
    return {
      along,
      l: edge(-1),
      m: at,
      r: edge(1),
      nl: lean(-1),
      nr: lean(1),
      t,
    };
  };
  let was = row(0, p);
  for (let i = 1; i <= f.steps; i++) {
    const t = i / f.steps;
    const a = was.along;
    const q: V3 = [
      p[0] + (a[0] * f.long) / f.steps,
      p[1] + (a[1] * f.long) / f.steps,
      p[2] + (a[2] * f.long) / f.steps,
    ];
    const now = row(t, q);
    const va = (v0 + vh * (1 - was.t)) / SHEET;
    const vb = (v0 + vh * (1 - now.t)) / SHEET;
    const [ul, um, ur] = [u0 / SHEET, (u0 + uw / 2) / SHEET, (u0 + uw) / SHEET];
    const w = [was.t, was.t, now.t, now.t];
    b.quad(
      [was.l, was.m, now.m, now.l],
      [was.nl, was.nl, now.nl, now.nl],
      [
        [ul, va],
        [um, va],
        [um, vb],
        [ul, vb],
      ],
      w,
    );
    b.quad(
      [was.m, was.r, now.r, now.m],
      [was.nr, was.nr, now.nr, now.nr],
      [
        [um, va],
        [ur, va],
        [ur, vb],
        [um, vb],
      ],
      w,
    );
    p = q;
    was = now;
  }
}

const frond = (i: number): [number, number, number, number] => [
  i * 128 + 5,
  2,
  118,
  508,
];

/** A sword fern: a crown of fronds that rise and arch over. */
export function fern(seed: number): Shape {
  const R = rng(seed);
  const b = builder();
  const n = 17;
  for (let i = 0; i < n; i++) {
    const inner = i % 3 === 0;
    const long = (inner ? 0.62 : 0.88) + R() * 0.3;
    blade(b, {
      from: [0, 0, 0],
      round: (i / n) * Math.PI * 2 * 1.618 * 3 + R() * 0.5,
      rise: (inner ? 1.35 : 1.08) - R() * 0.25,
      fall: (inner ? 0.35 : -0.35) - R() * 0.45,
      long,
      wide: long * (0.2 + R() * 0.04),
      fold: 0.18,
      steps: 5,
      at: frond(R() < 0.12 ? 3 : Math.floor(R() * 3)),
    });
  }
  return b.done();
}

/** Drooping conifer boughs round a trunk. */
export function bough(seed: number): Shape {
  const R = rng(seed);
  const b = builder();
  for (let i = 0; i < 9; i++) {
    const long = 1.5 + R() * 1.1;
    blade(b, {
      from: [0, R() * 1.6, 0],
      round: (i / 9) * Math.PI * 2 + R() * 0.6,
      rise: 0.15 + R() * 0.25,
      fall: -0.75 - R() * 0.5,
      long,
      wide: long * 0.34,
      fold: -0.12,
      steps: 4,
      at: frond(Math.floor(R() * 3)),
    });
  }
  return b.done();
}

/** Salal: leathery leaves over a low dome of stems. */
export function salal(seed: number): Shape {
  const R = rng(seed);
  const b = builder();
  for (let i = 0; i < 46; i++) {
    const round = R() * Math.PI * 2;
    const out = Math.sqrt(R()) * 0.5;
    const top = 0.72 - out * out * 1.5;
    const from: V3 = [
      Math.cos(round) * out,
      top * (0.45 + 0.55 * R()),
      Math.sin(round) * out,
    ];
    const long = 0.15 + R() * 0.1;
    const face = round + (R() - 0.5) * 1.6;
    const e = 0.35 - R() * 0.9;
    const along: V3 = [
      Math.cos(face) * Math.cos(e),
      Math.sin(e),
      Math.sin(face) * Math.cos(e),
    ];
    const side: V3 = [-Math.sin(face), 0, Math.cos(face)];
    const up = unit(cross(side, along));
    const w = long * 0.24;
    const p = (a: number, s: number): V3 => [
      from[0] +
        along[0] * long * a +
        side[0] * w * s +
        up[0] * w * 0.25 * Math.abs(s),
      from[1] +
        along[1] * long * a +
        side[1] * w * s +
        up[1] * w * 0.25 * Math.abs(s),
      from[2] +
        along[2] * long * a +
        side[2] * w * s +
        up[2] * w * 0.25 * Math.abs(s),
    ];
    const k = i % 11 === 0 ? 3 : Math.floor(R() * 3);
    const u0 = (512 + (k % 2) * 256 + 2) / SHEET;
    const v0 = (Math.floor(k / 2) * 128 + 2) / SHEET;
    const uw = 252 / SHEET;
    const vh = 124 / SHEET;
    for (const s of [-1, 1]) {
      const n = unit([
        up[0] - side[0] * s * 0.3,
        up[1] - side[1] * s * 0.3,
        up[2] - side[2] * s * 0.3,
      ]);
      const mid = v0 + vh / 2;
      const rim = v0 + (vh / 2) * (1 + s);
      b.quad(
        [p(0, 0), p(1, 0), p(1, s), p(0, s)],
        [n],
        [
          [u0 + uw, mid],
          [u0, mid],
          [u0, rim],
          [u0 + uw, rim],
        ],
        [0.3],
      );
    }
  }
  return b.done();
}

/** Wood sorrel: a low mat of clover leaves. */
export function sorrel(seed: number): Shape {
  const R = rng(seed);
  const b = builder();
  for (let i = 0; i < 18; i++) {
    const a = R() * Math.PI * 2;
    const o = Math.sqrt(R()) * 0.55;
    const [cx, cz, y] = [Math.cos(a) * o, Math.sin(a) * o, 0.06 + R() * 0.12];
    const r = 0.06 + R() * 0.05;
    const t = R() * 6.28;
    const tilt = (R() - 0.5) * 0.7;
    const c = [0, 1, 2, 3].map((q): V3 => {
      const [x, z] = [
        Math.cos(t + (q * Math.PI) / 2) * r,
        Math.sin(t + (q * Math.PI) / 2) * r,
      ];
      return [cx + x, y + x * tilt, cz + z];
    }) as [V3, V3, V3, V3];
    const u0 = (514 + (i % 2) * 256) / SHEET;
    const [v0, s] = [258 / SHEET, 252 / SHEET];
    b.quad(
      c,
      [unit([-tilt, 1, 0])],
      [
        [u0, v0],
        [u0 + s, v0],
        [u0 + s, v0 + s],
        [u0, v0 + s],
      ],
      [0.2],
    );
  }
  return b.done();
}

/** Where a limb runs: out over the road along x, up a little and then down. */
const limbPath = (seed: number) => {
  const R = rng(seed * 31 + 5);
  const [lift, sag, wind] = [0.5 + R() * 0.7, 0.8 + R() * 0.9, R() * 6];
  return (t: number): V3 => [
    t * 5.6,
    lift * Math.sin(t * 2.1) - sag * t * t + 0.1 * Math.sin(t * 9 + wind),
    0.55 * Math.sin(t * 3.1 + wind) * t,
  ];
};

/** A maple's limb, bark first; `layer` is which bark. */
export function limb(seed: number, layer: number): Shape {
  const R = rng(seed);
  const b = builder();
  const main = limbPath(seed);
  const tube = (path: (t: number) => V3, r0: number, r1: number, n: number) => {
    const S = 5;
    const ring = (t: number) => {
      const p = path(t);
      const q = path(Math.min(1, t + 0.02));
      const o = path(Math.max(0, t - 0.02));
      const along = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      const side = unit(cross(along, [0, 1, 0]));
      const up = cross(side, along);
      const r = r0 + (r1 - r0) * t;
      return Array.from({ length: S + 1 }, (_, i) => {
        const a = (i / S) * Math.PI * 2;
        const m: V3 = [0, 1, 2].map(
          (k) => side[k] * Math.cos(a) + up[k] * Math.sin(a),
        ) as V3;
        return {
          p: [p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r] as V3,
          n: m,
        };
      });
    };
    let was = ring(0);
    for (let i = 1; i <= n; i++) {
      const now = ring(i / n);
      for (let k = 0; k < S; k++)
        b.quad(
          [was[k].p, was[k + 1].p, now[k + 1].p, now[k].p],
          [was[k].n, was[k + 1].n, now[k + 1].n, now[k].n],
          [
            [k / S, (i - 1) * 0.6],
            [(k + 1) / S, (i - 1) * 0.6],
            [(k + 1) / S, i * 0.6],
            [k / S, i * 0.6],
          ],
          [layer],
        );
      was = now;
    }
  };
  tube(main, 0.13, 0.03, 8);
  for (const at of [0.35, 0.55, 0.75]) {
    const p = main(at);
    const [dx, dy, dz] = [
      0.9 + R() * 0.7,
      0.25 - R() * 0.7,
      (R() < 0.5 ? -1 : 1) * (0.7 + R() * 0.7),
    ];
    tube(
      (t) => [p[0] + dx * t, p[1] + dy * t - 0.35 * t * t, p[2] + dz * t],
      0.05,
      0.012,
      3,
    );
  }
  return b.done();
}

/** The moss that hangs from that limb. */
export function limbMoss(seed: number): Shape {
  const R = rng(seed + 99);
  const b = builder();
  const main = limbPath(seed);
  for (let i = 0; i < 24; i++) {
    const t = 0.04 + (i / 23) * 0.95;
    const p = main(t);
    const w = 0.42 + R() * 0.5;
    const h = (0.42 + R() * 0.85) * (1 - 0.35 * t);
    const a = (i % 3 === 2 ? 1.3 : 0) + (R() - 0.5) * 0.9;
    const [cx, cz] = [Math.cos(a) * w * 0.5, Math.sin(a) * w * 0.5];
    const lift = 0.07;
    const k = Math.floor(R() * 4);
    const [u0, uw] = [(k * 256 + 2) / SHEET, 252 / SHEET];
    const [v0, vh] = [514 / SHEET, 508 / SHEET];
    const flip = R() < 0.5;
    const [ul, ur] = flip ? [u0 + uw, u0] : [u0, u0 + uw];
    const n = unit([-Math.sin(a), 0.35, Math.cos(a)]);
    // The limb slopes, so each end hangs from its own height.
    const slope =
      (main(Math.min(1, t + 0.05))[1] - main(Math.max(0, t - 0.05))[1]) / 0.56;
    b.quad(
      [
        [p[0] - cx, p[1] + lift - cx * slope, p[2] - cz],
        [p[0] + cx, p[1] + lift + cx * slope, p[2] + cz],
        [p[0] + cx * 0.9, p[1] + lift - h, p[2] + cz * 0.9],
        [p[0] - cx * 0.9, p[1] + lift - h, p[2] - cz * 0.9],
      ],
      [n],
      [
        [ul, v0],
        [ur, v0],
        [ur, v0 + vh],
        [ul, v0 + vh],
      ],
      [0, 0, 1, 1],
    );
  }
  return b.done();
}

/**
 * A trunk, unwrapped: x is the turn round it, y how far up it is, 0 to 1. The
 * shader makes it round and gives it its foot.
 */
export function trunk(layer: number): Shape {
  const b = builder();
  const S = 14;
  const rows = [0, 0.005, 0.013, 0.027, 0.055, 0.11, 0.25, 0.5, 1];
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < S; k++) {
      const [a, c] = [k / S, (k + 1) / S];
      const [y, t] = [rows[i], rows[i + 1]];
      b.quad(
        [
          [a, y, 0],
          [c, y, 0],
          [c, t, 0],
          [a, t, 0],
        ],
        [[0, 0, 1]],
        [
          [a, y],
          [c, y],
          [c, t],
          [a, t],
        ],
        [layer],
      );
    }
  return b.done();
}

function slab(
  b: ReturnType<typeof builder>,
  a: V3,
  c: V3,
  layer: number,
): void {
  const [x0, y0, z0] = a;
  const [x1, y1, z1] = c;
  const faces: [[V3, V3, V3, V3], V3][] = [
    [
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      [0, 0, -1],
    ],
    [
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      [0, 0, 1],
    ],
    [
      [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      [-1, 0, 0],
    ],
    [
      [
        [x1, y0, z0],
        [x1, y0, z1],
        [x1, y1, z1],
        [x1, y1, z0],
      ],
      [1, 0, 0],
    ],
    [
      [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      [0, 1, 0],
    ],
  ];
  for (const [q, n] of faces) {
    const along = Math.abs(n[0]) > 0.5 ? z1 - z0 : x1 - x0;
    const up = Math.abs(n[1]) > 0.5 ? z1 - z0 : y1 - y0;
    b.quad(
      q,
      [n],
      [
        [0, 0],
        [along, 0],
        [along, up],
        [0, up],
      ],
      [layer],
    );
  }
}

/** A fence post and the two rails to the next one, 2 m up the road. */
export function fence(layer: number): Shape {
  const b = builder();
  slab(b, [-0.065, -0.2, -0.065], [0.065, 1.05, 0.065], layer);
  for (const y of [0.42, 0.82])
    for (const z of [0, 1])
      slab(b, [-0.1, y, z], [-0.055, y + 0.11, z + 1], layer);
  return b.done();
}

/** A reflector post: thin and white, with its reflector facing the car. */
export function marker(): Shape {
  const b = builder();
  slab(b, [-0.05, -0.1, -0.012], [0.05, 0.98, 0.012], 8);
  slab(b, [-0.036, 0.78, -0.02], [0.036, 0.92, -0.013], 9);
  return b.done();
}
