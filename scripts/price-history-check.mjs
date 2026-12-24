// Checks the weekly price maths in supabase/functions/price-snapshots/weeks.ts.
//   node scripts/price-history-check.mjs          made-up sales, no calls
//   node scripts/price-history-check.mjs --live   also the Dart PSA 9, live (free lookup, nothing saved)
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { gradeLabel, keepSale, searchParams } from '../supabase/functions/card-sales/query.ts';
import { addDays, firstWeek, middle, monday, weeklyPrices, WINDOW_DAYS } from '../supabase/functions/price-snapshots/weeks.ts';

assert.equal(monday('2026-12-20'), '2026-12-14'); // a Sunday belongs to the Monday before
assert.equal(monday('2026-12-21'), '2026-12-21');
assert.equal(monday('2027-01-01'), '2026-12-28');
assert.equal(middle([9, 1, 5]), 5);
assert.equal(middle([10, 20, 1, 100]), 15);

const sale = (sale_date, price, currency = 'USD') => ({ sale_date, price, currency });
const today = '2026-12-22';
const three = [sale('2026-12-01', 10), sale('2026-12-08', 20), sale('2026-12-15', 60)];
assert.deepEqual(weeklyPrices(three, '2026-11-30', today), [
  { week: '2026-12-14', typical_price: 20, sale_count: 3 }, // the third sale lands here
  { week: '2026-12-21', typical_price: 20, sale_count: 3 },
]);
// no price, other currencies and future sales don't count; this week is still recorded as checked
assert.deepEqual(weeklyPrices([...three.slice(0, 2), sale('2026-12-15', null), sale('2026-12-15', 9, 'JPY'), sale('2026-12-23', 5)], '2026-12-21', today),
  [{ week: '2026-12-21', typical_price: null, sale_count: 2 }]);
// the window is exactly 90 days, counting today
const edge = addDays(today, -(WINDOW_DAYS - 1));
assert.equal(weeklyPrices([sale(edge, 1), sale(edge, 1), sale(edge, 1)], today, today)[0].sale_count, 3);
assert.equal(weeklyPrices([sale(addDays(edge, -1), 1)], today, today)[0].sale_count, 0);
// carry on from the last stored week; never further back than 26 weeks
assert.equal(firstWeek(today, '2026-12-14'), '2026-12-14');
assert.equal(firstWeek(today, null), '2026-06-29');
assert.equal(firstWeek(today, '2025-01-06'), '2026-06-29');
console.log('week maths: ok');

if (process.argv.includes('--live')) {
  const key = fs.readFileSync(new URL('../supabase/functions/.env', import.meta.url), 'utf8').match(/^CARD_API_KEY=["']?([^"'\s]+)/m)?.[1];
  if (!key) throw new Error('CARD_API_KEY is missing from supabase/functions/.env');
  const card = { player: 'Jaxson Dart', year: '2025', set_name: 'Panini Select', card_number: '93', parallel: 'Concourse Pink Shock', print_run: null };
  const now = new Date().toISOString().slice(0, 10);
  const from = firstWeek(now, null);
  for (const grade of ['PSA 9', 'Raw']) {
    const params = searchParams(card, grade, 500);
    params.set('date_from', addDays(from, -WINDOW_DAYS));
    const ask = () => fetch(`https://www.thecardapi.com/api/v1/market/sales?${params}`, { headers: { 'x-market-api-key': key } });
    let res = await ask();
    if (res.status >= 500) { await new Promise((done) => setTimeout(done, 1500)); res = await ask(); }
    if (!res.ok) throw new Error(`The Card API answered ${res.status}`);
    const sales = (await res.json()).data.filter((s) => keepSale(card, s) && gradeLabel(s) === grade);
    console.log(`Jaxson Dart ${grade}: ${sales.length} sales, daily limit ${res.headers.get('X-RateLimit-Limit')}`);
    for (const w of weeklyPrices(sales, from, now)) console.log(`  ${w.week}  ${w.typical_price == null ? 'no price' : `$${w.typical_price}`}  (${w.sale_count} sales)`);
  }
}
