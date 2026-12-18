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

    /// Resets the amplitude ramp so the next start fades in from silence.
    /// Only call while the engine is stopped (the render thread isn't running).
    func resetRamp() {
        currentAmplitude = 0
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

    private var engine = AVAudioEngine()
    private let state: SynthState
    private var isConfigured = false
    private var isSessionActive = false
    /// Whether the user currently wants sound; used to recover from engine configuration changes.
    private var shouldBeRunning = false

    init(state: SynthState) {
        self.state = state
    }

    func start(_ parameters: SynthParameters) throws {
        state.update { $0 = parameters }
        shouldBeRunning = true
        do {
            let session = AVAudioSession.sharedInstance()
            // .playback keeps sound audible even when the ring/silent switch is on. It isn't
            // mixable, so calls, Siri and other apps' audio interrupt us (handled by `halt`).
            try session.setCategory(.playback, mode: .default)
            try session.setActive(true)
            isSessionActive = true

            if !isConfigured {
                try configureGraph()
            }
            if !engine.isRunning {
                try engine.start()
            }
        } catch {
            shouldBeRunning = false
            state.update { $0.amplitude = 0 }
            deactivateSession()
            throw error
        }
    }

    /// User-initiated stop: fades out, stops I/O, and lets other apps' audio resume.
    func stop() async {
        shouldBeRunning = false
        state.update { $0.amplitude = 0 }
        if engine.isRunning {
            // Let the fade-out finish before stopping I/O.
            try? await Task.sleep(for: .milliseconds(150))
            engine.stop()
        }
        state.resetRamp()
        deactivateSession()
    }

    /// Immediate stop because something with higher priority took over: a call, Siri, an alarm,
    /// another app's audio, or the headphones were disconnected.
    /// - Parameter sessionDeactivatedBySystem: True for interruptions, where iOS has already
    ///   deactivated our session; false when we must deactivate it ourselves.
    func halt(sessionDeactivatedBySystem: Bool) {
        shouldBeRunning = false
        state.update { $0.amplitude = 0 }
        engine.stop()
        state.resetRamp()
        if sessionDeactivatedBySystem {
            isSessionActive = false
        } else {
            deactivateSession()
        }
    }

    /// The engine stops itself when the output hardware changes (for example AirPods connect).
    /// Restart it if the user still wants sound.
    func recoverFromConfigurationChange() throws {
        guard shouldBeRunning, !engine.isRunning else { return }
        do {
            try engine.start()
        } catch {
            shouldBeRunning = false
            state.update { $0.amplitude = 0 }
            deactivateSession()
            throw error
        }
    }

    /// After the media services daemon restarts, every audio object is invalid and must be rebuilt.
    func rebuildAfterMediaServicesReset() {
        shouldBeRunning = false
        state.update { $0.amplitude = 0 }
        engine = AVAudioEngine()
        isConfigured = false
        isSessionActive = false
        state.resetRamp()
    }

    private func deactivateSession() {
        guard isSessionActive else { return }
        isSessionActive = false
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
        case halt(sessionDeactivatedBySystem: Bool)
        case configurationChanged
        case mediaServicesReset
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
                do {
                    switch command {
                    case .start(let parameters):
                        try await renderer.start(parameters)
                    case .stop:
                        await renderer.stop()
                    case .halt(let sessionDeactivatedBySystem):
                        await renderer.halt(sessionDeactivatedBySystem: sessionDeactivatedBySystem)
                    case .configurationChanged:
                        try await renderer.recoverFromConfigurationChange()
                    case .mediaServicesReset:
                        await renderer.rebuildAfterMediaServicesReset()
                    }
                } catch {
                    self?.handleFailure(error)
                }
            }
        }

        observeSystemAudioEvents()
    }

    func isPlaying(_ waveform: Waveform) -> Bool {
        isPlaying && self.waveform == waveform
    }

    func start(waveform: Waveform, frequency: Double = 165, volume: Float, duration: Duration? = nil) {
        self.waveform = waveform
        isPlaying = true
        commands.yield(.start(SynthParameters(waveform: waveform, frequency: frequency, amplitude: volume)))
        scheduleStop(after: duration)
    }

    func stop() {
        resetPlaybackState()
        commands.yield(.stop)
    }

    /// Switches the sound that's playing without restarting it or its timer.
    func switchWaveform(to waveform: Waveform) {
        guard isPlaying else { return }
        self.waveform = waveform
        state.update { $0.waveform = waveform }
    }

    /// Replaces the auto-stop timer of the sound that's playing, counting from now.
    /// Pass `nil` to keep playing until stopped.
    func setStopTimer(_ duration: Duration?) {
        guard isPlaying else { return }
        scheduleStop(after: duration)
    }

    func setFrequency(_ frequency: Double) {
        state.update { $0.frequency = frequency }
    }

    func setVolume(_ volume: Float) {
        guard isPlaying else { return }
        state.update { $0.amplitude = volume }
    }

    private func scheduleStop(after duration: Duration?) {
        stopTask?.cancel()
        stopTask = nil
        stopDate = nil
        guard let duration else { return }
        stopDate = .now.addingTimeInterval(TimeInterval(duration.components.seconds))
        stopTask = Task { [weak self] in
            try? await Task.sleep(for: duration)
            guard !Task.isCancelled else { return }
            self?.stop()
        }
    }

    private func resetPlaybackState() {
        stopTask?.cancel()
        stopTask = nil
        stopDate = nil
        isPlaying = false
    }

    private func handleFailure(_ error: any Error) {
        resetPlaybackState()
        errorMessage = error.localizedDescription
    }

    /// Something with higher priority took over. Stop right away and don't auto-resume:
    /// the user restarts playback when they're ready.
    private func haltForSystem(sessionDeactivatedBySystem: Bool) {
        resetPlaybackState()
        commands.yield(.halt(sessionDeactivatedBySystem: sessionDeactivatedBySystem))
    }

    private func observeSystemAudioEvents() {
        let center = NotificationCenter.default

        // Calls, Siri, alarms, and other apps' non-mixable audio.
        Task { [weak self] in
            for await note in center.notifications(named: AVAudioSession.interruptionNotification) {
                guard let rawType = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                      AVAudioSession.InterruptionType(rawValue: rawType) == .began
                else { continue }
                self?.haltForSystem(sessionDeactivatedBySystem: true)
            }
        }

        // Headphones or a Bluetooth speaker disconnected: stop so sound doesn't jump to the speaker.
        Task { [weak self] in
            for await note in center.notifications(named: AVAudioSession.routeChangeNotification) {
                guard let rawReason = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                      AVAudioSession.RouteChangeReason(rawValue: rawReason) == .oldDeviceUnavailable,
                      let self, self.isPlaying
                else { continue }
                self.haltForSystem(sessionDeactivatedBySystem: false)
            }
        }

        // Output hardware changed (e.g. AirPods connected): the engine stopped itself; restart it.
        Task { [weak self] in
            for await _ in center.notifications(named: .AVAudioEngineConfigurationChange) {
                self?.commands.yield(.configurationChanged)
            }
        }

        // The system audio daemon restarted: every audio object must be rebuilt.
        Task { [weak self] in
            for await _ in center.notifications(named: AVAudioSession.mediaServicesWereResetNotification) {
                self?.resetPlaybackState()
                self?.commands.yield(.mediaServicesReset)
            }
        }
    }
}
