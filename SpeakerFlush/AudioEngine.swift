import AVFoundation
import Observation
import os

/// The kinds of sound the app can generate.
nonisolated enum Waveform: Int, CaseIterable, Identifiable, Sendable {
    case sine
    case white
    case pink
    case brown

    var id: Int { rawValue }

    var title: String {
        switch self {
        case .sine: "Tone"
        case .white: "White"
        case .pink: "Pink"
        case .brown: "Brown"
        }
    }
}

/// User-controlled synth parameters.
nonisolated struct SynthParameters: Sendable {
    var waveform: Waveform = .sine
    var frequency: Double = 165
    /// Target amplitude (0...1). The render thread glides toward it to avoid clicks.
    var amplitude: Float = 0
}

/// Sound generation state shared with the real-time audio render thread.
///
/// Parameters are guarded by an unfair lock. Other threads take the lock briefly to write;
/// the render thread only *tries* the lock (never blocks) and keeps the previous values
/// if it's contended. Everything else is touched only by the render thread.
nonisolated final class SynthState: @unchecked Sendable {
    let parameters = OSAllocatedUnfairLock(initialState: SynthParameters())

    // Render-thread-only state.
    private var current = SynthParameters()
    private var currentAmplitude: Float = 0
    private var phase: Double = 0
    private var rngState: UInt32 = 0x1234_5678
    private var pink: (Float, Float, Float, Float, Float, Float, Float) = (0, 0, 0, 0, 0, 0, 0)
    private var brownLevel: Float = 0

    func update(_ body: @Sendable (inout SynthParameters) -> Void) {
        parameters.withLock(body)
    }

    /// Fills every buffer with `frameCount` mono samples. Called on the render thread.
    func render(into buffers: UnsafeMutableAudioBufferListPointer, frameCount: Int, sampleRate: Double) {
        if let latest = parameters.withLockIfAvailable({ $0 }) {
            current = latest
        }
        for frame in 0..<frameCount {
            let sample = nextSample(sampleRate: sampleRate)
            for buffer in buffers {
                UnsafeMutableBufferPointer<Float>(buffer)[frame] = sample
            }
        }
    }

    /// Fast xorshift white noise in -1...1 (safe to call on the audio thread).
    private func whiteNoise() -> Float {
        rngState ^= rngState << 13
        rngState ^= rngState >> 17
        rngState ^= rngState << 5
        return Float(rngState) / Float(UInt32.max) * 2 - 1
    }

    private func nextSample(sampleRate: Double) -> Float {
        currentAmplitude += (current.amplitude - currentAmplitude) * 0.0015

        let raw: Float
        switch current.waveform {
        case .sine:
            raw = Float(sin(phase))
            phase += 2 * .pi * current.frequency / sampleRate
            if phase >= 2 * .pi { phase -= 2 * .pi }
        case .white:
            raw = whiteNoise() * 0.5
        case .pink:
            // Paul Kellet's pink noise filter.
            let white = whiteNoise()
            pink.0 = 0.99886 * pink.0 + white * 0.0555179
            pink.1 = 0.99332 * pink.1 + white * 0.0750759
            pink.2 = 0.96900 * pink.2 + white * 0.1538520
            pink.3 = 0.86650 * pink.3 + white * 0.3104856
            pink.4 = 0.55000 * pink.4 + white * 0.5329522
            pink.5 = -0.7616 * pink.5 - white * 0.0168980
            let sum = pink.0 + pink.1 + pink.2 + pink.3 + pink.4 + pink.5 + pink.6 + white * 0.5362
            pink.6 = white * 0.115926
            raw = sum * 0.11
        case .brown:
            // Leaky integrator of white noise.
            brownLevel = (brownLevel + 0.02 * whiteNoise()) / 1.02
            raw = brownLevel * 3.5
        }
        return raw * currentAmplitude
    }
}

/// Owns `AVAudioEngine` and `AVAudioSession`. All of their (potentially blocking) calls run
/// on this actor's private serial queue, never on the main thread.
actor AudioRenderer {
    private let queue = DispatchSerialQueue(label: "com.speakerflush.audio")
    nonisolated var unownedExecutor: UnownedSerialExecutor { queue.asUnownedSerialExecutor() }

    private let engine = AVAudioEngine()
    private let state: SynthState
    private var isConfigured = false

    init(state: SynthState) {
        self.state = state
    }

    func start(_ parameters: SynthParameters) throws {
        state.update { $0 = parameters }

        let session = AVAudioSession.sharedInstance()
        // .playback keeps sound audible even when the ring/silent switch is on.
        try session.setCategory(.playback, mode: .default)
        try session.setActive(true)

        if !isConfigured {
            try configureGraph()
        }
        if !engine.isRunning {
            try engine.start()
        }
    }

    func stop() async {
        state.update { $0.amplitude = 0 }
        guard engine.isRunning else { return }
        // Let the fade-out finish before stopping I/O.
        try? await Task.sleep(for: .milliseconds(150))
        engine.stop()
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func configureGraph() throws {
        let sampleRate = engine.outputNode.outputFormat(forBus: 0).sampleRate
        guard let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1) else { return }
        let node = Self.makeSourceNode(state: state, sampleRate: sampleRate)
        engine.attach(node)
        if #available(iOS 27.0, *) {
            try engine.connectNode(node, to: engine.mainMixerNode, format: format)
        } else {
            engine.connect(node, to: engine.mainMixerNode, format: format)
        }
        isConfigured = true
    }

    /// Built in a nonisolated context so the render block isn't actor isolated.
    nonisolated private static func makeSourceNode(state: SynthState, sampleRate: Double) -> AVAudioSourceNode {
        AVAudioSourceNode { _, _, frameCount, audioBufferList -> OSStatus in
            state.render(
                into: UnsafeMutableAudioBufferListPointer(audioBufferList),
                frameCount: Int(frameCount),
                sampleRate: sampleRate
            )
            return noErr
        }
    }
}

/// UI-facing audio controller: generates tones and noise, with an optional auto-stop timer.
///
/// State updates happen immediately on the main actor; the audio work is queued to
/// `AudioRenderer` and performed strictly in order.
@Observable
final class AudioEngine {
    private(set) var isPlaying = false
    private(set) var waveform: Waveform = .sine
    /// When the current sound will stop automatically, if a duration was given.
    private(set) var stopDate: Date?
    /// Description of the last failure to start audio, shown as an alert.
    var errorMessage: String?

    private nonisolated enum Command: Sendable {
        case start(SynthParameters)
        case stop
    }

    @ObservationIgnored private let state: SynthState
    @ObservationIgnored private let commands: AsyncStream<Command>.Continuation
    @ObservationIgnored private var stopTask: Task<Void, Never>?

    init() {
        let state = SynthState()
        let renderer = AudioRenderer(state: state)
        let (stream, continuation) = AsyncStream.makeStream(of: Command.self)
        self.state = state
        self.commands = continuation

        // A single consumer guarantees commands run one at a time, in the order issued.
        Task { [weak self] in
            for await command in stream {
                switch command {
                case .start(let parameters):
                    do {
                        try await renderer.start(parameters)
                    } catch {
                        self?.handleStartFailure(error)
                    }
                case .stop:
                    await renderer.stop()
                }
            }
        }
    }

    func isPlaying(_ waveform: Waveform) -> Bool {
        isPlaying && self.waveform == waveform
    }

    func start(waveform: Waveform, frequency: Double = 165, volume: Float, duration: Duration? = nil) {
        self.waveform = waveform
        isPlaying = true
        commands.yield(.start(SynthParameters(waveform: waveform, frequency: frequency, amplitude: volume)))

        stopTask?.cancel()
        stopDate = nil
        if let duration {
            stopDate = .now.addingTimeInterval(TimeInterval(duration.components.seconds))
            stopTask = Task { [weak self] in
                try? await Task.sleep(for: duration)
                guard !Task.isCancelled else { return }
                self?.stop()
            }
        }
    }

    func stop() {
        resetPlaybackState()
        commands.yield(.stop)
    }

    func setFrequency(_ frequency: Double) {
        state.update { $0.frequency = frequency }
    }

    func setVolume(_ volume: Float) {
        guard isPlaying else { return }
        state.update { $0.amplitude = volume }
    }

    private func resetPlaybackState() {
        stopTask?.cancel()
        stopTask = nil
        stopDate = nil
        isPlaying = false
    }

    private func handleStartFailure(_ error: any Error) {
        resetPlaybackState()
        errorMessage = error.localizedDescription
        commands.yield(.stop)
    }
}
