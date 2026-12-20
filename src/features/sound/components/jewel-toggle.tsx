import { BlurMask, Canvas, Circle, Group, Path, Shader, Shadow, Skia } from '@shopify/react-native-skia';
import { useThemeColor } from 'heroui-native';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { useDerivedValue, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { EngravedTitle } from '@/components/engraved-title';
import { Pressable } from '@/components/pressable';
import type { FlushMaterial } from '@/features/sound/types/sound';
import { springs, timing } from '@/lib/motion';

/**
 * Two gems studded into the rubber: a blue one for moisture, a sand one for dust. Each sits
 * in a socket cut into the surface and carries a rune. The chosen gem is pressed down into
 * its socket with a rubber give and its rune glows; the other sits up, unlit. Each bleeds a
 * little of its colour onto the rubber around it, more when chosen.
 */

/** Room around the socket for the glow that bleeds out of it. */
const CELL = 96;
const SOCKET = 32;
const GEM = 23;
/** Light bleeding from the socket: a whisper when off, a soft halo when chosen. */
const BLEED_OFF = 0.12;
const BLEED_ON = 0.45;
const BLEED_BLUR = 9;
/** How far the chosen gem sinks into its socket. */
const PRESSED_SCALE = 0.92;

/**
 * A cut gem seen face-on: eight pavilion facets around an octagonal table, a bright girdle and
 * a glint. uHue 0 takes the theme accent (moisture); 1 is sand, the material's own colour.
 */
const GEM_SOURCE = `
uniform float2 uCenter;
uniform float uRadius;
uniform float4 uAccent;
uniform float uHue;
uniform float uOn;

const float3 SAND = float3(0.86, 0.68, 0.42);

float hash(float n) {
  return fract(sin(n * 91.7) * 43758.5453);
}

half4 main(float2 xy) {
  float2 d = (xy - uCenter) / uRadius;
  float r = length(d);
  float edge = 1.0 - smoothstep(1.0 - 1.5 / uRadius, 1.0, r);
  if (edge <= 0.0) return half4(0.0);

  float3 base = mix(uAccent.rgb, SAND, uHue);
  float ang = atan(d.y, d.x);
  float facet = floor((ang + 3.14159) / 6.28318 * 8.0);
  // Light from the top left: facets facing it are bright, the rest fall away.
  float facing = 0.5 + 0.5 * cos(ang - (-2.36));
  float shade = mix(0.45, 1.15, facing) * (0.85 + 0.3 * hash(facet + uHue * 13.0));

  // The flat table in the middle, an octagon.
  float oct = max(abs(d.x) + abs(d.y) * 0.4142, abs(d.y) + abs(d.x) * 0.4142);
  float table = 1.0 - smoothstep(0.5, 0.53, oct);
  shade = mix(shade, 0.95 - 0.25 * d.y, table);

  float3 col = base * shade;
  // Light caught along the facet edges and the girdle.
  float seam = 1.0 - smoothstep(0.0, 0.06, abs(fract((ang + 3.14159) / 6.28318 * 8.0) - 0.5) * 2.0 - 0.94);
  col += float3(0.25) * seam * (1.0 - table) * smoothstep(0.55, 0.95, r);
  col += float3(0.35) * smoothstep(0.86, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r)) * facing;
  // Glint.
  float glint = 1.0 - smoothstep(0.0, 0.16, length(d - float2(-0.34, -0.38)));
  col += float3(glint * 0.7);

  // Switched off: the stone goes dark and greyed, as if no light reaches it.
  float grey = dot(col, float3(0.299, 0.587, 0.114));
  col = mix(mix(col, float3(grey), 0.55) * 0.38, col, uOn);
  // Switched on: a soft glow from within.
  col += base * uOn * 0.25 * exp(-r * r * 2.5);

  return half4(half3(col * edge), half(edge));
}
`;

function compile(source: string) {
  const effect = Skia.RuntimeEffect.Make(source);
  if (!effect) throw new Error('Gem shader failed to compile');
  return effect;
}

const gemShader = compile(GEM_SOURCE);

/** Laguz, the rune of water: a stave with a branch falling from its top. */
function waterRune(cx: number, cy: number) {
  const p = Skia.PathBuilder.Make();
  p.moveTo(cx - 3, cy + 8);
  p.lineTo(cx - 3, cy - 8);
  p.lineTo(cx + 4.5, cy - 2.5);
  return p.detach();
}

/** Earth and sand: a falling triangle crossed by a bar. */
function sandRune(cx: number, cy: number) {
  const p = Skia.PathBuilder.Make();
  p.moveTo(cx - 7, cy - 5);
  p.lineTo(cx + 7, cy - 5);
  p.lineTo(cx, cy + 7);
  p.close();
  p.moveTo(cx - 5.5, cy + 0.5);
  p.lineTo(cx + 5.5, cy + 0.5);
  return p.detach();
}

interface JewelProps {
  material: FlushMaterial;
  label: string;
  on: boolean;
  onPress: () => void;
}

function Jewel({ material, label, on, onPress }: JewelProps) {
  const accent = useThemeColor('accent');
  const background = useThemeColor('background');
  const c = CELL / 2;

  const lit = useSharedValue(on ? 1 : 0);
  const sink = useSharedValue(on ? 1 : 0);
  const squash = useSharedValue(0);

  useEffect(() => {
    lit.set(withTiming(on ? 1 : 0, on ? timing.enter : timing.exit));
    sink.set(withSpring(on ? 1 : 0, springs.rubber));
  }, [on, lit, sink]);

  const tones = useMemo(() => {
    const bg = Skia.Color(background);
    const a = Skia.Color(accent);
    return {
      socket: Float32Array.of(bg[0] * 0.6, bg[1] * 0.6, bg[2] * 0.6, 1),
      cut: Float32Array.of(0, 0, 0, 0.9),
      lip: Float32Array.of(1, 1, 1, 0.1),
      accent: [a[0], a[1], a[2], 1],
      etch: Float32Array.of(0, 0, 0, 0.55),
      runeGlow: material === 'dust' ? Float32Array.of(1, 0.85, 0.6, 1) : Float32Array.of(a[0], a[1], a[2], 1),
      bleed: material === 'dust' ? Float32Array.of(0.86, 0.68, 0.42, 1) : Float32Array.of(a[0], a[1], a[2], 1),
    };
  }, [background, accent, material]);

  const rune = useMemo(() => (material === 'dust' ? sandRune(c, c) : waterRune(c, c)), [material, c]);

  const uniforms = useDerivedValue(() => ({
    uCenter: [c, c],
    uRadius: GEM,
    uAccent: tones.accent,
    uHue: material === 'dust' ? 1 : 0,
    uOn: lit.get(),
  }));

  // The chosen gem sits lower in its socket; a press squashes it like rubber on top of that.
  const gemTransform = useDerivedValue(() => {
    const s = 1 - (1 - PRESSED_SCALE) * sink.get() - 0.05 * squash.get();
    return [{ scale: s }];
  });
  const cutDepth = useDerivedValue(() => 1.5 + 2 * sink.get());
  const runeGlow = useDerivedValue(() => lit.get());
  const runeEtch = useDerivedValue(() => 1 - lit.get());
  const bleed = useDerivedValue(() => BLEED_OFF + (BLEED_ON - BLEED_OFF) * lit.get());

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => squash.set(withTiming(1, timing.exit))}
      onPressOut={() => squash.set(withSpring(0, springs.rubber))}
      animation={false}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      className="items-center gap-2">
      <Canvas style={{ width: CELL, height: CELL }}>
          {/* The gem's light bleeding out over the rubber around its socket. */}
          <Circle cx={c} cy={c} r={SOCKET + 1} color={tones.bleed} opacity={bleed}>
            <BlurMask blur={BLEED_BLUR} style="outer" />
          </Circle>
          {/* The socket cut into the rubber, with light catching its lower rim. */}
          <Circle cx={c} cy={c + 1} r={SOCKET} color={tones.lip} />
          <Circle cx={c} cy={c} r={SOCKET} color={tones.socket}>
            <Shadow dx={0} dy={cutDepth} blur={3} color={tones.cut} inner />
          </Circle>
          <Group transform={gemTransform} origin={{ x: c, y: c }}>
            <Circle cx={c} cy={c} r={GEM}>
              <Shader source={gemShader} uniforms={uniforms} />
            </Circle>
            {/* The rune: cut dark into the stone when off, glowing when on. */}
            <Path path={rune} style="stroke" strokeWidth={1.6} strokeCap="round" strokeJoin="round" color={tones.etch} opacity={runeEtch} />
            <Path path={rune} style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round" color={tones.runeGlow} opacity={runeGlow}>
              <BlurMask blur={4} style="normal" />
            </Path>
            <Path path={rune} style="stroke" strokeWidth={1.6} strokeCap="round" strokeJoin="round" color="white" opacity={runeGlow} />
          </Group>
      </Canvas>
      <View style={{ width: CELL + 8 }}>
        <EngravedTitle text={label} size="label" dim={!on} plasma={material === 'dust' ? 'sand' : 'water'} />
      </View>
    </Pressable>
  );
}

interface JewelToggleProps {
  value: FlushMaterial;
  onChange: (material: FlushMaterial) => void;
}

export function JewelToggle({ value, onChange }: JewelToggleProps) {
  return (
    <View accessibilityRole="radiogroup" className="flex-row justify-center gap-6">
      <Jewel material="moisture" label="Moisture" on={value === 'moisture'} onPress={() => onChange('moisture')} />
      <Jewel material="dust" label="Dust" on={value === 'dust'} onPress={() => onChange('dust')} />
    </View>
  );
}
