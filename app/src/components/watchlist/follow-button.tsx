// The star on a card's page: follow or unfollow its player.
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/ui/icon';
import type { Sport } from '@/lib/scan';
import type { Card } from '@/lib/supabase';
import { follow, type Followed, isPlayer, listFollowed, unfollow } from '@/lib/watchlist';
import { color } from '@/theme';

export function FollowButton({ card }: { card: Card }) {
  const [followed, setFollowed] = useState<Followed | null | undefined>(undefined); // undefined: not known yet
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    listFollowed().then((list) => live && setFollowed(list.find((f) => isPlayer(card, f)) ?? null)).catch(() => {});
    return () => { live = false; };
  }, [card]);

  async function toggle() {
    setBusy(true);
    try {
      if (followed) await unfollow(followed.id);
      else await follow(card.player, card.sport as Sport);
      setFollowed((await listFollowed()).find((f) => isPlayer(card, f)) ?? null);
    } catch (e) {
      Alert.alert("Couldn't change your watchlist", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable onPress={toggle} disabled={busy || followed === undefined} hitSlop={10} style={[s.round, busy && { opacity: 0.5 }]}
      accessibilityRole="button" accessibilityState={{ selected: !!followed }}
      accessibilityLabel={followed ? `Unfollow ${card.player}` : `Follow ${card.player}`}>
      <Icon name={followed ? 'star.fill' : 'star'} size={17} weight="semibold" />
    </Pressable>
  );
}

const s = StyleSheet.create({
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.tile, alignItems: 'center', justifyContent: 'center' },
});
