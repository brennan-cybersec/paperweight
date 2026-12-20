// Confetti after a saved scan, like the Whatnot screen in my Mobbin collection.
// Pieces fall and spin once; nothing loops.
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const COLORS = ['#C8102E', '#111111', '#F5C400', '#1E88E5', '#2EBD59', '#FF5FA2', '#8E44EC'];

type Piece = { x: number; drift: number; delay: number; spin: number; size: number; color: string; round: boolean };

function Bit({ p, height }: { p: Piece; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(p.delay, withTiming(1, { duration: 2400, easing: Easing.in(Easing.quad) }));
  }, [p.delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.85 ? 1 : (1 - t.value) / 0.15,
    transform: [
      { translateX: p.x + p.drift * t.value },
      { translateY: -40 + t.value * (height + 80) },
      { rotate: `${p.spin * t.value}deg` },
    ],
  }));
  return (
    <Animated.View
      style={[s.bit, { width: p.size, height: p.round ? p.size : p.size * 0.6, borderRadius: p.round ? p.size / 2 : 2, backgroundColor: p.color }, style]}
    />
  );
}

// a fixed pseudo-random sequence (mulberry32), so renders stay predictable
function random(seed: number) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function Confetti({ count = 70 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  const pieces = useMemo<Piece[]>(() => Array.from({ length: count }, (_, i) => {
    const r = (k: number) => random(i * 7 + k);
    return {
      x: r(1) * width,
      drift: (r(2) - 0.5) * 120,
      delay: r(3) * 500,
      spin: (r(4) - 0.5) * 900,
      size: 7 + r(5) * 7,
      color: COLORS[i % COLORS.length],
      round: r(6) < 0.25,
    };
  }), [count, width]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, i) => <Bit key={i} p={p} height={height} />)}
    </View>
  );
}

const s = StyleSheet.create({
  bit: { position: 'absolute', top: 0, left: 0 },
});
