# Changelog

All notable changes to **False alarm analyzer** are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH` – major for incompatible changes,
minor for new features, patch for bug fixes.

New entries go under **Unreleased**. `scripts/release.sh` turns that section into the next version
(see [README](README.md#releasing-a-new-version)).

## [Unreleased]

## [3.1.0] - 2026-12-02

### Added
- **FLUX event reports**: step 1 of “Analyze ZIP File” now asks for the report format – *Cascade* or *FLUX*.
  FLUX reports (`report/index.html`, AVI videos) are read, macOS metadata (`__MACOSX`) is ignored and the camera
  number is taken from the event source (e.g. `539 - ConfigurationName = Default, Spur = 1` → `539`).
- AVI videos are converted to MP4 **without re-encoding** (ffmpeg remux), so they play in the video player.
  ffmpeg is bundled with both apps.
- A clear message if the wrong report format was selected.
- Report: check box **“Include false alarms per camera in export”** – controls whether the camera table is added to
  the PDF and as a separate Excel sheet.
- Version number shown in the user guide; one version number for both apps (`electron/package.json`).
- `CHANGELOG.md` and `scripts/release.sh` for automatic version numbers, tags and GitHub releases.

### Changed
- User guide (EN/DE/FR, macOS + Windows) describes the report formats, the AVI conversion and the new check box.
- GitHub Actions use the current action versions; release notes are taken from this changelog.

## [3.0.0] - 2026-12-01

### Added
- **Windows + macOS app** (Electron) with the same features as the native Mac app: installer and portable `.exe`
  for Windows, `.dmg` for Apple Silicon and Intel.
- Platform-specific keyboard shortcuts (⌘ on macOS, Ctrl/Strg on Windows, F1 for the guide) and a guide adapted to
  each platform (Finder / File Explorer, first-start hints).
- Automated tests on Windows and macOS and automatic builds with GitHub Actions.

## [2.x] - 2026-12-01 – native macOS app (SwiftUI)

Development history of the native Mac app before the first tagged release:

- Report evaluation against **target false alarm rates** (tables “Traffic incident detection inside tunnels /
  outdoors”), selectable camera type (AI / xml2), camera name, sensor (visual / thermal), installation
  (tunnel / outdoor) and editable targets.
- **Alarm validation**: rate videos with the keys T / F / S, unrated videos play one after another, undo (⌘Z).
- Report with false alarm rate per event type and per camera, charts, **Excel export with formulas** and PDF export.
- Languages English, German and French; localized user guide.
- Explorer with “true alarm” / “false alarm” tiles, drag & drop, multiple selection, sorting by event date.
- Video player with frame stepping, ±5 s, playback speed and loop.
- Sorting of Cascade event report ZIP files by event type; app icon; numbered workflow buttons in the header.

[Unreleased]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.1.0...HEAD
[3.1.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/tag/v3.0.0
