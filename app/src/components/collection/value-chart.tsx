// A line chart of weekly values, like the eBay price index chart in my Mobbin collection: a clean
// line over light gridlines, dollar labels on the right, months underneath. Each stretch of line is
// a thin view turned to its angle, so it needs no chart library or new build.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Point } from '@/lib/portfolio';
import { color, type } from '@/theme';

const HEIGHT = 150;
const LABELS = 52; // room for the dollar labels
const LINE = 2.5;
const STEPS = 3;

const label = (n: number, range: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: range < 5 ? 2 : 0, maximumFractionDigits: range < 5 ? 2 : 0 })}`;
const day = (week: string) => new Date(`${week}T12:00:00`);
const dateText = (week: string) => day(week).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function ValueChart({ points }: { points: Point[] }) {
  const [width, setWidth] = useState(0);
  const plotW = Math.max(0, width - LABELS);
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.12 || Math.max(1, hi * 0.05); // a flat line sits in the middle
  const min = Math.max(0, lo - pad);
  const range = hi + pad - min;

  const x = (i: number) => (points.length > 1 ? (i / (points.length - 1)) * (plotW - LINE * 2) + LINE : plotW / 2);
  const y = (v: number) => HEIGHT - ((v - min) / range) * HEIGHT;
  const at = points.map((p, i) => ({ x: x(i), y: y(p.value) }));
  const last = at[at.length - 1];

  return (
    <View accessible accessibilityRole="image"
      accessibilityLabel={`Value from ${dateText(points[0].week)}, ${label(points[0].value, 0)}, to now, ${label(points[points.length - 1].value, 0)}`}>
      <View style={{ height: HEIGHT }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {Array.from({ length: STEPS + 1 }, (_, i) => {
          const v = min + (range * i) / STEPS;
          return (
            <View key={i} style={[s.grid, { top: y(v) }]}>
              <View style={s.gridLine} />
              <Text style={s.gridLabel} numberOfLines={1}>{label(v, range)}</Text>
            </View>
          );
        })}
        {plotW > 0 && at.slice(1).map((b, i) => {
          const a = at[i];
          const length = Math.hypot(b.x - a.x, b.y - a.y);
          return (
            <View key={points[i + 1].week} style={[s.line, {
              width: length + LINE, // rounded ends overlap, so corners have no gaps
              left: (a.x + b.x) / 2 - (length + LINE) / 2,
              top: (a.y + b.y) / 2 - LINE / 2,
              transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }],
            }]} />
          );
        })}
        {plotW > 0 && <View style={[s.dot, { left: last.x - 5, top: last.y - 5 }]} />}
      </View>
      <View style={[s.dates, { marginRight: LABELS }]}>
        <Text style={type.caption}>{dateText(points[0].week)}</Text>
        {points.length > 1 && <Text style={type.caption}>This week</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { position: 'absolute', left: 0, right: 0, height: 0, flexDirection: 'row', alignItems: 'center' },
  gridLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: color.border },
  gridLabel: { width: LABELS, textAlign: 'right', fontSize: 11, lineHeight: 14, marginVertical: -7, color: color.textMuted },
  line: { position: 'absolute', height: LINE, borderRadius: LINE / 2, backgroundColor: color.ink },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: color.ink },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
});
