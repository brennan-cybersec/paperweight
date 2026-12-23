// Step 7: the card as a 3D object at the top of its page, made from my own front and back photos.
// Motion from design/refs/card-view/: the slab sits facing me at the top of the card page with
// its details under it, and dragging across it turns it in place (front, edge, back), coasting
// a little after I let go, like the product spin video. Look from my Mobbin collection (light
// background). A raw card is thin with white edges; a slab is thicker with clear plastic edges.
// No back photo: a plain back that says so.
//
// The card is a box of native views placed in 3D with React Native's transforms (the same idea
// as CSS 3D) and turned by Reanimated on the UI thread. Faces that point away are hidden
// (backfaceVisibility), so the visible ones never overlap. Only a sideways drag turns it, so
// dragging up or down still scrolls the page.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Image as RNImage, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { type SharedValue, useAnimatedStyle, useSharedValue, withDecay } from 'react-native-reanimated';

import { Icon } from '@/components/ui/icon';
import { useArtUrls } from '@/lib/card-art';
import { CARD_RATIO, color, space, type } from '@/theme';

const TURN_PER_POINT = 0.0105; // radians per point dragged: a full swipe across turns it about half way

type Face = 'front' | 'back' | 'left' | 'right';

/** front and back are storage paths in card-art (back optional); height is the stage's height. */
export function Card3D({ front, back, slab, height }: { front: string | null; back?: string | null; slab: boolean; height: number }) {
  const { width: screenW } = useWindowDimensions();
  const urlFor = useArtUrls([front, back]);
  const frontUrl = urlFor(front);
  const backUrl = urlFor(back);

  // the face takes the front photo's own shape (a slab photo is taller than a card)
  const [ratio, setRatio] = useState(slab ? 0.62 : CARD_RATIO);
  const [backLandscape, setBackLandscape] = useState(false);
  useEffect(() => {
    if (frontUrl) RNImage.getSize(frontUrl, (w, h) => setRatio(w / h), () => {});
  }, [frontUrl]);
  useEffect(() => {
    if (backUrl) RNImage.getSize(backUrl, (w, h) => setBackLandscape(w > h), () => {});
  }, [backUrl]);

  // leave room for the near edge to grow in perspective as it turns
  const h = Math.min(height * 0.9, (screenW * 0.62) / ratio);
  const w = h * ratio;
  const d = slab ? Math.max(12, h * 0.045) : Math.max(3, h * 0.008);
  const perspective = h * 3.2;

  const yaw = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetX: [-8, 8],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet';
      yaw.set(yaw.get()); // stop any coasting
    },
    onUpdate: (e) => {
      'worklet';
      yaw.set(yaw.get() + e.changeX * TURN_PER_POINT);
    },
    onDeactivate: (e) => {
      'worklet';
      yaw.set(withDecay({ velocity: Math.max(-16, Math.min(16, e.velocityX * TURN_PER_POINT)), deceleration: 0.995 }));
    },
  });

  const edge = slab ? styles.slabEdge : styles.rawEdge;
  // a slab's edge is clear plastic: a lighter band down the middle catches the light
  const edgeView = (
    <View style={[StyleSheet.absoluteFill, edge]}>{slab ? <View style={styles.slabEdgeShine} /> : null}</View>
  );
  const faceProps = { yaw, w, h, d, perspective };

  return (
    <View style={{ gap: space.sm }}>
      <GestureDetector gesture={pan}>
        <View style={[styles.stage, { height }]} accessible accessibilityLabel="3D card. Drag sideways to turn it.">
          <FaceView face="front" {...faceProps}>
            {frontUrl ? <Image source={{ uri: frontUrl }} style={StyleSheet.absoluteFill} contentFit="fill" transition={150} />
              : <View style={[StyleSheet.absoluteFill, { backgroundColor: color.placeholder }]} />}
          </FaceView>
          <FaceView face="back" {...faceProps}>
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
          <FaceView face="left" {...faceProps}>{edgeView}</FaceView>
          <FaceView face="right" {...faceProps}>{edgeView}</FaceView>
        </View>
      </GestureDetector>
      <View style={styles.hint} pointerEvents="none">
        <Icon name="rotate.3d" size={13} tint={color.textMuted} />
        <Text style={[type.caption, { color: color.textMuted }]}>Drag to turn</Text>
      </View>
    </View>
  );
}

type FaceProps = { face: Face; yaw: SharedValue<number>; w: number; h: number; d: number; perspective: number; children: React.ReactNode };

/** One side of the box: sized, placed in 3D, hidden when it points away, and shaded as it turns. */
function FaceView({ face, yaw, w, h, d, perspective, children }: FaceProps) {
  const size = face === 'front' || face === 'back' ? { width: w, height: h } : { width: d, height: h };

  const place = useAnimatedStyle(() => {
    // React Native applies these like CSS: the whole box turns, then each face sits on its side.
    // RN has no translateZ, so "push out along z" is a turn, a sideways move and a turn back.
    const box = [{ perspective }, { rotateY: `${yaw.get()}rad` }];
    const side =
      face === 'front' ? [{ rotateY: '90deg' }, { translateX: -d / 2 }, { rotateY: '-90deg' }]
      : face === 'back' ? [{ rotateY: '90deg' }, { translateX: d / 2 }, { rotateY: '90deg' }]
      : face === 'right' ? [{ translateX: w / 2 }, { rotateY: '90deg' }]
      : [{ translateX: -w / 2 }, { rotateY: '-90deg' }];
    return { transform: [...box, ...side] as never };
  });

  // light from the viewer: a face turned away gets darker
  const shade = useAnimatedStyle(() => {
    const a = yaw.get();
    const facing = face === 'front' ? Math.cos(a) : face === 'back' ? -Math.cos(a) : face === 'right' ? -Math.sin(a) : Math.sin(a);
    return { opacity: 0.45 * (1 - Math.max(0, Math.min(1, Math.abs(facing)))) };
  });

  // a soft glint that slides across the front and back as they turn
  const glint = useAnimatedStyle(() => {
    if (face !== 'front' && face !== 'back') return { opacity: 0 };
    const a = yaw.get() + (face === 'back' ? Math.PI : 0);
    const off = Math.atan2(Math.sin(a), Math.cos(a)) - 0.35;
    return { opacity: 0.18 * Math.exp(-(off * off) / 0.02) };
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
  stage: { width: '100%' },
  face: { position: 'absolute', overflow: 'hidden', backfaceVisibility: 'hidden' },
  rawEdge: { backgroundColor: '#F4F4F1' },
  slabEdge: { backgroundColor: '#D5DAE0' },
  slabEdgeShine: { position: 'absolute', top: 0, bottom: 0, left: '30%', right: '30%', backgroundColor: 'rgba(255,255,255,0.55)' },
  plainBack: { backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
});
