// Step 6: my collection (`my_cards`) and each card's recent completed sales.
// Sales come live from The Card API through the `card-sales` backend function. Its free plan
// allows no stored copies, so they're kept in memory only while the app is open (never saved).
import type { Database } from './database.types';
import { type Card, supabase } from './supabase';

export type MyCard = Database['public']['Tables']['my_cards']['Row'] & { card: Card };
export type MyCardInput = {
  card_id: string;
  grade: string;
  serial_number: string | null;
  price_paid: number | null;
  bought_on: string | null;
  photo_front_path: string | null;
  photo_back_path: string | null;
  notes: string | null;
};

/** Every card I own, newest first, each with its card. */
export async function listMyCards(): Promise<MyCard[]> {
  const { data, error } = await supabase.from('my_cards').select('*, card:cards(*)').order('created_at', { ascending: false });
  if (error) throw error;
  return data as MyCard[];
}

/** My copies of one card. */
export async function myCopies(cardId: string): Promise<MyCard[]> {
  const { data, error } = await supabase.from('my_cards').select('*, card:cards(*)').eq('card_id', cardId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as MyCard[];
}

export async function getMyCard(id: string): Promise<MyCard> {
  const { data, error } = await supabase.from('my_cards').select('*, card:cards(*)').eq('id', id).single();
  if (error) throw error;
  return data as MyCard;
}

export async function getCard(id: string): Promise<Card> {
  const { data, error } = await supabase.from('cards').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function addMyCard(input: MyCardInput) {
  const { data, error } = await supabase.from('my_cards').insert(input).select().single();
  if (error) throw error;
  return data;
}

export async function updateMyCard(id: string, input: Partial<MyCardInput>) {
  const { error } = await supabase.from('my_cards').update(input).eq('id', id);
  if (error) throw error;
}

export async function removeMyCard(id: string) {
  const { error } = await supabase.from('my_cards').delete().eq('id', id);
  if (error) throw error;
}

/** "Raw", "PSA 10", "BGS 9.5": tidy what I typed. */
export function tidyGrade(g: string) {
  const t = g.trim().replace(/\s+/g, ' ');
  if (!t || /^raw$/i.test(t) || /^ungraded$/i.test(t)) return 'Raw';
  const m = t.match(/^([a-z]+)\s*([\d.]+)$/i);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : t;
}

export const money = (n: number | null | undefined) =>
  n == null ? '' : `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

// ---------- sales and price by grade (The Card API, live) ----------

export type Sale = {
  id: string;
  platform: string;
  listing_type: string | null;
  title: string;
  sale_date: string;
  price: number | null;
  price_confirmed: boolean;
  currency: string;
  grade: string | null;
  grader: string | null;
  grade_label: string; // "Raw", "PSA 10"
  listing_url: string | null;
  thumbnail_url: string | null;
};
export type SalesResult = { sales: Sale[]; query: string; source: string };

const sessionSales = new Map<string, { at: number; result: SalesResult }>(); // memory only, this session
const KEEP_MS = 60 * 60 * 1000; // the free plan allows about 20 card lookups a day, so reuse them

/** Every grade's recent completed sales for one card, in one lookup. */
export async function cardSales(cardId: string, refresh = false): Promise<SalesResult> {
  const hit = sessionSales.get(cardId);
  if (!refresh && hit && Date.now() - hit.at < KEEP_MS) return hit.result;
  const { data, error } = await supabase.functions.invoke('card-sales', { body: { card_id: cardId } });
  if (error) {
    // the function's own message ("Recent sales are off ...") is in the response body
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? error.message);
  }
  const result = data as SalesResult;
  sessionSales.set(cardId, { at: Date.now(), result });
  return result;
}

export type GradePrice = {
  grade: string;
  sales: Sale[];          // newest first
  priced: number[];       // prices shown on the sale, sorted low to high
  typical: number | null; // middle sale price; null when only one or two sales have a price
};

const GRADER_ORDER = ['PSA', 'BGS', 'SGC', 'CGC'];
const gradeSort = (a: string, b: string) => {
  if (a === 'Raw' || b === 'Raw') return a === 'Raw' ? -1 : 1;
  const [ga, na] = a.split(' '); const [gb, nb] = b.split(' ');
  const oa = GRADER_ORDER.indexOf(ga); const ob = GRADER_ORDER.indexOf(gb);
  if (oa !== ob) return (oa < 0 ? 99 : oa) - (ob < 0 ? 99 : ob);
  return Number(nb) - Number(na);
};

/** Price by grade, like SportsCardsPro: for each grade, the middle price of its recent sales. */
export function priceByGrade(sales: Sale[]): GradePrice[] {
  const by = new Map<string, Sale[]>();
  for (const s of sales) by.set(s.grade_label, [...(by.get(s.grade_label) ?? []), s]);
  return [...by.entries()].sort(([a], [b]) => gradeSort(a, b)).map(([grade, list]) => {
    const priced = list.map((s) => s.price).filter((p): p is number => p != null).sort((x, y) => x - y);
    const mid = Math.floor(priced.length / 2);
    const typical = priced.length < 3 ? null
      : priced.length % 2 ? priced[mid] : Math.round(((priced[mid - 1] + priced[mid]) / 2) * 100) / 100;
    return { grade, sales: list, priced, typical };
  });
}
