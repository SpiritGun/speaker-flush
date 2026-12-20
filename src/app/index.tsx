import { SymbolView } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { useState } from 'react';
import { type LayoutChangeEvent, Text, View } from 'react-native';

import { EngravedTitle } from '@/components/engraved-title';
import { RubberBackdrop } from '@/components/rubber-backdrop';
import { Fonts } from '@/constants/theme';
import { RotatingTip } from '@/features/sound/components/rotating-tip';
import { SoundDisc } from '@/features/sound/components/sound-disc';
import { useCountdown, useFlushPhase, useRecently } from '@/features/sound/hooks/use-countdown';
import { useFlushHaptics } from '@/features/sound/hooks/use-flush-haptics';
import {
  FLUSH_SWEEP_SECONDS,
  FLUSH_TOTAL_SECONDS,
  SWEEP_FROM_HZ,
  SWEEP_TO_HZ,
  flushOffset,
  sweepHzAt,
} from '@/features/sound/lib/sweep';
import { useSoundStore } from '@/features/sound/store/sound-store';

const CLEAR_MOMENT_MS = 8000;

/**
 * The page is fixed: nothing scrolls, nothing bounces. The orb takes the space between the
 * title and the tip, as large as the width allows, and smaller on a short phone so it
 * always fits. It is never bigger than this.
 */
const ORB_MAX = 360;
/** Breathing room either side of the orb, within the page margins. */
const ORB_SIDE_ROOM = 8;
/** The counter under the orb, and the gap above it. */
const COUNTER_BLOCK = 16 + 28;
/** The orb sits a little above the middle of its space, where the eye naturally lands. */
const OPTICAL_LIFT = 32;

const TIP = [
  'Volume to max, speaker facing down.',
  `Thirty seconds of tone sweeping ${SWEEP_FROM_HZ} to ${SWEEP_TO_HZ} Hz shakes it loose.`,
  'Powerful noise for the last 30 seconds.',
  'Drag around the dial to start part-way.',
] as const;

function flushCountLine(count: number): string {
  if (count === 0) return 'No flushes yet';
  return `${count} ${count === 1 ? 'flush' : 'flushes'} completed`;
}

export default function ExpelMoistureScreen() {
  const muted = useThemeColor('muted');
  const mode = useSoundStore((s) => s.mode);
  const startedAt = useSoundStore((s) => s.startedAt);
  const stopAt = useSoundStore((s) => s.stopAt);
  const clearedAt = useSoundStore((s) => s.clearedAt);
  const flushCount = useSoundStore((s) => s.flushCount);
  const flushSeconds = useSoundStore((s) => s.flushSeconds);
  const setFlushSeconds = useSoundStore((s) => s.setFlushSeconds);
  const startEject = useSoundStore((s) => s.startEject);
  const stop = useSoundStore((s) => s.stop);

  const ejecting = mode === 'eject';
  const remaining = useCountdown(ejecting ? stopAt : null);
  const phase = useFlushPhase(ejecting ? startedAt : null);
  const cleared = useRecently(clearedAt, CLEAR_MOMENT_MS) && !ejecting;
  useFlushHaptics(ejecting, startedAt);

  const [stage, setStage] = useState({ width: 0, height: 0 });
  const onStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setStage({ width, height });
  };
  const orbSize = Math.floor(
    Math.min(ORB_MAX, stage.width - ORB_SIDE_ROOM * 2, stage.height - COUNTER_BLOCK - OPTICAL_LIFT),
  );

  const toggle = () => {
    if (ejecting) {
      stop();
      return;
    }
    startEject();
  };

  // The ring is the one-minute program's clock: one lit tick per second left. Idle, it is
  // the dial, showing how much of the program will run (its last N seconds).
  const lit = ejecting ? remaining : cleared ? FLUSH_TOTAL_SECONDS : flushSeconds;
  const startAt = flushOffset(flushSeconds);
  const sweeping = ejecting ? phase?.kind === 'sweep' : startAt < FLUSH_SWEEP_SECONDS;
  const hz = Math.round(ejecting && phase?.kind === 'sweep' ? phase.hz : sweepHzAt(startAt));

  // Only the frequency and one short instruction ever show inside the orb.
  const title = !cleared && sweeping ? String(hz) : undefined;
  const caption = ejecting ? 'Tap to stop' : 'Tap to expel';
  const spoken = ejecting
    ? `Stop. ${remaining} seconds left${sweeping ? `, ${hz} hertz` : ', noise'}`
    : `Expel moisture. Runs ${flushSeconds} seconds`;

  return (
    <View className="flex-1 bg-background">
      <RubberBackdrop />
      <View className="flex-1 px-5 pt-safe-offset-4 pb-safe-offset-6">
        <EngravedTitle text="Expel Moisture" />

        <View
          onLayout={onStageLayout}
          className="flex-1 items-center justify-center gap-7"
          style={{ paddingBottom: OPTICAL_LIFT }}>
          {orbSize > 0 ? (
            <SoundDisc
              size={orbSize}
              active={ejecting}
              done={cleared}
              startedAt={startedAt}
              stopAt={stopAt}
              lit={lit}
              symbol={
                cleared
                  ? { ios: 'checkmark.circle', android: 'check_circle' }
                  : { ios: 'speaker.wave.3', android: 'volume_up' }
              }
              title={title}
              unit={title === undefined ? undefined : 'Hz'}
              caption={caption}
              flush
              onDial={setFlushSeconds}
              accessibilityLabel={spoken}
              onPress={toggle}
            />
          ) : null}

          <View className="flex-row items-center justify-center gap-2">
            <SymbolView name={{ ios: 'drop', android: 'water_drop' }} size={12} tintColor={muted} />
            <Text
              className="text-muted"
              style={{ fontFamily: Fonts?.mono, fontSize: 12, letterSpacing: 2.5, textTransform: 'uppercase' }}>
              {flushCountLine(flushCount)}
            </Text>
          </View>
        </View>

        <View className="pb-2">
          <RotatingTip parts={TIP} />
        </View>
      </View>
    </View>
  );
}
