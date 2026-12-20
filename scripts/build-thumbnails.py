"""Builds public/thumbnails/<slug>-{480,800,1200}.webp from assets-source/thumbnails/asset-<n>-<slug>.png (originals are kept, never upscaled: sources are 1448x1086)."""
from PIL import Image
import glob, os, re
for f in sorted(glob.glob("assets-source/thumbnails/asset-*.png")):
    slug = re.match(r"asset-\d+-(.*)\.png", os.path.basename(f)).group(1)
    im = Image.open(f).convert("RGB")
    for w in (480, 800, 1200):
        out = f"public/thumbnails/{slug}-{w}.webp"
        r = im.resize((w, round(w * 3 / 4)), Image.LANCZOS)
        for q in (82, 76, 70, 64):  # step quality down only when a file would exceed ~250 KB
            r.save(out, "WEBP", quality=q, method=6)
            if os.path.getsize(out) < 250_000: break
