#!/usr/bin/env python3
"""Phase 6 projectile sheet generator — 16px combat bolts, one sheet.

Deterministic hand-placed pixel art (no RNG -> byte-stable by construction).
Every sprite points RIGHT (+x); the renderer rotates by atan2(vy, vx) for
directional kinds and draws radial kinds unrotated. Silhouettes get a full
one-px ink-deep edge (art-bible outline rule); emissive cores are painted
back on top after inking, so bright centers survive. Friendly shots read
clean and smooth; hostile shots read jagged/harsh — shape carries the
friendly-vs-hostile distinction, not hue alone (art-bible grayscale rule).

Sheet contract (assets/proj/projectiles.png, 8 cols x 3 rows of 16px = 128x48):
  row0  0 magic0   1 magic1   2 zapP0   3 zapP1   4 zapE0   5 zapE1   6 fire0   7 fire1
  row1  8 orb0     9 orb1     10 bone0  11 bone1  12 dark0  13 dark1  14 poison0 15 poison1
  row2  16-23 reserved (transparent)

magic/zapP are PLAYER shots (from:'p'); zapE/fire/orb/bone/dark/poison are
HOSTILE (from:'e'). zapP and zapE share the gold hue family but differ in
shape: clean 4-point spark vs jagged zigzag bolt.

Animation rule: frame N+1 = brightness/size pulse of the same silhouette
family (fast ~12fps toggle suits 300-460px/s projectiles).

Usage: python3 scripts/proj_fx.py [outdir]   (default assets/proj)
"""
import math
import os, sys
from PIL import Image

T = 16
COLS, ROWS = 8, 3
SHEET = (COLS * T, ROWS * T)
INK = (26, 20, 16)          # shared outline ink (art-bible ink-deep stand-in)


def hx(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def clamp(v):
    return 0 if v < 0 else (255 if v > 255 else int(v))


def shade(c, f):
    return (clamp(c[0] * f), clamp(c[1] * f), clamp(c[2] * f))


def mix(a, b, t):
    return (clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t))


class Cell:
    """Cell-local pixel canvas: writes outside the 16x16 cell raise loudly
    instead of bleeding into the neighbouring sprite."""

    def __init__(self, px, ox, oy):
        self.px, self.ox, self.oy = px, ox, oy

    def put(self, x, y, c):
        if not (0 <= x < T and 0 <= y < T):
            raise ValueError(f'pixel ({x},{y}) escapes 16x16 cell at ({self.ox},{self.oy})')
        self.px[self.ox + x, self.oy + y] = (c[0], c[1], c[2], 255)

    def disc(self, cx, cy, r, c):
        for y in range(cy - r, cy + r + 1):
            for x in range(cx - r, cx + r + 1):
                if (x - cx) ** 2 + (y - cy) ** 2 <= r * r + r * 0.6:
                    self.put(x, y, c)

    def ell(self, cx, cy, rx, ry, fn):
        """Filled ellipse; fn(d, x, y) -> colour or None per pixel (d = normalized
        distance, 0 at center, ~1 at edge). rx/ry may be floats (pulse frames)."""
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                d = math.hypot((x - cx) / (rx + 0.5), (y - cy) / (ry + 0.5))
                if d <= 1.0:
                    col = fn(d, x, y)
                    if col:
                        self.put(x, y, col)

    def ink(self):
        """One-px ink-deep edge on the whole outer silhouette (art-bible rule).
        Reads current cell pixels; run BEFORE painting emissive cores."""
        marks = []
        for y in range(self.oy, self.oy + T):
            for x in range(self.ox, self.ox + T):
                if self.px[x, y][3] == 0:
                    continue
                edge = False
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if not (self.ox <= nx < self.ox + T and self.oy <= ny < self.oy + T) or self.px[nx, ny][3] == 0:
                        edge = True
                        break
                if edge:
                    marks.append((x, y))
        for (x, y) in marks:
            self.px[x, y] = (INK[0], INK[1], INK[2], 255)


# ---------------------------------------------------------------- painters
def p_magic(c, fy):
    """PLAYER arcana bolt: smooth comet pointing right, white-hot core."""
    blue = hx('9ab8ff')
    deep = hx('5a7ad0')
    core = hx('eef4ff')
    ry = 3.4 if fy else 3.0
    def body(d, x, y):
        if d < 0.42:
            return core
        if d < 0.78:
            return blue
        return deep
    c.ell(7, 8, 6, ry, body)
    # trailing wisps (left)
    c.put(1, 7, deep)
    c.put(2, 9, deep)
    c.ink()
    # emissive core re-laid after ink
    for x in range(4, 11):
        c.put(x, 8, core)
    c.put(11, 8, blue)
    c.put(12, 8, core if fy else blue)
    if fy:
        c.put(13, 7, core)
        c.put(1, 9, deep)


def p_zapP(c, fy):
    """PLAYER out-of-mana spark: clean 4-point gold star, thick base, white core."""
    gold = hx('ffe870')
    dim = hx('d0a830')
    core = hx('fffbe0')
    L = 6 if fy else 5
    # axes with thick bases (2px wide near center, tapering to 1px tips)
    for i in range(1, L + 1):
        tip = i >= L - 1
        for s in (-1, 1):
            c.put(8 + s * i, 8, dim if tip else gold)
            c.put(8, 8 + s * i, dim if tip else gold)
            if not tip and i <= 2:
                c.put(8 + s * i, 7, gold)
                c.put(8 + s * i, 9, gold)
                c.put(7, 8 + s * i, gold)
                c.put(9, 8 + s * i, gold)
    # short diagonals
    for i in (1, 2):
        c.put(8 - i, 8 - i, gold)
        c.put(8 + i, 8 - i, gold)
        c.put(8 - i, 8 + i, gold)
        c.put(8 + i, 8 + i, gold)
    c.ink()
    for dy in (-1, 0, 1):          # 3x3 white-hot core
        for dx in (-1, 0, 1):
            if abs(dx) + abs(dy) < 2 or (dx == 0 and dy == 0):
                c.put(8 + dx, 8 + dy, core)
    c.put(8, 8, core)
    if fy:
        c.put(8 + L, 8, core)
        c.put(8, 8 + L, core)


def p_zapE(c, fy):
    """HOSTILE storm bolt: jagged zigzag band, gold core in violet-dark shell.
    Jagged silhouette vs the clean star is the friendly/hostile tell."""
    shell = hx('8a5aff')
    dark = hx('4a2a9a')
    core = hx('ffe870')
    # 3px-wide jagged band running left->right with two zigs
    path = [(2, 9), (3, 8), (4, 8), (5, 7), (6, 7), (7, 8), (8, 9), (9, 9), (10, 8), (11, 7), (12, 7), (13, 6)]
    if fy:  # pulse frame: invert the mid zig
        path = [(2, 9), (3, 8), (4, 8), (5, 8), (6, 7), (7, 7), (8, 8), (9, 9), (10, 9), (11, 8), (12, 7), (13, 6)]
    for (x, y) in path:
        c.put(x, y, shell)
        c.put(x, y + 1, dark)
        if y > 2:
            c.put(x, y - 1, shell)
    c.ink()
    # gold core re-laid along the band center
    for (x, y) in path:
        c.put(x, y, core)
    c.put(13, 6, hx('fffbe0'))
    if fy:
        c.put(2, 10, dark)


def p_fire(c, fy):
    """HOSTILE flame ball: WIDE low-set flame (rx6 ry4) with a real flame tip
    rising upper-left — the pointed top + wide outline are fire's grayscale
    tell (orb keeps the smooth circle). Pulse = brightness only, silhouette
    identical across frames."""
    org = hx('ff8030')
    red = hx('c04010')
    yel = hx('ffc04a')
    core = hx('ffe08a')
    def body(d, x, y):
        if d < 0.38:
            return core
        if d < 0.72:
            return yel
        return org if (x - 8) + (y - 9) < 2 else red
    c.ell(8, 9, 6, 4 if not fy else 4.3, body)
    # flame tip: 2px wide at top, 3px at base, merging into the mass
    tip = yel if fy else org
    c.put(4, 4, tip)
    c.put(5, 4, tip)
    c.put(3, 5, tip)
    c.put(4, 5, org)
    c.put(5, 5, tip)
    c.put(3, 6, red)
    c.put(4, 6, org)
    c.put(5, 6, org)
    c.put(6, 6, org)
    # rear lick lower-left
    c.put(2, 11, red)
    c.ink()
    # emissive core + tip interior re-laid after ink
    c.put(8, 9, core)
    c.put(7, 8, yel)
    c.put(9, 9, yel)
    c.put(4, 5, yel if fy else org)
    c.put(4, 6, org)
    if fy:
        c.put(4, 4, core)
        c.put(7, 10, yel)
        c.put(9, 8, yel)


def p_orb(c, fy):
    """HOSTILE seeker orb: cyan sphere, darker rim ring, white glint."""
    cy = hx('7ad0ff')
    rim = hx('3a80b8')
    deep = hx('1a4a78')
    def body(d, x, y):
        if d < 0.35:
            return cy
        if d < 0.8:
            return rim
        return deep
    c.ell(8, 8, 5, 5 if not fy else 5.2, body)
    c.ink()
    c.put(6, 6, hx('e8f8ff'))   # upper-left glint cluster
    c.put(7, 6, hx('c8ecff'))
    c.put(6, 7, hx('c8ecff'))
    if fy:  # inner ring pulse
        for (dx, dy) in ((0, -2), (0, 2), (-2, 0), (2, 0), (-1, -1), (1, 1), (-1, 1), (1, -1)):
            c.put(8 + dx, 8 + dy, cy)


def p_bone(c, fy):
    """HOSTILE bone shard: chunky ivory dart pointing right, knobbled tail."""
    bv = hx('e8e0c8')
    dim = hx('b0a888')
    dark = hx('78705a')
    bright = hx('fff8e0')
    # main shaft: 3px wide, ivory top / dim underside
    for x in range(4, 12):
        c.put(x, 7, bv)
        c.put(x, 8, bv)
        c.put(x, 9, dim)
    # knobbled tail (left end, classic bone condyles)
    c.put(3, 6, bv)
    c.put(2, 6, dim)
    c.put(3, 7, bv)
    c.put(2, 8, dim)
    c.put(3, 9, dim)
    c.put(3, 10, bv)
    c.put(2, 10, dim)
    # sharp tip (right)
    c.put(12, 8, bv)
    c.put(13, 8, dim)
    c.ink()
    c.put(12, 8, bright if fy else bv)   # fy pulse = bright tip, re-laid after ink
    if fy:
        c.put(6, 7, bright)              # specular cluster shifts down-shaft
        c.put(7, 7, bright)
    else:
        c.put(5, 7, bright)              # specular cluster on the shaft
        c.put(6, 7, bright)
        c.put(7, 7, bv)


def p_dark(c, fy):
    """HOSTILE void orb: near-black core in violet shell with trailing wisps."""
    vio = hx('b87aff')
    mid = hx('7a4ac8')
    void = hx('2a1040')
    def body(d, x, y):
        if d < 0.4:
            return void
        if d < 0.75:
            return mid
        return vio
    c.ell(8, 8, 5, 5 if not fy else 5.2, body)
    # left wisp mass — a 2px silhouette spike = dark's gray tell (orb keeps the
    # smooth circle). Identical both frames; pulse is the internal core flare.
    c.put(1, 7, mid)
    c.put(2, 6, mid)
    c.put(1, 8, mid)
    c.put(2, 8, mid)
    if fy:
        c.put(2, 10, mid)
    c.ink()
    c.put(6, 6, vio)            # shell glint
    c.put(7, 6, mix(vio, (255, 255, 255), 0.4))
    if fy:  # void core flares
        c.put(8, 8, mid)
        c.put(7, 8, mid)
        c.put(8, 7, mid)
        c.put(9, 8, mid)
        c.put(8, 9, mid)


def p_poison(c, fy):
    """HOSTILE venom glob: green teardrop tapering right, bubble highlight.
    Reserved kind — spider poison is a melee status today; the frame ships
    contract-complete for any future poison projectile."""
    grn = hx('7ac84a')
    deep = hx('4a8828')
    dark = hx('2c5216')
    def body(d, x, y):
        if d < 0.4:
            return grn
        if d < 0.78:
            return deep
        return dark
    c.ell(7, 8, 5, 4.6 if not fy else 4.8, body)
    # taper to a point on the right
    c.put(12, 8, deep)
    c.put(13, 8, dark)
    c.put(12, 7, deep)
    c.put(12, 9, deep)
    c.ink()
    c.put(5, 6, hx('c0ff6a'))   # bubble ring highlight
    c.put(6, 6, hx('c0ff6a'))
    c.put(5, 7, hx('8aff6a'))
    if fy:
        c.put(8, 5, hx('c0ff6a'))  # bubble rises
        c.put(9, 6, hx('8aff6a'))


# ---------------------------------------------------------------- sheet build
FRAMES = [
    (p_magic, 0), (p_magic, 1),
    (p_zapP, 0), (p_zapP, 1),
    (p_zapE, 0), (p_zapE, 1),
    (p_fire, 0), (p_fire, 1),
    (p_orb, 0), (p_orb, 1),
    (p_bone, 0), (p_bone, 1),
    (p_dark, 0), (p_dark, 1),
    (p_poison, 0), (p_poison, 1),
]  # frames 16-23 stay reserved/transparent


def build(outdir):
    img = Image.new('RGBA', SHEET, (0, 0, 0, 0))
    px = img.load()
    for idx, (fn, fy) in enumerate(FRAMES):
        ox, oy = (idx % COLS) * T, (idx // COLS) * T
        fn(Cell(px, ox, oy), fy)
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, 'projectiles.png')
    img.save(path)
    data = img.tobytes()
    used = sum(1 for i in range(3, len(data), 4) if data[i] > 0)
    print(f'wrote {path} {SHEET[0]}x{SHEET[1]} frames={len(FRAMES)} opaque_px={used}')
    return path


if __name__ == '__main__':
    build(sys.argv[1] if len(sys.argv) > 1 else 'assets/proj')