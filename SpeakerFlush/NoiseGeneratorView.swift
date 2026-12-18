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
                    .onChange(of: noise) { _, newValue in
                        if isPlaying { audio.switchWaveform(to: newValue) }
                    }
                }

                Section("Volume") {
                    HStack {
                        Image(systemName: "speaker.fill")
                        Slider(value: $volume, in: 0...1)
                            .onChange(of: volume) { _, newValue in
                                // Only adjust our own sound, never a running Water Eject tone.
                                if isPlaying { audio.setVolume(newValue) }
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
                    .onChange(of: sleepMinutes) {
                        if isPlaying { audio.setStopTimer(sleepDuration) }
                    }
                    if isPlaying, let stopDate = audio.stopDate {
                        // The stop task can fire a moment after `stopDate`; clamp so the range never inverts.
                        let now = Date.now
                        LabeledContent("Stops in") {
                            Text(timerInterval: now...max(now, stopDate), countsDown: true)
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

    private var sleepDuration: Duration? {
        sleepMinutes > 0 ? .seconds(sleepMinutes * 60) : nil
    }

    private func play() {
        audio.start(waveform: noise, volume: volume, duration: sleepDuration)
    }
}

#Preview {
    NoiseGeneratorView()
        .environment(AudioEngine())
}
