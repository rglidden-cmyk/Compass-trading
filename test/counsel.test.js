import test from 'node:test';
import assert from 'node:assert/strict';
import { counsel, counselBrief, positionSize, rng, expectancy, stanceFor, COUNSEL_STRATEGIES, WEIGHTS } from '../counsel.js';
import { demoBars } from '../api/_lib.js';

/** Daily bars with a steady drift and seeded noise. */
function series(n, drift, seed = 1, vol = 0.012) {
  const r = rng(seed);
  const out = [];
  let c = 100;
  const t0 = Date.parse('2020-01-02T00:00:00Z');
  for (let i = 0; i < n; i++) {
    const o = c;
    c = c * (1 + drift + (r() - 0.5) * 2 * vol);
    out.push({ t: new Date(t0 + i * 86400000).toISOString(), o, h: Math.max(o, c) * 1.004, l: Math.min(o, c) * 0.996, c, v: 1e6 });
  }
  return out;
}

test('position sizing follows the risk rule and the position cap', () => {
  assert.equal(positionSize({ account: 100000, riskPct: 1, entry: 50, stop: 48 }).shares, 500);
  assert.equal(positionSize({ account: 50000, riskPct: 1, entry: 40, stop: 38 }).shares, 250);
  const capped = positionSize({ account: 10000, riskPct: 2, entry: 100, stop: 99.9 });
  assert.ok(capped.capped && capped.shares === 100);
  const cap20 = positionSize({ account: 100000, riskPct: 1, entry: 100, stop: 99, maxPct: 20 });
  assert.ok(cap20.capped && cap20.shares === 200);
  assert.equal(positionSize({ account: 1000, riskPct: 1, entry: 10, stop: 10 }).shares, 0);
});

test('rng is deterministic and expectancy matches the formula', () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  assert.ok(Math.abs(expectancy(0.4, 2.5, 1) - 0.4) < 1e-9);
});

test('stance thresholds and factor weights', () => {
  assert.equal(stanceFor(60).key, 'strong-long');
  assert.equal(stanceFor(25).size, 0.5);
  assert.equal(stanceFor(0).size, 0);
  assert.equal(stanceFor(-70).key, 'strong-defensive');
  assert.ok(Math.abs(Object.values(WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(!COUNSEL_STRATEGIES.includes('buyhold') && !COUNSEL_STRATEGIES.includes('custom'));
});

test('a steady uptrend scores long with a sized plan inside the risk limits', () => {
  const r = counsel(series(900, 0.0012, 3), { account: 100000, riskPct: 1, maxPositionPct: 20 });
  assert.ok(r.score >= 20, `score ${r.score}`);
  assert.ok(r.stance.size > 0);
  assert.ok(r.factors.trend.score > 0 && r.factors.momentum.score > 0);
  assert.ok(r.poll.longCount > r.poll.total / 2);
  const p = r.plan;
  assert.ok(p.stop < p.entry && p.target > p.entry);
  assert.ok(Math.abs((p.target - p.entry) / (p.entry - p.stop) - 2) < 1e-9, '2R target');
  assert.ok(p.shares > 0 && p.risk <= 1000 + 1e-6 && p.value <= 20000 + 1e-6);
});

test('a steady downtrend scores defensive and sizes to zero', () => {
  const r = counsel(series(900, -0.0012, 5));
  assert.ok(r.score <= -20, `score ${r.score}`);
  assert.equal(r.stance.size, 0);
  assert.equal(r.plan.shares, 0);
  assert.ok(r.factors.trend.score < 0);
});

test('the read only uses the bars it is given (no look-ahead)', () => {
  const all = series(700, 0.0005, 9);
  const past = counsel(all.slice(0, 500), { strategies: false });
  const again = counsel(all.slice(0, 500), { strategies: false });
  assert.deepEqual(past, again);
  assert.equal(past.asOf, all[499].t);
  assert.equal(past.metrics.price, all[499].c);
});

test('short and missing history degrade gracefully', () => {
  assert.equal(counsel([]), null);
  assert.equal(counsel(series(59, 0.001)), null);
  const r = counsel(series(120, 0.001, 2));
  assert.ok(r && Number.isFinite(r.score));
  assert.equal(r.factors.volatility, undefined, 'no yearly volatility norm yet');
  assert.ok(r.warnings.some((w) => /Less than a year/.test(w)));
});

test('counselBrief is compact, numeric and JSON-safe for the ASK model', () => {
  const r = counsel(demoBars('AAPL', '1Day', 1260, Date.parse('2026-11-30T21:00:00Z')));
  const b = counselBrief(r);
  assert.equal(typeof b.score, 'number');
  assert.ok(b.stance && b.plan && b.strategies.list.length === b.strategies.of);
  assert.ok(JSON.stringify(b).length < 8000);
  assert.equal(counselBrief(null), null);
});

test('ensemble decision: abstains on neutral scores, too few factors, or strong disagreement; attribution sums to the score', async () => {
  const { ensembleDecision } = await import('../counsel.js');
  const { combine } = await import('../factors.js');
  const f = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { score: v }]));
  const agree = f({ trend: 0.8, momentum: 0.7, strategies: 0.6, volatility: 0.3 });
  const d = ensembleDecision(agree, combine(agree));
  assert.equal(d.action, 'signal');
  const sum = d.attribution.reduce((s, a) => s + a.contribution, 0);
  assert.ok(Math.abs(sum - combine(agree)) <= 1, `attribution ${sum} vs score ${combine(agree)}`);
  assert.ok(Math.abs(d.attribution.reduce((s, a) => s + a.weight, 0) - 1) < 0.01);
  const split = f({ trend: 1, momentum: 1, strategies: -1, ml: -0.6, volatility: 0.5 });
  const ds = ensembleDecision(split, combine(split));
  assert.equal(ds.action, 'abstain');
  assert.ok(ds.reasons.some((r) => /disagree|neutral/.test(r)));
  assert.match(ensembleDecision(f({ trend: 1, momentum: 1 }), 100).reasons.join(), /only 2 factor/);
  assert.match(ensembleDecision(agree, 10).reasons.join(), /neutral band/);
});
