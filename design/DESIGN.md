# Speaker Flush — design plan

A rebuild of the original Swift app (still kept in `SpeakerFlush/`) as a Newly Expo app,
so it can be previewed and shipped to TestFlight from Newly. Feature parity first:
Water Eject (165 Hz tone, 100–500 Hz, 15/30/60 s) and Noise (white/pink/brown, volume,
sleep timer, keeps playing in the background).

## Ground

- **Subject:** a phone speaker full of water, and sound as the thing that pushes it out.
- **Who:** anyone who just dropped their phone in the pool, the sink or the rain. Later, the
  same person at bedtime wanting noise to sleep to.
- **Core action:** one tap on the eject disc, then watch the countdown and stop if needed.
- **Moment of use:** wet, rushed, one-handed, phone held speaker-down. So the control is huge,
  centered and readable at arm's length, and the text stays short.

## Directions

1. **Deep water:** midnight navy to aqua, SF Rounded numerals, one giant disc. *Picked.*
2. **Lab instrument:** graphite, mono type, oscilloscope trace. Lost because it feels cold for a
   panicked moment.
3. **Pool tile:** white tile and lane-rope blue. Lost because a bright page is too much at bedtime.

## Palette (tokens in src/global.css)

| Name     | Hex       | Token                         |
| -------- | --------- | ----------------------------- |
| Abyss    | `#07131F` | `--background` (dark)         |
| Trench   | `#10233A` | `--surface` (dark)            |
| Tide     | `#19C3E6` | `--accent` (dark)             |
| Lagoon   | `#0A8FB0` | `--accent` (light)            |
| Spray    | `#EEF7FA` | `--background` (light)        |
| Brine    | `#6E8597` | `--muted`                     |

Dark is the hero look (the system decides). Light mode uses Spray with Lagoon.

## Type

SF Pro for text and SF Rounded heavy for the numbers (Hz, seconds left). The large
title is bold, and labels are in sentence case.

## Imagery

No photos. The imagery is SF Symbols (`drop.fill`, `speaker.wave.3.fill`, `waveform`,
`moon.zzz.fill`) and the drawn progress ring.

## Shell

```
┌──────────────────────────┐
│ Large title              │
│   screen content scrolls │
│   under the glass bar    │
├──────────────────────────┤
│  💧 Water eject  〰 Noise │  ← native Liquid Glass tabs, Tide tint
└──────────────────────────┘
```

## Screens

Water eject (first screen, kept version B):
```
A (rejected)               B (kept)
Water eject                Water eject
[stat: last flush]         ╭──────────╮
[ big button ]             │  ◯ ring  │  the disc fills the width
sliders…                   │ 165 Hz 🔊 │  countdown inside it
                           ╰──────────╯
                           Frequency      165 Hz
                           ───────●────── Reset
                           [15 s|30 s|60 s]
                           ▸ Volume up, speaker down
```
A opened on a number, which is a default look. B opens on the action itself.

Noise:
```
Noise
 ( Pink noise disc: tap to play, moon symbol and time left )
 [White|Pink|Brown]
 🔈 ─────●───── 🔊
 Sleep timer [Off|15|30|60]
```

## Signature moment

**The flush:** tapping the disc starts the tone. The Tide ring sweeps closed in real time while
the speaker symbol's waves pulse, and the seconds count down in big rounded numerals. When the
time runs out, the ring completes, the symbol turns into a check, "Speaker clear" appears, and a
success haptic fires. It fires once per finished flush and does not fire on a manual stop.

Motion dial: `standard` (timing tokens only, linear sweep for the live countdown).

## Unmistakable

A single glowing aqua disc on midnight water: you know at a glance it is the one button that
saves your speaker.

## Plan check

The first sketch opened with a "last flushed" stat. That's the stat-first default, so I
moved it to a quiet line under the tips.
