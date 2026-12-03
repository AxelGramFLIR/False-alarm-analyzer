# Changelog

All notable changes to **False alarm analyzer** are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH` – major for incompatible changes,
minor for new features, patch for bug fixes.

New entries go under **Unreleased**. `scripts/release.sh` turns that section into the next version
(see [README](README.md#releasing-a-new-version)).

## [Unreleased]

## [3.8.0] - 2026-12-03

### Changed
- **New user guide**: table of contents on the left, one chapter at a time (quick start, ZIP, explorer, rating, player,
  report, targets, PDF & Excel, Project Report, settings, shortcuts, tips), short bullet points with buttons and keys
  shown like in the app, collapsible “More details”, a screenshot in every chapter (EN / DE / FR) and ← / → navigation.
  Screenshots are generated from demo data with `electron/scripts/guide-screenshots.sh`.
- Report export area reorganised into three cards – **Short report (PDF)** (preview / save, options per camera and comments),
  **Project Report (PDF)** and **Excel table** (own option for the sheet “Cameras”). The Project Report has its own
  block “False Alarms per Camera”.
- **Preview for every document**: short report, Project Report (with the contents last entered in its dialog) and
  Excel table (all sheets as tabs in a preview window).

### Added
- **Selectable letterhead** (Settings → Letterhead): *Teledyne FLIR* (logo, address, header / footer, green) or
  *Goldfunk* (logo, gold accent colour, no address / header / footer text) – for the PDF report and the Project Report.
- **Project Report** (separate button in the report): extended English report in the Teledyne FLIR design with
  switchable content blocks taken from the “Analysis of AID Alerts and Technical Alarms” report – project info boxes,
  document info table, automatic table of contents with page numbers, document purpose, automatic revision history,
  reference documents (incl. target rates), analysis procedure, equipment covered, period details, detailed AID alert
  summary table, false alerts with Cause / Action and still images, technical alarm table, technical actions, missed
  detections, summary for the full reporting period (history of all exports per project) and appendix.
  Fields are saved per folder (`report2.json`), revisions and history per project name.
- Camera button in the comment bar: saves the current video frame as still image for the report (`.report_images`).

## [3.7.0] - 2026-12-03

### Added
- **Comment per video with “Cause” and “Action”**: two fields below the video, saved automatically, with suggestions
  from earlier entries. Commented videos show a speech bubble icon (tooltip with the comment); the comment follows the
  video when it is rated, moved or the action is undone (stored in `video_flags.json`).
- Report: new tab **“Comments”**, Excel sheet **“Comments”** (video, event type, rating, camera, cause, action,
  bad weather) and check boxes **“Comments in PDF: Cause / Action”** for an optional comment list in the PDF.

## [3.6.0] - 2026-12-03

### Added
- **Dark mode**: Settings → Appearance or View → Appearance with *System* (follows the OS), *Light* and *Dark*.
  Also applies to the native menus and dialogs; the PDF report always stays light.
- **PDF Preview** button in the report: shows the PDF exactly as exported, without saving it (in an app window with
  zoom, page thumbnails, print and download).

## [3.5.0] - 2026-12-03

### Added
- **Author name in the PDF letterhead** (bold, above the company address). Set under Settings → “Name in report”;
  on macOS it is prefilled with the name of the user account.

### Changed
- The folder path is no longer printed in the PDF report.

## [3.4.0] - 2026-12-03

### Changed
- **PDF report in the Teledyne FLIR corporate design** (like the Word template “Report_Vorlage”): FLIR logo, company
  address, green rule, green title, grey info boxes with green top line, header “FLIR Intelligent Transportation
  Systems” and footer “Teledyne Confidential; Commercially Sensitive Business Data” with page number on every page.

## [3.3.0] - 2026-12-03

### Added
- **Bad weather mark per video**: key **W** (configurable), button “Bad weather” below the video or context menu.
  Marked videos show a cloud icon; the mark follows the video when it is rated, moved or the action is undone
  (stored in `video_flags.json` in the sorted folder).
- Report: check box **“Include videos with bad weather in the calculation”** – without it, marked videos are left out
  of all counts, rates and evaluations (UI, Excel and PDF). The number of bad-weather videos is shown in the report.

## [3.2.0] - 2026-12-02

### Added
- **Settings** (gear button in the header, ⌘, / Ctrl+,): language and **configurable keyboard shortcuts** –
  click a shortcut and press the new keys, reset single shortcuts or all of them. Conflicts are resolved
  automatically, menu shortcuts require a modifier key.
- **Validation bar below the video player**: buttons *True alarm*, *False alarm* and *Skip* (with their keys)
  plus the progress “x of y rated”. Without a selected video, *Next unrated video* starts the validation.

### Changed
- “Analyze ZIP File…” moved from the header to the top of the explorer (with progress while sorting).
- The header now only contains *Report…* on the left and language / settings / guide on the right.
- The separate “Alarm Validation” mode (② button, orange bar, ⌘R / Ctrl+R, start/stop) was removed –
  rating with T / F / S or the new buttons works at any time.
- User guide and README updated.
- The native SwiftUI Mac app was not updated and stays at feature level 3.1.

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

[Unreleased]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.8.0...HEAD
[3.8.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.7.0...v3.8.0
[3.7.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.6.0...v3.7.0
[3.6.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.5.0...v3.6.0
[3.5.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.4.0...v3.5.0
[3.4.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.3.0...v3.4.0
[3.3.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.2.0...v3.3.0
[3.2.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.1.0...v3.2.0
[3.1.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/compare/v3.0.0...v3.1.0
[3.0.0]: https://github.com/AxelGramFLIR/False-alarm-analyzer/releases/tag/v3.0.0
