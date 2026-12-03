import test from 'node:test';
import assert from 'node:assert/strict';
import { STRATEGIES, backtest, splitTest, verdict, ema, describeRule, FORMULAS, NOT_OPTIMIZABLE } from '../strategies.js';
import { parseCommand } from '../core.js';
import { demoBars } from '../api/_lib.js';

const day = (i) => new Date(Date.UTC(2015, 0, 1) + i * 86400000).toISOString();
const mk = (closes) => closes.map((c, i) => ({ t: day(i), o: c, h: c * 1.01, l: c * 0.99, c, v: 1000 }));

test('buy and hold matches the benchmark minus one entry cost', () => {
  const bars = mk(Array.from({ length: 50 }, (_, i) => 100 + i));
  const r = backtest(bars, 'buyhold', {}, { costBps: 0 });
  // signal at close of bar 0, fill at open of bar 1 (=101), end close 149
  assert.equal(r.trades[0].i, 1);
  assert.ok(Math.abs(r.curve.at(-1) - 10000 * 149 / 101) < 1e-6);
  const withCost = backtest(bars, 'buyhold', {}, { costBps: 10 });
  assert.ok(withCost.curve.at(-1) < r.curve.at(-1));
});

test('no lookahead: changing future prices never changes earlier decisions', () => {
  const bars = demoBars('LOOK', '1Day', 900);
  for (const key of Object.keys(STRATEGIES).filter((k) => k !== 'custom')) {
    const a = backtest(bars, key);
    const changed = bars.map((b, i) => (i > 600 ? { ...b, o: b.o * 3, h: b.h * 3, l: b.l * 3, c: b.c * 3 } : b));
    const b = backtest(changed, key);
    const early = (r) => r.trades.filter((t) => t.i <= 600).map((t) => `${t.side}${t.i}`).join(',');
    assert.equal(early(a), early(b), key);
    assert.deepEqual(a.curve.slice(0, 600), b.curve.slice(0, 600), key);
  }
});

test('every strategy runs on long demo history and produces sane metrics', () => {
  const bars = demoBars('RUN', '1Day', 1500);
  for (const key of Object.keys(STRATEGIES).filter((k) => k !== 'custom')) {
    const r = backtest(bars, key);
    const m = r.metrics;
    assert.ok(Number.isFinite(m.totalPct) && m.maxDDPct >= 0 && m.maxDDPct <= 100, key);
    assert.ok(m.exposurePct >= 0 && m.exposurePct <= 100.0001, key);
    // trades alternate buy, sell, buy...
    if (r.continuous) assert.ok(r.weights.every((w) => w >= 0 && w <= 1.0000001), `${key} weights out of range`);
    else r.trades.forEach((t, k) => assert.equal(t.side, k % 2 === 0 ? 'buy' : 'sell', `${key} trade ${k}`));
    const s = splitTest(bars, r);
    assert.ok(s.inSample.strat && s.outSample.strat, key);
    assert.ok(verdict(r, s).length >= 2, key);
  }
});

test('golden cross trades the crossover in a simple up-then-down series', () => {
  const up = Array.from({ length: 300 }, (_, i) => 100 + i);
  const down = Array.from({ length: 300 }, (_, i) => 399 - i * 1.5);
  const r = backtest(mk([...up, ...down]), 'smaCross', { fast: 10, slow: 30 }, { costBps: 0 });
  assert.equal(r.trades[0].side, 'buy');
  const sell = r.trades.find((t) => t.side === 'sell');
  assert.ok(sell && sell.i > 300 && sell.i < 330, `sell at ${sell?.i}`);
});

test('stop-loss exits at the stop (or the open on a gap)', () => {
  const closes = [100, 100, 100, 100, 100, 90, 89, 88];
  const bars = mk(closes);
  bars[5] = { t: day(5), o: 97, h: 97, l: 89, c: 90, v: 1 };
  const r = backtest(bars, 'buyhold', {}, { costBps: 0, stopPct: 5 });
  const s = r.trades.find((t) => t.stop);
  assert.ok(s, 'stop should trigger');
  assert.equal(s.price, 95);
  bars[5] = { t: day(5), o: 92, h: 92, l: 89, c: 90, v: 1 }; // gaps through the stop
  const g = backtest(bars, 'buyhold', {}, { costBps: 0, stopPct: 5 }).trades.find((t) => t.stop);
  assert.equal(g.price, 92);
});

test('custom rule: RSI crosses below 30 to enter, price above SMA 10 to exit', () => {
  const bars = demoBars('CUST', '1Day', 800);
  const params = {
    entry: { a: { k: 'rsi', n: 14 }, op: 'xb', b: { k: 'value', v: 30 } },
    exit: { a: { k: 'close' }, op: '>', b: { k: 'sma', n: 10 } },
  };
  const r = backtest(bars, 'custom', params);
  assert.ok(r.trades.length > 0);
  assert.match(r.trades[0].reason, /RSI\(14\) crosses below 30/);
  assert.equal(describeRule(params.exit), 'price is above SMA(10)');
});

test('ema seeds with an SMA and tracks a constant series', () => {
  const e = ema([2, 2, 2, 2, 2], 3);
  assert.deepEqual(e, [null, null, 2, 2, 2]);
});

test('parser routes strategy phrases to BT', () => {
  for (const s of ['backtest', 'strategy lab', 'algorithms', 'AAPL BT', 'try a strategy']) assert.equal(parseCommand(s, 'MSFT').code, 'BT', s);
});

test('new indicators: ATR, ADX, Ichimoku basics', async () => {
  const { atr, adx, ichimoku } = await import('../strategies.js');
  // constant range of 2 each bar, no gaps -> ATR = 2
  const flat = Array.from({ length: 40 }, (_, i) => ({ t: day(i), o: 100, h: 101, l: 99, c: 100, v: 1 }));
  assert.ok(Math.abs(atr(flat, 14).at(-1) - 2) < 1e-9);
  assert.equal(atr(flat, 14)[13], null);
  // steady uptrend -> +DI above -DI and strong ADX
  const up = Array.from({ length: 120 }, (_, i) => ({ t: day(i), o: 100 + i, h: 101 + i, l: 99.5 + i, c: 100.8 + i, v: 1 }));
  const a = adx(up, 14);
  assert.ok(a.pdi.at(-1) > a.mdi.at(-1));
  assert.ok(a.adx.at(-1) > 25);
  const ich = ichimoku(up);
  assert.equal(ich.spanB[70], null); // needs 52 + 26 bars
  assert.ok(ich.spanA.at(-1) < up.at(-1).c && ich.ten.at(-1) > ich.kij.at(-1));
});

test('all 24 strategies (16 classics, the Composite, ML, Regime switch, both Super Ensembles, Quant Ensembles v3 and v3.1 and the Counsel score) trade on a long demo series', () => {
  const bars = demoBars('ALL16', '1Day', 2000);
  const keys = Object.keys(STRATEGIES).filter((k) => k !== 'custom');
  assert.equal(keys.length, 24);
  for (const key of keys) {
    const r = backtest(bars, key);
    assert.ok(r.trades.length >= 1, `${key} made no trades`);
  }
});

test('realized volatility: zero for a steady trend, √252 × daily σ otherwise', async () => {
  const { realizedVol } = await import('../strategies.js');
  const steady = Array.from({ length: 40 }, (_, i) => 100 * 1.01 ** i);
  assert.ok(realizedVol(steady, 20).at(-1) < 1e-9, 'constant daily return has no volatility');
  assert.equal(realizedVol(steady, 20)[19], null, 'needs n returns');
  const zig = Array.from({ length: 41 }, (_, i) => 100 * (i % 2 ? 1.02 : 1));
  const r = Math.log(1.02);
  assert.ok(Math.abs(realizedVol(zig, 20).at(-1) - r * Math.sqrt(252)) < 1e-9, 'alternating ±2% returns: σ = ln(1.02)');
});

test('Compass Composite: four votes, buy at 3+, sell at 1 or less, reasons name every vote', async () => {
  const { compassVotes, FORMULAS } = await import('../strategies.js');
  const p = STRATEGIES.compass.params;
  const ctx = (o) => ({ c: Array(300).fill(100), tr: Array(300).fill(90), f: Array(300).fill(101), s: Array(300).fill(100), vs: Array(300).fill(0.2), vl: Array(300).fill(0.2), ...o });
  const base = ctx({});
  base.c[299 - p.skipN] = 110; base.c[299 - p.momN] = 100;
  const all = compassVotes(base, 299, p);
  assert.equal(all.score, 4);
  assert.deepEqual(all.votes, { trend: true, momentum: true, align: true, calm: true });
  assert.match(all.text, /12-1 month momentum \+10\.0% yes/);
  const stormy = { ...base, vs: Array(300).fill(0.4) }; // volatility 2x normal
  assert.equal(compassVotes(stormy, 299, p).votes.calm, false);
  assert.equal(compassVotes(stormy, 299, p).score, 3);
  assert.equal(STRATEGIES.compass.signal(stormy, 299, false, p).action, 'buy', '3 votes is enough to buy');
  const weak = { ...stormy, tr: Array(300).fill(120), f: Array(300).fill(99) }; // below trend, EMAs crossed down
  assert.equal(compassVotes(weak, 299, p).score, 1);
  assert.equal(STRATEGIES.compass.signal(weak, 299, true, p).action, 'sell');
  const two = { ...stormy, tr: Array(300).fill(120) };
  assert.equal(compassVotes(two, 299, p).score, 2);
  assert.equal(STRATEGIES.compass.signal(two, 299, true, p), null, 'hysteresis: 2 votes keeps a position');
  assert.equal(STRATEGIES.compass.signal(two, 299, false, p), null, 'and does not open one');
  assert.equal(compassVotes(base, 100, p), null, 'no votes before the warm-up');
  for (const k of Object.keys(STRATEGIES)) assert.ok(FORMULAS[k], `${k} has a formula`);
});

test('scenarios: real tickers, weekday starts, enough history before and after', async () => {
  const { SCENARIOS } = await import('../scenarios.js');
  assert.ok(SCENARIOS.length >= 8);
  const earliest = Date.parse('2017-03-01'); // replay needs ~3 months of daily history before the start
  for (const s of SCENARIOS) {
    const t = Date.parse(s.start + 'T00:00:00Z');
    const dow = new Date(t).getUTCDay();
    assert.ok(dow >= 1 && dow <= 5, `${s.id} starts on a weekend`);
    assert.ok(t >= earliest && t < Date.now() - 45 * 86400000, `${s.id} outside replay window`);
    assert.match(s.sym, /^[A-Z]{2,5}$/);
    assert.ok(s.desc.length > 40 && s.practice.length > 20);
  }
});

test('richer metrics: Sortino, Calmar, profit factor and trade extremes are consistent', async () => {
  const { backtest } = await import('../strategies.js');
  const r = backtest(demoBars('MET', '1Day', 1500), 'rsi2');
  const m = r.metrics;
  assert.ok(m.trades > 5);
  assert.ok(m.avgWinPct > 0 && m.avgLossPct <= 0);
  assert.ok(m.bestTradePct >= m.avgWinPct && m.worstTradePct <= m.avgLossPct);
  const sells = r.trades.filter((t) => t.side === 'sell');
  const w = sells.filter((t) => t.pnlPct > 0).reduce((a, t) => a + t.pnlPct, 0), l = -sells.filter((t) => t.pnlPct <= 0).reduce((a, t) => a + t.pnlPct, 0);
  assert.ok(Math.abs(m.profitFactor - w / l) < 1e-9);
  assert.ok(Number.isFinite(m.sortino) && Number.isFinite(m.calmar));
});

test('optimizer: research picks, validation chooses, the final test never influences the choice', async () => {
  const { optimize, candidates } = await import('../strategies.js');
  assert.deepEqual(candidates(50), [25, 38, 50, 63, 75, 100]);
  assert.deepEqual(candidates(2), [1, 2, 3, 4]);
  const bars = demoBars('OPT', '1Day', 1800);
  const o = optimize(bars, 'smaCross');
  assert.ok(o.runs > 5 && o.finalists.length >= 2 && o.finalists.length <= 6);
  assert.ok(o.finalists.some((f) => JSON.stringify(f.params) === JSON.stringify(o.defaults)), 'defaults always compete in validation');
  assert.ok(o.validationSharpe.tuned >= (o.validationSharpe.defaults ?? -Infinity), 'the chosen settings won validation');
  assert.ok(o.tunedResult.final.strat && o.defaultsResult.final.strat && o.finalFrom > o.validationFrom);
  const n = bars.length;
  const changed = bars.map((b, i) => (i > n * 0.81 ? { ...b, o: b.o * 2, h: b.h * 2, l: b.l * 2, c: b.c * 2 } : b));
  assert.deepEqual(optimize(changed, 'smaCross').tuned, o.tuned, 'final-test prices cannot change the choice');
  assert.throws(() => optimize(bars, 'ml'), /no settings/);
});

test('volatility targeting sizes entries below 100% when volatility is high, and never peeks ahead', async () => {
  const { backtest } = await import('../strategies.js');
  const bars = demoBars('VT', '1Day', 1500);
  const r = backtest(bars, 'smaCross', {}, { volTarget: 10 });
  const buys = r.trades.filter((t) => t.side === 'buy');
  assert.ok(buys.length && buys.every((t) => t.frac > 0 && t.frac <= 1));
  assert.ok(buys.some((t) => t.frac < 1), 'a 10% target is below demo volatility, so entries are scaled');
  assert.ok(r.metrics.maxDDPct < backtest(bars, 'smaCross').metrics.maxDDPct, 'smaller positions, smaller drops');
  const changed = bars.map((b, i) => (i > 1000 ? { ...b, o: b.o * 3, h: b.h * 3, l: b.l * 3, c: b.c * 3 } : b));
  assert.deepEqual(backtest(changed, 'smaCross', {}, { volTarget: 10 }).curve.slice(0, 1000), r.curve.slice(0, 1000));
});

test('ATR trailing stop exits below the best close, then waits for the strategy to reset', async () => {
  const { backtest } = await import('../strategies.js');
  const bars = demoBars('TRAIL', '1Day', 1500);
  const r = backtest(bars, 'smaCross', {}, { trailAtr: 2 });
  const stops = r.trades.filter((t) => t.stop);
  assert.ok(stops.length > 0);
  r.trades.forEach((t, k) => assert.equal(t.side, k % 2 === 0 ? 'buy' : 'sell'));
  // After each stop, the next buy needs a fresh golden cross, so it is never the very next day.
  for (const s of stops) {
    const next = r.trades.find((t) => t.side === 'buy' && t.i > s.i);
    if (next) assert.ok(next.i > s.i + 1);
  }
});

test('Super Ensemble v2: weights use only returns already earned (no look-ahead)', async () => {
  const { adaptivePrepare } = await import('../strategies.js');
  const bars = demoBars('ADAPT', '1Day', 1100);
  const p = { ...STRATEGIES.superAdaptive.params, ml: 0 };
  const full = adaptivePrepare(bars, p);
  const cut = 900;
  const part = adaptivePrepare(bars.slice(0, cut), p);
  let checked = 0;
  for (let i = 0; i < cut; i++) {
    if (part.score[i] == null) { assert.equal(full.score[i], null); continue; }
    assert.ok(Math.abs(part.score[i] - full.score[i]) < 1e-12, `score differs at ${i}`);
    assert.ok(Math.abs(part.wsum[i] - full.wsum[i]) < 1e-12, `weight differs at ${i}`);
    checked++;
  }
  assert.ok(checked > 300, `only ${checked} bars checked`);
});

test('Super Ensemble v2: trusts members that earned returns, discounts look-alikes, abstains when nobody has', async () => {
  const { adaptivePrepare, ADAPTIVE_MEMBERS } = await import('../strategies.js');
  // A steady uptrend: trend followers earn returns and get weight; agreement is high.
  const up = Array.from({ length: 800 }, (_, i) => { const c = 100 * Math.exp(0.0008 * i + 0.01 * Math.sin(i / 7)); return { t: `d${i}`, o: c, h: c * 1.005, l: c * 0.995, c, v: 1e6 }; });
  const a = adaptivePrepare(up, { ...STRATEGIES.superAdaptive.params, ml: 0 });
  const last = up.length - 1;
  assert.ok(a.wsum[last] > 0, 'someone should be trusted in a clean uptrend');
  assert.ok(a.score[last] >= 0.6, `agreement ${a.score[last]}`);
  assert.equal(a.keys.length, ADAPTIVE_MEMBERS.length);
  // A steady downtrend: being long loses, so no member earns positive weight -> abstain (score 0, wsum 0).
  const down = up.map((b, i) => { const c = 100 * Math.exp(-0.0008 * i + 0.01 * Math.sin(i / 7)); return { ...b, o: c, h: c * 1.005, l: c * 0.995, c }; });
  const d = adaptivePrepare(down, { ...STRATEGIES.superAdaptive.params, ml: 0 });
  assert.ok(d.wsum[last] < STRATEGIES.superAdaptive.params.minWeight, `weight ${d.wsum[last]} should be below the abstain threshold`);
  const bt = backtest(down, 'superAdaptive', { ml: 0 });
  assert.ok(bt.trades.filter((t) => t.side === 'buy' || t.action === 'buy').length <= 2, 'should mostly stay in cash in a downtrend');
  assert.match(FORMULAS.superAdaptive, /correlation/);
  assert.ok(NOT_OPTIMIZABLE.has('superAdaptive'));
});
