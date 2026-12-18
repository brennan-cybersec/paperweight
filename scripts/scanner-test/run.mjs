#!/usr/bin/env node
// Step 2 scanner test: runs the test card fronts through CardSight, scores the
// results and the dry run against test-cards/answers.csv, and writes report.md.
//
//   node scripts/scanner-test/run.mjs          replay saved responses only (no API calls)
//   node scripts/scanner-test/run.mjs --live   call CardSight for anything not saved yet
//   add --force to re-call cards that already have a saved response
//
// Reads CARDSIGHT_API_KEY from the root .env. CardSight only: no Claude API calls.
// Raw responses are saved in responses/ (gitignored, CardSight allows only
// short-term caching). Every live call is logged in api_calls.jsonl.
// Dec 18: CardSight was dropped and its saved responses deleted; report.md keeps the results.

import { readFile, writeFile, mkdir, appendFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CARDS = path.join(ROOT, 'test-cards');
const RESP = path.join(HERE, 'responses');
const LOG = path.join(HERE, 'api_calls.jsonl');
const REPORT = path.join(HERE, 'report.md');
const API = 'https://api.cardsight.ai';

const LIVE = process.argv.includes('--live');
const USAGE_ONLY = process.argv.includes('--usage');
const FORCE = process.argv.includes('--force');

// Players to check catalog coverage for (from "My sets and players").
const COVERAGE_PLAYERS = ['Mikel Brown Jr.', 'Malachi Fields', 'Jaxson Dart', 'Fernando Mendoza'];
// Cards to test pricing on: a graded card, a numbered parallel and a base rookie.
const PRICING_CARDS = ['26', '20', '04'];

// ---------- helpers ----------

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    rows.push(out);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9/ -]/g, ' ').replace(/\s+/g, ' ').trim();
const normNum = (s) => norm(s).replace(/^#/, '').replace(/\s/g, '').replace(/^0+(?=\d)/, '');
const year4 = (s) => (s ?? '').toString().match(/\d{4}/)?.[0] ?? '';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The parallel part of an answer, with insert names, RC and notes removed.
// '' means base / no parallel.
const NOT_PARALLEL = ['base', 'rc', 'insert', '1st bowman', 'die-cut', 'die cut', 'concourse',
  'no limit', 'drivers', 'rookie of the year favorites', 'hobby stars', "mahomes' magic cards", 'mahomes magic cards'];
function expectedParallel(p) {
  let s = norm(p).replace(/[()]/g, ' ');
  for (const w of NOT_PARALLEL) s = s.replace(new RegExp(`\\b${norm(w)}\\b`, 'g'), ' ');
  return s.replace(/\s+/g, ' ').trim();
}
const INSERTS = ['no limit', 'drivers', 'rookie of the year favorites', 'hobby stars'];
const insertName = (p) => INSERTS.find((w) => norm(p).includes(w)) ?? '';
function parallelMatches(expected, got) {
  const g = norm(got);
  if (!expected) return !g || g.includes('base');
  return !!g && (g.includes(expected) || expected.includes(g));
}

function redact(obj, key) {
  // Never save the API key: /v1/subscription echoes it back.
  return JSON.parse(JSON.stringify(obj ?? null, (k, v) => {
    if (/^(key|api_?key|apiKey)$/i.test(k)) return '[redacted]';
    return typeof v === 'string' && key && v.includes(key.slice(0, 8)) ? '[redacted]' : v;
  }));
}

async function loadKey() {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env: replay only */ }
  return process.env.CARDSIGHT_API_KEY || '';
}

// One CardSight call: logs it, saves the redacted response, returns {status, ms, json}.
async function callCardSight(key, { method = 'GET', route, body, contentType, card = '', label }) {
  const t0 = performance.now();
  let status = 0, json = null, error = '';
  try {
    const res = await fetch(API + route, {
      method,
      headers: { 'X-API-Key': key, ...(contentType ? { 'Content-Type': contentType } : {}) },
      body,
      signal: AbortSignal.timeout(20000),
    });
    status = res.status;
    const text = await res.text();
    try { json = JSON.parse(text); } catch { json = { nonJson: text.slice(0, 500) }; }
  } catch (e) {
    error = e.name === 'TimeoutError' ? 'timeout' : String(e.message || e);
  }
  const ms = Math.round(performance.now() - t0);
  const entry = { at: new Date().toISOString(), service: 'cardsight', endpoint: `${method} ${route.split('?')[0].replace(UUID, '{id}')}`,
    card, status, ms, error: error || undefined, live: true };
  await appendFile(LOG, JSON.stringify(entry) + '\n');
  const saved = { label, route: route.split('?')[0], status, ms, error, savedAt: entry.at, response: redact(json, key) };
  await writeFile(path.join(RESP, `${label}.json`), JSON.stringify(saved, null, 2));
  await sleep(300); // free tier allows 4 requests a second
  return saved;
}

async function cached(label) {
  const f = path.join(RESP, `${label}.json`);
  return existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : null;
}

// get the saved response, or call live if allowed and not saved yet
async function getOrCall(key, label, req) {
  const have = await cached(label);
  if (have && !FORCE) return have;
  if (!LIVE) return have;
  if (!key) throw new Error('CARDSIGHT_API_KEY is missing from the root .env');
  return callCardSight(key, { ...req, label });
}

// ---------- main ----------

async function main() {
  await mkdir(RESP, { recursive: true });
  const key = await loadKey();
  const answers = parseCsv(await readFile(path.join(CARDS, 'answers.csv'), 'utf8'));
  const dryRun = parseCsv(await readFile(path.join(CARDS, 'dry_run.csv'), 'utf8'));
  const dryBy = Object.fromEntries(dryRun.map((r) => [r.number, r]));

  if (USAGE_ONLY) {
    if (!key) throw new Error('CARDSIGHT_API_KEY is missing from the root .env');
    const u = await callCardSight(key, { route: '/v1/subscription/', label: `subscription_check_${Date.now()}` });
    console.log(`CardSight usage this month: ${u.response?.calls} calls in total; this key: ${u.response?.api_keys?.[0]?.calls}`);
    return;
  }
  if (LIVE) console.log('LIVE mode: CardSight will be called for anything not saved yet.');
  else console.log('Replay mode: no API calls. Use --live to call CardSight.');

  // usage before
  const subBefore = LIVE ? await callCardSight(key, { route: '/v1/subscription/', label: `subscription_before_${Date.now()}` }) : null;

  // 1. identify each front
  const results = [];
  for (const a of answers) {
    const img = path.join(CARDS, a.file);
    const r = await getOrCall(key, `identify_card${a.number}`, {
      method: 'POST', route: '/v1/identify/card', body: LIVE ? await readFile(img) : undefined,
      contentType: 'image/jpeg', card: a.number,
    });
    results.push({ a, r });
    if (r) process.stdout.write(`card${a.number} ${r.status} ${r.ms}ms\n`);
  }

  const subAfter = LIVE ? await callCardSight(key, { route: '/v1/subscription/', label: `subscription_after_${Date.now()}` }) : null;

  // 2. score
  const rows = results.map(({ a, r }) => {
    const det = r?.response?.detections?.[0];
    const c = det?.card ?? {};
    const topPar = c.parallelSuggestions?.[0];
    const exp = expectedParallel(a.parallel);
    const player = !!c.name && norm(c.name) === norm(a.player);
    const number = !!c.number && normNum(c.number) === normNum(a.card_number);
    const year = !!c.year && year4(c.year) === year4(a.year);
    const exact = !!c.id;
    const rightCard = exact && player && number && year;
    const rightParallel = rightCard && parallelMatches(exp, topPar?.name);
    const conf = det?.confidence ?? '';
    const miss = !r || r.status !== 200 || !exact || /low/i.test(conf) || !!r.error;
    const isAnswer = (s) => !!s?.name && norm(s.name) === norm(a.player) && normNum(s.number) === normNum(a.card_number);
    const sugg = c.suggestions ?? [];
    const suggIndex = sugg.findIndex(isAnswer);
    const inCandidates = rightCard || suggIndex >= 0; // right card on screen: top match or a suggestion
    const highWrong = /high/i.test(conf) && exact && !rightCard;
    const setLevel = !!det && !exact && !!(c.setName || c.releaseName);
    const slab = det?.grading;
    const d = dryBy[a.number] ?? {};
    const dryPlayer = norm(d.player) === norm(a.player);
    const dryYear = year4(d.year) === year4(a.year);
    const dryParallel = parallelMatches(exp, expectedParallel(d.parallel) || 'base')
      && insertName(d.parallel) === insertName(a.parallel);
    return {
      n: a.number, a, r, det, c, topPar, exp, player, number, year, exact, rightCard, rightParallel, conf, miss, slab,
      suggIndex, inCandidates, highWrong, setLevel,
      dry: { player: dryPlayer, year: dryYear, parallel: dryParallel, right: dryPlayer && dryYear && dryParallel,
        sawBack: /SAW THE BACK FIRST/.test(d.notes ?? '') },
    };
  });

  const have = rows.filter((x) => x.r);
  const pct = (k, of) => (of.length ? `${of.filter(k).length}/${of.length}` : 'n/a');
  const ms = have.map((x) => x.r.ms).filter(Boolean).sort((p, q) => p - q);
  const median = ms.length ? ms[Math.floor(ms.length / 2)] : 0;
  const callsDelta = subBefore && subAfter ? (subAfter.response?.calls ?? 0) - (subBefore.response?.calls ?? 0) : null;
  const liveIdentifies = LIVE ? have.filter((x) => x.r.savedAt && subBefore && x.r.savedAt >= subBefore.savedAt).length : 0;

  // 3. pricing, catalog image and coverage checks (only for matched cards)
  const pricing = [];
  for (const n of PRICING_CARDS) {
    const row = rows.find((x) => x.n === n);
    if (!row?.c?.id) { pricing.push({ n, note: 'no CardSight match, skipped' }); continue; }
    const p = await getOrCall(key, `pricing_card${n}`, { route: `/v1/pricing/${row.c.id}?period=3m&limit=20`, card: n });
    pricing.push({ n, p });
  }
  const firstMatch = rows.find((x) => x.c?.id);
  const image = firstMatch
    ? await getOrCall(key, `image_card${firstMatch.n}`, { route: `/v1/images/cards/${firstMatch.c.id}?format=json`, card: firstMatch.n })
    : null;
  if (image?.response?.data) { image.response.data = `[${image.response.data.length} base64 chars, not kept]`; }
  const coverage = [];
  for (const name of COVERAGE_PLAYERS) {
    const slug = norm(name).replace(/[^a-z0-9]+/g, '_');
    const q = await getOrCall(key, `coverage_${slug}`, { route: `/v1/catalog/cards?name=${encodeURIComponent(name)}&take=5` });
    coverage.push({ name, q });
  }

  // 4. report
  const L = [];
  L.push('# Step 2 scanner test report', '');
  L.push(`Generated ${new Date().toISOString()} (${LIVE ? 'live run' : 'replay of saved responses'}). CardSight only, fronts only.`, '');
  L.push('## Summary', '');
  L.push('| Measure | CardSight | Dry run (Claude Code, fronts) |', '|---|---|---|');
  L.push(`| Right card (player, year and card number) | ${pct((x) => x.rightCard, have)} | n/a (no card numbers on fronts) |`);
  L.push(`| Right player | ${pct((x) => x.player, have)} | ${pct((x) => x.dry.player, rows)} |`);
  L.push(`| Right year | ${pct((x) => x.year, have)} | ${pct((x) => x.dry.year, rows)} |`);
  L.push(`| Right parallel (CardSight: of right cards, top suggestion) | ${pct((x) => x.rightParallel, have)} | ${pct((x) => x.dry.parallel, rows)} |`);
  L.push(`| Right card on screen (top match or one of its 5 suggestions) | ${pct((x) => x.inCandidates, have)} | |`);
  L.push(`| Wrong card with High confidence (would not count as a miss) | ${pct((x) => x.highWrong, have)} | |`);
  L.push(`| Misses (no exact match, low confidence, error or timeout) | ${pct((x) => x.miss, have)} | |`);
  L.push(`| Set found but not the card | ${pct((x) => x.setLevel, have)} | |`);
  L.push(`| Median time per scan | ${median} ms | |`);
  L.push('');
  L.push(`Cards with a saved CardSight response: ${have.length} of ${rows.length}.`);
  L.push(`Dry run cards 19 to 22 are not clean front-only reads (backs were seen first).`, '');

  L.push('## Billing', '');
  {
    const log = existsSync(LOG) ? (await readFile(LOG, 'utf8')).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    const byEndpoint = {};
    for (const e of log) { const ep = e.endpoint.replace(UUID, '{id}'); byEndpoint[ep] = (byEndpoint[ep] ?? 0) + 1; }
    const subs = (await readdir(RESP)).filter((f) => f.startsWith('subscription_')).sort((p, q) => p.split('_').pop().localeCompare(q.split('_').pop()));
    const latest = subs.length ? JSON.parse(await readFile(path.join(RESP, subs[subs.length - 1]), 'utf8')) : null;
    L.push(`- Live calls logged by this script: **${log.length}** (${Object.entries(byEndpoint).map(([k, v]) => `${k}: ${v}`).join('; ')}).`);
    if (latest) L.push(`- CardSight's own counter for this key at ${latest.savedAt}: **${latest.response?.api_keys?.[0]?.calls ?? '?'}** calls this month (all keys: ${latest.response?.calls ?? '?'}).`);
    L.push('- The counter lags a few minutes behind (it read 6 right after 26 scans). Compare the two numbers above after a quiet period to see how one scan is billed; re-read with `--usage`.');
  }
  L.push('');

  L.push('## Prices', '');
  for (const { n, p, note } of pricing) {
    if (note) { L.push(`- card${n}: ${note}`); continue; }
    if (!p) { L.push(`- card${n}: not called yet`); continue; }
    const raw = p.response?.raw?.count ?? 0;
    const graded = (p.response?.graded ?? []).reduce((t, g) => t + (g.grades ?? []).length, 0);
    L.push(`- card${n}: HTTP ${p.status}; raw records ${raw}; graded groups ${graded}; total ${p.response?.meta?.total_records ?? '?'}; last sale ${p.response?.meta?.last_sale_date ?? '?'}; messages: ${(p.response?.messages ?? []).map((m) => m.message).join(' / ') || 'none'}`);
  }
  L.push('', '## Catalog images', '');
  L.push(image ? `- card${firstMatch.n}: HTTP ${image.status}, ${image.response?.contentType ?? '?'}, ${image.response?.size ?? '?'} bytes (image not kept: CardSight terms forbid storing it)` : '- not checked yet');
  L.push('', '## Coverage of my players', '');
  for (const { name, q } of coverage) {
    L.push(q ? `- ${name}: HTTP ${q.status}, ${q.response?.total_count ?? '?'} cards in the catalog` : `- ${name}: not checked yet`);
  }

  L.push('', '## Card by card', '');
  L.push('| # | Answer | CardSight top match | Conf. | Card | Parallel (expected → CardSight top) | Slab | ms | Dry run |', '|---|---|---|---|---|---|---|---|---|');
  for (const x of rows) {
    const ans = `${x.a.player}, ${x.a.year} ${x.a.set} #${x.a.card_number}${x.a.serial_number ? ' ' + x.a.serial_number : ''}`;
    let got = x.r ? (x.c.name ? `${x.c.name}, ${x.c.year ?? ''} ${x.c.releaseName ?? ''} / ${x.c.setName ?? ''} #${x.c.number ?? ''}`
      : x.setLevel ? `set only: ${x.c.releaseName ?? ''} / ${x.c.setName ?? ''}` : (x.r.error || `no match (HTTP ${x.r.status})`)) : 'not run';
    if (x.suggIndex >= 0) got += ` (right card is suggestion ${x.suggIndex + 1})`;
    if (x.slab?.labelText?.length) got += ` (slab label read: ${x.slab.labelText.join(' / ')})`;
    const par = `${x.exp || 'base'} → ${x.topPar ? `${x.topPar.name}${x.topPar.confidence ? ` (${x.topPar.confidence})` : ''}` : 'none'}`;
    const slab = x.slab ? `${x.slab.company?.name ?? ''} ${x.slab.grade?.value ?? ''} ${x.slab.certNumber ?? ''}`.trim() : '';
    const dry = `${x.dry.right ? '✅' : '❌'}${x.dry.sawBack ? ' (saw back)' : ''}`;
    L.push(`| ${x.n} | ${ans} | ${got} | ${x.conf} | ${x.r ? (x.rightCard ? '✅' : '❌') : ''} | ${par} ${x.rightParallel ? '✅' : x.r ? '❌' : ''} | ${slab} | ${x.r?.ms ?? ''} | ${dry} |`);
  }
  L.push('', 'Raw responses: scripts/scanner-test/responses/ (local only). Call log: scripts/scanner-test/api_calls.jsonl.');
  await writeFile(REPORT, L.join('\n') + '\n');
  console.log(`\nReport written to ${path.relative(ROOT, REPORT)}`);
  console.log(`Saved responses: ${(await readdir(RESP)).length} files. Right card: ${pct((x) => x.rightCard, have)}.`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
