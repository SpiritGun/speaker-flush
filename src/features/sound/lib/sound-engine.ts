import {
  AudioContext,
  AudioManager,
  type AudioBuffer,
  type AudioBufferSourceNode,
  type AudioNode,
  type GainNode,
  type OscillatorNode,
} from 'react-native-audio-api';

import {
  FLUSH_NOISE_SECONDS,
  FLUSH_NOISES,
  FLUSH_SWEEP_SECONDS,
  FLUSH_TOTAL_SECONDS,
  SWEEP_TO_HZ,
  sweepHzAt,
} from '@/features/sound/lib/sweep';
import type { NoiseColor } from '@/features/sound/types/sound';

const FADE_SECONDS = 0.06;
const NOISE_LOOP_SECONDS = 8;
/** Overlap between the flush's stages, so one hands over to the next without a gap. */
const CROSSFADE_SECONDS = 0.5;
/** Ignition: the exhaust's filter opens from a muffled thump to full roar. */
const IGNITION_SECONDS = 1.6;
const IGNITION_FROM_HZ = 250;
const IGNITION_TO_HZ = 16000;
/** The ignition swells a little past full before settling. */
const IGNITION_SURGE = 1.25;
/** The elevator ding when a flush completes: a struck bell around high C. */
const DING_HZ = 1046.5;
const DING_SECONDS = 2.4;
const DING_GAIN = 0.55;
/** Bell partials: frequency ratio, level, decay time (s). Each dies away at its own rate. */
const DING_PARTIALS = [
  [1, 1, 1.25],
  [2, 0.42, 0.62],
  [3.01, 0.2, 0.38],
  [4.16, 0.09, 0.22],
  [5.43, 0.04, 0.12],
] as const;

let context: AudioContext | null = null;
type Source = OscillatorNode | AudioBufferSourceNode;

/**
 * One sound the user hears as a whole: a tone, a noise, or the whole flush program. Every
 * source in it plays through one envelope and one volume gain. `node` is the source that
 * ends last; its end is the voice's end.
 */
interface Voice {
  node: Source;
  /** Every source in the voice, `node` included. */
  sources: Source[];
  /** Gains and filters between the sources and the envelope. */
  chain: AudioNode[];
  envelope: GainNode;
  volume: GainNode;
}

/** What a voice's builder made: its sources, already connected to `input` and started. */
interface Built {
  node: Source;
  sources: Source[];
  chain: AudioNode[];
}

let active: Voice | null = null;
const voices = new Set<Voice>();
let generation = 0;
let observing = false;
let sessionQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = sessionQueue.then(operation);
  sessionQueue = result.catch(() => undefined);
  return result;
}
const noiseBuffers = new Map<NoiseColor, AudioBuffer>();
let dingBuffer: AudioBuffer | null = null;
/** The ding that is ringing, and the audio time it falls silent. */
let ding: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
let dingUntil = 0;

function getContext(): AudioContext {
  if (context) return context;
  // .playback keeps the tone audible with the ring/silent switch on, and in the background.
  AudioManager.setSystemOptions({ ios: { category: 'playback', mode: 'default', options: [] } });
  context = new AudioContext();
  return context;
}

/** Fast xorshift white noise in -1...1, same generator as the original Swift engine. */
function makeNoise(ctx: AudioContext, color: NoiseColor): AudioBuffer {
  const cached = noiseBuffers.get(color);
  if (cached) return cached;

  const length = Math.floor(ctx.sampleRate * NOISE_LOOP_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = new Float32Array(length);
  let rng = 0x12345678;
  const white = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return ((rng >>> 0) / 0xffffffff) * 2 - 1;
  };
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let brown = 0;

  for (let i = 0; i < length; i++) {
    const w = white();
    if (color === 'white') {
      data[i] = w * 0.5;
      continue;
    }
    if (color === 'pink') {
      // Paul Kellet's pink noise filter.
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
      continue;
    }
    brown = (brown + 0.02 * w) / 1.02;
    data[i] = brown * 3.5;
  }

  // Remove the drift between the loop's first and last sample so the loop point never clicks.
  const drift = data[length - 1] - data[0];
  for (let i = 0; i < length; i++) {
    data[i] -= (drift * i) / (length - 1);
  }

  buffer.copyToChannel(data, 0);
  noiseBuffers.set(color, buffer);
  return buffer;
}

function disconnectVoice(voice: Voice) {
  if (!voices.delete(voice)) return;
  voice.node.onended = null;
  for (const source of voice.sources) source.disconnect();
  for (const node of voice.chain) node.disconnect();
  voice.envelope.disconnect();
  voice.volume.disconnect();
}

function retire(voice: Voice, immediate: boolean) {
  const now = context!.currentTime;
  if (!immediate) {
    // Hold the actual envelope value, including an in-progress fade.
    voice.envelope.gain.cancelAndHoldAtTime(now);
    voice.envelope.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
  }
  for (const source of voice.sources) {
    try {
      source.stop(now + (immediate ? 0 : FADE_SECONDS + 0.01));
    } catch {
      // A previously scheduled stop may already have ended this source.
    }
  }
  if (immediate) disconnectVoice(voice);
}

interface PlayOptions {
  volume: number;
  /** Wall-clock deadline, shared with the UI. Null means continuous playback. */
  stopAt: number | null;
  onEnded: () => void;
}

/**
 * Starts a voice. `build` creates its sources at audio time `now`, connects them to
 * `input`, and starts them; `remaining` is how many seconds the voice has until its
 * deadline (null when it has none).
 */
function begin(
  build: (ctx: AudioContext, input: GainNode, now: number, remaining: number | null) => Built,
  options: PlayOptions,
): Promise<boolean> {
  const request = ++generation;
  return enqueue(async () => {
    if (request !== generation) return false;
    const ctx = getContext();
    if (!observing) {
      AudioManager.observeAudioInterruptions(true);
      observing = true;
    }
    await AudioManager.setAudioSessionActivity(true);
    if (request !== generation) return false;
    if (ctx.state !== 'running') await ctx.resume();
    if (request !== generation) return false;

    const envelope = ctx.createGain();
    const volume = ctx.createGain();
    const now = ctx.currentTime;
    const remaining = options.stopAt === null ? null : (options.stopAt - Date.now()) / 1000;
    if (remaining !== null && remaining <= 0) return false;

    const fadeIn = Math.min(FADE_SECONDS, remaining === null ? FADE_SECONDS : remaining / 2);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(1, now + fadeIn);
    volume.gain.setValueAtTime(options.volume, now);
    envelope.connect(volume);
    volume.connect(ctx.destination);

    let built: Built;
    try {
      built = build(ctx, envelope, now, remaining);
    } catch (error) {
      envelope.disconnect();
      volume.disconnect();
      throw error;
    }
    const { node } = built;
    const voice: Voice = { ...built, envelope, volume };
    voices.add(voice);
    node.onended = () => {
      const wasActive = active === voice;
      if (wasActive) active = null;
      disconnectVoice(voice);
      if (wasActive && request === generation) options.onEnded();
    };
    try {
      if (remaining !== null) {
        const end = now + remaining;
        envelope.gain.setValueAtTime(1, end - fadeIn);
        envelope.gain.linearRampToValueAtTime(0, end);
        node.stop(end);
      }
    } catch (error) {
      retire(voice, true);
      throw error;
    }
    // The outgoing voice fades while its replacement fades in.
    if (active) retire(active, false);
    active = voice;
    return true;
  });
}

/**
 * The flush program (see lib/sweep.ts), as one voice: a 100→500 Hz sweep, then the
 * exhaust, pink, brown and white noise in turn. The exhaust ignites: its filter opens from
 * a muffled thump to full roar while it surges slightly past full level. Everything is
 * scheduled on the audio clock up front, so it stays in time with the screen locked.
 *
 * The program always ends at `options.stopAt`. A run shorter than the full minute (the
 * dial) plays the program's last part: stages that have already passed are skipped, and
 * one under way picks up mid-stage.
 */
export function playFlush(options: PlayOptions & { stopAt: number }) {
  return begin((ctx, input, now, remaining) => {
    const half = CROSSFADE_SECONDS / 2;
    const offset = Math.max(0, FLUSH_TOTAL_SECONDS - (remaining ?? FLUSH_TOTAL_SECONDS));
    /** Audio-clock time of a moment in the program, never earlier than now. */
    const at = (programSeconds: number) => Math.max(now, now + programSeconds - offset);
    const sources: Source[] = [];
    const chain: AudioNode[] = [];
    // Nothing starts until the whole graph is built, so a failure part-way leaves no
    // orphaned source playing.
    const starts: Array<() => void> = [];

    if (offset < FLUSH_SWEEP_SECONDS) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(sweepHzAt(offset), now);
      osc.frequency.linearRampToValueAtTime(SWEEP_TO_HZ, at(FLUSH_SWEEP_SECONDS));
      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(1, now);
      sweepGain.gain.setValueAtTime(1, at(FLUSH_SWEEP_SECONDS - half));
      sweepGain.gain.linearRampToValueAtTime(0, at(FLUSH_SWEEP_SECONDS + half));
      osc.connect(sweepGain);
      sweepGain.connect(input);
      starts.push(() => {
        osc.start(now);
        osc.stop(at(FLUSH_SWEEP_SECONDS + half));
      });
      sources.push(osc);
      chain.push(sweepGain);
    }

    // The exhaust runs through one filter, so the ignition opens it once. Starting after
    // the ignition has passed, it is simply open.
    const exhaust = ctx.createBiquadFilter();
    exhaust.type = 'lowpass';
    const ignites = offset < FLUSH_SWEEP_SECONDS;
    exhaust.frequency.setValueAtTime(ignites ? IGNITION_FROM_HZ : IGNITION_TO_HZ, now);
    if (ignites) {
      exhaust.frequency.setValueAtTime(IGNITION_FROM_HZ, at(FLUSH_SWEEP_SECONDS - half));
      exhaust.frequency.exponentialRampToValueAtTime(IGNITION_TO_HZ, at(FLUSH_SWEEP_SECONDS + IGNITION_SECONDS));
    }
    exhaust.connect(input);
    chain.push(exhaust);

    FLUSH_NOISES.forEach((color, i) => {
      const start = FLUSH_SWEEP_SECONDS + i * FLUSH_NOISE_SECONDS;
      const end = start + FLUSH_NOISE_SECONDS;
      const last = i === FLUSH_NOISES.length - 1;
      if (offset >= end) return;
      const underway = offset > start - half;
      const node = ctx.createBufferSource();
      node.buffer = makeNoise(ctx, color);
      node.loop = true;
      const g = ctx.createGain();
      if (underway) {
        g.gain.setValueAtTime(1, now);
      } else {
        g.gain.setValueAtTime(0, at(start - half));
        if (i === 0) {
          g.gain.linearRampToValueAtTime(IGNITION_SURGE, at(start + IGNITION_SECONDS * 0.6));
          g.gain.linearRampToValueAtTime(1, at(start + IGNITION_SECONDS));
        } else {
          g.gain.linearRampToValueAtTime(1, at(start + half));
        }
      }
      if (!last) {
        g.gain.setValueAtTime(1, at(end - half));
        g.gain.linearRampToValueAtTime(0, at(end + half));
      }
      node.connect(g);
      g.connect(exhaust);
      starts.push(() => {
        node.start(underway ? now : at(start - half));
        // The last noise runs to the deadline; begin() schedules its stop there.
        if (!last) node.stop(at(end + half));
      });
      sources.push(node);
      chain.push(g);
    });

    try {
      for (const start of starts) start();
    } catch (error) {
      for (const source of sources) {
        try {
          source.stop();
        } catch {
          // Never started.
        }
        source.disconnect();
      }
      for (const node of chain) node.disconnect();
      throw error;
    }
    // The white noise always ends last: its end is the program's end.
    const node = sources[sources.length - 1];
    return { node, sources, chain };
  }, options);
}

function makeDing(ctx: AudioContext): AudioBuffer {
  if (dingBuffer) return dingBuffer;
  const length = Math.floor(ctx.sampleRate * DING_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = new Float32Array(length);
  let peak = 0;
  for (let i = 0; i < length; i++) {
    const t = i / ctx.sampleRate;
    let v = 0;
    for (const [ratio, level, decay] of DING_PARTIALS) {
      v += level * Math.sin(2 * Math.PI * DING_HZ * ratio * t) * Math.exp(-t / decay);
    }
    // A 3 ms strike, so the bell never starts with a click.
    data[i] = v * Math.min(1, t / 0.003);
    peak = Math.max(peak, Math.abs(data[i]));
  }
  for (let i = 0; i < length; i++) data[i] /= peak || 1;
  buffer.copyToChannel(data, 0);
  dingBuffer = buffer;
  return buffer;
}

function silenceDing() {
  const ringing = ding;
  ding = null;
  dingUntil = 0;
  if (!ringing) return;
  ringing.source.onended = null;
  try {
    ringing.source.stop();
  } catch {
    // Already finished ringing.
  }
  ringing.source.disconnect();
  ringing.gain.disconnect();
}

/**
 * The elevator ding for a completed flush. It rings on after the flush's own sound has
 * gone, so stopSound() keeps the audio session up until it has died away; an interruption
 * (immediate stop) silences it at once.
 */
export function playDing() {
  const ctx = context;
  if (!ctx || ctx.state !== 'running') return;
  silenceDing();
  const source = ctx.createBufferSource();
  source.buffer = makeDing(ctx);
  const gain = ctx.createGain();
  gain.gain.value = DING_GAIN;
  source.connect(gain);
  gain.connect(ctx.destination);
  const ringing = { source, gain };
  source.onended = () => {
    if (ding !== ringing) return;
    ding = null;
    dingUntil = 0;
    source.disconnect();
    gain.disconnect();
  };
  source.start(ctx.currentTime);
  ding = ringing;
  dingUntil = ctx.currentTime + DING_SECONDS;
}

export function stopSound(immediate = false) {
  const request = ++generation;
  active = null;
  for (const voice of voices) retire(voice, immediate);
  if (immediate) silenceDing();

  const deactivate = () => {
    void enqueue(async () => {
      if (request !== generation) return;
      // No fading source, and no ding, should survive deactivation of the audio session.
      for (const voice of voices) retire(voice, true);
      silenceDing();
      try {
        // Stop the audio before letting the session go, as Apple requires. Releasing the
        // session under running audio makes the native engine pause itself while this
        // context still reads 'running'; the next flush then skipped resume() and played
        // into a paused engine: silence. Suspended, the next begin() resumes it.
        const ctx = context;
        if (ctx && ctx.state === 'running') {
          try {
            await ctx.suspend();
          } catch {
            // Already stopped by the system; the next begin() resumes it either way.
          }
        }
        await AudioManager.setAudioSessionActivity(false);
      } finally {
        if (observing) {
          AudioManager.observeAudioInterruptions(false);
          observing = false;
        }
      }
    }).catch(() => undefined);
  };
  // Wait out any fade, and any ding still ringing, before letting the session go.
  const fading = voices.size > 0 ? FADE_SECONDS + 0.04 : 0;
  const ringing = ding && context ? Math.max(0, dingUntil - context.currentTime) + 0.05 : 0;
  const wait = Math.max(fading, ringing);
  if (immediate || wait === 0) deactivate();
  else setTimeout(deactivate, wait * 1000);
}

/** Never auto-resume a tone after a call or a disconnected output device. */
export function observePlaybackInterruptions(onInterrupted: () => void): () => void {
  const interruption = AudioManager.addSystemEventListener('interruption', (event) => {
    if (event.type === 'began') onInterrupted();
  });
  const route = AudioManager.addSystemEventListener('routeChange', (event) => {
    if (event.reason === 'OldDeviceUnavailable' || event.reason === 'NoSuitableRouteForCategory') {
      onInterrupted();
    }
  });
  return () => {
    interruption.remove();
    route.remove();
  };
}
