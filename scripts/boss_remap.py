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
Each palette picks its ramp driver: 'lum' (Rec.709 luminance — neutral/grey
renders, e.g. bone) or 'val' (max channel — saturated chromatic renders, where
Rec.709 luminance badly underestimates bright orange/violet bodies and crushes
them into the dark stops; validated on the cinder wyrm).

Usage: boss_remap.py SRC.png OUT.png PALETTE [ACC_PCT] [S_THRESH=0.50]
                            [V_FLOOR] [GAMMA=0.85]
Omitted ACC_PCT/V_FLOOR fall back to the palette's validated defaults
(bone: 3.0/0.55; cinder: 15.0/0.45 with a hotter ramp).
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
    # Bone Colossus: pale bone body, ember glow deep in the cracks (validated)
    'bone':   dict(driver='lum', acc_pct=3.0, v_floor=0.55,
                   ramp=[(26, 21, 34), (111, 98, 77), (183, 167, 127), (234, 217, 166)],
                   accent=[(227, 91, 54), (255, 179, 71), (255, 215, 106)]),
    # Cinder Wyrm: charcoal basalt, hot ember-core glow. Validated 8/10 on the
    # dark-floor composite: hotter upper stops kill the rust/brown read; the
    # low floor + high accent% integrate as glowing cores, not speckle.
    'cinder': dict(driver='val', acc_pct=15.0, v_floor=0.45,
                   ramp=[(24, 17, 22), (84, 48, 36), (176, 92, 48), (240, 142, 66)],
                   accent=[(227, 91, 54), (255, 179, 71), (255, 224, 150)]),
    # Mirror Witch: violet robes, arcane glow, pale spectral highlights.
    # smooth=1: the raw renders are muddy/dithered; a 3x3 fg-only median
    # pre-pass collapses checkerboard noise into coherent regions before the
    # ramp (fixes speckle bodies and single-pixel accent scatter).
    # flat=1: nearest-stop assignment (no interpolation). The source mottling
    # made every interpolation mode noisy — linear 292 colors read as static
    # (3-4/10) and 8-level quantization raised edge density above linear
    # (70.5% vs 64.1%); 4 flat stops measure 48.8% edge density, cleaner than
    # shipped bone (75.1%) / cinder (58.4%), and won the half-scale read test.
    'mirror': dict(driver='val', smooth=1, flat=1,
                   ramp=[(20, 15, 32), (58, 42, 88), (141, 98, 199), (214, 186, 246)],
                   accent=[(141, 98, 199), (192, 128, 255), (240, 214, 255)]),
    # Storm Titan: dungeon stone and iron, electric storm-blue accents.
    # smooth=1 (linear ramp): validated on the painterly 00046 source — the
    # smooth linear sheet scored 8.5/10 at half scale ("most finished 16-bit
    # boss"), edge density 20.6% (cleanest of three; flat bands read muddy on
    # non-dithery sources, unlike mirror). Border-touch padding in remap()
    # keeps the median wrap harmless when the figure fills the frame.
    # acc_pct=10/v_floor=0.45: calibrated A/B vs shipped bone — the default
    # 3.0/0.55 glow read as "token pixels" (0.98% blue); 10/0.45 lands ~5%
    # blue in coherent chest/shoulder/head clusters and scored 7.5/10 SHIP.
    'storm':  dict(driver='val', smooth=1, acc_pct=10.0, v_floor=0.45,
                   ramp=[(16, 13, 24), (48, 43, 61), (86, 82, 105), (137, 134, 154)],
                   accent=[(79, 134, 217), (120, 200, 255), (225, 242, 255)]),
    # Sabbra Ascendant: void-black violet flesh, abyssal magenta glow.
    # Final boss (level 25). Validated on the 00070 source — a high-contrast
    # inked render (fg V p5=0.00 med=0.40 p95=0.83) whose white linework maps
    # onto the violet ramp as bright-violet highlights over a void-dark body;
    # no smooth pre-pass — the 3x3 median would soften the inked linework.
    # acc_pct=10/v_floor=0.45 (storm's calibration, re-validated here): the
    # defaults (3.0/0.55) landed 1.22% accent = token pixels; 10/0.45 lands
    # 4.72% in coherent magenta wedges across chest/shoulders and scored
    # 9/10 SHIP vs shipped bone in the half-scale A/B montage.
    'sabbra': dict(driver='val', acc_pct=10.0, v_floor=0.45,
                   ramp=[(14, 9, 22), (52, 28, 74), (110, 55, 146), (176, 106, 212)],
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


def median3x3_fg(rgb, alpha):
    """3x3 median of foreground pixels only (dither-collapse pre-pass).

    Non-fg neighbours are replaced by the centre pixel's own value so keyed
    backdrop can never bleed into the silhouette. np.roll wrap is harmless:
    boss figures never touch the image border.
    """
    stack = np.empty((9,) + rgb.shape)
    i = 0
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            shifted = np.roll(rgb, (dy, dx), axis=(0, 1))
            m = np.roll(alpha, (dy, dx), axis=(0, 1))
            stack[i] = np.where(m[..., None], shifted, rgb)
            i += 1
    return np.median(stack, axis=0)


def remap(im, palette, acc_pct=3.0, s_thresh=0.50, v_floor=0.55, gamma=0.85):
    pal = PALETTES[palette]
    if im.mode != 'RGBA' or im.getchannel('A').getextrema()[0] > 0:
        im = flood_key(im)  # opaque chroma/flat backdrop -> key it
    arr = np.asarray(im).astype(float)
    alpha = arr[:, :, 3] > 127
    rgb = arr[:, :, :3]
    if pal.get('smooth'):
        touch = bool(alpha[0].any() or alpha[-1].any()
                     or alpha[:, 0].any() or alpha[:, -1].any())
        if touch:
            # np.roll wrap would pull opposite-border pixels into the median
            # for figures that touch the frame; pad a transparent margin so
            # wrapped neighbours are non-fg (replaced by the centre value)
            rgb = median3x3_fg(np.pad(rgb, ((1, 1), (1, 1), (0, 0))),
                               np.pad(alpha, 1))[1:-1, 1:-1]
        else:
            rgb = median3x3_fg(rgb, alpha)
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    V = mx / 255.0
    S = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0.0)
    lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]) / 255.0
    bright = V if pal.get('driver') == 'val' else lum
    if gamma != 1.0:
        bright = np.power(np.clip(bright, 0.0, 1.0), gamma)
    out = np.zeros_like(rgb)
    if pal.get('flat'):
        # nearest-stop assignment: exactly len(ramp) flat tone bands, no
        # interpolation — the only mode that reads clean on muddy sources
        pos = np.linspace(0.0, 1.0, len(pal['ramp']))
        idx = np.argmin(np.abs(bright[..., None] - pos), axis=-1)
        out[alpha] = np.asarray(pal['ramp'])[idx[alpha]]
    else:
        out[alpha] = ramp_color(bright[alpha], pal['ramp'])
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
    if palette not in PALETTES:
        sys.exit('unknown palette %r (have: %s)' % (palette, ', '.join(sorted(PALETTES))))
    pal = PALETTES[palette]
    # omitted tuning params fall back to the palette's validated defaults
    acc_pct = float(sys.argv[4]) if len(sys.argv) > 4 else pal.get('acc_pct', 3.0)
    s_t = float(sys.argv[5]) if len(sys.argv) > 5 else 0.50
    v_floor = float(sys.argv[6]) if len(sys.argv) > 6 else pal.get('v_floor', 0.55)
    gamma = float(sys.argv[7]) if len(sys.argv) > 7 else pal.get('gamma', 0.85)
    im, fg, acc = remap(Image.open(src), palette, acc_pct, s_t, v_floor, gamma)
    im.save(out_path)
    print('%s %s palette=%s fg=%d accent=%d (%.2f%%)' %
          (out_path, im.size, palette, fg, acc, 100.0 * acc / max(1, fg)))


main()