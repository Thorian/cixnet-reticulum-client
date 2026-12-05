#!/usr/bin/env bash
set -euo pipefail
# Run here with Emscripten 3.1.26, CMake and make installed.
mkdir -p codec2
tar -xzf codec2-source.tgz -C codec2
(cd codec2 && git apply ../codec2.patch)
emcmake cmake -S codec2 -B build_wasm -DUNITTEST=OFF
emmake make -C build_wasm c2dec
cp build_wasm/src/c2dec.js build_wasm/src/c2dec.wasm .
