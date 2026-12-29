/**
 * The sums behind a globe you can turn (turn-globe.ts): where a place lands on
 * the screen and back, the short way between two of them, and the view that
 * holds both. North stays up, so a view is the point in the middle and the
 * globe's radius in pixels. Pure, so it's tested in Node.
 */
export interface LonLat {
  lon: number;
  lat: number;
}
/** What the globe faces, and how big it is. */
export interface View extends LonLat {
  r: number;
}
export type V3 = [number, number, number];

const RAD = Math.PI / 180;
const EARTH_MI = 3958.76;
/** The furthest north or south the middle of the view goes. */
export const MAX_LAT = 84;

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));
/** A turn as the shorter way round, in [-180, 180). */
export const wrap = (deg: number): number =>
  ((((deg + 180) % 360) + 360) % 360) - 180;

/** A place as a point on a ball of radius 1: x to 90 east, y north, z to 0, 0. */
export function toV3({ lon, lat }: LonLat): V3 {
  const c = Math.cos(lat * RAD);
  return [
    c * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
    c * Math.cos(lon * RAD),
  ];
}
export const fromV3 = ([x, y, z]: V3): LonLat => ({
  lon: Math.atan2(x, z) / RAD,
  lat: Math.asin(clamp(y / Math.hypot(x, y, z), -1, 1)) / RAD,
});

/** Miles between two places, over the ground. */
export function milesApart(a: LonLat, b: LonLat): number {
  return angle(a, b) * EARTH_MI;
}
/** The angle between two places from the middle of the Earth, in radians. */
export function angle(a: LonLat, b: LonLat): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The place `k` of the way from `a` to `b` along the short way round. */
export function between(a: LonLat, b: LonLat, k: number): LonLat {
  const w = angle(a, b);
  if (w < 1e-7) return k < 0.5 ? a : b;
  const [p, q] = [toV3(a), toV3(b)];
  // Straight through the middle there's no one way: go over the nearer pole.
  if (Math.PI - w < 1e-4) {
    const up = a.lat + b.lat >= 0 ? 1 : -1;
    const pole = { lon: a.lon, lat: up * 89.999 };
    return k < 0.5 ? between(a, pole, k * 2) : between(pole, b, k * 2 - 1);
  }
  const s = Math.sin(w);
  const [u, v] = [Math.sin((1 - k) * w) / s, Math.sin(k * w) / s];
  return fromV3([
    p[0] * u + q[0] * v,
    p[1] * u + q[1] * v,
    p[2] * u + q[2] * v,
  ]);
}

/** The turn that brings a view's middle to face us, as rows. */
export function turnOf({ lon, lat }: LonLat): [V3, V3, V3] {
  const [sl, cl] = [Math.sin(lon * RAD), Math.cos(lon * RAD)];
  const [sp, cp] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  return [
    [cl, 0, -sl],
    [-sp * sl, cp, -sp * cl],
    [cp * sl, sp, cp * cl],
  ];
}

export interface Spot {
  /** Pixels right of the globe's middle and down from it. */
  x: number;
  y: number;
  /** 1 facing us, 0 at the rim, below 0 round the back. */
  z: number;
}
export function project(view: View, at: LonLat): Spot {
  const p = toV3(at);
  const m = turnOf(view);
  const dot = (r: V3) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2];
  return { x: dot(m[0]) * view.r, y: -dot(m[1]) * view.r, z: dot(m[2]) };
}

/** The place under a point on the screen, or null off the edge of the globe. */
export function unproject(view: View, x: number, y: number): LonLat | null {
  const a = x / view.r;
  const b = -y / view.r;
  const d = a * a + b * b;
  if (d > 1) return null;
  const c = Math.sqrt(1 - d);
  const m = turnOf(view);
  return fromV3([
    m[0][0] * a + m[1][0] * b + m[2][0] * c,
    m[0][1] * a + m[1][1] * b + m[2][1] * c,
    m[0][2] * a + m[1][2] * b + m[2][2] * c,
  ]);
}

/**
 * The view of radius `r` that keeps the place at (x, y) where it is, so a
 * zoom goes to what's under the pointer. Near the rim there may be no such
 * view with north up, and then it zooms on the middle.
 */
export function zoomAt(view: View, r: number, x: number, y: number): View {
  const still = { ...view, r };
  const at = unproject(view, x, y);
  if (!at) return still;
  const a = x / r;
  const b = -y / r;
  const d = a * a + b * b;
  if (d > 0.8) return still;
  const c = Math.sqrt(1 - d);
  const tall = Math.hypot(b, c);
  const s = Math.sin(at.lat * RAD) / tall;
  if (Math.abs(s) > 1) return still;
  const tip = Math.atan2(b, c);
  const lat = (Math.asin(s) - tip) / RAD;
  const cos = Math.cos(at.lat * RAD);
  if (cos < 1e-3 || Math.abs(a / cos) > 1) return still;
  const lon = at.lon - Math.asin(a / cos) / RAD;
  // The other way round the ball: only take it if it's the one we're on.
  const next = { lon: wrap(lon), lat: clamp(lat, -MAX_LAT, MAX_LAT), r };
  const back = project(next, at);
  return back.z > 0 && Math.hypot(back.x - x, back.y - y) < 2 ? next : still;
}

export interface Room {
  /** How far from the globe's middle a place can be and still show. */
  x: number;
  y: number;
}
/**
 * The view that holds both places, no closer than `most`. Two that are nearly
 * opposite can't both face us, so it keeps the second, with the line to it
 * coming over the edge.
 */
export function holdBoth(
  a: LonLat,
  b: LonLat,
  room: Room,
  least: number,
  most: number,
): View {
  const w = angle(a, b);
  const reach = 65 * RAD;
  const mid = w > 2 * reach ? between(b, a, reach / w) : between(a, b, 0.5);
  const at = { lon: mid.lon, lat: clamp(mid.lat, -MAX_LAT, MAX_LAT) };
  let need = 0;
  for (const p of w > 2 * reach ? [b] : [a, b]) {
    const s = project({ ...at, r: 1 }, p);
    need = Math.max(need, Math.abs(s.x) / room.x, Math.abs(s.y) / room.y);
  }
  return { ...at, r: clamp(need > 0 ? 1 / need : most, least, most) };
}

/**
 * Part of the way from one view to another: turning at an even pace, and
 * further out in the middle of a long trip, so it's a flight and not a smear.
 */
export function flight(from: View, to: View, k: number, least: number): View {
  const turn = wrap(to.lon - from.lon);
  const far = angle(from, to);
  const low = Math.min(from.r, to.r);
  // How far out it takes to see both ends at once.
  const out = clamp(
    0.9 / Math.max(1e-6, Math.sin(Math.min(far, 1.5) / 2)),
    0,
    1e9,
  );
  const dip = clamp((low - Math.max(least, out * least)) / low, 0, 0.85);
  const r = Math.exp(
    Math.log(from.r) + (Math.log(to.r) - Math.log(from.r)) * k,
  );
  return {
    lon: from.lon + turn * k,
    lat: from.lat + (to.lat - from.lat) * k,
    r: Math.max(Math.min(least, r), r * (1 - dip * Math.sin(Math.PI * k))),
  };
}
