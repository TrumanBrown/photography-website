# The observation each photo belongs to, for build-day-list.mjs's captive
# check, from the local copy of iNaturalist's open data
# (~/.cache/puzzles/inat-open, see its README). Its photos table isn't in
# photo id order, so one lookup reads the whole column (about 8 s): pass every
# photo at once.
#
#   day-list-photo-obs.py <db> <photo id,photo id,...>
#   -> {photo id: observation uuid} for the photos it holds
import json, sys, duckdb
db = sys.argv[1]
ids = [int(x) for x in sys.argv[2].split(',') if x]
con = duckdb.connect(db, read_only=True)
con.execute("PRAGMA memory_limit='2GB'")
con.execute("PRAGMA threads=2")
con.execute("PRAGMA enable_progress_bar=false")
rows = con.execute(
    "SELECT photo_id, uuid FROM photos WHERE photo_id IN (SELECT unnest(?))", [ids]
).fetchall()
print(json.dumps({str(p): u for p, u in rows}))
