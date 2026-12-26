#!/usr/bin/env python3
"""
V5.6 brand asset pipeline. Derives every logo variant from the approved artwork
(assets-source/brand/tap-for-surprise-original.png) WITHOUT redrawing it.

The ivory background is removed by un-mixing each pixel against the measured background colour and the nearest
logo colour (alpha = how much of the logo colour is present). Interior pixels keep their exact original colour;
only anti-aliased edge pixels get partial alpha. The negative-space heart is background-coloured, so it becomes
a true transparent hole.

Run:  python3 scripts/build-v56-brand.py
Needs: pillow, numpy
"""
import numpy as np
from PIL import Image
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-source/brand/tap-for-surprise-original.png"
OUT = ROOT / "public/brand"
OUT.mkdir(parents=True, exist_ok=True)

im = np.array(Image.open(SRC).convert("RGB")).astype(np.float64)
H, W, _ = im.shape
bg = np.median(np.concatenate([im[:40].reshape(-1, 3), im[-40:].reshape(-1, 3)]), axis=0)
dist = np.abs(im - bg).sum(2)

# measured logo colours: the most common solid colours inside the artwork
def med(mask):
    return np.median(im[mask], axis=0)
solid = dist > 120
def near(c, tol=14):
    return solid & (np.abs(im - np.array(c)).sum(2) < tol * 3)
# seed with the dominant clusters seen in the artwork, then take their medians
seeds = {"body": (120, 54, 92), "fold": (97, 40, 72), "peach": (250, 184, 155), "gold": (200, 164, 108)}
pal = []
for k, s in seeds.items():
    m = near(s, 20)
    pal.append(med(m) if m.sum() > 50 else np.array(s, float))
pal = np.array(pal)

# per-pixel un-mix against bg and every palette colour; keep the best fit
alphas = []; resid = []
d = im - bg
for f in pal:
    v = f - bg
    a = np.clip((d @ v) / (v @ v), 0, 1)
    r = np.linalg.norm(d - a[..., None] * v, axis=2)
    alphas.append(a); resid.append(r)
alphas = np.stack(alphas); resid = np.stack(resid)
best = resid.argmin(0)
alpha = np.take_along_axis(alphas, best[None], 0)[0]
res = resid.min(0)
# pixels that sit between two logo colours (not on a bg->colour line) are opaque and keep their own colour
opaque_mix = (res > 10) & (dist > 60)
alpha = np.where(opaque_mix, 1.0, alpha)
alpha[dist < 6] = 0.0                      # background noise / jpeg dust
alpha[alpha < 0.02] = 0.0
alpha[:4] = 0; alpha[-4:] = 0; alpha[:, :4] = 0; alpha[:, -4:] = 0   # the source has a 1px edge artefact
rgb = np.where(alpha[..., None] > 0, (im - (1 - alpha[..., None]) * bg) / np.maximum(alpha[..., None], 1e-6), 0)
rgb = np.clip(rgb, 0, 255)
rgb[opaque_mix] = im[opaque_mix]
rgba = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
full = Image.fromarray(rgba, "RGBA")

def crop_to(img, box, pad):
    x0, y0, x1, y1 = box
    return img.crop((max(0, x0 - pad), max(0, y0 - pad), min(img.width, x1 + pad), min(img.height, y1 + pad)))

mask = alpha > 0.04
def bbox(m):
    ys, xs = np.where(m); return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
SYM_ROWS = 800
sym_box = bbox(mask[:SYM_ROWS])
word_box = bbox(np.vstack([np.zeros((SYM_ROWS, W), bool), mask[SYM_ROWS:]]))
all_box = bbox(mask)
print("symbol box", sym_box, "wordmark box", word_box, "all", all_box)

def save(img, name, webp=True):
    img.save(OUT / f"{name}.png", optimize=True)
    if webp:
        img.save(OUT / f"{name}.webp", lossless=True, quality=100, method=6)

# A. original stacked logo (ivory kept), external whitespace trimmed with an even margin
pad = 60
orig = Image.open(SRC).convert("RGB")
save(crop_to(orig, all_box, pad), "logo-stacked-original", webp=False)
# B. transparent full logo
save(crop_to(full, all_box, 12), "logo-stacked")
# C. symbol only
symbol = crop_to(full, sym_box, 8)
save(symbol, "symbol")
wordmark = crop_to(full, word_box, 6)
save(wordmark, "wordmark")

# D. horizontal lockup: original symbol + original wordmark, uniform scaling only (no stretching)
sh = 360                                    # symbol height in the lockup (px)
s_scale = sh / symbol.height
sym_r = symbol.resize((round(symbol.width * s_scale), sh), Image.LANCZOS)
# wordmark scaled so its overall height is ~38% of the symbol height (original proportions kept)
wh = round(sh * 0.46); w_scale = wh / wordmark.height
word_r = wordmark.resize((round(wordmark.width * w_scale), wh), Image.LANCZOS)
gap = round(sh * 0.05)
lock = Image.new("RGBA", (sym_r.width + gap + word_r.width, sh), (0, 0, 0, 0))
lock.alpha_composite(sym_r, (0, 0))
# optical alignment: wordmark baseline sits on the T's vertical centre line
lock.alpha_composite(word_r, (sym_r.width + gap, round((sh - wh) * 0.58)))
save(lock, "logo-horizontal")

# F. light versions for dark backgrounds, derived from the same alpha
def mono(img, fold_strength=0.18):
    a = np.array(img).astype(np.float64)
    L = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    lo, hi = L[a[..., 3] > 250].min(), L[a[..., 3] > 250].max()
    t = np.clip((L - lo) / max(hi - lo, 1), 0, 1)       # 0 = darkest fold, 1 = lightest (peach)
    k = (1 - fold_strength) + fold_strength * t          # keeps the ribbon folds readable
    out = np.zeros_like(a); out[..., :3] = [255, 248, 240]
    out[..., 3] = a[..., 3] * k
    return Image.fromarray(out.round().astype(np.uint8), "RGBA")
save(mono(symbol), "symbol-light")
save(mono(wordmark, 0.0), "wordmark-light")
save(mono(lock), "logo-horizontal-light")
# compact 2x web renditions (header/footer display at 40-48px high)
for nm, im_ in (("logo-horizontal", lock), ("logo-horizontal-light", mono(lock)), ("symbol", symbol), ("symbol-light", mono(symbol))):
    h_ = 140 if "horizontal" in nm else 160
    r_ = im_.resize((round(im_.width * h_ / im_.height), h_), Image.LANCZOS)
    r_.save(OUT / f"{nm}-sm.webp", lossless=True, quality=100, method=6)
save(mono(crop_to(full, all_box, 12)), "logo-stacked-light")

# E. icons: symbol on a square canvas. Favicons use the T and heart; the sparkle is kept (it is part of the symbol).
def square(img, size, pad_frac=0.06, bg_rgb=None):
    inner = round(size * (1 - 2 * pad_frac))
    s = min(inner / img.width, inner / img.height)
    r = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0) if bg_rgb is None else bg_rgb + (255,))
    canvas.alpha_composite(r, ((size - r.width) // 2, (size - r.height) // 2))
    return canvas
# Tiny sizes: the same artwork without the sparkle (it is under one pixel at 16-32px and only adds noise); it gets the room instead.
gold = (best == 3) & (alpha > 0)
from scipy.ndimage import binary_dilation
gold = binary_dilation(gold, iterations=2); gold[400:] = False
a2 = rgba.copy(); a2[gold, 3] = 0
t_only = crop_to(Image.fromarray(a2, "RGBA"), bbox((a2[..., 3] > 10)[:SYM_ROWS]), 8)
t_only.save(OUT / "symbol-t-only.png", optimize=True)
big = symbol
for sz in (16, 24, 32, 48):
    # render from a large master to avoid thin-edge loss
    master = square(t_only if sz <= 32 else big, 512, 0.04)
    master.resize((sz, sz), Image.LANCZOS).save(OUT / f"icon-{sz}.png", optimize=True)
square(big, 192, 0.10).save(OUT / "icon-192.png", optimize=True)
square(big, 512, 0.10).save(OUT / "icon-512.png", optimize=True)
square(big, 512, 0.10, (255, 248, 240)).save(OUT / "icon-maskable-512.png", optimize=True)
square(big, 180, 0.14, (255, 248, 240)).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
ico = [Image.open(OUT / f"icon-{s}.png") for s in (16, 24, 32, 48)]
ico[3].save(OUT / "favicon.ico", sizes=[(16, 16), (24, 24), (32, 32), (48, 48)], append_images=ico[:3])
print("done")
