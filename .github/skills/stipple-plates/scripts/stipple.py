#!/usr/bin/env python3
"""Pen-and-ink stipple plates from photographs. Usage is in ../SKILL.md.

Weighted Voronoi stippling (Secord 2002): dots are placed by Lloyd relaxation
over a darkness field, which gives the even, hand-placed spacing of real
stippling. Each subject is cut out and scaled into the same frame before it is
shaded, so pen size, tone and framing match across a set. Light theme is ink
on paper; dark theme is scratchboard (light dots where the photo is light), so
both read as positives.

    python stipple.py [--subjects FILE] [--out DIR] [--sizes card,mini]
                      [--themes light,dark] [--frames 3] [--list] [names ...]
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage
from scipy.spatial import cKDTree

SKILL = Path(__file__).resolve().parents[1]
CACHE = Path(os.environ.get("STIPPLE_CACHE", Path.home() / ".cache" / "stipple-plates"))
os.environ.setdefault("U2NET_HOME", str(CACHE / "u2net"))


def _repo_root() -> Path:
    for p in (SKILL, *SKILL.parents):
        if (p / ".git").exists():
            return p
    return Path.cwd()


REPO = _repo_root()
SESSIONS = REPO / "src" / "content" / "sessions"
# Straight into the site: src/lib/plates.ts picks these up by file name.
DEFAULT_OUT = REPO / "src" / "assets" / "plates"
MAX_DOWNLOAD = 80 * 1024 * 1024

# name: (width, height, dot radius). Plates are shown at about half these
# sizes (2x for retina), so dots land near 1-1.5 CSS px: fine, still dots.
SIZES = {
    "card": (880, 660, 1.25),
    "mini": (360, 270, 1.15),
    # Small thumbnails (tabs, lists): subject only, framed tight, inked heavier
    # so the silhouette survives.
    "icon": (120, 90, 1.1),
}
ICON_OVERRIDES = dict(stones=False, bubbles=False, fill=(0.94, 0.88), cy=0.5)
INK = {"light": (22, 21, 15), "dark": (236, 233, 225)}  # --ink in each theme

# Drives (`"kind": "drive"`): the herping night drive's roadside, a set of
# props (sword ferns, mossy trunks) each cut out of a photo and drawn like a
# small plate, at several heights (`lods`, CSS px), since the toy shows them
# from far away to right beside the car. They're drawn at one plate pixel per
# CSS pixel with a fixed pen, so the dots stay the same size at any distance.
DRIVE_PEN = 0.75
DRIVE_LODS = (48, 96, 192, 384)
# Height of the silhouette kept with each prop, for occlusion.
DRIVE_MASK = 96


# ----------------------------------------------------------------- sources
def resolve_src(src: str, photo: int = 0) -> Path:
    """Local path for a subject's source. Accepts an image URL, an iNaturalist
    observation URL, a session/file pair, or a path relative to the repo."""
    if re.match(r"https?://", src):
        # This site's blob originals are usually already on disk.
        m = re.match(r"https?://[^/]+/originals/([^/]+)/([^/?#]+)", src)
        if m and (SESSIONS / m[1] / "images" / m[2]).exists():
            return SESSIONS / m[1] / "images" / m[2]
        m = re.match(r"https?://(?:www\.)?inaturalist\.org/observations/(\d+)", src)
        if m:
            src = inat_photo_url(m[1], photo)
        return download(src)
    p = Path(src).expanduser()
    if p.is_absolute() and p.exists():
        return p
    if (REPO / p).exists():
        return REPO / p
    if len(p.parts) == 2 and (SESSIONS / p.parts[0] / "images" / p.parts[1]).exists():
        return SESSIONS / p.parts[0] / "images" / p.parts[1]
    if len(p.parts) == 2 and not p.is_absolute():
        # Session photos are gitignored (prebuild pulls them), so a fresh
        # clone fetches the public original from Blob Storage instead.
        host = blob_host()
        if host:
            return download(f"https://{host}/originals/{p.parts[0]}/{p.parts[1]}")
    raise SystemExit(f"Source not found: {src}")


def blob_host() -> str | None:
    cfg = REPO / "site.config.ts"
    m = re.search(r'blobHost:\s*"([^"]+)"', cfg.read_text()) if cfg.exists() else None
    return m[1] if m else None


def inat_photo_url(obs_id: str, photo: int = 0) -> str:
    url = f"https://api.inaturalist.org/v1/observations/{obs_id}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "stipple-plates"}), timeout=30) as r:
            results = json.load(r).get("results") or []
    except urllib.error.URLError as exc:
        raise SystemExit(f"Could not reach iNaturalist for observation {obs_id} ({exc}).") from exc
    photos = results[0].get("photos") if results else None
    if not photos:
        raise SystemExit(f"iNaturalist observation {obs_id} has no photos.")
    return re.sub(r"/(square|small|medium|large)\.", "/original.", photos[min(photo, len(photos) - 1)]["url"])


def download(url: str) -> Path:
    folder = CACHE / "sources"
    folder.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(url.encode()).hexdigest()[:16]
    hits = [h for h in folder.glob(key + ".*") if h.suffix != ".part"]
    if hits:
        return hits[0]
    # Wikimedia throttles bare user agents; its policy asks for a name and a
    # way to reach whoever runs it.
    req = urllib.request.Request(
        url, headers={"User-Agent": "stipple-plates/1.0 (https://trumanbrown.com; github.com/TrumanBrown/photography-website)"}
    )
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                if "text/html" in r.headers.get("Content-Type", ""):
                    raise SystemExit(f"{url} is a web page, not an image. Open the photo and copy its image address.")
                data = r.read(MAX_DOWNLOAD + 1)
            break
        except urllib.error.HTTPError as exc:
            if exc.code == 429 and attempt < 3:
                time.sleep(int(exc.headers.get("Retry-After") or 0) or 5 * (attempt + 1))
                continue
            raise SystemExit(f"Could not download {url} ({exc}).") from exc
        except urllib.error.URLError as exc:
            raise SystemExit(f"Could not download {url} ({exc}).") from exc
    if len(data) > MAX_DOWNLOAD:
        raise SystemExit(f"{url} is larger than {MAX_DOWNLOAD // 2**20} MB.")
    try:
        fmt = (Image.open(io.BytesIO(data)).format or "jpeg").lower()
    except Exception as exc:
        raise SystemExit(f"{url} did not return an image ({exc}).") from exc
    final = folder / (key + {"jpeg": ".jpg"}.get(fmt, "." + fmt))
    part = folder / (key + ".part")
    part.write_bytes(data)
    part.replace(final)
    return final


def load_rgb(path, crop=None, flip=False, maxside=2400, rotate=0):
    im = Image.open(path)
    im.draft("RGB", (maxside, maxside))
    im = ImageOps.exif_transpose(im).convert("RGB")
    if crop:
        w, h = im.size
        im = im.crop((int(crop[0] * w), int(crop[1] * h), int(crop[2] * w), int(crop[3] * h)))
    if max(im.size) > maxside:
        im.thumbnail((maxside, maxside), Image.LANCZOS)
    if flip:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if rotate:
        im = im.rotate(rotate, resample=Image.BICUBIC, expand=True, fillcolor=(128, 128, 128))
    return np.asarray(im).astype(np.float32) / 255.0


def source_rgb(cfg):
    path = resolve_src(cfg["src"], cfg.get("photo", 0))
    rgb = load_rgb(path, cfg.get("crop"), cfg.get("flip", False), rotate=cfg.get("rotate", 0))
    st = path.stat()
    key = json.dumps([str(path), st.st_size, st.st_mtime_ns, cfg.get("crop"), cfg.get("flip", False), cfg.get("rotate", 0)])
    return rgb, hashlib.sha1(key.encode()).hexdigest()[:16]


_session = None


def cutout(rgb, key):
    """Subject mask in [0, 1] from rembg (isnet), cached by source and crop."""
    cache = CACHE / "masks" / f"{key}.png"
    if cache.exists():
        m = np.asarray(Image.open(cache).convert("L")).astype(np.float32) / 255.0
        if m.shape == rgb.shape[:2]:
            return m
    global _session
    from rembg import new_session, remove

    if _session is None:
        _session = new_session("isnet-general-use")
    m = remove(Image.fromarray((rgb * 255).astype(np.uint8)), session=_session, only_mask=True, post_process_mask=True)
    cache.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.asarray(m)).save(cache)
    return np.asarray(m).astype(np.float32) / 255.0


def clean_mask(m, cfg, rgb=None):
    """Tidy the cutout: drop excluded polygons, a holding hand, plant blades and
    stray specks, then fill holes."""
    H, W = m.shape
    b = m > 0.5
    for poly in cfg.get("include", []):
        img = Image.new("L", (W, H), 0)
        ImageDraw.Draw(img).polygon([(x * W, y * H) for x, y in poly], fill=255)
        b |= np.asarray(img) > 0
    for poly in cfg.get("exclude", []):
        img = Image.new("L", (W, H), 0)
        ImageDraw.Draw(img).polygon([(x * W, y * H) for x, y in poly], fill=255)
        b &= np.asarray(img) == 0
    if cfg.get("skin_out") and rgb is not None:
        # Skin and a dark watch strap inside the given [x0, y0, x1, y1] box.
        x0, y0, x1, y1 = cfg["skin_out"]
        ycc = cv2.cvtColor((rgb * 255).astype(np.uint8), cv2.COLOR_RGB2YCrCb).astype(np.int16)
        hsv = cv2.cvtColor((rgb * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.int16)
        skin = (ycc[..., 1] > 135) & (ycc[..., 1] < 165) & (ycc[..., 2] > 95) & (ycc[..., 2] < 130) & (hsv[..., 1] < 95)
        strap = (hsv[..., 2] < 70) & (hsv[..., 1] < 90) & (hsv[..., 0] > 95) & (hsv[..., 0] < 130)
        box = np.zeros_like(b)
        box[int(y0 * H) : int(y1 * H), int(x0 * W) : int(x1 * W)] = True
        cut = (skin | strap) & box
        cut = cv2.morphologyEx(cut.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
        b &= ~cut
    if cfg.get("green_out") and rgb is not None:
        # Grass crossing the animal: cut it out, bridge the gaps, and inpaint
        # the photo underneath so the skin continues.
        hsv = cv2.cvtColor((rgb * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
        green = (hsv[..., 0] >= 28) & (hsv[..., 0] <= 90) & (hsv[..., 1] >= 55)
        green = cv2.dilate(green.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        b &= ~green
        k = max(3, int(0.03 * W)) | 1
        b = cv2.morphologyEx(b.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) > 0
        b = cv2.morphologyEx(b.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
        holes = (green & b).astype(np.uint8) * 255
        fixed = cv2.inpaint((rgb * 255).astype(np.uint8), holes, max(5, int(0.01 * W)), cv2.INPAINT_TELEA)
        rgb[...] = fixed.astype(np.float32) / 255.0
    lab, n = ndimage.label(b)
    if n > 1:
        sizes = ndimage.sum(b, lab, range(1, n + 1))
        b = np.isin(lab, 1 + np.where(sizes >= 0.15 * sizes.max())[0])
    b = ndimage.binary_fill_holes(b)
    return cv2.GaussianBlur(b.astype(np.float32), (0, 0), 1.0)


def sky_mask(rgb, fade=0.35, seed=4, clouds=False, base=None):
    """Mountains: land below a smoothed ridge line. Sky is the blue (optionally
    cloud) region touching the top edge; the bottom dissolves raggedly, either
    `fade` below the ridge (follows its shape) or at a level `base` (0-1 of the
    image height) so the foot of a tall peak isn't scooped out."""
    hsv = cv2.cvtColor((rgb * 255).astype(np.uint8), cv2.COLOR_RGB2HSV)
    h, s, v = hsv[..., 0].astype(np.int16), hsv[..., 1].astype(np.int16), hsv[..., 2].astype(np.int16)
    sky = (h > 88) & (h < 135) & (s > 45) & (v > 70)
    if clouds:
        sky |= (s < 40) & (v > 190)
    lab, _ = ndimage.label(sky)
    top = np.unique(lab[0][lab[0] > 0])
    sky = np.isin(lab, top)
    H, W = sky.shape
    land0 = ~sky
    ridge = np.where(land0.any(axis=0), np.argmax(land0, axis=0), H - 1).astype(np.float32)
    ridge = ndimage.median_filter(ridge, size=max(3, int(0.012 * W)) | 1, mode="nearest")
    ridge = ndimage.uniform_filter1d(ridge, size=3, mode="nearest")
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    land = np.clip(yy - ridge[None, :] + 0.5, 0, 1)
    depth = (yy - ridge[None, :]) / H
    rng = np.random.default_rng(seed)
    n = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 0.03 * W)
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    if base is not None:
        keep = np.clip((base - yy / H + 0.2 * (n - 0.5)) / 0.07, 0, 1)
    else:
        keep = np.clip((fade - depth + 0.2 * (n - 0.5)) / 0.07, 0, 1)
    edge = np.clip(np.minimum(xx, W - 1 - xx) / (0.06 * W) + 0.5 * (n - 0.5), 0, 1)
    return land * keep * edge, land


def poly_mask(shape, polys):
    """Hand-drawn fallback when the cutout fails: polygons in 0-1 coords."""
    H, W = shape
    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    for poly in polys:
        d.polygon([(x * W, y * H) for x, y in poly], fill=255)
    return np.asarray(img).astype(np.float32) / 255.0


def subject_mask(cfg, rgb, key):
    """Returns (mask, land): land is set for mountains (sky mask, or a traced
    `skyline`), so the ridge gets a crisp outline while the base dissolves."""
    if cfg.get("mask") == "sky":
        return sky_mask(rgb, cfg.get("fade", 0.35), clouds=cfg.get("clouds", False), base=cfg.get("base"))
    if "skyline" in cfg:
        m, land = skyline_mask(
            rgb.shape[:2], cfg["skyline"], cfg.get("base", 0.85), curve=cfg.get("curve", 0.0), sides=cfg.get("sides", 0.06)
        )
        if cfg.get("ground_out"):
            m = m * (1 - ground_out_mask(rgb, cfg["ground_out"]))
        return m, land
    if cfg.get("mask") == "green":
        return green_mask(rgb, cfg), None
    if cfg.get("mask") == "grabcut":
        return grabcut_mask(rgb, cfg, key), None
    if cfg.get("mask") == "darkest":
        return darkest_mask(rgb, cfg), None
    raw = poly_mask(rgb.shape[:2], cfg["polygon"]) if "polygon" in cfg else cutout(rgb, key)
    return clean_mask(raw, cfg, rgb), None


def green_mask(rgb, cfg):
    """Plants against forest litter, where rembg sees one texture: the green
    (and pale, lit) leaves by colour, small gaps between leaflets closed, the
    gaps between fronds left open so each keeps its outline. Polygons in
    `exclude` take out anything else green. `v_min` and `h_max` reach into
    shade and blue-green, for dark fronds against red litter."""
    hsv = cv2.cvtColor(cv2.GaussianBlur((rgb * 255).astype(np.uint8), (3, 3), 0), cv2.COLOR_RGB2HSV).astype(np.int16)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    h_max = cfg.get("h_max", 90)
    g = ((h >= 28) & (h <= h_max) & (s >= 45) & (v >= cfg.get("v_min", 60))) | (
        (h >= 25) & (h <= max(100, h_max)) & (v >= 140) & (s >= 12)
    )
    g = cv2.morphologyEx(g.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    g = cv2.morphologyEx(g, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))) > 0
    H, W = g.shape
    for poly in cfg.get("exclude", []):
        g &= poly_mask((H, W), [poly]) < 0.5
    lab, n = ndimage.label(g)
    if n > 1:
        sizes = ndimage.sum(g, lab, range(1, n + 1))
        g = np.isin(lab, 1 + np.where(sizes >= cfg.get("keep", 0.02) * sizes.max())[0])
    return cv2.GaussianBlur(g.astype(np.float32), (0, 0), 1.0)


def darkest_mask(rgb, cfg):
    """Branches against a bright canopy: the darkest `darkest` percent of the
    crop. `ragged` ({"bottom": 0.45, "right": 0.3}, shares of the crop) frays
    those edges with noise, so a limb cut from a bigger photo ends in hanging
    moss instead of the crop's straight line."""
    L = cv2.GaussianBlur(luminance(rgb), (0, 0), 1.2)
    m = (L < np.percentile(L, cfg.get("darkest", 45))).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    H, W = m.shape
    ramp = np.ones((H, W), np.float32)
    ys = np.arange(H, dtype=np.float32)[:, None] / H
    xs = np.arange(W, dtype=np.float32)[None, :] / W
    for side, t in (cfg.get("ragged") or {}).items():
        d = {"top": ys, "bottom": 1 - ys, "left": xs, "right": 1 - xs}[side]
        ramp = np.minimum(ramp, np.clip(d / t, 0, 1))
    if cfg.get("ragged"):
        noise = cv2.GaussianBlur(np.random.default_rng(7).random((H, W), dtype=np.float32), (0, 0), 0.012 * W)
        noise = (noise - noise.min()) / (noise.max() - noise.min() + 1e-6)
        m = m * (ramp > noise)
    return cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.0)


def grabcut_mask(rgb, cfg, key):
    """A trunk against more trunks: OpenCV GrabCut, seeded with the crop as
    the box and `core`, a line of 0-1 points (of the crop) down the middle of
    the subject, as certain foreground. Cached like the rembg cutouts."""
    cache = CACHE / "masks" / f"{key}-grabcut-{hashlib.sha1(json.dumps(cfg['core']).encode()).hexdigest()[:8]}.png"
    if cache.exists():
        m = np.asarray(Image.open(cache).convert("L")).astype(np.float32) / 255.0
        if m.shape == rgb.shape[:2]:
            return cv2.GaussianBlur(m, (0, 0), 1.0)
    H, W = rgb.shape[:2]
    k = min(1.0, 1400 / max(H, W))
    small = cv2.resize((rgb * 255).astype(np.uint8), (int(W * k), int(H * k)), interpolation=cv2.INTER_AREA)
    h, w = small.shape[:2]
    m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    b = max(2, int(0.02 * w))
    m[:, :b] = m[:, -b:] = cv2.GC_BGD
    pts = np.array([(int(x * w), int(y * h)) for x, y in cfg["core"]])
    cv2.polylines(m, [pts], False, cv2.GC_FGD, max(3, int(cfg.get("core_width", 0.08) * w)))
    bg, fg = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(cv2.cvtColor(small, cv2.COLOR_RGB2BGR), m, None, bg, fg, 6, cv2.GC_INIT_WITH_MASK)
    out = ((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD)).astype(np.uint8)
    lab, n = ndimage.label(out)
    if n > 1:
        out = lab == 1 + int(np.argmax(ndimage.sum(out, lab, range(1, n + 1))))
    out = ndimage.binary_fill_holes(out)
    out = cv2.resize(out.astype(np.uint8) * 255, (W, H), interpolation=cv2.INTER_LINEAR)
    cache.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(out).save(cache)
    return cv2.GaussianBlur(out.astype(np.float32) / 255.0, (0, 0), 1.0)


def ground_out_mask(rgb, opts):
    """Open ground in front of a mountain (a bright green meadow) to leave out,
    so the plate is the peak and its forest with the treeline as a toothed
    lower edge. opts: {"below": y0, "hue": [h0, h1], "s_min": s, "v_min": v}
    in OpenCV HSV, with y0 as a 0-1 fraction of the image height."""
    H, W = rgb.shape[:2]
    hsv = cv2.cvtColor((np.clip(rgb, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
    h, s, v = (cv2.GaussianBlur(hsv[..., i], (0, 0), 3) for i in range(3))
    h0, h1 = opts.get("hue", [22, 45])
    g = (h >= h0) & (h <= h1) & (s >= opts.get("s_min", 60)) & (v >= opts.get("v_min", 70))
    g &= (np.arange(H)[:, None] > opts.get("below", 0.6) * H)
    lab, n = ndimage.label(g)
    if n:
        sizes = ndimage.sum(g, lab, range(1, n + 1))
        g = np.isin(lab, 1 + np.where(sizes >= 0.01 * H * W)[0])
    g = cv2.morphologyEx(g.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)) > 0
    # Everything below the meadow's top edge goes, including small trees
    # standing in it, so the lower edge is the forest's own treeline.
    top = np.where(g.any(axis=0), np.argmax(g, axis=0), H).astype(np.float32)
    top = ndimage.minimum_filter1d(top, size=max(3, int(0.004 * W)) | 1, mode="nearest")
    if "teeth" in opts:
        # A lone tree out in the meadow hangs below the forest like a drip:
        # nothing may reach more than `teeth` (0-1 of the height) below the
        # treeline across a `bridge`-wide stretch (0-1 of the width).
        k = max(3, int(opts.get("bridge", 0.1) * W)) | 1
        top = np.minimum(top, ndimage.grey_opening(top, size=k, mode="nearest") + opts["teeth"] * H)
    # Tree bases are soft, not a ruled line: dissolve the forest's foot over a
    # short band with the same ragged noise as the other plate edges.
    rng = np.random.default_rng(opts.get("seed", 6))
    n = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 0.01 * W)
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    band = opts.get("soft", 0.06) * H
    depth = (np.arange(H)[:, None] - (top[None, :] - band)) / band
    out = np.clip(depth + 0.6 * (n - 0.5), 0, 1)
    return out


def skyline_mask(shape, skyline, base=0.85, seed=4, curve=0.0, sides=0.06):
    """Mountains whose sky can't be told from snow by colour (shaded snow and
    sky share a hue): land below a hand-traced `skyline` ([[x, y], ...] left to
    right), dissolving raggedly at the level `base`, with soft side edges
    `sides` wide (0-1 of the width). `curve` raises the fade line toward the
    sides (a dome centred under the summit), so the lower corners dissolve and
    the shape reads as a peak instead of a block with vertical walls."""
    H, W = shape
    xs = np.array([p[0] for p in skyline]) * (W - 1)
    ys = np.array([p[1] for p in skyline]) * H
    ridge = np.interp(np.arange(W), xs, ys).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    land = np.clip(yy - ridge[None, :] + 0.5, 0, 1)
    rng = np.random.default_rng(seed)
    n = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 0.03 * W)
    n = (n - n.min()) / (n.max() - n.min() + 1e-6)
    cx = float(np.argmin(ridge)) / (W - 1)
    xn = (xx / (W - 1) - cx) / max(cx, 1 - cx)
    level = base - curve * xn**2
    keep = np.clip((level - yy / H + 0.2 * (n - 0.5)) / 0.07, 0, 1)
    edge = np.clip(np.minimum(xx, W - 1 - xx) / (sides * W) + 0.5 * (n - 0.5), 0, 1)
    return land * keep * edge, land


# ----------------------------------------------------------------- framing
def tilt(arrs, mask, deg, replicate=None):
    """Rotate the cut-out subject to pose it; positive turns it counter-clockwise
    on screen (raises its right side). Runs after masking, so exclude, include
    and inpaint polygons still match the photo."""
    h, w = mask.shape
    M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    c, s = abs(M[0, 0]), abs(M[0, 1])
    nw, nh = int(h * s + w * c), int(h * c + w * s)
    M[0, 2] += nw / 2 - w / 2
    M[1, 2] += nh / 2 - h / 2
    out = []
    for i, a in enumerate(arrs):
        rep = replicate[i] if replicate is not None else a.ndim == 3
        border = cv2.BORDER_REPLICATE if rep else cv2.BORDER_CONSTANT
        out.append(cv2.warpAffine(a, M, (nw, nh), flags=cv2.INTER_LINEAR, borderMode=border, borderValue=0))
    return out


def tilt_keep_level(rgb, m, deg, parts):
    """Tilt the subject, but turn the listed `parts` (feet) back to their
    photographed angle so toes stay flat on the ground instead of tipping
    with the body. Each part is {"poly": [...], "pivot": [x, y]} in photo
    coordinates; the pivot (the ankle) stays attached to the tilted leg."""
    h, w = m.shape
    rgb_t, m_t = tilt([rgb, m], m, deg)
    M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    c, s = abs(M[0, 0]), abs(M[0, 1])
    nw, nh = int(h * s + w * c), int(h * c + w * s)
    M[0, 2] += nw / 2 - w / 2
    M[1, 2] += nh / 2 - h / 2
    for part in parts:
        px, py = part["pivot"][0] * w, part["pivot"][1] * h
        qx, qy = M @ np.array([px, py, 1.0])
        # Translate only: the part keeps its photo orientation, pinned at the
        # pivot's tilted position.
        T = np.float32([[1, 0, qx - px], [0, 1, qy - py]])
        sel = poly_mask((h, w), [part["poly"]]) * (m > 0.5)
        moved = cv2.warpAffine(sel, T, (nw, nh), flags=cv2.INTER_LINEAR, borderValue=0)
        moved_rgb = cv2.warpAffine(rgb, T, (nw, nh), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        # Remove the tipped copy of the part (slightly grown, so no faint
        # ghost of it survives at the edges), then lay the level one in.
        tipped = cv2.warpAffine(sel, M, (nw, nh), flags=cv2.INTER_LINEAR, borderValue=0)
        tipped = cv2.dilate((tipped > 0.05).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(np.float32)
        m_t = m_t * (1 - tipped)
        a = cv2.GaussianBlur(moved, (0, 0), 1.0)[..., None]
        rgb_t = rgb_t * (1 - a) + moved_rgb * a
        m_t = np.maximum(m_t, cv2.GaussianBlur((moved > 0.5).astype(np.float32), (0, 0), 1.0))
        # Smooth the ankle where the level foot meets the tilted leg: a small
        # closing around the pivot fills the notch between the two.
        r = max(3, int(0.012 * max(w, h)))
        zone = np.zeros((nh, nw), np.float32)
        cv2.circle(zone, (int(qx), int(qy)), 2 * r, 1.0, -1)
        closed = cv2.morphologyEx((m_t > 0.5).astype(np.uint8), cv2.MORPH_CLOSE,
                                  cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))).astype(np.float32)
        m_t = np.maximum(m_t, closed * zone)
    return rgb_t, m_t


def place(arrs, mask, W, H, fill=(0.8, 0.7), cy=0.45, replicate=None, fit=0.5):
    """Scale the subject's bounding box to the same share of every plate. The
    box is where `mask` > `fit`; lower it for wide dissolving edges, so the
    fade fits on the plate instead of being cut off by it."""
    ys, xs = np.where(mask > fit)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    k = min(fill[0] * W / (x1 - x0 + 1), fill[1] * H / (y1 - y0 + 1))
    out = []
    for i, a in enumerate(arrs):
        h, w = a.shape[:2]
        interp = cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC
        r = cv2.resize(a, (max(1, round(w * k)), max(1, round(h * k))), interpolation=interp)
        dx = round(W / 2 - k * (x0 + x1) / 2)
        dy = round(cy * H - k * (y0 + y1) / 2)
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        rep = replicate[i] if replicate is not None else a.ndim == 3
        border = cv2.BORDER_REPLICATE if rep else cv2.BORDER_CONSTANT
        out.append(cv2.warpAffine(r, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=border, borderValue=0))
    return out


# ----------------------------------------------------------------- tone
def luminance(rgb):
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def lightness(rgb, overrides=None, mode="luma"):
    """Luminance, with hue windows pulled to a set tone. Bright colours (an
    orange bill, a green frog) otherwise turn into the wrong grey."""
    # "value" (brightest channel) reads blue-shadowed snow as snow, where
    # luminance would print it as dark as rock.
    L = rgb.max(axis=-1) if mode == "value" else luminance(rgb)
    if overrides:
        hsv = cv2.cvtColor((np.clip(rgb, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
        for h0, h1, smin, vmin, value in overrides:
            hard = (hsv[..., 0] >= h0) & (hsv[..., 0] <= h1) & (hsv[..., 1] >= smin) & (hsv[..., 2] >= vmin)
            if not hard.any():
                continue
            med = float(np.median(L[hard]))
            sel = cv2.GaussianBlur(hard.astype(np.float32), (0, 0), 1.0)
            L = L * (1 - sel) + np.clip(value + 1.1 * (L - med), 0, 1) * sel
    return L


def smooth(L, passes=3, d=9, sc=0.1, ss=4.0):
    """Edge-preserving flattening: photographic noise becomes drawable tone."""
    out = L.astype(np.float32)
    for _ in range(passes):
        out = cv2.bilateralFilter(out, d, sc, ss)
    return out


def darkness(L, region, invert, p=(2, 98), t0=0.12, t1=0.92, gamma=1.0, detail=0.18, edge=0.4, clahe=2.0, cap=0.8, lohi=None, passes=3):
    """Darkness -> dot density. Percentile normalisation inside the subject
    gives every plate the same full tonal range; a CLAHE mix brings out form
    inside very dark or very light animals; a DoG term firms up contours."""
    vals = L[region]
    if lohi is not None:
        lo, hi = lohi
    else:
        lo, hi = np.percentile(vals, p) if vals.size else (0.0, 1.0)
    Ln = np.clip((L - lo) / max(hi - lo, 1e-3), 0, 1)
    if invert:
        Ln = 1 - Ln
    base = smooth(Ln, passes=passes)
    if clahe:
        H, W = L.shape
        tiles = (max(2, W // 140), max(2, H // 140))
        base = cv2.createCLAHE(clipLimit=clahe, tileGridSize=tiles).apply((base * 255).astype(np.uint8)).astype(np.float32) / 255.0
        base = 0.55 * base + 0.45 * smooth(Ln, passes=passes)
    fine = Ln - cv2.GaussianBlur(Ln, (0, 0), 1.6)
    mix = np.clip(base + detail * fine, 0, 1)
    d = 1 - mix
    rho = np.clip((d - t0) / (t1 - t0), 0, 1) ** gamma
    dog = cv2.GaussianBlur(base, (0, 0), 2.4) - cv2.GaussianBlur(base, (0, 0), 0.9)
    rho = rho + edge * np.clip(dog * 5.0, 0, 1)
    return np.clip(rho, 0, cap)


def rim(mask, width=1.4):
    m = (mask > 0.5).astype(np.uint8)
    dist = cv2.distanceTransform(m, cv2.DIST_L2, 3)
    return np.exp(-dist / width) * m


# ----------------------------------------------------------------- liberties
def stones(mask, dark, seed=7, spread=1.25, count=11, ground_at=None, halo=False, ground=1.0):
    """Specimen-plate ground: a loose bed of stones with dotted outlines, lit
    from the upper left, gravel between them, and the animal's cast shadow.
    The bed fades out irregularly, like the edge of a pen drawing."""
    H, W = mask.shape
    rng = np.random.default_rng(seed)
    ys, xs = np.where(mask > 0.5)
    x0, x1 = xs.min(), xs.max()
    y1 = np.percentile(ys, 99.6)
    if ground_at:
        y1 = ys.min() + ground_at * (y1 - ys.min())
    cx, bw = (x0 + x1) / 2, x1 - x0
    rx, ry = 0.5 * spread * bw, 0.085 * H
    by = y1 + 0.012 * H
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    centers = []
    tries = 0
    while len(centers) < count and tries < 4000:
        tries += 1
        u, v = rng.uniform(-1, 1), rng.uniform(-1, 1)
        if u * u + v * v > 1:
            continue
        x, y = cx + u * rx, by + v * ry
        r = rng.uniform(0.018, 0.042) * W * (1 - 0.45 * abs(u))
        if all(np.hypot(x - a, (y - b) * 1.7) > 0.92 * (r + rr) for a, b, rr in centers):
            centers.append((x, y, r))

    rho = np.zeros((H, W), np.float32)
    stone_any = np.zeros((H, W), bool)
    lx, ly, lz = -0.55, -0.6, 0.58
    for x, y, r in sorted(centers, key=lambda c: c[1]):
        asp = rng.uniform(1.4, 2.0)
        ph = rng.uniform(0, 2 * np.pi, 3)
        dx, dy = xx - x, (yy - y) * asp
        th = np.arctan2(dy, dx)
        rr = np.hypot(dx, dy)
        edge_r = r * (1 + 0.1 * np.cos(th + ph[0]) + 0.07 * np.cos(2 * th + ph[1]) + 0.05 * np.cos(3 * th + ph[2]))
        q = rr / edge_r
        inside = q < 1
        nz = np.sqrt(np.clip(1 - q**2, 0, 1))
        nx, ny = dx / np.maximum(edge_r, 1e-3), dy / np.maximum(edge_r, 1e-3)
        lam = np.clip(nx * lx + ny * ly + nz * lz, 0, 1)
        tone = (0.05 + 0.32 * lam**1.2) if dark else (0.06 + 0.42 * (1 - lam) ** 1.4)
        speck = rng.random((H, W)) < 0.012
        tone = tone + 0.25 * speck
        outline = np.exp(-np.clip((1 - q) * edge_r, 0, None) / 1.3) * inside
        st = np.maximum(tone, 0.62 * outline)
        rho = np.where(inside, st, rho)
        stone_any |= inside

    env = 1 - (((xx - cx) / (rx * 1.15)) ** 2 + ((yy - by) / (ry * 1.5)) ** 2)
    big = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 0.03 * W)
    big = (big - big.min()) / (big.max() - big.min() + 1e-6)
    env = np.clip((env + 0.55 * (big - 0.5)) * 2.2, 0, 1)

    fine = cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 1.5)
    fine = (fine - fine.min()) / (fine.max() - fine.min() + 1e-6)
    rho = rho + (0.05 + 0.13 * fine) * (~stone_any)

    sil = (mask > 0.5).astype(np.float32)
    shadow = cv2.GaussianBlur(sil, (0, 0), 0.012 * W)
    shadow = np.roll(np.roll(shadow, int(0.022 * H), axis=0), int(0.02 * W), axis=1)
    sh = np.clip(1 - (((xx - cx - 0.03 * W) / (0.42 * bw)) ** 2 + ((yy - by) / (0.035 * H)) ** 2), 0, 1) ** 0.8
    shadow = np.clip(np.maximum(shadow * (yy > y1 - 0.06 * H), sh), 0, 1)
    if dark:
        rho = rho * (1 - 0.9 * shadow)
    else:
        rho = rho + 0.45 * ground * shadow
    out = np.clip(rho * env * ground, 0, 0.82) * (1 - np.clip(mask * 1.6, 0, 1))
    if halo:
        # A clear gap of paper around the subject, so toes stay readable
        # against the gravel instead of merging into it.
        ring = cv2.dilate((mask > 0.5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(np.float32)
        out = out * (1 - 0.85 * cv2.GaussianBlur(ring, (0, 0), 2.0))
    return out


def bubbles(mask, dark, seed=9):
    """A rising column of dotted bubbles in front of a fish's mouth."""
    H, W = mask.shape
    ys, xs = np.where(mask > 0.5)
    x1 = xs.max()
    head = xs > x1 - 0.12 * (xs.max() - xs.min())
    my = ys[head].mean()
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    rng = np.random.default_rng(seed)
    out = np.zeros((H, W), np.float32)
    x, y = x1 + 0.03 * W, my - 0.06 * H
    r = 0.022 * W
    for _ in range(6):
        d = np.hypot(xx - x, yy - y)
        ring = np.exp(-np.abs(d - r) / 1.1)
        glint = np.exp(-np.hypot(xx - (x - 0.35 * r), yy - (y - 0.35 * r)) / (0.18 * r))
        body = 0.07 * (d < r)
        b = np.maximum(ring * 0.75, body)
        b = b * (1 - np.clip(glint * 1.4, 0, 1)) if not dark else np.maximum(b, 0.6 * glint)
        out = np.maximum(out, b * (d < r + 3))
        y -= r * rng.uniform(2.3, 2.9)
        x += rng.uniform(-0.6, 0.9) * r
        r *= rng.uniform(0.72, 0.86)
        if y < 0.06 * H:
            break
    return out


# ----------------------------------------------------------------- fields
def similarity_from_pairs(src, dst):
    """2x3 similarity transform (rotate, scale, move) that maps two source
    points exactly onto two target points."""
    (x1, y1), (x2, y2) = src
    (u1, v1), (u2, v2) = dst
    z = complex(u2 - u1, v2 - v1) / complex(x2 - x1, y2 - y1)
    t = complex(u1, v1) - z * complex(x1, y1)
    return np.float32([[z.real, -z.imag, t.real], [z.imag, z.real, t.imag]])


def graft(rgb, m, cfg, src_mask=None):
    """Copy a clear part of the animal onto a spot the photo didn't show well,
    e.g. the sharp front leg onto the hip as the blurred hind leg. Each graft
    gives a `from` polygon and two point pairs (`src` -> `dst`, e.g. shoulder
    and toes -> hip and hind foot) that set the move, turn and scale. Parts
    are cut from `src_mask` (the raw cutout), so a limb can be excluded from
    its old place and still be grafted somewhere else."""
    H, W = m.shape
    base = m if src_mask is None else src_mask
    src_rgb = rgb.copy()
    for g in cfg.get("graft", []):
        part = poly_mask((H, W), [g["from"]]) * (base > 0.5)
        M = similarity_from_pairs([(x * W, y * H) for x, y in g["src"]], [(x * W, y * H) for x, y in g["dst"]])
        moved = cv2.warpAffine(part, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
        moved_rgb = cv2.warpAffine(src_rgb, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
        alpha = cv2.GaussianBlur(moved, (0, 0), g.get("feather", 0.004) * W)[..., None]
        rgb = rgb * (1 - alpha) + moved_rgb * alpha
        m = np.maximum(m, cv2.GaussianBlur((moved > 0.5).astype(np.float32), (0, 0), 1.0))
    return rgb, m


def retouch(rgb, m, cfg, key=None):
    """Photo fixes after the cutout, in polygon (photo) coordinates: paint out
    clutter, graft parts, lift shadows."""
    src_mask = None
    if cfg.get("graft") and key and "polygon" not in cfg and "skyline" not in cfg and cfg.get("mask") != "sky":
        src_mask = cutout(rgb, key)  # cached; must see the photo before inpaint
    rgb = inpaint_regions(rgb, cfg)
    if cfg.get("graft"):
        rgb, m = graft(rgb, m, cfg, src_mask)
    if cfg.get("lift"):
        # Brighten shadowed areas (a face turned from the light) that would
        # otherwise print as a dark patch: [[polygon, amount], ...].
        hh, ww = rgb.shape[:2]
        for poly, amount in cfg["lift"]:
            w8 = cv2.GaussianBlur(poly_mask((hh, ww), [poly]), (0, 0), 0.03 * ww)[..., None]
            rgb = np.clip(rgb + amount * w8 * (1 - rgb), 0, 1)
    return rgb, m


def stretch(arrs, k):
    """Vertical exaggeration (k > 1 makes it taller), the illustrator's trick
    for making a broad peak read as a peak."""
    h, w = arrs[0].shape[:2]
    nh = max(1, int(round(h * k)))
    return [cv2.resize(a, (w, nh), interpolation=cv2.INTER_CUBIC if a.ndim == 3 else cv2.INTER_LINEAR) for a in arrs]


def inpaint_regions(rgb, cfg):
    """Paint out small things lying across the animal (a pine needle, a leaf)
    so its skin continues underneath. Runs after the cutout, on the photo."""
    if not cfg.get("inpaint"):
        return rgb
    hh, ww = rgb.shape[:2]
    holes = (poly_mask((hh, ww), cfg["inpaint"]) > 0.5).astype(np.uint8) * 255
    fixed = cv2.inpaint((rgb * 255).astype(np.uint8), holes, max(5, int(0.01 * ww)), cv2.INPAINT_TELEA)
    return fixed.astype(np.float32) / 255.0


def subject_field(cfg, W, H, dark):
    rgb, key = source_rgb(cfg)
    m, land = subject_mask(cfg, rgb, key)
    rgb, m = retouch(rgb, m, cfg, key)
    if cfg.get("stretch"):
        if land is not None:
            rgb, m, land = stretch([rgb, m, land], cfg["stretch"])
        else:
            rgb, m = stretch([rgb, m], cfg["stretch"])
    if cfg.get("tilt") and land is None:
        if cfg.get("keep_level"):
            rgb, m = tilt_keep_level(rgb, m, cfg["tilt"], cfg["keep_level"])
        else:
            rgb, m = tilt([rgb, m], m, cfg["tilt"])
    fit = cfg.get("fit", 0.5)
    if land is not None:
        rgb_p, m_p, land_p = place(
            [rgb, m, land], m, W, H, cfg.get("fill", (0.8, 0.7)), cfg.get("cy", 0.45), replicate=[True, False, True], fit=fit
        )
        outline_src = land_p
    else:
        rgb_p, m_p = place([rgb, m], m, W, H, cfg.get("fill", (0.8, 0.7)), cfg.get("cy", 0.45), fit=fit)
        outline_src = m_p
    m_p = np.clip(m_p, 0, 1)
    L = lightness(rgb_p, cfg.get("tone"), cfg.get("lum", "luma"))
    if cfg.get("simplify"):
        # Median filter at plate scale: merges small specks (rock outcrops in
        # snow) into larger masses so texture doesn't read as gravel.
        k = int(cfg["simplify"]) | 1
        L = cv2.medianBlur((np.clip(L, 0, 1) * 255).astype(np.uint8), k).astype(np.float32) / 255.0
    mountain = cfg.get("mask") == "sky" or "skyline" in cfg
    inside = m_p > (0.15 if mountain else 0.5)
    lohi = None
    if cfg.get("despecular"):
        # Flash glare on wet skin: low-saturation highlights pulled toward the
        # median skin tone, keeping a hint of sheen. Normalise against the
        # original range, or the fix gets stretched straight back to white.
        lohi = tuple(np.percentile(L[inside], (2, 98)))
        hsv = cv2.cvtColor((np.clip(rgb_p, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
        cap_v = np.percentile(L[inside], cfg["despecular"])
        med = float(np.median(L[inside]))
        glare = ((L > cap_v) | ((hsv[..., 1] < 70) & (L > med))) & inside
        glare = cv2.dilate(glare.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
        hot = cv2.GaussianBlur(glare, (0, 0), 2.0)
        L = L * (1 - hot) + (med + 0.35 * (np.minimum(L, cap_v) - med)) * hot
    # A pale line on dark ground (a road up a hillside) is what the drawing
    # is about, and scratchboard would bury it in dots of its own.
    rho = darkness(L, inside, dark and not cfg.get("keep_tone"), lohi=lohi, passes=cfg.get("passes", 3), detail=cfg.get("detail", 0.18),
                   clahe=cfg.get("clahe", 2.0), cap=cfg.get("cap", 0.8), edge=cfg.get("edge", 0.4))
    thin = None
    if cfg.get("trees") and not dark:
        # A dark forest prints as one solid mass on paper. Open light gaps
        # between the spruce crowns: a horizontal top-hat on the inverted
        # image finds narrow dark verticals (trunks and crowns), and ink is
        # kept there and thinned between them. Only below `trees["below"]`
        # (0-1 of the plate height).
        t = cfg["trees"]
        inv = (np.clip(1 - cv2.GaussianBlur(L, (0, 0), 0.8), 0, 1) * 255).astype(np.uint8)
        k = cv2.getStructuringElement(cv2.MORPH_RECT, (max(5, int(t.get("width", 0.012) * W)) | 1, 1))
        crowns = cv2.morphologyEx(inv, cv2.MORPH_TOPHAT, k).astype(np.float32) / 255.0
        crowns = np.clip(crowns / max(float(np.percentile(crowns[inside], 97)), 1e-3), 0, 1)
        zone = (np.arange(H)[:, None] >= t.get("below", 0.0) * H).astype(np.float32)
        zone = cv2.GaussianBlur(zone * (rho > 0.25), (0, 0), 3.0)
        keep = t.get("gap", 0.35) + (1 - t.get("gap", 0.35)) * crowns
        rho = rho * (1 - zone) + rho * keep * zone
        if t.get("fade"):
            # The forest thins downhill, so the peak stays the darkest mass
            # and the foot dissolves like the stone beds under the animals.
            # Applied after the weight solve, which would darken the peak.
            y0, y1 = t.get("below", 0.0) * H, float(np.where(inside)[0].max())
            thin = 1 - t["fade"] * np.clip((np.arange(H)[:, None] - y0) / max(y1 - y0, 1.0), 0, 1)
    if cfg.get("levels"):
        # Flatten tone into a few broad bands, the way an illustrator stipples
        # planes (lit face, shaded face, rock) instead of every photo detail.
        n_lv = int(cfg["levels"])
        top = float(rho.max()) or 1.0
        q = np.round(rho / top * (n_lv - 1)) / (n_lv - 1) * top
        rho = cv2.GaussianBlur(q.astype(np.float32), (0, 0), cfg.get("level_soft", 1.5))
    # Same visual weight for every plate: solve a gamma so the mean density
    # inside the subject hits the target.
    target = cfg.get("weight", 0.46 if not dark else 0.34)
    vals = rho[inside]
    lo_g, hi_g = 0.25, 4.0
    for _ in range(30):
        g = (lo_g * hi_g) ** 0.5
        if np.mean(vals**g) > target:
            lo_g = g
        else:
            hi_g = g
    rho = (rho**g) * m_p
    if thin is not None:
        rho = rho * thin
    if cfg.get("features"):
        # Very dark, small features (eyes, nostrils, mouth line) stay solid.
        thr = np.percentile(L[inside], cfg["features"])
        feat = (L < thr) & inside
        feat = cv2.morphologyEx(feat.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)).astype(np.float32)
        soft = cv2.GaussianBlur(feat, (0, 0), 0.8)
        rho = np.maximum(rho, 0.86 * soft) if not dark else rho * (1 - 0.9 * soft)
    if cfg.get("floor"):
        rho = np.maximum(rho, cfg["floor"] * m_p)
    if cfg.get("floor_light") and not dark:
        # Pale animals need more ink in light mode than in dark mode, where
        # the same pale skin already prints as dense light dots.
        rho = np.maximum(rho, cfg["floor_light"] * m_p)
    rim_k = cfg.get("rim", 0.58) * (0.83 if dark else 1.0)
    rho = np.maximum(rho, rim_k * rim(outline_src, cfg.get("rim_width", 1.2)) * np.clip(m_p * 1.5, 0, 1))
    if cfg.get("fade_top"):
        # After the outline, so a trunk's top dissolves with no edge left.
        rho = rho * fade_top(H, cfg["fade_top"])
    if cfg.get("stones"):
        rho = rho + stones(m_p, dark, ground_at=cfg.get("ground_at"), halo=cfg.get("clear_feet", False),
                           ground=cfg.get("ground_light", 1.0) if not dark else 1.0)
    if cfg.get("bubbles"):
        rho = np.maximum(rho, bubbles(m_p, dark))
    return np.clip(rho, 0, 0.9).astype(np.float32)


# ----------------------------------------------------------------- drives
def prop_cut(cfg):
    """A prop's cut-out after the same retouching and stretch its drawing gets."""
    rgb, key = source_rgb(cfg)
    m, _ = subject_mask(cfg, rgb, key)
    rgb, m = retouch(rgb, m, cfg, key)
    if cfg.get("stretch"):
        (m,) = stretch([m], cfg["stretch"])
    return m


def prop_aspect(cfg):
    """Width over height of a prop's cut-out, so each size frames it exactly."""
    m = prop_cut(cfg)
    ys, xs = np.where(m > 0.5)
    return (xs.max() - xs.min() + 1) / (ys.max() - ys.min() + 1)


def fade_top(H, amount):
    """1 below the top `amount` of the plate, easing to 0 at its top edge: a
    trunk dissolving into the dark canopy instead of ending in a cut."""
    t = np.clip(np.arange(H, dtype=np.float32) / max(1.0, amount * H), 0, 1)
    return (t * t * (3 - 2 * t))[:, None]


def prop_mask(cfg, W, H):
    """A prop's silhouette at W x H, where the toy clears a ring of paper."""
    m = prop_cut(cfg)
    (m_p,) = place([m], m, W, H, (1.0, 1.0), 0.5)
    m_p = np.clip(m_p, 0, 1)
    if cfg.get("fade_top"):
        m_p = m_p * fade_top(H, cfg["fade_top"])
    return m_p


def land_raster(RW=2880, RH=1440):
    """The site's own coastlines (src/lib/geo-land.json) as an equirectangular
    land mask, 0-1, softened a pixel."""
    polys = json.loads((REPO / "src" / "lib" / "geo-land.json").read_text())
    raster = Image.new("L", (RW, RH), 0)
    d = ImageDraw.Draw(raster)
    for poly in polys:
        pts = [((lon + 180) / 360 * RW, (90 - lat) / 180 * RH) for lon, lat in poly]
        if len(pts) > 2:
            d.polygon(pts, fill=255)
    return cv2.GaussianBlur(np.asarray(raster).astype(np.float32) / 255.0, (0, 0), 1.0)


def day_picture(cfg):
    """A whole Earth on one day, from `src`: an equirectangular picture from
    -180 to 180 and 90 to -90 (NASA GIBS true colour). Returns three maps
    the size of the picture: its brightness, how white it is (clouds and ice,
    0-1, from the dimmest channel less any warm cast, so a bright desert
    isn't taken for cloud), and where it's black, which is polar night or a
    missing swath."""
    path = resolve_src(cfg["src"])
    rgb = np.asarray(Image.open(path).convert("RGB")).astype(np.float32) / 255.0
    black = cv2.GaussianBlur((rgb.max(axis=-1) < 0.04).astype(np.float32), (0, 0), 1.5)
    w = rgb.min(axis=-1) - 1.2 * np.clip(rgb[..., 0] - rgb[..., 2], 0, 1)
    c0, c1 = cfg.get("cloud", (0.4, 0.75))
    white = np.clip((w - c0) / (c1 - c0), 0, 1)
    return luminance(rgb), white, black


def day_tone(L, white, land, dark, cfg):
    """Dot density for one day: sea, land and cloud, as seen from space. On
    paper the dark sea takes the most ink, land less (deserts least), and
    clouds and ice are bare paper; scratchboard is the same picture lit, so
    the clouds are the dots. `sea`, `ground` and `cloud_ink` set the three.
    The densest stays near 0.6: past that the dots touch, and a scene reads a
    run of touching dots back as a grid of them (plate-dots.ts findDots)."""
    soil = np.clip((L - 0.15) / 0.5, 0, 1)
    if dark:
        sea = cfg.get("sea", 0.05)
        ground = cfg.get("ground", 0.16) + 0.22 * soil
        base = sea * (1 - land) + ground * land
        return base * (1 - white) + cfg.get("cloud_ink", 0.64) * white
    sea = cfg.get("sea", 0.6)
    ground = cfg.get("ground", 0.5) - 0.26 * soil
    base = sea * (1 - land) + ground * land
    return base * (1 - white) + cfg.get("cloud_ink", 0.02) * white


def night_of(lat, lon, cfg, black):
    """How much of each point (radians) the day hasn't reached, 0 to 1: black
    in the picture (polar night, a missing swath), the sun below its horizon
    (`sun`, the subsolar point [lat, lon] in degrees, with `twilight` degrees
    of soft edge), or west of where the satellite has got to (`track`, the
    longitude its orbit crosses the equator at and how far it leans west per
    degree north, as NOAA-20's ground track does going north)."""
    night = black
    sun = cfg.get("sun")
    if sun:
        sl, so = np.radians(sun[0]), np.radians(sun[1])
        up = np.sin(lat) * np.sin(sl) + np.cos(lat) * np.cos(sl) * np.cos(lon - so)
        tw = np.sin(np.radians(cfg.get("twilight", 8.0)))
        night = np.maximum(night, np.clip(0.5 - up / (2 * tw), 0, 1))
    track = cfg.get("track")
    if track:
        edge = track[0] - track[1] * np.degrees(lat)
        tw = cfg.get("twilight", 3.0)
        night = np.maximum(night, np.clip(0.5 + (edge - np.degrees(lon)) / (2 * tw), 0, 1))
    return night


def night_tone(rho, night, dark, cfg):
    """The night side thinned to a sparse sprinkle (`night_ink`), so the line
    between day and night shows."""
    level = cfg.get("night_ink", 0.05 if not dark else 0.025)
    return rho * (1 - night) + level * night


def coastline(rho, land, white, cfg):
    """`coast` strength of ink along the coasts (the site's coastlines), as
    `globe_field` draws them, faded under cloud."""
    k = cfg.get("coast", 0.0)
    if not k:
        return rho
    edge = np.clip(cv2.GaussianBlur(land, (0, 0), 0.8) - cv2.GaussianBlur(land, (0, 0), 2.5), 0, 1)
    return rho + k * edge * (1 - 0.8 * white)


def sample(maps, u, v):
    """Equirectangular maps read at pixel coordinates (u, v), wrapping round."""
    return [cv2.remap(m, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP) for m in maps]


def globe_field(cfg, W, H, dark):
    """A lit globe from the site's own coastline data (src/lib/geo-land.json),
    or, with `src`, the whole Earth on one day from an equirectangular
    picture (`day_picture`), its night side thinned (`night_of`). `pin` stands
    a map pin on it at [lat, lon], `pin_h` of the plate tall."""
    if cfg.get("src"):
        return day_globe_field(cfg, W, H, dark)
    polys = json.loads((REPO / "src" / "lib" / "geo-land.json").read_text())
    RW, RH = 2880, 1440
    raster = Image.new("L", (RW, RH), 0)
    d = ImageDraw.Draw(raster)
    for poly in polys:
        pts = [((lon + 180) / 360 * RW, (90 - lat) / 180 * RH) for lon, lat in poly]
        if len(pts) > 2:
            d.polygon(pts, fill=255)
    land = cv2.GaussianBlur(np.asarray(raster).astype(np.float32) / 255.0, (0, 0), 1.0)
    R = cfg.get("r", 0.4) * H
    cx, cy = W / 2, cfg.get("cy", 0.47) * H
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = (xx - cx) / R, -(yy - cy) / R
    r2 = x**2 + y**2
    inside = r2 <= 1
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    lat0, lon0 = np.radians(cfg.get("lat0", 22.0)), np.radians(cfg.get("lon0", -100.0))
    lat = np.arcsin(np.clip(z * np.sin(lat0) + y * np.cos(lat0), -1, 1))
    lon = lon0 + np.arctan2(x, z * np.cos(lat0) - y * np.sin(lat0))
    u = ((np.degrees(lon) + 180) % 360) / 360 * (RW - 1)
    v = (90 - np.degrees(lat)) / 180 * (RH - 1)
    Lm = cv2.remap(land, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR)
    lv = np.array([-0.5, 0.55, 0.67])
    lv /= np.linalg.norm(lv)
    shade = np.clip(x * lv[0] + y * lv[1] + z * lv[2], 0, 1)
    if dark:
        rho = (0.04 + 0.16 * shade**1.4) * (1 - Lm) + (0.25 + 0.6 * shade**0.9) * Lm
    else:
        rho = (0.05 + 0.4 * (1 - shade) ** 1.7) * (1 - Lm) + (0.5 + 0.42 * (1 - shade) ** 1.1) * Lm
    coast = np.clip(cv2.GaussianBlur(Lm, (0, 0), 0.8) - cv2.GaussianBlur(Lm, (0, 0), 2.5), 0, 1)
    rho = rho + 0.8 * coast
    rho = np.maximum(rho * inside, 0.85 * rim(inside.astype(np.float32), 1.6))
    if not dark:
        # Cast shadow on paper; none on scratchboard.
        sh = np.clip(1 - (((xx - cx) / (0.8 * R)) ** 2 + ((yy - (cy + 1.08 * R)) / (0.09 * R)) ** 2), 0, 1) ** 1.5
        rho = rho + 0.35 * sh * ~inside
    if cfg.get("pin"):
        rho = pin_on(rho, cfg, cx, cy, R, lat0, lon0, dark)
    return np.clip(rho, 0, 0.96).astype(np.float32)


def pin_on(rho, cfg, cx, cy, R, lat0, lon0, dark):
    """A map pin with its tip on the globe at `pin`: solid ink with a hole and
    a lit edge, and a ring of bare paper so it stands clear of the land."""
    H, W = rho.shape
    lat, lon = np.radians(cfg["pin"][0]), np.radians(cfg["pin"][1])
    tx = cx + R * np.cos(lat) * np.sin(lon - lon0)
    ty = cy - R * (np.cos(lat0) * np.sin(lat) - np.sin(lat0) * np.cos(lat) * np.cos(lon - lon0))
    tall = cfg.get("pin_h", 0.4) * H
    a = 0.31 * tall
    hy = ty - tall + a
    ss = 4
    # The sides run from the tip to where they just touch the round head.
    lean = np.arcsin(a / (ty - hy))
    out = [(tx, ty)] + [(tx + a * np.cos(t), hy + a * np.sin(t)) for t in np.linspace(lean, -np.pi - lean, 90)]
    big = np.zeros((H * ss, W * ss), np.uint8)
    cv2.fillPoly(big, [np.round(np.array(out) * ss).astype(np.int32)], 255)
    down = lambda m: cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    body = down(big)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    hole = np.hypot(xx - tx, yy - hy) < 0.4 * a
    gap = cv2.dilate((body > 0.5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * round(0.014 * W) + 1,) * 2)) > 0
    rho = np.where(gap, 0.0, rho)
    side = np.clip((xx - tx) / a * 0.5 + 0.5, 0, 1)
    ink = (0.95 - 0.38 * side) if dark else (0.5 + 0.46 * side)
    rho = np.where((body > 0.5) & ~hole, ink, rho)
    edge = np.maximum(rim(((body > 0.5) & ~hole).astype(np.float32), 1.5), 0)
    return np.maximum(rho, 0.92 * edge)


def rivers_field(cfg, W, H, dark, r0):
    """A river system as a map (scripts/rivers.py builds it from public-domain
    data): the basin a pale wash inside its divide, every river a line of dense
    dots that thickens downstream, and the sea a sparse tone round the mouth.
    Land outside the basin is bare paper, so the basin reads as one shape."""
    from rivers import network

    net = network(cfg)
    k = W / 880
    ss = 2
    big = (W * ss, H * ss)

    def poly(rings):
        m = np.zeros(big[::-1], np.uint8)
        for ring in rings:
            cv2.fillPoly(m, [np.round(np.asarray(ring) * k * ss).astype(np.int32)], 255)
        return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

    basin = poly(net["basin"])
    sea = poly(net["sea"])
    mx, my = net["mouth"] * k
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # The coast: a pen line along the sea's edge.
    coast = rim(sea, 1.1)
    # The sea and its coast fade out away from the mouth, wider than tall.
    reach = cfg.get("sea_glow", 0.22) * W
    near = np.clip(1 - np.hypot((xx - mx) / reach, (yy - my) / (0.55 * reach)), 0, 1)
    sea *= near**1.2
    coast *= np.clip(1.6 * near, 0, 1) ** 0.8
    # Lines: a minimum width in dots, so the smallest tributary is still a
    # row of dots at the mini size.
    wmin = cfg.get("line_min", 2.1) * r0
    lo, hi = cfg.get("line_tone", (0.95, 0.95))
    wmax = max(float(r["w"].max()) for r in net["rivers"])
    lines = np.zeros(big[::-1], np.uint8)
    # Thin ones first, so a big river's tone wins where they meet.
    for r in sorted(net["rivers"], key=lambda r: float(r["w"].max())):
        p = r["p"] * k * ss
        w = np.maximum(r["w"] * k, wmin) * ss
        for i in range(1, len(p)):
            tone = lo + (hi - lo) * min(1.0, float(r["w"][i]) / wmax) ** 0.5
            cv2.line(lines, tuple(np.round(p[i - 1] * 16).astype(int)), tuple(np.round(p[i] * 16).astype(int)), int(255 * tone), max(1, int(round((w[i - 1] + w[i]) / 2))), cv2.LINE_AA, shift=4)
    lines = cv2.resize(lines, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    # Light from the top left, as on the globe: the far side of the basin a
    # touch darker on paper, brighter on scratchboard.
    lit = np.clip(0.5 + 0.5 * ((xx / W - 0.5) * 0.6 + (yy / H - 0.5) * 0.8), 0, 1)
    divide = rim(basin, 1.2)
    if dark:
        rho = (0.07 + 0.08 * (1 - lit)) * basin + 0.07 * sea + 0.45 * divide + 0.7 * coast
    else:
        rho = (0.1 + 0.1 * lit) * basin + 0.12 * sea + 0.55 * divide + 0.8 * coast
    return np.clip(np.maximum(rho, lines), 0, 0.96).astype(np.float32)


COUNTRIES = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_0_countries_usa.geojson"

STATES = COUNTRIES.replace("admin_0_countries_usa", "admin_1_states_provinces_lakes")


def borders_field(cfg, W, H, dark):
    """One country and the ones it touches (Natural Earth 1:10m, public domain):
    `country` in dense ink, lifted off the paper by a shadow, each of `near` a
    pale wash of its own with a pen line round it, and nothing else. `lat`,
    `lon` is the middle, on an equal-area projection, `span` the degrees of
    latitude the plate is tall. `tones` are the washes, in `near`'s order, and
    islands wholly past `north` or `west` are left out."""
    from rivers import fetch

    url, key = (STATES, "name") if cfg.get("states") else (COUNTRIES, "ADMIN")
    path = CACHE / "sources" / "naturalearth" / url.rsplit("/", 1)[1]
    feats = json.loads(fetch(url, path).read_text())["features"]
    lat0, lon0 = np.radians(cfg["lat"]), cfg["lon"]
    ss = 3
    big = (W * ss, H * ss)
    scale = H * ss / np.radians(cfg["span"])

    def project(ring):
        # Lambert's azimuthal equal-area, so a tall country isn't stretched.
        lam = np.radians(np.asarray(ring)[:, 0] - lon0)
        phi = np.radians(np.asarray(ring)[:, 1])
        k = np.sqrt(2 / (1 + np.sin(lat0) * np.sin(phi) + np.cos(lat0) * np.cos(phi) * np.cos(lam)))
        x = k * np.cos(phi) * np.sin(lam)
        y = k * (np.cos(lat0) * np.sin(phi) - np.sin(lat0) * np.cos(phi) * np.cos(lam))
        return np.column_stack([big[0] / 2 + x * scale, big[1] / 2 - y * scale])

    def shape(name):
        g = next(f for f in feats if f["properties"][key] == name)["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        m = np.zeros(big[::-1], np.uint8)
        for rings in polys:
            outer = np.asarray(rings[0])
            if outer[:, 0].max() < cfg.get("west", -180) or outer[:, 1].min() > cfg.get("north", 90):
                continue
            cv2.fillPoly(m, [np.round(project(r)).astype(np.int32) for r in rings], 255)
        return cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # The neighbours run off towards the plate's edge rather than stopping at it.
    edge = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) / (cfg.get("edge", 0.1) * W)
    fade = np.clip(edge, 0, 1) ** 1.3
    own = shape(cfg["country"])
    rho = np.zeros((H, W), np.float32)
    for name, tone in zip(cfg["near"], cfg["tones"]):
        m = shape(name) * (1 - own)
        rho = np.maximum(rho, (tone * m + (0.5 if dark else 0.62) * rim(m, 1.2)) * fade)
    # Its shadow falls down and to the right, as the plates' light does.
    d = cfg.get("lift", 0.011) * W
    shade = ndimage.shift(own, (d, d), order=1) * (1 - own)
    lit = np.clip(0.5 + 0.5 * ((xx / W - 0.5) * 0.6 + (yy / H - 0.5) * 0.8), 0, 1)
    if dark:
        rho = np.where(shade > 0.4, 0, rho)
        rho = np.maximum(rho * (1 - own), (0.5 + 0.14 * (1 - lit)) * own + 0.5 * rim(own, 1.3))
    else:
        rho = np.maximum(rho, 0.5 * shade)
        rho = np.maximum(rho * (1 - own), (0.52 + 0.16 * lit) * own + 0.5 * rim(own, 1.3))
    return np.clip(rho, 0, 0.96).astype(np.float32)


def warmth_field(cfg, W, H, dark):
    """Getting warmer's globe in ink: every country as dense as it is near to
    `target`, by the game's own miles and steps (built first with
    `npm run build:getting-warmer`), and the target itself near black with a
    ring of paper round it. `lon0`, `lat0` face the middle, `r` is how big the
    globe is beside the plate's height, and `tones` go from freezing to
    touching."""
    from rivers import fetch

    lib = REPO / "src" / "lib" / "hobbies"
    data = json.loads((lib / "getting-warmer.json").read_text())
    codes = [n["c"] for n in data["names"]]
    rid = next(r["id"] for r in data["rounds"] if r["c"] == cfg["target"])
    miles = json.loads((lib / "getting-warmer-far" / f"{rid}.json").read_text())["mi"]
    steps = [5000, 3000, 1500, 750, 250]
    tone = {}
    for code, mi in zip(codes, miles):
        heat = 6 if mi <= 0 else next((i for i, m in enumerate(steps) if mi >= m), 5)
        tone[code] = cfg["tones"][heat]
    path = CACHE / "sources" / "naturalearth" / COUNTRIES.rsplit("/", 1)[1]
    feats = json.loads(fetch(COUNTRIES, path).read_text())["features"]
    odd = {"KOS": "UNK", "PSX": "PSE", "SDS": "SSD", "SAH": "ESH"}
    RW, RH = 7200, 3600
    ids = np.zeros((RH, RW), np.uint8)
    for f in feats:
        q = f["properties"]
        iso = q["ADM0_A3"] if q["ISO_A3_EH"] == "-99" else q["ISO_A3_EH"]
        code = odd.get(q["ADM0_A3"], iso)
        value = codes.index(code) + 1 if code in codes else 255
        g = f["geometry"]
        for rings in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            pts = [np.round(np.column_stack([(np.asarray(r)[:, 0] + 180) / 360 * RW, (90 - np.asarray(r)[:, 1]) / 180 * RH])).astype(np.int32) for r in rings]
            cv2.fillPoly(ids, pts, value)
    R = cfg.get("r", 0.4) * H
    cx, cy = W / 2, cfg.get("cy", 0.47) * H
    ss = 3
    yy, xx = np.mgrid[0 : H * ss, 0 : W * ss].astype(np.float32) / ss
    x, y = (xx - cx) / R, -(yy - cy) / R
    r2 = x**2 + y**2
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    lat0, lon0 = np.radians(cfg["lat0"]), np.radians(cfg["lon0"])
    lat = np.arcsin(np.clip(z * np.sin(lat0) + y * np.cos(lat0), -1, 1))
    lon = lon0 + np.arctan2(x, z * np.cos(lat0) - y * np.sin(lat0))
    u = (((np.degrees(lon) + 180) % 360) / 360 * RW).astype(int) % RW
    v = np.clip((90 - np.degrees(lat)) / 180 * RH, 0, RH - 1).astype(int)
    at = np.where(r2 <= 1, ids[v, u], 0)
    lut = np.zeros(256, np.float32)
    lut[255] = cfg["tones"][0]
    for i, code in enumerate(codes):
        lut[i + 1] = tone[code]
    own = at == codes.index(cfg["target"]) + 1
    lut[codes.index(cfg["target"]) + 1] = 0
    down = lambda a: cv2.resize(a.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    # A pen line wherever one country stops, and none between two pixels of sea.
    line = np.zeros(at.shape, np.uint8)
    line[:, 1:] |= at[:, 1:] != at[:, :-1]
    line[1:, :] |= at[1:, :] != at[:-1, :]
    pen = np.clip(cv2.GaussianBlur(down(cv2.dilate(line, np.ones((2, 2), np.uint8))), (0, 0), 0.6) * 1.7, 0, 1)
    rho = down(lut[at])
    OWN = down(own)
    inside = down(r2 <= 1) > 0.5
    lv = np.array([-0.5, 0.55, 0.67])
    lv /= np.linalg.norm(lv)
    small = lambda a: down(a)
    shade = np.clip(small(x) * lv[0] + small(y) * lv[1] + small(z) * lv[2], 0, 1)
    sea = (small(at == 0) > 0.5) * inside
    if dark:
        rho = rho + sea * (0.02 + 0.04 * shade**1.4) + 0.42 * pen
    else:
        rho = rho + sea * (0.02 + 0.1 * (1 - shade) ** 2.2) + 0.5 * pen
    # Paper round the one it's all measured from, so it stands clear.
    halo = cv2.GaussianBlur(OWN, (0, 0), cfg.get("halo", 0.006) * W) > 0.08
    rho = np.where(halo & (OWN < 0.5), 0.02, rho)
    rho = np.maximum(rho, 0.95 * (OWN > 0.5))
    rho = np.maximum(rho * inside, 0.8 * rim(inside.astype(np.float32), 1.6))
    if not dark and cfg.get("r", 0.4) < 0.46:
        x1, y1 = np.mgrid[0:W, 0:H]
        sh = np.clip(1 - (((x1.T - cx) / (0.8 * R)) ** 2 + ((y1.T - (cy + 1.08 * R)) / (0.09 * R)) ** 2), 0, 1) ** 1.5
        rho = rho + 0.35 * sh * ~inside
    return np.clip(rho, 0, 0.96).astype(np.float32)


def ranks_field(cfg, W, H, dark):
    """A list of ten as ten round columns, the first the tallest, each as high
    as its number in `values`: lit from the left, with the shadow it throws on
    the ones after it and on the floor. `fill` is how much of the plate they
    take, `gap` the space between two as a share of one."""
    values = np.asarray(cfg["values"], np.float32)
    n = len(values)
    fw, fh = cfg.get("fill", (0.8, 0.74))
    gap = cfg.get("gap", 0.34)
    ss = 3
    yy, xx = np.mgrid[0 : H * ss, 0 : W * ss].astype(np.float32) / ss
    wide = fw * W / (n + (n - 1) * gap)
    x0 = (W - fw * W) / 2
    floor = H * (0.5 + fh / 2)
    # The caps are ovals, so the columns stand rather than lie flat.
    oval = wide * 0.17
    rho = np.zeros_like(xx)
    lines = np.zeros_like(xx)
    lw = cfg.get("line", 1.25)
    cast = np.zeros_like(xx)
    for i, v in enumerate(values):
        cx = x0 + wide / 2 + i * wide * (1 + gap)
        top = floor - fh * H * v / values.max()
        u = (xx - cx) / (wide / 2)
        bow = np.sqrt(np.clip(1 - u * u, 0, 1)) * oval
        inside = np.abs(u) <= 1
        body = inside & (yy >= top) & (yy <= floor + bow)
        cap = inside & (np.abs(yy - top) <= bow)
        # Its shadow on the floor, low and to the right.
        along = (yy - floor) / (oval * 2.4)
        thrown = (np.abs(along) <= 1) & (xx > cx) & (xx < cx + wide * 1.5)
        cast = np.maximum(cast, thrown * (1 - along * along) * np.clip(1 - (xx - cx) / (wide * 1.5), 0, 1))
        # Light on the left third, the dark side turned away, a little back light.
        turn = np.clip(u + 0.42, -1, 2)
        tone = 0.1 + 0.62 * np.clip(turn, 0, 1) ** 1.25 + 0.16 * np.clip(-turn - 0.35, 0, 1)
        tone = np.where(u > 0.8, tone - 0.55 * (u - 0.8), tone)
        rho = np.where(body, tone, rho)
        rho = np.where(cap, 0.05 if not dark else 0.42, rho)
        edge = np.abs(np.abs(u) - 1) * wide / 2
        ring = np.abs(np.abs(yy - top) - bow) < lw
        lines = np.where(body | cap, 0, lines)
        lines = np.maximum(lines, (inside & ring) | ((edge < lw) & (yy >= top) & (yy <= floor)))
        lines = np.maximum(lines, inside & (np.abs(yy - floor - bow) < lw))

    def down(a):
        return cv2.resize(a.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)

    standing = down((rho > 0) | (lines > 0))
    ground = 0.55 * down(cast) * (1 - standing)
    if dark:
        # Scratchboard: the light is what's drawn.
        rho = np.where(rho > 0, np.clip(0.66 - 0.72 * rho, 0.05, 1), 0)
        return np.clip(down(rho) + 0.7 * down(lines), 0, 0.9).astype(np.float32)
    return np.clip(down(rho) + 0.85 * down(lines) + ground, 0, 0.95).astype(np.float32)


TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"


def terrain(lat, lon, half_x, half_y, zoom, n):
    """Heights in metres on an n x n grid, `half_x` km either side of (lat, lon)
    east to west and `half_y` km north to south (row 0 is the north edge),
    from the AWS Terrain Tiles (terrarium PNGs: USGS 3DEP and SRTM in the US,
    public domain). Tiles are cached with every other download."""
    ky = 110.574
    kx = 111.320 * np.cos(np.radians(lat))
    lats = lat + np.linspace(half_y, -half_y, n) / ky
    lons = lon + np.linspace(-half_x, half_x, n) / kx
    scale = 2**zoom

    def tile_xy(la, lo):
        x = (lo + 180) / 360 * scale
        y = (1 - np.log(np.tan(np.radians(la)) + 1 / np.cos(np.radians(la))) / np.pi) / 2 * scale
        return x, y

    gx, gy = tile_xy(lats[:, None], lons[None, :])
    gx = np.broadcast_to(gx, (n, n))
    gy = np.broadcast_to(gy, (n, n))
    tx0, tx1 = int(np.floor(gx.min())), int(np.floor(gx.max()))
    ty0, ty1 = int(np.floor(gy.min())), int(np.floor(gy.max()))
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256), np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            png = np.asarray(Image.open(download(TERRARIUM.format(z=zoom, x=tx, y=ty))).convert("RGB")).astype(np.float32)
            h = png[..., 0] * 256 + png[..., 1] + png[..., 2] / 256 - 32768
            mosaic[(ty - ty0) * 256 : (ty - ty0 + 1) * 256, (tx - tx0) * 256 : (tx - tx0 + 1) * 256] = h
    px = ((gx - tx0) * 256 - 0.5).astype(np.float32)
    py = ((gy - ty0) * 256 - 0.5).astype(np.float32)
    return cv2.remap(mosaic, px, py, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def section_field(cfg, W, H, dark):
    """The land cut straight through a spot, from `base` (sea level) up, as
    How high's answer draws it: real heights from the AWS Terrain Tiles
    (`terrain`) along a line `half` km either side of (lat, lon) at `bearing`
    (degrees; 90 runs west to east, west on the left), filled in bands every
    `bands` metres that alternate in tone, with a dotted gauge on the left
    ticked at every band. Keys also: vex, zoom, tones [even, odd], fill, cy."""
    half = cfg.get("half", 9.0)
    bands = cfg.get("bands", 1000.0)
    base = cfg.get("base", 0.0)
    vex = cfg.get("vex", 1.3)
    n = cfg.get("samples", 601)
    zoom = cfg.get("zoom", 12)
    brg = np.radians(cfg.get("bearing", 90.0))
    # A thin strip of land along the line, then one height per step.
    grid = terrain(cfg["lat"], cfg["lon"], half, half, zoom, 801)
    t = np.linspace(-half, half, n)
    ex, ny = np.sin(brg) * t, np.cos(brg) * t
    col = (ex + half) / (2 * half) * 800
    row = (half - ny) / (2 * half) * 800
    prof = cv2.remap(grid, col.astype(np.float32)[None, :], row.astype(np.float32)[None, :], cv2.INTER_LINEAR)[0]
    prof = cv2.GaussianBlur(prof[None, :].astype(np.float32), (0, 0), cfg.get("smooth", 1.2))[0]
    top = float(prof.max())
    gauge_top = np.ceil(top / bands) * bands
    # Frame: the section plus its gauge, `gap` km to the left.
    gap = cfg.get("gap", 1.4)
    fill = cfg.get("fill", (0.82, 0.74))
    cy = cfg.get("cy", 0.5)
    span_x = 2 * half + gap
    span_y = (gauge_top - base) / 1000 * vex
    k = min(fill[0] * W / span_x, fill[1] * H / span_y)
    ox = (W - span_x * k) / 2 + gap * k
    oy = H * cy + span_y * k / 2  # screen y of the base

    def sy(m):
        return oy - (m - base) / 1000 * vex * k

    ss = 4
    yy, xx = np.mgrid[0 : H * ss, 0 : W * ss].astype(np.float32) / ss
    sxp = ox + (t + half) * k
    ground = np.interp(xx[0], sxp, sy(prof), left=np.nan, right=np.nan)
    inside = (yy >= ground[None, :]) & (yy <= oy)
    height = base + (oy - yy) / (vex * k) * 1000
    band = np.floor(height / bands)
    tones = cfg.get("tones", (0.34, 0.6))
    tone = np.where(np.mod(band, 2) == 0, tones[0], tones[1])
    # A little light from the left on the slopes, so it isn't flat.
    slope = np.gradient(sy(prof), sxp)
    lit = np.interp(xx[0], sxp, np.clip(slope * 0.18, -0.12, 0.12), left=0, right=0)
    tone = tone - lit[None, :] * (yy - ground[None, :] < 26)
    rho = np.where(inside, tone, 0).astype(np.float32)
    # Level lines between bands, and the outline.
    lw = cfg.get("line", 1.3)
    lines = np.zeros_like(rho)
    for b in np.arange(base + bands, top, bands):
        y = sy(b)
        lines = np.maximum(lines, ((np.abs(yy - y) < lw) & inside).astype(np.float32))
    # The gauge: a dotted pole from the base to the band above the top, ticked.
    gx = ox - gap * k * 0.55
    pole = (np.abs(xx - gx) < lw) & (yy >= sy(gauge_top)) & (yy <= oy)
    lines = np.maximum(lines, pole.astype(np.float32))
    for b in np.arange(base, gauge_top + 1, bands):
        y = sy(b)
        lines = np.maximum(lines, ((np.abs(yy - y) < lw) & (xx >= gx) & (xx <= gx + gap * k * 0.32)).astype(np.float32))
    # Sea level runs a little past the section either side.
    sea = (np.abs(yy - oy) < lw) & (xx >= gx) & (xx <= ox + 2 * half * k + gap * k * 0.3)
    lines = np.maximum(lines, sea.astype(np.float32))

    def down(a):
        return cv2.resize(a.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)

    R, IN, LN = down(rho), down(inside), down(lines)
    rho = R + 0.95 * LN
    rho = np.maximum(rho, 0.9 * rim((IN > 0.5).astype(np.float32), 1.2))
    if dark:
        rho = rho * cfg.get("dark_k", 0.88)
    return np.clip(rho, 0, cfg.get("cap", 0.95)).astype(np.float32)


def day_maps(cfg):
    """The day's picture (`day_picture`) and the land under it, cached per source."""
    key = (cfg["src"], tuple(cfg.get("cloud", (0.4, 0.75))))
    if key not in _DAY:
        L, white, black = day_picture(cfg)
        PH, PW = L.shape
        land = cv2.resize(land_raster(), (PW, PH), interpolation=cv2.INTER_AREA)
        _DAY[key] = (L, white, black, land)
    return _DAY[key]


_DAY = {}


def unpainted(rho, night, dark, cfg):
    """What the thinned side still needs to look like the day: the extra ink
    the opening scene stipples in as the satellite's swaths pass. Polar night
    and missing swaths stay as they are, so `night` here leaves them out."""
    level = cfg.get("night_ink", 0.05 if not dark else 0.025)
    return np.clip(night * (rho - level), 0, 0.96)


def day_globe_field(cfg, W, H, dark, extra=False):
    """The globe of `globe_field`, same size and place, drawn from one day's
    picture: its clouds, storms, ice and deserts over the site's coastlines,
    with the night side (`sun`) and polar night thinned to a sprinkle."""
    L, white, black, land = day_maps(cfg)
    PH, PW = L.shape
    R = 0.4 * H
    cx, cy = W / 2, 0.47 * H
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = (xx - cx) / R, -(yy - cy) / R
    r2 = x**2 + y**2
    inside = r2 <= 1
    z = np.sqrt(np.clip(1 - r2, 0, 1))
    lat0, lon0 = np.radians(cfg.get("lat0", 22.0)), np.radians(cfg.get("lon0", -100.0))
    lat = np.arcsin(np.clip(z * np.sin(lat0) + y * np.cos(lat0), -1, 1))
    lon = lon0 + np.arctan2(x, z * np.cos(lat0) - y * np.sin(lat0))
    u = (((np.degrees(lon) + 180) % 360) / 360 * PW - 0.5).astype(np.float32)
    v = ((90 - np.degrees(lat)) / 180 * PH - 0.5).astype(np.float32)
    Lg, Wg, Bg, Gg = sample([L, white, black, land], u, v)
    Wg = cv2.GaussianBlur(Wg, (0, 0), cfg.get("soften", 0.8))
    rho = coastline(day_tone(Lg, Wg, Gg, dark, cfg), Gg, Wg, cfg)
    # Toward the rim the picture is seen edge on: a touch lighter, so it rounds.
    rho = rho * (1 - cfg.get("limb", 0.25) * (1 - z) ** 2)
    if extra:
        night = night_of(lat, lon, cfg, 0 * Bg) * (1 - Bg)
        return (unpainted(rho, night, dark, cfg) * inside).astype(np.float32)
    night = night_of(lat, lon, cfg, Bg)
    rho = night_tone(rho, night, dark, cfg)
    rho = np.maximum(rho * inside, 0.85 * rim(inside.astype(np.float32), 1.6))
    if not dark:
        sh = np.clip(1 - (((xx - cx) / (0.8 * R)) ** 2 + ((yy - (cy + 1.08 * R)) / (0.09 * R)) ** 2), 0, 1) ** 1.5
        rho = rho + 0.35 * sh * ~inside
    return np.clip(rho, 0, 0.96).astype(np.float32)


def map_field(cfg, W, H, dark, extra=False):
    """One day's picture (`day_picture`) laid flat, as the game shows it:
    `bbox` [south, west, north, east] of it, `fill` of the plate's width,
    its night (`sun`) and polar night thinned, the left and right ends
    dissolving over `sides` of its width (the map runs on round), and fine
    rules along the top and bottom (`rule`)."""
    L, white, black, land = day_maps(cfg)
    PH, PW = L.shape
    s, w, n, e = cfg.get("bbox", (-90, -180, 90, 180))
    mw = cfg.get("fill", 0.92) * W
    mh = mw * (n - s) / (e - w)
    x0, y0 = (W - mw) / 2, cfg.get("cy", 0.47) * H - mh / 2
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    fx, fy = (xx - x0) / mw, (yy - y0) / mh
    inside = (fx >= 0) & (fx <= 1) & (fy >= 0) & (fy <= 1)
    lon_d = w + fx * (e - w)
    lat_d = n - fy * (n - s)
    u = (((lon_d + 180) % 360) / 360 * PW - 0.5).astype(np.float32)
    v = np.clip((90 - lat_d) / 180 * PH - 0.5, 0, PH - 1).astype(np.float32)
    Lg, Wg, Bg, Gg = sample([L, white, black, land], u, v)
    Wg = cv2.GaussianBlur(Wg, (0, 0), cfg.get("soften", 0.8))
    rho = coastline(day_tone(Lg, Wg, Gg, dark, cfg), Gg, Wg, cfg)
    if extra:
        night = night_of(np.radians(lat_d), np.radians(lon_d), cfg, 0 * Bg) * (1 - Bg)
        return (unpainted(rho, night, dark, cfg) * inside).astype(np.float32)
    night = night_of(np.radians(lat_d), np.radians(lon_d), cfg, Bg)
    rho = night_tone(rho, night, dark, cfg)
    fade = np.ones_like(rho)
    side = cfg.get("sides", 0.0)
    if side:
        fade = np.clip(np.minimum(fx, 1 - fx) / side, 0, 1)
        noise = cv2.GaussianBlur(np.random.default_rng(5).random((H, W)).astype(np.float32), (0, 0), 3.0)
        fade = np.clip(fade * 1.15 - 0.3 * (noise - 0.5), 0, 1) ** 1.3
    rho = rho * fade * inside
    rule = cfg.get("rule", 0.0)
    if rule:
        edge = np.minimum(np.abs(yy - y0), np.abs(yy - (y0 + mh)))
        line = np.exp(-((edge / 1.2) ** 2)) * ((fx >= 0) & (fx <= 1)) * fade
        rho = np.maximum(rho, rule * line)
    return np.clip(rho, 0, 0.96).astype(np.float32)


def field(cfg, W, H, dark, r0=1.25):
    # Per-theme overrides: {"light": {...}} or {"dark": {...}} replace keys for
    # that theme only (e.g. a lower density cap for a dark forest on paper).
    theme = cfg.get("dark" if dark else "light")
    if isinstance(theme, dict):
        cfg = {**cfg, **theme}
    if cfg.get("kind") == "globe":
        return globe_field(cfg, W, H, dark)
    if cfg.get("kind") == "rivers":
        return rivers_field(cfg, W, H, dark, r0)
    if cfg.get("kind") == "borders":
        return borders_field(cfg, W, H, dark)
    if cfg.get("kind") == "section":
        return section_field(cfg, W, H, dark)
    if cfg.get("kind") == "warmth":
        return warmth_field(cfg, W, H, dark)
    if cfg.get("kind") == "ranks":
        return ranks_field(cfg, W, H, dark)
    if cfg.get("kind") == "map":
        return map_field(cfg, W, H, dark)
    return subject_field(cfg, W, H, dark)


# ----------------------------------------------------------------- stippling
def lloyd(rho, n, iters, rng, init=None):
    """Weighted Lloyd relaxation with weights rho**2, so dot density follows rho
    (centroidal Voronoi point density goes as weight**0.5)."""
    H, W = rho.shape
    wf = rho.astype(np.float64) ** 2
    ys, xs = np.nonzero(wf > 1e-4)
    w = wf[ys, xs]
    P = np.column_stack([xs, ys]).astype(np.float64) + 0.5
    if init is None:
        p = rho.ravel().astype(np.float64)
        p /= p.sum()
        idx = rng.choice(p.size, size=n, replace=True, p=p)
        pts = np.column_stack([idx % W, idx // W]).astype(np.float64) + rng.random((n, 2))
    else:
        pts = init.copy()
    for _ in range(iters):
        _, near = cKDTree(pts).query(P, workers=-1)
        sw = np.bincount(near, weights=w, minlength=len(pts))
        sx = np.bincount(near, weights=w * P[:, 0], minlength=len(pts))
        sy = np.bincount(near, weights=w * P[:, 1], minlength=len(pts))
        ok = sw > 0
        pts[ok, 0] = sx[ok] / sw[ok]
        pts[ok, 1] = sy[ok] / sw[ok]
    return pts[sw > 0] if init is None else pts


def dot_radii(pts, r0, rng):
    """Each radius follows the local spacing (median distance to six
    neighbours) so dark areas tile instead of fusing."""
    if len(pts) > 7:
        dist, _ = cKDTree(pts).query(pts, k=7, workers=-1)
        spacing = np.median(dist[:, 1:], axis=1)
    else:
        spacing = np.full(len(pts), 4 * r0)
    return np.clip(0.36 * spacing, 0.7 * r0, 1.15 * r0) * (1 + 0.05 * rng.standard_normal(len(pts)))


def draw(pts, radii, W, H, ss=4):
    """Draw at ss x and downsample for round, anti-aliased dots (1-2 px circles
    drawn directly come out as crosses)."""
    big = np.zeros((H * ss, W * ss), np.uint8)
    for (x, y), r in zip(pts, radii):
        cv2.circle(big, (int(x * ss * 16), int(y * ss * 16)), max(int(r * ss * 16), 16), 255, -1, cv2.LINE_8, shift=4)
    return cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA)


def render(pts, rho, r0, rng, ss=4):
    H, W = rho.shape
    return draw(pts, dot_radii(pts, r0, rng), W, H, ss)


def dot_count(rho, r0):
    spacing = 2.15 * r0
    return int(rho.sum() / (0.866 * spacing * spacing))


def save(alpha, path, theme):
    """Ink colour baked in, transparent paper, lossless WebP."""
    rgba = np.zeros(alpha.shape + (4,), np.uint8)
    rgba[..., :3] = INK[theme]
    rgba[..., 3] = alpha
    Image.fromarray(rgba).save(path, "WEBP", lossless=True, quality=100, method=6)


def build_drive(name, cfg, out=None):
    """Every prop at every size, in both inkings, in one file per theme:
    `<site>/<name>.bin` (ink on paper) and `<name>-dark.bin` (scratchboard).
    src/lib/hobbies/herping-drive.ts `parseDrive` reads them. Little-endian:

        "DRIV", u16 version 1, u16 prop count, then per prop:
          u8 name length, the name (ASCII), f32 height (metres), f32 width/height,
          u16 mask w, u16 mask h, the mask (u8 coverage, row by row),
          u8 size count, then per size: u16 w, u16 h, u32 dots,
            every x then every y in sixteenths of a px (u16), every radius in 64ths (u8)

    A contact sheet of the largest size in both themes goes to
    ~/.cache/stipple-plates/review/<name>.png."""
    import struct

    site = Path(out) if out else REPO / cfg["site"]
    site.mkdir(parents=True, exist_ok=True)
    props = cfg["props"]
    files = {"light": bytearray(), "dark": bytearray()}
    for f in files.values():
        f += b"DRIV" + struct.pack("<HH", 1, len(props))
    sheet = {"light": [], "dark": []}
    for pname, p in props.items():
        aspect = prop_aspect(p)
        mh = DRIVE_MASK
        mw = max(1, round(mh * aspect))
        mask = (prop_mask(p, mw, mh) * 255).astype(np.uint8)
        head = struct.pack("<B", len(pname)) + pname.encode("ascii")
        # Tall props pass close to the car, so they get a larger drawing too.
        lods = p.get("lods", cfg.get("lods", DRIVE_LODS))
        head += struct.pack("<ffHH", p["metres"], aspect, mw, mh) + mask.tobytes() + struct.pack("<B", len(lods))
        for theme, buf in files.items():
            dark = theme == "dark"
            buf += head
            c = {**p, "fill": (1.0, 1.0), "cy": 0.5, "stones": False}
            for H in lods:
                W = max(4, round(H * aspect))
                rho = field(c, W, H, dark)
                rng = np.random.default_rng(11)
                pts = lloyd(rho, dot_count(rho, DRIVE_PEN), 60, rng)
                radii = dot_radii(pts, DRIVE_PEN, rng)
                order = np.lexsort((pts[:, 0], pts[:, 1]))
                pts, radii = pts[order], radii[order]
                buf += struct.pack("<HHI", W, H, len(pts))
                buf += np.clip(np.round(pts[:, 0] * 16), 0, 65535).astype("<u2").tobytes()
                buf += np.clip(np.round(pts[:, 1] * 16), 0, 65535).astype("<u2").tobytes()
                buf += np.clip(np.round(radii * 64), 1, 255).astype("u1").tobytes()
                if H == min(lods[-1], 384):
                    sheet[theme].append(draw(pts, radii, W, H))
                print(f"{name}/{pname:10s} {theme:5s} {W:4d}x{H:<4d} {len(pts):6d} dots", flush=True)
    (site / f"{name}.bin").write_bytes(bytes(files["light"]))
    (site / f"{name}-dark.bin").write_bytes(bytes(files["dark"]))
    rows = []
    for theme in ("light", "dark"):
        paper = (251, 250, 248) if theme == "light" else (18, 18, 17)
        tiles = sheet[theme]
        row = Image.new("RGB", (sum(t.shape[1] for t in tiles) + 16 * len(tiles), max(t.shape[0] for t in tiles)), paper)
        x = 0
        for a in tiles:
            ink = Image.new("RGB", (a.shape[1], a.shape[0]), INK[theme])
            row.paste(ink, (x, 0), Image.fromarray(a))
            x += a.shape[1] + 16
        rows.append(row)
    review = CACHE / "review" / f"{name}.png"
    review.parent.mkdir(parents=True, exist_ok=True)
    out_im = Image.new("RGB", (max(r.width for r in rows), sum(r.height for r in rows) + 12), (190, 190, 190))
    out_im.paste(rows[0], (0, 0))
    out_im.paste(rows[1], (0, rows[0].height + 12))
    out_im.save(review)
    print(f"review sheet {review}", file=sys.stderr)


SCENE_STEP = 4


def scene_tone(cfg, path):
    """A day globe or map's opening scene paints the day onto its thinned
    side. This writes, as JSON, the extra ink that side needs (`unpainted`)
    in card units: both themes on a grid of SCENE_STEP px from (x, y), w by h
    cells, each cell 4 bits (k/15 of 0.96), two cells a byte, in base64."""
    import base64

    W, H, _ = SIZES["card"]
    grids = {}
    for theme in ("light", "dark"):
        dark = theme == "dark"
        c = {**cfg, **cfg[theme]} if isinstance(cfg.get(theme), dict) else cfg
        f = day_globe_field if c.get("kind") == "globe" else map_field
        grids[theme] = f(c, W, H, dark, extra=True)
    ys, xs = np.nonzero(np.maximum(grids["light"], grids["dark"]) > 0.02)
    S = SCENE_STEP
    x0, y0 = int(xs.min()) // S * S, int(ys.min()) // S * S
    x1, y1 = -(-(int(xs.max()) + 1) // S) * S, -(-(int(ys.max()) + 1) // S) * S
    w, h = (x1 - x0) // S, (y1 - y0) // S
    doc = {"step": S, "x": x0, "y": y0, "w": w, "h": h}
    for theme, g in grids.items():
        cells = cv2.resize(g[y0:y1, x0:x1], (w, h), interpolation=cv2.INTER_AREA).ravel()
        q = np.clip(np.round(cells / 0.96 * 15), 0, 15).astype(np.uint8)
        if q.size % 2:
            q = np.append(q, 0)
        doc[theme] = base64.b64encode((q[0::2] << 4 | q[1::2]).astype(np.uint8).tobytes()).decode()
    Path(path).write_text(json.dumps(doc) + "\n")
    print(f"scene tone {path} ({w}x{h} cells)", file=sys.stderr)


def build(name, cfg, out, sizes=("card",), themes=("light", "dark"), frames=3):
    if cfg.get("kind") == "drive":
        return build_drive(name, cfg, out)
    elsewhere = out is not None
    out = Path(out) if out else DEFAULT_OUT
    out.mkdir(parents=True, exist_ok=True)
    if cfg.get("scene") and "card" in sizes:
        scene_tone(cfg, out / f"{name}-scene.json" if elsewhere else REPO / cfg["scene"])
    for theme in themes:
        dark = theme == "dark"
        suffix = "-dark" if dark else ""
        for size in sizes:
            W, H, r0 = SIZES[size]
            c = cfg
            if size == "icon":
                c = dict(cfg, **ICON_OVERRIDES, weight=cfg.get("weight", 0.46) + 0.14)
            rho = field(c, W, H, dark, r0)
            rng = np.random.default_rng(11)
            pts = lloyd(rho, dot_count(rho, r0), 60, rng)
            save(render(pts, rho, r0, rng), out / f"{name}-{size}{suffix}.webp", theme)
            # The same drawing re-inked, for a hand-drawn "boil" on hover.
            for f in range(1, frames if size != "icon" else 1):
                r2 = np.random.default_rng(100 + f)
                p2 = lloyd(rho, len(pts), 4, r2, init=pts + r2.normal(0, 1.1 * r0, pts.shape))
                save(render(p2, rho, r0, r2), out / f"{name}-{size}-b{f}{suffix}.webp", theme)
            print(f"{name:18s} {theme:5s} {size:4s} {len(pts):6d} dots", flush=True)


def load_subjects(path):
    data = json.loads(Path(path).read_text())
    return {k: v for k, v in data.items() if not k.startswith("$")}


def main(argv=None):
    ap = argparse.ArgumentParser(description="Render stipple plates from photographs.")
    ap.add_argument("names", nargs="*", help="subjects to render (default: all)")
    ap.add_argument("--subjects", default=str(SKILL / "subjects.json"))
    ap.add_argument("--out", default=None, help=f"where to write (default {DEFAULT_OUT}; drives: their `site`)")
    ap.add_argument("--sizes", default="card,mini", help="comma list of: " + ", ".join(SIZES) + " (drives use their own)")
    ap.add_argument("--themes", default="light,dark")
    ap.add_argument("--frames", type=int, default=3, help="drawings per plate, for the hover boil")
    ap.add_argument("--list", action="store_true", help="list subjects and exit")
    a = ap.parse_intermixed_args(argv)
    subjects = load_subjects(a.subjects)
    if a.list:
        for k, v in subjects.items():
            print(f"{k:18s} {v.get('note', '')}")
        return
    names = a.names or list(subjects)
    unknown = [n for n in names if n not in subjects]
    if unknown:
        raise SystemExit(f"Unknown subject(s): {', '.join(unknown)}. Add them to {a.subjects}.")
    out = None
    if a.out:
        out = Path(a.out)
        if not out.is_absolute():
            out = REPO / out
    for n in names:
        build(n, subjects[n], out, tuple(a.sizes.split(",")), tuple(a.themes.split(",")), a.frames)
    print(f"wrote {out or DEFAULT_OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
