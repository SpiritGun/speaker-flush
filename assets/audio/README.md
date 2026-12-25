# Audio assets

`sound-check.m4a` — the Sound check clip (about 7.8 s, AAC 128 kbps, 48 kHz mono), played once
before a flush and once after so the user can hear the difference.

- **Voice:** "Sound check. One, two. Listen for a clear, crisp voice." Generated with
  [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) through
  [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT), voice `af_heart`.
- **Music:** synthesised by `scripts/make-sound-check.py` (bass, chords, bells and a shaker,
  so it spans the bass, midrange and treble a wet grille muffles first). No third-party music.

To rebuild: generate the voice line as a WAV with kokoro-onnx, then
`python3 scripts/make-sound-check.py voice.wav sound-check.wav` and encode to AAC.
