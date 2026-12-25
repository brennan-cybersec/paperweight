// A card's market, live from The Card API, in its own outlined box apart from my own info:
// price by grade (like SportsCardsPro: the middle sale price of its recent sales for each grade,
// with how many sales it's based on), then the sales for the grade I tap, newest first.
// One lookup per card; nothing is stored.
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { cardSales, type GradePrice, money, priceByGrade, type SalesResult } from '@/lib/collection';
import { color, radius, space, type } from '@/theme';

const shortDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const kind = (t: string | null) => (t === 'auction' ? 'Auction' : t === 'fixed_price' ? 'Buy It Now' : '');

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What a grade's row says: the typical price, or the one or two prices it has. */
function priceText(g: GradePrice) {
  if (g.typical != null) return money(g.typical);
  if (g.priced.length) return g.priced.map((p) => money(p)).join(' · ');
  return '—';
}

/** myGrade: my copy's grade, tagged "Yours". firstGrade: a grade to open on and list first (listing check). */
export function CardMarket({ cardId, myGrade, firstGrade }: { cardId: string; myGrade?: string; firstGrade?: string }) {
  const [state, setState] = useState<{ cardId: string; result?: SalesResult; error?: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    cardSales(cardId)
      .then((result) => live && setState({ cardId, result }))
      .catch((e) => live && setState({ cardId, error: e instanceof Error ? e.message : String(e) }));
    return () => { live = false; };
  }, [cardId]);

  async function refresh() {
    setRefreshing(true);
    try { setState({ cardId, result: await cardSales(cardId, true) }); }
    catch (e) { setState({ cardId, error: e instanceof Error ? e.message : String(e) }); }
    finally { setRefreshing(false); }
  }

  const current = state?.cardId === cardId ? state : null;
  const grades = current?.result ? priceByGrade(current.result.sales) : [];
  // my copy's grade, and the grade I'm checking, always get a row, even with no sales
  for (const want of [myGrade, firstGrade]) {
    if (current?.result && want && !grades.some((g) => g.grade === want)) {
      grades.push({ grade: want, sales: [], priced: [], typical: null });
    }
  }
  if (firstGrade) grades.sort((a, b) => Number(b.grade === firstGrade) - Number(a.grade === firstGrade));
  const since = current?.result?.sales.reduce<string | null>((d, x) => (!d || x.sale_date < d ? x.sale_date : d), null);
  const shown = picked ?? firstGrade ?? myGrade ?? grades[0]?.grade ?? 'Raw';
  const selected = grades.find((g) => g.grade === shown);

  return (
    <View style={s.box}>
      <View style={s.head}>
        <View style={{ flex: 1 }}>
          <Text style={type.section}>Price by grade</Text>
          <Text style={type.caption}>{since ? `Completed sales since ${shortDate(since)}` : 'Completed sales'}</Text>
        </View>
        <Pressable onPress={refresh} disabled={refreshing || !current} hitSlop={10} accessibilityRole="button" accessibilityLabel="Refresh sales">
          {refreshing ? <ActivityIndicator /> : <Icon name="arrow.clockwise" size={17} tint={color.textSecondary} />}
        </Pressable>
      </View>

      {!current ? (
        <ActivityIndicator style={{ marginVertical: space.lg }} />
      ) : current.error ? (
        <Text style={s.message}>{current.error}</Text>
      ) : grades.every((g) => !g.sales.length) && !myGrade && !firstGrade ? (
        <Text style={s.message}>No recent completed sales of this card.</Text>
      ) : (
        <>
          <View style={s.table}>
            {grades.map((g, i) => {
              const on = g.grade === shown;
              return (
                <Pressable key={g.grade} onPress={() => setPicked(g.grade)}
                  style={({ pressed }) => [s.gradeRow, i < grades.length - 1 && s.line, on && s.gradeOn, pressed && !on && { opacity: 0.6 }]}
                  accessibilityRole="button" accessibilityState={{ selected: on }}
                  accessibilityLabel={`${g.grade}: ${g.typical != null ? `typical ${money(g.typical)}` : priceText(g)}, ${plural(g.sales.length, 'sale')}`}>
                  <View style={s.gradeName}>
                    <Text style={s.gradeText}>{g.grade}</Text>
                    {g.grade === myGrade && <Text style={s.mine}>Yours</Text>}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={g.typical != null ? s.typical : s.fewPrices} numberOfLines={1}>{priceText(g)}</Text>
                    <Text style={type.caption}>{g.sales.length ? plural(g.sales.length, 'sale') : 'No sales'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.howTo}>The typical price is the middle sale. Grades with only one or two sales show those prices. Tap a grade to see its sales.</Text>

          <Text style={[type.headline, { marginTop: space.md }]}>{shown} sales</Text>
          {!selected || selected.sales.length === 0 ? (
            <Text style={s.message}>No recent completed sales of this card at {shown}.</Text>
          ) : selected.sales.map((sale, i) => (
            <Pressable key={sale.id} disabled={!sale.listing_url}
              onPress={() => sale.listing_url && WebBrowser.openBrowserAsync(sale.listing_url)}
              style={({ pressed }) => [s.row, i < selected.sales.length - 1 && s.line, pressed && { opacity: 0.6 }]}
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
          ))}
        </>
      )}

      <Text style={s.source}>Sales from The Card API, matched by listing title: check that each one is your card.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderWidth: 1, borderColor: color.border, borderRadius: radius.md, padding: space.md, gap: space.xs },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: space.xs },
  table: { backgroundColor: color.tile, borderRadius: radius.sm, overflow: 'hidden' },
  gradeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 10 },
  gradeOn: { backgroundColor: color.tilePressed },
  gradeName: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  gradeText: { fontSize: 16, fontWeight: '700', color: color.text },
  mine: {
    fontSize: 10, fontWeight: '800', color: color.onInk, backgroundColor: color.ink,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden',
  },
  typical: { fontSize: 17, fontWeight: '800', color: color.text },
  fewPrices: { fontSize: 15, fontWeight: '600', color: color.text, maxWidth: 200 },
  howTo: { ...type.caption, color: color.textMuted, marginTop: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: color.line },
  thumb: { width: 40, height: 52, borderRadius: 4, backgroundColor: color.tile, overflow: 'hidden' },
  title: { fontSize: 13, color: color.text },
  price: { fontSize: 16, fontWeight: '700', color: color.text },
  offer: { fontSize: 14, fontWeight: '600', color: color.textSecondary },
  message: { ...type.callout, paddingVertical: space.md },
  source: { ...type.caption, color: color.textMuted, marginTop: space.sm },
});
