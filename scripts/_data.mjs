// Shared by the research scripts: loads .env, fetches dividend-adjusted daily bars, and reports whether the data is
// real (Alpaca) or the simulated demo generator. Never prints key values.
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
// Windows PowerShell 5.1's `>>` appends UTF-16 text, which corrupts a UTF-8 .env (often the line before it).
try {
  const raw = readFileSync(join(ROOT, '.env'));
  if (raw.includes(0)) console.error('Warning: .env contains UTF-16 text (often from PowerShell ">>"). The keys may be corrupted. Open .env in Notepad, retype the broken lines, and save it as UTF-8. See SETUP.md.');
} catch { /* no .env */ }
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* environment variables only */ }

export function loadJson(rel, fallback) {
  const p = join(ROOT, rel);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback;
}

/**
 * Daily bars adjusted for splits and dividends from a FIXED start date, not a rolling window. The market API's 'MAX'
 * range is the last ten years, which for a record that runs for years means a start that slides forward once the
 * provider's history is longer than that, and with it every rebalance day of a book. Same request as the API's
 * daily bars otherwise (IEX feed, adjustment 'all', the same fields). Real data only: needs Alpaca keys.
 */
export async function fetchDailySince(symbol, since, fetchImpl) {
  const { alpaca } = await import('../api/_lib.js');
  let token = '', bars = [];
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ timeframe: '1Day', start: `${since}T00:00:00Z`, limit: '10000', adjustment: 'all', feed: 'iex' });
    if (token) q.set('page_token', token);
    const data = await alpaca(`/v2/stocks/${encodeURIComponent(symbol)}/bars?${q}`, fetchImpl);
    bars = bars.concat(data.bars || []);
    token = data.next_page_token;
    if (!token) break;
  }
  return bars.map(({ t, o, h, l, c, v }) => ({ t, o, h, l, c, v }));
}

/**
 * Fetch bars for each symbol, one at a time with a short pause (free data plans rate-limit). `since` (YYYY-MM-DD)
 * fetches real data from that fixed date instead of the rolling `range`; without Alpaca keys it falls back to the
 * API (simulated data, reported as demo).
 */
export async function fetchUniverse(symbols, { range = 'MAX', since = null, pauseMs = 250, log = console.error, fetchImpl } = {}) {
  const { getBars } = await import('../api/market.js');
  const { hasAlpaca } = await import('../api/_lib.js');
  const fixed = since && hasAlpaca();
  let demo = false;
  const data = [], errors = [];
  for (const s of symbols) {
    const symbol = typeof s === 'string' ? s : s.symbol;
    try {
      const r = fixed ? { demo: false, bars: await fetchDailySince(symbol, since, fetchImpl) } : await getBars(symbol, range, fetchImpl, 'all');
      demo ||= !!r.demo;
      if (r.bars?.length) data.push({ symbol, bars: r.bars });
    } catch (e) { errors.push({ symbol, message: e.message }); log(`${symbol}: ${e.message}`); }
    if (pauseMs) await new Promise((res) => setTimeout(res, pauseMs));
  }
  if (errors.length) explainErrors(errors, data.length, symbols.length);
  return { demo, data, errors };
}

/** Always say why data is missing (never silently), with the likely fix for common Alpaca errors. */
export function explainErrors(errors, got, asked) {
  const first = errors[0].message || 'unknown error';
  const hint = /401|403|forbidden|unauthori/i.test(first) ? 'Alpaca rejected the keys. Check ALPACA_KEY_ID and ALPACA_SECRET_KEY in .env (no spaces or quotes, one per line). If you regenerated the keys on alpaca.markets, paste the new ones into .env and into the GitHub secrets.'
    : /429|rate/i.test(first) ? 'Alpaca is rate-limiting requests. Wait a minute and run it again.'
      : /circuit|open|cool/i.test(first) ? 'Several requests failed in a row, so Compass paused calls to Alpaca. Wait a minute and run it again; if it repeats, the first error above is the cause.'
        : /timeout|fetch failed|ENOTFOUND|ECONN|network/i.test(first) ? 'The network request failed. Check your internet connection and try again.'
          : 'See the error above.';
  console.error(`\nData problem: ${errors.length} of ${asked} symbols failed (${got} loaded). First error (${errors[0].symbol}): ${first}\n${hint}\n`);
}

/**
 * Long history from Tiingo (optional; free key in .env as TIINGO_API_KEY). Daily bars adjusted for splits and
 * dividends (CRSP method), back to each fund's launch. Used for the backcast and the data report only; prices are
 * kept in memory and never written to the repository (provider terms restrict redistribution).
 */
export const hasTiingo = () => !!process.env.TIINGO_API_KEY;
export async function fetchTiingo(symbols, { start = '1993-01-01', pauseMs = 300, log = console.error } = {}) {
  if (!hasTiingo()) return { ok: false, data: [] };
  const data = [];
  for (const s of symbols) {
    try {
      const r = await fetch(`https://api.tiingo.com/tiingo/daily/${encodeURIComponent(s.toLowerCase())}/prices?startDate=${start}`, {
        headers: { Authorization: `Token ${process.env.TIINGO_API_KEY}`, 'Content-Type': 'application/json' },
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const rows = await r.json();
      // d = cash distribution paid that day; rc = raw (unadjusted) close, for distribution yields (carry).
      const bars = rows.filter((x) => x.adjClose > 0).map((x) => ({ t: x.date, o: x.adjOpen, h: x.adjHigh, l: x.adjLow, c: x.adjClose, v: x.adjVolume, d: x.divCash || 0, rc: x.close }));
      if (bars.length) data.push({ symbol: s, bars });
    } catch (e) { log(`${s} (Tiingo): ${e.message}`); }
    if (pauseMs) await new Promise((res) => setTimeout(res, pauseMs));
  }
  return { ok: true, data };
}

export const STAMP = (demo) => (demo ? 'SIMULATED DATA: NOT EVIDENCE' : 'REAL DATA');
