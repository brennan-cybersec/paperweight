// price-snapshots: saves the weekly typical price of every card and grade someone owns, so the
// portfolio has a value and a history. Sales are read from The Card API, turned into one price a
// week (weeks.ts) and dropped: individual sales are never stored or logged.
//
// Storing needs a paid plan or the trial. The Free plan's terms forbid it, so when the key is on
// Free (2,000 sales a day) this stores nothing and says so.
//
// Request (POST), either:
//   a signed-in user:                     checks the cards they own
//   header x-job-secret (the weekly job): checks every owned card
// It does its own sign-in check (verify_jwt is off in config.jsonc, because the job has no user).
// A card and grade checked in the last day is skipped. Secret: CARD_API_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

import { type CardForQuery, gradeLabel, keepSale, searchParams } from '../card-sales/query.ts';
import { addDays, firstWeek, type PricedSale, weeklyPrices, WINDOW_DAYS } from './weeks.ts';

const BASE = 'https://www.thecardapi.com/api/v1/market/sales';
const FREE_DAILY_ROWS = 2000;
const FRESH_MS = 20 * 60 * 60 * 1000;
const MAX_CHECKS = 40; // card and grade pairs per call, to stay inside the function's time limit
const AT_ONCE = 4;
const PAGE = 500;
const MAX_PAGES = 4;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Pair = { card_id: string; grade: string; card: CardForQuery };

/** A problem that affects every card, so there's no point trying the rest. */
class StopError extends Error {}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // who's asking: the weekly job, or a signed-in user
  let userId: string | null = null;
  const jobSecret = req.headers.get('x-job-secret');
  if (jobSecret) {
    const { data: ok } = await admin.rpc('is_job_secret', { given: jobSecret });
    if (ok !== true) return json({ error: 'Not allowed.' }, 401);
  } else {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    if (!token) return json({ error: 'Sign in first.' }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: 'Sign in first.' }, 401);
    userId = data.user.id;
  }

  const key = Deno.env.get('CARD_API_KEY');
  if (!key) return json({ error: 'Prices are off: CARD_API_KEY is not set in Supabase.' }, 503);

  let owned = admin.from('my_cards')
    .select('card_id, grade, card:cards(player, year, set_name, card_number, parallel, print_run)');
  if (userId) owned = owned.eq('user_id', userId);
  const { data: rows, error: ownedError } = await owned;
  if (ownedError) return json({ error: ownedError.message }, 500);
  const pairs = [...new Map((rows as unknown as Pair[]).map((r) => [`${r.card_id}|${r.grade}`, r])).values()];

  const today = new Date().toISOString().slice(0, 10);
  const result = { updated: 0, skipped: 0, waiting: 0, errors: [] as string[] };
  const due: { pair: Pair; lastWeek: string | null }[] = [];
  for (const pair of pairs) {
    const { data: last, error } = await admin.from('price_snapshots').select('week, fetched_at')
      .eq('card_id', pair.card_id).eq('grade', pair.grade).eq('source', 'card_api')
      .order('week', { ascending: false }).limit(1).maybeSingle();
    if (error) return json({ error: error.message }, 500);
    if (last && Date.now() - Date.parse(last.fetched_at) < FRESH_MS) result.skipped++;
    else due.push({ pair, lastWeek: last?.week ?? null });
  }
  result.waiting = Math.max(0, due.length - MAX_CHECKS);
  const queue = due.slice(0, MAX_CHECKS);

  async function salesFor(pair: Pair, from: string): Promise<PricedSale[]> {
    const kept: PricedSale[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_PAGES; page++) {
      const params = searchParams(pair.card, pair.grade, PAGE);
      params.set('date_from', from);
      if (cursor) params.set('cursor', cursor);
      const t0 = performance.now();
      let status = 0;
      let message: string | null = null;
      try {
        const ask = () => fetch(`${BASE}?${params}`, { headers: { 'x-market-api-key': key! } });
        let res = await ask();
        if (res.status >= 500) { // it sometimes has a brief 503: wait a moment and try once more
          await res.body?.cancel();
          await new Promise((done) => setTimeout(done, 1500));
          res = await ask();
        }
        status = res.status;
        const payload = await res.json().catch(() => null);
        if (status === 401) throw new StopError('The Card API key was refused.');
        if (status === 429) throw new StopError("Today's sales lookups are used up.");
        if (!res.ok || !payload) throw new Error(`The Card API answered ${status}`);
        const allowance = Number(res.headers.get('X-RateLimit-Limit'));
        if (!allowance) throw new StopError("Couldn't tell which Card API plan the key is on, so nothing was stored.");
        if (allowance <= FREE_DAILY_ROWS) throw new StopError("The Card API key is on the Free plan, which doesn't allow storing prices.");
        for (const s of payload.data ?? []) {
          if (keepSale(pair.card, s) && gradeLabel(s) === pair.grade) {
            kept.push({ sale_date: s.sale_date, price: s.price, currency: s.currency });
          }
        }
        cursor = payload.pagination?.next_cursor ?? null;
      } catch (e) {
        message = e instanceof Error ? e.message : String(e);
        throw e;
      } finally {
        await admin.from('api_calls').insert({
          user_id: userId, service: 'card_api', endpoint: 'GET /market/sales (price history)',
          status, ms: Math.round(performance.now() - t0), cost_usd: 0, live: true, error: message,
        });
      }
      if (!cursor) break;
    }
    return kept;
  }

  let stopped: string | null = null;
  async function worker() {
    while (queue.length && !stopped) {
      const { pair, lastWeek } = queue.shift()!;
      try {
        const from = firstWeek(today, lastWeek);
        const sales = await salesFor(pair, addDays(from, -WINDOW_DAYS));
        const fetched_at = new Date().toISOString();
        const { error } = await admin.from('price_snapshots').upsert(
          weeklyPrices(sales, from, today).map((w) => ({ ...w, card_id: pair.card_id, grade: pair.grade, source: 'card_api', fetched_at })),
          { onConflict: 'card_id,grade,week,source' },
        );
        if (error) throw new Error(error.message);
        result.updated++;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (e instanceof StopError) stopped = message;
        else result.errors.push(`${pair.card.player} ${pair.grade}: ${message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return json({ ...result, stopped });
});
