# Speaker Flush — design

One screen in two looks, Alpine (white) and Navy, built to feel like a luxury object: a
glass orb of water seated in a navy puck and a thick white rubber collar, set into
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
| end     | Felt tap (muted chime, C5, 0.35 s)         | Dry glass, "Flush completed" in the orb     | All lit  |

The dial runs the program's last N seconds (1–60), so a half dial starts right where the
noise begins. Sound is scheduled on the audio clock up front. Vibration follows the same
clock and never drops below 80%: through the sweep a deep 80% rumble with a machine-gun
rhythm of heavy thumps on it (10 rounds a second, one native burst per second), then a
crisp 100% through the noise, and one firm thump on the felt tap at the end.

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
          💧 2 FLUSHES COMPLETED    ← a quiet reward, clear of the collar's shadow
     Volume to max, speaker facing down.  ← four leaning parts, 15 pt, crossfading,
                                             grouped with the counter and the orb
                                          ← even air above and below the group
             ( ▲ Alpine | ☾ Navy )      ← the look bar: floating glass capsule, bottom
                                             centre, above the home bar
```

The orb, counter and tip read as one group in the middle of the page. The tip used to sit
at the very bottom; that met Apple's guidance (clear of the home indicator) but floated
some 200 pt away from what it explains, so it now sits just under the counter.

- The page is fixed: no scrolling, no rubber-band, no entrance bounce. Only the water
  bubble flexes, and only when touched.
- The orb shrinks to fit a short phone rather than letting the page scroll.
- Spacing follows an 8-point rhythm. Nothing smaller than 11 pt; the tip is 15 pt.
- Glows stay tight: at phone size a wide glow reads as blur, so text halos are 5 pt and the
  title has no glow at all, only a matte etch with a lit lip strong enough to read.

## Materials

- **Rubber:** the page colour with fine grain, a lamp glow from above, a vignette (strong
  on Navy, only a shading-off on Alpine).
- **The seat:** the orb sits in a deep-navy soft-touch puck with a rolled edge, seated in a
  thick white rubber collar, well insulated. On Alpine the collar is lit from the top left
  and casts a soft navy shadow; on Navy the same white rubber glows faintly onto the page.
  The orb and dial look the same in both (src/features/sound/components/orb-seat.tsx).
- **Engraving:** Alpine: deep navy pressed into the white rubber, a bright lip below.
  Navy: alpine white inlaid, a dark lip below. Shade under the top wall, light on the
  lower wall. Matte, no gloss.
- **Look bar:** a floating glass capsule, like the iOS tab bar the app once had. The chosen
  look sits under a lighter glass lens that slides across, stretching like a drop of water
  and settling round. The choice is kept between launches; Alpine on first launch.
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

Alpine is the light palette, Navy the dark one; the app sets which, not the phone.

| Name          | Alpine    | Navy      | Token          |
| ------------- | --------- | --------- | -------------- |
| Page          | `#EEF0EC` | `#07131F` | `--background` |
| Ink           | `#0B1F36` | `#E6F3F8` | `--foreground` |
| Quiet text    | `#5D6F82` | `#8AA0B1` | `--muted`      |
| Accent        | `#0A9CC0` | `#19C3E6` | `--accent`     |

The orb, the puck, the collar, the title's colours and the look bar's glass are native
values in src/constants/theme.ts. Colours that are materials rather than theme (the three flame palettes, the cool white of
light in water) live, named, in the shaders that draw them.

## Type

Tektur everywhere (bundled, SIL OFL, licence beside it in assets/fonts). SemiBold 28 pt for
the engraved title. Regular for the Hz reading (62 pt) and the tip (15 pt). Medium, tracked
uppercase, for the orb's captions and the counter. Tektur has no italic, so the tip leans
8° by itself.

## Motion and haptics

`lively` dial: one soft rubber rebound when the orb is pressed. Ambient effects (water,
plasma, droplets, tip) only run while the screen is on view and slow down with Reduce
Motion. Haptics: a picker click per dial second, a firmer bump at the dial's ends, the
flush vibration above, and one thump with the felt tap.
