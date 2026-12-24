// Collection: the portfolio (step 8) on top, then every card I own (`my_cards`, step 6). Laid out like the Whatnot categories grid
// in my Mobbin collection ("view of all of collections"): sort chips, then three gray tiles a row,
// each with the player, my photo of the card, and its grade and price paid.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PortfolioSummary } from '@/components/collection/portfolio';
import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { ChipRow } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ScreenTitle } from '@/components/ui/screen-title';
import { Tile } from '@/components/ui/tile';
import { useArtUrls } from '@/lib/card-art';
import { listMyCards, money, type MyCard } from '@/lib/collection';
import { color, space, type } from '@/theme';

type Sort = 'recent' | 'player' | 'paid';
const SORTS = [
  { value: 'recent', label: 'Recent' },
  { value: 'player', label: 'A-Z' },
  { value: 'paid', label: 'Price paid' },
] as const;

const lastName = (p: string) => p.replace(/\b(jr|sr|ii|iii|iv)\.?$/i, '').trim().split(/\s+/).pop() ?? p;

export default function CollectionScreen() {
  const { width } = useWindowDimensions();
  const [mine, setMine] = useState<MyCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<Sort>('recent');

  const load = useCallback(() => {
    listMyCards()
      .then((m) => { setMine(m); setError(''); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);
  useFocusEffect(load);

  const sorted = useMemo(() => {
    const list = [...mine];
    if (sort === 'player') list.sort((a, b) => lastName(a.card.player).localeCompare(lastName(b.card.player)));
    if (sort === 'paid') list.sort((a, b) => (b.price_paid ?? -1) - (a.price_paid ?? -1));
    return list;
  }, [mine, sort]);

  const totalPaid = mine.reduce((sum, m) => sum + (m.price_paid ?? 0), 0);
  const art = useArtUrls(mine.map((m) => m.photo_front_path ?? m.card.art_path));
  const tileW = (width - space.lg * 2 - space.sm * 2) / 3;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenTitle>Collection</ScreenTitle>
      {loading ? (
        <ActivityIndicator style={{ marginTop: space.xl }} />
      ) : error ? (
        <EmptyState icon="wifi.exclamationmark" title="Couldn't load your collection" body={`${error}. Pull down to try again.`} />
      ) : mine.length === 0 ? (
        <EmptyState icon="square.stack" title="Add your first card"
          body="Scan a card, then tap Add to my collection. Cards already in your database have an Add to collection button on their page.">
          <Button title="Scan a card" kind="accent" onPress={() => router.push('/scan-card')} />
        </EmptyState>
      ) : (
        <ScrollView contentContainerStyle={s.body}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
          <PortfolioSummary mine={mine} />
          <Text style={[type.callout, s.summary]}>
            {mine.length === 1 ? '1 card' : `${mine.length} cards`}{totalPaid > 0 ? ` · ${money(totalPaid)} paid` : ''}
          </Text>
          <ChipRow options={SORTS} value={sort} onChange={setSort} />
          <View style={s.grid}>
            {sorted.map((m) => {
              const path = m.photo_front_path ?? m.card.art_path;
              return (
                <Tile key={m.id} style={{ width: tileW, padding: space.sm }}
                  onPress={() => router.push({ pathname: '/my-card/[id]', params: { id: m.id } })}
                  label={`${m.card.player}, ${m.card.year} ${m.card.set_name}, ${m.grade}${m.price_paid != null ? `, paid ${money(m.price_paid)}` : ''}`}>
                  <Text style={s.player} numberOfLines={1}>{m.card.player}</Text>
                  <Text style={s.set} numberOfLines={1}>{m.card.year} {m.card.set_name}</Text>
                  <View style={s.art}><CardArt uri={art(path)} path={path} width={tileW * 0.62} /></View>
                  <Text style={s.meta} numberOfLines={1}>{m.grade}{m.price_paid != null ? ` · ${money(m.price_paid)}` : ''}</Text>
                </Tile>
              );
            })}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xxl, gap: space.md },
  summary: { marginTop: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  player: { fontSize: 13, fontWeight: '700', color: color.text },
  set: { fontSize: 11, color: color.textSecondary },
  art: { alignItems: 'center', paddingVertical: space.sm },
  meta: { fontSize: 11, fontWeight: '700', color: color.textSecondary },
});
