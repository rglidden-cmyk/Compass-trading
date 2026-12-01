// GET /api/macro -> macro regime from FRED (Federal Reserve Economic Data). Needs FRED_API_KEY (free at
// fred.stlouisfed.org). Without a key it says so; it never invents macro data.
import { send } from './_lib.js';
import { SERIES, clean, macroRegime } from '../macro.js';

export const hasFred = () => !!process.env.FRED_API_KEY;
let cache = { at: 0, body: null };

export async function getMacro(fetchImpl = fetch, now = Date.now()) {
  if (!hasFred()) return { available: false, reason: 'FRED_API_KEY is not set. Add a free key from fred.stlouisfed.org to .env to enable macro regimes.' };
  if (cache.body && now - cache.at < 6 * 3600000) return cache.body;
  const start = new Date(now - 4 * 365 * 86400000).toISOString().slice(0, 10);
  const data = {};
  const errors = [];
  await Promise.all(Object.keys(SERIES).map(async (id) => {
    try {
      const q = new URLSearchParams({ series_id: id, api_key: process.env.FRED_API_KEY, file_type: 'json', observation_start: start });
      const r = await fetchImpl(`https://api.stlouisfed.org/fred/series/observations?${q}`, { signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`FRED ${r.status}`);
      data[id] = clean((await r.json()).observations);
    } catch (e) { errors.push(`${id}: ${e.message}`); }
  }));
  const body = { ...macroRegime(data), source: 'FRED (Federal Reserve Bank of St. Louis)', series: SERIES, errors };
  cache = { at: now, body };
  return body;
}

export default async function handler(req, res) {
  try { return send(res, 200, await getMacro(), 3600); } catch (e) { return send(res, 502, { available: false, error: 'Macro data unavailable' }); }
}
