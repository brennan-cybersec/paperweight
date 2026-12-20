// A card's recent completed sales for one grade, live from The Card API. Kept in its own
// outlined box, apart from my own info, with the source named. No median or estimate: just
// the sales, newest first. Tapping a sale opens its listing.
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { money, recentSales, type SalesResult } from '@/lib/collection';
import { color, radius, space, type } from '@/theme';

const shortDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const kind = (t: string | null) => (t === 'auction' ? 'Auction' : t === 'fixed_price' ? 'Buy It Now' : '');

export function RecentSales({ cardId, grade }: { cardId: string; grade: string }) {
  const [state, setState] = useState<{ key: string; result?: SalesResult; error?: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const key = `${cardId}|${grade}`;

  useEffect(() => {
    let live = true;
    recentSales(cardId, grade)
      .then((result) => live && setState({ key, result }))
      .catch((e) => live && setState({ key, error: e instanceof Error ? e.message : String(e) }));
    return () => { live = false; };
  }, [cardId, grade, key]);

  async function refresh() {
    setRefreshing(true);
    try { setState({ key, result: await recentSales(cardId, grade, true) }); }
    catch (e) { setState({ key, error: e instanceof Error ? e.message : String(e) }); }
    finally { setRefreshing(false); }
  }

  const current = state?.key === key ? state : null;
  const sales = current?.result?.sales ?? [];

  return (
    <View style={s.box}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={type.section}>Recent sales</Text>
          <Text style={type.caption}>{grade} · completed sales, last 30 days</Text>
        </View>
        <Pressable onPress={refresh} disabled={refreshing || !current} hitSlop={10} accessibilityRole="button" accessibilityLabel="Refresh sales">
          {refreshing ? <ActivityIndicator /> : <Icon name="arrow.clockwise" size={17} tint={color.textSecondary} />}
        </Pressable>
      </View>

      {!current ? (
        <ActivityIndicator style={{ marginVertical: space.lg }} />
      ) : current.error ? (
        <Text style={s.message}>{current.error}</Text>
      ) : sales.length === 0 ? (
        <Text style={s.message}>No completed sales found for this card at {grade} in the last 30 days.</Text>
      ) : (
        sales.map((sale, i) => (
          <Pressable key={sale.id} disabled={!sale.listing_url}
            onPress={() => sale.listing_url && WebBrowser.openBrowserAsync(sale.listing_url)}
            style={({ pressed }) => [s.row, i < sales.length - 1 && s.line, pressed && { opacity: 0.6 }]}
            accessibilityLabel={`${sale.price == null ? 'Best offer accepted, price not shown' : money(sale.price)}, ${shortDate(sale.sale_date)}, ${sale.platform}: ${sale.title}`}>
            <View style={s.thumb}>
              {!!sale.thumbnail_url && <Image source={{ uri: sale.thumbnail_url }} style={StyleSheet.absoluteFill} contentFit="cover" />}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.title} numberOfLines={2}>{sale.title}</Text>
              <Text style={type.caption}>
                {[shortDate(sale.sale_date), sale.platform, kind(sale.listing_type)].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={sale.price == null ? s.offer : s.price}>{sale.price == null ? 'Best offer' : money(sale.price)}</Text>
              {sale.price == null ? <Text style={type.tiny}>price not shown</Text>
                : !sale.price_confirmed && <Text style={type.tiny}>unconfirmed</Text>}
            </View>
          </Pressable>
        ))
      )}

      <Text style={s.source}>Sales from The Card API, matched by listing title: check that each one is your card.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: 1, borderColor: color.border, borderRadius: radius.md, padding: space.md, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  thumb: { width: 40, height: 52, borderRadius: 4, backgroundColor: color.tile, overflow: 'hidden' },
  title: { fontSize: 13, color: color.text },
  price: { fontSize: 16, fontWeight: '700', color: color.text },
  offer: { fontSize: 14, fontWeight: '600', color: color.textSecondary },
  message: { ...type.callout, paddingVertical: space.md },
  source: { ...type.caption, color: color.textMuted, marginTop: space.sm },
});
