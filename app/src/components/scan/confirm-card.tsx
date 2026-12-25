// Step 5's confirm screen: I check what Haiku read, pick the parallel with a chip, and save.
// A card already in `cards` is matched; a new set flags its year so I check it once.
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type Corners, cropCard, mergeGlare } from '../../../modules/card-crop';
import { CornerEditor } from '@/components/scan/corner-editor';
import { Button } from '@/components/ui/button';
import { CardRow } from '@/components/ui/card-row';
import { Chip } from '@/components/ui/chip';
import { HitChips } from '@/components/ui/hit-chips';
import { Icon } from '@/components/ui/icon';
import { SearchBar } from '@/components/ui/search-bar';
import { useArtUrls } from '@/lib/card-art';
import { type Hit, splitHit } from '@/lib/hit';
import {
  bestParallel, type CardRead, type Fields, guessHit, matchCard, type Saved, sameParallel, saveScan, type Side, splitRookie, type Sport, withHit,
} from '@/lib/scan';
import { searchCards } from '@/lib/search';
import type { Card } from '@/lib/supabase';
import { CARD_RATIO, color, radius, space, type } from '@/theme';

type Choice = { kind: 'card'; card: Card } | { kind: 'text'; value: string };

export function ConfirmCard({ read, sport, scanId, front: frontIn, back: backIn, onSaved, onRetake }: {
  read: CardRead;
  sport: Sport;
  scanId: string | null;
  front: Side;
  back: Side;
  onSaved: (saved: Saved & { serial: string }) => void;
  onRetake: () => void;
}) {
  const insets = useSafeAreaInsets();
  const readParallel = splitRookie(read.parallel);

  // the two photos, cropped again if I adjust their corners
  const [front, setFront] = useState(frontIn);
  const [back, setBack] = useState(backIn);
  const [adjusting, setAdjusting] = useState<'front' | 'back' | null>(null);
  const [recropping, setRecropping] = useState(false);
  const editing = adjusting === 'front' ? front : adjusting === 'back' ? back : null;

  async function recrop(corners: Corners) {
    if (!editing || !adjusting) return;
    setRecropping(true);
    try {
      const next = editing.secondUri
        ? await mergeGlare(editing.photoUri, editing.secondUri, corners)
        : await cropCard(editing.photoUri, corners);
      const side: Side = { ...editing, ...next };
      if (adjusting === 'front') setFront(side); else setBack(side);
      setAdjusting(null);
    } catch (e) {
      Alert.alert("Couldn't crop it again", e instanceof Error ? e.message : String(e));
    } finally {
      setRecropping(false);
    }
  }

  const [fields, setFields] = useState<Fields>({
    sport, player: read.player, year: read.year, set: read.set, cardNumber: read.card_number,
  });
  const [match, setMatch] = useState<{ cards: Card[]; newSet: boolean } | null>(null);
  const [matchError, setMatchError] = useState('');
  const [choice, setChoice] = useState<Choice | null>(null);
  const [touched, setTouched] = useState(false); // I picked a parallel myself
  const [other, setOther] = useState(false);
  const [rookie, setRookie] = useState(readParallel.rookie);
  const [serial, setSerial] = useState(read.serial_number);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  // look the card up again whenever the details change
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      matchCard(fields)
        .then((m) => { if (live) { setMatch(m); setMatchError(''); } })
        .catch((e) => { if (live) setMatchError(e instanceof Error ? e.message : String(e)); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [fields]);

  // autograph, patch autograph, relic or none of them: guessed until I pick
  const [hitPick, setHitPick] = useState<Hit | null | undefined>(undefined);
  const guess = guessHit(readParallel.parallel, fields.cardNumber, match?.cards ?? []);
  const hit = hitPick === undefined ? guess.hit : hitPick;
  const readCore = splitHit(readParallel.parallel).core;
  const sameKind = useMemo(() => (match?.cards ?? []).filter((c) => splitHit(c.parallel).hit === hit), [match, hit]);

  // until I pick, preselect the parallel that best fits the read
  const auto: Choice = useMemo(() => {
    const best = bestParallel(withHit(readCore, hit), sameKind);
    return best ? { kind: 'card', card: best } : { kind: 'text', value: readCore };
  }, [sameKind, readCore, hit]);
  const picked = touched && choice ? choice : auto;

  // the chips: parallels already in `cards` for this card, plus what Haiku read
  const options = useMemo(() => {
    const list: Choice[] = sameKind.map((card) => ({ kind: 'card', card }));
    const known = (p: string) => sameKind.some((c) => sameParallel(c.parallel, withHit(p, hit))); // same words in any order
    if (!known(readCore)) list.push({ kind: 'text', value: readCore });
    if (readCore !== 'Base' && !known('Base')) list.push({ kind: 'text', value: 'Base' });
    return list;
  }, [sameKind, readCore, hit]);

  const parallelText = picked.kind === 'card' ? picked.card.parallel : withHit(picked.value, hit);
  const existing = picked.kind === 'card' ? picked.card
    : match?.cards.find((c) => sameParallel(c.parallel, parallelText)) ?? null;
  const isRookie = existing ? existing.is_rookie : rookie;
  const matched = sameKind.length > 0;
  const missing = !fields.player.trim() || !fields.year.trim() || !fields.set.trim();

  // "Search my cards instead"
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Card[]>([]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      if (!query.trim()) { setResults([]); return; }
      searchCards(query).then((r) => live && setResults(r.filter((c) => c.sport === sport))).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [query, sport]);
  const art = useArtUrls(results.map((c) => c.art_path));

  function pickCard(c: Card) {
    setFields({ sport, player: c.player, year: c.year, set: c.set_name, cardNumber: c.card_number });
    setChoice({ kind: 'card', card: c });
    setHitPick(splitHit(c.parallel).hit);
    setTouched(true);
    setOther(false);
    setSearching(false);
    setQuery('');
  }

  const set = (k: keyof Fields) => (v: string) => setFields((f) => ({ ...f, [k]: v }));

  function save() {
    if (missing) return setSaveError('Fill in the player, year and set first.');
    // a set's first card: the year becomes that set's year, so I confirm it before it's saved
    if (match?.newSet) {
      return Alert.alert(
        `Is ${fields.year.trim()} the year on the card?`,
        'This is the first card from this set, so every later card from it will use this year.',
        [{ text: 'Fix the year', style: 'cancel' }, { text: `Yes, ${fields.year.trim()}`, onPress: store }],
      );
    }
    store();
  }

  async function store() {
    setSaving(true);
    setSaveError('');
    try {
      const saved = await saveScan({ scanId, fields, parallel: parallelText, rookie: isRookie, serial, existing, front, back });
      onSaved({ ...saved, serial });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior="padding">
      <View style={[s.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={onRetake} hitSlop={10} accessibilityRole="button" accessibilityLabel="Retake">
          <Text style={s.headerLink}>Retake</Text>
        </Pressable>
        <Text style={type.headline}>Check the card</Text>
        <View style={{ width: 56 }} />
      </View>

      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={s.photos}>
          {([['front', front], ['back', back]] as const).map(([name, side]) => (
            <View key={name} style={{ alignItems: 'center', gap: space.xs }}>
              <Image source={{ uri: side.artUri }} style={s.photo} contentFit="contain"
                accessibilityLabel={name === 'front' ? 'Front photo' : 'Back photo'} />
              <Pressable onPress={() => setAdjusting(name)} hitSlop={8} accessibilityRole="button"
                accessibilityLabel={`Adjust the ${name} corners`}>
                <Text style={s.adjust}>Adjust corners</Text>
              </Pressable>
            </View>
          ))}
        </View>
        {editing && (
          <CornerEditor visible label={adjusting!} photoUri={editing.photoUri} photoWidth={editing.photoWidth}
            photoHeight={editing.photoHeight} corners={editing.corners} busy={recropping}
            onDone={recrop} onCancel={() => setAdjusting(null)} />
        )}

        <View style={s.notes}>
          {!match && !matchError ? <ActivityIndicator /> : (
            <Note icon={matched ? 'checkmark.seal.fill' : 'plus.circle'}
              text={matched ? 'In your card database' : 'New card: it will be added to your card database'} />
          )}
          {!!matchError && <Note icon="exclamationmark.triangle" tint={color.danger} text={`Couldn't check your cards: ${matchError}`} />}
          {match?.newSet && (
            <Note icon="calendar" tint={color.accent} bold
              text={`New set: check the year against the card. Haiku read ${read.year || 'no year'}.`} />
          )}
          {read.confidence !== 'sure' && !!read.unsure_about && (
            <Note icon="questionmark.circle" text={`Haiku wasn't sure: ${read.unsure_about}`} />
          )}
        </View>

        <Field label="Player" value={fields.player} onChange={set('player')} />
        <View style={s.pair}>
          <Field label="Year" value={fields.year} onChange={set('year')} flag={!!match?.newSet} />
          <Field label="Card #" value={fields.cardNumber} onChange={set('cardNumber')} />
        </View>
        <Field label="Set" value={fields.set} onChange={set('set')} />

        <Text style={s.label}>Autograph or patch?</Text>
        <HitChips value={hit} onChange={(h) => { setHitPick(h); setTouched(false); setChoice(null); setOther(false); }} />
        {guess.fromNumber && hitPick === undefined && (
          <View style={{ marginTop: space.sm }}>
            <Note icon="signature" tint={color.accent} bold text={`Card numbers like ${fields.cardNumber.trim()} are usually signed. Check the card.`} />
          </View>
        )}

        <Text style={s.label}>Parallel</Text>
        <View style={s.chips}>
          {options.map((o) => {
            const label = o.kind === 'card' ? o.card.parallel : withHit(o.value, hit);
            const on = !other && (picked.kind === 'card' && o.kind === 'card' ? picked.card.id === o.card.id
              : parallelText.toLowerCase() === label.toLowerCase());
            return <Chip key={o.kind === 'card' ? o.card.id : `t-${label}`} label={label} selected={on}
              onPress={() => { setChoice(o); setTouched(true); setOther(false); }} />;
          })}
          <Chip label="Other" selected={other} onPress={() => { setOther(true); setTouched(true); setChoice({ kind: 'text', value: '' }); }} />
        </View>
        {other && (
          <TextInput style={s.input} placeholder="Gold Refractor" placeholderTextColor={color.textMuted} autoFocus
            value={picked.kind === 'text' ? picked.value : ''} onChangeText={(v) => setChoice({ kind: 'text', value: v })} />
        )}

        <View style={s.row}>
          <Chip label="Rookie (RC)" selected={isRookie} onPress={existing ? undefined : () => setRookie((r) => !r)} />
          <View style={{ flex: 1 }}>
            <TextInput style={s.input} placeholder="Serial number, like 23/99" placeholderTextColor={color.textMuted}
              value={serial} onChangeText={setSerial} keyboardType="numbers-and-punctuation" accessibilityLabel="Serial number" />
          </View>
        </View>

        <Pressable onPress={() => setSearching((v) => !v)} style={s.searchLink} accessibilityRole="button">
          <Icon name="magnifyingglass" size={15} tint={color.text} />
          <Text style={type.headline}>{searching ? 'Hide search' : 'Search my cards instead'}</Text>
        </Pressable>
        {searching && (
          <View style={{ gap: space.sm }}>
            <SearchBar value={query} onChangeText={setQuery} placeholder="Player, set or card #" />
            {results.map((c, i) => (
              <CardRow key={c.id} card={c} artUri={art(c.art_path)} onPress={() => pickCard(c)} last={i === results.length - 1} />
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + space.sm }]}>
        {!!saveError && <Text style={s.error}>{saveError}</Text>}
        <Button title={existing ? 'Save scan' : 'Add card and save'} onPress={save} busy={saving} />
      </View>
    </KeyboardAvoidingView>
  );
}

function Note({ icon, text, tint = color.text, bold }: { icon: Parameters<typeof Icon>[0]['name']; text: string; tint?: string; bold?: boolean }) {
  return (
    <View style={s.note}>
      <Icon name={icon} size={16} tint={tint} />
      <Text style={[type.callout, { flex: 1, color: tint === color.text ? color.textSecondary : tint }, bold && { fontWeight: '700' }]}>{text}</Text>
    </View>
  );
}

function Field({ label, value, onChange, flag }: { label: string; value: string; onChange: (v: string) => void; flag?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[s.label, flag && { color: color.accent }]}>{label}</Text>
      <TextInput style={[s.input, flag && s.flagged]} value={value} onChangeText={onChange}
        autoCorrect={false} accessibilityLabel={label} placeholder={label} placeholderTextColor={color.textMuted} />
    </View>
  );
}

const PHOTO_W = 132;
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingBottom: space.sm },
  headerLink: { fontSize: 16, fontWeight: '600', color: color.text, width: 56 },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.sm },
  photos: { flexDirection: 'row', justifyContent: 'center', gap: space.md, marginVertical: space.sm },
  photo: { width: PHOTO_W, height: PHOTO_W / CARD_RATIO, borderRadius: radius.sm, backgroundColor: color.tile },
  notes: { backgroundColor: color.tile, borderRadius: radius.md, padding: space.md, gap: space.sm, marginBottom: space.xs },
  note: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  pair: { flexDirection: 'row', gap: space.md },
  label: { fontSize: 13, fontWeight: '600', color: color.textSecondary, marginTop: space.sm, marginBottom: space.xs },
  input: { backgroundColor: color.tile, borderRadius: radius.md, paddingHorizontal: space.md, height: 46, fontSize: 16, color: color.text },
  flagged: { borderWidth: 2, borderColor: color.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  searchLink: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.md, marginTop: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderColor: color.line, gap: space.sm, backgroundColor: color.bg },
  error: { color: color.danger, fontSize: 14 },
  adjust: { fontSize: 13, fontWeight: '700', color: color.text, textDecorationLine: 'underline' },
});
