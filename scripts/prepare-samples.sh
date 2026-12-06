#!/usr/bin/env bash
# Build local stand-ins for the Cloudflare resizer from a folder of original photos.
#
#   scripts/prepare-samples.sh <folder-of-originals>
#
# Writes, for every JPEG in the folder:
#   sample-media/1200/<slug>.jpg   (longest-width 1200, never upscaled)
#   sample-media/2560/<slug>.jpg   (width 2560, never upscaled)
# and src/lib/sample-manifest.json with each ORIGINAL's oriented pixel size.
#
# Uses macOS `sips` only, so no npm dependency. sample-media/ is gitignored; upload it
# to the media bucket with `npm run media:samples:local` (or `-- --remote`);
# re-run this script to regenerate it.
set -euo pipefail

SRC="${1:?usage: scripts/prepare-samples.sh <folder-of-originals>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/sample-media"
MANIFEST="$ROOT/src/lib/sample-manifest.json"
WIDTHS=(1200 2560)

command -v sips >/dev/null || { echo "sips not found (macOS only)" >&2; exit 1; }
for w in "${WIDTHS[@]}"; do mkdir -p "$OUT/$w"; done

entries=()
shopt -s nullglob nocaseglob
for f in "$SRC"/*.jpg "$SRC"/*.jpeg; do
  base="$(basename "$f")"
  # Stable, URL-safe file name: lowercase, spaces/parens -> '-'.
  slug="$(echo "${base%.*}" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-|-$//g')"

  w=$(sips -g pixelWidth "$f" | awk '/pixelWidth/{print $2}')
  h=$(sips -g pixelHeight "$f" | awk '/pixelHeight/{print $2}')
  orient=$(sips -g orientation "$f" 2>/dev/null | awk '/orientation/{print $2}')
  # EXIF orientations 5-8 rotate by 90deg: browsers display width/height swapped.
  if [[ "${orient:-1}" =~ ^[5-8]$ ]]; then t=$w; w=$h; h=$t; fi

  for target in "${WIDTHS[@]}"; do
    dest="$OUT/$target/$slug.jpg"
    [[ -f "$dest" ]] && continue
    tmp="$(mktemp -t sample).jpg"
    cp "$f" "$tmp"
    # Bake EXIF rotation into pixels so the derivative matches the oriented size.
    if [[ "${orient:-1}" == 6 ]]; then sips -r 90 "$tmp" >/dev/null; fi
    if [[ "${orient:-1}" == 8 ]]; then sips -r 270 "$tmp" >/dev/null; fi
    if [[ "${orient:-1}" == 3 ]]; then sips -r 180 "$tmp" >/dev/null; fi
    if (( w > target )); then
      sips --resampleWidth "$target" "$tmp" >/dev/null
    fi
    sips -s format jpeg -s formatOptions 82 "$tmp" --out "$dest" >/dev/null
    rm -f "$tmp"
  done

  entries+=("  \"$slug\": { \"file\": \"$slug.jpg\", \"original\": \"$base\", \"width\": $w, \"height\": $h }")
  echo "$slug  ${w}x${h}"
done

{
  echo "{"
  (IFS=$'\n'; echo "${entries[*]}" | sed '$!s/$/,/')
  echo "}"
} > "$MANIFEST"
echo "Wrote ${#entries[@]} entries to $MANIFEST"
