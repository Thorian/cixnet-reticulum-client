# Codec2 decoder

Codec2 by David Rowe and contributors, LGPL 2.1. The decoder is a separate,
replaceable JavaScript/WebAssembly module. Original ciXnet playback code is MIT.

- Codec2 source: commit `67f31bce663caef85abb5dd2df62fb996b246c05` from https://github.com/drowe67/codec2
- Emscripten port: commit `68e323e8659a24efe600422861c3b50b3944e1eb` from https://github.com/rameshvarun/codec2-emscripten
- Build toolchain: Emscripten 3.1.26, CMake and make.

`codec2-source.tgz` contains the library, demos and build sources. The source
patch includes generated codebooks and the Emscripten build settings. Extract
this directory, run `bash build.sh`, and replace `c2dec.js` and `c2dec.wasm` with
the resulting files. The library can be modified and rebuilt independently of
ciXnet. Retain its notices and license when distributing modified versions.

The parent source archive also contains modem tests and speech recordings;
those assets are not needed to build the decoder. SHA-256 hashes and upstream
revisions are recorded in `provenance.json`.

The Emscripten runtime uses its MIT licence; see `../../licenses/Emscripten-LICENSE.txt`.
