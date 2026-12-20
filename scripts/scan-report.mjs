// Step 5 check: how many of my 26 test cards matched on the first try when scanned in the app.
//
// Run from the repo root after scanning the cards on the phone:
//   node scripts/scan-report.mjs 2026-12-20T15:00:00Z
// The time is when the test started; only confirmed, live scans after it count (the latest per card).
//
// "First try": what Claude read (player, year, set, card number) matched the card I confirmed,
// with no edits (the app's matching rule), and that card is the right one in test-cards/answers.csv. Parallels are always
// confirmed with a chip, so they're counted separately, like in step 2.
// Reads the database with the Supabase CLI (read-only). Prints numbers only, no keys.
// INCLUDE_REPLAYS=1 also counts free dev-mode replays, to check this script itself.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const since = process.argv[2];
if (!since || Number.isNaN(Date.parse(since))) {
  console.error('Give the time the test started, like: node scripts/scan-report.mjs 2026-12-20T15:00:00Z');
  process.exit(1);
}

// --- answer key ---
const [head, ...lines] = readFileSync('test-cards/answers.csv', 'utf8').trim().split('\n').map((l) => l.split(','));
const answers = lines.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9/ -]/g, ' ').replace(/\s+/g, ' ').trim();
const name = (x) => norm(x).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
const num = (s) => norm(s).replace(/^#/, '').replace(/[\s-]/g, '').replace(/^0+(?=\d)/, '');
const same = (a, b) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

// --- scans from the database (read-only) ---
const sql = `
  select s.id, s.created_at, s.model, s.confidence, s.result,
         c.player, c.year, c.set_name, c.card_number, c.parallel,
         (select coalesce(sum(a.cost_usd), 0) from public.api_calls a where a.scan_id = s.id) as cost,
         (select bool_or(a.live) from public.api_calls a where a.scan_id = s.id) as live
  from public.scans s join public.cards c on c.id = s.card_id
  where s.confirmed and s.created_at >= '${new Date(since).toISOString()}'
  order by s.created_at`;
const out = execFileSync('supabase', ['db', 'query', '--remote', '--read-only', sql, '-o', 'json'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const rows = JSON.parse(out).rows.filter((r) => r.live || process.env.INCLUDE_REPLAYS === '1'); // replays: dev check of this script only

// latest scan of each test card
const byCard = new Map();
for (const r of rows) {
  const a = answers.find((x) => name(x.player) === name(r.player) && num(x.card_number) === num(r.card_number));
  if (a) byCard.set(a.number, { a, r });
}

let first = 0, rightCard = 0, parallelFirst = 0, cost = 0, opus = 0;
const misses = [];
for (const { a, r } of [...byCard.values()].sort((x, y) => x.a.number.localeCompare(y.a.number))) {
  const read = typeof r.result === 'string' ? JSON.parse(r.result) : r.result;
  const confirmedIsAnswer = name(r.player) === name(a.player) && r.year.slice(0, 4) === a.year.slice(0, 4) && num(r.card_number) === num(a.card_number);
  // the app's own matching rule (app/src/lib/scan.ts): accents, "Jr." and number format don't count
  const readIsConfirmed = name(read.player) === name(r.player) && same(read.year, r.year) && same(read.set, r.set_name) && num(read.card_number) === num(r.card_number);
  const ok = confirmedIsAnswer && readIsConfirmed;
  if (ok) first++;
  if (confirmedIsAnswer) rightCard++;
  if (same(read.parallel.replace(/\bRC\b/gi, '').replace(/[,\s]+$/, ''), r.parallel)) parallelFirst++;
  cost += Number(r.cost);
  if (r.model.includes('opus')) opus++;
  if (!ok) misses.push(`  ${a.number} ${a.player}: read "${read.player}, ${read.year}, ${read.set}, #${read.card_number}" (${read.confidence}); saved as "${r.player}, ${r.year}, ${r.set_name}, #${r.card_number}"`);
}

const scanned = byCard.size;
console.log(`Test cards scanned live since ${since}: ${scanned}/26`);
console.log(`Matched on the first try: ${first}/${scanned}  (Done when: 24 of 26)`);
console.log(`Saved as the right card: ${rightCard}/${scanned}`);
console.log(`Parallel right on the first try (before the chip): ${parallelFirst}/${scanned}`);
console.log(`Opus needed: ${opus}   Total cost: $${cost.toFixed(4)}`);
if (misses.length) console.log(`Not on the first try:\n${misses.join('\n')}`);
const missing = answers.filter((a) => !byCard.has(a.number)).map((a) => `${a.number} ${a.player}`);
if (missing.length) console.log(`Not scanned yet: ${missing.join(', ')}`);
