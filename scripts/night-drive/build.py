#!/usr/bin/env python3
"""Build the night drive's pictures (src/lib/hobbies/night/).

    PY=~/.cache/stipple-plates/venv/bin/python
    U2NET_HOME=~/.cache/stipple-plates/u2net $PY scripts/night-drive/build.py [animals|plants|ground]

- animals.webp: the 20 species, cut out of photos (his own first, then CC0 and
  public domain, nothing that needs a credit), levelled so each faces right,
  evened out and packed. src/lib/hobbies/night/animals.json says where each one
  sits, where its eye is, and its photo's licence and page.
- plants.webp: fern fronds, salal-like leaves and wood sorrel from Poly Haven
  scans (CC0), and hanging moss drawn here strand by strand.
- ground.webp: asphalt, leaf litter, forest floor, two barks and moss, one
  above the other, from Poly Haven and ambientCG scans (CC0).

Downloads and cutouts are kept in ~/.cache/night-drive/build/.
"""
from __future__ import annotations

import io
import json
import math
import sys
import urllib.request
import zipfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ndi

VERSION = "v1"
REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "public" / "herping" / VERSION
META = REPO / "src" / "lib" / "hobbies" / "night" / "animals.json"
CACHE = Path.home() / ".cache" / "night-drive" / "build"
UA = {"User-Agent": "trumanbrown.com asset builder"}
OWN = "Truman Brown"

# Only my own photos, CC0 and public domain: nothing here may need a credit
# (stipple-plates, Rules). herping-drive.test.ts checks what comes out.
# photo: iNaturalist photo id. url and page: a photo from anywhere else, and
# where its licence is written down. rot: degrees counter-clockwise, after the
# flip that turns its head to the right. squash: a photo from above, laid lower.
# lies: seen from above, so its shadow is its own shape and not a strip under its
# feet. cut and post: shapes left out, before and after it's turned, as shares of
# its box. tint: takes out the colour of a flash, or of the hand it sat on.
# eye: where its eye is, as shares of the finished cutout.
ANIMALS = {
    "ensatina": dict(photo=595710937, ext="jpg", by=OWN, rot=6, eye=(0.938, 0.38)),
    "western-red-backed-salamander": dict(photo=591987953, by=OWN, rot=33, tint=(1, 1, 0.8), open=0.007, post=[[(0.88, 0.52), (0.94, 0.46), (0.97, 0.36), (1, 0.28), (1, 0.62), (0.88, 0.62)], [(0.55, 0.37), (0.55, 0.32), (0.64, 0.32), (0.63, 0.365), (0.58, 0.385)], [(0.40, 0.735), (0.44, 0.73), (0.44, 0.9), (0.40, 0.9)], [(0.49, 0.755), (0.53, 0.755), (0.53, 0.82), (0.49, 0.82)]], eye=(0.94, 0.33)),
    "dunns-salamander": dict(photo=636375484, by=OWN, rot=33, flip=1, cut=[[(0, 0.86), (0.05, 0.90), (0.13, 0.93), (0.15, 0.88), (0.2, 1), (0, 1)]], eye=(0.921, 0.45)),
    "northwestern-salamander": dict(photo=595444982, by=OWN, rot=2, eye=(0.912, 0.22)),
    "rough-skinned-newt": dict(photo=350777248, lic="CC0", flip=1, rot=-5, eye=(0.94, 0.25)),
    "pacific-giant-salamander": dict(photo=39210848, lic="CC0", flip=1, squash=0.8, eye=(0.96, 0.47)),
    "long-toed-salamander": dict(photo=442781631, lic="CC0", flip=1, rot=-5, eye=(0.966, 0.66)),
    "coastal-giant-salamander": dict(photo=511060132, lic="CC0", flip=1, tint=(0.8, 1.22, 1.05), squash=0.6, lies=1, eye=(0.955, 0.55)),
    "cascade-torrent-salamander": dict(photo=261494927, lic="CC0", flip=1, rot=-5, post=[[(0, 0), (0.125, 0), (0.105, 0.5), (0.095, 0.8), (0.09, 1), (0, 1)]], eye=(0.967, 0.57)),
    "van-dykes-salamander": dict(url="https://www.nps.gov/npgallery/GetAsset/ed1926b5-155d-4519-3e64-66679434d52e/original", page="https://www.nps.gov/npgallery/api/album?albumId=ED1006DC-155D-4519-3EA967B2C3CDB2D6", lic="public domain", rot=12, eye=(0.94, 0.4)),
    "clouded-salamander": dict(photo=165010582, lic="CC0", flip=1, rot=-28, eye=(0.93, 0.13)),
    "western-tiger-salamander": dict(photo=730045969, lic="CC0", rot=-5, eye=(0.955, 0.25)),
    "pacific-chorus-frog": dict(photo=636375833, by=OWN, eye=(0.885, 0.33)),
    "northern-red-legged-frog": dict(photo=108313968, lic="CC0", glare=(0.5, 0.5), post=[[(0.765, 0.67), (0.79, 0.62), (0.90, 0.90), (0.90, 1), (0.81, 0.93)]], eye=(0.87, 0.14)),
    "western-toad": dict(photo=685131453, lic="CC0", eye=(0.79, 0.2)),
    "american-bullfrog": dict(photo=44688187, lic="CC0", flip=1, tint=(0.56, 0.66, 1.5), post=[[(0.22, 0), (0.44, 0), (0.37, 0.14), (0.30, 0.13)]], eye=(0.825, 0.24)),
    "northwestern-garter-snake": dict(photo=688253863, by=OWN, squash=0.72, holes=0, cut=[[(0.70, 0), (1, 0), (1, 1), (0.8, 1), (0.775, 0.70), (0.785, 0.62), (0.74, 0.36)]], post=[[(0.90, 0), (1, 0), (1, 1), (0.985, 0.93), (0.965, 0.80), (0.94, 0.66)]], lies=1, eye=(0.935, 0.84)),
    "common-garter-snake": dict(photo=32499288, lic="CC0", squash=0.6, holes=0, lies=1, eye=(0.968, 0.13)),
    "northern-alligator-lizard": dict(photo=499474509, lic="CC0", flip=1, rot=5, post=[[(0, 0.24), (0.025, 0.24), (0.07, 0.36), (0.13, 0.62), (0.12, 1), (0, 1)], [(0.14, 0.55), (0.26, 0.55), (0.42, 0.62), (0.475, 0.525), (0.56, 0.495), (0.54, 0.56), (0.46, 0.76), (0.14, 0.68)]], eye=(0.94, 0.5)),
    "rubber-boa": dict(photo=328112970, lic="CC0", rot=-14, squash=0.5, holes=0, lies=1, eye=(0.98, 0.1)),
}


def get(url: str, path: Path) -> Path:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read())
    return path


def source(aid: str, c: dict) -> Path:
    """Its photo: from iNaturalist, or a public-domain archive."""
    if "photo" in c:
        return inat(c["photo"])
    return get(c["url"], CACHE / f"{aid}.img")


def page(c: dict) -> str:
    """Where to see the photo and its licence."""
    return c.get("page") or f"https://www.inaturalist.org/photos/{c['photo']}"


def inat(photo: int) -> Path:
    for ext in ("jpg", "jpeg", "png"):
        try:
            return get(f"https://inaturalist-open-data.s3.amazonaws.com/photos/{photo}/original.{ext}", CACHE / f"{photo}.img")
        except urllib.error.HTTPError:
            pass
    # Photos that aren't openly licensed (his own) sit on the other host.
    for ext in ("jpg", "jpeg"):
        try:
            return get(f"https://static.inaturalist.org/photos/{photo}/original.{ext}", CACHE / f"{photo}.img")
        except urllib.error.HTTPError:
            pass
    raise SystemExit(f"no photo {photo}")


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def box(a, over=0.4):
    ys, xs = np.where(a > over)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def drop(a, shapes):
    h, w = a.shape
    for p in shapes:
        q = np.zeros((h, w), np.uint8)
        cv2.fillPoly(q, [np.int32([(x * w, y * h) for x, y in p])], 1)
        a = a * (1 - q)
    return a


def biggest(on):
    lab, n = ndi.label(on)
    return lab == 1 + np.argmax(ndi.sum(on, lab, range(1, n + 1))) if n else on


def cutout(aid: str, c: dict, net) -> np.ndarray:
    im = ImageOps.exif_transpose(Image.open(source(aid, c))).convert("RGB")
    im.thumbnail((2048, 2048))
    kept = CACHE / f"{aid}-mask.png"
    if not kept.exists():
        from rembg import remove

        m = np.asarray(remove(im, session=net(), only_mask=True)) / 255
        x0, y0, x1, y1 = box(m, 0.24)
        # Again on the animal alone, so a small one gets the network's full size.
        pad = int(0.25 * max(x1 - x0, y1 - y0))
        at = (max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad))
        whole = Image.new("L", im.size)
        whole.paste(remove(im.crop(at), session=net(), only_mask=True), at[:2])
        whole.save(kept)
    m = np.asarray(Image.open(kept)).astype(np.float32) / 255
    rgb = np.asarray(im).astype(np.float32) / 255
    x0, y0, x1, y1 = box(m, 0.235)
    rgb, m = rgb[y0:y1, x0:x1], drop(m[y0:y1, x0:x1], c.get("cut", []))
    h, w = m.shape
    a = smooth(0.22, 0.62, m)
    solid = a > 0.5
    if c.get("holes", 1):
        solid = ndi.binary_fill_holes(ndi.binary_closing(solid, iterations=max(2, w // 300)))
    # Blades of grass go: opened a little, the biggest piece kept, grown back.
    n = max(1, int(w * c.get("open", 0.0035)))
    keep = biggest(ndi.binary_dilation(biggest(ndi.binary_opening(solid, iterations=n)), iterations=n * 3) & solid)
    a = np.where(ndi.binary_dilation(keep, iterations=3), a, 0)
    a = np.where(ndi.binary_erosion(keep, iterations=3), 1, a).astype(np.float32)
    # Its own colour carries past its edge, so no rim of the old ground shows.
    ed = ndi.binary_erosion(keep, iterations=max(2, w // 500))
    at = ndi.distance_transform_edt(~ed, return_distances=False, return_indices=True)
    rgb = rgb[at[0], at[1]]
    W, H = 900, round(h * 900 / w)
    rgb = cv2.resize(rgb, (W, H), interpolation=cv2.INTER_AREA)
    a = cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA)
    if c.get("flip"):
        rgb, a = rgb[:, ::-1], a[:, ::-1]
    pad = 700
    rgb = cv2.copyMakeBorder(rgb, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
    a = cv2.copyMakeBorder(a, pad, pad, pad, pad, cv2.BORDER_CONSTANT)
    size = (a.shape[1], a.shape[0])
    if c.get("rot"):
        turn = cv2.getRotationMatrix2D((size[0] / 2, size[1] / 2), c["rot"], 1)
        rgb = cv2.warpAffine(rgb, turn, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        a = cv2.warpAffine(a, turn, size, flags=cv2.INTER_LINEAR)
    if c.get("squash"):
        size = (size[0], round(size[1] * c["squash"]))
        rgb, a = cv2.resize(rgb, size, interpolation=cv2.INTER_AREA), cv2.resize(a, size, interpolation=cv2.INTER_AREA)
    x0, y0, x1, y1 = box(a)
    rgb, a = rgb[y0:y1, x0:x1], drop(a[y0:y1, x0:x1], c.get("post", []))
    a = np.where(ndi.binary_dilation(biggest(a > 0.4), iterations=3), a, 0)
    x0, y0, x1, y1 = box(a)
    rgb, a = np.clip(rgb[y0:y1, x0:x1], 0, 1), np.clip(a[y0:y1, x0:x1], 0, 1)
    # Its middle tone goes where the headlights can lift it, whatever light it was taken in.
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    g = float(np.clip((0.40 / max(float(np.median(lum[a > 0.6])), 0.05)) ** 0.55, 0.8, 1.9))
    rgb = 1 - (1 - np.clip(rgb * g, 0, 1.6) / 1.6) ** 1.6 if g > 1.05 else rgb * g
    if "tint" in c:
        # White glints stay white.
        white = smooth(0.22, 0.5, rgb.min(axis=2))[..., None]
        rgb = rgb * (white + (1 - white) * np.array(c["tint"], np.float32))
    rgb = np.clip(rgb, 0, 1)
    # The photographer's flash comes down, or it shines whichever way ours points.
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    knee, keep = c.get("glare", (0.66, 0.4))
    down = np.where(lum > knee, (knee + (lum - knee) * keep) / np.maximum(lum, 1e-3), 1)
    return np.dstack([rgb * down[..., None], a])


def pack(sizes: dict, W: int, gap: int):
    """Shelves, tallest first."""
    at, x, y, row = {}, 0, 0, 0
    for k, (w, h) in sorted(sizes.items(), key=lambda s: -s[1][1]):
        if x + w > W:
            x, y, row = 0, y + row + gap, 0
        at[k] = (x, y)
        x += w + gap
        row = max(row, h)
    return at, y + row


def animals():
    made = []

    def net():
        if not made:
            from rembg import new_session

            made.append(new_session("isnet-general-use"))
        return made[0]

    cuts, meta = {}, {}
    for aid, c in ANIMALS.items():
        im = cutout(aid, c, net)
        h, w = im.shape[:2]
        # A frog is short and tall, a salamander long and low: about the same area.
        k = 330 / w if w / h > 2 else 216 / w
        # Halved step by step, so nothing shimmers.
        cuts[aid] = cv2.resize(im.astype(np.float32), (round(w * k), round(h * k)), interpolation=cv2.INTER_AREA)
    at, H = pack({k: (v.shape[1], v.shape[0]) for k, v in cuts.items()}, 1024, 12)
    H = math.ceil(H / 4) * 4
    sheet = np.zeros((H, 1024, 4), np.float32)
    for aid, im in cuts.items():
        (x, y), (h, w) = at[aid], im.shape[:2]
        sheet[y : y + h, x : x + w] = im
        c = ANIMALS[aid]
        meta[aid] = dict(x=x, y=y, w=w, h=h, eye=list(c["eye"]), lies=bool(c.get("lies")), license=c.get("lic", "his own"), source=page(c))
    # Colour under the clear parts too, or edges go dark in the smaller copies.
    idx = ndi.distance_transform_edt(sheet[..., 3] < 0.5, return_distances=False, return_indices=True)
    sheet[..., :3] = sheet[idx[0], idx[1], :3]
    Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8), "RGBA").save(OUT / "animals.webp", quality=84, method=6, exact=True)
    META.parent.mkdir(parents=True, exist_ok=True)
    META.write_text(json.dumps(dict(w=1024, h=H, at=meta), indent=2) + "\n")


def scan(aid: str, kind="Diffuse") -> np.ndarray:
    """A Poly Haven scan at 1k."""
    name = {"Alpha": "alpha", "Diffuse": "diff"}[kind]
    files = json.loads(get(f"https://api.polyhaven.com/files/{aid}", CACHE / f"{aid}.json").read_bytes())
    ext = "png" if kind == "Alpha" else "jpg"
    return np.asarray(Image.open(get(files[kind]["1k"][ext]["url"], CACHE / f"{aid}-{name}.{ext}")).convert("L" if kind == "Alpha" else "RGB")).astype(np.float32) / 255


def moss_strands(w: int, h: int, seed: int, reach: float) -> np.ndarray:
    """A curtain of moss hanging from a limb: feathery tails in clumps, paler toward their tips."""
    rnd = np.random.default_rng(seed)
    S = 2
    im = np.zeros((h * S, w * S, 4), np.float32)
    tones = np.array([[0.30, 0.34, 0.13], [0.38, 0.41, 0.17], [0.23, 0.27, 0.10], [0.46, 0.46, 0.24], [0.28, 0.25, 0.12]], np.float32)
    n_tails = 34
    tails = sorted(((rnd.uniform(0.05, 0.95), rnd.uniform(0.18, 1.0) ** 1.5) for _ in range(n_tails)), key=lambda t: rnd.random())

    def stroke(a, b, col, k, thick):
        cv2.line(im, (int(a[0]), int(a[1])), (int(b[0]), int(b[1])), (*map(float, np.clip(col * k, 0, 1)), 1.0), thick, cv2.LINE_AA)

    # A thick mat along the limb first, then the tails that hang out of it.
    for _ in range(2600):
        x, y = rnd.uniform(0.0, 1.0) * w * S, abs(rnd.normal(0, 0.05)) * h * S
        t, r = rnd.uniform(0.7, 2.4), rnd.uniform(4, 13) * S
        stroke((x, y), (x + r * math.cos(t), y + r * math.sin(t)), tones[rnd.integers(5)], rnd.uniform(0.45, 1.0), S)
    for i, (cx, far) in enumerate(tails):
        depth = 0.5 + 0.6 * i / n_tails
        long = reach * h * S * (0.12 + 0.86 * far)
        x, wide = cx * w * S, (5 + 15 * far) * S * rnd.uniform(0.7, 1.2)
        ph, bend = rnd.uniform(0, 6.3), rnd.uniform(2, 9) * S
        steps = int(long / (1.5 * S))
        for k in range(steps):
            t = k / steps
            y = t * long
            mid = x + bend * math.sin(ph + t * 5) * t
            half = wide * (1 - t) ** 0.6 * (0.75 + 0.25 * math.sin(t * 23 + ph))
            for _ in range(3):
                a = (mid + rnd.normal(0, 0.45) * half, y + rnd.uniform(-2, 2) * S)
                turn, r = rnd.normal(math.pi / 2, 0.55), rnd.uniform(3, 9) * S * (1.15 - 0.6 * t)
                stroke(a, (a[0] + r * math.cos(turn), a[1] + r * math.sin(turn)), tones[rnd.integers(5)], depth * (0.72 + 0.55 * t) * rnd.uniform(0.75, 1.25), 1 if t > 0.75 else S)
    im = cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
    a = im[..., 3:4]
    im[..., :3] = np.where(a > 0.01, im[..., :3] / np.maximum(a, 0.01), 0)
    return im


def plants():
    S = 1024
    sheet = np.zeros((S, S, 4), np.float32)

    def put(im, x, y, w, h):
        k = min(w / im.shape[1], h / im.shape[0])
        im = cv2.resize(im, (max(1, round(im.shape[1] * k)), max(1, round(im.shape[0] * k))), interpolation=cv2.INTER_AREA)
        sheet[y : y + im.shape[0], x + (w - im.shape[1]) // 2 : x + (w - im.shape[1]) // 2 + im.shape[1]] = im

    def piece(aid, x0, y0, x1, y1, turn=0):
        rgb, a = scan(aid), scan(aid, "Alpha")
        n = a.shape[0]
        c = (slice(int(y0 * n), int(y1 * n)), slice(int(x0 * n), int(x1 * n)))
        a = a[c]
        a = np.where(ndi.binary_dilation(biggest(a > 0.5), iterations=2), a, 0)
        im = np.dstack([rgb[c], a])
        x0, y0, x1, y1 = box(a)
        im = im[y0:y1, x0:x1]
        return np.ascontiguousarray(np.rot90(im, turn)) if turn else im

    # Fronds, foot at the bottom: 128 x 512 each.
    for i, b in enumerate([(0.08, 0.10, 0.25, 0.96), (0.31, 0.02, 0.47, 0.77), (0.71, 0.10, 0.85, 0.90), (0.54, 0.02, 0.665, 0.49)]):
        im = piece("fern_02", *b)
        im = cv2.resize(im, (118, 508), interpolation=cv2.INTER_AREA)
        sheet[2:510, i * 128 + 5 : i * 128 + 123] = im
    # Leaves lying along, tip to the left: 256 x 128 each.
    for i, (b, turn) in enumerate([((0.235, 0.0, 0.69, 0.29), 0), ((0.14, 0.485, 0.67, 0.78), 0), ((0.335, 0.755, 0.915, 1.0), 0), ((0.01, 0.12, 0.26, 0.58), 3)]):
        put(piece("weed_plant_02", *b, turn), 512 + (i % 2) * 256 + 2, (i // 2) * 128 + 2, 252, 124)
    # Wood sorrel from above: 256 square each.
    put(piece("shrub_sorrel_01", 0.0, 0.01, 0.40, 0.37), 514, 258, 252, 252)
    put(piece("shrub_sorrel_01", 0.45, 0.01, 0.87, 0.40), 770, 258, 252, 252)
    # Moss: 256 x 512 each, hanging from the top.
    for i, reach in enumerate((0.95, 0.7, 0.98, 0.5)):
        sheet[514:1022, i * 256 + 2 : i * 256 + 254] = moss_strands(252, 508, 40 + i, reach)
    idx = ndi.distance_transform_edt(sheet[..., 3] < 0.5, return_distances=False, return_indices=True)
    sheet[..., :3] = sheet[idx[0], idx[1], :3]
    im = Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8), "RGBA")
    im.save(OUT / "plants.webp", quality=74, alpha_quality=80, method=6, exact=True)


def ground():
    n = 512
    moss = zipfile.ZipFile(get("https://ambientcg.com/get?file=Moss002_1K-JPG.zip", CACHE / "Moss002.zip"))
    moss = np.asarray(Image.open(io.BytesIO(moss.read("Moss002_1K-JPG_Color.jpg"))).convert("RGB")).astype(np.float32) / 255
    layers = [scan("asphalt_04"), scan("leaves_forest_ground"), scan("forest_leaves_02"), scan("bark_brown_02"), scan("metasequoia_bark"), moss]
    strip = np.vstack([cv2.resize(im, (n, n), interpolation=cv2.INTER_AREA) for im in layers])
    Image.fromarray((np.clip(strip, 0, 1) * 255).astype(np.uint8)).save(OUT / "ground.webp", quality=66, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    want = sys.argv[1:] or ["animals", "plants", "ground"]
    for w in want:
        dict(animals=animals, plants=plants, ground=ground)[w]()
    for f in sorted(OUT.iterdir()):
        print(f.name, f.stat().st_size)
