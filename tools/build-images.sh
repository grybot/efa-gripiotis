#!/usr/bin/env bash
# Builds the web images in public/img from the original photos in assets-src/.
# Originals come from thalassa.home.blog (see tools/source-urls.txt).
#
#   bash tools/build-images.sh
#
# Requires: ImageMagick 7 (magick), python3 with numpy + Pillow (for cut-outs).
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=assets-src
OUT=public/img
TMP=$(mktemp -d)
mkdir -p "$OUT"

# --- 1. Hero cut-out (background removed, transparent WebP) ---------------
python3 tools/cutout.py "$SRC/trireme-3.jpg" "$TMP/hero-trireme.png" 3000 200 10 238 5 >/dev/null 2>&1
for w in 1200 2000 2800; do
  magick "$TMP/hero-trireme.png" -resize "${w}x" -quality 82 -define webp:alpha-quality=90 "$OUT/hero-trireme-$w.webp"
done

# --- 2. Photographs at two sizes (long edge 900 / 1700) ---------------------
PHOTOS=(
  minoan-6 minoan-7 minoan-8 minoan-3
  pente-3b pente-2 pente-3 pente-5
  trireme-5 trireme-1 trireme-2 trireme-6 trireme-7 trireme-9 trireme-3
  poly-6 poly-2 poly-3 poly-5
  roman-3 roman-2 roman-5
  dromon-4 dromon-1 dromon-2 dromon-3 dromon-5
  brig-3 brig-4
  corvette-5
  galiota-4 venetian-interior
  workshop bio-1 bio-3 bio-stamp academy-plaque
)
for n in "${PHOTOS[@]}"; do
  magick "$SRC/$n.jpg" -auto-orient -strip -resize '900x900>' -quality 78 "$OUT/$n-900.webp"
  magick "$SRC/$n.jpg" -auto-orient -strip -resize '1700x1700>' -quality 76 "$OUT/$n-1700.webp"
done

# --- 2b. Higgsfield assets (generated or upscaled with Higgsfield on 2026-12-18):
#   assets-src/workshop.jpg        = 4K upscale of workshop-original-960.jpg
#   assets-src/ai-chart-[ab].png   = GPT Image antique charts; paper lifted to white
#   so they can be multiplied over the parchment
magick "$SRC/ai-chart-b.png" -strip -modulate 100,40 -channel RGB -level 22%,74% +channel -resize 2560x -quality 60 "$OUT/chart-hero.webp"
magick "$SRC/ai-chart-a.png" -strip -modulate 100,40 -channel RGB -level 22%,74% +channel -resize 1920x -quality 58 "$OUT/chart-alt.webp"

# --- 3. Social share image (1200x630) -----------------------------------------
magick -size 1200x630 xc:'#EEE5D3' \
  \( "$TMP/hero-trireme.png" -resize 1080x \) -gravity center -geometry +0+40 -composite \
  -quality 86 "$OUT/og.jpg"

rm -rf "$TMP"

# --- 4. Dimensions manifest for width/height attributes (no layout shift) ---
{
  echo "{"
  first=1
  for f in "$OUT"/*-1700.webp "$OUT"/hero-trireme-2800.webp; do
    n=$(basename "$f" .webp); n=${n%-1700}; n=${n%-2800}
    wh=$(magick identify -format "%w,%h" "$f")
    [ $first -eq 1 ] && first=0 || echo ","
    printf '  "%s": [%s]' "$n" "$wh"
  done
  echo; echo "}"
} > src/data/images.json

echo "done: $(ls "$OUT" | wc -l | tr -d ' ') files in $OUT ($(du -sh "$OUT" | cut -f1))"
