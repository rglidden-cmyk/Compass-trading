import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReturnsCsv, isTradeLog, evidenceReport, checkSeries, shortfall, columnKind, formatReport, periodicity, minBacktestYears, holdoutNeeded, ols } from '../validate.js';
import { PERIODS, mean } from '../risk.js';
import { tidy } from '../ui/tidy.js';

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
function gauss(rand) { const u = rand() || 1e-9, v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function weekdays(n, start = '2018-01-02') {
  const out = []; const d = new Date(start + 'T00:00:00Z');
  while (out.length < n) { const w = d.getUTCDay(); if (w > 0 && w < 6) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
function csv(dates, cols) {
  const names = Object.keys(cols);
  return [['date', ...names].join(','), ...dates.map((d, i) => [d, ...names.map((k) => cols[k][i])].join(','))].join('\n');
}
function series(n, seed, mu, sigma) { const r = rng(seed); return Array.from({ length: n }, () => mu + sigma * gauss(r)); }

test('parseReturnsCsv finds strategy, benchmark and variants; converts percent and equity columns', () => {
  const d = weekdays(5);
  const p = parseReturnsCsv(csv(d, { 'strat %': [1, -1, 0.5, 2, 0], SPY: [0.01, 0, 0, 0, 0.01], alt: [0, 0.01, 0, 0, 0] }));
  assert.equal(p.strategy.name, 'strat %');
  assert.equal(p.strategy.kind, 'percent');
  assert.deepEqual(p.strategy.r, [0.01, -0.01, 0.005, 0.02, 0]);
  assert.equal(p.benchmark.name, 'SPY');
  assert.deepEqual(p.variants.map((v) => v.name), ['alt']);
  // Equity column: 5 values -> 4 returns, everything aligned to the last 4 dates.
  const e = parseReturnsCsv(csv(d, { equity: [100, 110, 99, 99, 108.9], benchmark: [0, 0, 0, 0, 0] }));
  assert.equal(e.strategy.kind, 'equity');
  assert.equal(e.dates.length, 4);
  assert.equal(e.dates[0], d[1]);
  e.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - [0.1, -0.1, 0, 0.1][i]) < 1e-12));
  assert.equal(e.benchmark.r.length, 4);
});

test('parseReturnsCsv handles semicolons, tabs, US dates, BOM and comments; rejects bad input', () => {
  const p = parseReturnsCsv('﻿# exported from pandas\nDate;ret\n01/02/2020;0.01\n01/03/2020;-0.02\n');
  assert.deepEqual(p.dates, ['2020-01-02', '2020-01-03']);
  assert.equal(parseReturnsCsv('date\tr\n2020-01-02\t0.1\n2020-01-03\t0.2').delimiter, '\t');
  assert.throws(() => parseReturnsCsv('date,r\n2020-01-02,0.1'), /two lines or more/);
  assert.throws(() => parseReturnsCsv('date,r\nyesterday,0.1\n2020-01-03,0.2'), /not a date/);
  assert.throws(() => parseReturnsCsv('date,benchmark\n2020-01-02,0.1\n2020-01-03,0.2'), /only a benchmark/i);
  assert.throws(() => parseReturnsCsv('date,name\n2020-01-02,abc\n2020-01-03,def'), /No numeric/);
  assert.equal(columnKind('r', [0.01, -0.02]), 'returns');
  assert.equal(columnKind('nav', [100, 101]), 'equity');
});

test('checkSeries catches unsorted dates, gaps, non-numbers and non-daily data', () => {
  const d = weekdays(80);
  assert.match(checkSeries([...d.slice(0, 79), d[0]], series(80, 1, 0, 0.01)).errors.join(), /increase/);
  assert.match(checkSeries(d, [...series(79, 1, 0, 0.01), NaN]).errors.join(), /not a number/);
  assert.match(checkSeries(d.slice(0, 30), series(30, 1, 0, 0.01)).errors.join(), /at least 60/);
  // The shortfall the page explains agrees with the check that refuses the file.
  assert.deepEqual(shortfall(d.slice(0, 59)), { have: 59, need: 60, freq: 'daily' });
  assert.equal(shortfall(d.slice(0, 60)), null); assert.equal(shortfall(d.slice(0, 1)), null);
  const weekly = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2015, 0, 5 + 7 * i)).toISOString().slice(0, 10));
  assert.deepEqual(checkSeries(weekly, series(80, 1, 0, 0.01)).errors, []); // weekly is supported
  const irregular = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2015, 0, 5 + 15 * i)).toISOString().slice(0, 10));
  assert.match(checkSeries(irregular, series(80, 1, 0, 0.01)).errors.join(), /about 15 days apart\. The check needs daily, weekly or monthly/);
  assert.match(checkSeries(d, series(80, 1, 0, 0.01).map((x, i) => (i === 3 ? 2 : x))).warnings.join(), /percent/);
});

test('a strong, consistent edge with a declared holdout is Robust; without the holdout it is capped at Promising', () => {
  const n = 1600; const d = weekdays(n);
  const bench = series(n, 2, 0.0003, 0.01);
  const strat = bench.map((x, i) => x + 0.0012 + 0.002 * gauss(rng(1000 + i)));
  const parsed = parseReturnsCsv(csv(d, { strategy: strat, benchmark: bench }));
  const rep = evidenceReport(parsed, { trials: 5, holdoutStart: d[1100] });
  assert.equal(rep.ok, true);
  assert.equal(rep.meta.holdoutStart, d[1100]);
  assert.equal(rep.meta.oosReturns, n - 1100);
  assert.equal(rep.evidence.key, 'robust', rep.evidence.why.join(' | '));
  // excess = mean of daily (strategy − benchmark) over the holdout × 252, checked by hand
  const manual = mean(strat.slice(1100).map((x, i) => x - bench[1100 + i])) * PERIODS;
  assert.ok(Math.abs(rep.stats.excessAnnual - manual) < 1e-12);
  const noHold = evidenceReport(parsed, { trials: 5 });
  assert.equal(noHold.evidence.key, 'promising');
  assert.match(noHold.evidence.why.join(' '), /No holdout date/);
  assert.equal(noHold.meta.holdoutDeclared, false);
});

test('noise is not evidence; lagging is Underperforming; trials and variants feed DSR and Reality Check', () => {
  const n = 1500; const d = weekdays(n);
  const bench = series(n, 3, 0.0003, 0.01);
  const noise = bench.map((x, i) => x + 0.004 * gauss(rng(5000 + i)));
  const lag = bench.map((x) => x - 0.0004);
  const v1 = bench.map((x, i) => x + 0.004 * gauss(rng(9000 + i)));
  const rNoise = evidenceReport(parseReturnsCsv(csv(d, { s: noise, benchmark: bench, v1 })), { trials: 1, holdoutStart: d[1000] });
  assert.ok(['competitive', 'under', 'insufficient'].includes(rNoise.evidence.key), rNoise.evidence.label);
  assert.equal(rNoise.stats.trials, 2); // variant column raises trials to 2
  assert.match(rNoise.warnings.join(), /trials is at least 2/);
  assert.ok(rNoise.realityCheck && rNoise.realityCheck.K === 2 && rNoise.realityCheck.p >= 0 && rNoise.realityCheck.p <= 1);
  const rLag = evidenceReport(parseReturnsCsv(csv(d, { s: lag, benchmark: bench })), { holdoutStart: d[1000] });
  assert.equal(rLag.evidence.key, 'under');
  // More trials can only lower the Deflated Sharpe.
  const strong = bench.map((x, i) => x + 0.0006 + 0.004 * gauss(rng(7000 + i)));
  const p = parseReturnsCsv(csv(d, { s: strong, benchmark: bench }));
  assert.ok(evidenceReport(p, { trials: 200, holdoutStart: d[1000] }).stats.dsr <= evidenceReport(p, { trials: 1, holdoutStart: d[1000] }).stats.dsr);
});

test('no benchmark means cash; bad holdout and short data give errors; text report renders', () => {
  const n = 400; const d = weekdays(n);
  const rep = evidenceReport(parseReturnsCsv(csv(d, { s: series(n, 4, 0.0005, 0.01) })));
  assert.equal(rep.ok, true);
  assert.equal(rep.meta.benchmark, null);
  assert.match(rep.warnings.join(), /against cash/);
  assert.match(rep.warnings.join(), /Trials is 1/);
  const late = evidenceReport(parseReturnsCsv(csv(d, { s: series(n, 4, 0.0005, 0.01) })), { holdoutStart: '2099-01-01' });
  assert.equal(late.ok, false);
  const txt = formatReport(rep);
  assert.match(txt, /COMPASS EVIDENCE REPORT/);
  assert.match(txt, /Not a forecast/);
  assert.match(formatReport(late), /Could not build/);
});

test('the report is deterministic (same input, same numbers)', () => {
  const n = 800; const d = weekdays(n);
  const text = csv(d, { s: series(n, 6, 0.0004, 0.01), benchmark: series(n, 7, 0.0003, 0.01) });
  const a = evidenceReport(parseReturnsCsv(text), { trials: 3 });
  const b = evidenceReport(parseReturnsCsv(text), { trials: 3 });
  assert.deepEqual(a.stats, b.stats);
  assert.deepEqual(a.evidence, b.evidence);
});

test('weekly and monthly returns are annualised with 52 and 12 periods', () => {
  const wk = Array.from({ length: 300 }, (_, i) => new Date(Date.UTC(2015, 0, 5 + 7 * i)).toISOString().slice(0, 10));
  const mo = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2010, i, 28)).toISOString().slice(0, 10));
  assert.equal(periodicity(wk).ppy, 52);
  assert.equal(periodicity(mo).ppy, 12);
  const s = series(300, 21, 0.003, 0.02), bm = series(300, 22, 0.002, 0.02);
  const rep = evidenceReport(parseReturnsCsv(csv(wk, { s, benchmark: bm })), { holdoutStart: wk[200] });
  assert.equal(rep.meta.frequency, 'weekly');
  const manual = mean(s.slice(200).map((x, i) => x - bm[200 + i])) * 52;
  assert.ok(Math.abs(rep.stats.excessAnnual - manual) < 1e-12);
  // Annual volatility: sample sd × √52
  const r = s; const m = mean(r); const sd = Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1));
  assert.ok(Math.abs(rep.full.vol - sd * Math.sqrt(52)) < 1e-9);
  assert.match(rep.warnings.join(), /52 periods/);
  const mrep = evidenceReport(parseReturnsCsv(csv(mo, { s: series(120, 23, 0.01, 0.04), benchmark: series(120, 24, 0.008, 0.04) })));
  assert.equal(mrep.ok, true);
  assert.equal(mrep.meta.periodsPerYear, 12);
  assert.ok(mrep.years.filter((y) => y.complete).length >= 8);
});

test('minimum backtest length, holdout needed and OLS behave as the formulas say', () => {
  assert.equal(minBacktestYears(1, 1), 0);
  assert.ok(minBacktestYears(1, 100) > minBacktestYears(1, 10));
  assert.ok(minBacktestYears(2, 100) < minBacktestYears(1, 100));
  // Scale: years needed ∝ 1/SR²
  assert.ok(Math.abs(minBacktestYears(0.5, 50) / minBacktestYears(1, 50) - 4) < 1e-9);
  // t = mean/sd·√n ≥ 1.96 → n = (1.96·sd/mean)²
  const a = [0.02, 0, 0.01, -0.01, 0.03];
  const m = mean(a), sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / 4);
  assert.equal(holdoutNeeded(a), Math.ceil((1.96 * sd / m) ** 2));
  assert.equal(holdoutNeeded([-0.01, -0.02, 0]), null);
  // Exact linear relation is recovered
  const X = Array.from({ length: 50 }, (_, i) => [Math.sin(i), Math.cos(i * 1.3)]);
  const y = X.map(([u, v]) => 0.5 + 2 * u - 3 * v);
  const fit = ols(y, X);
  fit.b.forEach((v, i) => assert.ok(Math.abs(v - [0.5, 2, -3][i]) < 1e-9));
  assert.ok(fit.r2 > 0.999999);
});

test('factor columns (Ken French style, in percent) give factor-adjusted alpha and loadings', () => {
  const n = 1200; const d = weekdays(n);
  const mkt = series(n, 31, 0.0004, 0.01), smb = series(n, 32, 0, 0.005), rf = d.map(() => 0.0001);
  const s = mkt.map((x, i) => 0.0002 + rf[i] + 1.1 * x - 0.4 * smb[i] + 0.002 * gauss(rng(40000 + i)));
  const text = csv(d, { strategy: s, 'Mkt-RF': mkt.map((x) => (x * 100).toFixed(6)), SMB: smb.map((x) => (x * 100).toFixed(6)), RF: rf.map((x) => (x * 100).toFixed(6)) });
  const p = parseReturnsCsv(text);
  assert.deepEqual(p.variants, []); // factors are not variants
  assert.equal(p.factors.length, 3);
  const rep = evidenceReport(p, { trials: 3 });
  const f = rep.factorModel;
  assert.ok(f, 'no factor model');
  assert.ok(Math.abs(f.loadings[0].beta - 1.1) < 0.05, `mkt beta ${f.loadings[0].beta}`);
  assert.ok(Math.abs(f.loadings[1].beta + 0.4) < 0.08, `smb beta ${f.loadings[1].beta}`);
  assert.ok(Math.abs(f.alphaAnnual - 0.0002 * 252) < 0.03, `alpha ${f.alphaAnnual}`);
  assert.equal(f.riskFree, 'RF');
  assert.match(formatReport(rep), /Factor-adjusted alpha/);
});

test('share summaries carry the verdict and numbers, never the returns, and reject tampering', async () => {
  const { reportSummary, encodeSummary, decodeSummary } = await import('../validate.js');
  const n = 900; const d = weekdays(n);
  const rep = evidenceReport(parseReturnsCsv(csv(d, { s: series(n, 51, 0.0005, 0.01), benchmark: series(n, 52, 0.0003, 0.01) })), { trials: 4 });
  const sum = reportSummary(rep);
  const token = encodeSummary(sum);
  assert.ok(token.length < 2000);
  assert.ok(!/[+/=]/.test(token), 'URL-safe');
  const back = decodeSummary(token);
  assert.equal(back.key, rep.evidence.key);
  assert.equal(back.trials, 4);
  assert.equal(back.label, rep.evidence.label);
  assert.ok(!JSON.stringify(back).includes(String(rep.curve.strategy[5])), 'curve leaked');
  assert.equal(decodeSummary('not-base64!!'), null);
  assert.equal(decodeSummary(encodeSummary({ ...sum, key: 'guaranteed' })), null);
  assert.equal(decodeSummary(encodeSummary({ ...sum, v: 2 })), null);
  const evil = decodeSummary(encodeSummary({ ...sum, strategy: 'x'.repeat(500), excess: 'NaN' }));
  assert.equal(evil.strategy.length, 80);
  assert.equal(evil.excess, null);
});

test('Hansen SPA: a real edge gets a small p; pure noise does not', async () => {
  const { spaTest } = await import('../stats.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const mk = (r, mu) => Array.from({ length: 1500 }, () => mu + 0.01 * gauss(r));
  const a = lcg(3), b = lcg(5);
  const edge = spaTest([mk(a, 0.0015), mk(a, 0), mk(a, -0.001)]), noise = spaTest([mk(b, 0), mk(b, 0), mk(b, 0)]);
  assert.ok(edge.p < 0.05, `edge p ${edge.p}`);
  assert.ok(noise.p > 0.05, `noise p ${noise.p}`);
});

test('minimum track record: stronger Sharpe needs fewer periods; no edge needs forever', async () => {
  const { minTrackRecord } = await import('../stats.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const r = lcg(9), mk = (mu) => Array.from({ length: 2000 }, () => mu + 0.01 * gauss(r));
  const strong = minTrackRecord(mk(0.002)), weak = minTrackRecord(mk(0.0005));
  assert.ok(strong < weak, `${strong} vs ${weak}`);
  assert.equal(minTrackRecord(mk(-0.001)), Infinity);
  // Normal returns, per-period SR 0.1: n* ≈ 1 + (1 + 0.5·0.01)·(1.645/0.1)² ≈ 273.
  assert.ok(Math.abs(strong - 1 - (1.645 / (0.002 / 0.01)) ** 2) < 40);
});

test('haircut Sharpe: more tries and shorter history cut more; one try on long data cuts little', async () => {
  const { haircutSharpe } = await import('../stats.js');
  const one = haircutSharpe(1, 20, 1), many = haircutSharpe(1, 20, 100), short = haircutSharpe(1, 3, 100);
  assert.ok(Math.abs(one.sharpe - 1) < 1e-3);
  assert.ok(many.sharpe < one.sharpe && short.sharpe < many.sharpe);
  assert.ok(short.haircut > 0.5);
});

test('minimum backtest length: no edge can never be proven', () => {
  assert.equal(minBacktestYears(-0.4, 40), Infinity);
  assert.equal(minBacktestYears(0, 1), Infinity);
});

test('haircut Sharpe: overwhelming evidence keeps (almost) the whole Sharpe instead of breaking', async () => {
  const { haircutSharpe } = await import('../stats.js');
  const h = haircutSharpe(3, 40, 16);
  assert.ok(Number.isFinite(h.sharpe) && h.sharpe <= 3 && h.sharpe > 2.5);
});

test('trade logs: detected, costs included, weekdays filled, returns compounded on the account', async () => {
  const { tradesToReturnsCsv } = await import('../validate.js');
  const log = ['Open Time,Close Time,Symbol,Commission,Swap,Profit',
    '2024.03.14 09:00,2024.03.14 10:00,ES,-5,0,"1,005.00"', // Thu: +1000 net
    '2024.03.15 09:00,2024.03.15 11:00,ES,-5,-2,(493.00)', // Fri: −500 net (parentheses = negative)
    '2024.03.18 09:00,2024.03.18 12:00,ES,0,0,250'].join('\n'); // Mon: +250
  assert.equal(isTradeLog(log), true);
  assert.equal(isTradeLog('date,strategy,benchmark\n2024-01-02,0.01,0.002'), false);
  const t = tradesToReturnsCsv(log, { accountSize: 10000 });
  const rows = t.csv.split('\n').slice(1).map((l) => l.split(','));
  assert.deepEqual(rows.map((r) => r[0]), ['2024-03-14', '2024-03-15', '2024-03-18']); // weekend skipped
  assert.ok(Math.abs(Number(rows[0][1]) - 0.1) < 1e-7);            // 1000 / 10000
  assert.ok(Math.abs(Number(rows[1][1]) - (-500 / 11000)) < 1e-7); // compounded equity (8 decimals stored)
  assert.ok(Math.abs(Number(rows[2][1]) - 250 / 10500) < 1e-7);
  assert.equal(t.closeColumn, 'Close Time');
  assert.deepEqual(t.costColumns, ['Commission', 'Swap']);
  const p = parseReturnsCsv(log, { accountSize: 10000 });
  assert.equal(p.fromTrades.trades, 3);
  const loss = 'Close Time,Profit\n2024-03-14,100\n2024-03-15,-900';
  assert.throws(() => tradesToReturnsCsv(loss, { accountSize: 500 }), /wiped out/);
});

test('trade logs: costs always come off once, however the platform writes them', async () => {
  const { tradesToReturnsCsv } = await import('../validate.js');
  const read = (...l) => { const t = tradesToReturnsCsv(l.join('\n')); return [t.list.map((x) => Math.round(x.pnl * 100) / 100), t.costNote]; };
  // QuantConnect: fees are positive and the profit is before them. They used to be added, which made a costly strategy look better.
  const qc = read('Entry Time,Symbols,Exit Time,Direction,Entry Price,Exit Price,Quantity,P&L,Fees', '2024-01-02T14:31:00Z,SPY,2024-01-03T15:00:00Z,Buy,470,471,10,10,2', '2024-01-04T14:31:00Z,SPY,2024-01-05T15:00:00Z,Buy,470,469,10,-10,2');
  assert.deepEqual(qc[0], [8, -12]); assert.match(qc[1], /“Fees” was taken off/);
  // backtesting.py and vectorbt: the profit is already after costs, as the prices show.
  const bt = read('Size,EntryPrice,ExitPrice,PnL,Commission,EntryTime,ExitTime', '10,10,11,9,1,2024-01-02,2024-01-03', '-10,10,11,-11,1,2024-01-04,2024-01-05');
  assert.deepEqual(bt[0], [9, -11]); assert.match(bt[1], /already after “Commission”/);
  assert.deepEqual(read('Exit Trade Id,Size,Avg Entry Price,Entry Fees,Exit Timestamp,Avg Exit Price,Exit Fees,PnL', '0,1,10,0.1,2024-01-03,11,0.1,0.8', '1,1,10,0.1,2024-01-05,9,0.1,-1.2')[0], [0.8, -1.2]);
  // NinjaTrader: a running total named "net" is the sum of the profits as they stand.
  assert.deepEqual(read('Exit time,Profit,Cum. net profit,Commission', '1/2/2024 9:45:00 AM,$95.90,$95.90,$4.10', '1/16/2024 9:45:00 AM,($104.10),($8.20),$4.10')[0], [95.9, -104.1]);
  // The name says so (and cTrader's "Net USD"); MetaTrader writes costs as negative and can earn swap.
  assert.deepEqual(read('Exit Date,Net P&L,Commission', '2024-01-03,8,2', '2024-01-05,-12,2')[0], [8, -12]);
  assert.deepEqual(read('Symbol,Closing time,Net USD', 'EURUSD,2024-01-03 10:00,8.5', 'EURUSD,2024-01-05 10:00,-11.5'), [[8.5, -11.5], '']);
  assert.deepEqual(read('Close time,Commission,Swap,Profit', '2024.01.03 10:00,-2,-1,10', '2024.01.05 10:00,-2,0.5,-10'), [[7, -11.5], '']);
  // Nothing in the file settles it: the cost comes off, which never flatters.
  assert.deepEqual(read('Exit Date,Profit,Commission', '2024-01-03,10,2', '2024-01-05,-10,2')[0], [8, -12]);
});

test('parseReturnsCsv names a mostly-numeric column that has stray text, and the first bad row', () => {
  const file = (word) => ['date,ret', ...Array.from({ length: 30 }, (_, i) => `2020-01-${String(i + 1).padStart(2, '0')},${i % 3 === 0 && i > 0 ? word : 0.001 * ((i % 5) - 2)}`)].join('\n');
  assert.throws(() => parseReturnsCsv(file('closed')), /Column "ret" has 9 of 30 values that are not numbers \(first: row 5, "closed"\)/);
  assert.equal(parseReturnsCsv(file('n/a')).blanks, 9); // empty cells, which the checks count
  // Nothing numeric at all keeps the plain message.
  assert.throws(() => parseReturnsCsv('date,ret\n2020-01-01,abc\n2020-01-02,def'), /No numeric column found/);
});

test('a money column is read as trades under any of its usual names, and a percent column never is', async () => {
  const { isTradeLog } = await import('../validate.js');
  const d = weekdays(80), pnl = series(80, 5, 20, 150).map((x) => Math.round(x * 100) / 100), file = (head) => [head, ...d.map((x, i) => `${x},${pnl[i]}`)].join('\n');
  for (const head of ['Date,Profit', 'Date,Profit/Loss', 'Date,Profit & Loss', 'Date,Realized PnL', 'Date/Time,Realized P/L', 'Trade Date,P/L', 'Exit Date/Time,Net Profit', 'Date,Net P&L (USD)']) {
    const p = parseReturnsCsv(file(head), { accountSize: 50000 });
    assert.equal(p.fromTrades?.trades, 80, head);
    assert.ok(Math.abs(p.strategy.r[0] - pnl[0] / 50000) < 1e-7, `${head}: ${p.strategy.r[0]}`);
  }
  for (const head of ['Date,Profit (%)', 'Date,P&L (%)', 'Date,Profit (percent)', 'Date,Net profit %']) {
    const p = parseReturnsCsv(file(head));
    assert.equal(p.fromTrades, undefined, head);
    assert.equal(p.strategy.kind, 'percent', head);
    assert.ok(Math.abs(p.strategy.r[0] - pnl[0] / 100) < 1e-12, head);
  }
  // Names that may be a currency, a ticker or a total are not taken for a trade's profit.
  for (const head of ['Date,USD', 'Date,PL', 'Date,Unrealized P/L', 'Date,Profit factor', 'Date,strategy']) assert.equal(isTradeLog(file(head)), false, head);
});

test('the command line says how it read a trade log, and takes the account size', async () => {
  const { spawnSync } = await import('node:child_process'), { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { join } = await import('node:path'), { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'compass-cli-')), f = join(dir, 'trades.csv'), pnl = series(300, 7, 20, 150);
  writeFileSync(f, ['Date,Profit/Loss', ...weekdays(300).map((d, i) => `${d},${pnl[i].toFixed(2)}`)].join('\n'));
  const run = (...a) => spawnSync(process.execPath, [new URL('../scripts/evidence.mjs', import.meta.url).pathname, f, ...a], { encoding: 'utf8' });
  try {
    assert.match(run().stdout, /300 trades over 300 trading days, from "Profit\/Loss", on a balance of 100,000 \(assumed; set it with --account\)/);
    const sized = run('--account', '25000');
    assert.match(sized.stdout, /on a balance of 25,000\./); assert.doesNotMatch(sized.stdout, /assumed;/);
    const bad = run('--account', 'lots');
    assert.equal(bad.status, 1); assert.match(bad.stderr, /--account needs a balance above zero/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a loss is never dropped, however it is written, and an amount that cannot be read is an error', async () => {
  const { tradesToReturnsCsv, readAmount } = await import('../validate.js'), { tidy } = await import('../ui/tidy.js');
  const v = [100, -50, 80, -1250.5, 60, -20], log = (f, head = 'Date,Profit') => [head, ...v.map((x, i) => `2024-01-0${i + 2},${f(x)}`)].join('\n');
  const total = (t) => { const r = tradesToReturnsCsv(t); return [r.trades, Math.round(r.list.reduce((a, x) => a + x.pnl, 0) * 100) / 100]; };
  const styles = {
    'real minus': (x) => String(x).replace('-', '−'), 'minus last': (x) => (x < 0 ? `${-x}-` : x), brackets: (x) => (x < 0 ? `($${-x})` : `$${x}`),
    'code first': (x) => `CHF ${x}`, 'code last': (x) => `${x} USDT`, yen: (x) => `¥${x}`, 'sign before symbol': (x) => (x < 0 ? `-C$${-x}` : `C$${x}`),
    apostrophe: (x) => (x < -999 ? "-1'250.5" : x), quoted: (x) => `"${x.toLocaleString('en-US')}"`,
  };
  for (const [name, f] of Object.entries(styles)) {
    assert.deepEqual(total(log(f)), [6, -1080.5], name);
    assert.deepEqual(total(tidy(log(f)).csv), [6, -1080.5], `${name}, on the page`);
  }
  assert.throws(() => total(log((x) => (x === -50 ? '5O.0' : x))), /profit "5O\.0" on 2024-01-03 can't be read/);
  assert.throws(() => total(log((x) => `${x}%`)), /it is a percent/);
  assert.throws(() => total(log((x) => (x > 70 ? `$${x}` : `€${x}`))), /more than one currency/);
  assert.throws(() => total(log((x) => x).replace('2024-01-03', 'Jan 3rd')), /"Jan 3rd" is not a date/);
  assert.throws(() => total(log((x) => `${x},${x === -50 ? '2..5' : 2}`, 'Date,Profit,Commission')), /cost "2\.\.5"/);
  // Totals, and trades without a profit, are not trades; the second kind is counted aloud.
  const r = tradesToReturnsCsv(`${log((x) => x)}\n2024-01-10,\n2024-01-11,cancelled\nTotal,-1080.5`);
  assert.equal(r.trades, 6); assert.match(r.costNote, /^2 rows have no profit .* were left out\.$/);
  assert.ok(Number.isNaN(readAmount('').value)); assert.equal(readAmount('1e-3').value, 0.001);
  // MetaTrader's table of deals: an amount it can't read used to count as zero.
  const deals = (f) => ['Time,Deal,Symbol,Type,Direction,Volume,Price,Commission,Swap,Profit,Balance', ...v.map((x, i) => `2024.01.0${i + 2} 11:00,${i},EURUSD,sell,out,1,1,0,0,${f(x)},1`)].join('\n');
  assert.deepEqual(total(tidy(deals(styles['minus last'])).csv), [6, -1080.5]);
  assert.match(tidy(deals((x) => (x === -50 ? '5O.0' : x))).error.what, /can’t be read \(“5O\.0”\)/);
});

test('growth factors are not taken for a balance, a balance never for growth factors, and the Python client agrees', async () => {
  const { tidy } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const d = weekdays(300), r = series(300, 6, 0.0005, 0.01), text = csv(d, { strategy: r.map((x) => 1 + x) }), close = (a, b) => { assert.equal(a.length, b.length); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9)); };
  for (const t of [text, tidy(text).csv]) { const p = parseReturnsCsv(t); assert.equal(p.strategy.kind, 'returns'); close(p.strategy.r, r); }
  const v = verify({ csv: text }), same = verify({ csv: csv(d, { strategy: r }) }); assert.equal(v.factors, true); assert.equal(v.verdict.key, same.verdict.key); assert.ok(Math.abs(v.stats.reportedSharpe - same.stats.reportedSharpe) < 1e-6);
  // Balances that start at 1, calm or choppy, stay balances; so does a short column, which cannot be told apart.
  for (let seed = 1; seed <= 200; seed++) {
    let w = 1, last = 0; const x = series(150, seed, 0.0002, 0.01), choppy = seed % 2;
    assert.equal(parseReturnsCsv(csv(d.slice(0, 150), { balance: x.map((q) => { last = choppy ? q - 0.5 * last : q; return (w *= 1 + last); }) })).strategy.kind, 'equity', `seed ${seed}`);
  }
  assert.equal(parseReturnsCsv(csv(d.slice(0, 60), { strategy: r.slice(0, 60).map((x) => 1 + x) })).strategy.kind, 'equity');
  const dir = mkdtempSync(join(tmpdir(), 'fac-')), f = join(dir, 'f.csv'); writeFileSync(f, text);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import read\nprint(json.dumps(list(map(float, read(sys.argv[1])[1]))))', f], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  if (py.status === 0) close(JSON.parse(py.stdout), r); // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
});

test('buy and hold is the benchmark in any order, never the strategy or a version of it', async () => {
  const { tidy, tidyColumns } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const d = weekdays(300), s = series(300, 3, 0.0008, 0.01), m = series(300, 4, 0.0003, 0.01);
  const rows = (a, b) => d.map((x, i) => `${x},${a[i]},${b[i]}`), want = verify({ csv: ['date,strategy,SPY', ...rows(s, m)].join('\n') });
  for (const name of ['buy_and_hold', 'Buy & Hold', 'Buy and Hold Return', 'buyhold_return', 'buy-hold', 'BH', 'bh_ret', 'B&H', 'HODL', 'SP500', 'S&P 500', 'spx_close', '^GSPC']) {
    if (/close/.test(name)) { assert.equal(parseReturnsCsv([`date,my rule,${name}`, ...rows(s, m)].join('\n')).benchmark?.name, name); continue; }
    for (const text of [[`date,my rule,${name}`, ...rows(s, m)], [`date,${name},my rule`, ...rows(m, s)]].map((x) => x.join('\n'))) for (const t of [text, tidy(text).csv]) {
      const v = verify({ csv: t }), p = parseReturnsCsv(t); assert.equal(p.strategy.name, 'my rule', name); assert.equal(p.variants.length, 0, name); assert.deepEqual(p.benchmark.r, m, name); assert.equal(v.verdict.key, want.verdict.key, name);
    }
  }
  assert.equal(parseReturnsCsv(['date,buy_and_hold', ...d.map((x, i) => `${x},${m[i]}`)].join('\n')).strategy.name, 'buy_and_hold'); // alone, it can still be checked
  for (const name of ['buy and hold filtered', 'BH momentum', 'hold']) assert.equal(parseReturnsCsv([`date,my rule,${name}`, ...rows(s, m)].join('\n')).variants.length, 1, name);
  const several = tidyColumns(['date,buy_and_hold,rule A,rule B', ...d.map((x, i) => `${x},${m[i]},${s[i]},${s[i] / 2 + m[i] / 3}`)].join('\n'));
  assert.deepEqual(several.names, ['rule A', 'rule B']); for (const x of several.items) assert.deepEqual(parseReturnsCsv(x.csv).benchmark.r, m);
  const sets = [['buy_and_hold', 'rule'], ['rule', 'S&P 500'], ['buy_and_hold'], ['BH momentum', 'rule'], ['returns', 'strategy', 'hodl']], want2 = ['buy_and_hold', 'S&P 500', null, null, 'hodl'];
  const { marketColumn } = await import('../validate.js'); assert.deepEqual(sets.map((x) => x[marketColumn(x)] ?? null), want2);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import market\nprint(json.dumps([market(x) for x in json.loads(sys.argv[1])]))', JSON.stringify(sets)], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), want2); // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
});

test('trade lists named like net_pnl and exit_date are read, after costs when they can be, and a daily P&L in percent stays a return', async () => {
  const { isTradeLog } = await import('../validate.js'), { tidy } = await import('../ui/tidy.js'), d = weekdays(400), p = series(400, 21, 20, 300).map((x) => Number(x.toFixed(2)));
  const file = (head, row) => [head, ...d.map((x, i) => row(x, p[i], i))].join('\n'), total = (t) => parseReturnsCsv(tidy(t).csv).trades.reduce((a, x) => a + x.pnl, 0), near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
  const sum = p.reduce((a, x) => a + x, 0), fees = 400 * 2.5, from = (t) => parseReturnsCsv(tidy(t).csv).fromTrades;
  near(total(file('entry_date,exit_date,pnl', (x, y) => `${x},${x},${y}`)), sum);
  near(total(file('exit_date,gross_pnl,commission', (x, y) => `${x},${y},2.5`)), sum - fees);
  for (const order of ['exit_date,gross_pnl,commission,net_pnl', 'Exit Date,Gross P&L,Commission,Net P&L']) { const t = file(order, (x, y) => `${x},${y},2.5,${(y - 2.5).toFixed(2)}`); near(total(t), sum - fees); assert.match(from(t).profitColumn, /net/i); assert.match(from(t).costNote, /already after “commission”/i); }
  const gross = file('exit_date,gross_pnl', (x, y) => `${x},${y}`); near(total(gross), sum); assert.match(from(gross).costNote, /“gross_pnl” is before costs/);
  for (const n of ['daily_pnl', 'Daily P&L', 'net_pnl', 'pnl_usd', 'daily net profit']) near(total(file(`date,${n}`, (x, y) => `${x},${y}`)), sum);
  // A daily P&L written as a return, in decimals or percent, and one beside the balance, are not trades.
  for (const f of [(y) => y / 1e5, (y) => `${(y / 1e3).toFixed(3)}%`, (y) => y / 1e3]) assert.equal(isTradeLog(file('date,daily_pnl', (x, y) => `${x},${f(y)}`)), false);
  assert.equal(isTradeLog(file('date,daily_pnl,equity', (x, y, i) => `${x},${y},${1e5 + i}`)), false); assert.equal(isTradeLog('date,strategy_return,net_pnl\n2024-01-02,0.01,500'), false);
  assert.equal(isTradeLog(file('exit_date,pnl_pct', (x, y) => `${x},${y / 100}`)), false); // a percent of what is not said
});

test('an index, a fund or a coin beside the strategy is what it is compared with, not a version of it', async () => {
  const { marketColumn, helperColumns } = await import('../validate.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const cases = [['strategy,QQQ', 'QQQ'], ['strategy_return,qqq_return', 'qqq_return'], ['returns,BTC-USD', 'BTC-USD'], ['BTC/USDT,returns', 'BTC/USDT'], ['equity,Nasdaq 100', 'Nasdaq 100'], ['My strategy,NIFTY 50', 'NIFTY 50'], ['strategy_a,strategy_b,^NDX', '^NDX'],
    ['strategy,VOO,BTC', 'VOO', 'BTC'], ['strategy,buy_hold,QQQ', 'buy_hold', 'QQQ'], ['strategy,SPY,QQQ', 'QQQ', 'QQQ'],
    // Three strategies, one for each, or names that only begin the same way.
    ['QQQ,IWM,BTC', null], ['momentum,QQQ', null], ['strategy,BTC momentum', null], ['QQQ strategy,BTC strategy', null], ['strategy,Diamond', null], ['QQQ', null]];
  for (const [names, market, out = ''] of cases) { const h = names.split(','), s = helperColumns(h); assert.equal(h[marketColumn(h)] ?? null, market, names); assert.equal(h.filter((_, i) => s.has(i)).join(','), out, names); }
  const py = spawnSync('python3', ['-c', 'import json,sys;from compass_verify.__main__ import market,helpers;print(json.dumps([[market(x),",".join(helpers(x))] for x in json.load(sys.stdin)]))'], { cwd: new URL('../clients/python', import.meta.url), input: JSON.stringify(cases.map((c) => c[0].split(','))), encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), cases.map((c) => [c[1], c[2] ?? '']));
  // The same file gets the same answer, whether its benchmark is called SPY or QQQ.
  const d = weekdays(800), a = series(800, 5, 0.0004, 0.008), b = series(800, 6, 0.0003, 0.01), v = (n) => verify({ csv: [`date,strategy,${n}`, ...d.map((x, i) => `${x},${a[i]},${b[i]}`)].join('\n') });
  assert.deepEqual([v('QQQ').verdict, v('QQQ').reasons], [v('SPY').verdict, v('SPY').reasons]);
});

test('a cell that says NaN, NA or null is an empty cell: the same answer, and still counted when it can hide a loss', async () => {
  const { verify } = await import('../verify.js'), { tidy } = await import('../ui/tidy.js'), { spawnSync } = await import('node:child_process');
  const d = weekdays(800), a = series(800, 5, 0.0006, 0.008).map((x) => x.toFixed(6)), b = series(800, 6, 0.0003, 0.01).map((x) => x.toFixed(6));
  const file = (at, word) => ['date,strategy,benchmark', ...d.map((x, i) => `${x},${at.includes(i) ? word : a[i]},${i ? b[i] : word}`)].join('\n');
  const same = (v) => [v.verdict, v.reasons, v.flags, v.stats], words = ['NaN', 'nan', 'NA', 'N/A', '#N/A', 'null', 'NULL', 'None', '<NA>'];
  for (const at of [[0], [0, 400]]) { const blank = verify({ csv: file(at, '') }); assert.ok(blank.stats); for (const w of words) for (const csv of [file(at, w), tidy(file(at, w)).csv]) assert.deepEqual(same(verify({ csv })), same(blank), `${w} at ${at}`); }
  const holes = [0, ...Array.from({ length: 30 }, (_, i) => 100 + i * 20)]; assert.equal(verify({ csv: file(holes, 'NaN') }).verdict.key, 'data'); // leaving out thirty days can hide the losses
  for (const w of ['inf', '-inf', '#DIV/0!', '-', 'oops']) assert.equal(verify({ csv: file([400], w) }).stats, undefined, w); // a fault, or a zero, is for the owner to settle
  const v2 = parseReturnsCsv('date,strategy,v2\n2024-01-02,0.01,NaN\n2024-01-03,0.02,0.01\n2024-01-04,0.01,NaN'); assert.deepEqual(v2.variants[0].r, [0, 0.01, 0]);
  assert.deepEqual(parseReturnsCsv('date,strategy,note\n2024-01-02,0.01,NaN\n2024-01-03,0.02,NaN').variants, []); // nothing in it: not a version
  const py = spawnSync('python3', ['-c', 'import io,json,sys;from compass_verify.__main__ import read;print(json.dumps([int(read(io.StringIO(x))[0].notna().sum()) for x in json.load(sys.stdin)]))'], { cwd: new URL('../clients/python', import.meta.url), input: JSON.stringify(words.map((w) => file([0, 400], w))), encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), words.map(() => 798));
});

test('the same returns in decimals, percent or logs are one version, and the simple ones are judged', async () => {
  const { verify } = await import('../verify.js'), { tidyColumns } = await import('../ui/tidy.js'), { spawnSync } = await import('node:child_process');
  const d = weekdays(600), a = series(600, 5, 0.0006, 0.008), b = series(600, 9, 0.0002, 0.008), f = (x) => x.toFixed(6), file = (head, row) => [`date,${head}`, ...d.map((x, i) => [x, ...row(a[i], b[i])].join(','))].join('\n');
  const pct = (x) => (x * 100).toFixed(2), log = (x) => f(Math.log1p(x)), cases = [
    ['return,return_pct', (x) => [f(x), pct(x)], 'return', 'return_pct', ''], ['return_pct,return', (x) => [pct(x), f(x)], 'return_pct', 'return', ''], ['strategy,in hundreds', (x) => [f(x), (x * 100).toFixed(4)], 'strategy', 'in hundreds', ''],
    ['returns,log_returns', (x) => [f(x), log(x)], 'returns', 'log_returns', ''], ['log_return,simple_return', (x) => [log(x), f(x)], 'simple_return', 'log_return', ''],
    ['log_return,v2,simple_return', (x, y) => [log(x), f(y), f(x)], 'simple_return', 'log_return', 'v2'], ['v1,v1 log,v2,v2 log', (x, y) => [f(x), log(x), f(y), log(y)], 'v1', 'v1 log,v2 log', 'v2'],
    // The same bets twice, or with twice the money, are one try. One with a cost is another.
    ['v1,v2', (x) => [f(x), f(x)], 'v1', 'v2', ''], ['v1,v2', (x) => [f(x), f(x - 0.0002)], 'v1', '', 'v2'], ['v1,v2', (x) => [f(x), f(2 * x)], 'v1', 'v2', '']];
  for (const [head, row, judged, out, left] of cases) {
    const p = parseReturnsCsv(file(head, row)); assert.deepEqual([p.strategy.name, p.ignored.join(), p.variants.map((v) => v.name).join()], [judged, out, left], head);
    assert.equal(tidyColumns(file(head, row))?.items.length ?? 1, 1 + (left ? left.split(',').length : 0), head);
  }
  assert.deepEqual(verify({ csv: file('return,return_pct', cases[0][1]) }).verdict, verify({ csv: file('return', (x) => [f(x)]) }).verdict); // it used to be a false "overfit"
  const py = spawnSync('python3', ['-c', 'import io,json,sys\nfrom compass_verify.__main__ import read\nout=[]\nfor x in json.load(sys.stdin):\n r=read(io.StringIO(x)); out.append([r[0],",".join(r[3].columns) if r[3] is not None else ""])\nprint(json.dumps(out))'], { cwd: new URL('../clients/python', import.meta.url), input: JSON.stringify(cases.map((c) => file(c[0], c[1]))), encoding: 'utf8' });
  if (!/No module named/.test(py.stderr)) assert.deepEqual(JSON.parse(py.stdout || `"${py.stderr.slice(-300)}"`), cases.map((c) => [c[2], c[4]]));
});

test('dates that are not daily, weekly or monthly say what is wrong and what to bring instead', async () => {
  const { spacingText } = await import('../validate.js'), { verify } = await import('../verify.js'), { tidy } = await import('../ui/tidy.js'), { spawnSync } = await import('node:child_process');
  const day = (n) => new Date(Date.UTC(2015, 0, 5 + n)).toISOString().slice(0, 10), every = (n, k = 60) => Array.from({ length: k }, (_, i) => day(i * n)), quarters = Array.from({ length: 48 }, (_, i) => `${2010 + (i >> 2)}-${['03-31', '06-30', '09-30', '12-31'][i % 4]}`);
  const traded = Array.from({ length: 200 }, (_, i) => i).reduce((all, i) => [...all, all.at(-1) + [1, 4, 3, 8, 2][i % 5]], [0]).map(day);
  const cases = [[quarters, /three months apart.*Export daily, weekly or monthly/], [Array.from({ length: 30 }, (_, i) => `${1990 + i}-12-31`), /a year apart/], [every(14), /about 14 days apart/], [every(180), /about 180 days apart, which is too far/], [traded, /irregular: usually \d days apart.*profit in money.*return of 0/]];
  for (const [dates, says] of cases) { const text = spacingText(dates); assert.match(text, says); assert.doesNotMatch(text, /median|NaN|undefined/); assert.deepEqual(verify({ csv: ['date,returns', ...dates.map((x, i) => `${x},${(i % 7) / 1000 - 0.002}`)].join('\n') }).reasons, [text]); }
  const years = ['year,returns', ...Array.from({ length: 30 }, (_, i) => `${1990 + i},0.0${1 + i % 8}`)].join('\n'); assert.match(verify({ csv: tidy(years).csv }).reasons.join(), /a year apart/);
  const py = spawnSync('python3', ['-c', 'import json,sys;import pandas as pd;from compass_verify.core import _spacing_text;print(json.dumps([_spacing_text(pd.DatetimeIndex(x)) for x in json.load(sys.stdin)]))'], { cwd: new URL('../clients/python', import.meta.url), input: JSON.stringify(cases.map((c) => c[0])), encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), cases.map((c) => spacingText(c[0])));
});

test('returns that never change are refused whatever the figure, not given an enormous Sharpe', () => {
  const d = Array.from({ length: 700 }, (_, i) => new Date(Date.UTC(2015, 0, 5 + i)).toISOString().slice(0, 10));
  for (const c of [0, 0.0004, 0.0001, 0.0833, -0.01]) assert.deepEqual(checkSeries(d, d.map(() => c)).errors, ['Every return is the same, so there is nothing to test.'], String(c));
  assert.deepEqual(checkSeries(d, d.map((_, i) => 0.0004 + (i % 2) * 1e-6)).errors, []); // very steady is not the same as constant
});

test('the likely range misses the truth about 5% of the time, on short records too', async () => {
  const { honestRange } = await import('../validate.js'), { blockBootstrap } = await import('../stats.js'), { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(2718), mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
  for (const [n, block] of [[18, 3], [36, 3], [302, 20]]) {
    let plain = 0, wide = 0; const runs = 2500;
    for (let i = 0; i < runs; i++) {
      const x = Array.from({ length: n }, () => gauss(g)), ci = blockBootstrap([x], mean, { seed: 11, block }), w = honestRange(ci, mean(x), n / block);
      if (ci.lo > 0 || ci.hi < 0) plain++; if (w.lo > 0 || w.hi < 0) wide++;
      assert.ok(w.lo < ci.lo && w.hi > ci.hi);
    }
    assert.ok(wide / runs < 0.075 && wide < plain, `${n}: ${plain / runs} -> ${wide / runs}`);
  }
  const long = honestRange({ lo: -1, hi: 1 }, 0, 500); assert.ok(long.hi < 1.005, 'a long record is hardly changed');
});

test('running totals beside the returns are not versions, and two running totals are a strategy and its market', async () => {
  const { tidy, tidyColumns } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const d = weekdays(500), r = series(500, 11, 0.0006, 0.008), m = series(500, 12, 0.0003, 0.01), grow = (x) => { let v = 1; return x.map((y) => (v *= 1 + y)); }, close = (a, b) => { assert.equal(a.length, b.length); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9)); };
  const want = verify({ csv: csv(d, { strategy: r, SPY: m }) }), four = csv(d, { market_return: m, strategy_return: r, cumulative_market: grow(m), cumulative_strategy: grow(r) });
  for (const t of [four, tidy(four).csv]) { const p = parseReturnsCsv(t); assert.equal(p.variants.length, 0); assert.equal(p.strategy.name, 'strategy_return'); assert.equal(p.benchmark.name, 'market_return'); assert.equal(verify({ csv: t }).verdict.key, want.verdict.key); }
  assert.equal(tidyColumns(four), null); // one strategy, so nothing to choose between
  for (const less of [0, 1]) for (const order of [['cumulative_market', 'cumulative_strategy'], ['cumulative_strategy', 'cumulative_market']]) {
    const t = csv(d, Object.fromEntries(order.map((n) => [n, grow(/market/.test(n) ? m : r).map((x) => x - less)]))), p = parseReturnsCsv(tidy(t).csv);
    assert.equal(p.strategy.name, 'cumulative_strategy'); assert.equal(p.benchmark.name, 'cumulative_market'); close(p.strategy.r.slice(1), r.slice(-p.strategy.r.length + 1)); close(p.benchmark.r.slice(1), m.slice(-p.benchmark.r.length + 1));
  }
  const sets = [['cumulative_market', 'cumulative_strategy'], ['returns', 'strategy', 'cum_market'], ['strategy_return', 'market_cumulative_returns'], ['cumulative_market'], ['Total Market', 'rule']], bench = ['cumulative_market', 'returns', 'market_cumulative_returns', null, null];
  const { marketColumn, helperColumns } = await import('../validate.js'); assert.deepEqual(sets.map((x) => x[marketColumn(x)] ?? null), bench);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import market,helpers\nprint(json.dumps([[market(x),helpers(x)] for x in json.loads(sys.argv[1])]))', JSON.stringify([...sets, four.split('\n')[0].split(',').slice(1)])], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), [...sets, four.split('\n')[0].split(',').slice(1)].map((x) => [x[marketColumn(x)] ?? null, x.filter((_, i) => helperColumns(x).has(i))]));
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/); // skipped where pandas is not installed
});

test('hours survive the night the clocks go back, and a few blank hours are not whole missing days', async () => {
  const { tidy } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), r = series(24 * 400, 13, 0.0001, 0.003), at = Date.UTC(2021, 5, 1, 4), back = Date.UTC(2021, 10, 7, 6), on = Date.UTC(2022, 2, 13, 7);
  const local = r.map((_, i) => { const t = at + i * 36e5, summer = t < back || t >= on; return new Date(t - (summer ? 4 : 5) * 36e5).toISOString().slice(0, 19).replace('T', ' '); });
  const text = csv(local, { strategy: r }); for (const t of [text, tidy(text).csv]) { const p = parseReturnsCsv(t); assert.equal(p.intraday, r.length); assert.equal(new Set(p.dates).size, p.dates.length); }
  const twice = text.split('\n'); twice.splice(100, 0, twice[99]); 
  const at99 = local[98].slice(0, 16), wrong = local.slice(); [wrong[200], wrong[201]] = [wrong[201], wrong[200]];
  for (const t of [twice.join('\n'), tidy(twice.join('\n')).csv]) assert.ok(verify({ csv: t }).reasons.join(' ').startsWith(`${at99} has more than one row`)); // any other repeated row is a fault, and is named
  for (const t of [csv(wrong, { strategy: r })].flatMap((x) => [x, tidy(x).csv])) assert.match(verify({ csv: t }).reasons.join(' '), new RegExp(`^${local[200].slice(0, 16)} comes after a later time`));
  const two = csv(local.slice(0, 2400).flatMap((x) => [x, x]), { strategy: r.slice(0, 4800) }); assert.match(verify({ csv: two }).reasons.join(' '), /each stock or strategy a column of its own/);
  const holes = verify({ csv: csv(local, { strategy: r.map((x, i) => (i % 300 === 5 ? '' : x)) }) }), f = holes.flags.find((x) => x.id === 'blanks');
  assert.equal(f.level, 'warning'); assert.match(f.text, /^3\d rows have no figure/);
});

test('several rows a day are combined into daily returns, and a repeated day without times is explained', async () => {
  const { tidy, tidyColumns } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const d = weekdays(300), h = [9, 11, 13, 15], r = series(1200, 8, 0.0002, 0.005), m = series(1200, 9, 0.0001, 0.005);
  const join4 = (x) => d.map((_, i) => x.slice(i * 4, i * 4 + 4).reduce((g, y) => g * (1 + y), 1) - 1), close = (a, b) => { assert.equal(a.length, b.length); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9)); };
  const stamps = d.flatMap((x) => h.map((k) => [x, k])), two = (k) => String(k).padStart(2, '0'), want = verify({ csv: csv(d, { strategy: join4(r), SPY: join4(m) }) });
  const write = { space: ([x, k]) => `${x} ${two(k)}:30:00`, iso: ([x, k]) => `${x}T${two(k)}:30:00Z`, us: ([x, k]) => `${x.slice(5, 7)}/${x.slice(8)}/${x.slice(0, 4)} ${k % 12 || 12}:30 ${k < 12 ? 'AM' : 'PM'}` };
  const files = Object.values(write).map((w) => csv(stamps.map(w), { strategy: r, SPY: m }));
  files.push(['Date,Time,strategy,SPY', ...stamps.map(([x, k], i) => `${x},${two(k)}:30,${r[i]},${m[i]}`)].join('\n'));
  for (const f of files) for (const t of [f, tidy(f).csv]) {
    const p = parseReturnsCsv(t), v = verify({ csv: t }); assert.equal(p.intraday, 1200); assert.deepEqual(p.dates, d); close(p.strategy.r, join4(r)); close(p.benchmark.r, join4(m));
    assert.equal(v.intraday, 1200); assert.equal(v.meta.frequency, 'daily'); assert.equal(v.verdict.key, want.verdict.key); assert.ok(Math.abs(v.stats.reportedSharpe - want.stats.reportedSharpe) < 1e-6);
  }
  const [head, ...rows] = files[0].split('\n'); close(parseReturnsCsv(tidy([head, ...rows.reverse()].join('\n')).csv).strategy.r, join4(r)); // newest first
  let b = 1e5; const bal = parseReturnsCsv(csv(stamps.map(write.space), { equity: r.map((x) => (b *= 1 + x)) })); // a balance starts at its first row
  close(bal.strategy.r.slice(1), join4(r).slice(1)); assert.equal(bal.dates.length, 300);
  for (const x of tidyColumns(csv(stamps.map(write.us), { 'rule A': r, 'rule B': m })).items) assert.equal(parseReturnsCsv(x.csv).dates.length, 300);
  assert.equal(parseReturnsCsv(csv(d.map((x) => `${x} 16:00`), { strategy: join4(r) })).intraday, null); // one row a day, as before
  for (const f of [csv(d.flatMap((x) => [x, x]), { strategy: r.slice(0, 600) }), csv(d.flatMap((x) => [`${x} 16:00`, `${x} 16:00`]), { strategy: r.slice(0, 600) })]) for (const t of [f, tidy(f).csv]) assert.match(verify({ csv: t }).reasons.join(' '), new RegExp(`${d[0]} has more than one row`));
  const dir = mkdtempSync(join(tmpdir(), 'hours-'));
  for (const f of files) {
    const path = join(dir, 'f.csv'); writeFileSync(path, f);
    const py = spawnSync('python3', ['-W', 'ignore', '-c', 'import json,sys\nfrom compass_verify.__main__ import read\nx=read(sys.argv[1])\nprint(json.dumps([list(map(float,x[1])),list(map(float,x[2]))]))', path], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
    if (py.status === 0) { const [s, k] = JSON.parse(py.stdout); close(s, join4(r)); close(k, join4(m)); } // skipped where pandas is not installed
    else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
  }
  rmSync(dir, { recursive: true });
});

test('months without a day are read as the end of each month', async () => {
  const { monthEnd } = await import('../validate.js'), { tidy } = await import('../ui/tidy.js'), { verify } = await import('../verify.js');
  for (const s of ['2020-02', '2020/2', '202002', '02/2020', 'Feb 2020', 'February 2020', 'FEB-2020', '"Feb. 2020"']) assert.equal(monthEnd(s), '2020-02-29', s);
  for (const s of ['2020-13', 'Feb-20', '2020', '2020-02-03', 'Mayor 2020', '', 'Total']) assert.equal(monthEnd(s), null, s);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], r = series(60, 4, 0.01, 0.03);
  const ym = r.map((_, i) => [2018 + Math.floor(i / 12), i % 12]), ends = ym.map(([y, m]) => new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10));
  const same = verify({ csv: csv(ends, { strategy: r }) }); assert.equal(same.meta.frequency, 'monthly');
  for (const write of [([y, m]) => `${y}-${String(m + 1).padStart(2, '0')}`, ([y, m]) => `${names[m]} ${y}`, ([y, m]) => `${y}${String(m + 1).padStart(2, '0')}`]) {
    const text = csv(ym.map(write), { strategy: r });
    for (const t of [text, tidy(text).csv, tidy(text.split('\n').slice(1).join('\n')).csv]) {
      const p = parseReturnsCsv(t), v = verify({ csv: t });
      assert.deepEqual(p.dates, ends); assert.deepEqual(p.strategy.r, r); assert.equal(v.verdict.key, same.verdict.key); assert.equal(v.stats.reportedSharpe, same.stats.reportedSharpe);
    }
  }
  const gap = csv(ym.map(([y, m]) => `${names[m]} ${y}`), { strategy: r }).split('\n'); gap.splice(20, 3);
  assert.ok(verify({ csv: gap.join('\n') }).flags.some((f) => f.id === 'missing-rows'), 'absent months are still noticed');
  assert.throws(() => parseReturnsCsv('date,strategy\n2020-01,0.01\n2020-02-15,0.02\n2020-03,0.01'), /is not a date/); // a mix is not guessed at
});

test('a cumulative return is a running total, never judged as daily returns, and the Python client agrees', async () => {
  const { tidy } = await import('../ui/tidy.js'), { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const d = weekdays(400), r = series(400, 9, 0.0006, 0.008); let v = 1; const worth = r.map((x) => (v *= 1 + x));
  const cases = [
    { cumulative_return: worth.map((x) => x - 1) }, { 'Cumulative Return %': worth.map((x) => (x - 1) * 100) }, { cum_returns: worth }, { 'Cumulative Strategy Returns (%)': worth.map((x) => x * 100) },
    // With the strategy's own name, "pct" for "%", or as a running profit in percent.
    ...['alpha cumulative return', 'Gold_trend_cum_returns', 'Cumulative Return - Alpha', 'alpha cumret'].map((n) => ({ [n]: worth.map((x) => x - 1) })),
    ...['alpha cumulative return %', 'Cumulative return pct', 'cum pnl %', 'Cumulative P&L (%)', 'Cum. Profit %', 'Alpha cumulative net profit %'].map((n) => ({ [n]: worth.map((x) => (x - 1) * 100) })),
  ];
  const dir = mkdtempSync(join(tmpdir(), 'cum-')), close = (a, b, why) => { assert.equal(a.length, b.length, why); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, why)); };
  const files = cases.map((cols, i) => { const f = join(dir, `${i}.csv`); writeFileSync(f, csv(d, cols)); return f; });
  cases.forEach((cols) => { for (const text of [csv(d, cols), tidy(csv(d, cols)).csv]) { const p = parseReturnsCsv(text); assert.equal(p.strategy.running, true); close(p.strategy.r, r.slice(1), Object.keys(cols)[0]); } });
  // A total that has more than doubled is all positive and mostly over 0.5, but it still starts from nothing.
  const big = r.map((x) => x + 0.004); let w = 1; const total = big.map((x) => (w *= 1 + x) - 1); assert.ok(total.at(-1) > 2);
  close(parseReturnsCsv(csv(d, { cumulative_return: total })).strategy.r, big.slice(1), 'large gain');
  // Beside daily returns it is only a working column; "total return" can be one day's, dividends included, so it is not touched.
  assert.deepEqual(parseReturnsCsv(csv(d, { returns: r, cumulative_return: total })).strategy.r, r);
  for (const n of ['total return', 'Cumulus return', 'document return', 'Accumulator', 'cum pnl']) assert.deepEqual(parseReturnsCsv(csv(d, { [n]: r })).strategy.r, r, n);
  const rep = verify({ csv: csv(d, cases[0]) }); assert.equal(rep.running, true); assert.ok(Math.abs(rep.stats.reportedSharpe) < 5);
  assert.match(formatReport(evidenceReport(parseReturnsCsv(csv(d, cases[0])))), /is a running total/);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import read\nprint(json.dumps([list(map(float, read(f)[1])) for f in sys.argv[1:]]))', ...files], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  if (py.status === 0) JSON.parse(py.stdout).forEach((x, i) => close(x, r.slice(1), `Python ${i}`)); // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
});

test('bare returns beside a strategy column are the market, not the strategy, and the Python client agrees', async () => {
  const { tidy, tidyColumns } = await import('../ui/tidy.js'), { publicSummary, verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  // columns => judged, benchmark, versions, not used
  const cases = [
    ['returns,strategy', 'strategy', 'returns', '', ''], ['strategy,returns', 'strategy', 'returns', '', ''], ['close,Returns,position,Strategy', 'Strategy', 'Returns', '', 'close,position'],
    ['log_returns,strategy_returns', 'strategy_returns', 'log_returns', '', ''], ['returns,strategy,benchmark', 'strategy', 'benchmark', '', 'returns'], ['returns,strategy,v1', 'strategy', 'returns', 'v1', ''],
    ['market_returns,strategy_returns', 'strategy_returns', 'market_returns', '', ''], ['ret,SPY_return', 'ret', 'SPY_return', '', ''],
    // Left alone: no column says it is the strategy, or the name only starts like a market's.
    ['returns,version_2', 'returns', null, 'version_2', ''], ['strategy,v1', 'strategy', null, 'v1', ''], ['market_neutral,v1', 'market_neutral', null, 'v1', ''], ['spy_momentum,v1', 'spy_momentum', null, 'v1', ''],
  ];
  const d = weekdays(300), dir = mkdtempSync(join(tmpdir(), 'cols-'));
  const files = cases.map(([names], i) => {
    const cols = Object.fromEntries(names.split(',').map((n, k) => [n, series(300, 3 + k, 0.0005, 0.01).map((x, j) => (n === 'close' ? 100 + j / 10 : x))]));
    const text = csv(d, cols), file = join(dir, `${i}.csv`); writeFileSync(file, text); return { text, file, cols };
  });
  cases.forEach(([names, judged, bench, versions, unused], i) => {
    for (const text of [files[i].text, tidy(files[i].text).csv]) {
      const p = parseReturnsCsv(text);
      assert.deepEqual([p.strategy.name, p.benchmark?.name ?? null, p.variants.map((v) => v.name).join(), p.ignored.join()], [judged, bench, versions, unused], names);
      assert.deepEqual(p.strategy.r, files[i].cols[judged], names);
    }
  });
  assert.equal(tidyColumns(files[0].text), null); // one strategy, so there is nothing to choose between
  for (const { csv: one } of tidyColumns(files[5].text).items) assert.match(parseReturnsCsv(one).benchmark.name, /returns/); // each strategy keeps the market beside it
  assert.equal(verify({ csv: files[0].text }).market, 'returns');
  assert.match(formatReport(evidenceReport(parseReturnsCsv(files[0].text))), /"returns" was read as the market's own returns/);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import read\nout=[]\nfor f in sys.argv[1:]:\n    n,s,b,v,_=read(f)\n    out.append([n,None if b is None else b.name,"" if v is None else ",".join(v.columns)])\nprint(json.dumps(out))', ...files.map((f) => f.file)], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), cases.map((c) => c.slice(1, 4))); // skipped where pandas is not installed
});

test('the API reads figures as people write them, exactly as the page does', async () => {
  const { verify } = await import('../verify.js'), { tidyFile } = await import('../ui/bare.js'), d = weekdays(400), r = series(400, 5, 0.0006, 0.01).map((x) => +x.toFixed(6));
  let e = 90000; const eq = r.map((x) => +(e *= 1 + x).toFixed(2)), us = (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2 }), de = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: 2 });
  const file = (head, f, by = ',') => [head, ...d.map((x, i) => `${x}${by}${f(i)}`)].join('\n'), neg = (x, f) => (x < 0 ? `(${f(-x)})` : f(x)), pc = (x) => +(x * 100).toFixed(4);
  const bal = file('date,equity', (i) => eq[i]), ret = file('date,return', (i) => r[i]), pct = file('date,return (%)', (i) => pc(r[i]));
  for (const [text, same] of [
    [file('date,equity', (i) => `"$${us(eq[i])}"`), bal], [file('date;equity', (i) => `${de(eq[i])} €`, ';'), bal], [file('date\tequity', (i) => `£${us(eq[i])}`, '\t'), bal],
    [file('date,return', (i) => neg(r[i], String)), ret], [file('date;return', (i) => String(r[i]).replace('.', ','), ';'), ret], [file('date,return', (i) => String(r[i]).replace('-', '−')), ret],
    [file('date,return', (i) => `${pc(r[i])} %`), pct], [file('date,return', (i) => neg(pc(r[i]), (x) => `${x}%`)), pct], [file('date;return', (i) => `${String(pc(r[i])).replace('.', ',')}%`, ';'), pct],
  ]) {
    const api = parseReturnsCsv(text), page = parseReturnsCsv(tidyFile(text).csv), plain = parseReturnsCsv(same), row = text.split('\n')[2];
    for (const p of /%\)/.test(text) ? [api] : [api, page]) { assert.deepEqual(p.dates, plain.dates, row); // "(1.2%)" on the page: pull request 131
      p.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - plain.strategy.r[i]) < 1e-9, row)); }
    assert.equal(verify({ csv: text }).verdict.key, verify({ csv: same }).verdict.key, row);
  }
  assert.throws(() => parseReturnsCsv(file('date,return', (i) => (i === 9 ? 'soon' : r[i]))), /"soon", which is not a number/);
});

test('a file with the newest day first is turned around, a shuffled one is refused', async () => {
  const { verify } = await import('../verify.js'), d = weekdays(400), r = series(400, 5, 0.0006, 0.01), b = series(400, 9, 0.0002, 0.009); let e = 10000;
  const eq = r.map((x) => +(e *= 1 + x).toFixed(2)), excel = (x) => Date.parse(x) / 864e5 + 25569;
  for (const [head, row] of [['date,return,SPY', (x, i) => [x, r[i], b[i]]], ['date,equity', (x, i) => [x, eq[i]]], ['date,return,v2', (x, i) => [x, r[i], i % 7 ? b[i] : '']], ['date,return', (x, i) => [excel(x), r[i]]]]) {
    const rows = d.map((x, i) => row(x, i).join(',')), up = [head, ...rows].join('\n'), down = [head, ...[...rows].reverse()].join('\n');
    assert.deepEqual(parseReturnsCsv(down), parseReturnsCsv(up)); assert.deepEqual(verify({ csv: down }), verify({ csv: up }));
  }
  const mixed = d.map((x, i) => `${x},${r[i]}`).reverse(); [mixed[3], mixed[4]] = [mixed[4], mixed[3]];
  assert.equal(verify({ csv: ['date,return', ...mixed].join('\n') }).verdict.key, 'data');
});

test('a comma inside quotes belongs to the name or the figure', async () => {
  const { verify } = await import('../verify.js'), d = weekdays(400), r = series(400, 5, 0.0006, 0.01), b = series(400, 9, 0.0002, 0.009);
  const file = (head, row, by = ',') => [head, ...d.map((x, i) => row(x, i).join(by))].join('\n'), plain = verify({ csv: file('date,rule,SPY', (x, i) => [x, r[i], b[i]]) });
  for (const [by, head] of [[',', '"date","my, rule","SPY"'], [';', 'date;"my, own, rule";SPY'], ['\t', 'date\tmy, rule\tSPY']]) {
    const text = file(head, (x, i) => (by === ',' ? [`"${x}"`, `"${r[i]}"`, `"${b[i]}"`] : [x, r[i], b[i]]), by), p = parseReturnsCsv(text), rep = verify({ csv: text });
    assert.match(p.strategy.name, /^my, (own, )?rule$/); assert.equal(p.benchmark.name, 'SPY'); assert.deepEqual([p.strategy.r, p.variants], [r, []]); assert.deepEqual([rep.verdict.key, rep.score.score], [plain.verdict.key, plain.score.score]);
  }
  // Balances with thousands marks, a benchmark after them.
  let e = 1000; const eq = r.map((x) => +(e *= 1 + x).toFixed(2)), bal = file('date,equity,SPY', (x, i) => [x, `"${eq[i].toLocaleString('en-US')}"`, b[i]]), same = file('date,equity,SPY', (x, i) => [x, eq[i], b[i]]);
  assert.ok(eq.some((x) => x < 1000) && eq.some((x) => x >= 1000)); assert.deepEqual(parseReturnsCsv(bal), parseReturnsCsv(same));
});

test('Excel day numbers and Unix times are dates in the API too, and a price is not', async () => {
  const { verify } = await import('../verify.js'), { tidy } = await import('../ui/tidy.js');
  const d = weekdays(400), r = series(400, 5, 0.0006, 0.01), ms = (x) => Date.parse(x), file = (head, day) => [`${head},return`, ...d.map((x, i) => `${day(x)},${r[i]}`)].join('\n');
  const plain = verify({ csv: file('date', (x) => x) }), excel = (x) => ms(x) / 864e5 + 25569;
  for (const [head, day] of [['date', excel], ['Date', (x) => excel(x) + 0.5], ['', excel], ['date', (x) => `"${excel(x)}"`], ['time', (x) => ms(x) / 1000], ['time', (x) => ms(x)], ['anything', (x) => ms(x) / 1000]]) {
    const text = file(head, day), p = parseReturnsCsv(text); assert.deepEqual(p.dates, d, `${head} ${day(d[0])}`); assert.deepEqual(parseReturnsCsv(tidy(text).csv).dates, d);
    const rep = verify({ csv: text }); assert.equal(rep.verdict.key, plain.verdict.key); assert.equal(rep.score.score, plain.score.score);
  }
  // Hours in Unix time are put together by day.
  const hours = parseReturnsCsv(['time,return', ...d.flatMap((x, i) => [[ms(x) / 1000 + 36000, r[i]], [ms(x) / 1000 + 54000, 0]].map((c) => c.join(',')))].join('\n')); assert.deepEqual(hours.dates, d); assert.equal(hours.intraday, 800);
  // The same figures under another name, or with one cell that is something else, are not taken for dates.
  assert.throws(() => parseReturnsCsv(file('close', excel)), /is not a date/); assert.throws(() => parseReturnsCsv(file('date', (x) => (x === d[9] ? 'total' : excel(x)))), /is not a date/);
});

test('indicators, flags and settings are told from returns by their figures, and the Python client agrees', async () => {
  const { tidyColumns } = await import('../ui/tidy.js'), { spawnSync } = await import('node:child_process'), { writeFileSync, mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const N = 300, d = weekdays(N), r = series(N, 3, 0.0005, 0.01), z = series(N, 9, 0, 1), wave = r.map((_, i) => 100 + 10 * Math.sin(i / 40)), v2 = r.map((x, i) => 0.7 * x + 0.007 * z[i]), grow = (x) => x.reduce((a, y) => [...a, a.at(-1) * (1 + y)], [1000]).slice(1), eq = grow(r);
  const cases = [
    [{ sma_50: wave, rsi_14: z.map((x) => 50 + 9 * x), strategy_return: r }, 'strategy_return', '', 'sma_50,rsi_14'], [{ buy_flag: z.map(Math.sign), returns: r }, 'returns', '', 'buy_flag'], [{ returns: r, macd: z.map((x) => 1.4 * x), threshold: r.map(() => 0.02) }, 'returns', '', 'macd,threshold'],
    [{ equity: eq, cash: eq.map((x) => x * 0.3), holdings: eq.map((x) => x * 0.7) }, 'equity', '', 'cash,holdings'], [{ 'my idea': r, stop: r.map(() => 0.05) }, 'my idea', '', 'stop'],
    // The same strategy at another size is one try, in any unit; one with a cost, a delay or the other side of the trade is not the same.
    [{ returns: r, returns_2x: r.map((x) => 2 * x), v2, v2_half: v2.map((x) => x / 2) }, 'returns', 'v2', 'returns_2x,v2_half', 'returns,returns_2x,v2,v2_half'], [{ base: r.map((x) => +x.toFixed(4)), 'base %': r.map((x) => (100 * x).toFixed(2)), copy: r }, 'base', '', 'base %,copy'],
    [{ base: r, costly: r.map((x) => x - 0.0004), late: [0, ...r.slice(0, -1)], inverse: r.map((x) => -x), filtered: r.map((x, i) => (i % 25 ? x : 0)) }, 'base', 'costly,late,inverse,filtered', ''],
    // Real versions stay, in returns or as balances, and so do asset classes that share a name with part of an account.
    [{ base: r, v2 }, 'base', 'v2', ''], [{ returns: r, v2 }, 'returns', 'v2', ''], [{ returns: r, 'v2 equity': grow(v2) }, 'returns', 'v2 equity', ''], [{ returns: r, 'copy equity': eq }, 'returns', '', 'copy equity', 'returns,copy equity'], [{ equity: r, cash: v2 }, 'equity', 'cash', ''], [{ 'A': eq, 'B': wave }, 'A', 'B', ''],
  ];
  for (const [cols, judged, versions, ignored, listed = versions ? `${judged},${versions}` : ''] of cases) {
    const p = parseReturnsCsv(csv(d, cols)); assert.deepEqual([p.strategy.name, p.variants.map((v) => v.name).join(), p.ignored.join()], [judged, versions, ignored], Object.keys(cols).join());
    assert.equal(tidyColumns(csv(d, cols))?.names.join() ?? '', listed, 'nor offered as strategies of their own');
  }
  assert.equal(parseReturnsCsv(csv(d.slice(0, 10), { returns: r.slice(0, 10), v2: r.slice(0, 10).map(() => 0.1) })).variants.length, 1, 'a few rows prove nothing');
  const dir = mkdtempSync(join(tmpdir(), 'cols-')); cases.forEach(([c], i) => writeFileSync(join(dir, `${i}.csv`), csv(d, c)));
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import read\nout=[]\nfor i in range(int(sys.argv[2])):\n    s,_,_,v,_=read(f"{sys.argv[1]}/{i}.csv"); out.append([s, "" if v is None else ",".join(v.columns)])\nprint(json.dumps(out))', dir, String(cases.length)], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  rmSync(dir, { recursive: true });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), cases.map((c) => [c[1], c[2]])); // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
});

test('working columns are neither judged nor counted as versions tried, and the Python client agrees', async () => {
  const { helperColumns } = await import('../validate.js'), { tidy, tidyColumns } = await import('../ui/tidy.js'), { spawnSync } = await import('node:child_process');
  const cases = [
    ['close,returns', 'close'], ['drawdown,returns', 'drawdown'], ['Open,High,Low,Close,Volume,Strategy Return', 'Open,High,Low,Close,Volume'], ['position,signal,my rule', 'position,signal'],
    ['returns,equity', 'equity'], ['returns,cum_returns,Drawdown (%)', 'cum_returns,Drawdown (%)'], ['Adj Close,SPY,ret', 'Adj Close'],
    // The same result before and after costs: only what was kept is judged.
    ['gross_return,net_return', 'gross_return'], ['Net,Gross,SPY', 'Gross'], ['strategy_gross,strategy', 'strategy_gross'], ['Return before costs (%),Return after costs (%)', 'Return before costs (%)'], ['v1 gross,v1 net,v2 gross,v2 net', 'v1 gross,v2 gross'],
    ['gross_return', ''], ['gross_return,strategy', 'gross_return'], ['gross A,net B', ''],
    // Buy and hold is the benchmark, or not used when one is named. It is never a version.
    ['strategy,buy_and_hold', ''], ['strategy,buy_and_hold,SPY', 'buy_and_hold'], ['buy_and_hold,returns,strategy', 'returns'], ['strategy,Buy & Hold,S&P 500', 'S&P 500'], ['buy_and_hold,close', 'close'],
    // What backtesters write beside the result: indicators, cash, counts, costs, the profit in money, rolling figures.
    ['rsi,close,strategy_returns', 'rsi,close'], ['sma_20,sma_50,close,position,returns', 'sma_20,sma_50,close,position'], ['returns,MACD,MACD Signal,Upper Band', 'MACD,MACD Signal,Upper Band'], ['cash,equity', ''], ['ending_cash,equity', 'ending_cash'],
    ['num_trades,returns', 'num_trades'], ['returns,rolling_sharpe,Volatility', 'rolling_sharpe,Volatility'], ['daily_pnl,equity', 'daily_pnl'], ['ending_cash,ending_value,returns,pnl', 'ending_cash,ending_value,pnl'],
    ['starting_value,ending_value', 'starting_value'], ['returns,transaction_costs,max_drawdown', 'transaction_costs,max_drawdown'],
    // The lead over the benchmark, wherever it stands. On its own it is the result, and Alpha can be the name of a strategy.
    ['excess_return,returns,benchmark', 'excess_return'], ['returns,benchmark_returns,alpha,beta', 'alpha,beta'], ['strategy,market,strategy_minus_market', 'strategy_minus_market'], ['Strategy,SPY,Outperformance', 'Outperformance'], ['portfolio_return,Active Return', 'Active Return'],
    ['excess_returns', ''], ['excess_returns,benchmark', ''], ['Alpha,Beta,Gamma', ''], ['momentum_returns,Alpha', ''], ['returns,Relative strength,alpha_returns', ''],
    // The same words as the names of strategies, or with nothing else to judge.
    ['RSI,MACD,SMA 50', ''], ['my rule,RSI,MACD', ''], ['Cash secured puts,Volatility targeting', ''], ['Trade war,Win rate booster', ''], ['daily_pnl', ''], ['cash', ''], ['Momentum,Long value,Volatility', ''],
    // The pandas tutorial: running totals beside the returns, and what is left when only the totals are there.
    ['market_return,strategy_return,cumulative_market,cumulative_strategy', 'cumulative_market,cumulative_strategy'], ['returns,strategy,cum_market,cum_strategy', 'cum_market,cum_strategy'],
    ['strategy_return,cumulative_market', ''], ['cumulative_market,cumulative_strategy', ''], ['cumulative_strategy', ''], ['cum_returns,buy_and_hold', ''], ['Cumulative Strategy Returns,Cumulative Market Returns', ''],
    // Left alone: nothing else to judge, risk levels, real strategy names, and an account beside other strategies.
    ['close', ''], ['close,SPY', ''], ['equity', ''], ['equity,drawdown', 'drawdown'], ['low,medium,high', ''], ['Position trading,Signal A', ''], ['equity,bonds', ''], ['strategy,v1,v2', ''],
    // What a strategy is compared with, or costs, is no version of it.
    ['Portfolio Return,Benchmark Return,Excess Return', 'Excess Return'], ['Return,Risk Free,Alpha', 'Risk Free,Alpha'], ['returns,rolling_sharpe,fees,trades', 'rolling_sharpe,fees,trades'], ['Fund,SPY,Active return,T-bill rate', 'Active return,T-bill rate'],
    // Before costs beside after costs, and two halves beside their sum.
    ['Gross Return,Net Return', 'Gross Return'], ['Return (gross),Return (net)', 'Return (gross)'], ['returns_before_costs,returns', 'returns_before_costs'], ['v1 gross,v1 net,v2 gross,v2 net', 'v1 gross,v2 gross'], ['Long,Short,Total', 'Long,Short'], ['Long return,Short return,Total return', 'Long return,Short return'], ['long,short,returns,total_return', 'long,short'],
    // Left alone: names of strategies, and results with nothing better beside them.
    ['alpha,beta,gamma', ''], ['Long,Short', ''], ['Gross return', ''], ['Gross,SPY', ''], ['SPY,Excess Return', ''], ['Long volatility,Short volatility,Total', ''], ['Net momentum,Value', ''],
  ];
  for (const [names, out] of cases) { const h = names.split(','), s = helperColumns(h); assert.equal(h.filter((_, i) => s.has(i)).join(','), out, names); }
  const d = weekdays(300), r = series(300, 3, 0.0005, 0.01), price = r.map((_, i) => 100 + i / 10);
  const file = csv(d, { close: price, drawdown: r.map((x) => -Math.abs(x)), returns: r });
  for (const text of [file, tidy(file).csv]) {
    const p = parseReturnsCsv(text);
    assert.equal(p.strategy.name, 'returns'); assert.deepEqual(p.variants, []); assert.deepEqual(p.ignored, ['close', 'drawdown']); assert.deepEqual(p.strategy.r, r);
  }
  // The same returns get the same answer whatever stands beside them.
  const only = evidenceReport(parseReturnsCsv(csv(d, { returns: r })));
  for (const beside of [{ 'Risk Free': r.map(() => 0.0001), returns: r, Alpha: r.map((x) => x - 0.0001) }, { 'Gross Return': r.map((x) => x + 0.0002), 'Net Return': r }, { Long: r.map((x) => x * 0.6), Short: r.map((x) => x * 0.4), Total: r }]) {
    const p = parseReturnsCsv(csv(d, beside)), rep = evidenceReport(p); assert.deepEqual(p.strategy.r, r); assert.deepEqual(p.variants, []); assert.equal(rep.stats.trials, 1); assert.equal(rep.stats.dsr, only.stats.dsr);
  }
  assert.equal(tidyColumns(file), null); // one strategy, so there is nothing to choose between
  assert.match(formatReport(evidenceReport(parseReturnsCsv(file))), /Judged "returns"\. Not used: "close", "drawdown"/);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import helpers\nprint(json.dumps([",".join(helpers(c.split(","))) for c in json.loads(sys.argv[1])]))', JSON.stringify(cases.map((c) => c[0]))], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  if (py.status === 0) assert.deepEqual(JSON.parse(py.stdout), cases.map((c) => c[1])); // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
});

test('a running profit in money gives the same result as the daily profits it adds up', () => {
  const d = weekdays(300), g = series(300, 5, 0.0006, 0.008).map((x) => Math.round(x * 1e7) / 100); let c = 0; const sum = g.map((x) => Math.round((c += x) * 100) / 100);
  const want = parseReturnsCsv(csv(d, { pnl: g })), same = (p, w = want.strategy.r) => { assert.equal(p.strategy.r.length, w.length); p.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - w[i]) < 2e-7)); };
  for (const n of ['cumulative pnl', 'Cum. Profit', 'Cumulative P&L ($)', 'cum_net_profit_usd', 'Running P&L']) { const p = parseReturnsCsv(csv(d, { [n]: sum })); same(p); assert.match(p.fromTrades.costNote, /is a running total/); }
  const [head, ...rows] = csv(d, { 'cumulative pnl': sum }).trim().split('\n'); same(parseReturnsCsv([head, ...rows.reverse()].join('\n')));
  // A file that starts partway: the total it starts from is not one day's profit.
  const late = parseReturnsCsv(csv(d, { 'cumulative pnl': sum.map((x) => x + 60000) })); assert.equal(late.trades.length, 299); assert.match(late.fromTrades.costNote, /already stood at 59,907\.75 on 2018-01-02/);
  assert.throws(() => parseReturnsCsv('date,cumulative pnl\n2024-01-02,500\n2024-01-02,700'), /two days or more/);
  // Beside daily profits, returns or a balance it is only a working column, and small figures or percents are not money.
  same(parseReturnsCsv(csv(d, { pnl: g, 'cumulative pnl': sum })));
  for (const cols of [{ 'cumulative pnl': sum, equity: sum.map((x) => x + 1e5) }, { returns: g.map((x) => x / 1e5), 'cumulative pnl': sum }, { 'cumulative pnl': sum.map((x) => x / 1e5) }, { 'cumulative pnl %': sum.map((x) => x / 1e3) }]) assert.equal(isTradeLog(csv(d, cols)), false, Object.keys(cols).join());
});

test('basis points and log returns are read by name, alone, beside the same returns, and in the Python client', async () => {
  const { spawnSync } = await import('node:child_process'), { mkdtempSync, writeFileSync, rmSync } = await import('node:fs'), { join } = await import('node:path'), { tmpdir } = await import('node:os');
  const d = weekdays(200), r = series(200, 9, 0.0006, 0.012), m = series(200, 10, 0.0004, 0.01), ln = r.map(Math.log1p), to = (x, k) => x.map((v) => v * k); let c = 0; const cum = ln.map((x) => (c += x));
  const cases = [
    [{ 'return (bps)': to(r, 1e4) }, 'bps'], [{ ret_bps: to(r, 1e4) }, 'bps'], [{ 'Basis points': to(r, 1e4) }, 'bps'],
    [{ 'log return': ln }, 'log'], [{ strategy_log_ret: ln, benchmark_log_ret: m.map(Math.log1p) }, 'log'], [{ 'Log returns (%)': to(ln, 100) }, 'log'], [{ 'returns (log)': ln }, 'log'],
    [{ 'cumulative log return': cum }], [{ 'return (bps)': to(r, 1e4), return: r }], [{ log_return: ln, return: r }], [{ 'cumulative return (bps)': r.map(((v) => (x) => ((v *= 1 + x) - 1) * 1e4)(1)) }],
  ], dir = mkdtempSync(join(tmpdir(), 'units-')), files = cases.map(([cols], i) => { const f = join(dir, `${i}.csv`); writeFileSync(f, csv(d, cols)); return f; });
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import read\nout=[]\nfor f in sys.argv[1:]:\n    x=read(f); out.append([list(map(float,x[1])), 0 if x[3] is None else x[3].shape[1]])\nprint(json.dumps(out))', ...files], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8' });
  rmSync(dir, { recursive: true }); const none = /No module named '(numpy|pandas)'/.test(py.stderr); // clients/python/tests covers it there
  if (!none) assert.equal(py.status, 0, py.stderr); const theirs = none ? null : JSON.parse(py.stdout);
  cases.forEach(([cols, unit], i) => {
    const k = Object.keys(cols).join(), p = parseReturnsCsv(csv(d, cols)), want = r.slice(-p.strategy.r.length), near = (x) => x.length === want.length && x.every((v, j) => Math.abs(v - want[j]) < 1e-6);
    assert.ok(near(p.strategy.r), k); if (theirs) assert.ok(near(theirs[i][0]), `Python: ${k}`); if (unit) assert.equal(p.strategy.unit, unit, k); assert.equal(p.variants.length, 0, k); if (theirs) assert.equal(theirs[i][1], 0, `Python: ${k}`);
    if (p.benchmark) assert.ok(p.benchmark.r.every((v, j) => Math.abs(v - m[j]) < 1e-6));
  });
  for (const n of ['backlog return', 'logistic returns', 'bpsx', 'catalog_ret']) assert.equal(parseReturnsCsv(csv(d, { [n]: r })).strategy.unit, undefined, n);
});

test('a percent sign in the cells means the same as one in the heading', () => {
  const day = Array.from({ length: 140 }, (_, i) => new Date(Date.UTC(2020, 0, 6 + i))).filter((d) => d.getUTCDay() % 6).map((d) => d.toISOString().slice(0, 10));
  const at = (k) => (i) => (Math.sin(i * k) * 1.1 + 0.05).toFixed(2), make = (head, cols) => [head, ...day.map((d, i) => [d, ...cols.map((c) => c(i))].join(','))].join('\n');
  const same = (cells, heading) => { const a = parseReturnsCsv(cells), b = parseReturnsCsv(heading); assert.deepEqual(a.strategy.r, b.strategy.r); assert.deepEqual(a.benchmark?.r, b.benchmark?.r); assert.ok(a.strategy.r.every((x) => Math.abs(x) < 0.02)); };
  same(make('date,return', [(i) => `${at(1.7)(i)}%`]), make('date,return %', [at(1.7)]));
  same(make('date,return', [(i) => `"${at(1.7)(i)} %"`]), make('date,return %', [at(1.7)]));
  same(make('date,return,benchmark', [(i) => `${at(1.7)(i)}%`, (i) => `${at(2.3)(i)}%`]), make('date,return %,benchmark %', [at(1.7), at(2.3)]));
  // Each column is judged by its own cells: a benchmark in decimals beside it stays in decimals.
  same(make('date,return,benchmark', [(i) => `${at(1.7)(i)}%`, (i) => at(2.3)(i) / 100]), make('date,return %,benchmark', [at(1.7), (i) => at(2.3)(i) / 100]));
});

test('a flat day written 0 beside percents is still a percent, and a real mix is refused', () => {
  const day = weekdays(140), file = (f, name = 'return') => [`date,${name}`, ...day.map((d, i) => `${d},${f(i)}`)].join('\n'), p = (i) => (Math.sin(i * 1.7) * 1.1 + 0.05).toFixed(2);
  const both = (text) => [text, tidy(text).csv].map((c) => parseReturnsCsv(c).strategy.r);
  for (const zero of ['0', '0.00', '0%']) for (const r of both(file((i) => (i % 5 ? zero : `${p(i)}%`)))) assert.deepEqual(r, day.map((_, i) => (i % 5 ? 0 : p(i) / 100)), zero);
  for (const text of [file((i) => (i % 3 ? (p(i) / 100).toFixed(4) : `${p(i)}%`)), file((i) => (i % 3 ? `${p(i)}%` : (p(i) / 100).toFixed(4)))]) for (const c of [text, tidy(text).csv]) {
    assert.throws(() => parseReturnsCsv(c), new RegExp(`Some cells of "return" have a percent sign and some don't: "[^"]+" on ${day[0]}, "[^"]+" on ${day[1]}\\.`));
  }
  assert.ok(both(file((i) => (i % 3 ? p(i) : `${p(i)}%`), 'return %')).every((r) => r.every((x) => Math.abs(x) < 0.02)), 'a heading that says percent settles it');
});

test('a cell that cannot be used is named, with what it says', () => {
  const day = weekdays(80), file = (head, at, text, base = (i) => (i % 3 - 0.9) / 100) => [head, ...day.map((d, i) => (i === at && text.date ? `${text.date},${base(i)}` : `${d},${i === at ? text.cell : base(i)}`))].join('\n');
  assert.throws(() => parseReturnsCsv(file('date,return', 5, { date: '2021-13-45' })), /Row 7: "2021-13-45" is not a date/);
  assert.throws(() => parseReturnsCsv(file('date,return', 40, { date: '2018-02-30' })), /Row 42: "2018-02-30" is not a date/);
  assert.throws(() => parseReturnsCsv(file('date,return', 9, { cell: 'oops' })), new RegExp(`On ${day[9]}, "return" says "oops", which is not a number`));
  assert.equal(parseReturnsCsv(file('date,return', 9, { cell: '' })).strategy.r.length, 79, 'a blank is still left out, not refused');
  // A running profit called "equity" starts at 0 and has no return; a real balance, and small returns under that name, are read as before.
  assert.throws(() => parseReturnsCsv(file('date,equity', 0, { cell: 0 }, (i) => 1000 + i * 10)), new RegExp(`"equity" is 0 on ${day[0]}\\. A return can't be worked out`));
  assert.equal(parseReturnsCsv(file('date,equity', -1, {}, (i) => 1000 + i * 10)).strategy.kind, 'equity');
  assert.equal(parseReturnsCsv(file('date,equity return', -1, {})).strategy.kind, 'returns');
});
