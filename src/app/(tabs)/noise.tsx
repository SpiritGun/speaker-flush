import { SymbolView } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { ScrollView, Text, View } from 'react-native';

import { Card } from '@/components/card';
import { EngravedTitle } from '@/components/engraved-title';
import { RubberBackdrop } from '@/components/rubber-backdrop';
import { Segmented } from '@/components/segmented';
import { LevelSlider } from '@/features/sound/components/level-slider';
import { SoundDisc } from '@/features/sound/components/sound-disc';
import { formatClock, useCountdown } from '@/features/sound/hooks/use-countdown';
import { useSoundStore } from '@/features/sound/store/sound-store';
import type { NoiseColor, SleepMinutes } from '@/features/sound/types/sound';

const NOISE_NAMES: Record<NoiseColor, string> = {
  white: 'White noise',
  pink: 'Pink noise',
  brown: 'Brown noise',
};

const NOISE_HINTS: Record<NoiseColor, string> = {
  white: 'Bright and even, masks voices',
  pink: 'Softer, like steady rain',
  brown: 'Deep rumble, like a waterfall',
};

export default function NoiseScreen() {
  const muted = useThemeColor('muted');
  const mode = useSoundStore((s) => s.mode);
  const startedAt = useSoundStore((s) => s.startedAt);
  const stopAt = useSoundStore((s) => s.stopAt);
  const noise = useSoundStore((s) => s.noise);
  const volume = useSoundStore((s) => s.volume);
  const sleepMinutes = useSoundStore((s) => s.sleepMinutes);
  const setNoise = useSoundStore((s) => s.setNoise);
  const setVolume = useSoundStore((s) => s.setVolume);
  const setSleepMinutes = useSoundStore((s) => s.setSleepMinutes);
  const startNoise = useSoundStore((s) => s.startNoise);
  const stop = useSoundStore((s) => s.stop);

  const playing = mode === 'noise';
  const remaining = useCountdown(playing ? stopAt : null);

  const toggle = () => {
    if (playing) {
      stop();
      return;
    }
    startNoise();
  };

  const caption = !playing
    ? 'Tap to play'
    : stopAt === null
      ? 'Playing // tap to stop'
      : `Stops in ${formatClock(remaining)}`;

  // The ring reads as a 60-minute clock here: one lit tick per minute of sleep timer left.
  const lit = playing ? (stopAt === null ? 60 : Math.ceil(remaining / 60)) : Number(sleepMinutes);

  return (
    <View className="flex-1 bg-background">
      <RubberBackdrop />
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pt-safe-offset-2 pb-safe-offset-22 gap-6"
        showsVerticalScrollIndicator={false}>
        <EngravedTitle text="Sleep Noise" />

        <SoundDisc
          active={playing}
          startedAt={startedAt}
          stopAt={stopAt}
          lit={lit}
          symbol={playing ? { ios: 'waveform', android: 'graphic_eq' } : { ios: 'play.fill', android: 'play_arrow' }}
          title={NOISE_NAMES[noise]}
          caption={caption}
          accessibilityLabel={playing ? `Stop ${NOISE_NAMES[noise]}` : `Play ${NOISE_NAMES[noise]}`}
          onPress={toggle}
        />

        <View className="gap-3">
          <Segmented<NoiseColor>
            values={['white', 'pink', 'brown']}
            labels={['White', 'Pink', 'Brown']}
            value={noise}
            onChange={setNoise}
          />
          <Text className="text-center text-sm text-muted">{NOISE_HINTS[noise]}</Text>
        </View>

        <Card>
          <Text className="text-base font-semibold text-foreground">Volume</Text>
          <View className="flex-row items-center gap-3">
            <SymbolView name={{ ios: 'speaker.fill', android: 'volume_mute' }} size={18} tintColor={muted} />
            <LevelSlider
              value={volume}
              minimumValue={0}
              maximumValue={1}
              accessibilityLabel="Volume"
              onValueChange={setVolume}
            />
            <SymbolView name={{ ios: 'speaker.wave.3.fill', android: 'volume_up' }} size={18} tintColor={muted} />
          </View>
        </Card>

        <View className="gap-3">
          <View className="flex-row items-center gap-2">
            <SymbolView name={{ ios: 'moon.zzz.fill', android: 'bedtime' }} size={18} tintColor={muted} />
            <Text className="text-base font-semibold text-foreground">Sleep timer</Text>
          </View>
          <View pointerEvents={playing ? 'none' : 'auto'} className={playing ? 'opacity-50' : undefined}>
            <Segmented<SleepMinutes>
              values={['0', '15', '30', '60']}
              labels={['Off', '15 min', '30 min', '60 min']}
              value={sleepMinutes}
              onChange={setSleepMinutes}
            />
          </View>
          <Text className="text-sm text-muted">Keeps playing with the screen locked, then fades out.</Text>
        </View>
      </ScrollView>
    </View>
  );
}
