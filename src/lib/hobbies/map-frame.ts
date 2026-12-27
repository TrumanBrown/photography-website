/**
 * The puzzle map's frame, recoloured and ready to draw a game on, for Narrow
 * nature (day-list.ts) and the shared pixel map (pixel-game.ts).
 *
 * Drawing the map and recolouring it is nearly all of a frame's work, and
 * most of what moves on it (a river running, a pin dropping, the rings)
 * leaves the map as it was. So the finished map is kept, and until the view,
 * the theme or a tile changes each frame starts from that copy.
 */
import { graticuleStep, type WorldMap } from "./day-list-map";
import {
  recolour,
  type Frame,
  type Grid,
  type PixelPalette,
} from "./day-list-pixel";

/** A recoloured frame of the map, with frame pixels per CSS pixel. */
export interface MapFrame extends Frame {
  s: number;
}

/**
 * Makes the frame for each drawing of one map. `same` is the map's word that
 * nothing under the game has changed (`WorldMapOptions.keepsMap`). `under`
 * paints what belongs to the map itself and only the view can change, such
 * as lakes, so it's kept too.
 */
export function createMapFrames(
  under?: (f: MapFrame, map: WorldMap) => void,
): (
  ctx: CanvasRenderingContext2D,
  map: WorldMap,
  P: PixelPalette,
  same: boolean,
) => { f: MapFrame; img: ImageData } {
  let img: ImageData | null = null;
  let clean: Uint8ClampedArray | null = null;
  let classes: Uint8Array | null = null;
  let grid: Grid | null = null;

  /**
   * The frame's columns and rows the graticule runs along, as far apart as
   * the map's own (graticuleStep), and on past the world's edges into the
   * sea on a wide screen.
   */
  function gridFor(map: WorldMap, W: number, H: number, s: number): Grid {
    const cols =
      grid?.cols.length === W ? grid.cols.fill(0) : new Uint8Array(W);
    const rows =
      grid?.rows.length === H ? grid.rows.fill(0) : new Uint8Array(H);
    const step = graticuleStep(map.worldWidth / 360);
    const nw = map.unproject(0, 0);
    const se = map.unproject(map.width, map.height);
    for (
      let lon = Math.ceil(nw.lon / step) * step;
      lon <= se.lon;
      lon += step
    ) {
      if (Math.abs(lon) % 360 === 180) continue;
      const x = Math.floor((Math.round(map.project(lon, 0).x) + 0.5) * s);
      if (x >= 0 && x < W) cols[x] = 1;
    }
    for (
      let lat = Math.ceil(se.lat / step) * step;
      lat <= nw.lat;
      lat += step
    ) {
      if (Math.abs(lat) >= 90) continue;
      const y = Math.floor((Math.round(map.project(0, lat).y) + 0.5) * s);
      if (y >= 0 && y < H) rows[y] = 1;
    }
    grid = { cols, rows };
    return grid;
  }

  return (ctx, map, P, same) => {
    const { width: W, height: H } = ctx.canvas;
    const s = W / map.width;
    if (same && img && clean) {
      img.data.set(clean);
      return { f: { d: img.data, W, H, P, s }, img };
    }
    img = ctx.getImageData(0, 0, W, H);
    if (classes?.length !== W * H) classes = new Uint8Array(W * H);
    const f: MapFrame = { d: img.data, W, H, P, s };
    recolour(f, classes, map.project(0, -90).y * s, gridFor(map, W, H, s));
    under?.(f, map);
    if (clean?.length === f.d.length) clean.set(f.d);
    else clean = f.d.slice();
    return { f, img };
  };
}
