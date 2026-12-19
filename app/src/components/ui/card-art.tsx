// A card's picture at card shape, or a gray placeholder while it loads or if there is none.
import { Image } from 'expo-image';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { CARD_RATIO, color } from '@/theme';

export function CardArt({ uri, path, width, style }: {
  uri?: string;          // signed link
  path?: string | null;  // storage path, used as the phone's cache key
  width: number;
  style?: ViewStyle;
}) {
  const height = width / CARD_RATIO;
  const r = Math.max(3, width * 0.045);
  return (
    <View style={[s.frame, { width, height, borderRadius: r }, style]}>
      {uri && (
        <Image
          source={{ uri, cacheKey: path ?? undefined }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  frame: { backgroundColor: color.placeholder, overflow: 'hidden' },
});
