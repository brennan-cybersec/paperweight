// Scan: photograph a card's front and back. Built in step 5, with the layout from design/refs/scan/.
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/empty-state';
import { ScreenTitle } from '@/components/ui/screen-title';
import { color } from '@/theme';

export default function ScanScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={['top']}>
      <ScreenTitle>Scan</ScreenTitle>
      <EmptyState icon="viewfinder" title="Scanning comes next"
        body="Snap the front and back, check what was read, and save it. Comes in step 5." />
    </SafeAreaView>
  );
}
