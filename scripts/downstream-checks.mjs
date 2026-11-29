/**
 * Downstream's automatic checks (scripts/build-downstream.mjs). The audit of
 * the first 16 rounds (2026-11-28) checked each route by hand against
 * sources the builder didn't use; these run the same checks on every round,
 * so a new round that can't be confirmed is left out:
 *
 *  - Gauges: the USGS stream gauges on the route (NLDI navigation/DM/nwissite),
 *    whose names USGS field offices wrote, must agree with the waters on the
 *    card and their order, and confirm every long stretch.
 *  - Names: every water on the card must be the current official GNIS name
 *    for its GNIS ID (the national file, 2026), of a water class.
 *  - The spot: within reach of its named place's GNIS point, named by the
 *    side it's on when it's off a summit or a pass, and where Wikipedia
 *    (through Wikidata) puts the place too.
 *  - The ends: a route to the sea ends on the coast, never on the Great
 *    Lakes, in Canada or in Mexico, and every vertex is in the lower 48; a
 *    closed basin ends in a lake a source calls endorheic.
 *  - Divides: points 200 m round the drop reach the same end, and where they
 *    don't all fall in its catchment, the NLDI's raindrop trace (the 30 m flow
 *    direction grid) must reach the same stream as the catchment.
 *
 * The pure parts are tested in downstream-checks.test.mjs.
 */

const R = 6371.0088;
const rad = Math.PI / 180;

export function km(a, b) {
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, in degrees. */
export function bearing(a, b) {
  const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad);
  const x =
    Math.cos(a[1] * rad) * Math.sin(b[1] * rad) -
    Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

const POINTS = [
  "north",
  "northeast",
  "east",
  "southeast",
  "south",
  "southwest",
  "west",
  "northwest",
];
/** The 8-point compass word for a bearing. */
export const compass = (deg) => POINTS[Math.round(deg / 45) % 8];

/** A point `dist` km from `p` on bearing `deg`. */
export function offset(p, deg, dist) {
  const dy = (Math.cos(deg * rad) * dist) / 110.57;
  const dx = (Math.sin(deg * rad) * dist) / (111.32 * Math.cos(p[1] * rad));
  return [
    Math.round((p[0] + dx) * 1e5) / 1e5,
    Math.round((p[1] + dy) * 1e5) / 1e5,
  ];
}

/**
 * The ways down from a pass. `h` is a square grid of heights in metres, rows
 * from south to north and columns from west to east, `step` km apart, with
 * the pass's GNIS point in the middle. Each side the ground falls away to
 * (lower than the middle at half of `dist` out) gets the steepest path down
 * from the middle into it, cell by cell to the lowest neighbour, until it's
 * `dist` km out or reaches a hollow. Returns each path's end as grid offsets
 * from the middle, its height, how far it fell and its bearing.
 */
export function descents(h, step, dist = 0.6) {
  const n = h.length;
  const c = (n - 1) / 2;
  const at = (i, j) => (Number.isFinite(h[i]?.[j]) ? h[i][j] : Infinity);
  const top = at(c, c);
  const deg = (i, j) => (Math.atan2(j - c, i - c) / rad + 360) % 360;
  const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const ringR = Math.max(1, Math.round(dist / 2 / step));
  const ring = Array.from({ length: 16 }, (_, k) => {
    const d = k * 22.5;
    return {
      d,
      h: at(
        Math.round(c + ringR * Math.cos(d * rad)),
        Math.round(c + ringR * Math.sin(d * rad)),
      ),
    };
  });
  const down = ring.map((r) => r.h < top - 3);
  if (down.every(Boolean) || !down.some(Boolean)) return [];
  // Runs of falling directions round the circle, each a side.
  const start = down.findIndex((d, k) => !d && down[(k + 1) % 16]);
  const lobes = [];
  for (let k = 1; k <= 16; k++) {
    const r = ring[(start + k) % 16];
    if (down[(start + k) % 16]) {
      if (!down[(start + k - 1) % 16]) lobes.push([]);
      lobes.at(-1).push(r);
    }
  }
  const reach = dist / step;
  return lobes.map((lobe) => {
    const axis = lobe.reduce((a, b) => (b.h < a.h ? b : a)).d;
    // Out along the side's lowest direction until the ground is below the
    // pass (its GNIS point can sit a little off the saddle), then down.
    let [i, j] = [c, c];
    for (let r = 1; r <= ringR; r++) {
      [i, j] = [
        Math.round(c + r * Math.cos(axis * rad)),
        Math.round(c + r * Math.sin(axis * rad)),
      ];
      if (at(i, j) < top) break;
    }
    for (;;) {
      if (Math.hypot(i - c, j - c) >= reach) break;
      let best = null;
      for (const [di, dj] of [
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
      ]) {
        const [a, b] = [i + di, j + dj];
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        if (!(at(a, b) < at(i, j))) continue;
        if (off(deg(a, b), axis) > 90) continue;
        if (!best || at(a, b) < at(...best)) best = [a, b];
      }
      if (!best) break;
      [i, j] = best;
    }
    return {
      di: i - c,
      dj: j - c,
      km: Math.hypot(i - c, j - c) * step,
      height: at(i, j),
      fall: top - at(i, j),
      bearing: deg(i, j),
    };
  });
}

/* ------------------------------------------------------------ polygons */

/** Even-odd point in polygon over every ring of a (Multi)Polygon. */
export function inPolygon(geom, p) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  let inside = false;
  for (const poly of polys)
    for (const ring of poly)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (
          yi > p[1] !== yj > p[1] &&
          p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi
        )
          inside = !inside;
      }
  return inside;
}

/** Km from p to the nearest point of a segment, on a local flat projection. */
function segKm(p, a, b) {
  const kx = 111.32 * Math.cos(p[1] * rad);
  const ky = 110.57;
  const ax = (a[0] - p[0]) * kx;
  const ay = (a[1] - p[1]) * ky;
  const bx = (b[0] - p[0]) * kx;
  const by = (b[1] - p[1]) * ky;
  const dx = bx - ax;
  const dy = by - ay;
  const L = dx * dx + dy * dy;
  const t = L > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/**
 * A grid of line segments for fast "how far to the nearest line" queries:
 * the coast, the borders, the Great Lakes' shores.
 */
export function segmentIndex(lines, cell = 0.5) {
  const grid = new Map();
  const add = (a, b) => {
    const x0 = Math.floor(Math.min(a[0], b[0]) / cell);
    const x1 = Math.floor(Math.max(a[0], b[0]) / cell);
    const y0 = Math.floor(Math.min(a[1], b[1]) / cell);
    const y1 = Math.floor(Math.max(a[1], b[1]) / cell);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const k = `${x}:${y}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push([a, b]);
      }
  };
  for (const line of lines)
    for (let i = 1; i < line.length; i++) add(line[i - 1], line[i]);
  return {
    /** Km to the nearest segment, or Infinity past `within` cells. */
    near(p, within = 1) {
      const cx = Math.floor(p[0] / cell);
      const cy = Math.floor(p[1] / cell);
      let best = Infinity;
      for (let x = cx - within; x <= cx + within; x++)
        for (let y = cy - within; y <= cy + within; y++)
          for (const [a, b] of grid.get(`${x}:${y}`) ?? [])
            best = Math.min(best, segKm(p, a, b));
      return best;
    },
  };
}

/** The outer rings of a (Multi)Polygon as lines. */
export const ringsOf = (geom) =>
  (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates).flatMap(
    (poly) => poly,
  );

/* ------------------------------------------------------------ gauges */

const ABBR = {
  R: "RIVER",
  RV: "RIVER",
  RIV: "RIVER",
  C: "CREEK",
  CR: "CREEK",
  CRK: "CREEK",
  CK: "CREEK",
  FK: "FORK",
  FRK: "FORK",
  BR: "BRANCH",
  BRN: "BRANCH",
  LK: "LAKE",
  RES: "RESERVOIR",
  RESV: "RESERVOIR",
  RSVR: "RESERVOIR",
  CNL: "CANAL",
  CAN: "CANAL",
  SL: "SLOUGH",
  SLU: "SLOUGH",
  BYU: "BAYOU",
  BAY: "BAY",
  HBR: "HARBOR",
  N: "NORTH",
  S: "SOUTH",
  E: "EAST",
  W: "WEST",
  M: "MIDDLE",
  MID: "MIDDLE",
  L: "LITTLE",
  LT: "LITTLE",
  LTL: "LITTLE",
  LIT: "LITTLE",
  BG: "BIG",
  GR: "GRAND",
  ST: "SAINT",
  STE: "SAINTE",
  MT: "MOUNT",
  MTN: "MOUNTAIN",
  FT: "FORT",
  PT: "POINT",
  SPGS: "SPRINGS",
  SPG: "SPRING",
};
const FORKS = {
  NF: ["NORTH", "FORK"],
  SF: ["SOUTH", "FORK"],
  EF: ["EAST", "FORK"],
  WF: ["WEST", "FORK"],
  MF: ["MIDDLE", "FORK"],
  NB: ["NORTH", "BRANCH"],
  SB: ["SOUTH", "BRANCH"],
  EB: ["EAST", "BRANCH"],
  WB: ["WEST", "BRANCH"],
  MB: ["MIDDLE", "BRANCH"],
};
// Where a gauge's water name ends and its place begins.
const STOP = new Set([
  "AT",
  "NR",
  "NEAR",
  "BL",
  "BLW",
  "BELOW",
  "AB",
  "ABV",
  "ABOVE",
  "IN",
  "ON",
  "UPSTREAM",
  "DOWNSTREAM",
  "US",
  "DS",
  "SITE",
  "INFLOW",
  "OUTFLOW",
  "OUTLET",
  "INLET",
  "MOUTH",
  "@",
  "NO",
  "UPPER",
  "LOWER",
  "TRIB",
  "TRIBUTARY",
  "BETWEEN",
  "BTWN",
  "OPPOSITE",
  "OPP",
  "OFF",
  "BY",
  "THRU",
  "THROUGH",
  "FROM",
  "TO",
  "AT/NR",
  "AB.",
  "BL.",
]);

/** Upper case words with abbreviations spelled out, for comparing names. */
export function words(name) {
  const raw = name
    .toUpperCase()
    .replace(/\bST\.\s*/g, "ST ")
    .replace(/[.'’`]/g, "")
    .replace(/[^A-Z0-9@/&-]+/g, " ")
    .replace(/-/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    // "N F", "S FK", "N BR": a fork or branch written in two pieces.
    if (
      /^[NSEWM]$/.test(t) &&
      /^(F|FK|FORK|B|BR|BRANCH)$/.test(raw[i + 1] ?? "")
    ) {
      out.push(ABBR[t], /^B/.test(raw[i + 1]) ? "BRANCH" : "FORK");
      i++;
      continue;
    }
    if (FORKS[t]) out.push(...FORKS[t]);
    else out.push(ABBR[t] ?? t);
  }
  return out;
}

const norm = (name) => words(name).join(" ");

/**
 * The water a gauge's name is about: "SF AMERICAN R NR PLACERVILLE CA" is
 * "SOUTH FORK AMERICAN RIVER". Null for a tributary ("UNNAMED TRIB TO ..."),
 * a well, a canal intake or anything else that isn't a water's own name.
 */
export function gaugeWater(name) {
  if (!name) return null;
  const raw = name
    .toUpperCase()
    .replace(/,.*$/, "")
    .replace(/\(.*?\)/g, " ");
  const w = words(raw);
  const out = [];
  for (const t of w) {
    if (STOP.has(t) || /^\d/.test(t)) break;
    out.push(t);
  }
  // A tributary, a well, a pipe or a hatchery isn't the water itself.
  if (
    !out.length ||
    /\b(UNNAMED|WELL|DRAIN|DITCH|OUTFALL|SEWER|STP|WWTP|EFFLUENT|INTAKE|HATCHERY|TANK|DIVERSION|DIV|PIPE|PIPELINE)\b/.test(
      out.join(" "),
    ) ||
    /^(UNNAMED|TRIB)/.test(w[0] ?? "")
  )
    return null;
  // A name has to say what kind of water it is.
  if (
    !out.some((t) =>
      /^(RIVER|CREEK|FORK|BRANCH|LAKE|RESERVOIR|CANAL|SLOUGH|BAYOU|BROOK|RUN|KILL|WASH|POND|CHANNEL|BAY|SOUND|HARBOR|INLET|STREAM|FLOWAGE|PASS|CUT|DRAW|ARROYO)$/.test(
        t,
      ),
    )
  )
    return null;
  return out.join(" ");
}

/** Whether two normalized names are the same water ("LAKE SAMMAMISH" and "SAMMAMISH LAKE"). */
export function sameWater(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const sa = a.split(" ").sort().join(" ");
  const sb = b.split(" ").sort().join(" ");
  return sa === sb && /\b(LAKE|RESERVOIR|POND)\b/.test(a);
}

/**
 * Checks the waters on the card against the gauges on the route.
 *
 * `stretches` is the card's waters as [{ name, from, to }] in km down the
 * route; `gauges` is [{ id, name, at }] with `at` the gauge's km down the
 * route. A gauge confirms the water it sits in when its name is that water's;
 * it contradicts the card when its name is another water on the card that
 * the route isn't in there (more than `slack` km from that water's stretch,
 * since a gauge at a confluence is often filed on the stream below it).
 * Every stream stretch of `needKm` or more, and the last river, must be
 * confirmed by at least one gauge.
 */
export function gaugeCheck(
  stretches,
  gauges,
  { slack = 12, needKm = 30, last } = {},
) {
  const S = stretches.map((s) => ({ ...s, n: norm(s.name), seen: [] }));
  const problems = [];
  let matched = 0;
  for (const g of gauges) {
    const gw = gaugeWater(g.name);
    if (!gw) continue;
    const here = S.find((s) => g.at >= s.from - 0.05 && g.at <= s.to + 0.05);
    const same = S.filter((s) => sameWater(s.n, gw));
    if (!same.length) continue;
    matched++;
    if (here && same.includes(here)) {
      here.seen.push(g);
      continue;
    }
    // A reservoir's gauge sits at its dam and one "near mouth" at the
    // confluence, which NHDPlus can put a few miles from where the card
    // changes name.
    const loose =
      /\b(LAKE|RESERVOIR|POND)\b/.test(gw) ||
      /\b(MOUTH|CONFLUENCE|DAM)\b/.test(g.name.toUpperCase());
    const reach = loose ? slack * 2.5 : slack;
    const near = same.some(
      (s) => g.at >= s.from - reach && g.at <= s.to + reach,
    );
    if (near) {
      same[0].seen.push(g);
      continue;
    }
    // NHDPlus runs a river's name through its reservoirs, so a lake's gauge
    // on a stretch the card calls the river only confirms, never contradicts.
    if (/\b(LAKE|RESERVOIR|POND)\b/.test(gw)) continue;
    // And the river's own gauge in its reservoir (or just below the dam)
    // confirms the river the card has on either side of the lake, or of a
    // chain of lakes on it (Truman Reservoir, Lake of the Ozarks, the Osage).
    const isLk = (x) => x && /\b(LAKE|RESERVOIR|POND)\b/.test(x.n);
    if (isLk(here)) {
      let a = S.indexOf(here);
      let z = a;
      while (isLk(S[a - 1])) a--;
      while (isLk(S[z + 1])) z++;
      const side = [S[a - 1], S[z + 1]].find((x) => x && same.includes(x));
      if (side) {
        side.seen.push(g);
        continue;
      }
    }
    problems.push(
      `gauge ${g.id} "${g.name}" at ${g.at.toFixed(1)} km names ${same[0].name}, but the card has ${here?.name ?? "nothing"} there`,
    );
  }
  // Coverage by name, since a river can come back after a lake.
  const byName = new Map();
  for (const s of S) {
    const t = byName.get(s.name) ?? { len: 0, seen: 0, n: s.n };
    t.len += s.to - s.from;
    t.seen += s.seen.length;
    byName.set(s.name, t);
  }
  for (const [name, t] of byName) {
    const isLake =
      /\b(LAKE|RESERVOIR|POND|SOUND|BAY)\b/.test(t.n) &&
      !/\b(RIVER|CREEK|CANAL|FORK)\b/.test(t.n);
    if (isLake) continue;
    const must = t.len >= needKm || (last && name === last && t.len >= 5);
    if (must && !t.seen)
      problems.push(
        `no gauge confirms ${name} (${t.len.toFixed(0)} km of the route)`,
      );
  }
  return {
    problems,
    matched,
    confirmed: S.filter((s) => s.seen.length).map((s) => s.name),
  };
}

/* ------------------------------------------------------------ names */

/** GNIS classes a water on the card can have. */
export const WATER_CLASSES = new Set([
  "Stream",
  "Lake",
  "Reservoir",
  "Canal",
  "Bay",
  "Channel",
  "Gut",
  "Swamp",
  "Sea",
  "Rapids",
  "Falls",
]);

/**
 * Checks a water's name against GNIS: the ID must be current, of a water
 * class, and its official name the card's. Returns the name to show (GNIS's,
 * when NHDPlus V2 carries an older one) and any problem.
 */
export function nameCheck(name, id, gnis, { end, byName } = {}) {
  if (!id) return { name, problem: `${name} has no GNIS ID` };
  const f = gnis.get(Number(id));
  if (!f) {
    // GNIS has renumbered a few features since NHDPlus V2. The same name, a
    // water, with its GNIS point (a stream's mouth) by where this one ends on
    // the route, is the same feature.
    const same = (byName?.get(name) ?? [])
      .filter((g) => WATER_CLASSES.has(g.cls))
      .map((g) => ({ g, d: end ? km([g.lon, g.lat], end) : Infinity }))
      .sort((a, b) => a.d - b.d)[0];
    if (same && same.d < 15)
      return {
        name,
        feature: same.g,
        renamed: `${name}'s GNIS ID ${id} is now ${same.g.id}, ${same.d.toFixed(1)} km from where it ends on the route`,
      };
    return {
      name,
      problem: `${name}'s GNIS ID ${id} isn't in the current GNIS file`,
    };
  }
  if (!WATER_CLASSES.has(f.cls))
    return {
      name,
      problem: `${name}'s GNIS ID ${id} is a ${f.cls}, not a water`,
    };
  if (f.name !== name)
    return {
      name: f.name,
      feature: f,
      renamed: `${name} is ${f.name} in GNIS (${id})`,
    };
  return { name, feature: f };
}

/**
 * A stream's GNIS point is its mouth, so the card's stretch of it has to end
 * there: within 8 km of where the route leaves it for the next stream, or of
 * the lake it runs into (a mouth drowned under a reservoir). The last stream
 * only has to pass within 30 km of it, since the route goes on to the sea's
 * edge down a pass or a bay (`last` is its path). A stream NHDPlus gave
 * another stream's GNIS ID ("North Fork" with an ID in another state), or a
 * drowned fork a reservoir's path is named for, ends far from it.
 */
export function mouthCheck({ name, feature, end, last, lake }) {
  const pt = [feature.lon, feature.lat];
  if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !pt[0])
    return `${name} has no GNIS point (GNIS ${feature.id})`;
  const limit = last ? 30 : 8;
  const near = last ?? [end, ...(lake ?? [])];
  const d = Math.min(...near.map((c) => km(pt, c)));
  if (d <= limit) return null;
  return `${name} ends ${d.toFixed(1)} km from its GNIS mouth (GNIS ${feature.id}), more than ${limit}`;
}

/* ------------------------------------------------------------ the spot */

/**
 * Checks a spot against its GNIS feature: how far the drop is from the
 * feature's point, and whether the name says which side it's on. Summits and
 * passes always name a side (the point itself is on a divide); a town or a
 * lake is the spot itself when the drop is close enough to be in it.
 */
export function spotCheck({ place, kind, drop, gnis, wd }) {
  const problems = [];
  const d = km(gnis.pt, drop);
  const side =
    /, (north|northeast|east|southeast|south|southwest|west|northwest) (side|face)$/.exec(
      place,
    );
  if (!place.startsWith(gnis.name))
    problems.push(`"${place}" doesn't start with GNIS's name "${gnis.name}"`);
  if (kind === "summit" || kind === "pass") {
    if (!side) problems.push(`${place} is off a ${kind} but names no side`);
    else {
      // The side named has to be within a sector and a half of the way the
      // drop really lies ("east side" for a drop to the east-northeast).
      const deg = bearing(gnis.pt, drop);
      const named = POINTS.indexOf(side[1]) * 45;
      const off = Math.abs(((deg - named + 540) % 360) - 180);
      if (off > 67.5)
        problems.push(
          `${place} is ${compass(deg)} of the ${kind}, not ${side[1]}`,
        );
    }
    if (d < 0.25 || d > 1.6)
      problems.push(`the drop is ${d.toFixed(2)} km from the ${kind}`);
  } else {
    const reach = { town: 2, valley: 1 }[kind] ?? 0.5;
    if (d > reach && !side)
      problems.push(
        `the drop is ${d.toFixed(2)} km from ${gnis.name}'s GNIS point`,
      );
  }
  // Wikipedia's coordinates, a second source for where the place is.
  if (wd) {
    const w = km(wd, gnis.pt);
    // A long reservoir's two points can be miles apart and still the lake.
    const reach = { summit: 1.5, pass: 2, town: 6, lake: 10 }[kind] ?? 3;
    if (w > reach)
      problems.push(
        `Wikipedia puts ${gnis.name} ${w.toFixed(1)} km from GNIS's point`,
      );
  }
  return { problems, km: d };
}
