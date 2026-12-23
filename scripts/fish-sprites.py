"""Cut the fish on the fishing maps out of public-domain pictures.

Every fish on the page used to be the same dozen rectangles in another colour.
These come from side-on paintings, mostly Duane Raver's and Timothy Knepp's for
the US Fish & Wildlife Service, plus a few of its aquarium photos, the Lake
Washington Ship Canal fish ladder's pamphlet, and old Bureau of Fisheries
engravings tinted with the fish's own colours. My catch photos have hands
across the fish, so they can't give an outline.

Each is cut off its background, turned to face left and shrunk onto one sheet,
public/fishing/fish-<v>.webp, with where each one sits in
src/lib/hobbies/fishing-sheet.json. The page shrinks them again to the size it
needs and snaps them to flat colours (fishing-sprites.ts).

    ~/.cache/stipple-plates/venv/bin/python scripts/fish-sprites.py [--preview out.png]

Pictures download once to ~/.cache/fish-sprites. All are public domain or CC0.
"""

import argparse
import io
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path.home() / ".cache/fish-sprites"
VERSION = 1
LONG = 112  # px along a fish on the sheet; the map draws them at 22 to 50
PAMPHLET = "Lake Washington Ship Canal Fish Ladder pamphlet - "

# id: (file on Wikimedia Commons, options). `flip` turns one that faces right,
# `crop` is the part of the picture to use (left, top, right, bottom as
# fractions), `tint` colours an engraving (back, belly), `grey` takes that much of the colour out (the pamphlet printed
# its steelhead green), `gamma` darkens, `tol` is how far from the background
# still counts as it, and `halo` cuts by outline instead, for a fish painted
# in a wash of its own water.
FISH = {
    "walleye": ("Walleye (Sander vitreus) (1).jpg", {"tol": 20, "crop": (0, 0, 1, 0.86)}),
    "sauger": ("Saugernctc.jpg", {"tol": 30}),
    "yellow-perch": ("Yellow perch fish perca flavescens.jpg", {"tol": 18}),
    "smallmouth-bass": ("Micropterus dolomieu smallmouth bass fish.jpg", {"tol": 14}),
    "largemouth-bass": ("Micropterus salmoides with white background.jpg", {}),
    "white-bass": ("Morone chrysops white bass fish (white background).jpg", {"flip": True}),
    "rock-bass": ("Rock Bass (Ambloplites rupestris) (51042377358).jpg", {"gamma": 1.7}),
    "northern-pike": ("Esox lucius1.jpg", {}),
    "muskellunge": ("Muskellunge (Duane Raver).png", {}),
    "bluegill": ("Bluegill (49592166278).jpg", {}),
    "black-crappie": ("Black crappie.jpg", {"flip": True}),
    "lake-trout": ("Denton Lake Trout.png", {"crop": (0.02, 0.12, 0.98, 0.72)}),
    "brown-trout": ("Brown trout FWS white background.jpg", {}),
    "rainbow-trout": ("Oncorhynchus mykiss mid res 150dpi.jpg", {"tol": 22}),
    "brook-trout": ("Brook trout.jpg", {"tol": 22}),
    "cutthroat-trout": ("Oncorhynchus clarkii.jpg", {"halo": 46}),
    "bull-trout": ("Dolly Varden trout.jpg", {"halo": 40, "crop": (0.03, 0.14, 0.97, 0.72)}),
    "steelhead": (PAMPHLET + "ocean phase Steelhead.jpg", {"grey": 0.75}),
    "mountain-whitefish": ("FMIB 34194 Coregonus williamsoni Girard.jpeg", {"crop": (0, 0, 1, 0.82), "tint": ("#5d6a6e", "#dfe3e0")}),
    "chinook-salmon": (PAMPHLET + "ocean phase Chinook.jpg", {"flip": True}),
    "coho-salmon": (PAMPHLET + "male freshwater phase Coho.jpg", {"flip": True}),
    "chum-salmon": ("Oncorhynchus keta.jpeg", {}),
    "sockeye-salmon": ("Oncorhynchus nerka.jpg", {"flip": True}),
    "pink-salmon": ("Pink salmon FWS.jpg", {"flip": True}),
    "kokanee": (PAMPHLET + "male freshwater phase Sockeye.jpg", {}),
    "lake-sturgeon": ("Acipenser fulvescens.jpg", {"crop": (0, 0, 1, 0.97)}),
    "white-sturgeon": ("Acipenser transmontanus2.jpg", {"flip": True, "tint": ("#5e6063", "#c9c8c2")}),
    "channel-catfish": ("Ictalurus punctatus.jpg", {"tol": 16}),
    "flathead-catfish": ("Flathead catfish.jpg", {"tol": 22}),
    "burbot": ("Burbot.jpg", {}),
    "northern-pikeminnow": ("FMIB 51126 Sacramento \"Pike\".jpeg", {"crop": (0, 0, 1, 0.84), "tint": ("#6b6a44", "#e3dcb4")}),
    "lingcod": ("FMIB 50936 Cultus Cod.jpeg", {"crop": (0, 0, 0.94, 0.88), "tint": ("#4f5a3c", "#b9b487")}),
}


def picture(title):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / title.replace("/", "_").replace('"', "")
    if not path.exists():
        url = "https://commons.wikimedia.org/w/index.php?" + urllib.parse.urlencode(
            {"title": f"Special:FilePath/{title}", "width": 1280}
        )
        req = urllib.request.Request(url, headers={"User-Agent": "photography-website/1.0 (trumanbrown.com)"})
        for wait in (10, 30, 60, 0):
            try:
                path.write_bytes(urllib.request.urlopen(req, timeout=60).read())
                break
            except Exception:
                if not wait:
                    raise
                time.sleep(wait)
        time.sleep(4)
    im = Image.open(path)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        paper = Image.new("RGBA", im.size, "white")
        im = Image.alpha_composite(paper, im)
    return np.asarray(im.convert("RGB"))


def cut(rgb, o):
    """The fish's mask: whatever the background can't reach from the edge."""
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    h, w = lab.shape[:2]
    edge = np.concatenate([lab[:6].reshape(-1, 3), lab[-6:].reshape(-1, 3), lab[:, :6].reshape(-1, 3), lab[:, -6:].reshape(-1, 3)])
    # The background can shade from one side to the other: compare with a
    # plane fitted to the picture's rim.
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    rim = np.zeros((h, w), bool)
    k = max(6, h // 40)
    rim[:k] = rim[-k:] = rim[:, :k] = rim[:, -k:] = True
    near = np.linalg.norm(lab - np.median(edge, 0), axis=2) < 40
    rim &= near
    A = np.stack([np.ones(rim.sum()), xx[rim] / w, yy[rim] / h], 1)
    plane = np.stack(
        [np.tensordot(np.linalg.lstsq(A, lab[..., c][rim], rcond=None)[0], np.stack([np.ones((h, w)), xx / w, yy / h]), 1) for c in range(3)],
        2,
    )
    back = np.linalg.norm(lab - plane, axis=2) < o.get("tol", 12)
    n, marks = cv2.connectedComponents(back.astype(np.uint8), connectivity=4)
    outside = np.unique(np.concatenate([marks[0], marks[-1], marks[:, 0], marks[:, -1]]))
    fish = ~np.isin(marks, outside[outside > 0])
    fish = cv2.morphologyEx(fish.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, marks, stats, _ = cv2.connectedComponentsWithStats(fish)
    keep = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])
    fish = (marks == keep).astype(np.uint8)
    # Fill what's inside it: pale bellies the background leaked into.
    outline, _ = cv2.findContours(fish, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return cv2.drawContours(np.zeros_like(fish), outline, -1, 1, -1)


def grab(rgb, reach):
    """A fish in a painted wash: GrabCut from what's clearly fish and clearly not."""
    rough = cut(rgb, {"tol": reach})
    core = cv2.erode(rough, np.ones((7, 7), np.uint8))
    wide = cv2.dilate(rough, np.ones((9, 9), np.uint8))
    marks = np.full(rough.shape, cv2.GC_BGD, np.uint8)
    marks[wide > 0] = cv2.GC_PR_BGD
    marks[rough > 0] = cv2.GC_PR_FGD
    marks[core > 0] = cv2.GC_FGD
    cv2.grabCut(rgb, marks, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    fish = np.isin(marks, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    n, parts, stats, _ = cv2.connectedComponentsWithStats(fish)
    return (parts == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)


def tint(rgb, mask, back, belly):
    """An engraving in the fish's own colours: `back` above, `belly` below."""
    grey = cv2.GaussianBlur(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), (0, 0), 1.6).astype(np.float32) / 255
    inside = grey[mask > 0]
    lo, hi = np.percentile(inside, [4, 96])
    grey = np.clip((grey - lo) / (hi - lo), 0, 1)[..., None]
    out = np.zeros(rgb.shape, np.float32)
    a, b = (np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)], np.float32) for c in (back, belly))
    # The body's own top and bottom: opening the mask takes the fins off.
    k = max(3, mask.shape[1] // 14)
    body = cv2.morphologyEx(mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    span = np.array([[ys[0], ys[-1]] if len(ys) else [np.nan] * 2 for ys in (np.flatnonzero(c) for c in body.T)], np.float32)
    at = np.arange(len(span))
    ok = ~np.isnan(span[:, 0])
    top, low = (cv2.GaussianBlur(np.interp(at, at[ok], span[ok, i]).astype(np.float32)[None], (0, 0), k / 2)[0] for i in (0, 1))
    for x in range(rgb.shape[1]):
        if mask[:, x].any():
            t = np.clip((np.arange(rgb.shape[0]) - top[x]) / max(1, low[x] - top[x]), 0, 1)
            t = np.clip((t - 0.3) / 0.45, 0, 1)[:, None]
            out[:, x] = a * (1 - t) + b * t
    return np.clip(out * (0.62 + 0.5 * grey), 0, 255).astype(np.uint8)


def fish(sid):
    title, o = FISH[sid]
    rgb = picture(title)
    if "crop" in o:
        h, w = rgb.shape[:2]
        l, t, r, b = o["crop"]
        rgb = rgb[int(t * h) : int(b * h), int(l * w) : int(r * w)]
    mask = grab(rgb, o["halo"]) if "halo" in o else cut(rgb, o)
    if "tint" in o:
        rgb = tint(rgb, mask, *o["tint"])
    if "grey" in o:
        flat = cv2.cvtColor(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY), cv2.COLOR_GRAY2RGB)
        rgb = cv2.addWeighted(flat, o["grey"], rgb, 1 - o["grey"], 0)
    if "gamma" in o:
        rgb = (255 * (rgb / 255.0) ** o["gamma"]).astype(np.uint8)
    ys, xs = np.nonzero(mask)
    box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    rgba = np.dstack([rgb, mask * 255])[box]
    if o.get("flip"):
        rgba = rgba[:, ::-1]
    k = LONG / rgba.shape[1]
    size = (LONG, max(1, round(rgba.shape[0] * k)))
    alpha = rgba[..., 3:].astype(np.float32) / 255
    small = cv2.resize(rgba[..., :3].astype(np.float32) * alpha, size, interpolation=cv2.INTER_AREA)
    a = cv2.resize(alpha, size, interpolation=cv2.INTER_AREA)[..., None]
    out = np.dstack([np.where(a > 0, small / np.maximum(a, 1e-3), 0), a * 255])
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8).copy(), "RGBA")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview")
    args = ap.parse_args()
    cells = {sid: fish(sid) for sid in FISH}
    cols = 4
    table, x, y, row, sheet_h = {}, 0, 0, 0, 0
    for i, (sid, im) in enumerate(cells.items()):
        if i % cols == 0:
            y += row
            x = row = 0
        table[sid] = [x, y, im.width, im.height]
        x += LONG
        row = max(row, im.height)
        sheet_h = y + row
    sheet = Image.new("RGBA", (cols * LONG, sheet_h))
    for sid, im in cells.items():
        sheet.paste(im, tuple(table[sid][:2]))
    out = ROOT / "public/fishing"
    out.mkdir(exist_ok=True)
    for old in out.glob("fish-*.webp"):
        old.unlink()
    sheet.save(out / f"fish-{VERSION}.webp", quality=88, method=6)
    data = {"src": f"/fishing/fish-{VERSION}.webp", "fish": table}
    (ROOT / "src/lib/hobbies/fishing-sheet.json").write_text(json.dumps(data) + "\n")
    print(sheet.size, (out / f"fish-{VERSION}.webp").stat().st_size // 1024, "KB")
    if args.preview:
        big = Image.new("RGB", (sheet.width * 3, sheet.height * 3), "#4f9fc4")
        up = sheet.resize(big.size, Image.LANCZOS)
        big.paste(up, (0, 0), up)
        big.save(args.preview)


main()
