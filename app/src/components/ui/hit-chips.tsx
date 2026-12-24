// "Autograph or patch?": a signed card, a patch autograph and a plain one are different cards with
// very different prices, so I say which it is when adding one.
import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui/chip';
import type { Hit } from '@/lib/hit';
import { space } from '@/theme';

const KINDS: { label: string; value: Hit | null }[] = [
  { label: 'Neither', value: null },
  { label: 'Autograph', value: 'auto' },
  { label: 'Patch autograph', value: 'patch auto' },
  { label: 'Patch, not signed', value: 'relic' },
];

export function HitChips({ value, onChange }: { value: Hit | null; onChange: (h: Hit | null) => void }) {
  return (
    <View style={s.chips}>
      {KINDS.map((k) => <Chip key={k.label} label={k.label} selected={value === k.value} onPress={() => onChange(k.value)} />)}
    </View>
  );
}

const s = StyleSheet.create({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } });
