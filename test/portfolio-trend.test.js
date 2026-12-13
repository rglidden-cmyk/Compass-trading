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

test('rebalance tranching: off changes nothing; on averages phase-shifted copies of the same book', () => {
  const s = universe(5), opt = { volTarget: 0.1 };
  const base = trendPortfolio(s, opt);
  assert.deepEqual(trendPortfolio(s, { ...opt, tranches: 1 }).curve, base.curve);
  assert.deepEqual(trendPortfolio(s, { ...opt, phase: 0 }).weights, base.weights);
  const tr = trendPortfolio(s, { ...opt, tranches: 4 });
  assert.equal(tr.tranches, 4);
  const subs = [0, 5, 11, 16].map((phase) => trendPortfolio(s, { ...opt, phase }));
  assert.deepEqual(subs[0].curve, base.curve, 'the first tranche is the untranched book');
  assert.equal(tr.start, Math.max(...subs.map((x) => x.start)));
  assert.equal(subs[1].start, base.start + 5, 'a phase shifts the first decision day');
  for (let t = tr.start + 1; t < tr.curve.length; t++) {
    const want = subs.reduce((a, x) => a + x.curve[t] / x.curve[t - 1] - 1, 0) / 4;
    assert.ok(Math.abs(tr.curve[t] / tr.curve[t - 1] - 1 - want) < 1e-12, `return t=${t}`);
    for (const id of Object.keys(s)) {
      const w = subs.reduce((a, x) => a + (x.weights[t][id] ?? 0), 0) / 4;
      assert.ok(Math.abs(tr.weights[t][id] - w) < 1e-12 && tr.weights[t][id] <= 0.25 + 1e-12);
    }
  }
  // Rebalances are spread over the cycle: the combined weights change on more distinct days than one tranche's do.
  const changes = (r) => r.weights.filter((w, t) => t > r.start && JSON.stringify(w) !== JSON.stringify(r.weights[t - 1])).length;
  assert.ok(changes(tr) > 2 * changes(base), `${changes(tr)} vs ${changes(base)}`);
  // No look-ahead: weights on a prefix equal the full run.
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(Object.keys(s).map((k) => [k, s[k].slice(0, cut)])), { ...opt, tranches: 4 });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], tr.weights[t]);
});

test('drift: off changes nothing; on, holdings move with their prices between trades and the accounting adds up', () => {
  const s = universe(5), opt = { volTarget: 0.1 };
  const base = trendPortfolio(s, opt);
  assert.deepEqual(trendPortfolio(s, { ...opt, drift: false, lag: 0 }).curve, base.curve);
  const d = trendPortfolio(s, { ...opt, drift: true });
  const { close } = alignBars(s), ids = Object.keys(s);
  const R = (id, t) => (close[id][t] != null && close[id][t - 1] != null ? close[id][t] / close[id][t - 1] - 1 : 0);
  let moved = 0;
  for (let t = d.start + 1; t < d.curve.length; t++) {
    // The day's return is yesterday's holdings times today's price moves (idle cash earns 0) ...
    const r = ids.reduce((a, id) => a + (d.weights[t - 1][id] || 0) * R(id, t), 0);
    const g = d.curve[t] / d.curve[t - 1] - 1;
    const traded = ids.some((id) => Math.abs(d.weights[t][id] - (d.weights[t - 1][id] * (1 + R(id, t))) / (1 + r)) > 1e-12);
    // ... less costs on a day it trades; on any other day, each holding is yesterday's grown by its own price.
    if (!traded) { assert.ok(Math.abs(g - r) < 1e-12, `return t=${t}`); if (ids.some((id) => d.weights[t][id] !== d.weights[t - 1][id])) moved++; }
    else assert.ok(g <= r + 1e-12, `costs t=${t}`);
  }
  assert.ok(moved > 100, `holdings drifted on ${moved} days`);
  // Fixed fractions never change between rebalances.
  const still = base.weights.filter((w, t) => t > base.start && JSON.stringify(w) !== JSON.stringify(base.weights[t - 1])).length;
  assert.ok(still < moved / 5, `${still} changes without drift vs ${moved} with`);
  // No look-ahead.
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(ids.map((k) => [k, s[k].slice(0, cut)])), { ...opt, drift: true });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], d.weights[t]);
});

test('lag: a decision is traded at the next close; the same holdings arrive one day later, with no look-ahead', () => {
  const s = universe(5), opt = { volTarget: 0.1 };
  const base = trendPortfolio(s, opt), late = trendPortfolio(s, { ...opt, lag: 1 });
  assert.equal(late.start, base.start + 1, 'the book is invested from the day after the first decision');
  for (let t = 1; t < base.weights.length; t++) assert.deepEqual(late.weights[t], base.weights[t - 1], `t=${t}`);
  assert.notDeepEqual(late.curve, base.curve);
  // A lag longer than the rebalance cycle is cut to one day less than the cycle.
  assert.deepEqual(trendPortfolio(s, { ...opt, rebalance: 5, lag: 30 }).weights, trendPortfolio(s, { ...opt, rebalance: 5, lag: 4 }).weights);
  // No look-ahead, with drift too: weights on a prefix equal the full run.
  const both = trendPortfolio(s, { ...opt, lag: 1, drift: true });
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(Object.keys(s).map((k) => [k, s[k].slice(0, cut)])), { ...opt, lag: 1, drift: true });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], both.weights[t]);
});

test('tranches with drift: each tranche keeps its own capital from the common start', () => {
  const s = universe(5), opt = { volTarget: 0.1, drift: true };
  const tr = trendPortfolio(s, { ...opt, tranches: 4 });
  const subs = [0, 5, 11, 16].map((phase) => trendPortfolio(s, { ...opt, phase }));
  const at = (t) => subs.map((x) => x.curve[t] / x.curve[tr.start]);
  for (let t = tr.start; t < tr.curve.length; t += 37) {
    const v = at(t), sum = v.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(tr.curve[t] - sum / 4) < 1e-12, `equity t=${t}`);
    for (const id of Object.keys(s)) assert.ok(Math.abs(tr.weights[t][id] - subs.reduce((a, x, j) => a + v[j] * (x.weights[t][id] ?? 0), 0) / sum) < 1e-12);
  }
  assert.equal(tr.curve[tr.start], 1);
});

test('trades: the engine lists every trade it made; they add up to its turnover, also with drift and tranches', () => {
  const s = universe(5);
  for (const opt of [{ volTarget: 0.1 }, { volTarget: 0.1, drift: true, lag: 1 }]) {
    const r = trendPortfolio(s, opt), years = (r.dates.length - 1 - r.start) / 252;
    const total = r.trades.reduce((a, x) => a + Object.values(x.d).reduce((b, d) => b + Math.abs(d), 0), 0);
    assert.ok(Math.abs(total / years - r.turnoverPerYear) < 1e-9, `${total / years} vs ${r.turnoverPerYear}`);
    assert.ok(r.trades.length > 20 && r.trades.length < r.dates.length / 5, `${r.trades.length} trading days`);
    // Without drift, holdings only change on trading days, by exactly the traded amounts.
    if (!opt.drift) for (const { t, d } of r.trades) for (const [id, x] of Object.entries(d)) assert.ok(Math.abs(r.weights[t][id] - (r.weights[t - 1]?.[id] ?? 0) - x) < 1e-12);
  }
  // Tranched: the combined trades are each tranche's trades at a quarter of the size.
  const tr = trendPortfolio(s, { volTarget: 0.1, tranches: 4 });
  for (let i = 1; i < tr.trades.length; i++) assert.ok(tr.trades[i].t > tr.trades[i - 1].t);
  const t0 = tr.trades.find((x) => x.t > tr.start);
  for (const [id, x] of Object.entries(t0.d)) assert.ok(Math.abs(tr.weights[t0.t][id] - tr.weights[t0.t - 1][id] - x) < 1e-12);
});

test('tradeRate: off changes nothing; at 0.5 each trade goes half way, exits close fully, no look-ahead, caps hold', () => {
  const s = universe(5), opt = { volTarget: 0.1 };
  const base = trendPortfolio(s, opt);
  for (const tradeRate of [1, 0, 2, undefined]) assert.deepEqual(trendPortfolio(s, { ...opt, tradeRate }).curve, base.curve, `tradeRate ${tradeRate} is off`);
  const half = trendPortfolio(s, { ...opt, tradeRate: 0.5 });
  assert.equal(half.start, base.start);
  // A decision's targets do not depend on what is held, so on a day the champion trades a fund, its new holding is the
  // target. On that day the half-rate book, if it trades the fund too, ends half way from its own holding to it.
  const tradedOn = new Map(half.trades.map((x) => [x.t, x.d]));
  let checked = 0, closes = 0;
  for (const { t, d } of base.trades) for (const id of Object.keys(d)) {
    if (!tradedOn.get(t)?.[id]) continue;
    const full = base.weights[t][id], old = half.weights[t - 1]?.[id] ?? 0;
    const want = full === 0 ? 0 : old + 0.5 * (full - old);
    assert.ok(Math.abs(half.weights[t][id] - want) < 1e-12, `t=${t} ${id}: ${half.weights[t][id]} vs ${want}`);
    checked++; if (full === 0 && old) closes++;
  }
  assert.ok(checked > 50 && closes > 0, `${checked} trades checked, ${closes} complete closes`);
  assert.ok(half.turnoverPerYear < base.turnoverPerYear, `turnover ${half.turnoverPerYear} vs ${base.turnoverPerYear}`);
  // With drift as well: no holding ends a trade above the per-fund cap, and weights on a prefix equal the full run.
  const both = trendPortfolio(s, { ...opt, tradeRate: 0.5, drift: true, lag: 1 });
  for (const { t, d } of both.trades) for (const id of Object.keys(d)) assert.ok(both.weights[t][id] <= 0.25 + 1e-12, `t=${t} ${id}`);
  const cut = 1900, pre = trendPortfolio(Object.fromEntries(Object.keys(s).map((k) => [k, s[k].slice(0, cut)])), { ...opt, tradeRate: 0.5, drift: true, lag: 1 });
  for (let t = 0; t < cut; t++) assert.deepEqual(pre.weights[t], both.weights[t]);
  // Its trades still add up to its turnover.
  const years = (both.dates.length - 1 - both.start) / 252, total = both.trades.reduce((a, x) => a + Object.values(x.d).reduce((b, v) => b + Math.abs(v), 0), 0);
  assert.ok(Math.abs(total / years - both.turnoverPerYear) < 1e-9);
});

test('equal rule weights with half-way trading together (equal-partial, A-006): no look-ahead, and it is neither parent', () => {
  const s = universe(5), cut = 1900, opt = { volTarget: 0.1, tradeRate: 0.5, model: { weights: 'equal' } };
  const prefix = () => Object.fromEntries(Object.keys(s).map((k) => [k, s[k].slice(0, cut)]));
  // As registered, and under A-003's realistic accounting: weights and the curve on a prefix equal the full run's.
  for (const o of [opt, { ...opt, drift: true, lag: 1, costBps: 20 }]) {
    const full = trendPortfolio(s, o), pre = trendPortfolio(prefix(), o);
    assert.ok(full.trades.length > 20, `${full.trades.length} trades`);
    for (let t = 0; t < cut; t++) { assert.deepEqual(pre.weights[t], full.weights[t], `t=${t}`); assert.equal(pre.curve[t], full.curve[t], `t=${t}`); }
  }
  const both = trendPortfolio(s, opt);
  assert.notDeepEqual(both.curve, trendPortfolio(s, { volTarget: 0.1, tradeRate: 0.5 }).curve, 'equal weights should change the book');
  assert.notDeepEqual(both.curve, trendPortfolio(s, { volTarget: 0.1, model: { weights: 'equal' } }).curve, 'half-way trading should change the book');
});
