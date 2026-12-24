// Checks step 9's listing check: reading eBay links, the grade, and matching a listing to a card.
//
// Usage: node scripts/listing-check.mjs          the made-up cases below (free, offline)
//        node scripts/listing-check.mjs --live   also finds live auctions for each card in `cards`
//                                                and prints how they match. Nothing is saved.
// --live reads the eBay keys from supabase/functions/.env and `cards` through the Supabase CLI.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { findLink, isEbayHost, itemId, listingGrade, matchListing, notOneCard } from '../supabase/functions/ebay-listing/listing.ts';

// ---------- links ----------
const id = (text) => { const u = findLink(text); return u && itemId(u); };
assert.equal(id('https://www.ebay.com/itm/117568957909'), '117568957909');
assert.equal(id('Look at this! https://www.ebay.com/itm/some-title/117568957909?hash=item1&var=0 wow'), '117568957909');
assert.equal(id('ebay.com/itm/117568957909?mkcid=16'), '117568957909');
assert.equal(id('https://m.ebay.com/itm/117568957909'), '117568957909');
assert.equal(id('http://www.ebay.com/itm/117568957909'), '117568957909');
assert.equal(findLink('https://ebay.us/m/AbC123')?.hostname, 'ebay.us');
assert.equal(id('https://ebay.us/m/AbC123'), null);
assert.equal(findLink('https://notebay.com/itm/117568957909'), null);
assert.equal(findLink('https://ebay.com.evil.net/itm/117568957909'), null);
assert.equal(findLink('https://evil.net/?u=x'), null);
assert.equal(findLink('hello'), null);
assert.ok(!isEbayHost('ebay.com.evil.net') && !isEbayHost('169.254.169.254') && isEbayHost('rover.ebay.com'));

// ---------- grades ----------
const slab = (g, n) => [{ name: 'Professional Grader', values: [{ content: g }] }, { name: 'Grade', values: [{ content: n }] }];
assert.equal(listingGrade({ title: 'x', conditionDescriptors: slab('Professional Sports Authenticator (PSA)', '10') }), 'PSA 10');
assert.equal(listingGrade({ title: 'x', conditionDescriptors: slab('Beckett Grading Services (BGS)', '9.5') }), 'BGS 9.5');
assert.equal(listingGrade({ title: 'Dart PSA 9 MINT' }), 'PSA 9');
assert.equal(listingGrade({ title: 'Dart PSA GEM MT 10' }), 'PSA 10');
assert.equal(listingGrade({ title: 'Dart rookie', conditionId: '4000' }), 'Raw');
assert.equal(listingGrade({ title: 'Dart rookie slab', conditionId: '2750' }), null);
assert.ok(notOneCard('Jaxson Dart LOT of 5') && !notOneCard('Jaxson Dart Pilot'));

// ---------- matching ----------
const card = (player, year, set_name, card_number, parallel = 'Base', print_run = null) => ({ player, year, set_name, card_number, parallel, print_run });
const dart = card('Jaxson Dart', '2025', 'Panini Select', '93', 'Concourse Pink Shock');
const lebron = card('LeBron James', '2006-07', 'Topps', '123');
const nurkic = card('Jusuf Nurkić', '2026-27', 'Topps', '45');
const brown = card('Mikel Brown Jr.', '2026', 'Bowman Chrome', 'BCP-175', 'Gold Refractor', 50);
const all = [dart, lebron, nurkic, brown];
const best = (title, specifics = {}) => matchListing({ title, localizedAspects: Object.entries(specifics).map(([name, value]) => ({ name, value })) }, all)[0];
const exact = (title, specifics) => { const m = best(title, specifics); return m?.exact ? m.card : null; };

assert.equal(exact('2025 Panini Select Jaxson Dart Pink Shock #93 PSA 9'), dart);
assert.equal(exact('2025 PANINI SELECT PINK SHOCK #193 JAXSON DART ROOKIE RC PSA 10', { 'Card Number': '193' }), null); // another card
assert.match(best('2025 PANINI SELECT PINK SHOCK #193 JAXSON DART').differences.join(), /#93/);
assert.equal(exact('2025 Panini Select Jaxson Dart #93'), null);              // no parallel named
assert.equal(exact('2025 Panini Select Jaxson Dart Pink Shock'), null);       // no number given
assert.equal(exact('2006-07 Topps LeBron James #123'), lebron);
assert.equal(exact('2006-07 Topps Chrome LeBron James #123'), null);          // another set
assert.equal(exact('2006-07 Topps LeBron James Gold #123 /2006'), null);      // a parallel
assert.equal(exact('2003-04 Topps LeBron James #123'), null);                 // another year
assert.equal(exact('2026-27 Topps Jusuf Nurkic #045'), nurkic);               // no accent, leading zero
assert.equal(exact('2026 Bowman Chrome Mikel Brown Gold Refractor 46/50 #BCP-175'), brown); // no "Jr."
assert.equal(exact('2026 Bowman Chrome Mikel Brown Jr. Gold Refractor #46/50', { 'Card Number': 'BCP 175' }), brown);
assert.equal(exact('2026 Bowman Chrome Mikel Brown Gold Refractor #BCP-175 /99'), null);
assert.equal(best('2025 Panini Select Bryce Young #93'), undefined);          // another player
console.log('listing check: ok');

// ---------- live auctions ----------
if (process.argv.includes('--live')) {
  const env = readFileSync(new URL('../supabase/functions/.env', import.meta.url), 'utf8');
  const secret = (k) => env.match(new RegExp(`^${k}=(.+)$`, 'm'))?.[1].trim().replace(/^["']|["']$/g, '');
  const out = execFileSync('supabase', ['db', 'query', '--remote', '--read-only', '-o', 'json', 'select * from cards'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const cards = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)).rows;
  const auth = await (await fetch('https://api.ebay.com/identity/v1/oauth2/token', {
    method: 'POST', headers: { Authorization: `Basic ${btoa(`${secret('EBAY_APP_ID')}:${secret('EBAY_CERT_ID')}`)}` },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }),
  })).json();
  const headers = { Authorization: `Bearer ${auth.access_token}`, 'X-EBAY-C-MARKETPLACE-ID': 'EBAY_US' };
  const seen = new Set();
  for (const c of cards) {
    const q = new URLSearchParams({ q: `${c.player} ${c.year.slice(0, 4)} ${c.set_name} ${c.card_number}`, filter: 'buyingOptions:{AUCTION}', limit: '3' });
    const found = (await (await fetch(`https://api.ebay.com/buy/browse/v1/item_summary/search?${q}`, { headers })).json()).itemSummaries ?? [];
    for (const f of found) {
      if (seen.has(f.legacyItemId)) continue;
      seen.add(f.legacyItemId);
      const item = await (await fetch(`https://api.ebay.com/buy/browse/v1/item/get_item_by_legacy_id?legacy_item_id=${f.legacyItemId}`, { headers })).json();
      if (!item.title) continue;
      const m = matchListing(item, cards)[0];
      console.log(`\n${item.title}  [${f.legacyItemId}]\n  grade ${listingGrade(item) ?? 'unknown'}${notOneCard(item.title) ? ', several cards' : ''}, bid ${item.currentBidPrice?.value ?? '-'}`);
      console.log(m ? `  ${m.exact ? 'MATCH' : 'close'}: ${m.card.player} ${m.card.year} ${m.card.set_name} #${m.card.card_number} ${m.card.parallel}${m.exact ? '' : ` | ${m.differences.join('; ')}`}` : '  no card of this player');
    }
  }
}
