#!/usr/bin/env bash
# Assembles the standalone front-end (web-src/*) into ONE self-contained index.html and
# mirrors it (plus local fonts + vendor libs) into the Android assets folder.
#
# Usage: ./scripts/build-web.sh [--clean]
#   --clean: Remove existing assets before copying new ones

set -euo pipefail
cd "$(dirname "$0")/.."

# Parse arguments
CLEAN=false
for arg in "$@"; do
  case "$arg" in
    --clean)
      CLEAN=true
      ;;
  esac
done

# Output file
OUT=index.html

# Create output directory if it doesn't exist
mkdir -p "$(dirname "$OUT")"

# Build index.html by concatenating all source files
echo "Building index.html..."
{
  cat web-src/00-head.html
  cat web-src/style.css
  cat web-src/01-body.html
  for f in web-src/[1-9][0-9]-*.js; do
    [ -f "$f" ] && cat "$f" && echo
  done
  cat web-src/99-tail.html
} > "$OUT"

# Verify the build was successful
if [ ! -s "$OUT" ]; then
  echo "ERROR: Failed to build index.html"
  exit 1
fi

# Android assets directory
ASSETS=android/app/src/main/assets

# Create asset directories
mkdir -p "$ASSETS/fonts" "$ASSETS/vendor"

# Clean existing assets if requested
if [ "$CLEAN" = true ]; then
  echo "Cleaning existing assets..."
  rm -rf "$ASSETS/fonts"/* "$ASSETS/vendor"/* "$ASSETS/index.html" 2>/dev/null || true
fi

# Copy built index.html
echo "Copying index.html to Android assets..."
cp "$OUT" "$ASSETS/index.html"

# Copy fonts if they exist
if [ -d public/fonts ] && [ "$(ls -A public/fonts 2>/dev/null)" ]; then
  echo "Copying fonts..."
  cp public/fonts/* "$ASSETS/fonts/"
fi

# Copy vendor libraries if they exist
if [ -d public/vendor ] && [ "$(ls -A public/vendor 2>/dev/null)" ]; then
  echo "Copying vendor libraries..."
  cp public/vendor/* "$ASSETS/vendor/"
fi

# Calculate file sizes
HTML_SIZE=$(stat -f%z "$OUT" 2>/dev/null || stat -c%s "$OUT")
FONTS_COUNT=$(ls -1 "$ASSETS/fonts/" 2>/dev/null | wc -l || echo 0)
VENDOR_COUNT=$(ls -1 "$ASSETS/vendor/" 2>/dev/null | wc -l || echo 0)

echo "Build complete!"
echo "  index.html: ${HTML_SIZE} bytes"
echo "  Fonts: ${FONTS_COUNT} files"
echo "  Vendor: ${VENDOR_COUNT} files"
echo "  Output: $ASSETS/"

# Verify critical files exist
if [ ! -f "$ASSETS/index.html" ]; then
  echo "ERROR: index.html not copied to assets"
  exit 1
fi

echo "All checks passed!"
