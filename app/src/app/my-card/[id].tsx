// Step 6: one card I own. My photos (front and back), grade, price paid, then its price by
// grade and recent completed sales in their own box. Laid out like the eBay item details page
// in my Mobbin collection ("portfolio version of individual card statistics").
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardMarket } from '@/components/collection/card-market';
import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { cardLine } from '@/components/ui/card-row';
import { Icon } from '@/components/ui/icon';
import { useArtUrls } from '@/lib/card-art';
import { getMyCard, money, type MyCard, removeMyCard } from '@/lib/collection';
import { CARD_RATIO, color, radius, space, type } from '@/theme';

const longDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function MyCardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [mine, setMine] = useState<MyCard | null>(null);
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);

  useFocusEffect(useCallback(() => {
    let live = true;
    getMyCard(id).then((m) => live && setMine(m)).catch((e) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [id]));

  const front = mine?.photo_front_path ?? mine?.card.art_path ?? null;
  const back = mine?.photo_back_path ?? null;
  const art = useArtUrls([front, back]);

  function remove() {
    if (!mine) return;
    Alert.alert(`Remove ${mine.card.player} from your collection?`,
      'The card stays in your card database and your scan photos are kept.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => {
          setRemoving(true);
          try { await removeMyCard(mine.id); router.back(); }
          catch (e) { setRemoving(false); Alert.alert("Couldn't remove it", e instanceof Error ? e.message : String(e)); }
        } },
      ]);
  }

  function open3d() {
    if (!mine || !front) return;
    router.push({ pathname: '/card-3d', params: {
      front, ...(back ? { back } : {}), slab: mine.grade !== 'Raw' ? '1' : '0', title: mine.card.player,
    } });
  }

  const photoW = (width - space.lg * 2 - space.md) / 2;
  const facts = mine ? [
    { label: 'Grade', value: mine.grade },
    { label: 'Paid', value: mine.price_paid == null ? '—' : money(mine.price_paid) },
    { label: 'Bought', value: mine.bought_on ? longDate(mine.bought_on) : '—' },
    ...(mine.serial_number ? [{ label: 'Serial', value: mine.serial_number }] : []),
  ] : [];

  return (
    <View style={s.screen}>
      <View style={[s.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={s.round} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="chevron.left" size={17} weight="semibold" />
        </Pressable>
        <Text style={type.headline}>My card</Text>
        <Pressable disabled={!mine} hitSlop={10} accessibilityRole="button"
          onPress={() => mine && router.push({ pathname: '/add-card', params: { myCardId: mine.id } })}>
          <Text style={s.headerLink}>Edit</Text>
        </Pressable>
      </View>

      {!mine ? (
        error ? <Text style={[s.error, { padding: space.lg }]}>{error}</Text> : <ActivityIndicator style={{ marginTop: space.xl }} />
      ) : (
        <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + space.xl }]}>
          <Pressable style={s.photos} disabled={!front} onPress={open3d} accessibilityRole="button" accessibilityLabel="Turn the card in 3D">
            <CardArt uri={art(front)} path={front} width={photoW} />
            {back ? <CardArt uri={art(back)} path={back} width={photoW} /> : (
              <View style={[s.noBack, { width: photoW, height: photoW / CARD_RATIO }]}>
                <Text style={type.caption}>No back photo</Text>
              </View>
            )}
            <View style={s.badge3d} pointerEvents="none">
              <Icon name="rotate.3d" size={14} tint={color.text} weight="semibold" />
              <Text style={s.badge3dText}>3D</Text>
            </View>
          </Pressable>

          <View style={{ gap: 2 }}>
            <View style={s.nameRow}>
              <Text style={type.title}>{mine.card.player}</Text>
              {mine.card.is_rookie && <Text style={s.rc}>RC</Text>}
            </View>
            <Text style={type.callout}>{cardLine(mine.card)}</Text>
          </View>

          <View style={s.facts}>
            {facts.map((f) => (
              <View key={f.label} style={s.fact}>
                <Text style={type.caption}>{f.label}</Text>
                <Text style={s.factValue} numberOfLines={1}>{f.value}</Text>
              </View>
            ))}
          </View>
          {!!mine.notes && <Text style={type.callout}>{mine.notes}</Text>}

          <CardMarket cardId={mine.card_id} myGrade={mine.grade} />

          <Button title="Remove from collection" kind="secondary" onPress={remove} busy={removing} />
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  badge3d: {
    position: 'absolute', right: space.sm, bottom: space.sm, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 10, height: 28,
  },
  badge3dText: { fontSize: 13, fontWeight: '800', color: color.text },
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  headerLink: { fontSize: 16, fontWeight: '600', color: color.text, width: 36, textAlign: 'right' },
  body: { paddingHorizontal: space.lg, gap: space.lg, paddingTop: space.sm },
  photos: { flexDirection: 'row', gap: space.md },
  noBack: { backgroundColor: color.tile, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rc: {
    fontSize: 11, fontWeight: '800', color: color.onAccent, backgroundColor: color.accent,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden',
  },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  fact: { flexGrow: 1, minWidth: '30%', backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, gap: 2 },
  factValue: { fontSize: 17, fontWeight: '700', color: color.text },
  error: { color: color.danger, fontSize: 14 },
});
