# Speaker Flush — design

One screen, dark only, built to feel like a luxury object: a glowing orb set into soft-touch
rubber, an instrument dial around it, and two gems below.

## Ground

- **Subject:** a phone speaker full of water (or dust), and sound as the thing that pushes it out.
- **Who:** anyone who just dropped their phone in the pool, the sink or the rain, or whose
  speaker sounds muffled with lint.
- **Core action:** one tap on the orb, then watch it work. Stop with another tap.
- **Moment of use:** wet, rushed, one-handed, phone held speaker-down. The orb is huge and
  centered, and only a frequency and a short instruction ever appear inside it.

## The flush program (src/features/sound/lib/sweep.ts)

| Time    | Sound                                   | Orb                                     |
| ------- | --------------------------------------- | --------------------------------------- |
| 0–30 s  | Sine sweep 100 → 500 Hz, linear         | Water (or sand) evaporates; Hz climbs   |
| 30–40 s | Pink noise, ignition: filter opens, swell | Exhaust flame, pink                   |
| 40–50 s | Brown noise                             | Exhaust flame, brownish gold            |
| 50–60 s | White noise                             | Exhaust flame, white-hot                |

The dial runs the program's last N seconds (1–60), so a half dial starts right where the
noise begins. Everything is scheduled on the audio clock up front.

## Screen

```
            EXPEL MOISTURE          ← engraved, pearl-white plasma edges
        ·  ·  ·  ·  ·  ·  ·  ·
      ·   ╭──────────────╮   ·     ← 60-tick dial: one lit tick per second left
     ·    │   🔊          │    ·      drag around it (idle) to set the run
     ·    │   300 HZ      │    ·   ← the orb: water/sand → exhaust flame
      ·   │ TAP TO EXPEL  │   ·       only the orb is a button; only it flexes
        ·  ╰──────────────╯ ·
          ◦ 2 FLUSHES COMPLETED
          (◆)          (◇)          ← Moisture (Laguz rune) / Dust (earth sign) gems
        MOISTURE       DUST          ← engraved, plasma in each gem's colour

     Volume to max, speaker facing down.  ← four italic parts, crossfading, 8.4 s each
```

## Materials

- **Rubber:** the page colour with fine grain, a lamp glow from above, a vignette.
- **Engraving:** letters a shade darker than the rubber, shadowed inside their top edge,
  lit along the lower lip, with plasma running along the cut edges. The title stamps in
  with a rubber rebound on first view.
- **Gems:** faceted stones in cut sockets. The chosen one presses down with a rubber give,
  its rune glows and its colour bleeds onto the rubber; the other sits up, darkened.
- **Orb:** a glass dome. Water is luminous with caustics and an iridescent sheen; sand is
  grainy with faint strata. Taps send ripples; while the tone plays, rings push out from
  the centre and mist (or dust) rises off the surface.

## Palette (tokens in src/global.css)

| Name   | Hex       | Token          |
| ------ | --------- | -------------- |
| Abyss  | `#07131F` | `--background` |
| Trench | `#10233A` | `--surface`    |
| Tide   | `#19C3E6` | `--accent`     |
| Brine  | `#8AA0B1` | `--muted`      |

Material colours that are not theme colours (sand, the three flame palettes) live, named,
in the shaders that draw them.

## Type

Avenir Next demi-bold, widely tracked, for engraved titles and labels. SF Mono, ultralight
and tracked uppercase, for everything inside the orb and the counter. The tip is italic.

## Motion

Dial: `lively` (critically damped springs; one soft rubber rebound for presses). Ambient
effects (water, plasma, tip) only run while the screen is on view, and slow down with
Reduce Motion. Haptics: a picker click per dial second, a firmer bump at the ends, a
selection tap on the orb, a success notification when a flush completes.
