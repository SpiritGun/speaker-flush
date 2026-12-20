import { Skia } from '@shopify/react-native-skia';

/**
 * Real water in a glass dome for the sound disc. As the timer runs the water drains out
 * through the rim: it recedes from the whole edge inward, its edge trembling harder as the
 * tone climbs, with mist and condensation on the glass it leaves. Dry glass means the
 * speaker is clear. Runs entirely on the GPU; the JS thread does nothing.
 *
 * Uniforms (canvas pixels unless noted):
 *   uCenter, uRadius  the dome
 *   uTime             seconds, already speed-scaled by the caller (faster while playing)
 *   uEnergy           0 idle … 1 playing (eased)
 *   uLevel            1 full … 0 drained
 *   uTide             the accent colour, rgba 0…1, so the water follows the theme
 *   uTap, uTapAge     where the last touch landed and how many seconds ago
 *   uFlame            0 … 1, the exhaust flame (the flush's noise stage)
 *   uFlameHue         0 pink ignition … 1 brownish gold … 2 white-hot
 *   uIgnite           seconds since the current flame colour lit
 *
 * design: the water and glass take every hue from uTide. The flame is the one exception: its
 * three palettes ARE the pink, brown and white noise, so they live here, named, not in tokens.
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

// Light seen in and on water: a clear, faintly cool white.
const float3 WATER_LIGHT = float3(0.82, 0.94, 1.0);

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

  // Water edge: the water recedes from the whole rim inward, draining out into the ticks
  // around it. Full sits just past the glass; empty has shrunk to nothing at the centre.
  float edgeR = mix(-0.06, 1.06, uLevel);
  float edgeAng = atan(d.y, d.x);
  // The edge trembles harder as the sweep climbs: the more drained, the higher the tone.
  float shake = uEnergy * (1.0 - uLevel);
  float waterWave = (0.012 + 0.03 * shake) * sin(edgeAng * 6.0 + uTime * 2.3)
                  + (0.008 + 0.02 * shake) * sin(edgeAng * 11.0 - uTime * 3.1)
                  + shake * 0.012 * sin(edgeAng * 23.0 + uTime * 9.0)
                  + ripple * 0.03;
  float er = edgeR + waterWave;
  float aa = 2.0 / R;
  float water = 1.0 - smoothstep(er - aa, er + aa, r);
  // Depth: how far in from the water's edge, so the centre reads deepest.
  float below = max(er - r, 0.0);

  // The glass itself, as it looks dry: the tone the water is seen against.
  float3 glassTone = tide * 0.14 + tide * 0.035 * (0.5 + 0.5 * sin(xy.y * 1.4));

  // Water: clear, so mostly the glass seen through it, tinted deeper toward the bottom.
  float2 p = lens * 2.8;
  float c1 = web(p, uTime);
  float c2 = web(p * 1.7 + 3.1, uTime * 1.3 + 1.7);
  float caustic = c1 * 0.6 + c2 * 0.4 + c1 * c2 * 0.7;

  float depthT = clamp(below * 0.55, 0.0, 1.0);
  float3 wcol = mix(glassTone * 1.3 + tide * 0.07, glassTone * 0.6 + tide * 0.3, depthT);
  // Faint light patterns on the water, fading with depth.
  wcol += WATER_LIGHT * caustic * (0.1 + 0.08 * uEnergy) * (1.0 - 0.5 * depthT);
  // Fresnel: water brightens where the glass curves away from you.
  wcol += tide * 0.2 * smoothstep(0.55, 1.0, r);
  // Light catching the ripple's crests.
  wcol += WATER_LIGHT * max(ripple, 0.0) * 0.12;

  // Tiny air bubbles rising through the water, more while the tone shakes it.
  float2 bp = float2(d.x * 22.0, d.y * 22.0 + uTime * 1.6);
  float2 bid = floor(bp);
  float2 bf = fract(bp) - 0.5 - (float2(hash(bid + 5.0), hash(bid + 7.0)) - 0.5) * 0.5;
  float bl = length(bf);
  float bubble = (hash(bid + 3.0) > 0.93 ? 1.0 : 0.0)
               * (smoothstep(0.11, 0.08, bl) - smoothstep(0.07, 0.04, bl));
  wcol += WATER_LIGHT * bubble * 0.35 * (0.35 + 0.65 * uEnergy);

  // Empty glass above the water, with fine instrument scanlines.
  float3 gcol = glassTone;

  // Condensation: beads of moisture on the inside of the glass above the water. They
  // fade as the orb dries, so dry glass is clear.
  float2 cp = d * 13.0;
  float2 cid = floor(cp);
  float2 cj = (float2(hash(cid + 11.0), hash(cid + 23.0)) - 0.5) * 0.36;
  float cr = 0.1 + 0.2 * hash(cid + 31.0);
  float2 cf = fract(cp) - 0.5 - cj;
  float cl = length(cf);
  float has = hash(cid + 41.0) > 0.5 ? 1.0 : 0.0;
  // A bead: a slightly darker lens, a glint at its top left, light gathered along its
  // lower rim, as a real droplet on glass refracts the light above it.
  float bead = has * (1.0 - smoothstep(cr - 0.03, cr, cl));
  float glint = has * (1.0 - smoothstep(0.0, cr * 0.32, length(cf + cr * float2(0.38, 0.42))));
  float beadRim = has * smoothstep(cr - 0.07, cr - 0.025, cl) * (1.0 - smoothstep(cr - 0.025, cr, cl))
            * smoothstep(-0.2, 1.0, cf.y / max(cl, 0.0001));
  float wet = clamp(uLevel * 2.5, 0.0, 1.0);
  gcol = mix(gcol, gcol * 0.72 + tide * 0.05, bead * 0.7 * wet);
  gcol += WATER_LIGHT * (glint * 0.55 + beadRim * 0.3) * wet;

  // Mist rising off the water's edge.
  float h = max(r - er, 0.0);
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

  gcol += glow * (mist * 0.55 + mote * 0.9);

  float3 col = mix(gcol, wcol, water);

  // A fine bright line where water meets air (hidden when full or gone).
  float men = exp(-abs(r - er) * R / 5.0);
  men *= smoothstep(0.02, 0.08, er) * (1.0 - smoothstep(0.94, 1.0, er));
  col += WATER_LIGHT * 0.45 * men;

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
