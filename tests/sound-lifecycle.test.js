import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';

const nodes = [];
const gains = [];
const listeners = new Map();
const activation = mock(async () => {});
const observe = mock(() => {});
const notificationSuccess = mock(() => {});
const rating = mock(() => {});
const storage = new Map();

function param() {
  return {
    value: 0,
    setValueAtTime: mock(() => {}),
    linearRampToValueAtTime: mock(() => {}),
    exponentialRampToValueAtTime: mock(() => {}),
    cancelAndHoldAtTime: mock(() => {}),
    setTargetAtTime: mock(() => {}),
  };
}

const filters = [];

function source(kind) {
  const node = {
    kind,
    frequency: param(),
    connect: mock(() => {}),
    disconnect: mock(() => {}),
    start: mock(() => {}),
    stop: mock(() => {}),
    onended: null,
  };
  nodes.push(node);
  return node;
}

mock.module('react-native-audio-api', () => ({
  AudioContext: class {
    state = 'running';
    sampleRate = 32;
    currentTime = 10;
    destination = {};
    createGain() {
      const gain = { gain: param(), connect: mock(() => {}), disconnect: mock(() => {}) };
      gains.push(gain);
      return gain;
    }
    createOscillator() { return source('tone'); }
    createBufferSource() { return source('noise'); }
    createBiquadFilter() {
      const filter = { type: 'lowpass', frequency: param(), connect: mock(() => {}), disconnect: mock(() => {}) };
      filters.push(filter);
      return filter;
    }
    createBuffer() { return { copyToChannel() {} }; }
    async resume() { this.state = 'running'; }
  },
  AudioManager: {
    setSystemOptions() {},
    setAudioSessionActivity: activation,
    observeAudioInterruptions: observe,
    addSystemEventListener(name, handler) {
      listeners.set(name, handler);
      return { remove: () => listeners.delete(name) };
    },
  },
}));
mock.module('react-native-pulsar', () => ({ Presets: { System: { notificationSuccess } } }));
mock.module('expo-store-review', () => ({ hasAction: async () => false }));
mock.module('@/features/sound/lib/rating-prompt', () => ({ maybeAskForRating: rating }));
mock.module('react-native-mmkv', () => ({ createMMKV: () => ({
  set: (key, value) => storage.set(key, value),
  getString: (key) => storage.get(key),
  remove: (key) => storage.delete(key),
}) }));

const { useSoundStore } = await import('../src/features/sound/store/sound-store');
const { observePlaybackInterruptions } = await import('../src/features/sound/lib/sound-engine');
const state = () => useSoundStore.getState();
/** The source whose end is the voice's end (the flush's last noise). */
const endNode = () => nodes.findLast((node) => typeof node.onended === 'function');
const tones = () => nodes.filter((node) => node.kind === 'tone');
const noises = () => nodes.filter((node) => node.kind === 'noise');
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
let now;
let clock;

beforeEach(async () => {
  state().stop(true);
  await settle();
  nodes.length = 0;
  gains.length = 0;
  filters.length = 0;
  activation.mockClear();
  activation.mockImplementation(async () => {});
  observe.mockClear();
  notificationSuccess.mockClear();
  rating.mockClear();
  now = 1_000_000;
  clock = spyOn(Date, 'now').mockImplementation(() => now);
  useSoundStore.setState({
    frequency: 165, noise: 'pink', volume: 0.5, ejectSeconds: '15', sleepMinutes: '15',
    flushSeconds: 15, material: 'moisture',
    flushCount: 0, lastFlushAt: null, clearedAt: null, errorMessage: null,
  });
});

afterEach(async () => {
  state().stop(true);
  await settle();
  clock.mockRestore();
});

describe('sound lifecycle', () => {
  test('stop during native activation cannot start a ghost tone', async () => {
    let release;
    activation.mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
    state().startEject();
    await settle();
    state().stop();
    release();
    await settle();
    expect(nodes).toHaveLength(0);
    expect(state().mode).toBe('idle');
    expect(state().flushCount).toBe(0);
    expect(activation).toHaveBeenLastCalledWith(false);
  });

  test('stale activation failure cannot reset a newer session', async () => {
    let reject;
    activation.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    state().startEject();
    await settle();
    state().startNoise();
    reject(new Error('old request failed'));
    await settle();
    expect(state().mode).toBe('noise');
    expect(state().errorMessage).toBeNull();
    expect(nodes).toHaveLength(1);
  });

  test('noise changes preserve the original timer and cross-fade the old voice', async () => {
    state().startNoise();
    await settle();
    const { stopAt, startedAt } = state();
    const original = nodes[0];
    now += 10_000;
    state().setNoise('brown');
    await settle();
    expect(state().stopAt).toBe(stopAt);
    expect(state().startedAt).toBe(startedAt);
    expect(nodes).toHaveLength(2);
    expect(original.stop.mock.calls.length).toBeGreaterThan(1);
    expect(gains[0].gain.cancelAndHoldAtTime).toHaveBeenCalled();
    expect(nodes[1].stop.mock.calls[0][0]).toBeCloseTo(10 + 890);
    original.onended?.();
    expect(state().mode).toBe('noise');
  });

  test('volume adjustment leaves native end fade scheduled', async () => {
    state().startNoise();
    await settle();
    state().setVolume(0.2);
    expect(gains[0].gain.cancelAndHoldAtTime).not.toHaveBeenCalled();
    expect(gains[1].gain.setTargetAtTime).toHaveBeenLastCalledWith(0.2, 10, 0.03);
  });

  test('a real native completion counts exactly once', async () => {
    state().startEject();
    await settle();
    const ended = endNode().onended;
    now += 15_000;
    ended();
    ended();
    expect(state().mode).toBe('idle');
    expect(state().flushCount).toBe(1);
    expect(notificationSuccess).toHaveBeenCalledTimes(1);
  });

  test('early native ending does not claim a successful flush', async () => {
    state().startEject();
    await settle();
    endNode().onended();
    expect(state().mode).toBe('idle');
    expect(state().flushCount).toBe(0);
  });

  test('interruption and output disconnection stop playback without resuming', async () => {
    const remove = observePlaybackInterruptions(() => state().stop(true));
    try {
      state().startEject();
      await settle();
      listeners.get('interruption')({ type: 'began', shouldResume: true });
      listeners.get('interruption')({ type: 'ended', shouldResume: true });
      await settle();
      expect(state().mode).toBe('idle');
      expect(state().flushCount).toBe(0);
      // Every source of the flush is torn down, not just the one that ends it.
      for (const node of nodes) expect(node.disconnect).toHaveBeenCalled();
      const flushSources = nodes.length;
      state().startNoise();
      await settle();
      listeners.get('routeChange')({ reason: 'OldDeviceUnavailable' });
      await settle();
      expect(state().mode).toBe('idle');
      expect(nodes[flushSources].disconnect).toHaveBeenCalled();
    } finally {
      remove();
    }
    expect(listeners.size).toBe(0);
  });
});

describe('flush program', () => {
  test('the full minute sweeps 100 to 500 Hz for 30 s, then pink, brown and white noise', async () => {
    useSoundStore.setState({ flushSeconds: 60 });
    state().startEject();
    await settle();
    expect(state().stopAt).toBe(now + 60_000);
    expect(state().startedAt).toBe(now);

    expect(tones()).toHaveLength(1);
    const sweep = tones()[0];
    expect(sweep.frequency.setValueAtTime).toHaveBeenCalledWith(100, 10);
    expect(sweep.frequency.linearRampToValueAtTime).toHaveBeenCalledWith(500, 40);
    expect(sweep.start).toHaveBeenCalledWith(10);

    // Pink, brown, white: each starts a crossfade early, ten seconds apart.
    expect(noises()).toHaveLength(3);
    const starts = noises().map((n) => n.start.mock.calls[0][0]);
    expect(starts[0]).toBeCloseTo(39.75);
    expect(starts[1]).toBeCloseTo(49.75);
    expect(starts[2]).toBeCloseTo(59.75);

    // The last noise ends the voice, exactly at the deadline.
    expect(endNode()).toBe(noises()[2]);
    expect(endNode().stop.mock.calls.at(-1)[0]).toBeCloseTo(70);

    // Ignition: the exhaust filter opens over 1.6 s once the noise begins.
    expect(filters).toHaveLength(1);
    expect(filters[0].frequency.exponentialRampToValueAtTime).toHaveBeenCalledWith(16000, 41.6);
  });

  test('the dial runs the program\'s last seconds, picking the sweep up part-way', async () => {
    useSoundStore.setState({ flushSeconds: 45 });
    state().startEject();
    await settle();
    // 45 s left means 15 s in: the sweep is halfway, at 300 Hz.
    expect(state().startedAt).toBe(now - 15_000);
    expect(tones()[0].frequency.setValueAtTime).toHaveBeenCalledWith(300, 10);
    expect(tones()[0].frequency.linearRampToValueAtTime).toHaveBeenCalledWith(500, 25);
    expect(noises()).toHaveLength(3);
  });

  test('a dial set inside the noise skips the sweep and the ignition', async () => {
    useSoundStore.setState({ flushSeconds: 15 });
    state().startEject();
    await settle();
    expect(tones()).toHaveLength(0);
    // Brown is already under way (it runs 40–50 s), white follows; pink has passed.
    expect(noises()).toHaveLength(2);
    expect(noises()[0].start).toHaveBeenCalledWith(10);
    expect(filters[0].frequency.exponentialRampToValueAtTime).not.toHaveBeenCalled();
  });

  test('switching moisture and dust mid-flush restarts it from the dial, uncounted', async () => {
    useSoundStore.setState({ flushSeconds: 60 });
    state().startEject();
    await settle();
    const first = nodes.length;
    now += 20_000;
    state().setMaterial('dust');
    await settle();
    expect(state().material).toBe('dust');
    expect(state().mode).toBe('eject');
    expect(state().stopAt).toBe(now + 60_000);
    expect(nodes.length).toBeGreaterThan(first);
    // The old run's end must not count as a flush.
    nodes[first - 1].onended?.();
    expect(state().flushCount).toBe(0);
  });

  test('choosing the same material, or one while idle, does not start anything', async () => {
    state().setMaterial('moisture');
    state().setMaterial('dust');
    await settle();
    expect(state().mode).toBe('idle');
    expect(nodes).toHaveLength(0);
  });

  test('the dial is clamped to whole seconds between 1 and 60', () => {
    state().setFlushSeconds(0);
    expect(state().flushSeconds).toBe(1);
    state().setFlushSeconds(75);
    expect(state().flushSeconds).toBe(60);
    state().setFlushSeconds(33.4);
    expect(state().flushSeconds).toBe(33);
  });
});
