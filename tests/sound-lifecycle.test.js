import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test';

const nodes = [];
const gains = [];
const listeners = new Map();
const activation = mock(async () => {});
const observe = mock(() => {});
const impactHeavy = mock(() => {});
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

// The native engine, as react-native-audio-api runs it on iOS: switching the session off
// pauses it, and only a context resume() starts it again. The context's own state does not
// change when that happens; that mismatch is what silenced every flush after the first.
const nativeEngine = { live: true };
/** The order audio calls reach the native side in. */
const audioLog = [];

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
    async resume() { this.state = 'running'; nativeEngine.live = true; audioLog.push('resume'); }
    async suspend() { this.state = 'suspended'; audioLog.push('suspend'); }
  },
  AudioManager: {
    setSystemOptions() {},
    setAudioSessionActivity: async (on) => {
      if (!on) nativeEngine.live = false;
      audioLog.push(on ? 'session on' : 'session off');
      return activation(on);
    },
    observeAudioInterruptions: observe,
    addSystemEventListener(name, handler) {
      listeners.set(name, handler);
      return { remove: () => listeners.delete(name) };
    },
  },
}));
mock.module('react-native-pulsar', () => ({ Presets: { System: { impactHeavy } } }));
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
  impactHeavy.mockClear();
  rating.mockClear();
  now = 1_000_000;
  clock = spyOn(Date, 'now').mockImplementation(() => now);
  useSoundStore.setState({
    flushSeconds: 15,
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
    // Starting again while one runs makes a new session.
    state().startEject();
    reject(new Error('old request failed'));
    await settle();
    expect(state().mode).toBe('eject');
    expect(state().errorMessage).toBeNull();
    // Only the newer flush built a graph: brown (under way) and white.
    expect(nodes).toHaveLength(2);
  });

  test('restarting a flush cross-fades the old voice out, at its real level', async () => {
    state().startEject();
    await settle();
    const original = [...nodes];
    now += 5_000;
    state().startEject();
    await settle();
    // The old envelope holds wherever it was, then fades; its sources stop after the fade.
    expect(gains[0].gain.cancelAndHoldAtTime).toHaveBeenCalled();
    for (const node of original) expect(node.stop.mock.calls.length).toBeGreaterThan(0);
    // The new flush ends at its own deadline, the dial's full length from the restart.
    expect(state().stopAt).toBe(now + 15_000);
    expect(endNode().stop.mock.calls.at(-1)[0]).toBeCloseTo(10 + 15);
    // The old voice ending late must not end the new one.
    original.at(-1).onended?.();
    expect(state().mode).toBe('eject');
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
    expect(impactHeavy).toHaveBeenCalledTimes(1);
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
      state().startEject();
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

  test('a completed flush rings the ding, and holds the session open while it rings', async () => {
    state().startEject();
    await settle();
    const before = nodes.length;
    activation.mockClear();
    now = state().stopAt;
    endNode().onended();
    await settle();
    expect(state().flushCount).toBe(1);
    // One more source: the ding, started at once.
    expect(nodes).toHaveLength(before + 1);
    const ding = nodes.at(-1);
    expect(ding.start).toHaveBeenCalledWith(10);
    // The session is not released yet: it waits for the ding to die away.
    expect(activation).not.toHaveBeenCalledWith(false);
    // Stopping at once (as an interruption does) silences it.
    state().stop(true);
    await settle();
    expect(ding.stop).toHaveBeenCalled();
    expect(activation).toHaveBeenCalledWith(false);
  });

  test('an early ending rings no ding and releases the session at once', async () => {
    state().startEject();
    await settle();
    const before = nodes.length;
    activation.mockClear();
    endNode().onended();
    await settle();
    expect(nodes).toHaveLength(before);
    expect(activation).toHaveBeenCalledWith(false);
  });

  test('a second flush after a completed one still plays (the engine is restarted)', async () => {
    state().startEject();
    await settle();
    now = state().stopAt;
    endNode().onended();
    // Let the ding ring out and the session be released, as after a real flush.
    state().stop(true);
    await settle();
    expect(nativeEngine.live).toBe(false);

    now += 30_000;
    state().startEject();
    await settle();
    expect(state().mode).toBe('eject');
    // The context was suspended before the session went, so this start resumed it and the
    // native engine is running again: the second flush is audible.
    expect(nativeEngine.live).toBe(true);
  });

  test('audio stops before the session is released, and restarts after it returns', async () => {
    state().startEject();
    await settle();
    audioLog.length = 0;
    state().stop(true);
    await settle();
    state().startEject();
    await settle();
    expect(audioLog).toEqual(['suspend', 'session off', 'session on', 'resume']);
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

describe('flush vibration', () => {
  test('stays at its gentlest for the first quarter, then builds to full strength', async () => {
    const { flushHapticAt, HAPTIC_FLOOR } = await import('../src/features/sound/lib/sweep');
    expect(flushHapticAt(0).amplitude).toBeCloseTo(HAPTIC_FLOOR);
    expect(flushHapticAt(15).amplitude).toBeCloseTo(HAPTIC_FLOOR);
    expect(flushHapticAt(37.5).amplitude).toBeCloseTo(HAPTIC_FLOOR + (1 - HAPTIC_FLOOR) / 2);
    expect(flushHapticAt(60).amplitude).toBeCloseTo(1);
    expect(flushHapticAt(90).amplitude).toBeCloseTo(1);
    // It gets crisper as it gets stronger.
    expect(flushHapticAt(60).sharpness).toBeGreaterThan(flushHapticAt(10).sharpness);
  });
});
