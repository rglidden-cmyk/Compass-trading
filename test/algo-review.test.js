// Edge-case tests found by the algorithm code review (see docs/CHALLENGER_IDEAS.md for the context of the review).
// Synthetic inputs only: nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relative, riskReport } from '../risk.js';
import { bookDay } from '../paper-book.js';
import { clusterRules } from '../quant31.js';

test('relative(): an empty benchmark gives null/zero measures, never NaN', () => {
  const r = relative([0.01, 0.02, -0.01], []);
  for (const [k, v] of Object.entries(r)) assert.ok(v === null || Number.isFinite(v), `${k} must not be NaN (got ${v})`);
  const rep = riskReport([1, 1.01, 1.03, 1.02], [1]);
  for (const [k, v] of Object.entries(rep)) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} must be finite (got ${v})`);
});

test('relative(): matches a direct computation on aligned series', () => {
  const r = [0.01, -0.02, 0.015, 0.003, -0.004, 0.012], b = [0.008, -0.015, 0.01, 0.001, -0.006, 0.009];
  const mean = (x) => x.reduce((a, v) => a + v, 0) / x.length;
  const mr = mean(r), mb = mean(b);
  const cov = r.reduce((a, x, i) => a + (x - mr) * (b[i] - mb), 0) / (r.length - 1);
  const vb = b.reduce((a, x) => a + (x - mb) ** 2, 0) / (b.length - 1);
  assert.ok(Math.abs(relative(r, b).beta - cov / vb) < 1e-12);
});

test('bookDay(): a missing or non-finite price change is treated as unknown, not booked as NaN', () => {
  const prev = { weights: { A: 0.5, B: 0.5 }, equity: 1 };
  const day = bookDay(prev, { A: 0.5, B: 0.5 }, { move: (s) => (s === 'A' ? NaN : 0.01) });
  assert.ok(Number.isFinite(day.ret), `ret must be finite (got ${day.ret})`);
  assert.ok(Number.isFinite(day.equity), `equity must be finite (got ${day.equity})`);
  assert.equal(day.ret, 0.005);
});

// KNOWN, WITHHELD (todo, so it does not fail the run): average-linkage clustering stops at two clusters even when they
// are as correlated as the rest, so three near-identical assets are split into [[0,1],[2]] and the third gets half the
// weight. Fixing it (`> 1`) changes trendPortfolio's instrument weights whenever exactly two clusters remain with
// linkage >= 0.7, i.e. it can change the frozen champion and every registered book on real data. Needs the owner's
// decision; see the review report.
test('clusterRules(): fully correlated assets end up in one cluster', { todo: 'withheld: fix would change registered books' }, () => {
  const c = [[1, 0.95, 0.95], [0.95, 1, 0.95], [0.95, 0.95, 1]];
  assert.equal(clusterRules(c, 0.7).length, 1);
});
