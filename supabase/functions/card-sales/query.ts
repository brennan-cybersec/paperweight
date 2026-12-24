// How card-sales finds one card's sales by listing title (The Card API's free plan has no card IDs).
// Shared with scripts/sales-match-check.mjs, which tests it on the 26 test cards.

import { type Hit, hitOf, splitHit } from './hit.ts';

export type CardForQuery = {
  player: string; year: string; set_name: string; card_number: string; parallel: string; print_run: number | null;
};

// signed cards and jersey pieces are a different card from the plain one, at a very different price
const AUTO_WORDS = ['auto', 'autos', 'autograph', 'autographs', 'autographed', 'signed', 'rpa'];
const PIECE_WORDS = ['patch', 'relic', 'relics', 'memorabilia', 'rpa'];

// words that mean a listing is something other than one copy of the card
export const NOT_ONE_CARD = ['lot', 'lots', 'break', 'pick', 'choose', 'reprint', 'custom', 'digital'];
// parallel words: excluded when the card is the base version. (No "green" or "golden": Packers, Warriors.)
export const PARALLEL_WORDS = ['refractor', 'xfractor', 'prizm', 'shimmer', 'holo', 'gold', 'silver', 'mojo', 'wave', 'storm',
  'pink', 'yellow', 'shock', 'mirror', 'variation', 'ssp', 'sp',
  'blackout', 'black', 'orange', 'purple', 'blue', 'red', 'teal', 'sandglitter', 'glitter', 'sparkle', 'wood', 'rainbow',
  'foil', 'sapphire', 'speckle', 'steel', 'metal', 'chrome', 'flash', 'parallel', 'diamante', 'border', 'victory',
  'tip', 'lightning', 'logo'];
// slab words: excluded only when looking for raw sales (sellers sometimes mark slabs as ungraded)
const SLAB_WORDS = ['graded', 'gem', 'psa', 'bgs', 'sgc', 'cgc'];
// words in my parallel names that sellers often leave out of titles
const LOOSE_WORDS = new Set(['base', 'insert', 'parallel', 'concourse', 'premier', 'level', 'die', 'cut', '1st', 'bowman',
  'of', 'the', 'rookie', 'rc', 'favorites', 'variation', 'sp', 'ssp']);

export const simple = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** The words of a parallel that a seller would put in the title: "Concourse Pink Shock" → pink, shock. */
export function parallelWords(parallel: string) {
  return simple(splitHit(parallel).core.replace(/\(.*?\)/g, '')).split(' ').filter((w) => w && !LOOSE_WORDS.has(w) && !/^\d+$/.test(w));
}

/** The title search for one card: player, year and card number, minus lots. A base card leaves out
 *  parallels; a parallel requires its name, unless its card number already names an insert (DR-39). */
export function query(c: CardForQuery, grade = 'Raw') {
  const name = simple(c.player).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
  const parts = [`"${name}"`, c.year.slice(0, 4)];
  const num = c.card_number.replace(/^#/, '').trim().toLowerCase();
  if (num) parts.push(num);
  const exclude = [...NOT_ONE_CARD];
  if (isRaw(grade)) exclude.push(...SLAB_WORDS);
  const { core, hit } = splitHit(c.parallel);
  if (!hit) exclude.push(...new Set([...AUTO_WORDS, ...PIECE_WORDS]));
  else if (hit === 'auto') exclude.push(...PIECE_WORDS);
  else if (hit === 'relic') exclude.push(...AUTO_WORDS);
  if (hit === 'auto' || hit === 'patch auto') parts.push(`(${AUTO_WORDS.join(',')})`);
  const isBase = /^base\b/i.test(core);
  const insertNumber = /[a-z]/i.test(num); // ROY-14, HS-2: the number is the insert
  if (isBase) {
    const setWords = new Set(simple(c.set_name).split(' '));
    exclude.push(...PARALLEL_WORDS.filter((w) => !setWords.has(w)));
    if (!c.print_run) exclude.push('numbered');
    if (!hit) exclude.push('jersey');
  } else if (!(insertNumber && /insert/i.test(core))) {
    parts.push(...parallelWords(c.parallel));
  }
  parts.push(`-(${exclude.join(',')})`);
  return parts.join(' ');
}

const isRaw = (grade: string) => !grade.trim() || /^raw$/i.test(grade.trim());
const isAny = (grade: string) => /^any$/i.test(grade.trim()); // every grade in one lookup (price by grade)
const isGraded = (grade: string) => /^graded$/i.test(grade.trim()); // every graded sale

/** "Raw" → ungraded; "PSA 10" → grader PSA, grade 10. */
export function gradeFilter(grade: string): Record<string, string> {
  const g = grade.trim();
  if (isAny(g)) return {};
  if (isGraded(g)) return { graded: 'true' };
  if (isRaw(g)) return { graded: 'false' };
  const m = g.match(/^([A-Za-z]+)\s*([\d.]+)/);
  return m ? { grader: m[1].toUpperCase(), grade: m[2] } : { graded: 'true' };
}

/** All the search parameters for one card and grade. */
export function searchParams(c: CardForQuery, grade: string, limit = 25) {
  const params = new URLSearchParams({ q: query(c, grade), category: 'sports', limit: String(limit), sort: 'date_desc', ...gradeFilter(grade) });
  if (c.print_run) { params.set('print_run_min', String(c.print_run)); params.set('print_run_max', String(c.print_run)); }
  return params;
}

/** What kind of card a title describes. A set named after signatures or relics ("Topps Signature
 *  Class") doesn't make every card in it signed, so the set's own words don't count. */
export function titleHit(title: string, setName: string): Hit | null {
  const setWords = new Set(simple(setName).split(' '));
  return hitOf(title.split(/\s+/).filter((w) => !setWords.has(simple(w)) || /^(auto|patch|rpa)/i.test(w)).join(' '));
}

/** Is that the same kind as my card? A lettered number (RJA-CF) is only on one card, so a patch
 *  autograph still counts when the seller just wrote "auto". */
export function sameHit(c: CardForQuery, found: Hit | null) {
  const { hit } = splitHit(c.parallel);
  return found === hit || (hit === 'patch auto' && found === 'auto' && /[a-z]/i.test(c.card_number));
}

/** Second check on what came back. Signed, patch and plain cards only count sales of their own kind.
 *  A base card's list leaves out numbered copies (/25, 16/25), which are parallels the title search
 *  couldn't rule out, unless the card itself is numbered (the search then asks for its print run). */
export function keepSale(c: CardForQuery, sale: { title: string; print_run?: number | null }) {
  if (!sameHit(c, titleHit(sale.title, c.set_name))) return false;
  if (c.print_run || !/^base\b/i.test(splitHit(c.parallel).core)) return true;
  if (sale.print_run) return false;
  return !/(^|[\s#])(\d{1,3})?\s?\/\s?\d{1,4}\b/.test(sale.title); // "/75", "#/50", "16/25"; not "2026/27"
}

const SLAB_TITLE = /\b(psa|bgs|sgc|cgc|beckett|graded|gem\s*mt|gem\s*mint)\b/i;

/** The grade a sale counts toward: "PSA 10", "BGS 9.5", or "Raw" for an ungraded card.
 *  A sale with no grade but slab words in its title is left out (null): its grade is unknown. */
export function gradeLabel(sale: { title: string; grader?: string | null; grade?: string | null }) {
  if (sale.grader && sale.grade) return `${sale.grader.toUpperCase()} ${sale.grade}`;
  if (sale.grader || sale.grade || SLAB_TITLE.test(sale.title)) return null;
  return 'Raw';
}
