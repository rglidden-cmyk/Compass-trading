// GET /api/macro            -> macro regime from FRED (latest values), with data quality and revision counts
// GET /api/macro?asOf=DATE  -> the regime as it could have been known on DATE (first-release values only)
// Needs FRED_API_KEY (free at fred.stlouisfed.org). Without a key it says so; it never invents macro data.
//
// Point in time: for the monthly series (CPI, unemployment, fed funds) Compass also fetches FRED's initial-release
// observations (output_type=4), whose realtime_start is the day each value was first published. Those become events
// with publishedAt = that day, so a historical query sees the first-release value, only after it was released; the
// latest (possibly revised) value is stored as a revision available from the day Compass fetched it.
// Daily Treasury yields are rarely revised; their publication time is not recorded, so they become available when
// fetched (conservative: never earlier than reality).
import { send } from './_lib.js';
import { guarded } from '../ingestion/providers.js';
import { makeEvent, checkEvents, EventLog } from '../ingestion/events.js';
import { SERIES, macroRegime } from '../macro.js';

// Plausible ranges per series (units: % or index points) to catch unit mistakes; staleness by release frequency.
const RULES = { DGS10: { range: [-5, 30], maxAgeDays: 10 }, DGS2: { range: [-5, 30], maxAgeDays: 10 }, CPIAUCSL: { range: [10, 2000], maxAgeDays: 75 }, UNRATE: { range: [0, 40], maxAgeDays: 75 }, FEDFUNDS: { range: [-5, 30], maxAgeDays: 75 } };
export const VINTAGE_SERIES = ['CPIAUCSL', 'UNRATE', 'FEDFUNDS'];
export const macroLog = new EventLog();

const toEvents = (id, obs, now, firstRelease) => (obs || []).map((o) => makeEvent({
  type: 'macro.observation', source: 'fred', entities: [`fred:${id}`], observedAt: o.date, ingestedAt: now,
  publishedAt: firstRelease && o.realtime_start ? `${o.realtime_start}T00:00:00.000Z` : null,
  value: o.value === '.' ? null : Number(o.value), raw: o,
  provenance: { series: id, vintage: firstRelease ? 'first release' : 'latest', realtimeStart: o.realtime_start ?? null },
}));

/**
 * FRED observations -> standard events -> quality checks -> versioned log. `initial` (optional) holds the series'
 * first-release observations. Quarantined values are kept out of the regime and the log.
 */
export function normalizeFred(id, observations, now = new Date().toISOString(), initial = null) {
  let revisions = 0, firstReleases = 0;
  const issues = [];
  if (initial) {
    const qi = checkEvents(toEvents(id, initial, now, true), { now, ...RULES[id], maxAgeDays: undefined });
    for (const e of qi.accepted) if (macroLog.add(e) === 'new') firstReleases++;
    issues.push(...qi.issues.filter((i) => i.type !== 'missing' && i.type !== 'duplicate'));
  }
  const q = checkEvents(toEvents(id, observations, now, false), { now, ...RULES[id] });
  for (const e of q.accepted) if (macroLog.add(e) === 'revision') revisions++;
  return {
    series: q.accepted.map((e) => ({ date: e.observedAt, v: e.value })),
    quality: {
      accepted: q.accepted.length, quarantined: q.quarantined.length, dropped: q.dropped.length,
      flagged: q.accepted.filter((e) => e.quality.status === 'flagged').length,
      pointInTime: Boolean(initial), firstReleases, revisions,
      issues: [...issues, ...q.issues.filter((i) => i.type !== 'missing'), ...q.seriesIssues].slice(0, 10),
      missing: q.issues.filter((i) => i.type === 'missing').length,
    },
  };
}

/** Series as they could have been known at time t (ISO), from the event log. */
export function seriesAsOf(t) {
  const data = {};
  for (const id of Object.keys(SERIES)) {
    data[id] = macroLog.keys((k) => k.includes(`|fred:${id}|`))
      .map((k) => macroLog.asOf(k, t)).filter(Boolean)
      .map((e) => ({ date: e.observedAt, v: e.value }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  return data;
}

/** The macro regime as of a date, using only values published by then. */
export function macroAsOf(date) {
  const t = `${date}T23:59:59.999Z`;
  const data = seriesAsOf(t);
  const pit = VINTAGE_SERIES.filter((id) => data[id].length).length;
  return { ...macroRegime(data), asOf: date, note: `Uses only values published by ${date}. ${pit} of ${VINTAGE_SERIES.length} monthly series have first-release dates; daily yields count as known from when Compass fetched them, so for past dates they may be missing.` };
}

export const hasFred = () => !!process.env.FRED_API_KEY;
let cache = { at: 0, body: null };

async function fredObs(fetchImpl, params) {
  const q = new URLSearchParams({ api_key: process.env.FRED_API_KEY, file_type: 'json', ...params });
  const r = await guarded('fred', async () => {
    const x = await fetchImpl(`https://api.stlouisfed.org/fred/series/observations?${q}`, { signal: AbortSignal.timeout(12000) });
    if (!x.ok) throw new Error(`FRED ${x.status}`);
    return x;
  });
  return (await r.json()).observations;
}

export async function getMacro(fetchImpl = fetch, now = Date.now()) {
  if (!hasFred()) return { available: false, reason: 'FRED_API_KEY is not set. Add a free key from fred.stlouisfed.org to .env to enable macro regimes.' };
  if (cache.body && now - cache.at < 6 * 3600000) return cache.body;
  const start = new Date(now - 4 * 365 * 86400000).toISOString().slice(0, 10);
  const iso = new Date(now).toISOString();
  const data = {};
  const errors = [];
  const quality = {};
  await Promise.all(Object.keys(SERIES).map(async (id) => {
    try {
      const [latest, initial] = await Promise.all([
        fredObs(fetchImpl, { series_id: id, observation_start: start }),
        VINTAGE_SERIES.includes(id)
          ? fredObs(fetchImpl, { series_id: id, observation_start: start, output_type: '4', realtime_start: '1776-07-04', realtime_end: '9999-12-31' }).catch((e) => { errors.push(`${id} first release: ${e.message}`); return null; })
          : null,
      ]);
      const norm = normalizeFred(id, latest, iso, initial);
      data[id] = norm.series;
      quality[id] = norm.quality;
    } catch (e) { errors.push(`${id}: ${e.message}`); }
  }));
  const body = { ...macroRegime(data), source: 'FRED (Federal Reserve Bank of St. Louis)', series: SERIES, errors, quality,
    timing: 'Latest values (revised where FRED has revised them). Use ?asOf=YYYY-MM-DD for the view with first-release values only.' };
  cache = { at: now, body };
  return body;
}

export default async function handler(req, res) {
  try {
    const asOf = new URL(req.url || '/', 'http://x').searchParams.get('asOf');
    if (asOf) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return send(res, 400, { error: 'asOf must be YYYY-MM-DD' });
      if (!hasFred()) return send(res, 200, { available: false, reason: 'FRED_API_KEY is not set.' });
      await getMacro();
      return send(res, 200, macroAsOf(asOf), 3600);
    }
    return send(res, 200, await getMacro(), 3600);
  } catch (e) { return send(res, 502, { available: false, error: 'Macro data unavailable' }); }
}
