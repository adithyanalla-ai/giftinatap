"""Stitch .taps/<slug>-<n>.png into public/previews/<slug>-tap.webp (vertical flip-book) and write public/previews/taps.json.
Usage: python3 scripts/convert-taps.py"""
import glob, json, os, re
from PIL import Image
out = {}
for slug in sorted({re.sub(r"-\d+\.png$", "", os.path.basename(f)) for f in glob.glob(".taps/*.png")}):
    files = sorted(glob.glob(f".taps/{slug}-*.png"), key=lambda f: int(re.search(r"-(\d+)\.png$", f).group(1)))
    ims = [Image.open(f).convert("RGB") for f in files]
    w, h = ims[0].size
    s = 0.8  # reduced scale; they play inside a small phone frame
    w2, h2 = int(w * s), int(h * s)
    strip = Image.new("RGB", (w2, h2 * len(ims)))
    for i, im in enumerate(ims):
        strip.paste(im.resize((w2, h2), Image.LANCZOS), (0, i * h2))
    path = f"public/previews/{slug}-tap.webp"
    strip.save(path, "WEBP", quality=70, method=6)
    out[slug] = {"frames": len(ims), "w": w2, "h": h2}
    print(slug, len(ims), os.path.getsize(path) // 1024, "KB")
json.dump(out, open("public/previews/taps.json", "w"), indent=1)
