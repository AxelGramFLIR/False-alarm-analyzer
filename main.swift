import SwiftUI
import AppKit
import UniformTypeIdentifiers
import AVKit
import Charts

// MARK: - App

@main
struct FalseAlarmAnalyserApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) var appDelegate
    @StateObject private var app = AppState()

    var body: some Scene {
        WindowGroup("False alarm analyzer") {
            ContentView(app: app)
                .id(app.language)
                .preferredColorScheme(.light)
                .frame(minWidth: 960, minHeight: 680)
        }
        .defaultSize(width: 1400, height: 860)
        .windowResizability(.contentMinSize)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button(tr("Analyze ZIP File…")) { app.showSorter = true }
                    .keyboardShortcut("o", modifiers: [.command])
                Button(tr("Report (Excel)…")) { app.openReport() }
                    .keyboardShortcut("e", modifiers: [.command])
            }
            CommandGroup(replacing: .undoRedo) {
                Button(app.undoLabel.map { tr("Undo %@", $0) } ?? tr("Undo")) { app.undo() }
                    .keyboardShortcut("z", modifiers: [.command])
                    .disabled(app.undoStack.isEmpty)
            }
            CommandMenu(tr("Validation")) {
                Button(app.ratingMode ? tr("Stop Alarm Validation") : tr("Start Alarm Validation")) { app.toggleRatingMode() }
                    .keyboardShortcut("r", modifiers: [.command])
                Divider()
                Button(tr("Mark as True Alarm (T)")) { app.rateCurrent(asTrue: true) }
                Button(tr("Mark as False Alarm (F)")) { app.rateCurrent(asTrue: false) }
                Button(tr("Skip (S)")) { app.skipCurrent() }
            }
            CommandGroup(after: .sidebar) {
                Picker(tr("Language"), selection: $app.language) {
                    ForEach(AppLanguage.allCases) { Text($0.name).tag($0) }
                }
                Divider()
                Toggle(tr("Show Log"), isOn: $app.showLog)
                    .keyboardShortcut("l", modifiers: [.command, .shift])
            }
            CommandGroup(replacing: .help) {
                Button(tr("False alarm analyzer Guide")) { app.showGuide = true }
                    .keyboardShortcut("?", modifiers: [.command])
                Divider()
                Button(tr("Open Debug Logs")) { app.sorter.openLogs() }
            }
        }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named: .aqua)
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

// MARK: - Logger

final class FileLogger {
    let logDir: URL
    let logFile: URL
    private let queue = DispatchQueue(label: "logger")

    init() {
        logDir = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".video_sorter_logs")
        try? FileManager.default.createDirectory(at: logDir, withIntermediateDirectories: true)
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd_HH-mm-ss"
        logFile = logDir.appendingPathComponent("false_alarm_analyzer_\(f.string(from: Date())).log")
        FileManager.default.createFile(atPath: logFile.path, contents: nil)
        write("=== FALSE ALARM ANALYSER - SESSION STARTED ===")
        write("macOS \(ProcessInfo.processInfo.operatingSystemVersionString)")
    }

    func write(_ message: String) {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        let line = "[\(f.string(from: Date()))] \(message)\n"
        queue.async { [logFile] in
            guard let h = try? FileHandle(forWritingTo: logFile) else { return }
            h.seekToEndOfFile()
            h.write(line.data(using: .utf8)!)
            try? h.close()
        }
    }
}

// MARK: - Sorting logic

struct SortError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

struct VideoEvent {
    let type: String
    let video: String
    let start: Date?
    let source: String
}

/// Event report formats: Cascade (index.html in the ZIP root, MP4) and FLUX (report/index.html, AVI).
enum ReportFormat: String, CaseIterable, Identifiable {
    case cascade, flux
    var id: String { rawValue }
    var title: String { self == .cascade ? "Cascade" : "FLUX" }
    var hint: String {
        self == .flux ? tr("FLUX: report/index.html, AVI videos are converted to MP4")
                      : tr("Cascade: index.html in the ZIP, MP4 videos")
    }
}

final class Sorter {
    let zip: URL
    let output: URL
    let format: ReportFormat
    let log: (String) -> Void
    let progress: (Double, String) -> Void

    init(zip: URL, output: URL, format: ReportFormat = .cascade,
         log: @escaping (String) -> Void, progress: @escaping (Double, String) -> Void) {
        self.zip = zip
        self.output = output
        self.format = format
        self.log = log
        self.progress = progress
    }

    /// ffmpeg bundled in the app (copied by build.sh) – used to remux FLUX AVI files to MP4.
    static var ffmpegURL: URL? {
        if let u = Bundle.main.url(forResource: "ffmpeg", withExtension: nil),
           FileManager.default.isExecutableFile(atPath: u.path) { return u }
        return nil
    }

    private static func isJunk(_ name: String) -> Bool {
        name.split(separator: "/").contains { $0 == "__MACOSX" || $0.hasPrefix("._") }
    }

    private static func indexEntry(_ entries: [String], _ format: ReportFormat) -> String? {
        entries.filter { e in
            let l = e.lowercased()
            return format == .flux ? (l == "report/index.html" || l.hasSuffix("/report/index.html"))
                                   : (l as NSString).lastPathComponent == "index.html"
        }
        .min(by: { $0.components(separatedBy: "/").count < $1.components(separatedBy: "/").count })
    }

    /// "a/report/../videos/x.avi" -> "a/videos/x.avi"
    private static func resolve(_ dir: String, _ href: String) -> String {
        var parts = dir.isEmpty ? [] : dir.split(separator: "/").map(String.init)
        for p in href.split(separator: "/").map(String.init) {
            if p == ".." { if !parts.isEmpty { parts.removeLast() } } else if p != "." && !p.isEmpty { parts.append(p) }
        }
        return parts.joined(separator: "/")
    }

    private func remux(_ src: URL, _ dest: URL, ffmpeg: URL) -> Bool {
        let p = Process()
        p.executableURL = ffmpeg
        p.arguments = ["-y", "-loglevel", "error", "-fflags", "+genpts", "-i", src.path, "-c", "copy", "-movflags", "+faststart", dest.path]
        p.standardOutput = FileHandle.nullDevice
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return false }
        p.waitUntilExit()
        return p.terminationStatus == 0
    }

    /// Returns (folder, count) summary.
    func run() throws -> [(String, Int)] {
        let fm = FileManager.default

        progress(0.02, tr("Reading ZIP contents…"))
        log(tr("📦 Reading ZIP contents…"))
        let listing = try runUnzip(["-Z1", zip.path])
        let entries = String(decoding: listing, as: UTF8.self)
            .split(separator: "\n").map(String.init).filter { !Sorter.isJunk($0) }
        let entrySet = Set(entries)
        let other: ReportFormat = format == .flux ? .cascade : .flux
        let wrongFormat = SortError(message: tr("This does not look like a %@ report. Try “%@” in step 1.", format.title, other.title))

        guard let indexEntry = Sorter.indexEntry(entries, format) else {
            if Sorter.indexEntry(entries, other) != nil { throw wrongFormat }
            throw SortError(message: tr("index.html was not found in the ZIP file."))
        }
        let htmlDir = (indexEntry as NSString).deletingLastPathComponent

        progress(0.06, tr("Reading index.html…"))
        log(tr("📄 Reading %@…", indexEntry))
        let htmlData = try runUnzip(["-p", zip.path, Sorter.escapePattern(indexEntry)])
        let html = String(data: htmlData, encoding: .utf8) ?? String(decoding: htmlData, as: UTF8.self)

        let events = format == .flux ? Sorter.extractFluxEvents(html) : Sorter.extractEvents(html)
        log(tr("✅ Found %@ events with video", "\(events.count)"))
        let dated = events.filter { $0.start != nil }.count
        if dated < events.count { log(tr("⚠️ Could not read start time for %@ events", "\(events.count - dated)")) }
        if events.isEmpty {
            let looksOther = format == .flux ? !Sorter.extractEvents(html).isEmpty : Sorter.indexEntry(entries, .flux) != nil
            throw looksOther ? wrongFormat : SortError(message: tr("No events with videos found in index.html."))
        }
        let ffmpeg = Sorter.ffmpegURL
        if ffmpeg == nil && events.contains(where: { !$0.video.lowercased().hasSuffix(".mp4") }) {
            log(tr("⚠️ ffmpeg not available – AVI videos are kept and cannot be played in the app"))
        }
        var fileNames: [Int: String] = [:]

        if fm.fileExists(atPath: output.path) {
            log(tr("♻️ Moving existing sorted_videos folder to the Trash"))
            try fm.trashItem(at: output, resultingItemURL: nil)
        }
        try fm.createDirectory(at: output, withIntermediateDirectories: true)

        var counts: [String: Int] = [:]
        var order: [String] = []
        for (i, ev) in events.enumerated() {
            let folderName = Sorter.folderName(ev.type)
            if counts[folderName] == nil { order.append(folderName); counts[folderName] = 0 }
            let folder = output.appendingPathComponent(folderName)
            try fm.createDirectory(at: folder.appendingPathComponent(trueAlarmFolder), withIntermediateDirectories: true)
            try fm.createDirectory(at: folder.appendingPathComponent(falseAlarmFolder), withIntermediateDirectories: true)

            let entry = Sorter.resolve(htmlDir, ev.video)
            var fileName = (entry as NSString).lastPathComponent
            progress(0.1 + 0.9 * Double(i) / Double(events.count),
                     tr("Copying video %@ of %@: %@", "\(i + 1)", "\(events.count)", fileName))

            guard entrySet.contains(entry) else {
                log(tr("⚠️ Not found in ZIP: %@", entry))
                continue
            }
            var dest = folder.appendingPathComponent(fileName)
            fm.createFile(atPath: dest.path, contents: nil)
            let handle = try FileHandle(forWritingTo: dest)
            defer { try? handle.close() }
            _ = try runUnzip(["-p", zip.path, Sorter.escapePattern(entry)], stdout: handle)
            try? handle.close()
            if let ffmpeg = ffmpeg, (fileName as NSString).pathExtension.lowercased() != "mp4" {
                // AVI (FLUX) -> MP4 without re-encoding, so the player can show it
                let mp4 = dest.deletingPathExtension().appendingPathExtension("mp4")
                if remux(dest, mp4, ffmpeg: ffmpeg) {
                    try? fm.removeItem(at: dest)
                    dest = mp4
                    fileName = mp4.lastPathComponent
                } else {
                    try? fm.removeItem(at: mp4)
                    log(tr("⚠️ Could not convert %@ to MP4: %@", fileName, "ffmpeg"))
                }
            }
            fileNames[i] = fileName
            if let start = ev.start {
                // Ereignis-Startzeit als Dateidatum -> Explorer kann nach Ereigniszeit sortieren
                try? fm.setAttributes([.modificationDate: start, .creationDate: start], ofItemAtPath: dest.path)
            }
            counts[folderName, default: 0] += 1
        }

        writeReportInfo(events, fileNames: fileNames)
        progress(1.0, tr("Done!"))
        return order.map { ($0, counts[$0] ?? 0) }
    }

    /// Metadaten für die Auswertung (Kameras, Zeitraum) neben die sortierten Videos legen.
    private func writeReportInfo(_ events: [VideoEvent], fileNames: [Int: String]) {
        let iso = ISO8601DateFormatter()
        let dates = events.compactMap { $0.start }
        var info: [String: Any] = [
            "zip": zip.lastPathComponent,
            "format": format.rawValue,
            "events": events.count,
            "sources": Array(Set(events.map { $0.source }.filter { !$0.isEmpty })).sorted(),
        ]
        if let first = dates.min(), let last = dates.max() {
            info["first"] = iso.string(from: first)
            info["last"] = iso.string(from: last)
        }
        var videos: [String: [String: String]] = [:]
        for (i, ev) in events.enumerated() {
            var v = ["source": ev.source, "type": ev.type]
            if let d = ev.start { v["start"] = iso.string(from: d) }
            videos[fileNames[i] ?? (ev.video as NSString).lastPathComponent] = v
        }
        info["videos"] = videos
        if let data = try? JSONSerialization.data(withJSONObject: info, options: [.prettyPrinted, .sortedKeys]) {
            try? data.write(to: output.appendingPathComponent(reportInfoFile))
        }
    }

    @discardableResult
    private func runUnzip(_ args: [String], stdout: FileHandle? = nil) throws -> Data {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
        p.arguments = args
        p.standardError = FileHandle.nullDevice
        var data = Data()
        if let stdout = stdout {
            p.standardOutput = stdout
            try p.run()
        } else {
            let pipe = Pipe()
            p.standardOutput = pipe
            try p.run()
            data = pipe.fileHandleForReading.readDataToEndOfFile()
        }
        p.waitUntilExit()
        // unzip: 0 = ok, 1 = warnings only
        guard p.terminationStatus <= 1 else {
            throw SortError(message: "unzip failed (code \(p.terminationStatus)) for: \(args.last ?? "")")
        }
        return data
    }

    // unzip treats arguments as wildcard patterns
    static func escapePattern(_ s: String) -> String {
        s.replacingOccurrences(of: "[", with: "[[]")
            .replacingOccurrences(of: "*", with: "[*]")
            .replacingOccurrences(of: "?", with: "[?]")
    }

    static func folderName(_ type: String) -> String {
        let cleaned = type
            .replacingOccurrences(of: " ", with: "_")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: ":", with: "_")
        return cleaned.isEmpty ? tr("Unknown") : cleaned
    }

    static func stripTags(_ s: String) -> String {
        var t = s.replacingOccurrences(of: "<[^>]+>", with: "", options: .regularExpression)
        for (k, v) in ["&amp;": "&", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&#39;": "'"] {
            t = t.replacingOccurrences(of: k, with: v)
        }
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Parses e.g. "19 Nov. 2026 um 14:28:44" (German) or "19 Nov 2026 at 14:28:44" (English).
    /// Parses "19 Nov. 2026 um 14:28:44" (Cascade, German), "19 Nov 2026 at 14:28:44" (English)
    /// or "November 25, 2026 1:43:08 PM" (FLUX).
    static func parseEventDate(_ text: String) -> Date? {
        let t = text.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
        let ns = t as NSString
        let months = ["jan": 1, "feb": 2, "mär": 3, "mae": 3, "mar": 3, "apr": 4, "mai": 5, "may": 5,
                      "jun": 6, "jul": 7, "aug": 8, "sep": 9, "okt": 10, "oct": 10, "nov": 11, "dez": 12, "dec": 12]
        func month(_ s: String?) -> Int? { s.flatMap { months[String($0.lowercased().prefix(3))] } }
        func match(_ pattern: String) -> ((Int) -> String?)? {
            let re = try! NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
            guard let m = re.firstMatch(in: t, range: NSRange(location: 0, length: ns.length)) else { return nil }
            return { i in
                let r = m.range(at: i)
                return r.location == NSNotFound ? nil : ns.substring(with: r)
            }
        }
        var c = DateComponents()
        if let g = match("(\\d{1,2})\\.?\\s+([A-Za-zÄäÖöÜü]+)\\.?,?\\s+(\\d{4}),?\\s+(?:um|at)?\\s*(\\d{1,2}):(\\d{2})(?::(\\d{2}))?"),
           let mo = month(g(2)) {
            c.day = Int(g(1) ?? ""); c.month = mo; c.year = Int(g(3) ?? "")
            c.hour = Int(g(4) ?? ""); c.minute = Int(g(5) ?? ""); c.second = Int(g(6) ?? "0")
        } else if let g = match("([A-Za-z]+)\\.?\\s+(\\d{1,2}),?\\s+(\\d{4}),?\\s+(?:at\\s+)?(\\d{1,2}):(\\d{2})(?::(\\d{2}))?\\s*(AM|PM)?"),
                  let mo = month(g(1)) {
            var h = Int(g(4) ?? "") ?? 0
            if let ap = g(7)?.uppercased() {
                if ap == "PM" && h < 12 { h += 12 }
                if ap == "AM" && h == 12 { h = 0 }
            }
            c.day = Int(g(2) ?? ""); c.month = mo; c.year = Int(g(3) ?? "")
            c.hour = h; c.minute = Int(g(5) ?? ""); c.second = Int(g(6) ?? "0")
        } else {
            return nil
        }
        return Calendar(identifier: .gregorian).date(from: c)
    }

    /// FLUX: Start time | End time | Event source | Type | Description | Image | Image sequence.
    /// "539 - ConfigurationName = Default, Spur = 1" -> camera "539".
    static func extractFluxEvents(_ html: String) -> [VideoEvent] {
        let ns = html as NSString
        let rowRe = try! NSRegularExpression(pattern: "<tr[^>]*>(.*?)</tr>", options: [.dotMatchesLineSeparators, .caseInsensitive])
        let cellRe = try! NSRegularExpression(pattern: "<td[^>]*>(.*?)</td>", options: [.dotMatchesLineSeparators, .caseInsensitive])
        let hrefRe = try! NSRegularExpression(pattern: "href=[\"']([^\"']*videos/[^\"']+\\.(?:avi|mp4|mov|m4v|mkv))[\"']",
                                              options: [.caseInsensitive])
        var events: [VideoEvent] = []
        for row in rowRe.matches(in: html, range: NSRange(location: 0, length: ns.length)) {
            let rowStr = ns.substring(with: row.range(at: 1)) as NSString
            let cells = cellRe.matches(in: rowStr as String, range: NSRange(location: 0, length: rowStr.length))
                .map { rowStr.substring(with: $0.range(at: 1)) }
            guard cells.count >= 7 else { continue }
            let type = stripTags(cells[3])
            let c6 = cells[6] as NSString
            guard !type.isEmpty, let m = hrefRe.firstMatch(in: cells[6], range: NSRange(location: 0, length: c6.length)) else { continue }
            let source = stripTags(cells[2]).components(separatedBy: " - ").first?.trimmingCharacters(in: .whitespaces) ?? ""
            events.append(VideoEvent(type: type, video: c6.substring(with: m.range(at: 1)),
                                     start: parseEventDate(stripTags(cells[0])), source: source))
        }
        return events
    }

    static func extractEvents(_ html: String) -> [VideoEvent] {
        let ns = html as NSString
        let rowRe = try! NSRegularExpression(pattern: "<tr[^>]*>(.*?)</tr>", options: [.dotMatchesLineSeparators, .caseInsensitive])
        let cellRe = try! NSRegularExpression(pattern: "<td[^>]*>(.*?)</td>", options: [.dotMatchesLineSeparators, .caseInsensitive])
        let hrefRe = try! NSRegularExpression(pattern: "href=[\"'](videos/[^\"']+\\.mp4)[\"']", options: [.caseInsensitive])

        var events: [VideoEvent] = []
        for row in rowRe.matches(in: html, range: NSRange(location: 0, length: ns.length)) {
            let rowStr = ns.substring(with: row.range(at: 1)) as NSString
            let cells = cellRe.matches(in: rowStr as String, range: NSRange(location: 0, length: rowStr.length))
                .map { rowStr.substring(with: $0.range(at: 1)) }
            guard cells.count >= 10 else { continue }
            let type = stripTags(cells[4])
            let cell9 = cells[9] as NSString
            guard !type.isEmpty,
                  let m = hrefRe.firstMatch(in: cells[9], range: NSRange(location: 0, length: cell9.length))
            else { continue }
            events.append(VideoEvent(type: type, video: cell9.substring(with: m.range(at: 1)),
                                     start: parseEventDate(stripTags(cells[0])),
                                     source: stripTags(cells[3])))
        }
        return events
    }
}

// MARK: - View model

final class SorterModel: ObservableObject {
    @Published var zipURL: URL?
    @Published var outputURL: URL?
    @Published var format: ReportFormat = ReportFormat(rawValue: UserDefaults.standard.string(forKey: "reportFormat") ?? "") ?? .cascade {
        didSet { UserDefaults.standard.set(format.rawValue, forKey: "reportFormat") }
    }
    @Published var progress: Double = 0
    @Published var statusText = tr("Ready")
    @Published var logLines: [String] = []
    @Published var isRunning = false
    @Published var resultURL: URL?
    @Published var alert: AlertInfo?
    @Published var lastSummary: String?

    struct AlertInfo: Identifiable {
        let id = UUID()
        let title: String
        let message: String
    }

    let logger = FileLogger()

    var effectiveOutputBase: URL? { outputURL ?? zipURL?.deletingLastPathComponent() }

    func addLog(_ line: String) {
        logger.write("[UI] \(line)")
        logLines.append(line)
    }

    func pickZip() {
        logger.write("[ACTION] pickZip")
        let panel = NSOpenPanel()
        panel.title = tr("Choose the event report ZIP file")
        panel.allowedContentTypes = [.zip]
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        if panel.runModal() == .OK, let url = panel.url {
            zipURL = url
            resultURL = nil
            progress = 0
            statusText = tr("Ready")
            addLog(tr("✅ ZIP file selected: %@", url.lastPathComponent))
        }
    }

    func pickOutput() {
        logger.write("[ACTION] pickOutput")
        let panel = NSOpenPanel()
        panel.title = tr("Choose destination folder")
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.canCreateDirectories = true
        panel.allowsMultipleSelection = false
        panel.directoryURL = effectiveOutputBase
        if panel.runModal() == .OK, let url = panel.url {
            outputURL = url
            addLog(tr("✅ Destination folder selected: %@", url.path))
        }
    }

    func start() {
        guard let zip = zipURL, let base = effectiveOutputBase, !isRunning else { return }
        let output = base.appendingPathComponent("sorted_videos")
        isRunning = true
        resultURL = nil
        progress = 0
        addLog(tr("🚀 Starting sort…"))
        logger.write("[PROCESS] zip=\(zip.path) output=\(output.path)")

        logger.write("[PROCESS] format=\(format.rawValue) ffmpeg=\(Sorter.ffmpegURL?.path ?? "none")")
        let sorter = Sorter(
            zip: zip,
            output: output,
            format: format,
            log: { [weak self] line in DispatchQueue.main.async { self?.addLog(line) } },
            progress: { [weak self] value, text in
                DispatchQueue.main.async {
                    self?.progress = value
                    self?.statusText = text
                }
            }
        )

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            do {
                let summary = try sorter.run()
                let total = summary.reduce(0) { $0 + $1.1 }
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    self.addLog(tr("✨ Done! Sorted %@ videos:", "\(total)"))
                    for (name, count) in summary { self.addLog("   • \(name): \(count)") }
                    self.addLog("📁 \(output.path)")
                    self.lastSummary = tr("Sorted %@ videos into %@ folders", "\(total)", "\(summary.count)")
                    self.resultURL = output
                    self.isRunning = false
                }
            } catch {
                DispatchQueue.main.async {
                    guard let self = self else { return }
                    self.logger.write("[ERROR] \(error)")
                    self.addLog(tr("❌ Error: %@", error.localizedDescription))
                    self.statusText = tr("Error")
                    self.isRunning = false
                    self.alert = AlertInfo(title: tr("Error"), message: error.localizedDescription)
                }
            }
        }
    }

    func openResult() {
        if let url = resultURL { NSWorkspace.shared.open(url) }
    }

    func openLogs() {
        logger.write("[ACTION] openLogs")
        NSWorkspace.shared.activateFileViewerSelecting([logger.logFile])
    }
}

// MARK: - Views

let accent = Color(red: 0.0, green: 0.42, blue: 0.85)

struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white)
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.black.opacity(0.06)))
            .shadow(color: .black.opacity(0.05), radius: 6, y: 2)
    }
}

struct StepRow: View {
    let number: Int
    let icon: String
    let title: String
    let value: String
    let detail: String?
    let done: Bool
    let buttonTitle: String
    let disabled: Bool
    let action: () -> Void

    var body: some View {
        Card {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(done ? Color.green.opacity(0.15) : accent.opacity(0.12))
                    Image(systemName: done ? "checkmark" : icon)
                        .font(.system(size: 18, weight: .semibold))
                        .foregroundStyle(done ? Color.green : accent)
                }
                .frame(width: 44, height: 44)

                VStack(alignment: .leading, spacing: 3) {
                    Text(tr("Step %@ · %@", "\(number)", title))
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(value)
                        .font(.body.weight(.medium))
                        .foregroundStyle(.primary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                    if let detail = detail {
                        Text(detail)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                }
                Spacer()
                Button(buttonTitle, action: action)
                    .controlSize(.large)
                    .disabled(disabled)
            }
        }
    }
}

struct ContentView: View {
    @ObservedObject var app: AppState

    var body: some View {
        VStack(spacing: 0) {
            header
            if app.ratingMode {
                RatingBar(app: app)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
            HStack(alignment: .top, spacing: 16) {
                ExplorerTile(app: app, tree: app.explorer)
                    .frame(width: 290)
                if let cat = app.category, let t = app.trueTree, let f = app.falseTree {
                    ClassifyColumn(app: app, category: cat, trueTree: t, falseTree: f)
                        .frame(width: 260)
                        .transition(.move(edge: .leading).combined(with: .opacity))
                }
                PlayerTile(playerModel: app.player)
                    .frame(minWidth: 360)
            }
            .padding(20)
            .animation(.easeInOut(duration: 0.25), value: app.category)
        }
        .animation(.easeInOut(duration: 0.25), value: app.ratingMode)
        .background(Color(red: 0.95, green: 0.96, blue: 0.98))
        .overlay(alignment: .top) {
            if let banner = app.banner {
                Text(banner)
                    .font(.callout.weight(.medium))
                    .padding(.horizontal, 16)
                    .padding(.vertical, 9)
                    .background(Capsule().fill(Color.white))
                    .overlay(Capsule().stroke(Color.green.opacity(0.5)))
                    .shadow(color: .black.opacity(0.12), radius: 8, y: 3)
                    .padding(.top, 92)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .onTapGesture { app.banner = nil }
            }
        }
        .animation(.easeInOut(duration: 0.3), value: app.banner)
        .sheet(item: $app.activeSheet, onDismiss: { app.sheetDidDismiss() }) { sheet in
            switch sheet {
            case .sorter: SorterSheet(app: app)
            case .report: ReportSheet(app: app, report: app.report)
            case .guide: GuideSheet(app: app)
            }
        }
        .alert(item: $app.alert) { info in
            Alert(title: Text(info.title), message: Text(info.message), dismissButton: .default(Text("OK")))
        }
    }

    private var header: some View {
        HStack(spacing: 14) {
            Image(systemName: "film.stack")
                .font(.system(size: 30, weight: .semibold))
            VStack(alignment: .leading, spacing: 2) {
                Text("False alarm analyzer")
                    .font(.system(size: 24, weight: .bold))
                Text(tr("Sort, browse and rate event videos"))
                    .font(.subheadline)
                    .opacity(0.85)
            }
            Rectangle().fill(Color.white.opacity(0.35)).frame(width: 1, height: 30)
                .padding(.horizontal, 10)
            AnalyzeStepButton(model: app.sorter, app: app)
            HeaderStepButton(step: 2, icon: app.ratingMode ? "stop.circle.fill" : "checklist",
                             title: app.ratingMode ? tr("Stop Validation") : tr("Alarm Validation"),
                             active: app.ratingMode,
                             help: tr("Review unrated videos one after another and classify them with T / F (⌘R)")) {
                app.toggleRatingMode()
            }
            HeaderStepButton(step: 3, icon: "tablecells", title: tr("Report…"), active: false,
                             help: tr("True/false summary and false alarm rate, Excel export (⌘E)")) {
                app.openReport()
            }
            Spacer()
            HeaderIconButton(icon: "globe", help: tr("Language")) {
                Picker(tr("Language"), selection: $app.language) {
                    ForEach(AppLanguage.allCases) { Text($0.name).tag($0) }
                }
                .pickerStyle(.inline)
            }
            Button { app.showGuide = true } label: {
                Image(systemName: "questionmark.circle")
                    .font(.system(size: 19, weight: .semibold))
                    .foregroundStyle(.white)
            }
            .buttonStyle(.plain)
            .help(tr("Open the user guide (⌘?)"))
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 24)
        .padding(.vertical, 20)
        .background(
            LinearGradient(colors: [Color(red: 0.0, green: 0.45, blue: 0.9), Color(red: 0.25, green: 0.3, blue: 0.85)],
                           startPoint: .leading, endPoint: .trailing)
        )
    }
}

struct RatingBar: View {
    @ObservedObject var app: AppState

    var body: some View {
        let _ = app.dataVersion
        let c = app.ratingCounts()
        HStack(spacing: 14) {
            Image(systemName: "checklist")
                .font(.title3)
                .foregroundStyle(.orange)
            Text(tr("Alarm validation")).font(.headline)
            ProgressView(value: c.total > 0 ? Double(c.rated) / Double(c.total) : 0)
                .tint(.green)
                .frame(width: 220)
            Text(tr("%@ of %@ rated", "\(c.rated)", "\(c.total)"))
                .font(.callout.monospacedDigit())
                .foregroundStyle(.secondary)
            Spacer()
            keyHint("T", tr("True alarm"))
            keyHint("F", tr("False alarm"))
            keyHint("S", tr("Skip"))
            keyHint("⌘Z", tr("Undo"))
            Button(tr("Exit")) { app.ratingMode = false }
                .controlSize(.small)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 10)
        .background(Color.orange.opacity(0.12))
        .overlay(Rectangle().fill(Color.orange.opacity(0.35)).frame(height: 1), alignment: .bottom)
    }

    private func keyHint(_ key: String, _ text: String) -> some View {
        HStack(spacing: 5) {
            Text(key)
                .font(.caption.weight(.bold).monospaced())
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(RoundedRectangle(cornerRadius: 4).fill(Color.white))
                .overlay(RoundedRectangle(cornerRadius: 4).stroke(Color.black.opacity(0.15)))
            Text(text).font(.caption)
        }
    }
}

/// Header button: opens tr("Analyze ZIP File") and shows progress
/// wenn das Fenster während der Sortierung geschlossen wurde.
/// Workflow button in the header: numbered step, outline capsule (filled when active).
struct HeaderStepButton: View {
    let step: Int
    let icon: String
    let title: String
    let active: Bool
    let help: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HeaderStepLabel(step: step, icon: icon, title: title, active: active)
        }
        .buttonStyle(.plain)
        .help(help)
    }
}

struct HeaderStepLabel: View {
    let step: Int
    let icon: String
    let title: String
    let active: Bool
    var showsProgress = false

    var body: some View {
        HStack(spacing: 8) {
            Text("\(step)")
                .font(.caption.weight(.bold))
                .foregroundStyle(active ? .white : accent)
                .frame(width: 18, height: 18)
                .background(Circle().fill(active ? accent : Color.white))
            if showsProgress {
                ProgressView().controlSize(.small)
            } else {
                Image(systemName: icon)
            }
            Text(title).monospacedDigit()
        }
        .font(.callout.weight(.semibold))
        .foregroundStyle(active ? accent : .white)
        .padding(.leading, 6)
        .padding(.trailing, 14)
        .padding(.vertical, 6)
        .background(Capsule().fill(active ? Color.white : Color.clear))
        .overlay(Capsule().stroke(Color.white.opacity(0.85), lineWidth: 1.5))
    }
}

/// Step 1: opens "Analyze ZIP File" and shows the progress while sorting.
/// Always present in the view tree because it also forwards the end of sorting to the app state.
struct AnalyzeStepButton: View {
    @ObservedObject var model: SorterModel
    @ObservedObject var app: AppState

    var body: some View {
        Button {
            app.showSorter = true
        } label: {
            HeaderStepLabel(step: 1, icon: "doc.zipper",
                            title: model.isRunning ? tr("Sorting… %@ %%", "\(Int(model.progress * 100))") : tr("Analyze ZIP File…"),
                            active: model.isRunning, showsProgress: model.isRunning)
        }
        .buttonStyle(.plain)
        .help(tr("Analyze an event report ZIP file (⌘O)"))
        .onChange(of: model.isRunning) { running in
            if running { app.closeCategory() }
        }
        .onChange(of: model.resultURL) { url in
            if let url = url { app.finishSorting(url, summary: model.lastSummary) }
        }
    }
}

/// Small icon-only dropdown in the header (used for the language).
struct HeaderIconButton<Content: View>: View {
    let icon: String
    let help: String
    @ViewBuilder let content: Content

    var body: some View {
        Menu {
            content
        } label: {
            HStack(spacing: 4) {
                Image(systemName: icon)
                Text(currentLanguage.rawValue.uppercased())
            }
            .font(.callout.weight(.semibold))
            .foregroundStyle(.white)
        }
        .menuStyle(.borderlessButton)
        .menuIndicator(.hidden)
        .fixedSize()
        .help(help)
    }
}

struct SorterSheet: View {
    @ObservedObject var app: AppState

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack {
                Image(systemName: "doc.zipper")
                    .font(.title2)
                    .foregroundStyle(accent)
                Text(tr("Analyze ZIP File"))
                    .font(.title2.weight(.bold))
                Spacer()
                Button(tr("Close")) { app.showSorter = false }
                    .keyboardShortcut(.cancelAction)
            }
            SorterColumn(model: app.sorter, app: app)
            Text(tr("This window closes automatically when sorting is done. Sorting keeps running if you close it earlier."))
                .font(.caption)
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(22)
        .frame(width: 500)
        .background(Color(red: 0.95, green: 0.96, blue: 0.98))
        .preferredColorScheme(.light)
    }
}

struct SorterColumn: View {
    @ObservedObject var model: SorterModel
    @ObservedObject var app: AppState

    var body: some View {
        VStack(spacing: 14) {
            Card {
                VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 12) {
                    Text(tr("Report format")).foregroundStyle(.secondary)
                    Picker("", selection: $model.format) {
                        ForEach(ReportFormat.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                    .frame(width: 170)
                    .disabled(model.isRunning)
                    Spacer(minLength: 0)
                }
                Text(model.format.hint)
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .padding(.top, 4)
                }
            }
            StepRow(
                number: 1, icon: "doc.zipper", title: tr("ZIP file"),
                value: model.zipURL?.lastPathComponent ?? tr("No file selected"),
                detail: model.zipURL.map { "\($0.deletingLastPathComponent().path) · \(fileSize($0))" },
                done: model.zipURL != nil,
                buttonTitle: tr("Choose…"), disabled: model.isRunning,
                action: model.pickZip
            )
            StepRow(
                number: 2, icon: "folder", title: tr("Destination"),
                value: model.outputURL?.lastPathComponent ?? tr("Default: next to the ZIP file"),
                detail: model.effectiveOutputBase.map { tr("Saves to: %@", $0.appendingPathComponent("sorted_videos").path) },
                done: model.outputURL != nil,
                buttonTitle: tr("Choose…"), disabled: model.isRunning,
                action: model.pickOutput
            )
            buttons
            if model.isRunning {
                progressCard
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
            if app.showLog {
                logCard
                    .frame(height: 260)
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.25), value: model.isRunning)
        .animation(.easeInOut(duration: 0.2), value: app.showLog)
        .alert(item: $model.alert) { info in
            Alert(title: Text(info.title), message: Text(info.message), dismissButton: .default(Text("OK")))
        }
    }

    private var progressCard: some View {
        Card {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(tr("Progress")).font(.headline)
                    Spacer()
                    Text("\(Int(model.progress * 100)) %")
                        .font(.headline.monospacedDigit())
                        .foregroundStyle(accent)
                }
                ProgressView(value: model.progress)
                    .progressViewStyle(.linear)
                    .tint(accent)
                    .scaleEffect(x: 1, y: 1.6, anchor: .center)
                HStack(spacing: 6) {
                    ProgressView().controlSize(.small)
                    Text(model.statusText)
                        .font(.callout)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }
        }
    }

    private var logCard: some View {
        Card {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(tr("Log")).font(.headline)
                    Spacer()
                    Button { app.showLog = false } label: { Image(systemName: "xmark") }
                        .buttonStyle(.borderless)
                        .help(tr("Hide log"))
                }
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 3) {
                            ForEach(Array(model.logLines.enumerated()), id: \.offset) { idx, line in
                                Text(line)
                                    .font(.system(size: 12, design: .monospaced))
                                    .foregroundStyle(.primary)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                    .textSelection(.enabled)
                                    .id(idx)
                            }
                        }
                        .padding(10)
                    }
                    .background(Color(red: 0.97, green: 0.97, blue: 0.98))
                    .clipShape(RoundedRectangle(cornerRadius: 8))
                    .onChange(of: model.logLines.count) { _ in
                        if let last = model.logLines.indices.last { proxy.scrollTo(last, anchor: .bottom) }
                    }
                }
            }
        }
        .frame(maxHeight: .infinity)
    }

    private var buttons: some View {
        HStack(spacing: 10) {
            Button {
                model.start()
            } label: {
                Label(model.isRunning ? tr("Sorting…") : tr("Start Sorting"), systemImage: "play.fill")
                    .frame(minWidth: 150)
            }
            .buttonStyle(.borderedProminent)
            .tint(accent)
            .controlSize(.large)
            .keyboardShortcut(.defaultAction)
            .disabled(model.zipURL == nil || model.isRunning)

            Button {
                model.openResult()
            } label: {
                Label(tr("Open Folder"), systemImage: "folder")
            }
            .controlSize(.large)
            .disabled(model.resultURL == nil)

            Spacer()

            Menu {
                Toggle(tr("Show Log"), isOn: $app.showLog)
                Divider()
                Button(tr("Open Debug Logs")) { model.openLogs() }
            } label: {
                Image(systemName: "ellipsis.circle")
                    .font(.system(size: 18))
            }
            .menuStyle(.borderlessButton)
            .menuIndicator(.hidden)
            .fixedSize()
            .help(tr("More options"))
        }
    }

    private func fileSize(_ url: URL) -> String {
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        return ByteCountFormatter.string(fromByteCount: Int64(size), countStyle: .file)
    }
}

// MARK: - File explorer

let videoExtensions: Set<String> = ["mp4", "m4v", "mov", "avi"]
let trueAlarmFolder = "true alarm"
let reportInfoFile = "report_info.json"
let falseAlarmFolder = "false alarm"

func isVideo(_ url: URL) -> Bool { videoExtensions.contains(url.pathExtension.lowercased()) }

/// Canonical URLs so that URLs from different sources compare equal.
func dirURL(_ u: URL) -> URL { URL(fileURLWithPath: u.standardizedFileURL.path, isDirectory: true) }
func fileURL(_ u: URL) -> URL { URL(fileURLWithPath: u.standardizedFileURL.path, isDirectory: false) }

func isDirectory(_ url: URL) -> Bool {
    var isDir: ObjCBool = false
    return FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) && isDir.boolValue
}

func hasClassFolders(_ dir: URL) -> Bool {
    isDirectory(dir.appendingPathComponent(trueAlarmFolder)) && isDirectory(dir.appendingPathComponent(falseAlarmFolder))
}

enum ExplorerSort: String, CaseIterable, Identifiable {
    case name, newest, oldest
    var id: String { rawValue }
    var title: String {
        switch self {
        case .name: return tr("Name (A–Z)")
        case .newest: return tr("Date (newest first)")
        case .oldest: return tr("Date (oldest first)")
        }
    }
    var isByDate: Bool { self != .name }
}

let explorerDateFormatter: DateFormatter = {
    let f = DateFormatter()
    f.dateFormat = "yyyy-MM-dd HH:mm"
    return f
}()

struct FileNode {
    let url: URL
    let isDirectory: Bool
    let date: Date
    var name: String { url.lastPathComponent }

    static func load(_ dir: URL, sort: ExplorerSort) -> [FileNode] {
        let keys: [URLResourceKey] = [.isDirectoryKey, .contentModificationDateKey, .creationDateKey]
        let items = (try? FileManager.default.contentsOfDirectory(
            at: dir, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles])) ?? []
        return items.compactMap { url -> FileNode? in
            let values = try? url.resourceValues(forKeys: Set(keys))
            let isDir = values?.isDirectory ?? false
            guard isDir || isVideo(url) else { return nil }
            let date = values?.contentModificationDate ?? values?.creationDate ?? .distantPast
            return FileNode(url: isDir ? dirURL(url) : fileURL(url), isDirectory: isDir, date: date)
        }
        .sorted { a, b in
            if a.isDirectory != b.isDirectory { return a.isDirectory }
            let byName = a.name.localizedStandardCompare(b.name) == .orderedAscending
            switch sort {
            case .name: return byName
            case .newest: return a.date != b.date ? a.date > b.date : byName
            case .oldest: return a.date != b.date ? a.date < b.date : byName
            }
        }
    }
}

struct TreeItem: Identifiable {
    let node: FileNode
    let depth: Int
    var id: URL { node.url }
}

/// Zustand einer einzelnen Explorer-Kachel (Wurzelordner, aufgeklappte Ordner, Auswahl).
final class TreeModel: ObservableObject {
    @Published private(set) var root: URL
    @Published var expanded: Set<URL> = []
    @Published var selection: URL?          // focused item (anchor for ⇧-click and arrow keys)
    @Published var selected: Set<URL> = []  // all highlighted items
    @Published var dropTarget: URL?
    @Published private(set) var version = 0
    var sort: ExplorerSort
    private var cache: [URL: [FileNode]] = [:]

    init(root: URL, sort: ExplorerSort) {
        self.root = root
        self.sort = sort
    }

    func children(of dir: URL) -> [FileNode] {
        if let c = cache[dir] { return c }
        let c = FileNode.load(dir, sort: sort)
        cache[dir] = c
        return c
    }

    func videoCount(in dir: URL) -> Int { children(of: dir).filter { !$0.isDirectory }.count }

    func reload() {
        cache = [:]
        expanded = expanded.filter { isDirectory($0) }
        if let s = selection, !FileManager.default.fileExists(atPath: s.path) { selection = nil }
        selected = selected.filter { FileManager.default.fileExists(atPath: $0.path) }
        version += 1
    }

    func setRoot(_ url: URL) {
        root = url
        expanded = []
        selection = nil
        selected = []
        reload()
    }

    func toggle(_ url: URL) {
        if expanded.contains(url) { expanded.remove(url) } else { expanded.insert(url) }
    }

    func visible() -> [TreeItem] {
        var out: [TreeItem] = []
        func walk(_ dir: URL, _ depth: Int) {
            for n in children(of: dir) {
                out.append(TreeItem(node: n, depth: depth))
                if n.isDirectory && expanded.contains(n.url) { walk(n.url, depth + 1) }
            }
        }
        walk(root, 0)
        return out
    }

    func dropBinding(_ url: URL) -> Binding<Bool> {
        Binding(
            get: { self.dropTarget == url },
            set: { on in
                if on { self.dropTarget = url } else if self.dropTarget == url { self.dropTarget = nil }
            }
        )
    }
}

// MARK: - App state

final class AppState: ObservableObject {
    let sorter = SorterModel()
    let player = PlayerModel()
    let report = ReportModel()
    enum ActiveSheet: String, Identifiable {
        case sorter, report, guide
        var id: String { rawValue }
    }

    /// Only one sheet modifier on the window – several `.sheet(isPresented:)` on the same view
    /// can get stuck "presented" on macOS (e.g. while another sheet is being dismissed).
    @Published var activeSheet: ActiveSheet? {
        didSet {
            guard oldValue != nil, activeSheet == nil else { return }
            isDismissingSheet = true
            // Safety net in case onDismiss is not delivered
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                if self?.isDismissingSheet == true { self?.sheetDidDismiss() }
            }
        }
    }
    private var pendingSheet: ActiveSheet?
    private var isDismissingSheet = false

    func present(_ sheet: ActiveSheet) {
        sorter.logger.write("[SHEET] present \(sheet.rawValue) (current: \(activeSheet?.rawValue ?? "none"), dismissing: \(isDismissingSheet))")
        if activeSheet == sheet { return }
        if activeSheet == nil && !isDismissingSheet {
            activeSheet = sheet
        } else {
            // wait until the current sheet is fully gone, then show the new one
            pendingSheet = sheet
            activeSheet = nil
        }
    }

    func dismissSheet() { activeSheet = nil }

    /// Called when a sheet has really disappeared; shows a queued sheet afterwards.
    func sheetDidDismiss() {
        isDismissingSheet = false
        guard let next = pendingSheet else { return }
        pendingSheet = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in
            if self?.activeSheet == nil { self?.activeSheet = next }
        }
    }

    var showSorter: Bool {
        get { activeSheet == .sorter }
        set { if newValue { present(.sorter) } else if activeSheet == .sorter { dismissSheet() } }
    }
    var showReport: Bool {
        get { activeSheet == .report }
        set { if newValue { present(.report) } else if activeSheet == .report { dismissSheet() } }
    }
    var showGuide: Bool {
        get { activeSheet == .guide }
        set { if newValue { present(.guide) } else if activeSheet == .guide { dismissSheet() } }
    }
    @Published var language: AppLanguage = currentLanguage {
        didSet {
            guard language != oldValue else { return }
            currentLanguage = language
            UserDefaults.standard.set(language.rawValue, forKey: languageDefaultsKey)
            // Standard AppKit menu items follow AppleLanguages (takes effect on next launch)
            UserDefaults.standard.set([language.rawValue], forKey: "AppleLanguages")
            reloadAll()
            showBanner("🌐 " + language.name + " · " + tr("Standard macOS menu items switch language after restarting the app."))
        }
    }

    func openReport() {
        let folder = ReportModel.guessFolder(explorerRoot: explorer.root, lastResult: sorter.resultURL)
        report.load(folder)
        sorter.logger.write("[REPORT] folder=\(folder.path) rows=\(report.rows.count)")
        present(.report)
    }
    let explorer: TreeModel
    @Published var trueTree: TreeModel?
    @Published var falseTree: TreeModel?
    @Published var category: URL?
    @Published var showLog = false
    @Published var alert: SorterModel.AlertInfo?
    @Published var banner: String?

    func showBanner(_ text: String) {
        banner = text
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in
            if self?.banner == text { self?.banner = nil }
        }
    }

    func finishSorting(_ output: URL, summary: String?) {
        setExplorerRoot(output)
        showSorter = false
        if let summary = summary { showBanner("✅ " + summary) }
    }
    @Published var sort: ExplorerSort {
        didSet {
            UserDefaults.standard.set(sort.rawValue, forKey: AppState.sortKey)
            for t in allTrees { t.sort = sort; t.reload() }
        }
    }
    private weak var activeTree: TreeModel?
    private var keyMonitor: Any?

    private static let rootKey = "explorerRoot"
    private static let sortKey = "explorerSort"

    var allTrees: [TreeModel] { [explorer, trueTree, falseTree].compactMap { $0 } }

    init() {
        var start = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
            ?? FileManager.default.homeDirectoryForCurrentUser
        if let saved = UserDefaults.standard.string(forKey: AppState.rootKey), isDirectory(URL(fileURLWithPath: saved)) {
            start = URL(fileURLWithPath: saved)
        }
        let s = ExplorerSort(rawValue: UserDefaults.standard.string(forKey: AppState.sortKey) ?? "") ?? .name
        sort = s
        explorer = TreeModel(root: start, sort: s)
        installKeyMonitor()
    }

    // Explorer navigation

    func setExplorerRoot(_ url: URL) {
        explorer.setRoot(url)
        UserDefaults.standard.set(url.path, forKey: AppState.rootKey)
        closeCategory()
    }

    func pickExplorerRoot() {
        let panel = NSOpenPanel()
        panel.title = tr("Choose a folder for the explorer")
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.directoryURL = explorer.root
        if panel.runModal() == .OK, let url = panel.url { setExplorerRoot(url) }
    }

    @Published private(set) var dataVersion = 0

    func reloadAll() {
        allTrees.forEach { $0.reload() }
        dataVersion += 1
    }

    /// Expands all folders down to `url` in the main explorer and selects it.
    func reveal(_ url: URL) {
        let target = isDirectory(url) ? dirURL(url) : fileURL(url)
        let rootPath = explorer.root.standardizedFileURL.path
        var dir = dirURL(target.deletingLastPathComponent())
        while dir.standardizedFileURL.path.hasPrefix(rootPath + "/") {
            explorer.expanded.insert(dir)
            dir = dirURL(dir.deletingLastPathComponent())
        }
        select(target, in: explorer)
    }

    // MARK: Undo

    struct MoveRecord { let from: URL; let to: URL }
    struct UndoGroup { let label: String; let moves: [MoveRecord] }

    @Published private(set) var undoStack: [UndoGroup] = []
    private var pendingMoves: [MoveRecord]?

    var undoLabel: String? { undoStack.last?.label }

    private func beginUndoGroup() { pendingMoves = [] }

    private func endUndoGroup(_ label: String) {
        if let moves = pendingMoves, !moves.isEmpty {
            undoStack.append(UndoGroup(label: label, moves: moves))
            if undoStack.count > 200 { undoStack.removeFirst() }
        }
        pendingMoves = nil
    }

    func undo() {
        guard let group = undoStack.popLast() else { NSSound.beep(); return }
        let fm = FileManager.default
        var restored: [URL] = []
        for m in group.moves.reversed() {
            do {
                try fm.createDirectory(at: m.from.deletingLastPathComponent(), withIntermediateDirectories: true)
                guard !fm.fileExists(atPath: m.from.path) else { continue }
                try fm.moveItem(at: m.to, to: m.from)
                player.relocate(from: m.to, to: m.from)
                restored.append(m.from)
            } catch {
                sorter.logger.write("[ERROR] undo \(m.to.path): \(error)")
            }
        }
        sorter.logger.write("[UNDO] \(group.label) (\(restored.count) files)")
        reloadAll()
        if let first = restored.last { reveal(first) }
        showBanner(tr("↩︎ Undone: %@", group.label))
    }

    // MARK: Rating

    @Published var ratingMode = false

    /// Root folder containing the event type folders (e.g. sorted_videos).
    var ratingRoot: URL { ReportModel.guessFolder(explorerRoot: explorer.root, lastResult: sorter.resultURL) }

    func eventFolders() -> [URL] { ReportModel.eventFolders(in: ratingRoot) }

    /// All unrated videos, ordered by event type folder and the explorer sort order.
    func unratedVideos() -> [URL] {
        eventFolders().flatMap { FileNode.load($0, sort: sort).filter { !$0.isDirectory }.map { $0.url } }
    }

    func ratingCounts() -> (rated: Int, total: Int) {
        var rated = 0, total = 0
        for d in eventFolders() {
            let t = FileNode.load(d.appendingPathComponent(trueAlarmFolder), sort: .name).filter { !$0.isDirectory }.count
            let f = FileNode.load(d.appendingPathComponent(falseAlarmFolder), sort: .name).filter { !$0.isDirectory }.count
            let u = FileNode.load(d, sort: .name).filter { !$0.isDirectory }.count
            rated += t + f
            total += t + f + u
        }
        return (rated, total)
    }

    private var currentVideo: URL? {
        if let c = player.current { return fileURL(c) }
        if let s = explorer.selection, isVideo(s) { return s }
        return nil
    }

    private func next(after cur: URL?, in queue: [URL]) -> URL? {
        guard let cur = cur else { return queue.first }
        let paths = queue.map { $0.standardizedFileURL.path }
        guard let i = paths.firstIndex(of: cur.standardizedFileURL.path) else { return queue.first }
        if i + 1 < queue.count { return queue[i + 1] }
        return i > 0 ? queue[0] : nil   // wrap around to skipped videos
    }

    /// T / F: rate the current video and jump to the next unrated one.
    func rateCurrent(asTrue: Bool) {
        guard let cur = currentVideo else { NSSound.beep(); return }
        let nextVideo = next(after: cur, in: unratedVideos())
        classify([cur], asTrue: asTrue)
        if let n = nextVideo, n.standardizedFileURL.path != cur.standardizedFileURL.path {
            reveal(n)
        } else {
            allRated()
        }
    }

    /// S: skip to the next unrated video without rating.
    func skipCurrent() {
        let queue = unratedVideos()
        guard let n = next(after: currentVideo, in: queue) else { allRated(); return }
        reveal(n)
    }

    func toggleRatingMode() {
        ratingMode.toggle()
        guard ratingMode else { return }
        let queue = unratedVideos()
        if queue.isEmpty {
            showBanner(tr("No unrated videos in %@", ratingRoot.lastPathComponent))
            ratingMode = false
            return
        }
        setExplorerRootIfNeeded()
        let cur = currentVideo
        if let c = cur, queue.contains(where: { $0.standardizedFileURL.path == c.standardizedFileURL.path }) {
            reveal(c)
        } else {
            reveal(queue[0])
        }
    }

    private func setExplorerRootIfNeeded() {
        let root = ratingRoot.standardizedFileURL.path
        if !root.hasPrefix(explorer.root.standardizedFileURL.path) { setExplorerRoot(ratingRoot) }
    }

    private func allRated() {
        if unratedVideos().isEmpty {
            showBanner(tr("🎉 All videos rated – open the Report (⌘E) for the results"))
            ratingMode = false
        }
    }

    /// URLs being dragged from inside the app (the whole multi-selection).
    private var dragPayload: [URL] = []

    func select(_ url: URL, in tree: TreeModel) {
        tree.selection = url
        tree.selected = [url]
        activeTree = tree
        if isVideo(url) { player.play(url) }
        if tree === explorer { updateCategory(for: url) }
    }

    /// Click with modifiers: ⌘ toggles an item, ⇧ selects a range.
    func click(_ url: URL, in tree: TreeModel, modifiers: NSEvent.ModifierFlags) {
        activeTree = tree
        if modifiers.contains(.command) {
            if tree.selected.contains(url) { tree.selected.remove(url) } else { tree.selected.insert(url) }
            tree.selection = url
        } else if modifiers.contains(.shift), let anchor = tree.selection {
            let urls = tree.visible().map { $0.node.url }
            if let a = urls.firstIndex(of: anchor), let b = urls.firstIndex(of: url) {
                tree.selected = Set(urls[min(a, b)...max(a, b)])
            } else {
                select(url, in: tree)
            }
        } else {
            select(url, in: tree)
        }
    }

    /// Items an action applies to: the whole selection if the clicked item is part of it.
    func targets(for url: URL, in tree: TreeModel) -> [URL] {
        guard tree.selected.contains(url), tree.selected.count > 1 else { return [url] }
        let order = tree.visible().map { $0.node.url }
        return order.filter { tree.selected.contains($0) }
    }

    func beginDrag(_ url: URL, in tree: TreeModel) -> NSItemProvider {
        dragPayload = targets(for: url, in: tree)
        return NSItemProvider(object: url as NSURL)
    }

    // True/false tiles

    private func categoryFolder(for url: URL) -> URL? {
        let parent = url.deletingLastPathComponent()
        var candidates = [parent, parent.deletingLastPathComponent()]
        if isDirectory(url) { candidates.insert(url, at: 0) }
        return candidates.first(where: hasClassFolders)
    }

    private func updateCategory(for url: URL) {
        if let cat = categoryFolder(for: url) {
            guard cat != category else { return }
            category = cat
            trueTree = TreeModel(root: cat.appendingPathComponent(trueAlarmFolder), sort: sort)
            falseTree = TreeModel(root: cat.appendingPathComponent(falseAlarmFolder), sort: sort)
        } else if isDirectory(url) {
            closeCategory()
        }
    }

    func closeCategory() {
        category = nil
        trueTree = nil
        falseTree = nil
    }

    func createClassFolders(in dir: URL) {
        let fm = FileManager.default
        try? fm.createDirectory(at: dir.appendingPathComponent(trueAlarmFolder), withIntermediateDirectories: true)
        try? fm.createDirectory(at: dir.appendingPathComponent(falseAlarmFolder), withIntermediateDirectories: true)
        reloadAll()
        explorer.expanded.insert(dir)
        select(dir, in: explorer)
    }

    /// Ereignistyp-Ordner eines Videos: der Ordner, in dem es liegt – bzw. eine Ebene höher,
    /// falls es bereits in "true alarm"/"false alarm" liegt.
    private func eventFolder(of video: URL) -> URL {
        let parent = dirURL(video.deletingLastPathComponent())
        if parent.lastPathComponent == trueAlarmFolder || parent.lastPathComponent == falseAlarmFolder {
            return dirURL(parent.deletingLastPathComponent())
        }
        return parent
    }

    func classify(_ urls: [URL], asTrue: Bool) {
        let videos = urls.filter(isVideo)
        guard !videos.isEmpty else { return }
        beginUndoGroup()
        for url in videos { classify(url, asTrue: asTrue, reload: false) }
        let label = videos.count > 1
            ? tr(asTrue ? "Mark %@ Videos as True Alarm" : "Mark %@ Videos as False Alarm", "\(videos.count)")
            : tr(asTrue ? "Mark as True Alarm" : "Mark as False Alarm")
        endUndoGroup(label)
        reloadAll()
    }

    private func classify(_ url: URL, asTrue: Bool, reload: Bool) {
        let cat = eventFolder(of: url)
        let target = cat.appendingPathComponent(asTrue ? trueAlarmFolder : falseAlarmFolder)
        do {
            let fm = FileManager.default
            try fm.createDirectory(at: cat.appendingPathComponent(trueAlarmFolder), withIntermediateDirectories: true)
            try fm.createDirectory(at: cat.appendingPathComponent(falseAlarmFolder), withIntermediateDirectories: true)
        } catch {
            sorter.logger.write("[ERROR] create class folders in \(cat.path): \(error)")
            alert = SorterModel.AlertInfo(title: tr("Could not create folder"), message: error.localizedDescription)
            return
        }
        sorter.logger.write("[CLASSIFY] \(url.lastPathComponent) -> \(asTrue ? "true" : "false") alarm")
        transfer(url, to: target, reload: reload)
        explorer.expanded.insert(cat)
        updateCategory(for: cat)
    }

    // Drag & Drop

    func handleDrop(_ providers: [NSItemProvider], into dir: URL) -> Bool {
        var accepted = false
        var dropped: [URL] = []
        let group = DispatchGroup()
        for p in providers where p.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
            accepted = true
            group.enter()
            p.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
                var url: URL?
                if let data = item as? Data { url = URL(dataRepresentation: data, relativeTo: nil) }
                else if let u = item as? URL { url = u }
                DispatchQueue.main.async {
                    if let u = url { dropped.append(u) }
                    group.leave()
                }
            }
        }
        group.notify(queue: .main) {
            // An in-app drag carries only one URL on the pasteboard; expand it to the full selection.
            let payloadPaths = Set(self.dragPayload.map { $0.standardizedFileURL.path })
            var list = dropped
            if dropped.contains(where: { payloadPaths.contains($0.standardizedFileURL.path) }) {
                let extra = dropped.filter { !payloadPaths.contains($0.standardizedFileURL.path) }
                list = self.dragPayload + extra
            }
            self.dragPayload = []
            self.beginUndoGroup()
            for u in list { self.transfer(u, to: dir, reload: false) }
            self.endUndoGroup(list.count > 1 ? tr("Move %@ Items", "\(list.count)") : tr("Move"))
            self.reloadAll()
        }
        return accepted
    }

    private func volumeID(_ url: URL) -> NSObject? {
        (try? url.resourceValues(forKeys: [.volumeIdentifierKey]).volumeIdentifier) as? NSObject
    }

    /// Moves (same volume) or copies (other volume) a file into a folder.
    func transfer(_ source: URL, to directory: URL, reload: Bool = true) {
        let fm = FileManager.default
        let src = source.standardizedFileURL
        let dir = directory.standardizedFileURL
        guard src.deletingLastPathComponent().standardizedFileURL.path != dir.path,
              dir.path != src.path, !dir.path.hasPrefix(src.path + "/") else { return }

        let base = src.deletingPathExtension().lastPathComponent
        let ext = src.pathExtension
        var dest = dir.appendingPathComponent(src.lastPathComponent)
        var n = 2
        while fm.fileExists(atPath: dest.path) {
            dest = dir.appendingPathComponent(ext.isEmpty ? "\(base) (\(n))" : "\(base) (\(n)).\(ext)")
            n += 1
        }

        let sameVolume = volumeID(src).map { v in volumeID(dir).map { v.isEqual($0) } ?? false } ?? false
        do {
            if sameVolume {
                try fm.moveItem(at: src, to: dest)
                player.relocate(from: src, to: dest)
                let record = MoveRecord(from: fileURL(src), to: fileURL(dest))
                if pendingMoves != nil { pendingMoves?.append(record) } else {
                    undoStack.append(UndoGroup(label: tr("Move"), moves: [record]))
                }
            } else {
                try fm.copyItem(at: src, to: dest)
            }
            sorter.logger.write("[\(sameVolume ? "MOVE" : "COPY")] \(src.path) -> \(dest.path)")
            if reload { reloadAll() }
        } catch {
            sorter.logger.write("[ERROR] transfer \(src.path): \(error)")
            alert = SorterModel.AlertInfo(title: tr("Move failed"), message: error.localizedDescription)
        }
    }

    // Keyboard: ↑/↓ browse, →/← expand/collapse, space play/pause, T/F rate, S skip, ,/. frame step, J/L ±5 s

    private func installKeyMonitor() {
        keyMonitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] e in
            guard let self = self,
                  NSApp.modalWindow == nil,
                  let window = NSApp.keyWindow, !(window is NSPanel),
                  window.sheetParent == nil, window.attachedSheet == nil,
                  !(window.firstResponder is NSText),
                  e.modifierFlags.intersection([.command, .option, .control]).isEmpty
            else { return e }
            switch e.keyCode {
            case 125: self.moveSelection(1); return nil
            case 126: self.moveSelection(-1); return nil
            case 124: self.expandOrCollapse(true); return nil
            case 123: self.expandOrCollapse(false); return nil
            case 49: self.player.togglePlay(); return nil
            default: break
            }
            switch e.charactersIgnoringModifiers?.lowercased() {
            case "t": self.rateCurrent(asTrue: true); return nil
            case "f": self.rateCurrent(asTrue: false); return nil
            case "s": self.skipCurrent(); return nil
            case ",": self.player.step(-1); return nil
            case ".": self.player.step(1); return nil
            case "j": self.player.jump(-5); return nil
            case "l": self.player.jump(5); return nil
            default: return e
            }
        }
    }

    private func moveSelection(_ delta: Int) {
        guard let tree = activeTree ?? Optional(explorer) else { return }
        let items = tree.visible()
        guard !items.isEmpty else { return }
        let idx = items.firstIndex { $0.node.url == tree.selection }
        let next = idx.map { min(max($0 + delta, 0), items.count - 1) } ?? 0
        select(items[next].node.url, in: tree)
    }

    private func expandOrCollapse(_ expand: Bool) {
        guard let tree = activeTree, let sel = tree.selection else { return }
        if expand {
            if isDirectory(sel) { tree.expanded.insert(sel) }
        } else if tree.expanded.contains(sel) {
            tree.expanded.remove(sel)
        } else {
            let parent = sel.deletingLastPathComponent()
            if parent.path.hasPrefix(tree.root.path) && parent.path != tree.root.path { select(parent, in: tree) }
        }
    }
}

// MARK: - Explorer views

struct TreeView: View {
    @ObservedObject var tree: TreeModel
    let app: AppState
    let emptyText: String
    var allowsRootChange = false

    var body: some View {
        let items = tree.visible()
        let rootTargeted = tree.dropTarget == tree.root
        return Group {
            if items.isEmpty {
                VStack(spacing: 6) {
                    Image(systemName: "tray").font(.title2)
                    Text(emptyText).font(.callout).multilineTextAlignment(.center)
                }
                .foregroundStyle(.secondary)
                .padding()
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 1) {
                            ForEach(items) { item in
                                TreeRow(item: item, tree: tree, app: app, allowsRootChange: allowsRootChange)
                                    .id(item.id)
                            }
                        }
                        .padding(6)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .onChange(of: tree.selection) { sel in
                        if let sel = sel { proxy.scrollTo(sel) }
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(rootTargeted ? accent.opacity(0.08) : Color(red: 0.97, green: 0.97, blue: 0.98))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(rootTargeted ? accent : Color.clear, lineWidth: 2))
        .clipShape(RoundedRectangle(cornerRadius: 8))
        .contentShape(Rectangle())
        .onDrop(of: [UTType.fileURL], isTargeted: tree.dropBinding(tree.root)) { providers in
            app.handleDrop(providers, into: tree.root)
        }
    }
}

struct TreeRow: View {
    let item: TreeItem
    @ObservedObject var tree: TreeModel
    let app: AppState
    let allowsRootChange: Bool

    var body: some View {
        let node = item.node
        let dropDir = node.isDirectory ? node.url : node.url.deletingLastPathComponent()
        let selected = tree.selected.contains(node.url)
        let targeted = node.isDirectory && tree.dropTarget == node.url
        let expanded = tree.expanded.contains(node.url)
        let classFolder = node.name == trueAlarmFolder || node.name == falseAlarmFolder

        return HStack(spacing: 5) {
            Color.clear.frame(width: CGFloat(item.depth) * 14, height: 1)
            if node.isDirectory {
                Image(systemName: "chevron.right")
                    .font(.system(size: 10, weight: .semibold))
                    .rotationEffect(.degrees(expanded ? 90 : 0))
                    .foregroundStyle(.secondary)
                    .frame(width: 12, height: 16)
                    .contentShape(Rectangle())
                    .onTapGesture { tree.toggle(node.url) }
            } else {
                Color.clear.frame(width: 12, height: 1)
            }
            Image(systemName: icon(node))
                .foregroundStyle(iconColor(node))
                .frame(width: 16)
            VStack(alignment: .leading, spacing: 0) {
                Text(node.name)
                    .lineLimit(1)
                    .truncationMode(.middle)
                if tree.sort.isByDate && !classFolder {
                    Text(explorerDateFormatter.string(from: node.date))
                        .font(.caption2.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 4)
            if node.isDirectory {
                let count = tree.videoCount(in: node.url)
                if count > 0 {
                    Text("\(count)")
                        .font(.caption2.weight(.semibold).monospacedDigit())
                        .padding(.horizontal, 6)
                        .padding(.vertical, 1)
                        .background(Capsule().fill(iconColor(node).opacity(0.14)))
                        .foregroundStyle(iconColor(node))
                }
            }
        }
        .padding(.vertical, 3)
        .padding(.horizontal, 6)
        .background(
            RoundedRectangle(cornerRadius: 6)
                .fill(targeted ? accent.opacity(0.28) : selected ? accent.opacity(0.15) : Color.clear)
        )
        .contentShape(Rectangle())
        .onTapGesture {
            let mods = NSEvent.modifierFlags
            if mods.contains(.command) || mods.contains(.shift) {
                app.click(node.url, in: tree, modifiers: mods)
                return
            }
            if node.isDirectory {
                if selected { tree.toggle(node.url) } else { tree.expanded.insert(node.url) }
            }
            app.select(node.url, in: tree)
        }
        .onDrag({ app.beginDrag(node.url, in: tree) }, preview: { dragPreview(node, selected: selected) })
        .onDrop(of: [UTType.fileURL], isTargeted: tree.dropBinding(dropDir)) { providers in
            app.handleDrop(providers, into: dropDir)
        }
        .help(node.url.path + "\n" + tr("Modified: %@", explorerDateFormatter.string(from: node.date)))
        .contextMenu { menu(node) }
    }

    private func dragPreview(_ node: FileNode, selected: Bool) -> some View {
        let count = selected ? tree.selected.count : 1
        return HStack(spacing: 6) {
            Image(systemName: count > 1 ? "doc.on.doc.fill" : icon(node))
            Text(count > 1 ? tr("%@ items", "\(count)") : node.name)
                .lineLimit(1)
        }
        .font(.callout.weight(.medium))
        .foregroundStyle(.white)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(Capsule().fill(accent))
    }

    @ViewBuilder
    private func menu(_ node: FileNode) -> some View {
        let targets = app.targets(for: node.url, in: tree)
        let videos = targets.filter(isVideo)
        if node.isDirectory {
            if allowsRootChange {
                Button(tr("Open as Explorer Root")) { app.setExplorerRoot(node.url) }
            }
            if !hasClassFolders(node.url) && !(node.name == trueAlarmFolder || node.name == falseAlarmFolder) {
                Button(tr("Create “true alarm” / “false alarm” Folders")) { app.createClassFolders(in: node.url) }
            }
        } else {
            Button(tr("Play")) { app.select(node.url, in: tree) }
            Divider()
            Button(videos.count > 1 ? tr("Mark %@ Videos as True Alarm", "\(videos.count)") : tr("Mark as True Alarm")) {
                app.classify(videos, asTrue: true)
            }
            Button(videos.count > 1 ? tr("Mark %@ Videos as False Alarm", "\(videos.count)") : tr("Mark as False Alarm")) {
                app.classify(videos, asTrue: false)
            }
        }
        Divider()
        Button(tr("Show in Finder")) { NSWorkspace.shared.activateFileViewerSelecting(targets) }
    }

    private func icon(_ n: FileNode) -> String {
        if !n.isDirectory { return "film" }
        if n.name == trueAlarmFolder { return "checkmark.seal.fill" }
        if n.name == falseAlarmFolder { return "xmark.seal.fill" }
        return "folder.fill"
    }

    private func iconColor(_ n: FileNode) -> Color {
        if !n.isDirectory { return .secondary }
        if n.name == trueAlarmFolder { return .green }
        if n.name == falseAlarmFolder { return .red }
        return accent
    }
}

struct ExplorerTile: View {
    @ObservedObject var app: AppState
    @ObservedObject var tree: TreeModel

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 6) {
                    Text(tr("Explorer")).font(.headline)
                    Spacer()
                    Menu {
                        Picker(tr("Sort by"), selection: $app.sort) {
                            ForEach(ExplorerSort.allCases) { Text($0.title).tag($0) }
                        }
                        .pickerStyle(.inline)
                    } label: {
                        Image(systemName: "arrow.up.arrow.down")
                    }
                    .menuStyle(.borderlessButton)
                    .menuIndicator(.hidden)
                    .fixedSize()
                    .help(tr("Sort: %@", app.sort.title))
                    iconButton("arrow.up", help: tr("Parent folder")) {
                        app.setExplorerRoot(tree.root.deletingLastPathComponent())
                    }
                    .disabled(tree.root.path == "/")
                    iconButton("arrow.clockwise", help: tr("Refresh")) { app.reloadAll() }
                    iconButton("folder.badge.gearshape", help: tr("Choose folder…")) { app.pickExplorerRoot() }
                }
                HStack(spacing: 6) {
                    Image(systemName: "folder.fill").foregroundStyle(accent)
                    Text(tree.root.lastPathComponent)
                        .font(.callout.weight(.medium))
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
                .help(tree.root.path)

                TreeView(tree: tree, app: app, emptyText: tr("No folders or videos"), allowsRootChange: true)

                Text(tr("Click to play · ⌘/⇧-click to select multiple · drag to move"))
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .frame(maxHeight: .infinity)
    }

    private func iconButton(_ name: String, help: String, action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: name) }
            .buttonStyle(.borderless)
            .help(help)
    }
}

struct ClassifyColumn: View {
    @ObservedObject var app: AppState
    let category: URL
    let trueTree: TreeModel
    let falseTree: TreeModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 6) {
                Image(systemName: "folder.fill").foregroundStyle(accent)
                Text(category.lastPathComponent)
                    .font(.headline)
                    .lineLimit(1)
                    .truncationMode(.middle)
                Spacer()
                Button { app.closeCategory() } label: { Image(systemName: "xmark") }
                    .buttonStyle(.borderless)
                    .help(tr("Close rating tiles"))
            }
            .padding(.horizontal, 4)
            ClassifyTile(app: app, tree: trueTree, title: tr("True alarm"), icon: "checkmark.seal.fill", color: .green)
            ClassifyTile(app: app, tree: falseTree, title: tr("False alarm"), icon: "xmark.seal.fill", color: .red)
        }
        .frame(maxHeight: .infinity)
    }
}

struct ClassifyTile: View {
    let app: AppState
    @ObservedObject var tree: TreeModel
    let title: String
    let icon: String
    let color: Color

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 8) {
                HStack(spacing: 6) {
                    Image(systemName: icon).foregroundStyle(color)
                    Text(title).font(.headline)
                    Spacer()
                    Text("\(tree.videoCount(in: tree.root))")
                        .font(.caption.weight(.semibold).monospacedDigit())
                        .padding(.horizontal, 7)
                        .padding(.vertical, 1)
                        .background(Capsule().fill(color.opacity(0.14)))
                        .foregroundStyle(color)
                }
                TreeView(tree: tree, app: app, emptyText: tr("Drop videos here"))
            }
        }
        .frame(maxHeight: .infinity)
    }
}

// MARK: - Video player

final class PlayerModel: ObservableObject {
    let player = AVPlayer()
    @Published private(set) var current: URL?
    @Published var isTargeted = false
    @Published var rate: Float = 1 {
        didSet {
            player.defaultRate = rate
            if player.timeControlStatus == .playing { player.rate = rate }
        }
    }
    @Published var loop = false

    static let rates: [Float] = [0.25, 0.5, 1, 1.5, 2, 4]

    init() {
        NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: nil, queue: .main) { [weak self] n in
            guard let self = self, self.loop, let item = n.object as? AVPlayerItem, item === self.player.currentItem else { return }
            self.player.seek(to: .zero)
            self.player.playImmediately(atRate: self.rate)
        }
    }

    func togglePlay() {
        guard current != nil else { return }
        if player.timeControlStatus == .playing { player.pause() } else { player.playImmediately(atRate: rate) }
    }

    func step(_ frames: Int) {
        guard current != nil else { return }
        player.pause()
        player.currentItem?.step(byCount: frames)
    }

    func jump(_ seconds: Double) {
        guard current != nil else { return }
        let t = max(0, player.currentTime().seconds + seconds)
        player.seek(to: CMTime(seconds: t, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
    }

    func relocate(from old: URL, to new: URL) {
        if current?.standardizedFileURL == old.standardizedFileURL { current = new }
    }

    func play(_ url: URL) {
        guard url != current else { return }
        current = url
        player.replaceCurrentItem(with: AVPlayerItem(url: url))
        player.playImmediately(atRate: rate)
    }
}

final class DropPlayerView: AVPlayerView {
    var onDropURL: ((URL) -> Void)?
    var onTargetChange: ((Bool) -> Void)?

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        registerForDraggedTypes([.fileURL])
    }

    required init?(coder: NSCoder) {
        super.init(coder: coder)
        registerForDraggedTypes([.fileURL])
    }

    private func videoURL(_ info: NSDraggingInfo) -> URL? {
        let urls = info.draggingPasteboard.readObjects(
            forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]
        return urls?.first(where: isVideo)
    }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        let ok = videoURL(sender) != nil
        onTargetChange?(ok)
        return ok ? .copy : []
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation {
        videoURL(sender) != nil ? .copy : []
    }

    override func draggingExited(_ sender: NSDraggingInfo?) { onTargetChange?(false) }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        onTargetChange?(false)
        guard let url = videoURL(sender) else { return false }
        onDropURL?(url)
        return true
    }
}

struct PlayerViewRepresentable: NSViewRepresentable {
    let player: AVPlayer
    let onDrop: (URL) -> Void
    let onTargetChange: (Bool) -> Void

    func makeNSView(context: Context) -> DropPlayerView {
        let v = DropPlayerView()
        v.controlsStyle = .floating
        v.showsFullScreenToggleButton = true
        v.player = player
        return v
    }

    func updateNSView(_ v: DropPlayerView, context: Context) {
        if v.player !== player { v.player = player }
        v.onDropURL = onDrop
        v.onTargetChange = onTargetChange
    }
}

struct PlayerTile: View {
    @ObservedObject var playerModel: PlayerModel
    private var isTargeted: Bool { playerModel.isTargeted }

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    Text(tr("Video Player")).font(.headline)
                    Spacer()
                    if let url = playerModel.current {
                        Text(badge(for: url))
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 2)
                            .background(Capsule().fill(Color.orange.opacity(0.15)))
                            .foregroundStyle(Color.orange)
                        Text(url.lastPathComponent)
                            .font(.callout)
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .truncationMode(.middle)
                    }
                }

                ZStack {
                    PlayerViewRepresentable(
                        player: playerModel.player,
                        onDrop: { playerModel.play($0) },
                        onTargetChange: { playerModel.isTargeted = $0 }
                    )
                    if playerModel.current == nil {
                        placeholder.allowsHitTesting(false)
                    }
                }
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .overlay(
                    RoundedRectangle(cornerRadius: 8)
                        .stroke(isTargeted ? accent : Color.clear, lineWidth: 3)
                        .allowsHitTesting(false)
                )

                controls
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var controls: some View {
        HStack(spacing: 14) {
            Group {
                controlButton("gobackward.5", help: tr("Back 5 seconds (J)")) { playerModel.jump(-5) }
                controlButton("backward.frame.fill", help: tr("Previous frame (,)")) { playerModel.step(-1) }
                controlButton("forward.frame.fill", help: tr("Next frame (.)")) { playerModel.step(1) }
                controlButton("goforward.5", help: tr("Forward 5 seconds (L)")) { playerModel.jump(5) }
            }
            .disabled(playerModel.current == nil)

            Divider().frame(height: 18)

            Menu {
                Picker(tr("Speed"), selection: $playerModel.rate) {
                    ForEach(PlayerModel.rates, id: \.self) { r in
                        Text(rateLabel(r)).tag(r)
                    }
                }
                .pickerStyle(.inline)
            } label: {
                Label(rateLabel(playerModel.rate), systemImage: "speedometer")
                    .font(.callout.monospacedDigit())
            }
            .menuStyle(.borderlessButton)
            .fixedSize()
            .help(tr("Playback speed"))

            Toggle(isOn: $playerModel.loop) {
                Image(systemName: "repeat")
            }
            .toggleStyle(.button)
            .help(tr("Loop video"))

            Spacer()

            Text(tr("T true · F false · S skip"))
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private func rateLabel(_ r: Float) -> String {
        r == r.rounded() ? "\(Int(r))×" : "\(String(format: "%g", r))×"
    }

    private func controlButton(_ icon: String, help: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 15))
        }
        .buttonStyle(.borderless)
        .help(help)
    }

    private func badge(for url: URL) -> String {
        let parent = url.deletingLastPathComponent()
        if parent.lastPathComponent == trueAlarmFolder || parent.lastPathComponent == falseAlarmFolder {
            return "\(parent.deletingLastPathComponent().lastPathComponent) · \(parent.lastPathComponent)"
        }
        return parent.lastPathComponent
    }

    private var placeholder: some View {
        ZStack {
            Color(red: 0.97, green: 0.97, blue: 0.98)
            RoundedRectangle(cornerRadius: 8)
                .strokeBorder(style: StrokeStyle(lineWidth: 2, dash: [8, 6]))
                .foregroundStyle(isTargeted ? accent : Color.secondary.opacity(0.4))
                .padding(12)
            VStack(spacing: 10) {
                Image(systemName: "play.rectangle")
                    .font(.system(size: 46, weight: .light))
                    .foregroundStyle(isTargeted ? accent : Color.secondary)
                Text(tr("Drop an MP4 file here"))
                    .font(.title3.weight(.medium))
                Text(tr("or click a video in the explorer"))
                    .font(.callout)
                    .foregroundStyle(.secondary)
            }
        }
    }
}

// MARK: - Report

struct ReportRow: Identifiable {
    let type: String
    let trueCount: Int
    let falseCount: Int
    let unrated: Int
    var id: String { type }
    var total: Int { trueCount + falseCount + unrated }
    var rated: Int { trueCount + falseCount }
    var falseShare: Double? { rated > 0 ? Double(falseCount) / Double(rated) : nil }
}

enum ReportGrouping: String, CaseIterable, Identifiable {
    case eventType, camera
    var id: String { rawValue }
    var title: String { self == .eventType ? tr("By Event Type") : tr("By Camera") }
    var firstColumn: String { self == .eventType ? tr("Event type") : tr("Camera") }
}

final class ReportModel: ObservableObject {
    @Published var folder: URL?
    @Published var rows: [ReportRow] = []
    @Published var cameraRows: [ReportRow] = []
    @Published var hasCameraData = false
    @Published var grouping: ReportGrouping = .eventType
    @Published var cameras: Int = 0 {
        didSet { UserDefaults.standard.set(cameras, forKey: "reportCameras"); settingsChanged() }
    }
    @Published var days: Double = 0 { didSet { settingsChanged() } }

    // Camera setup for the evaluation (saved per report folder in report_settings.json)
    @Published var cameraModel: CameraModel = .ai { didSet { settingsChanged(); targetDrafts = [:] } }
    @Published var cameraName: String = "" { didSet { settingsChanged() } }
    @Published var sensor: SensorType = .visual { didSet { settingsChanged(); targetDrafts = [:] } }
    @Published var site: InstallationSite = .tunnel { didSet { settingsChanged(); targetDrafts = [:] } }
    @Published var includeCameras: Bool = UserDefaults.standard.object(forKey: "includeCameraReport") as? Bool ?? true {
        didSet { UserDefaults.standard.set(includeCameras, forKey: "includeCameraReport") }
    }
    @Published var showTargetEditor = false { didSet { if showTargetEditor { targetDrafts = [:] } } }
    @Published var targetDrafts: [IncidentType: String] = [:]
    @Published private(set) var targetsVersion = 0
    private var isLoading = false

    private static let settingsFile = "report_settings.json"
    private static let lastSettingsKey = "lastReportSettings"

    private var settingsURL: URL? { folder?.appendingPathComponent(ReportModel.settingsFile) }

    private func settingsChanged() {
        guard !isLoading else { return }
        let dict: [String: Any] = ["cameraModel": cameraModel.rawValue, "cameraName": cameraName,
                                   "sensor": sensor.rawValue, "site": site.rawValue,
                                   "cameras": cameras, "days": days]
        UserDefaults.standard.set(dict, forKey: ReportModel.lastSettingsKey)
        if let url = settingsURL, let data = try? JSONSerialization.data(withJSONObject: dict, options: [.prettyPrinted, .sortedKeys]) {
            try? data.write(to: url)
        }
    }

    /// Applies saved settings: from the report folder if present, otherwise the last used camera setup.
    private func applySavedSettings() {
        var dict: [String: Any]?
        var fromFolder = false
        if let url = settingsURL, let data = try? Data(contentsOf: url),
           let d = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            dict = d
            fromFolder = true
        } else {
            dict = UserDefaults.standard.dictionary(forKey: ReportModel.lastSettingsKey)
        }
        guard let d = dict else { return }
        if let v = (d["cameraModel"] as? String).flatMap(CameraModel.init(rawValue:)) { cameraModel = v }
        if let v = (d["sensor"] as? String).flatMap(SensorType.init(rawValue:)) { sensor = v }
        if let v = (d["site"] as? String).flatMap(InstallationSite.init(rawValue:)) { site = v }
        if let v = d["cameraName"] as? String { cameraName = v }
        if fromFolder {
            if let v = d["cameras"] as? Int, v > 0 { cameras = v }
            if let v = d["days"] as? Double, v > 0 { days = v }
        }
    }

    // MARK: Evaluation

    func incident(for row: ReportRow) -> IncidentType? { IncidentType.from(eventType: row.type) }

    func target(for incident: IncidentType) -> Double? {
        _ = targetsVersion
        return TargetStore.target(incident, site: site, sensor: sensor, model: cameraModel)
    }

    func target(for row: ReportRow) -> Double? { incident(for: row).flatMap { target(for: $0) } }

    func evaluation(for row: ReportRow) -> EvaluationResult {
        guard let t = target(for: row) else { return .noTarget }
        guard let r = rate(row.falseCount) else { return .noData }
        return r <= t + 1e-12 ? .ok : .exceeded
    }

    var evaluationSummary: (ok: Int, evaluated: Int) {
        let evaluated = rows.map(evaluation).filter { $0 == .ok || $0 == .exceeded }
        return (evaluated.filter { $0 == .ok }.count, evaluated.count)
    }

    var overallEvaluationText: String {
        let s = evaluationSummary
        if s.evaluated == 0 { return tr("No targets defined for these event types.") }
        if s.ok == s.evaluated { return tr("✅ All %@ event types with a target are within the target false alarm rate.", "\(s.evaluated)") }
        return tr("❌ %@ of %@ event types exceed the target false alarm rate.", "\(s.evaluated - s.ok)", "\(s.evaluated)")
    }

    var setupText: String { "\(cameraModel.title) · \(sensor.title) · \(site.title)" }

    func setTarget(_ value: Double?, for incident: IncidentType) {
        TargetStore.set(value, incident, site: site, sensor: sensor, model: cameraModel)
        targetsVersion += 1
    }

    func resetTargets() {
        TargetStore.reset(site: site, sensor: sensor, model: cameraModel)
        targetDrafts = [:]
        targetsVersion += 1
    }
    @Published var cameraHint: String?
    @Published var periodText: String?
    @Published var message: String?

    var totals: ReportRow { ReportModel.sum(rows) }

    static func sum(_ rows: [ReportRow]) -> ReportRow {
        ReportRow(type: tr("Total"),
                  trueCount: rows.reduce(0) { $0 + $1.trueCount },
                  falseCount: rows.reduce(0) { $0 + $1.falseCount },
                  unrated: rows.reduce(0) { $0 + $1.unrated })
    }

    /// False alarms per camera and day for the whole system.
    func rate(_ falseCount: Int) -> Double? {
        guard cameras > 0, days > 0 else { return nil }
        return Double(falseCount) / (Double(cameras) * days)
    }

    /// False alarms per day for a single camera.
    func cameraRate(_ falseCount: Int) -> Double? {
        guard days > 0 else { return nil }
        return Double(falseCount) / days
    }

    private func videos(in dir: URL) -> [URL] {
        ((try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey],
                                                       options: [.skipsHiddenFiles])) ?? []).filter(isVideo)
    }

    /// Finds the folder containing the event type folders (e.g. sorted_videos).
    static func guessFolder(explorerRoot: URL, lastResult: URL?) -> URL {
        if let r = lastResult, isDirectory(r) { return r }
        let name = explorerRoot.lastPathComponent
        if name == trueAlarmFolder || name == falseAlarmFolder {
            return explorerRoot.deletingLastPathComponent().deletingLastPathComponent()
        }
        if hasClassFolders(explorerRoot) { return explorerRoot.deletingLastPathComponent() }
        let sorted = explorerRoot.appendingPathComponent("sorted_videos")
        if isDirectory(sorted) { return sorted }
        return explorerRoot
    }

    static func eventFolders(in dir: URL) -> [URL] {
        if hasClassFolders(dir) { return [dirURL(dir)] }
        let subdirs = ((try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.isDirectoryKey],
                                                                      options: [.skipsHiddenFiles])) ?? [])
            .filter { isDirectory($0) && $0.lastPathComponent != trueAlarmFolder && $0.lastPathComponent != falseAlarmFolder }
            .sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
        return subdirs.filter { d in
            hasClassFolders(d) || FileNode.load(d, sort: .name).contains { !$0.isDirectory }
        }.map(dirURL)
    }

    /// "abc (2).mp4" -> "abc.mp4" (duplicates created when moving)
    private static func originalName(_ name: String) -> String {
        name.replacingOccurrences(of: " \\(\\d+\\)(?=\\.[^.]+$)", with: "", options: .regularExpression)
    }

    func load(_ selected: URL) {
        var dir = dirURL(selected)
        // A "true alarm"/"false alarm" folder was chosen -> use its event type folder
        if dir.lastPathComponent == trueAlarmFolder || dir.lastPathComponent == falseAlarmFolder {
            dir = dirURL(dir.deletingLastPathComponent())
        }
        folder = dir
        message = nil
        isLoading = true
        defer { isLoading = false }

        let infoURL = (hasClassFolders(dir) ? dir.deletingLastPathComponent() : dir).appendingPathComponent(reportInfoFile)
        let info = (try? Data(contentsOf: infoURL)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        let videoInfo = info?["videos"] as? [String: [String: String]] ?? [:]
        hasCameraData = !videoInfo.isEmpty

        var allVideos: [URL] = []
        var perCamera: [String: (t: Int, f: Int, u: Int)] = [:]
        func addCamera(_ list: [URL], _ kind: Int) {
            for v in list {
                let cam = videoInfo[ReportModel.originalName(v.lastPathComponent)]?["source"] ?? tr("Unknown")
                var c = perCamera[cam] ?? (0, 0, 0)
                if kind == 0 { c.t += 1 } else if kind == 1 { c.f += 1 } else { c.u += 1 }
                perCamera[cam] = c
            }
        }

        rows = ReportModel.eventFolders(in: dir).map { d in
            let t = videos(in: d.appendingPathComponent(trueAlarmFolder))
            let f = videos(in: d.appendingPathComponent(falseAlarmFolder))
            let u = videos(in: d)
            allVideos += t + f + u
            addCamera(t, 0); addCamera(f, 1); addCamera(u, 2)
            return ReportRow(type: d.lastPathComponent, trueCount: t.count, falseCount: f.count, unrated: u.count)
        }
        cameraRows = perCamera
            .map { ReportRow(type: $0.key, trueCount: $0.value.t, falseCount: $0.value.f, unrated: $0.value.u) }
            .sorted { $0.falseCount != $1.falseCount ? $0.falseCount > $1.falseCount
                : $0.type.localizedStandardCompare($1.type) == .orderedAscending }
        if rows.isEmpty { message = tr("No event type folders with videos were found in this folder.") }

        // Cameras & period: preferably from report_info.json (written when sorting), otherwise from file dates
        var first: Date?
        var last: Date?
        cameraHint = nil
        if let info = info {
            let iso = ISO8601DateFormatter()
            if let sources = info["sources"] as? [String], !sources.isEmpty {
                cameras = sources.count
                cameraHint = tr("%@ cameras with events in the report", "\(sources.count)")
            }
            first = (info["first"] as? String).flatMap(iso.date)
            last = (info["last"] as? String).flatMap(iso.date)
        } else {
            cameras = UserDefaults.standard.integer(forKey: "reportCameras")
            cameraHint = tr("No camera info found – please enter the number (re-analyzing the ZIP provides it automatically)")
            let dates = allVideos.compactMap { try? $0.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate }
            first = dates.min()
            last = dates.max()
        }
        if let a = first, let b = last {
            days = max(1, (b.timeIntervalSince(a) / 86400).rounded(.up))
            periodText = "\(explorerDateFormatter.string(from: a)) – \(explorerDateFormatter.string(from: b))"
        } else {
            periodText = nil
        }
        applySavedSettings()
    }

    func reload() { if let f = folder { load(f) } }

    func pickFolder() {
        let panel = NSOpenPanel()
        panel.title = tr("Choose the folder with sorted videos")
        panel.canChooseDirectories = true
        panel.canChooseFiles = false
        panel.directoryURL = folder
        if panel.runModal() == .OK, let url = panel.url { load(url) }
    }

    private func savePanel(_ title: String, ext: String) -> URL? {
        let panel = NSSavePanel()
        panel.title = title
        panel.allowedContentTypes = [UTType(filenameExtension: ext) ?? .data]
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        panel.nameFieldStringValue = "False-Alarm-Report_\(f.string(from: Date())).\(ext)"
        panel.directoryURL = folder?.deletingLastPathComponent()
        return panel.runModal() == .OK ? panel.url : nil
    }

    func exportExcel() {
        guard let url = savePanel(tr("Save report as Excel"), ext: "xlsx") else { return }
        do {
            var sheets = [XLSXWriter.Sheet(name: "Report", rows: excelRows(), columnWidths: [26, 12, 12, 12, 10, 22, 30, 24, 16])]
            if hasCameraData && includeCameras {
                sheets.append(XLSXWriter.Sheet(name: tr("Cameras"), rows: cameraExcelRows(), columnWidths: [20, 12, 12, 12, 10, 22, 28]))
            }
            try XLSXWriter.write(sheets: sheets, to: url)
            NSWorkspace.shared.open(url)
        } catch {
            message = tr("Excel export failed: %@", error.localizedDescription)
        }
    }

    @MainActor
    func exportPDF() {
        guard let url = savePanel(tr("Save report as PDF"), ext: "pdf") else { return }
        let renderer = ImageRenderer(content: ReportPDFView(report: self))
        var ok = false
        renderer.render { size, draw in
            var box = CGRect(origin: .zero, size: size)
            guard let ctx = CGContext(url as CFURL, mediaBox: &box, nil) else { return }
            ctx.beginPDFPage(nil)
            draw(ctx)
            ctx.endPDFPage()
            ctx.closePDF()
            ok = true
        }
        if ok { NSWorkspace.shared.open(url) } else { message = tr("PDF export failed.") }
    }

    func excelRows() -> [[XLSXWriter.Cell]] {
        typealias C = XLSXWriter.Cell
        var out: [[C]] = [
            [.text(tr("False Alarm Report"), style: XLSXWriter.title)],
            [.text(tr("Folder")), .text(folder?.path ?? "")],
            [.text(tr("Period")), .text(periodText ?? "–")],
            [.text(tr("Number of cameras"), style: XLSXWriter.bold), .number(Double(cameras))],
            [.text(tr("Days"), style: XLSXWriter.bold), .number(days, style: XLSXWriter.decimal)],
            [.text(tr("Formula")), .text(tr("False alarm rate = false alarms ÷ (cameras × days)"))],
            [.text(tr("Camera type"), style: XLSXWriter.bold), .text(cameraModel.title)],
            [.text(tr("Camera name"), style: XLSXWriter.bold), .text(cameraName.isEmpty ? "–" : cameraName)],
            [.text(tr("Sensor"), style: XLSXWriter.bold), .text(sensor.title)],
            [.text(tr("Installation"), style: XLSXWriter.bold), .text(site.title)],
            [.text(tr("Overall evaluation"), style: XLSXWriter.bold), .text(overallEvaluationText)],
            [],
            [tr("Event type"), tr("True alarm"), tr("False alarm"), tr("Unrated"), tr("Total"),
             tr("False alarm share (rated)"), tr("False alarm rate (per camera & day)"),
             tr("Target (FA / camera & day)"), tr("Evaluation")].map { C.text($0, style: XLSXWriter.header) },
        ]
        out += tableRows(rows, firstRow: out.count + 1, rateFormula: { "IF($B$4*$B$5=0,\"\",C\($0)/($B$4*$B$5))" },
                         rate: { self.rate($0.falseCount) }, totalRate: rate(totals.falseCount),
                         target: { self.target(for: $0) }, totalEvaluation: overallEvaluationText)
        return out
    }

    func cameraExcelRows() -> [[XLSXWriter.Cell]] {
        typealias C = XLSXWriter.Cell
        var out: [[C]] = [
            [.text(tr("False Alarms per Camera"), style: XLSXWriter.title)],
            [.text(tr("Days (from sheet Report)")), .formula("Report!B5", cached: days, style: XLSXWriter.decimal)],
            [.text(tr("Formula")), .text(tr("False alarms per day = false alarms ÷ days · Total row = false ÷ (cameras × days)"))],
            [],
            [tr("Camera"), tr("True alarm"), tr("False alarm"), tr("Unrated"), tr("Total"),
             tr("False alarm share (rated)"), tr("False alarms per day")].map { C.text($0, style: XLSXWriter.header) },
        ]
        out += tableRows(cameraRows, firstRow: out.count + 1, rateFormula: { "IF(Report!$B$5=0,\"\",C\($0)/Report!$B$5)" },
                         rate: { self.cameraRate($0.falseCount) }, totalRate: rate(totals.falseCount),
                         totalRateFormula: { "IF(Report!$B$4*Report!$B$5=0,\"\",C\($0)/(Report!$B$4*Report!$B$5))" })
        return out
    }

    private func tableRows(_ data: [ReportRow], firstRow: Int, rateFormula: @escaping (Int) -> String, rate: (ReportRow) -> Double?,
                           totalRate: Double?, totalRateFormula: ((Int) -> String)? = nil,
                           target: ((ReportRow) -> Double?)? = nil, totalEvaluation: String? = nil) -> [[XLSXWriter.Cell]] {
        let okText = tr("OK"), exceededText = tr("Exceeded")
        var out: [[XLSXWriter.Cell]] = []
        for (i, r) in data.enumerated() {
            let n = firstRow + i
            out.append([
                .text(r.type),
                .number(Double(r.trueCount)),
                .number(Double(r.falseCount)),
                .number(Double(r.unrated)),
                .formula("B\(n)+C\(n)+D\(n)", cached: Double(r.total)),
                .formula("IF((B\(n)+C\(n))=0,\"\",C\(n)/(B\(n)+C\(n)))", cached: r.falseShare, style: XLSXWriter.percent),
                .formula(rateFormula(n), cached: rate(r), style: XLSXWriter.rate),
            ] + (target.map { t -> [XLSXWriter.Cell] in
                [t(r).map { .number($0, style: XLSXWriter.rate) } ?? .text(tr("No target")),
                 .formula("IF(ISNUMBER(H\(n)),IF(G\(n)=\"\",\"\",IF(G\(n)<=H\(n),\"\(okText)\",\"\(exceededText)\")),\"\")", cached: nil)]
            } ?? []))
        }
        let lastRow = firstRow + data.count - 1
        let n = lastRow + 1
        let t = ReportModel.sum(data)
        func sum(_ col: String) -> String { data.isEmpty ? "0" : "SUM(\(col)\(firstRow):\(col)\(lastRow))" }
        out.append([
            .text(tr("Total"), style: XLSXWriter.bold),
            .formula(sum("B"), cached: Double(t.trueCount), style: XLSXWriter.bold),
            .formula(sum("C"), cached: Double(t.falseCount), style: XLSXWriter.bold),
            .formula(sum("D"), cached: Double(t.unrated), style: XLSXWriter.bold),
            .formula(sum("E"), cached: Double(t.total), style: XLSXWriter.bold),
            .formula("IF((B\(n)+C\(n))=0,\"\",C\(n)/(B\(n)+C\(n)))", cached: t.falseShare, style: XLSXWriter.boldPercent),
            .formula((totalRateFormula ?? rateFormula)(n), cached: totalRate, style: XLSXWriter.boldRate),
        ] + (target != nil ? [.text(""), .text(totalEvaluation ?? "", style: XLSXWriter.bold)] : []))
        return out
    }
}

/// Minimal .xlsx writer (Office Open XML) without external libraries.
enum XLSXWriter {
    static let normal = 0, bold = 1, rate = 2, boldRate = 3, percent = 4, boldPercent = 5, title = 6, header = 7, decimal = 8

    enum Cell {
        case text(String, style: Int = 0)
        case number(Double, style: Int = 0)
        case formula(String, cached: Double?, style: Int = 0)
    }

    struct Sheet {
        let name: String
        let rows: [[Cell]]
        let columnWidths: [Double]
    }

    private static func esc(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
    }

    private static func column(_ i: Int) -> String { String(UnicodeScalar(UInt8(65 + i))) }

    private static func sheetXML(_ sheet: Sheet) -> String {
        var rowsXML = ""
        for (r, row) in sheet.rows.enumerated() {
            let rn = r + 1
            rowsXML += "<row r=\"\(rn)\">"
            for (c, cell) in row.enumerated() {
                let ref = "\(column(c))\(rn)"
                switch cell {
                case let .text(s, style):
                    rowsXML += "<c r=\"\(ref)\" s=\"\(style)\" t=\"inlineStr\"><is><t xml:space=\"preserve\">\(esc(s))</t></is></c>"
                case let .number(v, style):
                    rowsXML += "<c r=\"\(ref)\" s=\"\(style)\"><v>\(v)</v></c>"
                case let .formula(f, cached, style):
                    rowsXML += "<c r=\"\(ref)\" s=\"\(style)\"><f>\(esc(f))</f>\(cached.map { "<v>\($0)</v>" } ?? "")</c>"
                }
            }
            rowsXML += "</row>"
        }
        let cols = sheet.columnWidths.enumerated()
            .map { "<col min=\"\($0.offset + 1)\" max=\"\($0.offset + 1)\" width=\"\($0.element)\" customWidth=\"1\"/>" }
            .joined()
        return """
        <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\
        <cols>\(cols)</cols><sheetData>\(rowsXML)</sheetData></worksheet>
        """
    }

    static func write(sheets: [Sheet], to url: URL) throws {
        let ids = Array(1...sheets.count)
        let sheetOverrides = ids.map {
            "<Override PartName=\"/xl/worksheets/sheet\($0).xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
        }.joined()
        let sheetEntries = zip(ids, sheets).map { "<sheet name=\"\(esc($1.name))\" sheetId=\"\($0)\" r:id=\"rId\($0)\"/>" }.joined()
        let sheetRels = ids.map {
            "<Relationship Id=\"rId\($0)\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet\($0).xml\"/>"
        }.joined()

        var files: [String: String] = [
            "[Content_Types].xml": """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\
            <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\
            <Default Extension="xml" ContentType="application/xml"/>\
            <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>\
            \(sheetOverrides)\
            <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>\
            </Types>
            """,
            "_rels/.rels": """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\
            <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>\
            </Relationships>
            """,
            "xl/workbook.xml": """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">\
            <sheets>\(sheetEntries)</sheets>\
            <calcPr calcId="191029" fullCalcOnLoad="1"/>\
            </workbook>
            """,
            "xl/_rels/workbook.xml.rels": """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\
            \(sheetRels)\
            <Relationship Id="rId\(sheets.count + 1)" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>\
            </Relationships>
            """,
            "xl/styles.xml": """
            <?xml version="1.0" encoding="UTF-8" standalone="yes"?>
            <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\
            <numFmts count="1"><numFmt numFmtId="164" formatCode="0.000"/></numFmts>\
            <fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>\
            <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>\
            <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/><bgColor indexed="64"/></patternFill></fill></fills>\
            <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>\
            <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>\
            <cellXfs count="9">\
            <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>\
            <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>\
            <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>\
            <xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>\
            <xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>\
            <xf numFmtId="10" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>\
            <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>\
            <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>\
            <xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>\
            </cellXfs>\
            <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>\
            </styleSheet>
            """,
        ]
        for (id, sheet) in zip(ids, sheets) { files["xl/worksheets/sheet\(id).xml"] = sheetXML(sheet) }

        let fm = FileManager.default
        let tmp = fm.temporaryDirectory.appendingPathComponent("xlsx-\(UUID().uuidString)")
        defer { try? fm.removeItem(at: tmp) }
        for (path, content) in files {
            let target = tmp.appendingPathComponent(path)
            try fm.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            try content.write(to: target, atomically: true, encoding: .utf8)
        }
        let zipFile = tmp.appendingPathComponent("out.xlsx")
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/zip")
        p.currentDirectoryURL = tmp
        p.arguments = ["-X", "-q", "-r", zipFile.path, "[Content_Types].xml", "_rels", "xl"]
        try p.run()
        p.waitUntilExit()
        guard p.terminationStatus == 0 else { throw SortError(message: "zip failed (code \(p.terminationStatus))") }
        if fm.fileExists(atPath: url.path) { try fm.removeItem(at: url) }
        try fm.moveItem(at: zipFile, to: url)
    }
}

// MARK: - Report views

struct ReportTable: View {
    let firstColumn: String
    let rows: [ReportRow]
    let total: ReportRow
    let rateTitle: String
    let rate: (ReportRow) -> Double?
    let totalRate: Double?
    var target: ((ReportRow) -> Double?)? = nil
    var evaluation: ((ReportRow) -> EvaluationResult)? = nil
    var totalEvaluation: (ok: Int, evaluated: Int)? = nil

    var body: some View {
        Grid(alignment: .trailing, horizontalSpacing: 16, verticalSpacing: 7) {
            GridRow {
                header(firstColumn, leading: true)
                header(tr("True"))
                header(tr("False"))
                header(tr("Unrated"))
                header(tr("Total"))
                header(tr("False alarm share"))
                header(rateTitle)
                if target != nil {
                    header(tr("Target"))
                    header(tr("Evaluation"), leading: true)
                }
            }
            Divider().gridCellUnsizedAxes(.horizontal)
            ForEach(rows) { r in row(r, bold: false, rate: rate(r)) }
            Divider().gridCellUnsizedAxes(.horizontal)
            row(total, bold: true, rate: totalRate)
        }
    }

    private func header(_ text: String, leading: Bool = false) -> some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.secondary)
            .gridColumnAlignment(leading ? .leading : .trailing)
    }

    private func row(_ r: ReportRow, bold: Bool, rate: Double?) -> some View {
        let w: Font.Weight = bold ? .bold : .regular
        return GridRow {
            Text(r.type).fontWeight(w)
            Text("\(r.trueCount)").fontWeight(w).foregroundStyle(.green)
            Text("\(r.falseCount)").fontWeight(w).foregroundStyle(.red)
            Text("\(r.unrated)").fontWeight(w).foregroundStyle(.secondary)
            Text("\(r.total)").fontWeight(w)
            Text(r.falseShare.map { String(format: "%.1f %%", $0 * 100) } ?? "–").fontWeight(w)
            Text(rate.map { String(format: "%.3f", $0) } ?? "–").fontWeight(w)
            if let target = target {
                if bold {
                    Text("")
                    if let te = totalEvaluation, te.evaluated > 0 {
                        Text(te.ok == te.evaluated ? "✅ \(te.ok)/\(te.evaluated)" : "❌ \(te.ok)/\(te.evaluated)")
                            .fontWeight(.bold)
                            .foregroundStyle(te.ok == te.evaluated ? Color.green : Color.red)
                    } else {
                        Text("–")
                    }
                } else {
                    let t = target(r)
                    Text(t.map { String(format: "%.3f", $0) } ?? "–").foregroundStyle(.secondary)
                    evaluationCell(evaluation?(r) ?? .noTarget, rate: rate, target: t)
                }
            }
        }
        .monospacedDigit()
    }

    @ViewBuilder
    private func evaluationCell(_ e: EvaluationResult, rate: Double?, target: Double?) -> some View {
        switch e {
        case .ok:
            Text("✅ " + e.text).foregroundStyle(.green)
        case .exceeded:
            let factor = (rate ?? 0) / max(target ?? 1, 1e-9)
            Text("❌ " + e.text + String(format: " (%.1f×)", factor)).foregroundStyle(.red)
        case .noTarget:
            Text(e.text).foregroundStyle(.secondary)
        case .noData:
            Text("–").foregroundStyle(.secondary)
        }
    }
}

struct ChartPoint: Identifiable {
    let id = UUID()
    let group: String
    let status: String
    let count: Int
}

struct ReportChart: View {
    let rows: [ReportRow]
    let title: String

    private var points: [ChartPoint] {
        rows.flatMap { r in
            [ChartPoint(group: r.type, status: tr("True"), count: r.trueCount),
             ChartPoint(group: r.type, status: tr("False"), count: r.falseCount),
             ChartPoint(group: r.type, status: tr("Unrated"), count: r.unrated)]
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.subheadline.weight(.semibold))
            Chart(points) { p in
                BarMark(x: .value(tr("Group"), p.group), y: .value(tr("Videos"), p.count))
                    .foregroundStyle(by: .value(tr("Status"), p.status))
            }
            .chartForegroundStyleScale([tr("True"): Color.green, tr("False"): Color.red, tr("Unrated"): Color.gray.opacity(0.35)])
            .chartXAxis {
                AxisMarks { _ in
                    AxisValueLabel(orientation: rows.count > 6 ? .verticalReversed : .horizontal)
                }
            }
            .frame(height: 220)
        }
    }
}

struct ReportSheet: View {
    @ObservedObject var app: AppState
    @ObservedObject var report: ReportModel

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Image(systemName: "tablecells")
                    .font(.title2)
                    .foregroundStyle(accent)
                Text(tr("Report"))
                    .font(.title2.weight(.bold))
                Spacer()
                Button(tr("Close")) { app.showReport = false }
                    .keyboardShortcut(.cancelAction)
            }

            Card {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 8) {
                        Image(systemName: "folder.fill").foregroundStyle(accent)
                        Text(report.folder?.path ?? tr("No folder selected"))
                            .lineLimit(1)
                            .truncationMode(.middle)
                        Spacer()
                        Button(tr("Choose Folder…")) { report.pickFolder() }
                        Button { report.reload() } label: { Image(systemName: "arrow.clockwise") }
                            .help(tr("Recount"))
                    }
                    Divider()
                    Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 10) {
                        GridRow {
                            settingLabel(tr("Camera type"))
                            segmented($report.cameraModel, CameraModel.allCases) { $0.title }
                            settingLabel(tr("Camera name"))
                                .padding(.leading, 24)
                            TextField(tr("e.g. FLIR ITS-Series AI"), text: $report.cameraName)
                                .textFieldStyle(.roundedBorder)
                                .frame(width: 260)
                        }
                        GridRow {
                            settingLabel(tr("Sensor"))
                            segmented($report.sensor, SensorType.allCases) { $0.title }
                            settingLabel(tr("Number of cameras"))
                                .padding(.leading, 24)
                            TextField("", value: $report.cameras, format: .number)
                                .textFieldStyle(.roundedBorder)
                                .frame(width: 90)
                        }
                        GridRow {
                            settingLabel(tr("Installation"))
                            segmented($report.site, InstallationSite.allCases) { $0.title }
                            settingLabel(tr("Days"))
                                .padding(.leading, 24)
                            TextField("", value: $report.days, format: .number.precision(.fractionLength(0...2)))
                                .textFieldStyle(.roundedBorder)
                                .frame(width: 90)
                        }
                    }
                    Divider()
                    HStack(alignment: .center, spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
                            if let p = report.periodText {
                                Label(tr("Period: %@", p), systemImage: "calendar")
                            }
                            if let hint = report.cameraHint {
                                Label(hint, systemImage: "video")
                            }
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        Spacer()
                        Button {
                            report.showTargetEditor = true
                        } label: {
                            Label(tr("Edit Targets…"), systemImage: "target")
                        }
                        .popover(isPresented: $report.showTargetEditor, arrowEdge: .bottom) {
                            TargetEditor(report: report)
                        }
                    }
                }
            }

            HStack {
                Picker("", selection: $report.grouping) {
                    ForEach(ReportGrouping.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                .labelsHidden()
                .frame(width: 320)
                Spacer()
            }

            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Card { content }
                }
            }

            HStack {
                Toggle(tr("Include false alarms per camera in export"), isOn: $report.includeCameras)
                    .toggleStyle(.checkbox)
                    .disabled(!report.hasCameraData)
                    .help(tr("Adds the false alarms per camera to the PDF and as a separate Excel sheet"))
                if let msg = report.message {
                    Text(msg).font(.callout).foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    report.exportPDF()
                } label: {
                    Label(tr("Export PDF…"), systemImage: "doc.richtext")
                }
                .controlSize(.large)
                .disabled(report.rows.isEmpty)
                Button {
                    report.exportExcel()
                } label: {
                    Label(tr("Export to Excel…"), systemImage: "square.and.arrow.up")
                }
                .buttonStyle(.borderedProminent)
                .tint(accent)
                .controlSize(.large)
                .disabled(report.rows.isEmpty)
            }
        }
        .padding(22)
        .frame(width: 960, height: 860)
        .background(Color(red: 0.95, green: 0.96, blue: 0.98))
        .preferredColorScheme(.light)
    }

    private func settingLabel(_ title: String) -> some View {
        Text(title)
            .foregroundStyle(.secondary)
            .gridColumnAlignment(.trailing)
    }

    private func segmented<T: Hashable & Identifiable>(_ selection: Binding<T>, _ options: [T],
                                                       title: @escaping (T) -> String) -> some View {
        Picker("", selection: selection) {
            ForEach(options) { Text(title($0)).tag($0) }
        }
        .pickerStyle(.segmented)
        .labelsHidden()
        .frame(width: 220, alignment: .leading)
    }

    private func labeled<Content: View>(_ title: String, @ViewBuilder _ content: () -> Content) -> some View {
        HStack(spacing: 6) {
            Text(title).foregroundStyle(.secondary)
            content()
        }
    }

    @ViewBuilder
    private var content: some View {
        VStack(alignment: .leading, spacing: 14) {
            if report.grouping == .eventType {
                EvaluationBanner(report: report)
                ReportTable(firstColumn: tr("Event type"), rows: report.rows, total: report.totals,
                            rateTitle: tr("False alarm rate"), rate: { report.rate($0.falseCount) },
                            totalRate: report.rate(report.totals.falseCount),
                            target: { report.target(for: $0) }, evaluation: { report.evaluation(for: $0) },
                            totalEvaluation: report.evaluationSummary)
                Text(tr("False alarm rate = false ÷ (cameras × days) · False alarm share = false ÷ (true + false)"))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                if !report.rows.isEmpty {
                    ReportChart(rows: report.rows, title: tr("Videos per event type"))
                }
            } else if !report.hasCameraData {
                Label(tr("No camera data for this folder. Analyze the ZIP file again (⌘O) – the camera of each video is stored automatically."),
                      systemImage: "info.circle")
                    .foregroundStyle(.secondary)
            } else {
                ReportTable(firstColumn: tr("Camera"), rows: report.cameraRows, total: report.totals,
                            rateTitle: tr("False alarms / day"), rate: { report.cameraRate($0.falseCount) },
                            totalRate: report.rate(report.totals.falseCount))
                Text(tr("False alarms / day = false ÷ days (per camera) · Total row = false ÷ (cameras × days)"))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                ReportChart(rows: report.cameraRows, title: tr("Videos per camera (sorted by false alarms)"))
            }
            if report.totals.unrated > 0 {
                Label(tr("%@ videos have not been rated yet.", "\(report.totals.unrated)"), systemImage: "exclamationmark.triangle")
                    .font(.caption)
                    .foregroundStyle(.orange)
            }
        }
    }
}

/// Static layout that is rendered into the PDF export.
struct ReportPDFView: View {
    @ObservedObject var report: ReportModel

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(tr("False Alarm Report"))
                .font(.system(size: 26, weight: .bold))
            VStack(alignment: .leading, spacing: 4) {
                line(tr("Folder"), report.folder?.path ?? "–")
                line(tr("Period"), report.periodText ?? "–")
                line(tr("Camera type"), report.cameraModel.title)
                line(tr("Camera name"), report.cameraName.isEmpty ? "–" : report.cameraName)
                line(tr("Sensor"), report.sensor.title)
                line(tr("Installation"), report.site.title)
                line(tr("Number of cameras"), "\(report.cameras)")
                line(tr("Days"), String(format: "%g", report.days))
                line(tr("Created"), explorerDateFormatter.string(from: Date()))
            }
            .font(.callout)

            section(tr("By event type"))
            EvaluationBanner(report: report)
            ReportTable(firstColumn: tr("Event type"), rows: report.rows, total: report.totals,
                        rateTitle: tr("False alarm rate"), rate: { report.rate($0.falseCount) },
                        totalRate: report.rate(report.totals.falseCount),
                        target: { report.target(for: $0) }, evaluation: { report.evaluation(for: $0) },
                        totalEvaluation: report.evaluationSummary)
            Text(tr("False alarm rate = false ÷ (cameras × days) · False alarm share = false ÷ (true + false)"))
                .font(.caption)
                .foregroundStyle(.secondary)
            ReportChart(rows: report.rows, title: tr("Videos per event type"))

            if report.hasCameraData && report.includeCameras {
                section(tr("By camera"))
                ReportTable(firstColumn: tr("Camera"), rows: report.cameraRows, total: report.totals,
                            rateTitle: tr("False alarms / day"), rate: { report.cameraRate($0.falseCount) },
                            totalRate: report.rate(report.totals.falseCount))
                ReportChart(rows: report.cameraRows, title: tr("Videos per camera"))
            }
        }
        .padding(40)
        .frame(width: 900, alignment: .leading)
        .background(Color.white)
        .environment(\.colorScheme, .light)
    }

    private func section(_ title: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.title3.weight(.semibold))
            Rectangle().fill(accent).frame(height: 2)
        }
        .padding(.top, 6)
    }

    private func line(_ k: String, _ v: String) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Text(k).foregroundStyle(.secondary).frame(width: 140, alignment: .leading)
            Text(v)
        }
    }
}

// MARK: - Evaluation views

struct EvaluationBanner: View {
    @ObservedObject var report: ReportModel

    var body: some View {
        let s = report.evaluationSummary
        let color: Color = s.evaluated == 0 ? .secondary : (s.ok == s.evaluated ? .green : .red)
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text(tr("Overall evaluation")).font(.headline)
                Text(tr("Targets: %@", report.setupText))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                if !report.cameraName.isEmpty {
                    Text("· " + report.cameraName).font(.caption).foregroundStyle(.secondary)
                }
            }
            Text(report.overallEvaluationText)
                .font(.callout.weight(.semibold))
                .foregroundStyle(color)
            if report.totals.unrated > 0 && s.evaluated > 0 {
                Text(tr("Preliminary – %@ videos are not rated yet.", "\(report.totals.unrated)"))
                    .font(.caption)
                    .foregroundStyle(.orange)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 8).fill(color.opacity(0.08)))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(color.opacity(0.35)))
    }
}

struct TargetEditor: View {
    @ObservedObject var report: ReportModel

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(tr("Target false alarm rate (per camera & day)")).font(.headline)
            Text(report.setupText).font(.callout).foregroundStyle(.secondary)
            Grid(alignment: .leading, horizontalSpacing: 14, verticalSpacing: 6) {
                ForEach(IncidentType.allCases) { i in
                    GridRow {
                        Text(i.title)
                        TextField(tr("none"), text: binding(i))
                            .textFieldStyle(.roundedBorder)
                            .frame(width: 80)
                            .multilineTextAlignment(.trailing)
                        Text(tr("Default: %@", format(defaultTarget(i, site: report.site, sensor: report.sensor, model: report.cameraModel))))
                            .font(.caption)
                            .foregroundStyle(TargetStore.isCustom(i, site: report.site, sensor: report.sensor, model: report.cameraModel)
                                             ? Color.orange : Color.secondary)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(tr("Empty field = no target."))
                Text(tr("Fallen objects (visual): with active classification 0.01 (tunnel) / 0.15 (outdoor)."))
                Text(tr("Level of Service 3 / 4 are evaluated as Queue."))
            }
            .font(.caption)
            .foregroundStyle(.secondary)
            HStack {
                Button(tr("Reset to Defaults")) { report.resetTargets() }
                Spacer()
                Button(tr("Done")) { report.showTargetEditor = false }
                    .keyboardShortcut(.defaultAction)
            }
        }
        .padding(18)
        .frame(width: 440)
    }

    private func format(_ v: Double?) -> String { v.map { String(format: "%g", $0) } ?? tr("none") }

    private func binding(_ i: IncidentType) -> Binding<String> {
        Binding(
            get: { report.targetDrafts[i] ?? report.target(for: i).map { String(format: "%g", $0) } ?? "" },
            set: { text in
                report.targetDrafts[i] = text
                let t = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
                if t.isEmpty { report.setTarget(nil, for: i) }
                else if let v = Double(t), v >= 0 { report.setTarget(v, for: i) }
            }
        )
    }
}
