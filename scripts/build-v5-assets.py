"""Assets GIAT 6 (assets 78-98): trim, correct, register and write optimised WebP layers + manifest.

Originals stay untouched in assets-source/v5. Run: python3 -I scripts/build-v5-assets.py
Corrections applied (all non-destructive, no distortion):
  * 97B right curtain was ~1.9x wider than 97A: scaled uniformly to 97A's height, then cropped from its outer edge to 97A's width.
  * 93B lid is registered to 93A base by hinge-tab spacing (uniform scale 0.8835) and shares one canvas with base and glow.
  * 94C is byte-identical to 94B: not emitted.
  * 95 polaroid had low-alpha haze outside the frame: alpha < 40 cleared; aperture measured from the real alpha.
"""
import glob, hashlib, json, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

SRC, OUT = "assets-source/v5", "public/assets/v5"
os.makedirs(OUT, exist_ok=True)
man = {}

def load(prefix):
    return Image.open(glob.glob(f"{SRC}/{prefix}-*.png")[0]).convert("RGBA")

def bbox(im, thr=8):
    a = np.array(im.getchannel("A")) > thr
    ys, xs = np.where(a)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1

def save(im, name, maxw, q=84, aq=92):
    if im.width > maxw:
        im = im.resize((maxw, round(im.height * maxw / im.width)), Image.LANCZOS)
    p = f"{OUT}/{name}.webp"
    im.save(p, "WEBP", quality=q, alpha_quality=aq, method=5)
    return im.size, os.path.getsize(p)

def layer(key, prefix, name, maxw=900, pad=2, **kw):
    im = load(prefix)
    b = bbox(im)
    b = (max(0, b[0] - pad), max(0, b[1] - pad), min(im.width, b[2] + pad), min(im.height, b[3] + pad))
    c = im.crop(b)
    size, kb = save(c, name, maxw, **kw)
    man[key] = {"file": f"{name}.webp", "w": size[0], "h": size[1], "kb": kb // 1024, "trim": b, "src": prefix, "srcSize": im.size}
    return c

# --- environments: opaque, three widths (mobile / tablet / desktop)
ENV = {"78": "env-birthday", "79": "env-royal-vows", "80": "env-sacred", "81": "env-secret", "82": "env-stars",
       "83": "env-memory", "84": "env-proposal", "85": "env-favourite", "86": "env-partners", "87": "env-little-birthday"}
for k, n in ENV.items():
    im = load(k).convert("RGB")
    tot = 0
    for w in (720, 1080, 1448):
        r = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS) if w < im.width else im
        p = f"{OUT}/{n}-{w}.webp"
        r.save(p, "WEBP", quality=80, method=5)
        tot += os.path.getsize(p)
    man[n] = {"widths": [720, 1080, 1448], "w": 1448, "h": 1086, "kb_all": tot // 1024, "src": k}

layer("lantern", "88", "lantern", 560)
layer("flowers-fg", "89", "flowers-fg", 1448, q=80)
layer("garlands", "90", "garlands", 900)
lamp = layer("lamp", "91a", "lamp", 640)
flame = layer("flame", "91b", "flame", 320)
layer("key", "92", "key", 560)
layer("curl", "94d", "paper-curl", 480)
layer("scrapbook-closed", "94a", "scrapbook-closed", 1100)
layer("scrapbook-open", "94b", "scrapbook-open", 1448, q=82)

# lamp + flame registration (both on the same 1254 canvas)
lb, fb = man["lamp"]["trim"], man["flame"]["trim"]
man["flame"]["placement"] = {"leftPct": round((fb[0] - lb[0]) / (lb[2] - lb[0]) * 100, 2),
                              "topPct": round((fb[1] - lb[1]) / (lb[3] - lb[1]) * 100, 2),
                              "widthPct": round((fb[2] - fb[0]) / (lb[2] - lb[0]) * 100, 2)}

# --- treasure chest: base, lid and glow on one shared canvas
base, lid, glow = load("93a"), load("93b"), load("93c")
S = 527 / 596.5
l2 = lid.resize((round(lid.width * S), round(lid.height * S)), Image.LANCZOS)
ox, oy = round(433.5 - 538 * S), round(341 - 219 * S)
LID = Image.new("RGBA", base.size, (0, 0, 0, 0)); LID.paste(l2, (ox, oy), l2)
bb1, bb2 = bbox(base), bbox(LID)
ub = (min(bb1[0], bb2[0]) - 4, min(bb1[1], bb2[1]) - 4, max(bb1[2], bb2[2]) + 4, max(bb1[3], bb2[3]) + 4)
ub = (max(0, ub[0]), max(0, ub[1]), min(base.width, ub[2]), min(base.height, ub[3]))
for nm, im in (("chest-base", base), ("chest-lid", LID)):
    c = im.crop(ub); size, kb = save(c, nm, 1000)
    man[nm] = {"file": f"{nm}.webp", "w": size[0], "h": size[1], "kb": kb // 1024}
W, H = ub[2] - ub[0], ub[3] - ub[1]
gb = bbox(glow)
g = glow.crop(gb); size, kb = save(g, "chest-glow", 800)
man["chest-glow"] = {"file": "chest-glow.webp", "w": size[0], "h": size[1], "kb": kb // 1024, "srcBox": gb}
man["chest"] = {"canvas": [W, H], "hingeYPct": round((395 - ub[1]) / H * 100, 2),
                "lockPct": {"x": round((600 - ub[0]) / W * 100, 2), "y": round((690 - ub[1]) / H * 100, 2)},
                "openingPct": {"x": round((((233 + 1127) / 2) - ub[0]) / W * 100, 2), "y": round((470 - ub[1]) / H * 100, 2)},
                "note": "lid registered to base by hinge-tab spacing; lid pivots on hingeYPct"}

# --- polaroid frame
pol = load("95"); a = np.array(pol); a[..., 3] = np.where(a[..., 3] < 40, 0, a[..., 3]); pol = Image.fromarray(a)
solid = np.array(pol.getchannel("A")) > 200
lab, _ = ndi.label(~solid); c = lab[600, 627]; ys, xs = np.where(lab == c)
ap = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
fb2 = bbox(pol, 40); pol = pol.crop(fb2)
size, kb = save(pol, "polaroid", 900)
fw, fh = fb2[2] - fb2[0], fb2[3] - fb2[1]
man["polaroid"] = {"file": "polaroid.webp", "w": size[0], "h": size[1], "kb": kb // 1024,
                   "aperturePct": {"left": round((ap[0] - fb2[0]) / fw * 100, 2), "top": round((ap[1] - fb2[1]) / fh * 100, 2),
                                   "width": round((ap[2] - ap[0]) / fw * 100, 2), "height": round((ap[3] - ap[1]) / fh * 100, 2)}}

# --- crystal hearts (shared crop so they swap seamlessly)
hs = [load(f"96{k}") for k in "abcdef"]
bbs = [bbox(h) for h in hs]
hb = (min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs))
for k, h in zip("abcdef", hs):
    size, kb = save(h.crop(hb), f"heart-{k}", 420)
man["hearts"] = {"files": [f"heart-{k}.webp" for k in "abcdef"], "w": size[0], "h": size[1],
                 "colors": ["rose", "ivory", "plum", "peach", "lavender", "gold"]}

# --- curtains
L, R = load("97a"), load("97b")
lb_, rb_ = bbox(L), bbox(R)
Lc = L.crop(lb_)
Rc = R.crop(rb_)
f = Lc.height / Rc.height
Rs = Rc.resize((round(Rc.width * f), Lc.height), Image.LANCZOS)
Rs = Rs.crop((Rs.width - Lc.width, 0, Rs.width, Rs.height))  # keep the outer (right) edge
for nm, im in (("curtain-left", Lc), ("curtain-right", Rs)):
    size, kb = save(im, nm, 620)
    man[nm] = {"file": f"{nm}.webp", "w": size[0], "h": size[1], "kb": kb // 1024}

# --- stationery
st = load("98").convert("RGB")
for w in (720, 1086):
    p = f"{OUT}/stationery-{w}.webp"
    (st.resize((w, round(st.height * w / st.width)), Image.LANCZOS) if w < st.width else st).save(p, "WEBP", quality=82, method=5)
man["stationery"] = {"widths": [720, 1086], "w": 1086, "h": 1448}

# duplicates
h = lambda p: hashlib.md5(open(p, "rb").read()).hexdigest()
m94b, m94c = [glob.glob(f"{SRC}/{k}-*.png")[0] for k in ("94b", "94c")]
man["_duplicates"] = {"94c": "byte-identical to 94b" if h(m94b) == h(m94c) else "differs"}
json.dump(man, open(f"{OUT}/manifest.json", "w"), indent=1)
tot = sum(os.path.getsize(p) for p in glob.glob(f"{OUT}/*.webp"))
print("files", len(glob.glob(f"{OUT}/*.webp")), "total KB", tot // 1024, man["_duplicates"])
print(json.dumps({k: man[k] for k in ("chest", "polaroid", "flame")}, indent=1))
