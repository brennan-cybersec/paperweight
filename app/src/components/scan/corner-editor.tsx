// Step 7: "Adjust corners". The whole photo with the four card corners on it; I drag each
// corner onto the card's real corner, and the card is cropped again from those corners.
import { Image } from 'expo-image';
import { useState } from 'react';
import { type GestureResponderEvent, Modal, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Corners } from '../../../modules/card-crop';
import { Button } from '@/components/ui/button';
import { color, radius, space, type } from '@/theme';

type Pt = { x: number; y: number }; // 0...1 from the photo's top-left

const toPts = (c: Corners): Pt[] => [0, 1, 2, 3].map((i) => ({ x: c[i * 2], y: c[i * 2 + 1] }));
const toCorners = (p: Pt[]): Corners => p.flatMap((q) => [q.x, q.y]);
const HANDLE = 44;

export function CornerEditor({ visible, photoUri, photoWidth, photoHeight, corners, label, busy, onDone, onCancel }: {
  visible: boolean;
  photoUri: string;
  photoWidth: number;
  photoHeight: number;
  corners: Corners;
  label: string;           // "front" or "back"
  busy: boolean;
  onDone: (c: Corners) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // the photo, as big as fits above the buttons
  const boxW = width - space.lg * 2;
  const boxH = height - insets.top - insets.bottom - 230;
  const scale = Math.min(boxW / photoWidth, boxH / photoHeight);
  const w = photoWidth * scale, h = photoHeight * scale;

  const [pts, setPts] = useState<Pt[]>(() => toPts(corners));
  const [shown, setShown] = useState(corners);
  if (shown !== corners) { setShown(corners); setPts(toPts(corners)); } // a new photo: start from its corners

  // the photo's own touch props: a touch moves whichever corner it starts nearest to
  const [drag, setDrag] = useState<{ which: number; start: Pt; x: number; y: number } | null>(null);
  const touch = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { locationX: tx, locationY: ty, pageX, pageY } = e.nativeEvent;
      const d = pts.map((p) => Math.hypot(p.x * w - tx, p.y * h - ty));
      const near = d.indexOf(Math.min(...d));
      setDrag(d[near] < HANDLE * 1.2 ? { which: near, start: pts[near], x: pageX, y: pageY } : null);
    },
    onResponderMove: (e: GestureResponderEvent) => {
      if (!drag) return;
      const clamp = (v: number) => Math.min(1, Math.max(0, v));
      const np = { x: clamp(drag.start.x + (e.nativeEvent.pageX - drag.x) / w), y: clamp(drag.start.y + (e.nativeEvent.pageY - drag.y) / h) };
      setPts((all) => all.map((o, k) => (k === drag.which ? np : o)));
    },
    onResponderRelease: () => setDrag(null),
    onResponderTerminationRequest: () => false,
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onCancel}>
      <View style={[s.screen, { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.md }]}>
        <Text style={[type.title, s.center]}>Adjust the {label} corners</Text>
        <Text style={[type.callout, s.center]}>Drag each dot onto a corner of the card or slab.</Text>

        <View style={[s.photo, { width: w, height: h }]} {...touch}>
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} contentFit="fill" pointerEvents="none" />
          {pts.map((p, i) => {
            const q = pts[(i + 1) % 4];
            const x1 = p.x * w, y1 = p.y * h, x2 = q.x * w, y2 = q.y * h;
            const len = Math.hypot(x2 - x1, y2 - y1);
            const angle = Math.atan2(y2 - y1, x2 - x1);
            return (
              <View key={`e${i}`} pointerEvents="none" style={[s.edge, {
                width: len, left: (x1 + x2) / 2 - len / 2, top: (y1 + y2) / 2 - 1.5,
                transform: [{ rotate: `${angle}rad` }],
              }]} />
            );
          })}
          {pts.map((p, i) => (
            <View key={`h${i}`} pointerEvents="none" style={[s.handle, { left: p.x * w - HANDLE / 2, top: p.y * h - HANDLE / 2 }]}>
              <View style={s.dot} />
            </View>
          ))}
        </View>

        <View style={s.buttons}>
          <Button title="Crop again" onPress={() => onDone(toCorners(pts))} busy={busy} />
          <Button title="Cancel" kind="secondary" onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg, paddingHorizontal: space.lg, gap: space.sm },
  center: { textAlign: 'center' },
  photo: { alignSelf: 'center', marginTop: space.md, borderRadius: radius.sm, overflow: 'visible', backgroundColor: color.tile },
  edge: { position: 'absolute', height: 3, backgroundColor: color.accent },
  handle: { position: 'absolute', width: HANDLE, height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', borderWidth: 4, borderColor: color.accent },
  buttons: { marginTop: 'auto', gap: space.sm },
});
