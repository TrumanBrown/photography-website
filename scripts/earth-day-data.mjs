/**
 * The data side of One day on Earth's builder (scripts/build-earth-day.mjs),
 * as pure functions it and its tests share: the sun's position, NSIDC's sea
 * ice, NOAA's tropical storm tracks, the close-ups a day gets from them, the
 * notes those numbers make, and the checks every picture goes through.
 *
 * Nothing here fetches. The builder downloads each source once into
 * ~/.cache/puzzles/earth-day/ and hands the text or bytes in.
 *
 * Every number a note prints is in US units (square miles, mph), converted
 * here from the sources' own (km², knots) with the same factors as
 * src/lib/units.ts.
 */
import { inflateRawSync } from "node:zlib";

export const SQMI_PER_KM2 = 0.386102;
export const MPH_PER_KT = 1.15078;

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

export const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const msOf = (date) => Date.parse(`${date}T00:00:00Z`);
export const addDays = (date, n) => iso(msOf(date) + n * DAY_MS);
export const daysBetween = (a, b) => Math.round((msOf(b) - msOf(a)) / DAY_MS);

/* ------------------------------------------------------------------ sun */

/**
 * The sun's declination in degrees at `ms` (UTC), from NOAA's solar
 * calculator equations (after Jean Meeus, Astronomical Algorithms), good to
 * about 0.01°. It's the latitude where the sun stands straight overhead.
 */
export function declination(ms) {
  const jd = ms / DAY_MS + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const C =
    Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * M * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 =
    23 +
    (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  return Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
}

/** The four events of a year, in the order Espenak's table lists them. */
export const EVENTS = [
  "March equinox",
  "June solstice",
  "September equinox",
  "December solstice",
];
const MON = {
  Mar: "03",
  Jun: "06",
  Sep: "09",
  Dec: "12",
};

/**
 * Fred Espenak's "Solstices and Equinoxes: 2001 to 2100" (AstroPixels), as
 * `{ event, date, time }` in UTC, from the page's HTML.
 */
export function parseEspenak(html) {
  const text = html.replace(/<[^>]*>/g, "");
  const out = [];
  const re =
    /^\s*(20\d\d)\s+Mar\s+(\d\d)\s+(\d\d:\d\d)\s+Jun\s+(\d\d)\s+(\d\d:\d\d)\s+Sep\s+(\d\d)\s+(\d\d:\d\d)\s+Dec\s+(\d\d)\s+(\d\d:\d\d)/gm;
  for (const m of text.matchAll(re)) {
    const y = m[1];
    const parts = [
      ["Mar", m[2], m[3]],
      ["Jun", m[4], m[5]],
      ["Sep", m[6], m[7]],
      ["Dec", m[8], m[9]],
    ];
    parts.forEach(([mon, d, time], i) =>
      out.push({ event: EVENTS[i], date: `${y}-${MON[mon]}-${d}`, time }),
    );
  }
  return out;
}

/** The solstice or equinox nearest `date`, and how many days off it is. */
export function nearestEvent(date, events) {
  let best = null;
  for (const e of events) {
    const d = daysBetween(date, e.date);
    if (!best || Math.abs(d) < Math.abs(best.days)) best = { ...e, days: d };
  }
  return best;
}

/** "20.4° N", "0.3° S". */
export function latText(lat, digits = 1) {
  const v = Math.abs(lat).toFixed(digits);
  return `${v}° ${lat >= 0 ? "N" : "S"}`;
}

/* ------------------------------------------------------------- sea ice */

/**
 * NSIDC Sea Ice Index daily extent (N_ or S_seaice_extent_daily_v4.0.csv):
 * a Map from "YYYY-MM-DD" to extent in million km².
 */
export function parseExtentCsv(text) {
  const out = new Map();
  for (const line of text.split("\n").slice(2)) {
    const f = line.split(",").map((s) => s.trim());
    if (f.length < 4 || !/^\d{4}$/.test(f[0])) continue;
    const date = `${f[0]}-${f[1].padStart(2, "0")}-${f[2].padStart(2, "0")}`;
    const v = Number(f[3]);
    if (Number.isFinite(v) && v > 0) out.set(date, v);
  }
  return out;
}

/**
 * NSIDC's five-day trailing average for `date`, the figure it announces
 * minimums and maximums on, or null when a day of the five is missing.
 */
export function fiveDay(series, date) {
  let sum = 0;
  for (let k = 0; k < 5; k++) {
    const v = series.get(addDays(date, -k));
    if (v === undefined) return null;
    sum += v;
  }
  return sum / 5;
}

/** A year's smallest and biggest five-day average, and the days they fell on. */
export function yearExtremes(series, year) {
  let min = null;
  let max = null;
  for (let d = `${year}-01-01`; d.startsWith(String(year)); d = addDays(d, 1)) {
    const v = fiveDay(series, d);
    if (v === null) continue;
    if (!min || v < min.value) min = { date: d, value: v };
    if (!max || v > max.value) max = { date: d, value: v };
  }
  return { min, max };
}

/** km² a day the five-day average was changing by round `date` (a week's slope). */
export function slope(series, date) {
  const a = fiveDay(series, addDays(date, -3));
  const b = fiveDay(series, addDays(date, 3));
  if (a === null || b === null) return null;
  return ((b - a) * 1e6) / 6;
}

/** "1.64 million sq mi" or "691,000 sq mi", from km². */
export function areaText(km2) {
  const sq = km2 * SQMI_PER_KM2;
  if (sq >= 995_000) return `${(sq / 1e6).toFixed(2)} million sq mi`;
  if (sq >= 10_000)
    return `${(Math.round(sq / 1000) * 1000).toLocaleString("en-US")} sq mi`;
  return `${(Math.round(sq / 100) * 100).toLocaleString("en-US")} sq mi`;
}

/** The files inside a .xlsx (a zip), by name, inflated. */
export function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip");
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("bad zip entry");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(local + 26);
    const lExtraLen = buf.readUInt16LE(local + 28);
    const start = local + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const colIndex = (ref) => {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};
const MONTH_NUM = {
  January: 1,
  February: 2,
  March: 3,
  April: 4,
  May: 5,
  June: 6,
  July: 7,
  August: 8,
  September: 9,
  October: 10,
  November: 11,
  December: 12,
};

/**
 * NSIDC's regional daily workbook (N_Sea_Ice_Index_Regional_Daily_Data):
 * for each "<Region>-Extent-km^2" sheet, a Map from date to the five-day
 * average extent in km². Each sheet is a row per day of the year and a
 * column per year.
 */
export function parseRegional(buf) {
  const files = unzip(buf);
  const text = (n) => files.get(n)?.toString("utf8") ?? "";
  const strings = [
    ...text("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g),
  ].map((m) =>
    [...m[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join(""),
  );
  const rels = new Map(
    [
      ...text("xl/_rels/workbook.xml.rels").matchAll(
        /Id="(rId\d+)"[^>]*Target="([^"]*)"/g,
      ),
    ].map((m) => [m[1], m[2]]),
  );
  const out = {};
  for (const m of text("xl/workbook.xml").matchAll(
    /<sheet [^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g,
  )) {
    const name = m[1];
    const hit = name.match(/^(.*)-Extent-km\^2$/);
    if (!hit) continue;
    const xml = text(`xl/${rels.get(m[2])}`);
    const series = new Map();
    let years = [];
    let month = 0;
    for (const row of xml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [
        ...row[2].matchAll(
          /<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>(?:<v>([^<]*)<\/v>)?<\/c>)/g,
        ),
      ].map((c) => ({
        col: colIndex(c[1]),
        value:
          c[3] === undefined
            ? null
            : /t="s"/.test(c[2])
              ? strings[Number(c[3])]
              : c[3],
      }));
      if (row[1] === "1") {
        years = cells.map((c) => ({ col: c.col, year: Number(c.value) }));
        continue;
      }
      const at = (col) => cells.find((c) => c.col === col)?.value ?? null;
      if (at(0) && MONTH_NUM[at(0)]) month = MONTH_NUM[at(0)];
      const day = Number(at(1));
      if (!month || !day) continue;
      for (const { col, year } of years) {
        if (!Number.isInteger(year) || year < 1978) continue;
        const v = at(col);
        if (v === null || v === "") continue;
        const n = Number(v);
        if (!Number.isFinite(n)) continue;
        series.set(
          `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
          n,
        );
      }
    }
    out[hit[1]] = series;
  }
  return out;
}

/* --------------------------------------------------------------- storms */

/** One CSV line, honouring quotes. IBTrACS has none in the fields read. */
export const csvFields = (line) => line.split(",");

/**
 * The fields of one IBTrACS v04r01 record the builder keeps, or null for a
 * record it doesn't (not a final best track, no name, no US agency wind).
 */
/** Track types the builder reads: final best tracks and provisional ones, not spurs. */
const TRACKS = new Set(["main", "PROVISIONAL", "US-PROVISIONAL"]);

export function stormRecord(f, col) {
  const track = f[col.TRACK_TYPE];
  if (!TRACKS.has(track)) return null;
  const name = f[col.NAME].trim();
  if (!name || name === "NOT_NAMED" || name === "UNNAMED") return null;
  const num = (k) => (f[col[k]]?.trim() ? Number(f[col[k]]) : null);
  const usa = num("USA_WIND");
  const wmo = num("WMO_WIND");
  if (usa === null && wmo === null) return null;
  return {
    track,
    // The WMO agency's wind (often ten-minute), for counting the day's storms.
    wmo,
    sid: f[col.SID],
    name: name.split(":")[0],
    basin: f[col.BASIN],
    sub: f[col.SUBBASIN],
    time: Date.parse(`${f[col.ISO_TIME].replace(" ", "T")}Z`),
    lat: Number(f[col.LAT]),
    lon: Number(f[col.LON]),
    // US agency one-minute wind, or null where only the WMO agency reports.
    wind: usa,
    sshs: Number(f[col.USA_SSHS]),
    nature: f[col.NATURE],
    land: Number(f[col.DIST2LAND]),
    // Radius of the outermost closed isobar, nautical miles: the storm's size.
    roci: Number(f[col.USA_ROCI]) || 0,
  };
}

/** "HINNAMNOR" as "Hinnamnor", "KAI-TAK" as "Kai-tak". */
export const stormName = (n) => n.charAt(0) + n.slice(1).toLowerCase();

/** Knots as mph, to the nearest 5, as the National Hurricane Center does. */
export const mph = (kt) => Math.round((kt * MPH_PER_KT) / 5) * 5;

/**
 * NOAA-20 crosses the equator at about 13:25 local solar time, so a place at
 * longitude `lon` is in the day's picture at about this UTC hour of the day.
 */
export const overpassHour = (lon) => (((13.42 - lon / 15) % 24) + 24) % 24;

/** A storm's word for its basin and strength. */
export function stormKind(basin, kt) {
  if (basin === "NA" || basin === "EP")
    return kt >= 64 ? "Hurricane" : "Tropical Storm";
  if (basin === "WP") return kt >= 64 ? "Typhoon" : "Tropical Storm";
  return "Cyclone";
}

/**
 * Every named storm active on `date` (UTC) with tropical-storm winds, each
 * where and how strong it was when the satellite passed over it.
 */
export function stormsOn(date, records) {
  const t0 = msOf(date);
  const t1 = t0 + DAY_MS;
  const bySid = new Map();
  for (const r of records) {
    // The close-up's storm: final best tracks with US agency winds only.
    if (r.track !== "main" || r.wind === null) continue;
    if (r.time < t0 - 6 * 3600e3 || r.time > t1 + 6 * 3600e3) continue;
    if (!bySid.has(r.sid)) bySid.set(r.sid, []);
    bySid.get(r.sid).push(r);
  }
  const out = [];
  for (const recs of bySid.values()) {
    recs.sort((a, b) => a.time - b.time);
    const inDay = recs.filter((r) => r.time >= t0 && r.time < t1);
    if (!inDay.length) continue;
    if (!inDay.some((r) => r.nature === "TS" && r.wind >= 34)) continue;
    // Where it was at the overpass: the record nearest that hour, looked up
    // twice because the hour depends on where the storm is.
    let at = inDay[Math.floor(inDay.length / 2)];
    for (let k = 0; k < 2; k++) {
      const t = t0 + overpassHour(at.lon) * 3600e3;
      at = recs.reduce((a, b) =>
        Math.abs(b.time - t) < Math.abs(a.time - t) ? b : a,
      );
    }
    const t = t0 + overpassHour(at.lon) * 3600e3;
    if (Math.abs(at.time - t) > 3 * 3600e3) continue;
    out.push({
      sid: at.sid,
      name: stormName(at.name),
      basin: at.basin,
      sub: at.sub,
      lat: at.lat,
      lon: at.lon,
      wind: at.wind,
      sshs: at.sshs,
      nature: at.nature,
      land: at.land,
      roci: at.roci,
      time: iso(at.time) + " " + new Date(at.time).toISOString().slice(11, 16),
      peak: Math.max(...inDay.map((r) => r.wind)),
    });
  }
  return out.sort((a, b) => b.wind - a.wind);
}

/**
 * Every named storm active on `date` (UTC), for the note's count of the
 * others: a storm counts if any IBTrACS record that UTC day has it tropical
 * or subtropical at 34 knots or more, by the US agency's wind or the WMO
 * agency's, provisional tracks included. Each comes with the day's highest
 * wind (the US agency's where there is one) and whether it was only ever
 * subtropical that day.
 */
export function namedOn(date, records) {
  const t0 = msOf(date);
  const t1 = t0 + DAY_MS;
  const out = new Map();
  for (const r of records) {
    if (r.time < t0 || r.time >= t1) continue;
    const kt = Math.max(r.wind ?? 0, r.wmo ?? 0);
    if ((r.nature !== "TS" && r.nature !== "SS") || kt < 34) continue;
    const s = out.get(r.sid) ?? {
      sid: r.sid,
      name: stormName(r.name),
      basin: r.basin,
      usa: 0,
      wmo: 0,
      tropical: false,
    };
    s.usa = Math.max(s.usa, r.wind ?? 0);
    s.wmo = Math.max(s.wmo, r.wmo ?? 0);
    if (r.nature === "TS") s.tropical = true;
    out.set(r.sid, s);
  }
  // The wind that made it count: the US agency's where it reached 34 knots.
  return [...out.values()].map((s) => ({
    ...s,
    peak: s.usa >= 34 ? s.usa : s.wmo,
  }));
}

/**
 * The close-up's name for a storm's part of the world, from IBTrACS's own
 * basin and sub-basin for the record (and its longitude where a basin is
 * big), so the label says nothing the data doesn't.
 */
export function stormPlace(s) {
  switch (s.basin) {
    case "NA":
      if (s.sub === "GM") return "The Gulf of Mexico";
      if (s.sub === "CS") return "The Caribbean";
      return s.lon < -55
        ? "The western Atlantic"
        : s.lon < -35
          ? "The central Atlantic"
          : "The eastern Atlantic";
    case "EP":
      return s.sub === "CP" ? "The central Pacific" : "The eastern Pacific";
    case "WP":
      return "The western Pacific";
    case "NI":
      if (s.sub === "BB") return "The Bay of Bengal";
      if (s.sub === "AS") return "The Arabian Sea";
      return "The north Indian Ocean";
    case "SI":
      return s.sub === "WA" && s.lon >= 110
        ? "Northwest Australia"
        : "The southern Indian Ocean";
    case "SP":
      if (s.sub === "EA" && s.lon <= 142) return "Northern Australia";
      return s.sub === "EA" && s.lon <= 160
        ? "Northeast Australia"
        : "The South Pacific";
    default:
      return "The South Atlantic";
  }
}

/**
 * A box on the storm, twice as wide as tall and sized to it: about four
 * times its outermost closed isobar each way (a nautical mile is a minute
 * of latitude), from 16° by 8° for a small storm to 40° by 20°. Null if it
 * would cross the date line, where the day's picture is stitched.
 */
export function stormBox(s) {
  const half = s.roci
    ? Math.max(8, Math.min(20, Math.round((s.roci / 60) * 4)))
    : 20;
  const lat = Math.max(-70, Math.min(70, Math.round(s.lat)));
  const lon = Math.round(s.lon);
  const box = [lat - half / 2, lon - half, lat + half / 2, lon + half];
  if (box[1] < -180 || box[3] > 180) return null;
  return box;
}

/* --------------------------------------------------------------- places */

/** The continents a day can show, as boxes twice as wide as tall. */
export const CONTINENTS = [
  { label: "North America", box: [25, -140, 65, -60] },
  { label: "Asia", box: [20, 40, 70, 140] },
  { label: "Europe", box: [34, -20, 72, 56] },
];

/** Seas whose ice NSIDC tracks by region, with a close-up of each. */
export const ICE_REGIONS = [
  { region: "Hudson", label: "Hudson Bay", box: [46, -100, 66, -60] },
  { region: "Okhotsk", label: "The Sea of Okhotsk", box: [42, 132, 62, 172] },
  {
    region: "St-Lawrence",
    label: "The Gulf of St. Lawrence",
    box: [40, -76, 54, -48],
  },
];

const overlaps = (a, b) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * The continents for the day, in the order to try them: one picked by the
 * date, then the others, leaving out any that would take in the telling
 * place. The second choice alternates too, so a sea next to one continent
 * doesn't always send the day to the same other one.
 */
export function continentsFor(date, place) {
  const n = daysBetween("2000-01-01", date);
  const step = n % 2 ? 1 : 2;
  const out = [];
  for (let k = 0; k < CONTINENTS.length; k++) {
    const c = CONTINENTS[(n + k * step) % CONTINENTS.length];
    if (!place || !overlaps(c.box, place)) out.push(c);
  }
  return out;
}

/**
 * An ice region that's telling on `date`: its five-day extent has moved by
 * at least 15% of its winter cover over the month before. The most changed
 * first.
 */
export function iceRegionsOn(date, regional) {
  const out = [];
  for (const r of ICE_REGIONS) {
    const s = regional[r.region];
    if (!s) continue;
    const now = s.get(date);
    const before = s.get(addDays(date, -30));
    if (now === undefined || before === undefined) continue;
    let top = 0;
    for (const v of s.values()) top = Math.max(top, v);
    const change = (now - before) / top;
    if (Math.abs(change) < 0.15) continue;
    out.push({ ...r, now, before, change });
  }
  return out.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

/* ---------------------------------------------------- missing swaths */

/** A near-black pixel: no data, or night. */
const black = (d, i) => d[i] < 6 && d[i + 1] < 6 && d[i + 2] < 6;

/**
 * How far the dark reaches round each pole in a whole-Earth picture (raw
 * RGB, 2:1, north up): the median latitude where each column stops being
 * black, from the top and from the bottom. 90 means none.
 */
export function polarDark(raw, W, H, channels = 3) {
  const north = [];
  const south = [];
  const latOf = (y) => 90 - ((y + 0.5) * 180) / H;
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H && black(raw, (y * W + x) * channels)) y++;
    north.push(y === 0 ? 90 : latOf(y - 1));
    let z = H - 1;
    while (z >= 0 && black(raw, (z * W + x) * channels)) z--;
    south.push(z === H - 1 ? 90 : -latOf(z + 1));
  }
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  return { north: med(north), south: med(south) };
}

/** Degrees of slack past the median dark edge before black counts as missing. */
export const NIGHT_SLACK = 4;

/**
 * Whether black at `lat`, `lon` can be night, given the day's dark edges:
 * within the dark cap round either pole, plus some slack for the edge's
 * wobble. The day's picture is stitched from orbits a whole day apart at the
 * date line, so the edge steps there and gets more slack.
 */
export function nightAt(lat, lon, dark) {
  const slack = Math.abs(lon) > 160 ? 16 : NIGHT_SLACK;
  return lat > dark.north - slack || lat < -(dark.south - slack);
}

/** Gap blobs smaller than this many pixels are dark lakes and specks, not swaths. */
export const GAP_BLOB = 60;

/**
 * The share of a picture's pixels that are missing swaths: black where it
 * can't be night, in blobs of at least GAP_BLOB pixels. `where(x, y)` gives
 * each pixel's `[lat, lon]`, or null for a pixel off the map. Also returns
 * the biggest blob, for the log.
 */
export function gapShare(raw, W, H, where, dark, channels = 3) {
  const gap = new Uint8Array(W * H);
  let n = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = where(x, y);
      if (p === null) continue;
      n++;
      if (black(raw, (y * W + x) * channels) && !nightAt(p[0], p[1], dark))
        gap[y * W + x] = 1;
    }
  }
  let counted = 0;
  let biggest = 0;
  const stack = [];
  for (let i = 0; i < gap.length; i++) {
    if (gap[i] !== 1) continue;
    let size = 0;
    gap[i] = 2;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop();
      size++;
      const x = j % W;
      for (const k of [j - 1, j + 1, j - W, j + W]) {
        if (k < 0 || k >= gap.length) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === W - 1)) continue;
        if (gap[k] === 1) {
          gap[k] = 2;
          stack.push(k);
        }
      }
    }
    biggest = Math.max(biggest, size);
    if (size >= GAP_BLOB) counted += size;
  }
  const share = n ? counted / n : 0;
  return { share, biggest };
}

/** Where a pixel is in a picture of box [south, west, north, east]. */
export const boxWhere = (box, W, H) => (x, y) => [
  box[2] - ((y + 0.5) * (box[2] - box[0])) / H,
  box[1] + ((x + 0.5) * (box[3] - box[1])) / W,
];

const A = 6378137;
const E = Math.sqrt((1 / 298.257223563) * (2 - 1 / 298.257223563));

/**
 * Latitude (degrees, positive) at distance `rho` metres from the pole on a
 * polar stereographic grid true to scale at `std` degrees: EPSG:3413 (70° N)
 * and EPSG:3031 (71° S) are both this with WGS 84.
 */
export function polarLat(rho, std) {
  const phic = std * RAD;
  const tf = (phi) =>
    Math.tan(Math.PI / 4 - phi / 2) /
    ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2);
  const mc = Math.cos(phic) / Math.sqrt(1 - E * E * Math.sin(phic) ** 2);
  const t = (rho * tf(phic)) / (A * mc);
  let phi = Math.PI / 2 - 2 * Math.atan(t);
  for (let k = 0; k < 6; k++) {
    phi =
      Math.PI / 2 -
      2 *
        Math.atan(
          t * ((1 - E * Math.sin(phi)) / (1 + E * Math.sin(phi))) ** (E / 2),
        );
  }
  return phi / RAD;
}

/**
 * Where a pixel is in the two-pole picture: the Arctic (EPSG:3413, central
 * meridian 45° W) on the left half, Antarctica (EPSG:3031, central meridian
 * 0°) on the right, each `half` px square over ±`extent` metres.
 */
export function polesWhere(half, extent) {
  const key = `${half}|${extent}`;
  let grid = GRIDS.get(key);
  if (!grid) {
    // Every day's poles share one grid, so its latitudes are worked out once.
    grid = {
      lat: new Float32Array(2 * half * half),
      lon: new Float32Array(2 * half * half),
    };
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < 2 * half; x++) {
        const south = x >= half;
        const px = (south ? x - half : x) + 0.5;
        const mx = -extent + (px * 2 * extent) / half;
        const my = extent - ((y + 0.5) * 2 * extent) / half;
        const lat = polarLat(Math.hypot(mx, my), south ? 71 : 70);
        const lon = south
          ? Math.atan2(mx, my) / RAD
          : -45 + Math.atan2(mx, -my) / RAD;
        grid.lat[y * 2 * half + x] = south ? -lat : lat;
        grid.lon[y * 2 * half + x] = ((lon + 540) % 360) - 180;
      }
    }
    GRIDS.set(key, grid);
  }
  const { lat, lon } = grid;
  return (x, y) => [lat[y * 2 * half + x], lon[y * 2 * half + x]];
}
const GRIDS = new Map();

/** The polar caps the poles close-up is drawn from: 35° to the pole, 1/8° a pixel. */
export const CAPS = {
  north: [35, -180, 90, 180],
  south: [-90, -180, -35, 180],
};
export const CAP_SIZE = { w: 2880, h: 440 };

/**
 * One pole as a polar stereographic disc, `side` px square over ±`extent`
 * metres, laid out as EPSG:3413 (north, 45° W down) or EPSG:3031 (south,
 * Greenwich up), sampled from an equirectangular picture of its cap (raw
 * RGB, `W` x `H`, covering `cap`). GIBS's own Antarctic grid draws open
 * ocean black, which reads as night, so both poles come from the same
 * pictures as the whole Earth.
 */
export function stereo(rawCap, W, H, cap, side, extent, south, channels = 3) {
  const out = Buffer.alloc(side * side * 3);
  const where = polesWhere(side, extent);
  const [s0, w0, n0, e0] = cap;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const [lat, lon] = where(x + (south ? side : 0), y);
      const fx = ((lon - w0) / (e0 - w0)) * W - 0.5;
      const fy = ((n0 - lat) / (n0 - s0)) * H - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.max(0, Math.min(H - 2, Math.floor(fy)));
      const ax = fx - x0;
      const ay = Math.max(0, Math.min(1, fy - y0));
      const xa = ((x0 % W) + W) % W;
      const xb = (xa + 1) % W;
      const o = (y * side + x) * 3;
      for (let c = 0; c < 3; c++) {
        const p = (yy, xx) => rawCap[(yy * W + xx) * channels + c];
        const top = p(y0, xa) * (1 - ax) + p(y0, xb) * ax;
        const bot = p(y0 + 1, xa) * (1 - ax) + p(y0 + 1, xb) * ax;
        out[o + c] = Math.round(top * (1 - ay) + bot * ay);
      }
    }
  }
  return out;
}

/* ----------------------------------------------------------------- notes */

const SUN_URL = "https://www.astropixels.com/ephemeris/soleq2001.html";
const ICE_URL = "https://nsidc.org/data/g02135/versions/4";
const STORM_URL =
  "https://www.ncei.noaa.gov/products/international-best-track-archive";

/** How far the black reached round each pole, as one sentence. */
export function darkSentence(dark) {
  const n = dark.north >= 87 ? null : Math.round(dark.north);
  const s = dark.south >= 87 ? null : Math.round(dark.south);
  if (n === null && s === null) return "Both poles were lit all round.";
  if (n === null)
    return `The Arctic was lit all round, and black reached up to about ${s}° S.`;
  if (s === null)
    return `Antarctica was lit all round, and black reached down to about ${n}° N.`;
  return `Black round the poles reached about ${n}° N and ${s}° S.`;
}

/**
 * Where the sun stood, how far the day was from a solstice or an equinox,
 * and how far the dark reached round each pole in the picture.
 */
export function sunNote(date, events, dark) {
  const d = declination(msOf(date) + 12 * 3600e3);
  const e = nearestEvent(date, events);
  const over =
    Math.abs(d) < 0.05 ? "over the equator" : `overhead at ${latText(d)}`;
  const when =
    e.days === 0
      ? `The ${e.event} was that day, with the sun ${over} at noon UTC.`
      : `The sun was ${over} at noon UTC, ${Math.abs(e.days)} ${
          Math.abs(e.days) === 1 ? "day" : "days"
        } ${e.days > 0 ? "before" : "after"} the ${e.event}.`;
  return {
    text: `${when} ${darkSentence(dark)}`,
    source: `The sun's declination at noon UTC from NOAA's solar equations; the ${e.event} (${e.date} ${e.time} UTC) from Fred Espenak, Solstices and Equinoxes 2001 to 2100; the black measured on the picture`,
    url: SUN_URL,
  };
}

/**
 * The day's sea ice: at or near the year's smallest or biggest on NSIDC's
 * five-day average, or how fast it was growing or shrinking. The hemisphere
 * that says more about the date goes first.
 */
export function iceNote(date, ice) {
  const year = Number(date.slice(0, 4));
  const picks = [];
  for (const [hemi, series, name] of [
    ["S", ice.S, "Antarctic"],
    ["N", ice.N, "Arctic"],
  ]) {
    const v = fiveDay(series, date);
    if (v === null) continue;
    const ex = yearExtremes(series, year);
    for (const [which, word] of [
      ["min", "smallest"],
      ["max", "biggest"],
    ]) {
      const hit = ex[which];
      if (!hit) continue;
      const off = daysBetween(hit.date, date);
      if (Math.abs(off) <= 3)
        picks.push({ hemi, name, kind: "extreme", word, off, hit, v, rank: 0 });
    }
    const s = slope(series, date);
    if (s !== null)
      picks.push({
        hemi,
        name,
        kind: "trend",
        s,
        v,
        rank: Math.abs(s) / (v * 1e6),
      });
  }
  const extreme = picks.find((p) => p.kind === "extreme");
  const pick =
    extreme ??
    picks.filter((p) => p.kind === "trend").sort((a, b) => b.rank - a.rank)[0];
  if (!pick) return null;
  const area = areaText(pick.v * 1e6);
  let text;
  if (pick.kind === "extreme") {
    text =
      pick.off === 0
        ? `${pick.name} sea ice was at its ${pick.word} of ${year} that day, ${area} on NSIDC's five-day average.`
        : `${pick.name} sea ice was ${Math.abs(pick.off) === 1 ? "a day" : `${Math.abs(pick.off)} days`} ${
            pick.off < 0 ? "before" : "after"
          } its ${pick.word} of ${year}, covering ${area}.`;
  } else {
    const rate = Math.abs(pick.s) * SQMI_PER_KM2;
    text =
      rate < 3000
        ? `${pick.name} sea ice covered ${area} and was barely changing.`
        : `${pick.name} sea ice covered ${area} and was ${
            pick.s > 0 ? "growing" : "shrinking"
          } by about ${(Math.round(rate / 1000) * 1000).toLocaleString("en-US")} sq mi a day that week.`;
  }
  return {
    text,
    source:
      pick.kind === "trend"
        ? `NSIDC Sea Ice Index, version 4, daily ${pick.name} extent, five-day average (${date}); the rate is the five-day average's change from three days before to three days after, per day`
        : `NSIDC Sea Ice Index, version 4, daily ${pick.name} extent, five-day average (${date}), and the year's smallest and biggest five-day average`,
    url: ICE_URL,
  };
}

const NUMBER = ["no", "one", "two", "three", "four", "five", "six", "seven"];
const words = (t) => t.split(/\s+/).length;

/**
 * The storm in the middle of the telling place's close-up, and the other
 * named storms active that day (`all`, from stormsOn).
 */
export function stormNote(s, label, all) {
  const kind = stormKind(s.basin, s.wind);
  const cat =
    (s.basin === "NA" || s.basin === "EP") && s.sshs >= 1
      ? `a category ${s.sshs} with ${mph(s.wind)} mph winds`
      : `with ${mph(s.wind)} mph winds`;
  const where = label.replace(/^The /, "");
  // "The Gulf of Mexico close-up", "The Northwest Australia close-up".
  const main = `The ${where} close-up is centered on ${kind} ${s.name}, ${cat}.`;
  const others = all.filter((o) => o.sid !== s.sid);
  let text = main;
  if (others.length === 1) {
    const o = others[0];
    const kindOf = o.tropical
      ? stormKind(o.basin, o.peak)
      : "Subtropical Storm";
    text = `${main} ${kindOf} ${o.name} was also out, with winds up to ${mph(o.peak)} mph.`;
    if (words(text) > 30)
      text = `${main} One other named storm was active that day.`;
  } else if (others.length > 1) {
    const k = NUMBER[others.length] ?? String(others.length);
    text = `${main} ${k.charAt(0).toUpperCase()}${k.slice(1)} other named storms were active that day.`;
  }
  return {
    text,
    source: `NOAA NCEI, IBTrACS v04r01 best tracks, ${s.name} (${s.sid}) at ${s.time} UTC, US agency one-minute winds; other named storms counted if IBTrACS has them tropical or subtropical at 34 knots or more (US or WMO agency winds) at any time that UTC day, provisional tracks included`,
    url: STORM_URL,
  };
}

/** A sea's ice against a month before, from NSIDC's regional five-day extent. */
export function regionNote(r, date) {
  const now = areaText(r.now);
  const then = areaText(r.before);
  // NSIDC's Gulf of St. Lawrence region reaches past the Gulf, so its ice can
  // be more than the Gulf's own area: the note says region.
  const name =
    r.region === "St-Lawrence"
      ? "the Gulf of St. Lawrence region"
      : r.label.replace(/^The /, "the ");
  const lead = name.charAt(0).toUpperCase() + name.slice(1);
  return {
    text:
      r.now < 1000
        ? `${lead} was free of ice, down from ${then} a month before.`
        : `${lead} had about ${now} of ice, ${r.change > 0 ? "up" : "down"} from ${then} a month before.`,
    source: `NSIDC Sea Ice Index, version 4, regional daily extent, five-day average: ${r.region} (${date} and ${addDays(date, -30)})`,
    url: ICE_URL,
  };
}

/* ---------------------------------------------------------- copy checks */

/** Metric units a visitor must never read. */
export const METRIC =
  /\b(km|kilomet|met(?:er|re)s?\b|cm\b|mm\b|kg\b|mb\b|hPa\b|knots?\b|kt\b)|°C|\d\s*m\b/i;

/** What a note must pass: one or two plain sentences, US units, no AI tells. */
export function noteProblems(text) {
  const out = [];
  if (METRIC.test(text)) out.push("metric unit");
  if (/[\u2014\u2013;]/.test(text)) out.push("dash or semicolon");
  if (/!|\.\.\.|\u2026/.test(text)) out.push("exclamation or ellipsis");
  if (!/^[A-Z]/.test(text) || !/\.$/.test(text)) out.push("not a sentence");
  if (words(text) > 30) out.push("over 30 words");
  return out;
}
