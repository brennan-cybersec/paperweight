// read-card: Claude Haiku reads a card's front and back in one call; Claude Opus reads it
// only when Haiku is highly unsure or can't name the player. The Claude key never leaves
// Supabase. Every call is logged in api_calls, and each read becomes an unconfirmed row in
// scans (the app confirms it in step 5).
//
// Request (POST, signed-in user):
//   { "front": "<base64 JPEG>", "back": "<base64 JPEG>" }   read a card (live mode only)
//   { "replay": "02" }                                        dev mode: a saved step 2 answer, free
//
// Secrets: ANTHROPIC_API_KEY. Optional: READ_CARD_MODE ("replay", the default, or "live"),
// MONTHLY_LIMIT_USD (default 5; live calls stop once api_calls reaches it this month).

import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.22.0/helpers/zod';
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { z } from 'npm:zod@4.6.7';

import { SYSTEM } from './prompt.ts';
import replay from './replay.json' with { type: 'json' };

const MODELS = {
  haiku: { id: 'claude-haiku-5-5', inPerM: 0.10, outPerM: 0.50 },
  opus: { id: 'claude-opus-5-5', inPerM: 4.00, outPerM: 20.00 },
} as const;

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
type Read = z.infer<typeof CardRead>;

type CallLog = {
  service: 'claude'; model: string; endpoint: string; status: number; ms: number;
  input_tokens: number; output_tokens: number; cost_usd: number; live: boolean; error?: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function askClaude(client: Anthropic, model: keyof typeof MODELS, front: string, back: string) {
  const m = MODELS[model];
  const t0 = performance.now();
  const log: CallLog = { service: 'claude', model: m.id, endpoint: 'POST /v1/messages', status: 200, ms: 0,
    input_tokens: 0, output_tokens: 0, cost_usd: 0, live: true };
  try {
    const res = await client.messages.parse({
      model: m.id,
      max_tokens: 8000,
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: 'Front:' },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: front } },
          { type: 'text', text: 'Back:' },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: back } },
          { type: 'text', text: 'Identify this card from its front and back.' },
        ],
      }],
      output_config: { format: zodOutputFormat(CardRead) },
    });
    const u = res.usage;
    log.input_tokens = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    log.output_tokens = u.output_tokens ?? 0;
    log.cost_usd = +((log.input_tokens * m.inPerM + log.output_tokens * m.outPerM) / 1e6).toFixed(6);
    if (!res.parsed_output) log.error = `no answer (stop_reason: ${res.stop_reason})`;
    return { read: res.parsed_output as Read | null, log };
  } catch (e) {
    log.status = (e as { status?: number }).status ?? 0;
    log.error = e instanceof Error ? e.message : String(e);
    return { read: null, log };
  } finally {
    log.ms = Math.round(performance.now() - t0);
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  // who is calling: a signed-in user, checked against Supabase Auth
  const url = Deno.env.get('SUPABASE_URL')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userError } = await asUser.auth.getUser(authHeader.replace(/^Bearer /, ''));
  if (userError || !userData.user) return json({ error: 'Sign in first.' }, 401);
  const userId = userData.user.id;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let body: { front?: string; back?: string; replay?: string };
  try { body = await req.json(); } catch { return json({ error: 'Send JSON.' }, 400); }

  const mode = Deno.env.get('READ_CARD_MODE') === 'live' ? 'live' : 'replay';
  let read: Read | null = null;
  let model = '';
  const logs: CallLog[] = [];

  if (body.replay) {
    // dev mode: a saved answer from step 2, no Claude call, no cost
    const saved = (replay as Record<string, { model: string; ms: number; read: Read }>)[body.replay];
    if (!saved) return json({ error: `No saved answer for card "${body.replay}". Use 01 to 26.` }, 404);
    read = saved.read;
    model = saved.model;
    logs.push({ service: 'claude', model, endpoint: 'POST /v1/messages (replay)', status: 200, ms: 0,
      input_tokens: 0, output_tokens: 0, cost_usd: 0, live: false });
  } else {
    if (mode !== 'live') return json({ error: 'Dev mode: live reads are off. Send { "replay": "01" }, or set READ_CARD_MODE=live for a real test.' }, 403);
    if (!body.front || !body.back) return json({ error: 'Send both photos: front and back.' }, 400);

    const limit = Number(Deno.env.get('MONTHLY_LIMIT_USD') ?? '5');
    const monthStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
    const { data: spentRows, error: spentError } = await admin.from('api_calls').select('cost_usd').gte('created_at', monthStart);
    if (spentError) return json({ error: `Couldn't check this month's spending: ${spentError.message}` }, 500);
    const spent = (spentRows ?? []).reduce((t, r) => t + Number(r.cost_usd), 0);
    if (spent >= limit) return json({ error: `This month's scan budget ($${limit}) is used up.` }, 402);

    const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
    const haiku = await askClaude(client, 'haiku', body.front, body.back);
    logs.push(haiku.log);
    read = haiku.read;
    model = MODELS.haiku.id;
    if (!read || read.confidence === 'highly_unsure' || !read.player) {
      const opus = await askClaude(client, 'opus', body.front, body.back);
      logs.push(opus.log);
      if (opus.read) { read = opus.read; model = MODELS.opus.id; }
    }
  }

  // save the read as an unconfirmed scan, then log every call against it
  // a failed write is reported back (logged: false), never hidden
  const problems: string[] = [];
  let scanId: string | null = null;
  if (read) {
    const { data: scan, error: scanError } = await admin.from('scans')
      .insert({ user_id: userId, model, confidence: read.confidence, result: read })
      .select('id').single();
    if (scanError) problems.push(`scans: ${scanError.message}`);
    scanId = scan?.id ?? null;
  }
  const { error: logError } = await admin.from('api_calls').insert(logs.map((l) => ({ ...l, user_id: userId, scan_id: scanId })));
  if (logError) problems.push(`api_calls: ${logError.message}`);
  if (problems.length) console.error('read-card logging failed:', problems.join('; '));

  if (!read) return json({ error: logs.at(-1)?.error ?? 'Claude gave no answer.', calls: logs.length, logged: !problems.length }, 502);
  return json({
    logged: !problems.length,
    ...(problems.length ? { log_errors: problems } : {}),
    scan_id: scanId,
    model,
    replay: !!body.replay,
    read,
    ms: logs.reduce((t, l) => t + l.ms, 0),
    cost_usd: +logs.reduce((t, l) => t + l.cost_usd, 0).toFixed(6),
  });
});
