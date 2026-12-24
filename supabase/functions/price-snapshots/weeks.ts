// The weekly typical price: the middle sale price of the 90 days up to each week's end, when at
// least 3 of those sales have a price. Only these prices are stored, never the sales themselves.
// Dates are plain YYYY-MM-DD strings in UTC. Tested by scripts/price-history-check.mjs.

export type PricedSale = { sale_date: string; price: number | null; currency?: string | null };
export type Week = { week: string; typical_price: number | null; sale_count: number };

export const WINDOW_DAYS = 90;
export const MIN_SALES = 3;
export const BACKFILL_WEEKS = 26;

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(Date.parse(`${d}T00:00:00Z`) + n * DAY);

/** The Monday of a date's week. */
export function monday(d: string) {
  const day = new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 is Sunday
  return addDays(d, -((day + 6) % 7));
}

export function middle(prices: number[]) {
  const p = [...prices].sort((a, b) => a - b);
  const mid = Math.floor(p.length / 2);
  return p.length % 2 ? p[mid] : Math.round(((p[mid - 1] + p[mid]) / 2) * 100) / 100;
}

/** The first week to work out: the last stored one (it may have been part way through), or the
 *  full look-back when nothing is stored yet. Older weeks are never rewritten, because a smaller
 *  plan can't see all of their sales any more. */
export const firstWeek = (today: string, lastStored: string | null) => {
  const oldest = addDays(monday(today), -7 * (BACKFILL_WEEKS - 1));
  return lastStored && lastStored > oldest ? lastStored : oldest;
};

/** One row per week from `from` to this week. Weeks without enough sales are left out, except
 *  this week, which is kept with no price so the app knows it was checked. */
export function weeklyPrices(sales: PricedSale[], from: string, today: string): Week[] {
  const priced = sales.filter((s) => s.price != null && s.price > 0 && (s.currency ?? 'USD') === 'USD');
  const thisWeek = monday(today);
  const out: Week[] = [];
  for (let week = monday(from); week <= thisWeek; week = addDays(week, 7)) {
    const sunday = addDays(week, 6);
    const end = sunday < today ? sunday : today;
    const start = addDays(end, -(WINDOW_DAYS - 1));
    const inWindow = priced.filter((s) => s.sale_date.slice(0, 10) >= start && s.sale_date.slice(0, 10) <= end);
    const enough = inWindow.length >= MIN_SALES;
    if (enough || week === thisWeek) {
      out.push({ week, typical_price: enough ? middle(inWindow.map((s) => s.price!)) : null, sale_count: inWindow.length });
    }
  }
  return out;
}
