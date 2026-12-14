import ExpoModulesCore
import Foundation
import WidgetKit

public final class LuneaWidgetBridge: Module {
  public func definition() -> ModuleDefinition {
    Name("LuneaWidgetBridge")
    AsyncFunction("sync") { (day: Int, total: Int, expiry: Double) throws -> Void in
      let manager = FileManager.default
      defer { WidgetCenter.shared.reloadTimelines(ofKind: "LuneaJournal") }
      guard let container = manager.containerURL(forSecurityApplicationGroupIdentifier: "group.app.lunea.mobile.widget") else {
        throw CocoaError(.fileNoSuchFile)
      }
      let directory = container.appendingPathComponent("Library/Caches", isDirectory: true)
      try manager.createDirectory(at: directory, withIntermediateDirectories: true)
      let file = directory.appendingPathComponent("lunea-day.json")
      if manager.fileExists(atPath: file.path) { try manager.removeItem(at: file) }
      let remaining = expiry / 1000 - Date().timeIntervalSince1970
      guard (1...90).contains(day), remaining > 0, remaining <= 26 * 3600 else { return }
      let data = try JSONSerialization.data(withJSONObject: ["day": day, "total": total, "expiry": expiry] as [String: Any])
      try data.write(to: file, options: [.atomic, .completeFileProtection])
    }.runOnQueue(.main)
  }
}
