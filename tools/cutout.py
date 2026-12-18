"""Cut a studio-shot model out of its near-white, low-chroma background.

usage: python3 -I cutout.py <in.jpg> <out.png> [max_width] [lum_min] [chroma_max]

Background candidates = bright, unsaturated pixels. Only those connected to the
image border are removed (so cream sails enclosed by rigging survive), then the
alpha edge is softened.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

src, dst = sys.argv[1], sys.argv[2]
max_w = int(sys.argv[3]) if len(sys.argv) > 3 else 2400
lum_min = float(sys.argv[4]) if len(sys.argv) > 4 else 200
chroma_max = float(sys.argv[5]) if len(sys.argv) > 5 else 14

im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
if im.width > max_w:
    im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)

a = np.asarray(im).astype(np.float32)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
chroma = a.max(axis=2) - a.min(axis=2)
cand = (lum >= lum_min) & (chroma <= chroma_max)

m = Image.fromarray(np.where(cand, 255, 0).astype(np.uint8)).copy()
# seed flood fill from every candidate pixel on the border (step for speed)
w, h = m.size
px = m.load()
step = 4
seeds = [(x, 0) for x in range(0, w, step)] + [(x, h - 1) for x in range(0, w, step)]
seeds += [(0, y) for y in range(0, h, step)] + [(w - 1, y) for y in range(0, h, step)]
for s in seeds:
    if px[s] == 255:
        ImageDraw.floodfill(m, s, 128)

bg = np.array(m) == 128

# Second pass: enclosed background pockets (e.g. between sail and rigging).
# They are strictly neutral and bright; sail cloth is warmer. Keep tiny specks.
pocket_lum = float(sys.argv[6]) if len(sys.argv) > 6 else 238
pocket_chroma = float(sys.argv[7]) if len(sys.argv) > 7 else 5
strict = (lum >= pocket_lum) & (chroma <= pocket_chroma) & ~bg
pk = Image.fromarray(np.where(strict, 255, 0).astype(np.uint8)).copy()
min_area = int(w * h * 0.00012)
grid = 6
ys, xs = np.nonzero(strict[::grid, ::grid])
pkpx = pk.load()
for y, x in zip(ys * grid, xs * grid):
    if pkpx[int(x), int(y)] != 255:
        continue
    before = np.array(pk)
    ImageDraw.floodfill(pk, (int(x), int(y)), 100)
    region = (np.array(pk) == 100) & (before == 255)
    # large region -> background (128); small speck -> keep (60)
    val = 128 if region.sum() >= min_area else 60
    ImageDraw.floodfill(pk, (int(x), int(y)), val)
bg |= np.array(pk) == 128

alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).copy()
# tighten by 1px then feather to kill the light fringe
alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))

out = im.copy()
out.putalpha(alpha)
bbox = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
if bbox:
    pad = 8
    bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad))
    out = out.crop(bbox)
out.save(dst)
print(dst, out.size)
