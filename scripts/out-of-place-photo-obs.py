"""Which observation each Out of place card photo comes from, in the local copy.

python3 scripts/out-of-place-photo-obs.py requests.json photo-obs.json, run by
build-out-of-place.mjs under the shared lock (see
~/.cache/puzzles/inat-open/README.md). Each request is [photo_id, taxon_id].
A photo passes when it belongs to a research-grade observation of that taxon
or of something below it (a subspecies): a taxon's photo list can hold a
photo whose observation was later identified as something else, like the
eastern amberwing card that showed a pond amberwing from Panama
(2026-11-29). Answers merge into photo-obs.json by photo id:
{"ok": bool, "grade": ..., "obs": observation uuid or null}.
"""

import json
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

photo_taxon = {int(p): int(t) for p, t in requests}
taxa = set(photo_taxon.values())
# The taxon itself or anything below it, by species.
under = {t: t for t in taxa}
for child, ancestry in db.execute(
    "SELECT taxon_id, ancestry FROM taxa WHERE rank_level < 10"
).fetchall():
    for a in reversed((ancestry or "").split("/")[-4:]):
        if a and int(a) in taxa:
            under[child] = int(a)
            break

uuid_of = dict(
    db.execute(
        "SELECT photo_id, uuid FROM photos WHERE photo_id IN (SELECT unnest(?::BIGINT[]))",
        [list(photo_taxon)],
    ).fetchall()
)
found = {}
if uuid_of:
    for uuid, taxon, grade in db.execute(
        """
        SELECT uuid, taxon_id, grade FROM obs
        WHERE taxon_id IN (SELECT unnest(?::INTEGER[]))
          AND uuid IN (SELECT unnest(?::VARCHAR[]))
        """,
        [list(under), list(set(uuid_of.values()))],
    ).fetchall():
        found[uuid] = (under[taxon], grade)
for p, t in photo_taxon.items():
    u = uuid_of.get(p)
    hit = found.get(u)
    done[str(p)] = {
        "ok": bool(hit and hit[0] == t and hit[1] == "research"),
        "grade": hit[1] if hit and hit[0] == t else None,
        "obs": u,
    }
json.dump(done, open(out_file, "w"))
print(f"  {len(requests)} photos traced to their observations", flush=True)
