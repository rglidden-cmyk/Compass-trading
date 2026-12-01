// Data quality and provenance for price series. Pure: no DOM. Shared by the server (which attaches the report to
// every bars response), the counsel, Strategy Lab and the tests.
//
// A sophisticated algorithm on bad data is still a bad algorithm, so every daily series is checked before it is
// trusted, and every result carries where its data came from.
import { isTradingDay } from './calendar.js';

const dayOf = (t) => String(t).slice(0, 10);

/**
 * Check a daily OHLCV series. Returns { ok, severity: 'ok'|'warn'|'fail', issues: [{ code, severity, message, count, examples }] , stats }.
 * Checks: empty/short series, unsorted or duplicate timestamps, bars on non-trading days, missing trading days
 * inside the covered range, OHLC inconsistency (high below open/close, low above them), non-positive or non-finite
 * prices, implausible one-day jumps (likely an unadjusted split or a bad print), and stale runs (identical closes).
 */
export function checkDailyBars(bars, opt = {}) {
  const o = { maxJump: 0.45, staleRun: 5, maxMissingShare: 0.02, ...opt };
  const issues = [];
  const add = (code, severity, message, examples = [], count = examples.length) => { if (count) issues.push({ code, severity, message, count, examples: examples.slice(0, 5) }); };
  if (!Array.isArray(bars) || !bars.length) {
    add('empty', 'fail', 'No bars returned.', [], 1);
    return finish(issues, { bars: 0 });
  }
  const bad = [], badOhlc = [], unsorted = [], dupes = [], offCal = [], jumps = [];
  const seen = new Set();
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const d = dayOf(b.t);
    if (![b.o, b.h, b.l, b.c].every((x) => Number.isFinite(x) && x > 0)) { bad.push(d); continue; }
    if (b.h + 1e-9 < Math.max(b.o, b.c) || b.l - 1e-9 > Math.min(b.o, b.c) || b.h + 1e-9 < b.l) badOhlc.push(d);
    if (seen.has(d)) dupes.push(d);
    seen.add(d);
    if (i > 0 && Date.parse(b.t) <= Date.parse(bars[i - 1].t)) unsorted.push(d);
    if (!isTradingDay(d)) offCal.push(d);
    if (i > 0 && bars[i - 1].c > 0) {
      const r = b.c / bars[i - 1].c - 1;
      if (Math.abs(r) > o.maxJump) jumps.push(`${d} (${(r * 100).toFixed(0)}%)`);
    }
  }
  // Missing trading days inside the covered range.
  const missing = [];
  let tradingDays = 0;
  if (bars.length > 1) {
    const start = Date.parse(`${dayOf(bars[0].t)}T12:00:00Z`), end = Date.parse(`${dayOf(bars.at(-1).t)}T12:00:00Z`);
    for (let t = start; t <= end; t += 86400000) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (!isTradingDay(d)) continue;
      tradingDays++;
      if (!seen.has(d)) missing.push(d);
    }
  }
  // Stale runs: the same close many days in a row usually means a dead feed, not a quiet stock.
  const stale = [];
  let run = 1;
  for (let i = 1; i < bars.length; i++) {
    run = bars[i].c === bars[i - 1].c ? run + 1 : 1;
    if (run === o.staleRun) stale.push(dayOf(bars[i].t));
  }
  add('bad-price', 'fail', 'Bars with missing, zero, negative or non-numeric prices.', bad);
  add('unsorted', 'fail', 'Timestamps out of order.', unsorted);
  add('duplicate', 'fail', 'More than one bar for the same day.', dupes);
  add('ohlc', 'warn', 'High below open/close or low above them.', badOhlc);
  add('off-calendar', 'warn', 'Bars dated on a weekend or NYSE holiday.', offCal);
  add('jump', 'warn', `One-day moves over ${(o.maxJump * 100).toFixed(0)}%: check for an unadjusted split or a bad print.`, jumps);
  add('stale', 'warn', `The same close ${o.staleRun}+ days in a row.`, stale);
  if (missing.length) {
    const share = missing.length / Math.max(1, tradingDays);
    add('missing', share > o.maxMissingShare ? 'warn' : 'info', `${missing.length} of ${tradingDays} trading days missing (${(share * 100).toFixed(1)}%).`, missing, missing.length);
  }
  return finish(issues, { bars: bars.length, from: dayOf(bars[0].t), to: dayOf(bars.at(-1).t), tradingDays, missing: missing.length });
}

function finish(issues, stats) {
  const severity = issues.some((x) => x.severity === 'fail') ? 'fail' : issues.some((x) => x.severity === 'warn') ? 'warn' : 'ok';
  return { ok: severity !== 'fail', severity, issues, stats };
}

/** Provenance for a bars response: where the data came from and what it is. */
export function provenance({ provider, demo, adjustment, timeframe, bars, feed = null, now = new Date() }) {
  return {
    provider, kind: demo ? 'simulated' : 'historical', feed, adjustment, timeframe,
    retrievedAt: now.toISOString(),
    coverage: bars && bars.length ? { from: dayOf(bars[0].t), to: dayOf(bars.at(-1).t), bars: bars.length } : null,
    limitations: demo
      ? ['Simulated random walk for demos and tests: not market history. Never use it to judge a strategy.']
      : [
          feed === 'iex' ? 'IEX feed: prices from one exchange; volume is a small slice of the consolidated tape.' : null,
          adjustment === 'all' ? 'Adjusted for splits and dividends (total-return style).' : 'Adjusted for splits only: dividends are not included, so returns are price returns.',
          'Current listings only: delisted companies are missing (survivorship bias).',
        ].filter(Boolean),
  };
}

/** One-line label for the UI. */
export function qualityLabel(q) {
  if (!q) return 'Not checked';
  if (q.severity === 'ok') return 'Data checks passed';
  const top = q.issues.filter((x) => x.severity !== 'info')[0];
  return `${q.severity === 'fail' ? 'Data problem' : 'Data warning'}: ${top ? top.message : ''}`;
}
