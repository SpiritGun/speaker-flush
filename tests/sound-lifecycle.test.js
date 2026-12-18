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
    cancelAndHoldAtTime: mock(() => {}),
    setTargetAtTime: mock(() => {}),
  };
}

function source() {
  const node = {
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
    createOscillator() { return source(); }
    createBufferSource() { return source(); }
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
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
let now;
let clock;

beforeEach(async () => {
  state().stop(true);
  await settle();
  nodes.length = 0;
  gains.length = 0;
  activation.mockClear();
  activation.mockImplementation(async () => {});
  observe.mockClear();
  notificationSuccess.mockClear();
  rating.mockClear();
  now = 1_000_000;
  clock = spyOn(Date, 'now').mockImplementation(() => now);
  useSoundStore.setState({
    frequency: 165, noise: 'pink', volume: 0.5, ejectSeconds: '15', sleepMinutes: '15',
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
    const ended = nodes[0].onended;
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
    nodes[0].onended();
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
      expect(nodes[0].disconnect).toHaveBeenCalled();
      state().startNoise();
      await settle();
      listeners.get('routeChange')({ reason: 'OldDeviceUnavailable' });
      await settle();
      expect(state().mode).toBe('idle');
      expect(nodes[1].disconnect).toHaveBeenCalled();
    } finally {
      remove();
    }
    expect(listeners.size).toBe(0);
  });
});
