/**
 * What the border puzzles' builders share (build-good-neighbors.mjs,
 * build-state-lines.mjs and build-getting-warmer.mjs): the countries' shapes,
 * which pieces of a place are drawn, who shares an edge with whom, and shapes
 * simplified together so borders two places share still meet.
 */
/* --------------------------------------------------------------- geometry */

const RAD = Math.PI / 180;
const NEAR_KM = 500;
const EARTH_KM = 6371;

export function km(a, b) {
  const h =
    Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2 +
    Math.cos(a[1] * RAD) *
      Math.cos(b[1] * RAD) *
      Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Square km inside a ring, and its middle, on an equal-area projection. */
export function areaOf(ring) {
  let twice = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const [x0, y0] = [ring[i][0] * RAD, Math.sin(ring[i][1] * RAD)];
    const [x1, y1] = [ring[i + 1][0] * RAD, Math.sin(ring[i + 1][1] * RAD)];
    const cross = x0 * y1 - x1 * y0;
    twice += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  return {
    km2: (Math.abs(twice) / 2) * EARTH_KM * EARTH_KM,
    lon: twice ? cx / (3 * twice) / RAD : ring[0][0],
    lat: twice ? Math.asin(cy / (3 * twice)) / RAD : ring[0][1],
  };
}

export const polygonsOf = (geometry) =>
  (geometry.type === "MultiPolygon"
    ? geometry.coordinates
    : [geometry.coordinates]
  ).map((rings) => rings.map((ring) => ring.map(([x, y]) => [x, y])));

export const boxOf = (points) => {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
  }
  return b;
};

/* --------------------------------------------------------- the countries */

/** Natural Earth's own codes to ISO's. */
const CODES = { KOS: "UNK", PSX: "PSE", SDS: "SSD", SAH: "ESH" };

/** A Natural Earth feature's ISO code. */
export function codeOf(p) {
  const iso = p.ISO_A3_EH === "-99" ? p.ADM0_A3 : p.ISO_A3_EH;
  return CODES[p.ADM0_A3] ?? CODES[iso] ?? iso;
}

/** Parts Natural Earth draws on their own that belong to a round's country. */
const PART_OF = { HKG: "CHN", MAC: "CHN", ALA: "FIN" };

/**
 * Holes the US point of view leaves, filled from the disputed areas file the
 * way Natural Earth's own map has them.
 */
const HOLES = {
  Abyei: "SDN",
  "Siachen Glacier": "IND",
  "Ilemi Triangle": "KEN",
};

/** Every country's pieces, by code, from Natural Earth's two files. */
export function countryShapes(countries, disputed) {
  const shapes = new Map();
  const add = (code, geometry) => {
    const list = shapes.get(code) ?? [];
    for (const rings of polygonsOf(geometry))
      list.push({ rings, ...areaOf(rings[0]) });
    shapes.set(code, list);
  };
  for (const f of countries.features) {
    const code = codeOf(f.properties);
    add(PART_OF[code] ?? code, f.geometry);
  }
  for (const [name, code] of Object.entries(HOLES)) {
    const f = disputed.features.find((g) => g.properties.BRK_NAME === name);
    if (!f) throw new Error(`No ${name} in the disputed areas`);
    add(code, f.geometry);
  }
  // French Guiana is part of France there, and has its own neighbours here.
  const guiana = (p) => p.lon < -50 && p.lon > -56 && p.lat < 7 && p.lat > 1;
  const france = shapes.get("FRA");
  shapes.set("GUF", france.filter(guiana));
  shapes.set(
    "FRA",
    france.filter((p) => !guiana(p)),
  );
  return shapes;
}

/** The nearest two shorelines get, near enough for a 500 km rule. */
function gapKm(a, b) {
  const thin = (ring) => {
    const step = Math.max(1, Math.floor(ring.length / 160));
    return ring.filter((_, i) => i % step === 0);
  };
  let best = Infinity;
  const near = thin(b);
  for (const p of thin(a))
    for (const q of near) best = Math.min(best, km(p, q));
  return best;
}

/** A place's pieces as it's drawn: the mainland and what's near it, less any `skip` says. */
export function drawnPieces(pieces, skip) {
  const sorted = [...pieces].sort((a, b) => b.km2 - a.km2);
  const main = sorted[0];
  // Across the date line, carry on past 180 rather than coming back round.
  for (const p of sorted) {
    const turn =
      p.lon - main.lon > 180 ? -360 : main.lon - p.lon > 180 ? 360 : 0;
    if (!turn) continue;
    p.lon += turn;
    p.rings = p.rings.map((ring) => ring.map(([x, y]) => [x + turn, y]));
  }
  const allowed = sorted.filter((p) => !skip?.([p.lon, p.lat]));
  const big = allowed.filter((p) => p.km2 >= main.km2 * 0.05);
  // The smaller the island, the nearer it has to be: a speck far out (Cocos
  // Island, 300 miles off Costa Rica) only makes the country itself smaller.
  const reach = (p) => {
    const share = p.km2 / main.km2;
    return share < 0.0002
      ? 0
      : share < 0.001
        ? 100
        : share < 0.005
          ? 200
          : NEAR_KM;
  };
  return allowed.filter(
    (p) =>
      big.includes(p) ||
      big.some((b) => gapKm(p.rings[0], b.rings[0]) < reach(p)),
  );
}

/* --------------------------------------------------------- simplification */

const squeezeAt = (squeeze, lat) =>
  typeof squeeze === "function" ? squeeze(lat) : squeeze;

export const keyOf = ([x, y]) => `${x.toFixed(7)},${y.toFixed(7)}`;

/**
 * Douglas-Peucker with a tolerance that depends on where a point is, so a
 * neighbour's far coast costs a few points and the shared border keeps all it
 * needs. `squeeze` is what a degree of longitude is worth beside one of
 * latitude: a number for one round's own latitude, or a function of it for the
 * whole world.
 */
function simplify(points, tolAt, squeeze) {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const sx = squeezeAt(squeeze, (points[a][1] + points[b][1]) / 2);
    const [ax, ay] = [points[a][0] * sx, points[a][1]];
    const [dx, dy] = [points[b][0] * sx - ax, points[b][1] - ay];
    const len2 = dx * dx + dy * dy;
    let worst = 1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [points[i][0] * sx - ax, points[i][1] - ay];
      const t = len2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
      const off = Math.hypot(px - t * dx, py - t * dy) / tolAt(points[i]);
      if (off > worst) {
        worst = off;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    stack.push([a, at], [at, b]);
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplifies every ring, with borders two countries share simplified once. */
export function simplifyTogether(rings, tolAt, squeeze) {
  // Who runs through each point: where that changes, a border starts or ends.
  const who = new Map();
  rings.forEach(({ owner, points }) => {
    for (const p of points) {
      const k = keyOf(p);
      const set = who.get(k);
      if (!set) who.set(k, new Set([owner]));
      else set.add(owner);
    }
  });
  const name = (p) => [...who.get(keyOf(p))].sort().join("+");
  const done = new Map();
  const arc = (points) => {
    const [a, b] = [keyOf(points[0]), keyOf(points.at(-1))];
    const flip = a > b || (a === b && keyOf(points[1]) > keyOf(points.at(-2)));
    const way = flip ? [...points].reverse() : points;
    const id = `${keyOf(way[0])}|${keyOf(way[1])}|${keyOf(way.at(-1))}|${way.length}`;
    let out = done.get(id);
    if (!out) done.set(id, (out = simplify(way, tolAt, squeeze)));
    return flip ? [...out].reverse() : out;
  };
  return rings.map(({ points }) => {
    let open = points.slice(0, -1);
    const names = open.map(name);
    const nodes = [];
    open.forEach((_, i) => {
      const before = names[(i + names.length - 1) % names.length];
      const after = names[(i + 1) % names.length];
      if (names[i] !== before && names[i].length >= before.length)
        nodes.push(i);
      else if (names[i] !== after && names[i].length >= after.length)
        nodes.push(i);
    });
    if (nodes.length < 2) {
      // An island, or a country inside another: cut it at two far points.
      let first = 0;
      open.forEach((p, i) => {
        if (keyOf(p) < keyOf(open[first])) first = i;
      });
      open = [...open.slice(first), ...open.slice(0, first)];
      const sx = squeezeAt(squeeze, open[0][1]);
      let far = 0;
      let best = -1;
      open.forEach((p, i) => {
        const d = Math.hypot((p[0] - open[0][0]) * sx, p[1] - open[0][1]);
        if (d > best) [best, far] = [d, i];
      });
      if (far === 0) return [];
      const a = arc(open.slice(0, far + 1));
      const b = arc([...open.slice(far), open[0]]);
      return [...a, ...b.slice(1, -1)];
    }
    const out = [];
    nodes.forEach((from, i) => {
      const to = nodes[(i + 1) % nodes.length];
      const run =
        to > from
          ? open.slice(from, to + 1)
          : [...open.slice(from), ...open.slice(0, to + 1)];
      out.push(...arc(run).slice(0, -1));
    });
    return out;
  });
}

/* ------------------------------------------------------------- packing */

/** Google's polyline numbers, which downstream-core's unpackInts reads. */
function pack(ints) {
  let out = "";
  for (const n of ints) {
    let v = n < 0 ? ~(n << 1) : n << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>>= 5;
    }
    out += String.fromCharCode(v + 63);
  }
  return out;
}

export function packRing(points, scale) {
  const ints = [];
  let [x, y] = [0, 0];
  let last = "";
  let count = 0;
  for (const p of points) {
    const [nx, ny] = [Math.round(p[0] * scale), Math.round(p[1] * scale)];
    if (`${nx},${ny}` === last) continue;
    last = `${nx},${ny}`;
    ints.push(nx - x, ny - y);
    [x, y] = [nx, ny];
    count++;
  }
  return count >= 3 ? pack(ints) : null;
}

/** Every pair that shares an edge, with a point in the middle of what they share. */
export function sharedEdges(shapes) {
  const edges = new Map();
  for (const [code, pieces] of shapes)
    for (const { rings } of pieces)
      for (const ring of rings)
        for (let i = 0; i + 1 < ring.length; i++) {
          const [a, b] = [keyOf(ring[i]), keyOf(ring[i + 1])];
          if (a === b) continue;
          const k = a < b ? `${a}|${b}` : `${b}|${a}`;
          const at = edges.get(k);
          if (at) at.codes.add(code);
          else
            edges.set(k, {
              codes: new Set([code]),
              p: ring[i],
              q: ring[i + 1],
            });
        }
  const pairs = new Map();
  for (const { codes, p, q } of edges.values()) {
    if (codes.size < 2) continue;
    const list = [...codes].sort();
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const id = `${list[i]}-${list[j]}`;
        const at = pairs.get(id) ?? { km: 0, x: 0, y: 0 };
        const d = km(p, q);
        at.km += d;
        at.x += d * (p[0] + q[0]) * 0.5;
        at.y += d * (p[1] + q[1]) * 0.5;
        pairs.set(id, at);
      }
  }
  return pairs;
}

/** mulberry32: the same order every time it's built. */
export function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The middle of a place as it's drawn, and its square km. */
export function middleOf(pieces) {
  const sum = pieces.reduce(
    (s, p) => ({
      a: s.a + p.km2,
      x: s.x + p.km2 * p.lon,
      y: s.y + p.km2 * p.lat,
    }),
    { a: 0, x: 0, y: 0 },
  );
  let lon = sum.x / sum.a;
  if (lon > 180) lon -= 360;
  return { lon, lat: sum.y / sum.a, km2: sum.a };
}

/** Sorts what `c` touches clockwise from the north, by where each border runs. */
export function clockwise(pairs, c, drawn) {
  const box = boxOf(drawn.get(c).flatMap((p) => p.rings[0]));
  const sx = Math.cos(((box[1] + box[3]) / 2) * RAD);
  const { lon, lat } = middleOf(drawn.get(c));
  const bearing = (n) => {
    const at = pairs.get([c, n].sort().join("-"));
    let x = at.x / at.km;
    if (x < box[0] - 180) x += 360;
    const cx = lon < box[0] - 1 ? lon + 360 : lon;
    const a = Math.atan2((x - cx) * sx, at.y / at.km - lat);
    return a < 0 ? a + 2 * Math.PI : a;
  };
  return (a, b) => bearing(a) - bearing(b);
}

/**
 * One round's shapes as the page reads them (good-neighbors-core.ts,
 * PackedShape): `c` itself and each of `all` round it. `water` is rings of
 * lakes to lay over the land, which the relief hasn't got.
 */
export function drawRound(c, all, drawn, water = []) {
  const { lon } = middleOf(drawn.get(c));
  const pieces = drawn.get(c);
  const box = boxOf(pieces.flatMap((p) => p.rings[0]));
  // Equal scales both ways at the country's own latitude.
  const lat0 = (box[1] + box[3]) / 2;
  const sx = Math.cos(lat0 * RAD);
  const extent = Math.max((box[2] - box[0]) * sx, box[3] - box[1]);
  const base = extent / 560;
  const tolAt = ([x, y]) => {
    const dx = Math.max(box[0] - x, 0, x - box[2]) * sx;
    const dy = Math.max(box[1] - y, 0, y - box[3]);
    return base * (1 + Math.min(60, (Math.hypot(dx, dy) / extent) * 26));
  };

  // A neighbour the other side of the date line from here comes with it.
  const turnOf = (n) => {
    const d = middleOf(drawn.get(n)).lon - (lon < box[0] ? lon + 360 : lon);
    return d > 180 ? -360 : d < -180 ? 360 : 0;
  };
  const owners = [c, ...all];
  const rings = owners.flatMap((o) => {
    const turn = o === c ? 0 : turnOf(o);
    return drawn.get(o).flatMap((p) =>
      p.rings.map((points) => ({
        owner: o,
        points: turn ? points.map(([x, y]) => [x + turn, y]) : points,
      })),
    );
  });
  const simple = simplifyTogether(rings, tolAt, sx);
  const scale = Math.min(1e5, Math.max(100, Math.ceil(3 / base)));
  const packed = new Map(owners.map((o) => [o, []]));
  rings.forEach(({ owner }, i) => {
    const points = simple[i];
    if (points.length < 3) return;
    // Specks nobody could see at this size, unless it's all there is.
    const b = boxOf(points);
    const size = Math.max((b[2] - b[0]) * sx, b[3] - b[1]);
    if (size < 2.4 * tolAt([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])) {
      if (packed.get(owner).length || drawn.get(owner).length > 1) return;
    }
    const s = packRing(points, scale);
    if (s) packed.get(owner).push(s);
  });

  // Too small to have a shape at this size (Vatican City in Italy): a speck
  // where it is, which the page marks.
  for (const o of all) {
    if (packed.get(o).length) continue;
    const { lon: x, lat: y } = middleOf(drawn.get(o));
    const d = 1 / scale;
    const speck = [
      [x, y + d],
      [x + d, y - d],
      [x - d, y - d],
    ];
    packed.get(o).push(packRing(speck, scale));
  }

  // Lakes big enough to see, near enough to be on the screen.
  const lakes = [];
  for (const ring of water) {
    const b = boxOf(ring);
    if (
      b[2] < box[0] - (extent / sx) * 1.4 ||
      b[0] > box[2] + (extent / sx) * 1.4 ||
      b[3] < box[1] - extent * 1.4 ||
      b[1] > box[3] + extent * 1.4 ||
      Math.max((b[2] - b[0]) * sx, b[3] - b[1]) < extent / 30
    )
      continue;
    const s = packRing(simplify(ring, tolAt, sx), scale);
    if (s) lakes.push(s);
  }

  return {
    scale,
    lat: Number(lat0.toFixed(2)),
    box: box.map((v) => Number(v.toFixed(3))),
    own: packed.get(c),
    near: Object.fromEntries(all.map((n) => [n, packed.get(n)])),
    ...(lakes.length && { water: lakes }),
  };
}
