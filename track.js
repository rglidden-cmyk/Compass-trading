// Forward tracking: a track record that is hard to fake.
// A strategy is REGISTERED from a verification report: Compass freezes the report's id and summary with a date,
// and records what the backtest implies about future periods (mean and volatility per period). After that, new
// returns can only be APPENDED, never edited: each row extends a hash chain, so changing history breaks the chain.
// The live record is compared with the backtest's expected band; a strategy that keeps landing outside it was
// probably overfit (or something changed).
// Pure: no DOM, no clock (the caller passes today's date), no storage (the UI keeps records in the browser).
// The hash (FNV-1a) makes accidental or casual edits evident; it is not a cryptographic signature.
import { fnv1a, publicSummary } from './verify.js';

export const TRACK_VERSION = 'track-1';

const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
const sd = (x) => { const m = mean(x); return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, x.length - 1)); };
const link = (prev, date, r) => fnv1a(`${prev}|${date}|${Math.round(r * 1e10)}`);

/**
 * Register a strategy from a verification report (verify()) and the backtest returns it was built from.
 * Uses the out-of-sample part of the backtest for the expectation (the most honest estimate available).
 */
export function register(report, backtestReturns, { name, today }) {
  if (!report?.ok) throw new Error('Only a successful verification report can be registered.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today))) throw new Error('today must be YYYY-MM-DD');
  const oos = backtestReturns.slice(backtestReturns.length - (report.evidence?.meta?.oosReturns || Math.floor(backtestReturns.length * 0.3)));
  const genesis = fnv1a(`${TRACK_VERSION}|${report.id}|${today}`);
  return {
    v: TRACK_VERSION, id: `tr-${genesis}`, name: name || report.meta.name, registeredAt: today, lastDate: report.meta.to,
    report: publicSummary(report), periodsPerYear: report.evidence?.meta?.periodsPerYear || 252,
    expected: { mean: mean(oos), sd: sd(oos), from: 'backtest out-of-sample period' },
    genesis, head: genesis, rows: [],
  };
}

/**
 * Append live returns. rows: [{ date, r }]. Only dates after the last recorded date are accepted (a backtest that
 * was registered on day D can only gain rows dated after D and after its last backtest date).
 * Returns { record, added, skipped }.
 */
export function append(record, rows) {
  const rec = { ...record, rows: [...record.rows] };
  let last = rec.rows.length ? rec.rows.at(-1).date : (rec.registeredAt > rec.lastDate ? rec.registeredAt : rec.lastDate);
  let head = rec.head, added = 0, skipped = 0;
  for (const row of [...rows].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    const r = Number(row.r);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(row.date)) || !Number.isFinite(r) || row.date <= last) { skipped++; continue; }
    head = link(head, row.date, r);
    rec.rows.push({ date: row.date, r, h: head });
    last = row.date; added++;
  }
  rec.head = head;
  return { record: rec, added, skipped };
}

/** True when every row's hash matches the chain from the genesis hash (no row was edited, removed or reordered). */
export function checkChain(record) {
  let h = record.genesis;
  for (const row of record.rows) {
    h = link(h, row.date, row.r);
    if (h !== row.h) return false;
  }
  return h === record.head;
}

/**
 * Live results vs the backtest's expectation. Cumulative log-ish sum of returns vs a normal band:
 * expected mean × n ± z × sd × √n (z = 1.645 for 90%). status: 'inside' | 'above' | 'below' | 'too-early'.
 */
export function band(record, z = 1.645) {
  const r = record.rows.map((x) => x.r);
  const n = r.length;
  const { mean: mu, sd: s } = record.expected;
  const ppy = record.periodsPerYear;
  const path = []; let cum = 0;
  r.forEach((x, i) => { cum += x; const k = i + 1; path.push({ date: record.rows[i].date, cum, lo: mu * k - z * s * Math.sqrt(k), hi: mu * k + z * s * Math.sqrt(k) }); });
  const liveSharpe = n > 1 && sd(r) > 0 ? (mean(r) / sd(r)) * Math.sqrt(ppy) : null;
  const expectedSharpe = s > 0 ? (mu / s) * Math.sqrt(ppy) : null;
  let status = 'too-early';
  if (n >= 20) {
    const p = path.at(-1);
    status = p.cum < p.lo ? 'below' : p.cum > p.hi ? 'above' : 'inside';
  }
  return { n, months: n / (ppy / 12), path, status, liveSharpe, expectedSharpe, chainOk: checkChain(record) };
}
