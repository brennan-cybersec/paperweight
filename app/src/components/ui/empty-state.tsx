// A screen or section that has nothing to show yet: icon in a gray circle, headline, one line.
import type { SymbolViewProps } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { color, space, type } from '@/theme';
import { Icon } from './icon';

export function EmptyState({ icon, title, body, children }: {
  icon: SymbolViewProps['name'];
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <View style={s.wrap}>
      <View style={s.circle}><Icon name={icon} size={34} tint={color.text} /></View>
      <Text style={[type.title, s.center]}>{title}</Text>
      <Text style={[type.callout, s.center]}>{body}</Text>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xxl, paddingVertical: space.xxl },
  circle: { width: 84, height: 84, borderRadius: 42, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  center: { textAlign: 'center' },
});
