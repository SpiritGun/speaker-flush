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
let gain: GainNode | null = null;
let source: OscillatorNode | AudioBufferSourceNode | null = null;
let oscillator: OscillatorNode | null = null;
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

function teardown(fadeOut: boolean) {
  const ctx = context;
  const oldSource = source;
  const oldGain = gain;
  source = null;
  gain = null;
  oscillator = null;
  if (!ctx || !oldSource || !oldGain) return;
  const now = ctx.currentTime;
  if (fadeOut) {
    oldGain.gain.cancelScheduledValues(now);
    oldGain.gain.setValueAtTime(oldGain.gain.value, now);
    oldGain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
  }
  try {
    oldSource.stop(now + (fadeOut ? FADE_SECONDS + 0.02 : 0));
  } catch {
    // Already stopped by its scheduled end.
  }
}

interface PlayOptions {
  volume: number;
  /** Seconds until the sound stops itself, or null to play until stopped. */
  duration: number | null;
}

async function begin(makeSource: (ctx: AudioContext) => OscillatorNode | AudioBufferSourceNode, options: PlayOptions) {
  teardown(true);
  const ctx = getContext();
  await AudioManager.setAudioSessionActivity(true);
  if (ctx.state !== 'running') await ctx.resume();

  const node = makeSource(ctx);
  const g = ctx.createGain();
  const now = ctx.currentTime;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(options.volume, now + FADE_SECONDS);
  node.connect(g);
  g.connect(ctx.destination);
  node.start(now);

  if (options.duration !== null) {
    const end = now + options.duration;
    g.gain.setValueAtTime(options.volume, end - FADE_SECONDS);
    g.gain.linearRampToValueAtTime(0, end);
    node.stop(end + 0.02);
  }
  source = node;
  gain = g;
}

export async function playTone(frequency: number, options: PlayOptions) {
  await begin((ctx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    oscillator = osc;
    return osc;
  }, options);
}

export async function playNoise(color: NoiseColor, options: PlayOptions) {
  await begin((ctx) => {
    const node = ctx.createBufferSource();
    node.buffer = makeNoise(ctx, color);
    node.loop = true;
    return node;
  }, options);
}

export function setToneFrequency(frequency: number) {
  if (!oscillator || !context) return;
  oscillator.frequency.setTargetAtTime(frequency, context.currentTime, 0.02);
}

export function setVolume(volume: number) {
  if (!gain || !context) return;
  gain.gain.cancelScheduledValues(context.currentTime);
  gain.gain.setTargetAtTime(volume, context.currentTime, 0.03);
}

export function stopSound() {
  teardown(true);
  setTimeout(() => {
    if (source) return;
    AudioManager.setAudioSessionActivity(false).catch(() => undefined);
  }, 200);
}
