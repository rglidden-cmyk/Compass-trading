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

export const STAMP = (demo) => (demo ? 'SIMULATED DATA: NOT EVIDENCE' : 'REAL DATA');
