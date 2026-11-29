#!/usr/bin/env node
/**
 * Builds the rounds for Downstream, the daily raindrop puzzle at
 * /hobbies/downstream/: a drop lands on a real spot, and you guess where it
 * reaches the sea (or that it never does).
 *
 *   npm run build:downstream            build src/lib/hobbies/downstream.json
 *                                        (today's drops) and
 *                                        downstream-more.json (More drops)
 *   npm run build:downstream -- --report also write docs/downstream-data.md
 *   npm run build:downstream -- --check  check every round, write nothing
 *   npm run build:downstream -- --probe -121.39,47.39
 *                                        print the route and checks from a spot
 *   npm run build:downstream -- --spots screen
 *   npm run build:downstream -- --spots route 400
 *   npm run build:downstream -- --spots assign --daily 180 --more 1000
 *                                        find new spots (GNIS and Wikidata),
 *                                        build and check them, and append the
 *                                        keepers to scripts/downstream-spots.json
 *
 * What it fetches, all public domain (US government works, Natural Earth,
 * Wikidata's CC0):
 *
 *  - USGS NLDI (api.water.usgs.gov/nldi): the NHDPlus V2 catchment under the
 *    spot (comid/position), the downstream main stem with its flowlines
 *    (navigation/DM/flowlines) to the coast or to a closed basin, the USGS
 *    gauges along it (navigation/DM/nwissite) and the raindrop trace on the
 *    30 m flow direction grid (processes/nldi-flowtrace).
 *  - USGS wmadata geoserver (nhdflowline_network, nhdwaterbody, nhdarea,
 *    catchmentsp): each flowline's GNIS name and ID, length, hydrologic
 *    sequence and terminal flag, and the waterbody (lake or reservoir) it
 *    runs through.
 *  - USGS NHD high resolution (hydro.nationalmap.gov/arcgis/rest/services/nhd):
 *    GNIS names for the lakes and channels NHDPlus V2 leaves unnamed (Lake
 *    Seminole, the Lake Washington Ship Canal).
 *  - The USGS GNIS national file (DomesticNames_National_Text.zip): every
 *    name on the card, checked against its current official name and ID.
 *  - USGS EPQS (epqs.nationalmap.gov), 3DEP: the height of the spot.
 *  - Wikidata (query.wikidata.org): which GNIS features have an English
 *    Wikipedia article (the new spots), where Wikipedia puts them, and the
 *    mouth each last river ends in (P403).
 *  - Natural Earth 1:10m lakes and its North America supplement, coastline,
 *    marine areas, states and borders: the lakes the pixel map draws (its
 *    relief tiles have no inland water), each closed basin's outline, and
 *    the checks on where a route ends.
 *
 * Every response is cached in ~/.cache/puzzles/downstream/ (or
 * $DOWNSTREAM_CACHE), outside the repo, so a rebuild is offline
 * (scripts/downstream-fetch.mjs).
 *
 * Accuracy rules (docs/hobbies.md#reference-implementation-downstream has the
 * checks behind every round, and scripts/downstream-checks.mjs runs them):
 *
 *  - The route is NHDPlus's downstream main path, never drawn by hand. A
 *    route with a gap in it, a canal it can't explain, or one that leaves
 *    the US fails the build.
 *  - Names are NHDPlus's GNIS names. A flowline it leaves unnamed takes its
 *    lake's name, or the NHD high-resolution name at that spot. A name
 *    NHDPlus gets wrong is fixed in RENAMES with the reason beside it, and
 *    the log lists every name that didn't come straight from NHDPlus. Every
 *    name has to be GNIS's current one for its ID.
 *  - The USGS gauges on the route have to agree with the waters and their
 *    order, and confirm every long stretch.
 *  - A closed basin's route stops where it enters its lake, and the round
 *    says which source calls the lake endorheic.
 *  - Lengths are NHDPlus's own flowline lengths (LENGTHKM), which follow the
 *    river's bends at 1:100,000. The docs compare the first rounds with
 *    published figures.
 *
 * A round that fails a check is left out of a new batch, and a round already
 * in a set that fails one stops the build, so nothing ships unconfirmed.
 */
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE, get, getPost, postJson, fetched } from "./downstream-fetch.mjs";
import {
  compass,
  descents,
  gaugeCheck,
  inPolygon,
  mouthCheck,
  nameCheck,
  offset,
  ringsOf,
  segmentIndex,
  spotCheck,
} from "./downstream-checks.mjs";
import { candidates, gnisFile } from "./downstream-spots.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "src", "lib", "hobbies", "downstream.json");
const OUT_MORE = join(root, "src", "lib", "hobbies", "downstream-more.json");
const SPOTS = join(root, "scripts", "downstream-spots.json");

const NLDI = "https://api.water.usgs.gov/nldi/linked-data";
const WFS =
  "https://api.water.usgs.gov/geoserver/wmadata/ows?service=WFS&version=1.0.0&request=GetFeature&outputFormat=application/json";
const NHD_HR =
  "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer";
const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/";
const FL_PROPS =
  "comid,gnis_name,gnis_id,lengthkm,hydroseq,terminalfl,terminalpa,ftype,wbareacomi,pathlength,divergence,streamorde";

/* ------------------------------------------------------------ geometry */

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

/** Douglas-Peucker in km, the tolerance by distance down the path. */
function simplify(pts, tol, keep) {
  const n = pts.length;
  const mark = new Uint8Array(n);
  mark[0] = mark[n - 1] = 1;
  for (const k of keep) mark[k] = 1;
  const xy = pts.map((p) => [
    p.c[0] * 111.32 * Math.cos(p.c[1] * rad),
    p.c[1] * 110.57,
  ]);
  const idx = [];
  for (let i = 0; i < n; i++) if (mark[i]) idx.push(i);
  const stack = [];
  for (let i = 1; i < idx.length; i++) stack.push([idx[i - 1], idx[i]]);
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a < 2) continue;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const L = Math.hypot(bx - ax, by - ay) || 1e-9;
    let worst = -1;
    let wd = 0;
    for (let i = a + 1; i < b; i++) {
      const d =
        Math.abs((bx - ax) * (ay - xy[i][1]) - (ax - xy[i][0]) * (by - ay)) / L;
      const r = d / tol(pts[i].km);
      if (r > wd) {
        wd = r;
        worst = i;
      }
    }
    if (wd > 1) {
      mark[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (mark[i]) out.push(i);
  return out;
}

/** Ring simplification for lakes, in km. */
function simplifyRing(ring, tolKm) {
  if (ring.length < 5) return ring;
  let far = 0;
  ring.forEach((c, i) => {
    if (km(c, ring[0]) > km(ring[far], ring[0])) far = i;
  });
  const keep = simplify(
    ring.map((c) => ({ c, km: 0 })),
    () => tolKm,
    [far],
  );
  return keep.map((i) => ring[i]);
}

/* ------------------------------------------------------------ NHDPlus */

const ftypeOf = (code) =>
  ({ 390: "LakePond", 436: "Reservoir", 466: "SwampMarsh", 493: "Estuary" })[
    code
  ] ?? String(code);

// ArcGIS answers in the case the fields were asked in, or its own.
const attr = (a, k) => a[k.toUpperCase()] ?? a[k.toLowerCase()];

/**
 * The NHD high-resolution GNIS name of the lake under a point, if any, or
 * within `m` metres of it (a narrow lake the 1:100,000 route runs beside).
 */
async function hrLake(c, m = 0) {
  const near = m ? `&distance=${m}&units=esriSRUnit_Meter` : "";
  const res = await get(
    `${NHD_HR}/12/query?geometry=${c[0]},${c[1]}&geometryType=esriGeometryPoint&inSR=4326${near}&spatialRel=esriSpatialRelIntersects&outFields=gnis_name,gnis_id,ftype,areasqkm&returnGeometry=false&f=json`,
  );
  const f = (res.features || [])
    .map((x) => x.attributes)
    .filter((a) => (attr(a, "gnis_name") || "").trim())
    .sort((a, b) => attr(b, "areasqkm") - attr(a, "areasqkm"))[0];
  return f
    ? {
        name: attr(f, "gnis_name").trim(),
        id: Number(attr(f, "gnis_id")) || null,
        ftype: ftypeOf(attr(f, "ftype")),
      }
    : null;
}

/** The NHD high-resolution GNIS name of the channel within 60 m of a point. */
async function hrChannel(c) {
  const res = await get(
    `${NHD_HR}/6/query?geometry=${c[0]},${c[1]}&geometryType=esriGeometryPoint&inSR=4326&distance=60&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=gnis_name,gnis_id&returnGeometry=false&f=json`,
  );
  const named = (res.features || [])
    .map((x) => ({
      name: (attr(x.attributes, "gnis_name") || "").trim(),
      id: Number(attr(x.attributes, "gnis_id")) || null,
    }))
    .filter((x) => x.name);
  const names = new Set(named.map((x) => x.name));
  return names.size === 1 ? named[0] : null;
}

/** 3DEP's height at a point, in metres (EPQS). */
async function heightAt([lon, lat]) {
  const h = await get(
    `https://epqs.nationalmap.gov/v1/json?x=${lon}&y=${lat}&units=Meters&wkid=4326&includeDate=false`,
  );
  return Number(h.value);
}

const DEM =
  "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples";

/**
 * The ways down from a pass's GNIS point, on a 1.2 km grid of 3DEP heights
 * 60 m apart, each with the point where its steepest path down ends.
 */
async function passDescents(pt) {
  const n = 21;
  const step = 0.06;
  const c = (n - 1) / 2;
  const grid = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      grid.push([
        +(
          pt[0] +
          ((j - c) * step) / (111.32 * Math.cos((pt[1] * Math.PI) / 180))
        ).toFixed(6),
        +(pt[1] + ((i - c) * step) / 110.57).toFixed(6),
      ]);
  const h = Array.from({ length: n }, () => new Array(n).fill(NaN));
  // In pieces: the ImageServer times out (502) on a request much bigger.
  const PIECE = 150;
  for (let k = 0; k < grid.length; k += PIECE) {
    const res = await getPost(
      DEM,
      new URLSearchParams({
        geometry: JSON.stringify({
          points: grid.slice(k, k + PIECE),
          spatialReference: { wkid: 4326 },
        }),
        geometryType: "esriGeometryMultipoint",
        returnFirstValueOnly: "true",
        f: "json",
      }),
    );
    if (!res.samples)
      throw new Error(`3DEP samples: ${JSON.stringify(res).slice(0, 200)}`);
    for (const s of res.samples) {
      const v = Number(s.value);
      const at = k + s.locationId;
      h[Math.floor(at / n)][at % n] = v > -500 ? v : NaN;
    }
  }
  return descents(h, step).map((d) => ({
    ...d,
    drop: grid[(c + d.di) * n + (c + d.dj)],
  }));
}

/** Every named NHD high resolution flowline within 60 m of a point. */
async function hrStreamsAt(c) {
  const res = await get(
    `${NHD_HR}/6/query?geometry=${c[0].toFixed(5)},${c[1].toFixed(5)}&geometryType=esriGeometryPoint&inSR=4326&distance=60&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=gnis_name&returnGeometry=false&f=json`,
  );
  if (res.error) throw new Error(`NHD HR: ${JSON.stringify(res.error)}`);
  return [
    ...new Set(
      (res.features || [])
        .map((x) => (attr(x.attributes, "gnis_name") || "").trim())
        .filter(Boolean),
    ),
  ];
}

/**
 * Every lake and reservoir in NHD high resolution that the route crosses,
 * with the km where it first does, for the docs' table.
 */
async function hrLakesOn(pts) {
  const found = new Map();
  for (let i = 0; i < pts.length - 1; i += 150) {
    const part = pts.slice(i, i + 151);
    const geometry = JSON.stringify({
      paths: [part.map((p) => [p.c[0], p.c[1]])],
      spatialReference: { wkid: 4326 },
    });
    const body = new URLSearchParams({
      geometry,
      geometryType: "esriGeometryPolyline",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      where: "ftype IN (390, 436) AND areasqkm > 0.05",
      outFields: "gnis_name,ftype,areasqkm",
      returnGeometry: "false",
      f: "json",
    });
    const url = `${NHD_HR}/12/query?${body}`;
    const res =
      url.length < 7000
        ? await get(url)
        : await getPost(`${NHD_HR}/12/query`, body);
    for (const x of res.features || []) {
      const a = x.attributes;
      const name = (attr(a, "gnis_name") || "").trim() || null;
      const key = `${name}:${Math.round(attr(a, "areasqkm") * 100)}`;
      if (!found.has(key))
        found.set(key, {
          name,
          ftype: ftypeOf(attr(a, "ftype")),
          area: attr(a, "areasqkm"),
          km: Math.round(part[0].km),
        });
    }
  }
  return [...found.values()].sort((a, b) => a.km - b.km);
}

/** The names of the NHD high resolution lakes and reservoirs a path crosses. */
async function hrLakeNames(path) {
  const names = new Set();
  for (let i = 0; i < Math.max(1, path.length - 1); i += 150) {
    const part = path.slice(i, i + 151);
    const body = new URLSearchParams({
      geometry: JSON.stringify({
        paths: [part.map((c) => [+c[0].toFixed(6), +c[1].toFixed(6)])],
        spatialReference: { wkid: 4326 },
      }),
      geometryType: "esriGeometryPolyline",
      inSR: "4326",
      spatialRel: "esriSpatialRelIntersects",
      where: "ftype IN (390, 436, 466)",
      outFields: "gnis_name",
      returnGeometry: "false",
      f: "json",
    });
    const url = `${NHD_HR}/12/query?${body}`;
    const res =
      url.length < 7000
        ? await get(url)
        : await getPost(`${NHD_HR}/12/query`, body);
    if (res.error) throw new Error(`NHD HR: ${JSON.stringify(res.error)}`);
    for (const x of res.features ?? []) {
      const n = (attr(x.attributes, "gnis_name") || "").trim();
      if (n) names.add(n);
    }
  }
  return [...names];
}

/**
 * Flowline and waterbody attributes by COMID, kept across routes in the
 * cache (routes share their lower rivers, so most are already known).
 */
const store = (name) => {
  const file = join(CACHE, `${name}.jsonl`);
  let map = null;
  return {
    load() {
      if (map) return map;
      map = new Map();
      if (existsSync(file))
        for (const line of readFileSync(file, "utf8").split("\n"))
          if (line) {
            const [k, v] = JSON.parse(line);
            map.set(k, v);
          }
      return map;
    },
    add(k, v) {
      this.load().set(k, v);
      appendFileSync(file, JSON.stringify([k, v]) + "\n");
    },
  };
};
const flowStore = store("flowline-attrs");
const lakeStore = store("waterbody-attrs");

/** A geoserver query posted, for filters too long for a URL. */
const wfsPost = (type, props, cql) =>
  getPost(
    "https://api.water.usgs.gov/geoserver/wmadata/ows",
    new URLSearchParams({
      service: "WFS",
      version: "1.0.0",
      request: "GetFeature",
      outputFormat: "application/json",
      typeName: `wmadata:${type}`,
      propertyName: props,
      CQL_FILTER: cql,
    }),
  );

async function flowAttrs(ids) {
  const have = flowStore.load();
  const missing = [...new Set(ids)].filter((id) => !have.has(id));
  // Posted, 500 to a request (a URL holds about 100).
  for (let i = 0; i < missing.length; i += 500) {
    const part = missing.slice(i, i + 500);
    const res = await wfsPost(
      "nhdflowline_network",
      FL_PROPS,
      `comid IN (${part.join(",")})`,
    );
    for (const f of res.features)
      flowStore.add(Number(f.properties.comid), f.properties);
    for (const id of part) if (!have.has(id)) flowStore.add(id, {});
  }
  return have;
}

async function lakeAttrs(ids) {
  const have = lakeStore.load();
  const missing = [...new Set(ids)].filter((id) => !have.has(id));
  const props = "comid,gnis_name,gnis_id,ftype,areasqkm";
  for (let i = 0; i < missing.length; i += 500) {
    const part = missing.slice(i, i + 500);
    const cql = `comid IN (${part.join(",")})`;
    // Waterbodies and areas in one request: GeoServer takes a filter and a
    // property list for each type.
    const res = await getPost(
      "https://api.water.usgs.gov/geoserver/wmadata/ows",
      new URLSearchParams({
        service: "WFS",
        version: "1.0.0",
        request: "GetFeature",
        outputFormat: "application/json",
        typeName: "wmadata:nhdwaterbody,wmadata:nhdarea",
        propertyName: `(${props})(${props})`,
        CQL_FILTER: `${cql};${cql}`,
      }),
    );
    const wb = res.features.filter((f) =>
      String(f.id).startsWith("nhdwaterbody."),
    );
    const ar = res.features.filter((f) => String(f.id).startsWith("nhdarea."));
    for (const f of wb)
      lakeStore.add(Number(f.properties.comid), {
        ...f.properties,
        area: false,
      });
    for (const f of ar)
      if (!have.has(Number(f.properties.comid)))
        lakeStore.add(Number(f.properties.comid), {
          ...f.properties,
          area: true,
        });
    for (const id of part) if (!have.has(id)) lakeStore.add(id, null);
  }
  return have;
}

/** The catchment under a point: its COMID (a catchment's FEATUREID). */
async function positionOf(lon, lat) {
  const at = (await catchmentsAt([[lon, lat]]))[0];
  if (!at) throw new Error(`no NHDPlus catchment at ${lon},${lat}`);
  return at.comid;
}

/** The downstream main path from a spot, upstream end first. */
export async function nhdRoute(lon, lat, start = null) {
  const comid = start ?? (await positionOf(lon, lat));
  const dm = await get(
    `${NLDI}/comid/${comid}/navigation/DM/flowlines?f=json&distance=9999`,
  );
  const lines = dm.features.map((f) => ({
    comid: Number(f.properties.nhdplus_comid ?? f.properties.comid),
    coords:
      f.geometry.type === "MultiLineString"
        ? f.geometry.coordinates.flat()
        : f.geometry.coordinates,
  }));
  const attrs = await flowAttrs(lines.map((l) => l.comid));
  for (const l of lines) l.a = attrs.get(l.comid) || {};
  // Hydrologic sequence falls downstream.
  lines.sort((a, b) => b.a.hydroseq - a.a.hydroseq);
  const wb = [
    ...new Set(lines.map((l) => l.a.wbareacomi).filter((c) => c > 0)),
  ];
  const all = await lakeAttrs(wb);
  const lakes = new Map();
  for (const id of wb) if (all.get(id)) lakes.set(id, all.get(id));
  return { comid, lines, lakes };
}

/* ------------------------------------------------------------ the rounds */

/**
 * Flowlines NHDPlus V2 names wrongly or not at all, by COMID, with why. They
 * apply to every route that runs through them.
 */
const RENAMES = {
  14786223: {
    name: "South Branch Chicago River",
    gnis: 418721,
    why: "NHDPlus files the South Branch from Wolf Point under the canal's name",
  },
  948090352: {
    name: "Lee Vining Creek",
    gnis: 262402,
    why: "the creek's lower course below the diversion pond, unnamed in NHDPlus and NHD HR",
  },
  948090777: {
    name: "Lee Vining Creek",
    gnis: 262402,
    why: "the creek's lower course to the lake, unnamed in NHDPlus and NHD HR",
  },
};

/**
 * The daily rounds, in the order they play from the launch day. Each spot was
 * picked so its catchment is clearly on one side of its divide; the docs say
 * where each comes from. RENAMES above fixes a flowline name NHDPlus gets
 * wrong. `sink` names the closed basin's lake, where the route stops.
 */
const ROUNDS = [
  {
    id: "hyak",
    place: "Hyak, Snoqualmie Pass",
    region: "Washington",
    drop: [-121.3937, 47.3911],
    spot: { gnis: 1521100, kind: "town" },
    end: {
      kind: "sea",
      sea: "Pacific Ocean",
      at: "at the mouth of the Columbia, by Astoria",
    },
    fact: "Keechelus Lake, near the pass, is the source of the Yakima River, which runs 214 miles to the Columbia.",
    factUrl: "https://en.wikipedia.org/wiki/Yakima_River",
  },
  {
    id: "chicago",
    place: "The Loop",
    region: "Chicago, Illinois",
    // On the main stem at State Street.
    drop: [-87.6278, 41.8875],
    spot: {
      gnis: 406045,
      kind: "town",
      // GNIS calls the neighborhood Chicago Loop; the city calls it the Loop.
      alias: "The Loop",
    },
    // NHDPlus's network leaves the main stem out (it's only an area), so the
    // drop's first stretch, west along the main stem to Wolf Point, is the
    // straight overland leg, and the first flowline, Wolf Point down to about
    // Racine Avenue, carries the canal's GNIS name although GNIS and the
    // City of Chicago call it the South Branch.
    overland: "Chicago River",
    overlandGnis: 406050,
    end: {
      kind: "sea",
      sea: "Gulf of Mexico",
      at: "past the Head of Passes, below Venice, Louisiana",
    },
    note: "In rare big storms the gates at the lake are opened and the river runs back into Lake Michigan for a while. The rest of the time it flows to the Mississippi.",
    fact: "Until the Sanitary and Ship Canal opened in 1900, the Chicago River flowed the other way, into Lake Michigan.",
    factUrl: "https://en.wikipedia.org/wiki/Chicago_Sanitary_and_Ship_Canal",
  },
  {
    id: "hayden",
    place: "Hayden Peak, north side",
    region: "Uinta Mountains, Utah",
    drop: [-110.8442, 40.738],
    spot: { gnis: 1428602, kind: "summit" },
    sink: "Great Salt Lake",
    end: {
      kind: "sink",
      sea: "Great Salt Lake",
      at: "in Bear River Bay, and no further",
    },
    fact: "The Bear River once flowed to the Snake, until lava north of Soda Springs, Idaho, turned it toward Lake Bonneville.",
    factUrl: "https://en.wikipedia.org/wiki/Bear_River_(Great_Salt_Lake)",
  },
  {
    id: "sunrise",
    place: "Sunrise, Mount Rainier",
    region: "Washington",
    drop: [-121.6417, 46.915],
    spot: { gnis: 1526756, kind: "place" },
    end: {
      kind: "sea",
      sea: "Puget Sound",
      at: "in Commencement Bay, Tacoma",
    },
    fact: "Until a flood and logjam in 1906, the White River ran into the Green at Auburn and reached Puget Sound at Seattle.",
    factUrl: "https://en.wikipedia.org/wiki/White_River_(Washington)",
  },
  {
    id: "tioga",
    place: "Tioga Pass, east side",
    region: "Sierra Nevada, California",
    drop: [-119.254, 37.915],
    spot: { gnis: 255154, kind: "pass" },
    sink: "Mono Lake",
    end: {
      kind: "sink",
      sea: "Mono Lake",
      at: "at the foot of Lee Vining Creek, and no further",
    },
    // Los Angeles diverts some of the creek; the 1994 order (SWRCB Decision
    // 1631, Wikipedia's Mono Lake article) keeps it flowing to the lake.
    note: "Los Angeles still takes water from Lee Vining Creek for its aqueduct, but a 1994 state order keeps the creek flowing into Mono Lake, so the drop ends there.",
    fact: "Mono Lake has no outlet, so the salts its creeks carry in stay behind and make the water alkaline.",
    factUrl: "https://en.wikipedia.org/wiki/Mono_Lake",
  },
  {
    id: "triple-divide",
    place: "Triple Divide Peak, southeast face",
    region: "Glacier National Park, Montana",
    drop: [-113.513, 48.5705],
    spot: { gnis: 777769, kind: "summit" },
    end: {
      kind: "sea",
      sea: "Gulf of Mexico",
      at: "past the Head of Passes, below Venice, Louisiana",
    },
    fact: "Rain on the summit can reach the Pacific, the Gulf of Mexico or Hudson Bay, depending on the face it lands on.",
    factUrl: "https://en.wikipedia.org/wiki/Triple_Divide_Peak_(Montana)",
  },
  {
    id: "grant-park",
    place: "Grant Park",
    region: "Atlanta, Georgia",
    drop: [-84.37, 33.7376],
    spot: {
      gnis: null,
      kind: "park",
      // Parks aren't in GNIS's domestic names; Wikipedia places it.
      wiki: "Grant Park, Atlanta",
    },
    end: {
      kind: "sea",
      sea: "Atlantic Ocean",
      at: "at Altamaha Sound, Georgia",
    },
    fact: "The Eastern Continental Divide runs through metro Atlanta, splitting its rain between the Atlantic and the Gulf of Mexico.",
    factUrl: "https://en.wikipedia.org/wiki/Eastern_Continental_Divide",
  },
  {
    id: "hurricane-hill",
    place: "Hurricane Hill, southeast side",
    region: "Olympic National Park, Washington",
    drop: [-123.5195, 47.981],
    spot: { gnis: 1521092, kind: "summit" },
    end: {
      kind: "sea",
      sea: "Strait of Juan de Fuca",
      at: "at the mouth of the Elwha, west of Port Angeles",
    },
    fact: "Near the end it runs through the old bed of Lake Aldwell, drained in 2012 when the Elwha Dam came down.",
    factUrl: "https://en.wikipedia.org/wiki/Elwha_River",
  },
  {
    id: "echo-summit-east",
    place: "Echo Summit, east side",
    region: "Sierra Nevada, California",
    drop: [-120.025, 38.815],
    spot: { gnis: 259792, kind: "pass" },
    sink: "Pyramid Lake",
    // The Truckee's name runs across the lake in NHDPlus from the Upper
    // Truckee's mouth, but the drop is in Lake Tahoe until Tahoe City.
    asLake: ["Lake Tahoe"],
    end: {
      kind: "sink",
      sea: "Pyramid Lake",
      at: "at the foot of the Truckee, in Nevada, and no further",
    },
    fact: "Lake Tahoe's only outlet is the Truckee River, which ends in Pyramid Lake, a desert lake with no outlet.",
    factUrl: "https://en.wikipedia.org/wiki/Lake_Tahoe",
  },
  {
    id: "lakes-of-the-clouds",
    place: "Lakes of the Clouds, Mount Washington",
    region: "New Hampshire",
    drop: [-71.3186, 44.2588],
    spot: { gnis: 871701, kind: "lake" },
    end: {
      kind: "sea",
      sea: "Long Island Sound",
      at: "at Old Saybrook, Connecticut",
    },
    // The lakes are too small for NHDPlus, so the drop runs 1.2 km to the
    // Ammonoosuc, whose Wikipedia article calls one branch their outlet.
    waive: [
      {
        match: "the lake's first water",
        why: "too small for NHDPlus; Wikipedia's Ammonoosuc River: one branch is the outlet of the Lakes of the Clouds",
      },
    ],
    fact: "Because of shifting sandbars, the Connecticut is the only major river in the Northeast without a port at its mouth.",
    factUrl: "https://en.wikipedia.org/wiki/Connecticut_River",
  },
  {
    id: "two-ocean-pass",
    place: "Two Ocean Pass, southwest side",
    region: "Bridger-Teton National Forest, Wyoming",
    // 1 km southwest of the pass's GNIS point and 15 ft below it, where the
    // meadow starts down Pacific Creek's valley (3DEP; the second audit found
    // the first drop 174 ft above the pass).
    drop: [-110.17366, 44.03323],
    spot: { gnis: 1603845, kind: "pass" },
    end: {
      kind: "sea",
      sea: "Pacific Ocean",
      at: "at the mouth of the Columbia, by Astoria",
    },
    fact: "At the Parting of the Waters nearby, North Two Ocean Creek splits in two, one branch to Pacific Creek and one to Atlantic Creek.",
    factUrl: "https://en.wikipedia.org/wiki/Two_Ocean_Pass",
  },
  {
    id: "issaquah",
    place: "Issaquah",
    region: "Washington",
    drop: [-122.0326, 47.5301],
    spot: { gnis: 1512327, kind: "town" },
    end: {
      kind: "sea",
      sea: "Puget Sound",
      at: "through the Ballard Locks into Shilshole Bay",
    },
    // No gauge sits on the Ship Canal's last 4 miles and Wikidata gives a
    // canal no mouth; the audit checked both against GNIS and NHD HR.
    waive: [
      {
        match: "no gauge confirms Lake Washington Ship Canal",
        why: "no gauge on it; the audit matched it to NHD HR (GNIS 1506059)",
      },
      {
        match: "Wikidata has no mouth for Lake Washington Ship Canal",
        why: "a canal has no mouth on Wikidata; it ends at the Ballard Locks in Shilshole Bay (GNIS 1508304)",
      },
    ],
    fact: "Lake Washington drained south through the Black River until the Ship Canal opened in 1916 and dropped it nearly nine feet.",
    factUrl: "https://en.wikipedia.org/wiki/Lake_Washington",
  },
  {
    id: "palm-springs",
    place: "Palm Springs",
    region: "California",
    drop: [-116.545, 33.83],
    spot: { gnis: 1652768, kind: "town" },
    sink: "Salton Sea",
    end: {
      kind: "sink",
      sea: "Salton Sea",
      at: "at the foot of the Whitewater River, and no further",
    },
    fact: "The Salton Sea formed in 1905, when the flooding Colorado River broke into an irrigation canal and poured in for two years.",
    factUrl: "https://en.wikipedia.org/wiki/Salton_Sea",
  },
  {
    id: "boone",
    place: "Boone",
    region: "North Carolina",
    drop: [-81.6746, 36.2168],
    spot: { gnis: 1009539, kind: "town" },
    end: {
      kind: "sea",
      sea: "Gulf of Mexico",
      at: "past the Head of Passes, below Venice, Louisiana",
    },
    fact: "The New River flows north through Virginia into West Virginia, where it joins the Gauley to form the Kanawha.",
    factUrl:
      "https://en.wikipedia.org/wiki/New_River_(Kanawha_River_tributary)",
  },
  {
    id: "box-canyon",
    place: "Box Canyon, Mount Rainier",
    region: "Washington",
    drop: [-121.6351, 46.7651],
    spot: { gnis: 1533542, kind: "valley" },
    end: {
      kind: "sea",
      sea: "Pacific Ocean",
      at: "at the mouth of the Columbia, by Astoria",
    },
    fact: "Of Mount Rainier's rivers, only the Muddy Fork and the Ohanapecosh reach the Columbia, by way of the Cowlitz.",
    factUrl: "https://www.nps.gov/mora/learn/nature/waterquality.htm",
  },
  {
    id: "echo-summit-west",
    place: "Echo Summit, west side",
    region: "Sierra Nevada, California",
    // 600 m west of the pass's GNIS point and 50 ft below it, above Lake
    // Audrian (3DEP; the first drop was 670 ft up the ridge west of it).
    drop: [-120.03699, 38.81391],
    spot: { gnis: 259792, kind: "pass" },
    // NHDPlus carries the South Fork's name across Folsom Lake.
    asLake: ["Folsom Lake"],
    end: {
      kind: "sea",
      sea: "San Francisco Bay",
      at: "where the Sacramento ends, in Suisun Bay",
    },
    fact: "On the way it passes Coloma, where gold found at Sutter's Mill in 1848 set off the California Gold Rush.",
    factUrl: "https://en.wikipedia.org/wiki/South_Fork_American_River",
  },
];

/* ------------------------------------------------------------ one route */

/** A run of another name this short, between two runs of one name, is a quirk. */
const QUIRK_KM = 3;
// A run shorter than a mile is checked against its GNIS mouth.
const SLIVER_KM = 1.6;

const FT_PER_M = 3.28084;
const MI_PER_KM = 0.621371;

/** A clue length a player reads easily: 1 to 10 miles, then 15, 20, 30... */
function niceMiles(mi) {
  if (mi < 10) return Math.max(1, Math.round(mi));
  if (mi < 30) return Math.round(mi / 5) * 5;
  return Math.round(mi / 10) * 10;
}

async function buildRound(round, log, ctx) {
  const { lines, lakes } = await nhdRoute(
    round.drop[0],
    round.drop[1],
    round.comid ?? null,
  );
  const issues = [];
  // Gaps: every flowline starts where the last one ended.
  for (let i = 1; i < lines.length; i++) {
    const g = km(lines[i - 1].coords.at(-1), lines[i].coords[0]);
    if (g > 0.05)
      issues.push(`gap of ${g.toFixed(2)} km before ${lines[i].comid}`);
  }
  const last = lines.at(-1);
  if (last.a.terminalfl !== 1)
    issues.push("the route doesn't end at a terminal flowline");

  // Lake names, from NHDPlus or else NHD high resolution at a route vertex.
  const lakeName = new Map();
  for (const l of lines) {
    const id = l.a.wbareacomi;
    if (!(id > 0) || lakeName.has(id)) continue;
    const wb = lakes.get(id);
    let name = (wb?.gnis_name || "").trim();
    let gid = Number(wb?.gnis_id) || null;
    let from = "NHDPlus";
    if (!name && wb && !wb.area && wb.areasqkm >= 0.2) {
      const mid = l.coords[Math.floor(l.coords.length / 2)];
      const hr = await hrLake(mid);
      if (hr) {
        name = hr.name;
        gid = hr.id;
        from = "NHD HR";
      }
    }
    lakeName.set(id, {
      name: name || null,
      id: name ? gid : null,
      from,
      ftype: wb?.ftype ?? null,
      area: wb?.areasqkm ?? null,
      isArea: !!wb?.area,
    });
  }

  // Each flowline's name: a fix, its GNIS name, its lake's, or NHD HR's.
  const named = [];
  for (const l of lines) {
    const prev = named.at(-1);
    let name = (l.a.gnis_name || "").trim();
    let id = name ? Number(l.a.gnis_id) || null : null;
    let from = "NHDPlus";
    const fix = round.rename?.[l.comid] ?? RENAMES[l.comid];
    const lk = l.a.wbareacomi > 0 ? lakeName.get(l.a.wbareacomi) : null;
    if (fix) {
      name = fix.name;
      id = fix.gnis ?? null;
      from = `renamed: ${fix.why}`;
    } else if (
      lk?.name &&
      !lk.isArea &&
      prev?.name === lk.name &&
      prev.l.a.wbareacomi === l.a.wbareacomi
    ) {
      // Once the drop is in a lake, it's in the lake until the outlet, even
      // where NHDPlus runs a river's name through it (the Truckee from
      // mid-Tahoe, a drowned creek's mouth in Lake Siskiyou).
      name = lk.name;
      id = lk.id;
      from = `lake to its outlet (${lk.from})`;
    } else if (lk?.name && !lk.isArea && SHOWN_LAKES().has(lk.id)) {
      // A reservoir a card note names (Schoharie Reservoir) is on the card.
      name = lk.name;
      id = lk.id;
      from = `lake a note names (${lk.from})`;
      hit("A reservoir a card note names is on the card", round);
    } else if (lk?.name && round.asLake?.includes(lk.name)) {
      // A natural lake the river's own name runs through (Lake Tahoe).
      name = lk.name;
      id = lk.id;
      from = `lake (${lk.from})`;
    } else if (!name && lk?.name && !lk.isArea) {
      name = lk.name;
      id = lk.id;
      from = `lake (${lk.from})`;
    } else if (!name && l.a.lengthkm >= 0.3) {
      const hr = await hrChannel(l.coords[Math.floor(l.coords.length / 2)]);
      if (hr) {
        name = hr.name;
        id = hr.id;
        from = "NHD HR";
      }
    }
    named.push({ l, name: name || null, id, from, lake: lk });
  }
  const runsOf = () => {
    const runs = [];
    let at = 0;
    for (const n of named) {
      const len = Number(n.l.a.lengthkm) || 0;
      if (!runs.length || runs.at(-1).name !== n.name)
        runs.push({ name: n.name, id: n.id, from: at, len: 0, items: [] });
      runs.at(-1).len += len;
      runs.at(-1).items.push(n);
      at += len;
    }
    return runs;
  };
  const relabel = (r, to, why) => {
    log.push(
      `  ${r.name ?? "(unnamed)"} for ${r.len.toFixed(1)} km at ${r.from.toFixed(1)} km counted as ${to.name}: ${why}`,
    );
    for (const n of r.items) {
      n.name = to.name;
      n.id = to.id;
      n.from = `${n.from}; ${why}`;
    }
    r.name = to.name;
    r.id = to.id;
  };
  // A short run of another name between two runs of one name takes theirs
  // (Toppenish Creek's channel in the Yakima); a short unnamed connector, or
  // a sliver under a kilometre, takes the name before it.
  {
    const runs = runsOf();
    for (let i = 1; i < runs.length; i++) {
      const r = runs[i];
      const before = runs[i - 1];
      const after = runs[i + 1];
      if (!before.name) continue;
      if (
        r.len < QUIRK_KM &&
        after &&
        after.name === before.name &&
        r.name !== before.name
      )
        relabel(r, before, "short run between two of one name");
      else if (!r.name && r.len < QUIRK_KM && i < runs.length - 1)
        relabel(r, before, "short unnamed connector");
      else if (!r.name && r.len < 15 && after && after.name === before.name)
        // An unnamed stretch between two of one river (a pool or a side
        // channel on the Ohio) is that river; the gauges check it.
        relabel(r, before, "unnamed between two of one name");
      else if (r.name && r.len < 0.2 && after && after.name !== r.name)
        relabel(r, before, "sliver under 200 m");
    }
  }
  // A short run of a stream that isn't where that stream ends is another
  // river's name at a confluence (NHDPlus joins the Monongahela to the
  // Allegheny 1 km above the Point, though both end there), or a side
  // creek's drowned mouth: the water is still in the river or lake before.
  if (ctx?.gnis) {
    const mouthOf = (id) => {
      const f = id ? ctx.gnis.get(Number(id)) : null;
      return f && f.cls === "Stream" && Number.isFinite(f.lat)
        ? [f.lon, f.lat]
        : null;
    };
    const endOf = (r) => r.items.at(-1).l.coords.at(-1);
    // NHDPlus can run a stream's name on past its mouth (Santa Ysabel Creek
    // for the San Dieguito River's first 4 miles). Where this stream's GNIS
    // mouth isn't where the card ends it, and the next water's GNIS source
    // is on this stretch, the water from there on is the next one.
    {
      const runs = runsOf();
      for (let i = 1; i < runs.length - 1; i++) {
        const r = runs[i];
        const nx = runs[i + 1];
        const own = mouthOf(r.id);
        const f = nx.id ? ctx.gnis.get(Number(nx.id)) : null;
        if (!r.name || !own || !f?.slat || km(own, endOf(r)) <= 2) continue;
        const src = [f.slon, f.slat];
        // Boundaries: where the run starts, then after each flowline.
        const ends = [
          endOf(runs[i - 1]),
          ...r.items.map((n) => n.l.coords.at(-1)),
        ];
        let k = 0;
        ends.forEach((c, j) => {
          if (km(c, src) < km(ends[k], src)) k = j;
        });
        const rest = r.items.slice(k);
        const len = rest.reduce((a, n) => a + (Number(n.l.a.lengthkm) || 0), 0);
        if (km(ends[k], src) > 1 || len < 0.5) continue;
        log.push(
          `  ${r.name} for ${len.toFixed(1)} km from ${nx.name}'s GNIS source counted as ${nx.name}`,
        );
        for (const n of rest) {
          n.name = nx.name;
          n.id = nx.id;
          n.from = `${n.from}; from ${nx.name}'s GNIS source`;
        }
      }
    }
    // Then a run up to 3 km long (or any length in a reservoir) that ends at
    // the previous stream's GNIS mouth, or a sliver under a mile that doesn't
    // end at its own.
    {
      const runs = runsOf();
      for (let i = 1; i < runs.length - 1; i++) {
        const r = runs[i];
        const before = runs[i - 1];
        // In a reservoir any length (Little Beaverdam Creek's drowned
        // channel down the Seneca arm of Hartwell Lake).
        const w = r.items[0].l.a.wbareacomi;
        const inLake = w > 0 && r.items.every((n) => n.l.a.wbareacomi === w);
        if (!r.name || !before.name || (r.len >= QUIRK_KM && !inLake)) continue;
        const own = mouthOf(r.id);
        const prior = mouthOf(before.id);
        const rEnd = endOf(r);
        if (
          prior &&
          km(prior, rEnd) < km(prior, endOf(before)) &&
          (km(prior, rEnd) < 1 || (r.len < SLIVER_KM && !inLake))
        )
          relabel(r, before, "another river's name at a confluence");
        else if (
          r.len < SLIVER_KM &&
          own &&
          km(own, rEnd) > Math.max(0.5, r.len)
        )
          relabel(r, before, "a stream's name away from its mouth");
      }
    }
    // A stream's name on a path through a reservoir that isn't where that
    // stream ends is a drowned creek's (Little Beaverdam Creek in Hartwell
    // Lake, the Feather's forks in Lake Oroville): it's the lake.
    const runsD = runsOf();
    for (let i = 0; i < runsD.length; i++) {
      const r = runsD[i];
      const w = r.items[0].l.a.wbareacomi;
      let lk = w > 0 ? lakeName.get(w) : null;
      if (!r.name || !lk || (lk.isArea && lk.name) || r.name === lk.name)
        continue;
      // A drop a kilometre or more out in its own lake starts in the lake,
      // on a river's drowned channel or not (the Pit River arm of Shasta
      // Lake, the South Fork American's in Folsom Lake), down to the dam.
      let ownLake =
        round.spot?.kind === "lake" &&
        lk.id === round.spot.gnis &&
        !runsD.slice(0, i).some((x) => x.name);
      let cut = r.items.length - 1;
      if (ownLake) {
        cut = r.items.findLastIndex((n) => n.l.a.wbareacomi === w);
        // and the dam's connector, up to where the river's own name resumes
        while (
          cut + 1 < r.items.length &&
          (r.items[cut + 1].l.a.gnis_name || "").trim() !== r.name
        )
          cut++;
        const inLake = r.items
          .slice(0, cut + 1)
          .reduce((t, n) => t + (Number(n.l.a.lengthkm) || 0), 0);
        if (inLake < 1) {
          ownLake = false;
          cut = r.items.length - 1;
        }
      }
      if (!ownLake && !r.items.every((n) => n.l.a.wbareacomi === w)) continue;
      // A creek whose GNIS mouth is where the card ends it is that creek,
      // unless the stream before it ended where this one starts, in the
      // lake (Castle Lake Creek into Lake Siskiyou, where NHDPlus follows
      // Scott Camp Creek's drowned channel).
      const own = mouthOf(r.id);
      const startOf = r.items[0].l.coords[0];
      const before = runsD[i - 1];
      // (Short ones only: the South River's last 3.6 km in Jackson Lake is
      // the lake, the Snake's 94 km through its reservoirs from the Palouse
      // is still the Snake.)
      const entered =
        ownLake ||
        (r.len < 5 &&
          before &&
          mouthOf(before.id) &&
          km(mouthOf(before.id), startOf) <= 0.5);
      if (
        !entered &&
        own &&
        km(own, endOf(r)) <= 2 &&
        km(own, endOf(r)) < km(own, startOf)
      )
        continue;
      // NHDPlus leaves some reservoirs' parts unnamed; NHD high resolution
      // names the lake there.
      if (!lk.name) {
        const mid = r.items[Math.floor(r.items.length / 2)].l.coords;
        const hr = await hrLake(mid[Math.floor(mid.length / 2)]);
        if (!hr || hr.name === r.name || !/LakePond|Reservoir/.test(hr.ftype))
          continue;
        lk = { name: hr.name, id: hr.id };
      }
      if (!ownLake) {
        relabel(
          r,
          { name: lk.name, id: lk.id },
          "a drowned stream's name in a lake",
        );
        hit("A drowned stream's name in a lake is the lake", round);
      } else {
        hit("A drop out in its own lake starts with that lake", round);
        log.push(
          `  ${r.name} at ${r.from.toFixed(1)} km counted as ${lk.name} to the dam: the spot's own lake`,
        );
        // GNIS's own spelling (NHDPlus has "Lake Chillisquauqe").
        lk = { ...lk, name: ctx.gnis.get(lk.id)?.name ?? lk.name };
        for (const n of r.items.slice(0, cut + 1)) {
          n.name = lk.name;
          n.id = lk.id;
          n.from = `${n.from}; the spot's own lake`;
        }
      }
      // And the lake goes on to its outlet.
      for (
        let k = named.indexOf(r.items[cut]) + 1;
        k < named.length && named[k].l.a.wbareacomi === w;
        k++
      ) {
        named[k].name = lk.name;
        named[k].id = lk.id;
        named[k].from = `${named[k].from}; lake to its outlet`;
      }
    }
    // A stream whose GNIS mouth is out in a reservoir ends where it enters
    // it, and the reservoir goes on to its outlet (the South Fork American
    // into Folsom Lake).
    // NHDPlus can run the stream's name on through the lake to the dam's
    // short unnamed connector.
    const lenOf = (items) =>
      items.reduce((t, n) => t + (Number(n.l.a.lengthkm) || 0), 0);
    for (const r of runsOf()) {
      const e = r.items.findLastIndex((n) => n.l.a.wbareacomi > 0);
      if (e < 0) continue;
      const tail = r.items.slice(e + 1);
      if (tail.some((n) => (n.l.a.gnis_name || "").trim()) || lenOf(tail) > 1)
        continue;
      const last = r.items.at(-1);
      const w = r.items[e].l.a.wbareacomi;
      let lk = lakeName.get(w);
      if (!r.name || !lk?.name || lk.isArea || r.name === lk.name) continue;
      const k =
        r.items.slice(0, e + 1).findLastIndex((n) => n.l.a.wbareacomi !== w) +
        1;
      if (k === 0) continue;
      const inLake = lenOf(r.items.slice(k, e + 1));
      const own = mouthOf(r.id);
      if (inLake < 1 || !own) continue;
      const lakePts = r.items.slice(k, e + 1).flatMap((n) => n.l.coords);
      if (km(own, r.items[k].l.coords[0]) < 1) continue;
      if (!lakePts.some((c) => km(c, own) <= 0.5)) continue;
      // NHD high resolution has to have the lake there too, and its name
      // wins (NHDPlus draws Leesville Lake as Smith Mountain Lake).
      let hr = null;
      for (const n of new Set([r.items[e], r.items[k + ((e - k) >> 1)]])) {
        const c = n.l.coords;
        const h = await hrLake(c[c.length >> 1]);
        if (h && /LakePond|Reservoir/.test(h.ftype)) {
          hr = h;
          break;
        }
      }
      if (!hr) continue;
      if (hr.name !== lk.name) lk = { name: hr.name, id: hr.id };
      hit("A stream that ends out in a reservoir ends where it enters", round);
      log.push(
        `  ${r.name} at ${r.from.toFixed(1)} km: its last ${inLake.toFixed(1)} km counted as ${lk.name}, where its mouth is`,
      );
      for (const n of r.items.slice(k)) {
        n.name = lk.name;
        n.id = lk.id;
        n.from = `${n.from}; the reservoir its mouth is in`;
      }
      for (
        let j = named.indexOf(last) + 1;
        j < named.length && named[j].l.a.wbareacomi === w;
        j++
      ) {
        named[j].name = lk.name;
        named[j].id = lk.id;
        named[j].from = `${named[j].from}; lake to its outlet`;
      }
    }
  }
  // A chain of lakes NHDPlus draws as one waterbody, or a lake's name run on
  // past its dam over the next one (Lower Richardson Lake over
  // Mooselookmeguntic, Truman Reservoir over Lake of the Ozarks): NHD high
  // resolution's lake at each flowline's middle names it, and a flowline
  // with no lake there takes its own stream's name. Each lake ends at its
  // own outlet.
  for (const r of runsOf()) {
    const lk = r.items[0].lake;
    if (!r.name || !lk?.name || r.name !== lk.name || lk.isArea) continue;
    if (r.len < 2) continue;
    const hrs = [];
    for (const n of r.items)
      hrs.push(await hrLake(n.l.coords[Math.floor(n.l.coords.length / 2)]));
    const isLk = (h) => h && /LakePond|Reservoir/.test(h.ftype);
    // Only where NHD high resolution has this lake too: a lake it merely
    // names differently (Vandalia Lake, "Vandalia Municipal Reservoir")
    // stays as GNIS has it.
    if (!hrs.some((h) => isLk(h) && h.name === r.name)) continue;
    const lastLake = hrs.findLastIndex(isLk);
    // Each flowline's name: the lake NHD high resolution has at its middle;
    // between lakes (a dam, a narrows) the lake it's leaving; past the last
    // lake, its own stream's name.
    const tag = r.items.map((n, i) => {
      // GNIS's ID for this lake under another name is this lake.
      if (isLk(hrs[i]) && hrs[i].id && hrs[i].id === lk.id)
        return { name: r.name, id: lk.id };
      if (isLk(hrs[i])) return { name: hrs[i].name, id: hrs[i].id };
      const own = (n.l.a.gnis_name || "").trim();
      if (i > lastLake && own)
        return { name: own, id: Number(n.l.a.gnis_id) || null, river: true };
      return null;
    });
    // A gap of a kilometre or more between two lakes, on a stream with
    // its own name and no lake within 100 m, is that stream (the
    // Housatonic from Shepaug Dam down to Lake Zoar).
    for (let i = 0; i <= lastLake; i++) {
      if (tag[i]) continue;
      let j = i;
      while (j + 1 <= lastLake && !tag[j + 1]) j++;
      const gap = r.items.slice(i, j + 1);
      const own = gap.map((n) => (n.l.a.gnis_name || "").trim()).find(Boolean);
      const len = gap.reduce((t, n) => t + (Number(n.l.a.lengthkm) || 0), 0);
      let river = !!own && i > 0 && len >= 1;
      for (const n of river ? gap : []) {
        const c = n.l.coords;
        if (isLk(await hrLake(c[c.length >> 1], 100))) {
          river = false;
          break;
        }
      }
      if (river) {
        const g = gap.find((n) => (n.l.a.gnis_name || "").trim() === own);
        for (let k = i; k <= j; k++)
          tag[k] = {
            name: own,
            id: Number(g.l.a.gnis_id) || null,
            river: true,
          };
        hit("A lake row ends at its own outlet, a row for each lake", round);
      }
    }
    for (let i = 0; i <= lastLake; i++)
      if (!tag[i]) {
        const k = tag.slice(0, i).findLastIndex(Boolean);
        tag[i] = k >= 0 ? tag[k] : tag.slice(i).find(Boolean);
      }
    // Past the last lake, an unnamed stretch takes the water before it: the
    // last lake's to its outlet (Lake Candlewood's, not Squantz Pond's).
    for (let i = lastLake + 1; i < tag.length; i++) tag[i] ??= tag[i - 1];
    // A lake under 2 km of the route is NHD high resolution's shoreline
    // meeting the path, not a lake the drop crosses (the corner of
    // Cupsuptic Lake where the Rangeley River comes into Mooselookmeguntic,
    // Lake Natoma's head at Folsom Dam): it goes to the lake beside it. The
    // run's own lake stays, however short (Squantz Pond).
    for (let pass = 0; pass < 5; pass++) {
      const segs = [];
      tag.forEach((t, i) => {
        if (!segs.length || segs.at(-1).t.name !== t.name)
          segs.push({ t, from: i, to: i, len: 0 });
        segs.at(-1).to = i;
        segs.at(-1).len += Number(r.items[i].l.a.lengthkm) || 0;
      });
      const k = segs.findIndex(
        (g) => !g.t.river && g.t.name !== r.name && g.len < 2,
      );
      if (k < 0) break;
      const into = (segs[k - 1] ?? segs[k + 1]).t;
      for (let i = segs[k].from; i <= segs[k].to; i++) tag[i] = into;
    }
    r.items.forEach((n, i) => {
      if (tag[i].name === n.name) return;
      n.name = tag[i].name;
      n.id = tag[i].id;
      n.from = `${n.from}; NHD high resolution's lake there, or none`;
    });
    const names = [...new Set(r.items.map((n) => n.name))];
    if (names.length > 1)
      log.push(
        `  ${r.name} at ${r.from.toFixed(1)} km split: ${names.join(", ")}`,
      );
    if (names.length > 1)
      hit("A lake row ends at its own outlet, a row for each lake", round);
  }
  // Where a lake starts and ends comes from NHD high resolution's outline,
  // not NHDPlus's marks, which miss parts of some lakes (the Pit River arm
  // of Shasta Lake, upper Tenkiller Ferry Lake). Flowline by flowline, by
  // the lake at each one's middle.
  {
    const lakeLike = (nm) => /^Lake\b|\b(Lake|Reservoir|Pond)$/.test(nm ?? "");
    const isLk = (h) => h && /LakePond|Reservoir/.test(h.ftype);
    const bare = (x) =>
      (x ?? "")
        .toLowerCase()
        .replace(/\s+\d+$/, "")
        .replace(/[^a-z]/g, "");
    const lakeAt = async (n) => {
      const c = n.l.coords;
      return hrLake(c[c.length >> 1]);
    };
    const same = (h, lake) =>
      isLk(h) &&
      ((h.id && h.id === lake.id) || bare(h.name) === bare(lake.name));
    // A drop more than half a mile out in its own lake starts with that
    // lake, in GNIS's spelling (Lake Talquin, Lake Entiat, Leesville Lake).
    const spot =
      round.spot?.kind === "lake" && round.spot.gnis
        ? { id: round.spot.gnis, name: ctx?.gnis?.get(round.spot.gnis)?.name }
        : null;
    if (spot?.name) {
      const mine = [];
      for (const n of named) {
        if (!same(await lakeAt(n), spot)) break;
        mine.push(n);
      }
      const len = mine.reduce((t, n) => t + (Number(n.l.a.lengthkm) || 0), 0);
      if (len >= 1 && mine.some((n) => n.name !== spot.name)) {
        for (const n of mine) {
          n.name = spot.name;
          n.id = spot.id;
          n.from = `${n.from}; the spot's own lake (NHD high resolution)`;
        }
        hit("A drop out in its own lake starts with that lake", round);
        log.push(
          `  the first ${len.toFixed(1)} km are ${spot.name}, the spot's own lake`,
        );
      }
    }
    // Each lake row then grows up and down the route as far as NHD high
    // resolution has that lake, over the river's name (Shasta Lake up the
    // Pit River arm, Tenkiller Ferry Lake down to its dam, the American
    // River from Folsom Dam into Lake Natoma). It never takes the first
    // water's first flowline, the creek the drop starts down.
    const first = named.find((n) => n.name);
    for (const r of runsOf()) {
      if (!r.name || !lakeLike(r.name)) continue;
      const lake = { name: r.name, id: r.id };
      const at = named.indexOf(r.items[0]);
      const to = named.indexOf(r.items.at(-1));
      let grew = 0;
      for (const [from, step] of [
        [at - 1, -1],
        [to + 1, 1],
      ])
        for (let k = from; k >= 0 && k < named.length; k += step) {
          const n = named[k];
          if (n === first || n.name === r.name) break;
          if (lakeLike(n.name)) break;
          if (!same(await lakeAt(n), lake)) break;
          n.name = lake.name;
          n.id = lake.id;
          n.from = `${n.from}; NHD high resolution's ${lake.name} there`;
          grew += Number(n.l.a.lengthkm) || 0;
        }
      if (grew > 0) {
        hit(
          "A lake row runs as far as NHD high resolution has the lake",
          round,
        );
        log.push(
          `  ${r.name} grew ${grew.toFixed(1)} km to NHD high resolution's outline`,
        );
      }
    }
  }
  // Below the Head of Passes the Mississippi splits into its passes; NHDPlus
  // follows Pass a Loutre and Southeast Pass, naming some of it. The card
  // counts the passes as the Mississippi, the way its length is published.
  {
    const head = named.findLastIndex((n) => n.name === "Mississippi River");
    const tail = named.slice(head + 1);
    if (
      head >= 0 &&
      tail.length &&
      tail.every((n) => !n.name || /\bPass\b/.test(n.name))
    ) {
      const len = tail.reduce((s, n) => s + (Number(n.l.a.lengthkm) || 0), 0);
      const names = [...new Set(tail.map((n) => n.name).filter(Boolean))];
      for (const n of tail) {
        n.name = "Mississippi River";
        n.id = named[head].id;
        n.from = "the passes, counted as the Mississippi";
      }
      log.push(
        `  the last ${len.toFixed(1)} km below the Head of Passes (${names.join(", ") || "unnamed"}) counted as Mississippi River`,
      );
    }
  }
  // A delta slough at the very end (the Skagit's Freshwater Slough) is one
  // of the river's mouths: the card counts it as the river.
  {
    const runs = runsOf();
    const last = runs.at(-1);
    const prev = runs.at(-2);
    if (
      last?.name &&
      /\bSlough$/.test(last.name) &&
      last.len < 10 &&
      /\bRiver$/.test(prev?.name ?? "")
    )
      relabel(last, prev, "a delta slough at the river's mouth");
  }
  // GNIS names the lower course of a few rivers on its own ("Lower
  // Atchafalaya River" below Morgan City); the gauges and Wikidata call it
  // the river, so the card does too.
  {
    const runs = runsOf();
    for (let i = 1; i < runs.length; i++) {
      const r = runs[i];
      const before = runs[i - 1];
      if (r.name && before.name && r.name === `Lower ${before.name}`)
        relabel(r, before, "GNIS's name for its lower course");
    }
  }
  // The unnamed tail of a route is the river before it.
  {
    let t = named.length;
    while (t > 0 && !named[t - 1].name) t--;
    if (t > 0 && t < named.length) {
      const prev = named[t - 1].name;
      const tail = named
        .slice(t)
        .reduce((s, n) => s + (Number(n.l.a.lengthkm) || 0), 0);
      for (const n of named.slice(t)) {
        n.name = prev;
        n.id = named[t - 1].id;
        n.from = `unnamed tail counted as ${prev}`;
      }
      log.push(`  unnamed tail of ${tail.toFixed(1)} km counted as ${prev}`);
    }
  }
  // Anything still unnamed after the first named water is a problem to look at.
  {
    const runs = runsOf();
    const firstNamed = runs.findIndex((r) => r.name);
    runs.forEach((r, i) => {
      if (i > firstNamed && !r.name)
        issues.push(
          `unnamed run of ${r.len.toFixed(1)} km at ${r.from.toFixed(1)} km`,
        );
    });
  }

  // Where a closed basin's route enters its lake, it stops.
  let stop = named.length;
  if (round.sink) {
    const i = named.findIndex(
      (n) => n.lake?.name === round.sink || n.name === round.sink,
    );
    if (i < 0) {
      // The Bear River ends in an NHDPlus area (Bear River Bay) rather than
      // the lake's waterbody: stop where the last area run starts.
      let j = named.length - 1;
      while (j > 0 && named[j - 1].lake?.isArea && named[j].lake?.isArea) j--;
      if (named[j].lake?.isArea) stop = j;
      log.push(
        `  ${round.sink}: no flowline in the lake, stopped at the final area`,
      );
    } else stop = i;
  }

  // The path as vertices with the water each is reached along. The drop
  // runs overland to the nearest vertex of its catchment's flowline.
  const first = lines[0].coords;
  let bi = 0;
  let bd = Infinity;
  first.forEach((c, i) => {
    const d = km(c, round.drop);
    if (d < bd) {
      bd = d;
      bi = i;
    }
  });
  const overland = {
    name: round.overland ?? null,
    id: round.overlandGnis ?? null,
  };
  const pts = [{ c: round.drop, ...overland, li: -1 }];
  named.slice(0, stop).forEach((n, li) => {
    n.l.coords.forEach((c, i) => {
      if (li === 0 && i < bi) return;
      const lastPt = pts.at(-1).c;
      if (c[0] === lastPt[0] && c[1] === lastPt[1]) return;
      pts.push({
        c: [c[0], c[1]],
        ...(li === 0 && i === bi ? overland : { name: n.name, id: n.id }),
        li,
      });
    });
  });
  // Km down the route at each vertex: the overland leg as the crow flies,
  // then each flowline's own NHDPlus length (LENGTHKM) spread along its
  // vertices, so a vertex's km is the same on every route that passes it.
  pts[0].km = 0;
  const seg = [0];
  const owner = [-1];
  const hav = new Map();
  for (let i = 1; i < pts.length; i++) {
    seg.push(km(pts[i - 1].c, pts[i].c));
    // The first step is the overland leg, from the drop to its stream.
    owner.push(i === 1 ? -1 : pts[i].li);
    if (owner[i] >= 0) hav.set(owner[i], (hav.get(owner[i]) ?? 0) + seg[i]);
  }
  const measured = seg.reduce((a, b) => a + b, 0);
  // NHDPlus's own lengths for the same stretch, the figure the card shows.
  const partFirst = (() => {
    let d = 0;
    for (let i = bi; i < first.length - 1; i++) d += km(first[i], first[i + 1]);
    const whole = first
      .slice(0, -1)
      .reduce((s, c, i) => s + km(c, first[i + 1]), 0);
    return whole > 0 ? (lines[0].a.lengthkm * d) / whole : 0;
  })();
  let nhdKm = bd + partFirst;
  for (const n of named.slice(1, stop)) nhdKm += Number(n.l.a.lengthkm) || 0;
  const target = (li) =>
    li === 0 ? partFirst : Number(named[li].l.a.lengthkm) || 0;
  for (let i = 1; i < pts.length; i++) {
    const o = owner[i];
    const sc = o < 0 ? 1 : hav.get(o) > 0 ? target(o) / hav.get(o) : 1;
    pts[i].km = pts[i - 1].km + seg[i] * sc;
  }

  // Where each flowline ends, in the card's km, so a gauge filed on it
  // (by its measure, 100 at the upstream end) can be placed on the route.
  const flowEnd = new Map();
  for (const p of pts) if (p.li >= 0) flowEnd.set(named[p.li].l.comid, p.km);
  const gaugeKm = (comid, measure) => {
    const e = flowEnd.get(comid);
    if (e == null) return null;
    const len = Number(lines.find((l) => l.comid === comid)?.a.lengthkm) || 0;
    return e - (measure / 100) * len;
  };
  // The card's waters as stretches of the route, for the gauges and names.
  const stretches = [];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const cur = stretches.at(-1);
    if (cur && cur.name === p.name) {
      cur.to = p.km;
      cur.end = p.c;
      cur.pts.push(p.c);
    } else
      stretches.push({
        name: p.name,
        id: p.id,
        from: pts[i - 1].km,
        to: p.km,
        end: p.c,
        pts: [pts[i - 1].c, p.c],
      });
  }

  // The waters in order, each with the km where the drop first reaches it.
  // A river comes back on the card after a lake on it (the American River
  // below Lake Natoma); otherwise a water is listed once.
  const isLake = (nm) =>
    /^Lake\b|\b(Lake|Reservoir|Pond|Sound|Bay|Sea)$/.test(nm) &&
    !/\b(River|Canal|Creek|Fork)\b/.test(nm);
  const waters = [];
  let was = null;
  for (let i = 1; i < pts.length; i++) {
    const nm = pts[i].name;
    if (!nm || nm === was) continue;
    was = nm;
    const back = waters.at(-1) && isLake(waters.at(-1).name) && !isLake(nm);
    if (waters.some((w) => w.name === nm)) {
      if (!back) continue;
      hit("A river comes back on the card below a lake on it", round);
    }
    waters.push({ name: nm, km: Math.round(pts[i - 1].km * 10) / 10 });
  }
  const streams = waters.filter((w) => !isLake(w.name));
  const firstStream = streams[0];
  const bigRiver = streams.at(-1);

  // Every lake the route passes through, for the docs.
  const lakesOn = [];
  let k = 0;
  for (const n of named.slice(0, stop)) {
    const lk = n.lake;
    if (lk && !lk.isArea && !lakesOn.some((x) => x.id === n.l.a.wbareacomi))
      lakesOn.push({
        id: n.l.a.wbareacomi,
        gnis: lk.id,
        name: lk.name,
        from: lk.from,
        ftype: lk.ftype,
        area: lk.area,
        km: Math.round(k),
      });
    k += Number(n.l.a.lengthkm) || 0;
  }

  // Names that didn't come straight from NHDPlus.
  const touched = new Map();
  for (const n of named.slice(0, stop))
    if (n.from !== "NHDPlus" && n.name)
      touched.set(
        `${n.name} (${n.from})`,
        (touched.get(`${n.name} (${n.from})`) || 0) + 1,
      );

  // Clues: the first stream with its first stretch drawn, a longer stretch,
  // then the big river. On a short route the stretches are a share of it.
  // Both are whole miles a player reads ("First 100 mi"), and the map draws
  // exactly that far.
  const total = pts.at(-1).km;
  const totalMi = total * MI_PER_KM;
  const longMi = Math.min(100, niceMiles(totalMi * 0.45));
  const shortMi = Math.min(
    20,
    niceMiles(totalMi * 0.2),
    Math.max(1, longMi - 1),
  );
  // The last clue is the big river, unless it's the first stream again; then
  // it's how far the drop goes.
  const lastClue =
    bigRiver && firstStream && bigRiver.name !== firstStream.name
      ? { kind: "river", name: bigRiver.name }
      : { kind: "length" };

  // Simplified for the pixel map: every change of water kept, and finer
  // near the drop, where the camera starts close in.
  const keep = [];
  for (let i = 1; i < pts.length; i++)
    if (pts[i].name !== pts[i - 1].name) keep.push(i - 1);
  // The camera is close in near the drop and widens as the drop runs, and a
  // map pixel is 4 screen pixels on a laptop (2 on a phone), so the path can
  // be coarser the further down it is: about one map pixel at each stage's
  // view (the first clue, the second, and the run widening behind the drop).
  const tol = (d) =>
    d < 30 ? 0.1 : d < 200 ? 0.4 : d < 600 ? 0.6 : d < 1500 ? 1.5 : 3;
  const idx = simplify(pts, tol, keep);
  const path = [];
  const runsOut = [];
  idx.forEach((i, j) => {
    path.push(
      Math.round(pts[i].c[0] * 1e4) / 1e4,
      Math.round(pts[i].c[1] * 1e4) / 1e4,
      Math.round(pts[i].km * 10) / 10,
    );
    if (!runsOut.length || runsOut.at(-1)[1] !== pts[i].name)
      runsOut.push([j, pts[i].name]);
  });

  const hrLakes = round.hrLakes ? await hrLakesOn(idx.map((i) => pts[i])) : [];
  const heightM = await heightAt(round.drop);
  const end = pts.at(-1).c;
  return {
    issues,
    lakesOn,
    hrLakes,
    touched,
    lines,
    named: named.slice(0, stop),
    stretches,
    gaugeKm,
    heightM,
    startComid: lines[0].comid,
    pts,
    overlandKm: bd,
    nhdKm,
    measured,
    stopFlowline: named[stop - 1]?.l.comid,
    rec: {
      id: round.id,
      place: round.place,
      region: round.region,
      drop: round.drop,
      // To the nearest 10 ft, or to the foot near sea level (Elizabeth City
      // is 3 ft, not 0).
      heightFt:
        Math.abs(heightM * FT_PER_M) < 50
          ? Math.round(heightM * FT_PER_M)
          : Math.round((heightM * FT_PER_M) / 10) * 10,
      end: {
        ...round.end,
        lon: Math.round(end[0] * 1e4) / 1e4,
        lat: Math.round(end[1] * 1e4) / 1e4,
      },
      totalKm: Math.round(total),
      waters,
      firstStream,
      lastClue,
      clueMi: [shortMi, longMi],
      fact: round.fact,
      factUrl: round.factUrl,
      ...(round.note ? { note: round.note } : {}),
      path,
      runs: runsOut,
    },
  };
}

/* ------------------------------------------------------------ the checks */

/**
 * Closed basins a round may end in, each with the source that says it has no
 * outlet. A route that ends inland anywhere else is left out: NHDPlus ends
 * networks at playas, sinkholes and dry washes too.
 */
const SINKS = {
  "Great Salt Lake": {
    url: "https://en.wikipedia.org/wiki/Great_Salt_Lake",
    says: "Since the lake has no outlet besides evaporation",
  },
  "Mono Lake": {
    url: "https://en.wikipedia.org/wiki/Mono_Lake",
    says: "an endorheic basin with no outlet to the ocean",
  },
  "Pyramid Lake": {
    url: "https://en.wikipedia.org/wiki/Pyramid_Lake_(Nevada)",
    says: "Pyramid Lake is an endorheic lake",
  },
  "Salton Sea": {
    url: "https://en.wikipedia.org/wiki/Salton_Sea",
    says: "a shallow, landlocked, highly saline endorheic lake",
  },
  "Walker Lake": {
    url: "https://en.wikipedia.org/wiki/Walker_Lake_(Nevada)",
    says: "has no natural outlet except absorption and evaporation",
  },
  "Honey Lake": {
    url: "https://en.wikipedia.org/wiki/Honey_Lake",
    says: "Honey Lake is an endorheic sink",
  },
  "Lake Abert": {
    url: "https://en.wikipedia.org/wiki/Lake_Abert",
    says: "Lake Abert is an endorheic body of water",
  },
  // Natural Earth has no outline for these; the screen finds them by point.
  "Humboldt Sink": {
    url: "https://en.wikipedia.org/wiki/Humboldt_Sink",
    says: "The sink has no natural outlet",
    at: [-118.6, 40.0, 15],
  },
  "Sevier Lake": {
    url: "https://en.wikipedia.org/wiki/Sevier_Lake",
    says: "Sevier Lake is an intermittent and endorheic lake",
    at: [-113.1, 38.9, 20],
  },
  "Carson Sink": {
    url: "https://en.wikipedia.org/wiki/Carson_River",
    says: "empties into the Carson Sink, an endorheic basin",
    at: [-118.4, 39.75, 25],
  },
  "Badwater Basin": {
    url: "https://en.wikipedia.org/wiki/Badwater_Basin",
    says: "Badwater Basin is an endorheic basin",
    at: [-116.8, 36.2, 15],
  },
};

/** Each closed basin's source has to say what the builder says it does. */
async function verifySinks() {
  for (const [name, s] of Object.entries(SINKS)) {
    const title = decodeURIComponent(s.url.split("/wiki/")[1]);
    const r = await get(
      `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(title.replace(/_/g, " "))}`,
    );
    const text = (Object.values(r.query.pages)[0]?.extract ?? "").replace(
      /\s+/g,
      " ",
    );
    if (!text.includes(s.says))
      throw new Error(`${s.url} no longer says "${s.says}" (${name})`);
  }
}

const WIKI = "https://en.wikipedia.org/wiki/";
const MONO_ORDER = {
  url: `${WIKI}Mono_Lake`,
  says: "issued an order (SWRCB Decision 1631) to protect Mono Lake and its tributary streams on September 28, 1994",
};
/**
 * Water a route loses on the way: diversions out of the basin, and rivers
 * that usually dry up before their end. Found by searching the Wikipedia
 * article of every water on every card, and every lake a route crosses, for
 * tunnels, aqueducts, diversions and drying (docs/hobbies.md). A round whose
 * route crosses one (a water on the card or a lake on the route, by GNIS ID,
 * or its closed basin) gets `note` on its card, or is left out where `drop`
 * says why. Every `says` is checked against its article on each build.
 * Colorado-Big Thompson, Hetch Hetchy, the Central Arizona Project and the
 * All-American Canal take water from basins no spot reaches (the Colorado's
 * is left out at the border, and no route crosses Hetch Hetchy).
 */
const DIVERTED = [
  // New York City's Delaware system: the water leaves the Delaware's basin.
  {
    gnis: [945783],
    why: [
      {
        url: `${WIKI}Cannonsville_Reservoir`,
        says: "Water from the reservoir flows through the 44-mile (71 km) West Delaware Tunnel into the Rondout Reservoir",
      },
    ],
    drop: "Cannonsville Reservoir's water goes to New York City",
  },
  {
    gnis: [960168],
    why: [
      {
        url: `${WIKI}Pepacton_Reservoir`,
        says: "Its water empties into the 25.5-mile (41.0 km) East Delaware Tunnel",
      },
    ],
    drop: "Pepacton Reservoir's water goes to New York City",
  },
  {
    gnis: [958385],
    why: [
      {
        url: `${WIKI}Neversink_Reservoir`,
        says: "Water collected in the reservoir in turn goes through the Neversink Tunnel",
      },
    ],
    drop: "Neversink Reservoir's water goes to New York City",
  },
  // The city's water ends at New York Harbor too, where the Hudson does.
  {
    gnis: [962851],
    shown: true,
    why: [
      {
        url: `${WIKI}Rondout_Reservoir`,
        says: "All this water is fed from the Rondout to West Branch Reservoir in Putnam County via the Delaware Aqueduct",
      },
    ],
    note: "Most of Rondout Reservoir's water goes to New York City by the Delaware Aqueduct. This drop takes what the dam lets go, down Rondout Creek to the Hudson.",
  },
  {
    gnis: [964601],
    shown: true,
    why: [
      {
        url: `${WIKI}Schoharie_Reservoir`,
        says: "Water from the Schoharie Reservoir flows to New York City through the 16-mile-long (26 km) Shandaken Tunnel",
      },
    ],
    note: "Most of Schoharie Reservoir's water goes to New York City by the Shandaken Tunnel. This drop takes what the dam lets go, down Schoharie Creek to the Mohawk.",
  },
  {
    gnis: [942641],
    shown: true,
    why: [
      {
        url: `${WIKI}Ashokan_Reservoir`,
        says: "Water from the Ashokan flows into Olivebridge, New York, and enters the 92-mile (148 km) Catskill Aqueduct",
      },
    ],
    note: "Most of Ashokan Reservoir's water goes to New York City by the Catskill Aqueduct. This drop takes what spills down Esopus Creek to the Hudson.",
  },
  {
    gnis: [255079, 254908],
    why: [
      {
        url: `${WIKI}Trinity_River_(California)`,
        says: "diverting 72 percent of the total river flow and as much as 90 percent at certain times",
      },
    ],
    drop: "most of Trinity Lake's water goes through the Clear Creek Tunnel to the Sacramento",
  },
  {
    gnis: [619370],
    why: [
      {
        url: `${WIKI}Quabbin_Reservoir`,
        says: "The 25-mile (40 km) Quabbin Aqueduct carries water from Quabbin Reservoir directly to Wachusett Reservoir, diverting it out of the Connecticut River watershed.",
      },
    ],
    drop: "Quabbin Reservoir's water goes to Boston",
  },
  // Los Angeles's Mono Basin intakes; the 1994 order keeps the creeks running.
  {
    gnis: [262402],
    why: [
      {
        url: `${WIKI}Lee_Vining_Creek`,
        says: "A portion of the creek is diverted into the Second Los Angeles Aqueduct",
      },
      MONO_ORDER,
    ],
    note: "Los Angeles still takes water from Lee Vining Creek for its aqueduct, but a 1994 state order keeps the creek flowing into Mono Lake, so the drop ends there.",
  },
  {
    // Grant Lake only: Walker and Parker Creeks join Rush Creek below it.
    gnis: [260769],
    shown: true,
    why: [
      {
        url: `${WIKI}Rush_Creek_(Mono_County,_California)`,
        says: "diversions of water from Grant Lake into the Los Angeles aqueduct began",
      },
      MONO_ORDER,
    ],
    note: "Los Angeles still takes water from Rush Creek at Grant Lake for its aqueduct, but a 1994 state order keeps the creek flowing into Mono Lake, so the drop ends there.",
  },
  {
    sink: "Pyramid Lake",
    why: [
      {
        url: `${WIKI}Truckee_River`,
        says: "the diversion of approximately one-third of the river flow at the Derby Dam to the Lahontan Valley",
      },
    ],
    note: "About a third of the Truckee is taken at Derby Dam to farms in the Lahontan Valley. The rest of it ends in Pyramid Lake.",
  },
  // Closed basins that are dry most years: the drop gets there in a wet one.
  {
    gnis: [274486],
    why: [
      {
        url: `${WIKI}Whitewater_River_(California)`,
        says: "the Whitewater River often flows above ground in the upper canyon of the San Bernardino Mountains",
      },
      {
        url: `${WIKI}Whitewater_River_(California)`,
        says: "During rare floods, surface water may reach the endorheic basin of the Salton Sea, below sea level.",
      },
    ],
    note: "The Whitewater often runs on the surface in its upper canyon, but its water reaches the Salton Sea in rare floods.",
  },
  {
    sink: "Honey Lake",
    why: [
      {
        url: `${WIKI}Susan_River_(California)`,
        says: "to intermittent Honey Lake",
      },
      {
        url: `${WIKI}Susan_River_(California)`,
        says: "is extensively modified by a complicated system of canals and levees for irrigation",
      },
    ],
    note: "Below Litchfield the Susan River runs through canals and levees built for irrigation, and Honey Lake comes and goes.",
  },
  {
    sink: "Sevier Lake",
    why: [
      {
        url: `${WIKI}Sevier_River`,
        says: "only about 32,900 acre-feet (40,600,000 m3) of that reached Sevier Lake, and mostly in wet years",
      },
    ],
    note: "The Sevier is used so much for irrigation that Sevier Lake is usually dry. Water reaches it mostly in wet years.",
  },
  {
    sink: "Humboldt Sink",
    why: [
      {
        url: `${WIKI}Humboldt_River`,
        says: "The Humboldt empties into an intermittent lake in the Humboldt Sink",
      },
      {
        url: `${WIKI}Humboldt_River`,
        says: "partly due to water removal from the river for irrigation, especially near Lovelock",
      },
    ],
    note: "Some of the Humboldt is taken for irrigation near Lovelock, and the lake in the Humboldt Sink comes and goes.",
  },
  {
    sink: "Carson Sink",
    why: [
      {
        url: `${WIKI}Carson_River`,
        says: "much of the water is used for irrigation in the vicinity of Fallon, with limited flows continuing northeast into the Carson Sink",
      },
    ],
    note: "Below Lahontan Dam much of the Carson is used for irrigation around Fallon, and only a little goes on to the Carson Sink.",
  },
  {
    sink: "Badwater Basin",
    why: [
      {
        url: `${WIKI}Amargosa_River`,
        says: "Except during flash floods that occur after cloudbursts, most of the course of the Amargosa River is dry on the surface.",
      },
    ],
    note: "The Amargosa is dry on the surface for most of its course, so the drop reaches Badwater Basin after a cloudburst.",
  },
  // Rivers that usually dry up before their end.
  {
    gnis: [861097],
    why: [
      {
        url: `${WIKI}Reese_River`,
        says: "in most years, the Reese dwindles into a chain of shallow pools long before it reaches the main stem",
      },
    ],
    drop: "the Reese River dries up before the Humboldt in most years",
  },
  {
    gnis: [273405, 238770],
    why: [
      {
        url: `${WIKI}Salinas_River_(California)`,
        says: "The river now typically remains dry or without flow for the majority of the year",
      },
    ],
    drop: "the Salinas River is dry most of the year",
  },
  {
    gnis: [273539],
    why: [
      {
        url: `${WIKI}Santa_Ana_River`,
        says: "In Anaheim, the entire flow of the river (except during wet seasons) is diverted into spreading grounds",
      },
    ],
    drop: "the Santa Ana River goes into spreading grounds in Anaheim except in wet seasons",
  },
];

/** The rounds each of the third audit's card rules changed, for the report. */
const ruleHits = new Map();
function hit(rule, round) {
  if (!ruleHits.has(rule)) ruleHits.set(rule, new Set());
  ruleHits.get(rule).add(round.id);
}

/** The reservoirs a card note names, which the card lists too. */
let shown = null;
const SHOWN_LAKES = () =>
  (shown ??= new Set(DIVERTED.filter((d) => d.shown).flatMap((d) => d.gnis)));

/** Checks every quote DIVERTED rests on, against today's article. */
async function verifyDiverted() {
  for (const d of DIVERTED)
    for (const w of d.why) {
      const title = decodeURIComponent(w.url.split("/wiki/")[1]).replace(
        /_/g,
        " ",
      );
      const r = await get(
        `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(title)}`,
      );
      const text = (Object.values(r.query.pages)[0]?.extract ?? "").replace(
        /\s+/g,
        " ",
      );
      if (!text.includes(w.says))
        throw new Error(`${w.url} no longer says "${w.says}"`);
    }
}

/** The Great Lakes drain to the sea through Canada, by the St. Lawrence. */
const GREAT_LAKES = new Set([
  "Lake Superior",
  "Lake Michigan",
  "Lake Huron",
  "Lake Erie",
  "Lake Ontario",
  "Lake Saint Clair",
  "Lake St. Clair",
]);

/** Canals a route may follow, and why. Any other canal leaves a round out. */
const CANALS = {
  "Chicago Sanitary and Ship Canal":
    "built in 1900 to carry the Chicago River to the Des Plaines",
  "Lake Washington Ship Canal": "Lake Washington's outlet since 1916",
};

/** What every check reads: GNIS, Natural Earth's coast, borders and seas. */
async function geoContext() {
  const ne = async (f) =>
    JSON.parse((await get(`${NE}${f}.geojson`, { json: false })).toString());
  const coast = await ne("ne_10m_coastline");
  const borders = await ne("ne_10m_admin_0_boundary_lines_land");
  const lakes = await ne("ne_10m_lakes");
  const marine = await ne("ne_10m_geography_marine_polys");
  const states = await ne("ne_10m_admin_1_states_provinces");
  const lines = (gj) =>
    gj.features.flatMap((f) =>
      f.geometry.type === "LineString"
        ? [f.geometry.coordinates]
        : f.geometry.coordinates,
    );
  const intl = borders.features.filter((f) => {
    const p = f.properties;
    const two = [p.adm0_left, p.adm0_right, p.ADM0_LEFT, p.ADM0_RIGHT].join();
    return /United States/.test(two) && /(Canada|Mexico)/.test(two);
  });
  const great = lakes.features.filter((f) =>
    GREAT_LAKES.has(f.properties.name),
  );
  const box = (g) => {
    const b = [180, 90, -180, -90];
    for (const ring of ringsOf(g))
      for (const c of ring) {
        b[0] = Math.min(b[0], c[0]);
        b[1] = Math.min(b[1], c[1]);
        b[2] = Math.max(b[2], c[0]);
        b[3] = Math.max(b[3], c[1]);
      }
    return b;
  };
  const seas = marine.features
    .filter((f) => {
      const b = box(f.geometry);
      return b[2] > -130 && b[0] < -60 && b[3] > 24 && b[1] < 50;
    })
    .map((f) => ({
      name: f.properties.name,
      geom: f.geometry,
      b: box(f.geometry),
      edge: segmentIndex(ringsOf(f.geometry), 0.5),
    }));
  const us = states.features
    .filter((f) => f.properties.adm0_a3 === "USA")
    .map((f) => ({
      name: f.properties.name,
      geom: f.geometry,
      b: box(f.geometry),
    }));
  return {
    coast: segmentIndex(lines(coast), 0.25),
    border: segmentIndex(lines({ features: intl }), 0.25),
    great: segmentIndex(
      great.flatMap((f) => ringsOf(f.geometry)),
      0.25,
    ),
    seas,
    us,
    gnis: null,
  };
}

const inBox = (b, p, pad = 0) =>
  p[0] >= b[0] - pad &&
  p[0] <= b[2] + pad &&
  p[1] >= b[1] - pad &&
  p[1] <= b[3] + pad;

/** The state a point is in, or the nearest one within `pad` degrees. */
function stateAt(ctx, p) {
  for (const s of ctx.us)
    if (inBox(s.b, p) && inPolygon(s.geom, p)) return s.name;
  let best = null;
  let bd = Infinity;
  for (const s of ctx.us) {
    if (!inBox(s.b, p, 0.3)) continue;
    const d = segmentIndex(ringsOf(s.geom), 0.5).near(p);
    if (d < bd) {
      bd = d;
      best = s.name;
    }
  }
  return bd < 25 ? best : null;
}

/** The sea a mouth opens on, by Natural Earth's marine areas. */
function seaAt(ctx, p) {
  let best = null;
  let bd = Infinity;
  for (const s of ctx.seas) {
    if (!inBox(s.b, p, 0.3)) continue;
    const d = inPolygon(s.geom, p) ? 0 : s.edge.near(p);
    const area = (s.b[2] - s.b[0]) * (s.b[3] - s.b[1]);
    // Inside, or nearest; a bay before the ocean round it.
    const score = d + area * 1e-6;
    if (d < 15 && score < bd) {
      bd = score;
      best = s.name;
    }
  }
  if (!best) return null;
  if (best === "North Atlantic Ocean" || best === "Sargasso Sea")
    return "Atlantic Ocean";
  if (best === "North Pacific Ocean" || best === "Columbia River")
    return "Pacific Ocean";
  if (best === "Salish Sea") {
    // Puget Sound runs north to Deception Pass and Admiralty Inlet; west of
    // them is the Strait of Juan de Fuca.
    if (p[0] < -122.8 && p[1] >= 48) return "Strait of Juan de Fuca";
    if (p[1] < 48.42) return "Puget Sound";
    return "Salish Sea";
  }
  return best;
}

/** A river's mouth on Wikidata (P403), with every water that's part of it. */
async function wikiMouth(gnisId) {
  if (!gnisId) return null;
  const q = `SELECT ?mouth ?mouthLabel ?upLabel ?coord WHERE {
  ?river wdt:P590 "${gnisId}" ; wdt:P403 ?mouth .
  OPTIONAL { ?mouth wdt:P625 ?coord . }
  OPTIONAL { ?mouth (wdt:P361|wdt:P206)* ?up . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
  const res = await get(
    "https://query.wikidata.org/sparql?format=json&query=" +
      encodeURIComponent(q),
  );
  const rows = res.results.bindings;
  if (!rows.length) return null;
  const names = new Set();
  let at = null;
  for (const r of rows) {
    if (r.mouthLabel) names.add(r.mouthLabel.value);
    if (r.upLabel) names.add(r.upLabel.value);
    const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(r.coord?.value ?? "");
    if (m && !at) at = [Number(m[1]), Number(m[2])];
  }
  return { mouth: rows[0].mouthLabel?.value ?? null, names, at };
}

/**
 * The waters Wikidata says a river runs on into (its mouth, the mouth's
 * mouth...), each with its GNIS ID, and the river's English Wikipedia title.
 */
async function wikiChain(gnisId) {
  if (!gnisId) return null;
  const q = `SELECT ?m ?mLabel ?g ?title WHERE {
  ?river wdt:P590 "${gnisId}" ; wdt:P403+ ?m .
  OPTIONAL { ?m wdt:P590 ?g . }
  OPTIONAL { ?a schema:about ?river ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
  const res = await get(
    "https://query.wikidata.org/sparql?format=json&query=" +
      encodeURIComponent(q),
  );
  const rows = res.results.bindings;
  return {
    title: rows.find((r) => r.title)?.title.value ?? null,
    chain: rows
      .filter((r) => r.g)
      .map((r) => ({ name: r.mLabel?.value, gnis: Number(r.g.value) })),
  };
}

/** A Wikipedia article's plain text, whitespace folded. */
async function wikiText(title) {
  const r = await get(
    `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&titles=${encodeURIComponent(title)}`,
  );
  return (Object.values(r.query.pages)[0]?.extract ?? "").replace(/\s+/g, " ");
}

/**
 * Bays big enough to be the answer that Natural Earth leaves in the ocean,
 * with the ocean they're part of. The card names one when the last river's
 * Wikidata mouth is that bay, GNIS's point for it is within 30 km of the
 * end, and the river's article says it flows into it.
 */
const HEADLINE_BAYS = { "Narragansett Bay": "Atlantic Ocean" };

/** The ocean each named sea is part of. */
const OCEAN_OF = {
  ...HEADLINE_BAYS,
  "Gulf of Mexico": "Atlantic Ocean",
  "Gulf of Maine": "Atlantic Ocean",
  "Massachusetts Bay": "Atlantic Ocean",
  "Long Island Sound": "Atlantic Ocean",
  "Delaware Bay": "Atlantic Ocean",
  "Chesapeake Bay": "Atlantic Ocean",
  "Albemarle Sound": "Atlantic Ocean",
  "Pamlico Sound": "Atlantic Ocean",
  "Atlantic Ocean": "Atlantic Ocean",
  "San Francisco Bay": "Pacific Ocean",
  "Monterey Bay": "Pacific Ocean",
  "Puget Sound": "Pacific Ocean",
  "Strait of Juan de Fuca": "Pacific Ocean",
  "Salish Sea": "Pacific Ocean",
  "Pacific Ocean": "Pacific Ocean",
};

const LOWER_48 = [
  "Alabama",
  "Arizona",
  "Arkansas",
  "California",
  "Colorado",
  "Connecticut",
  "Delaware",
  "Florida",
  "Georgia",
  "Idaho",
  "Illinois",
  "Indiana",
  "Iowa",
  "Kansas",
  "Kentucky",
  "Louisiana",
  "Maine",
  "Maryland",
  "Massachusetts",
  "Michigan",
  "Minnesota",
  "Mississippi",
  "Missouri",
  "Montana",
  "Nebraska",
  "Nevada",
  "New Hampshire",
  "New Jersey",
  "New Mexico",
  "New York",
  "North Carolina",
  "North Dakota",
  "Ohio",
  "Oklahoma",
  "Oregon",
  "Pennsylvania",
  "Rhode Island",
  "South Carolina",
  "South Dakota",
  "Tennessee",
  "Texas",
  "Utah",
  "Vermont",
  "Virginia",
  "Washington",
  "West Virginia",
  "Wisconsin",
  "Wyoming",
];

const SAME_SEA = {
  "Pacific Ocean": ["Pacific Ocean", "North Pacific Ocean"],
  "Atlantic Ocean": ["Atlantic Ocean", "North Atlantic Ocean"],
  "Puget Sound": ["Puget Sound", "Salish Sea"],
  "Strait of Juan de Fuca": ["Strait of Juan de Fuca", "Salish Sea"],
  "Salish Sea": ["Salish Sea"],
  "Gulf of Mexico": ["Gulf of Mexico", "Gulf of America"],
  // Wikipedia, Suisun Bay: "a northeastern extension of San Francisco Bay",
  // and San Pablo Bay its "northern extension".
  "San Francisco Bay": ["San Francisco Bay", "Suisun Bay", "San Pablo Bay"],
  // Wikipedia: "Badwater Basin is an endorheic basin in ... Death Valley".
  "Badwater Basin": ["Badwater Basin", "Death Valley"],
};

const NLDI_PROC = "https://api.water.usgs.gov/nldi/pygeoapi/processes";

async function terminals(comids) {
  const ids = [...new Set(comids.filter(Boolean))];
  const attrs = await flowAttrs(ids);
  return new Map(ids.map((id) => [id, Number(attrs.get(id)?.terminalpa)]));
}

/**
 * Every automatic check on a built round (scripts/downstream-checks.mjs has
 * the pure parts). Returns what fails, what was fixed on the way, and what
 * the round's end is when the spot list didn't say.
 */
async function checkRound(b, round, ctx) {
  const problems = [...b.issues];
  const notes = [];
  const r = b.rec;
  if (!r.firstStream) problems.push("no named stream");

  // Names: each water's GNIS ID, current and official.
  const rename = new Map();
  const feature = new Map();
  for (const s of b.stretches) {
    if (!s.name || rename.has(s.name)) continue;
    const c = nameCheck(s.name, s.id, ctx.gnis, {
      end: s.end,
      byName: ctx.gnisByName,
    });
    if (c.problem) problems.push(c.problem);
    if (c.feature) feature.set(s.name, c.feature);
    if (c.renamed) {
      notes.push(c.renamed);
      // A name GNIS has restored in a Native language (General Creek is now
      // "dukMéʔem wáťa" there) goes beside the one on every map and
      // gauge, so a player can find it.
      const restored =
        /[^\x20-\x7e]/.test(c.name) && !/[^\x20-\x7e]/.test(s.name);
      rename.set(s.name, restored ? `${s.name} (${c.name})` : c.name);
    } else rename.set(s.name, s.name);
  }
  if (process.env.DS_WATERS_LOG)
    appendFileSync(
      process.env.DS_WATERS_LOG,
      [
        ...[...feature].map(([nm, f]) => ({
          name: nm,
          gname: f.name,
          id: f.id,
        })),
        ...b.lakesOn
          .filter((l) => l.gnis)
          .map((l) => ({ name: l.name, gname: l.name, id: l.gnis })),
      ]
        .map((x) => JSON.stringify({ round: round.id, ...x }) + "\n")
        .join(""),
    );
  // Places: each stream ends at its GNIS mouth, and each lake is the one
  // NHD high resolution names along the same stretch.
  {
    const named = b.stretches.filter((t) => t.name);
    // NHDPlus's lakes, and the ones NHD high resolution named in a chain.
    const lakeNames = new Set(b.lakesOn.map((l) => l.name).filter(Boolean));
    for (const [nm, f] of feature)
      if (
        /^(Lake|Reservoir)$/.test(f.cls) &&
        /^Lake\b|\b(Lake|Reservoir|Pond)$/.test(nm)
      )
        lakeNames.add(nm);
    const lastStream = named.findLast((t) => !lakeNames.has(t.name))?.name;
    for (const [nm, f] of feature) {
      const mine = named.filter((t) => t.name === nm);
      if (lakeNames.has(nm)) {
        const hr = await hrLakeNames(mine.flatMap((t) => t.pts));
        // Wisconsin's flowages carry a number in NHD high resolution
        // ("Lake Dubay 4890" for GNIS's Lake Du Bay).
        const bare = (x) =>
          x
            .toLowerCase()
            .replace(/\s+\d+$/, "")
            .replace(/[^a-z]/g, "");
        if (!hr.some((x) => bare(x) === bare(nm)))
          problems.push(
            `NHD high resolution calls the lake at ${mine[0].from.toFixed(1)} km ${hr.length ? hr.join(" or ") : "nothing"}, not ${nm}`,
          );
        continue;
      }
      // A canal's or a bay's GNIS point isn't a mouth.
      if (/^(Bay|Sea|Gut|Canal)$/.test(f.cls)) continue;
      // NHD high resolution's name along the stretch, at up to five points:
      // most of the ones it names have to be this stream (NHDPlus calls
      // Brodhead Creek "McMichael Creek" below Stroudsburg).
      {
        const path = mine.flatMap((t) => t.pts);
        const cum = [0];
        for (let i = 1; i < path.length; i++)
          cum.push(cum[i - 1] + km(path[i - 1], path[i]));
        const total = cum.at(-1);
        if (total >= 0.3) {
          const n = Math.min(5, Math.max(1, Math.round(total / 3)));
          let agree = 0;
          const other = new Map();
          for (let k = 0; k < n; k++) {
            const at = (total * (k + 0.5)) / n;
            const i = Math.max(
              1,
              cum.findIndex((d) => d >= at),
            );
            const names = await hrStreamsAt(path[i]);
            if (process.env.DS_DEBUG)
              notes.push(
                `HR at ${path[i]} for ${nm}: ${names.join(", ") || "none"}`,
              );
            if (!names.length) continue;
            if (names.includes(nm) || names.includes(f.name)) agree++;
            else for (const x of names) other.set(x, (other.get(x) ?? 0) + 1);
          }
          // One stray name in an estuary's five points (a tributary within
          // 60 m) isn't enough; on a short stretch, its one point is.
          const said = [...other].sort((a, z) => z[1] - a[1])[0];
          const counted = agree + (said ? said[1] : 0);
          if (said && said[1] > agree && (said[1] >= 2 || n === 1))
            problems.push(
              `NHD high resolution calls ${nm} ${said[0]} at ${said[1]} of ${counted} points`,
            );
        }
      }
      const lastT = mine.at(-1);
      const next = named[named.indexOf(lastT) + 1];
      const p = mouthCheck({
        name: nm,
        feature: f,
        end: lastT.end,
        last: nm === lastStream ? mine.flatMap((t) => t.pts) : null,
        lake: next && lakeNames.has(next.name) ? next.pts : null,
      });
      if (p) problems.push(p);
    }
  }
  if ([...rename].some(([a, z]) => a !== z)) {
    const to = (n) => (n ? (rename.get(n) ?? n) : n);
    for (const w of r.waters) w.name = to(w.name);
    // Two rows that a rename made one water are one row.
    r.waters = r.waters.filter(
      (w, i, a) => i === 0 || a[i - 1].name !== w.name,
    );
    r.firstStream = r.waters.find((w) => w.name === to(r.firstStream?.name));
    if (r.lastClue.kind === "river") r.lastClue.name = to(r.lastClue.name);
    for (const run of r.runs) run[1] = to(run[1]);
    r.runs = r.runs.filter((run, i, a) => i === 0 || a[i - 1][1] !== run[1]);
    for (const s of b.stretches) s.name = to(s.name);
  }

  // Water lost on the way (DIVERTED): a note on the card, or left out.
  {
    const ids = new Set([
      ...[...feature.values()].map((f) => f.id),
      ...b.lakesOn.map((l) => l.gnis).filter(Boolean),
    ]);
    const sink =
      round.sink ?? (round.end?.kind === "sink" ? round.end.sea : null);
    const said = [];
    for (const d of DIVERTED) {
      if (!(d.gnis?.some((g) => ids.has(g)) || (d.sink && d.sink === sink)))
        continue;
      if (d.drop) problems.push(`diverted: ${d.drop}`);
      else said.push(d.note);
    }
    if (said.length && !round.note) r.note = said.join(" ");
  }

  // Gauges: USGS's own names for the water at each one, in order.
  const nw = await get(
    `${NLDI}/comid/${b.startComid}/navigation/DM/nwissite?f=json&distance=9999`,
  );
  const gauges = [];
  for (const f of nw.features ?? []) {
    const at = b.gaugeKm(
      Number(f.properties.comid),
      Number(f.properties.measure),
    );
    if (at == null || at < -0.05 || at > r.totalKm + 0.5) continue;
    gauges.push({ id: f.properties.identifier, name: f.properties.name, at });
  }
  gauges.sort((x, y) => x.at - y.at);
  const last =
    r.lastClue.kind === "river" ? r.lastClue.name : r.firstStream?.name;
  const gc = gaugeCheck(
    b.stretches.filter((s) => s.name),
    gauges,
    { last },
  );
  problems.push(...gc.problems);

  // The spot and its GNIS feature.
  if (round.spot) {
    const g = round.spot.gnis ? ctx.gnis.get(round.spot.gnis) : null;
    if (round.spot.gnis && !g)
      problems.push(`GNIS ID ${round.spot.gnis} isn't in the GNIS file`);
    const wd =
      round.spot.wd ?? ctx.wiki?.get(round.spot.gnis ?? round.spot.wiki);
    if (g) {
      const sc = spotCheck({
        place: round.spot.alias
          ? round.place.replace(round.spot.alias, g.name)
          : round.place,
        kind: round.spot.kind,
        drop: round.drop,
        gnis: { name: g.name, pt: [g.lon, g.lat] },
        wd,
      });
      problems.push(...sc.problems);
      // A pass's drop is below the pass, the way water leaves it.
      if (round.spot.kind === "pass") {
        const top = await heightAt([g.lon, g.lat]);
        if (!(b.heightM < top))
          problems.push(
            `the drop (${Math.round(b.heightM / 0.3048)} ft) isn't below ${g.name} (${Math.round(top / 0.3048)} ft at its GNIS point)`,
          );
      }
      if (
        g.state !== (round.state ?? stateAt(ctx, round.drop)) &&
        !round.region.includes(g.state)
      )
        problems.push(
          `${g.name} is in ${g.state}, but the round says ${round.region}`,
        );
    } else if (wd) {
      const d = km(wd, round.drop);
      if (d > 1)
        problems.push(
          `the drop is ${d.toFixed(1)} km from where Wikipedia puts ${round.place}`,
        );
    } else
      problems.push(
        "the spot has neither a GNIS feature nor Wikipedia's coordinates",
      );
  }

  // The height: 3DEP answered.
  if (!(b.heightM > -100 && b.heightM < 4500))
    problems.push(`3DEP gave no height (${b.heightM})`);

  // The route stays in the US, off the borders.
  for (let i = 0; i < b.pts.length; i += 1) {
    const d = ctx.border.near(b.pts[i].c);
    if (d < 1.5) {
      problems.push(
        `the route meets the border with ${b.pts[i].c[1] > 40 ? "Canada" : "Mexico"} at ${b.pts[i].km.toFixed(0)} km`,
      );
      break;
    }
  }

  // Canals and pipes. A river carried through a dam keeps its own name in a
  // short pipe or channel (the Missouri's outlet works); anything else that's
  // a canal has to be one the builder knows.
  for (let i = 0; i < b.named.length; i++) {
    const ft = b.named[i].l.a.ftype;
    if (ft !== "CanalDitch" && ft !== "Pipeline" && ft !== "Coastline")
      continue;
    let j = i;
    let len = 0;
    while (
      j < b.named.length &&
      b.named[j].l.a.ftype === ft &&
      b.named[j].name === b.named[i].name
    )
      len += Number(b.named[j++].l.a.lengthkm) || 0;
    const name = b.named[i].name;
    const before = b.named[i - 1]?.name;
    const after = b.named[j]?.name;
    const ok =
      (ft === "CanalDitch" && CANALS[name]) ||
      (ft !== "Coastline" &&
        name &&
        (name === before || name === after) &&
        len <= 40) ||
      (!name && ft === "CanalDitch" && len < 0.5);
    if (!ok)
      problems.push(
        `${len.toFixed(1)} km of ${ft} (${name ?? "unnamed"}) at the route's ${b.named[i].l.comid}`,
      );
    else if (!CANALS[name] && len > 5)
      notes.push(
        `${len.toFixed(1)} km of ${name} is a ${ft} in NHDPlus, the river's own channel`,
      );
    i = j - 1;
  }

  // How the route ends.
  const end = [r.end.lon, r.end.lat];
  const toCoast = ctx.coast.near(end, 1);
  const onGreat = ctx.great.near(end, 1);
  let auto = null;
  if (onGreat < 5)
    problems.push(
      "ends in the Great Lakes, which reach the sea through Canada",
    );
  else if (round.sink || (!round.end && toCoast > 8)) {
    const lake = round.sink ?? b.sinkName;
    if (!lake || !SINKS[lake])
      problems.push(
        `ends inland (${toCoast.toFixed(0)} km from the coast), not in a closed basin the builder knows`,
      );
    else auto = { kind: "sink", sea: lake };
  } else if (toCoast > 8)
    problems.push(`the sea route ends ${toCoast.toFixed(0)} km from the coast`);
  else {
    const sea = seaAt(ctx, end);
    if (!sea) problems.push("no named sea at the mouth");
    else if (/Pontchartrain|Golfo|Straits of Florida/.test(sea))
      problems.push(`ends in ${sea}`);
    else auto = { kind: "sea", sea };
  }
  let named = round.end?.sea ?? auto?.sea;
  if (
    round.end &&
    auto &&
    auto.sea !== round.end.sea &&
    !(SAME_SEA[round.end.sea] ?? []).includes(auto.sea)
  )
    notes.push(
      `Natural Earth names the mouth ${auto.sea}; the round says ${round.end.sea}`,
    );
  // Wikidata's mouth for the last river has to agree with the card.
  const lastRun = [...b.stretches]
    .reverse()
    .find((s) => s.name && !/\b(Lake|Reservoir|Sound|Bay)$/.test(s.name));
  const wm = lastRun ? await wikiMouth(lastRun.id) : null;
  // The bay the river ends in, from its Wikidata mouth, where GNIS has the
  // bay near the end and the river's article says it flows into it. A big
  // one Natural Earth misses (Narragansett Bay) is the answer; a small one
  // (Newark Bay, Tillamook Bay) goes on the line under it.
  let bay = null;
  if ((auto?.kind ?? round.end?.kind) === "sea" && lastRun) {
    const wc = await wikiChain(lastRun.id);
    const near = (wc?.chain ?? [])
      .map((m) => ({ ...m, f: ctx.gnis.get(m.gnis) }))
      .filter((m) => m.f?.cls === "Bay")
      .map((m) => ({ ...m, d: km([m.f.lon, m.f.lat], end) }))
      .filter((m) => m.d <= (HEADLINE_BAYS[m.f.name] ? 30 : 15))
      .sort((a, z) => a.d - z.d)[0];
    if (near && wc.title) {
      const text = await wikiText(wc.title);
      const name = near.f.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // "flows into Tillamook Bay", "entering the southeast end of Tillamook
      // Bay", "the entrance to the river from Narragansett Bay"; but not
      // "near the entrance to Mission Bay".
      const into = new RegExp(
        `\\b(into|enters|entering|to|from)( the)?( [a-z]+){0,3} ${name}`,
      );
      const near_ = new RegExp(`\\bnear (the entrance to )?${name}`);
      const says = into.test(text) && !near_.test(text);
      if (says) bay = near.f.name;
      else
        notes.push(
          `Wikidata's mouth for ${lastRun.name} is ${near.f.name}, but its article doesn't say it flows into it`,
        );
    } else if (near) {
      // A fork with no article of its own (the South Fork Skagit): the bay's
      // article has to say its river empties into it.
      const river = lastRun.name.replace(
        /^(North|South|East|West|Middle) Fork /,
        "",
      );
      const text = await wikiText(near.f.name);
      const r = river.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`${r}[^.]{0,80}\\b(empt|flows|drains|enters)`).test(text))
        bay = near.f.name;
    }
  }
  if (bay && HEADLINE_BAYS[bay] && auto?.kind === "sea" && !round.end) {
    auto.sea = bay;
    bay = null;
  }
  if (bay === (round.end?.sea ?? auto?.sea)) bay = null;
  named = round.end?.sea ?? auto?.sea;
  // It agrees when its mouth is the card's sea or part of it, the ocean the
  // sea is part of, or a bay Wikipedia places within 30 km of where NHDPlus
  // ends the river.
  if (named) {
    const ok = [named, ...(SAME_SEA[named] ?? [])];
    const ocean = OCEAN_OF[named];
    if (!wm)
      problems.push(
        `Wikidata has no mouth for ${lastRun?.name ?? "the last river"}`,
      );
    else if (
      ![...wm.names].some((n) => ok.includes(n)) &&
      !(
        ocean &&
        [...wm.names].some((n) => n === ocean || n === `North ${ocean}`)
      ) &&
      !(
        wm.at &&
        km(wm.at, end) < 30 &&
        round.end?.kind !== "sink" &&
        auto?.kind !== "sink"
      )
    )
      problems.push(
        `Wikidata says ${lastRun.name} ends in ${wm.mouth}, not ${named}`,
      );
  }

  // A ditch, a drain or a lateral on the card is a farm's water, not the
  // drop's river, unless it's a canal the builder knows.
  for (const w of r.waters)
    if (
      /\b(Ditch|Drain|Lateral|Canal|Aqueduct|Flume|Diversion|Ship Channel)\b/.test(
        w.name,
      ) &&
      !CANALS[w.name]
    )
      problems.push(`${w.name} on the card is a ditch or a canal`);
  // A name GNIS keeps for a feature that's gone (a stream under a reservoir).
  for (const w of r.waters)
    if (/\(historical\)/.test(w.name))
      problems.push(`${w.name} on the card is a historical name`);
  // A lake's drop starts in the lake or its outlet; a pond with no stream
  // out (Walden Pond) isn't on the river network.
  if (round.spot?.kind === "lake" && !(r.waters[0]?.km <= 0.6))
    problems.push(
      `the lake's first water is ${r.waters[0]?.name} at ${r.waters[0]?.km} km, not the lake or its outlet`,
    );

  // Long enough for two clues a player can read: at least 7 miles.
  if (r.totalKm < 12) problems.push(`the route is only ${r.totalKm} km`);
  if (!(r.clueMi[0] < r.clueMi[1] && r.clueMi[1] * 1.609344 < r.totalKm))
    problems.push(`the clues (${r.clueMi.join(", ")} mi) don't fit the route`);

  // A sanity check on the length against the crow's flight.
  const crow = km(round.drop, end);
  if (crow > 5 && r.totalKm / crow > 6)
    problems.push(
      `the route is ${(r.totalKm / crow).toFixed(1)} times the straight line`,
    );

  // Divides: 200 m round the drop has to reach the same end, and where the
  // points fall in other catchments, the raindrop trace has to agree.
  // The screen already measured a new spot's catchment; the first rounds
  // look theirs up.
  const here =
    round.margin != null
      ? { comid: round.comid, margin: round.margin }
      : (await catchmentsAt([round.drop]))[0];
  if (here?.comid !== b.startComid)
    problems.push(
      `the catchment polygon under the drop is ${here?.comid}, not the NLDI's ${b.startComid}`,
    );
  const probes =
    here && here.margin >= 0.2
      ? []
      : [0, 90, 180, 270].map((d) => offset(round.drop, d, 0.2));
  const pc = (await catchmentsAt(probes)).map((x) => x?.comid ?? null);
  const tp = await terminals([b.startComid, ...pc]);
  const mine = tp.get(b.startComid);
  if (pc.some((c) => !c || tp.get(c) !== mine))
    problems.push("within 200 m of a divide to another end");
  else if (pc.some((c) => c !== b.startComid)) {
    const tr = await postJson(`${NLDI_PROC}/nldi-flowtrace/execution?f=json`, {
      inputs: [
        { id: "lat", value: String(round.drop[1]), type: "text/plain" },
        { id: "lon", value: String(round.drop[0]), type: "text/plain" },
        { id: "direction", value: "down", type: "text/plain" },
      ],
    }).catch((e) => ({ error: e.message }));
    const tc = Number(
      tr.features?.find((f) => f.properties?.comid)?.properties.comid,
    );
    if (!tc) problems.push(`no raindrop trace (${tr.error ?? "empty"})`);
    else if (
      tc !== b.startComid &&
      !b.lines.slice(0, 3).some((l) => l.comid === tc)
    )
      problems.push(
        `the raindrop trace reaches ${tc}, not the catchment's ${b.startComid}`,
      );
    else notes.push("near a catchment edge; the raindrop trace agrees");
  }
  // The first rounds were checked by hand (the 2026-11-28 audit); where a
  // check can't see what the audit did, the round says why.
  for (const w of round.waive ?? []) {
    const i = problems.findIndex((p) => p.includes(w.match));
    if (i < 0)
      throw new Error(`${round.id} waives "${w.match}", which no longer fails`);
    notes.push(`waived: ${problems[i]} (${w.why})`);
    problems.splice(i, 1);
  }
  return { problems, notes, gauges: gc, auto, wikiMouth: wm, lastRun, bay };
}

/* ------------------------------------------------------------ the lakes */

/**
 * Natural Earth's lakes near any route, simplified to what the pixel map can
 * draw, plus each closed basin's lake outline for scoring a pin inside it.
 */
async function buildLakes(rounds) {
  const files = ["ne_10m_lakes", "ne_10m_lakes_north_america"];
  const boxes = rounds.map((r) => {
    const b = [180, 90, -180, -90];
    for (let i = 0; i < r.path.length; i += 3) {
      b[0] = Math.min(b[0], r.path[i]);
      b[1] = Math.min(b[1], r.path[i + 1]);
      b[2] = Math.max(b[2], r.path[i]);
      b[3] = Math.max(b[3], r.path[i + 1]);
    }
    return [b[0] - 3, b[1] - 2, b[2] + 3, b[3] + 2];
  });
  const verts = [];
  for (const r of rounds)
    for (let i = 0; i < r.path.length; i += 3 * 4)
      verts.push([r.path[i], r.path[i + 1]]);
  const out = [];
  const seen = new Set();
  for (const file of files) {
    const gj = JSON.parse(
      (await get(`${NE}${file}.geojson`, { json: false })).toString(),
    );
    for (const f of gj.features) {
      const name = f.properties.name || f.properties.name_en || null;
      const g = f.geometry;
      if (!g) continue;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      const b = [180, 90, -180, -90];
      for (const poly of polys)
        for (const c of poly[0]) {
          b[0] = Math.min(b[0], c[0]);
          b[1] = Math.min(b[1], c[1]);
          b[2] = Math.max(b[2], c[0]);
          b[3] = Math.max(b[3], c[1]);
        }
      if (
        !boxes.some(
          (x) => b[2] >= x[0] && b[0] <= x[2] && b[3] >= x[1] && b[1] <= x[3],
        )
      )
        continue;
      // Big lakes anywhere near a route, and smaller ones close to one.
      const span = Math.max(
        (b[2] - b[0]) * Math.cos(((b[1] + b[3]) / 2) * rad) * 111,
        (b[3] - b[1]) * 111,
      );
      if (span < 4) continue;
      const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const near = Math.min(...verts.map((v) => km(v, mid))) - span / 2;
      if (span < 40 && near > 40) continue;
      if (span < 120 && near > 200) continue;
      const key = `${name}:${b.map((v) => v.toFixed(2)).join(",")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rings = [];
      for (const poly of polys)
        for (const ring of poly) {
          const s = simplifyRing(ring, span > 200 ? 2 : span > 60 ? 1 : 0.4);
          if (s.length < 4) continue;
          const flat = [];
          for (const c of s)
            flat.push(
              Math.round(c[0] * 1e3) / 1e3,
              Math.round(c[1] * 1e3) / 1e3,
            );
          rings.push(flat);
        }
      if (rings.length)
        out.push({
          n: name,
          b: b.map((v) => Math.round(v * 1e3) / 1e3),
          r: rings,
        });
    }
  }
  return out;
}

/* ------------------------------------------------------------ main */

/** GNIS features by name, for an ID GNIS has since changed. */
function byName(gnis) {
  const out = new Map();
  for (const f of gnis.values()) {
    if (!out.has(f.name)) out.set(f.name, []);
    out.get(f.name).push(f);
  }
  return out;
}

/** Wikipedia's coordinates for GNIS features (Wikidata P625), by GNIS ID. */
async function wikiCoords(ids, titles = []) {
  const out = new Map();
  const list = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < list.length; i += 200) {
    const part = list.slice(i, i + 200);
    const q = `SELECT ?gnis ?coord WHERE { VALUES ?gnis { ${part.map((x) => `"${x}"`).join(" ")} } ?item wdt:P590 ?gnis ; wdt:P625 ?coord . }`;
    const res = await get(
      "https://query.wikidata.org/sparql?format=json&query=" +
        encodeURIComponent(q),
    );
    for (const b of res.results.bindings) {
      const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.coord.value);
      if (m) out.set(Number(b.gnis.value), [Number(m[1]), Number(m[2])]);
    }
  }
  for (const t of titles) {
    const q = `SELECT ?coord WHERE { ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name "${t}"@en . ?item wdt:P625 ?coord . }`;
    const res = await get(
      "https://query.wikidata.org/sparql?format=json&query=" +
        encodeURIComponent(q),
    );
    const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(
      res.results.bindings[0]?.coord.value ?? "",
    );
    if (m) out.set(t, [Number(m[1]), Number(m[2])]);
  }
  return out;
}

/** The spots chosen by --spots, kept in the repo so every build is the same. */
function readSpots() {
  if (!existsSync(SPOTS)) return { daily: [], more: [] };
  return JSON.parse(readFileSync(SPOTS, "utf8"));
}

/** Builds and checks one round; logs what it found. */
async function buildChecked(round, ctx, { quiet = false } = {}) {
  const log = [];
  const b = await buildRound(round, log, ctx);
  const c = await checkRound(b, round, ctx);
  const r = b.rec;
  if (!round.end && c.auto) r.end = { ...c.auto, ...r.end };
  if (!quiet) {
    console.log(
      `\n${r.id}: ${r.place}, ${r.region}. ${r.heightFt} ft. ${r.totalKm} km to ${r.end.sea} (${r.end.kind}); overland ${b.overlandKm.toFixed(2)} km; ${r.path.length / 3} points`,
    );
    console.log("  " + r.waters.map((w) => `${w.name} @${w.km}`).join(" > "));
    console.log(
      `  clues: first stream ${r.firstStream?.name}, ${r.clueMi[0]} mi, ${r.clueMi[1]} mi, then ${r.lastClue.kind === "river" ? r.lastClue.name : "the length"}`,
    );
    console.log(
      `  gauges: ${c.gauges.matched} name a water on the card; confirmed ${c.gauges.confirmed.join(", ") || "none"}`,
    );
    if (c.wikiMouth)
      console.log(
        `  Wikidata: ${c.lastRun?.name} ends in ${c.wikiMouth.mouth}`,
      );
    for (const l of b.lakesOn)
      if ((l.area ?? 0) >= 0.05 || l.name)
        console.log(
          `  lake @${l.km} km: ${l.name ?? "(unnamed)"} ${l.ftype} ${l.area?.toFixed(2)} km² [${l.from}]`,
        );
    for (const l of b.hrLakes)
      console.log(
        `  NHD HR lake @${l.km} km: ${l.name ?? "(unnamed)"} ${l.ftype} ${l.area?.toFixed(2)} km²`,
      );
    for (const [k, n] of b.touched)
      console.log(`  name not straight from NHDPlus: ${k} x${n}`);
    for (const line of log) console.log(line);
    for (const n of c.notes) console.log("  note: " + n);
    for (const p of c.problems) console.log("  FAIL " + p);
  }
  return { b, c, rec: r, log };
}

async function probe(spec) {
  const [lon, lat] = spec.split(",").map(Number);
  const ctx = await geoContext();
  ctx.gnis = await gnisFile();
  ctx.gnisByName = byName(ctx.gnis);
  await buildChecked(
    { id: "probe", place: "", region: "", drop: [lon, lat], hrLakes: true },
    ctx,
  );
}

async function main() {
  const at = process.argv.indexOf("--probe");
  if (at > 0) return probe(process.argv[at + 1]);
  const ctx = await geoContext();
  ctx.gnis = await gnisFile();
  ctx.gnisByName = byName(ctx.gnis);
  await verifySinks();
  await verifyDiverted();
  const spots = readSpots();
  const asRound = (s) => ({ ...s });
  const dailyIn = [
    ...ROUNDS.map((r) => ({ ...r, hrLakes: true })),
    ...spots.daily.map(asRound),
  ];
  const moreIn = spots.more.map(asRound);
  ctx.wiki = await wikiCoords(
    [...dailyIn, ...moreIn].map((r) => r.spot?.gnis),
    [...dailyIn, ...moreIn].map((r) => r.spot?.wiki).filter(Boolean),
  );
  if (process.argv.includes("--repair")) return repairSpots(ctx, spots);
  // `--round <id>`: build and check one planned round, with its log.
  if (process.argv.includes("--round")) {
    const id = process.argv[process.argv.indexOf("--round") + 1];
    const round = [...dailyIn, ...moreIn].find((r) => r.id === id);
    if (!round) throw new Error(`no round ${id}`);
    await buildChecked(round, ctx);
    return;
  }
  // `--descend <GNIS ID>`: the ways down from a pass, for a hand round.
  if (process.argv.includes("--descend")) {
    const g = ctx.gnis.get(
      Number(process.argv[process.argv.indexOf("--descend") + 1]),
    );
    for (const w of await passDescents([g.lon, g.lat]))
      console.log(
        `${g.name}, ${compass(w.bearing)} side: [${w.drop}] ${Math.round(w.height / 0.3048)} ft, ${Math.round(w.fall / 0.3048)} ft below, ${w.km.toFixed(2)} km`,
      );
    return;
  }
  if (process.argv.includes("--spots")) return growSpots(ctx, spots);

  const failed = [];
  const built = [];
  // Six at a time, each waiting its turn on each host (downstream-fetch.mjs);
  // the results keep the list's order.
  const build = async (list, set) => {
    const done = new Array(list.length);
    let next = 0;
    await Promise.all(
      Array.from({ length: 6 }, async () => {
        while (next < list.length) {
          const i = next++;
          const round = list[i];
          const { rec, c, b } = await buildChecked(round, ctx, {
            quiet: process.argv.includes("--quiet"),
          });
          done[i] = { round, rec, c, comid: b.startComid, set };
        }
      }),
    );
    for (const d of done) {
      if (d.c.problems.length)
        failed.push(`${d.round.id}: ${d.c.problems.join("; ")}`);
      built.push(d);
    }
    return done.map((d) => d.rec);
  };
  const daily = await build(dailyIn, "daily");
  const more = await build(moreIn, "more");
  // The two sets never share a spot, so an extra can't spoil a future day.
  const key = (r) => r.drop.join();
  const dailyKeys = new Set(daily.map(key));
  for (const r of more)
    if (dailyKeys.has(key(r)) || daily.some((d) => d.id === r.id))
      failed.push(`${r.id} is in both today's drops and More drops`);
  for (let i = 1; i < daily.length; i++)
    if (daily[i].end.sea === daily[i - 1].end.sea)
      failed.push(`days ${i} and ${i + 1} both end in ${daily[i].end.sea}`);
  if (daily.length > 1 && daily.at(-1).end.sea === daily[0].end.sea)
    failed.push(`the last day and day 1 both end in ${daily[0].end.sea}`);
  if (failed.length) {
    console.log("\n" + failed.map((f) => "FAILED " + f).join("\n"));
    throw new Error(
      `${failed.length} rounds failed their checks; nothing written.`,
    );
  }
  console.log(`\nfetched ${fetched.n} new responses`);
  if (process.argv.includes("--report")) writeReport(built);
  if (process.argv.includes("--check")) return;
  await writeSets(daily, more);
}

/* ------------------------------------------------------------ the report */

/** What each check is called in the report, from its problem's wording. */
function checkOf(p) {
  if (/GNIS mouth|has no GNIS point/.test(p))
    return "A stream doesn't end at its GNIS mouth";
  if (/NHD high resolution calls the lake/.test(p))
    return "NHD high resolution names the lake differently";
  if (/NHD high resolution calls .* at \d+ of \d+ points/.test(p))
    return "NHD high resolution names the stream differently";
  if (/historical name/.test(p)) return "A historical name on the card";
  if (/isn't below/.test(p)) return "A pass's drop isn't below the pass";
  if (/no way down from the pass/.test(p))
    return "No way down from the pass on 3DEP";
  if (/^diverted: .*(dries|dry|spreading)/.test(p))
    return "The river is usually dry before its end";
  if (/^diverted: /.test(p)) return "Most of the water is diverted elsewhere";
  if (/^gauge /.test(p)) return "A USGS gauge names a different water there";
  if (/no gauge confirms/.test(p))
    return "No USGS gauge confirms a long stretch or the last river";
  if (/GNIS ID|GNIS file|not a water|has no GNIS/.test(p))
    return "A name isn't GNIS's current name for its ID";
  if (/unnamed run|no named stream/.test(p))
    return "Water left unnamed after the first named stream";
  if (/is a ditch or a canal/.test(p))
    return "A ditch, a drain or a canal on the card";
  if (/the lake's first water/.test(p))
    return "A lake that isn't on the river network";
  if (/the route is only|don't fit the route/.test(p))
    return "Too short for two clues";
  if (/CanalDitch|Pipeline|Coastline/.test(p))
    return "Runs through a canal, a pipe or along the coast";
  if (/Wikidata/.test(p))
    return "Wikidata's mouth for the last river doesn't agree";
  if (
    /Wikipedia puts|from .*GNIS point|names no side|of the (summit|pass), not|doesn't start with GNIS/.test(
      p,
    )
  )
    return "The spot doesn't match its GNIS place";
  if (/divide|raindrop trace|catchment polygon/.test(p))
    return "Too close to a divide to be sure of the side";
  if (/border/.test(p)) return "Meets the border with Canada or Mexico";
  if (/Great Lakes/.test(p)) return "Ends in the Great Lakes";
  if (/inland|from the coast|no named sea|^ends in/.test(p))
    return "Doesn't end on the coast or in a known closed basin";
  if (/gap of|terminal flowline/.test(p)) return "A gap in the route or no end";
  if (/3DEP/.test(p)) return "No height from 3DEP";
  if (/straight line/.test(p)) return "Implausibly long for the distance";
  if (/build failed/.test(p)) return "Couldn't be built";
  return "Other";
}

/** What the second audit's rules changed, from the last `--repair`. */
/** The third audit's card rules: what each changed, and what it took off. */
function writeThird(L, built) {
  const setOf = new Map(built.map((x) => [x.round.id, x.set]));
  const what = {
    "A lake row ends at its own outlet, a row for each lake":
      "Lower Richardson Lake no longer runs over Mooselookmeguntic and Upper Richardson, Truman Reservoir over Lake of the Ozarks, Squantz Pond over Lake Candlewood or Lake Lillinonah over Lake Zoar. The next lake gets its own row, and a river of a kilometre or more between two lakes gets its own (the Housatonic from Shepaug Dam to Lake Zoar)",
    "A river comes back on the card below a lake on it":
      "Schoharie Creek below Schoharie Reservoir, the Wanaque River below Wanaque Reservoir. Before, the river was left off below the lake",
    "A drowned stream's name in a lake is the lake":
      "Takes off a stream's row that is really a drowned channel the drop meets inside a lake: Scott Camp Creek in Lake Siskiyou, the South River's last 2 miles in Jackson Lake",
    "A lake row runs as far as NHD high resolution has the lake":
      "Where a lake starts and ends comes from NHD high resolution's outline at each flowline, not NHDPlus's marks, which miss parts of some lakes (the fourth audit). Shasta Lake now starts about 20 miles further up the Pit River arm, Tenkiller Ferry Lake runs to its dam, and the American River from Folsom Dam into Lake Natoma is the lake, so the river shows once, below it",
    "A stream that ends out in a reservoir ends where it enters":
      "Adds the reservoir the stream flows into: Folsom Lake on Pyramid Peak's card, Shasta Lake below the Pit River, Umbagog Lake below the Rapid River, Leesville Lake, Prineville Reservoir, Rollins Reservoir",
    "A drop out in its own lake starts with that lake":
      "A drop more than half a mile out in its own lake, by NHD high resolution's outline, starts with that lake, not the river's name through it: Shasta Lake instead of the Pit River, Lake Austin instead of the Colorado, Lake Talquin, Lake Entiat and Leesville Lake",
    "A reservoir a card note names is on the card":
      "Adds Schoharie Reservoir to Hunter Mountain's card, and Schoharie and Rondout Reservoirs to their own",
  };
  const near = built.filter((x) => Math.abs(x.rec.heightFt) < 50);
  L("## The third and fourth audits' rules");
  L();
  L(
    `The third and fourth audits' findings are rules for every round too. None of them leaves a round out: all ${built.filter((x) => x.set === "daily").length} days and ${built.filter((x) => x.set === "more").length} More drops pass under them, each day where it was. What each rule changed, in rounds:`,
  );
  L();
  L("| Rule | Days | More drops | What it changed |");
  L("| --- | --- | --- | --- |");
  for (const [k, ex] of Object.entries(what)) {
    const ids = [...(ruleHits.get(k) ?? [])];
    const d = ids.filter((id) => setOf.get(id) === "daily").length;
    L(`| ${k} | ${d} | ${ids.length - d} | ${ex} |`);
  }
  L(
    `| A height under 50 ft is to the foot | ${near.filter((x) => x.set === "daily").length} | ${near.filter((x) => x.set === "more").length} | Elizabeth City reads 3 ft, not 0 |`,
  );
  L();
  L(
    'The search for dry rivers missed the Whitewater because it looked for dry, dries and diverted, and the Whitewater\'s article says "During rare floods, surface water may reach" the Salton Sea. It now also looks for rare floods, intermittent water, seldom, ephemeral and "may reach", and the last river of every closed basin was read again. That added the Whitewater\'s note and Honey Lake\'s.',
  );
  L();
  L(
    "The third audit's NHD high resolution scan timed out on about 90 points. It was run again on every lake row and every stream row under 3 miles between two others (477 rows), through the builder's cached fetch with retries and one request at a time per host: none failed. Of the 31 stream rows whose middle has only another name within 200 ft, nearly all are short rows at a confluence, where the creek's name is at the row's start and the bigger river's at its end (Dixie Creek, Spring River, The Cutoff, Wills Creek). The fourth audit checked the rest by hand and found them right: Lassen Peak's half-mile Deer Creek, South Fork Rock Creek on Marys Peak, Summit Creek into Crescent Lake, and the creeks whose last few hundred feet are inside a lake (Mount Shasta's Cold Creek, Scottsboro's Roseberry Creek).",
  );
  L();
  L("Still open after the fourth audit, none of them a wrong answer:");
  L();
  for (const x of [
    "Lake rows that run a mile or two past where NHD high resolution ends the lake, into the next one: Lake Austin to 8 mi (Tom Miller Dam is at 6.4), Upper Richardson Lake, North Twin Lake. The outline only grows a lake row, it doesn't trim one.",
    "Reservoirs a river runs through with no row of their own, so cards differ: Shasta Lake on the Sacramento cards (Castle Lake, Mount Shasta, Lake Siskiyou), Lake Lillinonah and Lake Zoar on Pond Mountain, Dexter Reservoir under Lookout Point, Monksville Reservoir, Aziscohos Lake on Parmachenee, Big Cliff, Rocky Gorge, Pond in the River and Redfish Lake.",
    "Names a player may know differently: Lake Candlewood is GNIS's name, but the gauges, Wikipedia and Connecticut say Candlewood Lake. Vandalia Lake is Vandalia Municipal Reservoir in NHD high resolution.",
    "The Whitewater note opens with the upper canyon, which the valley drops (Palm Springs, Cathedral City, Palm Desert) never see.",
    "Goshen and Mona Reservoirs: NHD high resolution calls the route above Utah Lake Currant Creek to about 4.9 mi and Pinyon Creek only for the last half mile.",
    "El Capitan Lake and Lake Hodges are drinking-water reservoirs held below their spillways, with no note.",
    "Tidal Basin reads -1 ft (3DEP -0.9 ft) for water at about sea level.",
    "Two lake spots only just count as out in their lake: Peace Valley Reservoir (about 0.75 mi) and Lake Siskiyou (0.5 mi).",
  ])
    L(`- ${x}`);
  L();
}

function writeRepair(L, built, checkOf) {
  const file = join(CACHE, "repair.json");
  if (!existsSync(file)) return;
  const log = JSON.parse(readFileSync(file, "utf8"));
  const failed = log.filter((l) => l.problems?.length);
  const by = new Map();
  for (const l of failed)
    for (const k of new Set(l.problems.map(checkOf))) {
      const t = by.get(k) ?? { daily: 0, more: 0 };
      t[l.set]++;
      by.set(k, t);
    }
  const moved = log.filter((l) => l.moved);
  const filled = log.filter((l) => l.filled);
  const notes = new Map();
  for (const x of built)
    if (x.rec.note && !x.round.note) {
      const k = x.rec.note.split(". ")[0].replace(/\.$/, "");
      notes.set(k, (notes.get(k) ?? 0) + 1);
    }
  L("## The second audit's rules");
  L();
  L(
    `The second audit's findings became rules for every round, and \`--repair\` checked every planned day and More drop again under them. ${failed.filter((l) => l.set === "daily").length} days and ${failed.filter((l) => l.set === "more").length} More drops failed. Each failed day took the best More drop that keeps its neighbours' waters and states apart, so the other days stay where they were (${filled.length} days refilled). ${moved.length} pass drops moved down the steepest way off their pass.`,
  );
  L();
  L("| What left a round out | Days | More drops |");
  L("| --- | --- | --- |");
  for (const [k, t] of [...by].sort(
    (a, z) => z[1].daily + z[1].more - a[1].daily - a[1].more,
  ))
    L(`| ${k} | ${t.daily} | ${t.more} |`);
  L();
  L(
    "Rules that fix a card instead of leaving the round out: a lake on the card keeps its name to its outlet (the Truckee starts at Tahoe City); a stretch under 3 km that ends at the previous stream's GNIS mouth, or a drowned channel in a reservoir, is the stream before it (the Allegheny between the Monongahela and the Ohio, Little Beaverdam Creek in Hartwell Lake); a stream's name kept past its GNIS mouth becomes the next water from that water's GNIS source (Santa Ysabel Creek into the San Dieguito River); a delta slough at the very end is the river; a name GNIS has restored in a Native language goes beside the one on the maps (General Creek (dukMéʔem wáťa)); a lake row ends at its own outlet, by NHD high resolution's lake at each flowline, so a chain of lakes gets a row each (Mooselookmeguntic, Upper and Lower Richardson Lakes); a river comes back on the card after a lake on it (the American River below Lake Natoma); and a reservoir a card note names is on the card (Schoharie Reservoir).",
  );
  L();
  if (notes.size) {
    L("Notes on the card, each from a Wikipedia line the build checks:");
    L();
    for (const [k, n] of [...notes].sort((a, z) => z[1] - a[1]))
      L(`- ${k}. (${n} round${n === 1 ? "" : "s"})`);
    L();
  }
}

function writeReport(built) {
  const { readFileSync: read } = { readFileSync };
  const results = [];
  const RESULTS = join(CACHE, "results.jsonl");
  const byKey = new Map();
  if (existsSync(RESULTS))
    for (const line of read(RESULTS, "utf8").split("\n"))
      if (line) {
        const r = JSON.parse(line);
        byKey.set(r.key, r);
      }
  results.push(...byKey.values());
  const screen = existsSync(join(CACHE, "screen.json"))
    ? JSON.parse(read(join(CACHE, "screen.json"), "utf8"))
    : [];
  const tally = (list) => {
    const m = new Map();
    for (const k of list) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].sort((a, z) => z[1] - a[1]);
  };
  const daily = built.filter((x) => x.set === "daily");
  const more = built.filter((x) => x.set === "more");
  const lines = [];
  const L = (s = "") => lines.push(s);
  L("# Downstream: the data behind today's drops and More drops");
  L();
  L(
    `Built ${new Date().toISOString().slice(0, 10)} by \`npm run build:downstream\` (scripts/build-downstream.mjs). Plain-words summary first, then the numbers, then a sample for an independent audit.`,
  );
  L();
  L("## The counts");
  L();
  L(
    `- Today's drops: ${daily.length} rounds, so the daily list runs ${daily.length} days from 2026-11-28 before it repeats. The first 16 are the ones that went live on launch day, in the same order.`,
  );
  L(
    `- More drops: ${more.length} rounds, never used by the daily list. At ten a day, a keen player meets a repeat after ${Math.floor(more.length / 10)} days.`,
  );
  const sinksD = daily.filter((x) => x.rec.end.kind === "sink").length;
  const sinksM = more.filter((x) => x.rec.end.kind === "sink").length;
  L(
    `- Closed basins (It never gets there): ${sinksD} of today's drops and ${sinksM} More drops.`,
  );
  L();
  L("## Where they end");
  L();
  L("| Water | Today's drops | More drops |");
  L("| --- | --- | --- |");
  const seas = tally(built.map((x) => x.rec.end.sea));
  for (const [sea] of seas)
    L(
      `| ${sea} | ${daily.filter((x) => x.rec.end.sea === sea).length} | ${more.filter((x) => x.rec.end.sea === sea).length} |`,
    );
  L();
  L("## What the spots are");
  L();
  L("| Kind | Today's drops | More drops |");
  L("| --- | --- | --- |");
  for (const [kind] of tally(built.map((x) => x.round.spot?.kind ?? "other")))
    L(
      `| ${kind} | ${daily.filter((x) => (x.round.spot?.kind ?? "other") === kind).length} | ${more.filter((x) => (x.round.spot?.kind ?? "other") === kind).length} |`,
    );
  L();
  // "Sierra Nevada, California" counts as California.
  const stateOf = (region) => region.split(", ").at(-1);
  const states = new Set(built.map((x) => stateOf(x.round.region)));
  const dc = states.delete("District of Columbia");
  // Why a state has none, as of the last routing run.
  const why = {
    Arizona: "drains mostly to the Colorado, left out at the border",
    "New Mexico": "drains mostly to the Rio Grande, left out at the border",
    Michigan: "drains to the Great Lakes, left out",
    "North Dakota":
      "the Red River side runs to Canada, and the Missouri side wasn't reached before routing stopped",
    Louisiana:
      "its tries split down the Atchafalaya or ended in the Rigolets, which no gauge or Wikidata mouth confirms",
  };
  const missing = LOWER_48.filter((s) => !states.has(s)).map((s) => {
    const tries = results.filter((r) => r.round?.region === s).length;
    const n = tries ? `${tries} routed, none passed` : "none routed";
    return `${s} (${n}${why[s] ? `: ${why[s]}` : ""})`;
  });
  L(
    `States: ${states.size} of the lower 48${dc ? ", and the District of Columbia" : ""}.${missing.length ? ` None from ${missing.join("; ")}.` : ""}`,
  );
  L();
  L("## How the spots were found and checked");
  L();
  L(
    `1. Candidates: every place in the lower 48 with a GNIS feature and an English Wikipedia article, by Wikidata (GNIS ID P590): mountains and summits, passes, lakes and reservoirs, and towns of 2,500 people or more. Parks aren't in GNIS's current names file, so the only park is Grant Park from launch day. ${screen.length ? `The best known of each kind in every half-degree cell made ${new Set(screen.map((d) => d.gnis)).size.toLocaleString("en-US")} candidates.` : ""}`,
  );
  L(
    "2. Where each drops: on a town or a lake at its GNIS point; 600 m down the north, east, south or west side of a summit or a pass, named for that side. A summit or a pass takes the side that ends somewhere rarer in the set.",
  );
  L(
    "3. The screen: the NHDPlus catchment under each drop (the USGS geoserver) and where its network ends. Drops that end in the Great Lakes, at the Canadian or Mexican border (the Colorado and the Rio Grande among them), inland anywhere but a known closed basin, or in Lake Pontchartrain or the Straits of Florida, were left out before any route was built.",
  );
  if (screen.length) {
    L();
    L("| Screen result (drops, counting each side of a summit) | Drops |");
    L("| --- | --- |");
    for (const [k, n] of tally(
      screen.map((d) =>
        !d.comid
          ? "no NHDPlus catchment (a sink catchment or off the network)"
          : !d.outlet
            ? "no outlet"
            : (d.outlet.why ?? `ends in ${d.outlet.sea}`),
      ),
    ))
      L(`| ${k} | ${n} |`);
  }
  L();
  L(
    "4. The full route and every automatic check, the audit's checks made automatic. A round that fails any of them is left out:",
  );
  L();
  L("| Check | What it compares | Rounds it rejected |");
  L("| --- | --- | --- |");
  const rej = tally(
    results
      .filter((r) => !r.ok)
      .flatMap((r) => [...new Set(r.problems.map(checkOf))]),
  );
  const what = {
    "A USGS gauge names a different water there":
      "the USGS gauges on the route (NLDI navigation/DM/nwissite), named by USGS field offices, against the waters on the card, in order",
    "No USGS gauge confirms a long stretch or the last river":
      "every stream stretch of 30 km (19 miles) or more, and the last river, needs a gauge with its name",
    "A name isn't GNIS's current name for its ID":
      "each water's GNIS ID from NHDPlus against the 2026 GNIS national file",
    "Water left unnamed after the first named stream":
      "NHDPlus, its lakes and NHD high resolution",
    "Runs through a canal, a pipe or along the coast":
      "NHDPlus feature types; a river kept its own name through a dam or a channelized stretch is allowed",
    "Wikidata's mouth for the last river doesn't agree":
      "Wikidata's mouth (P403) for the last river against the sea Natural Earth puts at the end",
    "The spot doesn't match its GNIS place":
      "the drop against its GNIS point, the side named, and Wikipedia's coordinates",
    "Too close to a divide to be sure of the side":
      "points 200 m round the drop, and the NLDI raindrop trace on the 30 m flow grid",
    "Meets the border with Canada or Mexico":
      "every route vertex against Natural Earth's land borders",
    "Ends in the Great Lakes": "Natural Earth's Great Lakes",
    "Doesn't end on the coast or in a known closed basin":
      "Natural Earth's coastline and the closed basins the builder knows",
    "A ditch, a drain or a canal on the card":
      "the names on the card, whatever NHDPlus calls the channel",
    "A stream doesn't end at its GNIS mouth":
      "each stream's GNIS point (its mouth) against where the route leaves it, within 8 km; the last one only has to pass within 30 km, since the route runs on to the sea's edge",
    "NHD high resolution names the lake differently":
      "each lake on the card against the names of the NHD high resolution lakes its stretch crosses, since NHDPlus V2 put a nearby pond's name on some big lakes",
    "A historical name on the card":
      "GNIS's names marked historical, for a feature that's gone",
    "NHD high resolution names the stream differently":
      "each stream on the card against the NHD high resolution flowlines within 60 m of up to five points along its stretch; most of the named ones have to agree",
    "Most of the water is diverted elsewhere":
      "the reservoirs and creeks in the builder's DIVERTED list, each with a quote from its Wikipedia article checked on every build",
    "The river is usually dry before its end":
      "the rivers in DIVERTED that Wikipedia says usually dry up first (the Reese, the Salinas, the Santa Ana)",
    "A pass's drop isn't below the pass":
      "the drop's 3DEP height against 3DEP at the pass's GNIS point",
    "No way down from the pass on 3DEP":
      "a 1.2 km grid of 3DEP heights round the pass's GNIS point",
    "A lake that isn't on the river network":
      "a lake's drop has to reach the lake or its outlet within 0.6 km",
    "Too short for two clues": "under 7 miles to the end",
    "A gap in the route or no end":
      "each flowline starts where the last ended, and the last is a terminal",
    "Implausibly long for the distance":
      "more than six times the straight line from the drop to the end",
  };
  for (const [k, n] of rej) L(`| ${k} | ${what[k] ?? ""} | ${n} |`);
  L();
  L(
    `Of ${results.length} candidate drops built in full, ${results.filter((r) => r.ok).length} passed every check. A round can fail more than one, so the column adds up to more than the rounds left out.`,
  );
  L();
  writeRepair(L, built, checkOf);
  writeThird(L, built);
  L("## What was looked at by eye");
  L();
  L(
    "- The first 16 rounds, by hand and by the independent audit of 2026-11-28 (its fixes are in the builder).",
  );
  L(
    "- Forty generated rounds picked at random before the final build, each answer drawn on the map with the card beside it: the route on the map against the waters on the card, the mouth, the line under it and the spot's name. That review added three checks: a ditch or a canal on the card, a lake whose drop doesn't start in the lake or its outlet (Walden Pond has no stream out), and the line under the mouth now says only the river's mouth and its state, because Wikidata's bay for the San Diego River is Mission Bay while Wikipedia says it ends near the entrance to it.",
  );
  L(
    '- The audit sample below, read the same way. Bridgton\'s card went through "Stevens Pond" and "Sebago Lake Basin", NHDPlus V2\'s names for Long Lake and Sebago Lake, which no gauge or GNIS ID check could see. That added two checks: each stream\'s GNIS mouth against where the route leaves it, and each lake\'s name against NHD high resolution along the same stretch. Between them they found 43 more candidates with a wrong or unconfirmed name (Moosehead Lake as "Frog Pond", a "North Fork" with a West Virginia GNIS ID in Virginia, Eagle Lake, which Wikipedia calls endorheic, leaving down its 1923 tunnel to Willow Creek, and a card that went from the North Raccoon straight into the Des Moines with no Raccoon River), and the sample was drawn again from what was left.',
  );
  L(
    "- A second independent audit of 2026-11-28 drew its own 143 rounds (Python's random seed 7319, plus every closed basin and every round the build log notes) and scanned the whole file. It found 30 rounds to fix, most of them by rule: water diverted out of the basin with nothing on the card, a river that usually dries up first, rows for water the drop never flows through (the Allegheny between the Monongahela and the Ohio, a drowned creek's mouth in a lake, a stream's name kept past its mouth), the Truckee starting in the middle of Lake Tahoe, Narragansett Bay called the Atlantic, and pass drops up the flank of the next peak. Each became a rule for every round (below, and \"The second audit's rules\").",
  );
  L(
    '- A third independent audit drew another 143 (seed 4417, every note, every pass, and its own scans of every lake row against NHD high resolution) and found 13 to fix: lake names run over the next lake by the rule that a lake keeps its name to its outlet, the American River left off below Lake Natoma because a water could only be listed once, a drowned creek mouth in Lake Siskiyou, the Whitewater River\'s rare floods with no note, and Hunter Mountain\'s card leaving out the reservoir its note names. Each became a rule. The search for diversions missed the Whitewater because it looked for words like dry and diverted, not "rare floods"; it now also looks for rare floods, intermittent water and "may reach", and every closed basin\'s last river was read again.',
  );
  L(
    "- A fourth independent audit checked the 103 changed rounds, walked every lake spot's route against NHD high resolution's outline, and tested all 590 drops for one inside a lake its card doesn't start with. It found 10 to fix, from one cause: the lake rules trusted NHDPlus's marks for which flowlines are in a lake, and those miss parts of some lakes (the Pit River arm of Shasta Lake, upper Tenkiller Ferry Lake, five reservoir spots). Lakes now start and end by NHD high resolution's outline.",
  );
  L(
    "- Every failure reason in the build log, to find checks that were too strict (a gauge at a confluence filed on the river below it, a reservoir's gauge at its dam, GNIS renumbering a river, GNIS's own name for the Atchafalaya's lower course) or too loose (a GNIS Civil feature like \"City of Seattle\" for a town, a historical lake).",
  );
  L(
    "- The phone and laptop layouts, today's drop and More drops to the tenth, in both themes.",
  );
  L();
  L("## Known weak spots");
  L();
  L(
    "- Lengths of the generated rounds aren't checked against published figures, as the first 16 were. They're NHDPlus's lengths along every bend at 1:100,000, which run longer than most published lengths for a river that meanders.",
  );
  L(
    "- The gauges confirm each water's name and order, give or take 12 km at a confluence (30 km for a reservoir's or a mouth's gauge), not the exact point where one water becomes the next.",
  );
  L(
    "- The sea's name comes from Natural Earth's marine areas, agreed by Wikidata's mouth for the last river. Natural Earth draws the big bays and sounds (Chesapeake, Delaware, Long Island Sound, Puget Sound, San Francisco Bay, the Gulf of Maine, Albemarle and Pamlico) and calls the rest of the coast the Atlantic or the Pacific. Narragansett Bay is added by hand (HEADLINE_BAYS). A smaller bay (Newark Bay, Tillamook Bay) goes on the line under the sea, \"in Tillamook Bay, Oregon\", when Wikidata's mouth for the last river is that bay, GNIS has it within 15 km of the end, and the river's article says it flows into it.",
  );
  L(
    "- Four closed basins are dry beds most of the year (Humboldt Sink, Carson Sink, Sevier Lake, Badwater Basin), and much of the Sevier, the Carson and the Humboldt is taken for irrigation before it gets there. Their rounds say so on the card, with the Wikipedia line it comes from in the builder. The drop never reaches the sea either way. Natural Earth doesn't draw them, so a pin there is scored on the river's end, not on the lake bed.",
  );
  L(
    "- A summit's drop is 600 m from its GNIS point. On a broad top that's still near the summit, and the height on the card is the drop's (3DEP), not the summit's. A pass's drop goes down the steepest way off the pass instead, on a 60 m grid of 3DEP heights, so it's always below the pass and its side is the compass point it ends on.",
  );
  L(
    "- The diversions and dry rivers come from a search of the Wikipedia article of every water on every card, so a diversion no article mentions, or one on a lake with no article, isn't caught.",
  );
  L(
    "- A town's drop is its GNIS point, usually downtown, and runs straight to the nearest NHDPlus stream; in a city the rain really goes down a storm drain first.",
  );
  L(
    "- NHDPlus V2 dates from 2012: a dam removed since (the Elwha's, on launch day's Hurricane Hill) or a channel moved can still be in it.",
  );
  L(
    "- Only the first 16 have a hand-written fact. The rest have none rather than an unchecked one.",
  );
  L(
    "- Spots come only from places with an English Wikipedia article, so remote country with few articles has fewer drops, and parks aren't in GNIS's current file.",
  );
  L();
  L("## The audit sample");
  L();
  L(
    "Forty rounds picked at random (seed 20261129, so the same forty come back on a rebuild; the first sample used 20261128), with each one's sources:",
  );
  L();
  let seed = 20261129;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const pool = [...built];
  const sample = [];
  while (sample.length < 40 && pool.length)
    sample.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  sample.forEach(({ round, rec, comid, set }, i) => {
    const mi = (k) => `${Math.round(k * 0.621371).toLocaleString("en-US")} mi`;
    const waters = rec.waters.map((w) => `${w.name} (${mi(w.km)})`).join(", ");
    L(
      `${i + 1}. ${rec.place}, ${rec.region} (${set === "daily" ? "today's drop" : "More drops"}, \`${rec.id}\`). Drop at ${rec.drop[1].toFixed(4)}, ${rec.drop[0].toFixed(4)}, ${rec.heightFt.toLocaleString("en-US")} ft. ${waters}, then ${rec.end.sea} ${rec.end.at}, ${mi(rec.totalKm)}.${rec.note ? ` Card note: "${rec.note}"` : ""}`,
    );
    const links = [
      `[route](${NLDI}/comid/${comid}/navigation/DM/flowlines?f=json&distance=9999)`,
      `[gauges](${NLDI}/comid/${comid}/navigation/DM/nwissite?f=json&distance=9999)`,
      `[height](https://epqs.nationalmap.gov/v1/json?x=${rec.drop[0]}&y=${rec.drop[1]}&units=Feet&wkid=4326)`,
    ];
    if (round.spot?.gnis)
      links.push(
        `[GNIS ${round.spot.gnis}](https://edits.nationalmap.gov/apps/gaz-domestic/public/summary/${round.spot.gnis})`,
      );
    const wiki = round.spot?.wiki;
    if (wiki)
      links.push(
        `[Wikipedia](https://en.wikipedia.org/wiki/${encodeURIComponent(wiki.replace(/ /g, "_"))})`,
      );
    if (round.sink && SINKS[round.sink])
      links.push(`[closed basin](${SINKS[round.sink].url})`);
    L(`   ${links.join(" · ")}`);
  });
  L();
  const file = join(root, "docs", "downstream-data.md");
  writeFileSync(file, lines.join("\n") + "\n");
  console.log(`wrote ${file.replace(root + "/", "")}`);
}

/** Writes today's drops (with the lakes they need) and More drops. */
async function writeSets(daily, more) {
  const dailyLakes = await buildLakes(daily);
  const moreLakes = (await buildLakes(more)).filter(
    (l) => !dailyLakes.some((d) => d.n === l.n && d.b.join() === l.b.join()),
  );
  const all = [...dailyLakes, ...moreLakes];
  // Each closed basin's lake outline, for a pin dropped inside it. A few
  // (Humboldt Sink, Carson Sink, Sevier Lake, Badwater Basin) are dry beds
  // Natural Earth doesn't draw; those score on the river's end alone.
  for (const r of [...daily, ...more]) {
    if (r.end.kind !== "sink") continue;
    const lake = all.findIndex((l) => l.n === r.end.sea);
    if (lake >= 0) r.end.lake = lake;
    else if (!SINKS[r.end.sea]?.at)
      throw new Error(`No Natural Earth outline for ${r.end.sea}`);
  }
  const data = {
    epoch: "2026-11-28",
    sources: {
      paths:
        "USGS NHDPlus V2 through the NLDI, names from GNIS (NHDPlus and NHD high resolution), heights from USGS 3DEP. Public domain.",
      lakes: "Natural Earth 1:10m lakes. Public domain.",
    },
    rounds: daily.map(encodeRound),
    lakes: dailyLakes.map(encodeLake),
  };
  writeFileSync(OUT, JSON.stringify(data) + "\n");
  const extra = {
    rounds: more.map(encodeRound),
    lakes: moreLakes.map(encodeLake),
  };
  writeFileSync(OUT_MORE, JSON.stringify(extra) + "\n");
  console.log(
    `\nwrote ${OUT.replace(root + "/", "")}: ${daily.length} rounds, ${dailyLakes.length} lakes, ${(JSON.stringify(data).length / 1024).toFixed(0)} KB`,
  );
  console.log(
    `wrote ${OUT_MORE.replace(root + "/", "")}: ${more.length} rounds, ${moreLakes.length} lakes, ${(JSON.stringify(extra).length / 1024).toFixed(0)} KB`,
  );
}

/**
 * Whole numbers as a compact string (Google's polyline encoding: five bits a
 * character from "?"), for paths and lake rings. downstream-core.ts decodes.
 */
export function packInts(values) {
  let out = "";
  for (const n of values) {
    let v = n < 0 ? ~(n << 1) : n << 1;
    while (v >= 0x20) {
      out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>>= 5;
    }
    out += String.fromCharCode(v + 63);
  }
  return out;
}

/** [lon, lat, ...] at `scale` as deltas, packed. */
export function packCoords(flat, scale, step = 2) {
  const ints = [];
  let px = 0;
  let py = 0;
  for (let i = 0; i < flat.length; i += step) {
    const x = Math.round(flat[i] * scale);
    const y = Math.round(flat[i + 1] * scale);
    ints.push(x - px, y - py);
    px = x;
    py = y;
  }
  return packInts(ints);
}

/**
 * The record as it ships: the path's vertices packed (1e-4 degrees, about
 * 10 m), and the km at the drop, the end of the overland leg, every change
 * of water and every 40th vertex. The page spreads the km between those by
 * distance, so the tape and the card agree wherever a water starts.
 */
function encodeRound(r) {
  const { path, ...rest } = r;
  const n = path.length / 3;
  const at = new Set([0, n - 1]);
  if (n > 2) at.add(1);
  for (const [j] of r.runs) if (j > 0) at.add(j - 1);
  for (let i = 40; i < n; i += 40) at.add(i);
  const anchors = [];
  for (const i of [...at].sort((a, z) => a - z))
    anchors.push(i, Math.round(path[i * 3 + 2] * 10) / 10);
  return { ...rest, p: packCoords(path, 1e4, 3), a: anchors };
}

/** A lake as it ships: its rings packed at 1e-3 degrees. */
function encodeLake(l) {
  return { n: l.n, b: l.b, r: l.r.map((ring) => packCoords(ring, 1e3)) };
}

/* ------------------------------------------------------------ new spots */

/**
 * The catchment under each point, many to a request: the NHDPlus catchment
 * polygons that hold them (wmadata:catchmentsp), matched locally. Returns,
 * per point, its COMID and how far it is from its catchment's edge.
 */
async function catchmentsAt(points) {
  const out = new Array(points.length).fill(null);
  // 25 to a request keeps the URL under the geoserver's limit (40 is a 403).
  for (let i = 0; i < points.length; i += 25) {
    const part = points.slice(i, i + 25);
    const cql = part
      .map((p) => `INTERSECTS(the_geom,POINT(${p[0]} ${p[1]}))`)
      .join(" OR ");
    const res = await get(
      `${WFS}&typeName=wmadata:catchmentsp&propertyName=featureid,the_geom&CQL_FILTER=${encodeURIComponent(cql)}`,
    );
    const polys = res.features.map((f) => ({
      comid: Number(f.properties.featureid),
      geom: f.geometry,
    }));
    part.forEach((p, j) => {
      const hit = polys.find((c) => inPolygon(c.geom, p));
      // A negative FEATUREID is a catchment with no flowline (a sink).
      if (!hit || !(hit.comid > 0)) return;
      const margin = segmentIndex(ringsOf(hit.geom), 0.05).near(p, 2);
      out[i + j] = { comid: hit.comid, margin };
    });
  }
  return out;
}

/** Each flowline's terminal path, and each terminal's end, for many COMIDs. */
async function outletsOf(comids) {
  const attrs = await flowAttrs(comids);
  const terms = [
    ...new Set(comids.map((c) => attrs.get(c)?.terminalpa).filter(Boolean)),
  ];
  const ends = new Map();
  for (let i = 0; i < terms.length; i += 100) {
    const part = terms.slice(i, i + 100);
    const res = await get(
      `${WFS}&typeName=wmadata:nhdflowline_network&propertyName=comid,gnis_name,gnis_id,hydroseq,terminalfl,ftype,the_geom&CQL_FILTER=${encodeURIComponent(`hydroseq IN (${part.join(",")})`)}`,
    );
    for (const f of res.features) {
      const g =
        f.geometry.type === "MultiLineString"
          ? f.geometry.coordinates.flat()
          : f.geometry.coordinates;
      ends.set(Number(f.properties.hydroseq), {
        comid: Number(f.properties.comid),
        name: f.properties.gnis_name,
        end: g.at(-1),
      });
    }
  }
  return { attrs, ends };
}

/** Natural Earth lakes a closed-basin route can end in, by name. */
async function sinkLakes() {
  const out = new Map();
  for (const file of ["ne_10m_lakes", "ne_10m_lakes_north_america"]) {
    const gj = JSON.parse(
      (await get(`${NE}${file}.geojson`, { json: false })).toString(),
    );
    for (const f of gj.features) {
      const n = f.properties.name;
      if (n && SINKS[n] && !out.has(n))
        out.set(n, segmentIndex(ringsOf(f.geometry), 0.25));
    }
  }
  return out;
}

/** How an outlet ends: the sea it opens on, a closed basin, or why not. */
function classify(ctx, end, sinks) {
  if (ctx.great.near(end, 1) < 5) return { why: "Great Lakes" };
  if (ctx.border.near(end, 1) < 10) return { why: "at the border" };
  const coast = ctx.coast.near(end, 1);
  if (coast <= 8) {
    const sea = seaAt(ctx, end);
    if (!sea) return { why: "no named sea" };
    if (/Pontchartrain|Golfo|Straits of Florida|Saint Lawrence|Fundy/.test(sea))
      return { why: sea };
    return { kind: "sea", sea };
  }
  for (const [name, idx] of sinks)
    if (idx.near(end, 1) < 6) return { kind: "sink", sea: name };
  for (const [name, sk] of Object.entries(SINKS))
    if (sk.at && km(end, sk.at) < sk.at[2]) return { kind: "sink", sea: name };
  return { why: "inland, not a known closed basin" };
}

const slug = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * --spots: candidates from Wikidata and GNIS, spread over the lower 48 (the
 * best known of each kind in every half-degree cell), screened for where they
 * end, then built and checked in full. Keepers are appended to
 * scripts/downstream-spots.json: today's drops after the last day already
 * planned, so no one's today changes, and the rest to More drops.
 */
async function growSpots(ctx, spots) {
  const stage = process.argv[process.argv.indexOf("--spots") + 1] ?? "";
  const cands = await candidates();
  const taken = new Set(
    [...ROUNDS, ...spots.daily, ...spots.more].map((r) => r.spot?.gnis),
  );
  const SIZE = 0.5;
  const cells = new Map();
  for (const x of cands) {
    if (taken.has(x.gnis)) continue;
    const k = `${x.kind}:${Math.floor(x.f.lat / SIZE)}:${Math.floor(x.f.lon / SIZE)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(x);
  }
  const rank = (x) => (x.kind === "town" ? x.pop : x.sl * 1e7 + (x.pop ?? 0));
  const picks = [...cells.values()].map(
    (l) => l.sort((a, b) => rank(b) - rank(a))[0],
  );
  console.log(
    `${cands.length} candidates, ${picks.length} after one a cell a kind`,
  );

  // Where each could drop: on a town or a lake itself, 600 m down each side
  // of a summit or a pass.
  const SIDES = { north: 0, east: 90, south: 180, west: 270 };
  const drops = [];
  for (const x of picks) {
    const pt = [x.f.lon, x.f.lat];
    if (x.kind === "summit" || x.kind === "pass")
      for (const [side, deg] of Object.entries(SIDES))
        drops.push({ x, side, c: offset(pt, deg, 0.6) });
    else drops.push({ x, side: null, c: pt });
  }
  const at = await catchmentsAt(drops.map((d) => d.c));
  drops.forEach((d, i) => Object.assign(d, at[i] ?? { comid: null }));
  const { attrs, ends } = await outletsOf(
    drops.map((d) => d.comid).filter(Boolean),
  );
  const sinks = await sinkLakes();
  const outlet = new Map();
  for (const [hs, e] of ends)
    outlet.set(hs, { ...e, ...classify(ctx, e.end, sinks) });
  for (const d of drops) {
    const t = attrs.get(d.comid)?.terminalpa;
    d.outlet = t ? outlet.get(t) : null;
    d.term = t ?? null;
  }
  const why = new Map();
  for (const d of drops) {
    const k = !d.comid
      ? "no catchment"
      : !d.outlet
        ? "no outlet"
        : (d.outlet.why ?? `${d.outlet.kind}: ${d.outlet.sea}`);
    why.set(k, (why.get(k) ?? 0) + 1);
  }
  console.log(
    [...why]
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `  ${n} ${k}`)
      .join("\n"),
  );
  writeFileSync(
    join(CACHE, "screen.json"),
    JSON.stringify(
      drops.map((d) => ({
        gnis: d.x.gnis,
        kind: d.x.kind,
        name: d.x.f.name,
        state: d.x.f.state,
        side: d.side,
        c: d.c,
        comid: d.comid,
        margin: d.margin,
        term: d.term,
        outlet: d.outlet,
        sl: d.x.sl,
        pop: d.x.pop,
        wd: d.x.wd,
      })),
    ),
  );
  if (stage === "screen") return;

  // One drop a candidate: a summit or a pass takes the side whose end is
  // rarest, so the set leans away from the Gulf where it can.
  const good = (d) => d.comid && d.outlet?.kind && d.margin >= 0.1;
  const seaCount = new Map();
  for (const d of drops)
    if (good(d))
      seaCount.set(d.outlet.sea, (seaCount.get(d.outlet.sea) ?? 0) + 1);
  const hash = (str) => {
    let h = 2166136261;
    for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return (h >>> 0) / 4294967296;
  };
  const byGnis = new Map();
  for (const d of drops) {
    if (!good(d)) continue;
    if (!byGnis.has(d.x.gnis)) byGnis.set(d.x.gnis, []);
    byGnis.get(d.x.gnis).push(d);
  }
  const chosen = [...byGnis.values()].map(
    (l) =>
      l.sort(
        (a, z) =>
          seaCount.get(a.outlet.sea) - seaCount.get(z.outlet.sea) ||
          hash(a.side) - hash(z.side),
      )[0],
  );
  // Interleave the seas, and the kinds inside each, so a batch is a mix.
  const bySea = new Map();
  for (const d of chosen) {
    if (!bySea.has(d.outlet.sea)) bySea.set(d.outlet.sea, []);
    bySea.get(d.outlet.sea).push(d);
  }
  for (const l of bySea.values())
    l.sort((a, z) => hash(a.x.gnis) - hash(z.x.gnis));
  const order = [];
  for (let i = 0; order.length < chosen.length; i++)
    for (const l of bySea.values()) if (l[i]) order.push(l[i]);

  // The hand rounds' mouths, so a new round to the same mouth reads the same.
  const handEnds = new Map();
  for (const r of ROUNDS) {
    if (r.end.kind !== "sea") continue;
    const { lines } = await nhdRoute(r.drop[0], r.drop[1]);
    handEnds.set(lines.at(-1).comid, r.end);
  }

  const RESULTS = join(CACHE, "results.jsonl");
  const tried = new Map();
  if (existsSync(RESULTS))
    for (const line of readFileSync(RESULTS, "utf8").split("\n"))
      if (line) {
        const r = JSON.parse(line);
        tried.set(r.key, r);
      }
  const n =
    stage === "route"
      ? Number(process.argv[process.argv.indexOf("--spots") + 2]) || 100
      : 0;
  const todo = order
    .filter((d) => !tried.has(`${d.x.gnis}:${d.side ?? ""}`))
    .slice(0, n);
  // Twelve at a time: each waits its turn on each host (downstream-fetch.mjs),
  // so the USGS gets no more than it would one at a time, but the slow
  // answers (NHD high resolution, Wikidata) overlap.
  const work = async (d) => {
    const key = `${d.x.gnis}:${d.side ?? ""}`;
    const place = d.side ? `${d.x.f.name}, ${d.side} side` : d.x.f.name;
    const round = {
      id: slug(`${place} ${d.x.f.state}`),
      place,
      region: d.x.f.state,
      drop: d.c,
      comid: d.comid,
      margin: d.margin,
      spot: { gnis: d.x.gnis, kind: d.x.kind, wd: d.x.wd },
      ...(d.outlet.kind === "sink" ? { sink: d.outlet.sea } : {}),
    };
    let res;
    try {
      const { rec, c, b } = await buildChecked(round, ctx, { quiet: true });
      const term = b.lines.at(-1).comid;
      const end = rec.end.kind
        ? {
            kind: rec.end.kind,
            sea: rec.end.sea,
            at: autoAt(rec, c, ctx, handEnds.get(term)),
          }
        : null;
      res = {
        key,
        round: { ...round, end },
        ok: !c.problems.length,
        problems: c.problems,
        notes: c.notes,
        sea: rec.end.sea ?? null,
        km: rec.totalKm,
        waters: rec.waters.map((w) => w.name),
        confirmed: c.gauges.confirmed,
      };
    } catch (err) {
      res = {
        key,
        round,
        ok: false,
        problems: [`build failed: ${err.message.slice(0, 200)}`],
      };
    }
    appendFileSync(RESULTS, JSON.stringify(res) + "\n");
    tried.set(key, res);
    console.log(
      `${res.ok ? "ok  " : "FAIL"} ${round.place}, ${round.region} -> ${res.sea ?? "?"} ${res.km ?? ""} km${res.ok ? "" : ": " + res.problems.join("; ")}`,
    );
  };
  let cursor = 0;
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      while (cursor < todo.length) await work(todo[cursor++]);
    }),
  );
  const all = [...tried.values()];
  console.log(
    `\n${all.filter((r) => r.ok).length} of ${all.length} tried pass; fetched ${fetched.n}`,
  );
  if (stage !== "assign") return;

  // Today's drops grow from the end of the planned list, so no one's today
  // changes; each new day ends in a different water from the day before, in
  // another state, and the seas stay in proportion. The rest go to More.
  const DAILY =
    Number(process.argv[process.argv.indexOf("--daily") + 1]) || 120;
  const planned = new Set([...spots.daily, ...spots.more].map((r) => r.id));
  const ok = all
    .filter((r) => r.ok && !planned.has(r.round.id))
    .map((r) => r.round)
    .sort((a, z) => hash(a.id) - hash(z.id));
  // One drop a GNIS feature, and no two drops within 3 km of each other.
  const seen = new Set(ROUNDS.map((r) => r.spot.gnis));
  const near = [
    ...ROUNDS.map((r) => r.drop),
    ...[...spots.daily, ...spots.more].map((r) => r.drop),
  ];
  // Two places can share a name and a state (two Mount Pisgahs in
  // Pennsylvania, Shasta Lake the lake and the town): the first one keeps it.
  const ids = new Set(
    [...ROUNDS, ...spots.daily, ...spots.more].map((r) => r.id),
  );
  const fresh = [];
  const towns = /^(City|Town|Village|Borough|Township) of /;
  const titles = new Map(cands.map((x) => [x.gnis, x.title]));
  for (const r of ok) {
    if (
      seen.has(r.spot.gnis) ||
      towns.test(r.place) ||
      /\(historical\)/i.test(r.place)
    )
      continue;
    if (ids.has(r.id) || near.some((d) => km(d, r.drop) < 3)) continue;
    // Checked again with today's rules (it's all cached), since a spot may
    // have passed under an earlier version of a check.
    const { c, rec, b } = await buildChecked(r, ctx, { quiet: true });
    if (c.problems.length) {
      console.log(`  now fails: ${r.place}: ${c.problems.join("; ")}`);
      // Kept with the results, so the report counts what today's rules reject.
      const key = `${r.spot.gnis}:${/, (\w+) side$/.exec(r.place)?.[1] ?? ""}`;
      const res = { ...tried.get(key), key, ok: false, problems: c.problems };
      appendFileSync(RESULTS, JSON.stringify(res) + "\n");
      continue;
    }
    seen.add(r.spot.gnis);
    ids.add(r.id);
    near.push(r.drop);
    // The line under the mouth, again with today's wording.
    const end = {
      ...r.end,
      at: autoAt(rec, c, ctx, handEnds.get(b.lines.at(-1).comid)),
    };
    fresh.push({
      ...r,
      end,
      spot: { ...r.spot, wiki: titles.get(r.spot.gnis) },
    });
  }
  const daily = [
    ...ROUNDS.map((r) => ({
      id: r.id,
      end: r.end,
      region: r.region,
      spot: r.spot,
    })),
    ...spots.daily,
  ];
  const share = new Map();
  for (const r of fresh) share.set(r.end.sea, (share.get(r.end.sea) ?? 0) + 1);
  const count = new Map();
  for (const r of daily) count.set(r.end.sea, (count.get(r.end.sea) ?? 0) + 1);
  // Inside a sea, the better known first: more wikis with an article, or
  // more people for a town.
  const fame = new Map(
    cands.map((x) => [
      x.gnis,
      x.kind === "town" ? Math.log10(x.pop ?? 1) / 2 : Math.log2(1 + x.sl),
    ]),
  );
  const add = [];
  const left = [...fresh];
  while (daily.length + add.length < DAILY && left.length) {
    const prev = add.at(-1) ?? daily.at(-1);
    let best = -1;
    let bestScore = Infinity;
    left.forEach((r, i) => {
      if (r.end.sea === prev.end.sea) return;
      // The list wraps to day 1 after the last day, so that one too.
      const lastDay = daily.length + add.length === DAILY - 1;
      if (lastDay && r.end.sea === ROUNDS[0].end.sea) return;
      const sameState = r.region === prev.region ? 1 : 0;
      const sameKind = r.spot.kind === prev.spot?.kind ? 0.05 : 0;
      const score =
        (count.get(r.end.sea) ?? 0) / share.get(r.end.sea) +
        sameState +
        sameKind -
        (fame.get(r.spot.gnis) ?? 0) * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    });
    if (best < 0) break;
    const [r] = left.splice(best, 1);
    count.set(r.end.sea, (count.get(r.end.sea) ?? 0) + 1);
    add.push(r);
  }
  const MORE = Number(process.argv[process.argv.indexOf("--more") + 1]) || 1000;
  const moreAdd = left.slice(0, Math.max(0, MORE - spots.more.length));
  const next = {
    note: "Spots chosen by `npm run build:downstream -- --spots assign`. Today's drops play in this order after the 16 in the builder; add to the end only.",
    daily: [...spots.daily, ...add],
    more: [...spots.more, ...moreAdd],
  };
  writeFileSync(SPOTS, JSON.stringify(next, null, 1) + "\n");
  console.log(
    `wrote ${SPOTS.replace(root + "/", "")}: ${next.daily.length + ROUNDS.length} days of today's drops, ${next.more.length} More drops (${left.length - moreAdd.length} spare)`,
  );
}

/**
 * `--repair`: every planned spot again under today's rules, keeping each
 * day that still passes where it is. A pass's drop moves down the steepest
 * way off the pass on the side nearest the one it had (passDescents), named
 * for the compass point it ends on. A day that fails takes the best More
 * drop that keeps its neighbours' waters and states apart; a More drop that
 * fails is left out. What each rule left out goes to repair.json in the
 * cache, for the report.
 */
async function repairSpots(ctx, spots) {
  const cands = await candidates();
  const fame = new Map(
    cands.map((x) => [
      x.gnis,
      x.kind === "town" ? Math.log10(x.pop ?? 1) / 2 : Math.log2(1 + x.sl),
    ]),
  );
  const handEnds = new Map();
  for (const r of ROUNDS) {
    if (r.end.kind !== "sea") continue;
    const { lines } = await nhdRoute(r.drop[0], r.drop[1]);
    handEnds.set(lines.at(-1).comid, r.end);
  }
  const DEG = Object.fromEntries(
    [
      "north",
      "northeast",
      "east",
      "southeast",
      "south",
      "southwest",
      "west",
      "northwest",
    ].map((p, i) => [p, i * 45]),
  );
  const off = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const log = [];
  const all = [
    ...spots.daily.map((r) => ({ r, set: "daily" })),
    ...spots.more.map((r) => ({ r, set: "more" })),
  ];
  const passes = all.filter((x) => x.r.spot?.kind === "pass");
  let p = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (p < passes.length) await movePass(passes[p++]);
    }),
  );
  async function movePass(x) {
    const g = ctx.gnis.get(x.r.spot.gnis);
    const was = /, (\w+) side$/.exec(x.r.place)?.[1];
    let ways;
    try {
      ways = (await passDescents([g.lon, g.lat])).filter(
        (w) => w.km >= 0.3 && w.fall >= 5,
      );
    } catch (err) {
      x.fail = [`no way down from the pass: ${err.message.slice(0, 120)}`];
      return;
    }
    if (!ways.length) {
      x.fail = ["no way down from the pass on the 3DEP grid"];
      return;
    }
    const w = ways.sort(
      (a, z) => off(a.bearing, DEG[was]) - off(z.bearing, DEG[was]),
    )[0];
    const place = `${g.name}, ${compass(w.bearing)} side`;
    x.from = x.r.id;
    x.moved = w.drop.join() !== x.r.drop.join();
    x.r = {
      ...x.r,
      id: slug(`${place} ${x.r.region}`),
      place,
      drop: w.drop,
      comid: undefined,
      margin: undefined,
    };
  }
  let next = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < all.length) {
        const x = all[next++];
        if (x.fail) continue;
        const round = { ...x.r, end: undefined };
        try {
          const { rec, c, b } = await buildChecked(round, ctx, { quiet: true });
          if (c.problems.length) x.fail = c.problems;
          else
            x.r = {
              ...x.r,
              end: {
                kind: rec.end.kind,
                sea: rec.end.sea,
                at: autoAt(rec, c, ctx, handEnds.get(b.lines.at(-1).comid)),
              },
            };
        } catch (err) {
          x.fail = [`build failed: ${err.message.slice(0, 200)}`];
        }
      }
    }),
  );
  for (const x of all)
    log.push({
      id: x.r.id,
      ...(x.from && x.from !== x.r.id ? { from: x.from } : {}),
      ...(x.moved ? { moved: true } : {}),
      set: x.set,
      problems: x.fail ?? [],
    });
  const ids = new Set(ROUNDS.map((r) => r.id));
  const pool = all
    .filter((x) => x.set === "more" && !x.fail && !ids.has(x.r.id))
    .map((x) => x.r);
  for (const r of pool) ids.add(r.id);
  const daily = [
    ...ROUNDS.map((r) => ({ ...r, keep: true })),
    ...all.filter((x) => x.set === "daily").map((x) => (x.fail ? null : x.r)),
  ];
  for (const r of daily) if (r) ids.add(r.id);
  // Each failed day: the best More drop whose water differs from both
  // neighbours' (and day 1's, on the last day), in another state if it can.
  for (let i = ROUNDS.length; i < daily.length; i++) {
    if (daily[i]) continue;
    const prev = daily[i - 1];
    const after = daily[i + 1] ?? (i === daily.length - 1 ? daily[0] : null);
    const stateOf = (r) => r?.region.split(", ").at(-1);
    let best = -1;
    let bestScore = Infinity;
    pool.forEach((r, k) => {
      if (r.end.sea === prev?.end.sea || r.end.sea === after?.end.sea) return;
      const score =
        (stateOf(r) === stateOf(prev) || stateOf(r) === stateOf(after)
          ? 1
          : 0) -
        (fame.get(r.spot?.gnis) ?? 0) * 0.01;
      if (score < bestScore) [bestScore, best] = [score, k];
    });
    if (best < 0) throw new Error(`no More drop fits day ${i + 1}`);
    daily[i] = pool.splice(best, 1)[0];
    log.push({ id: daily[i].id, set: "daily", filled: i + 1 });
  }
  // A later repair keeps what earlier ones left out, so the report still
  // counts it.
  const file = join(CACHE, "repair.json");
  const before = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  const merged = new Map(before.map((l) => [`${l.set}:${l.id}`, l]));
  for (const l of log) {
    const k = `${l.set}:${l.id}`;
    const o = merged.get(k) ?? {};
    merged.set(k, {
      ...o,
      ...l,
      ...(o.filled && !l.filled ? { filled: o.filled } : {}),
      ...(o.moved || l.moved ? { moved: true } : {}),
      ...(o.from && !l.from ? { from: o.from } : {}),
    });
  }
  writeFileSync(file, JSON.stringify([...merged.values()], null, 1));
  const out = {
    note: spots.note,
    daily: daily.slice(ROUNDS.length),
    more: pool,
  };
  writeFileSync(SPOTS, JSON.stringify(out, null, 1) + "\n");
  const failed = log.filter((l) => l.problems?.length);
  console.log(
    `repaired: ${failed.filter((l) => l.set === "daily").length} days and ${failed.filter((l) => l.set === "more").length} More drops failed; ${out.daily.length + ROUNDS.length} days, ${out.more.length} More drops`,
  );
}

/** Passes that are a state line: Sabine Pass is the Texas and Louisiana line. */
const STATE_LINE = { "Sabine Pass": "between Texas and Louisiana" };

/**
 * The line under the mouth on the card, for a new round: the hand-written
 * line of a launch round that ends at the same mouth, the bay the river
 * ends in (checkRound's `bay`: Wikidata's mouth, checked against GNIS and
 * the river's article, which says the San Diego River ends "near the
 * entrance to Mission Bay", not in it), or the mouth of the last river,
 * with the state.
 */
function autoAt(rec, c, ctx, hand) {
  const end = [rec.end.lon, rec.end.lat];
  const last = c.lastRun?.name ?? rec.waters.at(-1)?.name;
  // "the Humboldt River", but "Rush Creek".
  const the = /\b(River|Canal|Slough)$/.test(last) ? `the ${last}` : last;
  if (rec.end.kind === "sink") return `at the foot of ${the}, and no further`;
  if (hand && hand.sea === rec.end.sea) return hand.at;
  const state = STATE_LINE[last] ?? stateAt(ctx, end);
  const where = state ? `, ${state}` : "";
  if (/\bPass$/.test(last)) return `through ${last}${where}`;
  if (c.bay)
    return `in ${/\bRiver$/.test(c.bay) ? "the " : ""}${c.bay}${where}`;
  return `at the mouth of ${the}${where}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
