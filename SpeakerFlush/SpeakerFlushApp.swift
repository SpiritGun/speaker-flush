import SwiftUI

@main
struct SpeakerFlushApp: App {
    @State private var audio = AudioEngine()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(audio)
        }
    }
}
