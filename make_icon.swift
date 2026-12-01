// Generates AppIcon.icns: swift make_icon.swift
import AppKit

func render(size: CGFloat) -> NSBitmapImageRep {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(size), pixelsHigh: Int(size),
                               bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                               colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let s = size / 1024

    // macOS icon grid: 824×824 body with ~185 corner radius
    let body = NSRect(x: 100 * s, y: 100 * s, width: 824 * s, height: 824 * s)
    let path = NSBezierPath(roundedRect: body, xRadius: 185 * s, yRadius: 185 * s)
    NSGraphicsContext.current?.saveGraphicsState()
    let shadow = NSShadow()
    shadow.shadowColor = NSColor.black.withAlphaComponent(0.25)
    shadow.shadowBlurRadius = 18 * s
    shadow.shadowOffset = NSSize(width: 0, height: -8 * s)
    shadow.set()
    NSColor.white.setFill()
    path.fill()
    NSGraphicsContext.current?.restoreGraphicsState()
    NSGradient(colors: [NSColor(red: 0.0, green: 0.47, blue: 0.93, alpha: 1),
                        NSColor(red: 0.27, green: 0.30, blue: 0.86, alpha: 1)])!
        .draw(in: path, angle: -60)

    func symbol(_ name: String, _ pt: CGFloat, _ colors: [NSColor], in rect: NSRect) {
        let cfg = NSImage.SymbolConfiguration(pointSize: pt * s, weight: .semibold)
            .applying(.init(paletteColors: colors))
        guard let img = NSImage(systemSymbolName: name, accessibilityDescription: nil)?
            .withSymbolConfiguration(cfg) else { return }
        let sz = img.size
        let scale = min(rect.width / sz.width, rect.height / sz.height)
        let w = sz.width * scale, h = sz.height * scale
        img.draw(in: NSRect(x: rect.midX - w / 2, y: rect.midY - h / 2, width: w, height: h))
    }

    // Film strip
    symbol("film", 420, [.white], in: NSRect(x: 210 * s, y: 300 * s, width: 520 * s, height: 460 * s))

    // Badge: magnifier with alert
    let badge = NSRect(x: 560 * s, y: 150 * s, width: 320 * s, height: 320 * s)
    let badgePath = NSBezierPath(ovalIn: badge)
    NSGraphicsContext.current?.saveGraphicsState()
    let bShadow = NSShadow()
    bShadow.shadowColor = NSColor.black.withAlphaComponent(0.3)
    bShadow.shadowBlurRadius = 14 * s
    bShadow.shadowOffset = NSSize(width: 0, height: -6 * s)
    bShadow.set()
    NSColor.white.setFill()
    badgePath.fill()
    NSGraphicsContext.current?.restoreGraphicsState()
    symbol("exclamationmark.triangle.fill", 200, [.white, NSColor(red: 0.96, green: 0.45, blue: 0.1, alpha: 1)],
           in: badge.insetBy(dx: 62 * s, dy: 62 * s))

    NSGraphicsContext.restoreGraphicsState()
    return rep
}

let fm = FileManager.default
let iconset = URL(fileURLWithPath: "AppIcon.iconset")
try? fm.removeItem(at: iconset)
try! fm.createDirectory(at: iconset, withIntermediateDirectories: true)
for base in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let px = CGFloat(base * scale)
        let name = scale == 1 ? "icon_\(base)x\(base).png" : "icon_\(base)x\(base)@2x.png"
        let data = render(size: px).representation(using: .png, properties: [:])!
        try! data.write(to: iconset.appendingPathComponent(name))
    }
}
let p = Process()
p.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
p.arguments = ["-c", "icns", "AppIcon.iconset", "-o", "AppIcon.icns"]
try! p.run()
p.waitUntilExit()
try? fm.removeItem(at: iconset)
print(p.terminationStatus == 0 ? "✅ AppIcon.icns created" : "❌ iconutil failed")
