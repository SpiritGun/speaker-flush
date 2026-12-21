import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Presets } from 'react-native-pulsar';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Looks, Type, type LookName } from '@/constants/theme';
import { useLookStore } from '@/features/look/look-store';
import { springs } from '@/lib/motion';

const ITEM_WIDTH = 92;
const ITEM_HEIGHT = 54;
const INSET = 4;
/** How far the lens stretches, and flattens, as it slides like a drop of water. */
const STRETCH = 0.22;
const FLATTEN = 0.1;

const ITEMS: { look: LookName; label: string; symbol: SymbolViewProps['name'] }[] = [
  { look: 'alpine', label: 'Alpine', symbol: { ios: 'mountain.2.fill', android: 'landscape' } },
  { look: 'navy', label: 'Navy', symbol: { ios: 'moon.stars.fill', android: 'dark_mode' } },
];

/**
 * The look switch: a floating glass capsule at the bottom centre, like the iOS tab bar the
 * app once had. The chosen look sits under a lighter glass lens that slides across when
 * the other is tapped, stretching like a drop of water on the way and settling round.
 */
export function LookBar() {
  const look = useLookStore((s) => s.look);
  const setLook = useLookStore((s) => s.setLook);
  const accent = useThemeColor('accent');
  const foreground = useThemeColor('foreground');
  const bar = Looks[look].bar;

  const index = ITEMS.findIndex((i) => i.look === look);
  const x = useSharedValue(index * ITEM_WIDTH);
  const stretch = useSharedValue(0);

  useEffect(() => {
    x.set(withSpring(index * ITEM_WIDTH, springs.rubber));
  }, [index, x]);

  const choose = (next: LookName) => {
    if (next === look) return;
    Presets.System.selection();
    stretch.set(withSequence(withTiming(1, { duration: 160 }), withSpring(0, springs.rubber)));
    setLook(next);
  };

  const lens = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { scaleX: 1 + STRETCH * stretch.get() },
      { scaleY: 1 - FLATTEN * stretch.get() },
    ],
  }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Look"
      className="flex-row self-center rounded-full"
      style={{
        padding: INSET,
        backgroundColor: bar.fill,
        borderWidth: 0.5,
        borderColor: bar.edge,
        boxShadow: `0 8px 24px ${bar.shadow}`,
      }}>
      <Animated.View
        pointerEvents="none"
        className="absolute rounded-full"
        style={[
          {
            top: INSET,
            left: INSET,
            width: ITEM_WIDTH,
            height: ITEM_HEIGHT,
            backgroundColor: bar.bubble,
            boxShadow: `inset 0 1px 0 ${bar.bubbleEdge}`,
          },
          lens,
        ]}
      />
      {ITEMS.map((item) => {
        const active = item.look === look;
        const tint = active ? accent : foreground;
        return (
          <Pressable
            key={item.look}
            accessibilityRole="radio"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active, checked: active }}
            onPress={() => choose(item.look)}
            className="items-center justify-center gap-1"
            style={{ width: ITEM_WIDTH, height: ITEM_HEIGHT }}>
            <SymbolView name={item.symbol} size={22} tintColor={tint} />
            <Text style={{ fontFamily: Type.medium, fontSize: 11, letterSpacing: 0.2, color: tint }}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
