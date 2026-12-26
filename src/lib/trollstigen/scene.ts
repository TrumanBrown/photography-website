/**
 * Draws the Trollstigen drive with three.js: the surveyed mountain with real
 * rock, moss and gravel on it (CC0 scans), the road, the falls, birches and
 * stones, the car and the trucks, in fog.
 *
 * The survey comes at two sizes: a 5 m mesh for the walls, lit by a 2 m relief
 * map so the rock keeps its shape, and a strip of 1 m detail along the road.
 * Everything stands in the survey's own axes: x east, y north, z up, metres.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataArrayTexture,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Euler,
  FrontSide,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NormalBlending,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RGBAFormat,
  RedFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  SpotLight,
  Texture,
  Vector3,
  Vector4,
  WebGLRenderer,
  NeutralToneMapping,
  BackSide,
  UnsignedByteType,
  type IUniform,
  type Material,
} from "three";
import type { Car } from "./car";
import { FOG, FOG_END, FOG_GROUND, GROUND, WORLD } from "./ground.glsl";
import { makeCar, type CarModel, type Loose } from "./hatch";
import { makePlants, makeTruck, type TruckModel } from "./models";
import { SPOTS, STEP, headingAt, roadPoint } from "./road";
import road from "./road.json";
import type { Thing } from "./drive";
import { makeTerrain, type Pixels, type Terrain, type V3 } from "./terrain";
import type { Dug } from "./dig";
import { NOISE, type Patch } from "./groundwork";

export interface Lens {
  tan: number;
  x: number;
  y: number;
  roll: number;
}
export interface Look {
  eye: V3;
  to: V3;
  see: number;
  /** 0 in the fog, 1 when it has lifted. */
  clear: number;
  car: Car;
  braking: boolean;
  trucks: { p: V3; f: V3; kind: number; id: number; rolled: number }[];
  /** The car you're racing, and how much of it shows (0 to 1). */
  rival?: { p: V3; f: V3; seen: number } | null;
  time: number;
  dt: number;
  lens?: Lens;
}
/** Everything in a model as one shape, standing where the model does. */
function outline(model: Group): BufferGeometry {
  model.updateMatrixWorld(true);
  const home = model.matrixWorld.clone().invert();
  const parts: Mesh[] = [];
  let [points, corners] = [0, 0];
  model.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    parts.push(m);
    const { position } = m.geometry.attributes;
    points += position.count;
    corners += m.geometry.index?.count ?? position.count;
  });
  const at = new Float32Array(points * 3);
  const up = new Float32Array(points * 3);
  const order = new Uint32Array(corners);
  let [first, next] = [0, 0];
  for (const m of parts) {
    const e = home.clone().multiply(m.matrixWorld).elements;
    const { position, normal } = m.geometry.attributes;
    const [p, n] = [position.array, normal.array];
    for (let i = 0; i < position.count * 3; i += 3) {
      const o = first * 3 + i;
      const [px, py, pz] = [p[i], p[i + 1], p[i + 2]];
      at[o] = e[0] * px + e[4] * py + e[8] * pz + e[12];
      at[o + 1] = e[1] * px + e[5] * py + e[9] * pz + e[13];
      at[o + 2] = e[2] * px + e[6] * py + e[10] * pz + e[14];
      const [nx, ny, nz] = [n[i], n[i + 1], n[i + 2]];
      const x = e[0] * nx + e[4] * ny + e[8] * nz;
      const y = e[1] * nx + e[5] * ny + e[9] * nz;
      const z = e[2] * nx + e[6] * ny + e[10] * nz;
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      up[o] = x / l;
      up[o + 1] = y / l;
      up[o + 2] = z / l;
    }
    const ix = m.geometry.index?.array;
    const count = m.geometry.index?.count ?? position.count;
    for (let i = 0; i < count; i++) order[next++] = first + (ix ? ix[i] : i);
    first += position.count;
  }
  const all = new BufferGeometry();
  all.setAttribute("position", new BufferAttribute(at, 3));
  all.setAttribute("normal", new BufferAttribute(up, 3));
  all.setIndex(new BufferAttribute(order, 1));
  return all;
}

export interface World {
  ground: Terrain;
  /** Trees and boulders within a few metres. */
  near(x: number, y: number): Thing[];
  fov: number;
  draw(l: Look): void;
  resize(w: number, h: number, ratio: number): void;
  theme(dark: boolean): void;
  /** Kicks up dust or spray at a point. */
  puff(at: V3, size: number, colour: "dust" | "smoke"): void;
  /** Sends a guard stone flying if there's one within reach. */
  strike(at: V3, v: V3): boolean;
  /** A new car. */
  mend(): void;
  /** Told how much glass broke (0 to 1) and how many pieces came off. */
  broke?: (glass: number, pieces: number) => void;
  /** For timing: hides one kind of thing. */
  without?: (what: string) => void;
}

const breathe = () => new Promise<void>((r) => setTimeout(r));
const patch = (
  { index, ball: [x, y, z, r] }: Patch,
  parts: Record<string, BufferAttribute>,
): BufferGeometry => {
  const q = new BufferGeometry();
  for (const [name, a] of Object.entries(parts)) q.setAttribute(name, a);
  q.setIndex(new BufferAttribute(index, 1));
  q.boundingSphere = new Sphere(new Vector3(x, y, z), r);
  return q;
};
/**
 * The ball round every copy of a shape, grown one copy at a time as three's
 * InstancedMesh does it, in plain numbers: 20,000 things took it 90 ms on a
 * slow phone.
 */
function ballOf(shape: Sphere, poses: Float32Array): Sphere {
  const { x: cx, y: cy, z: cz } = shape.center;
  let [x, y, z, r] = [0, 0, 0, -1];
  for (let o = 0; o < poses.length; o += 16) {
    const wide = Math.sqrt(poses[o] ** 2 + poses[o + 1] ** 2);
    const px = poses[o] * cx + poses[o + 4] * cy + poses[o + 12];
    const py = poses[o + 1] * cx + poses[o + 5] * cy + poses[o + 13];
    const pz = poses[o + 10] * cz + poses[o + 14];
    const pr = shape.radius * Math.max(wide, poses[o + 10]);
    if (r < 0) {
      [x, y, z, r] = [px, py, pz, pr];
      continue;
    }
    // Its far side and its near side, each taken in if it's outside.
    const [dx, dy, dz] = [px - x, py - y, pz - z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (!d) {
      r = Math.max(r, pr);
      continue;
    }
    const k = pr / d;
    for (const way of [k, -k]) {
      const [ex, ey, ez] = [
        px + dx * way - x,
        py + dy * way - y,
        pz + dz * way - z,
      ];
      const l = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (l <= r) continue;
      const by = (l - r) / 2;
      x += (ex * by) / l;
      y += (ey * by) / l;
      z += (ez * by) / l;
      r += by;
    }
  }
  return new Sphere(new Vector3(x, y, z), r);
}

/**
 * The world, from what the worker is digging (dig.ts). Whatever doesn't stand
 * on the ground is built while that comes: the sky, the car and the trucks.
 */
export async function makeWorld(
  canvas: HTMLCanvasElement,
  lite: boolean,
  dark: boolean,
  digging: Promise<Dug>,
): Promise<World> {
  const gl = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  gl.outputColorSpace = SRGBColorSpace;
  gl.toneMapping = NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = PCFShadowMap;
  gl.toneMappingExposure = 1.42;
  await breathe();
  /** Things lit by hand, told when it gets dark. */
  const lightsOf: ((v: number) => void)[] = [];
  const scene = new Scene();
  /** Everything that never moves, so nobody works out where it is again. */
  const still = new Group();
  scene.add(still);
  /** Pieces of ground, left out once the fog has them. */
  const pieces: Mesh[] = [];
  const camera = new PerspectiveCamera(55, 1, 0.3, 14000);
  camera.up.set(0, 0, 1);
  const { cols, rows, step: GS, w: BW, h: BH } = road.box;

  /* --------------------------------------------------------------- fog */

  // Its pictures come with the ground, below.
  const U: Record<string, IUniform> = {
    uSee: { value: 200 },
    uClear: { value: 0 },
    uTime: { value: 0 },
    uCar: { value: new Vector3() },
    uNoise: { value: null },
    uFogHi: { value: new Vector3() },
    uFogLo: { value: new Vector3() },
    uTex: { value: null },
    uNor: { value: null },
    uLand: { value: null },
    uRelief: { value: null },
    uCover: { value: null },
    uBox: { value: new Vector4((cols - 1) * GS, (rows - 1) * GS, 0, 0) },
    uSky: { value: new Vector3() },
  };
  /** Puts the same fog on any material. */
  const inFog = <T extends Material>(m: T): T => {
    if (m.userData.fogged) return m;
    m.userData.fogged = true;
    const own = m.onBeforeCompile.bind(m);
    const key = m.customProgramCacheKey.bind(m)();
    m.onBeforeCompile = (s, r) => {
      own(s, r);
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>\n${WORLD}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\n${FOG}`)
        .replace("#include <fog_fragment>", FOG_END);
    };
    m.customProgramCacheKey = () =>
      `fog ${m.type} ${key.startsWith("car") ? key : ""}`;
    return m;
  };
  const groundMat = (isStrip: boolean) => {
    // The strip folds over itself on the inside of a tight bend, so both its sides show.
    const m = new MeshLambertMaterial({
      color: "#fff",
      side: isStrip ? DoubleSide : FrontSide,
    });
    m.defines = {
      ...(isStrip ? { STRIP: "" } : {}),
      ...(lite ? { LITE: "" } : {}),
    };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vWP; varying vec3 vWN;\n${isStrip ? "attribute vec4 aRoad; varying vec4 vRoad;" : ""}`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>\nvWP=transformed; vWN=normal;${isStrip ? " vRoad=aRoad;" : ""}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nprecision highp int;\n${FOG}\n${GROUND}`,
        )
        .replace("#include <map_fragment>", "ground(); diffuseColor.rgb=gCol;")
        .replace(
          "#include <normal_fragment_maps>",
          "normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);",
        )
        .replace(
          "#include <opaque_fragment>",
          `{ vec3 way=normalize(vWP-cameraPosition); float fr=pow(1.0-clamp(dot(-way,vec3(gN.xy*0.3,1.0)),0.0,1.0),3.0); outgoingLight=mix(outgoingLight,uSky,gGloss*(0.03+0.34*fr)); }\n#include <opaque_fragment>`,
        )
        .replace("#include <fog_fragment>", FOG_GROUND);
    };
    m.customProgramCacheKey = () => `ground${isStrip}${lite}`;
    return m;
  };

  /* ----------------------------------------------------- what stands about */

  const plants = makePlants();
  for (const material of new Set(plants.shapes.map((s) => s.material))) {
    // A leaf is lit as part of its tree, whichever side of it you see.
    material.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;",
      );
      // Nothing gets between you and the car: a tree in the way shrinks to nothing.
      if (!material.userData.rock)
        s.vertexShader = s.vertexShader
          .replace("#include <common>", "#include <common>\nuniform vec3 uCar;")
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n{ vec3 o=instanceMatrix[3].xyz+vec3(0.0,0.0,1.6),v=uCar-cameraPosition; float t=clamp(dot(o-cameraPosition,v)/dot(v,v),0.0,0.8); transformed*=smoothstep(1.3,3.4,length((o-cameraPosition-v*t)*vec3(1.0,1.0,0.5))); }",
          );
      if (material.userData.rock) {
        s.vertexShader = s.vertexShader
          .replace(
            "#include <common>",
            "#include <common>\nvarying vec3 vRock; varying vec3 vFace;",
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nvRock=position*length(instanceMatrix[0].xyz)+instanceMatrix[3].yxz; vFace=normal;",
          );
        s.fragmentShader = s.fragmentShader
          .replace(
            "#include <common>",
            "#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uTex; varying vec3 vRock; varying vec3 vFace;",
          )
          .replace(
            "#include <map_fragment>",
            "{ vec3 f=pow(abs(normalize(vFace)),vec3(4.0)); f/=f.x+f.y+f.z; vec3 q=vRock*0.42; diffuseColor.rgb*=(texture(uTex,vec3(q.yz,5.0)).rgb*f.x+texture(uTex,vec3(q.xz,5.0)).rgb*f.y+texture(uTex,vec3(q.xy,6.0)).rgb*f.z); }",
          );
      }
    };
    inFog(material);
  }
  await breathe();

  /* --------------------------------------------------------------- light */

  const hemi = new HemisphereLight("#dfe8f0", "#5d6150", 2.1);
  hemi.position.set(0, 0, 1);
  const sun = new DirectionalLight("#fff4e2", 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, {
    left: -34,
    right: 34,
    top: 34,
    bottom: -34,
    near: 1,
    far: 190,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 5;
  const beam = new SpotLight("#ffe9c4", 0, 95, 0.52, 0.65, 0.65);
  const theirs = new SpotLight("#ffe9c4", 0, 60, 0.6, 0.8, 1.2);
  scene.add(hemi, sun, sun.target, beam, beam.target, theirs, theirs.target);

  // How many lamps are lit is part of each shader, so it's settled first.
  beam.visible = theirs.visible = dark;
  /* The graphics chip can start on the ground's and the plants' shaders while
     everything else is made: each is drawn on one triangle for now. */
  const [landMat, stripMat] = [groundMat(false), groundMat(true)];
  const early = new Group();
  {
    const speck = new BufferGeometry();
    speck.setAttribute("position", new BufferAttribute(new Float32Array(9), 3));
    speck.setAttribute("normal", new BufferAttribute(new Float32Array(9), 3));
    speck.setAttribute("aRoad", new BufferAttribute(new Float32Array(12), 4));
    for (const m of [landMat, stripMat]) early.add(new Mesh(speck, m));
    for (const n of [0, 4, 5]) {
      const { geometry, material } = plants.shapes[n];
      const m = new InstancedMesh(geometry, material, 1);
      m.setColorAt(0, new Color());
      early.add(m);
    }
    scene.add(early);
    gl.compile(scene, camera);
  }
  await breathe();

  /* The sky, and the same sky for the car to reflect. */
  const skyMat = new ShaderMaterial({
    uniforms: { ...U, uNight: { value: 0 } },
    side: BackSide,
    depthWrite: false,
    vertexShader:
      "varying vec3 vWay; varying vec3 vWP; void main(){ vWay=position; vWP=cameraPosition+position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position=p.xyww; }",
    fragmentShader: `${FOG} varying vec3 vWay; uniform float uNight;
void main(){ vec3 d=normalize(vWay); vec3 fog=fogColour(d); if(uClear<=0.0){ gl_FragColor=vec4(fog,1.0); return; } vec2 q=d.xy/(0.22+max(0.0,d.z)); float n=soft(q*0.8+uTime*0.01)*0.5+soft(q*1.9-uTime*0.015)*0.28+soft(q*4.3)*0.14+soft(q*9.0)*0.08; n=mix(0.56,n,smoothstep(0.0,0.16,d.z));
 vec3 c=mix(uFogLo*0.96,mix(vec3(1.0),uFogHi,uNight*0.8+0.12),smoothstep(0.28,0.74,n)); gl_FragColor=vec4(mix(fog,c,uClear),1.0); }`,
  });
  const sky = new Mesh(new SphereGeometry(10, 32, 20), skyMat);
  sky.frustumCulled = false;
  // Last of all, so it's only worked out where nothing stands in front of it.
  sky.renderOrder = 5;
  scene.add(sky);
  const pmrem = new PMREMGenerator(gl);
  const reflect = (dark: boolean) => {
    const s = new Scene();
    s.add(
      new Mesh(
        new SphereGeometry(50, 48, 24),
        new ShaderMaterial({
          side: BackSide,
          uniforms: { uDark: { value: dark ? 1 : 0 } },
          vertexShader:
            "varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
          fragmentShader: `varying vec3 v; uniform float uDark; float w(float a){ return 0.12+0.10*sin(a*3.0+1.0)+0.05*sin(a*7.0)+0.025*sin(a*17.0); }
void main(){ vec3 d=normalize(v); float a=atan(d.z,d.x); vec3 sky=mix(vec3(0.72,0.78,0.84),vec3(1.5,1.55,1.6),smoothstep(0.0,0.75,d.y)); sky+=vec3(1.2)*smoothstep(0.86,0.99,d.y); vec3 rock=mix(vec3(0.17,0.19,0.13),vec3(0.30,0.32,0.31),smoothstep(-0.05,0.25,d.y)); vec3 c=mix(rock,sky,smoothstep(w(a)-0.02,w(a)+0.05,d.y)); c=mix(vec3(0.13,0.135,0.14),c,smoothstep(-0.12,0.0,d.y)); gl_FragColor=vec4(mix(c,c*vec3(0.06,0.08,0.14),uDark),1.0); }`,
        }),
      ),
    );
    return pmrem.fromScene(s, 0.012).texture;
  };
  /** The sky a car reflects, by day and by night: made when it's first wanted. */
  const skies: (Texture | undefined)[] = [];
  const skyAt = (n: number): Texture => (skies[n] ??= reflect(n === 1));
  const firstSky = skyAt(dark ? 1 : 0);
  await breathe();

  /* ------------------------------------------------------------ vehicles */

  const upright = new Euler(Math.PI / 2, 0, 0);
  const shinies: { envMap: Texture | null; envMapRotation: Euler }[] = [];
  const dress = (o: Group) =>
    o.traverse((m) => {
      const mat = (m as Mesh).material;
      if (mat && !Array.isArray(mat) && !mat.transparent) m.renderOrder = -4;
      for (const one of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        if (one.userData.dressed) continue;
        one.userData.dressed = true;
        inFog(one);
        const e = one as unknown as {
          envMap: Texture | null;
          envMapRotation: Euler;
        };
        if (e.envMap) {
          e.envMapRotation = upright;
          shinies.push(e);
        }
      }
    });
  const car: CarModel = makeCar(firstSky);
  dress(car.group);
  scene.add(car.group);
  await breathe();
  const fleet: TruckModel[] = [0, 1, 2].map((n) => {
    const t = makeTruck(n, firstSky);
    dress(t.group);
    t.group.visible = false;
    scene.add(t.group);
    return t;
  });
  /** The soft dark under a car on a grey day. */
  const under = (w: number, l: number) => {
    const m = new Mesh(
      new PlaneGeometry(w, l),
      new ShaderMaterial({
        uniforms: { uDark: { value: 0.62 } },
        vertexShader:
          "varying vec2 v; void main(){ v=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader:
          "varying vec2 v; uniform float uDark; void main(){ vec2 a=abs(v); float d=length(max(a-vec2(0.52,0.66),0.0)/vec2(0.48,0.34)); gl_FragColor=vec4(0.02,0.025,0.03,uDark*(1.0-smoothstep(0.0,1.0,d))); }",
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    m.renderOrder = 1;
    scene.add(m);
    return m;
  };
  const shade = under(2.5, 4.9);
  /* The car you race: this car's whole body as one shape, so it's see-through
     to the road and never to its own insides. First only its depth, then its
     color where it's the nearest thing. */
  const ghost = new Group();
  const ghostMat = new ShaderMaterial({
    uniforms: { uSee: U.uSee, uClear: U.uClear, uSeen: { value: 0 } },
    vertexShader:
      "varying vec3 vN, vW; void main(){ vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    // Its rim is brighter, and it thins in the fog without quite going.
    fragmentShader:
      "varying vec3 vN, vW; uniform float uSeen,uSee,uClear; void main(){ vec3 way=cameraPosition-vW; float d=length(way); float rim=pow(1.0-abs(dot(normalize(vN),way/d)),2.0); float fog=mix(0.3+0.7*exp(-pow(d/(uSee*1.1),2.0)),1.0,uClear); float lit=0.5+0.5*normalize(vN).z; gl_FragColor=vec4(mix(vec3(0.05,0.22,0.62),vec3(0.35,0.62,1.0),0.35*lit+0.65*rim),uSeen*fog*(0.42+0.5*rim)); \n#include <colorspace_fragment>\n }",
    transparent: true,
    depthWrite: false,
  });
  {
    const body = outline(car.group);
    // The same shader for both, or their depths differ by a hair and it speckles.
    const depth = ghostMat.clone();
    Object.assign(depth, { colorWrite: false, depthWrite: true });
    const first = new Mesh(body, depth);
    first.renderOrder = 1;
    const then = new Mesh(body, ghostMat);
    then.renderOrder = 2;
    ghost.add(first, then);
    ghost.visible = false;
    scene.add(ghost);
  }
  const ghostShade = under(2.5, 4.9);
  ghostShade.visible = false;
  const fleetShade = fleet.map(() => under(3.5, 9.6));

  /* Lamps showing through the fog. */
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    const r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.18, "rgba(255,255,255,0.55)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = r;
    x.fillRect(0, 0, 64, 64);
    const t = new Texture(c);
    t.needsUpdate = true;
    return t;
  })();
  const halo = Array.from({ length: 6 }, () => {
    const m = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({
        map: glowTex,
        color: "#fff0cf",
        transparent: true,
        depthWrite: false,
        opacity: 0,
        toneMapped: false,
      }),
    );
    m.renderOrder = 3;
    scene.add(m);
    return m;
  });

  /* What a crash leaves about: whole parts, and chips of glass, paint and plastic. */
  const fallen: { part: Loose; v: V3; w: V3; still: boolean }[] = [];
  const CHIPS = lite ? 70 : 150;
  const chipGeo = new BufferGeometry();
  chipGeo.setAttribute(
    "position",
    new BufferAttribute(
      new Float32Array([-0.5, -0.35, 0, 0.5, -0.2, 0.08, 0.05, 0.5, -0.05]),
      3,
    ),
  );
  chipGeo.computeVertexNormals();
  const chips = new InstancedMesh(
    chipGeo,
    inFog(new MeshLambertMaterial({ side: DoubleSide })),
    CHIPS,
  );
  chips.frustumCulled = false;
  const chip = Array.from({ length: CHIPS }, (_, i) => {
    chips.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
    chips.setColorAt(i, new Color("#888"));
    return {
      p: [0, 0, 0] as V3,
      v: [0, 0, 0] as V3,
      size: 0,
      turn: 0,
      life: 0,
    };
  });
  scene.add(chips);
  let nextChip = 0;
  const INKS = ["#a9b6b8", "#a9b6b8", "#8e1216", "#17191b"].map(
    (h) => new Color(h),
  );
  const scatter = (at: V3, v: V3, n: number, glassy: boolean) => {
    for (let i = 0; i < n; i++) {
      const c = chip[nextChip];
      c.p = [0, 1, 2].map((q) => at[q] + (Math.random() - 0.5) * 0.9) as V3;
      c.v = [0, 1, 2].map(
        (q) =>
          v[q] * (0.3 + Math.random() * 0.5) +
          (Math.random() - 0.5) * 6 +
          (q === 2 ? 2 : 0),
      ) as V3;
      c.size = 0.03 + Math.random() ** 2 * (glassy ? 0.05 : 0.13);
      c.life = 5 + Math.random() * 3;
      chips.setColorAt(
        nextChip,
        INKS[glassy ? 0 : Math.floor(Math.random() * 4)],
      );
      nextChip = (nextChip + 1) % CHIPS;
    }
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
  };
  /** Flies, bounces and settles. */
  const tumble = (p: V3, v: V3, dt: number, foot: number): boolean => {
    v[2] -= 9.81 * dt;
    for (let q = 0; q < 3; q++) p[q] += v[q] * dt;
    const floor = ground.height(p[0], p[1]) + foot;
    if (p[2] > floor) return true;
    p[2] = floor;
    const n = ground.normal(p[0], p[1]);
    const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    for (let q = 0; q < 3; q++) v[q] = (v[q] - 1.3 * vn * n[q]) * 0.8;
    return Math.hypot(...v) > 0.5;
  };

  /* Dust and smoke. */
  const PUFFS = 90;
  const puffs = {
    p: new Float32Array(PUFFS * 3),
    a: new Float32Array(PUFFS * 4),
    v: new Float32Array(PUFFS * 3),
    life: new Float32Array(PUFFS),
    next: 0,
  };
  const puffGeo = new BufferGeometry();
  puffGeo.setAttribute("position", new BufferAttribute(puffs.p, 3));
  puffGeo.setAttribute("aPuff", new BufferAttribute(puffs.a, 4));
  const puffMat = new ShaderMaterial({
    uniforms: {
      ...U,
      uMap: { value: glowTex },
      uScale: { value: 500 },
      uLight: { value: 1 },
    },
    vertexShader:
      "attribute vec4 aPuff; varying vec4 vPuff; varying vec3 vWP; uniform float uScale; void main(){ vPuff=aPuff; vWP=position; vec4 q=viewMatrix*vec4(position,1.0); gl_PointSize=min(220.0,aPuff.x*uScale/max(0.5,-q.z)); gl_Position=projectionMatrix*q; }",
    fragmentShader: `${FOG} varying vec4 vPuff; uniform sampler2D uMap; uniform float uLight; void main(){ float a=texture2D(uMap,gl_PointCoord).a*vPuff.y; if(a<0.01) discard; gl_FragColor=vec4(mix(vec3(0.62,0.59,0.53),vec3(0.80,0.81,0.82),vPuff.z)*uLight,a); ${FOG_END} }`,
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
  });
  const cloud = new Points(puffGeo, puffMat);
  cloud.frustumCulled = false;
  cloud.renderOrder = 4;
  scene.add(cloud);

  /* --------------------------------------------------------------- theme */

  let night = 0;
  const theme = (dark: boolean) => {
    night = dark ? 1 : 0;
    const rgb = (h: string, v: Vector3) => {
      const n = parseInt(h.slice(1), 16);
      v.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    };
    rgb(dark ? "#1d2737" : "#dfe5ea", U.uFogHi.value);
    rgb(dark ? "#0e1521" : "#b9c5cc", U.uFogLo.value);
    U.uSky.value.set(
      ...((dark ? [0.02, 0.03, 0.05] : [0.62, 0.68, 0.72]) as V3),
    );
    hemi.intensity = dark ? 0.42 : 2.1;
    hemi.color.set(dark ? "#8fa8d8" : "#dfe8f0");
    sun.intensity = dark ? 0.12 : 1.5;
    sun.color.set(dark ? "#9db4e6" : "#fff4e2");
    beam.intensity = dark ? 36 : 0;
    // By day nothing should pay for lamps that are off.
    beam.visible = theirs.visible = dark;
    skyMat.uniforms.uNight.value = night;
    for (const m of shinies) m.envMap = skyAt(night);
    for (const f of lightsOf) f(dark ? 0.1 : 1);
    puffMat.uniforms.uLight.value = dark ? 0.14 : 1;
    car.lamp.emissiveIntensity = dark ? 5 : 0.35;
    for (const t of fleet) t.lamps.emissiveIntensity = dark ? 9 : 3;
  };
  /* ------------------------------------------------------------ the ground */

  // The car's, the trucks' and the sky's, while the ground is on its way.
  gl.compile(scene, camera);
  const { laid, plan, far, strip, scans, bumps, relief } = await digging;
  scene.remove(early);
  const ground = makeTerrain(laid, far, strip);

  const layers = (p: Pixels & { d: Uint8Array }, srgb: boolean) => {
    const t = new DataArrayTexture(
      p.d as Uint8Array<ArrayBuffer>,
      p.w,
      p.w,
      p.h / p.w,
    );
    t.format = RGBAFormat;
    t.type = UnsignedByteType;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = lite ? 2 : 4;
    if (srgb) t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  U.uTex.value = layers(scans, true);
  U.uNor.value = layers(bumps, false);
  const rel = new Texture(relief);
  rel.flipY = false;
  rel.minFilter = LinearMipmapLinearFilter;
  rel.anisotropy = 4;
  rel.needsUpdate = true;
  U.uRelief.value = rel;
  const single = (d: Uint8Array, w: number, h: number) => {
    const t = new DataTexture(
      d as Uint8Array<ArrayBuffer>,
      w,
      h,
      RedFormat,
      UnsignedByteType,
    );
    t.unpackAlignment = 1;
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  const cloudy = single(laid.noise, NOISE, NOISE);
  cloudy.wrapS = cloudy.wrapT = RepeatWrapping;
  U.uNoise.value = cloudy;
  const landTex = new DataTexture(
    laid.land as Uint8Array<ArrayBuffer>,
    cols,
    rows,
    RGBAFormat,
    UnsignedByteType,
  );
  landTex.minFilter = landTex.magFilter = LinearFilter;
  landTex.needsUpdate = true;
  U.uLand.value = landTex;
  U.uCover.value = single(plan.d, plan.w, plan.h);

  const add = (
    geometry: BufferGeometry,
    material: Material,
    order: number,
  ): void => {
    const m = new Mesh(geometry, material);
    m.receiveShadow = true;
    m.renderOrder = order;
    pieces.push(m);
    still.add(m);
  };
  {
    const { p, n, patches } = laid.walls;
    const parts = {
      position: new BufferAttribute(p, 3),
      normal: new BufferAttribute(n, 3),
    };
    for (const q of patches) add(patch(q, parts), landMat, -1);
  }
  /* The road and its sides: 17 points across every 2 m. */
  {
    const { p, n, r, patches } = laid.strip;
    const parts = {
      position: new BufferAttribute(p, 3),
      normal: new BufferAttribute(n, 3),
      aRoad: new BufferAttribute(r, 4),
    };
    for (const q of patches) add(patch(q, parts), stripMat, -2);
  }
  /* The mountains further off. */
  const hills = new BufferGeometry();
  hills.setAttribute("position", new BufferAttribute(laid.hills.p, 3));
  hills.setAttribute("normal", new BufferAttribute(laid.hills.n, 3));
  hills.setIndex(new BufferAttribute(laid.hills.index, 1));
  const range = new Mesh(hills, landMat);
  still.add(range);
  /* Rivers and falls. */
  {
    const w = new BufferGeometry();
    w.setAttribute("position", new BufferAttribute(laid.rivers.p, 3));
    w.setAttribute("aRun", new BufferAttribute(laid.rivers.run, 3));
    w.setIndex(new BufferAttribute(laid.rivers.index, 1));
    const water = new ShaderMaterial({
      uniforms: { ...U, uLight: { value: 1 } },
      vertexShader:
        "attribute vec3 aRun; varying vec3 vRun; varying vec3 vWP; void main(){ vRun=aRun; vWP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }",
      fragmentShader: `${FOG} varying vec3 vRun; uniform float uLight;
void main(){ float s=vRun.z; float v=uTime*(1.6+7.0*s); float a=soft(vec2(vRun.x*2.6,(vRun.y-v)*0.55)); float b=soft(vec2(vRun.x*6.0+3.0,(vRun.y-v*1.25)*1.5)); float c=soft(vec2(vRun.x*14.0,(vRun.y-v*1.5)*3.2));
 float foam=smoothstep(0.62-0.55*s,0.86-0.4*s,a*0.5+b*0.3+c*0.2+0.18*s); vec3 col=mix(vec3(0.16,0.29,0.31),vec3(0.30,0.46,0.47),a); col=mix(col,vec3(0.90,0.94,0.96)*(0.82+0.18*c),foam)*uLight;
 float edge=1.0-smoothstep(0.62,1.0,abs(vRun.x)+(b-0.5)*0.5); if(edge<0.04) discard; gl_FragColor=vec4(col,edge); ${FOG_END} }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    still.add(new Mesh(w, water));
    lightsOf.push((v) => (water.uniforms.uLight.value = v));
  }
  await breathe();

  /* What the car can hit: birches, which give, and stones, which don't. */
  const solid = new Map<string, Thing[]>();
  for (let i = 0; i < laid.solid.length; i += 6) {
    const [x, y, z, r, tall, gives] = laid.solid.subarray(i, i + 6);
    const k = `${Math.floor(x / 6)},${Math.floor(y / 6)}`;
    const t: Thing = { x, y, z, r, tall, gives: gives === 1 };
    const at = solid.get(k);
    if (at) at.push(t);
    else solid.set(k, [t]);
  }
  await breathe();

  /* One square's worth of one thing, at the size it's drawn from here. Things
     nearest the camera get every triangle, and those across the valley a few. */
  const crowds: {
    mesh: InstancedMesh;
    at: Vector3;
    r: number;
    from: number;
    to: number;
    /** The block it's part of, drawn in its place once all of it is far enough. */
    block?: InstancedMesh;
  }[] = [];
  for (const c of laid.crowds) {
    const own = typeof c.what === "number" ? plants.shapes[c.what] : null;
    const geometry = own?.geometry ?? plants.far[c.what as "birch" | "wood"];
    const m = new InstancedMesh(
      geometry,
      own?.material ?? plants.shapes[0].material,
      0,
    );
    m.instanceMatrix = new InstancedBufferAttribute(c.poses, 16);
    m.instanceColor = new InstancedBufferAttribute(c.shades, 3);
    m.count = c.poses.length / 16;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    m.boundingSphere = ballOf(geometry.boundingSphere!, c.poses);
    m.receiveShadow = c.what === 4;
    m.renderOrder = -3;
    still.add(m);
    const { center, radius } = m.boundingSphere;
    crowds.push({
      mesh: m,
      at: center,
      r: radius,
      from: c.from,
      to: c.to,
      block: c.block === undefined ? undefined : crowds[c.block].mesh,
    });
  }
  await breathe();

  const stones = laid.guards.map((s) => ({ ...s, v: null as V3 | null }));
  const loose = new Set<number>();
  const { poses, tones } = laid.lying;
  const matrix = new Matrix4();
  const [turnM, tint] = [new Matrix4(), new Color()];
  /** How far each shape of stone goes, metres. */
  const REACH = lite ? [16, 60, 220, 1e9] : [34, 110, 420, 1e9];
  const heaps = plants.far.stones.map((geometry, n) => {
    const m = new InstancedMesh(
      geometry,
      plants.shapes[5].material,
      tones.length,
    );
    for (let i = 0; i < tones.length; i++)
      m.setColorAt(i, tint.setRGB(1, 1, 1));
    m.frustumCulled = false;
    // The light is grey and soft, so only what stands by the road needs a shadow.
    m.castShadow = !n;
    m.receiveShadow = n < 2;
    m.renderOrder = -3;
    still.add(m);
    return m;
  });
  const lined = new Vector3(1e9, 0, 0);
  let linedTo = 0;
  /** Puts out the stones near enough to see, the nearest in full. */
  const lineUp = (eye: Vector3, fog: number) => {
    const limit = Math.min(2600, fog);
    if (
      !loose.size &&
      eye.distanceToSquared(lined) < 16 &&
      Math.abs(limit - linedTo) < 30
    )
      return;
    lined.copy(eye);
    linedTo = limit;
    const most = limit * limit;
    const n = heaps.map(() => 0);
    for (let i = 0; i < tones.length; i++) {
      const o = i * 16;
      const d =
        (poses[o + 12] - eye.x) ** 2 +
        (poses[o + 13] - eye.y) ** 2 +
        (poses[o + 14] - eye.z) ** 2;
      if (d > most) continue;
      let k = 0;
      while (d > REACH[k] ** 2) k++;
      const at = n[k]++;
      const to = heaps[k].instanceMatrix.array as Float32Array;
      for (let q = 0; q < 16; q++) to[at * 16 + q] = poses[o + q];
      const shade = heaps[k].instanceColor!.array as Float32Array;
      const tone = tones[i];
      shade[at * 3] = shade[at * 3 + 1] = tone;
      shade[at * 3 + 2] = tone * 1.03;
    }
    heaps.forEach((m, k) => {
      m.count = n[k];
      m.visible = n[k] > 0;
      for (const [a, each] of [
        [m.instanceMatrix, 16],
        [m.instanceColor!, 3],
      ] as const) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n[k] * each);
        a.needsUpdate = true;
      }
    });
  };
  // Norway's passing-place signs.
  {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    x.fillStyle = "#f2f4f5";
    x.fillRect(0, 0, 128, 128);
    x.fillStyle = "#17479e";
    x.fillRect(7, 7, 114, 114);
    x.fillStyle = "#f2f4f5";
    x.font = "700 92px Arial, sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText("M", 64, 70);
    const t = new Texture(c);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    const face = inFog(new MeshLambertMaterial({ map: t }));
    const back = inFog(new MeshLambertMaterial({ color: "#8f9498" }));
    for (const p of SPOTS) {
      const w = road.right[Math.round(p.from / STEP)];
      const [px, py] = roadPoint(p.from - 3, Math.max(3.2, w + 0.1));
      const s = new Group();
      const h = headingAt(p.from);
      const front = new Mesh(new PlaneGeometry(0.62, 0.62), face);
      front.rotation.set(Math.PI / 2, 0, 0);
      front.position.set(0, -0.012, 2.0);
      const rear = new Mesh(new PlaneGeometry(0.62, 0.62), back);
      rear.rotation.set(-Math.PI / 2, 0, 0);
      rear.position.set(0, 0.012, 2.0);
      const post = new Mesh(new PlaneGeometry(0.06, 2.3), back);
      post.rotation.set(Math.PI / 2, 0, 0);
      post.position.set(0, 0, 1.12);
      s.add(front, rear, post);
      s.position.set(px, py, ground.height(px, py));
      s.rotation.z = h - Math.PI / 2;
      still.add(s);
    }
  }

  theme(dark);

  /* ------------------------------------------------------------- drawing */

  let [vw, vh] = [1, 1];
  const [bx, by, bz, basis] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Matrix4(),
  ];
  const stand = (o: Group, p: V3, r: V3, f: V3, u: V3) => {
    basis.makeBasis(bx.set(...r), by.set(...f), bz.set(...u));
    o.setRotationFromMatrix(basis);
    o.position.set(...p);
  };
  const lay = (
    m: Mesh,
    x: number,
    y: number,
    f: V3,
    dark: number,
    high: number,
  ) => {
    const n = ground.normal(x, y);
    const l = Math.hypot(f[0], f[1]) || 1;
    by.set(f[0] / l, f[1] / l, 0);
    bz.set(...n);
    by.addScaledVector(bz, -by.dot(bz)).normalize();
    bx.crossVectors(by, bz);
    m.setRotationFromMatrix(basis.makeBasis(bx, by, bz));
    m.position.set(
      x + n[0] * 0.04,
      y + n[1] * 0.04,
      ground.height(x, y) + 0.04,
    );
    (m.material as ShaderMaterial).uniforms.uDark.value =
      dark * Math.max(0, 1 - high / 1.6);
  };
  const none: Thing[] = [];
  const world: World = {
    ground,
    near(x, y) {
      let got = none;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const l = solid.get(
            `${Math.floor(x / 6) + a},${Math.floor(y / 6) + b}`,
          );
          if (l) got = got.concat(l);
        }
      return got;
    },
    without(what) {
      if (what === "shadow") sun.castShadow = false;
      if (what === "plants")
        for (const q of crowds.splice(0)) still.remove(q.mesh);
      if (what === "land")
        scene.traverse(
          (o) => (o as Mesh).material === landMat && (o.visible = false),
        );
      if (what === "strip")
        scene.traverse(
          (o) => (o as Mesh).material === stripMat && (o.visible = false),
        );
      if (what === "car") car.group.visible = false;
    },
    fov: 55,
    theme,
    resize(w, h, ratio) {
      [vw, vh] = [w, h];
      gl.setPixelRatio(ratio);
      gl.setSize(w, h, false);
      world.fov =
        w / h > 1
          ? 52
          : Math.min(
              80,
              (2 * Math.atan(Math.tan((46 * Math.PI) / 360) * (h / w)) * 180) /
                Math.PI,
            );
      puffMat.uniforms.uScale.value =
        (h * ratio) / (2 * Math.tan((world.fov * Math.PI) / 360));
    },
    puff(p, size, colour) {
      const i = puffs.next;
      puffs.next = (i + 1) % PUFFS;
      puffs.p.set(p, i * 3);
      puffs.v.set(
        [
          (Math.random() - 0.5) * 1.2,
          (Math.random() - 0.5) * 1.2,
          0.5 + Math.random() * 0.8,
        ],
        i * 3,
      );
      puffs.a.set([size, 0.5, colour === "smoke" ? 1 : 0, 0], i * 4);
      puffs.life[i] = 1;
    },
    mend() {
      for (const f of fallen) scene.remove(f.part.mesh);
      fallen.length = 0;
      car.mend();
    },
    strike(p, v) {
      let any = false;
      for (let i = 0; i < stones.length; i++) {
        const s = stones[i];
        if (s.v || Math.abs(s.x - p[0]) > 2.2 || Math.abs(s.y - p[1]) > 2.2)
          continue;
        if (
          Math.hypot(s.x - p[0], s.y - p[1]) > 0.95 + s.size * 0.4 ||
          Math.abs(s.z - p[2]) > 1
        )
          continue;
        const go = Math.hypot(...v);
        s.v = [
          v[0] * 0.9 + (Math.random() - 0.5) * 2,
          v[1] * 0.9 + (Math.random() - 0.5) * 2,
          1 + go * 0.22,
        ];
        loose.add(i);
        any = true;
      }
      return any;
    },
    draw(l) {
      U.uTime.value = l.time;
      U.uSee.value = l.see;
      U.uClear.value = l.clear;
      /* the car */
      const c = l.car;
      stand(car.group, c.p, c.r, c.f, c.u);
      if (c.dents.length) {
        const hits = c.dents.splice(0);
        const { off, glass } = car.dent(hits);
        const at = hits[hits.length - 1].at;
        const where = c.p.map(
          (v, q) => v + c.r[q] * at[0] + c.f[q] * at[1] + c.u[q] * at[2],
        ) as V3;
        const hard = Math.hypot(...hits[hits.length - 1].by);
        scatter(where, c.v, Math.round(hard * 60), false);
        if (glass > 0.35) scatter(where, c.v, 14, true);
        for (const part of off) {
          car.group.updateMatrixWorld();
          scene.attach(part.mesh);
          const out = part.at.map((v) => v * 1.6);
          fallen.push({
            part,
            still: false,
            v: c.v.map(
              (v, q) =>
                v * 0.7 +
                c.r[q] * out[0] +
                c.f[q] * out[1] +
                (q === 2 ? 2.5 : 0),
            ) as V3,
            w: [
              Math.random() * 9 - 4,
              Math.random() * 9 - 4,
              Math.random() * 9 - 4,
            ],
          });
        }
        world.broke?.(glass, off.length);
      }
      c.wheels.forEach((w, i) => {
        const m = car.wheels[i];
        m.pivot.position.z = 0.12 - w.out;
        m.pivot.rotation.z = (i < 2 ? -c.steer : 0) - c.bent[i] * 0.6;
        m.pivot.rotation.y = c.bent[i] * 1.3;
        m.turning.rotation.x = -w.turned % (Math.PI * 2);
      });
      for (const t of car.tails)
        t.emissiveIntensity = l.braking ? 1.9 : night ? 0.75 : 0.16;
      U.uCar.value.set(...c.p);
      const high = Math.max(0, c.p[2] - 0.5 - ground.height(c.p[0], c.p[1]));
      lay(shade, c.p[0], c.p[1], c.f, 0.66 * Math.max(0, c.u[2]), high);
      /* the trucks */
      fleet.forEach(
        (t, i) => (t.group.visible = fleetShade[i].visible = false),
      );
      halo.forEach((h) => (h.visible = false));
      let lamps = 0;
      theirs.intensity = 0;
      for (const t of l.trucks) {
        const m = fleet[t.kind % 3];
        if (m.group.visible) continue;
        m.group.visible = true;
        const [fx, fy, fz] = t.f;
        const flat = Math.hypot(fx, fy);
        const r: V3 = [fy / flat, -fx / flat, 0];
        const u: V3 = [r[1] * fz, -r[0] * fz, flat];
        stand(m.group, t.p, r, t.f, u);
        for (const w of m.wheels) w.rotation.x = -t.rolled % (Math.PI * 2);
        // At night the nearest one lights the road, and you.
        if (night && !theirs.intensity) {
          theirs.intensity = 120;
          theirs.position.set(
            t.p[0] + fx * 4.4,
            t.p[1] + fy * 4.4,
            t.p[2] + fz * 4.4 + 1,
          );
          theirs.target.position.set(
            t.p[0] + fx * 20,
            t.p[1] + fy * 20,
            t.p[2] + fz * 20 - 0.6,
          );
        }
        const s = fleetShade[t.kind % 3];
        s.visible = true;
        lay(s, t.p[0], t.p[1], t.f, 0.7, 0);
        for (const q of [-0.87, 0.87]) {
          const h = halo[lamps++];
          if (!h) break;
          h.position.set(
            t.p[0] + r[0] * q + fx * 4.35 + u[0] * 0.86,
            t.p[1] + r[1] * q + fy * 4.35 + u[1] * 0.86,
            t.p[2] + fz * 4.35 + u[2] * 0.86,
          );
          const [dx, dy, dz] = [
            l.eye[0] - h.position.x,
            l.eye[1] - h.position.y,
            l.eye[2] - h.position.z,
          ];
          const d = Math.hypot(dx, dy, dz);
          const facing = (dx * fx + dy * fy + dz * fz) / d;
          h.visible = facing > 0;
          h.quaternion.copy(camera.quaternion);
          h.scale.setScalar(0.9 + Math.min(7, d * 0.05));
          (h.material as MeshBasicMaterial).opacity =
            Math.min(1, facing * 1.6) *
            (night ? 0.95 : 0.8) *
            (1 - l.clear) *
            Math.exp(-Math.pow(d / (l.see * 1.9), 2));
        }
      }
      /* the car you're racing */
      const r = l.rival;
      ghost.visible = ghostShade.visible = Boolean(r && r.seen > 0.02);
      if (r && ghost.visible) {
        const [fx, fy, fz] = r.f;
        const flat = Math.hypot(fx, fy);
        const side: V3 = [fy / flat, -fx / flat, 0];
        stand(ghost, r.p, side, r.f, [side[1] * fz, -side[0] * fz, flat]);
        ghostMat.uniforms.uSeen.value = r.seen;
        lay(ghostShade, r.p[0], r.p[1], r.f, 0.3 * r.seen, 0);
      }
      /* bits of the car */
      for (const f of fallen) {
        if (f.still) continue;
        const m = f.part.mesh;
        const p: V3 = [m.position.x, m.position.y, m.position.z];
        f.still = !tumble(p, f.v, l.dt, 0.04);
        m.position.set(...p);
        m.rotateX(f.w[0] * l.dt);
        m.rotateY(f.w[1] * l.dt);
        m.rotateZ(f.w[2] * l.dt);
      }
      let flying = false;
      chip.forEach((k, i) => {
        if (k.life <= 0) return;
        flying = true;
        k.life -= l.dt;
        if (tumble(k.p, k.v, l.dt, 0.015)) k.turn += l.dt * 11;
        const size = k.size * Math.max(0, Math.min(1, k.life));
        matrix
          .makeScale(size, size, size)
          .premultiply(
            turnM.makeRotationFromEuler(new Euler(k.turn, k.turn * 0.7, i)),
          )
          .setPosition(...k.p);
        chips.setMatrixAt(i, matrix);
      });
      if (flying) chips.instanceMatrix.needsUpdate = true;
      /* loose stones */
      for (const i of loose) {
        const s = stones[i];
        if (!s.v) continue;
        s.v[2] -= 9.81 * l.dt;
        s.x += s.v[0] * l.dt;
        s.y += s.v[1] * l.dt;
        s.z += s.v[2] * l.dt;
        s.turn += l.dt * 6;
        const floor = ground.height(s.x, s.y) + s.size * 0.25;
        if (s.z < floor) {
          s.z = floor;
          const n = ground.normal(s.x, s.y);
          const vn = s.v[0] * n[0] + s.v[1] * n[1] + s.v[2] * n[2];
          for (let q = 0; q < 3; q++)
            s.v[q] = (s.v[q] - 1.35 * vn * n[q]) * 0.86;
          if (Math.hypot(...s.v) < 0.5) loose.delete(i);
        }
        matrix
          .makeScale(s.size, s.size, s.size)
          .premultiply(
            turnM.makeRotationFromEuler(new Euler(s.turn, s.turn * 0.7, 0)),
          )
          .setPosition(s.x, s.y, s.z);
        matrix.toArray(poses, i * 16);
        lined.x = 1e9;
      }
      /* dust */
      let any = false;
      for (let i = 0; i < PUFFS; i++) {
        if (puffs.life[i] <= 0) continue;
        any = true;
        puffs.life[i] -= l.dt * 0.9;
        for (let q = 0; q < 3; q++)
          puffs.p[i * 3 + q] += puffs.v[i * 3 + q] * l.dt;
        puffs.a[i * 4] += l.dt * 2.2;
        puffs.a[i * 4 + 1] = Math.max(0, puffs.life[i]) ** 1.5 * 0.42;
      }
      cloud.visible = any;
      if (any)
        puffGeo.getAttribute("position").needsUpdate = puffGeo.getAttribute(
          "aPuff",
        ).needsUpdate = true;
      /* light round the car */
      sun.target.position.set(c.p[0] + c.f[0] * 8, c.p[1] + c.f[1] * 8, c.p[2]);
      sun.position.copy(sun.target.position).add(bx.set(-42, -34, 84));
      beam.position.set(
        c.p[0] + c.f[0] * 1.9 + c.u[0] * 0.25,
        c.p[1] + c.f[1] * 1.9 + c.u[1] * 0.25,
        c.p[2] + c.f[2] * 1.9 + c.u[2] * 0.25,
      );
      beam.target.position.set(
        c.p[0] + c.f[0] * 24 - c.u[0] * 1.6,
        c.p[1] + c.f[1] * 24 - c.u[1] * 1.6,
        c.p[2] + c.f[2] * 24 - c.u[2] * 1.6,
      );
      /* the camera */
      const lens = l.lens ?? {
        tan: Math.tan((world.fov * Math.PI) / 360),
        x: 0,
        y: 0,
        roll: 0,
      };
      camera.up.set(0, 0, 1);
      camera.position.set(...l.eye);
      camera.lookAt(...l.to);
      if (lens.roll) camera.rotateZ(lens.roll);
      camera.updateMatrixWorld();
      const [n0, f0] = [0.3, 14000];
      const t = 1 / lens.tan;
      camera.projectionMatrix.set(
        t / (vw / vh),
        0,
        -lens.x,
        0,
        0,
        t,
        -lens.y,
        0,
        0,
        0,
        (f0 + n0) / (n0 - f0),
        (2 * f0 * n0) / (n0 - f0),
        0,
        0,
        -1,
        0,
      );
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const limit = l.clear > 0.02 ? Infinity : l.see * 2.5 + 40;
      for (const q of crowds) {
        const d = q.at.distanceTo(camera.position) - q.r;
        q.mesh.visible =
          d >= q.from && d < Math.min(q.to, limit) && !q.block?.visible;
      }
      lineUp(camera.position, limit);
      // The ground past here is all fog, and so is the sky.
      const lost = l.clear > 0.02 ? Infinity : l.see * 4.3;
      for (const m of pieces) {
        const { center, radius } = m.geometry.boundingSphere!;
        m.visible = center.distanceTo(camera.position) - radius < lost;
      }
      const [ex, ey] = [camera.position.x, camera.position.y];
      range.visible = Math.min(ex, ey, BW - ex, BH - ey) < lost;
      gl.render(scene, camera);
    },
  };
  // Everything is compiled and sent to the graphics chip before anyone sees it,
  // so nothing is met for the first time on the way up.
  camera.position.set(...ground_at(road.x[440], road.y[440]));
  lineUp(camera.position, Infinity);
  still.updateMatrixWorld(true);
  still.updateMatrixWorld = () => {};
  await Promise.race([
    gl.compileAsync(scene, camera),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
  gl.setSize(4, 4, false);
  const all = still.children.filter((m) => (m as Mesh).isMesh);
  for (const m of all) m.visible = false;
  for (let i = 0; i < all.length; i += 80) {
    const some = all.slice(i, i + 80).map((m) => ({ m, was: m.frustumCulled }));
    for (const { m } of some) [m.visible, m.frustumCulled] = [true, false];
    gl.render(scene, camera);
    for (const { m, was } of some) [m.visible, m.frustumCulled] = [false, was];
    await breathe();
  }
  for (const m of all) m.visible = true;
  // The trucks and their lamps too, or the first one to come down would hitch.
  const later = [
    ...fleet.map((t) => t.group),
    ...fleetShade,
    ...halo,
    ghost,
    ghostShade,
  ];
  for (const o of later) o.visible = true;
  camera.position.set(...ground_at(road.x[440] + 14, road.y[440]));
  camera.lookAt(road.x[440], road.y[440], road.z[440]);
  for (const o of later)
    o.traverse((q) => {
      q.userData.culled = q.frustumCulled;
      q.frustumCulled = false;
    });
  gl.render(scene, camera);
  for (const o of later)
    o.traverse((q) => (q.frustumCulled = Boolean(q.userData.culled)));
  for (const o of later) o.visible = false;
  return world;
  function ground_at(x: number, y: number): V3 {
    return [x, y, ground.height(x, y) + 3];
  }
}
