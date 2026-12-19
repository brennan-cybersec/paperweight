// Pill buttons: "main" is black (one per screen), "secondary" is gray, "accent" is red (Scan only).
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { color, radius } from '@/theme';

type Kind = 'main' | 'secondary' | 'accent';

export function Button({ title, onPress, kind = 'main', busy }: {
  title: string;
  onPress: () => void;
  kind?: Kind;
  busy?: boolean;
}) {
  const fg = kind === 'secondary' ? color.text : kind === 'accent' ? color.onAccent : color.onInk;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [s.base, s[kind], pressed && { opacity: 0.8 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.label, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  base: { height: 50, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  main: { backgroundColor: color.ink },
  secondary: { backgroundColor: color.tile },
  accent: { backgroundColor: color.accent },
  label: { fontSize: 16, fontWeight: '700' },
});
