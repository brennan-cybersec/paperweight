// Step 6: a card from the card database (opened from Home or search). Shows the copies I own,
// its price by grade and recent completed sales, and "Add to collection".
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardMarket } from '@/components/collection/card-market';
import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { cardLine } from '@/components/ui/card-row';
import { Icon } from '@/components/ui/icon';
import { useArtUrls } from '@/lib/card-art';
import { getCard, money, type MyCard, myCopies } from '@/lib/collection';
import type { Card } from '@/lib/supabase';
import { color, radius, space, type } from '@/theme';

export default function CardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [card, setCard] = useState<Card | null>(null);
  const [copies, setCopies] = useState<MyCard[]>([]);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let live = true;
    Promise.all([getCard(id), myCopies(id)])
      .then(([c, m]) => { if (live) { setCard(c); setCopies(m); } })
      .catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [id]));

  const art = useArtUrls([card?.art_path, ...copies.map((m) => m.photo_front_path)]);

  return (
    <View style={s.screen}>
      <View style={[s.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={s.round} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="chevron.left" size={17} weight="semibold" />
        </Pressable>
        <Text style={type.headline}>Card</Text>
        <View style={{ width: 36 }} />
      </View>

      {!card ? (
        error ? <Text style={[s.error, { padding: space.lg }]}>{error}</Text> : <ActivityIndicator style={{ marginTop: space.xl }} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + space.xl }]}>
          <Pressable style={{ alignItems: 'center' }} disabled={!card.art_path} accessibilityRole="button" accessibilityLabel="Turn the card in 3D"
            onPress={() => {
              // my own copy's photos when I have one (a slab if it's graded), else the card's art
              const mine = copies.find((m) => m.photo_front_path);
              const front = mine?.photo_front_path ?? card.art_path;
              if (!front) return;
              router.push({ pathname: '/card-3d', params: {
                front, ...(mine?.photo_back_path ? { back: mine.photo_back_path } : {}),
                slab: mine && mine.grade !== 'Raw' ? '1' : '0', title: card.player,
              } });
            }}>
            <CardArt uri={art(card.art_path)} path={card.art_path} width={width * 0.5} />
            <View style={s.badge3d} pointerEvents="none">
              <Icon name="rotate.3d" size={14} tint={color.text} weight="semibold" />
              <Text style={s.badge3dText}>3D</Text>
            </View>
          </Pressable>
          <View style={{ gap: 2 }}>
            <View style={s.nameRow}>
              <Text style={type.title}>{card.player}</Text>
              {card.is_rookie && <Text style={s.rc}>RC</Text>}
            </View>
            <Text style={type.callout}>{cardLine(card)}</Text>
          </View>

          {copies.length > 0 && (
            <View style={{ gap: space.sm }}>
              <Text style={type.section}>{copies.length === 1 ? 'You own this card' : `You own ${copies.length} copies`}</Text>
              {copies.map((m) => (
                <Pressable key={m.id} onPress={() => router.push({ pathname: '/my-card/[id]', params: { id: m.id } })}
                  style={({ pressed }) => [s.copy, pressed && { backgroundColor: color.tilePressed }]}
                  accessibilityLabel={`My copy, ${m.grade}${m.price_paid != null ? `, paid ${money(m.price_paid)}` : ''}`}>
                  <CardArt uri={art(m.photo_front_path ?? card.art_path)} path={m.photo_front_path ?? card.art_path} width={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={type.headline}>{m.grade}{m.serial_number ? ` · ${m.serial_number}` : ''}</Text>
                    <Text style={type.caption}>{m.price_paid != null ? `Paid ${money(m.price_paid)}` : 'Price paid not set'}</Text>
                  </View>
                  <Icon name="chevron.right" size={13} tint={color.textMuted} weight="semibold" />
                </Pressable>
              ))}
            </View>
          )}

          <CardMarket cardId={card.id} myGrade={copies[0]?.grade} />

          <Button title={copies.length ? 'Add another copy' : 'Add to collection'}
            onPress={() => router.push({ pathname: '/add-card', params: { cardId: card.id } })} />
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  badge3d: {
    position: 'absolute', bottom: space.sm, right: '27%', flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 10, height: 28,
  },
  badge3dText: { fontSize: 13, fontWeight: '800', color: color.text },
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space.lg, gap: space.lg, paddingTop: space.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rc: {
    fontSize: 11, fontWeight: '800', color: color.onAccent, backgroundColor: color.accent,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden',
  },
  copy: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.tile, borderRadius: radius.md, padding: space.md },
  error: { color: color.danger, fontSize: 14 },
});
