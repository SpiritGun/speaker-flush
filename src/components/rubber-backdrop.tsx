import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useThemeColor } from 'heroui-native';
import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

/**
 * A soft-touch rubber surface for a screen's background: the page colour with a fine grain,
 * a lamp-like glow from above, and a gentle vignette. Static, drawn once on the GPU.
 *
 * Put it first inside a screen's root View; the ScrollView above it stays transparent.
 */
const SOURCE = `
uniform float2 uSize;
uniform float4 uBase;
uniform float uLight;
uniform float uVignette;

float hash(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}

half4 main(float2 xy) {
  float2 uv = xy / uSize;
  float3 col = uBase.rgb;

  // Lamp from above, falling off down the page.
  float2 l = (uv - float2(0.5, -0.08)) * float2(1.0, 1.7);
  col += float3(uLight) * exp(-dot(l, l) * 2.4);

  // Vignette toward the corners.
  col *= 1.0 - uVignette * smoothstep(0.35, 1.0, length((uv - 0.5) * float2(1.0, 0.8)) * 1.3);

  // Soft-touch micro grain: a fine and a coarser layer.
  float g = (hash(floor(xy)) - 0.5) * 0.018 + (hash(floor(xy * 0.5) + 7.0) - 0.5) * 0.012;
  col += float3(g);

  return half4(half3(col), 1.0);
}
`;

function compile(source: string) {
  const compiled = Skia.RuntimeEffect.Make(source);
  if (!compiled) throw new Error('Rubber backdrop shader failed to compile');
  return compiled;
}

const effect = compile(SOURCE);

export function RubberBackdrop() {
  const background = useThemeColor('background');
  const { width, height } = useWindowDimensions();

  const uniforms = useMemo(() => {
    const c = Skia.Color(background);
    const luminance = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return {
      uSize: [width, height],
      uBase: [c[0], c[1], c[2], 1],
      // A dark page needs a little added light to read as a surface; a light one barely any.
      uLight: luminance < 0.5 ? 0.05 : 0.03,
      // Navy rubber darkens well into its corners; white rubber only just shades off.
      uVignette: luminance < 0.5 ? 0.22 : 0.07,
    };
  }, [background, width, height]);

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={effect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
