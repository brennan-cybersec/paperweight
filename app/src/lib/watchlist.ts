// Step 9: the players I shop (`followed_players`), and their cards in `cards`.
import type { Database } from './database.types';
import { sameName, type Sport } from './scan';
import { type Card, supabase } from './supabase';

export type Followed = Database['public']['Tables']['followed_players']['Row'];
const PAGE = 1000;

export async function listFollowed(): Promise<Followed[]> {
  const { data, error } = await supabase.from('followed_players').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Every card in the database, newest first. */
export async function listCards(): Promise<Card[]> {
  const all: Card[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('cards').select('*')
      .order('created_at', { ascending: false }).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < PAGE) return all;
  }
}

/** Follow a player. Following someone twice changes nothing. */
export async function follow(player: string, sport: Sport | null) {
  const { error } = await supabase.from('followed_players').insert({ player: player.trim().replace(/\s+/g, ' '), sport });
  if (error && error.code !== '23505') throw error;
}

export async function unfollow(id: string) {
  const { error } = await supabase.from('followed_players').delete().eq('id', id);
  if (error) throw error;
}

export const isPlayer = (card: Card, f: Pick<Followed, 'player' | 'sport'>) =>
  sameName(card.player, f.player) && (!f.sport || f.sport === card.sport);
