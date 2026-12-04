// Shared by the research scripts: loads .env, fetches dividend-adjusted daily bars, and reports whether the data is
// real (Alpaca) or the simulated demo generator. Never prints key values.
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
try { process.loadEnvFile(join(ROOT, '.env')); } catch { /* environment variables only */ }

export function loadJson(rel, fallback) {
  const p = join(ROOT, rel);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : fallback;
}

/** Fetch bars for each symbol, one at a time with a short pause (free data plans rate-limit). */
export async function fetchUniverse(symbols, { range = 'MAX', pauseMs = 250, log = console.error } = {}) {
  const { getBars } = await import('../api/market.js');
  let demo = false;
  const data = [];
  for (const s of symbols) {
    const symbol = typeof s === 'string' ? s : s.symbol;
    try {
      const r = await getBars(symbol, range, undefined, 'all');
      demo ||= !!r.demo;
      if (r.bars?.length) data.push({ symbol, bars: r.bars });
    } catch (e) { log(`${symbol}: ${e.message}`); }
    if (pauseMs) await new Promise((res) => setTimeout(res, pauseMs));
  }
  return { demo, data };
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
      const bars = rows.filter((x) => x.adjClose > 0).map((x) => ({ t: x.date, o: x.adjOpen, h: x.adjHigh, l: x.adjLow, c: x.adjClose, v: x.adjVolume }));
      if (bars.length) data.push({ symbol: s, bars });
    } catch (e) { log(`${s} (Tiingo): ${e.message}`); }
    if (pauseMs) await new Promise((res) => setTimeout(res, pauseMs));
  }
  return { ok: true, data };
}

export const STAMP = (demo) => (demo ? 'SIMULATED DATA: NOT EVIDENCE' : 'REAL DATA');
