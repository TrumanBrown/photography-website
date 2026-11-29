# Ring counts for build-day-list.mjs from the local copy of iNaturalist's open
# data (~/.cache/puzzles/inat-open, see its README), in place of the 18
# species_counts calls a place costs through the API. One taxon at a time, so
# each query reads only that taxon's rows.
#
#   day-list-rings.py <db> <lat> <lng> <id,id,...> <ring km,ring km,...>
#   -> {"world": {id: n}, "counts": [{id: n} for each ring in RINGS]}
#
# The open data holds only observations with an openly licensed photo, so
# every count is a lower bound. Reach is a share of the species' own records,
# so it reads the same from either source.
import json, sys, duckdb
db, lat, lng = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
ids = [int(x) for x in sys.argv[4].split(',') if x]
RINGS = [float(x) for x in sys.argv[5].split(',')]
con = duckdb.connect(db, read_only=True)
con.execute("PRAGMA memory_limit='2GB'")
con.execute("PRAGMA threads=2")
con.execute("PRAGMA enable_progress_bar=false")
cols = ",".join(f"count(*) FILTER (WHERE d < {r})" for r in RINGS)
sql = f"""SELECT count(*), {cols} FROM (
  SELECT 2*6371*asin(sqrt(pow(sin(radians(lat-?)/2),2)+cos(radians(?))*cos(radians(lat))*pow(sin(radians(lng-?)/2),2))) d
  FROM obs WHERE taxon_id = ? AND grade = 'research' AND lat IS NOT NULL)"""
world = {}
counts = [{} for _ in RINGS]
for i in ids:
    row = con.execute(sql, [lat, lat, lng, i]).fetchone()
    world[str(i)] = row[0]
    for k in range(len(RINGS)):
        counts[k][str(i)] = row[k + 1]
print(json.dumps({"world": world, "counts": counts}))
