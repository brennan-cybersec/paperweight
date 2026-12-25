// ebay-listing: reads one live eBay listing from its link and says which of my cards it could be.
// eBay's terms: nothing from the listing is saved or logged, and the app shows it apart from my own
// data, with no price advice. The app asks again rather than keeping an old copy.
//
// Request (POST, signed-in user):  { "link": "<what I pasted>" }
// Secrets: EBAY_APP_ID, EBAY_CERT_ID (free Browse API, 5,000 calls a day).

import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

import { type CardForQuery } from '../card-sales/query.ts';
import { findLink, isEbayHost, itemId, listingGrade, matchListing, notOneCard } from './listing.ts';

const API = 'https://api.ebay.com';
const PAGE = 1000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Something to tell me in plain words. */
class Problem extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

let token: { value: string; until: number } | null = null; // eBay app tokens last two hours

async function ebayToken(fresh = false) {
  if (!fresh && token && token.until > Date.now() + 60_000) return token.value;
  const id = Deno.env.get('EBAY_APP_ID');
  const secret = Deno.env.get('EBAY_CERT_ID');
  if (!id || !secret) throw new Problem('eBay is off: EBAY_APP_ID and EBAY_CERT_ID are not set in Supabase.', 503);
  const res = await fetch(`${API}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${btoa(`${id}:${secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: `${API}/oauth/api_scope` }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) throw new Problem('eBay refused the app keys. Check EBAY_APP_ID and EBAY_CERT_ID in Supabase.', 502);
  token = { value: data.access_token, until: Date.now() + data.expires_in * 1000 };
  return token.value;
}

/** The item number, following eBay's short links (ebay.us). Only ever visits eBay's own sites. */
async function resolveItem(text: string) {
  if (/^\s*\d{9,15}\s*$/.test(text)) return text.trim();
  let url = findLink(text);
  if (!url) throw new Problem("That isn't an eBay link. In eBay, open the listing, tap Share, then Copy link.");
  for (let hop = 0; hop < 5; hop++) {
    const id = itemId(url);
    if (id) return id;
    const res: Response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    await res.body?.cancel();
    const next: string | null = res.headers.get('location');
    if (!next) break;
    url = new URL(next, url);
    if (url.protocol !== 'https:' || !isEbayHost(url.hostname)) break;
  }
  throw new Problem("That eBay link doesn't open one listing. Open the listing itself, tap Share, then Copy link.");
}

const amount = (m?: { value?: string; currency?: string }) =>
  (m?.value ? { value: Number(m.value), currency: m.currency ?? 'USD' } : null);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await asUser.auth.getUser(authHeader.replace(/^Bearer /, ''));
  if (userError || !userData.user) return json({ error: 'Sign in first.' }, 401);
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let body: { link?: unknown };
  try { body = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }
  if (typeof body?.link !== 'string' || !body.link.trim() || body.link.length > 4000) return json({ error: 'Send link.' }, 400);

  try {
    const id = await resolveItem(body.link);

    const ask = async (fresh: boolean) => fetch(`${API}/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=${id}`, {
      headers: {
        Authorization: `Bearer ${await ebayToken(fresh)}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US',
        'X-EBAY-C-ENDUSERCTX': 'contextualLocation=country%3DUS',
      },
      signal: AbortSignal.timeout(15000),
    });
    const t0 = performance.now();
    let status = 0;
    let failure: string | null = null;
    // deno-lint-ignore no-explicit-any
    let item: any = null;
    try {
      let res = await ask(false);
      if (res.status === 401) { await res.body?.cancel(); res = await ask(true); }
      status = res.status;
      item = await res.json().catch(() => null);
      if (!res.ok) failure = `eBay error ${item?.errors?.[0]?.errorId ?? status}`;
    } catch (e) {
      if (e instanceof Problem) throw e;
      failure = 'no answer from eBay';
    } finally {
      await admin.from('api_calls').insert({
        user_id: userData.user.id, service: 'ebay', endpoint: 'GET /buy/browse/v1/item (listing check)',
        status, ms: Math.round(performance.now() - t0), cost_usd: 0, live: true, error: failure,
      });
    }
    if (failure) {
      const code = item?.errors?.[0]?.errorId;
      if (status === 404) throw new Problem('eBay no longer shows this listing. It may have ended or been removed.', 404);
      if (code === 11006) throw new Problem('This listing sells several different cards, so there is no single price to show.');
      if (status === 429) throw new Problem("Today's eBay lookups are used up. Try again tomorrow.", 429);
      throw new Problem("eBay didn't answer. Try again in a moment.", 502);
    }

    const cards: (CardForQuery & { id: string })[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await asUser.from('cards').select('*').order('id').range(from, from + PAGE - 1);
      if (error) throw new Problem(error.message, 500);
      cards.push(...data);
      if (data.length < PAGE) break;
    }

    // the cheapest shipping with a price; null when eBay can't say without an address
    // deno-lint-ignore no-explicit-any
    const shipping = (item.shippingOptions ?? []).map((o: any) => amount(o.shippingCost)).filter(Boolean)
      .sort((a: { value: number }, b: { value: number }) => a.value - b.value)[0] ?? null;
    const auction = (item.buyingOptions ?? []).includes('AUCTION');
    return json({
      listing: {
        id, title: item.title, url: `https://www.ebay.com/itm/${id}`, image: item.image?.imageUrl ?? null,
        auction, bid: auction ? amount(item.currentBidPrice) ?? amount(item.price) : null, bids: item.bidCount ?? 0,
        nextBid: amount(item.minimumPriceToBid),
        buyNow: (item.buyingOptions ?? []).includes('FIXED_PRICE') ? amount(item.price) : null,
        bestOffer: (item.buyingOptions ?? []).includes('BEST_OFFER'),
        shipping, endsAt: item.itemEndDate ?? null, checkedAt: new Date().toISOString(),
      },
      grade: listingGrade(item),
      severalCards: notOneCard(item.title),
      matches: matchListing(item, cards).slice(0, 6),
    });
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    console.error('ebay-listing failed', e instanceof Error ? e.name : 'unknown');
    return json({ error: "Couldn't read that listing. Try again in a moment." }, 500);
  }
});
