"""Stitch the captured tiles (.films/<slug>-<n>.png) into one tall WebP per template: public/previews/<slug>-film.webp
and write public/previews/films.json with each film's tile count. Usage: python3 scripts/convert-films.py"""
import glob, json, os, re
from PIL import Image
out = json.load(open('public/previews/films.json')) if os.path.exists('public/previews/films.json') else {}
for slug in sorted({re.sub(r"-\d+\.png$", "", os.path.basename(f)) for f in glob.glob(".films/*.png")}):
    files = sorted(glob.glob(f".films/{slug}-*.png"), key=lambda f: int(re.search(r"-(\d+)\.png$", f).group(1)))
    ims = [Image.open(f).convert("RGB") for f in files]
    w, h = ims[0].size
    strip = Image.new("RGB", (w, h * len(ims)))
    for i, im in enumerate(ims):
        strip.paste(im, (0, i * h))
    path = f"public/previews/{slug}-film.webp"
    strip.save(path, "WEBP", quality=72, method=6)
    out[slug] = {"tiles": len(ims), "w": w, "h": h}
    print(slug, len(ims), strip.size, os.path.getsize(path) // 1024, "KB")
json.dump(out, open("public/previews/films.json", "w"), indent=1)
