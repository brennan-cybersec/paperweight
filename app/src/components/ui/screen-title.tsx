// The big bold title at the top of a tab.
import { StyleSheet, Text } from 'react-native';

import { space, type } from '@/theme';

export function ScreenTitle({ children }: { children: string }) {
  return <Text style={[type.largeTitle, s.title]} accessibilityRole="header">{children}</Text>;
}

const s = StyleSheet.create({
  title: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
});
