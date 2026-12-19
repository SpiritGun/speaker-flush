import { Skia } from '@shopify/react-native-skia';

/**
 * Luminous water in a glass dome for the sound disc. As the timer runs the water
 * evaporates: the level falls, mist and motes rise off the surface, and a dry glass
 * means the speaker is clear. Runs entirely on the GPU; the JS thread does nothing.
 *
 * Uniforms (canvas pixels unless noted):
 *   uCenter, uRadius  the dome
 *   uTime             seconds, already speed-scaled by the caller (faster while playing)
 *   uEnergy           0 idle … 1 playing (eased)
 *   uLevel            1 full … 0 evaporated
 *   uTide             the accent colour, rgba 0…1, so the water follows the theme
 *   uTap, uTapAge     where the last touch landed and how many seconds ago
 *   uFlame            0 … 1, the exhaust flame (the flush's noise stage)
 *   uFlameHue         0 pink ignition … 1 brownish gold … 2 white-hot
 *   uIgnite           seconds since the current flame colour lit
 *   uDust             0 water … 1 sand: what the orb is clearing (eased when switched)
 *
 * design: the water and glass take every hue from uTide. The flame is the one exception: its
 * three palettes ARE the pink, brown and white noise, so they live here, named, not in tokens.
 * The same goes for sand: it is the material, not a theme colour.
 */
const SOURCE = `
uniform float2 uCenter;
uniform float uRadius;
uniform float uTime;
uniform float uEnergy;
uniform float uLevel;
uniform float4 uTide;
uniform float2 uTap;
uniform float uTapAge;
uniform float uFlame;
uniform float uFlameHue;
uniform float uIgnite;
uniform float uDust;

// Sand and its dust.
const float3 SAND_LIGHT = float3(0.88, 0.74, 0.52);
const float3 SAND_DEEP = float3(0.52, 0.38, 0.22);
const float3 DUST_HAZE = float3(0.74, 0.60, 0.42);

// Flame palettes, edge → body → core, one per noise colour.
const float3 PINK_EDGE = float3(0.42, 0.04, 0.30);
const float3 PINK_BODY = float3(1.00, 0.32, 0.62);
const float3 PINK_CORE = float3(1.00, 0.86, 0.95);
const float3 GOLD_EDGE = float3(0.34, 0.16, 0.04);
const float3 GOLD_BODY = float3(0.96, 0.62, 0.20);
const float3 GOLD_CORE = float3(1.00, 0.94, 0.74);
const float3 WHITE_EDGE = float3(0.22, 0.32, 0.48);
const float3 WHITE_BODY = float3(0.82, 0.90, 1.00);
const float3 WHITE_CORE = float3(1.00, 1.00, 1.00);

float hash(float2 p) {
  return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}

float vnoise(float2 p) {
  float2 i = floor(p);
  float2 f = fract(p);
  float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1.0, 0.0)), u.x),
             mix(hash(i + float2(0.0, 1.0)), hash(i + float2(1.0, 1.0)), u.x), u.y);
}

float fbm(float2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + float2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

float3 flamePalette(float hue, int part) {
  float3 pink = part == 0 ? PINK_EDGE : (part == 1 ? PINK_BODY : PINK_CORE);
  float3 gold = part == 0 ? GOLD_EDGE : (part == 1 ? GOLD_BODY : GOLD_CORE);
  float3 white = part == 0 ? WHITE_EDGE : (part == 1 ? WHITE_BODY : WHITE_CORE);
  return hue < 1.0 ? mix(pink, gold, hue) : mix(gold, white, hue - 1.0);
}

// A web of fine bright lines along the zero crossings of a domain-warped wave sum.
float web(float2 p, float t) {
  float2 q = p + 0.45 * float2(sin(p.y * 1.3 + t * 0.9), sin(p.x * 1.5 - t * 0.7));
  q += 0.25 * float2(sin(q.y * 2.7 - t * 1.3), sin(q.x * 2.3 + t * 1.1));
  float v = sin(q.x * 2.0 + t) + sin(q.y * 2.2 - t * 1.2) + sin((q.x + q.y) * 1.4 + t * 0.6);
  return 1.0 - smoothstep(0.0, 0.22, abs(v));
}

half4 main(float2 xy) {
  float R = uRadius;
  float2 d = (xy - uCenter) / R;
  float r = length(d);
  float edge = 1.0 - smoothstep(1.0 - 1.5 / R, 1.0, r);
  if (edge <= 0.0) return half4(0.0);

  float3 tide = uTide.rgb;
  float3 glow = mix(tide, float3(1.0), 0.7);

  // Dome lens: the middle is slightly magnified, like liquid under curved glass.
  float2 lens = d * (1.0 - 0.22 * (1.0 - r * r));

  // Ripple travelling out from the last tap; it also lifts the water surface.
  float2 tp = (uTap - uCenter) / R;
  float2 fromTap = lens - tp;
  float td = max(length(fromTap), 0.0001);
  float front = uTapAge * 1.5;
  float band = (td - front) * 4.5;
  float ripple = sin((td - front) * 30.0) * exp(-uTapAge * 1.8) * exp(-band * band);
  lens += (fromTap / td) * ripple * 0.04;

  // The speaker pushing the water: rings from the centre while playing.
  float rr = max(r, 0.0001);
  float pulse = sin(r * 18.0 - uTime * 6.0) * uEnergy * (1.0 - r);
  lens += (d / rr) * pulse * 0.01;

  // Water surface. Full sits just above the dome's top, empty just below its bottom.
  float surface = mix(1.04, -1.08, uLevel);
  float waterWave = 0.022 * sin(d.x * 5.0 + uTime * 2.4)
                  + 0.012 * sin(d.x * 11.0 - uTime * 3.3)
                  + uEnergy * 0.010 * sin(d.x * 28.0 + uTime * 16.0)
                  + ripple * 0.03;
  // Sand settles flatter and shivers in grains while the tone shakes it.
  float sandWave = 0.008 * sin(d.x * 4.0 + uTime * 0.8)
                 + uEnergy * 0.018 * (hash(float2(floor(d.x * 48.0), floor(uTime * 24.0))) - 0.5)
                 + ripple * 0.012;
  float wave = mix(waterWave, sandWave, uDust);
  float sy = surface + wave;
  float aa = 2.0 / R;
  float water = smoothstep(sy - aa, sy + aa, d.y);
  float below = max(d.y - sy, 0.0);

  // Luminous water.
  float2 p = lens * 2.8;
  float c1 = web(p, uTime);
  float c2 = web(p * 1.7 + 3.1, uTime * 1.3 + 1.7);
  float caustic = c1 * 0.6 + c2 * 0.4 + c1 * c2 * 0.7;

  float3 shallow = mix(tide, float3(1.0), 0.5);
  float3 deep = tide * 0.72;
  float3 wcol = mix(shallow, deep, clamp(below * 0.6, 0.0, 1.0));
  wcol += float3(1.0) * caustic * (0.3 + 0.22 * uEnergy) * (1.0 - 0.35 * clamp(below, 0.0, 1.0));
  wcol += glow * max(ripple, 0.0) * 0.2;

  // Iridescent sheen, strongest toward the glass.
  float3 iri = 0.5 + 0.5 * cos(6.2831 * (r * 0.9 + d.x * 0.25 + uTime * 0.04 + float3(0.0, 0.33, 0.67)));
  wcol = mix(wcol, iri, 0.08 + 0.12 * smoothstep(0.55, 1.0, r));

  // Sand: fine grains, faint strata, the odd grain catching the light.
  float grain = hash(floor(xy * 0.7));
  float coarse = hash(floor(xy * 0.3) + 3.0);
  float strata = 0.5 + 0.5 * sin(below * 30.0 + sin(d.x * 3.0) * 1.2);
  float3 scol = mix(SAND_LIGHT, SAND_DEEP, clamp(below * 0.75, 0.0, 1.0));
  scol *= 0.84 + 0.12 * grain + 0.08 * coarse + 0.05 * strata;
  scol += SAND_LIGHT * step(0.985, grain) * (0.35 + 0.45 * uEnergy);
  wcol = mix(wcol, scol, uDust);

  // Empty glass above the water, with fine instrument scanlines.
  float3 gcol = tide * 0.14;
  gcol += tide * 0.035 * (0.5 + 0.5 * sin(xy.y * 1.4));

  // Mist rising off the surface.
  float h = max(sy - d.y, 0.0);
  float2 vp = float2(d.x * 3.0, d.y * 2.0 + uTime * 0.7);
  float n = sin(vp.x * 2.3 + sin(vp.y * 3.1) * 1.5) * sin(vp.y * 2.7 + sin(vp.x * 1.9 + uTime * 0.4) * 1.2);
  float mist = pow(n * 0.5 + 0.5, 3.0) * exp(-h * 2.6) * (0.3 + 0.7 * uEnergy);

  // Motes of vapour drifting up.
  float2 gp = float2(d.x * 16.0, d.y * 16.0 + uTime * 3.0);
  float2 id = floor(gp);
  float2 jitter = float2(hash(id + 1.7), hash(id + 3.1)) - 0.5;
  float2 f = fract(gp) - 0.5 + jitter * 0.6;
  float lit = hash(id) > 0.86 ? 1.0 : 0.0;
  float mote = lit * (1.0 - smoothstep(0.03, 0.12, length(f))) * exp(-h * 3.0) * uEnergy;

  // Sand throws up more, warmer specks and a dust haze instead of mist.
  float dustLit = hash(id + 9.0) > 0.72 ? 1.0 : 0.0;
  float dustMote = dustLit * (1.0 - smoothstep(0.02, 0.09, length(f))) * exp(-h * 2.2) * uEnergy;
  gcol += mix(glow * (mist * 0.55 + mote * 0.9), DUST_HAZE * (mist * 0.7) + SAND_LIGHT * dustMote, uDust);

  float3 col = mix(gcol, wcol, water);

  // Glowing meniscus where water meets air (hidden when full or empty).
  float men = exp(-abs(d.y - sy) * R / 5.0);
  men *= smoothstep(-1.0, -0.94, sy) * (1.0 - smoothstep(0.94, 1.0, sy));
  col += mix(glow * 0.85, SAND_LIGHT * 0.35, uDust) * men;

  // ── Exhaust: the dry dome becomes a jet nozzle seen from behind ───────
  if (uFlame > 0.001) {
    float ft = uTime * 3.2;
    float2 dir = d / rr;
    // Turbulence carried outward from the core, like gas leaving the nozzle.
    float n = fbm(d * 3.2 - dir * ft * 1.4);
    float n2 = fbm(d * 6.5 - dir * ft * 2.3 + 4.0);
    float core = exp(-r * r * 3.2);
    float heat = core * (0.55 + 0.9 * n) + pow(n2, 3.0) * (1.0 - r) * 1.0;
    // Shock diamonds: bright rings pulsing out from the throat.
    heat += pow(0.5 + 0.5 * sin(r * 26.0 - ft * 6.0), 10.0) * exp(-r * 2.2) * 0.45;
    // Nozzle petals around the rim, glowing from the heat inside.
    float ang = atan(d.y, d.x);
    float petals = (0.5 + 0.5 * cos(ang * 18.0)) * smoothstep(0.78, 0.94, r) * (1.0 - smoothstep(0.94, 1.0, r));
    heat += petals * 0.3 * (0.6 + 0.4 * n);
    // Ignition: a bright ring bursting outward each time a new colour lights.
    float burst = uIgnite * 1.9;
    heat += exp(-pow((r - burst) * 7.0, 2.0)) * exp(-uIgnite * 2.5) * 1.2;
    heat += exp(-uIgnite * 4.0) * core * 0.8;

    float3 edgeC = flamePalette(uFlameHue, 0);
    float3 bodyC = flamePalette(uFlameHue, 1);
    float3 coreC = flamePalette(uFlameHue, 2);
    float3 fire = mix(edgeC, bodyC, smoothstep(0.05, 0.55, heat));
    fire = mix(fire, coreC, smoothstep(0.6, 1.25, heat));
    float alpha = smoothstep(0.0, 0.35, heat);
    // Depth: the nozzle walls fall into shadow, so the core reads hottest.
    fire *= 1.0 - 0.4 * smoothstep(0.45, 1.0, r);

    col = mix(col * (1.0 - 0.6 * uFlame), col + fire * alpha, uFlame);
  }

  // Glass: gentle edge shading, a soft scrim behind the label, rim light, gloss.
  col *= mix(1.0, 0.72, smoothstep(0.6, 1.0, r));
  col *= 1.0 - 0.1 * exp(-r * r * 5.0);

  float rim = smoothstep(0.82, 0.98, r) * (1.0 - smoothstep(0.98, 1.0, r));
  col += glow * rim * smoothstep(-0.1, 1.0, d.y) * 0.5;

  float2 g = (d - float2(0.0, -0.5)) / float2(0.74, 0.4);
  float gl = 1.0 - smoothstep(0.65, 1.0, length(g));
  gl *= 1.0 - smoothstep(-0.85, -0.12, d.y);
  col = mix(col, float3(1.0), gl * 0.2);

  float spec = 1.0 - smoothstep(0.0, 0.06, length((d - float2(-0.44, -0.54)) * float2(1.0, 1.5)));
  col += float3(spec * 0.5);

  float lip = smoothstep(0.955, 0.98, r) * (1.0 - smoothstep(0.985, 1.0, r));
  col += glow * lip * 0.35;

  return half4(half3(col * edge), half(edge));
}
`;

const effect = Skia.RuntimeEffect.Make(SOURCE);
if (!effect) {
  throw new Error('Water shader failed to compile');
}

export const waterShader = effect;
