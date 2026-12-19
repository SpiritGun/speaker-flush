import { SymbolView } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { ScrollView, Text, View } from 'react-native';

import { EngravedTitle } from '@/components/engraved-title';
import { RubberBackdrop } from '@/components/rubber-backdrop';
import { Fonts } from '@/constants/theme';
import { SoundDisc } from '@/features/sound/components/sound-disc';
import { useCountdown, useFlushPhase, useRecently } from '@/features/sound/hooks/use-countdown';
import { JewelToggle } from '@/features/sound/components/jewel-toggle';
import { RotatingTip } from '@/features/sound/components/rotating-tip';
import { FLUSH_SWEEP_SECONDS, FLUSH_TOTAL_SECONDS, SWEEP_FROM_HZ, SWEEP_TO_HZ, flushOffset, sweepHzAt } from '@/features/sound/lib/sweep';
import { useSoundStore } from '@/features/sound/store/sound-store';

const CLEAR_MOMENT_MS = 8000;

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
  const material = useSoundStore((s) => s.material);
  const setFlushSeconds = useSoundStore((s) => s.setFlushSeconds);
  const setMaterial = useSoundStore((s) => s.setMaterial);
  const startEject = useSoundStore((s) => s.startEject);
  const stop = useSoundStore((s) => s.stop);

  const ejecting = mode === 'eject';
  const remaining = useCountdown(ejecting ? stopAt : null);
  const phase = useFlushPhase(ejecting ? startedAt : null);
  const cleared = useRecently(clearedAt, CLEAR_MOMENT_MS) && !ejecting;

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
    : `Expel ${material}. Runs ${flushSeconds} seconds`;

  return (
    <View className="flex-1 bg-background">
      <RubberBackdrop />
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow px-5 pt-safe-offset-2 pb-safe-offset-6 gap-6"
        showsVerticalScrollIndicator={false}>
        <EngravedTitle text={material === 'dust' ? 'Expel Dust' : 'Expel Moisture'} />

        <SoundDisc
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
          dust={material === 'dust'}
          onDial={setFlushSeconds}
          accessibilityLabel={spoken}
          onPress={toggle}
        />

        <View className="flex-row items-center justify-center gap-2">
          <SymbolView name={{ ios: 'drop', android: 'water_drop' }} size={12} tintColor={muted} />
          <Text className="text-muted" style={{ fontFamily: Fonts?.mono, fontSize: 10, letterSpacing: 2, textTransform: 'uppercase' }}>
            {flushCountLine(flushCount)}
          </Text>
        </View>

        <JewelToggle value={material} onChange={setMaterial} />

        {/* The tip rests toward the bottom of the screen, with room to breathe below it. */}
        <View className="flex-1 justify-end pb-10">
          <RotatingTip parts={TIP} />
        </View>
      </ScrollView>
    </View>
  );
}
