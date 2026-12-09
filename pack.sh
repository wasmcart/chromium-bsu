#!/bin/bash
# Pack chromium_bsu.wasc from compiled .wasm + game assets
set -e

HERE="$(cd "$(dirname "$0")" && pwd)"
WASM="$HERE/build/chromium_bsu.wasm"
# Staging dir for the assets the packer reads. Kept inside build/ rather than
# /tmp: /tmp wipes on reboot, and build/ is already gitignored.
ASSETS_DIR="$HERE/build/assets"

if [ ! -f "$WASM" ]; then
    echo "ERROR: build/chromium_bsu.wasm not found. Run build.sh first."
    exit 1
fi

# Launcher art (icon, cover, background, logo, title, screenshots) is in
# art/, made from the game itself by art-src/ (README.md, "Launcher art").

# Gather assets
rm -rf "$ASSETS_DIR"
mkdir -p "$ASSETS_DIR/png"
mkdir -p "$ASSETS_DIR/wav"

cp "$HERE/data/png"/*.png "$ASSETS_DIR/png/"
cp "$HERE/data/wav"/*.wav "$ASSETS_DIR/wav/"

echo "Assets gathered:"
find "$ASSETS_DIR" -type f | wc -l
echo " files"

# The packer: WASMCART_PACK (a wasmcart-pack.js), else wasmcart-pack on PATH,
# else a wasmcart checkout beside this repo. wasmcart 0.39.0 or later takes the
# cart's version from this checkout's git tags: at a clean v<semver> tag the
# tag, anywhere else <last tag>-dev.g<commit>. CART_VERSION sets it by hand.
# (There used to be a hand-written zip fallback here, which CI took: its
# manifest had no abi or entry and a version that is not semver.)
if [ -n "${WASMCART_PACK:-}" ]; then
    PACK=(node "$WASMCART_PACK")
elif command -v wasmcart-pack &> /dev/null; then
    PACK=(wasmcart-pack)
elif [ -f "$HERE/../wasmcart/bin/wasmcart-pack.js" ]; then
    PACK=(node "$HERE/../wasmcart/bin/wasmcart-pack.js")
else
    echo "ERROR: no packer. Set WASMCART_PACK to a wasmcart-pack.js, or npm i -g wasmcart" >&2
    exit 1
fi

"${PACK[@]}" \
    --wasm "$WASM" \
    --assets "$ASSETS_DIR" \
    --name "Chromium B.S.U." \
    --title "Chromium B.S.U." \
    --description "A fast-paced arcade space shooter: fly a fighter over endless metal ground, blast wave after wave of enemy craft, grab power-ups and never let an enemy slip past. A source port of the open-source game to wasmcart." \
    --author "Mark B. Allan (port: Luis Montes)" \
    --art "$HERE/art" \
    --controls dpad,a,b,start \
    ${CART_VERSION:+--version "$CART_VERSION"} \
    -o "$HERE/build/chromium_bsu.wasc"

echo "Done!"
ls -lh "$HERE/build/chromium_bsu.wasc"
