"""Extract the Grypiotis Collection mark (arched window, "EG" monogram, hull on
its stocks) from the banner on evaggelosgrypiotis.com and vectorise it.

usage: python3 tools/vectorize-logo.py <banner.webp> <out.svg> <out.png>

The mark is printed in blue ink over a parchment map; ink is separated by its
blueness (b - r), traced at 4x with OpenCV, and written as one even-odd path so
it can be recoloured with `fill: currentColor`.
"""
import sys
import cv2
import numpy as np

src, out_svg, out_png = sys.argv[1:4]
# crop of the 2048x1536 banner by default; pass x y w h for another source
# (e.g. an AI-upscaled crop). Output always uses a 300x460 viewBox.
X, Y, W, H = (int(v) for v in sys.argv[4:8]) if len(sys.argv) >= 8 else (95, 65, 300, 460)
VW, VH = 300, 460
S = 4  # trace scale relative to the viewBox

img = cv2.imread(src, cv2.IMREAD_COLOR)  # BGR
crop = img[Y : Y + H, X : X + W].astype(np.float32)
b, g, r = crop[..., 0], crop[..., 1], crop[..., 2]
ink = np.clip((b - r + 42) / 22.0, 0, 1)  # parchment ≈ -85, map lines ≈ -60, ink > -35

interp = cv2.INTER_AREA if W > VW * S else cv2.INTER_CUBIC
big = cv2.resize(ink, (VW * S, VH * S), interpolation=interp)
big = cv2.GaussianBlur(big, (0, 0), 1.2)
mask = (big > 0.5).astype(np.uint8) * 255

# drop specks of map lines that happen to be bluish
n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
keep = np.zeros_like(mask)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] >= 60 * S:
        keep[labels == i] = 255
mask = keep

contours, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
parts = []
for c in contours:
    if cv2.contourArea(c) < 6 * S * S:
        continue
    c = cv2.approxPolyDP(c, 0.9, True)
    if len(c) < 3:
        continue
    pts = [f"{p[0][0] / S:.1f} {p[0][1] / S:.1f}" for p in c]
    parts.append("M" + "L".join(pts) + "Z")

d = "".join(parts)
svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VW} {VH}" fill="currentColor">'
    f'<path fill-rule="evenodd" d="{d}"/></svg>\n'
)
open(out_svg, "w").write(svg)

# transparent PNG in the original ink colour, for raster uses (OG image etc.)
alpha = cv2.resize(mask, (VW * 2, VH * 2), interpolation=cv2.INTER_AREA)
png = np.zeros((VH * 2, VW * 2, 4), np.uint8)
png[..., 0], png[..., 1], png[..., 2] = 122, 63, 29  # BGR of #1d3f7a
png[..., 3] = alpha
cv2.imwrite(out_png, png)
print(out_svg, len(svg) // 1024, "KB,", len(parts), "subpaths")
