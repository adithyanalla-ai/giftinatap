"""Optimise the 21 V2.5 source PNGs (assets-source/v25) into web WebP files in public/assets/v25.
Run: python3 scripts/build-v25-assets.py
Opaque photos/backgrounds -> lossy WebP; Asset 38 (floral corner) keeps its alpha channel.
Next.js (next/image) then serves responsive sizes, so one optimised master per asset is kept."""
import json, os, re
from PIL import Image

SRC = "assets-source/v25"
OUT = "public/assets/v25"
os.makedirs(OUT, exist_ok=True)
MAP = {
    32: ("ceremony-haldi", 80), 33: ("ceremony-mehendi", 80), 34: ("ceremony-sangeet", 80),
    35: ("ceremony-muhurtham", 80), 36: ("ceremony-feast", 80),
    37: ("bg-maroon", 72), 38: ("floral-corner", 88), 39: ("panorama-romantic", 78), 40: ("bg-ivory", 72),
    41: ("memory-first-date", 80), 42: ("memory-road-trip", 80), 43: ("memory-rain-walk", 80),
    44: ("memory-sunset", 80), 45: ("memory-proposal", 80),
    46: ("couple-engagement", 82), 47: ("couple-prewedding", 82), 48: ("wedding-detail", 82),
    49: ("friends-birthday", 80), 50: ("friends-best", 80), 51: ("friends-group", 80), 52: ("friends-surprise", 80),
}
manifest = {}
for f in sorted(os.listdir(SRC)):
    m = re.match(r"Asset (\d+)", f)
    if not m or int(m.group(1)) not in MAP:
        continue
    n = int(m.group(1)); name, q = MAP[n]
    im = Image.open(os.path.join(SRC, f))
    has_alpha = im.mode == "RGBA"
    im = im.convert("RGBA" if has_alpha else "RGB")
    out = os.path.join(OUT, name + ".webp")
    im.save(out, "WEBP", quality=q, method=6, alpha_quality=92 if has_alpha else 100)
    manifest[name] = {"asset": n, "width": im.width, "height": im.height, "alpha": has_alpha,
                      "sourceKB": round(os.path.getsize(os.path.join(SRC, f)) / 1024), "webpKB": round(os.path.getsize(out) / 1024)}
    print(f"{name:22} {im.width}x{im.height} {manifest[name]['sourceKB']:>5}KB -> {manifest[name]['webpKB']:>4}KB")
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
print("total webp KB:", sum(v["webpKB"] for v in manifest.values()), " source KB:", sum(v["sourceKB"] for v in manifest.values()))
