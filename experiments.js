// Experiment registry and counsel drift monitoring. Pure: no DOM (the browser keeps the records in localStorage).
//
// Every Strategy Lab and Portfolio Lab run is recorded with its full configuration, the data it used (provider,
// simulated or historical, coverage, quality) and its headline results, so it can be compared, exported and
// re-run to check it reproduces. Counsel reads are logged too, then scored once their 20-day outcome is known.

export const APP_VERSION = '0.9.0';
export const MAX_EXPERIMENTS = 200;

/** FNV-1a hash of a string, as 8 hex digits: a stable id for "the same experiment on the same data". */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Stable JSON (sorted keys) so equal configs hash equally. */
export function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

/**
 * kind: 'backtest' | 'portfolio'. subject: e.g. 'SPY' or 'US sector ETFs'. config: everything needed to re-run.
 * data: { provider, kind: 'historical'|'simulated', from, to, bars, quality }. results: headline numbers.
 */
export function experimentRecord({ kind, subject, config, data, results, now = Date.now() }) {
  const configId = hash(stable({ kind, subject, config }));
  const dataId = hash(stable({ provider: data.provider, kind: data.kind, from: data.from, to: data.to, bars: data.bars }));
  return { id: `${configId}-${dataId}-${now.toString(36)}`, configId, dataId, at: now, version: APP_VERSION, kind, subject, config, data, results };
}

export function addExperiment(list, rec, max = MAX_EXPERIMENTS) {
  return [rec, ...(list || [])].slice(0, max);
}

/** Did a re-run reproduce the original? Same config and data ids, and headline results equal to 1e-9. */
export function reproduces(a, b) {
  if (a.configId !== b.configId) return { ok: false, why: 'Different settings.' };
  if (a.dataId !== b.dataId) return { ok: false, why: 'The data changed since the original run (new bars, a different provider or simulated vs historical).' };
  const diffs = Object.keys(a.results).filter((k) => typeof a.results[k] === 'number' && Math.abs(a.results[k] - (b.results[k] ?? NaN)) > 1e-9 * Math.max(1, Math.abs(a.results[k])));
  const labels = a.results.evidence !== b.results.evidence;
  return diffs.length || labels ? { ok: false, why: `Same settings and data, but results differ: ${[...diffs, ...(labels ? ['evidence'] : [])].join(', ')}.` } : { ok: true, why: 'Reproduced exactly: same settings, same data, same results.' };
}

/** Side-by-side differences between two experiments' configs and results. */
export function compare(a, b) {
  const keys = (x, y) => [...new Set([...Object.keys(x || {}), ...Object.keys(y || {})])];
  const flat = (o, p = '') => Object.entries(o || {}).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
  const fa = Object.fromEntries(flat(a.config)), fb = Object.fromEntries(flat(b.config));
  return {
    config: keys(fa, fb).filter((k) => stable(fa[k]) !== stable(fb[k])).map((k) => ({ key: k, a: fa[k], b: fb[k] })),
    results: keys(a.results, b.results).map((k) => ({ key: k, a: a.results[k], b: b.results[k] })),
    sameData: a.dataId === b.dataId,
  };
}

// ------------------------------------------------------------------ counsel drift monitoring
export const MAX_CALLS = 500;

/** Log one counsel read (one per symbol per bar date). */
export function logCall(calls, c) {
  const key = `${c.sym}|${c.date}`;
  const rest = (calls || []).filter((x) => `${x.sym}|${x.date}` !== key);
  return [{ ...c, at: Date.now() }, ...rest].slice(0, MAX_CALLS);
}

/**
 * Score logged calls whose outcome is known. barsBySym: { SYM: daily bars }. A call made on date d is resolved
 * when the bars hold the close h trading days after d. Returns per-call outcomes and summary statistics.
 */
export function scoreCalls(calls, barsBySym, h = 20) {
  const resolved = [];
  for (const c of calls) {
    const bars = barsBySym[c.sym];
    if (!bars) continue;
    const i = bars.findIndex((b) => b.t.slice(0, 10) === c.date);
    if (i < 0 || i + h >= bars.length) continue;
    resolved.push({ ...c, fwd: bars[i + h].c / bars[i].c - 1 });
  }
  const pending = calls.length - resolved.length;
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const byStance = {};
  for (const r of resolved) (byStance[r.stance] ||= []).push(r.fwd);
  const longs = resolved.filter((r) => r.size > 0);
  const withP = resolved.filter((r) => r.prob != null);
  const bins = [[0, 0.4], [0.4, 0.5], [0.5, 0.6], [0.6, 1.01]].map(([lo, hi]) => {
    const inBin = withP.filter((r) => r.prob >= lo && r.prob < hi);
    return { lo, hi: Math.min(1, hi), n: inBin.length, predicted: avg(inBin.map((r) => r.prob)), actual: avg(inBin.map((r) => (r.fwd > 0 ? 1 : 0))) };
  });
  const brier = withP.length ? avg(withP.map((r) => (r.prob - (r.fwd > 0 ? 1 : 0)) ** 2)) : null;
  const recent = withP.slice(0, 50);
  const gap = recent.length >= 20 ? avg(recent.map((r) => r.prob)) - avg(recent.map((r) => (r.fwd > 0 ? 1 : 0))) : null;
  const alerts = [];
  if (brier != null && withP.length >= 30 && brier > 0.26) alerts.push(`ML odds are poorly calibrated: Brier ${brier.toFixed(3)} (always saying 50% scores 0.25).`);
  if (gap != null && Math.abs(gap) > 0.1) alerts.push(`Over the last ${recent.length} resolved calls the model said ${(avg(recent.map((r) => r.prob)) * 100).toFixed(0)}% on average, but ${(avg(recent.map((r) => (r.fwd > 0 ? 1 : 0))) * 100).toFixed(0)}% went up: ${gap > 0 ? 'overconfident' : 'underconfident'}.`);
  if (longs.length >= 20 && avg(longs.map((r) => r.fwd)) < 0) alerts.push(`Long-bias calls have lost money on average over ${longs.length} resolved calls.`);
  return {
    resolved, pending,
    summary: {
      n: resolved.length,
      longHitRate: longs.length ? longs.filter((r) => r.fwd > 0).length / longs.length : null,
      longAvgFwd: avg(longs.map((r) => r.fwd)),
      allAvgFwd: avg(resolved.map((r) => r.fwd)),
      byStance: Object.fromEntries(Object.entries(byStance).map(([k, v]) => [k, { n: v.length, avgFwd: avg(v), hit: v.filter((x) => x > 0).length / v.length }])),
      brier, bins, calibrationGap: gap,
    },
    alerts,
  };
}

const KINDS = new Set(['backtest', 'portfolio', 'evidence']);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/** Is this a well-formed experiment record (as exported by Compass)? */
export function validExperiment(e) {
  return isObj(e) && typeof e.id === 'string' && e.id.length <= 120 && KINDS.has(e.kind) && Number.isFinite(e.at)
    && typeof e.subject === 'string' && isObj(e.config) && isObj(e.data) && isObj(e.results);
}

/**
 * Merge an exported file ({ experiments: [...] } or a bare array) into the log: invalid records are skipped,
 * records already present (same id) are kept once, newest first, capped. Returns { list, added, skipped, duplicates }.
 */
export function importExperiments(list, file, max = MAX_EXPERIMENTS) {
  const incoming = Array.isArray(file) ? file : Array.isArray(file?.experiments) ? file.experiments : null;
  if (!incoming) throw new Error('This file is not a Compass research-log export.');
  const have = new Set((list || []).map((e) => e.id));
  let skipped = 0, duplicates = 0;
  const fresh = [];
  for (const e of incoming) {
    if (!validExperiment(e)) { skipped++; continue; }
    if (have.has(e.id)) { duplicates++; continue; }
    have.add(e.id); fresh.push(e);
  }
  const merged = [...(list || []), ...fresh].sort((a, b) => b.at - a.at).slice(0, max);
  return { list: merged, added: fresh.length, skipped, duplicates };
}
