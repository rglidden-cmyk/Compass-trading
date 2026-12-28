// Forward tracking: a track record that is hard to fake.
// A strategy is REGISTERED from a verification report: Compass freezes the report's id and summary with a date,
// and records what the backtest implies about future periods (mean and volatility per period). After that, new
// returns can only be APPENDED, never edited: each row extends a hash chain, so changing history breaks the chain.
// The live record is compared with the backtest's expected band; a strategy that keeps landing outside it was
// probably overfit (or something changed).
// Pure: no DOM, no clock (the caller passes today's date), no storage (the UI keeps records in the browser).
// The hash (FNV-1a) makes accidental or casual edits evident; it is not a cryptographic signature.
import { fnv1a, publicSummary } from './verify.js';
import { dailyReturns } from './trades.js';
import { normCdf } from './stats.js';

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
    // A trade log lists money, so its later trades need the balance they started from: kept here, moved on by each addition.
    ...(report.fromTrades ? { balance: cents(backtestReturns.reduce((v, r) => v * (1 + r), report.fromTrades.accountSize)) } : {}),
  };
}

/**
 * Do two records follow the same strategy, judged on the same claims? The report id alone can't say: it also covers the
 * benchmark, and records saved before it did carry an older id.
 */
export function sameStrategy(a, b) {
  if (a.report?.id === b.report?.id) return true;
  const key = ({ name, periodsPerYear, expected: e, report: r }) => JSON.stringify([name, periodsPerYear, e?.mean, e?.sd, r?.from, r?.to, r?.holdoutStart, r?.trials]);
  return key(a) === key(b);
}

// A balance to keep: to the cent, or to eight figures when that is finer. An account in bitcoin may be 0.004 altogether.
const cents = (x) => (Math.abs(x) >= 1e6 ? Math.round(x * 100) / 100 : Number(x.toPrecision(8)));
const nextWeekday = (d) => { let t = Date.parse(d); do t += 864e5; while (new Date(t).getUTCDay() % 6 === 0); return new Date(t).toISOString().slice(0, 10); };

/**
 * Live returns from closed trades ([{ d, pnl }]), on the record's own balance (or the one given, which then stands for the
 * balance before the first new trade). Trades the record already covers are left out. Weekdays without a trade count as 0%,
 * those between the record's last day and the first new trade included: leaving them out would flatter the live record.
 * Returns { rows, from, to, old, quiet } (from, to: the balance before and after; old: trades left out; quiet: weekdays
 * before the first new trade) or { wiped } with the date the balance ran out.
 */
export function tradesToLive(record, list, balance = record.balance) {
  // Until something is added, trades between the backtest's end and registration still moved the balance.
  const last = record.rows.length ? record.rows.at(-1).date : record.lastDate;
  const start = record.rows.length || record.registeredAt < last ? last : record.registeredAt;
  const fresh = list.filter((t) => t.d > last), first = fresh.reduce((m, t) => (!m || t.d < m ? t.d : m), '');
  if (!first) return { rows: [], from: balance, to: balance, old: list.length, quiet: 0 };
  const seven = record.periodsPerYear === 365; // the backtest ran seven days a week, so quiet weekends count as well
  const open = seven ? new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10) : nextWeekday(last);
  const x = dailyReturns(open < first ? [{ d: open, pnl: 0 }, ...fresh] : fresh, balance, 0, seven);
  if (x.wiped) return { wiped: x.wiped };
  const rows = x.days.map((date, i) => ({ date, r: x.r[i] })).filter((r) => r.date > start), seen = fresh.filter((t) => t.d > start);
  const day1 = seen.reduce((m, t) => (!m || t.d < m ? t.d : m), '');
  return { rows: day1 ? rows : [], from: cents(balance), to: cents(x.r.reduce((v, r) => v * (1 + r), balance)), old: list.length - seen.length, quiet: rows.filter((r) => r.date < day1).length };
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
  if (rec.balance) rec.balance = cents(rec.rows.slice(record.rows.length).reduce((v, x) => v * (1 + x.r), rec.balance));
  return { record: rec, added, skipped };
}

/**
 * Whether new rows come at another pace than the backtest's. The band counts rows, so a week's return would be judged as one
 * day's. Returns null when they fit, { slow: days } when every gap is too long (days: the shortest), or { fast: [date, date] }
 * with the first two that are too close. Skipped days are normal, so slow needs three dates, none of them near another.
 */
export function wrongPace(record, rows) {
  const ppy = record.periodsPerYear, last = record.rows.at(-1)?.date || (record.registeredAt > record.lastDate ? record.registeredAt : record.lastDate);
  const [least, most] = ppy > 200 ? [1, 5] : ppy > 40 && ppy < 60 ? [4, 20] : ppy === 12 ? [20, 80] : [0, Infinity];
  const fresh = [...new Set(rows.map((r) => r.date).filter((d) => d > last))].sort(); if (!fresh.length) return null;
  const dates = [...record.rows.slice(-3).map((r) => r.date), ...fresh], gaps = dates.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(dates[i])) / 864e5));
  const near = gaps.findIndex((g, i) => g < least && dates[i + 1] > last); if (near >= 0) return { fast: [dates[near], dates[near + 1]] };
  return gaps.length > 1 && Math.min(...gaps) >= most ? { slow: Math.min(...gaps) } : null;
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
 * A record from a saved copy's text: { record }, or { error } in plain words. Only the fields Compass uses are kept, each
 * checked for its type, and the chain must hold. This catches damage and casual edits; it does not prove who made the file.
 */
export function readRecord(text) {
  let x; try { x = JSON.parse(text); } catch { x = null; }
  if (!x || typeof x !== 'object' || x.v !== TRACK_VERSION || !Array.isArray(x.rows)) return { error: 'This is not a saved Compass record.' };
  const day = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && Number.isFinite(Date.parse(d)), fin = Number.isFinite, str = (v, n = 200) => String(v ?? '').slice(0, n);
  const e = x.expected || {}, rep = x.report || {}, changed = { error: 'This record was changed or damaged after it was saved, so it was not restored.' };
  if (!day(x.registeredAt) || !day(x.lastDate) || !fin(e.mean) || !fin(e.sd) || !(x.periodsPerYear > 0) || x.genesis !== fnv1a(`${TRACK_VERSION}|${rep.id}|${x.registeredAt}`) || x.id !== `tr-${x.genesis}`) return changed;
  let last = x.registeredAt > x.lastDate ? x.registeredAt : x.lastDate;
  for (const r of x.rows) { if (!r || !day(r.date) || !fin(r.r) || r.date <= last) return changed; last = r.date; }
  if (!checkChain(x)) return changed;
  const report = Object.fromEntries(Object.entries(rep).filter(([, v]) => v === null || ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every((i) => typeof i === 'string'))));
  return { record: { v: x.v, id: x.id, name: str(x.name), registeredAt: x.registeredAt, lastDate: x.lastDate, report: { ...report, label: str(rep.label, 60), score: fin(rep.score) ? rep.score : null },
    periodsPerYear: Number(x.periodsPerYear), expected: { mean: e.mean, sd: e.sd, from: str(e.from) }, genesis: x.genesis, head: x.head, rows: x.rows.map((r) => ({ date: r.date, r: r.r, h: r.h })), ...(x.balance > 0 && fin(x.balance) ? { balance: x.balance } : {}) } };
}

/** Which of two copies of one record to keep: { record, state: 'new' | 'same' | 'longer' | 'older' | 'split' }. The longer wins; two that part ways are never joined. */
export function mergeRecord(mine, saved) {
  if (!mine) return { record: saved, state: 'new' };
  const n = Math.min(mine.rows.length, saved.rows.length);
  if (n && mine.rows[n - 1].h !== saved.rows[n - 1].h) return { record: mine, state: 'split' };
  const d = saved.rows.length - mine.rows.length;
  return d > 0 ? { record: saved, state: 'longer' } : { record: mine, state: d ? 'older' : 'same' };
}

/** How many returns the backtest's average came from, by the dates of its unseen part. Infinity when a record does not say. */
function periodsBehind(record) {
  const { holdoutStart: a, to: b } = record.report || {}, n = Math.round(((Date.parse(b) - Date.parse(a)) / (365.25 * 864e5)) * record.periodsPerYear) + 1;
  return n >= 2 ? n : Infinity;
}

/**
 * Live results vs the backtest's expectation. Cumulative log-ish sum of returns vs a normal band:
 * expected mean × n ± z × sd × √(n × (1 + n / m)) (z = 1.645 for 90%). The mean is itself an estimate from m returns, and
 * its error adds up with every live one: without n / m, a sound strategy looked too low far more often than 1 time in 20. status: 'inside' | 'above' | 'below' | 'too-early'.
 * Being inside the band is not evidence of an edge: early on the band holds zero too. beatsLuck says whether the total is
 * more than a strategy with no edge and the same swings would reach 19 times in 20, and clearAfter is the number of
 * periods it takes to get there at the backtest's own pace (null when the backtest made nothing).
 */
export function band(record, z = 1.645) {
  const r = record.rows.map((x) => x.r);
  const n = r.length;
  const { mean: mu, sd: s } = record.expected;
  const ppy = record.periodsPerYear;
  const path = [], m = periodsBehind(record); let cum = 0;
  r.forEach((x, i) => { cum += x; const k = i + 1, reach = z * s * Math.sqrt(k * (1 + k / m)); path.push({ date: record.rows[i].date, cum, lo: mu * k - reach, hi: mu * k + reach }); });
  const liveSharpe = n > 1 && sd(r) > 0 ? (mean(r) / sd(r)) * Math.sqrt(ppy) : null;
  const expectedSharpe = s > 0 ? (mu / s) * Math.sqrt(ppy) : null;
  const beatsLuck = n > 0 && cum > z * s * Math.sqrt(n), clearAfter = mu > 0 && s > 0 ? Math.floor((z * s / mu) ** 2) + 1 : null;
  // How often a strategy as good as its backtest would be this low or lower by now.
  const lowOdds = n > 0 && s > 0 ? normCdf((cum - mu * n) / (s * Math.sqrt(n * (1 + n / m)))) : null;
  let status = 'too-early';
  if (n >= 20) {
    const p = path.at(-1);
    status = p.cum < p.lo ? 'below' : p.cum > p.hi ? 'above' : 'inside';
  }
  return { n, months: n / (ppy / 12), path, status, beatsLuck, clearAfter, lowOdds, liveSharpe, expectedSharpe, chainOk: checkChain(record) };
}
