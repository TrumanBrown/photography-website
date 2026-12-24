/**
 * The car, the trucks, birches and stones, modelled in code. The car is one
 * skin drawn through 70-odd cross-sections, so its panels curve like pressed
 * steel, with the wheel arches cut out of it and the glass set in it. It isn't
 * any real make. x right, y forward, z up, from the car's centre of mass.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
  type Texture,
} from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { HUBS, WHEEL } from "./car";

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

/* The car's lines, front at +2: half its width, its underside, its shoulder and its middle line on top. Heights from the road. */
const WIDE: Curve = [
  [-2, 0.7],
  [-1.95, 0.77],
  [-1.8, 0.83],
  [-1.3, 0.865],
  [0, 0.87],
  [1.25, 0.86],
  [1.65, 0.82],
  [1.88, 0.73],
  [1.98, 0.6],
  [2, 0.52],
];
const UNDER: Curve = [
  [-2, 0.4],
  [-1.9, 0.3],
  [-1.6, 0.23],
  [1.5, 0.2],
  [1.88, 0.24],
  [2, 0.34],
];
const SHOULDER: Curve = [
  [-2, 0.86],
  [-1.9, 0.93],
  [-1.3, 0.965],
  [0, 0.93],
  [0.85, 0.9],
  [1.35, 0.85],
  [1.75, 0.76],
  [1.93, 0.67],
  [2, 0.6],
];
const TOP: Curve = [
  [-2, 0.88],
  [-1.96, 0.98],
  [-1.86, 1.07],
  [-1.62, 1.31],
  [-1.5, 1.4],
  [-1.2, 1.445],
  [-0.5, 1.475],
  [0, 1.45],
  [0.14, 1.415],
  [0.34, 1.3],
  [0.82, 1.0],
  [0.92, 0.965],
  [1.3, 0.915],
  [1.7, 0.825],
  [1.92, 0.71],
  [2, 0.62],
];
const COM = 0.5;

const ARCH = 0.375;
type Skin = "paint" | "glass" | "trim" | "lamp" | "tail";
const M: Skin[] = ["paint", "glass", "trim", "lamp", "tail"];

function body(): Record<Skin, BufferGeometry> {
  const ys = new Set<number>([
    -2, -1.985, -1.96, -1.9, -1.86, -1.62, -1.56, -1.5, 0.14, 0.34, 0.82, 0.92,
    1.98, 1.992, 2, -0.42, -0.5, -1.22,
  ]);
  for (let y = -1.95; y < 1.97; y += 0.06)
    if (![...ys].some((v) => Math.abs(v - y) < 0.022))
      ys.add(Math.round(y * 1000) / 1000);
  const Y = [...ys].sort((a, b) => a - b);
  const ring = (y: number): [number, number][] => {
    const w = along(WIDE, y);
    const b = along(UNDER, y);
    const s = along(SHOULDER, y);
    const t = Math.max(s + 0.012, along(TOP, y));
    const lean = (z: number) => w * 0.955 - Math.max(0, z - s) * 0.46;
    const zr = Math.max(s + 0.01, t - 0.075);
    const zw = Math.min(zr, s + 0.03);
    return [
      [0, b],
      [w * 0.74, b],
      [w * 0.93, b + 0.045],
      [w * 0.985, b + 0.15],
      [w, b + (s - b) * 0.52],
      [w * 1.0, b + (s - b) * 0.72],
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
  };
  const R = Y.map(ring);
  const K = R[0].length;
  const pos: number[] = [];
  Y.forEach((y, i) => R[i].forEach(([x, z]) => pos.push(x, y, z - COM)));
  const at = (i: number, k: number) => i * K + k;
  const skin = (i: number, k: number): Skin => {
    const y = (Y[i] + Y[i + 1]) / 2;
    const cabin = along(TOP, y) - along(SHOULDER, y) > 0.14;
    if (k <= 1) return "trim";
    if (k === 2 && Math.abs(y) < 1.9) return "trim";
    if ((k === 8 || k === 9) && cabin && y > -1.22 && y < 0.72)
      return y < -0.42 && y > -0.5 ? "trim" : "glass";
    if (k === 7 && cabin && y > -1.22 && y < 0.72) return "trim";
    if (k >= 11 && y > 0.14 && y < 0.82) return "glass";
    if (k >= 11 && y > 0.82 && y < 0.92) return "trim";
    if (k >= 11 && y < -1.5 && y > -1.86) return "glass";
    if ((k === 5 || k === 6) && y > 1.56 && y < 1.93) return "lamp";
    if ((k === 5 || k === 6 || k === 7) && y < -1.7 && y > -1.985)
      return "tail";
    return "paint";
  };
  const faces: Record<Skin, number[]> = {
    paint: [],
    glass: [],
    trim: [],
    lamp: [],
    tail: [],
  };
  for (let i = 0; i < Y.length - 1; i++)
    for (let k = 0; k < K - 1; k++) {
      const [a, b, c, d] = [
        at(i, k),
        at(i, k + 1),
        at(i + 1, k + 1),
        at(i + 1, k),
      ];
      faces[skin(i, k)].push(a, c, b, a, d, c);
    }
  // Its flat ends.
  for (const [i, turn] of [
    [0, true],
    [Y.length - 1, false],
  ] as const) {
    const mid = pos.length / 3;
    pos.push(0, Y[i], (R[i][0][1] + R[i][K - 1][1]) / 2 - COM);
    for (let k = 0; k < K - 1; k++)
      faces[k < 3 ? "trim" : "paint"].push(
        ...(turn
          ? [mid, at(i, k), at(i, k + 1)]
          : [mid, at(i, k + 1), at(i, k)]),
      );
  }
  // Both halves, one skin, so light runs across the joins.
  const half = pos.length / 3;
  const all = new Float32Array(half * 6);
  for (let i = 0; i < half; i++) {
    all.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], i * 3);
    all.set([-pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], (half + i) * 3);
  }
  const whole = new BufferGeometry();
  whole.setAttribute("position", new BufferAttribute(all, 3));
  const both = (f: number[]) => {
    const o: number[] = [];
    for (let i = 0; i < f.length; i += 3)
      o.push(
        f[i],
        f[i + 1],
        f[i + 2],
        half + f[i],
        half + f[i + 2],
        half + f[i + 1],
      );
    return o;
  };
  whole.setIndex(M.flatMap((m) => both(faces[m])));
  whole.computeVertexNormals();
  // The middle line belongs to both halves.
  const nor = whole.getAttribute("normal");
  for (let i = 0; i < half; i++)
    if (Math.abs(all[i * 3]) < 1e-6) {
      const v = new Vector3(
        0,
        nor.getY(i) + nor.getY(half + i),
        nor.getZ(i) + nor.getZ(half + i),
      ).normalize();
      nor.setXYZ(i, 0, v.y, v.z);
      nor.setXYZ(half + i, 0, v.y, v.z);
    }
  return Object.fromEntries(
    M.map((m) => {
      const g = new BufferGeometry();
      g.setAttribute("position", whole.getAttribute("position"));
      g.setAttribute("normal", nor);
      g.setIndex(both(faces[m]));
      return [m, g];
    }),
  ) as Record<Skin, BufferGeometry>;
}

/** Cuts the wheel arches out of a material, and draws the doors' shut lines on paint. */
function cut(mat: Material, lines: boolean): Material {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCar;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvCar=position;",
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vCar;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
  { float a=length(vec2(vCar.y-1.26,vCar.z+0.19)); float b=length(vec2(vCar.y+1.27,vCar.z+0.19)); if(min(a,b)<${ARCH}&&abs(vCar.x)>0.45) discard; }`,
      );
    if (lines)
      s.fragmentShader = s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
  { float side=step(0.6,abs(vCar.x)); float z=vCar.z; float l=1.0;
    float in1=step(-0.2,z);
    l=min(l,1.0-side*in1*(1.0-smoothstep(0.003,0.008,abs(vCar.y-0.74-0.05*z))));
    l=min(l,1.0-side*in1*(1.0-smoothstep(0.003,0.008,abs(vCar.y+0.45))));
    l=min(l,1.0-side*in1*step(z,0.44)*(1.0-smoothstep(0.003,0.008,abs(vCar.y+1.18-0.35*max(0.0,0.1-z)))));
    l=min(l,1.0-side*step(-1.18,vCar.y)*step(vCar.y,0.74)*(1.0-smoothstep(0.003,0.008,abs(z+0.2))));
    float hood=step(0.93,vCar.y)*step(0.3,z); l=min(l,1.0-hood*step(vCar.y,1.86)*(1.0-smoothstep(0.003,0.007,abs(abs(vCar.x)-0.7+max(0.0,vCar.y-1.4)*0.2))));
    float gate=step(vCar.y,-1.86); l=min(l,1.0-gate*(1.0-smoothstep(0.003,0.008,abs(z-0.02))));
    diffuseColor.rgb*=mix(0.12,1.0,l);
    float lip=min(length(vec2(vCar.y-1.26,vCar.z+0.19)),length(vec2(vCar.y+1.27,vCar.z+0.19))); if(lip<${ARCH + 0.035}&&abs(vCar.x)>0.45) diffuseColor.rgb=vec3(0.02);
  }`,
      );
  };
  mat.customProgramCacheKey = () => `car${lines}`;
  return mat;
}

function plate(text: string): Texture {
  const c = document.createElement("canvas");
  c.width = 260;
  c.height = 56;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f4f4f0";
  x.fillRect(0, 0, 260, 56);
  x.fillStyle = "#1c3f94";
  x.fillRect(0, 0, 26, 56);
  x.fillStyle = "#111";
  x.font = "500 44px 'Libre Franklin', sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, 144, 30);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const move = (
  g: BufferGeometry,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): BufferGeometry => {
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
};
const joined = (list: BufferGeometry[]): BufferGeometry =>
  mergeGeometries(
    list
      .map((g) => (g.index ? g.toNonIndexed() : g))
      .map((g) => {
        g.deleteAttribute("uv");
        return g;
      }),
  )!;

/** A wheel, its axle along x, its outside to the right. */
function wheel(
  r: number,
  w: number,
  spokes: number,
): { tyre: BufferGeometry; rim: BufferGeometry; dark: BufferGeometry } {
  const h = w / 2;
  const tyre = new LatheGeometry(
    [
      [r * 0.66, -h],
      [r * 0.9, -h * 1.02],
      [r * 0.985, -h * 0.82],
      [r, -h * 0.5],
      [r, h * 0.5],
      [r * 0.985, h * 0.82],
      [r * 0.9, h * 1.02],
      [r * 0.66, h],
      [r * 0.64, h * 0.6],
    ].map(([a, b]) => new Vector2(a, b)),
    40,
  ).rotateZ(-Math.PI / 2);
  const parts: BufferGeometry[] = [
    move(
      new TorusGeometry(r * 0.655, r * 0.028, 8, 40),
      h * 0.86,
      0,
      0,
      0,
      Math.PI / 2,
    ),
    move(
      new CylinderGeometry(r * 0.15, r * 0.17, w * 0.18, 20),
      h * 0.72,
      0,
      0,
      0,
      0,
      Math.PI / 2,
    ),
  ];
  for (let i = 0; i < spokes; i++)
    for (const q of [-0.13, 0.13]) {
      const g = new BoxGeometry(w * 0.13, r * 0.075, r * 0.56);
      g.translate(h * 0.7, q * r * 0.6, r * 0.38);
      g.rotateX((i / spokes) * Math.PI * 2 + q * 0.5);
      parts.push(g);
    }
  const dark = joined([
    move(
      new CylinderGeometry(r * 0.64, r * 0.64, w * 0.9, 32),
      -h * 0.1,
      0,
      0,
      0,
      0,
      Math.PI / 2,
    ),
  ]);
  return { tyre, rim: joined(parts), dark };
}

export interface CarModel {
  group: Group;
  /** The four wheels, each a pivot that steers holding one that turns. */
  wheels: { pivot: Group; turning: Group }[];
  tail: MeshStandardMaterial;
  lamp: MeshStandardMaterial;
}
export function makeCar(env: Texture): CarModel {
  const group = new Group();
  const shiny = { envMap: env, envMapIntensity: 1 };
  const paint = cut(
    new MeshPhysicalMaterial({
      color: "#8e1216",
      roughness: 0.5,
      metalness: 0.0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      ...shiny,
      envMapIntensity: 0.62,
    }),
    true,
  );
  const glass = new MeshPhysicalMaterial({
    color: "#05080a",
    roughness: 0.03,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0,
    ...shiny,
    envMapIntensity: 0.62,
  });
  const trim = cut(
    new MeshStandardMaterial({
      color: "#17191b",
      roughness: 0.62,
      ...shiny,
      envMapIntensity: 0.6,
    }),
    false,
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
  const tail = new MeshStandardMaterial({
    color: "#8d0c10",
    roughness: 0.12,
    emissive: new Color("#ff1b12"),
    emissiveIntensity: 0.12,
    ...shiny,
  });
  const parts = body();
  for (const [k, m] of [
    ["paint", paint],
    ["glass", glass],
    ["trim", trim],
    ["lamp", housing],
    ["tail", paint],
  ] as const) {
    const mesh = new Mesh(parts[k], m);
    mesh.castShadow = true;
    group.add(mesh);
  }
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
  });
  // The dark inside each arch, the grille, the wipers' cowl and the exhaust.
  group.add(
    new Mesh(
      joined([
        move(
          new RoundedBoxGeometry(0.92, 0.05, 0.13, 3, 0.02),
          0,
          1.985,
          -0.06,
        ),
        move(
          new RoundedBoxGeometry(0.62, 0.05, 0.045, 3, 0.015),
          0,
          1.97,
          0.075,
        ),
        move(
          new RoundedBoxGeometry(1.02, 0.05, 0.12, 3, 0.02),
          0,
          -1.985,
          -0.09,
        ),
        move(
          new BoxGeometry(0.02, 0.5, 0.012),
          0.28,
          0.66,
          0.605,
          -0.53,
          0,
          0.9,
        ),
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
          new BoxGeometry(0.016, 0.34, 0.012),
          0.07,
          -1.8,
          0.665,
          0.82,
          0,
          1.25,
        ),
        move(
          new CylinderGeometry(0.004, 0.006, 0.2, 6),
          0,
          -1.25,
          1.03,
          Math.PI / 2 - 0.6,
        ),
        move(new RoundedBoxGeometry(0.3, 0.03, 0.03, 2, 0.01), 0, -2.0, 0.185),
      ]),
      black,
    ),
  );
  // The dark inside each arch: its upper half, and the wall behind the wheel.
  const inside = new MeshBasicMaterial({ color: "#050606", side: DoubleSide });
  // Its underneath, which you see plenty of.
  group.add(
    new Mesh(
      joined([
        move(new BoxGeometry(0.88, 3.72, 0.16), 0, -0.02, -0.2),
        move(new CylinderGeometry(0.035, 0.035, 3.1, 10), 0.22, -0.3, -0.29),
      ]),
      black,
    ),
  );
  for (const [x, y] of HUBS) {
    const q = Math.sign(x);
    const roof = new CylinderGeometry(
      0.385,
      0.385,
      0.42,
      24,
      1,
      true,
      -Math.PI / 2,
      Math.PI,
    );
    group.add(
      new Mesh(move(roof, q * 0.6, y, -0.19, 0, 0, Math.PI / 2), inside),
      new Mesh(
        move(new BoxGeometry(0.02, 0.8, 0.42), q * 0.42, y, 0.01),
        inside,
      ),
    );
  }
  // Lamps: a bright eye and a running light in each dark housing, and red ones wrapped round the back corners.
  const eyes: BufferGeometry[] = [];
  const reds: BufferGeometry[] = [];
  const bezels: BufferGeometry[] = [];
  for (const q of [-1, 1]) {
    eyes.push(
      move(new SphereGeometry(0.055, 18, 12), q * 0.675, 1.845, 0.165),
      move(new SphereGeometry(0.04, 18, 12), q * 0.555, 1.93, 0.13),
    );
    bezels.push(
      move(
        new RoundedBoxGeometry(0.4, 0.1, 0.23, 4, 0.045),
        q * 0.6,
        -1.945,
        0.315,
        0,
        0,
        q * 0.2,
      ),
    );
    reds.push(
      move(
        new RoundedBoxGeometry(0.35, 0.1, 0.075, 4, 0.03),
        q * 0.6,
        -1.96,
        0.365,
        0,
        0,
        q * 0.2,
      ),
      move(
        new RoundedBoxGeometry(0.35, 0.1, 0.05, 4, 0.02),
        q * 0.6,
        -1.96,
        0.285,
        0,
        0,
        q * 0.2,
      ),
    );
  }
  reds.push(
    move(new RoundedBoxGeometry(0.34, 0.03, 0.022, 2, 0.01), 0, -1.655, 0.862),
  );
  group.add(
    new Mesh(joined(eyes), lamp),
    new Mesh(joined(reds), tail),
    new Mesh(joined(bezels), housing),
  );
  // A lip over the back window, its wiper, and an aerial.
  const lipMesh = new Mesh(
    joined([
      move(
        new RoundedBoxGeometry(1.04, 0.3, 0.026, 4, 0.012),
        0,
        -1.55,
        0.893,
        0.16,
      ),
    ]),
    paint,
  );
  lipMesh.castShadow = true;
  group.add(lipMesh);
  const paint2 = new MeshPhysicalMaterial({
    color: "#8e1216",
    roughness: 0.5,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    ...shiny,
    envMapIntensity: 0.62,
  });
  const bits: BufferGeometry[] = [];
  for (const q of [-1, 1]) {
    // Mirrors on their arms, and the door handles.
    const m = new SphereGeometry(0.1, 20, 14);
    m.scale(1.15, 0.72, 0.72);
    bits.push(
      move(m, q * 0.96, 0.6, 0.5),
      move(new BoxGeometry(0.14, 0.05, 0.035), q * 0.87, 0.6, 0.46),
    );
    for (const y of [-0.33, -1.06])
      bits.push(
        move(
          new RoundedBoxGeometry(0.03, 0.17, 0.028, 2, 0.012),
          q * 0.872,
          y,
          0.29,
        ),
      );
  }
  const small = new Mesh(joined(bits), paint2);
  small.castShadow = true;
  group.add(small);
  const see = new Mesh(
    joined(
      [-1, 1].map((q) =>
        move(
          new CylinderGeometry(0.064, 0.064, 0.01, 20).scale(1.2, 1, 0.8),
          q * 0.965,
          0.532,
          0.5,
          0,
          0,
          0,
        ),
      ),
    ),
    glass,
  );
  group.add(see);
  const sign = plate("TB 19825");
  for (const [y, turn, z] of [
    [-2.013, Math.PI, 0.09],
    [2.012, 0, -0.17],
  ] as const) {
    const p = new Mesh(new BoxGeometry(0.52, 0.012, 0.112), [
      black,
      black,
      black,
      black,
      black,
      black,
    ]);
    const face = new MeshStandardMaterial({ map: sign, roughness: 0.4 });
    (p.material as Material[])[turn ? 3 : 2] = face;
    p.position.set(0, y, z);
    // A box's front and back carry the picture upside down along z.
    const uv = p.geometry.getAttribute("uv");
    const from = turn ? 12 : 8;
    const fit = turn
      ? [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ]
      : [
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 0],
        ];
    const v = p.geometry.getAttribute("position");
    for (let i = from; i < from + 4; i++)
      uv.setXY(
        i,
        v.getX(i) > 0 === Boolean(turn) ? 1 : 0,
        v.getZ(i) > 0 ? 1 : 0,
      );
    void fit;
    group.add(p);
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
  return { group, wheels, tail, lamp };
}

const LIVERY: [cab: string, box: string, stripe: string][] = [
  ["#e9e9e6", "#e4e6e6", "#1f5fa8"],
  ["#c2611b", "#e9e7e0", "#c2611b"],
  ["#1f5b46", "#d9dcda", "#1f5b46"],
];
export interface TruckModel {
  group: Group;
  wheels: Group[];
  lamps: MeshStandardMaterial;
}
/** A truck about 8.4 m long, its middle at 0, standing on z = 0. */
export function makeTruck(kind: number, env: Texture): TruckModel {
  const [cabInk, boxInk, stripeInk] = LIVERY[kind % LIVERY.length];
  const group = new Group();
  const shiny = { envMap: env, envMapIntensity: 0.8 };
  const cab = new MeshPhysicalMaterial({
    color: cabInk,
    roughness: 0.4,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
    ...shiny,
  });
  const box = new MeshStandardMaterial({
    color: boxInk,
    roughness: 0.55,
    ...shiny,
    envMapIntensity: 0.5,
  });
  const stripe = new MeshStandardMaterial({
    color: stripeInk,
    roughness: 0.5,
    ...shiny,
    envMapIntensity: 0.5,
  });
  const glass = new MeshPhysicalMaterial({
    color: "#0c1114",
    roughness: 0.05,
    clearcoat: 1,
    ...shiny,
    envMapIntensity: 1.2,
  });
  const black = new MeshStandardMaterial({
    color: "#141618",
    roughness: 0.75,
    ...shiny,
    envMapIntensity: 0.3,
  });
  const metal = new MeshStandardMaterial({
    color: "#aeb3b6",
    roughness: 0.35,
    metalness: 0.85,
    ...shiny,
  });
  const lamps = new MeshStandardMaterial({
    color: "#eef1f0",
    roughness: 0.1,
    emissive: new Color("#fff2cf"),
    emissiveIntensity: 2.4,
  });
  const red = new MeshStandardMaterial({
    color: "#8d0c10",
    emissive: new Color("#ff2015"),
    emissiveIntensity: 0.5,
  });
  const add = (m: Material, list: BufferGeometry[]) => {
    const mesh = new Mesh(joined(list), m);
    mesh.castShadow = true;
    group.add(mesh);
  };
  // The cab leans back a little at the windscreen.
  const front = new RoundedBoxGeometry(2.36, 1.9, 2.3, 5, 0.16);
  const v = front.getAttribute("position");
  for (let i = 0; i < v.count; i++)
    if (v.getZ(i) > 0.05 && v.getY(i) > 0)
      v.setY(i, v.getY(i) - (v.getZ(i) - 0.05) * 0.2);
  front.computeVertexNormals();
  add(cab, [
    move(front, 0, 3.22, 1.72),
    move(new RoundedBoxGeometry(2.1, 0.9, 0.42, 4, 0.14), 0, 2.86, 3.02),
  ]);
  const screen = new RoundedBoxGeometry(2.12, 0.08, 0.92, 4, 0.03);
  add(glass, [
    move(screen, 0, 4.055, 2.2, 0.2),
    ...[-1, 1].map((q) =>
      move(
        new RoundedBoxGeometry(0.06, 1.0, 0.72, 3, 0.03),
        q * 1.165,
        3.3,
        2.2,
      ),
    ),
  ]);
  add(black, [
    move(new RoundedBoxGeometry(2.34, 0.22, 0.42, 3, 0.06), 0, 4.14, 0.62),
    move(new RoundedBoxGeometry(1.7, 0.07, 0.56, 3, 0.03), 0, 4.165, 1.2),
    ...[-0.5, 0.35].map((x) =>
      move(new BoxGeometry(0.025, 0.03, 0.62), x, 4.13, 1.96, 0.2, 0.95),
    ),
    ...[-1, 1].map((q) =>
      move(new BoxGeometry(0.012, 0.02, 1.75), q * 1.183, 2.42, 1.7),
    ),
    ...[-1, 1].map((q) =>
      move(new BoxGeometry(0.03, 0.16, 0.035), q * 1.19, 2.56, 1.62),
    ),
    move(new BoxGeometry(0.9, 7.6, 0.26), 0, -0.2, 0.82),
    ...[-1, 1].flatMap((q) => [
      move(
        new RoundedBoxGeometry(0.13, 0.2, 0.62, 3, 0.05),
        q * 1.4,
        4.02,
        2.15,
      ),
      move(new BoxGeometry(0.22, 0.05, 0.05), q * 1.25, 4.0, 2.4),
      move(
        new RoundedBoxGeometry(0.5, 1.3, 0.55, 3, 0.05),
        q * 0.93,
        1.3,
        0.72,
      ),
      move(new BoxGeometry(0.5, 0.05, 0.5), q * 0.9, -3.95, 0.5),
    ]),
  ]);
  const ribs: BufferGeometry[] = [];
  for (let y = -4; y <= 1.9; y += 0.59)
    for (const q of [-1, 1])
      ribs.push(move(new BoxGeometry(0.025, 0.035, 2.45), q * 1.235, y, 2.26));
  add(box, [
    move(new RoundedBoxGeometry(2.46, 6.1, 2.5, 3, 0.04), 0, -1.1, 2.26),
    ...ribs,
  ]);
  add(
    stripe,
    [-1, 1].map((q) =>
      move(new BoxGeometry(0.02, 6.0, 0.34), q * 1.245, -1.1, 1.55),
    ),
  );
  add(metal, [
    move(new BoxGeometry(2.48, 6.12, 0.07), 0, -1.1, 1.0),
    ...[0, 1, 2, 3].map((k) =>
      move(
        new RoundedBoxGeometry(1.56, 0.03, 0.045, 2, 0.015),
        0,
        4.205,
        1.0 + k * 0.135,
      ),
    ),
    move(new BoxGeometry(0.04, 0.03, 2.3), 0, -4.165, 2.26),
    ...[-0.7, 0.7].map((x) =>
      move(
        new CylinderGeometry(0.018, 0.018, 2.3, 8),
        x,
        -4.17,
        2.26,
        Math.PI / 2,
      ),
    ),
  ]);
  add(
    lamps,
    [-1, 1].flatMap((q) => [
      move(
        new RoundedBoxGeometry(0.42, 0.07, 0.17, 3, 0.03),
        q * 0.87,
        4.23,
        0.86,
      ),
      move(
        new RoundedBoxGeometry(0.16, 0.05, 0.06, 2, 0.02),
        q * 0.75,
        3.27,
        3.25,
      ),
    ]),
  );
  add(
    red,
    [-1, 1].map((q) =>
      move(
        new RoundedBoxGeometry(0.34, 0.05, 0.12, 2, 0.02),
        q * 0.98,
        -4.17,
        0.9,
      ),
    ),
  );
  const w = wheel(0.5, 0.3, 8);
  const rubber = new MeshStandardMaterial({
    color: "#19191a",
    roughness: 0.92,
  });
  const wheels: Group[] = [];
  for (const y of [3.0, -1.9, -3.05])
    for (const q of [-1, 1]) {
      const g = new Group();
      const face = new Group();
      if (q < 0) face.rotation.z = Math.PI;
      for (const [geo, m] of [
        [w.tyre, rubber],
        [w.rim, metal],
        [w.dark, black],
      ] as const)
        face.add(new Mesh(geo, m));
      g.add(face);
      g.position.set(q * 1.06, y, 0.5);
      wheels.push(g);
      group.add(g);
    }
  return { group, wheels, lamps };
}

/* ------------------------------------------------------------ the plants */

function leaves(kind: "birch" | "grass"): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d")!;
  x.scale(2, 2);
  let seed = kind === "birch" ? 5 : 11;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === "birch") {
    // Clumps of small leaves on thin twigs, so its outline is never round.
    for (let k = 0; k < 34; k++) {
      const a = R() * Math.PI * 2;
      const d = 20 + Math.sqrt(R()) * 78;
      const [cx, cy] = [128 + Math.cos(a) * d, 116 + Math.sin(a) * d * 0.92];
      x.strokeStyle = "#54583a";
      x.lineWidth = 0.7;
      x.beginPath();
      x.moveTo(cx * 0.55 + 58 + (R() - 0.5) * 40, cy * 0.5 + 74);
      x.quadraticCurveTo(cx * 0.8 + 26, cy * 0.7 + 34, cx, cy);
      x.stroke();
      const lit = R() * 9;
      for (let i = 0; i < 52; i++) {
        const [q, w] = [
          R() * Math.PI * 2,
          (R() + R()) * 0.5 * (13 + (k % 5) * 2.4),
        ];
        const [px, py] = [cx + Math.cos(q) * w * 1.25, cy + Math.sin(q) * w];
        x.fillStyle = `hsl(${72 + R() * 18} ${24 + R() * 14}% ${19 + lit + (1 - py / 256) * 13 + R() * 13}%)`;
        x.beginPath();
        x.ellipse(px, py, 1.9 + R() * 1.7, 1.4 + R() * 1.1, R() * 3, 0, 7);
        x.fill();
      }
    }
    // Birch bark, in a strip along the bottom.
    x.fillStyle = "#cfcabd";
    x.fillRect(0, 236, 256, 20);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = R() < 0.5 ? "#4a443d" : "#a39d90";
      x.fillRect(R() * 256, 236 + R() * 18, 2 + R() * 7, 1 + R() * 2);
    }
  } else
    for (let i = 0; i < 90; i++) {
      const b = 20 + R() * 216;
      const h = 90 + R() * 150;
      const lean = (R() - 0.5) * 90;
      x.strokeStyle = `hsl(${54 + R() * 26} ${22 + R() * 16}% ${26 + R() * 22}%)`;
      x.lineWidth = 3 + R() * 3;
      x.beginPath();
      x.moveTo(b, 256);
      x.quadraticCurveTo(b + lean * 0.3, 256 - h * 0.6, b + lean, 256 - h);
      x.stroke();
    }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
export interface Plants {
  /** Three birches, a bush, a tuft of grass, a stone. */
  shapes: { geometry: BufferGeometry; material: MeshLambertMaterial }[];
}
export function makePlants(): Plants {
  const leaf = new MeshLambertMaterial({
    map: leaves("birch"),
    alphaTest: 0.42,
    side: DoubleSide,
  });
  const blade = new MeshLambertMaterial({
    map: leaves("grass"),
    alphaTest: 0.4,
    side: DoubleSide,
  });
  const card = (w: number, h: number, low = 0) => {
    const g = new BufferGeometry();
    g.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([
          -w / 2,
          0,
          -h / 2,
          w / 2,
          0,
          -h / 2,
          w / 2,
          0,
          h / 2,
          -w / 2,
          0,
          h / 2,
        ]),
        3,
      ),
    );
    g.setAttribute(
      "uv",
      new BufferAttribute(
        new Float32Array(
          low ? [0, low, 1, low, 1, 1, 0, 1] : [0, 0, 1, 0, 1, 1, 0, 1],
        ),
        2,
      ),
    );
    g.setAttribute("normal", new BufferAttribute(new Float32Array(12), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  let seed = 3;
  const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** Leaf cards round a crown, lit as if it were solid. One tall unit is a metre. */
  const crown = (
    n: number,
    wide: number,
    low: number,
    high: number,
    size: number,
  ) => {
    const list: BufferGeometry[] = [];
    const mid = new Vector3(0, 0, (low + high) / 2 - 0.1);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      const z = low + (high - low) * k;
      const r =
        wide * Math.sin(Math.PI * (0.16 + 0.78 * k)) * (0.35 + 0.65 * R());
      const a = i * 2.4 + R();
      const g = card(size * (0.75 + R() * 0.6), size * (0.75 + R() * 0.5), 0.1);
      g.rotateY((R() - 0.5) * 1.4);
      g.rotateX((R() - 0.5) * 1.7);
      g.rotateZ(a + (R() - 0.5) * 2.4);
      g.translate(Math.cos(a) * r, Math.sin(a) * r, z);
      const [p, m] = [g.getAttribute("position"), g.getAttribute("normal")];
      for (let q = 0; q < 4; q++) {
        const v = new Vector3(p.getX(q), p.getY(q), p.getZ(q))
          .sub(mid)
          .normalize();
        m.setXYZ(q, v.x, v.y, v.z + 0.25);
      }
      list.push(g);
    }
    // One or two pale trunks, their bark from the strip.
    for (let k = 0; k < (high > 3 ? 2 : 0); k++) {
      const t = new CylinderGeometry(
        0.035,
        0.075,
        high * 0.8,
        6,
        1,
        true,
      ).toNonIndexed();
      t.rotateX(Math.PI / 2).translate(0, 0, high * 0.4);
      const uv = t.getAttribute("uv");
      for (let q = 0; q < uv.count; q++)
        uv.setXY(q, uv.getY(q), 0.012 + uv.getX(q) * 0.055);
      t.rotateY((k ? -1 : 1) * (0.08 + R() * 0.12));
      t.rotateZ(R() * 6);
      t.setIndex(Array.from({ length: uv.count }, (_, q) => q));
      list.push(t);
    }
    return mergeGeometries(list)!;
  };
  const tuft = mergeGeometries(
    [0, 1.05, 2.1].map((a) => {
      const g = card(1, 0.62);
      g.translate(0, 0, 0.28);
      g.rotateZ(a);
      const m = g.getAttribute("normal");
      for (let q = 0; q < 4; q++) m.setXYZ(q, 0, 0, 1);
      return g;
    }),
  )!;
  const stone = mergeVertices(
    new IcosahedronGeometry(0.5, 5)
      .deleteAttribute("uv")
      .deleteAttribute("normal"),
  );
  const p = stone.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const lump =
      0.9 +
      0.09 * Math.sin(v.x * 5 + 1) * Math.cos(v.y * 4.3) +
      0.045 * Math.sin(v.z * 8 + v.x * 4);
    // A few flat faces, as broken rock has.
    for (const f of [
      [0.7, 0.2, 0.68],
      [-0.8, 0.5, 0.3],
      [0.1, -0.9, 0.4],
      [-0.3, -0.4, -0.86],
    ]) {
      const d = v.x * f[0] + v.y * f[1] + v.z * f[2];
      if (d > 0.36) v.addScaledVector(new Vector3(...f), 0.36 - d);
    }
    p.setXYZ(i, v.x * lump, v.y * lump, v.z * lump * 0.82);
  }
  stone.computeVertexNormals();
  const rock = new MeshLambertMaterial({ color: "#fff" });
  rock.userData.rock = true;
  return {
    shapes: [
      { geometry: crown(24, 1.45, 1.3, 4.7, 1.7), material: leaf },
      { geometry: crown(22, 1.1, 1.6, 5.4, 1.55), material: leaf },
      { geometry: crown(24, 1.8, 0.9, 3.5, 1.75), material: leaf },
      { geometry: crown(10, 0.75, 0.3, 1.1, 1.15), material: leaf },
      { geometry: tuft, material: blade },
      { geometry: stone, material: rock },
    ],
  };
}
