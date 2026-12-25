# Third-party components

The download includes the application and its runtime dependencies. The build embeds their license notices in the HTML. Package versions and npm integrity values are in [source/package-lock.json](source/package-lock.json).

## Media codecs

The release includes a separate codec source archive for developers. The app runs without that archive. The app bundles the published WebAssembly modules unmodified. The source for the worker that loads FFmpeg is in [media-worker.js](source/media-worker.js).

- [@ffmpeg/core 0.12.10](https://github.com/ffmpegwasm/ffmpeg.wasm/tree/71aa99d37c02a7b4c435275ca9ef50e612f6efa1) is the single-threaded FFmpeg WebAssembly build, GPL-2.0-or-later. The archive includes the upstream build files, bindings, FFmpeg n5.1.4 and sources for the codec libraries listed in its Dockerfile. Run `make prd` inside `ffmpeg.wasm` with Docker Buildx. Upstream scripts fetch their dependencies during the build. The archive also provides these source trees separately as tarballs. The two branch references for x264 and LAME use the branch revisions at the time of the upstream release.
- [@audio/decode-eac3 1.0.0](https://github.com/audiojs/decode/tree/c91f2469e8f6cf4effb27e983383875cf0b3c8fc/packages/decode-eac3) is the AC-3 and E-AC-3 decoder, LGPL-2.1-or-later. The package source includes its build script and C bindings. Extract the FFmpeg tarball starting with `3978a28` into `audiojs/lib/ffmpeg` without its outer directory. Run `bash build.sh` inside `audiojs/packages/decode-eac3` with Emscripten available.

To use replacement builds, run `npm ci` in the app's `source` directory. Copy the replacement UMD files to `node_modules/@ffmpeg/core/dist/umd/` and the replacement audio module to `node_modules/@audio/decode-eac3/src/eac3.wasm.js` as applicable. Run `npm run build` to repackage the HTML.

## Interface and utilities

React, React DOM, Scheduler, Phosphor Icons, Tailwind CSS, fflate and iso-639-2 are distributed under their MIT notices. The Geist typeface is distributed under the SIL Open Font License 1.1. See the [build script](source/build.mjs) for the bundled notices.
