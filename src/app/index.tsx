import { SymbolView } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { useState } from 'react';
import { type LayoutChangeEvent, Text, View } from 'react-native';

import { RubberBackdrop } from '@/components/rubber-backdrop';
import { Type } from '@/constants/theme';
import { LookBar } from '@/features/look/look-bar';
import { COLLAR } from '@/features/sound/components/orb-seat';
import { ExpelTitle } from '@/features/sound/components/expel-title';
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
 * The page is fixed: nothing scrolls, nothing bounces. The orb, the counter and the tip
 * read as one group, centred between the title and the look bar, with even air above and
 * below. The orb is as large as the width allows (its collar included), and smaller on a
 * short phone so the group always fits. It is never bigger than this.
 */
const ORB_MAX = 344;
/** Breathing room either side of the collar, within the page margins. */
const ORB_SIDE_ROOM = 2;
/** Clear of the collar's shadow, the counter sits this far below the orb. */
const COUNTER_GAP = 46;
const COUNTER_HEIGHT = 18;
/** The counter and the tip sit close: they belong together. */
const TIP_GAP = 14;
const TIP_HEIGHT = 44;
/** The group sits a touch above the middle, where the eye lands. */
const OPTICAL_LIFT = 8;
/** The collar's reach above and below the orb. */
const COLLAR_ROOM = COLLAR * 2 + 8;

const TIP = [
  'Volume to max, speaker facing down.',
  `Effect: ${SWEEP_FROM_HZ} to ${SWEEP_TO_HZ} Hz sweeping tone.`,
  'Powerful noise for the last 30 seconds.',
  'Drag around the dial to start part-way.',
] as const;

function flushCountLine(count: number): string {
  if (count === 0) return 'No flushes yet';
  return `${count} ${count === 1 ? 'flush' : 'flushes'} completed`;
}

export default function ExpelMoistureScreen() {
  const accent = useThemeColor('accent');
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
    Math.min(
      ORB_MAX,
      stage.width - (COLLAR + ORB_SIDE_ROOM) * 2,
      stage.height - OPTICAL_LIFT - COUNTER_GAP - COUNTER_HEIGHT - TIP_GAP - TIP_HEIGHT - COLLAR_ROOM,
    ),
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
  // Right after a flush the orb says so, rather than asking for another straight away.
  const caption = ejecting ? 'Tap to stop' : cleared ? 'Flush completed' : 'Tap to expel';
  const spoken = ejecting
    ? `Stop. ${remaining} seconds left${sweeping ? `, ${hz} hertz` : ', noise'}`
    : `${cleared ? 'Flush completed. ' : ''}Expel moisture. Runs ${flushSeconds} seconds`;

  return (
    <View className="flex-1 bg-background">
      <RubberBackdrop />
      <View className="flex-1 gap-2.5 px-5 pt-safe-offset-4 pb-safe-offset-6">
        <ExpelTitle />

        <View
          onLayout={onStageLayout}
          className="flex-1 items-center justify-center"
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

          <View className="w-full" style={{ paddingTop: COUNTER_GAP, gap: TIP_GAP }}>
            <View className="flex-row items-center justify-center gap-2" style={{ height: COUNTER_HEIGHT }}>
              <SymbolView name={{ ios: 'drop.fill', android: 'water_drop' }} size={12} tintColor={accent} />
              <Text
                className="text-muted"
                style={{ fontFamily: Type.medium, fontSize: 12, letterSpacing: 2.5, textTransform: 'uppercase' }}>
                {flushCountLine(flushCount)}
              </Text>
            </View>
            <RotatingTip parts={TIP} />
          </View>
        </View>

        <LookBar />
      </View>
    </View>
  );
}
