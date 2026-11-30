"""Out of place's stowaway screen in the local copy of iNaturalist's open data.

python3 scripts/out-of-place-local.py requests.json present.json, run by
build-out-of-place.mjs --local under the shared lock (see
~/.cache/puzzles/inat-open/README.md). Each request is a place's shortlist of
likely stowaways and the circle round it: {key, ids, at: {lon, lat}, radius}
(km). For each, it lists the shortlisted species with any record, of any
grade, in the circle, counting a record named to a subspecies for its
species. The answers are merged into present.json by key.

The local copy holds only records with an open photo, so an empty answer is a
pre-screen: the builder asks the API once more for each stowaway it deals.
"""

import json
import math
import os
import sys

import duckdb

req_file, out_file = sys.argv[1], sys.argv[2]
requests = json.load(open(req_file))
done = json.load(open(out_file)) if os.path.exists(out_file) else {}

db = duckdb.connect(
    os.path.expanduser("~/.cache/puzzles/inat-open/inat.duckdb"), read_only=True
)
db.execute("PRAGMA memory_limit='2GB'")
db.execute("PRAGMA threads=2")
db.execute("PRAGMA enable_progress_bar=false")

# Every subspecies (or lower) of a shortlisted species, by its species.
wanted = sorted({i for r in requests for i in r["ids"]})
want = set(wanted)
of = {i: i for i in wanted}
for child, ancestry in db.execute(
    "SELECT taxon_id, ancestry FROM taxa WHERE rank_level < 10"
).fetchall():
    for a in reversed((ancestry or "").split("/")[-4:]):
        if a and int(a) in want:
            of[child] = int(a)
            break

R = 6371.0
for n, r in enumerate(requests):
    ids = set(r["ids"])
    taxa = [t for t, sp in of.items() if sp in ids]
    lat, lon, rad = r["at"]["lat"], r["at"]["lon"], r["radius"]
    dlat = rad / 111.0
    dlon = rad / (111.0 * max(0.05, math.cos(math.radians(lat))))
    s, nn = lat - dlat, lat + dlat
    w, e = lon - dlon, lon + dlon
    if e - w >= 360:
        lng_sql, lng_args = "TRUE", []
    elif w < -180:
        lng_sql, lng_args = "(lng >= ? OR lng <= ?)", [w + 360, e]
    elif e > 180:
        lng_sql, lng_args = "(lng >= ? OR lng <= ?)", [w, e - 360]
    else:
        lng_sql, lng_args = "lng BETWEEN ? AND ?", [w, e]
    rows = db.execute(
        f"""
        SELECT DISTINCT taxon_id FROM obs
        WHERE taxon_id IN (SELECT unnest(?::INTEGER[]))
          AND lat BETWEEN ? AND ? AND {lng_sql}
          AND 2 * {R} * asin(sqrt(
                pow(sin(radians(lat - ?) / 2), 2) +
                cos(radians(?)) * cos(radians(lat)) *
                pow(sin(radians(lng - ?) / 2), 2))) <= ?
        """,
        [taxa, s, nn, *lng_args, lat, lat, lon, rad],
    ).fetchall()
    done[r["key"]] = sorted({of[t] for (t,) in rows})
    if (n + 1) % 20 == 0:
        print(f"  {n + 1} of {len(requests)} places screened", flush=True)
        json.dump(done, open(out_file, "w"))
json.dump(done, open(out_file, "w"))
print(f"  {len(requests)} places screened in the local copy", flush=True)
