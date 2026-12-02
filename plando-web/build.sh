#!/bin/sh
# Builds the plandomizer web app (WebAssembly + static files).
#
# Usage: plando-web/build.sh [output dir]      (default: build/plando-web)
# Needs emscripten (emcc) on the PATH. The Dockerfile runs this for you.
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-$ROOT/build/plando-web}
mkdir -p "$OUT"

echo "Compiling the randomizer to WebAssembly..."
emcc -O2 "$ROOT"/common/*.c -I"$ROOT/common" -lm \
    -o "$OUT/dwrandomizer.js" \
    -sEXPORTED_FUNCTIONS=_dwr_plando,_sprite_name,_version,_plando_random_map \
    -sEXPORTED_RUNTIME_METHODS=ccall,cwrap,FS \
    -sWASM_BIGINT -sALLOW_MEMORY_GROWTH -sSTACK_SIZE=1048576

echo "Copying the web app..."
cp "$ROOT/plando-web/index.html" "$OUT/"
cp -r "$ROOT/plando-web/css" "$ROOT/plando-web/js" "$OUT/"
cp "$ROOT/plando/original_game.json" "$OUT/"
cp -r "$ROOT/webui/sprites" "$OUT/"
echo "Done: $OUT"
