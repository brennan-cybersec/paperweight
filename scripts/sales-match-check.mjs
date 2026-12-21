// Checks how well card-sales finds each test card's recent sales by listing title.
// For each card in `cards` (or only those named), it runs the same search the app runs and prints
// the search, how many sales came back, and the first few titles, so I can see wrong matches.
// Nothing is saved (The Card API's free plan allows no stored copies).
//
// Usage: node scripts/sales-match-check.mjs [grade] [player ...]
//   grade defaults to Raw; Graded prints price by grade for graded sales (the app also does a Raw lookup). Reads CARD_API_KEY from supabase/functions/.env and the card list from
//   Supabase through the CLI. Uses up to 15 sales rows a card from the free plan's 2,000 a day.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { gradeLabel, keepSale, searchParams } from '../supabase/functions/card-sales/query.ts';

const [grade = 'Raw', ...players] = process.argv.slice(2);
const env = readFileSync(new URL('../supabase/functions/.env', import.meta.url), 'utf8');
const key = env.match(/^CARD_API_KEY=(.+)$/m)?.[1].trim().replace(/^["']|["']$/g, '');
if (!key) throw new Error('CARD_API_KEY is missing from supabase/functions/.env');

const out = execFileSync('supabase', ['db', 'query', '--remote', '--read-only', '-o', 'json',
  'select player, year, set_name, card_number, parallel, print_run from cards order by player'],
{ encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const json = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
let cards = JSON.parse(json.slice(0, json.indexOf('\n}') + 2)).rows;
if (players.length) cards = cards.filter((c) => players.some((p) => c.player.toLowerCase().includes(p.toLowerCase())));

let found = 0;
for (const c of cards) {
  const params = searchParams(c, grade, /^(any|graded)$/i.test(grade) ? 50 : 15);
  const res = await fetch(`https://www.thecardapi.com/api/v1/market/sales?${params}`, { headers: { 'x-market-api-key': key } });
  const body = await res.json().catch(() => ({}));
  const all = body.data ?? [];
  const sales = all.filter((s) => keepSale(c, s));
  const total = body.pagination?.total ?? all.length;
  if (sales.length) found++;
  console.log(`\n${c.player} · ${c.year} ${c.set_name} #${c.card_number} · ${c.parallel}${c.print_run ? ` /${c.print_run}` : ''}`);
  console.log(`  search: ${params.get('q')}${c.print_run ? ` (print run ${c.print_run})` : ''}  →  ${res.ok ? `${total} found, ${sales.length} of the first ${all.length} kept` : `HTTP ${res.status} ${body.detail ?? body.error ?? ''}`}`);
  if (/^(any|graded)$/i.test(grade)) {
    const by = new Map();
    for (const s of sales) { const g = gradeLabel(s); if (g) by.set(g, [...(by.get(g) ?? []), s]); }
    for (const [g, list] of by) {
      const p = list.map((s) => s.price).filter((x) => x != null).sort((a, b) => a - b);
      const m = Math.floor(p.length / 2);
      const typical = p.length < 3 ? null : p.length % 2 ? p[m] : (p[m - 1] + p[m]) / 2;
      console.log(`    ${g.padEnd(8)} ${typical != null ? `typical $${typical}` : `prices ${p.map((x) => `$${x}`).join(', ') || '—'}`}  (${list.length} sales)`);
    }
  } else {
    for (const s of sales.slice(0, 3)) console.log(`    ${s.sale_date}  ${s.price == null ? 'hidden' : `$${s.price}`}  ${s.title}`);
  }
  await new Promise((r) => setTimeout(r, 600));
}
console.log(`\n${found} of ${cards.length} cards have ${grade} sales in the last 30 days.`);
