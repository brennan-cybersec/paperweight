// Step 3: search my card database. Plain on purpose; the design comes in step 4.
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { searchCards } from '@/lib/search';
import { type Card, supabase } from '@/lib/supabase';

export default function SearchScreen() {
  const [query, setQuery] = useState('');
  const [cards, setCards] = useState<Card[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [check, setCheck] = useState('');

  // dev check: the read-card backend function, replaying a saved step 2 answer (free)
  async function checkReadCard() {
    setCheck('Checking…');
    const { data, error: e } = await supabase.functions.invoke('read-card', { body: { replay: '02' } });
    if (e) return setCheck(`read-card failed: ${e.message}`);
    const r = data.read;
    const logged = data.logged ? 'logged in api_calls' : `NOT logged: ${(data.log_errors ?? []).join('; ')}`;
    setCheck(`read-card works: ${r.player}, ${r.year} ${r.set} #${r.card_number} (${r.confidence}, replayed, $0, ${logged})`);
  }

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      if (!query.trim()) { setCards([]); setError(''); return; }
      setBusy(true);
      try {
        const found = await searchCards(query);
        if (live) { setCards(found); setError(''); }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (live) setBusy(false);
      }
    }, 250); // wait for a pause in typing
    return () => { live = false; clearTimeout(t); };
  }, [query]);

  return (
    <SafeAreaView style={s.wrap} edges={['top']}>
      <View style={s.header}>
        <Text style={s.title}>Search cards</Text>
        <Pressable onPress={() => supabase.auth.signOut()}><Text style={s.signOut}>Sign out</Text></Pressable>
      </View>
      <View style={s.searchRow}>
        <TextInput style={s.input} placeholder="Player, set, year or card number" value={query}
          onChangeText={setQuery} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
        {!!query && (
          // clear button: empties the search and its results
          <Pressable style={s.clear} onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
            <Text style={s.clearText}>✕</Text>
          </Pressable>
        )}
      </View>
      {busy && <ActivityIndicator style={{ marginTop: 12 }} />}
      {!!error && <Text style={s.error}>{error}</Text>}
      {!query && (
        <View style={s.dev}>
          <Pressable onPress={checkReadCard}><Text style={s.devButton}>Dev check: read-card</Text></Pressable>
          {!!check && <Text style={s.devText}>{check}</Text>}
        </View>
      )}
      <FlatList
        data={cards}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={!busy && query.trim() && !error ? <Text style={s.empty}>No cards match "{query.trim()}".</Text> : undefined}
        renderItem={({ item: c }) => (
          <View style={s.row}>
            <Text style={s.player}>{c.player}{c.is_rookie ? '  RC' : ''}</Text>
            <Text style={s.detail}>
              {c.year} {c.set_name}{c.card_number ? ` #${c.card_number}` : ''}
              {c.parallel && c.parallel !== 'Base' ? ` · ${c.parallel}` : ''}{c.print_run ? ` · /${c.print_run}` : ''}
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  title: { fontSize: 28, fontWeight: '700' },
  signOut: { color: '#888' },
  searchRow: { justifyContent: 'center', marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 10, padding: 12, paddingRight: 44, fontSize: 17 },
  clear: { position: 'absolute', right: 10, width: 28, height: 28, borderRadius: 14, backgroundColor: '#bbb', alignItems: 'center', justifyContent: 'center' },
  clearText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  row: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#ddd' },
  player: { fontSize: 17, fontWeight: '600' },
  detail: { fontSize: 15, color: '#555', marginTop: 2 },
  empty: { color: '#888', marginTop: 16, textAlign: 'center' },
  error: { color: '#c00', marginTop: 12 },
  dev: { marginTop: 24, gap: 8 },
  devButton: { color: '#06c', fontSize: 15 },
  devText: { color: '#555', fontSize: 14 },
});
