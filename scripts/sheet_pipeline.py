#!/usr/bin/env python3
"""Turn a single generated boss render into a 4x4 animation sprite sheet (128px cells).
Keying: flood-fill background from borders (tolerant), so interior colors survive.
Frames are derived procedurally around the foot pivot: idle bob, walk, windup lean-back,
attack lunge, charge, hurt recoil, cast lift. Hard pixel edges via NEAREST + alpha threshold.

Usage: sheet_pipeline.py SRC.png OUT_SHEET.png [SUBJECT_HEIGHT_PX=112 [CELL=128 [GUTTER=8]]]
"""
import sys
from PIL import Image, ImageDraw, ImageFilter

CELL = 128
GUTTER = 8
COLS = ROWS = 4

def flood_key(im, tol=45):
    """Return RGBA with background (connected to border, near border color) made transparent."""
    W, H = im.size
    rgb = im.convert('RGB')
    px = rgb.load()
    corners = [px[1, 1], px[W - 2, 1], px[1, H - 2], px[W - 2, H - 2]]
    # seed from all four corners; a pixel is background if close to ANY corner color
    def is_bg(p):
        return all(min(abs(p[i] - c[i]) for c in corners) <= tol for i in range(3))
    visited = bytearray(W * H)
    stack = []
    for x in range(W):
        for y in (0, H - 1):
            if not visited[y * W + x] and is_bg(px[x, y]):
                stack.append((x, y)); visited[y * W + x] = 1
    for y in range(H):
        for x in (0, W - 1):
            if not visited[y * W + x] and is_bg(px[x, y]):
                stack.append((x, y)); visited[y * W + x] = 1
    while stack:
        x, y = stack.pop()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < W and 0 <= ny < H and not visited[ny * W + nx] and is_bg(px[nx, ny]):
                visited[ny * W + nx] = 1
                stack.append((nx, ny))
    out = im.convert('RGBA')
    op = out.load()
    for y in range(H):
        for x in range(W):
            if visited[y * W + x]:
                op[x, y] = (0, 0, 0, 0)
    return out

def tight_crop(im, pad=2):
    bbox = im.getbbox()
    if not bbox:
        return im
    W, H = im.size
    l, t, r, b = max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(W, bbox[2] + pad), min(H, bbox[3] + pad)
    return im.crop((l, t, r, b))

def pixelate(im, subject_h):
    """Downscale to subject_h tall with NEAREST, quantize to a tight palette, keep alpha crisp."""
    w, h = im.size
    scale = subject_h / h
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    small = im.resize((nw, nh), Image.NEAREST)
    # quantize RGB (keep alpha via mask)
    alpha = small.getchannel('A')
    opaque = Image.new('RGB', small.size, (0, 0, 0))
    opaque.paste(small, (0, 0), alpha)
    pal = opaque.quantize(colors=24, method=Image.MEDIANCUT)
    rgb = pal.convert('RGB')
    out = Image.new('RGBA', small.size)
    out.paste(rgb, (0, 0), alpha.point(lambda v: 255 if v > 110 else 0))
    return out

def paste_on_cell(frame_img, ox, oy):
    cell = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
    cell.paste(frame_img, (ox, oy), frame_img)
    return cell

def transform(subject, tilt=0, bob=0, squash=1.0, stretch=1.0, gutter=8):
    """Deform around foot pivot. Returns RGBA CELL image."""
    img = subject
    if squash != 1.0 or stretch != 1.0:
        w, h = img.size
        img = img.resize((max(1, round(w * squash)), max(1, round(h * stretch))), Image.NEAREST)
    if tilt:
        # rotate about foot pivot. PIL positive angle = CCW (visual). Image coords are y-down:
        # point p relative to center maps to (x*cos + y*sin, -x*sin + y*cos).
        import math
        w, h = img.size
        rot = img.rotate(tilt, resample=Image.NEAREST, expand=True)
        a = math.radians(tilt)
        fpx, fpy = w / 2 - w / 2, h - h / 2  # foot pivot rel. to original center = (0, h/2)
        rx = fpx * math.cos(a) + fpy * math.sin(a)
        ry = -fpx * math.sin(a) + fpy * math.cos(a)
        fx, fy = rot.size[0] / 2 + rx, rot.size[1] / 2 + ry  # foot in rotated image
        img = rot
        foot = (fx, fy)
    else:
        foot = (img.size[0] / 2, img.size[1])
    ox = round(CELL / 2 - foot[0])
    oy = round(CELL - gutter - foot[1] + bob)  # transparent gutter under feet
    return paste_on_cell(img, ox, oy)

def key_source(src):
    """Flood-key an opaque chroma background, OR pass through an already-keyed RGBA source.

    The boss-refine template pre-keys and palette-snaps the render upstream (see the
    bone-dominant remap), so re-keying by corner colour would be wrong. Detect existing
    transparency and skip the flood fill in that case.
    """
    im = Image.open(src)
    if im.mode == 'RGBA':
        amin, _amax = im.getchannel('A').getextrema()
        if amin == 0:  # already transparent -> keyed upstream
            return im
    return flood_key(im)

def main():
    global CELL, GUTTER
    src, out = sys.argv[1], sys.argv[2]
    subject_h = int(sys.argv[3]) if len(sys.argv) > 3 else 112
    # Bulky milestone bosses overflow a 128px cell once the lunge/tilt frames swing their
    # shoulders; the art bible allows boss frames at any integer multiple of 32, so allow a
    # larger cell (e.g. 192) via argv[4]. Default stays 128 for backward compatibility.
    if len(sys.argv) > 4:
        CELL = int(sys.argv[4])
    # Gutter under the feet (argv[5], default 8). Wide-stance sources clip on the
    # deep lunge frames otherwise: the tilt swings the outer foot corners below the
    # pivot line by ~(foot half-width)*sin(tilt), and the paste clips at the cell
    # edge. Sabbra (four-claw crouch, tilt -10..-16) needed 16; the default keeps
    # bone/cinder/mirror/storm byte-identical.
    if len(sys.argv) > 5:
        GUTTER = int(sys.argv[5])
    base = pixelate(tight_crop(key_source(src)), subject_h)
    frames = []
    def add(**kw): frames.append(transform(base, gutter=GUTTER, **kw))
    # row 0: idle (breathe), idle2, spare, spare
    add(); add(bob=-2, squash=1.02, stretch=0.98); add(bob=-1); add(bob=-1)
    # row 1: walk x4 (bob + slight lean)
    add(bob=-1, tilt=-2); add(bob=-3); add(bob=-1, tilt=2); add(bob=0)
    # row 2: windup x2 (lean back, rise), attack x2 (lunge forward, stretch)
    add(tilt=9, bob=-4); add(tilt=13, bob=-7, stretch=1.05)
    add(tilt=-10, bob=1, stretch=1.06, squash=0.97); add(tilt=-14, bob=2, stretch=1.08, squash=0.95)
    # row 3: charge x2 (forward lean, stretch), hurt (back, squash), cast (tall lift)
    add(tilt=-16, bob=0, stretch=1.1, squash=0.93); add(tilt=-12, bob=-2, stretch=1.07, squash=0.95)
    add(tilt=12, bob=-1, squash=1.06, stretch=0.92); add(bob=-4, stretch=1.05, squash=0.98)
    sheet = Image.new('RGBA', (CELL * COLS, CELL * ROWS), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, ((i % COLS) * CELL, (i // COLS) * CELL), f)
    sheet.save(out)
    print(out, sheet.size)

main()
