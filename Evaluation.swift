import Foundation

// MARK: - Evaluation targets (false alarms per camera and day)

enum CameraModel: String, CaseIterable, Identifiable {
    case ai, xml2
    var id: String { rawValue }
    var title: String { self == .ai ? "AI" : "xml2" }
}

enum SensorType: String, CaseIterable, Identifiable {
    case visual, thermal
    var id: String { rawValue }
    var title: String { self == .visual ? tr("Visual") : tr("Thermal") }
}

enum InstallationSite: String, CaseIterable, Identifiable {
    case tunnel, outdoor
    var id: String { rawValue }
    var title: String { self == .tunnel ? tr("Tunnel") : tr("Outdoor") }
}

enum IncidentType: String, CaseIterable, Identifiable {
    case stoppedVehicle, queue, wrongWay, smoke, fire, pedestrians, fallenObjects, underspeed, overspeed
    var id: String { rawValue }

    var title: String {
        switch self {
        case .stoppedVehicle: return tr("Stopped vehicle")
        case .queue: return tr("Queue")
        case .wrongWay: return tr("Wrong-way driver")
        case .smoke: return tr("Smoke")
        case .fire: return tr("Fire")
        case .pedestrians: return tr("Pedestrians")
        case .fallenObjects: return tr("Fallen objects")
        case .underspeed: return tr("Underspeed")
        case .overspeed: return tr("Overspeed")
        }
    }

    /// Maps an event type folder name from the report (e.g. "Stopped_Vehicle", "Level_of_Service_3") to an incident type.
    static func from(eventType name: String) -> IncidentType? {
        let n = name.lowercased().filter { $0.isLetter }
        if n.contains("stopped") { return .stoppedVehicle }
        if n.contains("levelofservice") || n.contains("queue") || n.contains("congestion") || n.contains("stau") { return .queue }
        if n.contains("inverse") || n.contains("wrongway") || n.contains("ghost") || n.contains("contresens") { return .wrongWay }
        if n.contains("smoke") || n.contains("rauch") || n.contains("fumee") { return .smoke }
        if n.contains("fire") || n.contains("brand") || n.contains("feu") { return .fire }
        if n.contains("pedestrian") || n.contains("person") || n.contains("fussg") || n.contains("pieton") { return .pedestrians }
        if n.contains("fallen") || n.contains("object") || n.contains("debris") { return .fallenObjects }
        if n.contains("underspeed") || n.contains("slow") { return .underspeed }
        if n.contains("overspeed") || n.contains("speeding") { return .overspeed }
        return nil
    }
}

/// Default targets from the specification tables ("Traffic incident detection inside tunnels / outdoors").
/// The tables apply to AI cameras; xml2 uses the same values for now (editable in the app).
func defaultTarget(_ incident: IncidentType, site: InstallationSite, sensor: SensorType, model: CameraModel) -> Double? {
    switch (site, sensor) {
    case (.tunnel, .visual):
        switch incident {
        case .stoppedVehicle: return 0.01
        case .queue, .wrongWay: return 0.015
        case .smoke: return 0.025
        case .fire: return nil
        case .pedestrians: return 0.01
        case .fallenObjects: return 0.05
        case .underspeed, .overspeed: return 0.01
        }
    case (.tunnel, .thermal):
        switch incident {
        case .stoppedVehicle: return 0.01
        case .queue, .wrongWay: return 0.015
        case .smoke: return nil
        case .fire: return 0.01
        case .pedestrians: return 0.01
        case .fallenObjects: return 0.05
        case .underspeed, .overspeed: return 0.01
        }
    case (.outdoor, .visual):
        switch incident {
        case .stoppedVehicle: return 0.05
        case .queue, .wrongWay: return 0.02
        case .smoke, .fire: return nil
        case .pedestrians: return 0.05
        case .fallenObjects: return 0.25
        case .underspeed, .overspeed: return 0.05
        }
    case (.outdoor, .thermal):
        switch incident {
        case .stoppedVehicle: return 0.05
        case .queue, .wrongWay: return 0.02
        case .smoke, .fire: return nil
        case .pedestrians: return 0.05
        case .fallenObjects: return 0.05
        case .underspeed, .overspeed: return 0.05
        }
    }
}

/// Stores user-edited targets; key "model|site|sensor|incident", value < 0 = "no target".
enum TargetStore {
    private static let key = "falseAlarmTargets"

    private static func k(_ i: IncidentType, _ s: InstallationSite, _ t: SensorType, _ m: CameraModel) -> String {
        "\(m.rawValue)|\(s.rawValue)|\(t.rawValue)|\(i.rawValue)"
    }

    private static var overrides: [String: Double] {
        get { UserDefaults.standard.dictionary(forKey: key) as? [String: Double] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }

    static func target(_ i: IncidentType, site: InstallationSite, sensor: SensorType, model: CameraModel) -> Double? {
        if let v = overrides[k(i, site, sensor, model)] { return v < 0 ? nil : v }
        return defaultTarget(i, site: site, sensor: sensor, model: model)
    }

    static func isCustom(_ i: IncidentType, site: InstallationSite, sensor: SensorType, model: CameraModel) -> Bool {
        overrides[k(i, site, sensor, model)] != nil
    }

    static func set(_ value: Double?, _ i: IncidentType, site: InstallationSite, sensor: SensorType, model: CameraModel) {
        var o = overrides
        let def = defaultTarget(i, site: site, sensor: sensor, model: model)
        if value == def { o.removeValue(forKey: k(i, site, sensor, model)) } else { o[k(i, site, sensor, model)] = value ?? -1 }
        overrides = o
    }

    static func reset(site: InstallationSite, sensor: SensorType, model: CameraModel) {
        var o = overrides
        for i in IncidentType.allCases { o.removeValue(forKey: k(i, site, sensor, model)) }
        overrides = o
    }
}

enum EvaluationResult {
    case ok, exceeded, noTarget, noData

    var symbol: String {
        switch self {
        case .ok: return "✅"
        case .exceeded: return "❌"
        case .noTarget, .noData: return "–"
        }
    }

    var text: String {
        switch self {
        case .ok: return tr("OK")
        case .exceeded: return tr("Exceeded")
        case .noTarget: return tr("No target")
        case .noData: return "–"
        }
    }
}
