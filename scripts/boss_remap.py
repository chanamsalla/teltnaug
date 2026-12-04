#!/usr/bin/env python3
"""Palette-snap remap for raw milestone boss renders (visual-overhaul template).

Turns a raw SD1.5 render into the keyed, palette-snapped source that
scripts/sheet_pipeline.py consumes:

  1. Flood-keys the flat backdrop from all four corners (opaque sources only;
     already-keyed RGBA sources pass through untouched).
  2. Maps foreground luminance (gamma-shaped) onto the boss's material ramp
     (dark -> light), so the generated shading survives as token-true values
     instead of the model's muddy original palette.
  3. Re-colors the hottest ACC_PCT% of foreground pixels (ranked by brightness,
     saturation as tie-break, with an absolute floor) onto the boss's emissive
     ramp by heat. Rank-based on purpose: SD1.5 renders blow out large bright
     regions, so fixed V/S thresholds flood the body with accents; ranking keeps
     emissive sparse the way the art bible requires (fire/magic/boss cues only).

Ramps follow the Semantic Palette tokens in docs/art/art-bible.md.

Usage: boss_remap.py SRC.png OUT.png PALETTE [ACC_PCT=3.0] [S_THRESH=0.50]
                            [V_FLOOR=0.55] [GAMMA=0.85]
Palettes: bone | cinder | mirror | storm | sabbra

The output feeds sheet_pipeline.py directly (it detects the transparent
gutters and skips re-keying):
    boss_remap.py raw.png src.png cinder
    sheet_pipeline.py src.png sheet.png 120 192
"""
import sys
import numpy as np
from PIL import Image

# Semantic Palette tokens (docs/art/art-bible.md).
#   ramp:   material, dark -> light (luminance-mapped; preserves shading)
#   accent: emissive, cool -> hot  (applied to the hottest ranked pixels)
PALETTES = {
    # Bone Colossus: pale bone body, ember glow deep in the cracks
    'bone':   dict(ramp=[(26, 21, 34), (111, 98, 77), (183, 167, 127), (234, 217, 166)],
                   accent=[(227, 91, 54), (255, 179, 71), (255, 215, 106)]),
    # Cinder Wyrm: charcoal basalt scales, ember seams, fiery chest glow
    'cinder': dict(ramp=[(24, 17, 22), (74, 42, 34), (154, 74, 44), (224, 122, 60)],
                   accent=[(227, 91, 54), (255, 179, 71), (255, 224, 150)]),
    # Mirror Witch: violet robes, arcane glow, pale spectral highlights
    'mirror': dict(ramp=[(20, 15, 32), (58, 42, 88), (141, 98, 199), (214, 186, 246)],
                   accent=[(141, 98, 199), (192, 128, 255), (240, 214, 255)]),
    # Storm Titan: dungeon stone and iron, electric storm-blue accents
    'storm':  dict(ramp=[(16, 13, 24), (48, 43, 61), (86, 82, 105), (137, 134, 154)],
                   accent=[(79, 134, 217), (120, 200, 255), (225, 242, 255)]),
    # Sabbra Ascendant: void-black violet flesh, abyssal magenta glow
    'sabbra': dict(ramp=[(14, 9, 22), (52, 28, 74), (110, 55, 146), (176, 106, 212)],
                   accent=[(141, 98, 199), (208, 92, 255), (245, 190, 255)]),
}


def flood_key(im, tol=45):
    """RGBA with border-connected background made transparent.

    Same rule as sheet_pipeline.flood_key: seed from all four corners; a pixel
    is background when within tol of ANY corner colour and 4-connected to the
    border. Interior colours survive.
    """
    W, H = im.size
    px = im.convert('RGB').load()
    corners = [px[1, 1], px[W - 2, 1], px[1, H - 2], px[W - 2, H - 2]]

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
    a = np.asarray(im.convert('RGBA')).copy()
    a[np.asarray(visited, dtype=bool).reshape(H, W)] = (0, 0, 0, 0)
    return Image.fromarray(a, 'RGBA')


def ramp_color(t, stops):
    """Linearly interpolate t in [0,1] across the stop list -> (N,3) float."""
    n = len(stops)
    tt = np.clip(t, 0.0, 1.0) * (n - 1)
    idx = np.clip(np.floor(tt).astype(int), 0, n - 2)
    frac = (tt - idx)[..., None]
    s = np.asarray(stops, dtype=float)
    return s[idx] * (1.0 - frac) + s[idx + 1] * frac


def remap(im, palette, acc_pct=3.0, s_thresh=0.50, v_floor=0.55, gamma=0.85):
    pal = PALETTES[palette]
    if im.mode != 'RGBA' or im.getchannel('A').getextrema()[0] > 0:
        im = flood_key(im)  # opaque chroma/flat backdrop -> key it
    arr = np.asarray(im).astype(float)
    alpha = arr[:, :, 3] > 127
    rgb = arr[:, :, :3]
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    V = mx / 255.0
    S = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
    lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]) / 255.0
    if gamma != 1.0:
        lum = np.power(np.clip(lum, 0.0, 1.0), gamma)
    out = np.zeros_like(rgb)
    out[alpha] = ramp_color(lum[alpha], pal['ramp'])
    # emissive accents: rank-based top acc_pct% of fg by brightness (S tie-break),
    # absolute floor keeps dark renders from accented noise
    ys, xs = np.nonzero(alpha & (V >= v_floor))
    acc = np.zeros_like(alpha)
    if len(ys) and acc_pct > 0:
        k = max(1, int(round(len(ys) * acc_pct / 100.0)))
        score = V[ys, xs] * 2.0 + S[ys, xs]  # brightness-dominant rank
        top = np.argpartition(-score, k - 1)[:k]
        ay, ax = ys[top], xs[top]
        acc[ay, ax] = True
        vcut = max(v_floor, float(V[ay, ax].min()))
        heat = np.clip((V[ay, ax] - vcut) / max(1e-6, 1.0 - vcut), 0.0, 1.0)
        out[ay, ax] = ramp_color(heat, pal['accent'])
    res = np.dstack([out, np.where(alpha, 255.0, 0.0)])
    return Image.fromarray(res.astype(np.uint8), 'RGBA'), int(alpha.sum()), int(acc.sum())


def main():
    src, out_path, palette = sys.argv[1], sys.argv[2], sys.argv[3]
    acc_pct = float(sys.argv[4]) if len(sys.argv) > 4 else 3.0
    s_t = float(sys.argv[5]) if len(sys.argv) > 5 else 0.50
    v_floor = float(sys.argv[6]) if len(sys.argv) > 6 else 0.55
    gamma = float(sys.argv[7]) if len(sys.argv) > 7 else 0.85
    if palette not in PALETTES:
        sys.exit('unknown palette %r (have: %s)' % (palette, ', '.join(sorted(PALETTES))))
    im, fg, acc = remap(Image.open(src), palette, acc_pct, s_t, v_floor, gamma)
    im.save(out_path)
    print('%s %s palette=%s fg=%d accent=%d (%.2f%%)' %
          (out_path, im.size, palette, fg, acc, 100.0 * acc / max(1, fg)))


main()