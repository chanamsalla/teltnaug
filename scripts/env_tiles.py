#!/usr/bin/env python3
"""Phase 5 environment tileset generator — 5 themes x (8 cols x 6 rows) of 32px frames.

Deterministic procedural pixel art (no AI gen): tiles must be seamless and
readable, so every frame is drawn from a fixed palette + seeded RNG.
Sheet contract (identical for every theme):
  row0  0 floorA  1 floorB  2 floorVar(cracks) 3 floorVar(accent) 4 ice  5-7 reserved
  row1  8 wallTop 9 wallFace 10 wallFaceB 11 wallTopB  12 wallTopIn 13 wallTopInB  14-15 reserved
  row2  16 doorClosed 17 doorLocked 18-20 doorOpenFx0-2  21-23 reserved
  row3  24 lava0 25 lava1 26 crumble0 27 crumble1 28 crumble2 29 hole 30 pois0 31 pois1
  row4  32 torch0 33 torch1 34 bones 35 rubble 36 urn 37 chain 38 crystal 39 banner
  row5  40 secretRune 41 secretCracked 42 tpad0 43 tpad1  44-47 reserved
Usage: python3 scripts/env_tiles.py [outdir]   (default assets/env)
"""
import os, random, sys
from PIL import Image, ImageDraw

T = 32
COLS, ROWS = 8, 6
SHEET = (COLS * T, ROWS * T)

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

def vnoise(x, y, seed):
    h = (x * 374761393 + y * 668265263 + seed * 144665) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h >> 16) / 65535.0

# ---------------------------------------------------------------- themes
# Palettes derived from THEMES in teltnaug.html (game identity) + art-bible accents.
TH = {
 'crypt': dict(
   floorA='3b2a1e', floorB='33241a', wallA='4a3826', wallB='443222', edge='6d5540',
   shade='241a12', door='6e4322', doorDk='4a2c14', metal='6a6a72', metalDk='3a3a42',
   accent='5a7a3a', accent2='7a9a4a',          # moss
   torchFlame='e8a33a', crystal='9ab8ff', bone='d8cdb0', banner='6e4322'),
 'catacombs': dict(
   floorA='26391e', floorB='1f3119', wallA='395126', wallB='2f4620', edge='567c40',
   shade='141f0e', door='466b2c', doorDk='2e4a1c', metal='8a8468', metalDk='4c4834',
   accent='cfc39a', accent2='e8ddb8',          # bone / dusty gold
   torchFlame='e8b34a', crystal='cfc39a', bone='e8ddb8', banner='8a6a2a'),
 'lair': dict(
   floorA='40291e', floorB='38221a', wallA='5c2f22', wallB='522921', edge='8c4b39',
   shade='201009', door='7a3a24', doorDk='52251a', metal='7a6a5a', metalDk='44382e',
   accent='ff7a2a', accent2='ffc04a',          # ember seams
   torchFlame='ff8a3a', crystal='a8b8d0', bone='cfc0a8', banner='7a3a24'),
 'ice': dict(
   floorA='1e2c3b', floorB='1a2735', wallA='2f4658', wallB='283c4c', edge='5f8aa8',
   shade='101a26', door='3a5a72', doorDk='26404f', metal='8aa4b8', metalDk='4a5e6e',
   accent='9adcf0', accent2='c8f0ff',          # frost
   torchFlame='7ab8f0', crystal='9adcf0', bone='b8c8d4', banner='3a5a72'),
 'fen': dict(
   floorA='22301a', floorB='1c2815', wallA='32481f', wallB='2a3c1a', edge='6f9a3a',
   shade='101a0c', door='4a6a26', doorDk='32481a', metal='6a7258', metalDk='3c4230',
   accent='8ae03a', accent2='c0ff6a',          # toxic glow
   torchFlame='a8e04a', crystal='8ae03a', bone='c8c4a0', banner='4a6a26'),
}

PAL = {}
for k, t in TH.items():
    PAL[k] = {key: (hx(v) if isinstance(v, str) else v) for key, v in t.items()}

# ---------------------------------------------------------------- primitives
def put(px, x, y, c, a=255):
    if 0 <= x < COLS * T and 0 <= y < ROWS * T:
        px[x, y] = (c[0], c[1], c[2], a)

def px_at(img, ox, oy):
    return img.load()

def noise_fill(px, ox, oy, base, seed, n=4, joint=True, joint_c=None):
    r = ramp(base, n)
    for y in range(T):
        for x in range(T):
            v = vnoise(x * 3 + (ox & 31), y * 3 + (oy & 31), seed)
            i = 0 if v < 0.30 else (1 if v < 0.62 else (2 if v < 0.88 else 3))
            if n == 3:
                i = 0 if v < 0.4 else (1 if v < 0.8 else 2)
            put(px, ox + x, oy + y, r[min(i, len(r) - 1)])
    if joint and joint_c is not None:
        for x in range(T):
            put(px, ox + x, oy, joint_c)
        for y in range(T):
            put(px, ox, oy + y, joint_c)

def speckle(px, ox, oy, rng, c, count, a=255):
    for _ in range(count):
        x, y = rng.randrange(2, T - 2), rng.randrange(2, T - 2)
        put(px, ox + x, oy + y, c, a)

def crack_line(px, ox, oy, rng, c, x0, y0, x1, y1, w=1, a=255):
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(n + 1):
        t = i / n
        x = int(x0 + (x1 - x0) * t + rng.uniform(-0.6, 0.6))
        y = int(y0 + (y1 - y0) * t + rng.uniform(-0.6, 0.6))
        for dx in range(w):
            for dy in range(w):
                put(px, ox + x + dx, oy + y + dy, c, a)

def outline_blob(px, ox, oy, pts, fill, out, a=255):
    # simple polygon fill via scanline + 1px outline
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    minx, maxx = min(xs), max(xs); miny, maxy = min(ys), max(ys)
    for y in range(miny, maxy + 1):
        spans = []
        for i in range(len(pts)):
            x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % len(pts)]
            if (y1 <= y < y2) or (y2 <= y < y1):
                spans.append(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
        spans.sort()
        for j in range(0, len(spans) - 1, 2):
            for x in range(int(round(spans[j])), int(round(spans[j + 1])) + 1):
                put(px, ox + x, oy + y, fill, a)
    for (x, y) in pts:
        put(px, ox + x, oy + y, out, a)

# ---------------------------------------------------------------- tiles
def tile_floor(img, ox, oy, pal, variant, seed):
    px = img.load()
    base = pal['floorA'] if variant % 2 == 0 else pal['floorB']
    jc = shade(pal['shade'], 0.9)
    noise_fill(px, ox, oy, base, seed, joint=True, joint_c=jc)
    rng = random.Random(seed * 7919 + variant)
    speckle(px, ox, oy, rng, shade(base, 1.25), 5)
    if variant == 2:  # cracked flagstone
        crack_line(px, ox, oy, rng, pal['shade'], 4, rng.randrange(6, 26), 27, rng.randrange(6, 26), a=200)
        crack_line(px, ox, oy, rng, shade(pal['shade'], 1.4), 10, 4, 16, 14, a=160)
    elif variant == 3:  # accent patches (moss/bone dust/embers/frost/slime)
        for _ in range(3):
            cx, cy = rng.randrange(5, 27), rng.randrange(5, 27)
            rr = rng.randrange(2, 5)
            for dy in range(-rr, rr + 1):
                for dx in range(-rr, rr + 1):
                    if dx * dx + dy * dy <= rr * rr and vnoise(cx + dx, cy + dy, seed + 5) > 0.35:
                        put(px, ox + cx + dx, oy + cy + dy, pal['accent'] if rng.random() < 0.7 else pal['accent2'], 150)

def tile_ice(img, ox, oy, pal, seed):
    px = img.load()
    base = mix(pal['floorA'], pal['edge'], 0.18)
    noise_fill(px, ox, oy, base, seed, joint=True, joint_c=shade(pal['edge'], 0.8))
    rng = random.Random(seed * 104729)
    for _ in range(2):  # frost crackle
        crack_line(px, ox, oy, rng, pal['accent2'], rng.randrange(3, 12), rng.randrange(3, 12),
                   rng.randrange(20, 29), rng.randrange(20, 29), a=140)
    speckle(px, ox, oy, rng, pal['accent'], 8, a=180)
    # top-left sheen
    for i in range(8):
        put(px, ox + 2 + i, oy + 2, pal['accent2'], 90)
        put(px, ox + 2, oy + 2 + i, pal['accent2'], 90)

def tile_wall_top(img, ox, oy, pal, variant, seed):
    px = img.load()
    base = pal['wallA'] if variant % 2 == 0 else pal['wallB']
    noise_fill(px, ox, oy, base, seed, joint=False)
    rng = random.Random(seed * 15485863 + variant)
    speckle(px, ox, oy, rng, shade(base, 1.3), 6)
    # capstone edge: light top row, dark bottom row
    for x in range(T):
        put(px, ox + x, oy, pal['edge'])
        put(px, ox + x, oy + 1, shade(pal['edge'], 0.85))
        put(px, ox + x, oy + T - 1, shade(pal['shade'], 1.1))
    # occasional stone split
    if variant:
        crack_line(px, ox, oy, rng, shade(pal['shade'], 1.2), 6, 8, 24, 22, a=140)

def brick_face(px, ox, oy, pal, seed, offset):
    r = ramp(pal['wallA'], 4, 0.62, 1.18)
    rb = ramp(pal['wallB'], 4, 0.62, 1.18)
    mortar = shade(pal['shade'], 0.85)
    for y in range(6, T):
        course = (y - 6) // 8
        for x in range(T):
            bx = (x + (offset if course % 2 else 0)) % 16
            by = (y - 6) % 8
            v = vnoise(x * 2 + (ox & 15), y * 2 + (oy & 15), seed + course)
            c = (r if v < 0.5 else rb)[min(int(v * 4), 3)]
            if by == 7 or bx == 15:
                c = mortar
            put(px, ox + x, oy + y, c)
    # ambient occlusion toward the floor (strong floor/wall separation)
    for y in range(T - 3, T):
        for x in range(T):
            put(px, ox + x, oy + y, shade(pal['wallA'], 0.45 + 0.1 * (T - 1 - y)), 220)

def tile_wall_face(img, ox, oy, pal, variant, seed, theme):
    px = img.load()
    noise_fill(px, ox, oy, pal['wallB'], seed, joint=False)
    brick_face(px, ox, oy, pal, seed, 0 if variant % 2 == 0 else 8)
    # cap band
    for x in range(T):
        put(px, ox + x, oy, pal['edge'])
        put(px, ox + x, oy + 1, shade(pal['edge'], 0.8))
        put(px, ox + x, oy + 2, shade(pal['wallA'], 1.15))
        put(px, ox + x, oy + 3, shade(pal['wallA'], 0.9))
        put(px, ox + x, oy + 4, shade(pal['wallA'], 0.75))
        put(px, ox + x, oy + 5, shade(pal['shade'], 1.3))
    rng = random.Random(seed * 32749 + variant)
    if theme == 'lair':  # ember seams in the masonry
        for _ in range(2):
            x0, y0 = rng.randrange(3, 28), rng.randrange(9, 26)
            crack_line(px, ox, oy, rng, pal['accent'], x0, y0, x0 + rng.randrange(-6, 7), y0 + rng.randrange(2, 7), a=220)
            put(px, ox + x0, oy + y0, pal['accent2'])
    if theme == 'ice':  # arcane mark
        gx, gy = 12, 14
        for (dx, dy) in [(0, 0), (1, 0), (2, 0), (1, 1), (1, 2), (0, 3), (2, 3)]:
            put(px, ox + gx + dx, oy + gy + dy, pal['accent'], 90)

def tile_door(img, ox, oy, pal, kind, seed):
    """kind: 'closed' | 'locked' | 'open0' | 'open1' | 'open2'"""
    px = img.load()
    # Fixed theme-independent door palette (QA: themed doors read as ice grates in
    # ice-crypt and green cage-bars in toxic-fen; a door is interactive and must
    # look identical in every theme — same rule as the lava/poison hazard palettes)
    wood = ramp(hx('6e4322'), 4, 0.7, 1.2)
    dark = hx('4a2c14')
    if kind.startswith('open'):
        # dark passage with the door slab sliding up
        noise_fill(px, ox, oy, pal['shade'], seed, joint=False)
        for y in range(6, T):
            for x in range(2, T - 2):
                put(px, ox + x, oy + y, shade(pal['shade'], 0.75 + 0.1 * vnoise(x, y, seed)))
        frac = {'open0': 0.66, 'open1': 0.33, 'open2': 0.12}[kind]  # slab remaining, slides up
        top = int(6 + (T - 6) * frac)
        for y in range(6, top):
            for x in range(3, T - 3):
                if (x - 3) % 5 == 4:
                    put(px, ox + x, oy + y, shade(dark, 0.9))  # plank seam
                else:
                    put(px, ox + x, oy + y, wood[((x - 3) // 5) % 4])
        for x in range(3, T - 3):  # slab bottom edge + dust
            put(px, ox + x, oy + top, shade(dark, 1.3))
        rng = random.Random(seed + 9)
        for _ in range(4):
            put(px, ox + rng.randrange(4, 28), oy + min(T - 2, top + rng.randrange(1, 5)), shade(pal['edge'], 1.0), 120)
        return
    # closed / locked: plank door with iron bands
    noise_fill(px, ox, oy, pal['shade'], seed, joint=False)
    seam = mix(shade(dark, 0.9), wood[0], 0.5)  # softened: hard seams read as bars (QA)
    for y in range(2, T - 1):
        for x in range(2, T - 2):
            plank = (x - 2) // 7
            c = wood[(plank + (x - 2) % 7 * 3) % 4]
            if (x - 2) % 7 == 6:
                c = seam
            put(px, ox + x, oy + y, c)
    for x in range(1, T - 1):  # frame — fixed wood/iron, never the theme edge accent (QA)
        put(px, ox + x, oy + 1, shade(hx('6e4322'), 1.15))
        put(px, ox + x, oy + T - 1, shade(dark, 0.7))
    for y in range(1, T - 1):
        put(px, ox + 1, oy + y, shade(hx('4a2c14'), 1.05))
        put(px, ox + T - 2, oy + y, shade(hx('4a2c14'), 1.05))
    metal = ramp(hx('6a6a72'), 3, 0.7, 1.25)
    for by in (8, 22):  # iron bands
        for y in range(by, by + 3):
            for x in range(2, T - 2):
                put(px, ox + x, oy + y, metal[(x + y) % 3])
        for x in range(3, T - 3, 6):
            put(px, ox + x, oy + by + 1, shade(hx('3a3a42'), 1.4))
    for (dx, dy) in [(1, 0), (2, 0), (0, 1), (3, 1), (0, 2), (3, 2), (1, 3), (2, 3)]:
        put(px, ox + 22 + dx, oy + 14 + dy, metal[2])  # ring handle: openable affordance
    for dy in (15, 16):
        for dx in (23, 24):
            put(px, ox + dx, oy + dy, shade(hx('3a3a42'), 1.2))
    if kind == 'locked':
        for y in range(13, 20):  # lock plate
            for x in range(12, 20):
                put(px, ox + x, oy + y, metal[(x * y) % 3])
        for y in range(15, 19):  # keyhole
            put(px, ox + 16, oy + y, hx('141018'))
        put(px, ox + 15, oy + 15, hx('141018')); put(px, ox + 17, oy + 15, hx('141018'))
        for y in range(12, 21):  # gold glint
            put(px, ox + 11, oy + y, hx('d4a33a'), 160)
            put(px, ox + 20, oy + y, hx('d4a33a'), 160)

def tile_lava(img, ox, oy, pal, frame, seed):
    # fixed hazard colors (lava only spawns in DRAGON'S LAIR; must never read as theme decor)
    px = img.load()
    crust = ramp(hx('241610'), 4, 0.6, 1.25)
    for y in range(T):
        for x in range(T):
            v = vnoise(x * 2 + ox, y * 2 + oy, seed)
            put(px, ox + x, oy + y, crust[min(int(v * 4), 3)])
    rng = random.Random(seed * 7717 + frame)
    hot, core = hx('ff5a1a'), hx('ffc04a')
    veins = 3 + frame
    for _ in range(veins):
        x0, y0 = rng.randrange(2, 30), rng.randrange(2, 30)
        x1, y1 = x0 + rng.randrange(-10, 11), y0 + rng.randrange(-10, 11)
        crack_line(px, ox, oy, rng, hot, x0, y0, x1, y1, a=235)
        crack_line(px, ox, oy, rng, core, x0, y0, x1, y1, a=120 if frame == 0 else 205)
    if frame:
        for _ in range(5):  # embers
            put(px, ox + rng.randrange(2, 30), oy + rng.randrange(2, 30), hx('ffe08a'))

def tile_crumble(img, ox, oy, pal, stage, seed):
    px = img.load()
    tile_floor(img, ox, oy, pal, 1, seed)
    rng = random.Random(seed * 6151 + stage)
    n = (2, 4, 7)[stage]  # every stage shows cracks: CRMB tiles must read as hazards at a glance
    black = hx('080608')
    for _ in range(n):
        x0, y0 = rng.randrange(2, 20), rng.randrange(2, 20)
        x1, y1 = rng.randrange(12, 30), rng.randrange(12, 30)
        crack_line(px, ox, oy, rng, black, x0, y0, x1, y1, a=240)
        crack_line(px, ox, oy, rng, black, x0 + 1, y0 + 1, x1 + 1, y1 + 1, a=150)  # thicken
    if stage == 2:
        for (cx, cy) in [(2, 2), (29, 2), (2, 29), (29, 29)]:  # missing corners
            for dy in range(4):
                for dx in range(4):
                    if abs(dx - (3 if cx < 16 else 0)) + abs(dy - (3 if cy < 16 else 0)) < 4:
                        put(px, ox + cx + (dx if cx < 16 else -dx), oy + cy + (dy if cy < 16 else -dy), hx('0c0a10'))

def tile_hole(img, ox, oy, pal, seed):
    px = img.load()
    tile_floor(img, ox, oy, pal, 0, seed)
    rng = random.Random(seed * 3313)
    cx, cy, rr = 16, 16, 11
    for y in range(T):
        for x in range(T):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 + (vnoise(x, y, seed) - 0.5) * 3
            if d < rr - 3:
                put(px, ox + x, oy + y, hx('08060c'))
            elif d < rr:
                put(px, ox + x, oy + y, shade(pal['shade'], 0.8))
            elif d < rr + 1.5 and y < cy:
                put(px, ox + x, oy + y, shade(pal['floorA'], 1.35))  # rim catch-light

def tile_pois(img, ox, oy, pal, frame, seed):
    # fixed toxic-pool colors: near-black basin ring + saturated liquid + big glow bubbles
    px = img.load()
    basin = ramp(hx('0e1806'), 3, 0.7, 1.25)
    pool = ramp(hx('2c5216'), 3, 0.62, 1.18)
    glowc = hx('c0ff6a')
    rng = random.Random(seed * 9091 + frame * 37)
    for y in range(T):
        for x in range(T):
            dx, dy = x - 15.5, y - 15.5
            d = (dx * dx + dy * dy) ** 0.5 + (vnoise(x * 2 + ox, y * 2 + oy, seed) - 0.5) * 2.5
            if d > 12.5:
                put(px, ox + x, oy + y, basin[min(int(vnoise(x, y, seed + 3) * 3), 2)])
            elif d > 11:
                put(px, ox + x, oy + y, hx('5d8a24'))  # surface-tension edge
            else:
                v = vnoise(x * 2 + ox, y * 2 + oy, seed + frame)
                put(px, ox + x, oy + y, pool[min(int(v * 3), 2)])
    for _ in range(3 + frame):  # bubbles: glow ring + dark center + highlight
        bx, by = rng.randrange(7, 25), rng.randrange(7, 25)
        rr = rng.randrange(3, 5)
        for dy in range(-rr, rr + 1):
            for dx in range(-rr, rr + 1):
                d2 = dx * dx + dy * dy
                if rr * rr >= d2 >= (rr - 1) * (rr - 1):
                    put(px, ox + bx + dx, oy + by + dy, glowc, 240)
                elif d2 < (rr - 1) * (rr - 1):
                    put(px, ox + bx + dx, oy + by + dy, hx('14280a'), 220)
        put(px, ox + bx - 1, oy + by - rr + 1, hx('e8ffc0'))
    for _ in range(2 + frame * 2):  # sparse glow specks
        put(px, ox + rng.randrange(5, 27), oy + rng.randrange(5, 27), glowc, 130)

def tile_torch(img, ox, oy, pal, frame, seed):
    px = img.load()
    iron = ramp(pal['metalDk'], 3, 0.8, 1.4)
    # sconce bracket
    for y in range(18, 26):
        for x in range(14, 18):
            put(px, ox + x, oy + y, iron[(x + y) % 3])
    for x in range(12, 20):
        put(px, ox + x, oy + 25, iron[0]); put(px, ox + x, oy + 26, iron[0])
    # glow halo (alpha), clipped to this tile
    gc = pal['torchFlame']
    for dy in range(-13, 7):
        for dx in range(-13, 14):
            d2 = dx * dx + (dy + 6) * (dy + 6)
            lx, ly = 16 + dx, 10 + dy
            if 30 < d2 < 150 and 0 <= lx < T and 0 <= ly < T:
                put(px, ox + lx, oy + ly, gc, 34)
    # flame: layered teardrop, two flicker frames
    fh = (10, 12)[frame]; fw = (5, 4)[frame]
    tipx = (16, 15)[frame]
    for y in range(18 - fh, 19):
        t = (18 - y) / fh
        w = int(fw * (1 - t * 0.75)) + (1 if t < 0.3 else 0)
        cx = 16 if y > 12 else tipx
        for x in range(cx - w, cx + w + 1):
            c = hx('fff0b0') if t > 0.55 else (pal['torchFlame'] if t > 0.25 else hx('c85a1a'))
            put(px, ox + x, oy + y, c)
    put(px, ox + tipx, oy + 18 - fh, hx('fff8d8'))

def tile_bones(img, ox, oy, pal, seed):
    px = img.load()
    rng = random.Random(seed * 2137)
    bone = ramp(pal['bone'], 3, 0.72, 1.15); out = shade(pal['bone'], 0.45)
    # crossed long bones
    for (x0, y0, x1, y1) in [(6, 24, 24, 12), (8, 12, 26, 24)]:
        crack_line(px, ox, oy, rng, bone[1], x0, y0, x1, y1, w=2)
        for (ex, ey) in [(x0, y0), (x1, y1)]:
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    put(px, ox + ex + dx, oy + ey + dy, bone[2] if (dx + dy) % 2 else bone[0])
    # skull
    sx, sy = 13, 6
    for dy in range(8):
        for dx in range(8):
            if (dx - 3.5) ** 2 + (dy - 3.5) ** 2 < 12:
                put(px, ox + sx + dx, oy + sy + dy, bone[2] if dx + dy < 7 else bone[1])
    for (ex, ey) in [(sx + 2, sy + 3), (sx + 5, sy + 3)]:
        put(px, ox + ex, oy + ey, hx('1a1620')); put(px, ox + ex + 1, oy + ey, hx('1a1620'))
    for x in range(sx + 2, sx + 6):
        put(px, ox + x, oy + sy + 7, out)

def tile_rubble(img, ox, oy, pal, seed):
    # angular stone chunks: theme wall tint pulled toward gray so it never reads as moss
    px = img.load()
    rng = random.Random(seed * 5471)
    base = mix(pal['wallA'], hx('6a6a72'), 0.5)
    r = ramp(base, 3, 0.6, 1.3); o = hx('1c1820')
    for _ in range(4):
        cx, cy = rng.randrange(7, 25), rng.randrange(9, 25)
        s = rng.randrange(4, 7)
        j = rng.randrange(3)
        pts = [(cx - s, cy + j), (cx - s + 2, cy - s + 1), (cx + s - 1, cy - s + 2 + j),
               (cx + s, cy + s - 2), (cx - s + 1, cy + s - 1)]
        outline_blob(px, ox, oy, pts, r[rng.randrange(3)], o)
        # flat facet highlight
        for i in range(s):
            put(px, ox + cx - s + 2 + i, oy + cy - s + 2 + (i // 2), shade(r[2], 1.25))

def tile_urn(img, ox, oy, pal, seed):
    px = img.load()
    # clay pulled toward the theme wall tone so it sits in ice/fen palettes
    clay = ramp(mix(hx('a86a3a'), pal['wallA'], 0.35), 4, 0.65, 1.25); out = hx('3a2414')
    body = [(12, 8), (20, 8), (22, 12), (23, 18), (21, 24), (16, 27), (11, 24), (9, 18), (10, 12)]
    outline_blob(px, ox, oy, body, clay[2], out)
    for y in range(9, 26):  # shading + highlight stripe
        for x in range(9, 24):
            c = px[ox + x, oy + y] if 0 <= x < T else None
            if c and c[3] > 0:
                if x < 13:
                    px[ox + x, oy + y] = (c[0], c[1], c[2], 255) if c[0] > 90 else c
                elif x > 19:
                    px[ox + x, oy + y] = shade(c[:3], 0.75) + (255,)
    for x in range(12, 21):
        put(px, ox + x, oy + 13, clay[0]); put(px, ox + x, oy + 14, clay[3])
    put(px, ox + 15, oy + 6, out); put(px, ox + 16, oy + 6, out)  # rim

def tile_chain(img, ox, oy, pal, seed):
    px = img.load()
    rng = random.Random(seed * 8191)
    iron = ramp(pal['metal'], 3, 0.6, 1.3); dk = pal['metalDk']
    x = 8 + rng.randrange(0, 4)
    for i, y in enumerate(range(4, 29, 3)):
        c = iron[i % 3] if i % 2 == 0 else dk
        put(px, ox + x, oy + y, c); put(px, ox + x + 1, oy + y, c)
        put(px, ox + x - 1, oy + y + 1, shade(c, 0.7)); put(px, ox + x + 2, oy + y + 1, shade(c, 0.7))
    # coil at the bottom
    for a in range(0, 6):
        put(px, ox + 12 + int(3 * (a % 3)) - 1, oy + 27 + (a % 2), iron[a % 3])

def tile_crystal(img, ox, oy, pal, seed):
    px = img.load()
    rng = random.Random(seed * 4409)
    cc = pal['crystal']; hi = mix(cc, (255, 255, 255), 0.55); lo = shade(cc, 0.5)
    for dy in range(-12, 4):
        for dx in range(-12, 13):
            d2 = dx * dx + dy * dy
            if 40 < d2 < 130:
                put(px, ox + 16 + dx, oy + 18 + dy, cc, 30)
    shards = [(16, 6, 4, 20), (10, 12, 3, 14), (22, 13, 3, 13)]
    for (cx, ty, w, h) in shards:
        for y in range(ty, ty + h):
            t = (y - ty) / h
            ww = max(1, int(w * (0.4 + 0.6 * t)))
            for x in range(cx - ww, cx + ww + 1):
                c = hi if x < cx - ww + 1 else (cc if x < cx + ww else lo)
                put(px, ox + x, oy + y, c)
        put(px, ox + cx, oy + ty - 1, hi)
    speckle(px, ox, oy, rng, hi, 3, a=200)

def tile_banner(img, ox, oy, pal, seed):
    px = img.load()
    rng = random.Random(seed * 2749)
    bc = ramp(pal['banner'], 3, 0.7, 1.2); out = shade(pal['banner'], 0.4)
    metal = ramp(pal['metal'], 2, 0.8, 1.2)
    for x in range(6, 26):
        put(px, ox + x, oy + 3, metal[1]); put(px, ox + x, oy + 4, metal[0])
    for y in range(5, 26):
        taper = 0 if y < 22 else (y - 21)
        for x in range(8 + taper, 24 - taper):
            fold = vnoise(x, y, seed)
            c = bc[0] if fold < 0.35 else (bc[1] if fold < 0.7 else bc[2])
            if x == 8 + taper or x == 23 - taper:
                c = out
            put(px, ox + x, oy + y, c)
    # emblem
    for (dx, dy) in [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1), (0, 2)]:
        put(px, ox + 16 + dx, oy + 12 + dy, pal['accent2'], 230)

def tile_secret(img, ox, oy, pal, cracked, seed):
    px = img.load()
    tile_wall_face(img, ox, oy, pal, 0, seed, 'crypt')
    if cracked:
        rng = random.Random(seed * 1373)
        for _ in range(4):
            crack_line(px, ox, oy, rng, hx('120e18'), rng.randrange(4, 16), rng.randrange(6, 16),
                       rng.randrange(18, 29), rng.randrange(18, 29), a=240)
    else:  # arcane mark — discoverable at a glance, still reads as wall from afar
        gx, gy = 16, 17
        ring = [(4, 0), (3, 1), (3, 2), (3, 3), (3, 4), (4, 5), (5, 5), (6, 5), (7, 5),
                (8, 4), (8, 3), (8, 2), (8, 1), (7, 0), (5, 0), (6, 0)]
        for (dx, dy) in ring:
            put(px, ox + gx - 4 + dx, oy + gy - 3 + dy, pal['accent2'], 115)
        for (dx, dy) in [(0, -2), (0, -1), (0, 0), (0, 1), (0, 2), (-2, 0), (-1, 0), (1, 0), (2, 0)]:
            put(px, ox + gx + dx, oy + gy + dy, pal['accent2'], 130)

def tile_tpad(img, ox, oy, pal, frame, seed):
    px = img.load()
    stone = ramp(pal['metalDk'], 3, 0.8, 1.3)
    cx, cy = 16, 16
    for y in range(T):
        for x in range(T):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if d < 13:
                put(px, ox + x, oy + y, stone[int(d) % 3])
            elif d < 14.5:
                put(px, ox + x, oy + y, shade(pal['metal'], 0.9))
    glow = pal['crystal']
    gr = 6 + frame * 2
    for y in range(T):
        for x in range(T):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            if d < gr:
                put(px, ox + x, oy + y, glow, 120 - int(d * 6))
            elif d < gr + 2:
                put(px, ox + x, oy + y, mix(glow, (255, 255, 255), 0.5), 180)
    rng = random.Random(seed * 661 + frame)
    for a in range(6):  # rune ticks
        ang = a * 1.047 + frame * 0.26
        put(px, ox + int(cx + 10 * _cos(ang)), oy + int(cy + 10 * _sin(ang)), glow, 200)
    for _ in range(2 + frame):
        put(px, ox + rng.randrange(10, 22), oy + rng.randrange(8, 24), hx('ffffff'), 160)

def _cos(a):
    import math
    return math.cos(a)

def _sin(a):
    import math
    return math.sin(a)

# ---------------------------------------------------------------- sheet assembly
def tile_wall_top_in(img, ox, oy, pal, variant, seed):
    """Interior wall mass: staggered cut-stone blocks with strong mortar —
    clearly masonry, never a repeating stripe (QA: 'strata bleeding across
    the canvas'). Stagger is 8px (half a 16px block); +16 would be a no-op."""
    px = img.load()
    base = pal['wallA'] if variant % 2 == 0 else pal['wallB']
    noise_fill(px, ox, oy, base, seed, joint=False)
    rng = random.Random(seed * 15485863 + variant + 4096)
    speckle(px, ox, oy, rng, shade(base, 1.3), 5)
    mortar = shade(pal['shade'], 1.1)
    for y in range(T):
        off = 8 if (y // 16) % 2 else 0
        for x in range(T):
            if y % 16 == 0 or (x + off) % 16 == 0:
                put(px, ox + x, oy + y, mortar)

def build_sheet(theme):
    pal = PAL[theme]
    img = Image.new('RGBA', SHEET, (0, 0, 0, 0))
    def at(f):
        return ((f % COLS) * T, (f // COLS) * T)
    # stable seed — Python's hash() is per-process randomized; regeneration
    # must be byte-identical for audit/rollback (verify: run twice, sha256).
    seed = sum(ord(c) * (i + 7) for i, c in enumerate(theme)) & 0xFFFF
    tile_floor(img, *at(0), pal, 0, seed + 1)
    tile_floor(img, *at(1), pal, 1, seed + 2)
    tile_floor(img, *at(2), pal, 2, seed + 3)
    tile_floor(img, *at(3), pal, 3, seed + 4)
    tile_ice(img, *at(4), pal, seed + 5)
    tile_wall_top(img, *at(8), pal, 0, seed + 8)
    tile_wall_face(img, *at(9), pal, 0, seed + 9, theme)
    tile_wall_face(img, *at(10), pal, 1, seed + 10, theme)
    tile_wall_top(img, *at(11), pal, 1, seed + 11)
    tile_wall_top_in(img, *at(12), pal, 0, seed + 12)
    tile_wall_top_in(img, *at(13), pal, 1, seed + 13)
    tile_door(img, *at(16), pal, 'closed', seed + 16)
    tile_door(img, *at(17), pal, 'locked', seed + 17)
    tile_door(img, *at(18), pal, 'open0', seed + 18)
    tile_door(img, *at(19), pal, 'open1', seed + 19)
    tile_door(img, *at(20), pal, 'open2', seed + 20)
    tile_lava(img, *at(24), pal, 0, seed + 24)
    tile_lava(img, *at(25), pal, 1, seed + 25)
    tile_crumble(img, *at(26), pal, 0, seed + 26)
    tile_crumble(img, *at(27), pal, 1, seed + 27)
    tile_crumble(img, *at(28), pal, 2, seed + 28)
    tile_hole(img, *at(29), pal, seed + 29)
    tile_pois(img, *at(30), pal, 0, seed + 30)
    tile_pois(img, *at(31), pal, 1, seed + 31)
    tile_torch(img, *at(32), pal, 0, seed + 32)
    tile_torch(img, *at(33), pal, 1, seed + 33)
    tile_bones(img, *at(34), pal, seed + 34)
    tile_rubble(img, *at(35), pal, seed + 35)
    tile_urn(img, *at(36), pal, seed + 36)
    tile_chain(img, *at(37), pal, seed + 37)
    tile_crystal(img, *at(38), pal, seed + 38)
    tile_banner(img, *at(39), pal, seed + 39)
    tile_secret(img, *at(40), pal, False, seed + 40)
    tile_secret(img, *at(41), pal, True, seed + 41)
    tile_tpad(img, *at(42), pal, 0, seed + 42)
    tile_tpad(img, *at(43), pal, 1, seed + 43)
    return img

def _cell(sheet, f, Z):
    x, y = (f % COLS) * T, (f // COLS) * T
    cell = sheet.crop((x, y, x + T, y + T)).resize((T * Z, T * Z), Image.NEAREST)
    bg = Image.new('RGBA', cell.size, (26, 26, 34, 255))
    bg.alpha_composite(cell)
    return bg.convert('RGB')

def build_montage(themes, out, Z=3):
    pad = 14
    W = len(themes) * (COLS * T * Z + pad) + pad
    H = ROWS * T * Z + 44
    lab = Image.new('RGB', (W, H), (26, 26, 34))
    d = ImageDraw.Draw(lab)
    for ti, th in enumerate(themes):
        sheet = build_sheet(th)
        x0 = pad + ti * (COLS * T * Z + pad)
        d.text((x0, 8), th.upper(), fill=(212, 195, 154))
        for f in range(COLS * ROWS):
            lab.paste(_cell(sheet, f, Z), (x0 + (f % COLS) * T * Z, 28 + (f // COLS) * T * Z))
    lab.save(out)
    print('montage ->', out)

def build_scene(themes, out, Z=2):
    """Readability mock: a small dungeon room per theme, laid out in a grid."""
    rw, rh = 14 * T * Z, 12 * T * Z
    pad, top = 16, 24
    cols = 2
    rows = (len(themes) + cols - 1) // cols
    lab = Image.new('RGB', (cols * (rw + pad) + pad, rows * (rh + top) + pad), (16, 13, 24))
    d = ImageDraw.Draw(lab)
    for ti, th in enumerate(themes):
        sheet = build_sheet(th)
        gx, gy = ti % cols, ti // cols
        ox, oy = pad + gx * (rw + pad), top + gy * (rh + top) - top + 20
        d.text((ox, oy - 16), th.upper(), fill=(212, 195, 154))
        def blit(f, x, y):
            lab.paste(_cell(sheet, f, Z), (ox + x * T * Z, oy + y * T * Z))
        for x in range(14):
            for y in range(12):
                if x == 0 or y == 0 or x == 13 or y == 11:
                    blit(9 if y != 0 else 8, x, y)  # face where floor below, else top
                else:
                    f = (0 if (x + y) % 2 else 1)
                    if (x, y) == (4, 4): f = 2
                    if (x, y) == (9, 7): f = 3
                    blit(f, x, y)
        blit(16, 6, 0)    # door in top wall
        blit(24, 4, 8); blit(25, 5, 8)   # lava
        blit(29, 8, 4)    # hole
        blit(32, 3, 1)    # torch on wall
        blit(34, 10, 9)   # bones
        blit(36, 2, 9)    # urn
        blit(38, 11, 3)   # crystal
    lab.save(out)
    print('scene ->', out)

if __name__ == '__main__':
    outdir = sys.argv[1] if len(sys.argv) > 1 else 'assets/env'
    os.makedirs(outdir, exist_ok=True)
    names = {'crypt': 'crypt.png', 'catacombs': 'catacombs.png', 'lair': "dragons-lair.png",
             'ice': 'ice-crypt.png', 'fen': 'toxic-fen.png'}
    for th, fn in names.items():
        build_sheet(th).save(os.path.join(outdir, fn))
        print('sheet', th, '->', os.path.join(outdir, fn))
    build_montage(['crypt', 'catacombs'], '/tmp/env_montage_1.png')
    build_montage(['lair', 'ice', 'fen'], '/tmp/env_montage_2.png')
    build_scene(list(names), '/tmp/env_scene.png')