// Step 8: the portfolio at the top of the Collection tab: what my cards are worth, the gain on what
// I paid, a weekly chart and the biggest movers.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ChipRow } from '@/components/ui/chip';
import { money, type MyCard } from '@/lib/collection';
import { buildPortfolio, listSnapshots, refreshPrices, signedMoney, signedPercent, type Snapshot } from '@/lib/portfolio';
import { color, radius, space, type } from '@/theme';

import { ValueChart } from './value-chart';

type Range = '1m' | '3m' | 'all';
const RANGES = [{ value: '1m', label: '1M' }, { value: '3m', label: '3M' }, { value: 'all', label: '6M' }] as const;
const WEEKS: Record<Range, number> = { '1m': 5, '3m': 14, all: 27 };

const cards = (n: number) => `${n} card${n === 1 ? '' : 's'}`;

export function PortfolioSummary({ mine }: { mine: MyCard[] }) {
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);
  const [checking, setChecking] = useState(true);
  const [note, setNote] = useState('');
  const [range, setRange] = useState<Range>('all');

  // show what's stored right away, then check for newer prices and show those
  useEffect(() => {
    let live = true;
    (async () => {
      setChecking(true);
      try {
        const stored = await listSnapshots(mine);
        if (live) setSnapshots(stored);
        const r = await refreshPrices();
        const fresh = r.updated ? await listSnapshots(mine) : stored;
        if (!live) return;
        setSnapshots(fresh);
        setNote(r.stopped ? `Prices weren't updated. ${r.stopped}`
          : r.errors.length ? `Couldn't update ${cards(r.errors.length)}. It'll try again next time you open this tab.`
          : r.waiting ? `${cards(r.waiting)} still to check. Open this tab again to carry on.` : '');
      } catch (e) {
        if (live) setNote(`Prices weren't updated. ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        if (live) setChecking(false);
      }
    })();
    return () => { live = false; };
  }, [mine]);

  const p = useMemo(() => buildPortfolio(mine, snapshots ?? []), [mine, snapshots]);
  const points = p.points.slice(-WEEKS[range]);

  return (
    <View style={{ gap: space.md }}>
      <View>
        <View style={s.row}>
          <Text style={type.callout}>Collection value</Text>
          {checking && <ActivityIndicator size="small" />}
        </View>
        <Text style={type.largeTitle}>{p.priced ? money(p.value) : checking ? ' ' : 'No price yet'}</Text>
        {p.gain != null && (
          <Text style={s.gain}>
            {signedMoney(p.gain)}{p.gainPercent != null ? ` (${signedPercent(p.gainPercent)})` : ''}
            <Text style={s.gainNote}>
              {p.gainCards === mine.length ? ' on what you paid' : ` on the ${cards(p.gainCards)} with a price and what you paid`}
            </Text>
          </Text>
        )}
        {!checking && p.unpriced.length > 0 && (
          <Text style={type.caption}>
            {cards(p.unpriced.length)} not counted: fewer than 3 recent sales.
          </Text>
        )}
      </View>

      {points.length > 1 && (
        <>
          <ValueChart points={points} />
          <ChipRow options={RANGES} value={range} onChange={setRange} />
          <Text style={s.fine}>
            The cards you own now, week by week. Each price is the middle sale of the last 90 days. Before a card has a price, its first one is used. Sales from The Card API.
          </Text>
        </>
      )}

      {p.movers.length > 0 && (
        <View style={s.movers}>
          <Text style={type.section}>Top movers</Text>
          <Text style={type.caption}>Last 4 weeks</Text>
          {p.movers.map((m) => (
            <Pressable key={m.mine.id} accessibilityRole="button"
              accessibilityLabel={`${m.mine.card.player}, ${m.mine.grade}, ${money(m.price)}, ${signedMoney(m.change)} in 4 weeks`}
              onPress={() => router.push({ pathname: '/my-card/[id]', params: { id: m.mine.id } })}
              style={({ pressed }) => [s.mover, pressed && { opacity: 0.6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={type.headline} numberOfLines={1}>{m.mine.card.player}</Text>
                <Text style={type.caption} numberOfLines={1}>{m.mine.card.year} {m.mine.card.set_name} · {m.mine.grade}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={type.headline}>{money(m.price)}</Text>
                <Text style={type.caption}>{signedMoney(m.change)} ({signedPercent(m.percent)})</Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {!!note && <Text style={type.caption}>{note}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  gain: { fontSize: 16, fontWeight: '700', color: color.text },
  gainNote: { fontWeight: '400', color: color.textSecondary },
  fine: { fontSize: 11, lineHeight: 15, color: color.textMuted },
  movers: { backgroundColor: color.tile, borderRadius: radius.md, padding: space.md },
  mover: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md },
});
