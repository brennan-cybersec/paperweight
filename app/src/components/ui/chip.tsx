// Filter chip: gray, black when selected. ChipRow lays them out in a sideways scroller.
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { color, radius, space } from '@/theme';

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [s.chip, selected && s.on, pressed && !selected && s.pressed]}
    >
      <Text style={[s.label, selected && s.labelOn]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow<T extends string>({ options, value, onChange }: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: space.sm },
  chip: { paddingHorizontal: 14, height: 34, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: color.tile },
  on: { backgroundColor: color.ink },
  pressed: { backgroundColor: color.tilePressed },
  label: { fontSize: 14, fontWeight: '600', color: color.text },
  labelOn: { color: color.onInk },
});
