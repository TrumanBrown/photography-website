/**
 * The night drive in stipple: the first version of the road, kept for browsers
 * where the 3D one (night/road-drive.ts) can't run.
 *
 * The roadside is drawn from public-domain photos (herping-drive.ts): skunk
 * cabbage in the ditch, sword ferns along the verges, Douglas fir and red cedar
 * trunks, mossy limbs over the road, a post-and-rail fence on some stretches,
 * edge lines, centre dashes and puddles. Only what the headlights reach is
 * drawn. Dots go to the GPU through the scene renderer's WebGL sink
 * (scenes/gl.ts), or where WebGL2 isn't there, are stamped into a pixel buffer
 * at 1x.
 */
import { makeRenderer } from "../scenes/gl";
import type { Sink } from "../scenes/pen";
import driveUrl from "@/assets/hobbies/herping/herping-drive-dark.bin?url";
import type { HerpSpecies } from "./herping-species";
import type { HopSprite } from "./journal-hop";
import type { Animal, Drive, World } from "./night/drive";
import {
  across,
  buildTile,
  type Camera,
  camera,
  CANOPY_TOP,
  critterArt,
  type CritterArt,
  eyeshine,
  FAR,
  FENCE,
  keepShare,
  lightAt,
  lowBeam,
  MARK,
  markArea,
  nearest,
  overCrest,
  paleness,
  parseDrive,
  PEN,
  type Prop,
  rise,
  ROAD,
  spotAt,
  spotDistance,
  threshold,
  TILE,
  type Tile,
} from "./herping-drive";

/** Drawn about twice life size, so you can make one out from the car. */
const LENGTH_M = 0.36;
/** The size each animal's dots are stippled at, px; scaled from there. */
const ART_PX = 64;
/** Animals lie on the road, seen at a low angle: their depth is squashed. */
const SQUASH = 0.55;

/** An animal with its dots, stippled the first time it's drawn. */
type Inked = Animal & { art?: CritterArt };

/**
 * How much of an animal's inside is dotted. The road is dark in both themes
 * and the dots are light, so a pale animal is dense and a dark one sparse.
 */
export const inkTone = (sp: HerpSpecies): number => paleness(sp.color);
const artOf = (a: Inked): CritterArt =>
  (a.art ??= critterArt(a.sp.category, ART_PX, inkTone(a.sp), a.seed, 1.6));

/** What draws a frame: the WebGL sink, or squares on a 2D canvas. */
interface Dots {
  frame(W: number, H: number, dpr: number): void;
  dots(xyr: Float32Array, count: number, color: string, alpha: number): void;
  /** Clear paper in cells `size` px across, centred on each x, y (r unused). */
  paper(xyr: Float32Array, count: number, size: number, color: string): void;
  flush(): void;
}

function glDots(sink: Sink): Dots {
  return {
    frame: (W, H, dpr) => sink.frame(W, H, dpr, 1, 1),
    dots: (xyr, count, color, alpha) =>
      count && sink.circles(xyr, count, 0, color, alpha),
    paper: (xyr, count, _size, color) =>
      count && sink.circles(xyr, count, 0, color, 1),
    flush: () => sink.flush(),
  };
}

/** A CSS colour as RGB bytes, the way the browser reads it. */
function rgbOf(color: string): [number, number, number] {
  const pad = document.createElement("canvas").getContext("2d", {
    willReadFrequently: true,
  });
  if (!pad) return [0, 0, 0];
  pad.fillStyle = color;
  pad.fillRect(0, 0, 1, 1);
  const [r, g, b] = pad.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/**
 * Without WebGL: every dot stamped straight into a pixel buffer, edges
 * anti-aliased by how much of each pixel the disc covers, and the buffer put
 * on the canvas once a frame. Filling a path of tens of thousands of tiny
 * shapes made the browser rasterize each one, at about 45 ms a frame.
 */
function pixelDots(
  canvas: HTMLCanvasElement,
  colors: () => { paper: string },
): Dots | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const known = new Map<string, [number, number, number]>();
  const rgb = (c: string) => {
    let v = known.get(c);
    if (!v) known.set(c, (v = rgbOf(c)));
    return v;
  };
  let img: ImageData | null = null;
  let data = new Uint8ClampedArray(0);
  let w = 0;
  let h = 0;
  let k = 1;
  return {
    frame(W, H, dpr) {
      w = Math.round(W * dpr);
      h = Math.round(H * dpr);
      k = dpr;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      if (!img || img.width !== w || img.height !== h) {
        img = ctx.createImageData(w, h);
        data = img.data;
      }
      const [r, g, b] = rgb(colors().paper);
      new Uint32Array(data.buffer).fill(
        ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0,
      );
    },
    paper(xyr, count, size, color) {
      const [r, g, b] = rgb(color);
      const c32 = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      const px = new Uint32Array(data.buffer);
      const half = (size * k) / 2;
      for (let i = 0; i < count * 3; i += 3) {
        const x0 = Math.max(0, Math.round(xyr[i] * k - half));
        const x1 = Math.min(w, Math.round(xyr[i] * k + half));
        const y0 = Math.max(0, Math.round(xyr[i + 1] * k - half));
        const y1 = Math.min(h, Math.round(xyr[i + 1] * k + half));
        for (let y = y0; y < y1; y++) px.fill(c32, y * w + x0, y * w + x1);
      }
    },
    dots(xyr, count, color, alpha) {
      const [r, g, b] = rgb(color);
      const c32 = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      const px = new Uint32Array(data.buffer);
      for (let i = 0; i < count * 3; i += 3) {
        const cx = xyr[i] * k;
        const cy = xyr[i + 1] * k;
        const rr = xyr[i + 2] * k;
        const x0 = Math.max(0, Math.floor(cx - rr - 0.5));
        const x1 = Math.min(w - 1, Math.ceil(cx + rr + 0.5));
        const y0 = Math.max(0, Math.floor(cy - rr - 0.5));
        const y1 = Math.min(h - 1, Math.ceil(cy + rr + 0.5));
        for (let y = y0; y <= y1; y++) {
          const dy = y + 0.5 - cy;
          for (let x = x0; x <= x1; x++) {
            const dx = x + 0.5 - cx;
            const cover = rr - Math.sqrt(dx * dx + dy * dy) + 0.5;
            if (cover <= 0) continue;
            if (cover >= 1 && alpha >= 1) {
              px[y * w + x] = c32;
              continue;
            }
            const a = (cover >= 1 ? 1 : cover) * alpha;
            const o = (y * w + x) * 4;
            data[o] += (r - data[o]) * a;
            data[o + 1] += (g - data[o + 1]) * a;
            data[o + 2] += (b - data[o + 2]) * a;
          }
        }
      }
    },
    flush() {
      if (img) ctx.putImageData(img, 0, 0);
    },
  };
}

/** A prop as the toy draws it: its sizes' dots as 0-1 of the prop, and a widened silhouette. */
interface Ready {
  prop: Prop;
  u: Float32Array[];
  v: Float32Array[];
  /** Each dot's rank, worked out once. */
  rank: Float32Array[];
  halo: Uint8Array;
}

function prepare(props: Prop[]): Ready[] {
  return props.map((prop) => {
    const u = prop.sizes.map((s) => s.x.map((x) => x / s.w));
    const v = prop.sizes.map((s) => s.y.map((y) => y / s.h));
    const rank = prop.sizes.map((s) =>
      Float32Array.from({ length: s.n }, (_, i) => threshold(i * 7)),
    );
    // The silhouette grown by two of its pixels: a ring of clear paper round
    // the prop, so it stands out against whatever is behind it.
    const { maskW: w, maskH: h, mask } = prop;
    let a = Uint8Array.from(mask, (m) => (m > 60 ? 1 : 0));
    for (let pass = 0; pass < 2; pass++) {
      const b = new Uint8Array(a.length);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let on = 0;
          for (let dy = -1; dy <= 1 && !on; dy++)
            for (let dx = -1; dx <= 1 && !on; dx++) {
              const yy = y + dy;
              const xx = x + dx;
              if (yy >= 0 && yy < h && xx >= 0 && xx < w) on = a[yy * w + xx];
            }
          b[y * w + x] = on;
        }
      a = b;
    }
    return { prop, u, v, rank, halo: a };
  });
}

const drawings = new Map<string, Promise<Ready[] | null>>();
function loadProps(url: string): Promise<Ready[] | null> {
  let p = drawings.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((b) => {
        const props = b ? parseDrive(b) : null;
        return props ? prepare(props) : null;
      })
      .catch(() => null);
    drawings.set(url, p);
  }
  return p;
}

/** The colours the stipple is drawn in, read from the frame's own tokens. */
export function inks(frame: HTMLElement) {
  const s = getComputedStyle(frame);
  return {
    ink: s.getPropertyValue("--ink").trim() || "#16150f",
    paper: s.getPropertyValue("--paper").trim() || "#fbfaf8",
    red: s.getPropertyValue("--ink").trim() || "#16150f",
  };
}

export function dotDrive(
  first: HTMLCanvasElement,
  frame: HTMLElement,
  root: HTMLElement,
  world: World,
  /** Called when there's something new to draw. */
  changed: () => void,
): Drive {
  let canvas = first;
  const { beam } = world;
  const reduceMotion = world.still;
  const palette = inks(frame);
  const tiles = new Map<number, Tile>();
  let props: Ready[] | null = null;
  let W = 0;
  let H = 0;
  let dpr = 1;
  const rainDrops: { x: number; y: number; len: number; v: number }[] = [];

  /* --------------------------------------------------------- the sink */
  const noLabels = () => null;
  const gl = makeRenderer(canvas, false);
  let out: Dots | null = null;
  let glFailed = !gl;
  const makeOut = (): Dots | null => {
    if (gl && !glFailed)
      return gl.ready ? glDots(gl.sink(palette, noLabels)) : null;
    return pixelDots(canvas, () => palette);
  };
  if (gl) {
    void gl.whenReady(1500).then((ok) => {
      if (!ok) {
        // A canvas that has a WebGL context can't draw 2D: start a new one.
        glFailed = true;
        const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
        canvas.replaceWith(fresh);
        canvas = fresh;
      }
      out = makeOut();
      if (!ok) fit();
      changed();
    });
  } else out = makeOut();

  const whole = loadProps(driveUrl).then((p) => {
    if (!p) return;
    props = p;
    tiles.clear();
    changed();
  });

  /* --------------------------------------------------------- the world */
  /** The camera, worked out again only when the car or the frame moves. */
  let shape: Camera | null = null;
  let shapeSalt = 0;
  function cam(): Camera {
    if (
      shape?.z !== world.carZ ||
      shape.W !== W ||
      shape.H !== H ||
      shapeSalt !== world.salt
    ) {
      shape = camera(W, H, world.carZ, world.salt);
      shapeSalt = world.salt;
    }
    return shape;
  }

  function ensureTiles(): void {
    if (!props) return;
    const from = Math.floor(world.carZ / TILE);
    const to = Math.floor((world.carZ + FAR) / TILE);
    for (const k of tiles.keys()) if (k < from || k > to) tiles.delete(k);
    for (let t = from; t <= to; t++)
      if (!tiles.has(t))
        tiles.set(
          t,
          buildTile(
            t,
            world.salt,
            props.map((r) => r.prop),
          ),
        );
  }

  function resetRain(): void {
    rainDrops.length = 0;
    if (reduceMotion) return;
    const drops = Math.round((W * H) / 9000);
    for (let i = 0; i < drops; i++) {
      rainDrops.push({
        x: Math.random() * W,
        y: Math.random() * H,
        len: 6 + Math.random() * 10,
        v: 340 + Math.random() * 260,
      });
    }
  }

  /* -------------------------------------------------------- the drawing */
  let buf = new Float32Array(3 * 65536);
  let n = 0;
  const room = (more: number) => {
    if ((n + more) * 3 <= buf.length) return;
    const next = new Float32Array(Math.max(buf.length * 2, (n + more) * 3));
    next.set(buf.subarray(0, n * 3));
    buf = next;
  };
  const push = (x: number, y: number, r: number) => {
    if (n * 3 >= buf.length) room(1);
    buf[n * 3] = x;
    buf[n * 3 + 1] = y;
    buf[n * 3 + 2] = r;
    n++;
  };
  const emit = (o: Dots, color: string, alpha = 1) => {
    o.dots(buf, n, color, alpha);
    n = 0;
  };

  /** The ground under a screen point, if there is any: across and ahead, metres. */
  function groundAt(c: Camera, x: number, y: number) {
    if (y <= c.horizon + 1) return null;
    const dz = (c.f * ROAD.camH) / (y - c.horizon);
    return { xr: ((x - c.cx) * dz) / c.f, dz };
  }

  /**
   * Road marks or fence pieces (`MARK` numbers each), moved by `ox`, `oz`.
   * `shift` turns every rank by the same amount, so the fence's posts, all
   * drawn from one pattern, don't drop the same dots.
   */
  function drawMarks(
    c: Camera,
    m: Float32Array,
    count: number,
    ox: number,
    oz: number,
    shift: number,
  ): void {
    const { camH } = ROAD;
    for (let i = 0, j = 0; i < count; i++, j += MARK) {
      const dz = m[j + 2] + oz - c.z;
      if (dz < 1 || dz > FAR) continue;
      let rank = m[j + 6] + shift;
      if (rank >= 1) rank -= 1;
      const xr = across(c, m[j] + ox, dz);
      const keep = keepShare(markArea(c, m[j + 5], m[j + 3], xr, dz), m[j + 4]);
      if (rank >= keep) continue;
      const s = c.f / dz;
      const x = c.cx + xr * s;
      const up = m[j + 1] + rise(c, dz);
      const y = c.horizon + (camH - up) * s;
      if (x < -2 || x > W + 2 || y < -2 || y > H + 2) continue;
      if (overCrest(c, y, dz)) continue;
      const lit = lightAt(c, beam, xr, up, dz, x, y);
      if (rank >= keep * lit * 1.1) continue;
      push(x, y, PEN * (dz < 5 ? 1.15 : 1));
    }
  }

  function drawProp(
    o: Dots,
    c: Camera,
    r: Ready,
    px: number,
    pz: number,
    scale: number,
    mirror: boolean,
    seed: number,
    /** Metres above the road its foot hangs, for the canopy's limbs. */
    lift = 0,
  ): void {
    const dz = pz - c.z;
    if (dz < 0.6 || dz > FAR) return;
    const { prop } = r;
    const s = c.f / dz;
    const hPx = prop.metres * scale * s;
    const wPx = hPx * prop.aspect;
    const xr0 = across(c, px, dz);
    const up = lift + rise(c, dz);
    const bx = c.cx + xr0 * s;
    const by = c.horizon + (ROAD.camH - up) * s;
    const left = bx - wPx / 2;
    const top = by - hPx;
    if (left > W || left + wPx < 0 || top > H || by < 0 || hPx < 3) return;
    // The smallest drawing at least this tall; past the largest, it grows.
    let k = 0;
    while (k < prop.sizes.length - 1 && prop.sizes[k].h < hPx) k++;
    const size = prop.sizes[k];
    const fit = hPx / size.h;
    const keep = Math.min(1, fit * fit);
    const grow = fit > 1 ? Math.min(1.6, Math.sqrt(fit)) : 1;

    // Clear paper where it stands, so nearer things hide what's behind. Limbs
    // overhead don't: the trunks show through their gaps.
    if (!lift && hPx > 10) {
      // A coarser grid for big props: the ring of paper is wider than a cell.
      const g = hPx > 400 ? 6 : hPx > 150 ? 4 : 3;
      const { maskW: mw, maskH: mh } = prop;
      const y0 = Math.max(0, top);
      const y1 = Math.min(H, by);
      const x0 = Math.max(0, left);
      const x1 = Math.min(W, left + wPx);
      for (let y = y0; y < y1; y += g) {
        const my = Math.min(mh - 1, Math.floor(((y - top) / hPx) * mh));
        for (let x = x0; x < x1; x += g) {
          let u = (x - left) / wPx;
          if (mirror) u = 1 - u;
          const mx = Math.min(mw - 1, Math.floor(u * mw));
          if (r.halo[my * mw + mx]) push(x + g / 2, y + g / 2, g * 0.8);
        }
      }
      o.paper(buf, n, g, palette.paper);
      n = 0;
    }

    const U = r.u[k];
    const V = r.v[k];
    const ranks = r.rank[k];
    const shift = threshold(seed);
    const wm = prop.metres * scale * prop.aspect;
    const hm = prop.metres * scale;
    room(size.n);
    for (let i = 0; i < size.n; i++) {
      let rank = ranks[i] + shift;
      if (rank >= 1) rank -= 1;
      if (rank >= keep) continue;
      const u = mirror ? 1 - U[i] : U[i];
      const x = left + u * wPx;
      const y = top + V[i] * hPx;
      if (x < -2 || x > W + 2 || y < -2 || y > H + 2) continue;
      if (overCrest(c, y, dz)) continue;
      const lit = lightAt(
        c,
        beam,
        xr0 + (u - 0.5) * wm,
        (1 - V[i]) * hm + up,
        dz,
        x,
        y,
      );
      if (rank >= keep * lit * 1.1) continue;
      push(x, y, size.r[i] * grow);
    }
    emit(o, palette.ink);
  }

  /** An animal's local point on screen: turned to its heading, laid on the road. */
  function toScreen(
    a: Inked,
    lx: number,
    ly: number,
    turn: number,
    k: number,
  ) {
    const cs = Math.cos(a.ang + turn);
    const sn = Math.sin(a.ang + turn);
    return [
      a.sx + (lx * cs - ly * sn) * k,
      a.sy + (lx * sn + ly * cs) * k * SQUASH,
    ];
  }

  function placeAnimal(c: Camera, a: Inked): number {
    const dz = a.z - c.z;
    const s = c.f / Math.max(0.5, dz);
    const far = Math.max(0.5, dz);
    a.sx = c.cx + across(c, a.x, far) * s;
    a.sy = c.horizon + (ROAD.camH - rise(c, far)) * s;
    // Further off it's drawn larger than the road would make it, up to 1.7x
    // from 26 m out, so you can tell what it is before it's at your bumper.
    const t = Math.min(1, Math.max(0, (dz - 4) / 22));
    a.len = LENGTH_M * a.sp.size * s * (1 + 0.7 * t * t * (3 - 2 * t));
    return dz;
  }

  function drawAnimal(o: Dots, c: Camera, a: Inked): void {
    const dz = placeAnimal(c, a);
    if (dz < 0.8 || dz > FAR) return;
    const k = a.len / ART_PX;
    const lit = lightAt(c, beam, across(c, a.x, dz), 0, dz, a.sx, a.sy);
    if (lit < 0.02 || overCrest(c, a.sy, dz)) return;
    const turn =
      (a.wiggle > 0
        ? Math.sin(a.wiggle * 22) * 0.14 * Math.min(1, a.wiggle)
        : 0) + (reduceMotion ? 0 : 0.06 * Math.sin(a.sway));
    const h = artOf(a).holes;
    for (let i = 0; i < h.length; i += 3) {
      const [x, y] = toScreen(a, h[i], h[i + 1], turn, k);
      push(x, y, Math.max(1.2, h[i + 2] * k));
    }
    emit(o, palette.paper);
    // The whole outline as soon as a third of the light is on it, and enough
    // of the inside to make a small animal a solid shape: a far one is
    // denser than the art, never thinned to a few specks.
    const rimShow = Math.min(1, lit * 3);
    const fill = Math.min(1, Math.max(0.35, 2 * k * k)) * Math.min(1, lit * 2);
    const rs = Math.min(1.3, k);
    const d = artOf(a).dots;
    const rim = artOf(a).rim;
    for (let i = 0, j = 0; i < d.length; i += 3, j++) {
      const rank = threshold(a.seed + j);
      if (rank >= (j < rim ? rimShow : fill)) continue;
      const [x, y] = toScreen(a, d[i], d[i + 1], turn, k);
      push(x, y, Math.max(PEN, d[i + 2] * rs));
    }
    emit(o, palette.ink);
  }

  interface Drawable {
    z: number;
    draw: () => void;
  }
  const order: Drawable[] = [];

  function render(now: number): void {
    if (!out || !W) return;
    const o = out;
    const c = cam();
    o.frame(W, H, dpr);
    if (!props) {
      o.flush();
      return;
    }
    ensureTiles();

    // The road first: its marks lie flat, so their order doesn't matter.
    for (const tile of tiles.values())
      drawMarks(c, tile.marks, tile.count, 0, 0, 0);
    emit(o, palette.ink);

    // Everything standing up, furthest first, so nearer things cover it.
    order.length = 0;
    for (const [, tile] of tiles) {
      for (const p of tile.placed) {
        const r = props[p.prop];
        if (r)
          order.push({
            z: p.z,
            draw: () => drawProp(o, c, r, p.x, p.z, p.scale, p.mirror, p.seed),
          });
      }
      for (const b of tile.canopy) {
        const r = props[b.prop];
        if (!r) continue;
        const lift = CANOPY_TOP - r.prop.metres * b.scale;
        order.push({
          z: b.z,
          draw: () =>
            drawProp(o, c, r, b.x, b.z, b.scale, b.mirror, b.seed, lift),
        });
      }
      for (const post of tile.posts) {
        order.push({
          z: post.z,
          draw: () => {
            drawMarks(
              c,
              FENCE,
              FENCE.length / MARK,
              post.x,
              post.z,
              threshold(Math.round(post.z * 977)),
            );
            emit(o, palette.ink);
          },
        });
      }
    }
    for (const a of world.animals as Inked[])
      order.push({ z: a.z, draw: () => drawAnimal(o, c, a) });
    order.sort((a, b) => b.z - a.z);
    for (const d of order) d.draw();

    // Eyeshine over everything: a pair of dots on the head with a ring of
    // clear paper round each, larger and darker the more light is on them. The
    // pair always sits side by side, so it reads as eyes even at a few pixels.
    for (const a of world.animals as Inked[]) {
      if (a.found) continue;
      const dz = placeAnimal(c, a);
      if (dz < 0.8 || dz > FAR) continue;
      const k = a.len / ART_PX;
      const e = artOf(a).eyes;
      const [hx, hy] = toScreen(a, e[0], 0, 0, k);
      const shine = eyeshine(c, beam, across(c, a.x, dz), dz, hx, hy);
      if (shine < 0.03 || overCrest(c, a.sy, dz)) continue;
      const flick = reduceMotion
        ? 1
        : 0.85 + 0.15 * Math.sin(now / 110 + a.seed);
      const er =
        Math.max(1.1, Math.min(3, e[3] * k * 0.62)) * (0.8 + 0.5 * shine);
      const gap = Math.max(e[3] * k, er * 1.5);
      for (const side of [-1, 1]) push(hx + side * gap, hy, er + 2);
      emit(o, palette.paper);
      for (const side of [-1, 1]) push(hx + side * gap, hy, er);
      emit(o, palette.ink, Math.min(1, (0.6 + 0.4 * shine) * flick));
    }

    // Rain shows only where the light catches it.
    if (rainDrops.length) {
      for (const p of rainDrops) {
        const g = groundAt(c, p.x, p.y);
        const low = g ? lowBeam(g.xr, 0.8, g.dz) : 0;
        const lit = Math.max(low * 0.7, spotAt(c, beam, p.x, p.y, 12));
        if (lit < 0.15 || threshold(Math.round(p.v)) > lit) continue;
        for (let q = 0; q < 3; q++)
          push(p.x - (0.12 * q * p.len) / 2, p.y + (q * p.len) / 2, 0.55);
      }
      emit(o, palette.ink, 0.7);
    }
    o.flush();
  }

  function fit(): void {
    const kx = W ? world.W / W : 1;
    const ky = H ? world.H / H : 1;
    W = world.W;
    H = world.H;
    // Without WebGL the dots are filled on the CPU, four times as fast at 1x.
    dpr = gl && !glFailed ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    for (const p of rainDrops) {
      p.x *= kx;
      p.y *= ky;
    }
    if (!rainDrops.length) resetRain();
  }

  /**
   * The animal as it lay on the road, on its own canvas: every dot as if the
   * spotlight were on it, over its ring of paper, and the same shape in solid
   * ink for the end of the hop.
   */
  function hopSprite(a: Animal, len: number): HopSprite {
    const k = len / ART_PX;
    const size = Math.ceil(len * 1.5 + 12);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const cs = Math.cos(a.ang);
    const sn = Math.sin(a.ang);
    const make = () => {
      const cv = document.createElement("canvas");
      cv.width = cv.height = Math.round(size * ratio);
      const c = cv.getContext("2d")!;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.translate(size / 2, size / 2);
      return { cv, c };
    };
    const disc = (
      c: CanvasRenderingContext2D,
      lx: number,
      ly: number,
      r: number,
    ) => {
      const x = (lx * cs - ly * sn) * k;
      const y = (lx * sn + ly * cs) * k * SQUASH;
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, Math.PI * 2);
    };
    const { cv: color, c } = make();
    const h = artOf(a).holes;
    c.fillStyle = palette.paper;
    c.beginPath();
    for (let i = 0; i < h.length; i += 3)
      disc(c, h[i], h[i + 1], Math.max(1.2, h[i + 2] * k));
    c.fill();
    const fill = Math.min(1, Math.max(0.35, 2 * k * k));
    const rs = Math.min(1.3, k);
    const d = artOf(a).dots;
    c.fillStyle = palette.ink;
    c.beginPath();
    for (let i = 0, j = 0; i < d.length; i += 3, j++) {
      if (threshold(a.seed + j) >= (j < artOf(a).rim ? 1 : fill)) continue;
      disc(c, d[i], d[i + 1], Math.max(PEN, d[i + 2] * rs));
    }
    c.fill();
    const inked = make();
    inked.c.setTransform(1, 0, 0, 1, 0, 0);
    inked.c.drawImage(color, 0, 0);
    inked.c.globalCompositeOperation = "source-in";
    // It lands on the page, outside the drive, so in the page's own ink.
    inked.c.fillStyle =
      getComputedStyle(root).getPropertyValue("--ink").trim() || palette.ink;
    inked.c.fillRect(0, 0, inked.cv.width, inked.cv.height);
    return { color, ink: inked.cv, size };
  }

  return {
    get canvas() {
      return canvas;
    },
    get ready() {
      return !!(out && props);
    },
    whole,
    // Its dots are the pen's size, so it's lifted as it lies.
    sharp: 0,
    tall: () => 1,
    fit,
    newRoad() {
      shape = null;
      tiles.clear();
    },
    spawn(near, _index, shoulder) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      return {
        dir,
        z:
          world.carZ +
          (near
            ? nearest(cam()) + 4 + Math.random() * 26
            : 48 + Math.random() * 26),
        // Snakes lie at the road's edge, on the warm asphalt, and barely move.
        x: shoulder
          ? dir * (ROAD.half - 0.65 + Math.random() * 0.6)
          : (Math.random() * 2 - 1) * (ROAD.half - 0.4),
      };
    },
    walk(a, dt) {
      a.x += a.dir * a.speed * dt;
      a.sway += dt * 4;
    },
    drive(dt) {
      const target = world.stopped ? 0 : ROAD.speed;
      world.speed += (target - world.speed) * Math.min(1, dt * 2.2);
      world.carZ += world.speed * dt;
    },
    place(a) {
      const c = cam();
      const dz = placeAnimal(c, a);
      return dz < 0.8 || dz > FAR || overCrest(c, a.sy, dz) ? 0 : dz;
    },
    seen(a, at) {
      const c = cam();
      const dz = a.z - c.z;
      const xr = across(c, a.x, Math.max(0.5, dz));
      return {
        body: lightAt(c, at, xr, 0, dz, a.sx, a.sy),
        eyes: eyeshine(c, at, xr, dz, a.sx, a.sy),
      };
    },
    off: (a) => spotDistance(cam(), beam, a.sx, a.sy),
    behind: () => nearest(cam()) - 0.5,
    render(now, dt) {
      for (const p of rainDrops) {
        p.y += p.v * dt;
        p.x -= p.v * dt * 0.12;
        if (p.y > H) {
          p.y = -p.len;
          p.x = Math.random() * (W + 40);
        }
      }
      render(now);
    },
    sprite: hopSprite,
  };
}
