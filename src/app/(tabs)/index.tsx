import { SymbolView } from 'expo-symbols';
import { Button, useThemeColor } from 'heroui-native';
import { ScrollView, Text, View } from 'react-native';

import { Card } from '@/components/card';
import { pressHaptic } from '@/components/pressable';
import { Segmented } from '@/components/segmented';
import { LevelSlider } from '@/features/sound/components/level-slider';
import { SoundDisc } from '@/features/sound/components/sound-disc';
import { useCountdown, useRecently } from '@/features/sound/hooks/use-countdown';
import { useSoundStore } from '@/features/sound/store/sound-store';
import type { EjectSeconds } from '@/features/sound/types/sound';

const DEFAULT_HZ = 165;
const CLEAR_MOMENT_MS = 8000;

function lastFlushLine(count: number, at: number | null): string {
  if (count === 0 || at === null) return 'No flushes yet';
  const minutes = Math.round((Date.now() - at) / 60000);
  const when = minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : new Date(at).toLocaleDateString();
  return `${count} ${count === 1 ? 'flush' : 'flushes'} · last ${when}`;
}

export default function WaterEjectScreen() {
  const accent = useThemeColor('accent');
  const muted = useThemeColor('muted');
  const mode = useSoundStore((s) => s.mode);
  const startedAt = useSoundStore((s) => s.startedAt);
  const stopAt = useSoundStore((s) => s.stopAt);
  const frequency = useSoundStore((s) => s.frequency);
  const ejectSeconds = useSoundStore((s) => s.ejectSeconds);
  const clearedAt = useSoundStore((s) => s.clearedAt);
  const flushCount = useSoundStore((s) => s.flushCount);
  const lastFlushAt = useSoundStore((s) => s.lastFlushAt);
  const setFrequency = useSoundStore((s) => s.setFrequency);
  const setEjectSeconds = useSoundStore((s) => s.setEjectSeconds);
  const startEject = useSoundStore((s) => s.startEject);
  const stop = useSoundStore((s) => s.stop);

  const ejecting = mode === 'eject';
  const remaining = useCountdown(ejecting ? stopAt : null);
  const cleared = useRecently(clearedAt, CLEAR_MOMENT_MS) && !ejecting;

  const toggle = () => {
    if (ejecting) {
      stop();
      return;
    }
    startEject();
  };

  const title = ejecting ? `${remaining} s` : cleared ? 'Flush complete' : 'Eject water';
  const caption = ejecting ? `${Math.round(frequency)} Hz · tap to stop` : cleared ? 'Run it again if it still sounds muffled' : `${ejectSeconds} s at ${Math.round(frequency)} Hz`;

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-6"
      showsVerticalScrollIndicator={false}>
      <Text className="text-3xl font-bold text-foreground" numberOfLines={1}>
        Water eject
      </Text>

      <SoundDisc
        active={ejecting}
        done={cleared}
        startedAt={startedAt}
        stopAt={stopAt}
        symbol={
          cleared
            ? { ios: 'checkmark.circle.fill', android: 'check_circle' }
            : { ios: 'speaker.wave.3.fill', android: 'volume_up' }
        }
        title={title}
        caption={caption}
        accessibilityLabel={ejecting ? 'Stop ejecting water' : 'Eject water'}
        onPress={toggle}
      />

      <View className="flex-row items-center justify-center gap-2">
        <SymbolView name={{ ios: 'drop.fill', android: 'water_drop' }} size={14} tintColor={muted} />
        <Text className="text-xs text-muted">{lastFlushLine(flushCount, lastFlushAt)}</Text>
      </View>

      <Card>
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-semibold text-foreground">Frequency</Text>
          <Text className="text-base font-semibold text-accent" style={{ fontVariant: ['tabular-nums'] }}>
            {Math.round(frequency)} Hz
          </Text>
        </View>
        <LevelSlider
          value={frequency}
          minimumValue={100}
          maximumValue={500}
          step={1}
          accessibilityLabel="Frequency"
          onValueChange={setFrequency}
        />
        <View className="flex-row items-center justify-between">
          <Text className="text-sm text-muted">Suggested starting frequency: 165 Hz</Text>
          {Math.round(frequency) === DEFAULT_HZ ? null : (
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                pressHaptic();
                setFrequency(DEFAULT_HZ);
              }}>
              <Button.Label>Reset to 165 Hz</Button.Label>
            </Button>
          )}
        </View>
      </Card>

      <View className="gap-3">
        <Text className="text-base font-semibold text-foreground">Duration</Text>
        <View pointerEvents={ejecting ? 'none' : 'auto'} className={ejecting ? 'opacity-50' : undefined}>
          <Segmented<EjectSeconds>
            values={['15', '30', '60']}
            labels={['15 s', '30 s', '60 s']}
            value={ejectSeconds}
            onChange={setEjectSeconds}
          />
        </View>
      </View>

      <View className="flex-row items-start gap-3">
        <SymbolView name={{ ios: 'iphone.gen3', android: 'smartphone' }} size={22} tintColor={accent} />
        <Text className="flex-1 text-sm text-muted">
          Use a comfortable volume with your phone’s built-in speaker facing down. Do not use headphones during a flush.
        </Text>
      </View>

    </ScrollView>
  );
}
