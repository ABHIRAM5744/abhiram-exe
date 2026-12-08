#!/bin/bash
# Build dist/ (the static build for Embarko and the repo copy for Render): every GLB through gltfpack (meshopt, -cc),
# keeping node, material and extras names the game code looks up; everything else copied as is.
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd); OUT=$ROOT/tools/gltf/out2
GP="node $ROOT/tools/gltf/node_modules/gltfpack/cli.js"
rm -rf "$OUT" 2>/dev/null || true; mkdir -p "$OUT"
cd "$ROOT"
find assets -name '*.glb' | while read f; do
  mkdir -p "$OUT/$(dirname "$f")"
  if $GP -i "$f" -o "$OUT/$f" -cc -kn -km -ke -noq >/dev/null 2>&1 || $GP -i "$f" -o "$OUT/$f" -cc -kn -km -ke >/dev/null 2>&1; then :; else echo "FAIL $f (copied raw)"; cp "$f" "$OUT/$f"; fi
  a=$(stat -c%s "$f"); b=$(stat -c%s "$OUT/$f"); if [ "$b" -ge "$a" ]; then cp "$f" "$OUT/$f"; fi
done
du -sh assets/models "$OUT/assets/models"
