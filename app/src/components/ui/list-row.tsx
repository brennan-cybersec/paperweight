// Settings-style row: round gray icon, title, optional subtitle, chevron. From the Whatnot settings flow.
import type { SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, space, type } from '@/theme';
import { Icon } from './icon';

export function ListRow({ icon, title, subtitle, onPress, destructive }: {
  icon: SymbolViewProps['name'];
  title: string;
  subtitle?: string;
  onPress?: () => void;
  destructive?: boolean;
}) {
  const tint = destructive ? color.danger : color.text;
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      <View style={s.icon}><Icon name={icon} size={18} tint={tint} /></View>
      <View style={s.text}>
        <Text style={[type.headline, { color: tint }]}>{title}</Text>
        {!!subtitle && <Text style={type.caption}>{subtitle}</Text>}
      </View>
      {onPress && !destructive && <Icon name="chevron.right" size={13} tint={color.textMuted} weight="semibold" />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
