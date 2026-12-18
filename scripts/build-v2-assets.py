"""Builds web-optimised, alpha-preserving WebP variants for the V2 assets.
Source PNGs stay untouched in assets-source/v2. Run: python3 scripts/build-v2-assets.py
Crops every sprite to its real visible (alpha) bounds so layout code can rely on tight boxes."""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC = "assets-source/v2"
OUT = "public/assets/v2"
os.makedirs(OUT, exist_ok=True)
MANIFEST = {}

def tight(im, thr=24):
    a = np.array(im.getchannel("A"))
    ys, xs = np.where(a > thr)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))

def save(name, im, widths=(320, 640, 960)):
    """Save full-size + responsive WebP variants. Returns metadata."""
    w, h = im.size
    im.save(f"{OUT}/{name}.webp", "WEBP", quality=88, method=6)
    for tw in widths:
        if tw < w:
            im.resize((tw, round(h * tw / w)), Image.LANCZOS).save(
                f"{OUT}/{name}-{tw}.webp", "WEBP", quality=86, method=6)
    MANIFEST[name] = {"width": w, "height": h, "variants": [t for t in widths if t < w]}
    print(name, w, h)

def load(prefix):
    for f in os.listdir(SRC):
        if f.startswith(prefix + " "):
            return Image.open(f"{SRC}/{f}").convert("RGBA")
    raise SystemExit("missing " + prefix)

save("cake", tight(load("Asset 23")))
save("candle", tight(load("Asset 24")), widths=(160,))
save("scrapbook", tight(load("Asset 27")))
save("envelope-pocket", tight(load("Asset 28")))
save("diya", tight(load("Asset 30")))
save("polaroid", tight(load("Asset 31")))
save("curtain", tight(load("Asset 26")), widths=(320, 640))

# Doors: left leaf (Asset 25) and right leaf (25B) have different native sizes.
# Crop both to visible bounds, then scale the right to match the left's height.
L = tight(load("Asset 25")); R = tight(load("Asset 25B"))
R = R.resize((round(R.width * L.height / R.height), L.height), Image.LANCZOS)
# Match widths too (visible leaf widths must meet symmetrically)
if abs(R.width - L.width) > 1:
    R = R.resize((L.width, L.height), Image.LANCZOS)
save("door-left", L, widths=(320, 640))
save("door-right", R, widths=(320, 640))

# Petals: label connected alpha blobs -> 9 individual petals.
P = load("Asset 29")
a = np.array(P.getchannel("A")) > 24
a = ndimage.binary_dilation(a, iterations=6)  # merge soft halos
lab, n = ndimage.label(a)
objs = ndimage.find_objects(lab)
boxes = sorted([(s[0].start, s[1].start, s) for s in objs if (s[0].stop - s[0].start) > 80])
# order top-to-bottom, left-to-right in 3 rows
rows = [sorted(boxes[i * 3:(i + 1) * 3], key=lambda b: b[1]) for i in range(3)] if len(boxes) == 9 else None
assert rows, f"expected 9 petals, got {len(boxes)}"
k = 0
for row in rows:
    for _, _, s in row:
        k += 1
        c = P.crop((s[1].start, s[0].start, s[1].stop, s[0].stop))
        c = tight(c)
        save(f"petal-{k}", c, widths=(160,))
json.dump(MANIFEST, open(f"{OUT}/manifest.json", "w"), indent=1)
