/**
 * Draws Sea to Everest's picture with WebGL2. Everything arrives already
 * painted in whole pixels (the real views from public/, the cliff from the
 * worker) and is drawn as a handful of flat rectangles, so a frame costs the
 * same however fast the page is going. The light is worked out here, from the
 * height: the paint itself never changes.
 */
import { LAND, NAVY, hex, mix, type RGB } from "../hobbies/real-view";
import type { Light } from "./world";

const VERT = `#version 300 es
in vec2 p;
uniform vec4 box;
uniform vec4 uv;
uniform vec2 size;
uniform float turn;
out vec2 at;
out vec2 px;
void main() {
  vec2 q = p - 0.5;
  float c = cos(turn), s = sin(turn);
  vec2 m = q * box.zw;
  vec2 d = box.xy + box.zw * 0.5 + (turn == 0.0 ? m : vec2(m.x * c - m.y * s, m.x * s + m.y * c));
  gl_Position = vec4(d.x / size.x * 2.0 - 1.0, 1.0 - d.y / size.y * 2.0, 0.0, 1.0);
  at = mix(uv.xy, uv.zw, p);
  px = d;
}`;

/** The sky: four colours down to the horizon, stepped and dithered, with a sun and stars. */
const SKY = `#version 300 es
precision highp float;
in vec2 px;
uniform vec3 c0, c1, c2, c3, glow;
uniform vec3 sun;
uniform float horizon, unit, stars, time, wide;
out vec4 o;
float h(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 a = floor(px / unit);
  float H = floor(horizon / unit);
  float t = clamp(a.y / H, 0.0, 1.0);
  float d = mod(a.x + a.y, 2.0) * 0.5 + mod(floor(a.y / 2.0) + a.x, 2.0) * 0.25 - 0.375;
  float n = 22.0;
  t = clamp(floor(t * n + d * 0.9 + 0.5) / n, 0.0, 1.0);
  vec3 c = t < 0.42 ? mix(c0, c1, t / 0.42) : t < 0.8 ? mix(c1, c2, (t - 0.42) / 0.38) : mix(c2, c3, (t - 0.8) / 0.2);
  // The sun, and the light round it in rings.
  vec2 s = vec2(floor(sun.x * wide / unit), floor(H - sun.y * H * 0.9));
  vec2 v = (a - s) * vec2(1.0, 1.12);
  float r = length(v);
  float big = 13.0 * sun.z;
  float ring = floor(clamp(1.0 - r / (big * 9.0), 0.0, 1.0) * 9.0 + d * 0.8) / 9.0;
  c = mix(c, glow, clamp(ring, 0.0, 1.0) * 0.5 * step(-0.3, sun.y));
  if (r < big) c = mix(glow, vec3(1.0), 0.45);
  if (stars > 0.0) {
    vec2 cell = floor(a / 9.0);
    vec2 in_ = a - cell * 9.0;
    vec2 where = floor(vec2(h(cell + 3.1), h(cell + 8.7)) * 8.0);
    float on = step(0.62, h(cell)) * step(t, 0.93);
    float beat = 0.7 + 0.3 * step(0.25, fract(h(cell + 1.3) * 7.0 + time * (0.12 + h(cell + 5.0) * 0.4)));
    float bright = h(cell + 2.2);
    if (on > 0.0 && (in_ == where || (bright > 0.93 && length(in_ - where) < 1.1)))
      c = mix(c, vec3(0.86, 0.91, 1.0), stars * beat * (0.35 + bright * 0.65) * (1.0 - t * 0.7));
    // The Milky Way, a band of finer dust.
    float band = abs(a.y - H * 0.42 + a.x * 0.42 - wide / unit * 0.2) / (H * 0.24);
    if (band < 1.0 && h(a + 17.0) > 0.955 + band * 0.035) c = mix(c, vec3(0.62, 0.68, 0.92), stars * (0.6 - band * 0.45));
  }
  o = vec4(c, 1.0);
}`;

/** A real view: each pixel's byte says what the ground is, how lit and how far. */
const VIEW = `#version 300 es
precision highp float;
in vec2 at;
in vec2 px;
uniform sampler2D tex;
uniform sampler2D lut;
uniform float row, time, unit;
out vec4 o;
float h(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  float b = texture(tex, at).r * 255.0;
  if (b < 31.5) discard;
  vec4 c = texture(lut, vec2((floor(b + 0.5) + 0.5) / 256.0, row));
  // Water glints: short streaks that come and go.
  if (c.a < 0.9) {
    vec2 a = floor(at * vec2(820.0, 640.0));
    vec2 k = vec2(floor((a.x + h(vec2(a.y, 2.0)) * 40.0) / (2.0 + floor(h(vec2(a.y, 7.0)) * 5.0))), a.y);
    float g = h(k + floor(time * 1.6 + h(k) * 5.0));
    c.rgb += (g > 0.955 ? 0.2 : g > 0.9 ? 0.07 : g < 0.06 ? -0.05 : 0.0);
  }
  o = vec4(c.rgb, 1.0);
}`;

/** Anything painted in colour: the cliff, clouds, the hiker, animals. */
const PAINT = `#version 300 es
precision highp float;
in vec2 at;
in vec2 px;
uniform sampler2D tex;
uniform vec3 tint;
uniform vec4 haze;
uniform vec4 lamp;
uniform vec4 sea;
uniform float unit, fade, time, sway, rows;
out vec4 o;
void main() {
  vec2 uv = at;
  if (sway != 0.0) {
    float r = floor(at.y * rows);
    float k = 1.0 - at.y;
    uv.x += floor(sin(time * 1.5 + r * 0.11 + sway) * k * 5.0 + 0.5) / 64.0;
    if (uv.x < 0.0 || uv.x > 1.0) discard;
  }
  vec4 c = texture(tex, uv);
  if (c.a < 0.5) discard;
  vec3 t = tint;
  float d = mod(floor(px.x / unit) + floor(px.y / unit), 2.0);
  if (lamp.z > 0.0) {
    float r = length((px - lamp.xy) * vec2(1.0, 1.15)) / lamp.z;
    float k = floor(clamp(1.25 - r, 0.0, 1.0) * 6.0 + d * 0.6) / 6.0;
    t = mix(t, vec3(1.12, 1.03, 0.84), clamp(k, 0.0, 1.0) * lamp.w);
  }
  vec3 v = c.a > 0.9 && c.a < 0.97 ? c.rgb : c.rgb * t;
  v = mix(v, haze.rgb, haze.a);
  // Below the waterline everything goes blue, deeper the further down.
  if (px.y > sea.x) {
    float deep = clamp((px.y - sea.x) / sea.y, 0.0, 1.0);
    v = mix(v * vec3(0.72, 0.95, 1.02), vec3(0.03, 0.16, 0.3), 0.22 + deep * 0.6);
  }
  if (fade < 1.0) {
    vec2 a = mod(floor(px / unit), 4.0);
    float m = mod(a.x * 2.0 + a.y * 3.0 + floor(a.y / 2.0) + floor(a.x / 2.0) * 2.0, 8.0) / 8.0;
    if (m >= fade) discard;
  }
  o = vec4(v, 1.0);
}`;

/** The water he starts in: light through the surface, dimming as it goes down. */
const SEA = `#version 300 es
precision highp float;
in vec2 px;
uniform vec3 top, low;
uniform vec4 box;
uniform float unit, time, feet;
out vec4 o;
void main() {
  vec2 a = floor((px - box.xy) / unit);
  float y = a.y * unit;
  float d = mod(a.x + a.y, 2.0) * 0.5 + mod(floor(a.y / 2.0) + a.x, 2.0) * 0.25;
  float t = clamp(floor(y / 430.0 * 12.0 + d) / 12.0, 0.0, 1.0);
  vec3 c = mix(top, low, t);
  float ray = sin((a.x - a.y * 0.55) * 0.05 + time * 0.25) + sin((a.x - a.y * 0.5) * 0.021 - time * 0.17);
  c += step(0.75 + d * 0.3, ray) * 0.075 * (1.0 - t);
  float wave = floor(sin(a.x * 0.13 + time * 1.4) * 1.2 + sin(a.x * 0.05 - time) * 1.4 + 0.5);
  if (a.y < 3.0 + wave) discard;
  if (a.y < 4.0 + wave) c = vec3(0.93, 0.98, 1.0);
  else if (a.y < 6.0 + wave) c = mix(c, vec3(0.75, 0.92, 0.96), 0.55);
  o = vec4(c, 1.0);
}`;

/** Bubbles, rain, snow, spray: square dots. */
const DOTS_V = `#version 300 es
in vec4 dot_;
in vec4 col;
uniform vec2 size;
out vec4 c;
void main() {
  gl_Position = vec4(dot_.x / size.x * 2.0 - 1.0, 1.0 - dot_.y / size.y * 2.0, 0.0, 1.0);
  gl_PointSize = dot_.z;
  c = col;
}`;
const DOTS_F = `#version 300 es
precision mediump float;
in vec4 c;
out vec4 o;
void main() { o = vec4(c.rgb * c.a, c.a); }`;

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  p: WebGLProgram;
  u: Uniforms;
}

export interface Tex {
  t: WebGLTexture;
  w: number;
  h: number;
}

export interface PaintOptions {
  tint?: RGB;
  /** A colour to fade toward, 0 to 255, and how far, 0 to 1. */
  haze?: RGB;
  far?: number;
  fade?: number;
  turn?: number;
  sway?: number;
  uv?: [number, number, number, number];
}

/** Colours, read once: every one of them is mixed again as the light changes. */
const seen = new Map<string, RGB>();
const rgb = (h: string): RGB => {
  let c = seen.get(h);
  if (!c) seen.set(h, (c = hex(h)));
  return c;
};

const UNLIT: RGB = [1, 1, 1];
/** What moonlight leaves of each colour, a little brighter than moon() does. */
const MOON = [0.48 * 1.3, 0.56 * 1.3, 0.72 * 1.3];
export const VIEW_ROWS = 16;

/** Snow, bubbles, pollen and spray on the screen at once. */
export const MOST_DOTS = 420;

export class Picture {
  private readonly gl: WebGL2RenderingContext;
  private readonly sky: Program;
  private readonly view: Program;
  private readonly paint: Program;
  private readonly sea: Program;
  private readonly dots: Program;
  private readonly quad: WebGLVertexArrayObject;
  private readonly cloud: WebGLVertexArrayObject;
  private readonly cloudData: WebGLBuffer;
  private readonly lut: WebGLTexture;
  private readonly lutBytes = new Uint8Array(256 * 4);
  private now: Program | null = null;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  /** The programs that haven't drawn yet. */
  private readonly cold: Program[];
  W = 1;
  H = 1;
  /** Device px to an art px. */
  unit = 2;
  time = 0;
  lamp: [number, number, number, number] = [0, 0, 0, 0];
  /** The waterline's row on screen and how far down it goes dark, device px. */
  water: [number, number] = [1e9, 1];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("sea to everest: no WebGL2");
    this.gl = gl;
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    this.sky = this.link(VERT, SKY);
    this.view = this.link(VERT, VIEW);
    this.paint = this.link(VERT, PAINT);
    this.sea = this.link(VERT, SEA);
    this.dots = this.link(DOTS_V, DOTS_F);
    this.cold = [this.dots, this.sea, this.paint, this.view, this.sky];
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.cloud = gl.createVertexArray()!;
    this.cloudData = gl.createBuffer()!;
    gl.bindVertexArray(this.cloud);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudData);
    // Made once at its largest. Given a new size every frame, Safari's engine
    // checked the draw against the last one and threw it out, and its snow,
    // bubbles and pollen never showed (2026-12-26).
    gl.bufferData(gl.ARRAY_BUFFER, MOST_DOTS * 32, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    this.lut = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      256,
      VIEW_ROWS,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(256 * VIEW_ROWS * 4),
    );
    this.nearest();
    gl.disable(gl.DEPTH_TEST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  private link(v: string, f: string): Program {
    const gl = this.gl;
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
    gl.bindAttribLocation(p, 0, v === VERT ? "p" : "dot_");
    if (v !== VERT) gl.bindAttribLocation(p, 1, "col");
    gl.linkProgram(p);
    // Asked for at the first draw, so the shaders compile side by side.
    return { p, u: {} };
  }

  /**
   * Whether it can draw without holding up the graphics chip, which the
   * card's opening scene is drawing with. Asking moves it along: the shaders
   * compile in the background, and once they're in, each draws a dot out of
   * sight, one a call, because its first use takes the chip a while too. A
   * browser that can't say when they're in is taken as ready.
   */
  get ready(): boolean {
    const { gl, parallel } = this;
    if (!this.cold.length) return true;
    if (
      parallel &&
      this.cold.some(
        (k) => !gl.getProgramParameter(k.p, parallel.COMPLETION_STATUS_KHR),
      )
    )
      return false;
    const next = this.cold.pop()!;
    if (next === this.dots) this.drawDots(new Float32Array(8), 1);
    else this.box(this.use(next), -2, -2, 1, 1);
    return false;
  }

  private use(k: Program): Uniforms {
    const gl = this.gl;
    if (this.now === k) return k.u;
    this.now = k;
    gl.useProgram(k.p);
    if (!("size" in k.u)) {
      const n = gl.getProgramParameter(k.p, gl.ACTIVE_UNIFORMS) as
        number | null;
      if (!n)
        throw new Error(gl.getProgramInfoLog(k.p) ?? "sea to everest: shader");
      for (let i = 0; i < n; i++) {
        const name = gl.getActiveUniform(k.p, i)!.name;
        k.u[name] = gl.getUniformLocation(k.p, name);
      }
    }
    gl.uniform2f(k.u.size, this.W, this.H);
    if (k.u.unit) gl.uniform1f(k.u.unit, this.unit);
    if (k.u.time) gl.uniform1f(k.u.time, this.time);
    if (k === this.view) gl.uniform1i(k.u.lut, 1);
    if (k === this.paint) {
      gl.uniform4f(k.u.lamp, ...this.lamp);
      gl.uniform4f(k.u.sea, this.water[0], this.water[1], 0, 0);
    }
    return k.u;
  }

  private nearest(): void {
    const gl = this.gl;
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  /** Painted pixels, or a view's bytes when `bytes` is true. */
  texture(
    w: number,
    h: number,
    data: Uint8ClampedArray | Uint8Array,
    bytes = false,
  ): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    const raw =
      data instanceof Uint8Array
        ? data
        : new Uint8Array(data.buffer, data.byteOffset, data.length);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      bytes ? gl.R8 : gl.RGBA8,
      w,
      h,
      0,
      bytes ? gl.RED : gl.RGBA,
      gl.UNSIGNED_BYTE,
      raw,
    );
    this.nearest();
    return { t, w, h };
  }

  /** The same from a decoded picture, straight to the GPU. */
  bitmap(b: ImageBitmap, bytes: boolean): Tex {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      bytes ? gl.R8 : gl.RGBA8,
      bytes ? gl.RED : gl.RGBA,
      gl.UNSIGNED_BYTE,
      b,
    );
    this.nearest();
    return { t, w: b.width, h: b.height };
  }

  drop(t: Tex): void {
    this.gl.deleteTexture(t.t);
  }

  resize(w: number, h: number): void {
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.W = w;
    this.H = h;
    this.gl.viewport(0, 0, w, h);
  }

  start(time: number): void {
    this.time = time;
    this.now = null;
    const gl = this.gl;
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.quad);
  }

  /** Draw only between two rows of the screen, device px. */
  between(top: number, bottom: number): boolean {
    const gl = this.gl;
    const a = Math.max(0, Math.round(top));
    const b = Math.min(this.H, Math.round(bottom));
    if (b <= a) return false;
    if (a === 0 && b === this.H) gl.disable(gl.SCISSOR_TEST);
    else {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, this.H - b, this.W, b - a);
    }
    return true;
  }

  private box(
    u: Uniforms,
    x: number,
    y: number,
    w: number,
    h: number,
    turn = 0,
  ): void {
    const gl = this.gl;
    gl.uniform4f(u.box, x, y, w, h);
    gl.uniform1f(u.turn, turn);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  drawSky(l: Light, horizon: number): void {
    const gl = this.gl;
    const u = this.use(this.sky);
    l.sky.forEach((c, i) =>
      gl.uniform3f(u[`c${i}`], c[0] / 255, c[1] / 255, c[2] / 255),
    );
    gl.uniform3f(u.glow, l.glow[0] / 255, l.glow[1] / 255, l.glow[2] / 255);
    gl.uniform3f(u.sun, ...l.sun);
    gl.uniform1f(u.horizon, horizon);
    gl.uniform1f(u.stars, l.stars);
    gl.uniform1f(u.wide, this.W);
    this.box(u, 0, 0, this.W, this.H);
  }

  /** The colours of one layer's bytes in this light, on row `row` of the table. */
  colour(
    row: number,
    kinds: readonly string[],
    l: Light,
    water?: string[],
  ): void {
    const gl = this.gl;
    const out = this.lutBytes;
    const air = mix(l.sky[2], l.sky[3], 0.5);
    const lake = mix(l.sky[2], l.sky[1], 0.4);
    // Worked in plain numbers: this runs on most frames, and a colour object
    // for each of the table's 900 steps would keep the garbage collector busy.
    for (let b = 32; b < 256; b++) {
      const kind = kinds[(b >> 5) - 1];
      const sea = kind === "sea";
      const ramp = sea && water ? water : LAND[kind];
      if (!ramp) continue;
      const lit = (b >> 3) & 3;
      const c = rgb(ramp[lit]);
      // Low sun reaches the lit faces first and leaves the rest in shade.
      const warm = lit > 1 ? 1 : 0.94;
      const far = ((b & 7) / 7) * 0.72;
      for (let i = 0; i < 3; i++) {
        let v = c[i];
        // Water's bright dots are the glints' job (VIEW), so these stay quiet.
        if (sea && lit === 3) v += (rgb(ramp[2])[i] - v) * 0.72;
        // moon() from real-view.ts, by how far into the night it is.
        const dark = v * MOON[i];
        v += (dark + (NAVY[i] - dark) * 0.24 - v) * l.night;
        v *= l.land[i] * (i < 2 ? warm : 1);
        if (sea) v += (lake[i] - v) * 0.3;
        v += (air[i] - v) * far;
        out[b * 4 + i] = v > 255 ? 255 : v;
      }
      out[b * 4 + 3] = sea ? 128 : 255;
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      row,
      256,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      out,
    );
    gl.activeTexture(gl.TEXTURE0);
  }

  drawView(t: Tex, row: number, x: number, y: number, unit: number): void {
    const gl = this.gl;
    const u = this.use(this.view);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.uniform1f(u.row, (row + 0.5) / VIEW_ROWS);
    gl.uniform4f(u.uv, 0, 0, 1, 1);
    this.box(u, x, y, t.w * unit, t.h * unit);
  }

  drawPaint(
    t: Tex,
    x: number,
    y: number,
    w: number,
    h: number,
    o: PaintOptions = {},
  ): void {
    if (y > this.H || y + h < 0 || x > this.W || x + w < 0) return;
    const gl = this.gl;
    const u = this.use(this.paint);
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.uniform3f(u.tint, ...(o.tint ?? UNLIT));
    const z = o.haze ?? NAVY;
    gl.uniform4f(u.haze, z[0] / 255, z[1] / 255, z[2] / 255, o.far ?? 0);
    gl.uniform1f(u.fade, o.fade ?? 1);
    gl.uniform1f(u.sway, o.sway ?? 0);
    gl.uniform1f(u.rows, t.h);
    gl.uniform4f(u.uv, ...(o.uv ?? [0, 0, 1, 1]));
    this.box(u, x, y, w, h, o.turn ?? 0);
  }

  drawSea(y: number, top: RGB, low: RGB): void {
    if (y > this.H) return;
    const gl = this.gl;
    const u = this.use(this.sea);
    gl.uniform3f(u.top, top[0] / 255, top[1] / 255, top[2] / 255);
    gl.uniform3f(u.low, low[0] / 255, low[1] / 255, low[2] / 255);
    this.box(u, 0, y, this.W, Math.max(1, this.H - y + 4));
  }

  /** Dots, eight numbers each: x, y, size (device px), nothing, then colour and strength, 0 to 1. */
  drawDots(data: Float32Array, n: number): void {
    if (!n) return;
    const gl = this.gl;
    this.use(this.dots);
    gl.bindVertexArray(this.cloud);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 8);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quad);
  }
}
