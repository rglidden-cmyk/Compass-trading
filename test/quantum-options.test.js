// Options added for experiments A-010 to A-012: eigenrisk parity, fund selection as the binary problem quantum annealers
// solve, and the overlay that only cuts. Synthetic data only, so nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trendPortfolio, eigenSym, eigenRoot, quboSelect } from '../portfolio-trend.js';
import { trending, randomWalk, lcg, gauss } from './helpers/synthetic.js';

const series = {};
for (let k = 0; k < 6; k++) series[`A${k}`] = trending(2600, { seed: 10 + k, period: 380 + 60 * k, amp: 0.3 });
series.R = randomWalk(2000, { seed: 99 }).map((b, i) => ({ ...b, t: series.A0[i + 600].t }));
const parent = { volTarget: 0.1, xsTilt: 0, tradeRate: 0.5, model: { weights: 'equal' } };
const OPTIONS = [{ weighting: 'eigen' }, { select: 'qubo' }, { riskOverlay: 'down' }];
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((a, x, k) => a + x * B[k][j], 0)));

/** A sample correlation matrix of n series with one common factor. */
function sampleCorr(n, T, seed) {
  const g = lcg(seed), X = Array.from({ length: T }, () => { const f = gauss(g); return Array.from({ length: n }, () => 0.6 * f + gauss(g)); });
  const m = X[0].map((_, i) => X.reduce((a, r) => a + r[i], 0) / T), c = (i, j) => X.reduce((a, r) => a + (r[i] - m[i]) * (r[j] - m[j]), 0);
  return m.map((_, i) => m.map((__, j) => c(i, j) / Math.sqrt(c(i, i) * c(j, j))));
}

test('eigenSym rebuilds the matrix from orthogonal eigenvectors', () => {
  const C = sampleCorr(9, 200, 4), { values, V } = eigenSym(C);
  const back = V.map((r) => V.map((q) => values.reduce((a, v, k) => a + r[k] * v * q[k], 0)));
  const VtV = mul(V[0].map((_, j) => V.map((r) => r[j])), V);
  C.forEach((r, i) => r.forEach((x, j) => { assert.ok(near(back[i][j], x)); assert.ok(near(VtV[i][j], i === j ? 1 : 0)); }));
});

test('eigenRoot: independent funds are left alone, and a common factor is held less', () => {
  const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  eigenRoot(I, 756).forEach((r, i) => r.forEach((x, j) => assert.ok(near(x, I[i][j]))));
  // Two funds correlated 0.9 and one alone, with the same signal: each twin gets less risk than the loner.
  const R = eigenRoot([[1, 0.9, 0], [0.9, 1, 0], [0, 0, 1]], 1e6), q = R.map((r) => r.reduce((a, b) => a + b, 0));
  assert.ok(near(q[0], q[1]) && q[0] < q[2], q.join());
  // It is an inverse square root: R·R is the inverse of the cleaned matrix, so it has positive eigenvalues only.
  assert.ok(eigenSym(eigenRoot(sampleCorr(20, 756, 8), 756)).values.every((v) => v > 0));
});

test('quboSelect finds the exact best portfolio on small problems, checked against every combination', () => {
  let exact = 0; const N = 40;
  for (let k = 0; k < N; k++) {
    const n = 14, B = 7, g = lcg(100 + k), C = sampleCorr(n, 150, 500 + k), s = Array.from({ length: n }, () => 0.05 + 1.95 * g());
    let off = 0; C.forEach((r, i) => r.forEach((x, j) => { if (i !== j) off += x; }));
    const v = B + (B * (B - 1) * off) / (n * (n - 1)), sb = (B * s.reduce((a, b) => a + b, 0)) / n;
    const E = (on) => { let q = 0, l = 0; for (const i of on) { l += s[i]; for (const j of on) q += C[i][j]; } return q / v - l / sb; };
    let best = Infinity;
    for (let m = 0; m < 1 << n; m++) { const on = []; for (let i = 0; i < n; i++) if (m >> i & 1) on.push(i); if (on.length === B) best = Math.min(best, E(on)); }
    const x = quboSelect(s, C, B), got = E(x.flatMap((b, i) => (b ? [i] : [])));
    assert.equal(x.reduce((a, b) => a + b, 0), B);
    assert.ok(got >= best - 1e-9);
    if (near(got, best, 1e-9)) exact++;
  }
  assert.ok(exact >= 0.95 * N, `exact on ${exact} of ${N}`);
});

test('each option runs, differs from its parent, never shorts or breaks the per-fund cap, and never looks ahead', () => {
  const base = trendPortfolio(series, parent);
  const short = Object.fromEntries(Object.entries(series).map(([k, b]) => [k, b.slice(0, b.length - 300)]));
  for (const opt of OPTIONS) {
    const r = trendPortfolio(series, { ...parent, ...opt }), name = JSON.stringify(opt);
    assert.ok(r.curve.every(Number.isFinite), name);
    assert.ok(r.curve.some((x, t) => x !== base.curve[t]), `${name} changes something`);
    for (const w of r.weights) if (w) for (const v of Object.values(w)) assert.ok(v >= 0 && v <= 0.25 + 1e-12, name);
    const a = trendPortfolio(short, { ...parent, ...opt }), last = short.A0.length - 5;
    assert.deepEqual(a.weights[last], r.weights[last], `${name}: an earlier day's holdings do not depend on later data`);
  }
});

test('qubo targets at most half of the live funds', () => {
  const r = trendPortfolio(series, { volTarget: 0.1, buffer: 0, select: 'qubo' });
  let full = 0;
  for (const w of r.weights.slice(r.start)) { const n = Object.values(w).filter((v) => v > 0).length; assert.ok(n <= 4, `${n} funds`); if (n >= 3) full++; }
  assert.ok(full > 0);
});
