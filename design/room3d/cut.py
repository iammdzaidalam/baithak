# Turns finished renders into the files the page uses. Usage: python3 cut.py <renders dir> <out dir> [name ...]
import os, sys
from PIL import Image, ImageFilter, ImageMath
src, out, only = sys.argv[1], sys.argv[2], sys.argv[3:]
RENAME = {"desk": "desk-on", "deskP": "desk-onP", "parcel": "parcel-on", "parcelP": "parcel-onP"}
for f in sorted(os.listdir(src)):
    n = f[:-4]
    if not f.endswith(".png") or only and n not in only: continue
    shot, _, rest = n.partition("-")
    tall = "P" if shot.endswith("P") else ""
    name = RENAME.get(n) or f"{shot.rstrip('P')}-{rest}{tall}"
    im = Image.open(f"{src}/{f}")
    if rest == "shadow":  # what the arm's shadow takes away: its picture over the one without an arm
        a, b = (Image.open(p).convert("L").convert("F") for p in (f"{src}/{f}", f"{src}/{shot}-off.png"))
        al = ImageMath.lambda_eval(lambda x: x["convert"](x["min"](x["max"]((1 - (x["a"] + 8) / (x["b"] + 8) - 0.05) * 1.1, 0), 0.92) * 255, "L"), a=a, b=b)
        al = al.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
        im = Image.new("RGBA", al.size, (4, 5, 10, 0)); im.putalpha(al)
    elif not rest.startswith("arm"): im = im.convert("RGB")
    im.save(f"{out}/{name}.webp", quality=86, method=6)
    print(name, os.path.getsize(f"{out}/{name}.webp") // 1024, "KB")
