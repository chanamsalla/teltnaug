#!/usr/bin/env python3
"""Phase 6 item-icon sheet generator — one sheet of 32px pickup icons.

Deterministic hand-placed pixel art (no RNG at all -> byte-stable by
construction). Icons stay readable at 1x and in grayscale: hard pixel
edges, one-px ink outlines, upper-left light, emissive only where the
item is magical (bomb spark, weapon glint, grail/blessed sparkle).

Sheet contract (assets/items/icons.png, 8 cols x 4 rows of 32px = 256x128):
  row0  0 gold0   1 gold1   2 food0   3 food1   4 key0    5 key1    6 potionRed0   7 potionRed1
  row1  8 potionOrange0  9 potionOrange1  10 potionBlue0  11 potionBlue1  12 potionGold0  13 potionGold1  14 potionAmber0  15 potionAmber1
  row2  16 grail0 17 grail1 18 weapon0 19 weapon1 20 bomb0 21 bomb1 22 wings0 23 wings1
  row3  24 cloak0 25 cloak1 26 ring0 27 ring1 28 amulet0 29 amulet1 30-31 reserved (transparent)

Animation rule: frame N+1 of every pair = rest frame bobbed 1px up plus a
small corner sparkle, so pickups twinkle without hiding their silhouette.
Usage: python3 scripts/item_icons.py [outdir]   (default assets/items)
"""
import math
import os, sys
from PIL import Image

T = 32
COLS, ROWS = 8, 4
SHEET = (COLS * T, ROWS * T)
INK = (26, 20, 16)          # shared outline ink (art-bible ink-deep stand-in)
SPARK = (255, 251, 224)     # sparkle core
SPARK2 = (255, 242, 168)    # sparkle edge


def hx(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def clamp(v):
    return 0 if v < 0 else (255 if v > 255 else int(v))


def shade(c, f):
    return (clamp(c[0] * f), clamp(c[1] * f), clamp(c[2] * f))


def mix(a, b, t):
    return (clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t))


def ramp(base, n=5, lo=0.55, hi=1.3):
    return [shade(base, lo + (hi - lo) * i / (n - 1)) for i in range(n)]


class Cell:
    """Cell-local pixel canvas: writes outside the 32x32 cell raise loudly
    instead of bleeding into the neighbouring icon (clipping audit)."""

    def __init__(self, px, ox, oy):
        self.px, self.ox, self.oy = px, ox, oy

    def put(self, x, y, c, a=255):
        if not (0 <= x < T and 0 <= y < T):
            raise ValueError(f'pixel ({x},{y}) escapes 32x32 cell at ({self.ox},{self.oy})')
        if a != 255:
            raise ValueError(f'semi-transparent pixel baked at ({x},{y}) — hard edges only')
        self.px[self.ox + x, self.oy + y] = (c[0], c[1], c[2], a)

    def clear(self, x, y):
        """Punch a fully transparent pixel (hollow bow, gem facets)."""
        if not (0 <= x < T and 0 <= y < T):
            raise ValueError(f'pixel ({x},{y}) escapes 32x32 cell at ({self.ox},{self.oy})')
        self.px[self.ox + x, self.oy + y] = (0, 0, 0, 0)

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.put(x, y, c)

    def line(self, x0, y0, x1, y1, c):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            t = i / n
            self.put(round(x0 + (x1 - x0) * t), round(y0 + (y1 - y0) * t), c)

    def disc(self, cx, cy, r, c):
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r, cx + r + 1):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * 0.6:
                    self.put(x, y, c)

    def ring(self, cx, cy, r, c, w=1):
        for y in range(cy - r - 1, cy + r + 2):
            for x in range(cx - r - 1, cx + r + 2):
                d2 = (x - cx) ** 2 + (y - cy) ** 2
                if (r - w) ** 2 - 0.6 <= d2 <= r * r + r * 0.6:
                    self.put(x, y, c)


# ---------------------------------------------------------------- shared bits
def sparkle(c, fy):
    """Corner glint on bob frames only — small plus-shape, never over content."""
    if not fy:
        return
    c.put(27, 5, SPARK)
    c.put(26, 5, SPARK2)
    c.put(28, 5, SPARK2)
    c.put(27, 4, SPARK2)
    c.put(27, 6, SPARK2)


def outline_ellipse(c, cx, cy, rx, ry, fill, hi, lo, outline=INK):
    """Filled ellipse with top-left highlight, bottom-right shadow, ink edge."""
    pts = []
    for y in range(cy - ry - 1, cy + ry + 2):
        for x in range(cx - rx - 1, cx + rx + 2):
            d = ((x - cx) / (rx + 0.5)) ** 2 + ((y - cy) / (ry + 0.5)) ** 2
            if d <= 1.0:
                pts.append((x, y, d))
    for (x, y, d) in pts:
        col = fill
        if d > 0.55:
            col = outline if (x - cx) / rx + (y - cy) / ry > 0.9 else lo
        elif (x - cx) < -rx * 0.25 and (y - cy) < -ry * 0.25:
            col = hi
        c.put(x, y, col)


# ---------------------------------------------------------------- icons
def p_gold(c, fy):
    """Pile of three coins (matches the primitive's three-arc silhouette)."""
    dy = -1 if fy else 0
    gold = hx('ffd83a')
    gr = ramp(gold, 4, 0.62, 1.18)
    for (cx, cy) in [(12, 20 + dy), (20, 21 + dy), (16, 15 + dy)]:
        outline_ellipse(c, cx, cy, 5, 4, gr[1], gr[3], gr[0])
        c.put(cx - 2, cy - 2, SPARK2)  # coin glint cluster (upper-left light)
        c.put(cx - 1, cy - 2, gr[3])
    # engraved marks so coins don't read as blobs at 1x
    c.put(16, 15 + dy, gr[0])
    c.put(11, 20 + dy, gr[0])
    c.put(21, 21 + dy, gr[0])
    sparkle(c, fy)


def p_food(c, fy):
    """Drumstick: roast meat upper-right, bone with double-lobe knob lower-left."""
    dy = -1 if fy else 0
    meat = hx('c86830')
    mr = ramp(meat, 4, 0.62, 1.25)
    bone = hx('f0e8d8')
    # bone pixel set (2px shaft + two knob lobes), then ink only lower-right edge
    bonepx = set()
    for i in range(7):
        bonepx.add((16 - i, 18 + i))
        bonepx.add((16 - i, 19 + i))
    for (kx, ky) in [(8, 24), (11, 26)]:
        for y in range(ky - 3, ky + 4):
            for x in range(kx - 3, kx + 4):
                if (x - kx) ** 2 + (y - ky) ** 2 <= 5.2:
                    bonepx.add((x, y))
    for (x, y) in sorted(bonepx):
        c.put(x, y + dy, bone)
    for (x, y) in sorted(bonepx):
        if (x + 1, y) not in bonepx:
            c.put(x + 1, y + dy, INK)
        if (x, y + 1) not in bonepx:
            c.put(x, y + 1 + dy, INK)
    c.put(7, 23 + dy, SPARK2)   # knob glints (upper-left light)
    c.put(10, 25 + dy, SPARK2)
    # meat over the joint
    outline_ellipse(c, 19, 13 + dy, 7, 6, mr[1], mr[3], mr[0])
    # grill marks
    c.line(15, 11 + dy, 22, 11 + dy, mr[0])
    c.line(14, 15 + dy, 21, 15 + dy, mr[0])
    # juicy highlight cluster
    c.put(16, 9 + dy, SPARK2)
    c.put(17, 9 + dy, mix(mr[3], SPARK, 0.5))
    c.put(15, 10 + dy, mr[3])
    sparkle(c, fy)


def p_key(c, fy):
    """Classic gold key: round bow upper-left, diagonal blade, two teeth."""
    dy = -1 if fy else 0
    gold = hx('ffd83a')
    gr = ramp(gold, 4, 0.6, 1.2)
    # bow (ring) — ink outer, gold ring, hollow center
    c.ring(11, 10 + dy, 5, INK)
    c.ring(11, 10 + dy, 4, gr[1])
    c.put(9, 7 + dy, gr[3])
    c.put(8, 8 + dy, gr[3])
    c.clear(11, 10 + dy)  # hollow hole
    c.clear(10, 10 + dy)
    c.clear(11, 9 + dy)
    # blade down-right
    c.line(14, 13 + dy, 24, 23 + dy, INK)
    for i in range(11):
        c.put(14 + i, 13 + i + dy, gr[2])
        c.put(15 + i, 13 + i + dy, gr[1])
    # teeth
    c.rect(21, 20 + dy, 21, 23 + dy, gr[2])
    c.rect(24, 23 + dy, 24, 26 + dy, gr[2])
    c.put(21, 20 + dy, gr[3])
    c.put(24, 23 + dy, gr[3])
    sparkle(c, fy)


def _potion(c, fy, liquid):
    lr = ramp(liquid, 4, 0.55, 1.3)
    glass = hx('cfe8ff')
    cork = hx('8a5a2a')
    dy = -1 if fy else 0
    # cork
    c.rect(13, 6 + dy, 18, 9 + dy, cork)
    c.rect(13, 6 + dy, 18, 6 + dy, shade(cork, 1.3))
    c.rect(12, 5 + dy, 19, 5 + dy, INK)
    c.rect(12, 10 + dy, 19, 10 + dy, INK)
    # neck (glass, empty above liquid)
    c.rect(14, 11 + dy, 17, 14 + dy, glass)
    c.rect(13, 11 + dy, 13, 14 + dy, INK)
    c.rect(18, 11 + dy, 18, 14 + dy, INK)
    # body outline
    c.rect(10, 15 + dy, 21, 15 + dy, INK)          # shoulders
    c.rect(10, 15 + dy, 10, 26 + dy, INK)          # left wall
    c.rect(21, 15 + dy, 21, 26 + dy, INK)          # right wall
    c.rect(10, 26 + dy, 21, 26 + dy, INK)          # base
    c.put(9, 16 + dy, INK); c.put(9, 17 + dy, INK); c.put(9, 25 + dy, INK); c.put(9, 26 + dy, INK)
    c.put(22, 16 + dy, INK); c.put(22, 17 + dy, INK); c.put(22, 25 + dy, INK); c.put(22, 26 + dy, INK)
    # liquid fill with surface line + bubbles
    for y in range(17, 26):
        for x in range(11, 21):
            col = lr[1]
            if y == 17:
                col = lr[3]                        # surface catches light
            elif (x + y) % 7 == 0:
                col = lr[2]
            c.put(x, y, col)
    c.put(14, 20 + dy, lr[3])                      # bubble cluster
    c.put(15, 22 + dy, lr[3])
    if fy:
        c.put(17, 19 + dy, SPARK)                  # rising glint bubble
    # glass shine strip (upper-left light)
    c.rect(12, 17 + dy, 12, 24 + dy, mix(glass, lr[1], 0.55))
    c.put(12, 16 + dy, glass)
    c.put(13, 12 + dy, glass)
    sparkle(c, fy)


def p_grail(c, fy):
    """Golden chalice — cup, stem, foot; blessed sparkle on bob frame."""
    dy = -1 if fy else 0
    gold = hx('ffd83a')
    gr = ramp(gold, 5, 0.55, 1.35)
    # cup: trapezoid y8..14
    for y in range(8 + dy, 15 + dy):
        w = 7 - (y - 8 - dy) // 3                  # narrows toward stem
        c.rect(16 - w, y, 16 + w, y, gr[1])
        c.put(16 - w, y, gr[3])                    # left rim light
        c.put(16 + w, y, gr[0])                    # right shadow edge
    c.rect(9, 8 + dy, 22, 8 + dy, gr[3])           # top rim
    c.put(8, 8 + dy, INK); c.put(23, 8 + dy, INK)
    c.put(9, 7 + dy, INK)
    for x in range(10, 23):
        c.put(x, 7 + dy, INK)
    # stem + foot
    c.rect(15, 15 + dy, 16, 20 + dy, gr[2])
    c.put(15, 15 + dy, gr[3])
    c.rect(11, 21 + dy, 20, 21 + dy, gr[1])
    c.rect(10, 22 + dy, 21, 22 + dy, gr[1])
    c.put(11, 21 + dy, gr[3]); c.put(12, 21 + dy, gr[3])
    c.rect(10, 23 + dy, 21, 23 + dy, INK)
    c.put(9, 22 + dy, INK); c.put(22, 22 + dy, INK)
    # interior sheen
    c.put(13, 10 + dy, SPARK2)
    c.put(14, 11 + dy, gr[3])
    if fy:  # blessed cross-glint above the cup (emissive, small)
        c.put(16, 3 + dy, SPARK)
        c.put(15, 4 + dy, SPARK2); c.put(17, 4 + dy, SPARK2)
        c.put(16, 5 + dy, SPARK2)
    sparkle(c, fy)


def p_weapon(c, fy):
    """Diagonal glowing blade: steel edge, gold guard, emissive tip glint."""
    dy = -1 if fy else 0
    steel = ramp(hx('c8d2eb'), 3, 0.6, 1.25)
    # blade: from hilt (9,22) to tip (24,7), 2px thick with ink edges
    for i in range(16):
        x, y = 9 + i, 22 - i  # along diagonal
        c.put(x, y + dy, steel[2])
        c.put(x + 1, y + dy - 1, steel[2] if i > 1 else steel[1])
        if 2 <= i <= 13:
            c.put(x - 1, y + dy + 1, INK)          # lower-right ink edge
            c.put(x + 1, y + dy, steel[0] if (i % 3) else steel[2])
        if 2 <= i <= 12:
            c.put(x, y + dy - 1, steel[2] if i % 2 else steel[2])
    # bright edge line (upper-left light)
    for i in range(2, 14):
        c.put(9 + i, 22 - i + dy, mix(steel[2], (255, 255, 255), 0.45 if i % 4 == 0 else 0.15))
    # tip
    c.put(25, 6 + dy, steel[2]); c.put(24, 6 + dy, steel[2]); c.put(25, 7 + dy, steel[1])
    # guard (perpendicular gold-brown)
    c.line(6, 20 + dy, 12, 26 + dy, INK)
    c.line(7, 20 + dy, 12, 25 + dy, hx('8a6a3a'))
    c.put(7, 20 + dy, hx('c8a05a'))
    # grip + pommel
    c.line(6, 23 + dy, 4, 25 + dy, hx('5a3a22'))
    c.line(5, 23 + dy, 3, 25 + dy, hx('5a3a22'))
    c.disc(3, 26 + dy, 1, hx('ffd83a'))
    if fy:  # magical tip glint (emissive)
        c.put(26, 4 + dy, hx('ffe88a'))
        c.put(27, 5 + dy, hx('fff2c8'))
    sparkle(c, fy)


def p_bomb(c, fy):
    """Round bomb with metal cap and a thick visible fuse; spark star on bob."""
    dy = -1 if fy else 0
    body = hx('30303a')
    br = ramp(body, 3, 0.85, 1.9)
    c.disc(15, 19 + dy, 7, INK)
    c.disc(15, 19 + dy, 6, br[0])
    # broad two-arc upper-left highlight so the sphere never reads as a blob
    for a in range(190, 300, 9):
        ca, sa = math.cos(math.radians(a)), math.sin(math.radians(a))
        c.put(15 + round(4.6 * ca), 19 + round(4.6 * sa) + dy, br[2])
        c.put(15 + round(3.3 * ca), 19 + round(3.3 * sa) + dy, br[1])
    c.put(12, 15 + dy, br[2]); c.put(13, 15 + dy, br[2])
    c.put(12, 16 + dy, mix(br[2], (255, 255, 255), 0.5))
    # metal cap where the fuse exits
    c.rect(14, 11 + dy, 17, 13 + dy, hx('4a4a58'))
    c.put(15, 11 + dy, hx('6a6a78')); c.put(16, 11 + dy, hx('6a6a78'))
    for yy in (11, 12, 13):
        c.put(13, yy + dy, INK); c.put(18, yy + dy, INK)
    c.put(14, 10 + dy, INK); c.put(17, 10 + dy, INK)
    # fuse: 2px tan rope with shaded underside — clearly visible at 1x
    fuse = hx('c8a05a')
    c.line(16, 10 + dy, 20, 8 + dy, fuse)
    c.line(16, 11 + dy, 20, 9 + dy, shade(fuse, 0.8))
    c.line(20, 8 + dy, 23, 6 + dy, fuse)
    c.line(20, 9 + dy, 23, 7 + dy, shade(fuse, 0.8))
    # spark: warm glint on rest, full star on bob (no corner sparkle — it IS the animation)
    if fy:
        c.put(25, 4 + dy, SPARK)
        c.put(24, 4 + dy, hx('ffc04a')); c.put(26, 4 + dy, hx('ffc04a'))
        c.put(25, 3 + dy, hx('ffae42')); c.put(25, 5 + dy, hx('ffae42'))
        c.put(24, 3 + dy, hx('ff8030')); c.put(26, 5 + dy, hx('ff8030'))
    else:
        c.put(24, 5 + dy, hx('ffae42'))
        c.put(25, 5 + dy, hx('ffc04a'))
        c.put(24, 4 + dy, hx('ff8030'))


# Right-wing mass: row -> (x0, x1). Tip upper-right, root lower-left at the clasp.
# Mirrored via x' = 32 - x for the left wing. Rows start at y9 so the ivory tip
# never enters the corner-sparkle audit zone (x>=24, y<=8).
WING_ROWS = {9: (26, 28), 10: (24, 28), 11: (22, 29), 12: (21, 29), 13: (20, 28),
             14: (19, 27), 15: (18, 26), 16: (18, 24), 17: (17, 22), 18: (17, 20), 19: (17, 18)}
WING_NOTCHES = [(27, 14), (25, 15), (23, 16), (21, 17), (19, 18)]  # scalloped feather tips
WING_SEPS = [((20, 17), (26, 12)), ((18, 15), (24, 10))]            # radiating feather splits


def p_wings(c, fy):
    """Solid ivory feathered wings from a gold clasp; scalloped trailing edge."""
    dy = -1 if fy else 0
    iv = hx('f0f8ff')
    sh = hx('a8b8cc')
    lead_hi = mix(iv, (255, 255, 255), 0.55)
    mask = set()
    for (yr, (x0, x1)) in WING_ROWS.items():
        for x in range(x0, x1 + 1):
            mask.add((x, yr))
    for n in WING_NOTCHES:
        mask.discard(n)
    seps = set()
    for (a, b) in WING_SEPS:
        n = max(abs(b[0] - a[0]), abs(b[1] - a[1]), 1)
        for i in range(n + 1):
            t = i / n
            seps.add((round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)))
    seps &= mask
    # leading edge = topmost pixel of each column (upper-left light)
    lead = set()
    for x in range(0, 32):
        ys = [y for (xx, y) in mask if xx == x]
        if ys:
            lead.add((x, min(ys)))
    for (x, y) in sorted(mask):
        edge = any((x + dx, y + dyy) not in mask for dx, dyy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if edge:
            col = INK
        elif (x, y) in seps:
            col = sh
        elif (x, y) in lead:
            col = lead_hi
        else:
            col = iv
        c.put(x, y + dy, col)              # right wing
        c.put(32 - x, y + dy, col)         # left wing (mirror)
    # gold clasp over the roots
    c.disc(16, 17 + dy, 3, INK)
    c.disc(16, 17 + dy, 2, hx('ffd83a'))
    c.put(17, 18 + dy, hx('b8860b'))
    c.put(15, 16 + dy, SPARK2)
    sparkle(c, fy)


def p_cloak(c, fy):
    """Hooded cloak of invisibility: pale blue mantle, dark hood void."""
    dy = -1 if fy else 0
    cl = hx('96aad2')
    cr = ramp(cl, 4, 0.6, 1.25)
    # silhouette: hood + flaring body
    for y in range(5 + dy, 27 + dy):
        if y - dy < 12:
            w = 3 + (y - dy - 5) // 2               # hood narrows at top
            x0, x1 = 16 - w, 16 + w
        else:
            w = 5 + (y - dy - 12) // 3              # body flares
            x0, x1 = 16 - w, 16 + w
        for x in range(x0, x1 + 1):
            col = cr[1]
            if x == x0:
                col = cr[3]                          # left lit edge
            elif x == x1:
                col = cr[0]                          # right shadow
            elif (x * 3 + y) % 11 == 0:
                col = cr[2]
            c.put(x, y, col)
        c.put(x0 - 1, y, INK)
        c.put(x1 + 1, y, INK)
    # hood top + bottom ink
    for x in range(12, 21):
        c.put(x, 4 + dy, INK)
    c.put(11, 5 + dy, INK); c.put(20, 5 + dy, INK)
    for x in range(9, 24):
        c.put(x, 27 + dy, INK)
    # hood void (face-shaped dark opening)
    c.rect(13, 7 + dy, 18, 11 + dy, hx('0c0a08'))
    c.put(12, 8 + dy, hx('0c0a08')); c.put(19, 8 + dy, hx('0c0a08'))
    c.put(13, 6 + dy, hx('0c0a08')); c.put(18, 6 + dy, hx('0c0a08'))
    # clasp
    c.put(16, 13 + dy, hx('ffd83a')); c.put(15, 13 + dy, hx('b8860b')); c.put(17, 13 + dy, hx('b8860b'))
    sparkle(c, fy)


def p_ring(c, fy):
    """Gold band with green gem: torus at an angle, prong-set stone."""
    dy = -1 if fy else 0
    gold = hx('ffd83a')
    gr = ramp(gold, 4, 0.6, 1.25)
    # band: outer ellipse minus hole (drawn row by row)
    for y in range(13 + dy, 27 + dy):
        for x in range(9, 24):
            d = ((x - 16) / 7.2) ** 2 + ((y - 20 - dy) / 6.2) ** 2
            di = ((x - 16) / 3.6) ** 2 + ((y - 20 - dy) / 2.8) ** 2
            if di < 1.0:
                continue
            if d <= 1.0:
                col = gr[1]
                if (x - 16) < -1 and (y - 20 - dy) < -1:
                    col = gr[3]
                elif (x - 16) > 1 and (y - 20 - dy) > 1:
                    col = gr[0]
                c.put(x, y, col)
            elif d <= 1.35:
                c.put(x, y, INK)
    # inner-hole ink edge
    for y in range(17 + dy, 24 + dy):
        for x in range(12, 21):
            di = ((x - 16) / 3.6) ** 2 + ((y - 20 - dy) / 2.8) ** 2
            if 1.0 <= di <= 1.5:
                c.put(x, y, INK)
    # gem on top with prongs
    gem = hx('7aff9a')
    c.disc(16, 9 + dy, 3, INK)
    c.disc(16, 9 + dy, 2, gem)
    c.put(15, 8 + dy, hx('c8ffd8'))
    c.put(16, 8 + dy, gem)
    c.put(14, 11 + dy, hx('3ac85a')); c.put(17, 11 + dy, hx('3ac85a'))  # prongs
    if fy:
        c.put(18, 6 + dy, SPARK)
    sparkle(c, fy)


def p_amulet(c, fy):
    """Silver chain + purple gem pendant."""
    dy = -1 if fy else 0
    chain = hx('9ab8ff')
    # chain arc: links as alternating dots
    for i in range(15):
        t = i / 14
        x = round(8 + t * 15)
        y = round(8 + 6 * (1 - (2 * t - 1) ** 2))   # shallow sag curve
        c.put(x, y + dy, chain if i % 2 else shade(chain, 0.75))
    c.put(7, 9 + dy, INK); c.put(24, 9 + dy, INK)
    # bail
    c.put(15, 14 + dy, hx('ffd83a')); c.put(16, 14 + dy, hx('b8860b')); c.put(17, 14 + dy, hx('b8860b'))
    # gem: faceted purple disc
    gem = hx('b87aff')
    c.disc(16, 20 + dy, 5, INK)
    c.disc(16, 20 + dy, 4, shade(gem, 0.8))
    for y in range(16 + dy, 25 + dy):
        for x in range(12, 21):
            d = (x - 16) ** 2 + (y - 20 - dy) ** 2
            if d <= 16:
                col = gem
                if (x - 16) < 0 and (y - 20 - dy) < 0:
                    col = hx('d8b0ff')               # upper-left facet
                elif (x - 16) > 1 and (y - 20 - dy) > 1:
                    col = shade(gem, 0.6)
                c.put(x, y, col)
    c.put(14, 18 + dy, SPARK)                        # facet glint
    c.put(15, 17 + dy, hx('e8d0ff'))
    if fy:
        c.put(20, 15 + dy, SPARK)
    sparkle(c, fy)


# ---------------------------------------------------------------- sheet build
FRAMES = [
    (p_gold, 0), (p_gold, 1),
    (p_food, 0), (p_food, 1),
    (p_key, 0), (p_key, 1),
    (lambda c, f: _potion(c, f, hx('e83a3a')), 0),
    (lambda c, f: _potion(c, f, hx('e83a3a')), 1),
    (lambda c, f: _potion(c, f, hx('ff9a3a')), 0),
    (lambda c, f: _potion(c, f, hx('ff9a3a')), 1),
    (lambda c, f: _potion(c, f, hx('3a8ae8')), 0),
    (lambda c, f: _potion(c, f, hx('3a8ae8')), 1),
    (lambda c, f: _potion(c, f, hx('ffd83a')), 0),
    (lambda c, f: _potion(c, f, hx('ffd83a')), 1),
    (lambda c, f: _potion(c, f, hx('ffb84a')), 0),
    (lambda c, f: _potion(c, f, hx('ffb84a')), 1),
    (p_grail, 0), (p_grail, 1),
    (p_weapon, 0), (p_weapon, 1),
    (p_bomb, 0), (p_bomb, 1),
    (p_wings, 0), (p_wings, 1),
    (p_cloak, 0), (p_cloak, 1),
    (p_ring, 0), (p_ring, 1),
    (p_amulet, 0), (p_amulet, 1),
]  # frames 30-31 stay reserved/transparent


def build(outdir):
    img = Image.new('RGBA', SHEET, (0, 0, 0, 0))
    px = img.load()
    for idx, (fn, fy) in enumerate(FRAMES):
        ox, oy = (idx % COLS) * T, (idx // COLS) * T
        Cell(px, ox, oy)  # bounds-checking handle
        fn(Cell(px, ox, oy), fy)
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, 'icons.png')
    img.save(path)
    data = img.tobytes()
    used = sum(1 for i in range(3, len(data), 4) if data[i] > 0)
    print(f'wrote {path} {SHEET[0]}x{SHEET[1]} frames={len(FRAMES)} opaque_px={used}')
    return path


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else 'assets/items')