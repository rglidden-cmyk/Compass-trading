// GET /api/macro -> macro regime from FRED (Federal Reserve Economic Data). Needs FRED_API_KEY (free at
// fred.stlouisfed.org). Without a key it says so; it never invents macro data.
import { send } from './_lib.js';
import { guarded } from '../ingestion/providers.js';
import { makeEvent, checkEvents, EventLog } from '../ingestion/events.js';

// Plausible ranges per series (units: % or index points) to catch unit mistakes; staleness by release frequency.
const RULES = { DGS10: { range: [-5, 30], maxAgeDays: 10 }, DGS2: { range: [-5, 30], maxAgeDays: 10 }, CPIAUCSL: { range: [10, 2000], maxAgeDays: 75 }, UNRATE: { range: [0, 40], maxAgeDays: 75 }, FEDFUNDS: { range: [-5, 30], maxAgeDays: 75 } };
export const macroLog = new EventLog();

/** FRED observations -> standard events -> quality checks. Quarantined values are kept out of the regime. */
export function normalizeFred(id, observations, now = new Date().toISOString()) {
  const events = (observations || []).map((o) => makeEvent({
    type: 'macro.observation', source: 'fred', entities: [`fred:${id}`], observedAt: o.date, ingestedAt: now,
    value: o.value === '.' ? null : Number(o.value), raw: o, provenance: { series: id, realtimeStart: o.realtime_start ?? null },
  }));
  const q = checkEvents(events, { now, ...RULES[id] });
  let revisions = 0;
  for (const e of q.accepted) if (macroLog.add(e) === 'revision') revisions++;
  return { series: q.accepted.map((e) => ({ date: e.observedAt, v: e.value })), quality: { accepted: q.accepted.length, quarantined: q.quarantined.length, dropped: q.dropped.length, flagged: q.accepted.filter((e) => e.quality.status === 'flagged').length, revisions, issues: [...q.issues.filter((i) => i.type !== 'missing'), ...q.seriesIssues].slice(0, 10), missing: q.issues.filter((i) => i.type === 'missing').length } };
}
import { SERIES, macroRegime } from '../macro.js';

export const hasFred = () => !!process.env.FRED_API_KEY;
let cache = { at: 0, body: null };

export async function getMacro(fetchImpl = fetch, now = Date.now()) {
  if (!hasFred()) return { available: false, reason: 'FRED_API_KEY is not set. Add a free key from fred.stlouisfed.org to .env to enable macro regimes.' };
  if (cache.body && now - cache.at < 6 * 3600000) return cache.body;
  const start = new Date(now - 4 * 365 * 86400000).toISOString().slice(0, 10);
  const data = {};
  const errors = [];
  const quality = {};
  await Promise.all(Object.keys(SERIES).map(async (id) => {
    try {
      const q = new URLSearchParams({ series_id: id, api_key: process.env.FRED_API_KEY, file_type: 'json', observation_start: start });
      const r = await guarded('fred', async () => { const x = await fetchImpl(`https://api.stlouisfed.org/fred/series/observations?${q}`, { signal: AbortSignal.timeout(12000) }); if (!x.ok) throw new Error(`FRED ${x.status}`); return x; });
      const norm = normalizeFred(id, (await r.json()).observations, new Date(now).toISOString());
      data[id] = norm.series;
      quality[id] = norm.quality;
    } catch (e) { errors.push(`${id}: ${e.message}`); }
  }));
  const body = { ...macroRegime(data), source: 'FRED (Federal Reserve Bank of St. Louis)', series: SERIES, errors, quality, timing: 'Observations are dated by the period they describe; Compass records when it fetched them. First-release (vintage) dates are not used yet.' };
  cache = { at: now, body };
  return body;
}

export default async function handler(req, res) {
  try { return send(res, 200, await getMacro(), 3600); } catch (e) { return send(res, 502, { available: false, error: 'Macro data unavailable' }); }
}
