import {
  BlurStyle,
  Canvas,
  Glyphs,
  Group,
  PaintStyle,
  Picture,
  Shadow,
  Skia,
  TileMode,
  createPicture,
  useFont,
  type SkCanvas,
  type SkFont,
} from '@shopify/react-native-skia';
import { useMemo, useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

import { Looks, Orb } from '@/constants/theme';
import { useLook } from '@/features/look/look-store';
import { useFocusedClock } from '@/lib/use-focused-clock';

/**
 * The title, cut into the rubber in Tektur, and alive: both E's of EXPEL breathe fine
 * wisps of air off the ends of their bars, and water runs through MOISTURE and sprays out
 * of its last E. Matte etching, no gloss: deep navy pressed into Alpine's white rubber,
 * alpine white inlaid in Navy's.
 */

const TEXT = 'EXPEL MOISTURE';
/** Sized to sit with the orb's own type: large enough to read at a glance, never squinted at. */
const FONT_SIZE = 28;
const TRACKING = 3.5;
/** The canvas: tall enough for wisps rising above the letters and spray falling below. */
const HEIGHT = 64;
const BASELINE = 42;
/** Spray carries past the text block, out to the screen edge (the page's side padding). */
const BLEED = 20;
/** Seconds for the water to cross MOISTURE; then it bursts from the last E. */
const WAVE = 2.8;

const tektur = require('../../../../assets/fonts/Tektur-SemiBold.ttf');

interface Bar {
  x: number;
  y: number;
}

/**
 * The ends of an E's bars, from its real outline: in the right part of an E only the bars
 * have ink, so each run of inked points down a column there is one bar; walking right along
 * it finds the bar's tip.
 */
function barsOf(font: SkFont, x: number): Bar[] {
  const path = Skia.Path.MakeFromText('E', x, BASELINE, font);
  if (!path) return [];
  const box = path.computeTightBounds();
  const step = 0.25;
  const found: Bar[] = [];
  for (const f of [0.62, 0.76]) {
    const col = box.x + box.width * f;
    let start = -1;
    for (let y = box.y; y <= box.y + box.height + step; y += step) {
      const inside = y <= box.y + box.height && path.contains(col, y);
      if (inside && start < 0) start = y;
      if (!inside && start >= 0) {
        const mid = (start + y - step) / 2;
        let end = col;
        while (end < box.x + box.width + 1 && path.contains(end + step, mid)) end += step;
        found.push({ x: end, y: mid });
        start = -1;
      }
    }
  }
  found.sort((a, b) => a.y - b.y);
  const bars: Bar[] = [];
  for (const b of found) {
    const last = bars[bars.length - 1];
    if (last && Math.abs(last.y - b.y) < FONT_SIZE * 0.12) {
      last.x = Math.max(last.x, b.x);
      last.y = (last.y + b.y) / 2;
    } else bars.push({ ...b });
  }
  return bars;
}

/**
 * Everything drawn on the UI thread lives in module-level worklets, never in closures
 * inside the component: the React Compiler hoists small arrow functions out of components
 * into plain module functions, and a plain function called from the UI runtime throws,
 * which aborts a Release build at launch (TestFlight builds 5 and 6).
 */
function hash(n: number) {
  'worklet';
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
}

/** Where a wisp is, `a` seconds after leaving a bar's tip: drifting right, curling up. */
function wispAt(b: Bar, seed: number, a: number) {
  'worklet';
  const drift = (16 + 8 * hash(seed + 2)) * ((1 - Math.exp(-2.2 * a)) / 2.2);
  return {
    x: b.x + 0.6 + drift + Math.sin(a * 12 + seed) * 0.3,
    y: b.y - (7 + 6 * hash(seed + 3)) * a - 5 * a * a,
  };
}

interface TitleLayout {
  air: (Bar & { k: number; letter: number })[];
  spray: Bar[];
  moistureIds: number[];
  moisturePos: { x: number; y: number }[];
  m0: number;
  m1: number;
}

interface TitleTones {
  wisp: number[];
  accent: number[];
}

/** One frame of the title's air and water, at `t` seconds. */
function drawEffects(canvas: SkCanvas, t: number, layout: TitleLayout, font: SkFont, tones: TitleTones) {
  'worklet';
  const [ar, ag, ab] = tones.accent;
  const [wr, wg, wb, wa] = tones.wisp;

  // ── Air: fine wisps leave each bar's tip and curl up and away, in soft breaths,
  //    each bar a little behind the one above it, the middle E answering the first.
  const wisp = Skia.Paint();
  wisp.setStrokeWidth(0.8);
  wisp.setStyle(PaintStyle.Stroke);
  wisp.setAntiAlias(true);
  const LIFE = 0.65;
  for (const b of layout.air) {
    for (let lane = 0; lane < 4; lane++) {
      const seed = b.letter * 31 + b.k * 7 + lane * 3.7;
      const period = 0.75 + 0.35 * hash(seed);
      const cycle = t / period + hash(seed + 1);
      const born = (Math.floor(cycle) - hash(seed + 1)) * period;
      const beat = (born * 0.8 + b.k * 0.11 + (b.letter ? 0.5 : 0)) % 1;
      if (beat > 0.4 || hash(seed + Math.floor(cycle) * 2.3) > 0.8) continue;
      const age = (cycle - Math.floor(cycle)) * LIFE;
      const fade = 1 - age / LIFE;
      let prev = wispAt(b, seed, Math.max(0, age - 0.18));
      for (let i = 1; i <= 6; i++) {
        const p = wispAt(b, seed, Math.max(0, age - 0.18 + 0.03 * i));
        wisp.setColor(Float32Array.of(wr, wg, wb, (wa * fade * i) / 6));
        canvas.drawLine(prev.x, prev.y, p.x, p.y, wisp);
        prev = p;
      }
    }
  }

  // ── Water: a band runs through MOISTURE from the M to the last E…
  const phase = (t % WAVE) / WAVE;
  const front = layout.m0 + (layout.m1 - layout.m0 + 70) * phase;
  const water = Skia.Paint();
  water.setShader(
    Skia.Shader.MakeLinearGradient(
      { x: front - 70, y: 0 },
      { x: front, y: 0 },
      [
        Float32Array.of(ar, ag, ab, 0),
        Float32Array.of(0.37, 0.86, 0.96, 0.55),
        Float32Array.of(0.89, 0.98, 1, 0.85),
        Float32Array.of(ar, ag, ab, 0),
      ],
      [0, 0.7, 0.92, 1],
      TileMode.Clamp,
    ),
  );
  canvas.drawGlyphs(layout.moistureIds, layout.moisturePos, 0, 0, font, water);

  // …and bursts out of its bars as it arrives: a fine spray, the odd larger drop.
  const arrive = (layout.m1 - 6 - layout.m0) / (layout.m1 - layout.m0 + 70);
  const drop = Skia.Paint();
  drop.setAntiAlias(true);
  drop.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 0.6, true));
  const SPRAY_LIFE = 0.6;
  for (let k = 0; k < layout.spray.length; k++) {
    const b = layout.spray[k];
    for (let lane = 0; lane < 7; lane++) {
      const seed = 500 + k * 17 + lane * 5.3;
      const age = ((t + hash(seed) * SPRAY_LIFE) % SPRAY_LIFE);
      const bornPhase = ((t - age) % WAVE) / WAVE;
      if (bornPhase < arrive || bornPhase > arrive + 0.24) continue;
      const vx = 46 + 50 * hash(seed + 1);
      const vy = -5 + 9 * hash(seed + 2);
      const big = hash(seed + 3) < 0.18;
      const r = big ? 0.8 + 0.4 * hash(seed + 4) : 0.35 + 0.3 * hash(seed + 4);
      const fade = 1 - age / SPRAY_LIFE;
      drop.setColor(Float32Array.of(0.89, 0.98, 1, 0.9 * fade));
      canvas.drawCircle(b.x + 0.5 + vx * age, b.y + vy * age + 47 * age * age, r, drop);
    }
  }
}

export function ExpelTitle() {
  const look = useLook();
  const font = useFont(tektur, FONT_SIZE);
  const [width, setWidth] = useState(0);
  const time = useFocusedClock();

  const layout = useMemo(() => {
    if (!font || width === 0) return null;
    const ids = font.getGlyphIDs(TEXT);
    const widths = font.getGlyphWidths(ids);
    const total = widths.reduce((sum, w) => sum + w, 0) + TRACKING * (ids.length - 1);
    // Shrink to fit a narrow phone rather than run off the edge.
    const scale = Math.min(1, width / total);
    let x = BLEED + (width - total) / 2;
    const glyphs = ids.map((id, i) => {
      const g = { id, pos: { x, y: BASELINE } };
      x += widths[i] + TRACKING;
      return g;
    });
    const xs = glyphs.map((g) => g.pos.x);
    // EXPEL's two E's breathe; MOISTURE's last E sprays.
    const air = [0, 3].flatMap((i, letter) => barsOf(font, xs[i]).map((b, k) => ({ ...b, k, letter })));
    const spray = barsOf(font, xs[TEXT.length - 1]);
    const moisture = glyphs.slice(6).filter((_, i) => TEXT[6 + i] !== ' ');
    const moistureIds = moisture.map((g) => g.id);
    const moisturePos = moisture.map((g) => g.pos);
    const m0 = xs[6];
    const m1 = xs[TEXT.length - 1] + widths[TEXT.length - 1];
    return { glyphs, air, spray, moistureIds, moisturePos, m0, m1, scale, centre: BLEED + width / 2 };
  }, [font, width]);

  const tones = useMemo(() => {
    const t = Looks[look].title;
    const a = Skia.Color(Orb.accent);
    return {
      // The letters' own colour: the floor of the cut.
      fill: Skia.Color(t.fill),
      // The edge where the cut meets the surface, just below each letter.
      lip: Skia.Color(t.lip),
      // Shade under the cut's top wall, light on its lower wall.
      topWall: Skia.Color(t.topWall),
      lowWall: Skia.Color(t.lowWall),
      wisp: [...t.wisp],
      accent: [a[0], a[1], a[2]],
    };
  }, [look]);

  const effects = useDerivedValue(() => {
    const t = time.get();
    return createPicture((canvas) => {
      if (layout && font) drawEffects(canvas, t, layout, font, tones);
    });
  });

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View onLayout={onLayout} style={{ height: HEIGHT }} accessible accessibilityRole="header" accessibilityLabel="Expel moisture">
      {layout && font ? (
        <Canvas
          pointerEvents="none"
          style={{ position: 'absolute', left: -BLEED, top: 0, width: width + BLEED * 2, height: HEIGHT }}>
          <Group transform={[{ scale: layout.scale }]} origin={{ x: layout.centre, y: BASELINE }}>
            {/* The cut: a lit lip below, the dark floor shadowed under its top wall, cool
                light on its lower wall. */}
            <Glyphs font={font} glyphs={layout.glyphs} color={tones.lip} transform={[{ translateY: 1.2 }]} />
            <Glyphs font={font} glyphs={layout.glyphs} color={tones.fill}>
              <Shadow dx={0} dy={1.8} blur={1} color={tones.topWall} inner />
            </Glyphs>
            <Glyphs font={font} glyphs={layout.glyphs} color={tones.fill}>
              <Shadow dx={0} dy={-1.2} blur={0.7} color={tones.lowWall} inner shadowOnly />
            </Glyphs>
            <Picture picture={effects} />
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}
