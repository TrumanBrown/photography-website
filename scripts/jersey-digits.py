"""Redraw the 6 and the 9 of Jersey 15 so they can't be read as an 8.

Jersey 15 (public/fonts/OFL-jersey.txt, no reserved font name) draws its 6 as
an 8 with one pixel column missing, and at the 14 to 22 px the puzzles print
their numbers at, 1,600 and 1,800 looked the same. These two have an open top
and an open tail. Jersey 25 is only used big, where its own digits are clear.

    pip install fonttools brotli
    python3 scripts/jersey-digits.py <the original jersey-15.woff2> public/fonts/jersey-15-2.woff2

The original is Google Fonts' (Latin, woff2). The file has a new name because
a browser that has the old one would keep using it.
"""

import sys

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

PIXEL = 50
SIX = """
...#####..
..######..
.#######..
####......
###.......
###.###...
#########.
##########
####..####
###....###
###....###
####..####
##########
.########.
..######..
""".split()
# The same shape turned upside down.
NINE = [row[::-1] for row in SIX[::-1]]


def outline(rows, left):
    """The filled pixels' edges as closed loops, clockwise round the ink."""
    height = len(rows)
    ink = {
        (x, height - 1 - y)
        for y, row in enumerate(rows)
        for x, c in enumerate(row)
        if c == "#"
    }
    after = {}
    for x, y in ink:
        for inside, a, b in (
            ((x - 1, y), (x, y), (x, y + 1)),
            ((x, y + 1), (x, y + 1), (x + 1, y + 1)),
            ((x + 1, y), (x + 1, y + 1), (x + 1, y)),
            ((x, y - 1), (x + 1, y), (x, y)),
        ):
            if inside not in ink:
                after.setdefault(a, []).append(b)
    loops = []
    while after:
        start = at = next(iter(after))
        way = None
        loop = []
        while True:
            to = after[at].pop()
            if not after[at]:
                del after[at]
            turn = (to[0] - at[0], to[1] - at[1])
            if turn != way:
                loop.append((left + at[0] * PIXEL, at[1] * PIXEL))
            way, at = turn, to
            if at == start:
                break
        loops.append(loop)
    return loops


def main(source, target):
    font = TTFont(source)
    names = font.getBestCmap()
    for char, rows in (("6", SIX), ("9", NINE)):
        pen = TTGlyphPen(None)
        for loop in outline(rows, PIXEL):
            pen.moveTo(loop[0])
            for point in loop[1:]:
                pen.lineTo(point)
            pen.closePath()
        glyph = pen.glyph()
        font["glyf"][names[ord(char)]] = glyph
        glyph.recalcBounds(font["glyf"])
        width, _ = font["hmtx"][names[ord(char)]]
        font["hmtx"][names[ord(char)]] = (width, glyph.xMin)
    font.flavor = "woff2"
    font.save(target)


main(*sys.argv[1:])
