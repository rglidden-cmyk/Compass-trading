import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReturnsCsv, evidenceReport, checkSeries, columnKind, formatReport } from '../validate.js';
import { PERIODS, mean } from '../risk.js';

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
  assert.throws(() => parseReturnsCsv('date,r\n2020-01-02,0.1'), /at least two rows/);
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
  const weekly = Array.from({ length: 80 }, (_, i) => new Date(Date.UTC(2015, 0, 5 + 7 * i)).toISOString().slice(0, 10));
  assert.match(checkSeries(weekly, series(80, 1, 0, 0.01)).errors.join(), /daily returns/);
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
