// Compass Verify API.
//   POST /api/verify  { csv } | { dates, returns, benchmark?, variants? }, plus meta: { name, trials, holdoutStart,
//                     turnoverPerYear, live }                       -> one verification report
//   POST /api/verify  { batch: [{ id, csv | dates+returns, meta }], thresholds? }  -> ranked batch (API key required)
//   GET  /api/verify?badge=<token>                                  -> SVG badge for a signed summary token
//   GET  /api/verify?card=<token>                                   -> JSON public summary for a signed token
//
// Auth: when VERIFY_API_KEYS (comma-separated) is set, the API needs `Authorization: Bearer <key>`; batch always does.
// Without keys (local development) single reports are open but rate-limited per hashed visitor.
// Signed summaries: with VERIFY_SIGNING_SECRET set, every report gets a token (summary + HMAC) that badges and
// share cards can show; a badge whose signature doesn't match says "unsigned" rather than trusting the claim.
// Nothing is stored: inputs are verified in memory and discarded.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { send } from './_lib.js';
import { verify, verifyBatch, publicSummary, badgeSvg, DEFAULT_THRESHOLDS } from '../verify.js';

export const MAX_BODY = 2 * 1024 * 1024; // enforced by server.js for this route
const MAX_BATCH = 200;
const PER_MINUTE_OPEN = 20;
const PER_MINUTE_KEY = 300;
const rate = new Map();

const apiKeys = () => String(process.env.VERIFY_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean);
const b64u = (s) => Buffer.from(s).toString('base64url');
const unb64u = (s) => Buffer.from(String(s), 'base64url').toString();

function keyOf(req) {
  const m = String(req.headers?.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const given = Buffer.from(m[1].trim());
  for (const k of apiKeys()) {
    const kb = Buffer.from(k);
    if (kb.length === given.length && timingSafeEqual(kb, given)) return k;
  }
  return null;
}

function visitor(req) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
  return createHash('sha256').update(`verify:${ip}`).digest('hex').slice(0, 16);
}

function limited(id, perMinute, now = Date.now()) {
  const w = Math.floor(now / 60000);
  const e = rate.get(id);
  if (!e || e.w !== w) { rate.set(id, { w, n: 1 }); if (rate.size > 5000) rate.clear(); return false; }
  e.n += 1;
  return e.n > perMinute;
}

/** Signed token for a public summary: base64url(json).hmac. Null when no signing secret is configured. */
export function signSummary(sum) {
  const secret = process.env.VERIFY_SIGNING_SECRET;
  if (!secret || !sum) return null;
  const body = b64u(JSON.stringify(sum));
  const mac = createHmac('sha256', secret).update(body).digest('base64url').slice(0, 32);
  return `${body}.${mac}`;
}

/** Returns { summary, signed } for a token; signed is false when the signature is missing or wrong. */
export function readToken(token) {
  const [body, mac] = String(token || '').split('.');
  let summary = null;
  try { summary = JSON.parse(unb64u(body)); } catch { return { summary: null, signed: false }; }
  const secret = process.env.VERIFY_SIGNING_SECRET;
  if (!secret || !mac) return { summary, signed: false };
  const want = createHmac('sha256', secret).update(body).digest('base64url').slice(0, 32);
  const ok = want.length === mac.length && timingSafeEqual(Buffer.from(want), Buffer.from(mac));
  return { summary, signed: ok };
}

/** Report without the bulky curves; the full evidence report stays available to the browser UI, not the API. */
function slim(rep) {
  if (!rep.ok) return rep;
  const { evidence, ...rest } = rep;
  return { ...rest, years: evidence.years, token: signSummary(publicSummary(rep)) };
}

function readMeta(b) {
  const num = (x) => (x == null || x === '' ? undefined : Number(x));
  return {
    name: typeof b.name === 'string' ? b.name.slice(0, 80) : undefined,
    trials: num(b.trials), holdoutStart: typeof b.holdoutStart === 'string' ? b.holdoutStart.slice(0, 10) : undefined,
    turnoverPerYear: num(b.turnoverPerYear), live: b.live === true,
  };
}

function readInput(b) {
  if (typeof b.csv === 'string') return { csv: b.csv };
  if (Array.isArray(b.dates) && Array.isArray(b.returns)) {
    return {
      dates: b.dates.slice(0, 20000), returns: b.returns.slice(0, 20000),
      benchmark: Array.isArray(b.benchmark) ? b.benchmark.slice(0, 20000) : undefined,
      variants: Array.isArray(b.variants) ? b.variants.slice(0, 100).filter((v) => Array.isArray(v?.returns)) : undefined,
    };
  }
  return null;
}

export default async function handler(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  if (req.method === 'GET') {
    const badge = url.searchParams.get('badge');
    const card = url.searchParams.get('card');
    if (badge != null) {
      const { summary, signed } = readToken(badge);
      const svg = badgeSvg(signed ? summary : summary ? { ...summary, verdict: 'unproven', label: 'unsigned', score: '' } : null);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.end(svg);
    }
    if (card != null) {
      const { summary, signed } = readToken(card);
      if (!summary) return send(res, 400, { error: 'Invalid card token' });
      return send(res, 200, { summary, signed, disclaimer: 'Compass verified the returns provided. It did not see the code and cannot confirm the returns came from real trading unless forward-tracked. Past results do not predict future results. Research and paper trading only; not investment advice.' });
    }
    return send(res, 200, { engine: 'Compass Verify', docs: 'docs/api/openapi.yaml in the repository', thresholds: DEFAULT_THRESHOLDS, auth: apiKeys().length ? 'Bearer API key' : 'open (development)' });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST with returns, or GET ?badge= / ?card=' });

  const key = keyOf(req);
  const keysOn = apiKeys().length > 0;
  if (keysOn && !key) return send(res, 401, { error: 'API key required: Authorization: Bearer <key>' });
  const who = key ? `k:${createHash('sha256').update(key).digest('hex').slice(0, 12)}` : `v:${visitor(req)}`;
  if (limited(who, key ? PER_MINUTE_KEY : PER_MINUTE_OPEN)) return send(res, 429, { error: 'Too many requests; try again in a minute.' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (Array.isArray(b.batch)) {
    if (!key) return send(res, 401, { error: 'Batch screening needs an API key.' });
    if (b.batch.length > MAX_BATCH) return send(res, 413, { error: `At most ${MAX_BATCH} strategies per batch.` });
    const items = [];
    for (const [i, it] of b.batch.entries()) {
      const input = readInput(it || {});
      if (!input) return send(res, 400, { error: `batch[${i}] needs csv, or dates and returns.` });
      items.push({ id: String(it.id ?? i).slice(0, 80), ...input, meta: readMeta(it.meta || it) });
    }
    const t = { ...DEFAULT_THRESHOLDS, ...(b.thresholds && typeof b.thresholds === 'object' ? Object.fromEntries(Object.entries(b.thresholds).filter(([k, v]) => k in DEFAULT_THRESHOLDS && Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)])) : {}) };
    const out = verifyBatch(items, t);
    return send(res, 200, { ...out, rows: out.rows.map((r) => ({ id: r.id, screen: r.screen, report: slim(r.report) })) });
  }
  const input = readInput(b);
  if (!input) return send(res, 400, { error: 'Send { csv } or { dates, returns } (plus optional benchmark, variants, trials, holdoutStart, turnoverPerYear).' });
  const rep = verify(input, readMeta(b));
  return send(res, rep.ok ? 200 : 422, slim(rep));
}
