# Speaker Flush — design

One screen, dark only, built to feel like a luxury object: a glass orb of water set into
soft-touch rubber, an instrument dial around it, and nothing else asking for attention.

## Ground

- **Subject:** a phone speaker full of water, and sound as the thing that pushes it out.
- **Who:** anyone who just dropped their phone in the pool, the sink or the rain.
- **Core action:** one tap on the orb, then watch it work. Stop with another tap.
- **Moment of use:** wet, rushed, one-handed, phone held speaker-down. The orb is huge and
  centred, and only a frequency and a short instruction ever appear inside it.

## The flush program (src/features/sound/lib/sweep.ts)

| Time    | Sound                                      | Orb                                         | Ticks    |
| ------- | ------------------------------------------ | ------------------------------------------- | -------- |
| 0–30 s  | Sine sweep 100 → 500 Hz, linear            | Water drains inward from the rim; Hz climbs | Droplets |
| 30–40 s | Pink noise, ignition: filter opens, swell  | Exhaust flame, pink                         | Mist     |
| 40–50 s | Brown noise                                | Exhaust flame, brownish gold                | Mist     |
| 50–60 s | White noise                                | Exhaust flame, white-hot                    | Mist     |
| end     | Elevator ding (struck bell, high C)        | Dry glass                                   | All lit  |

The dial runs the program's last N seconds (1–60), so a half dial starts right where the
noise begins. Sound is scheduled on the audio clock up front. Vibration follows the same
clock: the gentlest you can feel for the first quarter, then building to full strength
(and from a soft buzz to a crisp one) at the end, with one firm thump on the ding.

## Screen and space

```
          EXPEL MOISTURE            ← Tektur 28 pt, cut into the rubber; both E's of EXPEL
                                       breathe air, water runs through MOISTURE and sprays
                                       out of its last E
                                       top of the screen: hardest to reach, nothing to tap
        ·  ·  ·  ·  ·  ·  ·  ·
      ·   ╭──────────────╮   ·     ← the orb, as wide as the page allows, a little above
     ·    │   🔊          │    ·      centre (the optical centre, where the eye lands)
     ·    │   300 HZ      │    ·   ← the 60-tick dial: one lit tick per second left
      ·   │ TAP TO EXPEL  │   ·       drag around it (idle) to set the run
        ·  ╰──────────────╯ ·      ← lower half of the dial sits in the thumb's arc
          💧 2 FLUSHES COMPLETED    ← a quiet reward, in the thumb zone

     Volume to max, speaker facing down.  ← four italic parts, 15 pt, crossfading
                                             above the home bar, with room to breathe
```

- The page is fixed: no scrolling, no rubber-band, no entrance bounce. Only the water
  bubble flexes, and only when touched.
- The orb shrinks to fit a short phone rather than letting the page scroll.
- Spacing follows an 8-point rhythm. Nothing smaller than 11 pt; the tip is 15 pt.
- Glows stay tight: at phone size a wide glow reads as blur, so text halos are 5 pt and the
  title has no glow at all, only a matte etch with a lit lip strong enough to read.

## Materials

- **Rubber:** the page colour with fine grain, a lamp glow from above, a vignette.
- **Engraving:** letters a shade darker than the rubber, shadowed inside their top wall,
  cool light on the lower wall, a lit lip below. Matte, no gloss.
- **The title breathes:** fine wisps curl up off the tips of both E's bars in EXPEL, in
  soft breaths; a band of water runs through MOISTURE and bursts from its last E's bars
  as a fine spray. The bars are found from the glyph outline, not hard-coded.
- **Orb:** a glass dome of clear water: mostly the glass seen through it, tinted deeper
  toward the centre, brighter where the glass curves away, tiny air bubbles rising, and
  condensation beading on the glass the water leaves. As it drains its edge trembles
  harder with the climbing tone. Dry glass means done.
- **Ticks:** lit ticks are the water still in the speaker. They shed glinting droplets
  while the tone sweeps (more as it climbs) and mist once the noise runs.

## Palette (tokens in src/global.css)

| Name   | Hex       | Token          |
| ------ | --------- | -------------- |
| Abyss  | `#07131F` | `--background` |
| Trench | `#10233A` | `--surface`    |
| Tide   | `#19C3E6` | `--accent`     |
| Brine  | `#8AA0B1` | `--muted`      |

Colours that are materials rather than theme (the three flame palettes, the cool white of
light in water) live, named, in the shaders that draw them.

## Type

Tektur SemiBold (bundled, SIL OFL, licence beside it in assets/fonts) for the engraved
title: machined capitals, sized to match the orb's numbers. SF Mono, ultralight and tracked
uppercase, for everything inside the orb and the counter. The tip is italic.

## Motion and haptics

`lively` dial: one soft rubber rebound when the orb is pressed. Ambient effects (water,
plasma, droplets, tip) only run while the screen is on view and slow down with Reduce
Motion. Haptics: a picker click per dial second, a firmer bump at the dial's ends, the
flush vibration above, and one thump with the ding.
