import day from "./earth-day-b-day.json";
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
 * One day on Earth, option B: the whole Earth laid flat, the way the game
 * shows it, as NOAA-20 had built October 9, 2019 by late in the day. West
 * of its last orbit nothing is drawn in yet. The satellite paints the rest
 * in, a strip an orbit, each filling from south to north and each about 25
 * degrees further west, up to the date line. A held beat, then the red
 * finder box snaps onto Typhoon Hagibis and the date is stamped under it,
 * and the page opens along the last strip.
 *
 * It all plays over the puzzle's page, after the hold (see engine.ts). The
 * shared parts are in earth-day-swaths.ts.
 */

/** The map on the plate (stipple.py's map_field), card units and degrees. */
const BBOX = { s: -62, w: -180, n: 76, e: 180 };
const MW = 0.96 * 880;
const MH = (MW * (BBOX.n - BBOX.s)) / (BBOX.e - BBOX.w);
const MX = (880 - MW) / 2;
const MY = 0.47 * 660 - MH / 2;
/** Where the satellite's last orbit crossed the equator, and its lean west per degree north. */
const TRACK = { lon: -62, lean: 0.2 };
const EYE = { lat: 22.5, lon: 141 };
const LABEL = "October 9, 2019";
/** The label's text width in the page's label font (label.ts), CSS px. */
const LABEL_W = 102;

const STRIPS = 5;
const STRIP_FROM = ACT + 40;
const STRIP_GAP = 160;
const STRIP_MS = 220;
const PAINTED = STRIP_FROM + (STRIPS - 1) * STRIP_GAP + STRIP_MS;
const GROW_IN = 110;
const FIND_FROM = PAINTED - 200;
const SNAP = PAINTED + 240;
const LOCK = SNAP + 170;
const OPEN_FROM = LOCK + 220;
const OPEN_RUN = 200;
const BOX = 28;

const toX = (lon: number) => MX + ((lon - BBOX.w) / (BBOX.e - BBOX.w)) * MW;
const toY = (lat: number) => MY + ((BBOX.n - lat) / (BBOX.n - BBOX.s)) * MH;
const lonAt = (x: number) => BBOX.w + ((x - MX) / MW) * (BBOX.e - BBOX.w);
const latAt = (y: number) => BBOX.n - ((y - MY) / MH) * (BBOX.n - BBOX.s);
/** The longitude the day has reached at latitude `lat`. */
const edge = (lat: number) => TRACK.lon - TRACK.lean * lat;
/** Degrees of longitude per strip: from the last orbit to the date line. */
const WIDTH = (TRACK.lon - BBOX.w) / STRIPS;

interface Prep {
  painted: Painted;
}

export default defineScene<Prep>({
  prepare(_dots, r0, dark) {
    const { tone, box } = toneOf(day as ToneGrid, dark);
    const fill = stipple(tone, box, r0, seeded(23));
    const painted = paintOrder(fill, (x, y) => {
      const lat = latAt(y);
      const west = Math.max(0, edge(lat) - lonAt(x));
      const k = Math.min(STRIPS - 1, Math.floor(west / WIDTH));
      const u = (lat - BBOX.s) / (BBOX.n - BBOX.s);
      return STRIP_FROM + k * STRIP_GAP + u * STRIP_MS;
    });
    return { painted };
  },

  start(ctx, prep) {
    const { w, h } = ctx;
    const ex = toX(EYE.lon);
    const ey = toY(EYE.lat);

    const push = (t: number): Cam =>
      closer(
        ctx.lift(t),
        lerp(1, 1.04, smootherstep(seg(t, ACT, LOCK))),
        440,
        MY + MH / 2,
      );
    const held = push(LOCK);
    const cam = (t: number) => (t < LOCK ? push(t) : held);

    const finder: Finder = {
      from: FIND_FROM,
      snap: SNAP,
      lock: LOCK,
      x0: 440,
      y0: MY + MH / 2,
      wide: MH * 0.62,
      x: ex,
      y: ey,
      box: BOX,
      label: LABEL,
      labelW: LABEL_W,
    };

    // The page opens along the last strip's middle, south to north.
    const middle = (STRIPS - 0.5) * WIDTH;
    const trail: Trail = { pts: [], at: [], r: [] };
    for (let lat = BBOX.s; lat <= BBOX.n; lat += 4) {
      trail.pts.push([toX(edge(lat) - middle), toY(lat)] as Pt);
      trail.at.push(
        OPEN_FROM + ((lat - BBOX.s) / (BBOX.n - BBOX.s)) * OPEN_RUN,
      );
      trail.r.push(((WIDTH / 2) * MW) / (BBOX.e - BBOX.w));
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
