// One card in a list: picture, player (with a red RC badge for rookies), and the set line.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Card } from '@/lib/supabase';
import { color, space, type } from '@/theme';
import { CardArt } from './card-art';
import { Icon } from './icon';

export function cardLine(c: Card) {
  return [
    `${c.year} ${c.set_name}${c.card_number ? ` #${c.card_number}` : ''}`,
    c.parallel && c.parallel !== 'Base' ? c.parallel : '',
    c.print_run ? `/${c.print_run}` : '',
  ].filter(Boolean).join(' · ');
}

export function CardRow({ card, artUri, onPress, last }: {
  card: Card;
  artUri?: string;
  onPress?: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [s.row, !last && s.line, pressed && { opacity: 0.6 }]}
      accessibilityLabel={`${card.player}${card.is_rookie ? ', rookie' : ''}, ${cardLine(card)}`}
    >
      <CardArt uri={artUri} path={card.art_path} width={40} />
      <View style={s.text}>
        <View style={s.nameRow}>
          <Text style={type.headline} numberOfLines={1}>{card.player}</Text>
          {card.is_rookie && <Text style={s.rc}>RC</Text>}
        </View>
        <Text style={type.caption} numberOfLines={2}>{cardLine(card)}</Text>
      </View>
      {onPress && <Icon name="chevron.right" size={13} tint={color.textMuted} weight="semibold" />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  text: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rc: {
    fontSize: 10, fontWeight: '800', color: color.onAccent, backgroundColor: color.accent,
    paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4, overflow: 'hidden',
  },
});
