// Step 8: what my collection is worth, worked out from my_cards and the weekly typical prices in
// price_snapshots (filled by the price-snapshots backend function from The Card API).
import type { MyCard } from './collection';
import { supabase } from './supabase';

export type Snapshot = { card_id: string; grade: string; week: string; typical_price: number | null; sale_count: number };
export type Point = { week: string; value: number };
export type Mover = { mine: MyCard; price: number; change: number; percent: number };
export type Portfolio = {
  value: number;          // cards with a price
  priced: number;         // how many copies have one
  unpriced: MyCard[];     // "No price yet"
  gain: number | null;    // value minus paid, over copies with both
  gainPercent: number | null;
  gainCards: number;
  points: Point[];        // oldest first
  movers: Mover[];        // biggest change first
};

const PAGE = 1000; // Supabase returns at most this many rows at a time
const MOVER_WEEKS = 4;

/** The weekly prices of the cards I own, oldest first. */
export async function listSnapshots(mine: MyCard[]): Promise<Snapshot[]> {
  const ids = [...new Set(mine.map((m) => m.card_id))];
  if (!ids.length) return [];
  const all: Snapshot[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('price_snapshots')
      .select('card_id, grade, week, typical_price, sale_count').in('card_id', ids).eq('source', 'card_api')
      .order('week').order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

export type RefreshResult = { updated: number; skipped: number; waiting: number; errors: string[]; stopped: string | null };

/** Ask the backend to check my cards' prices. Cards checked in the last day are skipped there. */
export async function refreshPrices(): Promise<RefreshResult> {
  const { data, error } = await supabase.functions.invoke('price-snapshots', { body: {} });
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? error.message);
  }
  return data as RefreshResult;
}

const addWeeks = (week: string, n: number) =>
  new Date(Date.parse(`${week}T00:00:00Z`) + n * 7 * 86_400_000).toISOString().slice(0, 10);
const cents = (n: number) => Math.round(n * 100) / 100;

/** The chart is the cards I own now, week by week, so buying a card isn't a jump in value. A card
 *  keeps its last price through weeks without one, and its first price before its history starts. */
export function buildPortfolio(mine: MyCard[], snapshots: Snapshot[]): Portfolio {
  const byCard = new Map<string, Point[]>();
  let lastWeek = '';
  for (const s of snapshots) {
    if (s.week > lastWeek) lastWeek = s.week;
    if (s.typical_price == null) continue;
    const k = `${s.card_id}|${s.grade}`;
    byCard.set(k, [...(byCard.get(k) ?? []), { week: s.week, value: s.typical_price }]);
  }
  for (const list of byCard.values()) list.sort((a, b) => a.week.localeCompare(b.week));

  const history = (m: MyCard) => byCard.get(`${m.card_id}|${m.grade}`);
  const priceAt = (list: Point[], week: string) => (list.findLast((p) => p.week <= week) ?? list[0]).value;

  const priced = mine.filter((m) => history(m));
  const current = (m: MyCard) => history(m)!.at(-1)!.value;
  const value = cents(priced.reduce((sum, m) => sum + current(m), 0));

  const both = priced.filter((m) => m.price_paid != null);
  const paid = both.reduce((sum, m) => sum + m.price_paid!, 0);
  const gain = both.length ? cents(both.reduce((sum, m) => sum + current(m), 0) - paid) : null;

  const points: Point[] = [];
  if (priced.length) {
    const first = priced.map((m) => history(m)![0].week).sort()[0];
    for (let w = first; w <= lastWeek; w = addWeeks(w, 1)) {
      points.push({ week: w, value: cents(priced.reduce((sum, m) => sum + priceAt(history(m)!, w), 0)) });
    }
  }

  // one row per card and grade, even when I own two copies
  const seen = new Set<string>();
  const movers: Mover[] = [];
  const before = lastWeek ? addWeeks(lastWeek, -MOVER_WEEKS) : '';
  for (const m of priced) {
    const k = `${m.card_id}|${m.grade}`;
    const list = history(m)!;
    if (seen.has(k) || list[0].week > before) continue;
    seen.add(k);
    const then = priceAt(list, before);
    const change = cents(current(m) - then);
    if (change !== 0) movers.push({ mine: m, price: current(m), change, percent: (change / then) * 100 });
  }
  movers.sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));

  return {
    value, priced: priced.length, unpriced: mine.filter((m) => !history(m)), gain,
    gainPercent: gain != null && paid > 0 ? (gain / paid) * 100 : null, gainCards: both.length,
    points, movers: movers.slice(0, 3),
  };
}

export const signedMoney = (n: number) => {
  const text = `$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
  return n > 0 ? `+${text}` : n < 0 ? `−${text}` : text;
};
export const signedPercent = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`;
