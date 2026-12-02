// POST /api/event  { id, name, props? }                       -> record one anonymous product event
// POST /api/event  { type: 'feedback', id?, rating?, kind?, text?, code?, contact? } -> record feedback
// GET  /api/event  (Authorization: Bearer <ADMIN_TOKEN>)       -> founder metrics summary (productmetrics.js)
//
// Storage: Upstash Redis lists when UPSTASH_REDIS_REST_URL/TOKEN are set (kept across restarts and instances),
// otherwise memory in this server process (lost on restart; fine for local testing). Lists are capped.
// No IP addresses, names or tickers are stored with events; IPs are used only, hashed, for a per-minute rate limit.
import { createHash, timingSafeEqual } from 'node:crypto';
import { send } from './_lib.js';
import { cleanEvent, cleanFeedback, summarize } from '../productmetrics.js';

const MAX_EVENTS = 50000;
const MAX_FEEDBACK = 2000;
const PER_MINUTE = 60;
const mem = { events: [], feedback: [], rate: new Map() };

export const eventStore = () => (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? 'upstash' : 'memory');

async function upstash(commands) {
  const r = await fetch(`${process.env.UPSTASH_REDIS_REST_URL.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.UPSTASH_REDIS_REST_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Upstash ${r.status}`);
  return r.json();
}

async function push(kind, item) {
  const max = kind === 'events' ? MAX_EVENTS : MAX_FEEDBACK;
  if (eventStore() === 'upstash') {
    const key = `compass:${kind}`;
    await upstash([['RPUSH', key, JSON.stringify(item)], ['LTRIM', key, String(-max), '-1']]);
    return;
  }
  mem[kind].push(item);
  if (mem[kind].length > max) mem[kind].splice(0, mem[kind].length - max);
}

async function readAll(kind) {
  if (eventStore() === 'upstash') {
    const out = await upstash([['LRANGE', `compass:${kind}`, '0', '-1']]);
    return (out?.[0]?.result || []).map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
  }
  return mem[kind].slice();
}

/** Simple per-process limit so one visitor can't flood the log. */
export function rateOk(ip, now = Date.now()) {
  const k = createHash('sha256').update(`compass-ev|${ip}`).digest('hex').slice(0, 16);
  const minute = Math.floor(now / 60000);
  const cur = mem.rate.get(k);
  if (!cur || cur.minute !== minute) { mem.rate.set(k, { minute, n: 1 }); if (mem.rate.size > 5000) mem.rate.clear(); return true; }
  cur.n++;
  return cur.n <= PER_MINUTE;
}

export function adminOk(header) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || token.length < 16) return false;
  const given = String(header || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(createHash('sha256').update(given).digest('hex'));
  const b = Buffer.from(createHash('sha256').update(token).digest('hex'));
  return timingSafeEqual(a, b);
}

/**
 * Which analytics bucket this request belongs to (directive: separate development and production analytics).
 * ANALYTICS_ENV wins; then Vercel's VERCEL_ENV (only 'production' counts as production); then the Host header.
 */
export function analyticsEnv(req) {
  const forced = process.env.ANALYTICS_ENV;
  if (forced === 'production' || forced === 'development') return forced;
  if (process.env.VERCEL_ENV) return process.env.VERCEL_ENV === 'production' ? 'production' : 'development';
  const host = String(req.headers?.host || '').toLowerCase();
  return /^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(host) || host.endsWith('.localhost') || host.endsWith('.test') ? 'development' : 'production';
}

/** Test helper: empties the in-memory store. */
export function _reset() { mem.events = []; mem.feedback = []; mem.rate.clear(); }

export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (!process.env.ADMIN_TOKEN) return send(res, 404, { error: 'Metrics are off. Set ADMIN_TOKEN (16+ characters) to turn them on.' });
    if (!adminOk(req.headers.authorization)) return send(res, 401, { error: 'Not authorized' });
    try {
      const [events, feedback] = await Promise.all([readAll('events'), readAll('feedback')]);
      const env = ['production', 'development', 'all'].includes(new URL(req.url || '/', 'http://x').searchParams.get('env')) ? new URL(req.url, 'http://x').searchParams.get('env') : 'production';
      return send(res, 200, { store: eventStore(), ...summarize(events, feedback, { env }) });
    } catch (e) {
      return send(res, 502, { error: `Could not read metrics: ${e.message}` });
    }
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  // Local development (tests, the founder's own machine) is not rate limited; production is.
  if (analyticsEnv(req) === 'production' && !rateOk(ip)) return send(res, 429, { error: 'Slow down' });
  try {
    if (body?.type === 'feedback') {
      const fb = cleanFeedback(body);
      if (fb) fb.env = analyticsEnv(req);
      if (!fb) return send(res, 400, { error: 'Feedback needs a rating or some text' });
      await push('feedback', fb);
      return send(res, 200, { ok: true });
    }
    const ev = cleanEvent(body, Date.now(), analyticsEnv(req));
    if (!ev) return send(res, 400, { error: 'Unknown event' });
    await push('events', ev);
    return send(res, 200, { ok: true });
  } catch (e) {
    return send(res, 502, { error: `Could not store: ${e.message}` });
  }
}
