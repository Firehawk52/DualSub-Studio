# DualSub Studio

Create bilingual subtitles from existing text tracks. Drop in a season of video files, choose your languages once and preview the result before exporting one ASS or SRT file per pair and episode.

**[Download DualSub Studio](https://github.com/Firehawk52/DualSub-Studio/releases/latest/download/DualSub-Studio.html)** · [Releases](https://github.com/Firehawk52/DualSub-Studio/releases) · [Source code](source)

Open the downloaded HTML file in a current desktop version of Chrome or Edge. It contains the app, fonts and media codecs. Files are processed locally, even while offline.

![DualSub Studio with the built-in English and Spanish preview](docs/studio.png)

## Make your first pair

1. Choose **Open folder** to save beside your videos. You can also drag in multiple media or subtitle files, then download individual results or a ZIP.
2. In **Settings → Subtitle settings**, select two or more languages. Keep all combinations or remove individual pairs. The first language appears on top.
3. Check each episode in **Preview**. You can change tracks, adjust time offsets and pick separate colors for the two lines.
4. Choose **ASS** for styling or **SRT** for wider player support. Some players ignore SRT colors. Existing files are preserved. For manual review before saving, switch off auto-save before importing a folder.

For example, importing `episode.mkv` with English, Spanish and French tracks can produce `episode.en-es.ass`, `episode.en-fr.ass` and `episode.es-fr.ass`. External tracks such as `episode.en.srt` and `episode.es.vtt` also work.

## What to expect

- Reads embedded text tracks from MKV, MP4 and other supported media, plus external SRT, WebVTT, ASS and SSA files. Audio files can be paired with timed text.
- Uses timestamps to match cues and split overlapping intervals. Tracks from different cuts may still need manual adjustments. The app does not translate, transcribe or perform OCR on image subtitles.
- Playback depends on your browser and codecs. For unsupported playback, try the optional 24-second converted preview.
- Folder access requires browser support and your permission. You can always download available results.
- **Settings → Background** controls wave animation and speed from 0.25× to 3×. The app respects reduced motion and stores preferences in the current browser.

## Build and test

Use Node.js 22 or newer and npm. From the repository root, run

```sh
cd source
npm ci
npm run build
```

Open `DualSub Studio.html` in the repository root. The build uses the versions in [package-lock.json](source/package-lock.json). The generated HTML stays out of Git and is attached to each release.

To run `npm test` from the same directory, install Google Chrome and put FFmpeg with libx264, libvpx and libopus on your PATH. The test runner generates short, synthetic clips in `source/qa/`. Tests cover batch export, preview, settings, folder writes and collisions. Additional local episode tests are optional and run only when `SUBBASE` points to matching test media.

## Code and licensing

[Subtitle alignment and rendering](source/subtitles.mjs) · [Media handling](source/media.mjs) · [FFmpeg worker](source/media-worker.js) · [Audio playback](source/sound.mjs) · [Build script](source/build.mjs)

DualSub Studio is distributed under [GPL-2.0-or-later](LICENSE), without warranty. See [Third-party components](THIRD_PARTY.md) for codec sources, build instructions and notices.
