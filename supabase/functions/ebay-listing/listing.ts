// Reading an eBay link and matching the listing to `cards`. No network or database here, so
// scripts/listing-check.mjs can test it.
import { type Hit, splitHit } from '../card-sales/hit.ts';
import { sameHit, titleHit, type CardForQuery, NOT_ONE_CARD, PARALLEL_WORDS, parallelWords, simple } from '../card-sales/query.ts';

const EBAY_HOST = /^([a-z0-9-]+\.)*ebay\.(com|us|to|ca|co\.uk|com\.au|de|fr|it|es)$/;
export const isEbayHost = (host: string) => EBAY_HOST.test(host.toLowerCase());

/** The eBay link in what I pasted ("Check out this card! https://ebay.us/m/abc"), or null. */
export function findLink(text: string): URL | null {
  for (const m of text.matchAll(/(?<![a-z0-9.-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)*ebay\.[a-z.]+\/[^\s<>"']*/gi)) {
    try {
      const url = new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`);
      url.protocol = 'https:';
      if (isEbayHost(url.hostname) && !url.port && !url.username) return url;
    } catch { /* not a link: keep looking */ }
  }
  return null;
}

/** The item number in an eBay link, or null for a short link (ebay.us) that has to be followed. */
export function itemId(url: URL): string | null {
  const path = url.pathname.match(/\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/);
  if (path) return path[1];
  const q = url.searchParams.get('item') ?? url.searchParams.get('itemId') ?? url.searchParams.get('itm');
  return q && /^\d{9,15}$/.test(q) ? q : null;
}

type NamedValues = { name?: string; value?: string; values?: { content?: string }[] };
export type EbayItem = {
  title: string; conditionId?: string; conditionDescriptors?: NamedValues[]; localizedAspects?: NamedValues[];
};

const aspect = (item: EbayItem, ...names: string[]) =>
  item.localizedAspects?.find((a) => names.includes((a.name ?? '').toLowerCase()))?.value?.trim() ?? '';

/** "PSA 10", "Raw", or null when it's graded but the listing doesn't say how. */
export function listingGrade(item: EbayItem): string | null {
  const said = (name: string) => item.conditionDescriptors?.find((d) => d.name === name)?.values?.[0]?.content ?? '';
  const grader = said('Professional Grader').match(/\(([A-Z]+)\)/)?.[1];
  const grade = said('Grade').match(/\d+(\.\d)?/)?.[0];
  if (grader && grade) return `${grader} ${grade}`;
  const t = item.title.match(/\b(PSA|BGS|SGC|CGC)\s*(?:GEM\s*)?(?:MINT|MT)?\s*(10|[1-9](?:\.5)?)\b/i);
  if (t) return `${t[1].toUpperCase()} ${t[2]}`;
  return grader || item.conditionId === '2750' ? null : 'Raw';
}

/** A lot, break or "pick your card" listing isn't one copy of one card. */
export const notOneCard = (title: string) => {
  const words = new Set(simple(title).split(' '));
  return NOT_ONE_CARD.some((w) => words.has(w));
};

const num = (s: string) => s.toLowerCase().replace(/^(#|no\.?\s)/, '').replace(/[\s-]/g, '').replace(/^0+(?=\d)/, '');
const name = (s: string) => simple(s).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();

/** The card numbers a listing gives: the item specifics, and "#193" in the title. */
function numbers(item: EbayItem) {
  const found = [...item.title.matchAll(/#\s?([a-z0-9]+(?:-[a-z0-9]+)*)(?![a-z0-9-]|\/)/gi)].map((m) => m[1]);
  const said = aspect(item, 'card number');
  if (said && !/^(n\/?a|does not apply)$/i.test(said)) found.push(said);
  return [...new Set(found.map(num).filter(Boolean))];
}

/** The first years of the seasons a listing gives: "2006-07" → 2006. */
function years(item: EbayItem) {
  const text = `${item.title} ${aspect(item, 'season', 'year manufactured')}`;
  return [...new Set([...text.matchAll(/\b((?:19|20)\d{2})(?:\s?[-/]\s?\d{2,4})?\b/g)].map((m) => m[1]))];
}

/** "/50" or "46/50" → 50. A season like 2006/07 isn't a print run. */
function printRun(title: string) {
  const m = title.replace(/\b(19|20)\d{2}\s?\/\s?\d{2,4}\b/g, ' ').match(/(?:^|[\s#(])\d{0,4}\s?\/\s?(\d{1,4})\b/);
  return m ? Number(m[1]) : null;
}

/** Signed, patch or plain, from the title and eBay's item specifics. */
function listingHit(item: EbayItem, setName: string) {
  const signed = /^yes$/i.test(aspect(item, 'autographed')) ? ' autograph' : '';
  return titleHit(`${item.title} ${aspect(item, 'parallel/variety')} ${aspect(item, 'features')}${signed}`, setName);
}
const HIT_IS: Record<Hit, string> = { auto: 'this is an autograph', 'patch auto': 'this is a patch autograph', relic: 'this is a relic, not signed' };

export type Match<C> = { card: C; exact: boolean; differences: string[] };

/**
 * The cards in `cards` a listing could be, best first. "exact" means the player, number, year,
 * parallel and print run all agree; otherwise `differences` says what doesn't, so a #193 is never
 * passed off as my #93. A card of another player is left out.
 */
export function matchListing<C extends CardForQuery>(item: EbayItem, cards: C[]): Match<C>[] {
  const title = ` ${simple(item.title).replace(/\bote\b/g, 'overtime elite')} `;
  const player = name(aspect(item, 'player/athlete', 'player'));
  const nums = numbers(item);
  const yrs = years(item);
  const run = printRun(item.title);
  const parallelText = ` ${simple(`${item.title} ${aspect(item, 'parallel/variety')}`)} `;
  const has = (text: string, w: string) => text.includes(` ${w} `);

  const found: (Match<C> & { score: number })[] = [];
  for (const card of cards) {
    const who = name(card.player);
    if (!who || !(title.replace(/ (jr|sr|ii|iii|iv)(?= )/g, '').includes(` ${who} `) || player === who)) continue;
    const differences: string[] = [];
    let score = 0;

    const mine = num(card.card_number);
    if (mine && nums.includes(mine)) score += 4;
    else if (mine && nums.length) differences.push(`card number: this is #${card.card_number.replace(/^#/, '')}`);
    else if (mine) differences.push('card number: the listing gives none');

    const year = card.year.slice(0, 4);
    if (yrs.includes(year)) score += 2;
    else differences.push(yrs.length ? `year: this is ${card.year}` : 'year: the listing gives none');

    const setWords = simple(card.set_name).split(' ').filter(Boolean);
    const missingSet = setWords.filter((w) => !has(title, w) && !has(` ${simple(aspect(item, 'set'))} `, w));
    if (!missingSet.length) score += 2;
    else differences.push(`set: this is ${card.set_name}`);

    const mineHit = splitHit(card.parallel);
    if (sameHit(card, listingHit(item, card.set_name))) score += 2;
    else differences.push(`type: ${mineHit.hit ? HIT_IS[mineHit.hit] : 'this one has no autograph or patch'}`);

    const base = /^base\b/i.test(mineHit.core);
    const wanted = parallelWords(card.parallel);
    if (base) {
      const extra = PARALLEL_WORDS.filter((w) => has(parallelText, w) && !setWords.includes(w));
      if (extra.length) differences.push('parallel: this is the base version');
      else score += 2;
    } else if (wanted.every((w) => has(parallelText, w))) score += 2;
    else differences.push(`parallel: this is ${mineHit.core}`);

    if ((run ?? null) !== (card.print_run ?? null)) {
      differences.push(card.print_run ? `print run: this is /${card.print_run}` : 'print run: this one isn’t numbered');
    }
    found.push({ card, exact: differences.length === 0, differences, score });
  }
  return found.sort((a, b) => Number(b.exact) - Number(a.exact) || a.differences.length - b.differences.length || b.score - a.score)
    .map(({ card, exact, differences }) => ({ card, exact, differences }));
}
