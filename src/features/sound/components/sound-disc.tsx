import { BlurMask, Canvas, Group, Path, Skia } from '@shopify/react-native-skia';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type AccessibilityActionEvent, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Presets } from 'react-native-pulsar';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { pressHaptic } from '@/components/pressable';
import { Fonts } from '@/constants/theme';
import { TickFx, useTickFxUniforms } from '@/features/sound/components/tick-fx';
import { WaterFill, useWaterUniforms } from '@/features/sound/components/water-fill';
import { FLUSH_SWEEP_SECONDS, FLUSH_TOTAL_SECONDS } from '@/features/sound/lib/sweep';
import { easings, springs, timing } from '@/lib/motion';
import { useFocusedClock } from '@/lib/use-focused-clock';

interface SoundDiscProps {
  /** Diameter of the whole disc (ring included), set by the screen to fit its space. */
  size: number;
  active: boolean;
  /** Celebrate state: the clock is fully lit. */
  done?: boolean;
  startedAt: number | null;
  stopAt: number | null;
  /** How many of the 60 clock ticks are lit, counting clockwise from 12 o'clock. */
  lit: number;
  /** This run is the flush program: the water is gone by the sweep's end, then the exhaust burns. */
  flush?: boolean;
  /**
   * Makes the tick ring a dial while idle: drag a finger around it to choose how many
   * seconds to run. Called with whole seconds, 1…60.
   */
  onDial?: (seconds: number) => void;
  symbol: SymbolViewProps['name'];
  /** A number (shown large and ultralight) or a short word. Optional: the orb can stay quiet. */
  title?: string;
  /** Unit after a numeric title, such as "Hz". Omit for a word title. */
  unit?: string;
  caption: string;
  accessibilityLabel: string;
  onPress: () => void;
}

const TRACK = 1;
/** Room around the ring for the lit ticks' glow, and between ring and water. */
const GLOW_PAD = 8;
const GAP = 16;
/** The 60-second clock: a tick a second, a long one every five. */
const TICKS = 60;
const TICK = 4;
const MAJOR_TICK = 9;
const TICK_WIDTH = 1.5;
/** Rubber stamp: how far the orb (only the orb; the ring stays put) spreads and flattens at full press. */
const SQUASH_X = 0.03;
const SQUASH_Y = 0.045;
/** Seconds since the last tap; large means "no ripple". */
const NO_TAP = 99;
/** Near the centre the angle is unstable, so the dial ignores the finger there. */
const DIAL_DEADZONE = 36;
/** A little give at the orb's edge, so a tap just outside the water still counts. */
const ORB_SLOP = 4;
/** Labels stay inside this share of the water's diameter, shrinking to fit if they must. */
const LABEL_SPAN = 0.72;

function tickPath(center: number, outer: number, from: number, to: number) {
  const path = Skia.PathBuilder.Make();
  for (let i = from; i < to; i++) {
    const a = -Math.PI / 2 + (i / TICKS) * Math.PI * 2;
    const len = i % 5 === 0 ? MAJOR_TICK : TICK;
    path.moveTo(center + Math.cos(a) * outer, center + Math.sin(a) * outer);
    path.lineTo(center + Math.cos(a) * (outer - len), center + Math.sin(a) * (outer - len));
  }
  return path.detach();
}

export function SoundDisc({
  size,
  active,
  done = false,
  startedAt,
  stopAt,
  lit,
  flush = false,
  onDial,
  symbol,
  title,
  unit,
  caption,
  accessibilityLabel,
  onPress,
}: SoundDiscProps) {
  const accent = useThemeColor('accent');
  const border = useThemeColor('border');
  const muted = useThemeColor('muted');
  const background = useThemeColor('background');
  const center = size / 2;
  const ringRadius = center - GLOW_PAD;
  const waterRadius = ringRadius - GAP;
  const tickOuter = ringRadius - 3;
  const ring = Skia.Path.Circle(center, center, ringRadius);

  const litCount = Math.max(0, Math.min(TICKS, Math.round(lit)));
  const litTicks = useMemo(() => tickPath(center, tickOuter, 0, litCount), [center, tickOuter, litCount]);
  const dimTicks = useMemo(() => tickPath(center, tickOuter, litCount, TICKS), [center, tickOuter, litCount]);

  // Timer progress drives the evaporation inside the water.
  const progress = useSharedValue(0);
  const glow = useSharedValue(0);
  const squash = useSharedValue(0);
  const tap = useSharedValue<number[]>([center, center]);
  const tapAge = useSharedValue(NO_TAP);
  const flushStartedAt = useSharedValue(0);

  useEffect(() => {
    flushStartedAt.set(flush && active && startedAt !== null ? startedAt : 0);
  }, [flush, active, startedAt, flushStartedAt]);

  useEffect(() => {
    cancelAnimation(progress);
    if (done) {
      progress.set(withTiming(1, timing.enter));
      return;
    }
    if (!active || startedAt === null || stopAt === null) {
      progress.set(withTiming(0, timing.exit));
      return;
    }
    const total = stopAt - startedAt;
    const left = Math.max(0, stopAt - Date.now());
    progress.set(1 - left / total);
    progress.set(withTiming(1, { duration: left, easing: easings.linear }));
  }, [active, done, startedAt, stopAt, progress]);

  const lighted = active || done;

  useEffect(() => {
    glow.set(withTiming(lighted ? 1 : 0, lighted ? timing.enter : timing.exit));
  }, [lighted, glow]);

  const glowOpacity = useDerivedValue(() => 0.35 + 0.55 * glow.get());

  // The orb's animation runs only while this screen is on view. Worked out here, not in
  // the canvas: Skia draws a canvas's children where navigation doesn't reach.
  const [visible, setVisible] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setVisible(true);
      return () => setVisible(false);
    }, []),
  );
  const water = useWaterUniforms(
    {
      cx: center,
      cy: center,
      r: waterRadius,
      color: accent,
      active,
      progress,
      evaporateBy: flush ? FLUSH_SWEEP_SECONDS / FLUSH_TOTAL_SECONDS : 1,
      flushStartedAt,
      tap,
      tapAge,
    },
    visible,
  );

  // What the lit ticks shed: droplets while the tone sweeps, mist once the noise runs.
  const fxTime = useFocusedClock();
  const tickFx = useTickFxUniforms({
    center,
    tickOuter,
    lit: active ? litCount : 0,
    color: accent,
    flushStartedAt,
    time: fxTime,
  });

  const squashStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + SQUASH_X * squash.get() }, { scaleY: 1 - SQUASH_Y * squash.get() }],
  }));
  const orbTransform = useDerivedValue(() => [
    { scaleX: 1 + SQUASH_X * squash.get() },
    { scaleY: 1 - SQUASH_Y * squash.get() },
  ]);

  // The dial: the last whole second the finger pointed at, so it never jumps across 12 o'clock.
  const dialing = onDial !== undefined && !active;
  const lastSecond = useRef(litCount);
  useEffect(() => {
    lastSecond.current = litCount;
  }, [litCount]);

  // Each second clicks like the iOS date picker's wheel; the ends land with a firmer bump.
  const setDial = (seconds: number) => {
    if (!onDial || seconds === lastSecond.current) return;
    lastSecond.current = seconds;
    if (seconds === 1 || seconds === TICKS) {
      Presets.System.impactRigid();
    } else {
      Presets.System.selection();
    }
    onDial(seconds);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(dialing)
    .minDistance(6)
    .onUpdate((e) => {
      const dx = e.x - center;
      const dy = e.y - center;
      if (dx * dx + dy * dy < DIAL_DEADZONE * DIAL_DEADZONE) return;
      let angle = Math.atan2(dy, dx) + Math.PI / 2;
      if (angle < 0) angle += Math.PI * 2;
      let seconds = Math.min(TICKS, Math.max(1, Math.ceil((angle / (Math.PI * 2)) * TICKS)));
      // Crossing 12 o'clock pins the dial at its end instead of wrapping round.
      const prev = lastSecond.current;
      if (Math.abs(seconds - prev) > TICKS / 2) seconds = prev > TICKS / 2 ? TICKS : 1;
      setDial(seconds);
    });

  // Only the orb is a button. A touch on the tick ring never starts or stops a run: the
  // ring is the dial, and resting a finger on it mid-flush must not cut it short.
  const inOrb = (x: number, y: number) => {
    const dx = x - center;
    const dy = y - center;
    return dx * dx + dy * dy <= (waterRadius + ORB_SLOP) * (waterRadius + ORB_SLOP);
  };

  const press = Gesture.Tap()
    .runOnJS(true)
    .maxDuration(600)
    .onBegin((e) => {
      if (!inOrb(e.x, e.y)) return;
      tap.set([e.x, e.y]);
      tapAge.set(0);
      squash.set(withTiming(1, timing.exit));
      pressHaptic();
    })
    .onEnd((e, success) => {
      if (success && inOrb(e.x, e.y)) onPress();
    })
    .onFinalize(() => {
      squash.set(withSpring(0, springs.rubber));
    });

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'activate') onPress();
    if (!dialing || !onDial) return;
    if (e.nativeEvent.actionName === 'increment') onDial(Math.min(TICKS, litCount + 5));
    if (e.nativeEvent.actionName === 'decrement') onDial(Math.max(1, litCount - 5));
  };

  const numeric = unit !== undefined;
  const labelWidth = waterRadius * 2 * LABEL_SPAN;

  return (
    <GestureDetector gesture={Gesture.Race(pan, press)}>
      <Animated.View
        accessible
        accessibilityRole={dialing ? 'adjustable' : 'button'}
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={dialing ? { text: `${litCount} seconds` } : undefined}
        accessibilityActions={[{ name: 'activate' }, { name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAccessibilityAction}
        className="self-center"
        style={{ width: size, height: size }}>
        <TickFx size={size} uniforms={tickFx} />
        <Canvas style={{ position: 'absolute', width: size, height: size }}>
          <Group transform={orbTransform} origin={{ x: center, y: center }}>
            <WaterFill cx={center} cy={center} r={waterRadius} uniforms={water} />
          </Group>
          <Path path={ring} style="stroke" strokeWidth={TRACK} color={border} />
          <Path path={dimTicks} style="stroke" strokeWidth={TICK_WIDTH} color={muted} opacity={0.35} />
          <Path
            path={litTicks}
            style="stroke"
            strokeWidth={TICK_WIDTH * 3}
            strokeCap="round"
            color={accent}
            opacity={glowOpacity}>
            <BlurMask blur={5} style="normal" />
          </Path>
          <Path path={litTicks} style="stroke" strokeWidth={TICK_WIDTH} strokeCap="round" color={accent} />
        </Canvas>
        <Animated.View
          className="flex-1 items-center justify-center gap-1 self-center"
          style={[{ width: labelWidth }, squashStyle]}
          pointerEvents="none">
          <SymbolView
            name={symbol}
            size={22}
            weight="light"
            tintColor="white"
            type="hierarchical"
            animationSpec={
              active
                ? {
                    effect: { type: 'pulse' },
                    repeating: true,
                    variableAnimationSpec: { cumulative: true, dimInactiveLayers: true },
                  }
                : undefined
            }
          />
          {title === undefined ? null : numeric ? (
            <View className="flex-row items-baseline gap-1">
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                className="text-white"
                style={[
                  type.glow(background),
                  {
                    fontFamily: Fonts?.mono,
                    fontSize: 64,
                    fontWeight: '200',
                    letterSpacing: -2,
                    fontVariant: ['tabular-nums'],
                  },
                ]}>
                {title}
              </Text>
              <Text className="text-white/70" style={[type.glow(background), type.label, { fontSize: 13 }]}>
                {unit}
              </Text>
            </View>
          ) : (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              className="text-white"
              style={[
                type.glow(background),
                {
                  fontFamily: Fonts?.mono,
                  fontSize: 26,
                  fontWeight: '300',
                  letterSpacing: 4,
                  textTransform: 'uppercase',
                },
              ]}>
              {title}
            </Text>
          )}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            className="text-white/75"
            style={[type.glow(background), type.label, { fontSize: 11 }]}>
            {caption}
          </Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Thin monospace, tracked uppercase: an instrument readout, kept quiet and clean. */
const type = {
  label: { fontFamily: Fonts?.mono, fontWeight: '400', letterSpacing: 2.5, textTransform: 'uppercase' },
  /** A tight halo in the page colour, so white type reads over water and dry glass alike without going soft. */
  glow: (color: string) => ({
    textShadowColor: color,
    textShadowRadius: 5,
    textShadowOffset: { width: 0, height: 0 },
  }),
} as const;
