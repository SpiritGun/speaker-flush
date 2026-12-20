import { PressableFeedback } from 'heroui-native';
import type { ComponentProps } from 'react';
import { Presets } from 'react-native-pulsar';

/** Fire the standard selection haptic (Pulsar). Call at the START of a HeroUI <Button>'s
 *  onPress (and any other onPress that doesn't go through <Pressable>/<ListRow>) so EVERY
 *  tap has haptic feedback. */
export function pressHaptic(): void {
  Presets.System.selection();
}

type PressableProps = ComponentProps<typeof PressableFeedback>;

/**
 * The standard pressable surface — HeroUI's PressableFeedback (built-in scale animation)
 * PLUS a selection haptic on every press. Use it for any tappable thing (the gems use it,
 * with their own rubber press in place of the built-in scale). Never a bare React Native
 * Pressable (no animation, no haptic).
 *
 * Anything tapped through another route (a gesture, a HeroUI <Button>) calls pressHaptic()
 * itself.
 */
export function Pressable({ onPress, ...rest }: PressableProps) {
  return (
    <PressableFeedback
      onPress={(e) => {
        pressHaptic();
        if (typeof onPress === 'function') onPress(e);
      }}
      {...rest}
    />
  );
}
