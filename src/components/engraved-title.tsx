import { BlurMask, Canvas, Glyphs, Group, Path, Shader, Shadow, Skia, matchFont } from '@shopify/react-native-skia';
import { useFocusEffect } from 'expo-router';
import { useThemeColor } from 'heroui-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform, View } from 'react-native';
import { useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { springs, timing } from '@/lib/motion';
import { useFocusedClock } from '@/lib/use-focused-clock';

/** Wide tracking, like a mark stamped on a luxury product. */
const SIZES = {
  title: { fontSize: 20, tracking: 6, height: 44, line: 0.8, glow: 2.6 },
  label: { fontSize: 10, tracking: 3.5, height: 20, line: 0.6, glow: 1.8 },
} as const;
/** How much bigger the letters start before the stamp presses them in. */
const STAMP_LIFT = 0.06;
/** A switched-off label keeps only a whisper of its plasma; sand, being darker, keeps a bit more. */
const DIM_PLASMA = { angelic: 0.22, water: 0.22, sand: 0.4 } as const;

const family = Platform.select({ ios: 'Avenir Next', default: 'sans-serif' });
const fonts = {
  title: matchFont({ fontFamily: family, fontSize: SIZES.title.fontSize, fontWeight: '600' }),
  label: matchFont({ fontFamily: family, fontSize: SIZES.label.fontSize, fontWeight: '600' }),
};

/**
 * Plasma running along the letters' cut edges: bright bands drifting through, with a
 * slow shimmer. uKind 0 is pearl white: a steady glow with the faintest pearly sheen; 1 takes
 * uTint (the theme accent, for water); 2 is light sand, the material's own colour.
 */
const PLASMA_SOURCE = `
uniform float uTime;
uniform float uKind;
uniform float4 uTint;
uniform float uPower;

const float3 SAND = float3(1.0, 0.91, 0.74);

half4 main(float2 xy) {
  float t = uTime;
  float n = sin(xy.x * 0.11 + t * 1.7) + sin(xy.y * 0.23 - t * 1.3) + sin((xy.x + xy.y) * 0.07 + t * 0.9);
  float band = 0.5 + 0.5 * sin(xy.x * 0.045 - t * 2.2 + n * 0.8);
  float pulse = band * band * band;
  float shimmer = 0.75 + 0.25 * sin(t * 3.1 + xy.x * 0.3);

  float3 tint = uKind < 0.5 ? float3(1.0) : (uKind < 1.5 ? mix(uTint.rgb, float3(1.0), 0.25) : SAND);
  float rest = 0.3;
  if (uKind < 0.5) {
    // Pearl: white with only a breath of rose and blue sheen drifting through it.
    float3 sheen = 0.5 + 0.5 * cos(6.2831 * (xy.x * 0.006 + t * 0.06 + float3(0.0, 0.33, 0.67)));
    tint = mix(float3(1.0), sheen, 0.07);
    rest = 0.6;
  } else if (uKind > 1.5) {
    rest = 0.45;
  }
  float a = uPower * (rest + (1.0 - rest) * pulse) * shimmer;
  return half4(half3(tint * a), half(a));
}
`;

function compile(source: string) {
  const effect = Skia.RuntimeEffect.Make(source);
  if (!effect) throw new Error('Plasma shader failed to compile');
  return effect;
}

const plasmaShader = compile(PLASMA_SOURCE);

const PLASMA_KINDS = { angelic: 0, water: 1, sand: 2 } as const;

interface EngravedTitleProps {
  /** Shown in capitals. */
  text: string;
  /** A screen title (stamps in on first focus) or a small etched label. */
  size?: keyof typeof SIZES;
  /** A label for a control that is switched off reads fainter, and its plasma nearly sleeps. */
  dim?: boolean;
  /** The plasma along the letters' edges: angelic white for titles, or a material's colour. */
  plasma?: keyof typeof PLASMA_KINDS;
}

/**
 * Text pressed into the rubber backdrop: letters a shade darker than the page, shadowed
 * inside along their top edge, with a lit lip along the bottom, and plasma running along
 * their cut edges. A title stamps in with a soft rubber rebound the first time its screen
 * is focused.
 */
export function EngravedTitle({ text, size = 'title', dim = false, plasma = 'angelic' }: EngravedTitleProps) {
  const { fontSize, tracking, height, line, glow } = SIZES[size];
  const font = fonts[size];
  const isTitle = size === 'title';
  const background = useThemeColor('background');
  const accent = useThemeColor('accent');
  const [width, setWidth] = useState(0);
  const stamped = useRef(false);
  const press = useSharedValue(isTitle ? 0 : 1);
  const power = useSharedValue(dim ? DIM_PLASMA[plasma] : 1);
  const time = useFocusedClock();

  useFocusEffect(
    useCallback(() => {
      if (stamped.current || !isTitle) return;
      stamped.current = true;
      press.set(withSpring(1, springs.rubber));
    }, [press, isTitle]),
  );

  useEffect(() => {
    power.set(withTiming(dim ? DIM_PLASMA[plasma] : 1, dim ? timing.exit : timing.enter));
  }, [dim, power, plasma]);

  const label = text.toUpperCase();

  const { glyphs, outline } = useMemo(() => {
    const ids = font.getGlyphIDs(label);
    const widths = font.getGlyphWidths(ids);
    const total = widths.reduce((sum, w) => sum + w, 0) + tracking * (ids.length - 1);
    let x = (width - total) / 2;
    const baseline = height / 2 + fontSize * 0.35;
    const path = Skia.PathBuilder.Make();
    const placed = ids.map((id, i) => {
      const glyph = { id, pos: { x, y: baseline } };
      const letter = Skia.Path.MakeFromText(label[i] ?? '', x, baseline, font);
      if (letter) path.addPath(letter);
      x += widths[i] + tracking;
      return glyph;
    });
    return { glyphs: placed, outline: path.detach() };
  }, [label, width, font, fontSize, tracking, height]);

  const tones = useMemo(() => {
    const c = Skia.Color(background);
    const light = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] >= 0.5;
    return {
      fill: Float32Array.of(c[0] * 0.55, c[1] * 0.55, c[2] * 0.55, 1),
      lip: Float32Array.of(1, 1, 1, (light ? 0.9 : 0.13) * (dim ? 0.6 : 1)),
      inner: Float32Array.of(0, 0, 0, light ? 0.35 : 0.9),
    };
  }, [background, dim]);

  const tint = useMemo(() => {
    const a = Skia.Color(accent);
    return [a[0], a[1], a[2], 1];
  }, [accent]);

  const uniforms = useDerivedValue(() => ({
    uTime: time.get(),
    uKind: PLASMA_KINDS[plasma],
    uTint: tint,
    uPower: power.get() * press.get(),
  }));

  const depth = useDerivedValue(() => 2 * press.get());
  const blur = useDerivedValue(() => 1 + 1.5 * press.get());
  const stampTransform = useDerivedValue(() => [{ scale: 1 + STAMP_LIFT * (1 - press.get()) }]);
  const origin = { x: width / 2, y: height / 2 };

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  return (
    <View
      onLayout={onLayout}
      style={{ height }}
      accessible
      accessibilityRole={isTitle ? 'header' : 'text'}
      accessibilityLabel={text}>
      {width > 0 ? (
        <Canvas style={{ width, height }} pointerEvents="none">
          <Group transform={stampTransform} origin={origin} opacity={press}>
            <Glyphs font={font} glyphs={glyphs} color={tones.lip} transform={[{ translateY: 1 }]} />
            <Glyphs font={font} glyphs={glyphs} color={tones.fill}>
              <Shadow dx={0} dy={depth} blur={blur} color={tones.inner} inner />
            </Glyphs>
            {/* Plasma along the cut edges: a soft bloom, then the fine bright line. */}
            <Path path={outline} style="stroke" strokeWidth={glow} opacity={plasma === 'angelic' ? 0.85 : 0.55}>
              <Shader source={plasmaShader} uniforms={uniforms} />
              <BlurMask blur={glow * 1.4} style="normal" />
            </Path>
            <Path path={outline} style="stroke" strokeWidth={line}>
              <Shader source={plasmaShader} uniforms={uniforms} />
            </Path>
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}
