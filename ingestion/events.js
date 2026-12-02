// Standard event envelope, data-quality engine and idempotent event log (directive v3 §4.3–4.5).
// Pure (no network). Used by api/macro.js for FRED observations; designed so other providers can adopt it.
//
// Bitemporal: observedAt is when the thing happened (the period a value describes); publishedAt is when the source
// published it, if the source says; ingestedAt is when Compass received it; availableAt is the earliest time a
// backtest may use it (publishedAt if known, else ingestedAt, never earlier). Raw payloads are kept alongside the
// normalised value, and a later revision of the same observation is stored as a new version, not an overwrite.

export const SCHEMA_VERSION = 1;

function fnv(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/**
 * Build an event. `key` identifies the observation (source + type + entity + observedAt); `id` also includes the
 * value, so re-ingesting the same value is a no-op while a revised value becomes a new version.
 */
export function makeEvent({ type, source, entities = [], observedAt, publishedAt = null, ingestedAt, value, raw = null, geo = null, confidence = 1, provenance = {} }) {
  const key = `${source}|${type}|${entities.join(',')}|${observedAt}`;
  const ingested = ingestedAt || new Date().toISOString();
  return {
    id: fnv(`${key}|${JSON.stringify(value)}`), key, type, source, entities, geo,
    observedAt, publishedAt, ingestedAt: ingested,
    availableAt: publishedAt && publishedAt > ingested ? publishedAt : (publishedAt || ingested),
    value, raw, schemaVersion: SCHEMA_VERSION, provenance, confidence, quality: { status: 'ok', issues: [] },
  };
}

/** Default policy: which issue types quarantine an event (kept, but excluded from analysis) vs only flag it. */
export const DEFAULT_POLICY = { missing: 'quarantine', invalid: 'quarantine', future: 'quarantine', duplicate: 'drop', out_of_order: 'flag', jump: 'flag', stale: 'flag', unit: 'quarantine' };

const ISO = /^\d{4}-\d{2}-\d{2}/;

/**
 * Validate a series of events of one key family (same source/type/entity), in arrival order. Returns
 * { accepted, quarantined, dropped, issues, seriesIssues } without mutating the input.
 * opt: { now (ISO), maxAgeDays (staleness), jumpZ (robust z-score threshold on changes), range: [lo, hi], policy }
 */
export function checkEvents(events, opt = {}) {
  const policy = { ...DEFAULT_POLICY, ...(opt.policy || {}) };
  const now = opt.now || new Date().toISOString();
  const jumpZ = opt.jumpZ ?? 8;
  const seen = new Set();
  const accepted = [], quarantined = [], dropped = [], issues = [];
  let lastObs = null;
  const values = events.map((e) => e.value).filter(Number.isFinite);
  const diffs = values.slice(1).map((v, i) => v - values[i]);
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const m = med(diffs), mad = med(diffs.map((d) => Math.abs(d - m))) || 1e-12;
  let prevVal = null;
  for (const e0 of events) {
    const e = { ...e0, quality: { status: 'ok', issues: [] } };
    const flag = (type, msg) => e.quality.issues.push({ type, msg, action: policy[type] || 'flag' });
    if (seen.has(e.id)) flag('duplicate', 'Same observation and value already ingested');
    else seen.add(e.id);
    if (!ISO.test(String(e.observedAt))) flag('invalid', `Bad observation date: ${String(e.observedAt).slice(0, 20)}`);
    if (e.value == null || (typeof e.value === 'number' && !Number.isFinite(e.value))) flag('missing', 'No value');
    else if (opt.range && (e.value < opt.range[0] || e.value > opt.range[1])) flag('unit', `Value ${e.value} outside the expected range ${opt.range.join('–')}; wrong units?`);
    if (ISO.test(String(e.observedAt)) && e.observedAt.slice(0, 10) > now.slice(0, 10)) flag('future', 'Observation date is in the future');
    if (lastObs && e.observedAt < lastObs) flag('out_of_order', `Arrived after a later observation (${lastObs})`);
    if (Number.isFinite(e.value) && prevVal != null && Math.abs((e.value - prevVal - m) / (1.4826 * mad)) > jumpZ) flag('jump', `Change of ${(e.value - prevVal).toFixed(4)} is unusually large for this series`);
    if (Number.isFinite(e.value)) prevVal = e.value;
    if (ISO.test(String(e.observedAt)) && (!lastObs || e.observedAt > lastObs)) lastObs = e.observedAt;
    const actions = e.quality.issues.map((i) => i.action);
    e.quality.status = actions.includes('drop') ? 'dropped' : actions.includes('quarantine') ? 'quarantined' : e.quality.issues.length ? 'flagged' : 'ok';
    issues.push(...e.quality.issues.map((i) => ({ ...i, key: e.key })));
    if (e.quality.status === 'dropped') dropped.push(e);
    else if (e.quality.status === 'quarantined') quarantined.push(e);
    else accepted.push(e);
  }
  const seriesIssues = [];
  if (opt.maxAgeDays && lastObs && (Date.parse(now) - Date.parse(lastObs)) / 86400000 > opt.maxAgeDays) {
    seriesIssues.push({ type: 'stale', msg: `Latest observation ${lastObs.slice(0, 10)} is older than ${opt.maxAgeDays} days`, action: policy.stale });
  }
  return { accepted, quarantined, dropped, issues, seriesIssues };
}

/**
 * In-memory idempotent event log keyed by observation, keeping every version. add() returns 'new', 'duplicate' or
 * 'revision'. latest(key) gives the current version; asOf(key, t) the version a backtest could have known at t.
 */
export class EventLog {
  constructor() { this.byKey = new Map(); this.ids = new Set(); }
  add(e) {
    if (this.ids.has(e.id)) return 'duplicate';
    this.ids.add(e.id);
    const versions = this.byKey.get(e.key) || [];
    versions.push(e);
    this.byKey.set(e.key, versions);
    return versions.length === 1 ? 'new' : 'revision';
  }
  latest(key) { return this.byKey.get(key)?.at(-1) ?? null; }
  asOf(key, t) { const v = (this.byKey.get(key) || []).filter((e) => e.availableAt <= t); return v.at(-1) ?? null; }
  versions(key) { return [...(this.byKey.get(key) || [])]; }
  keys(filter = () => true) { return [...this.byKey.keys()].filter(filter); }
  get size() { return this.ids.size; }
}
