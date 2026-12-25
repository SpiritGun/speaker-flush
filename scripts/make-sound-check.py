"""
Builds the Sound check clip: a short neutral voice line, then a few seconds of music that
spans bass, midrange and treble, so a muffled speaker is easy to hear. Played once before
a flush and once after, the same clip both times.

The voice comes from Kokoro-82M (Apache-2.0), via kokoro-onnx; the music is synthesised
here, so the clip carries no third-party music rights.

  python3 scripts/make-sound-check.py voice.wav assets/audio/sound-check.wav
"""
import sys

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 48000
TAU = 2 * np.pi


def env(t, attack, decay):
    return np.minimum(1, t / attack) * np.exp(-t / decay)


def note(hz, secs, attack=0.005, decay=0.4, partials=((1, 1.0), (2, 0.35), (3, 0.15), (4, 0.06))):
    t = np.arange(int(SR * secs)) / SR
    tone = sum(level * np.sin(TAU * hz * ratio * t) * np.exp(-t * ratio * 0.6) for ratio, level in partials)
    return tone * env(t, attack, decay)


def place(buf, clip, at):
    i = int(SR * at)
    end = min(len(buf), i + len(clip))
    buf[i:end] += clip[: end - i]


def main(voice_path, out_path):
    voice, vsr = sf.read(voice_path)
    if voice.ndim > 1:
        voice = voice.mean(axis=1)
    voice = resample_poly(voice, SR // 1000, vsr // 1000)
    voice /= np.abs(voice).max()

    voice_at = 0.45
    music_at = voice_at + len(voice) / SR + 0.25
    total = music_at + 3.4
    out = np.zeros(int(SR * total))
    rng = np.random.default_rng(7)

    # A soft opening chord under the first syllables (A major), kept low under the voice.
    for hz in (220.0, 277.18, 329.63):
        place(out, 0.05 * note(hz, 2.2, attack=0.25, decay=1.2), 0.0)
    place(out, 0.9 * voice, voice_at)

    # The music: a short phrase that touches every band.
    bass = [(110.0, 0.0), (82.41, 0.75), (98.0, 1.5), (110.0, 2.25)]  # A2 E2 G2 A2
    for hz, at in bass:
        place(out, 0.42 * note(hz, 0.9, attack=0.008, decay=0.35, partials=((1, 1), (2, 0.5), (3, 0.2))), music_at + at)
    chords = [((440.0, 554.37, 659.25), 0.0), ((415.3, 493.88, 659.25), 0.75),
              ((392.0, 493.88, 587.33), 1.5), ((440.0, 554.37, 659.25), 2.25)]
    for notes, at in chords:
        for hz in notes:
            place(out, 0.14 * note(hz, 0.8, attack=0.01, decay=0.3), music_at + at)
    bells = [(1760.0, 0.375), (2217.46, 1.125), (2637.02, 1.875), (3520.0, 2.6)]
    for hz, at in bells:
        place(out, 0.09 * note(hz, 0.6, attack=0.002, decay=0.18, partials=((1, 1), (2.76, 0.3))), music_at + at)
    # A shaker on the off-beats: the very top end, where a wet grille loses detail first.
    t = np.arange(int(SR * 0.08)) / SR
    shake = rng.uniform(-1, 1, len(t)) * env(t, 0.003, 0.02)
    shake = np.diff(shake, prepend=0)  # tilt it bright
    for k in range(12):
        place(out, 0.10 * shake, music_at + 0.1875 + k * 0.25)

    # Level, fade the ends, 16-bit.
    out /= np.abs(out).max() / 0.89
    fade = int(SR * 0.4)
    out[-fade:] *= np.linspace(1, 0, fade)
    sf.write(out_path, out, SR, subtype="PCM_16")
    print(f"{out_path}: {len(out) / SR:.2f} s")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
