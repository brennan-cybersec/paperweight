// Collection: every card I own (`my_cards`). Built in step 6.
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/empty-state';
import { ScreenTitle } from '@/components/ui/screen-title';
import { color } from '@/theme';

export default function CollectionScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={['top']}>
      <ScreenTitle>Collection</ScreenTitle>
      <EmptyState icon="square.stack" title="Your cards go here"
        body="Every card you own, with your photo, grade and price paid. Comes in step 6." />
    </SafeAreaView>
  );
}
