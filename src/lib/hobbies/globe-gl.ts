/**
 * Draws the globe on the graphics chip, in the daily puzzles' pixels and
 * palettes: a small picture, one of its pixels to two or so of the screen's,
 * that CSS scales up. The outlines go up once, and turning it is one small
 * matrix a frame, so it keeps up with a finger on a slow phone whatever the
 * page is doing. Null where there's no WebGL 2, and then globe-flat.ts draws
 * the same outlines as lines.
 */
import { angle, turnOf, type LonLat, type View } from "./globe-math";
import type { Mesh, Strokes, Surface } from "./globe-mesh";

/** A color as red, green and blue, 0 to 1. */
export type Ink = readonly [number, number, number];
export interface GlobeColors {
  /** Behind the globe, and the stars in it. */
  space: Ink;
  star: Ink;
  bright: Ink;
  /** The globe's hard shadow, and its outline. */
  drop: Ink;
  ink: Ink;
  sea: Ink;
  dots: Ink;
  shallow: Ink;
  coast: Ink;
  /** Lowland to snow. */
  land: readonly Ink[];
  border: Ink;
  state: Ink;
  line: Ink;
}
export interface Scene {
  view: View;
  /** The globe's middle, in CSS pixels. */
  cx: number;
  cy: number;
  /** The radius with the whole globe showing. */
  base: number;
  colors: GlobeColors;
  /** The dotted line, as places along it. */
  path: LonLat[] | null;
}
export interface GlobeInk {
  /** The canvas's size in its own pixels, and how many make a CSS pixel. */
  resize(width: number, height: number, scale: number): void;
  /** Hand over the outlines, once they're worked out. */
  shape(mesh: Mesh): void;
  relief(picture: TexImageSource): void;
  draw(scene: Scene): void;
  destroy(): void;
}

/** Pieces the line between two places is drawn in. */
export const PATH_PIECES = 96;
/** Where each step of land starts, by the relief's grey. */
const STEPS = [128, 160, 192, 206].map((v) => v / 255);
const RAD = Math.PI / 180;

/* The light comes from the top left. The side away from it is an eighth darker,
   with a checkered edge. gl_FragCoord counts rows from the bottom, so \`down\`
   turns them over. */
const LIGHT = `
uniform float tall;
vec3 lit(vec3 c, vec3 n) {
  float k = n.z * .74 - n.x * .42 + n.y * .52;
  vec2 p = vec2(gl_FragCoord.x, tall - gl_FragCoord.y);
  bool even = mod(floor(p.x) + floor(p.y), 2.) < 1.;
  return k < .3 || (k < .4 && even) ? c * .875 : c;
}`;

const BALL_V = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;
const BALL_F = `#version 300 es
precision highp float;
uniform vec4 frame; // the globe's middle, then the canvas
uniform float r;
uniform float shade;
uniform mat3 turn;
uniform float every;
uniform vec3 space;
uniform vec3 star;
uniform vec3 bright;
uniform vec3 drop;
uniform vec3 rim;
uniform vec3 sea;
uniform vec3 dots;
out vec4 color;
${LIGHT}
const float PI = 3.14159265;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, tall - gl_FragCoord.y);
  vec2 at = p - frame.xy;
  float d = length(at);
  vec3 c = space;
  if (d > r + 1.5) {
    // A star to each big square of sky, put anywhere in it.
    vec2 cell = floor(p / 34.);
    float k = hash(cell);
    vec2 spot = floor((cell + vec2(hash(cell + 7.), hash(cell + 13.))) * 34.);
    if (k < .62 && floor(p) == spot) c = k < .12 ? bright : star;
    if (length(at - shade) <= r + 1.5) c = drop;
  } else if (d > r) {
    c = rim;
  } else {
    vec2 q = vec2(at.x, -at.y) / r;
    vec3 n = vec3(q, sqrt(max(0., 1. - dot(q, q))));
    c = sea;
    // Lines of longitude and latitude, as a dot every few pixels.
    vec3 g = transpose(turn) * n;
    float lat = asin(clamp(g.y, -1., 1.));
    float lon = atan(g.x, g.z);
    float ring = max(.05, cos(lat));
    vec2 off = abs(fract(vec2(lon, lat) / every + .5) - .5) * every * r;
    vec2 wide = vec2(.5 / max(.2, n.z));
    float gap = 230. / r * PI / 180.;
    bool alongLat = off.x * ring < wide.x && ring > .17 && fract(lat / gap) < .3;
    bool alongLon = off.y < wide.y && abs(lat) < 1.4 && fract(lon * ring / gap) < .3;
    if (n.z > .12 && (alongLat || alongLon)) c = dots;
    c = lit(c, n);
  }
  color = vec4(c, 1.);
}`;

const TURN = `
uniform mat3 turn;
uniform vec4 frame;
uniform float r;
vec2 screen(vec3 p) { return frame.xy + r * vec2(p.x, -p.y); }
vec4 clip(vec2 s) {
  return vec4(s.x / frame.z * 2. - 1., 1. - s.y / frame.w * 2., 0., 1.);
}`;
const LAND_V = `#version 300 es
in vec3 point;
${TURN}
out vec3 here;
out vec3 facing;
void main() {
  here = point;
  facing = turn * point;
  gl_Position = clip(screen(facing));
}`;
const LAND_F = `#version 300 es
precision highp float;
in vec3 here;
in vec3 facing;
uniform sampler2D ground;
uniform float flat_;
uniform vec3 land[5];
uniform vec4 steps;
uniform vec3 plain;
out vec4 color;
${LIGHT}
const float PI = 3.14159265;
void main() {
  if (facing.z < 0.) discard;
  vec3 c = plain;
  if (flat_ < .5) {
    vec3 g = normalize(here);
    vec2 uv = vec2(atan(g.x, g.z) / (2. * PI) + .5, .5 - asin(g.y) / PI);
    float h = textureLod(ground, uv, 0.).r;
    c = h < steps.x ? land[0]
      : h < steps.y ? land[1]
      : h < steps.z ? land[2]
      : h < steps.w ? land[3] : land[4];
  }
  color = vec4(lit(c, normalize(facing)), 1.);
}`;

const LINE_V = `#version 300 es
in vec2 corner;
in vec4 a;
in vec4 b;
${TURN}
uniform float wide;
uniform float march;
out vec2 at;
out float len;
out vec3 facing;
out float gone;
void main() {
  vec3 p = turn * a.xyz;
  vec3 q = turn * b.xyz;
  gl_Position = vec4(2., 2., 2., 1.);
  at = vec2(0.); len = 0.; facing = vec3(0., 0., -1.); gone = 0.;
  if (a.w < .5 || max(p.z, q.z) < 0.) return;
  vec2 s = screen(p);
  vec2 d = screen(q) - s;
  len = length(d);
  d = len > 1e-4 ? d / len : vec2(1., 0.);
  float half_ = wide * .5 + .6;
  float along = mix(-half_, len + half_, corner.x * .5 + .5);
  at = vec2(along, corner.y * half_);
  facing = mix(p, q, clamp(along / max(len, 1e-4), 0., 1.));
  // Measured over the ball, so the dots bunch up toward the edge as they should.
  gone = march * (a.w - 1. + along / max(len, 1e-4));
  gl_Position = clip(s + d * along + vec2(-d.y, d.x) * at.y);
}`;
const LINE_F = `#version 300 es
precision highp float;
in vec2 at;
in float len;
in vec3 facing;
in float gone;
uniform float wide;
uniform float dash;
uniform float dim;
uniform vec3 ink;
out vec4 color;
${LIGHT}
void main() {
  if (facing.z < 0.) discard;
  if (length(vec2(at.x - clamp(at.x, 0., len), at.y)) > wide * .5) discard;
  if (dash > 0. && fract(gone / dash) > .5) discard;
  if (dim < 1. && fract(dot(floor(gl_FragCoord.xy), vec2(.5))) > .4) discard;
  color = vec4(dash > 0. ? ink : lit(ink, facing), 1.);
}`;

function program(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string,
  names: string[],
) {
  const p = gl.createProgram()!;
  for (const [type, text] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  names.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  const at = new Map<string, WebGLUniformLocation | null>();
  return {
    p,
    /** Asked for the first time it's used, so linking can finish by itself. */
    u(name: string) {
      if (!at.has(name)) at.set(name, gl.getUniformLocation(p, name));
      return at.get(name)!;
    },
  };
}
type Program = ReturnType<typeof program>;

export function createGlobeInk(canvas: HTMLCanvasElement): GlobeInk | null {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    alpha: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const ball = program(gl, BALL_V, BALL_F, ["corner"]);
  const land = program(gl, LAND_V, LAND_F, ["point"]);
  const line = program(gl, LINE_V, LINE_F, ["corner", "a", "b"]);
  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function area(s: Surface) {
    const vao = gl!.createVertexArray()!;
    gl!.bindVertexArray(vao);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, gl!.createBuffer());
    gl!.bufferData(gl!.ARRAY_BUFFER, s.points, gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 3, gl!.FLOAT, false, 0, 0);
    gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, gl!.createBuffer());
    gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, s.index, gl!.STATIC_DRAW);
    gl!.bindVertexArray(null);
    return { vao, count: s.index.length };
  }
  type Area = ReturnType<typeof area>;
  /** A line is one piece drawn over and over, from each point to the next. */
  function run(points: Strokes, usage: number = gl!.STATIC_DRAW) {
    const vao = gl!.createVertexArray()!;
    const buffer = gl!.createBuffer()!;
    gl!.bindVertexArray(vao);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, corners);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, points, usage);
    for (const [i, offset] of [
      [1, 0],
      [2, 16],
    ]) {
      gl!.enableVertexAttribArray(i);
      gl!.vertexAttribPointer(i, 4, gl!.FLOAT, false, 16, offset);
      gl!.vertexAttribDivisor(i, 1);
    }
    gl!.bindVertexArray(null);
    return { vao, buffer, count: Math.max(0, points.length / 4 - 1) };
  }
  type Run = ReturnType<typeof run>;

  let shapes:
    | (Record<"land" | "lakes", Area> &
        Record<"coast" | "shore" | "borders" | "states", Run>)
    | null = null;
  const path = run(new Float32Array((PATH_PIECES + 1) * 4), gl.DYNAMIC_DRAW);
  const pathData = new Float32Array((PATH_PIECES + 1) * 4);

  /** Until the relief's in, all the land is the second green. */
  function picture(source: TexImageSource | null): WebGLTexture {
    const t = gl!.createTexture()!;
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    if (source)
      gl!.texImage2D(
        gl!.TEXTURE_2D,
        0,
        gl!.RGBA,
        gl!.RGBA,
        gl!.UNSIGNED_BYTE,
        source,
      );
    else
      gl!.texImage2D(
        gl!.TEXTURE_2D,
        0,
        gl!.RGBA,
        1,
        1,
        0,
        gl!.RGBA,
        gl!.UNSIGNED_BYTE,
        new Uint8Array([140, 140, 140, 255]),
      );
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.REPEAT);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    return t;
  }
  let ground = picture(null);

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);

  let scale = 1;
  const turn = new Float32Array(9);
  const rgb = (p: Program, name: string, v: Ink) =>
    gl.uniform3f(p.u(name), v[0], v[1], v[2]);

  /** What every one of them needs: where the ball is and which way it faces. */
  function common(p: Program, s: Scene): void {
    gl!.useProgram(p.p);
    gl!.uniformMatrix3fv(p.u("turn"), false, turn);
    gl!.uniform4f(
      p.u("frame"),
      s.cx * scale,
      s.cy * scale,
      canvas.width,
      canvas.height,
    );
    gl!.uniform1f(p.u("tall"), canvas.height);
    gl!.uniform1f(p.u("r"), s.view.r * scale);
  }
  function fill(a: Area, plain: Ink | null): void {
    gl!.uniform1f(land.u("flat_"), plain ? 1 : 0);
    if (plain) rgb(land, "plain", plain);
    gl!.bindVertexArray(a.vao);
    gl!.drawElements(gl!.TRIANGLES, a.count, gl!.UNSIGNED_INT, 0);
  }
  function stroke(l: Run, ink: Ink, wide: number, dash = 0, dim = 1): void {
    if (!l.count) return;
    rgb(line, "ink", ink);
    gl!.uniform1f(line.u("wide"), wide);
    gl!.uniform1f(line.u("dash"), dash);
    gl!.uniform1f(line.u("dim"), dim);
    gl!.bindVertexArray(l.vao);
    gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, 4, l.count);
  }

  return {
    resize(width, height, per) {
      scale = per;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    },
    shape(mesh) {
      shapes = {
        land: area(mesh.land),
        lakes: area(mesh.lakes),
        coast: run(mesh.coast),
        shore: run(mesh.shore),
        borders: run(mesh.borders),
        states: run(mesh.states),
      };
    },
    relief(source) {
      ground = picture(source);
    },
    draw(s) {
      const { view, colors } = s;
      turnOf(view).forEach((row, i) =>
        row.forEach((v, j) => {
          turn[j * 3 + i] = v;
        }),
      );
      gl.viewport(0, 0, canvas.width, canvas.height);
      const close = view.r / s.base;

      common(ball, s);
      gl.uniform1f(ball.u("shade"), Math.max(3, Math.round(7 * scale)));
      gl.uniform1f(
        ball.u("every"),
        (close > 9 ? 5 : close > 3.5 ? 10 : 30) * RAD,
      );
      for (const name of [
        "space",
        "star",
        "bright",
        "drop",
        "sea",
        "dots",
      ] as const)
        rgb(ball, name, colors[name]);
      rgb(ball, "rim", colors.ink);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (shapes) {
        common(line, s);
        gl.uniform1f(line.u("march"), 0);
        stroke(shapes.coast, colors.shallow, 3);

        common(land, s);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, ground);
        gl.uniform1i(land.u("ground"), 0);
        gl.uniform4f(land.u("steps"), STEPS[0], STEPS[1], STEPS[2], STEPS[3]);
        gl.uniform3fv(land.u("land"), colors.land.flat());
        fill(shapes.land, null);
        fill(shapes.lakes, colors.sea);

        common(line, s);
        if (close > 1.6) stroke(shapes.states, colors.state, 1, 0, 0);
        stroke(shapes.borders, colors.border, 1);
        stroke(shapes.shore, colors.coast, 1);
        stroke(shapes.coast, colors.coast, 1);
      }

      if (s.path && s.path.length > 1) {
        const pts = s.path;
        pts.forEach(({ lon, lat }, i) => {
          const c = Math.cos(lat * RAD);
          pathData[i * 4] = c * Math.sin(lon * RAD);
          pathData[i * 4 + 1] = Math.sin(lat * RAD);
          pathData[i * 4 + 2] = c * Math.cos(lon * RAD);
          // 1 and up, so the dots know how far along each piece starts.
          pathData[i * 4 + 3] = i === pts.length - 1 ? 0 : 1 + i;
        });
        gl.bindBuffer(gl.ARRAY_BUFFER, path.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, pathData);
        path.count = pts.length - 1;
        common(line, s);
        gl.uniform1f(line.u("march"), angle(pts[0], pts[1]) * view.r * scale);
        // A dark edge under each dot, then the dot.
        stroke(path, colors.ink, 3.4, 6);
        stroke(path, colors.line, 1.6, 6);
      }
      gl.bindVertexArray(null);
    },
    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
