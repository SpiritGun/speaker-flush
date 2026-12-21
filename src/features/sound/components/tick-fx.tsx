import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { type SharedValue, useDerivedValue, useSharedValue } from 'react-native-reanimated';

import { FLUSH_SWEEP_SECONDS } from '@/features/sound/lib/sweep';

/**
 * What the lit ticks shed while a flush runs: the water still "in" each lit tick beads off
 * it and drips away while the tone sweeps, and once the noise starts they give off mist.
 * A tick that has gone out sheds nothing. Drawn on the GPU in a band just outside the ring.
 */

/** How far past the ticks droplets and mist travel; the canvas extends this far around the disc. */
export const TICK_FX_PAD = 56;

const SOURCE = `
uniform float2 uCenter;
uniform float uTickOuter;
uniform float uLit;
uniform float uTime;
uniform float uDrip;
uniform float uMist;
uniform float4 uTide;

const float TAU = 6.2831853;
const float REACH = 52.0;
// Light seen in and on water: a clear, faintly cool white.
const float3 WATER_LIGHT = float3(0.82, 0.94, 1.0);

float hash(float n) {
  return fract(sin(n * 91.3458) * 47453.5453);
}

half4 main(float2 xy) {
  float2 d = xy - uCenter;
  float r = length(d);
  if (uLit < 0.5 || r < uTickOuter - 4.0 || r > uTickOuter + REACH) return half4(0.0);

  // Which tick this pixel is nearest: tick i sits at i/60 of the way round from 12 o'clock.
  float ang = atan(d.y, d.x) + TAU * 0.25;
  if (ang < 0.0) ang += TAU;
  float nearest = floor(ang / TAU * 60.0 + 0.5);

  float3 col = float3(0.0);
  float alpha = 0.0;
  for (int k = -1; k <= 1; k++) {
    float i = mod(nearest + float(k) + 60.0, 60.0);
    if (i >= uLit) continue;
    float a = -TAU * 0.25 + i / 60.0 * TAU;
    float2 dir = float2(cos(a), sin(a));
    float2 tip = uCenter + dir * (uTickOuter + 1.0);

    for (int lane = 0; lane < 2; lane++) {
      float seed = i * 7.31 + float(lane) * 13.7;

      // Droplets: thrown off the tick, then falling, glinting as they go.
      if (uDrip > 0.001) {
        float period = 1.0 + 0.8 * hash(seed);
        float cycle = uTime / period + hash(seed + 1.0);
        float phase = fract(cycle);
        float born = hash(seed + floor(cycle) * 3.1);
        if (born < uDrip * 0.55) {
          float2 p = tip + dir * phase * (18.0 + 10.0 * hash(seed + 2.0)) + float2(0.0, 24.0 * phase * phase);
          float dist = length(xy - p);
          float glint = 0.55 + 0.45 * sin(uTime * 22.0 + seed);
          float fade = (1.0 - phase) * glint;
          float core = exp(-dist * dist / 1.6);
          float halo = exp(-dist * dist / 9.0) * 0.45;
          col += (WATER_LIGHT * core + uTide.rgb * halo) * fade;
          alpha += (core + halo * 0.6) * fade;
        }
      }

      // Mist: soft puffs drifting out, rising a little, spreading as they fade.
      if (uMist > 0.001) {
        float period = 2.0 + 1.2 * hash(seed + 5.0);
        float cycle = uTime / period + hash(seed + 6.0);
        float phase = fract(cycle);
        float born = hash(seed + floor(cycle) * 5.7 + 2.0);
        if (born < 0.45) {
          float2 p = tip + dir * phase * 16.0 + float2(0.0, -6.0 * phase);
          float radius = 4.0 + 12.0 * phase;
          float dist = length(xy - p);
          float puff = exp(-dist * dist / (radius * radius)) * 0.16 * sin(3.14159 * phase) * uMist;
          col += mix(WATER_LIGHT, uTide.rgb, 0.3) * puff;
          alpha += puff;
        }
      }
    }
  }
  alpha = clamp(alpha, 0.0, 1.0);
  return half4(half3(min(col, float3(1.0))), half(alpha));
}
`;

function compile(source: string) {
  const effect = Skia.RuntimeEffect.Make(source);
  if (!effect) throw new Error('Tick effect shader failed to compile');
  return effect;
}

const tickFxShader = compile(SOURCE);

interface TickFxOptions {
  /** Centre of the disc and the ticks' outer radius, in the disc's own coordinates. */
  center: number;
  tickOuter: number;
  /** Lit ticks, counted clockwise from 12 o'clock. */
  lit: number;
  /** Accent colour (theme), for the droplets' halo. */
  color: string;
  /** Ms timestamp of the flush program's second 0, or 0 when no flush is running. */
  flushStartedAt: SharedValue<number>;
  /** Ambient clock, in seconds, running while the screen is on view. */
  time: SharedValue<number>;
}

/**
 * The uniforms for the tick effects. Call from the component that owns the canvas, never
 * inside one (Skia draws a canvas's children where the app's context doesn't reach).
 * Droplets pick up as the tone climbs; mist replaces them once the noise starts.
 */
export function useTickFxUniforms({ center, tickOuter, lit, color, flushStartedAt, time }: TickFxOptions) {
  const litValue = useSharedValue(lit);
  useEffect(() => {
    litValue.set(lit);
  }, [lit, litValue]);

  const tide = useMemo(() => {
    const c = Skia.Color(color);
    return [c[0], c[1], c[2], 1];
  }, [color]);

  return useDerivedValue(() => {
    const started = flushStartedAt.get();
    const elapsed = started > 0 ? (Date.now() - started) / 1000 : -1;
    const sweeping = elapsed >= 0 && elapsed < FLUSH_SWEEP_SECONDS;
    return {
      uCenter: [center + TICK_FX_PAD, center + TICK_FX_PAD],
      uTickOuter: tickOuter,
      uLit: litValue.get(),
      uTime: time.get(),
      // About a third of the lanes drip at 100 Hz, nearly all of them by 500 Hz.
      uDrip: sweeping ? 0.6 + 1.2 * (elapsed / FLUSH_SWEEP_SECONDS) : 0,
      uMist: elapsed >= FLUSH_SWEEP_SECONDS ? 1 : 0,
      uTide: tide,
    };
  });
}

interface TickFxProps {
  size: number;
  uniforms: ReturnType<typeof useTickFxUniforms>;
}

/** The effects canvas: the disc's size plus room around it. Never takes touches. */
export function TickFx({ size, uniforms }: TickFxProps) {
  const full = size + TICK_FX_PAD * 2;
  return (
    <Canvas
      pointerEvents="none"
      style={{ position: 'absolute', left: -TICK_FX_PAD, top: -TICK_FX_PAD, width: full, height: full }}>
      <Fill>
        <Shader source={tickFxShader} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
