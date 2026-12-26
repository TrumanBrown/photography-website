/**
 * The night drive in 3D: a wet forest road in the headlights, drawn with plain
 * WebGL2. The road is bent in the vertex shaders from a small table, plants and
 * trees are copies of a few shapes (shapes.ts) placed by `plant` (road.ts), and
 * the animals are cutouts of photographs (animals.json) lit by the same lamps.
 *
 * A frame is two pictures: everything upside down at half size, which is what
 * the wet road shows, then the view itself. herping.ts runs the game on top and
 * falls back to the stippled drive when this can't start.
 */
import sheet from "./animals.json";
import { rng, threshold } from "../herping-drive";
import {
  beamRadii,
  EYE_D,
  EYE_H,
  FAR,
  HOOD,
  type Aim,
  type Kind,
  KINDS,
  plant,
  POINTS,
  TILE,
  type View,
} from "./road";
import {
  bough,
  fence,
  fern,
  limb,
  limbMoss,
  marker,
  salal,
  type Shape,
  sorrel,
  STRIDE,
  trunk,
} from "./shapes";
import * as S from "./shaders";

/** An animal as the scene draws it. */
export interface Beast {
  id: string;
  s: number;
  d: number;
  /** Its length as drawn, metres. */
  long: number;
  /** Which way it faces, 1 for right. */
  dir: number;
  /** Off the ground, stretched, and tipped, for a hop. */
  up: number;
  stretch: number;
  tilt: number;
  /** Where it is in its walk, and how much it bends and steps. */
  phase: number;
  sway: number;
  step: number;
  waves: number;
  /** 0 to 1, for coming and going. */
  show: number;
}
/** A pair of eyes, or a glint: where on the picture, px, how big, what colour. */
export interface Dot {
  x: number;
  y: number;
  dz: number;
  r: number;
  color: [number, number, number];
  a: number;
}
export interface Shot {
  view: View;
  aim: Aim;
  /** Seconds, or -1 for a still picture without rain. */
  time: number;
  salt: number;
  beasts: Beast[];
  dots: Dot[];
}
export interface NightRoad {
  resize(W: number, H: number, ratio: number): void;
  draw(shot: Shot): void;
  /** Draw once, out of sight, and wait until the graphics chip is through with it. */
  warm(shot: Shot): Promise<void>;
  /** The animals' pictures for a 2D canvas, once they're in. */
  readonly beasts: ImageBitmap | null;
  /** Its shape: height over length, as drawn. */
  tall(id: string): number;
  dispose(): void;
}

const ROOT = "/herping/v1/";
type At = keyof typeof sheet.at;
export const cut = (id: string) => sheet.at[id as At];
/** Snakes were photographed from above: on the road they lie this much flatter. */
const LOW: Record<string, number> = {
  "common-garter-snake": 0.8,
  "northwestern-garter-snake": 0.6,
  "rubber-boa": 0.7,
};

async function fetched(name: string): Promise<Blob> {
  const r = await fetch(ROOT + name);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.blob();
}
async function picture(from: string | Blob): Promise<ImageBitmap> {
  const blob = typeof from === "string" ? await fetched(from) : from;
  return createImageBitmap(blob, {
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}

/** The road's two pictures, and the animals' own, which can come after. */
export interface Pictures {
  world: Promise<[ImageBitmap, ImageBitmap]>;
  /** One copy for WebGL and one for 2D canvases. Turning the first into the
   * second at the press of an animal held that frame for 25 ms. */
  animals: Promise<{ gl: ImageBitmap; flat: ImageBitmap } | null>;
}
/** Start fetching, before anything is drawn: the road first, then its animals. */
export function loadPictures(): Pictures {
  const world = Promise.all([picture("ground.webp"), picture("plants.webp")]);
  world.catch(() => {});
  const animals = world
    .then(() => fetched("animals.webp"))
    .then(async (blob) => ({
      gl: await picture(blob),
      flat: await createImageBitmap(blob),
    }))
    .catch(() => null);
  return { world, animals };
}

const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}
/** A shape and where its copies stand. */
interface Crowd {
  vao: WebGLVertexArrayObject;
  count: number;
  each: WebGLBuffer;
  n: number;
}

const ATTR = [
  "aPos",
  "aNor",
  "aUV",
  "aKind",
  "iAt",
  "iTurn",
  "aAt",
  "iDot",
  "iCol",
];
const MOST_DOTS = 32;
const UNIT = { path: 0, noise: 1, ground: 2, sheet: 3, beasts: 4, mirror: 5 };
/** Which layer of ground.webp each bark is. */
const BARK = 3;
const CEDAR = 4;

export async function makeNightRoad(
  canvas: HTMLCanvasElement,
  lite: boolean,
  pictures: Pictures,
  /** Called when the animals are in. */
  changed: () => void,
): Promise<NightRoad | null> {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;
  /* ---------------------------------------------------------- programs */
  const par = gl.getExtension("KHR_parallel_shader_compile");
  const begin = (v: string, f: string): WebGLProgram => {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    ATTR.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    return p;
  };
  const raw = {
    ground: begin(S.GROUND_V, S.GROUND_F),
    solid: begin(S.SOLID_V, S.SOLID_F),
    plant: begin(S.PLANT_V, S.PLANT_F),
    beast: begin(S.BEAST_V, S.BEAST_F),
    dot: begin(S.DOT_V, S.DOT_F),
    rain: begin(S.RAIN_V, S.RAIN_F),
    sky: begin(S.SKY_V, S.SKY_F),
    hood: begin(S.HOOD_V, S.HOOD_F),
  };
  const until = performance.now() + 12000;
  for (const p of Object.values(raw)) {
    while (
      par &&
      !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR) &&
      performance.now() < until
    )
      await new Promise((r) => setTimeout(r, 12));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (import.meta.env.DEV)
        for (const s of gl.getAttachedShaders(p) ?? [])
          console.error(gl.getProgramInfoLog(p), gl.getShaderInfoLog(s));
      return null;
    }
  }
  const P = Object.fromEntries(
    Object.entries(raw).map(([k, p]) => {
      const u: Program["u"] = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(p, i)!;
        u[name] = gl.getUniformLocation(p, name);
      }
      return [k, { p, u }];
    }),
  ) as Record<keyof typeof raw, Program>;

  /* ---------------------------------------------------------- textures */
  const bind = (unit: number, target: number, t: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
  };
  const how = (target: number, min: number, mag: number, wrap: number) => {
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
  };
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const sharpen = (target: number, n: number) => {
    if (aniso) gl.texParameterf(target, aniso.TEXTURE_MAX_ANISOTROPY_EXT, n);
  };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const pathTex = gl.createTexture();
  bind(UNIT.path, gl.TEXTURE_2D, pathTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, POINTS, 1);
  how(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const grain = new Uint8Array(256 * 256);
  const R = rng(9091);
  for (let i = 0; i < grain.length; i++) grain[i] = R() * 255;
  bind(UNIT.noise, gl.TEXTURE_2D, gl.createTexture());
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, 256, 256);
  gl.texSubImage2D(
    gl.TEXTURE_2D,
    0,
    0,
    0,
    256,
    256,
    gl.RED,
    gl.UNSIGNED_BYTE,
    grain,
  );
  how(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.REPEAT);

  const [scans, plants] = await pictures.world;
  const size = scans.width;
  const layers = scans.height / size;
  bind(UNIT.ground, gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texStorage3D(
    gl.TEXTURE_2D_ARRAY,
    Math.log2(size) + 1,
    gl.SRGB8_ALPHA8,
    size,
    size,
    layers,
  );
  for (let i = 0; i < layers; i++) {
    // One layer at a time, so no single task holds the page up.
    const one = await createImageBitmap(scans, 0, i * size, size, size);
    gl.activeTexture(gl.TEXTURE0 + UNIT.ground);
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      i,
      size,
      size,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      one,
    );
    one.close();
  }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  how(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT);
  sharpen(gl.TEXTURE_2D_ARRAY, lite ? 4 : 8);
  const image = (unit: number, im: ImageBitmap) => {
    bind(unit, gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.SRGB8_ALPHA8,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      im,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    how(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    sharpen(gl.TEXTURE_2D, 2);
  };
  image(UNIT.sheet, plants);
  scans.close();
  plants.close();
  // The road can be looked at before its animals are in.
  let beasts: ImageBitmap | null = null;
  void pictures.animals.then((im) => {
    if (!im || gl.isContextLost()) return;
    image(UNIT.beasts, im.gl);
    im.gl.close();
    beasts = im.flat;
    changed();
  });

  /* ------------------------------------------------------------ shapes */
  const buffer = (data: Float32Array | null) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  };
  const point = (
    name: string,
    n: number,
    stride: number,
    at: number,
    each = 0,
  ) => {
    const i = ATTR.indexOf(name);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, at * 4);
    gl.vertexAttribDivisor(i, each);
  };
  const vaoOf = (fill: () => void) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    fill();
    gl.bindVertexArray(null);
    return vao;
  };
  /** Copies of a shape. `places` shares another crowd's. */
  const crowd = (shape: Shape, places?: WebGLBuffer): Crowd => {
    let each = places;
    const vao = vaoOf(() => {
      buffer(shape.data);
      point("aPos", 3, STRIDE, 0);
      point("aNor", 3, STRIDE, 3);
      point("aUV", 2, STRIDE, 6);
      point("aKind", 1, STRIDE, 8);
      if (each) gl.bindBuffer(gl.ARRAY_BUFFER, each);
      else each = buffer(null);
      point("iAt", 4, 8, 0, 1);
      point("iTurn", 4, 8, 4, 1);
    });
    return { vao, count: shape.count, each: each!, n: 0 };
  };
  const shapes: Record<Kind, () => Shape> = {
    fernA: () => fern(11),
    fernB: () => fern(23),
    fernC: () => fern(37),
    salal: () => salal(5),
    sorrel: () => sorrel(7),
    fir: () => trunk(BARK),
    cedar: () => trunk(CEDAR),
    maple: () => trunk(BARK),
    limbA: () => limb(1, BARK),
    limbB: () => limb(2, BARK),
    limbC: () => limb(3, BARK),
    bough: () => bough(13),
    post: () => fence(7),
    marker,
  };
  const crowds = {} as Record<Kind, Crowd>;
  for (const kind of KINDS) {
    crowds[kind] = crowd(shapes[kind]());
    // One at a time, or a slow phone stops answering while they're all made.
    await breathe();
  }
  // The moss hangs wherever its limb is.
  const moss = ([crowds.limbA, crowds.limbB, crowds.limbC] as const).map(
    (limbs, i) => ({ limbs, of: crowd(limbMoss(i + 1), limbs.each) }),
  );

  // The ground: rows closer together near the car, columns at the road's edge.
  const ROWS = lite ? 64 : 84;
  const across = [-1.6, 0, 1.6];
  for (const d of [3.2, 3.45, 3.8, 4.2, 4.6, 5.2, 6, 7, 8.4, 10.5, 14, 20])
    across.push(d, -d);
  across.sort((a, b) => a - b);
  const cells: number[] = [];
  const faces: number[] = [];
  const wide = across.length;
  for (let i = 0; i <= ROWS; i++)
    for (let k = 0; k < wide; k++) {
      cells.push(-4 + (FAR + 5) * (i / ROWS) ** 1.55, across[k]);
      if (i === ROWS || k === wide - 1) continue;
      const a = i * wide + k;
      faces.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
    }
  const groundVao = vaoOf(() => {
    buffer(Float32Array.from(cells));
    point("aAt", 2, 2, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      Uint16Array.from(faces),
      gl.STATIC_DRAW,
    );
  });

  // An animal is a strip of its photo, fine enough along its length to bend.
  const strip: number[] = [];
  const [NU, NV] = [22, 4];
  for (let i = 0; i < NU; i++)
    for (let k = 0; k < NV; k++) {
      const [a, b, c, d] = [i / NU, (i + 1) / NU, k / NV, (k + 1) / NV];
      strip.push(a, c, b, c, b, d, a, c, b, d, a, d);
    }
  const stripVao = vaoOf(() => {
    buffer(Float32Array.from(strip));
    point("aAt", 2, 2, 0);
  });

  const square = buffer(
    Float32Array.from([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]),
  );
  const onSquare = (more?: () => void) =>
    vaoOf(() => {
      gl.bindBuffer(gl.ARRAY_BUFFER, square);
      point("aAt", 2, 2, 0);
      more?.();
    });
  const squareVao = onSquare();
  let dotBuf: WebGLBuffer | null = null;
  const dotVao = onSquare(() => {
    dotBuf = buffer(null);
    point("iDot", 4, 8, 0, 1);
    point("iCol", 4, 8, 4, 1);
  });
  const DROPS = lite ? 900 : 1900;
  const rainVao = onSquare(() => {
    buffer(
      Float32Array.from({ length: DROPS * 4 }, (_, i) => threshold(i + 5)),
    );
    point("iAt", 4, 4, 0, 1);
  });

  /* ------------------------------------------------------ what's where */
  /** Each stretch's places by kind, as the shaders want them. */
  const tiles = new Map<number, Record<Kind, Float32Array>>();
  const places = (index: number, salt: number) => {
    const all = plant(index, salt);
    const out = {} as Record<Kind, Float32Array>;
    for (const kind of KINDS)
      out[kind] = Float32Array.from(
        all[kind].flatMap((p) => [p.s, p.d, p.h, p.yaw, p.size, p.seed, 0, 0]),
      );
    return out;
  };
  let planted = "";
  /** Kinds whose copies still have to be sent to the graphics chip. */
  let waiting: Kind[] = [];
  const layOut = (v: View, salt: number) => {
    const from = Math.floor((v.car - 6) / TILE);
    const to = Math.floor((v.car + FAR) / TILE);
    const key = `${salt}:${from}:${to}`;
    // Another road, or somewhere else on this one.
    const fresh = !planted.startsWith(`${salt}:`) || !tiles.has(from);
    if (key !== planted) {
      if (fresh) tiles.clear();
      planted = key;
      for (const k of tiles.keys()) if (k < from || k > to) tiles.delete(k);
      for (let t = from; t <= to; t++)
        if (!tiles.has(t)) tiles.set(t, places(t, salt));
      waiting = [...KINDS];
      // A new stretch comes in where it's too dark to see, so the rest of it
      // can wait a few frames. All at once made that frame late.
      if (!fresh) return;
    }
    // Nearest first, so what's behind something is mostly never painted.
    const near = [...tiles.keys()].sort((a, b) => a - b);
    for (const kind of waiting.splice(0, fresh ? KINDS.length : 2)) {
      const parts = near.map((t) => tiles.get(t)![kind]);
      const data = new Float32Array(parts.reduce((n, q) => n + q.length, 0));
      let at = 0;
      for (const q of parts) {
        data.set(q, at);
        at += q.length;
      }
      const c = crowds[kind];
      c.n = data.length / 8;
      gl.bindBuffer(gl.ARRAY_BUFFER, c.each);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    }
  };

  /* ------------------------------------------------------- the mirror */
  let W = 0;
  let H = 0;
  let mw = 0;
  let mh = 0;
  const frame = gl.createFramebuffer();
  const deep = gl.createRenderbuffer();
  const mirror = gl.createTexture();
  const resize = (cssW: number, cssH: number, ratio: number) => {
    const w = Math.max(8, Math.round(cssW * ratio));
    const h = Math.max(8, Math.round(cssH * ratio));
    if (w === W && h === H) return;
    W = w;
    H = h;
    canvas.width = W;
    canvas.height = H;
    const k = Math.min(0.5, 620 / W);
    mw = Math.max(8, Math.round(W * k));
    mh = Math.max(8, Math.round(H * k));
    bind(UNIT.mirror, gl.TEXTURE_2D, mirror);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      mw,
      mh,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    how(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, deep);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mw, mh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      mirror,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      deep,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /* ---------------------------------------------------------- a frame */
  const tall = (id: string) => {
    const c = cut(id);
    return c ? (c.h / c.w) * (LOW[id] ?? 1) : 0.3;
  };
  const dotData = new Float32Array(MOST_DOTS * 8);

  let warming = false;
  const draw = (shot: Shot): void => {
    if (gl.isContextLost() || !W) return;
    const { view: v, aim, time } = shot;
    layOut(v, shot.salt);
    bind(UNIT.path, gl.TEXTURE_2D, pathTex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      POINTS,
      1,
      gl.RGBA,
      gl.FLOAT,
      v.path,
    );
    const [rx, ry] = beamRadii(v.W, v.H);
    const row = v.horizon - v.dip;
    /** `flip` is -1 for the mirror picture. */
    const use = ({ p, u }: Program, flip: number) => {
      gl.useProgram(p);
      gl.uniform1i(u.uPath, UNIT.path);
      gl.uniform1i(u.uNoise, UNIT.noise);
      gl.uniform1i(u.uGround, UNIT.ground);
      gl.uniform1i(u.uMirror, UNIT.mirror);
      gl.uniform1f(u.uCar, v.car);
      gl.uniform4f(u.uView, Math.cos(v.yaw), Math.sin(v.yaw), EYE_D, EYE_H);
      gl.uniform3f(
        u.uProj,
        (2 * v.f) / v.W,
        (2 * v.f) / v.H,
        1 - (2 * row) / v.H,
      );
      gl.uniform4f(
        u.uBeam,
        (aim.x - v.W / 2) / v.f,
        (row - aim.y) / v.f,
        rx / v.f,
        ry / v.f,
      );
      gl.uniform1f(u.uFlip, flip);
      gl.uniform1f(u.uTime, time);
      return u;
    };
    const stand = (c: Crowd, n = c.n) => {
      if (!n) return;
      gl.bindVertexArray(c.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, c.count, n);
    };
    const forest = (flip: number) => {
      let u = use(P.solid, flip);
      const mossy = (over: number, foot: number) =>
        gl.uniform2f(u.uMoss, over, foot);
      gl.uniform1f(u.uTrunk, 1);
      mossy(0.92, 0.6);
      stand(crowds.maple);
      mossy(0.5, 1);
      stand(crowds.fir);
      mossy(0.36, 1);
      stand(crowds.cedar);
      gl.uniform1f(u.uTrunk, 0);
      mossy(0.95, 0);
      for (const m of moss) stand(m.limbs);
      mossy(0.42, 0);
      stand(crowds.post);
      stand(crowds.marker);
      if (flip > 0) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      u = use(P.plant, flip);
      gl.uniform1i(u.uSheet, UNIT.sheet);
      const tint = (r: number, g: number, b: number, shiny: number) =>
        gl.uniform4f(u.uTint, r, g, b, shiny);
      tint(2.5, 2.35, 1.4, 0.05);
      for (const m of moss) stand(m.of, m.limbs.n);
      tint(0.62, 0.74, 0.6, 0.05);
      stand(crowds.bough);
      tint(0.64, 0.71, 0.6, 0.12);
      stand(crowds.fernA);
      stand(crowds.fernB);
      stand(crowds.fernC);
      if (flip < 0) return;
      tint(0.78, 0.95, 0.72, 0.42);
      stand(crowds.salal);
      tint(0.85, 1, 0.7, 0.1);
      stand(crowds.sorrel);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    };
    const animals = (flip: number, shade: boolean) => {
      if ((!beasts && !warming) || !shot.beasts.length) return;
      const u = use(P.beast, flip);
      gl.uniform1i(u.uSheet, UNIT.beasts);
      gl.uniform1f(u.uKeep, 0.55);
      gl.bindVertexArray(stripVao);
      for (const b of shot.beasts) {
        const c = cut(b.id);
        if (!c) continue;
        gl.uniform1f(u.uShade, shade ? (c.lies ? 2 : 1) : 0);
        gl.uniform4f(u.uOn, b.s, b.d, b.long, b.long * tall(b.id));
        // One lying down is raised enough that the road never cuts into it.
        const up = b.up + (c.lies ? 0.036 * b.long : 0);
        gl.uniform4f(u.uBody, b.dir, up, b.stretch, b.tilt);
        gl.uniform4f(u.uGait, b.phase, b.sway, b.step, b.waves);
        gl.uniform4f(
          u.uRect,
          c.x / sheet.w,
          c.y / sheet.h,
          c.w / sheet.w,
          c.h / sheet.h,
        );
        gl.uniform1f(u.uShow, b.show);
        gl.drawArrays(gl.TRIANGLES, 0, strip.length / 2);
      }
    };
    const sky = (flip: number) => {
      use(P.sky, flip);
      gl.bindVertexArray(squareVao);
      gl.depthFunc(gl.LEQUAL);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.depthFunc(gl.LESS);
    };

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    // What the road will show, upside down.
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, mw, mh);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    forest(-1);
    animals(-1, false);
    sky(-1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    bind(UNIT.mirror, gl.TEXTURE_2D, mirror);
    gl.generateMipmap(gl.TEXTURE_2D);

    // The view.
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    forest(1);
    const g = use(P.ground, 1);
    gl.uniform2f(g.uSize, W, H);
    gl.uniform1f(g.uWet, 1);
    gl.bindVertexArray(groundVao);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    sky(1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    animals(1, true);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.depthMask(true);
    animals(1, false);
    gl.depthMask(false);
    const many = Math.min(MOST_DOTS, shot.dots.length);
    if (many) {
      for (let i = 0; i < many; i++) {
        const q = shot.dots[i];
        // A touch nearer than the head it's on.
        const w = q.dz - 0.12;
        const z = (w * 160.25 - 80) / 159.75 / w;
        dotData.set([q.x, q.y, z, q.r, ...q.color, q.a], i * 8);
      }
      gl.useProgram(P.dot.p);
      gl.uniform2f(P.dot.u.uHalf, v.W / 2, v.H / 2);
      gl.bindVertexArray(dotVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        dotData.subarray(0, many * 8),
        gl.DYNAMIC_DRAW,
      );
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, many);
    }
    if (time >= 0) {
      const u = use(P.rain, 1);
      gl.uniform1f(u.uPx, 2.2 / W);
      gl.bindVertexArray(rainVao);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, DROPS);
    }
    const h = use(P.hood, 1);
    gl.uniform3f(h.uHood, HOOD, v.W / v.H, 1);
    gl.uniform2f(h.uSize, W, H);
    gl.bindVertexArray(squareVao);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };

  const warm = async (shot: Shot) => {
    warming = true;
    draw(shot);
    warming = false;
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const until = performance.now() + 2000;
    while (done && !gl.isContextLost() && performance.now() < until) {
      const at = gl.clientWaitSync(done, 0, 0);
      if (at !== gl.TIMEOUT_EXPIRED) break;
      await new Promise((r) => setTimeout(r, 8));
    }
    gl.deleteSync(done);
  };

  return {
    resize,
    draw,
    warm,
    tall,
    get beasts() {
      return beasts;
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
