// Watchlist: players I shop (`followed_players`). No build step names this screen yet.
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/empty-state';
import { ScreenTitle } from '@/components/ui/screen-title';
import { color } from '@/theme';

export default function WatchlistScreen() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.bg }} edges={['top']}>
      <ScreenTitle>Watchlist</ScreenTitle>
      <EmptyState icon="eye" title="Follow the players you shop"
        body="Players like Mikel Brown Jr. and their cards will show here." />
    </SafeAreaView>
  );
}
