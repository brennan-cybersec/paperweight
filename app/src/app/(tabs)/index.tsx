// Step 4: Home, the finished screen for "Done when".
// Search at the top; below it, a sport filter, a tile per set and the cards added most recently.
// Shows the card database (`cards`); tapping a card opens its page. My own cards are on Collection.
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CardArt } from '@/components/ui/card-art';
import { CardRow } from '@/components/ui/card-row';
import { ChipRow } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { SearchBar } from '@/components/ui/search-bar';
import { Tile } from '@/components/ui/tile';
import { useArtUrls } from '@/lib/card-art';
import { searchCards } from '@/lib/search';
import { type Card, supabase } from '@/lib/supabase';
import { color, space, type } from '@/theme';

type Sport = 'all' | 'basketball' | 'football';
const SPORTS = [
  { value: 'all', label: 'All' },
  { value: 'basketball', label: 'Basketball' },
  { value: 'football', label: 'Football' },
] as const;

type CardSet = { key: string; name: string; year: string; cards: Card[] };

// one tile per year + set, biggest first
function groupSets(cards: Card[]): CardSet[] {
  const sets = new Map<string, CardSet>();
  for (const c of cards) {
    const key = `${c.year} ${c.set_name}`;
    if (!sets.has(key)) sets.set(key, { key, name: c.set_name, year: c.year, cards: [] });
    sets.get(key)!.cards.push(c);
  }
  return [...sets.values()].sort((a, b) => b.cards.length - a.cards.length || b.year.localeCompare(a.year));
}

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const [all, setAll] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [sport, setSport] = useState<Sport>('all');

  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<CardSet | null>(null); // set tile tapped: show exactly that set
  const [results, setResults] = useState<Card[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const load = useCallback(() =>
    supabase.from('cards').select('*').order('created_at', { ascending: false }).limit(500).then(({ data, error }) => {
      if (error) setLoadError(error.message);
      else { setAll(data); setLoadError(''); }
      setLoading(false);
    }), []);
  useEffect(() => { load(); }, [load]);

  // search after a short pause in typing
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      if (!query.trim()) { setResults([]); setSearchError(''); return; }
      setSearching(true);
      try {
        const found = await searchCards(query);
        if (live) { setResults(found); setSearchError(''); }
      } catch (e) {
        if (live) setSearchError(e instanceof Error ? e.message : String(e));
      } finally {
        if (live) setSearching(false);
      }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [query]);

  const shown = useMemo(() => (sport === 'all' ? all : all.filter((c) => c.sport === sport)), [all, sport]);
  const sets = useMemo(() => groupSets(shown), [shown]);
  const recent = shown.slice(0, 5);
  const exact = picked && query === picked.key
    ? results.filter((c) => `${c.year} ${c.set_name}` === picked.key) // "Bowman Chrome" leaves out "Bowman Chrome University"
    : results;
  const found = sport === 'all' ? exact : exact.filter((c) => c.sport === sport);

  const art = useArtUrls([...shown, ...results].map((c) => c.art_path));

  const open = (c: Card) => router.push({ pathname: '/card/[id]', params: { id: c.id } });
  const tileWidth = (width - space.lg * 2 - space.md) / 2;
  const searchingNow = !!query.trim();

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <View style={s.top}>
        <SearchBar value={query} onChangeText={(t) => { setQuery(t); setPicked(null); }} placeholder="Search player, set or card #" />
        <ChipRow options={SPORTS} value={sport} onChange={setSport} />
      </View>

      <ScrollView
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => { load(); }} />}
      >
        {searchingNow ? (
          <>
            {searching && <ActivityIndicator style={s.spinner} />}
            {!!searchError && <Text style={s.error}>{searchError}</Text>}
            {!searching && !searchError && found.length === 0 && (
              <EmptyState icon="magnifyingglass" title="No cards match" body={`Nothing in your card database matches "${query.trim()}". Try a player's last name or a card number.`} />
            )}
            {found.length > 0 && (
              <>
                <Text style={[type.caption, s.count]}>{found.length === 1 ? '1 card' : `${found.length} cards`}</Text>
                {found.map((c, i) => <CardRow key={c.id} card={c} artUri={art(c.art_path)} onPress={() => open(c)} last={i === found.length - 1} />)}
              </>
            )}
          </>
        ) : loading ? (
          <ActivityIndicator style={s.spinner} />
        ) : loadError ? (
          <EmptyState icon="wifi.exclamationmark" title="Couldn't load your cards" body={`${loadError}. Pull down to try again.`} />
        ) : shown.length === 0 ? (
          <EmptyState icon="viewfinder" title="Scan your first card" body="Cards you scan show up here, grouped by set." />
        ) : (
          <>
            <Text style={[type.section, s.heading]}>Sets</Text>
            <View style={s.grid}>
              {sets.map((set) => (
                <Tile key={set.key} style={{ width: tileWidth, height: tileWidth * 1.12 }}
                  onPress={() => { setQuery(set.key); setPicked(set); }} label={`${set.key}, ${set.cards.length} cards`}>
                  <Text style={s.setName} numberOfLines={2}>{set.name}</Text>
                  <Text style={type.caption}>{set.year}</Text>
                  <Fan cards={set.cards} art={art} width={tileWidth * 0.3} />
                  <Text style={s.setCount}>{set.cards.length === 1 ? '1 card' : `${set.cards.length} cards`}</Text>
                </Tile>
              ))}
            </View>

            <Text style={[type.section, s.heading]}>Recently added</Text>
            {recent.map((c, i) => <CardRow key={c.id} card={c} artUri={art(c.art_path)} onPress={() => open(c)} last={i === recent.length - 1} />)}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// up to three cards fanned out at the bottom of a set tile
function Fan({ cards, art, width }: { cards: Card[]; art: (p: string | null) => string | undefined; width: number }) {
  const picks = cards.filter((c) => c.art_path).slice(0, 3);
  const turn = picks.length === 1 ? [0] : picks.length === 2 ? [-7, 7] : [-11, 0, 11];
  const shift = picks.length === 1 ? [0] : picks.length === 2 ? [-0.32, 0.32] : [-0.6, 0, 0.6];
  return (
    <View style={s.fan} pointerEvents="none">
      {picks.map((c, i) => (
        <CardArt key={c.id} uri={art(c.art_path)} path={c.art_path} width={width}
          style={{ position: 'absolute', transform: [{ translateX: shift[i] * width }, { rotate: `${turn[i]}deg` }], borderWidth: 1.5, borderColor: color.bg }} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  top: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md, gap: space.md },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  heading: { marginTop: space.sm, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginBottom: space.lg },
  setName: { fontSize: 15, fontWeight: '700', color: color.text },
  setCount: { fontSize: 12, fontWeight: '600', color: color.textSecondary },
  fan: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  count: { marginBottom: space.xs },
  spinner: { marginTop: space.xl },
  error: { color: color.danger, marginTop: space.md },
});
