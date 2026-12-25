// Step 9: checking an eBay listing. The `ebay-listing` backend function reads it live from eBay.
// eBay's terms: listing info can't be more than 6 hours old and is never saved, so it stays in the
// screen's memory only and is read again each time.
import { type Card, supabase } from './supabase';

type Amount = { value: number; currency: string };
export type Listing = {
  id: string; title: string; url: string; image: string | null;
  auction: boolean; bid: Amount | null; bids: number; nextBid: Amount | null;
  buyNow: Amount | null; bestOffer: boolean; shipping: Amount | null;
  endsAt: string | null; checkedAt: string;
};
export type ListingMatch = { card: Card; exact: boolean; differences: string[] };
export type ListingCheck = { listing: Listing; grade: string | null; severalCards: boolean; matches: ListingMatch[] };

export async function checkListing(link: string): Promise<ListingCheck> {
  const { data, error } = await supabase.functions.invoke('ebay-listing', { body: { link } });
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? error.message);
  }
  return data as ListingCheck;
}

export const amount = (a: Amount) =>
  `${a.currency === 'USD' ? '$' : `${a.currency} `}${a.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "2d 14h left", "9m 05s left", "Ended" */
export function timeLeft(endsAt: string, now: number) {
  const sec = Math.floor((Date.parse(endsAt) - now) / 1000);
  if (sec <= 0) return 'Ended';
  const d = Math.floor(sec / 86400); const h = Math.floor(sec / 3600) % 24; const m = Math.floor(sec / 60) % 60;
  if (d) return `${d}d ${h}h left`;
  if (h) return `${h}h ${m}m left`;
  return `${m}m ${String(sec % 60).padStart(2, '0')}s left`;
}
