import SwiftUI
import WidgetKit

// This extension intentionally has no entitlement to read the journal.
struct JournalEntry: TimelineEntry {
    let date = Date()
}

struct JournalProvider: TimelineProvider {
    func placeholder(in context: Context) -> JournalEntry { JournalEntry() }
    func getSnapshot(in context: Context, completion: @escaping (JournalEntry) -> Void) {
        completion(JournalEntry())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<JournalEntry>) -> Void) {
        completion(Timeline(entries: [JournalEntry()], policy: .never))
    }
}

struct JournalShortcut: View {
    private let rose = Color(red: 0.86, green: 0.14, blue: 0.35)
    var body: some View {
        let shortcut = ZStack {
            Circle().stroke(AngularGradient(colors: [rose, .orange, .mint, .purple, rose], center: .center, startAngle: .degrees(-90), endAngle: .degrees(270)), lineWidth: 10)
            Image(systemName: "moon.stars").font(.title).foregroundColor(rose)
        }
        .padding(9)
        .accessibilityLabel("Ouvrir mon journal")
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
        StaticConfiguration(kind: "LuneaJournal", provider: JournalProvider()) { _ in
            JournalShortcut()
        }
        .configurationDisplayName("Journal")
        .description("Ouvrez Lunea sans afficher vos données privées.")
        .supportedFamilies([.systemSmall])
    }
}
