import Slider from '@react-native-community/slider';
import { useThemeColor } from 'heroui-native';

interface LevelSliderProps {
  value: number;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  accessibilityLabel: string;
  onValueChange: (value: number) => void;
}

export function LevelSlider({ value, minimumValue, maximumValue, step = 0, accessibilityLabel, onValueChange }: LevelSliderProps) {
  const accent = useThemeColor('accent');
  const border = useThemeColor('border');
  return (
    <Slider
      style={{ flex: 1, height: 44 }}
      value={value}
      minimumValue={minimumValue}
      maximumValue={maximumValue}
      step={step}
      minimumTrackTintColor={accent}
      maximumTrackTintColor={border}
      thumbTintColor={accent}
      accessibilityLabel={accessibilityLabel}
      onValueChange={onValueChange}
    />
  );
}
