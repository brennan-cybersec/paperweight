// Step 4: the bottom tab bar. Home, Collection, Scan, Watchlist, Profile; Scan is the red circle in the middle.
import { router } from 'expo-router';
import { Tabs, type BottomTabBarButtonProps } from 'expo-router/js-tabs';
import type { SymbolViewProps } from 'expo-symbols';
import { type ColorValue, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { color } from '@/theme';

// outline icon, filled when the tab is selected
function tabIcon(name: SymbolViewProps['name'], filled: SymbolViewProps['name']) {
  function TabIcon({ focused, color: tint }: { focused: boolean; color: ColorValue }) {
    return <Icon name={focused ? filled : name} size={23} tint={tint} />;
  }
  return TabIcon;
}

// the Scan tab's button: a raised red circle that opens the full-screen scanner
function ScanButton({ accessibilityState }: BottomTabBarButtonProps) {
  return (
    <View style={s.scanSlot}>
      <Pressable
        onPress={() => router.push('/scan-card')}
        accessibilityRole="button"
        accessibilityLabel="Scan"
        accessibilityState={accessibilityState}
        style={({ pressed }) => [s.scan, pressed && { transform: [{ scale: 0.94 }] }]}
      >
        <Icon name="viewfinder" size={26} tint={color.onAccent} weight="semibold" />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.ink,
        tabBarInactiveTintColor: color.textMuted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
        tabBarStyle: { backgroundColor: color.bg, borderTopColor: color.line },
        sceneStyle: { backgroundColor: color.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon('house', 'house.fill') }} />
      <Tabs.Screen name="collection" options={{ title: 'Collection', tabBarIcon: tabIcon('square.stack', 'square.stack.fill') }} />
      <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarButton: (p) => <ScanButton {...p} /> }} />
      <Tabs.Screen name="watchlist" options={{ title: 'Watchlist', tabBarIcon: tabIcon('eye', 'eye.fill') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('person.crop.circle', 'person.crop.circle.fill') }} />
    </Tabs>
  );
}

const s = StyleSheet.create({
  scanSlot: { flex: 1, alignItems: 'center' },
  scan: {
    width: 56, height: 56, borderRadius: 28, marginTop: -14,
    backgroundColor: color.accent, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: color.bg,
  },
});
