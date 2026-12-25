#!/usr/bin/env node
// Step 2 part 3: runs the 26 test cards through Claude Haiku 5.5 and Claude Opus 5.5,
// scores them against test-cards/answers.csv, and writes report_claude.md.
//
//   node scripts/scanner-test/claude.mjs          replay saved responses only (no API calls)
//   node scripts/scanner-test/claude.mjs --live   call Claude for anything not saved yet
//   add --force to re-call cards that already have a saved response, --only=01 for one card
//
// Setup once:  cd scripts/scanner-test && npm install
// Reads ANTHROPIC_API_KEY from the root .env (never printed). Responses are saved in
// claude-responses/ (the dev mode data); every live call is logged in api_calls.jsonl
// with its tokens and cost. A run stops itself if it would spend more than MAX_SPEND.
//
// What it runs, per card:
//   haiku_front   Haiku reads the front
//   haiku_both    Haiku reads the front and back
//   opus_front    Opus reads the front (comparison only)
//   opus_both     Opus reads front and back, only where Haiku is still highly unsure
//   haiku_both_v2      round 2 (Dec 18): Haiku, front and back, with the season rule
//   haiku_both_v2_low  the same at effort "low", to see if it gets faster
//   haiku_both_v3      round 3: the season rule, with a year printed on the card or slab label winning
//   haiku_both_v4      round 4 (Dec 24): round 3 plus how to name autographs, patch autographs and relics.
//                      Also run on EXTRAS, signed cards of mine. Their photos stay out of git (.img-cache/).
// The app's flow is simulated from these: Haiku front -> if not sure, Haiku front+back
// -> if still highly unsure (or no player), Opus front+back.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { readFile, writeFile, mkdir, appendFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CARDS = path.join(ROOT, 'test-cards');
const RESP = path.join(HERE, 'claude-responses');
const IMG = path.join(HERE, '.img-cache');
const LOG = path.join(HERE, 'api_calls.jsonl');
const REPORT = path.join(HERE, 'report_claude.md');

const LIVE = process.argv.includes('--live');
const FORCE = process.argv.includes('--force');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7); // e.g. --only=01 for a one-card check
const MAX_SPEND = 3.0; // USD, per run
const LONG_EDGE = 1568; // px; shrinking keeps scans fast and cheap

const MODELS = {
  haiku: { id: 'claude-haiku-5-5', inPerM: 0.10, outPerM: 0.50 },
  opus: { id: 'claude-opus-5-5', inPerM: 4.00, outPerM: 20.00 },
};

// ---------- what Claude returns ----------

const CardRead = z.object({
  player: z.string(),
  year: z.string(),
  set: z.string(),
  card_number: z.string(),
  parallel: z.string(),
  serial_number: z.string(),
  grade: z.string(),
  confidence: z.enum(['sure', 'unsure', 'highly_unsure']),
  unsure_about: z.string(),
  alternatives: z.array(z.object({
    player: z.string(), year: z.string(), set: z.string(), card_number: z.string(), parallel: z.string(),
  })),
});

const SYSTEM = `You identify basketball and football trading cards from phone photos for a collector's app. Read what is printed on the card; never invent details you cannot see or know.

Fields:
- player: the player's full name.
- year: the season as the card's maker prints it. Basketball spans two years ("2026-27"); football is one year ("2026"). On a back, the copyright line (for example "© 2026 The Topps Company") helps.
- set: brand and product, for example "Topps", "Bowman", "Bowman Chrome", "Bowman Chrome University", "Panini Select".
- card_number: exactly as printed, with any prefix ("139", "BCP-175", "NL-35"). Empty if it is not visible in the photos you have; on most cards it is printed only on the back.
- parallel: "Base" for a regular card, otherwise the parallel's name ("Gold Refractor", "Yellow", "Holo Foil", "Storm"). If the card is an insert, name the insert too ("No Limit insert"). Add "RC" if it has a rookie card logo.
- serial_number: a stamped number like "46/50", or empty.
- grade: "Raw", unless the card is in a grading company's slab: then the grader and grade, like "PSA 9". A magnetic holder or top loader is still Raw.
- confidence: "sure" if you would bet the player, year, set and parallel are all right. "unsure" if any of them could be wrong. "highly_unsure" if you cannot tell the player or the set, or the photo cannot be read.
- unsure_about: if not sure, say briefly what is uncertain; otherwise empty.
- alternatives: if not sure, up to 3 other cards it could be; otherwise an empty list.

Fill every field; use an empty string for anything you cannot tell.`;

// Round 2 (Dec 18): round 1 read "© 2026" on 2026-27 cards as 2025-26, so the year line gets a rule.
const YEAR_V1 = SYSTEM.split('\n').find((l) => l.startsWith('- year:'));
const YEAR_V2 = `- year: the season the card is from, as its maker names it. Basketball spans two years ("2026-27"); football is one year ("2026"). Work it out in this order:
  1. If the back has a stats table, the card is from the season AFTER the last row. Basketball: a last row of "25-26" or "2025-26" means 2026-27. Football: a last row of "2025" means 2026. College stats count the same way.
  2. If there are no stats, use the copyright line: "© 2026" means a 2026-27 basketball card or a 2026 football card.
  3. Never give the last stats season itself as the card's year.
  New products come out after your training data ends, so a year later than any product you know is normal. Trust what is printed.`;
const SYSTEM_V2 = SYSTEM.replace(YEAR_V1, YEAR_V2);
// Round 3: on card 26 the rule beat "2025 Select" printed on the slab label, so a printed product year comes first.
const SYSTEM_V3 = SYSTEM_V2.replace('Work it out in this order:\n  1.',
  'Work it out in this order:\n  0. If the product\'s year is printed on the card or a grading slab\'s label ("2025 Select", "2026 Bowman Chrome"), use it.\n  1.');
if (SYSTEM_V3 === SYSTEM_V2) throw new Error('round 3 rule not added');
// Round 4: Haiku called a signed card "Base RC" although its slab label prints "AUTOGRAPH".
const PARALLEL_V3 = SYSTEM_V3.split('\n').find((l) => l.startsWith('- parallel:'));
const PARALLEL_V4 = `${PARALLEL_V3}
  Also say if the card is signed or holds a piece of material, after any color: "Autograph" for a signed card, "Patch Autograph" for a signed card with a piece of jersey or patch in it, "Relic" for a piece with no signature. Examples: "Autograph RC", "Gold Refractor Patch Autograph". Go by what is printed: a slab label that says "AUTOGRAPH" or "AUTO", or a back that says the card is autographed, signed, or contains a relic or memorabilia. A signature printed as part of the design is not an autograph, and a picture of a jersey is not a relic. If neither applies, add nothing.`;
const SYSTEM_V4 = SYSTEM_V3.replace(PARALLEL_V3, () => PARALLEL_V4);
if (SYSTEM_V4 === SYSTEM_V3) throw new Error('round 4 rule not added');

const EXTRAS = [
  { number: 'signed01', file: 'signed01.jpg', player: 'Mikel Brown Jr.', year: '2023', set: 'Topps Chrome Overtime Elite',
    card_number: 'A-MBJ', parallel: 'Autograph', serial_number: '', grade: 'PSA 10' },
];

// ---------- helpers (same scoring rules as run.mjs) ----------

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
const normNum = (s) => norm(s).replace(/^#/, '').replace(/[\s-]/g, '').replace(/^0+(?=\d)/, '');
const year4 = (s) => (s ?? '').toString().match(/\d{4}/)?.[0] ?? '';
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const money = (x) => `$${x.toFixed(x < 0.01 ? 5 : 4)}`;

const NOT_PARALLEL = ['base', 'rc', 'insert', '1st bowman', 'die-cut', 'die cut', 'concourse', 'parallel',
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

// ---------- images: upright, shrunk, no location data ----------

const ROTATE = { 'Rotate 90 CW': 90, 'Rotate 180': 180, 'Rotate 270 CW': 270 };
async function prepImage(file) {
  const out = path.join(IMG, file);
  if (existsSync(out)) return out;
  await copyFile(path.join(CARDS, file), out);
  const orient = execFileSync('exiftool', ['-s', '-s', '-s', '-Orientation', out]).toString().trim();
  if (ROTATE[orient]) execFileSync('sips', ['-r', String(ROTATE[orient]), out], { stdio: 'ignore' });
  execFileSync('sips', ['-Z', String(LONG_EDGE), out], { stdio: 'ignore' });
  execFileSync('exiftool', ['-all=', '-overwrite_original', out], { stdio: 'ignore' });
  return out;
}

// ---------- one Claude call: replay if saved, else live (logged and saved) ----------

let client = null;
let spent = 0;

async function ask(modelKey, label, card, images, { system = SYSTEM, effort } = {}) {
  const f = path.join(RESP, `${label}.json`);
  if (existsSync(f) && !FORCE) return JSON.parse(await readFile(f, 'utf8'));
  if (!LIVE) return null;
  if (spent > MAX_SPEND) throw new Error(`Stopped: this run has spent ${money(spent)}, over the $${MAX_SPEND} limit.`);
  const m = MODELS[modelKey];
  const content = [];
  for (const [name, p] of images) {
    content.push({ type: 'text', text: `${name}:` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: (await readFile(p)).toString('base64') } });
  }
  content.push({ type: 'text', text: images.length > 1 ? 'Identify this card from its front and back.' : 'Identify this card from its front.' });

  const t0 = performance.now();
  let res = null, error = '';
  try {
    res = await client.messages.parse({
      model: m.id,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content }],
      output_config: { format: zodOutputFormat(CardRead), ...(effort ? { effort } : {}) },
    });
  } catch (e) {
    error = `${e.constructor?.name ?? 'Error'}: ${e.message ?? e}`;
  }
  const ms = Math.round(performance.now() - t0);
  const u = res?.usage ?? {};
  const inTok = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  const outTok = u.output_tokens ?? 0;
  const cost = (inTok * m.inPerM + outTok * m.outPerM) / 1e6;
  spent += cost;

  const entry = { at: new Date().toISOString(), service: 'claude', model: m.id, endpoint: 'POST /v1/messages', card, label,
    status: res ? 200 : 0, ms, input_tokens: inTok, output_tokens: outTok, cost_usd: +cost.toFixed(6), error: error || undefined, live: true };
  await appendFile(LOG, JSON.stringify(entry) + '\n');
  const saved = { label, model: m.id, ms, savedAt: entry.at, stop_reason: res?.stop_reason ?? '', error,
    usage: { input_tokens: inTok, output_tokens: outTok }, cost_usd: entry.cost_usd, read: res?.parsed_output ?? null };
  if (error) {
    // not saved, so the next --live run tries again; a billing or key problem stops the run
    process.stdout.write(`${label}: ${error}\n`);
    if (/credit balance|authentication|invalid x-api-key|permission/i.test(error)) throw new Error('Stopped: fix the Claude account (credits or key), then run again.');
    return null;
  }
  await writeFile(f, JSON.stringify(saved, null, 2));
  process.stdout.write(`${label.padEnd(18)} ${String(ms).padStart(6)} ms  ${money(cost)}  ${saved.read?.confidence ?? error ?? res?.stop_reason}\n`);
  return saved;
}

// ---------- scoring ----------

function score(a, read) {
  if (!read) return { read: null, player: false, year: false, set: false, number: false, numberGiven: false,
    parallel: false, serial: false, grade: false, rightCard: false, wrong: false, conf: 'none' };
  // "Patrick Mahomes II" and "Patrick Mahomes" are the same player
  const name = (x) => norm(x).replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
  const player = name(read.player) === name(a.player);
  const year = year4(read.year) === year4(a.year);
  // "Panini" is the maker, not the product: "Select" and "Panini Select" are the same set
  const setWords = (x) => norm(x).split(' ').filter((w) => w && w !== 'panini');
  const set = setWords(a.set).every((w) => setWords(read.set).includes(w));
  const numberGiven = !!normNum(read.card_number);
  const number = numberGiven && normNum(read.card_number) === normNum(a.card_number);
  const exp = expectedParallel(a.parallel);
  const parallel = parallelMatches(exp, expectedParallel(read.parallel) || 'base')
    && insertName(`${read.set} ${read.parallel}`) === insertName(a.parallel);
  const serial = norm(read.serial_number).replace(/\s/g, '') === norm(a.serial_number).replace(/\s/g, '');
  const grade = norm(read.grade) === norm(a.grade || 'Raw');
  // wrong: something it named is wrong (a blank card number is not counted as wrong)
  const wrong = !player || !year || !set || (numberGiven && !number);
  return { read, player, year, set, number, numberGiven, parallel, serial, grade,
    rightCard: player && year && set && number, wrong, conf: read.confidence };
}

// ---------- main ----------

async function main() {
  await mkdir(RESP, { recursive: true });
  await mkdir(IMG, { recursive: true });
  if (LIVE) {
    try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env */ }
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is missing from the root .env');
    client = new Anthropic();
    console.log(`LIVE mode: Claude is called for anything not saved yet (run limit $${MAX_SPEND}).`);
  } else console.log('Replay mode: no API calls. Use --live to call Claude.');

  const answers = parseCsv(await readFile(path.join(CARDS, 'answers.csv'), 'utf8'))
    .filter((a) => !ONLY || a.number === ONLY);
  const rows = [];
  for (const a of answers) {
    const front = await prepImage(a.file);
    const back = await prepImage(a.file.replace('.jpg', '_back.jpg'));
    const n = a.number;
    const hf = await ask('haiku', `haiku_front_${n}`, n, [['Front', front]]);
    const hb = await ask('haiku', `haiku_both_${n}`, n, [['Front', front], ['Back', back]]);
    const of = await ask('opus', `opus_front_${n}`, n, [['Front', front]]);
    const both = [['Front', front], ['Back', back]];
    const h2 = await ask('haiku', `haiku_both_v2_${n}`, n, both, { system: SYSTEM_V2 });
    const h2low = await ask('haiku', `haiku_both_v2_low_${n}`, n, both, { system: SYSTEM_V2, effort: 'low' });
    const h3 = await ask('haiku', `haiku_both_v3_${n}`, n, both, { system: SYSTEM_V3 });
    const h4 = await ask('haiku', `haiku_both_v4_${n}`, n, both, { system: SYSTEM_V4 });

    // the app's flow
    const flipped = !hf?.read || hf.read.confidence !== 'sure';
    const haikuFinal = flipped ? hb : hf;
    const needOpus = !haikuFinal?.read || haikuFinal.read.confidence === 'highly_unsure' || !haikuFinal.read.player;
    const ob = needOpus ? await ask('opus', `opus_both_${n}`, n, [['Front', front], ['Back', back]]) : null;
    const final = needOpus ? ob : haikuFinal;
    const flowCost = (hf?.cost_usd ?? 0) + (flipped ? hb?.cost_usd ?? 0 : 0) + (needOpus ? ob?.cost_usd ?? 0 : 0);
    const flowMs = (hf?.ms ?? 0) + (flipped ? hb?.ms ?? 0 : 0) + (needOpus ? ob?.ms ?? 0 : 0);

    rows.push({ a, n, hf, hb, of, ob, h2, h2low, h3, h4, flipped, needOpus, flowCost, flowMs,
      s: { hf: score(a, hf?.read), hb: score(a, hb?.read), of: score(a, of?.read), ob: ob ? score(a, ob.read) : null,
        h2: h2 ? score(a, h2.read) : null, h2low: h2low ? score(a, h2low.read) : null, h3: h3 ? score(a, h3.read) : null, h4: h4 ? score(a, h4.read) : null,
        haikuFinal: score(a, haikuFinal?.read), final: score(a, final?.read) } });
  }

  // --repeat=02,22: read cards 4 more times each with rounds 3 and 4, to tell a real change from chance
  const repeat = process.argv.find((x) => x.startsWith('--repeat='))?.slice(9).split(',') ?? [];
  for (const a of [...answers, ...EXTRAS].filter((x) => repeat.includes(x.number))) {
    const pair = [['Front', path.join(IMG, a.file)], ['Back', path.join(IMG, a.file.replace('.jpg', '_back.jpg'))]];
    for (const [v, system] of [['v3', SYSTEM_V3], ['v4', SYSTEM_V4]]) for (let i = 1; i <= 4; i++) {
      const r = await ask('haiku', `haiku_both_${v}_${a.number}_r${i}`, a.number, pair, { system });
      if (r?.read) console.log(`  ${v} ${a.number}: ${r.read.set} | ${r.read.parallel} | ${r.read.confidence}`);
    }
  }

  const extras = [];
  for (const a of EXTRAS.filter((e) => !ONLY || e.number === ONLY)) {
    const front = path.join(IMG, a.file), back = path.join(IMG, a.file.replace('.jpg', '_back.jpg'));
    const h4 = await ask('haiku', `haiku_both_v4_${a.number}`, a.number, [['Front', front], ['Back', back]], { system: SYSTEM_V4 });
    if (h4) extras.push({ a, n: a.number, h4, s: { h4: score(a, h4.read) } });
  }

  const have = rows.filter((r) => r.hf && r.hb && r.of);
  if (!have.length) { console.log('No saved responses yet. Run with --live.'); return; }
  await writeFile(REPORT, report(rows, extras));
  console.log(`\nWrote ${path.relative(ROOT, REPORT)}${LIVE ? `; this run spent ${money(spent)}` : ''}.`);
}

// ---------- report ----------

const hitWord = (p) => { // what kind of hit a parallel names
  const t = norm(p), auto = /\bauto(graph)?s?\b|\bsigned\b/.test(t), piece = /\b(patch|relic|jersey|memorabilia)\b/.test(t);
  return auto ? (piece ? 'patch autograph' : 'autograph') : piece ? 'relic' : 'none';
};

function report(rows, extras = []) {
  const N = rows.length;
  const cnt = (k, f) => rows.filter((r) => r.s[k] && f(r.s[k], r)).length;
  const pct = (x) => `${x}/${N}`;
  const calls = (k) => rows.map((r) => r[k]).filter(Boolean);
  const cost = (k) => calls(k).reduce((t, c) => t + (c.cost_usd ?? 0), 0);
  const ms = (k) => median(calls(k).map((c) => c.ms));
  const avgTok = (k, f) => Math.round(calls(k).reduce((t, c) => t + c.usage[f], 0) / Math.max(1, calls(k).length));

  const col = (k, label) => [label,
    pct(cnt(k, (s) => s.player)), pct(cnt(k, (s) => s.year)), pct(cnt(k, (s) => s.set)),
    pct(cnt(k, (s) => s.number)), pct(cnt(k, (s) => s.parallel)), pct(cnt(k, (s) => s.rightCard)),
    pct(cnt(k, (s) => s.rightCard && s.parallel)),
    pct(cnt(k, (s) => s.wrong && s.conf === 'sure')),
    `${(ms(k) / 1000).toFixed(1)} s`, money(cost(k) / Math.max(1, calls(k).length))];

  const flowRight = cnt('final', (s) => s.rightCard);
  const flowRightPar = cnt('final', (s) => s.rightCard && s.parallel);
  const flips = rows.filter((r) => r.flipped).length;
  const opusUsed = rows.filter((r) => r.needOpus).length;
  const flowCostAvg = rows.reduce((t, r) => t + r.flowCost, 0) / N;
  const flowMsMed = median(rows.map((r) => r.flowMs));

  // does Haiku's confidence catch its mistakes? (Haiku's final answer in the flow)
  const hfin = rows.map((r) => r.s.haikuFinal);
  const wrongBy = (c) => hfin.filter((s) => !s.rightCard && s.conf === c).length;
  const rightBy = (c) => hfin.filter((s) => s.rightCard && s.conf === c).length;

  const show = (s) => {
    if (!s?.read) return '(none)';
    const r = s.read;
    const mark = (ok) => (ok ? '' : '✗');
    return `${r.player}${mark(s.player)}, ${r.year}${mark(s.year)}, ${r.set}${mark(s.set)}, #${r.card_number || '?'}${s.numberGiven ? mark(s.number) : ''}, ${r.parallel}${mark(s.parallel)}${r.serial_number ? `, ${r.serial_number}` : ''}${r.grade && r.grade !== 'Raw' ? `, ${r.grade}` : ''} (${r.confidence.replace('_', ' ')})`;
  };

  const L = [];
  L.push('# Scanner test, part 3: Claude Haiku 5.5 and Opus 5.5', '');
  L.push(`Generated by \`scripts/scanner-test/claude.mjs\` on ${new Date().toISOString().slice(0, 10)}. Scored against \`test-cards/answers.csv\` (26 cards).`, '');
  L.push('Photos were turned upright, shrunk to 1,568 px on the long edge and stripped of metadata before sending. "Right card" means the player, year, set and card number all match. A card number left blank counts as not right, but not as wrong.', '');

  if (rows.some((r) => r.h2)) {
    L.push('## Rounds 2 and 3: the season rule (Dec 18)', '');
    L.push('Round 1 read "© 2026" on 2026-27 cards as 2025-26. Round 2 adds a rule to Haiku\'s instructions: the card is from the season after the last stats row; with no stats, from the copyright year. Haiku reads the front and back together in one call. Round 3 adds one line: a product year printed on the card or a slab label wins.', '');
    L.push('| | Player | Year | Set | Card # | Parallel | Right card | Right card + parallel | Wrong but "sure" | Median time | Cost per call |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const [k, label] of [['hb', 'Round 1: front + back'], ['h2', 'Round 2: + season rule'], ['h2low', 'Round 2: + season rule, effort low'], ['h3', 'Round 3: + printed year wins'], ['h4', 'Round 4: + names autographs and relics']])
      if (rows.some((r) => r.s[k])) L.push(`| ${col(k, label).join(' | ')} |`);
    L.push('');
    for (const [k, label] of [['h2', 'Round 2'], ['h2low', 'Round 2, effort low'], ['h3', 'Round 3'], ['h4', 'Round 4']]) {
      if (!rows.some((r) => r.s[k])) continue;
      const by = (c, ok) => rows.filter((r) => r.s[k] && r.s[k].conf === c && r.s[k].rightCard === ok).length;
      L.push(`${label}, by what Haiku said: ${['sure', 'unsure', 'highly_unsure'].map((c) => `${c.replace('_', ' ')} ${by(c, true)} right / ${by(c, false)} not`).join('; ')}.`, '');
      const miss = rows.filter((r) => r.s[k] && !(r.s[k].rightCard && r.s[k].parallel));
      if (miss.length) L.push(`${label} misses:`, '', ...miss.map((r) => `* ${r.n} (answer: ${r.a.player}, ${r.a.year}, ${r.a.set}, #${r.a.card_number}, ${r.a.parallel}): ${show(r.s[k])}`), '');
    }
  }

  if (rows.some((r) => r.h4)) {
    const falseHits = rows.filter((r) => r.h4?.read && hitWord(r.h4.read.parallel) !== hitWord(r.a.parallel));
    L.push('## Round 4: autographs, patch autographs and relics (Dec 24)', '');
    L.push(`None of the 26 test cards is signed or has a relic. Wrongly called one: ${falseHits.length}${falseHits.length ? ` (${falseHits.map((r) => `${r.n}: ${r.h4.read.parallel}`).join('; ')})` : ''}.`, '');
    L.push('Two slips the table above doesn\'t show, because its scoring is lenient: card 02 gained an "RC" that isn\'t on the card, and card 22\'s set was read as "Bowman Chrome University" instead of "Bowman Chrome" (both marked unsure). Round 3 had neither. Each card was then read 4 more times with each round\'s instructions, and neither slip came back in any of those 16 reads. So round 4 slipped 1 time in 5 on each card and round 3 0 in 5: too few reads to say whether that is chance. The 16 repeat calls cost $0.0162 and are in `api_calls.jsonl`, but not in the Billing total below.', '');
    L.push('Signed cards of mine (not in the table above):', '');
    for (const e of extras) L.push(`* ${e.n} (answer: ${e.a.player}, ${e.a.year}, ${e.a.set}, #${e.a.card_number}, ${e.a.parallel}, ${e.a.grade}): ${show(e.s.h4)}. Type read as: ${hitWord(e.h4.read?.parallel)}.`);
    L.push('');
  }

  L.push('## The app\'s flow', '');
  L.push('Haiku reads the front. If it isn\'t sure, the app asks for the back and Haiku reads both. If it\'s still highly unsure, Opus reads both.', '');
  L.push('| | Result |', '|---|---|');
  L.push(`| Right card in the end | **${flowRight}/${N}** |`);
  L.push(`| Right card and right parallel | **${flowRightPar}/${N}** |`);
  L.push(`| Wrong, with Haiku or Opus saying "sure" | ${cnt('final', (s) => s.wrong && s.conf === 'sure')}/${N} |`);
  L.push(`| Cards that needed the back (Haiku not sure of the front) | ${flips}/${N} |`);
  L.push(`| Cards that went to Opus (Haiku highly unsure) | ${opusUsed}/${N} |`);
  L.push(`| Average cost per scan | ${money(flowCostAvg)} |`);
  L.push(`| Cost of 300 scans a month at this rate | $${(flowCostAvg * 300).toFixed(2)} |`);
  L.push(`| Median time per scan (all calls in the flow) | ${(flowMsMed / 1000).toFixed(1)} s |`, '');

  L.push('## Each model on its own', '');
  L.push('| | Player | Year | Set | Card # | Parallel | Right card | Right card + parallel | Wrong but "sure" | Median time | Cost per call |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, label] of [['hf', 'Haiku, front'], ['hb', 'Haiku, front + back'], ['of', 'Opus, front']]) L.push(`| ${col(k, label).join(' | ')} |`);
  L.push('');
  L.push(`Average tokens per call: Haiku front ${avgTok('hf', 'input_tokens')} in / ${avgTok('hf', 'output_tokens')} out; Haiku front + back ${avgTok('hb', 'input_tokens')} in / ${avgTok('hb', 'output_tokens')} out; Opus front ${avgTok('of', 'input_tokens')} in / ${avgTok('of', 'output_tokens')} out (output includes thinking).`, '');
  L.push('For comparison (part 2): CardSight got the right card on the first try 12/26, the right parallel 8/26, and was confidently wrong 4/26, at a median 2.4 s. The dry run (Claude Code, Opus, reading slowly) got 26/26 players and 24/26 parallels.', '');

  L.push('## Does Haiku know when it\'s wrong?', '');
  L.push('Haiku\'s final answer in the flow (front, or front + back after a flip), by what it said:', '');
  L.push('| Haiku said | Right card | Not the right card |', '|---|---|---|');
  for (const c of ['sure', 'unsure', 'highly_unsure']) L.push(`| ${c.replace('_', ' ')} | ${rightBy(c)} | ${wrongBy(c)} |`);
  L.push('');
  L.push('"Not the right card" includes a blank card number. The cards that matter are wrong ones marked "sure": the app would show them as matched.', '');

  L.push('## Card by card', '');
  L.push('| # | Answer | Haiku, front | Haiku, front + back | Opus, front | Flow used | Final right? |');
  L.push('|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const a = r.a;
    const ans = `${a.player}, ${a.year}, ${a.set}, #${a.card_number}, ${a.parallel}${a.serial_number ? `, ${a.serial_number}` : ''}${a.grade && a.grade !== 'Raw' ? `, ${a.grade}` : ''}`;
    const flow = r.needOpus ? 'Haiku, back, Opus' : r.flipped ? 'Haiku, back' : 'Haiku front';
    const fin = r.s.final.rightCard ? (r.s.final.parallel ? 'yes' : 'card yes, parallel no') : 'no';
    L.push(`| ${r.n} | ${ans} | ${show(r.s.hf)} | ${show(r.s.hb)} | ${show(r.s.of)} | ${flow} | ${fin} |`);
  }
  L.push('', '✗ marks a field that doesn\'t match the answer key.', '');

  const unsureNotes = rows.filter((r) => r.hf?.read?.unsure_about).map((r) => `* ${r.n}, Haiku front: ${r.hf.read.unsure_about}`);
  if (unsureNotes.length) L.push('## What Haiku said it was unsure about', '', ...unsureNotes, '');

  const errs = rows.flatMap((r) => [r.hf, r.hb, r.of, r.ob, r.h2, r.h2low, r.h3, r.h4]).filter((c) => c && (c.error || !c.read));
  if (errs.length) L.push('## Errors', '', ...errs.map((c) => `* ${c.label}: ${c.error || c.stop_reason || 'no answer'}`), '');

  const K = ['hf', 'hb', 'of', 'ob', 'h2', 'h2low', 'h3', 'h4'];
  const total = K.reduce((t, k) => t + cost(k), 0) + extras.reduce((t, e) => t + e.h4.cost_usd, 0);
  L.push('## Billing', '', `This test: ${K.reduce((t, k) => t + calls(k).length, 0) + extras.length} calls, ${money(total)} in total, from each response's token counts at list prices (Haiku 5.5 $0.10 / $0.50 and Opus 5.5 $4 / $20 per million input / output tokens). Every live call is in \`api_calls.jsonl\`.`, '');
  return L.join('\n');
}

main().catch((e) => { console.error(e.message || e); process.exitCode = 1; });
