import SwiftUI

struct ContentView: View {
    @Environment(AudioEngine.self) private var audio

    var body: some View {
        TabView {
            WaterEjectView()
                .tabItem {
                    Label("Water Eject", systemImage: "drop.fill")
                }
            NoiseGeneratorView()
                .tabItem {
                    Label("Noise", systemImage: "waveform")
                }
        }
        .alert("Couldn't play sound", isPresented: errorIsPresented) {
            Button("OK") { audio.errorMessage = nil }
        } message: {
            Text(audio.errorMessage ?? "")
        }
    }

    private var errorIsPresented: Binding<Bool> {
        Binding(
            get: { audio.errorMessage != nil },
            set: { if !$0 { audio.errorMessage = nil } }
        )
    }
}

#Preview {
    ContentView()
        .environment(AudioEngine())
}
