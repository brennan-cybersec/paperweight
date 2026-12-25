// Watchlist (step 9): check an eBay listing by its link, and the players I shop (`followed_players`)
// with their cards from `cards`.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { cardLine } from '@/components/ui/card-row';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/ui/empty-state';
import { ScreenTitle } from '@/components/ui/screen-title';
import { Tile } from '@/components/ui/tile';
import { useArtUrls } from '@/lib/card-art';
import { sameName, type Sport } from '@/lib/scan';
import type { Card } from '@/lib/supabase';
import { follow, type Followed, isPlayer, listCards, listFollowed, unfollow } from '@/lib/watchlist';
import { color, radius, space, type } from '@/theme';

const message = (e: unknown) => (e as { message?: string })?.message ?? String(e);

export default function WatchlistScreen() {
  const [link, setLink] = useState('');
  const [followed, setFollowed] = useState<Followed[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [player, setPlayer] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => Promise.all([listFollowed(), listCards()])
    .then(([f, c]) => { setFollowed(f); setCards(c); setError(''); })
    .catch((e) => setError(message(e)))
    .finally(() => setLoading(false)), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const players = useMemo(() => followed.map((f) => ({ f, cards: cards.filter((c) => isPlayer(c, f)) })), [followed, cards]);
  const art = useArtUrls(players.flatMap((p) => p.cards.map((c) => c.art_path)));

  // players in my card database that fit what I'm typing
  const suggestions = useMemo(() => {
    const words = player.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const found: Card[] = [];
    for (const c of cards) {
      if (!words.every((w) => c.player.toLowerCase().includes(w))) continue;
      if (found.some((x) => sameName(x.player, c.player) && x.sport === c.sport) || followed.some((f) => isPlayer(c, f))) continue;
      found.push(c);
      if (found.length === 5) break;
    }
    return found;
  }, [player, cards, followed]);

  function check() {
    const text = link.trim();
    if (!text) return;
    Keyboard.dismiss();
    router.push({ pathname: '/listing', params: { link: text } });
    setLink('');
  }

  async function add(name: string, sport: Sport | null) {
    if (!name.trim() || busy) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      if (!followed.some((f) => sameName(f.player, name) && (!f.sport || !sport || f.sport === sport))) await follow(name, sport);
      setPlayer('');
      await load();
    } catch (e) {
      Alert.alert("Couldn't follow that player", message(e));
    } finally {
      setBusy(false);
    }
  }

  function remove(f: Followed) {
    Alert.alert(`Unfollow ${f.player}?`, 'Their cards stay in your card database.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unfollow', style: 'destructive', onPress: () => unfollow(f.id).then(load).catch((e) => Alert.alert("Couldn't unfollow", message(e))) },
    ]);
  }

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenTitle>Watchlist</ScreenTitle>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
        <View style={s.check}>
          <Text style={type.section}>Check an eBay listing</Text>
          <Text style={type.caption}>In eBay, open the listing, tap Share, then Copy link. Paste it here.</Text>
          <TextInput style={s.input} value={link} onChangeText={setLink} onSubmitEditing={check} placeholder="Paste an eBay link"
            placeholderTextColor={color.textMuted} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="go"
            clearButtonMode="while-editing" accessibilityLabel="eBay link" />
          <Button title="Check listing" onPress={check} />
        </View>

        <Text style={type.section}>Players I shop</Text>
        <View style={s.addRow}>
          <TextInput style={[s.input, s.addInput]} value={player} onChangeText={setPlayer} onSubmitEditing={() => add(player, null)}
            placeholder="Follow a player" placeholderTextColor={color.textMuted} autoCapitalize="words" autoCorrect={false}
            returnKeyType="done" accessibilityLabel="Player to follow" />
          <Chip label="Follow" selected={!!player.trim()} onPress={() => add(player, null)} />
        </View>
        {suggestions.length > 0 && (
          <View style={s.chips}>
            {suggestions.map((c) => <Chip key={c.id} label={c.player} onPress={() => add(c.player, c.sport as Sport)} />)}
          </View>
        )}

        {loading ? <ActivityIndicator style={{ marginTop: space.lg }} />
          : error ? <Text style={s.error}>{error}. Pull down to try again.</Text>
          : players.length === 0 ? (
            <EmptyState icon="eye" title="Follow the players you shop"
              body="Type a name above, or tap the star on a card's page. Their cards show here." />
          ) : players.map(({ f, cards: theirs }) => (
            <View key={f.id} style={{ gap: space.sm }}>
              <View style={s.playerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={type.headline}>{f.player}</Text>
                  <Text style={type.caption}>{theirs.length === 1 ? '1 card' : `${theirs.length} cards`}</Text>
                </View>
                <Pressable onPress={() => remove(f)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Unfollow ${f.player}`}>
                  <Text style={s.unfollow}>Unfollow</Text>
                </Pressable>
              </View>
              {theirs.length === 0 ? <Text style={type.caption}>None in your card database yet. Scan one and it shows here.</Text> : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                  {theirs.map((c) => (
                    <Tile key={c.id} style={s.card} label={`${c.player}, ${cardLine(c)}`}
                      onPress={() => router.push({ pathname: '/card/[id]', params: { id: c.id } })}>
                      <View style={{ alignItems: 'center' }}><CardArt uri={art(c.art_path)} path={c.art_path} width={84} /></View>
                      <Text style={s.cardSet} numberOfLines={1}>{c.year} {c.set_name}</Text>
                      <Text style={s.cardMore} numberOfLines={1}>{[c.card_number && `#${c.card_number}`, c.parallel].filter(Boolean).join(' · ')}</Text>
                    </Tile>
                  ))}
                </ScrollView>
              )}
            </View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.xxl, gap: space.lg },
  check: { backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, gap: space.md },
  input: { backgroundColor: color.bg, borderWidth: 1, borderColor: color.border, borderRadius: radius.pill, paddingHorizontal: space.lg, height: 46, fontSize: 16, color: color.text },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  addInput: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  unfollow: { fontSize: 14, fontWeight: '600', color: color.textSecondary },
  card: { width: 124 },
  cardSet: { fontSize: 12, fontWeight: '700', color: color.text, marginTop: space.sm },
  cardMore: { fontSize: 11, color: color.textSecondary },
  error: { color: color.danger, fontSize: 14 },
});
