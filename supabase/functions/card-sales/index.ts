// card-sales: a card's recent completed sales in every grade, live from The Card API (free plan).
// One lookup per card: the app works out price by grade and lists the sales for a grade from it.
// The free plan allows no stored copies, so sales go straight to the app and are never written
// to the database. Each call is logged in api_calls (free, so cost 0) to watch the daily allowance.
//
// Request (POST, signed-in user):  { "card_id": "<uuid>" }
// Secret: CARD_API_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

import { gradeLabel, keepSale, searchParams } from './query.ts';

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
  grade_label?: string | null;
};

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

  // two lookups, so a busy card's raw sales can't push its graded ones out: up to 50 of each
  const lookups = ['Raw', 'Graded'].map((g) => searchParams(card as Card, g, 50));
  const q = lookups[0].get('q');

  let status = 0;
  let error: string | undefined;
  let sales: Sale[] = [];
  let remaining: string | null = null;
  await Promise.all(lookups.map(async (params) => {
    const t0 = performance.now();
    let callStatus = 0;
    let callError: string | undefined;
    try {
      const res = await fetch(`${BASE}?${params}`, { headers: { 'x-market-api-key': key } });
      callStatus = res.status;
      remaining = res.headers.get('X-RateLimit-Remaining') ?? remaining;
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        callError = (payload && (payload.detail || payload.error || payload.message)) || `HTTP ${res.status}`;
      } else {
        sales.push(...(payload?.data ?? []).map((s: Sale) => ({
          id: s.id, platform: s.platform, listing_type: s.listing_type, title: s.title, sale_date: s.sale_date,
          price: s.price, price_confirmed: s.price_confirmed, currency: s.currency, grade: s.grade, grader: s.grader,
          listing_url: s.listing_url, thumbnail_url: s.thumbnail_url, print_run: s.print_run,
        })).filter((s: Sale) => keepSale(card as Card, s))
          .map((s: Sale) => ({ ...s, grade_label: gradeLabel(s) }))
          .filter((s: Sale) => s.grade_label));
      }
    } catch (e) {
      callError = e instanceof Error ? e.message : String(e);
    }
    if (callError && !error) { error = callError; status = callStatus; }
    if (!callError && !status) status = callStatus;
    await admin.from('api_calls').insert({
      user_id: userData.user.id, service: 'card_api', endpoint: `GET /market/sales (${params.get('graded') === 'true' ? 'graded' : 'raw'})`,
      status: callStatus, ms: Math.round(performance.now() - t0), cost_usd: 0, live: true, error: callError ?? null,
    });
  }));
  sales = [...new Map(sales.map((s) => [s.id, s])).values()].sort((a, b) => b.sale_date.localeCompare(a.sale_date));

  if (error) {
    const friendly = status === 429 ? "Today's free sales lookups are used up. They reset at 7pm Eastern (midnight UTC)."
      : status === 401 ? 'The Card API key was refused. Check CARD_API_KEY in Supabase.' : error;
    return json({ error: friendly }, status === 429 ? 429 : 502);
  }
  return json({ sales, query: q, remaining, source: 'The Card API' });
});
