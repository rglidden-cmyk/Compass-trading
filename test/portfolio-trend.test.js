import test from 'node:test';
import assert from 'node:assert/strict';
import { trendPortfolio, alignBars, fixedMix, summarize, shrinkCorr } from '../portfolio-trend.js';
import { trending, randomWalk, lcg, gauss } from './helpers/synthetic.js';

// Independent trending assets with different cycles (uncorrelated trends), plus one that starts later.
function universe(n = 6, len = 2600) {
  const s = {};
  for (let k = 0; k < n; k++) s[`A${k}`] = trending(len, { seed: 10 + k, period: 380 + 60 * k, amp: 0.3 });
  return s;
}

test('alignBars: union of dates, null before an asset exists, carried forward after', () => {
  const a = randomWalk(50, { seed: 1 }), b = randomWalk(30, { seed: 2 }).map((x, i) => ({ ...x, t: a[i + 20].t }));
  const { dates, close } = alignBars({ a, b });
  assert.equal(dates.length, 50);
  assert.equal(close.b[0], null);
  assert.ok(close.b[25] > 0);
});

test('weights respect caps and gross limit on every day', () => {
  const r = trendPortfolio(universe(), { maxAsset: 0.25, maxGross: 1 });
  for (const w of r.weights) {
    const vals = Object.values(w);
    assert.ok(vals.every((x) => x >= 0 && x <= 0.25 + 1e-12));
    assert.ok(vals.reduce((a, b) => a + b, 0) <= 1 + 1e-9);
  }
});

test('no look-ahead: weights on a prefix equal the full run', () => {
  const s = universe(4, 2200);
  const full = trendPortfolio(s);
  const cut = 1800;
  const pre = trendPortfolio(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(0, cut)])));
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], full.weights[t], `t=${t}`);
});

test('diversification: the portfolio beats the average single-asset trend Sharpe on uncorrelated trends', () => {
  const s = universe(6);
  const port = trendPortfolio(s);
  const singles = Object.keys(s).map((k) => trendPortfolio({ [k]: s[k] }, { maxAsset: 1 }).metrics.sharpe);
  const avg = singles.reduce((a, b) => a + b, 0) / singles.length;
  assert.ok(port.metrics.sharpe > avg, `portfolio ${port.metrics.sharpe.toFixed(2)} vs single avg ${avg.toFixed(2)}`);
});

test('accounting: a fixed 100% single-asset mix with zero cost equals buy-and-hold', () => {
  const a = randomWalk(400, { seed: 3 });
  const m = fixedMix({ a }, { a: 1 }, { costBps: 0, start: 0 });
  const bh = a.at(-1).c / a[0].c;
  assert.ok(Math.abs(m.curve.at(-1) - bh) < 1e-9, `${m.curve.at(-1)} vs ${bh}`);
  assert.equal(summarize([]).sharpe, 0);
});

test('risk overlay: when assets suddenly move together, the portfolio stays within its vol target', () => {
  // 6 assets with steady uptrends and independent noise, then the last 600 days share one common, larger shock.
  const n = 2600, k = 6, r = lcg(77), s = {};
  const common = Array.from({ length: n }, () => gauss(r));
  for (let a = 0; a < k; a++) {
    let px = 100; const bars = [];
    for (let i = 0; i < n; i++) {
      const crisis = i >= n - 600;
      const ret = 0.0006 + (crisis ? 0.016 * common[i] + 0.004 * gauss(r) : 0.009 * gauss(r));
      const o = px; px *= Math.exp(ret);
      bars.push({ t: new Date(Date.UTC(2010, 0, 4) + i * 864e5).toISOString(), o, h: Math.max(o, px), l: Math.min(o, px), c: px, v: 1e6 });
    }
    s[`C${a}`] = bars;
  }
  const vol = (res) => { const x = []; for (let t = n - 600; t < n; t++) x.push(res.curve[t] / res.curve[t - 1] - 1); return summarize(x).vol; };
  const on = trendPortfolio(s, { volTarget: 0.1 }), off = trendPortfolio(s, { volTarget: 0.1, riskOverlay: false });
  assert.ok(vol(on) < vol(off), `on ${vol(on)} off ${vol(off)}`);
  assert.ok(vol(off) > 0.1 && vol(on) <= 0.1, `on ${vol(on)} off ${vol(off)}`); // without it the crisis breaks the target; with it, it holds
});

test('risk overlay both ways: a sparse book is scaled up toward its vol target, never past 100% invested', () => {
  const s = universe(6);
  const both = trendPortfolio(s, { volTarget: 0.1 }), down = trendPortfolio(s, { volTarget: 0.1, riskOverlay: 'down' });
  assert.ok(Math.abs(both.metrics.vol - 0.1) < Math.abs(down.metrics.vol - 0.1), `both ${both.metrics.vol} down ${down.metrics.vol}`);
  for (const w of both.weights) assert.ok(Object.values(w).reduce((a, b) => a + b, 0) <= 1 + 1e-9);
});

test('cross-sectional tilt: leans toward the stronger assets, without look-ahead', () => {
  const s = {};
  for (let k = 0; k < 5; k++) s[`D${k}`] = randomWalk(2200, { seed: 40 + k, drift: 0.0002 + 0.0003 * k, vol: 0.01 });
  const flat = trendPortfolio(s), tilted = trendPortfolio(s, { xsTilt: 0.5 });
  const share = (r, id) => { let a = 0, n = 0; for (const w of r.weights.slice(r.start)) { const g = Object.values(w).reduce((x, y) => x + y, 0); if (g > 0) { a += w[id] / g; n++; } } return a / n; };
  assert.ok(share(tilted, 'D4') > share(flat, 'D4'));
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(0, cut)])), { xsTilt: 0.5 });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], tilted.weights[t]);
});

test('correlation shrinkage: short noisy windows shrink more than long ones', () => {
  const r = lcg(5), mk = (L) => { const R = {}; const ids = ['a', 'b', 'c', 'd']; for (const id of ids) R[id] = [null, ...Array.from({ length: L }, () => 0.01 * gauss(r))]; return { R, ids }; };
  const corr = ({ R, ids }, L) => ids.map((a) => ids.map((b) => { if (a === b) return 1; let sab = 0, saa = 0, sbb = 0; for (let t = 1; t <= L; t++) { sab += R[a][t] * R[b][t]; saa += R[a][t] ** 2; sbb += R[b][t] ** 2; } return sab / Math.sqrt(saa * sbb); }));
  const s = mk(40), l = mk(2000);
  const ls = shrinkCorr(s.R, s.ids, 1, 40, corr(s, 40)).lambda, ll = shrinkCorr(l.R, l.ids, 1, 2000, corr(l, 2000)).lambda;
  assert.ok(ls > ll, `short ${ls} long ${ll}`);
});

test('ERC weights: every asset contributes the same risk; correlated assets get less weight', async () => {
  const { ercWeights } = await import('../portfolio-trend.js');
  const C = [[1, 0.9, 0.1], [0.9, 1, 0.1], [0.1, 0.1, 1]];
  const w = ercWeights(C);
  const rc = w.map((wi, i) => wi * C[i].reduce((a, c, j) => a + c * w[j], 0));
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(Math.max(...rc) - Math.min(...rc) < 1e-6, `${rc}`);
  assert.ok(w[2] > w[0] && Math.abs(w[0] - w[1]) < 1e-9);
  assert.deepEqual(ercWeights([[1, 0], [0, 1]]).map((x) => +x.toFixed(9)), [0.5, 0.5]);
});

test('ES overlay: fat-tailed crashes make it cut exposure; it never adds any', () => {
  const r = lcg(61), n = 2200, s = {};
  for (let a = 0; a < 5; a++) {
    let px = 100; const bars = [];
    for (let i = 0; i < n; i++) {
      const crash = i > 1200 && r() < 0.02; // rare, large, shared down days
      const ret = 0.0005 + 0.006 * gauss(r) + (crash ? -0.06 : 0);
      const o = px; px *= Math.exp(ret);
      bars.push({ t: new Date(Date.UTC(2010, 0, 4) + i * 864e5).toISOString(), o, h: Math.max(o, px), l: Math.min(o, px), c: px, v: 1 });
    }
    s[`F${a}`] = bars;
  }
  const off = trendPortfolio(s, { volTarget: 0.1 }), on = trendPortfolio(s, { volTarget: 0.1, esOverlay: true });
  const gross = (w) => Object.values(w).reduce((x, y) => x + y, 0);
  let lower = 0;
  for (let t = 0; t < n; t++) { assert.ok(gross(on.weights[t]) <= gross(off.weights[t]) + 0.02 + 1e-9); if (gross(on.weights[t]) < gross(off.weights[t]) - 0.02) lower++; }
  assert.ok(lower > 50, `days with lower exposure: ${lower}`);
});

test('cash option: idle cash earns the cash fund and nothing else changes', () => {
  const s = universe(4), anyId = Object.keys(s)[0];
  let c = 100; const cash = s[anyId].map((b) => ({ t: b.t, c: (c *= 1 + 0.04 / 252) }));
  const a = trendPortfolio(s, { volTarget: 0.1 }), b = trendPortfolio(s, { volTarget: 0.1, cash });
  assert.deepEqual(a.weights, b.weights);
  assert.ok(b.curve.at(-1) > a.curve.at(-1));
});

test('ETF carry: distribution yield minus the T-bill yield, causal, null for funds that pay nothing', async () => {
  const { etfCarry } = await import('../portfolio-trend.js');
  const mk = (n, payEvery, amt, px) => Array.from({ length: n }, (_, i) => ({ t: new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString(), c: px, rc: px, d: payEvery && i % payEvery === 0 && i > 0 ? amt : 0 }));
  const bond = mk(800, 30, 0.25, 100), bil = mk(800, 30, 0.4, 100), gold = mk(800, 0, 0, 100);
  const c = etfCarry(bond, bil).at(-1).carry, g = etfCarry(gold, bil).at(-1).carry;
  // ~12 payments a year: 3% yield vs 4.8% T-bill → about −1.8%
  assert.ok(Math.abs(c - (12 * 0.25 - 12 * 0.4) / 100) < 0.004, `${c}`);
  assert.equal(g, null);
  const pre = etfCarry(bond.slice(0, 500), bil.slice(0, 500)), full = etfCarry(bond, bil);
  for (let i = 0; i < 500; i++) assert.equal(pre[i].carry, full[i].carry);
});

test('carry filter: halves longs with negative carry, leaves others alone', () => {
  const s = universe(4), ids = Object.keys(s);
  const neg = { [ids[0]]: s[ids[0]].map((b) => ({ t: b.t, carry: -0.02 })) }; // only asset 0 has (negative) carry
  const a = trendPortfolio(s, { volTarget: 0.1 }), b = trendPortfolio(s, { volTarget: 0.1, carry: neg, riskOverlay: false });
  const a0 = trendPortfolio(s, { volTarget: 0.1, riskOverlay: false });
  let cut = 0;
  for (let t = 0; t < a0.weights.length; t++) { assert.ok((b.weights[t][ids[0]] ?? 0) <= (a0.weights[t][ids[0]] ?? 0) + 1e-9); if ((a0.weights[t][ids[0]] ?? 0) > 0.01 && b.weights[t][ids[0]] < a0.weights[t][ids[0]] - 1e-6) cut++; }
  assert.ok(cut > 100, `${cut}`);
  assert.ok(a.weights.length === b.weights.length);
});

test('regime sizing: causal, within caps, and identical to the base portfolio until states have data', () => {
  const s = universe(5), cut = 1700;
  const full = trendPortfolio(s, { volTarget: 0.1, regime: true });
  const pre = trendPortfolio(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(0, cut)])), { volTarget: 0.1, regime: true });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], full.weights[t]);
  for (const w of full.weights) for (const x of Object.values(w || {})) assert.ok(x <= 0.25 + 1e-9);
  const base = trendPortfolio(s, { volTarget: 0.1 });
  // The first rebalance happens before any state can have 250 observations per state from the 252-day warm-up.
  assert.deepEqual(full.weights[full.start], base.weights[base.start]);
  assert.ok(full.weights.some((w, t) => JSON.stringify(w) !== JSON.stringify(base.weights[t])));
});

test('core and satellite: off changes nothing; on holds the equal-weight core plus a scaled trend book', () => {
  const s = universe(5), ids = Object.keys(s);
  const base = trendPortfolio(s, { volTarget: 0.1 });
  assert.deepEqual(trendPortfolio(s, { volTarget: 0.1, core: 0 }).curve, base.curve);
  const c = trendPortfolio(s, { volTarget: 0.1, core: 0.5 });
  assert.equal(c.start, base.start);
  for (let t = c.start; t < c.weights.length; t++) {
    const live = ids.filter((id) => s[id].length > 0).length;
    const g = Object.values(c.weights[t]).reduce((a, b) => a + b, 0);
    assert.ok(g <= 1 + 1e-9 && g >= 0.5 - 0.02 * ids.length, `gross ${g}`);
    for (const id of ids) assert.ok(c.weights[t][id] >= 0.5 / live - 0.02 - 1e-9, `core held for ${id}`);
  }
  // No look-ahead: weights on a prefix equal the full run.
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(ids.map((k) => [k, s[k].slice(0, cut)])), { volTarget: 0.1, core: 0.5 });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], c.weights[t]);
});

test('blend: one member equals that member; two members average weights and daily returns', () => {
  const u = universe(5, 1800), a = { volTarget: 0.1 }, b = { volTarget: 0.1, rebalance: 5, riskOverlay: false };
  const solo = trendPortfolio(u, a), one = trendPortfolio(u, { blend: [a] });
  assert.deepEqual(one.weights, solo.weights);
  for (let t = solo.start; t < solo.curve.length; t++) assert.ok(Math.abs(one.curve[t] / one.curve[solo.start] - solo.curve[t] / solo.curve[solo.start]) < 1e-12);
  const ra = trendPortfolio(u, a), rb = trendPortfolio(u, b), m = trendPortfolio(u, { blend: [a, b] });
  const t = m.curve.length - 1;
  for (const id of m.ids) assert.ok(Math.abs(m.weights[t][id] - (ra.weights[t][id] + rb.weights[t][id]) / 2) < 1e-12);
  const want = ((ra.curve[t] / ra.curve[t - 1] - 1) + (rb.curve[t] / rb.curve[t - 1] - 1)) / 2;
  assert.ok(Math.abs(m.curve[t] / m.curve[t - 1] - 1 - want) < 1e-12);
  assert.equal(m.members, 2);
});

test('blend and handcrafted rule weights: no look-ahead', () => {
  const u = universe(4, 1700);
  const opts = [{ blend: [{ volTarget: 0.1 }, { volTarget: 0.1, weighting: 'erc' }] }, { volTarget: 0.1, model: { weights: 'handcrafted', fdmFrom: 'forecasts' } }];
  for (const o of opts) {
    const full = trendPortfolio(u, o);
    const cut = 1400, part = trendPortfolio(Object.fromEntries(Object.entries(u).map(([k, v]) => [k, v.slice(0, cut)])), o);
    for (let t = 0; t < cut; t++) assert.deepEqual(part.weights[t], full.weights[t], `weights differ at ${t}`);
  }
});

test('the pre-registered blend book matches the catalog and its members', async () => {
  const { lateBooks, BLEND_MEMBERS } = await import('../scripts/_books.mjs');
  const { engineOptions, BLEND_MEMBERS: CAT } = await import('../ui/catalog.js');
  assert.deepEqual(CAT, BLEND_MEMBERS);
  const b = lateBooks({ volTarget: 0.1, xsTilt: 0 }).blend;
  assert.equal(b.opt.blend.length, BLEND_MEMBERS.length);
  assert.ok(b.opt.blend.every((o) => !o.blend && (o.maxGross ?? 1) <= 1 && !o.core), 'members are unlevered single versions');
  assert.deepEqual(engineOptions('blend'), JSON.parse(JSON.stringify(b.opt)));
});
