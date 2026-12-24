// Step 5: scanning a card. Read both sides with read-card, match the read against `cards`,
// then save: my photo becomes the card's art, a new card is added if needed, and the scan
// is marked confirmed. Photos go to card-art/scans/<my user id>/.
import { FunctionsHttpError } from '@supabase/supabase-js';

import type { CroppedCard } from '../../modules/card-crop';
import { type Hit, hitFromNumber, joinHit, splitHit } from './hit';
import { type Card, supabase } from './supabase';

export type Sport = 'basketball' | 'football';

export type CardRead = {
  player: string;
  year: string;
  set: string;
  card_number: string;
  parallel: string;
  serial_number: string;
  grade: string;
  confidence: 'sure' | 'unsure' | 'highly_unsure';
  unsure_about: string;
  alternatives: { player: string; year: string; set: string; card_number: string; parallel: string }[];
};

export type ReadResult = { read: CardRead; scanId: string | null; model: string; replay: boolean; costUsd: number };

/** One side of the card after cropping on the phone (see modules/card-crop). */
export type Side = CroppedCard & {
  photoUri: string;       // the photo it was cropped from, kept until saved (to adjust corners)
  secondUri?: string;     // a second photo whose pixels filled the glare
  replayNumber?: string;
};

async function functionError(e: unknown) {
  if (e instanceof FunctionsHttpError) {
    try { return (await e.context.json()).error ?? e.message; } catch { return e.message; }
  }
  return e instanceof Error ? e.message : String(e);
}

/** Send both sides to read-card. A test photo picked from the library (cardNN.jpg) replays its saved answer for free. */
export async function readCard(front: Side, back: Side): Promise<ReadResult> {
  const body = front.replayNumber
    ? { replay: front.replayNumber }
    : { front: front.readBase64, back: back.readBase64 };
  const { data, error } = await supabase.functions.invoke('read-card', { body });
  if (error) throw new Error(await functionError(error));
  return { read: data.read, scanId: data.scan_id, model: data.model, replay: data.replay, costUsd: data.cost_usd };
}

/** "RC" in a read parallel means a rookie card; `cards` keeps that in is_rookie instead. */
export function splitRookie(parallel: string) {
  const rookie = /\bRC\b/i.test(parallel);
  const clean = parallel.replace(/\bRC\b/gi, '').replace(/\s*,\s*$|^\s*,\s*/g, '').replace(/\s{2,}/g, ' ').replace(/[,\s]+$/, '').trim();
  return { parallel: clean || 'Base', rookie };
}

/** "46/50" -> 50 */
export function printRun(serial: string) {
  const m = serial.match(/\/\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

export type Fields = { sport: Sport; player: string; year: string; set: string; cardNumber: string };

const simple = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same parallel, whatever the word order: "Pink Shock Concourse" is "Concourse Pink Shock". */
export function sameParallel(a: string, b: string) {
  const words = (x: string) => simple(x).split(' ').filter(Boolean).sort().join(' ');
  return words(a) === words(b);
}
/** "Jusuf Nurkić" = "Jusuf Nurkic", "Patrick Mahomes II" = "Patrick Mahomes", "Derrick Jones Jr." = "Derrick Jones" */
export const sameName = (a: string, b: string) => {
  const n = (x: string) => simple(x.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
  return n(a) === n(b);
};
/** "#045" = "45", "BCP 175" = "BCP-175" */
export const sameNumber = (a: string, b: string) => {
  const n = (x: string) => x.toLowerCase().replace(/^#/, '').replace(/[\s-]/g, '').replace(/^0+(?=\d)/, '');
  return n(a) === n(b);
};

/**
 * Look the card up in `cards`: same sport, year and set, then the same player and card number
 * (any parallel), ignoring accents, "Jr." and how the number is written.
 * Also says whether this set (sport + set + year) is new, so the year gets checked once.
 */
export async function matchCard(f: Fields) {
  const esc = (s: string) => s.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabase.from('cards').select('*')
    .eq('sport', f.sport).eq('year', f.year.trim()).ilike('set_name', esc(f.set)).limit(2000);
  if (error) throw error;
  const cards = data.filter((c) => sameName(c.player, f.player) && sameNumber(c.card_number, f.cardNumber));
  return { cards, newSet: data.length === 0 };
}

/** Signed, patch, relic or plain: what was read, else what the card number suggests ("A-MBJ"), else
 *  what the cards I already have with this number are. Only a first guess: I confirm it. */
export function guessHit(parallel: string, cardNumber: string, existing: Card[]): { hit: Hit | null; fromNumber: boolean } {
  const read = splitHit(parallel).hit;
  if (read) return { hit: read, fromNumber: false };
  const kinds = new Set(existing.map((c) => splitHit(c.parallel).hit));
  if (kinds.size === 1) return { hit: [...kinds][0], fromNumber: false };
  const hit = hitFromNumber(cardNumber);
  return { hit, fromNumber: hit != null };
}

/** The parallel to save: the color or name, plus the kind of hit. Words I typed myself win. */
export const withHit = (parallel: string, hit: Hit | null) => joinHit(parallel, splitHit(parallel).hit ?? hit);

/** Of the parallels already in `cards`, the one that best fits what was read (or none). */
export function bestParallel(read: string, existing: Card[]) {
  if (existing.length === 1) return existing[0];
  const want = simple(splitRookie(read).parallel).replace(/\b1st bowman\b/, '').trim();
  return existing.find((c) => sameParallel(c.parallel.replace(/\b1st bowman\b/i, ''), want))
    ?? existing.find((c) => { const p = simple(c.parallel); return want && (p.includes(want) || want.includes(p)); })
    ?? null;
}

function bytes(base64: string) {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Add a card to `cards`, or return the one already there (same card, same parallel). */
export async function addCard(f: Fields, more: { parallel: string; printRun: number | null; rookie: boolean; artPath: string | null }): Promise<Card> {
  const row = {
    sport: f.sport,
    player: f.player.trim(),
    year: f.year.trim(),
    set_name: f.set.trim(),
    card_number: f.cardNumber.trim(),
    parallel: more.parallel.trim() || 'Base',
    print_run: more.printRun,
    is_rookie: more.rookie,
    art_path: more.artPath,
  };
  const { data, error } = await supabase.from('cards').insert(row).select().single();
  if (error?.code === '23505') {
    const again = await matchCard(f);
    const hit = again.cards.find((c) => sameParallel(c.parallel, row.parallel));
    if (hit) return hit;
  }
  if (error) throw error;
  return data;
}

export type SaveInput = {
  scanId: string | null;
  fields: Fields;
  parallel: string;
  rookie: boolean;
  serial: string;
  existing: Card | null; // the card in `cards` I picked, if any
  front: Side;
  back: Side;
};

export type Saved = { card: Card; frontPath: string; backPath: string };

/** Save a confirmed scan. Returns the card it was saved as and where my photos went. */
export async function saveScan(s: SaveInput): Promise<Saved> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error('Sign in again to save.');

  // 1. photos, in my folder
  const name = s.scanId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const frontPath = `scans/${uid}/${name}_front.jpg`;
  const backPath = `scans/${uid}/${name}_back.jpg`;
  for (const [path, side] of [[frontPath, s.front], [backPath, s.back]] as const) {
    const { error } = await supabase.storage.from('card-art').upload(path, bytes(side.artBase64), { contentType: 'image/jpeg' });
    if (error) throw new Error(`Couldn't save the photo: ${error.message}`);
  }

  // 2. the card: picked from `cards`, or added now with my photo as its art
  let card: Card;
  if (s.existing) {
    card = s.existing;
    if (!card.art_path && card.created_by === uid) {
      const { data, error } = await supabase.from('cards').update({ art_path: frontPath }).eq('id', card.id).select().single();
      if (error) throw error;
      card = data;
    }
  } else {
    card = await addCard(s.fields, { parallel: s.parallel, printRun: printRun(s.serial), rookie: s.rookie, artPath: frontPath });
  }

  // 3. the scan: confirmed, linked to the card and its photos
  if (s.scanId) {
    const { error } = await supabase.from('scans')
      .update({ card_id: card.id, confirmed: true, photo_front_path: frontPath, photo_back_path: backPath })
      .eq('id', s.scanId);
    if (error) throw new Error(`Saved the card, but not the scan record: ${error.message}`);
  }
  return { card, frontPath, backPath };
}
