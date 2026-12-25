// Is a card signed, or does it have a piece of jersey in it? Kept as words in the card's parallel:
// "Autograph", "Patch Autograph", "Relic", or after a color: "Gold Refractor Patch Autograph".
// supabase/functions/card-sales/hit.ts is a copy for the backend (the app can't import from there);
// scripts/listing-check.mjs checks that the two are the same.

export type Hit = 'auto' | 'patch auto' | 'relic';

const AUTO = /\b(auto|autos|autograph|autographs|autographed|signed|signature|signatures|rpa|rpas)\b/gi;
const PIECE = /\b(patch|patches|relic|relics|jersey|jerseys|memorabilia|swatch|swatches|rpa|rpas)\b/gi;
// words that look like a hit but aren't: "Jersey Match", "jersey #12", "facsimile auto", "no auto"
const NOT_A_HIT = /\bjersey\s*(match(ed)?|numbers?|no\b|#)|\b(facsimile|non|no|not|un)[\s-]*(autograph(ed)?|auto|signed|signature)\b/gi;

export const HIT_NAME: Record<Hit, string> = { auto: 'Autograph', 'patch auto': 'Patch Autograph', relic: 'Relic' };

/** What kind of hit some words describe: a listing title, or a card's parallel. */
export function hitOf(text: string): Hit | null {
  const t = text.replace(NOT_A_HIT, ' ');
  const signed = t.search(AUTO) >= 0;
  const piece = t.search(PIECE) >= 0;
  return signed ? (piece ? 'patch auto' : 'auto') : piece ? 'relic' : null;
}

/** "Gold Refractor Patch Autograph" → "Gold Refractor" and patch auto. "Autograph" → "Base" and auto. */
export function splitHit(parallel: string): { core: string; hit: Hit | null } {
  const hit = hitOf(parallel);
  if (!hit) return { core: parallel.trim() || 'Base', hit };
  const core = parallel.replace(AUTO, ' ').replace(PIECE, ' ').replace(/\s+/g, ' ').replace(/^[\s,/&-]+|[\s,/&-]+$/g, '').trim();
  if (/^((rookie|rc|insert|card|base)\s*)*$/i.test(core)) return { core: 'Base', hit };
  if (core.startsWith('(')) return { core: `Base ${core}`, hit };
  return { core, hit };
}

/** The other way: "Base" and auto → "Autograph"; "Gold Refractor" and patch auto → "Gold Refractor Patch Autograph". */
export function joinHit(parallel: string, hit: Hit | null) {
  const split = splitHit(parallel);
  if (!hit) return split.core;
  const base = split.core.match(/^base\b\s*(.*)$/i);
  return (base ? `${HIT_NAME[hit]} ${base[1]}` : `${split.core} ${HIT_NAME[hit]}`).trim();
}

/** Card numbers that usually mean a signed card: A-MBJ, CPA-JD, RPA-JD, RJA-CF. Only a hint: I confirm it. */
export function hitFromNumber(cardNumber: string): Hit | null {
  const prefix = cardNumber.trim().replace(/^#/, '').match(/^([a-z]+)-[a-z]/i)?.[1].toUpperCase();
  if (!prefix) return null;
  if (['RPA', 'RJA', 'PA', 'JA', 'APA', 'AP', 'RAP'].includes(prefix)) return 'patch auto';
  if (['A', 'AU', 'CA', 'RA', 'TA', 'CPA', 'BCPA', 'BCRA', 'CRA', 'BSA', 'FA', 'RFA'].includes(prefix)) return 'auto';
  return null;
}
