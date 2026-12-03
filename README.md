# False alarm analyzer

[![Latest release](https://img.shields.io/github/v/release/AxelGramFLIR/False-alarm-analyzer?label=version)](https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/latest)
[![Build](https://github.com/AxelGramFLIR/False-alarm-analyzer/actions/workflows/build.yml/badge.svg)](https://github.com/AxelGramFLIR/False-alarm-analyzer/actions/workflows/build.yml)

Sorts the videos of a traffic incident detection event report (**Cascade** or **FLUX** ZIP) by event type, lets you
validate every video as **true alarm** or **false alarm**, and calculates the **false alarm rate** per event type and
camera – evaluated against the target values of the specification, with Excel and PDF export
(PDF in the Teledyne FLIR corporate design: logo, your name (Settings → “Name in report”), address, green rule,
confidentiality footer, page numbers).
Available in English, German and French, for **Windows and macOS**.

📥 **Download:** [latest release](https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/latest) ·
📝 **What's new:** [CHANGELOG.md](CHANGELOG.md)

| Folder | Content |
|---|---|
| [`electron/`](electron) | **Windows + macOS app** (Electron) – the version published as release |
| repository root (`*.swift`, `build.sh`) | Native macOS app (SwiftUI) – legacy, feature level 3.1 (no settings / configurable shortcuts / bad weather) |

## Installation

Open the [latest release](https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/latest) and download from **Assets**:

| File | Platform |
|---|---|
| `False-alarm-analyzer-<version>-Setup.exe` | Windows installer (start menu + desktop shortcut) |
| `False-alarm-analyzer-<version>-portable.exe` | Windows, runs without installation |
| `False-alarm-analyzer-<version>-mac-arm64.dmg` | macOS, Apple Silicon |
| `False-alarm-analyzer-<version>-mac-x64.dmg` | macOS, Intel |

The app is not code-signed. **Windows:** SmartScreen → “More info” → “Run anyway”.
**macOS:** right-click the app → “Open” on the first start.

> “Code → Download ZIP” only contains the source code, not a runnable app.

## Workflow

1. **Analyze ZIP File…** (button at the top of the explorer) – choose the report format, the ZIP file and
   (optionally) the destination folder. Every event type gets a folder with the subfolders `true alarm` and `false alarm`.
2. **Rate the videos** – below the video player are the buttons **True alarm** / **False alarm** / **Skip** with the
   progress (“51 of 77 rated”). Keys **T** / **F** / **S**; the next unrated video starts automatically,
   ⌘Z / Ctrl+Z undoes. Videos can also be dragged into the true/false tiles.
   **Bad weather** (key **W**, button or context menu) marks videos recorded in rain, snow, fog etc. (cloud icon;
   stored in `video_flags.json` in the sorted folder).
   **Comment** per video with *Cause* and *Action* (fields below the video, speech bubble icon in the explorer).
3. **Report…** (button in the header) – false alarm rate per event type and per camera, evaluation against the
   target values, Excel and PDF export. Check boxes: *include videos with bad weather in the calculation* and
   *include false alarms per camera in export*.

The header also contains the language (globe), **settings** (gear) and the user guide (?).
Light / dark mode: Settings → Appearance (System / Light / Dark). The report has a **PDF Preview** button.

### Supported report formats

| Format | ZIP content | Videos |
|---|---|---|
| **Cascade** | `index.html` (table: start time, source, type, …, `videos/*.mp4`) | MP4 |
| **FLUX** | `index.html` → `report/index.html` (table: start time, event source, type, description, image, image sequence) | AVI – converted to MP4 without re-encoding (bundled ffmpeg) so they can be played |

If the wrong format is selected, the app says so. FLUX cameras are taken from the event source
(`539 - ConfigurationName = Default, Spur = 1` → camera `539`).

### Keyboard shortcuts

| Action | macOS | Windows |
|---|---|---|
| Analyze ZIP file | ⌘O | Ctrl+O |
| Report | ⌘E | Ctrl+E |
| Undo | ⌘Z | Ctrl+Z |
| Mark true / false alarm, skip | T / F / S | T / F / S |
| Mark bad weather (on / off) | W | W |
| Play / pause · frame · ±5 s | Space · , / . · J / L | Space · , / . · J / L |
| Multiple selection | ⌘-click / ⇧-click | Ctrl-click / Shift-click |
| Show log | ⇧⌘L | Ctrl+Shift+L |
| Settings | ⌘, | Ctrl+, |
| User guide | ⌘? | F1 |

All shortcuts (except multiple selection) can be changed under **Settings → Keyboard shortcuts**:
click a shortcut and press the new keys (Esc cancels, Backspace removes). Menu shortcuts need ⌘/Ctrl, Alt or a
function key; a key that is already in use is moved to the new action.

Logs: `~/.video_sorter_logs` (Windows: `C:\Users\<name>\.video_sorter_logs`), Help → Open Debug Logs.

## Development

### Windows + macOS app (Electron)
```bash
cd electron
npm install
npm start            # run the app
npm test             # tests (sorting Cascade + FLUX, AVI → MP4, rating, undo, report, Excel)
npm run dist:mac     # → dist/*.dmg, *.zip
npm run dist:win     # → dist/*Setup.exe, *portable.exe
```
Build Windows installers on Windows (or let GitHub Actions do it) – the bundled ffmpeg is platform-specific.

```
electron/src/main/      main process: window, menus, sorting (sorter.js), file operations, report, Excel
electron/src/renderer/  user interface
electron/src/shared/    translations, target values, user guide (shared by both processes)
electron/test/          tests (run in CI on Windows and macOS)
```

### Native macOS app (SwiftUI)
```bash
cd electron && npm install && cd ..   # once: provides ffmpeg for the FLUX AVI conversion
./build.sh                            # builds and installs /Applications/False alarm analyzer.app
```

### User guide screenshots
The screenshots in the user guide (`electron/src/renderer/assets/guide/<lang>/`) are created from synthetic demo data:
```bash
cd electron && ./scripts/guide-screenshots.sh        # all languages, or e.g. ./scripts/guide-screenshots.sh de
```

## Versioning

- One version number for both apps: `version` in [`electron/package.json`](electron/package.json)
  (also written into the Mac app by `build.sh`, shown in the user guide and in the file names).
- [Semantic Versioning](https://semver.org/): **major** = incompatible changes, **minor** = new features,
  **patch** = bug fixes.
- All changes are documented in [CHANGELOG.md](CHANGELOG.md).

### Releasing a new version
1. Describe the changes in `CHANGELOG.md` under `## [Unreleased]` and commit everything.
2. Run one of
   ```bash
   ./scripts/release.sh patch   # 3.1.0 → 3.1.1
   ./scripts/release.sh minor   # 3.1.0 → 3.2.0
   ./scripts/release.sh major   # 3.1.0 → 4.0.0
   ```
   The script sets the new version number, dates the changelog section, commits, creates the tag `vX.Y.Z` and pushes.
3. GitHub Actions runs the tests on Windows and macOS, builds all installers and publishes the
   [release](https://github.com/AxelGramFLIR/False-alarm-analyzer/releases) with the changelog section as release notes.
