import SwiftUI

struct WaterEjectView: View {
    @Environment(AudioEngine.self) private var audio

    @State private var frequency: Double = 165
    @State private var seconds: Int = 30

    private var isEjecting: Bool { audio.isPlaying(.sine) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 32) {
                    ejectButton

                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            Text("Frequency")
                            Spacer()
                            Text("\(Int(frequency)) Hz")
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                        Slider(value: $frequency, in: 100...500, step: 1)
                            .onChange(of: frequency) { _, newValue in
                                audio.setFrequency(newValue)
                            }
                        Button("Reset to 165 Hz") { frequency = 165 }
                            .font(.footnote)
                    }

                    Picker("Duration", selection: $seconds) {
                        Text("15 s").tag(15)
                        Text("30 s").tag(30)
                        Text("60 s").tag(60)
                    }
                    .pickerStyle(.segmented)
                    .disabled(isEjecting)

                    Label {
                        Text("Turn the volume all the way up and hold your phone with the speaker facing down.")
                    } icon: {
                        Image(systemName: "speaker.wave.3.fill")
                    }
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                }
                .padding()
            }
            .navigationTitle("Water Eject")
        }
    }

    private var ejectButton: some View {
        Button(action: toggle) {
            TimelineView(.animation(paused: !isEjecting)) { context in
                let remaining = audio.stopDate.map { max(0, $0.timeIntervalSince(context.date)) } ?? 0
                let progress = isEjecting ? 1 - remaining / Double(seconds) : 0

                ZStack {
                    Circle()
                        .stroke(.tint.opacity(0.2), lineWidth: 14)
                    Circle()
                        .trim(from: 0, to: progress)
                        .stroke(.tint, style: StrokeStyle(lineWidth: 14, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                    VStack(spacing: 8) {
                        Image(systemName: isEjecting ? "stop.fill" : "drop.fill")
                            .font(.system(size: 56))
                        Text(isEjecting ? "\(Int(remaining.rounded(.up))) s" : "Eject Water")
                            .font(.title2.bold())
                            .monospacedDigit()
                    }
                    .foregroundStyle(.tint)
                }
            }
            .frame(width: 240, height: 240)
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isEjecting ? "Stop ejecting water" : "Eject water")
    }

    private func toggle() {
        if isEjecting {
            audio.stop()
        } else {
            audio.start(waveform: .sine, frequency: frequency, volume: 1, duration: .seconds(seconds))
        }
    }
}

#Preview {
    WaterEjectView()
        .environment(AudioEngine())
}
