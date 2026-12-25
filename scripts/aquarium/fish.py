"""Paint the aquarium's animals, side on, for the browser to shrink to pixels.

One is Truman's own: the honey gourami is cut out of his close-up of it, with
its fins and eye brought out. The rest are painted here, each from its own
outline, fins and markings. Free photos of tank fish are mostly blurred, tilted
or behind a plant, so none is copied: CC0 and CC BY ones from Commons and
iNaturalist were looked over to check shapes and colours, for all but the chili
rasbora and the killifish, which had none.

Lengths are in hundredths of the body, nose at 0 and tail root at 100, up is
positive. Every animal faces right on the sheet, public/aquarium/fish-<v>.webp,
and src/lib/hobbies/aquarium-fish.json says where each one is.

    ~/.cache/stipple-plates/venv/bin/python scripts/aquarium/fish.py [--preview out.png]
"""

import argparse
import json
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / ".cache/aquarium"
VERSION = 1
S = 7  # px per unit while painting
LEFT, UP = 45, 95  # room round the body, units
W, H = 235, 190
GOURAMI = "https://stphotoprodnowiur.blob.core.windows.net/hobby-media/aquarium-keeping/full/gourami-and-loach.jpeg"
# The gourami's edge in that photo, traced on a 1400 px copy: it faces left.
GOURAMI_EDGE = [
    (687, 402), (700, 393), (735, 384), (790, 375), (850, 373), (905, 371), (950, 374), (1000, 388), (1050, 410),
    (1095, 436), (1128, 458), (1132, 470), (1108, 476), (1118, 482), (1150, 479), (1200, 474), (1204, 482),
    (1185, 510), (1172, 535), (1160, 565), (1150, 594), (1138, 588), (1118, 570), (1098, 556), (1100, 580),
    (1085, 603), (1055, 611), (1010, 609), (960, 603), (915, 590), (880, 574), (850, 558), (815, 546), (785, 536),
    (750, 512), (722, 484), (704, 456), (692, 425),
]


def px(p):
    p = np.asarray(p, np.float32)
    return np.stack([(p[..., 0] + LEFT) * S, (UP - p[..., 1]) * S], -1)


def smooth(p, n=12, closed=False):
    """A curve through the points."""
    p = np.asarray(p, np.float32)
    q = np.vstack([p[-1], p, p[0], p[1]]) if closed else np.vstack([p[0], p, p[-1]])
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    out = np.vstack(out)
    return out if closed else np.vstack([out, p[-1]])


YY, XX = np.mgrid[0 : H * S, 0 : W * S].astype(np.float32)
UX, UY = XX / S - LEFT, UP - YY / S


def hexed(c):
    return np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)], np.float32) if isinstance(c, str) else np.array(c, np.float32)


class Painter:
    def __init__(self):
        self.rgb = np.zeros((H * S, W * S, 3), np.float32)
        self.a = np.zeros((H * S, W * S), np.float32)

    def lay(self, mask, colour, alpha=1.0):
        m = mask * alpha
        k = m[..., None] if m.ndim == 2 else m
        self.rgb = self.rgb * (1 - k) + colour * k
        self.a = np.maximum(self.a, mask * min(1, alpha * 1.6))

    def shape(self, pts, round_=True):
        m = np.zeros((H * S, W * S), np.uint8)
        q = smooth(pts, closed=True) if round_ else np.asarray(pts, np.float32)
        cv2.fillPoly(m, [np.round(px(q) * 8).astype(np.int32)], 255, cv2.LINE_AA, 3)
        return m.astype(np.float32) / 255

    def line(self, pts, width, colour, taper=0.0, alpha=1.0):
        q = px(smooth(pts, 14))
        m = np.zeros((H * S, W * S), np.uint8)
        for i, (a, b) in enumerate(zip(q, q[1:])):
            w = max(1, round(width * S * (1 - taper * i / len(q))))
            cv2.line(m, tuple(np.round(a * 8).astype(int).tolist()), tuple(np.round(b * 8).astype(int).tolist()), 255, w, cv2.LINE_AA, 3)
        self.lay(m.astype(np.float32) / 255, hexed(colour), alpha)

    def fin(self, pts, root, colour, tip=None, rays=9, dark=0.72, edge=None, alpha=1.0, round_=True, marks=None):
        """A fin: `root` is where its rays fan out from."""
        m = self.shape(pts, round_)
        p = np.asarray(pts, np.float32)
        r = np.asarray(root, np.float32)
        far = np.hypot(*(p - r).T).max()
        d = np.hypot(UX - r[0], UY - r[1]) / far
        ang = np.arctan2(UY - r[1], UX - r[0])
        a = np.arctan2(*(p - r).T[::-1])
        a = np.unwrap(np.sort(a))
        span = max(0.3, min(6.2, a[-1] - a[0]))
        c0, c1 = hexed(colour), hexed(tip or colour)
        k = np.clip(d, 0, 1)[..., None]
        c = c0 * (1 - k) + c1 * k
        ray = 0.5 + 0.5 * np.cos(ang * rays * 2 * np.pi / span)
        c = c * (dark + (1.12 - dark) * ray)[..., None]
        if marks:
            c = marks(c, d, ang)
        if edge:
            near = m - cv2.erode(m, np.ones((int(S * 2.4),) * 2, np.uint8))
            c = c * (1 - near[..., None]) + hexed(edge) * near[..., None]
        self.lay(m, c, alpha)

    def body(self, top, low, back, side, belly, scales=0.16, size=4.6, shine=0.35, at=(0.12, 0.72)):
        """`top` and `low` are the outline, `back` to `belly` its colours."""
        t, b = smooth(top, 16), smooth(low, 16)
        m = self.shape(np.vstack([t, b[::-1]]), False)
        xs = UX[0]
        ty = np.interp(xs, t[:, 0], t[:, 1])
        by = np.interp(xs, b[:, 0], b[:, 1])
        v = np.clip((ty[None] - UY) / np.maximum(ty - by, 0.5)[None], 0, 1)
        self.v, self.m, self.top, self.low = v, m, ty, by
        c0, c1, c2 = hexed(back), hexed(side), hexed(belly)
        a0, a1 = at
        k = np.clip((v - a0 * 0.4) / max(0.02, a1 * 0.5 - a0 * 0.4), 0, 1)[..., None]
        j = np.clip((v - a1 * 0.8) / max(0.02, 1 - a1 * 0.8), 0, 1)[..., None]
        c = c0 * (1 - k) + c1 * k
        c = c * (1 - j) + c2 * j
        self.lay(m, c)
        self.gloss = shine
        self.scaled = (scales, size)

    def on(self, mask, colour, alpha=1.0):
        """Paint only on the body."""
        k = (np.clip(mask, 0, 1) * self.m * alpha)[..., None]
        self.rgb = self.rgb * (1 - k) + hexed(colour) * k

    def stripe(self, v, half, colour, x0=0, x1=100, alpha=1.0, slope=0.0, taper=0.0):
        """Along the body at `v` of the way down it."""
        f = np.clip((UX - x0) / max(1, x1 - x0), 0, 1)
        d = np.abs(self.v - v - slope * f)
        h = half * (1 - taper * f)
        self.on(np.clip((h - d) / 0.03 + 0.5, 0, 1) * np.clip((UX - x0) / 2 + 0.5, 0, 1) * np.clip((x1 - UX) / 2 + 0.5, 0, 1), colour, alpha)

    def bar(self, x, half, colour, v0=-0.1, v1=1.1, alpha=1.0, lean=0.0, taper=0.0):
        d = np.abs(UX - x - lean * (self.v - 0.5))
        h = half * (1 - taper * self.v)
        self.on(np.clip((h - d) / 0.8 + 0.5, 0, 1) * (self.v >= v0) * (self.v <= v1), colour, alpha)

    def spots(self, pts, r, colour, alpha=1.0):
        m = np.zeros((H * S, W * S), np.uint8)
        for q in px(np.asarray(pts, np.float32).reshape(-1, 2)):
            cv2.circle(m, tuple(np.round(q * 8).astype(int).tolist()), round(r * S * 8), 255, -1, cv2.LINE_AA, 3)
        self.on(m.astype(np.float32) / 255, colour, alpha)

    def rows(self, x0, x1, dx, vs, stagger=0.5):
        """Points in rows along the body, for dots."""
        out = []
        for i, v in enumerate(vs):
            for x in np.arange(x0 + (i % 2) * dx * stagger, x1, dx):
                t, b = (np.interp(x, UX[0], y) for y in (self.top, self.low))
                out.append((x, t + (b - t) * v))
        return out

    def finish(self, eye, r, iris="#e9d9a0", pupil="#0a0a0c", gill=20, mouth=None):
        """Scales, light from above, the eye."""
        amount, size = self.scaled
        if amount:
            row = np.floor(UY / (size * 0.8))
            sx = (UX / size + 0.5 * (row % 2)) % 1 - 0.5
            sy = (UY / (size * 0.8)) % 1 - 0.5
            arc = np.clip((np.hypot(sx, sy) - 0.36) * 5, 0, 1)
            head = np.clip((UX - gill) / 5, 0, 1)
            self.rgb *= (1 - amount * arc * head * self.m)[..., None]
        v = self.v
        light = 1 + self.gloss * np.exp(-(((v - 0.3) / 0.13) ** 2)) * 0.6 - 0.42 * np.clip((v - 0.68) / 0.32, 0, 1) ** 1.5 - 0.22 * np.clip((0.1 - v) / 0.1, 0, 1)
        self.rgb = np.where(self.m[..., None] > 0.5, self.rgb * light[..., None], self.rgb)
        if gill:
            g = np.abs(np.hypot((UX - gill + 13) / 13, (UY - eye[1] + 3) / 16) - 1) < 0.05
            self.on(g & (UX > gill - 5), "#000000", 0.22)
        if mouth:
            self.line([(0.5, mouth), (5, mouth - 1.2)], 0.9, "#1a1210", alpha=0.6)
        d = np.hypot(UX - eye[0], UY - eye[1])
        self.lay(np.clip((r - d) * S + 0.5, 0, 1), hexed(iris))
        self.lay(np.clip((r * 0.66 - d) * S + 0.5, 0, 1), hexed(pupil))
        e = np.hypot(UX - eye[0] + r * 0.24, UY - eye[1] - r * 0.28)
        self.lay(np.clip((r * 0.24 - e) * S + 0.5, 0, 1), hexed("#f4f7f8"))

    def image(self, long):
        """Cropped, turned to face right and `long` px from end to end."""
        a = self.a
        ys, xs = np.nonzero(a > 0.3)
        box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
        rgb, a = self.rgb[box][:, ::-1], a[box][:, ::-1]
        root = 1 - (((LEFT + 100) * S - xs.min()) / (xs.max() - xs.min()))
        k = long / rgb.shape[1]
        size = (long, max(1, round(rgb.shape[0] * k)))
        aa = cv2.resize(a, size, interpolation=cv2.INTER_AREA)[..., None]
        c = cv2.resize(rgb * a[..., None], size, interpolation=cv2.INTER_AREA) / np.maximum(aa, 1e-3)
        return np.dstack([np.clip(c, 0, 255), np.clip(aa * 255, 0, 255)]).astype(np.uint8), root


def outline(xs, ys):
    return list(zip(xs, ys))


X9 = (0, 4, 12, 26, 42, 58, 74, 90, 100)


def forked(p, colour, tip=None, spread=17, long=26, notch=12, stem=5, **k):
    p.fin([(97, stem), (106, stem + 4), (100 + long, spread), (100 + long - 3, spread - 5), (100 + notch, 0), (100 + long - 3, -spread + 5), (100 + long, -spread), (106, -stem - 4), (97, -stem)], (90, 0), colour, tip, **k)


def fan(p, colour, tip=None, spread=15, long=24, stem=6, **k):
    p.fin([(97, stem), (108, spread * 0.8), (100 + long * 0.85, spread), (100 + long, spread * 0.45), (101 + long, 0), (100 + long, -spread * 0.45), (100 + long * 0.85, -spread), (108, -spread * 0.8), (97, -stem)], (88, 0), colour, tip, **k)


# ------------------------------------------------------------ the small swimmers
def tetra(p, deep=13, **k):
    d = deep / 13
    top = outline(X9, [0, 4.4 * d, 8.6 * d, 12.4 * d, 13 * d, 11.2 * d, 8.2 * d, 5.4 * d, 5])
    low = outline(X9, [-0.6, -4.6 * d, -8.8 * d, -12.6 * d, -13.6 * d, -11.4 * d, -7.8 * d, -5 * d, -4.8])
    p.body(top, low, **k)
    return d


def tetra_fins(p, d, colour, tip=None, dorsal=None, anal=None, tail=None, alpha=0.85, **k):
    p.fin([(43, 12 * d), (46, 25 * d), (52, 27 * d), (58, 19 * d), (58, 11 * d)], (48, 6), dorsal or colour, tip, rays=7, alpha=alpha, **k)
    p.fin([(58, -10 * d), (61, -22 * d), (66, -22 * d), (76, -14 * d), (84, -6 * d)], (68, 2), anal or colour, tip, rays=9, alpha=alpha, **k)
    p.fin([(38, -12 * d), (41, -22 * d), (46, -21 * d), (47, -12 * d)], (41, -8), colour, tip, rays=5, alpha=alpha)
    p.fin([(80, 7 * d), (84, 12 * d), (87, 11 * d), (86, 6 * d)], (82, 4), colour, tip, rays=3, alpha=alpha)
    forked(p, tail or colour, tip, spread=17 * d**0.5, alpha=alpha, **k)


def pectoral(p, at, colour, alpha=0.7, size=1.0, low=0.0):
    x, y = at
    p.fin([(x, y + 1.6), (x + 8 * size, y - 1 + low), (x + 14 * size, y - 6 * size + low), (x + 8 * size, y - 7 * size + low), (x, y - 1.6)], (x - 3, y + 1), colour, rays=5, alpha=alpha)


def neon(p):
    d = 1
    tetra_fins(p, d, "#c9d6d6", "#eef4f2", tail="#d9b9b4", alpha=0.72)
    tetra(p, 13, back="#4d5f49", side="#b9c4b8", belly="#e8ece6", scales=0.08)
    p.on(np.clip((UX - 42) / 6, 0, 1) * (p.v > 0.46), "#e02737")
    p.stripe(0.33, 0.13, "#1fb9ee", 3, 86, taper=0.25)
    p.stripe(0.28, 0.05, "#9af0ff", 6, 80, taper=0.2)
    p.finish((8, 2.2), 4.4, iris="#8be6f2", mouth=-1.5)
    pectoral(p, (24, -4), "#dfe8e6", 0.4)


def cardinal(p):
    d = 1
    tetra_fins(p, d, "#d9c3c0", "#f3e6e2", tail="#d8635c", alpha=0.76)
    tetra(p, 13, back="#54402f", side="#d02334", belly="#e9d9d2", scales=0.08, at=(0.1, 0.92))
    p.on((p.v > 0.46) * np.clip((UX - 11) / 5, 0, 1) * (p.v < 0.93), "#dc1f31")
    p.stripe(0.33, 0.13, "#17a9e6", 3, 94, taper=0.2)
    p.stripe(0.28, 0.05, "#8eeaff", 6, 90, taper=0.2)
    p.finish((8, 2.2), 4.4, iris="#7fe0f0", mouth=-1.5)
    pectoral(p, (24, -4), "#f0d8d4", 0.4)


def ember(p):
    d = 1.05
    tetra_fins(p, d, "#e8742a", "#f7b064", dorsal="#c94f1a", anal="#d85c1d", alpha=0.85)
    tetra(p, 13.6, back="#c1501b", side="#ee7c2c", belly="#f6ad6b", scales=0.1)
    p.stripe(0.5, 0.1, "#ff9a43", 20, 98, 0.7)
    p.finish((8.5, 2.2), 4.7, iris="#ffa23c", mouth=-1.5)
    pectoral(p, (24, -4), "#f7b870", 0.5)


def rummynose(p):
    d = 0.98

    def flag(c, dist, ang):
        y = UY
        band = (np.abs(y) < 2.6) | ((np.abs(y) > 8) & (np.abs(y) < 13))
        out = np.where((band & (UX > 100))[..., None], hexed("#17191c"), hexed("#f1f2ec"))
        return np.where((UX > 97)[..., None], out, c)

    tetra_fins(p, d, "#d5dad4", "#eef1ec", alpha=0.6)
    forked(p, "#f1f2ec", spread=17, alpha=0.95, marks=flag)
    tetra(p, 12.6, back="#7e8a78", side="#cdd3cb", belly="#eef0ea", scales=0.12)
    p.on(np.clip((25 - UX) / 5, 0, 1), "#d32a24")
    p.stripe(0.5, 0.05, "#5d6a66", 55, 99, 0.7)
    p.finish((8, 2.2), 4.4, iris="#e9573f", mouth=-1.5)
    pectoral(p, (24, -4), "#e6ebe6", 0.4)


def black_neon(p):
    d = 1.08
    tetra_fins(p, d, "#b9c0b2", "#e1e5d9", alpha=0.6)
    tetra(p, 14, back="#6d6a49", side="#8c937b", belly="#c9cdbf", scales=0.12)
    p.stripe(0.33, 0.07, "#f2f6dc", 10, 98)
    p.stripe(0.52, 0.14, "#14181b", 14, 99, taper=0.25)
    p.finish((8.5, 2.4), 4.9, iris="#e2532f", mouth=-1.5)
    pectoral(p, (25, -5), "#d6dccf", 0.4)


def harlequin(p):
    d = 1.36
    tetra_fins(p, d, "#d8562f", "#f0a070", dorsal="#cf4227", tail="#d95a34", alpha=0.88)
    tetra(p, 18, back="#a65a37", side="#e08a58", belly="#f1c3a0", scales=0.16)
    p.on((UX > 44) * (np.abs(p.v - 0.5) < np.interp(UX, [44, 52, 100], [0.44, 0.4, 0.14])), "#16161d")
    p.on((UX > 40) * (np.abs(p.v - 0.5) < np.interp(UX, [40, 48, 100], [0.5, 0.46, 0.2])) * (np.abs(p.v - 0.5) > np.interp(UX, [40, 52, 100], [0.44, 0.4, 0.14])), "#f0a05e", 0.7)
    p.finish((9, 3), 4.9, iris="#e8b083", mouth=-1.5)
    pectoral(p, (25, -6), "#f0b48a", 0.45)


def chili(p):
    d = 0.95
    tetra_fins(p, d, "#d8322c", "#f3a39a", dorsal="#a51a1c", anal="#b31f1f", alpha=0.85)
    tetra(p, 12.4, back="#a3201f", side="#d8302b", belly="#ec7a6c", scales=0.08)
    p.stripe(0.5, 0.13, "#1d1216", 24, 88, taper=0.45)
    p.spots([(97, 0)], 2.6, "#1d1216")
    p.finish((8.5, 2.2), 4.9, iris="#f07a55", mouth=-1.5)
    pectoral(p, (24, -4), "#f0a59b", 0.4)


def pearl_danio(p):
    def banded(c, d, ang):
        red = (np.abs((d * 2.6) % 1 - 0.55) < 0.24)[..., None]
        return np.where(red, hexed("#e2452a"), np.where((d > 0.72)[..., None], hexed("#1c222b"), c))

    d = 1.12
    tetra_fins(p, d, "#e8d9c6", "#f3e8da", alpha=0.95, marks=banded)
    tetra(p, 14.6, back="#26384c", side="#3f5a72", belly="#d98a45", scales=0.1, at=(0.1, 0.88))
    p.on((p.v > 0.74) * (UX < 62), "#e07b36", 0.75)
    p.on(np.hypot((UX - 17) / 5, (UY + 2) / 6) < 1, "#e2553a", 0.9)
    p.spots(p.rows(24, 98, 11.6, (0.22, 0.48, 0.74)), 2.9, "#fbf0cf")
    p.finish((8.5, 2.4), 4.8, iris="#d9c38f", gill=21, mouth=-1.5)
    pectoral(p, (25, -5), "#e8a37c", 0.5)


def zebra(p):
    def lines(c, d, ang):
        s = (np.abs((UY / 4.6 + 0.5) % 1 - 0.5) < 0.27)[..., None]
        return np.where(s, hexed("#23417c"), hexed("#ece6c9"))

    d = 0.95
    tetra_fins(p, d, "#e9e4cd", "#f6f2e2", alpha=0.75)
    p.fin([(56, -9), (59, -23), (66, -23), (78, -14), (86, -5)], (68, 2), "#ece6c9", rays=9, alpha=0.95, marks=lines)
    forked(p, "#ece6c9", spread=16, long=25, marks=lines)
    tetra(p, 12.4, back="#7a7a52", side="#eee7c6", belly="#f4f1e2", scales=0.06)
    for v in (0.24, 0.42, 0.6, 0.78):
        p.stripe(v, 0.052, "#213f7e", 15, 101)
    p.line([(1, -1), (4, -8)], 0.7, "#d9d2b0", 0.4)
    p.finish((8, 2), 4.2, iris="#e4d79a", mouth=-1)
    pectoral(p, (24, -4), "#f2eed8", 0.4)


def cherry_barb(p):
    d = 1.14
    tetra_fins(p, d, "#c4222a", "#e2646a", alpha=0.92)
    tetra(p, 15, back="#7d1d20", side="#cf2f35", belly="#e36a66", scales=0.2, size=5.2)
    p.stripe(0.45, 0.09, "#4a1216", 6, 99, 0.85)
    p.stripe(0.32, 0.03, "#f3a18f", 14, 90, 0.6)
    p.finish((8.5, 2.6), 4.3, iris="#e9b39a", mouth=-2)
    pectoral(p, (24, -5), "#e88a88", 0.5)


def tiger_barb(p):
    top = outline(X9, [0, 6, 14, 22, 23.5, 18, 11.5, 7, 6.4])
    low = outline(X9, [-1, -5.5, -12, -19, -21, -16, -10, -6.4, -6])
    p.fin([(42, 21), (47, 38), (52, 39), (62, 26), (66, 15)], (50, 8), "#17181b", "#17181b", rays=8, edge="#e2432b")
    p.fin([(60, -16), (64, -30), (69, -30), (76, -19), (80, -9)], (68, 0), "#e2563a", "#f0906d", rays=7)
    p.fin([(40, -19), (43, -31), (48, -30), (50, -19)], (43, -10), "#d9331f", "#ee7a55", rays=5)
    forked(p, "#e2532f", "#f2a27a", spread=20, long=27, stem=6)
    p.body(top, low, back="#a7843a", side="#e0b04c", belly="#f0ddb0", scales=0.24, size=5.6)
    for x, h, l in ((9.5, 3.2, 1), (31, 5.2, 2), (64, 5, -2), (94, 3.4, 0)):
        p.bar(x, h, "#15171a", lean=l, taper=0.25)
    p.finish((9.5, 4), 4.6, iris="#d9b04a", gill=24, mouth=-1)
    p.on(np.clip((5 - UX) / 3, 0, 1), "#e06038", 0.8)
    pectoral(p, (26, -7), "#eecb8c", 0.45)


# ---------------------------------------------------------------- livebearers
def liver(p, deep, **k):
    d = deep / 13
    top = outline(X9, [1.5, 4.6 * d, 8.4 * d, 12 * d, 12.8 * d, 11 * d, 8.8 * d, 7.4 * d, 7 * d])
    low = outline(X9, [0.4, -3.4 * d, -8 * d, -12.4 * d, -13.4 * d, -10.2 * d, -7.8 * d, -6.8 * d, -6.6 * d])
    p.body(top, low, **k)


def guppy(p):
    def lace(c, d, ang):
        n = np.sin(ang * 34) * np.sin(d * 24)
        c = np.where((n > 0.45)[..., None], hexed("#26313c"), c)
        return np.where((d < 0.42)[..., None], c * 0.75 + hexed("#2f9fb0") * 0.25, c)

    p.fin([(96, 6), (112, 19), (136, 31), (146, 27), (147, 0), (146, -27), (136, -31), (112, -19), (96, -6)], (90, 0), "#f0872d", "#ffc545", rays=15, marks=lace)
    p.fin([(50, 9), (56, 22), (74, 26), (82, 20), (66, 10)], (50, 4), "#f29a35", "#ffd05c", rays=8)
    p.fin([(52, -9), (58, -17), (63, -15), (62, -8)], (54, -4), "#e2b48a", rays=4, alpha=0.8)
    liver(p, 10.5, back="#5d6b56", side="#7f9c92", belly="#d8d8c4", scales=0.14, size=4.4)
    p.on(np.hypot((UX - 72) / 15, (UY - 1) / 7) < 1, "#2fb7bd", 0.85)
    p.on(np.hypot((UX - 88) / 8, (UY + 2) / 4.4) < 1, "#e8622a", 0.9)
    p.spots([(45, 3.5), (58, -3)], 2.8, "#1a2026")
    p.on(np.hypot((UX - 35) / 7, (UY + 3) / 3.6) < 1, "#ec7a34", 0.8)
    p.finish((8, 2.4), 3.9, iris="#cfd6c0", mouth=0.5)
    pectoral(p, (24, -3), "#dfe2d2", 0.4)


def endler(p):
    def sword(c, d, ang):
        edge = np.abs(UY) > 7.5
        return np.where(edge[..., None], hexed("#f58a25"), hexed("#cfe0cf"))

    p.fin([(97, 7), (112, 12), (130, 13.5), (124, 5), (122, 0), (124, -5), (130, -13.5), (112, -12), (97, -7)], (88, 0), "#dbe6d8", rays=9, marks=sword, alpha=0.9)
    p.fin([(50, 9), (54, 20), (66, 21), (68, 11)], (54, 3), "#e7913a", "#f6c774", rays=6, alpha=0.9)
    p.fin([(52, -9), (58, -17), (63, -15), (62, -8)], (54, -4), "#d9cba0", rays=4, alpha=0.8)
    liver(p, 11, back="#5b6b3a", side="#86a14d", belly="#d9d8b4", scales=0.1)
    p.on(np.hypot((UX - 58) / 17, (UY - 3) / 5) < 1, "#2fd27c", 0.9)
    p.on(np.hypot((UX - 82) / 13, (UY + 1) / 5.5) < 1, "#f2822a", 0.92)
    p.on(np.hypot((UX - 37) / 9, (UY + 1) / 5) < 1, "#ef7a2c", 0.9)
    p.on(np.hypot((UX - 50) / 4, (UY + 3) / 5) < 1, "#15191c", 0.95)
    p.on(np.hypot((UX - 72) / 5, (UY - 5) / 2.6) < 1, "#15191c", 0.9)
    p.stripe(0.4, 0.05, "#7bf0c4", 30, 66, 0.8)
    p.finish((8.4, 2.4), 4.2, iris="#d8dfb6", mouth=0.5)
    pectoral(p, (24, -3), "#dfe2c0", 0.4)


def platy(p):
    fan(p, "#e2541d", "#f79a4a", spread=17, long=25, stem=9)
    p.fin([(42, 15), (46, 31), (58, 33), (66, 25), (68, 12)], (50, 4), "#d8481a", "#f78a3e", rays=9)
    p.fin([(54, -12), (58, -25), (66, -24), (72, -11)], (60, -2), "#e0591f", "#f9ab62", rays=6)
    p.fin([(38, -16), (42, -26), (48, -25), (48, -15)], (41, -8), "#e2611f", "#f9ab62", rays=4)
    liver(p, 18.5, back="#b83d12", side="#ee6a24", belly="#f9b06a", scales=0.2, size=5.4)
    p.finish((8.6, 3), 4.6, iris="#f2c58a", gill=23, mouth=0.5)
    pectoral(p, (26, -5), "#f9b878", 0.55)


def molly(p):
    fan(p, "#24282e", "#3d444d", spread=18, long=26, stem=9)
    p.fin([(34, 14), (38, 36), (54, 39), (68, 33), (74, 11)], (50, 2), "#262a31", "#4a525d", rays=11)
    p.fin([(56, -12), (60, -25), (67, -24), (72, -10)], (61, -2), "#262a31", "#4a525d", rays=5)
    p.fin([(38, -16), (42, -27), (48, -25), (48, -14)], (41, -8), "#262a31", "#4a525d", rays=4)
    liver(p, 17.5, back="#262c33", side="#4c5661", belly="#333a43", scales=0.3, size=5.2, shine=0.9)
    p.finish((8.4, 3), 4.2, iris="#a9a07a", gill=23, mouth=0.5)
    pectoral(p, (26, -5), "#4b535e", 0.6)


def killifish(p):
    def lyre(c, d, ang):
        c = np.where((np.abs(UY) > 11.5)[..., None], hexed("#f6c04c"), c)
        n = np.sin(UX * 1.3) * np.sin(UY * 1.5)
        return np.where(((n > 0.35) & (np.abs(UY) < 11))[..., None], hexed("#8e1f1c"), c)

    p.fin([(97, 7), (110, 14), (142, 24), (126, 11), (121, 0), (126, -11), (142, -24), (110, -14), (97, -7)], (86, 0), "#d97d33", "#e08a3b", rays=11, marks=lyre)
    p.fin([(58, 10), (64, 21), (82, 24), (90, 17), (84, 7)], (70, 2), "#d9812f", "#f4c253", rays=9)
    p.fin([(54, -10), (60, -21), (80, -24), (90, -17), (86, -7)], (70, 0), "#d9812f", "#f4c253", rays=10)
    top = outline(X9, [3, 6.6, 10, 11.6, 12, 11.4, 9.4, 7.6, 7])
    low = outline(X9, [1.6, -3.6, -8.6, -11.4, -12, -10.6, -8.4, -7, -6.6])
    p.body(top, low, back="#8a4a22", side="#cf7a38", belly="#ecb47c", scales=0.14)
    p.on((UX > 22) * (UX < 66) * (np.abs(p.v - 0.42) < 0.16), "#4fa7b8", 0.55)
    p.spots(p.rows(16, 98, 8, (0.28, 0.46, 0.64)), 1.5, "#a3211c")
    p.finish((8, 4), 4.6, iris="#e8c27a", mouth=2)
    pectoral(p, (24, -3), "#f0b070", 0.55)


def hatchet(p):
    top = outline(X9, [4, 6.4, 8.6, 9.8, 10, 9.8, 9, 6.8, 5.6])
    low = outline(X9, [2, -6, -20, -33, -35, -24, -10, -1, -1])
    p.fin([(66, 9), (70, 18), (76, 17), (78, 8)], (70, 2), "#c6c8b4", rays=5, alpha=0.85)
    p.fin([(58, -23), (66, -22), (86, -8), (94, -4), (90, -1), (70, -9)], (72, 2), "#c9ccb8", rays=11, alpha=0.8)
    p.fin([(97, 6), (106, 12), (124, 18), (120, 11), (112, 2), (120, -8), (123, -14), (106, -7), (97, -2)], (90, 2), "#cfd2c0", rays=9, alpha=0.8)
    p.body(top, low, back="#6e6a42", side="#c8ccbb", belly="#e6e8dc", scales=0.16, size=4.6, shine=0.6, at=(0.1, 0.8))
    p.stripe(0.18, 0.025, "#3f4438", 18, 98, 0.8)
    p.on(np.sin((UX * 0.9 + UY * 1.1)) > 0.72, "#8f9684", 0.4)
    p.finish((8.5, 2.6), 4.8, iris="#e2e4d2", gill=20, mouth=3)
    p.fin([(24, -3), (34, 12), (52, 24), (58, 23), (44, 6), (30, -8)], (22, -6), "#e2e4d4", "#f6f7ee", rays=7, alpha=0.9)


# ------------------------------------------------------------------ gouramis
def gourami(p, deep, colours, fins, threads, marks=None, **k):
    d = deep / 22
    top = outline(X9, [1, 7 * d, 15 * d, 21.5 * d, 23 * d, 20 * d, 14.5 * d, 9 * d, 8 * d])
    low = outline(X9, [-0.6, -6 * d, -14 * d, -21 * d, -23 * d, -21 * d, -15.5 * d, -9.5 * d, -8 * d])
    base, tip = fins
    p.fin([(32, 19 * d), (40, 29 * d), (62, 33 * d), (84, 29 * d), (95, 24 * d), (90, 9 * d)], (58, -20), base, tip, rays=17, marks=marks, edge=k.pop("rim", None))
    p.fin([(30, -18 * d), (40, -29 * d), (64, -35 * d), (88, -31 * d), (97, -22 * d), (92, -7 * d)], (60, 24), base, tip, rays=19, marks=marks)
    fan(p, base, tip, spread=16, long=24, stem=7.5, marks=marks)
    p.body(top, low, *colours, **k)
    for bend, at in ((8, 25), (-3, 28)):
        p.line([(at, -15 * d), (at + 12 + bend, -30 * d), (at + 24 + bend, -44 * d), (at + 46 + bend * 1.5, -50 * d)], 2.1, threads, 0.2)
    pectoral(p, (27, -5), "#e8ded0", 0.35, 1.1)


def dwarf_gourami(p):
    def checks(c, d, ang):
        n = np.sin(ang * 46) * np.sin(d * 40)
        return np.where((n > 0.25)[..., None], hexed("#e0482a"), c)

    gourami(p, 22, ("#2b6f9c", "#3a9cc4", "#5fb9cf"), ("#2f86b6", "#e2512c"), "#ee8a3a", checks, scales=0.14, size=5)
    for x in np.arange(24, 104, 9.4):
        p.bar(x, 2.5, "#d43f22", lean=-9, v0=0.05, v1=0.97)
    p.on((UX < 22) * (p.v > 0.55), "#3fc2dc", 0.8)
    p.on((UX < 20) * (p.v < 0.4), "#9a4a2c", 0.6)
    p.finish((9, 3.4), 4.6, iris="#e2512c", gill=23, mouth=0)


def pearl_gourami(p):
    def dots(c, d, ang):
        n = np.sin(UX * 1.25) * np.sin(UY * 1.25)
        return np.where((n > 0.3)[..., None], hexed("#f3ead6"), c)

    gourami(p, 21, ("#8d7452", "#b89d78", "#d99257"), ("#a98c69", "#d8c4a4"), "#e8843a", dots, scales=0.05)
    p.on((p.v > 0.6) * (UX < 38), "#e0702c", 0.8)
    p.spots(p.rows(20, 100, 5.4, (0.1, 0.23, 0.36, 0.5, 0.64, 0.78, 0.92)), 1.45, "#f5eddb")
    p.stripe(0.47, 0.045, "#2a1d18", 1, 97)
    p.spots([(97, 0)], 3, "#2a1d18")
    p.finish((9.4, 3), 4.6, iris="#e8a24c", gill=23, mouth=0)


def honey(_):
    """Truman's own, cut from his photo."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / "gourami-and-loach.jpeg"
    if not path.exists():
        path.write_bytes(urllib.request.urlopen(GOURAMI, timeout=120).read())
    im = Image.open(path).convert("RGB")
    k = im.width / 1400
    x0, y0, x1, y1 = 672, 352, 1220, 690
    im = np.asarray(im.crop([round(v * k) for v in (x0, y0, x1, y1)]).resize(((x1 - x0) * 2, (y1 - y0) * 2), Image.LANCZOS), np.float32)
    q = (smooth(GOURAMI_EDGE, closed=True) - (x0, y0)) * 2
    m = np.zeros(im.shape[:2], np.uint8)
    cv2.fillPoly(m, [np.round(q * 8).astype(np.int32)], 255, cv2.LINE_AA, 3)
    rgb = im.copy()
    # The flash washed it out: bring back the honey it has in the tank, with
    # its back and belly further apart.
    lum = rgb.mean(2, keepdims=True)
    rgb = np.clip(rgb * np.array([1.0, 0.8, 0.5]) * 1.04 + (rgb - lum) * 0.5, 0, 255)
    rgb = np.clip(150 + (rgb - 150) * 1.28 + np.array([12, 0, -12]), 0, 255)
    yy, xx = np.mgrid[0 : im.shape[0], 0 : im.shape[1]]
    X, Y = xx / 2 + x0, yy / 2 + y0

    def tint(pts, colour, k, soft=5):
        nonlocal rgb
        z = np.zeros(im.shape[:2], np.uint8)
        cv2.fillPoly(z, [((np.array(pts, np.float32) - (x0, y0)) * 2).astype(np.int32)], 1)
        z = cv2.GaussianBlur(z.astype(np.float32), (0, 0), soft)[..., None] * k
        grain = np.clip(lum / 170, 0.55, 1.25)
        rgb = rgb * (1 - z) + np.array(colour) * grain * z

    # Its fins, which are the same orange all the way out in life.
    tint([(860, 366), (905, 362), (1000, 380), (1095, 428), (1136, 462), (1108, 478), (1060, 446), (990, 410), (900, 388)], (214, 84, 22), 0.8)
    tint([(870, 566), (960, 596), (1055, 606), (1100, 580), (1098, 556), (1108, 612), (1010, 622), (900, 600)], (214, 84, 22), 0.75)
    tint([(1112, 486), (1205, 470), (1160, 570), (1148, 598), (1104, 556)], (205, 74, 18), 0.7)
    for pts, w in (([(790, 540), (822, 585), (870, 640), (932, 669)], 11), ([(800, 542), (850, 547), (940, 549), (1035, 551)], 9)):
        t = (smooth(pts) - (x0, y0)) * 2
        for a, b in zip(t, t[1:]):
            cv2.line(m, tuple(a.astype(int).tolist()), tuple(b.astype(int).tolist()), 255, w, cv2.LINE_AA)
            cv2.line(rgb, tuple(a.astype(int).tolist()), tuple(b.astype(int).tolist()), (255, 214, 140), w, cv2.LINE_AA)
    # Its eye, a little bigger than life so it's still there at 30 pixels.
    d = np.hypot(X - 755, Y - 427)
    for r, colour in ((36, (196, 78, 24)), (27, (18, 14, 14))):
        k = np.clip((r - d) * 2 + 0.5, 0, 1)[..., None]
        rgb = rgb * (1 - k) + np.array(colour) * k
    k = np.clip((9 - np.hypot(X - 746, Y - 416)) * 2 + 0.5, 0, 1)[..., None]
    rgb = rgb * (1 - k) + np.array((250, 250, 245)) * k
    a = m.astype(np.float32) / 255
    ys, xs = np.nonzero(a > 0.3)
    box = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    rgb, a = rgb[box][:, ::-1].astype(np.float32), a[box][:, ::-1]
    return rgb, a, 1 - (1100 - 687) / (1204 - 687)


# ---------------------------------------------------------- betta and cichlids
def betta(p):
    def silk(c, d, ang):
        k = np.clip((d - 0.35) / 0.5, 0, 1)[..., None]
        return c * (1 - k * 0.25) + hexed("#ff5fa8") * k * 0.25

    p.fin([(96, 7), (112, 30), (138, 44), (164, 40), (176, 14), (170, -18), (148, -40), (118, -34), (96, -7)], (88, 0), "#a3215f", "#e0407f", rays=21, dark=0.55, marks=silk)
    p.fin([(42, 11), (46, 34), (66, 50), (94, 48), (104, 34), (84, 10)], (60, -8), "#8f1e63", "#dc3f86", rays=13, dark=0.55, marks=silk)
    p.fin([(36, -10), (42, -30), (64, -50), (96, -58), (112, -44), (96, -8)], (62, 12), "#8f1e63", "#dc3f86", rays=17, dark=0.55, marks=silk)
    p.fin([(28, -10), (32, -26), (44, -46), (47, -40), (38, -18), (34, -10)], (30, -6), "#c12a63", "#f08ab0", rays=4)
    top = outline(X9, [3, 7, 10.4, 12, 12.4, 11.4, 9.8, 8, 7.4])
    low = outline(X9, [1, -4, -9, -12, -12.4, -11.2, -9.4, -7.6, -7.2])
    p.body(top, low, back="#1f2f86", side="#3350cf", belly="#4a5bd0", scales=0.3, size=4.8, shine=0.8)
    p.on(p.v * 0 + (np.sin(UX * 1.35 + UY * 0.6) > 0.55) * (UX > 24), "#4fb0f2", 0.5)
    p.on(np.clip((17 - UX) / 6, 0, 1), "#232b52", 0.75)
    p.finish((8.4, 3.4), 4.1, iris="#d6b05a", gill=22, mouth=1.5)
    pectoral(p, (25, -3), "#e08ab8", 0.6, 1.2)


def ram(p, colours, dorsal, tailed, deep=22):
    d = deep / 22
    top = outline(X9, [0, 8 * d, 16.5 * d, 22.5 * d, 23 * d, 19 * d, 13 * d, 8.4 * d, 7.6 * d])
    low = outline(X9, [-2, -7 * d, -14 * d, -19 * d, -20.5 * d, -18 * d, -12.5 * d, -8.4 * d, -7.6 * d])
    dorsal()
    tailed()
    p.body(top, low, *colours, scales=0.22, size=5.4)


def german_ram(p):
    def gems(c, d, ang):
        n = np.sin(UX * 1.05) * np.sin(UY * 1.05)
        return np.where((n > 0.42)[..., None], hexed("#59c7f0"), c)

    def dorsal():
        p.fin([(27, 21), (29, 40), (33, 47), (40, 37), (60, 36), (82, 36), (94, 31), (88, 10)], (56, -14), "#c97a3f", "#e06a3a", rays=17, marks=gems)
        p.fin([(27, 20), (29, 39), (33, 47), (38, 36), (37, 21)], (32, 10), "#15171c", rays=4)
        p.fin([(56, -17), (62, -31), (84, -36), (94, -30), (88, -8)], (72, 8), "#c97a3f", "#e06a3a", rays=11, marks=gems)
        p.fin([(30, -18), (34, -36), (40, -43), (42, -30), (42, -19)], (34, -10), "#b8402f", "#e0714f", rays=4)

    ram(p, ("#b08a35", "#d9b648", "#e8a0a0"), dorsal, lambda: fan(p, "#d29a55", "#e4a26a", spread=17, long=26, stem=7.6, marks=gems))
    p.on((UX > 48), "#4f8fd2", 0.45)
    p.on(np.clip((26 - UX) / 8, 0, 1), "#f0c43a", 0.8)
    p.spots(p.rows(28, 98, 6.4, (0.16, 0.32, 0.48, 0.64, 0.8)), 1.35, "#63d0f7")
    p.bar(9.6, 2.5, "#15171c", lean=-4)
    p.spots([(47, 5)], 5.2, "#15171c")
    p.finish((9.6, 4.4), 4.6, iris="#d63a2c", gill=25, mouth=-2)
    pectoral(p, (28, -4), "#eacb9a", 0.45)


def bolivian_ram(p):
    def dorsal():
        p.fin([(27, 21), (31, 37), (56, 36), (80, 36), (99, 30), (88, 10)], (56, -14), "#b79a62", "#d2593a", rays=18, edge="#dc4a30")
        p.fin([(56, -17), (62, -30), (84, -35), (99, -30), (88, -8)], (72, 8), "#c7a56b", "#d2693f", rays=11)
        p.fin([(30, -18), (34, -36), (40, -44), (42, -30), (42, -19)], (34, -10), "#c96a3f", "#e29a6a", rays=4)

    def tail():
        p.fin([(97, 7), (108, 14), (134, 24), (122, 10), (120, 0), (122, -10), (134, -24), (108, -14), (97, -7)], (86, 0), "#c9ab70", "#dd5533", rays=11, edge="#dc4a30")

    ram(p, ("#8a7a4b", "#bda565", "#e2cf9c"), dorsal, tail, 20)
    for x in (34, 58, 72, 86):
        p.bar(x, 2.6, "#7d6c42", alpha=0.5)
    p.on(np.clip((24 - UX) / 8, 0, 1) * (p.v > 0.4), "#e8b04e", 0.7)
    p.bar(9.4, 2.1, "#1b1a18", lean=-4)
    p.spots([(48, 3)], 4.6, "#1b1a18")
    p.spots(p.rows(26, 96, 9, (0.4, 0.62)), 1, "#7cc6d8", 0.8)
    p.finish((9.4, 4), 4.4, iris="#d9803a", gill=25, mouth=-2)
    pectoral(p, (28, -4), "#e2cf9c", 0.45)


def angel(p):
    def bars(c, d, ang):
        dark = (np.abs(UX - 34 - np.abs(UY) * 0.16) < 5.5) | (np.abs(UX - 66 - np.abs(UY) * 0.34) < 9)
        return np.where((dark & (np.abs(UY) > 26))[..., None], hexed("#1d2126"), c)

    p.fin([(24, 34), (38, 52), (62, 74), (92, 92), (96, 88), (84, 58), (84, 30), (88, 10)], (46, 0), "#c4c8c6", "#e4e8e6", rays=15, marks=bars)
    p.fin([(30, -36), (42, -54), (66, -76), (98, -92), (101, -87), (86, -56), (84, -30), (90, -9)], (46, 4), "#c4c8c6", "#e4e8e6", rays=15, marks=bars)
    p.fin([(97, 9), (108, 17), (132, 27), (124, 10), (122, 0), (124, -10), (132, -27), (108, -17), (97, -9)], (86, 0), "#cfd3d1", "#eef1ef", rays=11)
    xs = (0, 5, 13, 26, 42, 58, 74, 90, 100)
    p.body(outline(xs, [2, 11, 22, 35, 41, 37, 25, 12, 9.6]), outline(xs, [-1, -9, -21, -35, -41, -37, -25, -12, -9.4]), back="#a89f7a", side="#d5d9d8", belly="#f0f2f0", scales=0.2, size=4.8, shine=0.5)
    p.bar(11, 2.7, "#1d2126", lean=-7)
    p.bar(36, 4.6, "#1d2126", lean=-2)
    p.bar(68, 6.4, "#1d2126", lean=0)
    p.bar(97, 3, "#1d2126")
    for a, b in ((0, 0), (5, -3)):
        p.line([(28 + a, -34), (33 + a, -58), (40 + a, -78), (52 + a, -92 - b)], 2.4, "#e3e6e4", 0.3)
    p.finish((10.6, 5), 4.8, iris="#e0a13c", gill=25, mouth=0)
    pectoral(p, (29, -3), "#eef0ee", 0.4, 1.1)


# ------------------------------------------------------------ on the bottom
def cory(p, colours, dorsal, fins, tall=1.0, **k):
    top = outline(X9, [-4, 3, 12.5 * tall, 20 * tall, 18.6 * tall, 14 * tall, 10 * tall, 8, 7.6])
    low = outline(X9, [-8, -11.6, -13.4, -14, -13.6, -12, -9.4, -6.4, -5.8])
    base, tip = fins
    p.fin([(97, 7), (108, 13), (128, 22), (124, 14), (113, 1), (123, -11), (127, -17), (108, -9), (97, -5)], (88, 0), base, tip, rays=11, alpha=0.95)
    p.fin([(27, 18 * tall), (28, 38 * tall), (33, 41 * tall), (44, 27 * tall), (48, 17 * tall)], (32, 8), dorsal, tip if dorsal == base else dorsal, rays=6)
    p.fin([(76, 9), (80, 16), (85, 14), (86, 8)], (79, 4), dorsal, rays=3)
    p.fin([(68, -10), (72, -20), (79, -18), (80, -8)], (72, -2), base, tip, rays=5, alpha=0.95)
    p.fin([(38, -13), (43, -23), (52, -21), (50, -13)], (41, -8), base, tip, rays=5, alpha=0.95)
    p.body(top, low, *colours, **k)
    for b in ((-5, -15), (-1, -17), (3, -17.5)):
        p.line([(2, -7.5), b], 1.0, tip, 0.4)


def plates(p, alpha=0.3):
    """The rows of bony plates down a cory's side."""
    for x in np.arange(29, 100, 4.6):
        p.bar(x, 0.5, "#000000", lean=np.sign(1) * 0, v0=0.12, v1=0.86, alpha=alpha)
    p.stripe(0.5, 0.012, "#000000", 28, 100, alpha)


def pygmy(p):
    cory(p, ("#6d6d58", "#c2c3ac", "#e9e6d3"), "#cfcdb6", ("#d3d1bb", "#efecd9"), 0.82, scales=0)
    p.stripe(0.52, 0.085, "#15171a", 1, 104)
    p.stripe(0.86, 0.03, "#3a3a34", 30, 92, 0.7)
    plates(p, 0.16)
    p.finish((10, 3.2), 4.4, iris="#dcd8bd", gill=0)
    pectoral(p, (23, -9), "#e4e1cc", 0.9, 1.1, -1)
    p.spots([(99, 0)], 3, "#15171a")


def bronze(p):
    cory(p, ("#5d4a2a", "#a98648", "#dcb98c"), "#c39a5e", ("#c99b5f", "#ecc794"), scales=0)
    p.on((UX > 18) * (p.v > 0.22) * (p.v < 0.62), "#4f8f74", 0.55)
    p.on(np.hypot((UX - 17) / 5, (UY + 1) / 6) < 1, "#69c08c", 0.7)
    plates(p)
    p.finish((10.5, 4.2), 3.9, iris="#d9ab5e", gill=0)
    pectoral(p, (24, -9), "#d9a868", 0.95, 1.2, -1)


def panda(p):
    cory(p, ("#b9a088", "#e6d6c4", "#f6ede0"), "#17181b", ("#e8dccb", "#f8f0e4"), scales=0)
    p.bar(10.5, 5, "#17181b", v0=0, v1=0.74, lean=-3)
    p.on(np.hypot((UX - 92) / 7.4, (UY - 1) / 8.4) < 1, "#17181b")
    plates(p, 0.2)
    p.finish((10.5, 4), 3.7, iris="#8c8378", gill=0)
    pectoral(p, (24, -9), "#efe4d4", 0.95, 1.2, -1)


def oto(p):
    top = outline(X9, [-2, 2.5, 7.4, 10.4, 9.6, 7.8, 6, 4.6, 4.4])
    low = outline(X9, [-6, -7.6, -8.6, -9, -8.4, -7, -5.4, -4, -3.8])
    p.fin([(97, 4), (108, 10), (122, 14), (117, 5), (114, 0), (117, -6), (122, -13), (108, -8), (97, -4)], (88, 0), "#d8c69a", "#efe3c2", rays=9, alpha=0.95)
    p.fin([(30, 9), (33, 25), (38, 26), (46, 15), (47, 8)], (35, 2), "#d2bf92", "#ece0bf", rays=5, alpha=0.95)
    p.fin([(56, -7), (60, -15), (66, -14), (66, -6)], (59, -2), "#d2bf92", rays=4)
    p.fin([(34, -8), (39, -17), (48, -15), (46, -8)], (37, -4), "#d2bf92", "#ece0bf", rays=5)
    p.body(top, low, back="#6b5530", side="#b39a63", belly="#efe5c9", scales=0.24, size=4)
    p.on((np.sin(UX * 0.8) * np.sin(UX * 0.31 + 1) > 0.25) * (p.v < 0.34), "#4a3a20", 0.7)
    p.stripe(0.5, 0.12, "#1f1a13", 0, 101)
    p.stripe(0.33, 0.035, "#ead9a8", 4, 98, 0.8)
    p.finish((12, 2.4), 3.9, iris="#e0cc92", gill=0)
    p.on(np.hypot((UX - 100) / 4, UY / 3.6) < 1, "#1f1a13")
    pectoral(p, (24, -6), "#dccb9f", 0.95, 1.1, -1)


def bristlenose(p):
    top = outline(X9, [-4, 4, 11.6, 16.6, 15, 11.4, 8.6, 7, 6.6])
    low = outline(X9, [-9, -11, -11.6, -11.6, -11, -9.4, -7.6, -5.4, -5])

    def dots(c, d, ang):
        n = np.sin(UX * 1.05 + 1) * np.sin(UY * 1.05)
        return np.where((n > 0.5)[..., None], hexed("#c9b88c"), c)

    p.fin([(97, 7), (110, 15), (130, 20), (128, 6), (125, 0), (129, -10), (134, -21), (110, -12), (97, -5)], (86, 0), "#5a4c36", "#7d6c4c", rays=11, marks=dots)
    p.fin([(30, 15), (31, 41), (37, 45), (56, 32), (64, 11)], (38, -4), "#5a4c36", "#85734f", rays=8, marks=dots)
    p.fin([(78, 8), (82, 17), (87, 15), (87, 7)], (80, 4), "#5a4c36", rays=3)
    p.body(top, low, back="#3a3023", side="#5d4f38", belly="#8d7b5a", scales=0.32, size=5.4)
    p.spots(p.rows(6, 100, 7, (0.12, 0.3, 0.48, 0.66, 0.82)), 1.4, "#d3c296")
    for a, b in ((-9, 4), (-11, -2), (-9, -7), (-5, 8), (-3, 11), (-12, -5)):
        p.line([(3, -2 + b * 0.35), (a, b)], 1.2, "#8d7a56", 0.4)
    p.finish((15, 6), 3.2, iris="#d9b45e", gill=0)
    p.fin([(23, -9), (33, -12), (52, -22), (45, -24), (30, -18)], (20, -8), "#66573d", "#8b7954", rays=5, marks=dots)
    p.fin([(46, -10), (54, -13), (68, -20), (62, -21), (52, -16)], (44, -8), "#66573d", "#8b7954", rays=4)


def kuhli(p):
    """A loach on the move: a worm of a body with a bend in it."""
    t = np.linspace(0, 1, 90)
    x = t * 118
    y = -4 + 5.4 * np.sin(t * 7.2 + 0.6) * (0.35 + 0.65 * t)
    half = np.interp(t, [0, 0.05, 0.15, 0.5, 0.85, 0.97, 1], [2.4, 4.4, 5.6, 6, 5, 3.8, 3.6])
    p.fin([(115, y[-1] + 3), (126, y[-1] + 6.5), (131, y[-1]), (126, y[-1] - 6.5), (115, y[-1] - 3)], (108, y[-1]), "#c98f52", "#e6bb80", rays=7)
    top, low = np.stack([x, y + half], 1), np.stack([x, y - half], 1)
    p.fin([(78, y[59] + 5), (82, y[62] + 10), (88, y[67] + 9), (90, y[68] + 4)], (80, 0), "#d9a869", rays=4)
    p.body([tuple(q) for q in top[::4]] + [tuple(top[-1])], [tuple(q) for q in low[::4]] + [tuple(low[-1])], back="#b06a2c", side="#e79a4b", belly="#f6cd92", scales=0, shine=0.5)
    for i, b in enumerate(np.arange(5, 117, 9.6)):
        p.bar(b, 2.9, "#2c1a12", v0=-0.1, v1=0.84, taper=0.3)
    for b in ((-6, y[0] - 5), (-3, y[0] - 7), (-7, y[0] - 1)):
        p.line([(1, y[0] - 1), b], 0.9, "#e2b47c", 0.4)
    p.finish((6.5, y[4] + 1.4), 1.7, iris="#1a1210", gill=0)


def shrimp(p, shell, dark, pale, marks, clear=1.0):
    """Rostrum, carapace, six segments with a bend, a fan of a tail, legs."""
    # Legs and feelers are drawn thicker than they are, or they'd be lost at
    # the size the tank shows them.
    for i, x in enumerate((13, 21, 29, 37)):
        p.line([(x, -6), (x - 3 + i, -13), (x - 8 + i * 1.6, -22)], 2.3, dark, 0.25)
    for x in (50, 59, 68):
        p.line([(x, -8), (x + 1, -14), (x + 5, -17)], 3, dark, 0.3)
    for s in ((-34, 22), (-38, 1)):
        p.line([(3, 3), (-12, s[1] * 0.75 + 4), s], 2.3, pale, 0.2)
    p.line([(3, 2), (-9, -4), (-17, -3)], 2.2, pale, 0.3)
    p.fin([(97, -6), (110, 1), (120, 0), (121, -8), (116, -15), (106, -16), (97, -13)], (92, -8), shell, pale, rays=5)
    top = [(-9, 6), (0, 4.6), (8, 7), (22, 10.6), (38, 11.4), (52, 13), (66, 12), (80, 6), (92, -2), (100, -6)]
    low = [(-9, 5), (0, 1.4), (8, -3), (22, -8), (38, -8.6), (52, -8), (66, -8.4), (80, -10.4), (92, -12.6), (100, -13)]
    p.body(top, low, back=dark, side=shell, belly=pale, scales=0, shine=0.7, at=(0.1, 0.8))
    for x in (39, 50, 61, 72, 83, 93):
        p.bar(x, 0.75, dark, lean=5, alpha=0.8)
    marks(p)
    p.finish((4.5, 4.4), 2.5, iris="#14110f", gill=0)


def cherry_shrimp(p):
    def m(p):
        p.stripe(0.2, 0.05, "#ff8f86", 10, 96, 0.55)
        p.on(np.hypot((UX - 18) / 9, (UY - 2) / 5) < 1, "#8f1218", 0.45)

    shrimp(p, "#d8262b", "#a0151c", "#f0685f", m)


def amano_shrimp(p):
    def m(p):
        p.stripe(0.1, 0.05, "#efe9d2", 6, 96, 0.75)
        p.spots(p.rows(12, 96, 7.4, (0.42, 0.62)), 1.75, "#8c3f2a")
        p.stripe(0.82, 0.03, "#8c3f2a", 14, 92, 0.5)

    shrimp(p, "#b9bd9f", "#7e8468", "#dfe0cb", m)


def ghost_shrimp(p):
    def m(p):
        p.stripe(0.5, 0.05, "#8a9aa0", 30, 94, 0.55)
        p.on(np.hypot((UX - 20) / 8, (UY - 2) / 4.4) < 1, "#9c8a5e", 0.75)
        for x in (50, 72, 93):
            p.bar(x, 1.2, "#d98a4a", alpha=0.5, lean=5)

    shrimp(p, "#c6d4d8", "#8fa3aa", "#eef5f6", m)


def nerite(p):
    p.fin([(2, -14), (10, -10), (50, -9), (92, -10), (100, -15), (50, -17)], (50, 20), "#5b4c38", "#7b6a4e", rays=2)
    p.line([(8, -12), (-3, -7), (-8, -3)], 3, "#7b6a4e", 0.4)
    p.line([(10, -12), (0, -12), (-6, -11)], 2.8, "#7b6a4e", 0.4)
    top = outline((8, 12, 22, 38, 54, 70, 84, 92, 96), [-8, 6, 22, 33, 36, 32, 20, 6, -6])
    low = outline((8, 12, 22, 38, 54, 70, 84, 92, 96), [-10, -12, -12.6, -13, -13, -13, -12.6, -12, -10])
    p.body(top, low, back="#a8843f", side="#c49c4d", belly="#a37c38", scales=0, shine=0.9)
    a = np.arctan2(UY + 14, UX - 86)
    r = np.hypot(UX - 86, UY + 14)
    p.on(np.sin(a * 21 + np.sin(r * 0.22) * 0.8) > 0.15, "#241a12")
    p.gill = 0
    v = p.v
    p.rgb = np.where(p.m[..., None] > 0.5, p.rgb * (1 + 0.5 * np.exp(-(((v - 0.22) / 0.12) ** 2)) - 0.45 * np.clip((v - 0.55) / 0.45, 0, 1))[..., None], p.rgb)


def mystery(p):
    p.fin([(-2, -26), (8, -20), (40, -18), (84, -19), (98, -27), (48, -30)], (50, 20), "#8a7a52", "#b8a674", rays=2)
    p.line([(8, -24), (-8, -14), (-18, 0)], 2.8, "#cbb983", 0.5)
    p.line([(8, -24), (-10, -22), (-24, -18)], 2.8, "#cbb983", 0.5)
    whorl = [(12, -14), (14, 8), (30, 26), (52, 31), (72, 22), (84, 4), (80, -14), (58, -21), (30, -21)]
    small = [(62, 12), (72, 28), (88, 28), (97, 14), (90, 0), (74, -2)]
    tip = [(84, 14), (90, 25), (101, 21), (100, 10), (92, 7)]
    for pts, c, d, o in ((tip, "#a8701f", "#7a4c12", (92, 18)), (small, "#cf9628", "#8a5a15", (80, 18)), (whorl, "#eab43c", "#a86f1c", (42, 14))):
        m = p.shape(pts)
        r = np.hypot((UX - o[0]) / 40, (UY - o[1]) / 36)
        c1 = hexed(c) * (1.25 - 0.75 * np.clip(r, 0, 1))[..., None]
        band = (np.sin((UX * 0.55 + UY * 0.2)) > 0.86)[..., None]
        p.lay(m, np.where(band, c1 * 0.82, c1))
        rim = m - cv2.erode(m, np.ones((S * 2, S * 2), np.uint8))
        p.lay(rim, hexed(d), 0.8)
    p.lay(p.shape([(30, 18), (40, 24), (52, 24), (46, 18)]), hexed("#fff0bd"), 0.8)


FISH = {
    "cherry-shrimp": (cherry_shrimp, 104), "amano-shrimp": (amano_shrimp, 116), "ghost-shrimp": (ghost_shrimp, 104),
    "nerite-snail": (nerite, 72), "mystery-snail": (mystery, 84), "pygmy-cory": (pygmy, 96), "bronze-cory": (bronze, 104),
    "panda-cory": (panda, 104), "kuhli-loach": (kuhli, 128), "otocinclus": (oto, 100), "bristlenose-pleco": (bristlenose, 128),
    "ember-tetra": (ember, 92), "neon-tetra": (neon, 100), "cardinal-tetra": (cardinal, 104), "rummynose-tetra": (rummynose, 104),
    "black-neon-tetra": (black_neon, 100), "harlequin-rasbora": (harlequin, 100), "chili-rasbora": (chili, 88),
    "celestial-pearl-danio": (pearl_danio, 104), "zebra-danio": (zebra, 104), "guppy": (guppy, 112), "endlers": (endler, 96),
    "platy": (platy, 108), "molly": (molly, 120), "cherry-barb": (cherry_barb, 104), "tiger-barb": (tiger_barb, 112),
    "honey-gourami": (honey, 124), "dwarf-gourami": (dwarf_gourami, 116), "pearl-gourami": (pearl_gourami, 128),
    "betta": (betta, 136), "german-blue-ram": (german_ram, 112), "bolivian-ram": (bolivian_ram, 112),
    "angelfish": (angel, 128), "hatchetfish": (hatchet, 100), "killifish": (killifish, 112),
}


def make(sid):
    f, long = FISH[sid]
    if f is honey:
        rgb, a, root = honey(None)
        size = (long, round(rgb.shape[0] * long / rgb.shape[1]))
        aa = cv2.resize(a, size, interpolation=cv2.INTER_AREA)[..., None]
        c = cv2.resize(rgb * a[..., None], size, interpolation=cv2.INTER_AREA) / np.maximum(aa, 1e-3)
        return np.dstack([np.clip(c, 0, 255), aa * 255]).astype(np.uint8), root
    p = Painter()
    f(p)
    return p.image(long)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview")
    args = ap.parse_args()
    art = {sid: make(sid) for sid in FISH}
    # Pack them in rows, tallest first, two clear pixels between.
    width = 780
    x = y = row = 0
    boxes = {}
    for sid, (im, root) in sorted(art.items(), key=lambda kv: -kv[1][0].shape[0]):
        h, w = im.shape[:2]
        if x + w > width:
            x, y, row = 0, y + row + 2, 0
        boxes[sid] = [x, y, w, h, round(float(root), 3)]
        x, row = x + w + 2, max(row, h)
    sheet = np.zeros((y + row, width, 4), np.uint8)
    for sid, (bx, by, w, h, _) in boxes.items():
        sheet[by : by + h, bx : bx + w] = art[sid][0]
    out = ROOT / "public/aquarium"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet, "RGBA").save(out / f"fish-{VERSION}.webp", quality=88, alpha_quality=90, method=6)
    data = {"src": f"/aquarium/fish-{VERSION}.webp", "fish": {k: boxes[k] for k in FISH}}
    (ROOT / "src/lib/hobbies/aquarium-fish.json").write_text(json.dumps(data, indent=1) + "\n")
    print(sheet.shape, (out / f"fish-{VERSION}.webp").stat().st_size)
    if args.preview:
        ground = Image.new("RGBA", (width, sheet.shape[0]), (24, 44, 58, 255))
        Image.alpha_composite(ground, Image.fromarray(sheet, "RGBA")).convert("RGB").resize((width * 2, sheet.shape[0] * 2), Image.LANCZOS).save(args.preview)


if __name__ == "__main__":
    main()
