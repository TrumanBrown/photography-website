/**
 * The trucks, birches and stones, modelled in code, and the wheels everything
 * runs on. The car is in ./hatch. x right, y forward, z up.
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
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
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

export const move = (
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
export const joined = (list: BufferGeometry[]): BufferGeometry =>
  mergeGeometries(
    list
      .map((g) => (g.index ? g.toNonIndexed() : g))
      .map((g) => {
        g.deleteAttribute("uv");
        return g;
      }),
  )!;

/** A wheel, its axle along x, its outside to the right. */
export function wheel(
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
/** The parts of a truck, made once: the three on the road differ only in paint. */
const PARTS: BufferGeometry[] = [];
let rolling: ReturnType<typeof wheel> | null = null;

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
  let part = 0;
  const add = (m: Material, list: () => BufferGeometry[]) => {
    const mesh = new Mesh((PARTS[part++] ??= joined(list())), m);
    mesh.castShadow = true;
    group.add(mesh);
  };
  add(cab, () => {
    // The cab leans back a little at the windscreen.
    const front = new RoundedBoxGeometry(2.36, 1.9, 2.3, 5, 0.16);
    const v = front.getAttribute("position");
    for (let i = 0; i < v.count; i++)
      if (v.getZ(i) > 0.05 && v.getY(i) > 0)
        v.setY(i, v.getY(i) - (v.getZ(i) - 0.05) * 0.2);
    front.computeVertexNormals();
    return [
      move(front, 0, 3.22, 1.72),
      move(new RoundedBoxGeometry(2.1, 0.9, 0.42, 4, 0.14), 0, 2.86, 3.02),
    ];
  });
  add(glass, () => [
    move(new RoundedBoxGeometry(2.12, 0.08, 0.92, 4, 0.03), 0, 4.055, 2.2, 0.2),
    ...[-1, 1].map((q) =>
      move(
        new RoundedBoxGeometry(0.06, 1.0, 0.72, 3, 0.03),
        q * 1.165,
        3.3,
        2.2,
      ),
    ),
  ]);
  add(black, () => [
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
  add(box, () => {
    const ribs: BufferGeometry[] = [];
    for (let y = -4; y <= 1.9; y += 0.59)
      for (const q of [-1, 1])
        ribs.push(
          move(new BoxGeometry(0.025, 0.035, 2.45), q * 1.235, y, 2.26),
        );
    return [
      move(new RoundedBoxGeometry(2.46, 6.1, 2.5, 3, 0.04), 0, -1.1, 2.26),
      ...ribs,
    ];
  });
  add(stripe, () =>
    [-1, 1].map((q) =>
      move(new BoxGeometry(0.02, 6.0, 0.34), q * 1.245, -1.1, 1.55),
    ),
  );
  add(metal, () => [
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
  add(lamps, () =>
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
  add(red, () =>
    [-1, 1].map((q) =>
      move(
        new RoundedBoxGeometry(0.34, 0.05, 0.12, 2, 0.02),
        q * 0.98,
        -4.17,
        0.9,
      ),
    ),
  );
  const w = (rolling ??= wheel(0.5, 0.3, 8));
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
  /** The same things from further off, in far fewer triangles. */
  far: {
    birch: BufferGeometry;
    /** Birches and bushes both, for the slopes across the valley. */
    wood: BufferGeometry;
    /** Stones, from the nearest to the furthest. */
    stones: BufferGeometry[];
  };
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
    trunks = high > 3 ? 2 : 0,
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
    for (let k = 0; k < trunks; k++) {
      const t = new CylinderGeometry(
        0.035,
        0.075,
        high * 0.8,
        n > 12 ? 6 : 3,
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
  const stone = (detail: number) => {
    const g = mergeVertices(
      new IcosahedronGeometry(0.5, detail)
        .deleteAttribute("uv")
        .deleteAttribute("normal"),
    );
    const p = g.getAttribute("position");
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
    g.computeVertexNormals();
    return g;
  };
  const rock = new MeshLambertMaterial({ color: "#fff" });
  rock.userData.rock = true;
  return {
    shapes: [
      { geometry: crown(24, 1.45, 1.3, 4.7, 1.7), material: leaf },
      { geometry: crown(22, 1.1, 1.6, 5.4, 1.55), material: leaf },
      { geometry: crown(24, 1.8, 0.9, 3.5, 1.75), material: leaf },
      { geometry: crown(10, 0.75, 0.3, 1.1, 1.15), material: leaf },
      { geometry: tuft, material: blade },
      { geometry: stone(5), material: rock },
    ],
    far: {
      birch: crown(9, 1.35, 1.5, 4.6, 2.7, 1),
      wood: crown(4, 1.0, 1.7, 4.3, 3.6, 0),
      stones: [stone(4), stone(2), stone(1), stone(0)],
    },
  };
}
