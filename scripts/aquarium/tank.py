"""Cut Truman's tank out of his photo of it, piece by piece, for the aquarium.

The lava rock, its moss and anubias, the sword plant, the stems, the clover,
the carpets, the floating plants and the filter all come from the photo at the
bottom of the aquarium page (and one close-up, for the floating plants' pads).
Two things are drawn: the gravel, in the colours his has, and the long grass
behind, which is a blur in the photo.

Coordinates are pixels on the photo at 3000 across. Pieces are saved at SRC of
that on one sheet, public/aquarium/tank-<v>.webp, with where each one is, where
it stood in the photo and the tank's own colours in
src/lib/hobbies/aquarium-tank.json. The browser shrinks them to pixels
(src/lib/hobbies/aquarium-art.ts).

    ~/.cache/stipple-plates/venv/bin/python scripts/aquarium/tank.py [--preview out.png]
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
MEDIA = "https://stphotoprodnowiur.blob.core.windows.net/hobby-media/aquarium-keeping/full/"
VERSION = 1
SRC = 0.28
GROUND = 1345  # where the rock meets the gravel
ROCK_X = 1370  # its middle


def photo(name, width):
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"{name}.jpeg"
    if not path.exists():
        path.write_bytes(urllib.request.urlopen(MEDIA + path.name, timeout=180).read())
    im = Image.open(path).convert("RGB")
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    return np.asarray(im, np.float32)[..., ::-1].copy()


im = photo("aquarium-full-pic", 3000)
H, W = im.shape[:2]
B, G, R = im[..., 0], im[..., 1], im[..., 2]
V = im.max(2)
ROW = np.arange(H)[:, None]


def poly(*p):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(p, np.int32)], 1)
    return m > 0


def box(x0, y0, x1, y1):
    m = np.zeros((H, W), bool)
    m[y0:y1, x0:x1] = True
    return m


def clean(m, least=60, close=3):
    """Drop specks smaller than `least` and close hairline gaps."""
    m = m.astype(np.uint8)
    if close:
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((close, close), np.uint8))
    n, marks, stats, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros(n, bool)
    keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= least
    return keep[marks]


def holes(m, most=400):
    n, marks, stats, _ = cv2.connectedComponentsWithStats((~m).astype(np.uint8), connectivity=4)
    fill = np.zeros(n, bool)
    fill[1:] = stats[1:, cv2.CC_STAT_AREA] < most
    return m | fill[marks]


def biggest(m):
    _, marks, stats, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    return marks == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])


green = (G - B > 22) & (G >= R - 14) & (G > 42)
work = im.copy()
M = {}  # name: (mask, box)

# ---- the sword plant, whole for the end of the tank and without the leaf the
# glass cuts off for anywhere else
sword = poly((2110,895),(2240,960),(2230,940),(2330,960),(2300,830),(2255,680),(2330,720),(2410,770),(2420,660),(2435,585),(2485,585),(2500,700),(2525,690),(2545,570),(2600,660),(2640,700),(2630,560),(2640,380),(2670,375),(2720,430),(2775,545),(2795,490),(2720,345),(2800,395),(2820,500),(2850,620),(2875,690),(2872,560),(2880,350),(2935,348),(2930,440),(2950,520),(2978,470),(2978,1290),(2900,1290),(2790,1310),(2700,1330),(2600,1300),(2500,1300),(2400,1290),(2310,1200),(2190,1040))
sword &= green | ((V > 150) & (G > B + 8))
sword = holes(biggest(clean(sword, 200, 5)), 900)
M["sword"] = (sword, (2100, 330, 2985, 1345))
glass = poly((2830,840),(2870,690),(2905,600),(2985,450),(3000,1345),(2860,1345),(2840,1200),(2990,1040),(2990,870),(2880,960))
tips = poly((2985,300),(2935,520),(2985,860)) | poly((2948,905),(2990,860),(2990,1000),(2900,1010),(2925,960)) | poly((2985,1000),(2972,1050),(2940,1130),(2960,1200),(2985,1300))
M["sword2"] = (holes(biggest(clean(sword & ~glass, 200, 3)), 900) & ~tips, (2100, 330, 2985, 1345))

# ---- the tall stem and the short one beside it
stem = poly((395,218),(440,225),(480,213),(548,216),(545,270),(556,290),(545,330),(540,350),(547,365),(520,378),(537,410),(532,435),(540,455),(515,470),(530,478),(570,490),(612,478),(602,512),(565,545),(620,558),(640,600),(600,608),(582,640),(612,678),(592,704),(577,740),(562,757),(545,770),(530,790),(560,812),(567,860),(530,872),(514,835),(505,800),(482,792),(472,835),(458,900),(445,1000),(438,1100),(430,1235),(345,1235),(357,1100),(364,950),(370,872),(355,890),(320,922),(288,907),(298,870),(345,865),(350,850),(335,800),(358,780),(366,700),(330,712),(293,692),(298,648),(345,650),(366,640),(362,602),(330,592),(308,572),(338,550),(303,527),(303,498),(350,500),(308,472),(308,443),(370,438),(420,433),(428,420),(400,400),(378,360),(368,320),(378,288),(410,290),(398,250))
stem &= ~poly((392,940),(425,940),(400,1240),(374,1240))
short = poly((165,690),(195,654),(232,658),(243,690),(237,715),(282,730),(277,762),(242,766),(238,790),(282,805),(292,850),(272,872),(247,872),(248,960),(262,1050),(296,1130),(275,1152),(238,1060),(224,950),(221,872),(213,842),(168,832),(158,800),(185,770),(210,755),(203,735),(165,712))
work[(stem | short) & (ROW > 1000) & (V > 90)] = (18, 58, 40)  # glints on the stalks
M["stem"] = (stem, (280, 205, 650, 1240))
M["stem2"] = (short, (150, 645, 300, 1160))

# ---- the clover: whole pads, not just their rims
m = box(255, 912, 1020, 1352) & ~poly((255,1130),(450,1230),(430,1352),(255,1352))
m = m & (V > 128) & (G - B > 14) & (G >= R - 12) | box(560, 950, 800, 1352) & (V > 92) & (G - B > 28) & (G >= R - 8)
m |= box(255, 912, 860, 1352) & (V > 165) & (G > B - 6) & (G > R - 12)
m &= ~poly((735,935),(790,925),(870,950),(880,1100),(790,1068),(740,1010))  # an anubias leaf behind it
m = clean(m & ~box(560, 870, 1020, 930), 60, 3) & ~(box(740, 930, 860, 1100) & ~((V > 150) & (G - B > 10)))
m &= ~box(250, 900, 470, 1130) | box(330, 960, 390, 1000)
M["clover"] = (holes(clean(m, 70, 3), 160) & ~poly((430,1240),(430,1360),(520,1360),(470,1300)), (250, 915, 860, 1355))

# ---- low plants along the front
def low(b, v, gap=24, least=30):
    return clean(box(*b) & (G - B > gap) & (V > v) & (G >= R - 18), least, 3)

b = (1078, 1222, 1328, 1402)
M["carpet"] = (biggest(holes(low(b, 95) & box(1085, 1225, 1325, 1398) & ~box(1080, 1220, 1220, 1240), 300)), b)
b = (2100, 1222, 2408, 1402)
M["carpet2"] = (biggest(holes(low(b, 95) & box(2112, 1225, 2405, 1398), 300)), b)
b = (862, 1140, 1052, 1348)
M["tuft"] = (clean(low(b, 78) & ~box(960, 1295, 1052, 1348) & ~box(985, 1140, 1052, 1180), 60, 0), b)
b = (1950, 1225, 2112, 1365)
M["tuft2"] = (low(b, 88) & ~box(2090, 1222, 2120, 1412) & ((G - B > 34) | (V > 150)), b)
b = (245, 1260, 410, 1392)
M["tuft3"] = (low(b, 80) & (~box(330, 1250, 412, 1330) | box(330, 1300, 370, 1330)), b)
b = (1372, 1115, 1820, 1380)
M["moss"] = (clean(low(b, 58), 200, 3), b)
b = (880, 160, 1135, 335)
M["mosstop"] = (clean(low(b, 55) & box(890, 165, 1130, 330) & ~box(1060, 300, 1142, 335) & ~((R > G + 2) & (V > 80)), 120, 3), b)

# ---- anubias off the rock, for the rocks a bigger tank adds
leaves = [
    poly((1585,545),(1590,515),(1640,497),(1710,490),(1700,520),(1680,560),(1662,598),(1625,592),(1598,575)),
    poly((1600,625),(1610,607),(1640,607),(1668,640),(1665,660),(1640,668),(1612,650)),
    poly((1692,590),(1700,565),(1738,530),(1768,570),(1770,610),(1755,655),(1735,677),(1700,650),(1690,620)),
    poly((1665,705),(1685,690),(1735,688),(1757,705),(1755,735),(1735,752),(1700,745),(1680,728)),
    poly((1490,812),(1510,770),(1545,720),(1590,695),(1625,695),(1640,712),(1632,745),(1610,790),(1580,792),(1540,808)),
    poly((1650,595),(1664,590),(1690,680),(1690,712),(1670,720),(1640,712),(1620,700),(1665,680)),
]
M["anubias"] = (np.any(leaves, 0), (1480, 485, 1780, 820))
m = holes(biggest(clean(box(1080, 440, 1355, 865) & (V > 84) & (G - B > 42) & (G >= R - 6), 100, 5)), 500)
m &= ~box(1262, 440, 1360, 640) & ~box(1290, 755, 1360, 870) | box(1240, 740, 1352, 770)
M["anubias2"] = (biggest(clean(m, 200, 0)), (1080, 440, 1355, 865))

def leaves_low(box):
    """The dark anubias low on the left of the rock, which stays."""
    return clean(box(725, 720, 1010, 1120) & (G - B > 8) & (G > R + 4) & (G > 58) & (V < 150), 400, 5)


# ---- the rock, with what grows on it. Its top is under the floating plants'
# roots in the photo, so that part borrows from just below; the clover in
# front of its foot is painted out.
rock = poly((618,760),(650,640),(690,560),(702,500),(742,432),(830,402),(880,372),(930,332),(1000,312),(1112,268),(1140,232),(1178,218),(1204,196),(1250,190),(1282,170),(1334,160),(1378,172),(1420,158),(1476,164),(1512,184),(1552,188),(1590,212),(1640,222),(1682,256),(1738,276),(1790,318),(1850,372),(1885,402),(1962,432),(2008,520),(2012,600),(1990,660),(2010,720),(2062,765),(2070,850),(2100,920),(2122,1000),(2200,1040),(2262,1130),(2330,1215),(2300,1300),(2180,1345),(1900,1352),(1500,1356),(1380,1352),(1280,1345),(1100,1345),(960,1340),(820,1335),(742,1290),(700,1100),(640,950),(612,860))
fuzz = (box(850, 140, 1142, 340) | box(1900, 540, 2260, 880) | box(690, 560, 900, 760)) & (G - B > 22) & (V > 58) & (G >= R - 16)
leaf = poly((2045,725),(2120,760),(2250,760),(2255,810),(2190,870),(2110,840),(2060,790)) & (G - B > 15)
rock = biggest(clean(rock | fuzz | leaf, 60, 5)) & ~poly((2215,560),(2400,560),(2400,900),(2190,900),(2175,850),(2262,820),(2262,765),(2165,740),(2170,700))
stone = work.copy()
roots = box(1120, 150, 1905, 325) & rock & (((R - B > 42) & (V > 85)) | ((G - B > 36) & (V > 80)))
roots = (cv2.dilate(roots.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0) | box(1100, 140, 1800, 222)
below = np.zeros_like(work)
below[140:330] = work[330:520][::-1] * 0.92
a = cv2.GaussianBlur((roots & rock).astype(np.float32), (0, 0), 3)[..., None]
stone = stone * (1 - a) + below * a
pads = rock & ((box(600, 860, 870, 1345) & ((V > 120) | ((G - B > 25) & (V > 70)))) | (box(850, 900, 1020, 1030) & (V > 150)))
pads = cv2.dilate(pads.astype(np.uint8), np.ones((9, 9), np.uint8))
small = cv2.resize(np.clip(stone, 0, 255).astype(np.uint8), None, fx=0.4, fy=0.4, interpolation=cv2.INTER_AREA)
gaps = (cv2.resize(pads, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST) > 0).astype(np.uint8)
healed = cv2.resize(cv2.inpaint(small, gaps, 4, cv2.INPAINT_TELEA), (W, H), interpolation=cv2.INTER_LINEAR).astype(np.float32)
stone[pads > 0] = healed[pads > 0] * 0.8
# Healed that way it's a smear, so the stone from further up is laid over it.
patch = np.zeros_like(work)
patch[850:1345, 600:1010] = work[330:825, 880:1290]
a = cv2.dilate(pads, np.ones((15, 15), np.uint8)) * (box(600, 850, 1010, 1345) & rock & ~leaves_low(box))
a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 5)[..., None]
stone = stone * (1 - a) + patch * 0.62 * a
rock &= ~box(2110, 1215, 2400, 1360) | poly((2110,1200),(2330,1215),(2300,1300),(2180,1345),(2110,1350))
stone[box(2090, 1225, 2345, 1360) & (G - B > 25) & (V > 70)] = (30, 27, 25)
M["rock"] = (rock, (600, 135, 2345, 1360))
M["rock2"] = (poly((1335,745),(1400,650),(1480,622),(1560,590),(1660,600),(1760,598),(1850,628),(1920,650),(2010,722),(2062,768),(2078,860),(2100,930),(2125,1010),(2150,1100),(2130,1200),(2060,1290),(1960,1345),(1700,1356),(1420,1352),(1345,1290),(1340,1180),(1290,1080),(1262,1000),(1215,930),(1235,850),(1300,820)), (1210, 585, 2155, 1360))
M["rock3"] = (poly((745,1290),(720,1150),(760,1060),(850,1010),(960,985),(1080,960),(1200,985),(1290,1060),(1330,1150),(1345,1250),(1340,1345),(1100,1348),(900,1340)), (715, 955, 1350, 1350))
M["filter"] = (poly((2420,235),(2570,225),(2590,170),(2710,165),(2740,290),(2800,262),(2840,290),(2870,170),(2985,165),(2985,690),(2840,690),(2790,540),(2680,380),(2640,400),(2620,690),(2560,560),(2490,560),(2490,470),(2425,470)), (2415, 160, 2990, 700))


M["filter"] = (clean(M["filter"][0] & ~((G - B > 12) & (G > 40)) & ~sword, 400, 0), M["filter"][1])


def piece(name):
    mask, (x0, y0, x1, y1) = M[name]
    c = (stone if name.startswith("rock") else work)[y0:y1, x0:x1]
    a = mask[y0:y1, x0:x1].astype(np.float32)
    size = (round((x1 - x0) * SRC), round((y1 - y0) * SRC))
    colour = cv2.resize(np.clip(c, 0, 255) * a[..., None], size, interpolation=cv2.INTER_AREA)
    a = cv2.resize(a, size, interpolation=cv2.INTER_AREA)
    ys, xs = np.nonzero(a > 0.3)
    cut = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
    out = np.dstack([colour / np.maximum(a[..., None], 1e-3), a * 255])[cut]
    return out, x0 + (xs.min() + out.shape[1] / 2) / SRC, y0 + (ys.max() + 1) / SRC


# ------------------------------------------------------------------- drawn
rng = np.random.default_rng(4)


def gravel(w, h, back):
    """Round pellets, smaller toward the back, lit from above."""
    c = np.zeros((h + 16, w, 3), np.float32)
    c[:] = (13, 11, 14)
    tones = np.array([(36,34,38),(42,40,46),(50,48,56),(38,38,46),(54,54,62),(44,50,66),(58,62,74),(32,31,34)], np.float32) * 1.12
    y = 0.0
    while y < h + 12:
        r = 2.0 + 2.0 * min(1, y / back) if back else 4.1
        x = -r + rng.uniform(0, r)
        while x < w + r:
            rr = r * rng.uniform(0.82, 1.18)
            cx, cy = x + rng.uniform(-0.7, 0.7), y + rng.uniform(-0.8, 0.8)
            tone = tones[rng.integers(8)] * rng.uniform(0.75, 1.2)
            X, Y = np.meshgrid(np.arange(max(0, int(cx - rr - 1)), min(w, int(cx + rr + 2))), np.arange(max(0, int(cy - rr - 1)), min(h + 16, int(cy + rr + 2))))
            if X.size:
                d = np.hypot(X - cx, (Y - cy) * 1.08) / rr
                lit = np.clip(1.05 - 0.62 * ((X - cx) * 0.35 + (Y - cy) * 0.95) / rr - 0.25 * d * d, 0.28, 1.7)
                on = d < 1
                c[Y[on], X[on]] = np.clip(tone * lit[on][:, None], 0, 255)
            x += rr * 1.85
        y += r * 1.25
    return c[6 : 6 + h]


def bed(w=640):
    """The top of the gravel going back, then what shows through the glass."""
    top = gravel(w, 34, 34) * np.linspace(0.62, 1.12, 34)[:, None, None]
    front = gravel(w, 58, 0) * np.linspace(1, 0.12, 58)[:, None, None] ** 1.25
    g = np.vstack([top, front])
    a = np.full(g.shape[:2], 255, np.float32)
    x = np.arange(w)
    edge = (2.2 + 1.6 * np.sin(x * 2 * np.pi * 3 / w) + 1.1 * np.sin(x * 2 * np.pi * 7 / w + 2)).astype(int)
    a[np.arange(len(g))[:, None] < edge] = 0
    return np.dstack([g, a])


def grass(n, w, h, seed, lean):
    """Long blades, each lit along one side."""
    r = np.random.default_rng(seed)
    c = np.zeros((h, w, 4), np.float32)
    for i in range(n):
        x0 = w * 0.5 + r.uniform(-0.16, 0.16) * w
        tall = h * r.uniform(0.55, 1.0) if i else h * 0.99
        sway, ph, ln = r.uniform(0.05, 0.2) * w, r.uniform(0, 6), (r.uniform(-0.28, 0.28) + lean) * w
        base = np.array(((38,118,74),(30,134,96),(44,104,58))[r.integers(3)], np.float32) * r.choice([0.62, 0.8, 1.0, 1.12])
        wide = r.choice([2, 3, 3])
        for y in np.arange(0, tall, 0.5):
            f = y / h
            x, yy = x0 + ln * f**1.6 + sway * np.sin(f * 4.4 + ph) * f, int(h - 1 - y)
            for j in range(int(np.ceil(wide * (1 if y < 0.8 * tall else 0.6)))):
                if 0 <= int(x + j) < w and yy >= 0:
                    c[yy, int(x + j)] = (*(base * (1.28, 0.92, 0.66)[j] * (0.7 + 0.5 * f)), 255)
    return c


def floating(w, h, n, seed):
    """His pads, cut from the close-up, over roots in the colours they have there."""
    near = photo("gourami-and-loach", 1400)
    r = np.random.default_rng(seed)
    stamps = []
    for p in (((512,140),(520,112),(560,92),(610,88),(655,95),(652,108),(610,128),(560,152),(525,158)),((636,50),(648,22),(690,2),(735,2),(778,40),(770,52),(720,62),(662,96),(640,86)),((355,215),(365,185),(400,150),(445,128),(472,135),(474,170),(445,215),(405,250),(370,252)),((258,300),(268,268),(300,262),(330,285),(334,330),(318,368),(290,378),(262,350))):
        q = np.array(p)
        a = np.zeros(near.shape[:2], np.uint8)
        cv2.fillPoly(a, [q], 1)
        (x0, y0), (x1, y1) = q.min(0), q.max(0)
        c, a = near[y0:y1, x0:x1], a[y0:y1, x0:x1].astype(np.float32)
        light = c.mean(2, keepdims=True)
        mean = light[a > 0].mean()
        stamps.append((np.array((60, 205, 160), np.float32) * np.clip(0.86 + (light - mean) / mean * 0.85, 0.35, 1.45), a))
    cv = np.zeros((h, w, 4), np.float32)
    xs = np.sort(r.uniform(w * 0.07, w * 0.93, n))
    size = r.uniform(0.75, 1.3, n)
    for x, s in zip(xs, size):
        for _ in range(6):
            long = 10 + (h - 10) * r.uniform(0.25, 1.0) * (1 - 0.8 * abs(x / w - 0.5)) * min(1, s)
            bend, x0, ph = r.uniform(-13, 13), x + r.uniform(-7, 7), r.uniform(0, 6)
            tone = np.array(((70,176,180),(52,140,136),(104,212,216),(40,104,98))[r.integers(4)], np.float32)
            for y in np.arange(7, long, 0.4):
                f = y / h
                xx = x0 + bend * f**1.3 + 2.4 * np.sin(f * 8 + ph) * f
                c = tone * (1.05 - 0.45 * f)
                for d, part in ((0, 1.0), (1, 1.0 if f < 0.3 else 0.75)):
                    if 0 <= int(xx) + d < w and cv[int(y), int(xx) + d, 3] < 255 * part:
                        cv[int(y), int(xx) + d] = (*c, 255 * part)
    for layer, (yy, k, dim) in enumerate(((5, 0.19, 0.6), (9, 0.17, 0.84), (4, 0.2, 1.08))):
        for x, big in zip(xs + r.uniform(-9, 9, n), size):
            if layer < 2 and r.random() < 0.25:
                continue
            c, a = stamps[r.integers(4)]
            s, turn = k * big * r.uniform(0.85, 1.15), r.uniform(-38, 38)
            hh, ww = a.shape
            d = int(np.hypot(hh, ww) * s) + 4
            T = cv2.getRotationMatrix2D((ww / 2, hh / 2), turn, s)
            T[:, 2] += d / 2 - np.array((ww / 2, hh / 2))
            a2 = cv2.warpAffine(a, T, (d, d), flags=cv2.INTER_AREA)
            c2 = cv2.warpAffine(c * a[..., None], T, (d, d), flags=cv2.INTER_AREA) / np.maximum(a2[..., None], 1e-3) * dim
            if r.random() < 0.5:
                a2, c2 = a2[:, ::-1], c2[:, ::-1]
            X, Y = int(x - d / 2), int(yy + r.uniform(-3, 5) - d * 0.32)
            # Each pad has a dark edge, so one reads in front of the next.
            rim = a2 - cv2.erode(a2, np.ones((3, 3), np.uint8))
            for v in range(d):
                for u in range(d):
                    if a2[v, u] > 0.5 and 0 <= X + u < w and 0 <= Y + v < h:
                        cv[Y + v, X + u] = (*(c2[v, u] * (1 - 0.62 * min(1, rim[v, u]))), 255)
    return np.clip(cv, 0, 255)


# ------------------------------------------------------------- the colours
def lab(c):
    return cv2.cvtColor((np.clip(c, 0, 255) / 255).astype(np.float32), cv2.COLOR_BGR2LAB)


def shrink(p, k):
    """The same steps the browser takes, to see what colours come out."""
    h, w = p.shape[:2]
    size = (max(1, round(w * k)), max(1, round(h * k)))
    a = p[..., 3:] / 255
    colour = cv2.resize(p[..., :3] * a, size, interpolation=cv2.INTER_AREA)
    a = cv2.resize(a, size, interpolation=cv2.INTER_AREA)[..., None]
    c = np.where(a > 0, colour / np.maximum(a, 1e-3), 0)
    blur = cv2.GaussianBlur(c * a, (0, 0), 1.6) / np.maximum(cv2.GaussianBlur(a, (0, 0), 1.6)[..., None], 1e-2)
    c = np.clip(c + (c - blur) * 0.7, 0, 255)
    grey = c.mean(2, keepdims=True)
    return np.clip(grey + (c - grey) * 1.12, 0, 255), a[..., 0] > 0.45


def colours(art):
    """48 for everything in the tank: gravel, rock, leaves, moss, pads."""
    out = []
    for n, names in ((6, ("gravel",)), (13, ("rock", "rock2")), (17, ("sword", "stem", "stem2", "carpet", "carpet2", "clover", "anubias", "anubias2", "tuft", "tuft2")), (7, ("moss", "mosstop", "tuft3", "grass1")), (5, ("floaters",))):
        dots = np.concatenate([(lambda c, m: lab(c)[m])(*shrink(art[k], 0.55)) for k in names])
        cv2.setRNGSeed(1)
        _, _, mid = cv2.kmeans(dots, n, None, (3, 60, 0.2), 4, cv2.KMEANS_PP_CENTERS)
        out.append(mid)
    rgb = cv2.cvtColor(np.concatenate(out)[None].astype(np.float32), cv2.COLOR_LAB2RGB)[0] * 255
    return sorted({"#%02x%02x%02x" % tuple(int(v) for v in np.clip(np.round(c), 0, 255)) for c in rgb})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview")
    args = ap.parse_args()
    art, at = {}, {}
    for name in M:
        art[name], x, base = piece(name)
        at[name] = (round(x - ROCK_X), round(base - GROUND))
    art["gravel"] = bed()
    for i, a in enumerate(((9, 96, 300, 3, 0.05), (7, 80, 250, 8, -0.12), (6, 70, 210, 12, 0.16))):
        art[f"grass{i + 1}"] = grass(*a)
    art["floaters"] = floating(250, 96, 14, 21)
    art["floaters2"] = floating(130, 74, 7, 9)
    pal = colours(art)
    width = 760
    x = y = row = 0
    boxes = {}
    for name, a in sorted(art.items(), key=lambda kv: -kv[1].shape[0]):
        h, w = a.shape[:2]
        if x + w > width:
            x, y, row = 0, y + row + 1, 0
        boxes[name] = [x, y, w, h, *at.get(name, (0, 0))]
        x, row = x + w + 1, max(row, h)
    sheet = np.zeros((y + row, width, 4), np.float32)
    for name, (bx, by, w, h, *_) in boxes.items():
        sheet[by : by + h, bx : bx + w] = art[name]
    out = ROOT / "public/aquarium"
    out.mkdir(parents=True, exist_ok=True)
    rgba = np.clip(sheet, 0, 255).astype(np.uint8)[..., [2, 1, 0, 3]]
    Image.fromarray(rgba, "RGBA").save(out / f"tank-{VERSION}.webp", quality=74, alpha_quality=80, method=6)
    data = {"src": f"/aquarium/tank-{VERSION}.webp", "scale": SRC, "colours": pal, "pieces": {k: boxes[k] for k in art}}
    (ROOT / "src/lib/hobbies/aquarium-tank.json").write_text(json.dumps(data, indent=1) + "\n")
    print(rgba.shape, (out / f"tank-{VERSION}.webp").stat().st_size, len(pal))
    if args.preview:
        ground = Image.new("RGBA", rgba.shape[1::-1], (90, 60, 110, 255))
        Image.alpha_composite(ground, Image.fromarray(rgba, "RGBA")).convert("RGB").save(args.preview)


if __name__ == "__main__":
    main()
