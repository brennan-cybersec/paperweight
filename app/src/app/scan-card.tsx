// Step 5: the scan screen, laid out like design/refs/scan/ and restyled to match the app.
// Snap the front, then the back (or pick photos from the library). Each photo is cropped to
// the card on the phone, then Haiku reads both sides in one call. Then I confirm and save.
// Step 7: a photo with glare asks for one more at a slight tilt; the glare is filled from it.
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type CroppedCard, cropCard, mergeGlare } from '../../modules/card-crop';
import { Confetti } from '@/components/scan/confetti';
import { ConfirmCard } from '@/components/scan/confirm-card';
import { Button } from '@/components/ui/button';
import { CardArt } from '@/components/ui/card-art';
import { Icon } from '@/components/ui/icon';
import { useArtUrls } from '@/lib/card-art';
import { type ReadResult, readCard, type Saved, type Side, type Sport } from '@/lib/scan';
import { CARD_RATIO, color, radius, space, type } from '@/theme';

type Stage = 'front' | 'back' | 'reading' | 'result' | 'confirm' | 'saved';

export default function ScanCardScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [sport, setSport] = useState<Sport>('basketball');
  const [torch, setTorch] = useState(false);
  const [stage, setStage] = useState<Stage>('front');
  const [front, setFront] = useState<Side | null>(null);
  const [back, setBack] = useState<Side | null>(null);
  const [busy, setBusy] = useState(false); // cropping a photo
  const [result, setResult] = useState<ReadResult | null>(null);
  const [error, setError] = useState('');
  const [savedScan, setSavedScan] = useState<(Saved & { serial: string }) | null>(null);
  // a photo with glare, waiting for a second photo to fill it from
  const [glare, setGlare] = useState<{ first: CroppedCard; firstUri: string } | null>(null);
  const [notice, setNotice] = useState('');
  const saved = savedScan?.card ?? null;
  const savedArt = useArtUrls([saved?.art_path]);

  function restart() {
    setFront(null); setBack(null); setResult(null); setError(''); setSavedScan(null); setGlare(null); setNotice(''); setStage('front');
  }

  // a photo of the current side: crop it to the card (and fill any glare), then move on
  async function takeSide(uri: string, fileName?: string | null) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (glare) {
        // the second photo: fill the first one's glare from it
        const merged = await mergeGlare(glare.firstUri, uri, glare.first.corners);
        if (__DEV__) console.log(`glare: ${merged.detail}`);
        if (merged.linedUp === false) {
          // filling would have pasted the wrong part of the card: keep waiting for a better second photo
          setNotice("Those two photos didn't line up. Snap it again from about the same spot, or use it as is.");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          return;
        }
        setGlare(null);
        if (merged.hasGlare) setNotice('Some glare was in both photos, so a little is left.');
        await accept({ ...merged, photoUri: glare.firstUri, secondUri: uri });
        return;
      }
      const crop = await cropCard(uri);
      if (__DEV__) console.log(`card crop: ${crop.found ? `${crop.kind} found` : 'no card, middle of photo'}, glare ${(crop.glare * 100).toFixed(2)}% (${crop.detail})`);
      // dev mode: a test photo from the library (card07.jpg) replays its saved answer
      const replayNumber = fileName?.match(/^card(\d{2})(?:_back)?\.jpe?g$/i)?.[1];
      if (crop.hasGlare && !replayNumber) {
        setGlare({ first: crop, firstUri: uri });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      await accept({ ...crop, photoUri: uri, replayNumber });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // a finished side: on to the back, or read both
  async function accept(side: Side) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (stage === 'front') {
      setFront(side);
      setStage('back');
    } else if (stage === 'back' && front) {
      setBack(side);
      setStage('reading');
      try {
        const r = await readCard(front, side);
        setResult(r);
        setStage('result');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setStage('back');
        setBack(null);
      }
    }
  }

  async function useWithGlare() {
    if (!glare) return;
    const g = glare;
    setGlare(null);
    setNotice('');
    setBusy(true);
    try { await accept({ ...g.first, photoUri: g.firstUri }); } finally { setBusy(false); }
  }

  async function snap() {
    if (!camera.current || busy) return;
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9, exif: false });
      await takeSide(photo.uri);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function pickFromLibrary() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: false });
      if (!picked.canceled && picked.assets[0]) await takeSide(picked.assets[0].uri, picked.assets[0].fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (stage === 'confirm' && result && front && back) {
    return (
      <ConfirmCard read={result.read} sport={sport} scanId={result.scanId} front={front} back={back}
        onRetake={restart}
        onSaved={(done) => { setSavedScan(done); setStage('saved'); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }} />
    );
  }

  if (stage === 'saved' && saved) {
    return (
      <View style={[s.savedScreen, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.lg }]}>
        <StatusBar style="dark" />
        <View style={s.savedBody}>
          <CardArt uri={savedArt(saved.art_path) ?? front?.artUri} path={saved.art_path} width={width * 0.5} />
          <Text style={[type.title, s.center]}>Saved</Text>
          <Text style={[type.callout, s.center]}>
            {saved.player}{'\n'}{saved.year} {saved.set_name}{saved.card_number ? ` #${saved.card_number}` : ''}
            {saved.parallel !== 'Base' ? ` · ${saved.parallel}` : ''}
          </Text>
        </View>
        <View style={{ gap: space.sm }}>
          <Button title="Add to my collection" onPress={() => savedScan && router.push({ pathname: '/add-card', params: {
            cardId: saved.id, front: savedScan.frontPath, back: savedScan.backPath,
            grade: result?.read.grade || 'Raw', serial: savedScan.serial,
          } })} />
          <Button title="Scan another" kind="secondary" onPress={restart} />
          <Button title="Done" kind="secondary" onPress={() => router.back()} />
        </View>
        <Confetti />
      </View>
    );
  }

  const frameW = width * 0.64; // leaves room for the camera options on the right
  const side = stage === 'front' ? 'front' : 'back';
  const hint = busy ? (glare ? 'Filling the glare…' : 'Finding the card…')
    : glare ? notice || 'Glare on the card. Tilt it a little and snap it again.'
    : notice ? notice
    : stage === 'front' ? 'Snap the front of your card'
    : stage === 'back' ? 'Now flip it and snap the back'
    : stage === 'reading' ? 'Reading your card…'
    : '';

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      {permission?.granted ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} animateShutter />
      ) : (
        <View style={[StyleSheet.absoluteFill, s.noCamera]}>
          <Text style={s.noCameraText}>Paperweight needs the camera to photograph your cards.</Text>
          {permission && !permission.granted && (
            <View style={{ width: 200 }}><Button title="Allow camera" kind="secondary" onPress={requestPermission} /></View>
          )}
        </View>
      )}

      {/* top bar: close and sport */}
      <View style={[s.top, { paddingTop: insets.top + space.sm }]}>
        <RoundButton icon="xmark" label="Close" onPress={() => router.back()} />
        <View style={s.sports}>
          {(['basketball', 'football'] as const).map((sp) => (
            <Pressable key={sp} onPress={() => setSport(sp)} style={[s.sport, sport === sp && s.sportOn]}
              accessibilityRole="button" accessibilityState={{ selected: sport === sp }}>
              <Text style={[s.sportText, sport === sp && s.sportTextOn]}>{sp === 'basketball' ? 'Basketball' : 'Football'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ width: 44 }} />
      </View>

      {/* card frame and the side to snap */}
      <View style={s.middle} pointerEvents="none">
        <View style={[s.frame, { width: frameW, height: frameW / CARD_RATIO }]}>
          {['tl', 'tr', 'bl', 'br'].map((c) => <View key={c} style={[s.corner, s[c as 'tl']]} />)}
        </View>
        <View style={s.stepPill}>
          <Text style={[s.stepText, side === 'front' && s.stepOn]}>Front</Text>
          <Icon name="arrow.right" size={12} tint="#BDBDBD" />
          <Text style={[s.stepText, side === 'back' && s.stepOn]}>Back</Text>
        </View>
      </View>

      {/* camera options down the right side */}
      <View style={[s.options, { top: insets.top + 90 }]}>
        <RoundButton icon={torch ? 'flashlight.on.fill' : 'flashlight.off.fill'} label={torch ? 'Light off' : 'Light on'} onPress={() => setTorch((t) => !t)} />
      </View>

      {/* tray and the bottom row */}
      <View style={[s.bottom, { paddingBottom: insets.bottom + space.sm }]}>
        <View style={s.tray}>
          {stage === 'result' && result ? (
            <Pressable style={s.resultRow} onPress={() => setStage('confirm')} accessibilityRole="button"
              accessibilityLabel={`${result.read.player}, ${result.read.year} ${result.read.set}. Check and save`}>
              <Image source={{ uri: front?.artUri }} style={s.thumb} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={type.caption} numberOfLines={1}>
                  {result.read.year} {result.read.set}{result.read.card_number ? ` #${result.read.card_number}` : ''}
                </Text>
                <Text style={type.headline} numberOfLines={1}>{result.read.player || 'Unknown player'}</Text>
              </View>
              {result.read.confidence !== 'sure' && <Text style={s.badge}>Check</Text>}
              <Icon name="chevron.right" size={14} tint={color.textMuted} weight="semibold" />
            </Pressable>
          ) : (
            <View style={s.resultRow}>
              <Slot side={front} label="Front" active={stage === 'front'} />
              <Slot side={back} label="Back" active={stage === 'back'} />
              <View style={{ flex: 1 }}>
                {error ? <Text style={s.error} numberOfLines={3}>{error}</Text>
                  : <Text style={type.callout}>{hint}</Text>}
              </View>
              {(busy || stage === 'reading') ? <ActivityIndicator /> : glare && (
                <Pressable onPress={useWithGlare} style={s.useAsIs} accessibilityRole="button">
                  <Text style={s.useAsIsText}>Use as is</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        <View style={s.controls}>
          <RoundButton icon="photo.on.rectangle" label="Pick from library" onPress={pickFromLibrary}
            disabled={busy || stage === 'reading' || stage === 'result'} />
          <Pressable onPress={snap} disabled={busy || !permission?.granted || stage === 'reading' || stage === 'result'}
            style={({ pressed }) => [s.shutter, pressed && { transform: [{ scale: 0.94 }] }]}
            accessibilityRole="button" accessibilityLabel={`Snap the ${side}`}>
            <View style={s.shutterInner} />
          </Pressable>
          {stage === 'result' ? (
            <RoundButton icon="arrow.right" label="Check and save" onPress={() => setStage('confirm')} light />
          ) : (
            <RoundButton icon="arrow.counterclockwise" label="Start over" onPress={restart} disabled={!front || busy || stage === 'reading'} />
          )}
        </View>
      </View>
    </View>
  );
}

function Slot({ side, label, active }: { side: Side | null; label: string; active: boolean }) {
  return (
    <View style={[s.slot, active && s.slotActive]} accessibilityLabel={`${label}${side ? ' taken' : ''}`}>
      {side ? <Image source={{ uri: side.artUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        : <Text style={s.slotText}>{label}</Text>}
    </View>
  );
}

function RoundButton({ icon, label, onPress, disabled, light }: {
  icon: Parameters<typeof Icon>[0]['name']; label: string; onPress: () => void; disabled?: boolean; light?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.round, light && s.roundLight, disabled && { opacity: 0.35 }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={20} tint={light ? color.text : '#FFFFFF'} weight="semibold" />
    </Pressable>
  );
}

const C = 26; // corner length
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  noCamera: { alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xxl, backgroundColor: '#1A1A1A' },
  noCameraText: { color: '#FFFFFF', fontSize: 16, textAlign: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg },
  sports: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.pill, padding: 3 },
  sport: { paddingHorizontal: 14, height: 34, justifyContent: 'center', borderRadius: radius.pill },
  sportOn: { backgroundColor: '#FFFFFF' },
  sportText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  sportTextOn: { color: color.text },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  frame: { position: 'relative' },
  corner: { position: 'absolute', width: C, height: C, borderColor: '#FFFFFF' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  stepPill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.pill, paddingHorizontal: 14, height: 32 },
  stepText: { color: '#BDBDBD', fontSize: 14, fontWeight: '600' },
  stepOn: { color: '#FFFFFF' },
  options: { position: 'absolute', right: space.lg, gap: space.md },
  bottom: { paddingHorizontal: space.lg, gap: space.lg },
  tray: { backgroundColor: color.bg, borderRadius: radius.lg, padding: space.md, minHeight: 84, justifyContent: 'center' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  thumb: { width: 44, height: 44 / CARD_RATIO, borderRadius: 4, backgroundColor: color.tile },
  badge: { fontSize: 12, fontWeight: '800', color: color.onAccent, backgroundColor: color.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  slot: { width: 44, height: 44 / CARD_RATIO, borderRadius: 4, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  slotActive: { borderWidth: 2, borderColor: color.ink },
  slotText: { fontSize: 10, fontWeight: '700', color: color.textMuted },
  error: { color: color.danger, fontSize: 14 },
  useAsIs: { backgroundColor: color.tile, borderRadius: radius.pill, paddingHorizontal: 12, height: 32, justifyContent: 'center' },
  useAsIsText: { fontSize: 13, fontWeight: '700', color: color.text },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  roundLight: { backgroundColor: '#FFFFFF' },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF' },
  savedScreen: { flex: 1, backgroundColor: color.bg, paddingHorizontal: space.lg, justifyContent: 'space-between' },
  savedBody: { alignItems: 'center', gap: space.md, marginTop: space.xl },
  center: { textAlign: 'center' },
});
