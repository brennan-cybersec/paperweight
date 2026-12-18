import { type Card, supabase } from './supabase';

// Every word must appear somewhere in the card's player, year, set, number or parallel,
// so "buzelis 139" and "topps storm" both work.
export async function searchCards(query: string): Promise<Card[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  let q = supabase.from('cards').select('*');
  for (const w of words) q = q.ilike('search_text', `%${w.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  const { data, error } = await q.order('player').order('year', { ascending: false }).limit(50);
  if (error) throw error;
  return data;
}
