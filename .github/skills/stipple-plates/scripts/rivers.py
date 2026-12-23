#!/usr/bin/env python3
"""A river system drawn from public-domain data, for a plate that's a map
(`"kind": "rivers"` in subjects.json) and the scene that plays on it.

    python rivers.py <name>         # writes the subject's `scene` JSON

It reads, all public domain:

- Natural Earth 1:10m rivers and lake centerlines, with its North America
  supplement (naturalearthdata.com, "All versions of Natural Earth raster +
  vector map data found on this website are in the public domain").
- Natural Earth 1:10m land, for the coast where the river meets the sea.
- The USGS Watershed Boundary Dataset's 2-digit regions (hydro.nationalmap.gov),
  for the basin's outline: the divide every drop inside it flows back from.

and builds the system in plate units (880 x 660): the basin's outline, the
sea round the mouth, every river line with its width and its distance to the
sea along the network, the path a drop takes from the headwater nearest
`source` to `mouth`, the waters it runs through, and the big rivers that join
it. stipple.py's rivers field draws the plate from that (`network`), and
this script writes the part the scene needs to the subject's `scene` JSON
(`scene_data`), so the plate and the scene always agree.

Widths come from how much river lies upstream of each point (flow
accumulation on the network), so every line thickens downstream and the main
stem swells at each confluence.
"""

from __future__ import annotations

import json
import struct
import sys
import urllib.request
import zipfile
from pathlib import Path

import cv2
import numpy as np

SKILL = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).parent))
from stipple import CACHE, REPO, load_subjects  # noqa: E402

NE = "https://naciscdn.org/naturalearth/10m/physical/{}.zip"
WBD = (
    "https://hydro.nationalmap.gov/arcgis/rest/services/wbd/MapServer/1/query?"
    "where=huc2+IN+%28{}%29&outFields=huc2%2Cname&returnGeometry=true"
    "&maxAllowableOffset=0.01&geometryPrecision=3&outSR=4326&f=geojson"
)
W, H = 880, 660
# Raster for tracing the network, this many times finer than the plate.
FINE = 4


def fetch(url: str, path: Path) -> Path:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "trumanbrown.com stipple-plates"})
        with urllib.request.urlopen(req, timeout=120) as r:
            path.write_bytes(r.read())
    return path


# ------------------------------------------------------------- shapefiles
def read_shapes(zpath: Path):
    """Records of a zipped shapefile as (fields, parts), parts in lon/lat."""
    z = zipfile.ZipFile(zpath)
    shp = next(n for n in z.namelist() if n.endswith(".shp"))
    dbf = shp[:-4] + ".dbf"
    sb = z.read(shp)
    db = z.read(dbf)
    n, hlen, rlen = struct.unpack("<IHH", db[4:12])
    fields = []
    off = 32
    while db[off] != 0x0D:
        name = db[off : off + 11].split(b"\0")[0].decode()
        fields.append((name, db[off + 11 : off + 12].decode(), db[off + 16]))
        off += 32
    recs = []
    for i in range(n):
        row = db[hlen + i * rlen + 1 : hlen + (i + 1) * rlen]
        rec, at = {}, 0
        for name, kind, size in fields:
            raw = row[at : at + size].decode("latin-1").replace("\x00", "").strip()
            at += size
            if kind in "NF":
                try:
                    rec[name.lower()] = float(raw)
                except ValueError:
                    rec[name.lower()] = None
            else:
                rec[name.lower()] = raw
        recs.append(rec)
    out = []
    pos = 100
    k = 0
    while pos < len(sb):
        _, clen = struct.unpack(">II", sb[pos : pos + 8])
        body = sb[pos + 8 : pos + 8 + clen * 2]
        pos += 8 + clen * 2
        stype = struct.unpack("<i", body[:4])[0]
        parts = []
        if stype in (3, 5, 13, 15, 23, 25):
            np_, npts = struct.unpack("<ii", body[36:44])
            starts = list(struct.unpack(f"<{np_}i", body[44 : 44 + 4 * np_])) + [npts]
            pts = np.frombuffer(body[44 + 4 * np_ : 44 + 4 * np_ + 16 * npts], "<f8").reshape(-1, 2)
            parts = [pts[starts[j] : starts[j + 1]] for j in range(np_)]
        out.append((recs[k], parts))
        k += 1
    return out


# ------------------------------------------------------------- projection
def albers(lat1=29.5, lat2=45.5, lat0=23.0, lon0=-96.0):
    """Albers equal-area conic on a sphere, as the USGS draws the lower 48."""
    p1, p2, p0 = np.radians([lat1, lat2, lat0])
    n = (np.sin(p1) + np.sin(p2)) / 2
    C = np.cos(p1) ** 2 + 2 * n * np.sin(p1)
    rho0 = np.sqrt(C - 2 * n * np.sin(p0)) / n

    def f(lon, lat):
        lon = np.radians(np.asarray(lon) - lon0)
        lat = np.radians(np.asarray(lat))
        rho = np.sqrt(C - 2 * n * np.sin(lat)) / n
        th = n * lon
        return rho * np.sin(th), rho0 - rho * np.cos(th)

    return f


def simplify(pts: np.ndarray, tol: float) -> np.ndarray:
    if len(pts) < 3:
        return pts
    out = cv2.approxPolyDP(pts.astype(np.float32).reshape(-1, 1, 2), tol, False).reshape(-1, 2)
    return out.astype(np.float64)


# ---------------------------------------------------------------- network
def build(name: str, cfg: dict) -> dict:
    src = CACHE / "sources" / "naturalearth"
    layers = []
    for layer in cfg.get("layers", ["ne_10m_rivers_lake_centerlines", "ne_10m_rivers_north_america"]):
        layers += [(layer, r) for r in read_shapes(fetch(NE.format(layer), src / f"{layer}.zip"))]
    land = read_shapes(fetch(NE.format("ne_10m_land"), src / "ne_10m_land.zip"))
    hucs = ",".join(f"%27{h}%27" for h in cfg["huc2"])
    wbd = json.loads(fetch(WBD.format(hucs), CACHE / "sources" / "wbd" / f"huc2-{'-'.join(cfg['huc2'])}.geojson").read_text())

    proj = albers(*cfg.get("albers", (29.5, 45.5, 23.0, -96.0)))

    basin_ll = []
    for feat in wbd["features"]:
        g = feat["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        for poly in polys:
            basin_ll.append(np.array(poly[0]))

    # Frame: the basin, and the sea down to `south`, in plate units.
    xs, ys = [], []
    for ring in basin_ll:
        x, y = proj(ring[:, 0], ring[:, 1])
        xs.append(x)
        ys.append(y)
    mx, my = proj(*cfg["mouth"])
    allx = np.concatenate(xs)
    ally = np.concatenate(ys)
    x0, x1 = allx.min(), allx.max()
    y0, y1 = min(ally.min(), my - cfg.get("sea_reach", 0.02)), ally.max()
    fw, fh = cfg.get("fill", (0.9, 0.88))
    s = min(fw * W / (x1 - x0), fh * H / (y1 - y0))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    ox, oy = cfg.get("offset", (0, 0))

    def plate(lon, lat):
        x, y = proj(lon, lat)
        return np.column_stack([W / 2 + ox + (x - cx) * s, H * cfg.get("cy", 0.5) + oy - (y - cy) * s])

    # The basin as one mask, the union of its regions.
    big = (W * FINE, H * FINE)
    basin = np.zeros(big[::-1], np.uint8)
    for ring in basin_ll:
        cv2.fillPoly(basin, [np.round(plate(ring[:, 0], ring[:, 1]) * FINE).astype(np.int32)], 255)
    basin = cv2.morphologyEx(basin, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    contours, _ = cv2.findContours(basin, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    contours = [c for c in contours if cv2.contourArea(c) > 0.002 * basin.size]
    basin_rings = [simplify(c.reshape(-1, 2) / FINE, cfg.get("tol", 0.6)) for c in contours]

    # Rivers: every line inside (or touching) the basin, at or above `rank`.
    grow = cv2.dilate(basin, np.ones((25, 25), np.uint8))
    keep = []
    rank = cfg.get("rank", 9)
    for layer, (rec, parts) in layers:
        if rec.get("featurecla", "").lower().startswith("lake") and not cfg.get("lakes", False):
            continue
        if float(rec.get("scalerank") or 99) > rank:
            continue
        for part in parts:
            p = plate(part[:, 0], part[:, 1])
            q = np.round(p * FINE).astype(int)
            ok = (q[:, 0] >= 0) & (q[:, 0] < big[0]) & (q[:, 1] >= 0) & (q[:, 1] < big[1])
            if not ok.any():
                continue
            inside = grow[q[ok, 1], q[ok, 0]] > 0
            # The delta runs out past the basin's outline into the sea.
            by_mouth = np.min(np.hypot(*(p - plate(*cfg["mouth"])[0]).T)) < 30
            if inside.mean() < 0.6 and not by_mouth:
                continue
            keep.append((rec.get("name") or rec.get("name_en") or "", p))
    print(f"{name}: {len(keep)} river lines", file=sys.stderr)

    # Trace the network on a fine raster: distance to the mouth along the
    # rivers, then how much river lies upstream of each pixel.
    net = np.zeros(big[::-1], np.uint8)
    for _, p in keep:
        cv2.polylines(net, [np.round(p * FINE).astype(np.int32)], False, 255, 3)
    mouth = np.round(plate(*cfg["mouth"])[0] * FINE).astype(int)
    ys_, xs_ = np.nonzero(net)
    near = np.argmin((xs_ - mouth[0]) ** 2 + (ys_ - mouth[1]) ** 2)
    start = (ys_[near], xs_[near])
    dist = np.full(net.shape, np.inf)
    dist[start] = 0
    # Dijkstra over 8-neighbours, in plate units.
    import heapq

    heap = [(0.0, start[0], start[1])]
    steps = [(dy, dx, np.hypot(dy, dx) / FINE) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]
    Hh, Ww = net.shape
    while heap:
        d, y, x = heapq.heappop(heap)
        if d > dist[y, x]:
            continue
        for dy, dx, c in steps:
            yy, xx = y + dy, x + dx
            if 0 <= yy < Hh and 0 <= xx < Ww and net[yy, xx] and d + c < dist[yy, xx]:
                dist[yy, xx] = d + c
                heapq.heappush(heap, (d + c, yy, xx))
    reached = np.isfinite(dist)
    # Upstream length: each pixel hands its count to its lowest neighbour.
    ry, rx = np.nonzero(reached)
    order = np.argsort(-dist[ry, rx])
    acc = np.zeros(net.shape, np.float32)
    acc[ry, rx] = 1 / FINE
    pad = np.pad(dist, 1, constant_values=np.inf)
    for i in order:
        y, x = ry[i], rx[i]
        win = pad[y : y + 3, x : x + 3]
        k = int(np.argmin(win))
        dy, dx = k // 3 - 1, k % 3 - 1
        if (dy or dx) and win.flat[k] < dist[y, x]:
            acc[y + dy, x + dx] += acc[y, x]

    km_per_unit = cfg.get("km_per_unit") or 1.0
    wmin, wmax = cfg.get("width", (2.2, 10.0))
    amax = float(acc.max())

    def sample(p):
        q = np.clip(np.round(p * FINE).astype(int), 0, [Ww - 1, Hh - 1])
        # The traced pixel nearest each vertex.
        out_d, out_a = [], []
        for x, y in q:
            y0_, x0_ = max(0, y - 3), max(0, x - 3)
            win = dist[y0_ : y + 4, x0_ : x + 4]
            if not np.isfinite(win).any():
                out_d.append(np.nan)
                out_a.append(0.0)
                continue
            k = np.nanargmin(np.where(np.isfinite(win), win, np.nan))
            out_d.append(float(win.flat[k]))
            out_a.append(float(acc[y0_ : y + 4, x0_ : x + 4].flat[k]))
        return np.array(out_d), np.array(out_a)

    wpow = cfg.get("width_pow", 0.5)
    width = lambda a: wmin + (wmax - wmin) * np.clip(a / amax, 0, 1) ** wpow  # noqa: E731
    rivers = []
    for nm, p in keep:
        p = simplify(p, cfg.get("tol", 0.6))
        d, a = sample(p)
        ok = np.isfinite(d)
        if ok.sum() < 2:
            continue
        p, d, a = p[ok], d[ok], a[ok]
        # Run each line downstream.
        if d[0] < d[-1]:
            p, d, a = p[::-1], d[::-1], a[::-1]
        rivers.append({"name": nm, "p": p, "d": d, "w": width(a)})

    # The drop's path: from the headwater nearest `source` straight down.
    src_pt = np.round(plate(*cfg["source"])[0] * FINE).astype(int)
    cand = np.argwhere(reached)
    near = cand[np.argmin(((cand[:, 1] - src_pt[0]) ** 2 + (cand[:, 0] - src_pt[1]) ** 2))]
    y, x = near
    path = [(x / FINE, y / FINE, float(dist[y, x]), float(acc[y, x]))]
    while dist[y, x] > 0:
        win = pad[y : y + 3, x : x + 3]
        k = int(np.argmin(win))
        y, x = y + k // 3 - 1, x + k % 3 - 1
        path.append((x / FINE, y / FINE, float(dist[y, x]), float(acc[y, x])))
    path = np.array(path)
    pp = simplify(path[:, :2], cfg.get("path_tol", 0.5))
    # Distances for the simplified vertices, from the nearest traced point.
    tree_idx = [int(np.argmin((path[:, 0] - x) ** 2 + (path[:, 1] - y) ** 2)) for x, y in pp]
    pd = path[tree_idx, 2]
    # Along the path the main stem keeps the width it has there.
    pw = width(path[tree_idx, 3])
    total = float(pd[0])

    # Names along the path: the named river nearest each stretch, ignoring
    # the stub of a tributary that ends beside it (a short run).
    runs = []
    for x, y, d in zip(pp[:, 0], pp[:, 1], pd):
        best, bd = "", 2.0
        near = {}
        for r in rivers:
            dd = float(np.min(np.hypot(r["p"][:, 0] - x, r["p"][:, 1] - y)))
            if r["name"]:
                near[r["name"]] = min(near.get(r["name"], 9e9), dd)
            if dd < bd and r["name"]:
                best, bd = r["name"], dd
        # Keep to the river it's on while it's still on it: a tributary
        # running close beside it doesn't take over.
        if runs and near.get(runs[-1][1], 9e9) < 2.0:
            best = runs[-1][1]
        at = total - float(d)
        if best and (not runs or runs[-1][1] != best):
            runs.append([at, best])
    min_run = cfg.get("min_run", 30)
    names = []
    for i, (at, nm) in enumerate(runs):
        nxt = runs[i + 1][0] if i + 1 < len(runs) else total
        if nxt - at < min_run and i:
            continue
        if not names or names[-1][1] != nm:
            names.append([round(at, 1), nm])

    # The big rivers that join the path, for the scene to light up as the
    # drop passes their mouths: each named river whose downstream end is on
    # the path, longest first.
    by_name = {}
    for r in rivers:
        if not r["name"]:
            continue
        by_name.setdefault(r["name"], []).append(r)
    path_names = {nm for _, nm in names}
    lengths = lambda rs: sum(float(np.sum(np.hypot(*np.diff(r["p"], axis=0).T))) for r in rs)  # noqa: E731
    near_path = lambda q: np.min(np.hypot(pp[:, 0] - q[0], pp[:, 1] - q[1]))  # noqa: E731
    # A river the path joins partway down (the upper Mississippi, above the
    # Missouri's mouth) joins it where the path takes its name.
    uppers = []
    for at, nm in names[1:]:
        off = [r for r in by_name.get(nm, []) if np.median([near_path(q) for q in r["p"]]) > 6]
        if off:
            uppers.append({"name": nm, "join": at, "length": lengths(off), "lines": off})
    tribs = []
    for nm, rs in by_name.items():
        if nm in path_names:
            continue
        end = min(rs, key=lambda r: r["d"][-1])
        ex, ey = end["p"][-1]
        gap = near_path((ex, ey))
        # One that ends on an upper river joins with it.
        upper = next(
            (u for u in uppers if min(np.min(np.hypot(*(r["p"] - (ex, ey)).T)) for r in u["lines"]) < min(gap, 8)),
            None,
        )
        if upper is None and gap > 8:
            continue
        j = int(np.argmin(np.hypot(pp[:, 0] - ex, pp[:, 1] - ey)))
        join = upper["join"] if upper else total - float(pd[j])
        tribs.append({"name": nm, "join": join, "length": lengths(rs), "lines": rs})
    tribs = uppers + sorted(tribs, key=lambda t: -t["length"])
    tribs = [t for t in tribs[: cfg.get("tribs", 10)] if t["length"] > cfg.get("trib_min", 60)]

    # The sea near the mouth: everything that isn't land.
    land_m = np.zeros((H, W), np.uint8)
    for rec, parts in land:
        for part in parts:
            p = plate(part[:, 0], part[:, 1])
            if (p[:, 0].max() < -50) or (p[:, 0].min() > W + 50) or (p[:, 1].max() < -50) or (p[:, 1].min() > H + 50):
                continue
            cv2.fillPoly(land_m, [np.round(p).astype(np.int32)], 255)
    sea = 255 - land_m
    num, lab = cv2.connectedComponents(sea)
    mxy = np.round(plate(*cfg["mouth"])[0]).astype(int)
    yy, xx = np.nonzero(lab > 0)
    k = np.argmin((xx - mxy[0]) ** 2 + (yy - mxy[1]) ** 2)
    sea = (lab == lab[yy[k], xx[k]]).astype(np.uint8) * 255
    sc, _ = cv2.findContours(sea, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    sea_rings = [simplify(c.reshape(-1, 2).astype(np.float64), 0.6) for c in sc if cv2.contourArea(c) > 200]

    return {
        "mouth": plate(*cfg["mouth"])[0],
        "basin": basin_rings,
        "sea": sea_rings,
        "rivers": rivers,
        "path": {"p": pp, "d": pd, "w": pw, "total": total, "names": names},
        "tribs": tribs,
    }


_built: dict = {}


def network(cfg: dict) -> dict:
    """The river system for a subject, built once per process."""
    key = json.dumps(cfg, sort_keys=True)
    if key not in _built:
        _built[key] = build(cfg.get("note", "rivers"), cfg)
    return _built[key]


def scene_data(cfg: dict, net: dict) -> dict:
    """What the scene needs, small enough to ship in the scene worker: the
    drop's path with the km along it and its width, the names of the waters it
    runs through, the big rivers that join it, and the mouth."""
    r1 = lambda v: round(float(v), 1)  # noqa: E731
    pts = lambda a: [r1(v) for v in np.asarray(a).ravel()]  # noqa: E731
    P = net["path"]
    total = P["total"]
    tribs = []
    for t in net["tribs"]:
        lines = []
        for r in t["lines"]:
            q = simplify(r["p"], cfg.get("scene_tol", 1.2))
            lines.append(pts(q))
        tribs.append({"name": t["name"], "at": r1(t["join"]), "lines": lines})
    return {
        "$source": cfg.get("note_data", ""),
        "mouth": pts(net["mouth"]),
        "sea": cfg.get("sea_name", ""),
        "path": {
            "p": pts(P["p"]),
            "s": [r1(total - v) for v in P["d"]],
            "w": [round(float(v), 2) for v in P["w"]],
        },
        "names": [[r1(a), n] for a, n in P["names"]],
        "tribs": tribs,
    }


def main(argv=None):
    names = (argv or sys.argv[1:]) or []
    subjects = load_subjects(SKILL / "subjects.json")
    for n in names:
        cfg = subjects[n]
        net = network(cfg)
        data = scene_data(cfg, net)
        dest = REPO / cfg["scene"]
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps(data, separators=(",", ":")) + "\n")
        print(f"wrote {dest} ({dest.stat().st_size // 1024} KB)", file=sys.stderr)
        print("path:", data["names"], file=sys.stderr)
        print("joining:", [(t["name"], t["at"]) for t in data["tribs"]], file=sys.stderr)


if __name__ == "__main__":
    main()
