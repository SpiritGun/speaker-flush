import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useThemeColor } from 'heroui-native';

export default function AppTabs() {
  const accent = useThemeColor('accent');
  const background = useThemeColor('background');
  // `disableAutomaticContentInsets` on every Trigger: the screens' safe-area classes are
  // the one inset mechanism.
  return (
    <NativeTabs backgroundColor={background} tintColor={accent}>
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Water eject</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="drop.fill" md="water_drop" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="noise" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>Noise</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="waveform" md="graphic_eq" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
