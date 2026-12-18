"""PNG screenshots -> 560px-wide WebP (q82), removes the PNGs."""
import glob, os
from PIL import Image
for f in sorted(glob.glob("public/previews/*.png")):
    im = Image.open(f).convert("RGB")
    im = im.resize((560, round(im.height * 560 / im.width)), Image.LANCZOS)
    im.save(f[:-4] + ".webp", "WEBP", quality=82, method=6)
    os.remove(f)
print("ok", len(glob.glob("public/previews/*.webp")))
