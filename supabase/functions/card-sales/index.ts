// card-sales: a card's recent completed sales, live from The Card API (free plan).
// The free plan allows no stored copies, so sales are passed straight to the app and never
// written to the database. No median or estimate: the app shows the sales themselves.
// Each call is logged in api_calls (free, so cost 0) to keep an eye on the daily allowance.
//
// Request (POST, signed-in user):  { "card_id": "<uuid>", "grade": "Raw" | "PSA 10" | ... }
// Secret: CARD_API_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

const BASE = 'https://www.thecardapi.com/api/v1/market/sales';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Card = {
  sport: string; player: string; year: string; set_name: string; card_number: string;
  parallel: string; print_run: number | null;
};

type Sale = {
  id: string; platform: string; listing_type: string | null; title: string; sale_date: string;
  price: number | null; price_confirmed: boolean; currency: string; grade: string | null;
  grader: string | null; listing_url: string | null; thumbnail_url: string | null; print_run: number | null;
};

// words that mean a listing is something other than one copy of the card
const NOT_ONE_CARD = ['lot', 'lots', 'break', 'pick', 'choose', 'reprint', 'custom', 'digital'];
// parallel words: excluded when the card is the base version
const PARALLEL_WORDS = ['refractor', 'prizm', 'shimmer', 'holo', 'gold', 'silver', 'auto', 'autograph', 'patch', 'mojo', 'wave'];

const simple = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** The title search for one card: player, year and card number, minus lots (and parallels for a base card). */
function query(c: Card) {
  const name = simple(c.player).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
  const parts = [`"${name}"`, c.year.slice(0, 4)];
  const num = c.card_number.replace(/^#/, '').trim();
  if (num) parts.push(num.toLowerCase());
  const setWords = new Set(simple(c.set_name).split(' '));
  const exclude = [...NOT_ONE_CARD];
  if (/^base\b/i.test(c.parallel.trim())) exclude.push(...PARALLEL_WORDS.filter((w) => !setWords.has(w)));
  parts.push(`-(${exclude.join(',')})`);
  return parts.join(' ');
}

/** "Raw" → ungraded; "PSA 10" → grader PSA, grade 10. */
function gradeFilter(grade: string): Record<string, string> {
  const g = grade.trim();
  if (!g || /^raw$/i.test(g)) return { graded: 'false' };
  const m = g.match(/^([A-Za-z]+)\s*([\d.]+)/);
  return m ? { grader: m[1].toUpperCase(), grade: m[2] } : { graded: 'true' };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await asUser.auth.getUser(authHeader.replace(/^Bearer /, ''));
  if (userError || !userData.user) return json({ error: 'Sign in first.' }, 401);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let body: { card_id?: string; grade?: string };
  try { body = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  if (!body.card_id) return json({ error: 'Send card_id.' }, 400);

  const key = Deno.env.get('CARD_API_KEY');
  if (!key) return json({ error: 'Recent sales are off: CARD_API_KEY is not set in Supabase.' }, 503);

  const { data: card, error: cardError } = await asUser.from('cards')
    .select('sport, player, year, set_name, card_number, parallel, print_run').eq('id', body.card_id).single();
  if (cardError || !card) return json({ error: 'Card not found.' }, 404);

  const grade = body.grade?.trim() || 'Raw';
  const q = query(card as Card);
  const params = new URLSearchParams({ q, category: 'sports', limit: '25', sort: 'date_desc', ...gradeFilter(grade) });
  if (card.print_run) { params.set('print_run_min', String(card.print_run)); params.set('print_run_max', String(card.print_run)); }

  const t0 = performance.now();
  let status = 0;
  let error: string | undefined;
  let sales: Sale[] = [];
  let remaining: string | null = null;
  try {
    const res = await fetch(`${BASE}?${params}`, { headers: { 'x-market-api-key': key } });
    status = res.status;
    remaining = res.headers.get('X-RateLimit-Remaining');
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      error = (payload && (payload.detail || payload.error || payload.message)) || `HTTP ${res.status}`;
    } else {
      sales = (payload?.data ?? []).map((s: Sale) => ({
        id: s.id, platform: s.platform, listing_type: s.listing_type, title: s.title, sale_date: s.sale_date,
        price: s.price, price_confirmed: s.price_confirmed, currency: s.currency, grade: s.grade, grader: s.grader,
        listing_url: s.listing_url, thumbnail_url: s.thumbnail_url, print_run: s.print_run,
      }));
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const ms = Math.round(performance.now() - t0);

  await admin.from('api_calls').insert({
    user_id: userData.user.id, service: 'card_api', endpoint: 'GET /market/sales', status, ms,
    cost_usd: 0, live: true, error: error ?? null,
  });

  if (error) {
    const friendly = status === 429 ? "Today's free sales lookups are used up. They reset at 7pm Eastern (midnight UTC)."
      : status === 401 ? 'The Card API key was refused. Check CARD_API_KEY in Supabase.' : error;
    return json({ error: friendly }, status === 429 ? 429 : 502);
  }
  return json({ sales, query: q, grade, remaining, source: 'The Card API' });
});
