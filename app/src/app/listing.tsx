// Step 9: check an eBay listing. Two boxes, kept apart (eBay's terms): the live listing from eBay,
// and my card's value from The Card API. No verdict and no suggested bid: I judge.
// The listing is never saved: it's read again on opening, on refresh and when I come back to the app.
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CardMarket } from '@/components/collection/card-market';
import { NewCard } from '@/components/new-card';
import { Button } from '@/components/ui/button';
import { CardRow } from '@/components/ui/card-row';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { SearchBar } from '@/components/ui/search-bar';
import { useArtUrls } from '@/lib/card-art';
import { amount, checkListing, type Listing, type ListingCheck, timeLeft } from '@/lib/listing';
import { searchCards } from '@/lib/search';
import type { Card } from '@/lib/supabase';
import { color, radius, space, type } from '@/theme';

export default function ListingScreen() {
  const { link } = useLocalSearchParams<{ link: string }>();
  return <CheckListing key={link} link={link ?? ''} />; // a new link starts over, so no card carries across
}

function CheckListing({ link }: { link: string }) {
  const insets = useSafeAreaInsets();
  const [check, setCheck] = useState<ListingCheck | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [card, setCard] = useState<Card | null>(null); // the card I confirmed
  const [adding, setAdding] = useState(false);
  const latest = useRef(0);
  const notSame = check?.matches.find((m) => m.card.id === card?.id && !m.exact)?.differences;

  const load = useCallback(async () => {
    const turn = ++latest.current;
    setLoading(true);
    try {
      const result = await checkListing(link);
      if (turn === latest.current) { setCheck(result); setError(''); }
    } catch (e) {
      // drop the old copy: it may have ended or been taken down
      if (turn === latest.current) { setCheck(null); setError(e instanceof Error ? e.message : String(e)); }
    } finally {
      if (turn === latest.current) setLoading(false);
    }
  }, [link]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      if (state === 'active' && away) { away = false; load(); }
    });
    return () => { clearTimeout(first); sub.remove(); };
  }, [load]);

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={[s.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={s.round} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="chevron.left" size={17} weight="semibold" />
        </Pressable>
        <Text style={type.headline}>Check a listing</Text>
        <Pressable onPress={load} disabled={loading} hitSlop={10} style={s.round} accessibilityRole="button" accessibilityLabel="Refresh listing">
          {loading && check ? <ActivityIndicator size="small" /> : <Icon name="arrow.clockwise" size={16} weight="semibold" />}
        </Pressable>
      </View>

      {!check ? (
        loading ? <ActivityIndicator style={{ marginTop: space.xl }} /> : (
          <EmptyState icon="link" title="Couldn't show this listing" body={error}>
            <Button title="Try again" kind="secondary" onPress={load} />
          </EmptyState>
        )
      ) : (
        <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + space.xl }]}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
          <EbayBox listing={check.listing} />

          {check.severalCards && (
            <Text style={type.callout}>This looks like a lot, a break or a pick-your-card listing, so one card&apos;s value won&apos;t fit it.</Text>
          )}

          {card ? (
            <View style={{ gap: space.sm }}>
              <View style={s.valueHead}>
                <Text style={type.section}>Value of my match</Text>
                <Pressable onPress={() => setCard(null)} hitSlop={10} accessibilityRole="button"><Text style={s.link}>Change card</Text></Pressable>
              </View>
              <PickedCard card={card} />
              {!!notSame && <Text style={s.warn}>Not the listing&apos;s exact card. Different {notSame.join('; ')}.</Text>}
              {!check.grade && <Text style={type.caption}>The listing doesn&apos;t say the grade clearly, so pick it below.</Text>}
              <CardMarket key={card.id} cardId={card.id} firstGrade={check.grade ?? undefined} />
            </View>
          ) : (
            <PickCard check={check} onPick={setCard} onAdd={() => setAdding(true)} />
          )}
        </ScrollView>
      )}
      <NewCard visible={adding} onCancel={() => setAdding(false)} onSaved={(c) => { setAdding(false); setCard(c); }} />
    </KeyboardAvoidingView>
  );
}

/** Everything from eBay, in its own box. */
function EbayBox({ listing: l }: { listing: Listing }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const ended = !!l.endsAt && Date.parse(l.endsAt) <= now;
  const price = l.auction ? l.bid : l.buyNow;
  const facts = [
    l.auction && l.nextBid && !ended ? ['Next bid', `${amount(l.nextBid)} or more`] : null,
    l.auction && l.buyNow ? ['Buy It Now', amount(l.buyNow)] : null,
    ['Shipping', l.shipping ? (l.shipping.value ? amount(l.shipping) : 'Free') : 'See eBay'],
    l.endsAt ? [ended ? 'Ended' : 'Ends', new Date(l.endsAt).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })] : null,
  ].filter((f): f is string[] => !!f);

  return (
    <View style={s.ebay}>
      <Text style={type.tiny}>LIVE FROM EBAY</Text>
      <View style={s.ebayTop}>
        <View style={s.photo}>
          {/* memory only: eBay photos are never stored, not even in the phone's picture cache */}
          {!!l.image && <Image source={{ uri: l.image }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory" accessibilityLabel="Listing photo" />}
        </View>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={s.listingTitle} numberOfLines={5}>{l.title}</Text>
          <Text style={type.caption}>{l.auction ? (ended ? 'Final bid' : 'Current bid') : 'Buy It Now'}</Text>
          <Text style={type.largeTitle}>{price ? amount(price) : '—'}</Text>
          <Text style={type.caption}>
            {[l.auction ? `${l.bids} bid${l.bids === 1 ? '' : 's'}` : l.bestOffer ? 'or best offer' : '', l.endsAt ? timeLeft(l.endsAt, now) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      {facts.map(([k, v]) => (
        <View key={k} style={s.fact}><Text style={type.caption}>{k}</Text><Text style={s.factValue}>{v}</Text></View>
      ))}
      <Pressable onPress={() => WebBrowser.openBrowserAsync(l.url)} accessibilityRole="button"
        style={({ pressed }) => [s.open, pressed && { opacity: 0.6 }]}>
        <Text style={type.headline}>Open on eBay</Text>
      </Pressable>
      <Text style={s.fine}>
        Checked at {new Date(l.checkedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}. Pull down for the latest bid.
      </Text>
    </View>
  );
}

function PickedCard({ card }: { card: Card }) {
  const art = useArtUrls([card.art_path]);
  return <CardRow card={card} artUri={art(card.art_path)} last onPress={() => router.push({ pathname: '/card/[id]', params: { id: card.id } })} />;
}

/** Which of my cards is it? The match to confirm, or the closest ones with what's different. */
function PickCard({ check, onPick, onAdd }: { check: ListingCheck; onPick: (c: Card) => void; onAdd: () => void }) {
  const exact = check.matches.filter((m) => m.exact);
  const shown = (exact.length ? exact : check.matches).slice(0, 3);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Card[]>([]);
  const [searched, setSearched] = useState('');
  const [searchError, setSearchError] = useState('');
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      if (!query.trim()) { setResults([]); setSearched(''); setSearchError(''); return; }
      searchCards(query)
        .then((r) => { if (live) { setResults(r.slice(0, 10)); setSearched(query); setSearchError(''); } })
        .catch((e) => live && setSearchError(e?.message ?? String(e)));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [query]);
  const art = useArtUrls([...shown.map((m) => m.card.art_path), ...results.map((c) => c.art_path)]);

  return (
    <View style={{ gap: space.md }}>
      <Text style={type.section}>
        {exact.length ? 'Is this the card?' : shown.length ? 'Not in your cards, but close' : 'Not in your cards yet'}
      </Text>
      {exact.length === 1 ? (
        <>
          <CardRow card={exact[0].card} artUri={art(exact[0].card.art_path)} last />
          <Button title="Yes, show its value" onPress={() => onPick(exact[0].card)} />
        </>
      ) : shown.length > 0 && (
        <View>
          {!exact.length && <Text style={type.caption}>Their value could be very different from this listing&apos;s card.</Text>}
          {shown.map((m, i) => (
            <View key={m.card.id}>
              <CardRow card={m.card} artUri={art(m.card.art_path)} onPress={() => onPick(m.card)} last={i === shown.length - 1 || !exact.length} />
              {!m.exact && <Text style={s.differs}>Different {m.differences.join('; ')}</Text>}
            </View>
          ))}
        </View>
      )}
      <Text style={type.callout}>{exact.length ? 'Not it? Find it in your cards, or add it.' : 'Find it in your cards, or add it to see its value.'}</Text>
      <SearchBar value={query} onChangeText={setQuery} placeholder="Search player, set or card #" />
      {!!searchError && <Text style={s.error}>{searchError}</Text>}
      {results.map((c, i) => <CardRow key={c.id} card={c} artUri={art(c.art_path)} onPress={() => onPick(c)} last={i === results.length - 1} />)}
      {!!searched && searched === query && !results.length && !searchError && <Text style={type.caption}>No cards match &quot;{query.trim()}&quot;.</Text>}
      <Button title="Add this card by hand" kind="secondary" onPress={onAdd} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },
  ebay: { backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, gap: space.sm },
  ebayTop: { flexDirection: 'row', gap: space.md },
  photo: { width: 120, height: 180, borderRadius: radius.sm, backgroundColor: color.bg, overflow: 'hidden' },
  listingTitle: { fontSize: 14, fontWeight: '600', color: color.text },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  factValue: { fontSize: 14, fontWeight: '600', color: color.text },
  open: { height: 46, borderRadius: radius.pill, backgroundColor: color.bg, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  fine: { fontSize: 11, lineHeight: 15, color: color.textSecondary },
  valueHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { fontSize: 15, fontWeight: '600', color: color.text, textDecorationLine: 'underline' },
  differs: { ...type.caption, paddingBottom: space.sm },
  warn: { fontSize: 14, fontWeight: '600', color: color.danger },
  error: { color: color.danger, fontSize: 14 },
});
