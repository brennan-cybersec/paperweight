// Gray rounded tile, like the category tiles in my Mobbin references.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';

import { color, radius, space } from '@/theme';

export function Tile({ children, onPress, style, label }: {
  children: ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  label?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => [s.tile, pressed && s.pressed, style]}
    >
      {children}
    </Pressable>
  );
}

const s = StyleSheet.create({
  tile: { backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, overflow: 'hidden' },
  pressed: { backgroundColor: color.tilePressed },
});
