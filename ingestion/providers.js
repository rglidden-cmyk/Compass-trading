// Provider registry and runtime health (directive v3 §4.1–4.2, §15.4).
// - REGISTRY: what each connected source is, what it covers, how it authenticates and what its licence allows.
//   Facts only about providers Compass actually calls; nothing is listed as connected that isn't.
// - guarded(): every outbound call to a provider goes through it, so latency, failures and the last success are
//   recorded, and a provider that keeps failing is short-circuited (circuit breaker) instead of slowing every request.
// Server-side, in-process state: it resets on restart and is per serverless instance. That is stated wherever it shows.

export const REGISTRY = {
  alpaca: {
    name: 'Alpaca Market Data', kind: 'market', datasets: ['daily and intraday bars', 'snapshots', 'news'],
    instruments: 'US equities and ETFs', geography: 'US', history: 'free IEX daily bars: measured 2026-12-03, SPY from 2018-11 (patchy until 2020) and other ETFs from 2020-07',
    live: 'free plan: IEX exchange only, not the consolidated tape', rateLimit: '200 requests/min (free plan)',
    auth: ['ALPACA_KEY_ID', 'ALPACA_SECRET_KEY'], licence: 'Licensed to the account holder; redistribution restricted. See docs/startup/MARKET_ANALYSIS.md',
    docs: 'https://docs.alpaca.markets/docs/market-data',
  },
  tiingo: {
    name: 'Tiingo End-of-Day', kind: 'market', datasets: ['daily bars adjusted for splits and dividends'],
    instruments: 'US equities, ETFs, mutual funds', geography: 'US', history: 'decades (from each fund\'s launch)',
    live: 'end of day', rateLimit: 'free plan: per-hour and per-day request caps', auth: ['TIINGO_API_KEY'],
    licence: 'Free plan for personal/internal use; redistribution restricted. Used only for research scripts, never stored in the repo.',
    docs: 'https://www.tiingo.com/documentation/end-of-day',
  },
  sec: {
    name: 'SEC EDGAR', kind: 'corporate', datasets: ['XBRL company facts', 'filing index'],
    instruments: 'US-listed companies that file with the SEC', geography: 'US', history: 'XBRL from about 2009',
    live: 'filings appear as published', rateLimit: '10 requests/second, contact User-Agent required',
    auth: ['SEC_USER_AGENT (contact string)'], licence: 'US government data; fair-access policy',
    docs: 'https://www.sec.gov/os/accessing-edgar-data',
  },
  fred: {
    name: 'FRED (Federal Reserve Bank of St. Louis)', kind: 'macro', datasets: ['economic time series'],
    instruments: 'macro series', geography: 'US and some international', history: 'series-dependent, often decades',
    live: 'as series are released', rateLimit: '120 requests/min', auth: ['FRED_API_KEY'],
    licence: 'Free API; some series are third-party copyrighted (check per series before public display)',
    docs: 'https://fred.stlouisfed.org/docs/api/fred/',
  },
  anthropic: {
    name: 'Anthropic (Claude)', kind: 'ai', datasets: ['ASK answers grounded in Compass data'],
    instruments: 'n/a', geography: 'n/a', history: 'n/a', live: 'per request', rateLimit: 'per account tier',
    auth: ['ANTHROPIC_API_KEY'], licence: 'Paid per token; Compass caps use per visitor and per day',
    docs: 'https://docs.claude.com',
  },
  groq: {
    name: 'Groq', kind: 'ai', datasets: ['ASK answers grounded in Compass data'],
    instruments: 'n/a', geography: 'n/a', history: 'n/a', live: 'per request', rateLimit: 'free tier: per-minute and per-day caps',
    auth: ['GROQ_API_KEY'], licence: 'Free tier; free tiers may use prompts per the provider terms',
    docs: 'https://console.groq.com/docs',
  },
  demo: {
    name: 'Compass demo generator', kind: 'simulated', datasets: ['bars', 'snapshots', 'news headlines'],
    instruments: 'any symbol', geography: 'n/a', history: 'generated', live: 'generated', rateLimit: 'none',
    auth: [], licence: 'Simulated data. Always labelled DEMO and never presented as market evidence', docs: 'api/_lib.js',
  },
};

const FAIL_THRESHOLD = 5;      // consecutive failures that open the circuit
const OPEN_MS = 60_000;        // how long the circuit stays open before one trial request
const SAMPLE = 50;             // latency samples kept per provider

const state = new Map();
function st(id) {
  if (!state.has(id)) state.set(id, { calls: 0, failures: 0, consecutive: 0, lastOk: null, lastError: null, lastErrorAt: null, openedAt: null, short: 0, lat: [] });
  return state.get(id);
}

export class CircuitOpenError extends Error {
  constructor(id) { super(`${REGISTRY[id]?.name || id} is temporarily skipped after repeated failures; retrying shortly.`); this.code = 'CIRCUIT_OPEN'; }
}

/** Errors worth classifying for the monitor: timeout, auth, rate limit, server, client, network. */
export function classifyError(e) {
  const m = String(e?.message || e);
  if (e?.name === 'TimeoutError' || /timed? ?out|aborted/i.test(m)) return 'timeout';
  if (/\b(401|403)\b/.test(m)) return 'auth';
  if (/\b429\b/.test(m)) return 'rate_limit';
  if (/\b5\d\d\b/.test(m)) return 'server';
  if (/\b4\d\d\b/.test(m)) return 'client';
  return 'network';
}

/**
 * Run fn() as a call to provider `id`, recording latency and outcome. Opens the circuit after FAIL_THRESHOLD
 * consecutive failures; while open, calls fail fast with CircuitOpenError until OPEN_MS passes, then one trial
 * call decides whether it closes again.
 */
export async function guarded(id, fn, now = () => Date.now()) {
  const s = st(id);
  if (s.openedAt != null) {
    if (now() - s.openedAt < OPEN_MS) { s.short++; throw new CircuitOpenError(id); }
    s.openedAt = null; // half-open: let this one through
  }
  const t0 = now();
  s.calls++;
  try {
    const out = await fn();
    s.consecutive = 0;
    s.lastOk = now();
    s.lat.push(now() - t0); if (s.lat.length > SAMPLE) s.lat.shift();
    return out;
  } catch (e) {
    s.failures++;
    s.consecutive++;
    s.lastError = { type: classifyError(e), message: String(e?.message || e).slice(0, 160) };
    s.lastErrorAt = now();
    if (s.consecutive >= FAIL_THRESHOLD) s.openedAt = now();
    throw e;
  }
}

const pct = (xs, q) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** Status of every registered provider: configuration plus what this server process has observed. */
export function providerStatus(configured = {}, now = Date.now()) {
  return Object.entries(REGISTRY).map(([id, meta]) => {
    const s = state.get(id);
    const circuit = s?.openedAt != null && now - s.openedAt < OPEN_MS ? 'open' : 'closed';
    let health = 'unused';
    if (meta.kind === 'simulated') health = configured[id] ? 'serving (simulated)' : 'off';
    else if (!configured[id]) health = 'not configured';
    else if (circuit === 'open') health = 'down';
    else if (s?.calls) health = s.consecutive > 0 ? 'degraded' : 'ok';
    return {
      id, name: meta.name, kind: meta.kind, configured: Boolean(configured[id]), health, circuit,
      calls: s?.calls || 0, failures: s?.failures || 0, shortCircuited: s?.short || 0,
      lastSuccess: s?.lastOk ? new Date(s.lastOk).toISOString() : null,
      lastError: s?.lastError ? { ...s.lastError, at: new Date(s.lastErrorAt).toISOString() } : null,
      latencyMs: { p50: pct(s?.lat || [], 0.5), p95: pct(s?.lat || [], 0.95) },
      coverage: { datasets: meta.datasets, instruments: meta.instruments, geography: meta.geography, history: meta.history, live: meta.live },
      rateLimit: meta.rateLimit, auth: meta.auth, licence: meta.licence, docs: meta.docs,
    };
  });
}

/** Test helper. */
export function _resetProviders() { state.clear(); }
export const CIRCUIT = { FAIL_THRESHOLD, OPEN_MS };
