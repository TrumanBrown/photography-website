#!/usr/bin/env node
/**
 * Builds the rounds for Downstream, the daily raindrop puzzle at
 * /hobbies/downstream/: a drop lands on a real spot, and you guess where it
 * reaches the sea (or that it never does).
 *
 *   npm run build:downstream            build src/lib/hobbies/downstream.json
 *   npm run build:downstream -- --probe -121.39,47.39
 *                                        print the route from any spot
 *
 * What it fetches, all public domain (US government works or Natural Earth):
 *
 *  - USGS NLDI (api.water.usgs.gov/nldi): the NHDPlus V2 catchment under the
 *    spot (comid/position), then the downstream main stem with its flowlines
 *    (navigation/DM/flowlines) to the coast or to a closed basin.
 *  - USGS wmadata geoserver (nhdflowline_network, nhdwaterbody, nhdarea):
 *    each flowline's GNIS name, length, hydrologic sequence and terminal
 *    flag, and the waterbody (lake or reservoir) it runs through.
 *  - USGS NHD high resolution (hydro.nationalmap.gov/arcgis/rest/services/nhd):
 *    GNIS names for the lakes and channels NHDPlus V2 leaves unnamed (Lake
 *    Seminole, the Lake Washington Ship Canal).
 *  - USGS EPQS (epqs.nationalmap.gov), 3DEP: the height of the spot.
 *  - Natural Earth 1:10m lakes and its North America supplement (public
 *    domain): the lakes the pixel map draws, since its relief tiles have no
 *    inland water, and the outline of each closed basin's lake.
 *
 * Every response is cached in .cache/downstream/ (gitignored), so a rebuild
 * is offline. Requests go one at a time with a pause, a descriptive
 * User-Agent and a widening retry.
 *
 * Accuracy rules (docs/hobbies.md#reference-implementation-downstream has the
 * checks behind every round):
 *
 *  - The route is NHDPlus's downstream main path, never drawn by hand. A
 *    route with a gap in it, or one that leaves the US, fails the build.
 *  - Names are NHDPlus's GNIS names. A flowline it leaves unnamed takes its
 *    lake's name, or the NHD high-resolution name at that spot. A name
 *    NHDPlus gets wrong is fixed in `rename` with the reason beside it, and
 *    the log lists every name that didn't come straight from NHDPlus.
 *  - A closed basin's route stops where it enters its lake, and the round
 *    says which source calls the lake endorheic.
 *  - Lengths are NHDPlus's own flowline lengths (LENGTHKM), which follow the
 *    river's bends at 1:100,000. The docs compare each one with published
 *    figures.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(root, ".cache", "downstream");
const OUT = join(root, "src", "lib", "hobbies", "downstream.json");
mkdirSync(CACHE, { recursive: true });
const UA =
  "trumanbrown.com Downstream puzzle builder (https://trumanbrown.com/hobbies/downstream/)";

/* ------------------------------------------------------------ fetching */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url, { json = true } = {}) {
  const key = createHash("sha1").update(url).digest("hex").slice(0, 20);
  const file = join(CACHE, key + (json ? ".json" : ".bin"));
  if (existsSync(file)) {
    const buf = readFileSync(file);
    return json ? JSON.parse(buf.toString()) : buf;
  }
  let pause = 1500;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (json) JSON.parse(buf.toString());
        writeFileSync(file, buf);
        await sleep(400);
        return json ? JSON.parse(buf.toString()) : buf;
      }
      console.warn(`  ${res.status} ${url.slice(0, 140)}, retrying`);
    } catch (err) {
      console.warn(`  ${err.message} ${url.slice(0, 140)}, retrying`);
    }
    await sleep(pause);
    pause *= 2;
  }
  throw new Error("failed " + url);
}

const NLDI = "https://api.water.usgs.gov/nldi/linked-data";
const WFS =
  "https://api.water.usgs.gov/geoserver/wmadata/ows?service=WFS&version=1.0.0&request=GetFeature&outputFormat=application/json";
const NHD_HR =
  "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer";
const NE =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/";
const FL_PROPS =
  "comid,gnis_name,lengthkm,hydroseq,terminalfl,ftype,wbareacomi,pathlength";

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

/** The NHD high-resolution GNIS name of the lake under a point, if any. */
async function hrLake(c) {
  const res = await get(
    `${NHD_HR}/12/query?geometry=${c[0]},${c[1]}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=gnis_name,ftype,areasqkm&returnGeometry=false&f=json`,
  );
  const f = (res.features || [])
    .map((x) => x.attributes)
    .filter((a) => (attr(a, "gnis_name") || "").trim())
    .sort((a, b) => attr(b, "areasqkm") - attr(a, "areasqkm"))[0];
  return f
    ? { name: attr(f, "gnis_name").trim(), ftype: ftypeOf(attr(f, "ftype")) }
    : null;
}

/** The NHD high-resolution GNIS name of the channel within 60 m of a point. */
async function hrChannel(c) {
  const res = await get(
    `${NHD_HR}/6/query?geometry=${c[0]},${c[1]}&geometryType=esriGeometryPoint&inSR=4326&distance=60&units=esriSRUnit_Meter&spatialRel=esriSpatialRelIntersects&outFields=gnis_name&returnGeometry=false&f=json`,
  );
  const names = new Set(
    (res.features || [])
      .map((x) => (attr(x.attributes, "gnis_name") || "").trim())
      .filter(Boolean),
  );
  return names.size === 1 ? [...names][0] : null;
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

/** A cached POST, for queries too long for a URL. */
async function getPost(url, body) {
  const key = createHash("sha1")
    .update(url + "?" + body.toString())
    .digest("hex")
    .slice(0, 20);
  const file = join(CACHE, key + ".json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  let pause = 1500;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "User-Agent": UA,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body,
        signal: AbortSignal.timeout(120_000),
      });
      if (res.ok) {
        const text = await res.text();
        const json = JSON.parse(text);
        writeFileSync(file, text);
        await sleep(400);
        return json;
      }
      console.warn(`  ${res.status} POST ${url}, retrying`);
    } catch (err) {
      console.warn(`  ${err.message} POST ${url}, retrying`);
    }
    await sleep(pause);
    pause *= 2;
  }
  throw new Error("failed POST " + url);
}

/** The downstream main path from a spot, upstream end first. */
export async function nhdRoute(lon, lat) {
  const pos = await get(
    `${NLDI}/comid/position?f=json&coords=POINT(${lon}%20${lat})`,
  );
  const comid = Number(pos.features[0].properties.comid);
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
  const attrs = new Map();
  for (let i = 0; i < lines.length; i += 120) {
    const ids = lines.slice(i, i + 120).map((l) => l.comid);
    const res = await get(
      `${WFS}&typeName=wmadata:nhdflowline_network&propertyName=${FL_PROPS}&CQL_FILTER=${encodeURIComponent(`comid IN (${ids.join(",")})`)}`,
    );
    for (const f of res.features)
      attrs.set(Number(f.properties.comid), f.properties);
  }
  for (const l of lines) l.a = attrs.get(l.comid) || {};
  // Hydrologic sequence falls downstream.
  lines.sort((a, b) => b.a.hydroseq - a.a.hydroseq);
  const wb = [
    ...new Set(lines.map((l) => l.a.wbareacomi).filter((c) => c > 0)),
  ];
  const lakes = new Map();
  for (let i = 0; i < wb.length; i += 100) {
    const ids = wb.slice(i, i + 100);
    const res = await get(
      `${WFS}&typeName=wmadata:nhdwaterbody&propertyName=comid,gnis_name,ftype,areasqkm&CQL_FILTER=${encodeURIComponent(`comid IN (${ids.join(",")})`)}`,
    );
    for (const f of res.features)
      lakes.set(Number(f.properties.comid), { ...f.properties, area: false });
    const rest = ids.filter((id) => !lakes.has(id));
    if (rest.length) {
      const res2 = await get(
        `${WFS}&typeName=wmadata:nhdarea&propertyName=comid,gnis_name,ftype,areasqkm&CQL_FILTER=${encodeURIComponent(`comid IN (${rest.join(",")})`)}`,
      );
      for (const f of res2.features)
        lakes.set(Number(f.properties.comid), { ...f.properties, area: true });
    }
  }
  return { comid, lines, lakes };
}

/* ------------------------------------------------------------ the rounds */

/**
 * The daily rounds, in the order they play from the launch day. Each spot was
 * picked so its catchment is clearly on one side of its divide; the docs say
 * where each comes from. `rename` fixes a flowline name NHDPlus gets wrong,
 * keyed by COMID, and always says why. `sink` names the closed basin's lake,
 * where the route stops.
 */
const ROUNDS = [
  {
    id: "hyak",
    place: "Hyak, Snoqualmie Pass",
    region: "Washington",
    drop: [-121.3937, 47.3911],
    end: {
      kind: "sea",
      sea: "Pacific Ocean",
      at: "at the mouth of the Columbia, by Astoria",
    },
    fact: "Keechelus Lake, near the pass, is the source of the Yakima River, which runs 344 km to the Columbia.",
    factUrl: "https://en.wikipedia.org/wiki/Yakima_River",
  },
  {
    id: "chicago",
    place: "The Loop",
    region: "Chicago, Illinois",
    // On the main stem at State Street.
    drop: [-87.6278, 41.8875],
    // NHDPlus's network leaves the main stem out (it's only an area), so the
    // drop's first stretch, west along the main stem to Wolf Point, is the
    // straight overland leg, and the first flowline, Wolf Point down to about
    // Racine Avenue, carries the canal's GNIS name although GNIS and the
    // City of Chicago call it the South Branch.
    overland: "Chicago River",
    rename: {
      14786223: {
        name: "South Branch Chicago River",
        why: "NHDPlus files the South Branch from Wolf Point under the canal's name",
      },
    },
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
    sink: "Mono Lake",
    rename: {
      948090352: {
        name: "Lee Vining Creek",
        why: "the creek's lower course below the diversion pond, unnamed in NHDPlus and NHD HR",
      },
      948090777: {
        name: "Lee Vining Creek",
        why: "the creek's lower course to the lake, unnamed in NHDPlus and NHD HR",
      },
    },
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
    end: {
      kind: "sea",
      sea: "Long Island Sound",
      at: "at Old Saybrook, Connecticut",
    },
    fact: "Because of shifting sandbars, the Connecticut is the only major river in the Northeast without a port at its mouth.",
    factUrl: "https://en.wikipedia.org/wiki/Connecticut_River",
  },
  {
    id: "two-ocean-pass",
    place: "Two Ocean Pass, west side",
    region: "Bridger-Teton National Forest, Wyoming",
    drop: [-110.185, 44.036],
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
    end: {
      kind: "sea",
      sea: "Puget Sound",
      at: "through the Ballard Locks into Shilshole Bay",
    },
    fact: "Lake Washington drained south through the Black River until the Ship Canal opened in 1916 and dropped it nearly 3 m.",
    factUrl: "https://en.wikipedia.org/wiki/Lake_Washington",
  },
  {
    id: "palm-springs",
    place: "Palm Springs",
    region: "California",
    drop: [-116.545, 33.83],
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
    drop: [-120.045, 38.812],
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

async function buildRound(round, log) {
  const { lines, lakes } = await nhdRoute(round.drop[0], round.drop[1]);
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
    let from = "NHDPlus";
    if (!name && wb && !wb.area && wb.areasqkm >= 0.2) {
      const mid = l.coords[Math.floor(l.coords.length / 2)];
      const hr = await hrLake(mid);
      if (hr) {
        name = hr.name;
        from = "NHD HR";
      }
    }
    lakeName.set(id, {
      name: name || null,
      from,
      ftype: wb?.ftype ?? null,
      area: wb?.areasqkm ?? null,
      isArea: !!wb?.area,
    });
  }

  // Each flowline's name: a fix, its GNIS name, its lake's, or NHD HR's.
  const named = [];
  for (const l of lines) {
    let name = (l.a.gnis_name || "").trim();
    let from = "NHDPlus";
    const fix = round.rename?.[l.comid];
    const lk = l.a.wbareacomi > 0 ? lakeName.get(l.a.wbareacomi) : null;
    if (fix) {
      name = fix.name;
      from = `renamed: ${fix.why}`;
    } else if (lk?.name && round.asLake?.includes(lk.name)) {
      // A natural lake the river's own name runs through (Lake Tahoe).
      name = lk.name;
      from = `lake (${lk.from})`;
    } else if (!name && lk?.name && !lk.isArea) {
      name = lk.name;
      from = `lake (${lk.from})`;
    } else if (!name && l.a.lengthkm >= 0.3) {
      const hr = await hrChannel(l.coords[Math.floor(l.coords.length / 2)]);
      if (hr) {
        name = hr;
        from = "NHD HR";
      }
    }
    named.push({ l, name: name || null, was: name || null, from, lake: lk });
  }
  const runsOf = () => {
    const runs = [];
    let at = 0;
    for (const n of named) {
      const len = Number(n.l.a.lengthkm) || 0;
      if (!runs.length || runs.at(-1).name !== n.name)
        runs.push({ name: n.name, from: at, len: 0, items: [] });
      runs.at(-1).len += len;
      runs.at(-1).items.push(n);
      at += len;
    }
    return runs;
  };
  const relabel = (r, to, why) => {
    log.push(
      `  ${r.name ?? "(unnamed)"} for ${r.len.toFixed(1)} km at ${r.from.toFixed(1)} km counted as ${to}: ${why}`,
    );
    for (const n of r.items) {
      n.name = to;
      n.from = `${n.from}; ${why}`;
    }
    r.name = to;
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
        relabel(r, before.name, "short run between two of one name");
      else if (!r.name && r.len < QUIRK_KM && i < runs.length - 1)
        relabel(r, before.name, "short unnamed connector");
      else if (r.name && r.len < 0.2 && after && after.name !== r.name)
        relabel(r, before.name, "sliver under 200 m");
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
        n.from = "the passes, counted as the Mississippi";
      }
      log.push(
        `  the last ${len.toFixed(1)} km below the Head of Passes (${names.join(", ") || "unnamed"}) counted as Mississippi River`,
      );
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
  const pts = [{ c: round.drop, name: round.overland ?? null }];
  named.slice(0, stop).forEach((n, li) => {
    n.l.coords.forEach((c, i) => {
      if (li === 0 && i < bi) return;
      const lastPt = pts.at(-1).c;
      if (c[0] === lastPt[0] && c[1] === lastPt[1]) return;
      pts.push({
        c: [c[0], c[1]],
        name: li === 0 && i === bi ? (round.overland ?? null) : n.name,
      });
    });
  });
  pts[0].km = 0;
  for (let i = 1; i < pts.length; i++)
    pts[i].km = pts[i - 1].km + km(pts[i - 1].c, pts[i].c);
  const measured = pts.at(-1).km;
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
  // Scale the vertex distances to NHDPlus's lengths, so the tape and the card agree.
  const scale = nhdKm / measured;
  for (const p of pts) p.km *= scale;

  // The waters in order, each with the km where the drop first reaches it.
  const waters = [];
  for (let i = 1; i < pts.length; i++) {
    const nm = pts[i].name;
    if (!nm || waters.some((w) => w.name === nm)) continue;
    waters.push({ name: nm, km: Math.round(pts[i - 1].km * 10) / 10 });
  }
  const isLake = (nm) =>
    /^Lake\b|\b(Lake|Reservoir|Pond|Sound|Bay|Sea)$/.test(nm) &&
    !/\b(River|Canal|Creek|Fork)\b/.test(nm);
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
  const total = pts.at(-1).km;
  const longKm = Math.min(160, Math.max(2, Math.round(total * 0.45)));
  const shortKm = Math.min(30, Math.max(1, Math.round(total * 0.2)));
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
  const tol = (d) => (d < 40 ? 0.1 : d < 400 ? 0.3 : 0.8);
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

  const hrLakes = await hrLakesOn(idx.map((i) => pts[i]));
  const h = await get(
    `https://epqs.nationalmap.gov/v1/json?x=${round.drop[0]}&y=${round.drop[1]}&units=Meters&wkid=4326&includeDate=false`,
  );
  const end = pts.at(-1).c;
  return {
    issues,
    lakesOn,
    hrLakes,
    touched,
    overlandKm: bd,
    nhdKm,
    measured,
    stopFlowline: named[stop - 1]?.l.comid,
    rec: {
      id: round.id,
      place: round.place,
      region: round.region,
      drop: round.drop,
      heightM: Math.round(Number(h.value)),
      end: {
        ...round.end,
        lon: Math.round(end[0] * 1e4) / 1e4,
        lat: Math.round(end[1] * 1e4) / 1e4,
      },
      totalKm: Math.round(total),
      waters,
      firstStream,
      lastClue,
      clueKm: [shortKm, longKm],
      fact: round.fact,
      factUrl: round.factUrl,
      ...(round.note ? { note: round.note } : {}),
      path,
      runs: runsOut,
    },
  };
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
    return [b[0] - 6, b[1] - 4, b[2] + 6, b[3] + 4];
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
      if (span < 3) continue;
      const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const near = Math.min(...verts.map((v) => km(v, mid))) - span / 2;
      if (span < 40 && near > 80) continue;
      if (span < 120 && near > 400) continue;
      const key = `${name}:${b.map((v) => v.toFixed(2)).join(",")}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rings = [];
      for (const poly of polys)
        for (const ring of poly) {
          const s = simplifyRing(
            ring,
            span > 200 ? 1.5 : span > 60 ? 0.8 : 0.3,
          );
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

async function probe(spec) {
  const [lon, lat] = spec.split(",").map(Number);
  const log = [];
  const b = await buildRound(
    { id: "probe", place: "", region: "", drop: [lon, lat], end: {} },
    log,
  );
  const r = b.rec;
  console.log(
    `${r.totalKm} km (NHDPlus ${b.nhdKm.toFixed(1)}, along vertices ${b.measured.toFixed(1)}), ${r.heightM} m, overland ${b.overlandKm.toFixed(2)} km, ends ${r.end.lon},${r.end.lat}`,
  );
  for (const w of r.waters)
    console.log(`  ${String(w.km).padStart(7)}  ${w.name}`);
  for (const l of b.lakesOn)
    console.log(
      `  lake @${l.km} km: ${l.name ?? "(unnamed)"} ${l.ftype} ${l.area?.toFixed(2)} km² [${l.from}]`,
    );
  for (const line of log) console.log(line);
  for (const i of b.issues) console.log("  ISSUE " + i);
}

async function main() {
  const at = process.argv.indexOf("--probe");
  if (at > 0) return probe(process.argv[at + 1]);
  const rounds = [];
  let failed = false;
  for (const round of ROUNDS) {
    const log = [];
    const b = await buildRound(round, log);
    const r = b.rec;
    console.log(
      `\n${r.id}: ${r.place}, ${r.region}. ${r.heightM} m. ${r.totalKm} km to ${r.end.sea} (${r.end.kind}); overland ${b.overlandKm.toFixed(2)} km; ${r.path.length / 3} points`,
    );
    console.log("  " + r.waters.map((w) => `${w.name} @${w.km}`).join(" > "));
    console.log(
      `  clues: first stream ${r.firstStream?.name}, ${r.clueKm[0]} km, ${r.clueKm[1]} km, then ${r.lastClue.kind === "river" ? r.lastClue.name : "the length"}`,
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
    for (const i of b.issues) {
      console.log("  ISSUE " + i);
      failed = true;
    }
    if (!r.firstStream) {
      console.log("  ISSUE no named stream");
      failed = true;
    }
    rounds.push(r);
  }
  if (failed) throw new Error("A round failed its checks; nothing written.");
  const lakes = await buildLakes(rounds);
  // Each closed basin's lake outline, for a pin dropped inside it.
  for (const r of rounds) {
    if (r.end.kind !== "sink") continue;
    const lake = lakes.find((l) => l.n === r.end.sea);
    if (!lake) throw new Error(`No Natural Earth outline for ${r.end.sea}`);
    r.end.lake = lakes.indexOf(lake);
  }
  const data = {
    epoch: "2026-11-28",
    sources: {
      paths:
        "USGS NHDPlus V2 through the NLDI, names from GNIS (NHDPlus and NHD high resolution), heights from USGS 3DEP. Public domain.",
      lakes: "Natural Earth 1:10m lakes. Public domain.",
    },
    rounds,
    lakes,
  };
  writeFileSync(OUT, JSON.stringify(data) + "\n");
  console.log(
    `\nwrote ${OUT.replace(root + "/", "")}: ${rounds.length} rounds, ${lakes.length} lakes, ${(JSON.stringify(data).length / 1024).toFixed(0)} KB`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
