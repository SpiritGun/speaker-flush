import {
  AudioContext,
  AudioManager,
  type AudioBuffer,
  type AudioBufferSourceNode,
  type GainNode,
  type OscillatorNode,
} from 'react-native-audio-api';

import type { NoiseColor } from '@/features/sound/types/sound';

const FADE_SECONDS = 0.06;
const NOISE_LOOP_SECONDS = 8;

let context: AudioContext | null = null;
type Source = OscillatorNode | AudioBufferSourceNode;

interface Voice {
  node: Source;
  envelope: GainNode;
  volume: GainNode;
  oscillator: OscillatorNode | null;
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
  voice.node.disconnect();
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
  try {
    voice.node.stop(now + (immediate ? 0 : FADE_SECONDS + 0.01));
  } catch {
    // A previously scheduled stop may already have ended this voice.
  }
  if (immediate) disconnectVoice(voice);
}

interface PlayOptions {
  volume: number;
  /** Wall-clock deadline, shared with the UI. Null means continuous playback. */
  stopAt: number | null;
  onEnded: () => void;
}

function begin(
  makeSource: (ctx: AudioContext) => Source,
  options: PlayOptions,
  isTone: boolean,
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

    const node = makeSource(ctx);
    const envelope = ctx.createGain();
    const volume = ctx.createGain();
    const now = ctx.currentTime;
    const remaining = options.stopAt === null ? null : (options.stopAt - Date.now()) / 1000;
    if (remaining !== null && remaining <= 0) return false;

    const fadeIn = Math.min(FADE_SECONDS, remaining === null ? FADE_SECONDS : remaining / 2);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(1, now + fadeIn);
    volume.gain.setValueAtTime(options.volume, now);
    node.connect(envelope);
    envelope.connect(volume);
    volume.connect(ctx.destination);

    const voice: Voice = { node, envelope, volume, oscillator: isTone ? node as OscillatorNode : null };
    voices.add(voice);
    node.onended = () => {
      const wasActive = active === voice;
      if (wasActive) active = null;
      disconnectVoice(voice);
      if (wasActive && request === generation) options.onEnded();
    };
    try {
      node.start(now);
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

export function playTone(frequency: number, options: PlayOptions) {
  return begin((ctx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    return osc;
  }, options, true);
}

export function playNoise(color: NoiseColor, options: PlayOptions) {
  return begin((ctx) => {
    const node = ctx.createBufferSource();
    node.buffer = makeNoise(ctx, color);
    node.loop = true;
    return node;
  }, options, false);
}

export function setToneFrequency(frequency: number) {
  if (!active?.oscillator || !context) return;
  active.oscillator.frequency.setTargetAtTime(frequency, context.currentTime, 0.02);
}

export function setVolume(volume: number) {
  if (!active || !context) return;
  // A separate gain protects the scheduled end-of-session fade from slider changes.
  active.volume.gain.cancelAndHoldAtTime(context.currentTime);
  active.volume.gain.setTargetAtTime(volume, context.currentTime, 0.03);
}

export function stopSound(immediate = false) {
  const request = ++generation;
  active = null;
  for (const voice of voices) retire(voice, immediate);

  const deactivate = () => {
    void enqueue(async () => {
      if (request !== generation) return;
      // No fading source should survive deactivation of the audio session.
      for (const voice of voices) retire(voice, true);
      try {
        await AudioManager.setAudioSessionActivity(false);
      } finally {
        if (observing) {
          AudioManager.observeAudioInterruptions(false);
          observing = false;
        }
      }
    }).catch(() => undefined);
  };
  if (immediate || voices.size === 0) deactivate();
  else setTimeout(deactivate, (FADE_SECONDS + 0.04) * 1000);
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
