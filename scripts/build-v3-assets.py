"""Slice the Assets GIAT 4 character sheets into individual pose frames and write optimised, transparent WebP files.

Every supplied PNG is a pose sheet (3x3, 3x2 or 2x2 grid) of the caramel bear and little panda, NOT a single picture and NOT
an animation. Each cell is a real, separate pose, so templates can step through genuine poses. Assets 62 and 64 are byte-identical
copies of 61 and 63 and are skipped on purpose.

Run:  python3 -I scripts/build-v3-assets.py     (originals stay untouched in assets-source/v3)
Output: public/assets/v3/<key>-<n>.webp (n = row-major pose index) and public/assets/v3/manifest.json
"""
import glob, json, os
import numpy as np
from PIL import Image

SRC = "assets-source/v3"
OUT = "public/assets/v3"
SHEETS = {  # key: (asset number, cols, rows, max frame height)
    "proposal": (54, 3, 3, 520), "bouquet": (55, 3, 3, 520), "hug": (56, 3, 3, 520), "kiss": (57, 3, 3, 520),
    "wait": (58, 3, 2, 640), "highfive": (59, 3, 3, 520), "snacks": (60, 3, 3, 520), "selfie": (61, 3, 3, 520),
    "gifts": (63, 3, 3, 520), "peek": (65, 2, 2, 640),
}
os.makedirs(OUT, exist_ok=True)
manifest = {}

def find(n):
    return glob.glob(f"{SRC}/Asset {n} *.png")[0]

for key, (n, cols, rows, maxh) in SHEETS.items():
    im = Image.open(find(n)).convert("RGBA")
    W, H = im.size
    cw, ch = W / cols, H / rows
    cells, boxes = [], []
    for r in range(rows):
        for c in range(cols):
            cell = im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
            cells.append(cell)
            a = np.array(cell.getchannel("A")) > 24
            ys, xs = np.where(a)
            boxes.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    # one shared crop box so poses stay aligned when cross-faded
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    pad = 6
    box = (max(0, x0 - pad), max(0, y0 - pad), min(cells[0].width, x1 + pad), min(cells[0].height, y1 + pad))
    scale = min(1.0, maxh / (box[3] - box[1]))
    frames = []
    for i, cell in enumerate(cells):
        f = cell.crop(box)
        if scale < 1:
            f = f.resize((round(f.width * scale), round(f.height * scale)), Image.LANCZOS)
        p = f"{OUT}/{key}-{i}.webp"
        f.save(p, "WEBP", quality=82, alpha_quality=92, method=6)
        frames.append(os.path.getsize(p))
    manifest[key] = {"asset": n, "cols": cols, "rows": rows, "frames": len(cells), "w": f.width, "h": f.height}
    print(key, len(cells), f.size, sum(frames) // 1024, "KB")

# Asset 53: master reference sheet -> the two characters as separate portraits
ref = Image.open(find(53)).convert("RGBA")
a = np.array(ref.getchannel("A")) > 24
cols_on = np.where(a.sum(0) > 0)[0]
mid = (cols_on.min() + cols_on.max()) // 2
for name, (lo, hi) in {"bear": (0, mid), "panda": (mid, ref.width)}.items():
    part = ref.crop((lo, 0, hi, ref.height))
    pa = np.array(part.getchannel("A")) > 24
    ys, xs = np.where(pa)
    part = part.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    part.thumbnail((640, 640), Image.LANCZOS)
    p = f"{OUT}/duo-{name}.webp"
    part.save(p, "WEBP", quality=84, alpha_quality=92, method=6)
    manifest[f"duo-{name}"] = {"asset": 53, "frames": 1, "w": part.width, "h": part.height}
    print(name, part.size, os.path.getsize(p) // 1024, "KB")
json.dump(manifest, open(f"{OUT}/manifest.json", "w"), indent=1)
