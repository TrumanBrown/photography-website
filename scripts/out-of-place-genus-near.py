"""Research-grade records of a stowaway's genus round a place, in the local copy.

python3 scripts/out-of-place-genus-near.py requests.json genus-near.json, run by
build-out-of-place.mjs under the shared lock. Each request is a place's circle
and the species that might be its stowaways: {key, at: {lon, lat}, radius
(km), species: [ids]}. For each species it finds its genus and counts the
research-grade records of any other member of that genus in the circle. A
stowaway whose genus lives there reads as a local (the Australian ibis
beside the Po Delta's sacred ibises, 2026-11-29), so the builder refuses
it. Answers merge into genus-near.json by key: {species: [genus, count]}.
The local copy holds only records with an open photo, so a count of 0 is
confirmed with the API.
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

species = {s for r in requests for s in r["species"]}
anc = dict(
    db.execute(
        "SELECT taxon_id, ancestry FROM taxa WHERE taxon_id IN (SELECT unnest(?::INTEGER[]))",
        [list(species)],
    ).fetchall()
)
up = {int(a) for v in anc.values() for a in (v or "").split("/") if a}
is_genus = {
    t
    for (t,) in db.execute(
        "SELECT taxon_id FROM taxa WHERE rank = 'genus' AND taxon_id IN (SELECT unnest(?::INTEGER[]))",
        [list(up)],
    ).fetchall()
}
genus_ids = {}
for t, v in anc.items():
    for a in reversed((v or "").split("/")):
        if a and int(a) in is_genus:
            genus_ids[t] = int(a)
            break
genera = set(genus_ids.values())
# Every species (or lower) in those genera, by genus, and the species it is.
member = {}
for t, ancestry, rank_level in db.execute(
    "SELECT taxon_id, ancestry, rank_level FROM taxa WHERE rank_level <= 10"
).fetchall():
    parts = (ancestry or "").split("/")
    for a in parts[-4:]:
        if a and int(a) in genera:
            g = int(a)
            sp = t if rank_level >= 10 else int(parts[-1])
            member[t] = (g, sp)
            break
by_genus = {}
for t, (g, sp) in member.items():
    by_genus.setdefault(g, []).append(t)

R = 6371.0
for n, r in enumerate(requests):
    want = {s: genus_ids.get(s) for s in r["species"]}
    gs = {g for g in want.values() if g}
    taxa = [t for g in gs for t in by_genus.get(g, [])]
    lat, lon, rad = r["at"]["lat"], r["at"]["lon"], r["radius"]
    dlat = rad / 111.0
    dlon = rad / (111.0 * max(0.05, math.cos(math.radians(lat))))
    w, e = lon - dlon, lon + dlon
    if e - w >= 360:
        lng_sql, lng_args = "TRUE", []
    elif w < -180:
        lng_sql, lng_args = "(lng >= ? OR lng <= ?)", [w + 360, e]
    elif e > 180:
        lng_sql, lng_args = "(lng >= ? OR lng <= ?)", [w, e - 360]
    else:
        lng_sql, lng_args = "lng BETWEEN ? AND ?", [w, e]
    rows = (
        db.execute(
            f"""
            SELECT taxon_id, count(*) FROM obs
            WHERE taxon_id IN (SELECT unnest(?::INTEGER[])) AND grade = 'research'
              AND lat BETWEEN ? AND ? AND {lng_sql}
              AND 2 * {R} * asin(sqrt(
                    pow(sin(radians(lat - ?) / 2), 2) +
                    cos(radians(?)) * cos(radians(lat)) *
                    pow(sin(radians(lng - ?) / 2), 2))) <= ?
            GROUP BY 1
            """,
            [taxa, lat - dlat, lat + dlat, *lng_args, lat, lat, lon, rad],
        ).fetchall()
        if taxa
        else []
    )
    out = {}
    for s, g in want.items():
        if not g:
            out[str(s)] = [None, 0]
            continue
        # Other members of the genus: not the species itself or below it.
        out[str(s)] = [
            g,
            sum(c for t, c in rows if member[t][0] == g and member[t][1] != s),
        ]
    done[r["key"]] = {**done.get(r["key"], {}), **out}
    if (n + 1) % 50 == 0:
        print(f"  {n + 1} of {len(requests)} places", flush=True)
json.dump(done, open(out_file, "w"))
print(f"  {len(requests)} places checked for the stowaways' genera", flush=True)
