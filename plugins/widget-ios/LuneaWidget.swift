import SwiftUI
import WidgetKit

private struct CycleDay: Decodable {
    let day: Int
    let total: Int
    let expiry: Double

    static func read() -> CycleDay? {
        let manager = FileManager.default
        guard let file = manager.containerURL(forSecurityApplicationGroupIdentifier: "group.app.lunea.mobile.widget")?
            .appendingPathComponent("Library/Caches/lunea-day.json"),
            let data = try? Data(contentsOf: file),
            let value = try? JSONDecoder().decode(CycleDay.self, from: data) else { return nil }
        let remaining = value.expiry / 1000 - Date().timeIntervalSince1970
        guard (1...90).contains(value.day), remaining > 0, remaining <= 26 * 3600 else { return nil }
        return value
    }
}

private struct JournalEntry: TimelineEntry {
    let date: Date
    let cycle: CycleDay?

    init(date: Date = Date(), cycle: CycleDay? = nil) {
        self.date = date
        self.cycle = cycle
    }
}

private struct JournalProvider: TimelineProvider {
    func placeholder(in context: Context) -> JournalEntry { JournalEntry() }
    func getSnapshot(in context: Context, completion: @escaping (JournalEntry) -> Void) {
        completion(JournalEntry())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<JournalEntry>) -> Void) {
        guard let cycle = CycleDay.read() else {
            completion(Timeline(entries: [JournalEntry()], policy: .never))
            return
        }
        let expiry = Date(timeIntervalSince1970: cycle.expiry / 1000)
        completion(Timeline(entries: [JournalEntry(cycle: cycle), JournalEntry(date: expiry)], policy: .never))
    }
}

private struct JournalShortcut: View {
    let cycle: CycleDay?
    private let rose = Color(red: 0.86, green: 0.14, blue: 0.35)
    private var progress: CGFloat {
        guard let cycle = cycle, cycle.total >= cycle.day, cycle.total <= 366 else { return 1 }
        return CGFloat(cycle.day) / CGFloat(cycle.total)
    }
    var body: some View {
        let shortcut = ZStack {
            Circle().stroke(Color.secondary.opacity(0.18), lineWidth: 10)
            Circle().trim(from: 0, to: progress)
                .stroke(AngularGradient(colors: [rose, .orange, .mint, .purple, rose], center: .center),
                        style: StrokeStyle(lineWidth: 10, lineCap: .round))
                .rotationEffect(.degrees(-90))
            if let cycle = cycle {
                Text("J\(cycle.day)").font(.title2.bold()).minimumScaleFactor(0.6)
            } else {
                Image(systemName: "moon.stars").font(.title).foregroundColor(rose)
            }
        }
        .padding(9)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(cycle.map { "Jour \($0.day) du cycle. Ouvrir Lunea" } ?? "Ouvrir Lunea"))
        .privacySensitive(cycle != nil)
        .widgetURL(URL(string: "lunea://journal"))
        if #available(iOS 17.0, *) {
            shortcut.containerBackground(.background, for: .widget)
        } else {
            shortcut
        }
    }
}

@main
struct LuneaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "LuneaJournal", provider: JournalProvider()) { entry in
            JournalShortcut(cycle: entry.cycle)
        }
        .configurationDisplayName("Journal")
        .description("Ouvrez Lunea. Le jour du cycle reste masqué sauf activation dans les réglages.")
        .supportedFamilies([.systemSmall])
    }
}
