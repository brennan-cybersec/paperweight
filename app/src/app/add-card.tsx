// Step 6: add a card to my collection (`my_cards`), or edit one I own.
// Opened after a scan saves (with my photos, the grade Haiku read and the serial I confirmed),
// from a card's page ("Add to collection"), or from my copy's page ("Edit").
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { cardLine } from '@/components/ui/card-row';
import { Chip } from '@/components/ui/chip';
import { useArtUrls } from '@/lib/card-art';
import { addMyCard, getCard, getMyCard, tidyGrade, updateMyCard } from '@/lib/collection';
import type { Card } from '@/lib/supabase';
import { color, radius, space, type } from '@/theme';

const GRADES = ['Raw', 'PSA 10', 'PSA 9', 'BGS 9.5', 'SGC 10'];

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function AddCardScreen() {
  const insets = useSafeAreaInsets();
  const p = useLocalSearchParams<{ cardId?: string; myCardId?: string; front?: string; back?: string; grade?: string; serial?: string }>();
  const editing = !!p.myCardId;

  const [card, setCard] = useState<Card | null>(null);
  const [loadError, setLoadError] = useState('');
  const [grade, setGrade] = useState(tidyGrade(p.grade ?? 'Raw'));
  const [otherGrade, setOtherGrade] = useState(() => !GRADES.includes(tidyGrade(p.grade ?? 'Raw')));
  const [serial, setSerial] = useState(p.serial ?? '');
  const [paid, setPaid] = useState('');
  const [bought, setBought] = useState(editing ? '' : today());
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<{ front: string | null; back: string | null }>({ front: p.front ?? null, back: p.back ?? null });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (p.myCardId) {
          const mine = await getMyCard(p.myCardId);
          if (!live) return;
          setCard(mine.card);
          setGrade(mine.grade);
          setOtherGrade(!GRADES.includes(mine.grade));
          setSerial(mine.serial_number ?? '');
          setPaid(mine.price_paid == null ? '' : String(mine.price_paid));
          setBought(mine.bought_on ?? '');
          setNotes(mine.notes ?? '');
          setPhotos({ front: mine.photo_front_path, back: mine.photo_back_path });
        } else if (p.cardId) {
          const c = await getCard(p.cardId);
          if (live) setCard(c);
        }
      } catch (e) {
        if (live) setLoadError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { live = false; };
  }, [p.myCardId, p.cardId]);

  const art = useArtUrls([photos.front, card?.art_path]);
  const artPath = photos.front ?? card?.art_path ?? null;

  async function save() {
    if (!card) return;
    const price = paid.trim() ? Number(paid.replace(/[$,\s]/g, '')) : null;
    if (price != null && (Number.isNaN(price) || price < 0)) return setSaveError('Price paid should be a number, like 12.50.');
    const date = bought.trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setSaveError('Date bought should look like 2026-12-20.');
    setSaving(true);
    setSaveError('');
    const input = {
      card_id: card.id,
      grade: tidyGrade(grade),
      serial_number: serial.trim() || null,
      price_paid: price,
      bought_on: date || null,
      photo_front_path: photos.front,
      photo_back_path: photos.back,
      notes: notes.trim() || null,
    };
    try {
      if (p.myCardId) {
        await updateMyCard(p.myCardId, input);
        router.back();
      } else {
        const mine = await addMyCard(input);
        // from a scan: close the scanner too, then open my new copy
        router.dismissTo('/collection');
        router.push({ pathname: '/my-card/[id]', params: { id: mine.id } });
      }
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={[s.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
          <Text style={s.headerLink}>Cancel</Text>
        </Pressable>
        <Text style={type.headline}>{editing ? 'Edit my card' : 'Add to collection'}</Text>
        <View style={{ width: 56 }} />
      </View>

      {!card ? (
        loadError ? <Text style={[s.error, { padding: space.lg }]}>{loadError}</Text> : <ActivityIndicator style={{ marginTop: space.xl }} />
      ) : (
        <>
          <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
            <View style={s.cardRow}>
              <CardArt uri={art(artPath)} path={artPath} width={64} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.headline}>{card.player}</Text>
                <Text style={type.caption}>{cardLine(card)}</Text>
              </View>
            </View>

            <Text style={s.label}>Grade</Text>
            <View style={s.chips}>
              {GRADES.map((g) => (
                <Chip key={g} label={g} selected={!otherGrade && grade === g} onPress={() => { setGrade(g); setOtherGrade(false); }} />
              ))}
              <Chip label="Other" selected={otherGrade} onPress={() => { setOtherGrade(true); if (GRADES.includes(grade)) setGrade(''); }} />
            </View>
            {otherGrade && (
              <TextInput style={[s.input, { marginTop: space.sm }]} value={grade} onChangeText={setGrade} autoFocus
                placeholder="Grade, like CGC 9.5" placeholderTextColor={color.textMuted} autoCapitalize="characters"
                autoCorrect={false} accessibilityLabel="Grade" />
            )}

            <View style={s.pair}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Price paid</Text>
                <TextInput style={s.input} value={paid} onChangeText={setPaid} keyboardType="decimal-pad"
                  placeholder="$0.00" placeholderTextColor={color.textMuted} accessibilityLabel="Price paid" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>Date bought</Text>
                <TextInput style={s.input} value={bought} onChangeText={setBought} keyboardType="numbers-and-punctuation"
                  placeholder="2026-12-20" placeholderTextColor={color.textMuted} accessibilityLabel="Date bought" />
              </View>
            </View>

            {(!!card.print_run || !!serial) && (
              <>
                <Text style={s.label}>Serial number</Text>
                <TextInput style={s.input} value={serial} onChangeText={setSerial} keyboardType="numbers-and-punctuation"
                  placeholder={card.print_run ? `like 23/${card.print_run}` : 'like 23/99'} placeholderTextColor={color.textMuted}
                  accessibilityLabel="Serial number" />
              </>
            )}

            <Text style={s.label}>Notes</Text>
            <TextInput style={[s.input, s.notes]} value={notes} onChangeText={setNotes} multiline
              placeholder="Where I got it, condition..." placeholderTextColor={color.textMuted} accessibilityLabel="Notes" />
          </ScrollView>

          <View style={[s.footer, { paddingBottom: insets.bottom + space.sm }]}>
            {!!saveError && <Text style={s.error}>{saveError}</Text>}
            <Button title={editing ? 'Save changes' : 'Add to my collection'} onPress={save} busy={saving} />
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  headerLink: { fontSize: 16, fontWeight: '600', color: color.text, width: 56 },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xl },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, marginTop: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  label: { fontSize: 13, fontWeight: '600', color: color.textSecondary, marginTop: space.lg, marginBottom: space.sm },
  input: { backgroundColor: color.tile, borderRadius: radius.md, paddingHorizontal: space.md, height: 46, fontSize: 16, color: color.text },
  notes: { height: 88, paddingTop: space.md, textAlignVertical: 'top' },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line, gap: space.sm },
  error: { color: color.danger, fontSize: 14 },
});
