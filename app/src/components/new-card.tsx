// Add a card to `cards` by hand, for a listing whose card I haven't scanned. I type it myself:
// nothing is filled in from the eBay listing, because eBay content can't be kept.
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { HitChips } from '@/components/ui/hit-chips';
import { type Hit, hitFromNumber, splitHit } from '@/lib/hit';
import { addCard, type Fields, matchCard, withHit } from '@/lib/scan';
import type { Card } from '@/lib/supabase';
import { color, radius, space, type } from '@/theme';

export function NewCard({ visible, onSaved, onCancel }: { visible: boolean; onSaved: (c: Card) => void; onCancel: () => void }) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onCancel}>
      {visible && <Form onSaved={onSaved} onCancel={onCancel} />}
    </Modal>
  );
}

function Form({ onSaved, onCancel }: { onSaved: (c: Card) => void; onCancel: () => void }) {
  const [f, setF] = useState<Fields>({ sport: 'basketball', player: '', year: '', set: '', cardNumber: '' });
  const [parallel, setParallel] = useState('');
  const [hitPick, setHitPick] = useState<Hit | null | undefined>(undefined); // guessed until I pick
  const hit = splitHit(parallel).hit ?? (hitPick === undefined ? hitFromNumber(f.cardNumber) : hitPick);
  const [run, setRun] = useState('');
  const [rookie, setRookie] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof Fields) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    if (!f.player.trim() || !f.year.trim() || !f.set.trim()) return setError('Fill in the player, year and set first.');
    if (!/^\d{4}(-\d{2})?$/.test(f.year.trim())) return setError('Year should look like 2026 or 2026-27.');
    const copies = run.replace(/^\s*\//, '').trim();
    if (copies && !/^[1-9]\d{0,5}$/.test(copies)) return setError('Numbered to should be a number, like 50.');
    setSaving(true);
    setError('');
    const store = async () => {
      try {
        onSaved(await addCard(f, { parallel: withHit(parallel, hit), printRun: copies ? Number(copies) : null, rookie, artPath: null }));
      } catch (e) {
        setError(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));
        setSaving(false);
      }
    };
    try {
      // a set's first card: its year becomes that set's year, so I confirm it (same as scanning)
      const { newSet } = await matchCard(f);
      if (!newSet) return await store();
      Alert.alert(`Is ${f.year.trim()} the year on the card?`,
        'This is the first card from this set, so every later card from it will use this year.',
        [{ text: 'Fix the year', style: 'cancel', onPress: () => setSaving(false) }, { text: `Yes, ${f.year.trim()}`, onPress: store }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={s.header}>
        <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button"><Text style={s.cancel}>Cancel</Text></Pressable>
        <Text style={type.headline}>Add a card</Text>
        <View style={{ width: 56 }} />
      </View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={s.chips}>
          <Chip label="Basketball" selected={f.sport === 'basketball'} onPress={() => setF((x) => ({ ...x, sport: 'basketball' }))} />
          <Chip label="Football" selected={f.sport === 'football'} onPress={() => setF((x) => ({ ...x, sport: 'football' }))} />
        </View>
        <Field label="Player" value={f.player} onChangeText={set('player')} placeholder="Mikel Brown Jr." autoCapitalize="words" />
        <View style={s.pair}>
          <Field label="Year" value={f.year} onChangeText={set('year')} placeholder="2026-27" keyboardType="numbers-and-punctuation" />
          <Field label="Card #" value={f.cardNumber} onChangeText={set('cardNumber')} placeholder="139" autoCapitalize="characters" />
        </View>
        <Field label="Set" value={f.set} onChangeText={set('set')} placeholder="Topps Chrome" autoCapitalize="words" />
        <View style={s.pair}>
          <Field label="Parallel" value={parallel} onChangeText={setParallel} placeholder="Base" autoCapitalize="words" />
          <Field label="Numbered to" value={run} onChangeText={setRun} placeholder="50, if numbered" keyboardType="numbers-and-punctuation" />
        </View>
        <Text style={s.label}>Autograph or patch?</Text>
        <HitChips value={hit} onChange={setHitPick} />
        <View style={[s.chips, { marginTop: space.lg }]}>
          <Chip label="Rookie (RC)" selected={rookie} onPress={() => setRookie((r) => !r)} />
        </View>
        {!!error && <Text style={s.error}>{error}</Text>}
        <View style={{ marginTop: space.xl }}><Button title="Add to my card database" onPress={save} busy={saving} /></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({ label, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput style={s.input} placeholderTextColor={color.textMuted} autoCorrect={false} accessibilityLabel={label} {...input} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.lg },
  cancel: { fontSize: 16, fontWeight: '600', color: color.text, width: 56 },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  chips: { flexDirection: 'row', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  label: { fontSize: 13, fontWeight: '600', color: color.textSecondary, marginTop: space.lg, marginBottom: space.sm },
  input: { backgroundColor: color.tile, borderRadius: radius.md, paddingHorizontal: space.md, height: 46, fontSize: 16, color: color.text },
  error: { color: color.danger, fontSize: 14, marginTop: space.lg },
});
