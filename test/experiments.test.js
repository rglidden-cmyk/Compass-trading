import test from 'node:test';
import assert from 'node:assert/strict';
import { hash, stable, experimentRecord, addExperiment, reproduces, compare, logCall, scoreCalls, MAX_CALLS } from '../experiments.js';
import { runJob } from '../backtest.worker.js';
import { demoBars } from '../api/_lib.js';

const NOW = Date.parse('2026-11-30T21:00:00Z');
const data = { provider: 'demo', kind: 'simulated', from: '2021-01-04', to: '2026-11-30', bars: 1500 };

test('records: stable ids for equal configs regardless of key order; capped list', () => {
  assert.equal(stable({ b: 1, a: [2, { d: 1, c: 2 }] }), stable({ a: [2, { c: 2, d: 1 }], b: 1 }));
  assert.match(hash('x'), /^[0-9a-f]{8}$/);
  const a = experimentRecord({ kind: 'backtest', subject: 'SPY', config: { strategy: 'faber', params: { n: 200, every: 21 } }, data, results: { totalPct: 10 }, now: 1 });
  const b = experimentRecord({ kind: 'backtest', subject: 'SPY', config: { params: { every: 21, n: 200 }, strategy: 'faber' }, data, results: { totalPct: 10 }, now: 2 });
  assert.equal(a.configId, b.configId);
  assert.equal(a.dataId, b.dataId);
  assert.notEqual(a.id, b.id);
  let list = [];
  for (let i = 0; i < 5; i++) list = addExperiment(list, a, 3);
  assert.equal(list.length, 3);
});

test('re-running a backtest on the same data reproduces exactly; changed data or results are reported', () => {
  const bars = demoBars('REPRO', '1Day', 1500, NOW);
  const mk = (b, now) => {
    const out = runJob({ type: 'run', bars: b, key: 'smaCross', params: {}, opt: { costBps: 5 } });
    return experimentRecord({ kind: 'backtest', subject: 'REPRO', config: { strategy: 'smaCross' }, now,
      data: { ...data, from: b[0].t.slice(0, 10), to: b.at(-1).t.slice(0, 10), bars: b.length },
      results: { evidence: out.evaluation.evidence.label, totalPct: out.res.metrics.totalPct, sharpe: out.res.metrics.sharpe, oosExcessAnnual: out.evaluation.stats.excessAnnual } });
  };
  const first = mk(bars, 1);
  assert.equal(reproduces(first, mk(bars, 2)).ok, true);
  const v = reproduces(first, mk(bars.slice(0, -5), 3));
  assert.equal(v.ok, false);
  assert.match(v.why, /data changed/);
  const tampered = { ...mk(bars, 4), results: { ...first.results, totalPct: first.results.totalPct + 1 } };
  assert.match(reproduces(first, tampered).why, /results differ: totalPct/);
  const c = compare(first, { ...first, config: { strategy: 'faber' } });
  assert.deepEqual(c.config, [{ key: 'strategy', a: 'smaCross', b: 'faber' }]);
});

test('counsel monitor: calls resolve after h days, summary and drift alerts follow the data', () => {
  const bars = Array.from({ length: 80 }, (_, i) => ({ t: new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString(), o: 100 + i, h: 101 + i, l: 99 + i, c: 100 + i, v: 1 }));
  let calls = [];
  for (let i = 0; i < 60; i++) calls = logCall(calls, { sym: 'UP', date: bars[i].t.slice(0, 10), score: 30, stance: 'long', size: 0.5, prob: 0.2 });
  calls = logCall(calls, { sym: 'UP', date: bars[0].t.slice(0, 10), score: 40, stance: 'long', size: 0.5, prob: 0.2 });
  assert.equal(calls.length, 60, 'same symbol and date replaces');
  const sc = scoreCalls(calls, { UP: bars });
  assert.equal(sc.summary.n, 60 - 0 - Math.max(0, 60 - (80 - 20)));
  assert.equal(sc.summary.longHitRate, 1);
  assert.ok(sc.summary.brier > 0.6, 'said 20% on a stock that always rose');
  assert.ok(sc.alerts.some((a) => /poorly calibrated/.test(a)) && sc.alerts.some((a) => /underconfident/.test(a)));
  assert.equal(scoreCalls([{ sym: 'NONE', date: '2026-01-01' }], {}).pending, 1);
  let many = [];
  for (let i = 0; i < MAX_CALLS + 10; i++) many = logCall(many, { sym: `S${i}`, date: '2026-01-01' });
  assert.equal(many.length, MAX_CALLS);
});

test('importing an exported research log validates, de-duplicates and caps', async () => {
  const { importExperiments, validExperiment, experimentRecord } = await import('../experiments.js');
  const a = experimentRecord({ kind: 'backtest', subject: 'AAPL', config: { strategy: 'rsi2' }, data: { provider: 'demo' }, results: { evidence: 'Competitive' }, now: 1000 });
  const b = experimentRecord({ kind: 'evidence', subject: 'mine', config: { trials: 3 }, data: { provider: 'file 12345678' }, results: { evidence: 'Promising' }, now: 2000 });
  assert.ok(validExperiment(a) && validExperiment(b));
  const out = importExperiments([a], { experiments: [a, b, { id: 'x', kind: 'hack' }, null] });
  assert.equal(out.added, 1);
  assert.equal(out.duplicates, 1);
  assert.equal(out.skipped, 2);
  assert.deepEqual(out.list.map((e) => e.id), [b.id, a.id]);
  assert.equal(importExperiments([], [a]).added, 1); // bare array works too
  assert.throws(() => importExperiments([], { nope: 1 }), /not a Compass research-log export/);
  const many = Array.from({ length: 5 }, (_, i) => ({ ...a, id: `id${i}`, at: i }));
  assert.equal(importExperiments([], many, 3).list.length, 3);
});
