// Step 7: the card as a 3D object I can turn, made from my own front and back photos.
// Motion from design/refs/card-view/ (front, turning, edge, back); look from my Mobbin
// collection (StockX's product photo and eBay's PSA Vault slab: the item large on a light
// stage with a soft shadow under it). Drag to turn, it coasts a little after I let go,
// pinch to zoom. A raw card is thin with white edges; a slab is thicker with clear plastic
// edges. No back photo: a plain back that says so.
//
// The card is a box of six native views, each placed in 3D with React Native's transforms
// (the same idea as CSS 3D) and turned by Reanimated on the UI thread. Faces that point away
// are hidden (backfaceVisibility), so the visible ones never overlap.
//
// Params: front, back (storage paths in card-art; back optional), slab ('1' for a graded copy),
// title (shown at the top).
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { type GestureResponderEvent, Image as RNImage, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { useArtUrls } from '@/lib/card-art';
import { CARD_RATIO, color, radius, space, type } from '@/theme';

const PERSPECTIVE = 1400;
const REST_TILT = 0.06; // radians: the card settles leaning back a touch, like the references

type Turn = { yaw: SharedValue<number>; tilt: SharedValue<number>; zoom: SharedValue<number> };
type Face = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';

export default function Card3DScreen() {
  const { front, back, slab, title } = useLocalSearchParams<{ front: string; back?: string; slab?: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const isSlab = slab === '1';
  const urlFor = useArtUrls([front, back]);
  const frontUrl = urlFor(front);
  const backUrl = urlFor(back);

  // the face takes the front photo's own shape (a slab photo is taller than a card)
  const [ratio, setRatio] = useState(isSlab ? 0.62 : CARD_RATIO);
  const [backLandscape, setBackLandscape] = useState(false);
  useEffect(() => {
    if (frontUrl) RNImage.getSize(frontUrl, (w, h) => setRatio(w / h), () => {});
  }, [frontUrl]);
  useEffect(() => {
    if (backUrl) RNImage.getSize(backUrl, (w, h) => setBackLandscape(w > h), () => {});
  }, [backUrl]);

  const stageH = screenH - insets.top - insets.bottom - 160;
  const h = Math.min(stageH * 0.7, (screenW * 0.72) / ratio);
  const w = h * ratio;
  const d = isSlab ? Math.max(14, h * 0.05) : Math.max(3, h * 0.008);

  const turn: Turn = {
    yaw: useSharedValue(-0.9),
    tilt: useSharedValue(0.12),
    zoom: useSharedValue(1),
  };

  // a short turn on the way in, so it reads as 3D right away
  useEffect(() => {
    turn.yaw.set(withTiming(-0.35, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    turn.tilt.set(withSpring(REST_TILT, { damping: 14 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [drag] = useState(() => ({ x: 0, y: 0, t: 0, vx: 0, vy: 0, pinch: 0, pinchZoom: 1 }));
  const touch = {
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      turn.yaw.set(turn.yaw.get()); // stop any coasting
      turn.tilt.set(turn.tilt.get());
      Object.assign(drag, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, t: e.nativeEvent.timestamp, vx: 0, vy: 0, pinch: 0 });
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const touches = e.nativeEvent.touches;
      if (touches.length >= 2) {
        const dist = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (!drag.pinch) Object.assign(drag, { pinch: dist, pinchZoom: turn.zoom.get() });
        turn.zoom.set(Math.min(2, Math.max(0.7, drag.pinchZoom * (dist / drag.pinch))));
        return;
      }
      const { pageX, pageY, timestamp } = e.nativeEvent;
      const dt = Math.max(1, timestamp - drag.t) / 1000;
      const dyaw = (pageX - drag.x) * 0.011;
      const dtilt = -(pageY - drag.y) * 0.007;
      turn.yaw.set(turn.yaw.get() + dyaw);
      turn.tilt.set(Math.max(-0.7, Math.min(0.7, turn.tilt.get() + dtilt)));
      Object.assign(drag, { x: pageX, y: pageY, t: timestamp, vx: dyaw / dt, vy: dtilt / dt });
    },
    onResponderRelease: () => {
      turn.yaw.set(withDecay({ velocity: Math.max(-14, Math.min(14, drag.vx)), deceleration: 0.994 }));
      turn.tilt.set(withSpring(REST_TILT, { damping: 16, velocity: drag.vy }));
      if (drag.pinch) turn.zoom.set(withSpring(Math.min(1.8, Math.max(0.85, turn.zoom.get()))));
    },
  };

  const shadow = useAnimatedStyle(() => {
    const across = Math.abs(Math.cos(turn.yaw.get())) * w + Math.abs(Math.sin(turn.yaw.get())) * d;
    return { width: across * turn.zoom.get() };
  });

  const edge = isSlab ? styles.slabEdge : styles.rawEdge;
  // a slab's edge is clear plastic: a lighter band down the middle catches the light
  const edgeView = (
    <View style={[StyleSheet.absoluteFill, edge]}>
      {isSlab ? <View style={styles.slabEdgeShine} /> : null}
    </View>
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.round} accessibilityRole="button" accessibilityLabel="Close">
          <Icon name="xmark" size={16} weight="semibold" />
        </Pressable>
        <Text style={[type.headline, styles.title]} numberOfLines={1}>{title ?? ''}</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.stage} {...touch} accessible accessibilityLabel="3D card. Drag to turn it, pinch to zoom.">
        <Animated.View style={[styles.floor, { top: '50%', marginTop: h / 2 + 26 }, shadow]}>
          {/* a soft shadow from a few stacked, faint ellipses */}
          <View style={[styles.floorBlur, { width: '100%', height: 26, opacity: 0.06 }]} />
          <View style={[styles.floorBlur, { width: '86%', height: 16, opacity: 0.09 }]} />
          <View style={[styles.floorBlur, { width: '70%', height: 9, opacity: 0.13 }]} />
        </Animated.View>

        <FaceView face="front" turn={turn} w={w} h={h} d={d}>
          {frontUrl ? <Image source={{ uri: frontUrl }} style={StyleSheet.absoluteFill} contentFit="fill" transition={150} />
            : <View style={[StyleSheet.absoluteFill, { backgroundColor: color.placeholder }]} />}
        </FaceView>
        <FaceView face="back" turn={turn} w={w} h={h} d={d}>
          {backUrl ? (
            backLandscape
              ? <Image source={{ uri: backUrl }} contentFit="fill"
                  style={{ position: 'absolute', width: h, height: w, left: (w - h) / 2, top: (h - w) / 2, transform: [{ rotate: '90deg' }] }} />
              : <Image source={{ uri: backUrl }} style={StyleSheet.absoluteFill} contentFit="fill" />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.plainBack]}>
              <Text style={[type.caption, { textAlign: 'center' }]}>No back photo yet</Text>
            </View>
          )}
        </FaceView>
        <FaceView face="left" turn={turn} w={w} h={h} d={d}>{edgeView}</FaceView>
        <FaceView face="right" turn={turn} w={w} h={h} d={d}>{edgeView}</FaceView>
        <FaceView face="top" turn={turn} w={w} h={h} d={d}>{edgeView}</FaceView>
        <FaceView face="bottom" turn={turn} w={w} h={h} d={d}>{edgeView}</FaceView>
      </View>

      <View style={[styles.hintRow, { paddingBottom: insets.bottom + space.lg }]}>
        <View style={styles.hint}>
          <Icon name="rotate.3d" size={14} tint={color.textSecondary} />
          <Text style={type.caption}>Drag to turn · Pinch to zoom</Text>
        </View>
      </View>
    </View>
  );
}

/** One side of the box: sized, placed in 3D, hidden when it points away, and shaded as it turns. */
function FaceView({ face, turn, w, h, d, children }: { face: Face; turn: Turn; w: number; h: number; d: number; children: React.ReactNode }) {
  const size = face === 'front' || face === 'back' ? { width: w, height: h }
    : face === 'left' || face === 'right' ? { width: d, height: h }
    : { width: w, height: d };

  const place = useAnimatedStyle(() => {
    const yaw = turn.yaw.get(), tilt = turn.tilt.get();
    // React Native applies these like CSS: the whole box turns, then each face sits on its side.
    // RN has no translateZ, so "push out along z" is a turn, a sideways move and a turn back.
    const box = [{ perspective: PERSPECTIVE }, { scale: turn.zoom.get() }, { rotateX: `${tilt}rad` }, { rotateY: `${yaw}rad` }];
    const side =
      face === 'front' ? [{ rotateY: '90deg' }, { translateX: -d / 2 }, { rotateY: '-90deg' }]
      : face === 'back' ? [{ rotateY: '90deg' }, { translateX: d / 2 }, { rotateY: '90deg' }]
      : face === 'right' ? [{ translateX: w / 2 }, { rotateY: '90deg' }]
      : face === 'left' ? [{ translateX: -w / 2 }, { rotateY: '-90deg' }]
      : face === 'top' ? [{ translateY: -h / 2 }, { rotateX: '90deg' }]
      : [{ translateY: h / 2 }, { rotateX: '-90deg' }];
    return { transform: [...box, ...side] as never };
  });

  // light from the viewer: a face turned away gets darker
  const shade = useAnimatedStyle(() => {
    const yaw = turn.yaw.get(), tilt = turn.tilt.get();
    const facing =
      face === 'front' ? Math.cos(tilt) * Math.cos(yaw)
      : face === 'back' ? -Math.cos(tilt) * Math.cos(yaw)
      : face === 'right' ? -Math.cos(tilt) * Math.sin(yaw)
      : face === 'left' ? Math.cos(tilt) * Math.sin(yaw)
      : face === 'top' ? -Math.sin(tilt)
      : Math.sin(tilt);
    return { opacity: 0.5 * (1 - Math.max(0, Math.min(1, Math.abs(facing)))) };
  });

  // a soft glint that slides across the front and back as they turn
  const glint = useAnimatedStyle(() => {
    if (face !== 'front' && face !== 'back') return { opacity: 0 };
    const a = Math.atan2(Math.sin(turn.yaw.get()), Math.cos(turn.yaw.get())) + (face === 'back' ? Math.PI : 0);
    const off = Math.atan2(Math.sin(a), Math.cos(a)) - 0.35;
    return { opacity: 0.22 * Math.exp(-(off * off) / 0.02) };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.face, size, { left: '50%', top: '50%', marginLeft: -size.width / 2, marginTop: -size.height / 2 }, place]}
    >
      {children}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, shade]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#fff' }, glint]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.md },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center' },
  stage: { flex: 1, overflow: 'hidden' },
  face: { position: 'absolute', overflow: 'hidden', backfaceVisibility: 'hidden' },
  floor: { position: 'absolute', alignSelf: 'center', height: 26, alignItems: 'center', justifyContent: 'center' },
  floorBlur: { position: 'absolute', borderRadius: 999, backgroundColor: '#000' },
  rawEdge: { backgroundColor: '#F4F4F1' },
  slabEdge: { backgroundColor: '#D5DAE0', alignItems: 'center', justifyContent: 'center' },
  slabEdgeShine: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, margin: '30%', backgroundColor: 'rgba(255,255,255,0.55)' },
  plainBack: { backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center', padding: space.lg, borderWidth: 1, borderColor: color.line },
  hintRow: { alignItems: 'center', paddingTop: space.md },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: color.tile, borderRadius: radius.pill, paddingHorizontal: space.lg, paddingVertical: space.sm },
});
