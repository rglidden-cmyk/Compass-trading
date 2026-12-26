// Forward health checks: is the champion behaving the way its training years said it would? Declared on 2026-12-09,
// before the paper record had booked a single return day, with bands measured by experiment A-003 on the frozen
// champion's training-era run (docs/research/EXPERIMENTS.md). The bands are never refitted to forward data.
// The checks describe the record. They never change a book and say nothing about what to do with money.
//   1. Limits: every booked day, no fund above its cap and no more than 100% invested.
//   2. Day-to-day swings: realised volatility over the last 63 booked days, against the 5th to 95th percentile of
//      the same measure in the training years.
//   3. Fall from its high: the fall from the highest value of the last 252 booked days, against the 95th percentile
//      of the same measure in the training years and the worst drawdown of those years.
// An entry that covers several trading days (the daily run was down) counts for limits and falls, not for swings.
// Pure: no DOM, no network, no clock.
import { isGap } from './paper-book.js';

export const HEALTH_RULE = Object.freeze({
  version: 'health-1',
  declared: '2026-12-09',
  source: 'A-003',
  maxAsset: 0.25,
  maxGross: 1,
  tolerance: 0.0015, // the record stores weights rounded to 4 decimals
  // Measured by `npm run shortcuts -- --write` on 2026-12-09 (research/shortcuts.json): the frozen champion as it runs,
  // Tiingo data 1996-01-26 to 2023-12-29. A test checks that these match the saved run.
  volWindow: 63,
  volBand: Object.freeze([0.0253, 0.1076]),
  ddWindow: 252,
  ddUsual: 0.0859,
  ddWorst: 0.1562,
});

const YEAR = 252;

/** The book's booked days in order: [{ date, ret, equity, weights, gap }], its first day with ret 0. */
function daysOf(record, book) {
  const out = [];
  for (const e of record?.entries || []) { const b = e.books?.[book]; if (b) out.push({ date: e.date, ret: out.length ? b.ret : 0, equity: b.equity, weights: b.weights || {}, gap: isGap(e) }); }
  return out;
}

/**
 * Run the checks on a paper record ({ entries }) for the champion.
 * Returns { rule, days, checks: [{ id, title, status, tone, text }] }: status is a few words, and tone is one of the site's
 * badge tones (pos, info, neu, warn, neg).
 */
export function healthCheck(record, { rule = HEALTH_RULE, book = 'champion' } = {}) {
  const D = daysOf(record, book), rets = D.slice(1).filter((d) => !d.gap).map((d) => d.ret), n = rets.length;
  const pc = (x) => `${(x * 100).toFixed(1)}%`, pc0 = (x) => `${Math.round(x * 100)}%`;
  const checks = [];

  // 1. Limits
  const over = D.filter((d) => { const w = Object.values(d.weights); return w.some((x) => x > rule.maxAsset + rule.tolerance) || w.reduce((a, b) => a + b, 0) > rule.maxGross + rule.tolerance; });
  checks.push(!D.length ? { id: 'limits', title: 'Within its limits', status: 'No days yet', tone: 'info', text: 'The record has not booked a day.' }
    : over.length ? { id: 'limits', title: 'Within its limits', status: 'Over a limit', tone: 'neg', text: `On ${over.length} of ${D.length} booked days a fund was above ${pc0(rule.maxAsset)} or the book above ${pc0(rule.maxGross)} invested, first on ${over[0].date}. The engine should never allow that.` }
      : { id: 'limits', title: 'Within its limits', status: 'Yes', tone: 'pos', text: `${D.length === 1 ? 'On its one booked day so far' : `On all ${D.length} booked days`}, no fund above ${pc0(rule.maxAsset)} and never more than ${pc0(rule.maxGross)} invested.` });

  // 2. Day-to-day swings
  const [lo, hi] = rule.volBand;
  if (n < rule.volWindow) checks.push({ id: 'risk', title: 'Day-to-day swings', status: 'Not enough days yet', tone: 'info', text: `Measured over the last ${rule.volWindow} booked days; the record has ${n}. In its training years the champion's swings ran at ${pc(lo)} to ${pc(hi)} a year.` });
  else {
    const w = rets.slice(-rule.volWindow), m = w.reduce((a, b) => a + b, 0) / w.length;
    const vol = Math.sqrt((w.reduce((a, x) => a + (x - m) ** 2, 0) / (w.length - 1)) * YEAR);
    const where = vol < lo ? ['Calmer than usual', 'neu'] : vol > hi ? ['Livelier than usual', 'warn'] : ['Within its usual range', 'pos'];
    checks.push({ id: 'risk', title: 'Day-to-day swings', status: where[0], tone: where[1], value: vol, text: `${pc(vol)} a year over the last ${rule.volWindow} booked days. In its training years: ${pc(lo)} to ${pc(hi)} (5th to 95th percentile).` });
  }

  // 3. Fall from its high
  if (D.length < 2) checks.push({ id: 'fall', title: 'Fall from its high', status: 'Not enough days yet', tone: 'info', text: `Needs at least one booked return. In its training years a fall from the one-year high was deeper than ${pc(rule.ddUsual)} on only 5% of days; the worst drawdown was ${pc(rule.ddWorst)}.` });
  else {
    const eq = D.map((d) => d.equity), last = eq.at(-1), high = Math.max(...eq.slice(-(rule.ddWindow + 1))), fall = high > 0 ? Math.max(0, 1 - last / high) : 0;
    const where = fall > rule.ddWorst ? ['Deeper than any training year', 'neg'] : fall > rule.ddUsual ? ['Deeper than usual', 'warn'] : ['Within its usual range', 'pos'];
    checks.push({ id: 'fall', title: 'Fall from its high', status: where[0], tone: where[1], value: fall, text: `${fall > 0 ? `${pc(fall)} below` : 'At'} its highest value of the last ${Math.min(rule.ddWindow, D.length - 1)} booked days. In its training years this was deeper than ${pc(rule.ddUsual)} on only 5% of days; the worst drawdown was ${pc(rule.ddWorst)}.` });
  }
  return { rule: rule.version, declared: rule.declared, days: n, checks };
}
