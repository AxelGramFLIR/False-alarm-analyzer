# False alarm analyzer

Sorts the videos of a traffic incident detection event report (ZIP with `index.html`) by event type, lets you
validate every video as **true alarm** or **false alarm**, and calculates the **false alarm rate** per event type
and camera – evaluated against the target values of the specification, with Excel and PDF export.
Available in English, German and French.

| Folder | Content |
|---|---|
| [`electron/`](electron) | **Windows + macOS app** (Electron). Same features as the Mac app. |
| repository root (`*.swift`, `build.sh`) | Native macOS app (SwiftUI) |

## Windows + macOS app (Electron)

### Download
Every push to `main` builds the installers with GitHub Actions (**Actions → latest run → Artifacts**).
Pushing a tag like `v3.0.0` additionally creates a GitHub Release with all files.

| File | Platform |
|---|---|
| `False-alarm-analyzer-<version>-Setup.exe` | Windows installer (start menu + desktop shortcut) |
| `False-alarm-analyzer-<version>-portable.exe` | Windows, runs without installation |
| `False-alarm-analyzer-<version>-mac-arm64.dmg` | macOS, Apple Silicon |
| `False-alarm-analyzer-<version>-mac-x64.dmg` | macOS, Intel |

The app is not code-signed. **Windows:** SmartScreen → “More info” → “Run anyway”.
**macOS:** right-click the app → “Open” on the first start.

### Develop / build locally
```bash
cd electron
npm install
npm start            # run the app
npm test             # cross-platform tests (sorting, rating, undo, report, Excel)
npm run dist:mac     # → dist/*.dmg, *.zip
npm run dist:win     # → dist/*Setup.exe, *portable.exe (also works on macOS)
```

### Keyboard shortcuts
| Action | macOS | Windows |
|---|---|---|
| Analyze ZIP file | ⌘O | Ctrl+O |
| Alarm validation start / stop | ⌘R | Ctrl+R |
| Report | ⌘E | Ctrl+E |
| Undo | ⌘Z | Ctrl+Z |
| Mark true / false alarm, skip | T / F / S | T / F / S |
| Play / pause · frame · ±5 s | Space · , / . · J / L | Space · , / . · J / L |
| Multiple selection | ⌘-click / ⇧-click | Ctrl-click / Shift-click |
| Show log | ⇧⌘L | Ctrl+Shift+L |
| User guide | ⌘? | F1 |

Logs: `~/.video_sorter_logs` (Windows: `C:\Users\<name>\.video_sorter_logs`), Help → Open Debug Logs.

### Structure
```
electron/src/main/      main process: window, menus, sorting (sorter.js), file operations, report, Excel
electron/src/renderer/  user interface
electron/src/shared/    translations, target values, user guide (shared by both processes)
electron/test/          tests (run in CI on Windows and macOS)
```

## Native macOS app (SwiftUI)
```bash
./build.sh   # builds and installs /Applications/False alarm analyzer.app
```
