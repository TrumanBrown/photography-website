/**
 * My a6700 and its three lenses in 3D, drawn in big pixels on the tarn
 * photo's colours, for About me (AboutSheet.astro). Modelled in code from
 * Sony's published sizes, since no free model of the a6700 could be
 * downloaded without an account. Loaded only once About me is on screen.
 *
 *   const cam = mountCamera(el, { lens: "18-135", palette, pixel });
 *   cam.setLens("90")   twist the lens off and the next one on (280 ms)
 *   cam.pause(true)     stop the slow turn
 *
 * Sizes (mm): body 122 x 69 x 75.1 deep with the grip; E 18-135mm 67.2 x 88;
 * FE 90mm Macro 79 x 130.5; E 70-350mm 77 x 142. +z is where the lens points,
 * the grip is on the camera's right (-x), the EVF sits flush at its top left
 * seen from the back (+x).
 */
import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Shape,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Lens } from "@/lib/about";
import { prepareShutter, shutterSound } from "@/lib/camera-sound";
import {
  DIAL_STEP,
  FLASH_GAP_MS,
  FLASH_MS,
  REVIEW_MS,
  SCREEN_OPEN,
  dialAngle,
  flashLevel,
  hingeAngle,
  pressDepth,
  reviewLevel,
} from "@/lib/camera-moves";

type LensId = Lens["id"];
type Part =
  | "body"
  | "rubber"
  | "metal"
  | "dark"
  | "glass"
  | "screen"
  | "lcd"
  | "barrel"
  | "ring"
  | "badge"
  | "white";

const MM = 0.01;
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- geometry ---------- */

function roundRect(w: number, h: number, r: number, cx = 0, cy = 0): Shape {
  const s = new Shape();
  const x = cx - w / 2;
  const y = cy - h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A shape extruded along z from z0 to z1, with a soft edge. */
function slab(shape: Shape, z0: number, z1: number, bevel = 2): BufferGeometry {
  const g = new ExtrudeGeometry(shape, {
    depth: Math.max(0.1, z1 - z0 - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 10,
  });
  g.translate(0, 0, z0 + bevel);
  return g;
}

/** A lathe along +z from a profile of [r, z] pairs. */
function lathe(profile: number[][], segments = 180): BufferGeometry {
  const g = new LatheGeometry(
    profile.map(([r, z]) => new Vector2(r, z)),
    segments,
  );
  // Lathe runs along +y; turn it so the profile's z points forward (+z).
  g.rotateX(Math.PI / 2);
  return g;
}

function cyl(r: number, h: number, seg = 48): BufferGeometry {
  return new CylinderGeometry(r, r, h, seg);
}

function ribbedCyl(
  r: number,
  h: number,
  n: number,
  depth: number,
  seg = 192,
): BufferGeometry {
  const g = new CylinderGeometry(r, r, h, seg, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr < r - 0.01) continue;
    const k = Math.cos(Math.atan2(z, x) * n) > 0 ? 1 : 0;
    const s = (rr + k * depth) / rr;
    pos.setX(i, x * s);
    pos.setZ(i, z * s);
  }
  g.computeVertexNormals();
  return g;
}

function part(
  geo: BufferGeometry,
  name: Part,
  place?: (m: Mesh) => void,
): Mesh {
  const m = new Mesh(geo);
  m.userData.part = name;
  place?.(m);
  return m;
}

/* ---------- the body ---------- */

function buildBody(): Group {
  const g = new Group();
  const zf = 19; // body front face
  const zb = -19; // body back face
  g.add(part(slab(roundRect(122, 66, 7, 0, -1.5), zb, zf, 2.4), "body"));
  // Raised top plate on the grip side, where the dials sit.
  g.add(part(slab(roundRect(56, 6, 2.5, -30, 33.5), -15, 14, 1.2), "body"));

  // The grip: seen from above it bulges forward to 75 mm overall depth.
  const gs = new Shape();
  gs.moveTo(-60, 0);
  gs.bezierCurveTo(-61, 16, -58, 30, -50, 31.5);
  gs.bezierCurveTo(-41, 33, -33, 27, -31, 14);
  gs.lineTo(-29, 0);
  gs.lineTo(-60, 0);
  const grip = new ExtrudeGeometry(gs, {
    depth: 54,
    bevelEnabled: true,
    bevelThickness: 4,
    bevelSize: 3.5,
    bevelSegments: 6,
    curveSegments: 24,
  });
  // Shape y becomes depth (+z), extrusion becomes height.
  grip.rotateX(Math.PI / 2);
  grip.translate(0, 27, zf - 2);
  g.add(part(grip, "rubber"));

  // Lens mount: a satin metal flange, a black throat and the sensor.
  const mx = 6;
  const my = -4;
  const flange = lathe(
    [
      [23.1, 0],
      [30.5, 0],
      [31, 1.6],
      [30, 3.2],
      [24.5, 3.2],
      [23.1, 2],
    ],
    96,
  );
  g.add(part(flange, "metal", (m) => m.position.set(mx, my, zf)));
  const throat = cyl(23.1, 14, 64);
  throat.rotateX(Math.PI / 2);
  g.add(part(throat, "dark", (m) => m.position.set(mx, my, zf - 6.5)));
  g.add(
    part(new BoxGeometry(23.5, 15.6, 0.6), "glass", (m) =>
      m.position.set(mx, my, zf - 12.5),
    ),
  );
  const rel = cyl(4.2, 2.4, 32);
  rel.rotateX(Math.PI / 2);
  g.add(part(rel, "metal", (m) => m.position.set(mx + 36, my - 14, zf + 1.1)));
  const lamp = cyl(2.6, 1, 24);
  lamp.rotateX(Math.PI / 2);
  g.add(part(lamp, "glass", (m) => m.position.set(-24, 22, zf + 0.4)));

  // Top: mode dial, the rear control dial in the corner, the shutter button
  // on the grip with the front dial round it, C1 and record. The mode dial
  // and the shutter sit in their own groups so a press can turn or push them
  // (`act` names what a tap on them does).
  const mode = new Group();
  mode.position.set(-18, 39.5, -2);
  mode.userData.act = "mode";
  mode.add(part(ribbedCyl(12.6, 6.5, 44, 0.45), "ring"));
  mode.add(part(cyl(10.6, 0.8, 48), "body", (m) => m.position.set(0, 3.6, 0)));
  // An index mark on the dial's top, so a turn shows.
  mode.add(
    part(new BoxGeometry(2.4, 1, 6), "white", (m) => m.position.set(0, 4, 7)),
  );
  g.add(mode);
  g.add(
    part(ribbedCyl(11.5, 5.4, 48, 0.4), "ring", (m) =>
      m.position.set(-45, 33.6, -13),
    ),
  );
  g.add(
    part(ribbedCyl(9.6, 3.2, 40, 0.35), "ring", (m) => {
      m.position.set(-45, 33.6, 30);
      m.userData.act = "shutter";
    }),
  );
  const shutter = new Group();
  shutter.position.set(-45, 35.8, 30);
  shutter.userData.act = "shutter";
  shutter.add(part(cyl(5.2, 3.2, 32), "metal"));
  g.add(shutter);
  g.add(part(cyl(3.6, 1.8, 24), "body", (m) => m.position.set(-33, 37.8, 9)));
  g.add(part(cyl(3.2, 1.6, 24), "badge", (m) => m.position.set(-4, 32.8, -8)));
  // Hot shoe over the mount.
  g.add(
    part(new BoxGeometry(21, 2.2, 18), "metal", (m) =>
      m.position.set(mx, 32.6, -4),
    ),
  );
  g.add(
    part(new BoxGeometry(18, 1, 15), "dark", (m) =>
      m.position.set(mx, 33.9, -4),
    ),
  );

  // Back: the screen, the EVF eyecup at top left seen from behind (+x), the
  // thumb rest and the control wheel. The screen hangs on a hinge at its
  // left edge seen from behind, like the a6700's vari-angle screen, so a tap
  // swings it out.
  const hinge = new Group();
  hinge.position.set(52, 0, zb - 3);
  hinge.userData.act = "screen";
  const panel = slab(roundRect(78, 52, 3.5, 13, -6), zb - 6.5, zb + 0.6, 1.2);
  panel.translate(-52, 0, -(zb - 3));
  hinge.add(part(panel, "body"));
  hinge.add(
    part(new BoxGeometry(70, 44, 0.6), "lcd", (m) =>
      m.position.set(13 - 52, -6, -3.6),
    ),
  );
  g.add(hinge);
  g.add(
    part(slab(roundRect(30, 22, 5, 42, 21), zb - 9, zb + 0.4, 2), "rubber"),
  );
  g.add(
    part(new BoxGeometry(20, 13, 0.6), "screen", (m) =>
      m.position.set(42, 21, zb - 9.1),
    ),
  );
  const wheel = ribbedCyl(10.5, 2.2, 36, 0.3);
  wheel.rotateX(Math.PI / 2);
  g.add(part(wheel, "ring", (m) => m.position.set(-44, -10, zb - 1.2)));
  const ok = cyl(4.5, 2.4, 24);
  ok.rotateX(Math.PI / 2);
  g.add(part(ok, "body", (m) => m.position.set(-44, -10, zb - 1.6)));
  for (const [x, y] of [
    [-34, 13],
    [-48, 13],
    [-38, -27],
    [-50, -27],
  ]) {
    const b = cyl(3, 1.6, 20);
    b.rotateX(Math.PI / 2);
    g.add(part(b, "body", (m) => m.position.set(x, y, zb - 1)));
  }
  g.add(
    part(slab(roundRect(22, 26, 6, -45, 16), zb - 3, zb + 1, 1.4), "rubber"),
  );
  for (const x of [-60.5, 60.5]) {
    g.add(
      part(new TorusGeometry(3.2, 1, 8, 20), "metal", (m) => {
        m.position.set(x, 28, 2);
        m.rotation.y = Math.PI / 2;
      }),
    );
  }
  // Centre the mount on the origin, so the lens hangs off (0,0,0).
  g.position.set(-mx, -my, -zf);
  return g;
}

/* ---------- the lenses ---------- */
// Profiles are [radius, z from the mount] pairs; rubber bands are
// [z0, z1, ribs, rib depth].

interface LensModel {
  profile: number[][];
  rubber: number[][];
  glass: { r: number; z: number };
  badge: number | null;
  whiteLine: [number, number];
  clutch?: number;
  switches?: [number, number];
}

const MODELS: Record<LensId, LensModel> = {
  "18-135": {
    profile: [
      [0.01, -1.5],
      [22.6, -1.5],
      [22.6, 0],
      [29, 0],
      [29.5, 1.5],
      [31, 3.5],
      [31, 8],
      [32.8, 9],
      [33.2, 20],
      [33.6, 21],
      [33.6, 58],
      [33.2, 59],
      [32.4, 60],
      [32.4, 66],
      [33, 67],
      [33, 79],
      [33.6, 80],
      [33.6, 86.5],
      [32.4, 88],
      [29.5, 88],
      [28, 86.2],
    ],
    rubber: [
      [21, 58, 90, 0.5],
      [66.5, 79, 110, 0.35],
    ],
    glass: { r: 27.6, z: 85.6 },
    badge: null,
    whiteLine: [60, 32.5],
  },
  "90": {
    profile: [
      [0.01, -1.5],
      [22.6, -1.5],
      [22.6, 0],
      [29, 0],
      [29.5, 1.5],
      [31, 4],
      [36, 6],
      [37.4, 8],
      [37.4, 47],
      [38.4, 48],
      [39.5, 50],
      [39.5, 104],
      [38.6, 105],
      [37.6, 106],
      [37.6, 118],
      [38.4, 119],
      [38.4, 129],
      [37, 130.5],
      [33.5, 130.5],
      [32.5, 128],
      [21.5, 113],
    ],
    rubber: [[50.5, 103.5, 120, 0.45]],
    glass: { r: 21.6, z: 112.6 },
    badge: 42,
    whiteLine: [106, 37.7],
    clutch: 104.6,
    switches: [28, 37.4],
  },
  "70-350": {
    profile: [
      [0.01, -1.5],
      [22.6, -1.5],
      [22.6, 0],
      [29, 0],
      [29.5, 1.5],
      [31, 4],
      [34.6, 7],
      [35.4, 9],
      [35.4, 52],
      [37, 54],
      [38.5, 56],
      [38.5, 103],
      [37.6, 104],
      [36.6, 105],
      [36.6, 118],
      [37.2, 119],
      [37.2, 133],
      [38.5, 134],
      [38.5, 141],
      [37.4, 142],
      [31.5, 142],
      [30.4, 140],
    ],
    rubber: [
      [56, 103, 120, 0.5],
      [119.5, 133, 130, 0.35],
    ],
    glass: { r: 30.6, z: 139.4 },
    badge: 44,
    whiteLine: [117, 36.7],
    switches: [32, 35.4],
  },
};

/** The barrel's outer radius at z, from the profile. */
function rAt(profile: number[][], z: number): number {
  let r = 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, z0] = profile[i];
    const [r1, z1] = profile[i + 1];
    if ((z >= z0 && z <= z1) || (z >= z1 && z <= z0)) {
      const k = z1 === z0 ? 1 : (z - z0) / (z1 - z0);
      r = Math.max(r, r0 + (r1 - r0) * k, z1 === z0 ? Math.max(r0, r1) : 0);
    }
  }
  return r;
}

function buildLens(id: LensId): Group {
  const L = MODELS[id];
  const g = new Group();
  g.add(part(lathe(L.profile, 160), "barrel"));
  for (const [z0, z1, n, d] of L.rubber) {
    const r = rAt(L.profile, (z0 + z1) / 2) + 0.05;
    const ring = ribbedCyl(r, z1 - z0, n, d);
    ring.rotateX(Math.PI / 2);
    g.add(part(ring, "ring", (m) => m.position.set(0, 0, (z0 + z1) / 2)));
  }
  g.add(
    part(
      lathe(
        [
          [22.6, -1.6],
          [29.6, -1.6],
          [29.6, 1.7],
          [22.6, 1.7],
        ],
        96,
      ),
      "metal",
    ),
  );
  // Front element: a shallow dome of coated glass.
  const { r, z } = L.glass;
  const R = r * 2.2;
  const th = Math.asin(r / R);
  const glass = new SphereGeometry(R, 64, 12, 0, Math.PI * 2, 0, th);
  glass.rotateX(Math.PI / 2);
  glass.translate(0, 0, z - R * Math.cos(th));
  g.add(part(glass, "glass"));
  g.add(
    part(
      lathe(
        [
          [r + 0.2, z - 0.4],
          [r - 0.6, z - 7],
          [0.01, z - 7],
        ],
        64,
      ),
      "dark",
    ),
  );
  // Mount index dot and the white line.
  g.add(
    part(new SphereGeometry(1.1, 12, 8), "white", (m) =>
      m.position.set(0, 30.4, 4),
    ),
  );
  const [wz, wr] = L.whiteLine;
  g.add(
    part(new TorusGeometry(wr, 0.22, 4, 120), "white", (m) =>
      m.position.set(0, 0, wz),
    ),
  );
  // The orange square on G lenses, on the side facing out.
  if (L.badge) {
    const z0 = L.badge;
    const rr = rAt(L.profile, z0) + 0.3;
    const a = 0.75;
    g.add(
      part(new BoxGeometry(5.6, 5.6, 0.9), "badge", (m) => {
        m.position.set(Math.sin(a) * rr, Math.cos(a) * rr, z0);
        m.lookAt(new Vector3(Math.sin(a) * rr * 2, Math.cos(a) * rr * 2, z0));
      }),
    );
  }
  // Switch block (focus mode, OSS, limiter) and the focus hold button.
  if (L.switches) {
    const [zc, rr] = L.switches;
    g.add(
      part(new BoxGeometry(3.4, 11, 30), "body", (m) =>
        m.position.set(-rr - 1, 0, zc),
      ),
    );
    for (const dz of [-9, 0, 9]) {
      g.add(
        part(new BoxGeometry(2.2, 4, 3.2), "metal", (m) =>
          m.position.set(-rr - 3.6, 0, zc + dz),
        ),
      );
    }
    const fh = cyl(3, 2.4, 24);
    fh.rotateZ(Math.PI / 4);
    g.add(
      part(fh, "body", (m) => m.position.set(-rr * 0.71, rr * 0.71, zc + 14)),
    );
  }
  // The macro's clutch: the gap that shows when the focus ring is pulled back.
  if (L.clutch) {
    g.add(
      part(
        lathe(
          [
            [39.7, L.clutch - 0.4],
            [39.7, L.clutch + 0.6],
          ],
          96,
        ),
        "dark",
      ),
    );
  }
  return g;
}

/* ---------- the pixel look ---------- */

const VS = `
  varying vec3 vN;
  void main() {
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/*
 * Four colours from the tarn photo, picked by how much light reaches a
 * surface. A flat face turning through a band's edge used to flip colour all
 * at once. A 4 x 4 ordered dither around each edge now hands it from one
 * colour to the next a few pixels at a time, the way pixel art shades, and
 * the pattern sits on the screen's pixels, so it doesn't crawl as it turns.
 */
const FS = `
  uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
  uniform vec3 uLight; uniform float uBias; uniform float uFlash;
  varying vec3 vN;
  float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  void main() {
    float l = max(dot(normalize(vN), normalize(uLight)), 0.0) * 0.85 + uBias + uFlash;
    l += (bayer4(gl_FragCoord.xy) - 0.5) * 0.16;
    vec3 c = l > 0.86 ? uC3 : l > 0.52 ? uC2 : l > 0.22 ? uC1 : uC0;
    gl_FragColor = vec4(c, 1.0);
  }
`;

const BIAS: Record<Part, number> = {
  body: 0.2,
  rubber: 0.02,
  metal: 0.5,
  dark: -0.7,
  glass: -0.12,
  screen: -0.45,
  lcd: -0.45,
  barrel: 0.2,
  ring: -0.02,
  badge: 0.3,
  white: 0.9,
};

export interface CameraOptions {
  lens: LensId;
  /** Darkest to lightest. */
  palette: [string, string, string, string];
  accent: string;
  /** How many screen pixels make one of its pixels. */
  pixel: number;
  /** How far the camera stands back. */
  fit: number;
}

export interface Camera {
  setLens(id: LensId): void;
  pause(paused: boolean): void;
  /** Press the shutter: the button dips, a flash, a click, the shot on the screen. */
  shoot(): void;
  /** Carry on a drag that began on the still before the camera was ready. */
  grab(e: { clientX: number; clientY: number }): void;
  readonly paused: boolean;
}

type Act = "shutter" | "mode" | "screen";

export function mountCamera(el: HTMLElement, opts: CameraOptions): Camera {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.imageRendering = "pixelated";
  el.appendChild(canvas);
  // The flash: the panel lights up white for a moment over the camera.
  const flash = document.createElement("div");
  flash.className = "cam-flash";
  flash.setAttribute("aria-hidden", "true");
  el.appendChild(flash);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(1 / opts.pixel);
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 0.05, 40);
  const rig = new Group(); // turned by the visitor
  const model = new Group(); // the kit, in mm
  rig.add(model);
  scene.add(rig);
  const body = buildBody();
  model.add(body);
  const lensHolder = new Group();
  model.add(lensHolder);
  model.scale.setScalar(MM);
  // Turn round a point a little in front of the body, so a long lens doesn't
  // swing the camera off the frame.
  model.position.set(0.1, -0.04, -0.3);

  const light = new Vector3(-0.5, 0.8, 0.65);
  const pal = opts.palette.map((c) => new Color(c));
  const accent = new Color(opts.accent);
  const badge = [
    accent.clone().multiplyScalar(0.5),
    accent.clone().multiplyScalar(0.75),
    accent,
    accent.clone().lerp(new Color("#ffffff"), 0.35),
  ];
  const mats = new Map<Part, ShaderMaterial>();
  // One uniform for every part, so the flash lights the whole camera.
  const lit = { value: 0 };
  function matFor(p: Part): ShaderMaterial {
    let m = mats.get(p);
    if (!m) {
      const cols = p === "badge" ? badge : pal;
      m = new ShaderMaterial({
        vertexShader: VS,
        fragmentShader: FS,
        uniforms: {
          uC0: { value: cols[0] },
          uC1: { value: cols[1] },
          uC2: { value: cols[2] },
          uC3: { value: cols[3] },
          uLight: { value: light },
          uBias: { value: BIAS[p] },
          uFlash: lit,
        },
      });
      mats.set(p, m);
    }
    return m;
  }
  // An inverted hull in the darkest colour outlines every part.
  const hull = new MeshBasicMaterial({
    color: pal[0].clone().multiplyScalar(0.4),
    side: BackSide,
  });
  hull.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      "#include <begin_vertex>",
      "vec3 transformed = position + normal * 1.6;",
    );
  };
  function dress(group: Object3D): void {
    const meshes: Mesh[] = [];
    group.traverse((o) => {
      if (o instanceof Mesh && o.userData.part) meshes.push(o);
    });
    for (const o of meshes) {
      o.material = matFor(o.userData.part as Part);
      if (o.userData.part === "white") continue;
      const h = new Mesh(o.geometry, hull);
      h.position.copy(o.position);
      h.quaternion.copy(o.quaternion);
      h.scale.copy(o.scale);
      o.parent?.add(h);
    }
  }
  dress(body);
  // The parts a tap works.
  const group = (act: Act) =>
    body.children.find(
      (o): o is Group => o instanceof Group && o.userData.act === act,
    )!;
  const shutterBtn = group("shutter");
  const modeDial = group("mode");
  const hinge = group("screen");
  const shutterY = shutterBtn.position.y;
  const hingeZ = hinge.position.z;
  const lcdBias = matFor("lcd").uniforms.uBias;

  const lenses = new Map<LensId, Group>();
  function lensGroup(id: LensId): Group {
    let g = lenses.get(id);
    if (!g) {
      g = buildLens(id);
      dress(g);
      lenses.set(id, g);
    }
    return g;
  }
  let current = opts.lens;
  lensHolder.add(lensGroup(current));

  let yaw = 0.62;
  let pitch = 0.3;
  let vyaw = 0;
  let paused = reduce();
  let dirty = true;
  let swap: { old: Group; next: Group; t0: number } | null = null;
  let drag: {
    x: number;
    y: number;
    yaw: number;
    pitch: number;
    t: number;
    t0: number;
    lx: number;
  } | null = null;
  // Pressed parts: when each was pressed, and where the moving ones are going.
  let shotAt = -Infinity;
  let flashAt = -Infinity;
  const screen = { from: 0, to: 0, now: 0, at: -Infinity };
  const dial = { from: 0, to: 0, now: 0, at: -Infinity };

  function resize(): void {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.position.set(0, 0, opts.fit / Math.min(1, camera.aspect * 0.8));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    dirty = true;
    loop();
  }

  // Drag to turn, arrows to step.
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || (e.target as Element).closest("button, a")) return;
    drag = {
      x: e.clientX,
      y: e.clientY,
      yaw,
      pitch,
      t: performance.now(),
      t0: performance.now(),
      lx: e.clientX,
    };
    el.setPointerCapture(e.pointerId);
    el.classList.add("dragging");
    loop();
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag) {
      if (e.pointerType === "mouse") hover(e.clientX, e.clientY);
      return;
    }
    const now = performance.now();
    vyaw = ((e.clientX - drag.lx) * 0.012) / Math.max(8, now - drag.t);
    drag.t = now;
    drag.lx = e.clientX;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.012;
    pitch = Math.max(
      -0.7,
      Math.min(1.1, drag.pitch + (e.clientY - drag.y) * 0.008),
    );
    dirty = true;
  });
  const end = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    el.classList.remove("dragging");
    // A press that barely moved is a tap on whatever part is under it.
    if (
      d &&
      e.type === "pointerup" &&
      Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 &&
      performance.now() - d.t0 < 600
    ) {
      const act = actAt(e.clientX, e.clientY);
      if (act) {
        yaw = d.yaw;
        pitch = d.pitch;
        vyaw = 0;
        press(act);
      }
    }
    loop();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat) shoot();
      return;
    }
    const step = e.shiftKey ? 0.6 : 0.26;
    if (e.key === "ArrowLeft") yaw -= step;
    else if (e.key === "ArrowRight") yaw += step;
    else if (e.key === "ArrowUp") pitch = Math.max(-0.7, pitch - step * 0.6);
    else if (e.key === "ArrowDown") pitch = Math.min(1.1, pitch + step * 0.6);
    else return;
    e.preventDefault();
    vyaw = 0;
    dirty = true;
    loop();
  });

  // What a tap at (x, y) on the page lands on: the first part the ray from
  // the eye meets, so a part hidden behind the body can't be pressed. The
  // shutter is small on a phone, so a tap within 18 px of it counts while
  // it's in view.
  const ray = new Raycaster();
  const ndc = new Vector2();
  const at = new Vector3();
  // Open, the screen shows nearly edge-on, so any tap on the camera that
  // isn't on another control folds it back.
  function firstAct(): Act | null {
    rig.rotation.set(pitch, yaw, 0, "XYZ");
    scene.updateMatrixWorld();
    const parts: Mesh[] = [];
    model.traverse((o) => {
      if (o instanceof Mesh && o.userData.part) parts.push(o);
    });
    const hit = ray.intersectObjects(parts, false)[0];
    if (!hit) return null;
    for (let o: Object3D | null = hit.object; o; o = o.parent)
      if (o.userData.act) return o.userData.act as Act;
    return screen.to !== 0 ? "screen" : null;
  }
  function actAt(x: number, y: number): Act | null {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ndc.set(
      ((x - r.left) / r.width) * 2 - 1,
      -((y - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    const act = firstAct();
    if (act) return act;
    shutterBtn.getWorldPosition(at).project(camera);
    const sx = r.left + ((at.x + 1) / 2) * r.width;
    const sy = r.top + ((1 - at.y) / 2) * r.height;
    if (Math.hypot(x - sx, y - sy) > 18) return null;
    ndc.set(at.x, at.y);
    ray.setFromCamera(ndc, camera);
    return firstAct() === "shutter" ? "shutter" : null;
  }
  // A mouse over a part that does something gets a pointing hand.
  let hoverAt = 0;
  function hover(x: number, y: number): void {
    const now = performance.now();
    if (now - hoverAt < 80) return;
    hoverAt = now;
    el.style.cursor = actAt(x, y) ? "pointer" : "";
  }

  function shoot(): void {
    const now = performance.now();
    shotAt = now;
    shutterSound();
    if (!reduce() && now - flashAt >= FLASH_GAP_MS) {
      flashAt = now;
      flash.animate([{ opacity: 0.7 }, { opacity: 0 }], {
        duration: FLASH_MS,
        easing: "cubic-bezier(0.3, 0, 0.6, 1)",
      });
    }
    dirty = true;
    loop();
  }
  function press(act: Act): void {
    if (act === "shutter") return shoot();
    const part = act === "screen" ? screen : dial;
    part.from = part.now;
    part.to =
      act === "screen"
        ? part.to === 0
          ? SCREEN_OPEN
          : 0
        : part.to + DIAL_STEP;
    if (reduce()) {
      part.now = part.to;
      part.at = -Infinity;
    } else part.at = performance.now();
    dirty = true;
    loop();
  }
  /** Moves each pressed part to where it is at `now`; true while any moves. */
  function pressed(now: number): boolean {
    const sinceShot = now - shotAt;
    shutterBtn.position.y = shutterY - 1.6 * pressDepth(sinceShot);
    lcdBias.value = BIAS.lcd + 1.25 * reviewLevel(sinceShot);
    lit.value = reduce() ? 0 : 0.9 * flashLevel(now - flashAt);
    for (const [part, ease] of [
      [screen, hingeAngle],
      [dial, dialAngle],
    ] as const) {
      if (part.at === -Infinity) continue;
      part.now = ease(part.from, part.to, now - part.at);
      if (Math.abs(part.now - part.to) < 1e-4) {
        part.now = part.to;
        part.at = -Infinity;
      }
    }
    hinge.rotation.y = screen.now;
    // Out from the back a little before it swings, clear of the eyecup.
    hinge.position.z = hingeZ - 5 * Math.min(1, (screen.now / SCREEN_OPEN) * 4);
    modeDial.rotation.y = dial.now;
    return (
      sinceShot < REVIEW_MS ||
      lit.value > 0 ||
      screen.at !== -Infinity ||
      dial.at !== -Infinity
    );
  }

  const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
  const easeIn = (t: number) => t * t;
  function setLens(id: LensId): void {
    if (!MODELS[id] || (id === current && !swap)) return;
    const next = lensGroup(id);
    if (reduce()) {
      lensHolder.clear();
      next.position.set(0, 0, 0);
      next.rotation.set(0, 0, 0);
      lensHolder.add(next);
      current = id;
      dirty = true;
      return;
    }
    const old = lensHolder.children[0] as Group;
    if (swap) {
      // A second press mid-swap: finish the old one at once.
      swap.old.rotation.z = 0;
      swap.old.position.z = 0;
    }
    swap = { old: swap ? swap.next : old, next, t0: performance.now() };
    current = id;
  }

  let last = performance.now();
  let first = true;
  let raf = 0;
  let visible = true;
  // The shaders compile in the background before the first frame, where the
  // browser can (KHR_parallel_shader_compile), so drawing the first frame
  // doesn't hold the page while they build. Elsewhere it draws at once.
  const parallel = renderer.extensions.has("KHR_parallel_shader_compile");
  let compiled = !parallel;
  // Safari can leave shaders unfinished until something is drawn, so on an
  // iPhone the wait never ended and the first frame never came (2026-12-18).
  // After 300 ms it draws anyway, compiling what's left on the spot.
  const settled = <T>(p: Promise<T>, ms: number) =>
    Promise.race([p, new Promise<void>((r) => setTimeout(r, ms))]);
  if (!compiled)
    void settled(
      renderer.compileAsync(scene, camera).catch(() => undefined),
      300,
    ).then(() => {
      if (compiled) return;
      compiled = true;
      dirty = true;
      loop();
    });
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) loop();
  }).observe(el);
  function loop(): void {
    if (!compiled) return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }
  let busy = false;
  const moving = () =>
    !paused || drag || swap || busy || Math.abs(vyaw) > 0.00004;
  function frame(now: number): void {
    // The first frame doesn't turn yet, so it matches the poster it covers.
    const dt = first ? 0 : Math.min(64, now - last) / 1000;
    last = now;
    if (!drag) {
      if (Math.abs(vyaw) > 0.00004) {
        yaw += vyaw * 16;
        vyaw *= 0.9;
        dirty = true;
      } else if (!paused) {
        yaw += dt * 0.3;
        dirty = true;
      }
    }
    const wasBusy = busy;
    busy = pressed(now);
    if (busy || wasBusy) dirty = true;
    if (swap) {
      // 130 ms off with a twist, 150 ms on with the twist back.
      const t = now - swap.t0;
      const OFF = 130;
      const ON = 150;
      if (t < OFF) {
        const k = easeIn(t / OFF);
        swap.old.rotation.z = -0.8 * k;
        swap.old.position.z = 30 * k;
      } else {
        if (lensHolder.children[0] !== swap.next) {
          lensHolder.clear();
          swap.old.rotation.z = 0;
          swap.old.position.z = 0;
          lensHolder.add(swap.next);
        }
        const k = easeOut(Math.min(1, (t - OFF) / ON));
        swap.next.rotation.z = 0.8 * (1 - k);
        swap.next.position.z = 30 * (1 - k);
        if (t >= OFF + ON) swap = null;
      }
      dirty = true;
    }
    if (dirty) {
      rig.rotation.set(pitch, yaw, 0, "XYZ");
      renderer.render(scene, camera);
      dirty = false;
      if (first) {
        first = false;
        el.classList.add("cam-ready");
        prewarm();
      }
    }
    if (visible && moving()) raf = requestAnimationFrame(frame);
  }
  // Build the other lenses and compile their shaders while the page is idle,
  // so a swap starts on the press instead of after a build.
  function prewarm(): void {
    const ids = (Object.keys(MODELS) as LensId[]).filter(
      (id) => id !== current,
    );
    const idle = (fn: () => void) =>
      "requestIdleCallback" in window
        ? requestIdleCallback(fn, { timeout: 1500 })
        : setTimeout(fn, 200);
    // The click's audio device opens ahead too (`new AudioContext()` holds
    // the main thread for about 80 ms), silent until the first press.
    idle(() => void prepareShutter());
    // The flash's first draw compiled shaders on the press (27 ms, a late
    // frame), so it's drawn once at 1% while the page is idle.
    if (!reduce())
      idle(() => {
        flash.dataset.rehearsal = "";
        const a = flash.animate([{ opacity: 0.01 }, { opacity: 0 }], {
          duration: 80,
        });
        a.onfinish = a.oncancel = () => delete flash.dataset.rehearsal;
      });
    const next = () => {
      const id = ids.shift();
      if (!id) return;
      const g = lensGroup(id);
      if (!lensHolder.children.includes(g)) {
        lensHolder.add(g);
        // In the background where the browser can, since the camera is
        // turning meanwhile; a blocking compile held its frames.
        const done = parallel
          ? settled(
              renderer.compileAsync(scene, camera).catch(() => undefined),
              1500,
            )
          : (renderer.compile(scene, camera), Promise.resolve());
        lensHolder.remove(g);
        void done.then(() => idle(next));
        return;
      }
      idle(next);
    };
    idle(next);
  }
  new ResizeObserver(resize).observe(el);
  resize();

  return {
    setLens(id) {
      setLens(id);
      loop();
    },
    pause(p) {
      paused = p;
      loop();
    },
    shoot,
    grab(e) {
      const now = performance.now();
      drag = {
        x: e.clientX,
        y: e.clientY,
        yaw,
        pitch,
        t: now,
        t0: now,
        lx: e.clientX,
      };
      el.classList.add("dragging");
      loop();
    },
    get paused() {
      return paused;
    },
  };
}
