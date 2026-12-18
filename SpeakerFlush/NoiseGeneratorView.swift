import SwiftUI

struct NoiseGeneratorView: View {
    @Environment(AudioEngine.self) private var audio

    @State private var noise: Waveform = .white
    @State private var volume: Float = 0.5
    /// Sleep timer in minutes; 0 means off.
    @State private var sleepMinutes: Int = 0

    private var isPlaying: Bool { audio.isPlaying && audio.waveform != .sine }

    var body: some View {
        NavigationStack {
            Form {
                Section("Noise Color") {
                    Picker("Noise", selection: $noise) {
                        ForEach([Waveform.white, .pink, .brown]) { kind in
                            Text(kind.title).tag(kind)
                        }
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: noise) {
                        if isPlaying { play() }
                    }
                }

                Section("Volume") {
                    HStack {
                        Image(systemName: "speaker.fill")
                        Slider(value: $volume, in: 0...1)
                            .onChange(of: volume) { _, newValue in
                                audio.setVolume(newValue)
                            }
                        Image(systemName: "speaker.wave.3.fill")
                    }
                    .foregroundStyle(.secondary)
                }

                Section {
                    Picker("Sleep Timer", selection: $sleepMinutes) {
                        Text("Off").tag(0)
                        Text("15 min").tag(15)
                        Text("30 min").tag(30)
                        Text("60 min").tag(60)
                    }
                    if isPlaying, let stopDate = audio.stopDate {
                        LabeledContent("Stops in") {
                            Text(timerInterval: Date.now...stopDate, countsDown: true)
                                .monospacedDigit()
                        }
                    }
                }

                Section {
                    Button(action: toggle) {
                        Label(isPlaying ? "Stop" : "Play", systemImage: isPlaying ? "stop.fill" : "play.fill")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                    }
                }
            }
            .navigationTitle("Noise Generator")
        }
    }

    private func toggle() {
        if isPlaying {
            audio.stop()
        } else {
            play()
        }
    }

    private func play() {
        let duration: Duration? = sleepMinutes > 0 ? .seconds(sleepMinutes * 60) : nil
        audio.start(waveform: noise, volume: volume, duration: duration)
    }
}

#Preview {
    NoiseGeneratorView()
        .environment(AudioEngine())
}
