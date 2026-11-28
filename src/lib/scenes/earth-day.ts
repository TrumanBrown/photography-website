import day from "./earth-day-day.json";
import {
  drawFinder,
  drawPainted,
  type Finder,
  opening,
  type Painted,
  paintOrder,
  type ToneGrid,
  toneOf,
  type Trail,
} from "./earth-day-swaths";
import { ACT, defineScene, LEAVE } from "./engine";
import {
  type Cam,
  closer,
  lerp,
  type Pt,
  seg,
  seeded,
  smootherstep,
  stipple,
} from "./stage";

/**
 * One day on Earth: the globe as NOAA-20 saw it on October 9, 2019, with
 * Typhoon Hagibis in the middle and the side the day hasn't reached yet
 * thinned. The satellite paints that side in, one orbit's strip at a time,
 * each filling from south to north and each a little further west, until
 * the whole face of the Earth is day. A held beat, then the red finder box
 * snaps onto the typhoon and the date is stamped under it, and the page
 * opens along the last strip.
 *
 * It all plays over the puzzle's page, after the hold (see engine.ts). The
 * shared parts are in earth-day-swaths.ts.
 */

/** The globe on the plate (stipple.py's day_globe_field), card units. */
const G = { x: 440, y: 0.47 * 660, r: 0.4 * 660 };
/** The view, and the sun, the plate was drawn with (subjects.json). */
const VIEW = { lat: 16, lon: 138 };
const SUN = { lat: -6.05, lon: -162 };
/** Typhoon Hagibis's eye that day. */
const EYE = { lat: 22.5, lon: 141 };
const LABEL = "October 9, 2019";
/** The label's text width in the page's label font (label.ts), CSS px. */
const LABEL_W = 102;
const DEG = Math.PI / 180;
/** The southernmost latitude on the plate: the strips fill from here. */
const SOUTH = VIEW.lat - 90;

const STRIPS = 4;
const STRIP_FROM = ACT + 40;
const STRIP_GAP = 200;
const STRIP_MS = 240;
const PAINTED = STRIP_FROM + (STRIPS - 1) * STRIP_GAP + STRIP_MS;
/** How long a dot takes to grow in as its strip reaches it. */
const GROW_IN = 110;
/** The finder shows up as the last strip runs, creeps through the held beat, snaps on. */
const FIND_FROM = PAINTED - 200;
const SNAP = PAINTED + 240;
const LOCK = SNAP + 170;
const OPEN_FROM = LOCK + 220;
const OPEN_RUN = 200;
const BOX = 40;

const sinV = Math.sin(VIEW.lat * DEG);
const cosV = Math.cos(VIEW.lat * DEG);

/** A point on the plate's globe, card units, and how far it faces you (z). */
function project(lat: number, lon: number): [number, number, number] {
  const cl = Math.cos(lat * DEG);
  const x = cl * Math.sin((lon - VIEW.lon) * DEG);
  const yz = cl * Math.cos((lon - VIEW.lon) * DEG);
  const y = Math.sin(lat * DEG) * cosV - yz * sinV;
  const z = Math.sin(lat * DEG) * sinV + yz * cosV;
  return [G.x + G.r * x, G.y - G.r * y, z];
}

/** Latitude and longitude under a point of the plate's globe. */
function unproject(px: number, py: number): [number, number] {
  const x = (px - G.x) / G.r;
  const y = -(py - G.y) / G.r;
  const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
  const lat = Math.asin(Math.max(-1, Math.min(1, z * sinV + y * cosV)));
  const lon = VIEW.lon * DEG + Math.atan2(x, z * cosV - y * sinV);
  return [lat / DEG, lon / DEG];
}

/** Where the morning side of the line between night and day crosses latitude `lat`. */
function dawn(lat: number): number {
  const c = -Math.tan(lat * DEG) * Math.tan(SUN.lat * DEG);
  const lon = SUN.lon - Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
  // In the same turn of the globe as the view's longitudes.
  return VIEW.lon + ((((lon - VIEW.lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * The strips are pole-to-pole bands of longitude, as an orbit's swath is,
 * from where dawn crosses the equator west to the rim of the globe there:
 * on the globe they're lunes, narrow at the poles.
 */
const EAST = dawn(0);
const WIDTH = (EAST - (VIEW.lon - 90)) / STRIPS;
const stripOf = (lon: number) =>
  Math.max(0, Math.min(STRIPS - 1, Math.floor((EAST - lon) / WIDTH)));
interface Prep {
  painted: Painted;
}

export default defineScene<Prep>({
  prepare(_dots, r0, dark) {
    const { tone, box } = toneOf(day as ToneGrid, dark);
    const fill = stipple(tone, box, r0, seeded(19));
    const painted = paintOrder(fill, (x, y) => {
      const [lat, lon] = unproject(x, y);
      const u = (lat - SOUTH) / (90 - SOUTH);
      return STRIP_FROM + stripOf(lon) * STRIP_GAP + u * STRIP_MS;
    });
    return { painted };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const [ex, ey] = project(EYE.lat, EYE.lon);

    // A touch closer as the day fills in, still from the lock on.
    const push = (t: number): Cam =>
      closer(
        ctx.lift(t),
        lerp(1, 1.05, smootherstep(seg(t, ACT, LOCK))),
        lerp(G.x, ex, 0.5),
        lerp(G.y, ey, 0.5),
      );
    const held = push(LOCK);
    const cam = (t: number) => (t < LOCK ? push(t) : held);

    const finder: Finder = {
      from: FIND_FROM,
      snap: SNAP,
      lock: LOCK,
      x0: G.x,
      y0: G.y,
      wide: G.r * 1.12,
      x: ex,
      y: ey,
      box: BOX,
      label: LABEL,
      labelW: LABEL_W,
    };

    // The page opens along the last strip's middle, south to north.
    const middle = EAST - (STRIPS - 0.5) * WIDTH;
    const trail: Trail = { pts: [], at: [], r: [] };
    for (let lat = SOUTH; lat <= 90; lat += 3) {
      const [x, y, z] = project(lat, middle);
      if (z < 0.02) continue;
      trail.pts.push([x, y] as Pt);
      trail.at.push(OPEN_FROM + ((lat - SOUTH) / (90 - SOUTH)) * OPEN_RUN);
      trail.r.push(G.r * Math.sin(WIDTH * 0.5 * DEG) * (0.4 + 0.6 * z));
    }
    const open = opening(trail, held, w, h);

    return {
      duration: open.done,
      leave: LEAVE,
      depart: ACT,
      draw(t, p) {
        const c = cam(t);
        p.cam(c);
        p.part("rest");
        drawPainted(p, prep.painted, t, GROW_IN);
        drawFinder(p, t, finder, c);
        if (t >= OPEN_FROM) {
          const { holes, count } = open.holes(t);
          if (count) p.cut(holes, count);
        }
      },
    };
  },
});
