import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDailyBars, provenance, qualityLabel } from '../dataquality.js';
import { returnsOf, drawdown, ulcer, valueAtRisk, expectedShortfall, relative, sharpe, downsideDev, turnover, riskReport } from '../risk.js';
import { normCdf, normInv, neweyWestT, blockBootstrap, psr, deflatedSharpe, classifyEvidence, moments } from '../stats.js';
import { evaluate, DEFAULT_TRIALS } from '../evaluate.js';
import { backtest, splitTest } from '../strategies.js';
import { demoBars } from '../api/_lib.js';

const NOW = Date.parse('2026-11-30T21:00:00Z');
const bar = (d, c, o = c) => ({ t: `${d}T05:00:00Z`, o, h: Math.max(o, c) * 1.01, l: Math.min(o, c) * 0.99, c, v: 1e6 });

test('data quality: clean demo history passes; each defect is caught', () => {
  assert.equal(checkDailyBars(demoBars('QC', '1Day', 600, NOW)).severity, 'ok');
  assert.equal(checkDailyBars([]).severity, 'fail');
  const clean = [bar('2026-11-02', 100), bar('2026-11-03', 101), bar('2026-11-04', 102), bar('2026-11-05', 103), bar('2026-11-06', 104)];
  const codes = (bars) => checkDailyBars(bars).issues.map((x) => x.code);
  assert.deepEqual(codes(clean), []);
  assert.ok(codes([...clean, bar('2026-11-06', 104)]).includes('duplicate'));
  assert.ok(codes([clean[1], clean[0], ...clean.slice(2)]).includes('unsorted'));
  assert.ok(codes([...clean, bar('2026-11-07', 105)]).includes('off-calendar'), 'a Saturday');
  assert.ok(codes([...clean, bar('2026-11-09', 52)]).includes('jump'), 'a 50% gap looks like an unadjusted split');
  assert.ok(codes([...clean.slice(0, 2), clean[3], clean[4]]).includes('missing'));
  assert.ok(codes([...clean, { t: '2026-11-09T05:00:00Z', o: 0, h: 1, l: 0, c: 1, v: 0 }]).includes('bad-price'));
  assert.ok(codes([...clean, { ...bar('2026-11-09', 104), h: 90 }]).includes('ohlc'));
  const flat = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((d) => bar(d, 104));
  assert.ok(codes([...clean, ...flat]).includes('stale'));
  assert.equal(checkDailyBars([...clean, bar('2026-11-06', 104)]).ok, false);
  assert.match(qualityLabel(checkDailyBars(clean)), /passed/);
});

test('provenance labels simulated data and states adjustment and survivorship limits', () => {
  const sim = provenance({ provider: 'demo', demo: true, adjustment: 'n/a', timeframe: '1Day', bars: demoBars('P', '1Day', 30, NOW) });
  assert.equal(sim.kind, 'simulated');
  assert.match(sim.limitations[0], /not market history/);
  const real = provenance({ provider: 'alpaca', demo: false, adjustment: 'split', timeframe: '1Day', bars: [], feed: 'iex' });
  assert.equal(real.kind, 'historical');
  assert.ok(real.limitations.some((x) => /dividends are not included/.test(x)) && real.limitations.some((x) => /survivorship/.test(x)));
  assert.ok(provenance({ provider: 'alpaca', demo: false, adjustment: 'all', feed: 'iex' }).limitations.some((x) => /splits and dividends/.test(x)));
});

test('server bars carry provenance and quality; adj=all is passed through', async () => {
  const { getBars } = await import('../api/market.js');
  const d = await getBars('AAPL', '1Y', undefined, 'all');
  assert.equal(d.demo, true);
  assert.equal(d.provenance.kind, 'simulated');
  assert.equal(d.quality.severity, 'ok');
});

test('risk measures: drawdown, recovery, ulcer, VaR/ES, capture and turnover on known series', () => {
  const curve = [100, 110, 99, 88, 110, 121];
  const dd = drawdown(curve);
  assert.ok(Math.abs(dd.maxDD - 0.2) < 1e-12 && dd.peak === 1 && dd.trough === 3 && dd.recovery === 4 && dd.recoveryDays === 1);
  assert.deepEqual(returnsOf([100, 110, 99]).map((x) => +x.toFixed(10)), [0.1, -0.1]);
  assert.equal(ulcer([1, 1, 1]), 0);
  const r = Array.from({ length: 100 }, (_, i) => (i - 49.5) / 1000); // −4.95% … +4.95% evenly
  assert.ok(Math.abs(valueAtRisk(r, 0.95) - 0.04455) < 1e-6);
  assert.ok(expectedShortfall(r, 0.95) > valueAtRisk(r, 0.95));
  const b = r.map((x) => x / 2);
  const rel = relative(r, b);
  assert.ok(Math.abs(rel.beta - 2) < 1e-9 && Math.abs(rel.correlation - 1) < 1e-9);
  assert.ok(Math.abs(rel.upsideCapture - 2) < 1e-9 && Math.abs(rel.downsideCapture - 2) < 1e-9);
  assert.equal(relative(b, b).trackingError, 0);
  assert.equal(sharpe([0.01, 0.01]), 0, 'no variance, no Sharpe');
  assert.ok(downsideDev([0.01, 0.02]) === 0 && downsideDev([-0.01, 0.01]) > 0);
  assert.equal(turnover([{ frac: 1 }, { frac: 1 }, { frac: 0.5 }, { frac: 0.5 }], 2), 1.5);
});

test('statistics: normal CDF/inverse, Newey-West, bootstrap, PSR and DSR behave as theory says', () => {
  assert.ok(Math.abs(normCdf(1.959964) - 0.975) < 1e-6 && Math.abs(normCdf(0) - 0.5) < 1e-9);
  for (const p of [0.001, 0.025, 0.5, 0.9, 0.999]) assert.ok(Math.abs(normCdf(normInv(p)) - p) < 1e-6);
  const noise = Array.from({ length: 1000 }, (_, i) => Math.sin(i * 12.9898) * 0.01);
  const drift = noise.map((x) => x + 0.002);
  assert.ok(Math.abs(neweyWestT(noise).t) < 2.5 && neweyWestT(drift).t > 3);
  const ci = blockBootstrap([drift], (x) => x.reduce((a, b) => a + b, 0) / x.length, { B: 300 });
  assert.ok(ci.lo > 0 && ci.lo < 0.002 && ci.hi > 0.002);
  assert.deepEqual(blockBootstrap([drift], (x) => x[0], { B: 50, seed: 3 }), blockBootstrap([drift], (x) => x[0], { B: 50, seed: 3 }), 'reproducible');
  assert.ok(psr(drift) > 0.99 && psr(noise) < 0.9);
  const one = deflatedSharpe(drift, 1).dsr, many = deflatedSharpe(drift, 1000, 0.01).dsr;
  assert.ok(many < one, 'more trials, harder to pass');
  assert.equal(moments([1, 1, 1]).sd, 0);
});

test('evidence classification follows its documented rules in order', () => {
  const base = { oosYears: 3, active: true, oosTrades: 20, oosExcessAnnual: 0.05, oosMaxDD: 0.1, oosBenchMaxDD: 0.2, oosSharpe: 1, oosBenchSharpe: 0.5, excessCI: { lo: 0.01, hi: 0.09 }, dsr: 0.97, trials: 21, robustShare: 0.8 };
  assert.equal(classifyEvidence(base).key, 'robust');
  assert.equal(classifyEvidence({ ...base, oosYears: 0.5 }).key, 'insufficient');
  assert.equal(classifyEvidence({ ...base, oosExcessAnnual: -0.01 }).key, 'under');
  assert.equal(classifyEvidence({ ...base, oosMaxDD: 0.3, oosSharpe: 0.4 }).key, 'under');
  assert.equal(classifyEvidence({ ...base, oosTrades: 3 }).key, 'insufficient');
  assert.equal(classifyEvidence({ ...base, excessCI: { lo: -0.01, hi: 0.09 } }).key, 'competitive');
  assert.equal(classifyEvidence({ ...base, dsr: 0.6 }).key, 'promising');
  assert.equal(classifyEvidence({ ...base, robustShare: null }).key, 'promising');
  assert.equal(classifyEvidence({ ...base, robustShare: 0.5 }).key, 'promising');
});

test('evaluate: buy-and-hold is labelled the benchmark; benchmark starts at the same open and cost as the strategy', () => {
  const bars = demoBars('EVAL', '1Day', 1500, NOW);
  const bh = backtest(bars, 'buyhold', {}, { costBps: 5 });
  const e = evaluate(bars, bh, splitTest(bars, bh));
  assert.equal(e.evidence.key, 'benchmark');
  assert.ok(Math.abs(e.stats.excessAnnual) < 1e-12, 'buy-and-hold has zero excess over itself');
  assert.ok(Math.abs(bh.curve.at(-1) - bh.bh.at(-1)) < 1e-6);
  const r = backtest(bars, 'smaCross');
  const ev = evaluate(bars, r, splitTest(bars, r));
  assert.ok(ev.full.days > ev.oos.days && ev.stats.trials === DEFAULT_TRIALS);
  assert.ok(['insufficient', 'under', 'competitive', 'promising', 'robust'].includes(ev.evidence.key));
  assert.deepEqual(evaluate(bars, r, splitTest(bars, r)), ev, 'reproducible');
  const rep = riskReport(r.curve, r.bh, r.start, bars.length - 1, r.trades);
  assert.ok(rep.var95 > 0 && rep.es95 >= rep.var95 && rep.maxDD >= 0 && rep.maxDD <= 1);
});

test('regime engine: labels, confidence below certainty, evidence, breadth and no look-ahead', async () => {
  const { prepareRegime, classifyAt, regimeReport, breadthOf, regimeSeries } = await import('../regime.js');
  const up = Array.from({ length: 700 }, (_, i) => { const c = 100 * 1.001 ** i * (1 + 0.004 * Math.sin(i)); return { t: new Date(Date.UTC(2023, 0, 2) + i * 86400000).toISOString(), o: c, h: c * 1.01, l: c * 0.99, c, v: 1 }; });
  const down = up.map((b, i) => ({ ...b, o: 400 / b.o, h: 400 / b.l, l: 400 / b.h, c: 400 / b.c }));
  const a = classifyAt(prepareRegime(up), up.length - 1);
  assert.equal(a.trend, 'Bull');
  assert.ok(a.confidence > 0.5 && a.confidence <= 0.9);
  assert.ok(a.evidence.length >= 6 && a.evidence.some((e) => /200-day/.test(e)));
  assert.equal(classifyAt(prepareRegime(down), down.length - 1).trend, 'Bear');
  assert.equal(classifyAt(prepareRegime(up), 100), null, 'warm-up');
  const s1 = regimeSeries(up), s2 = regimeSeries([...up.slice(0, 600), ...down.slice(600)]);
  assert.deepEqual(s1.slice(0, 600), s2.slice(0, 600), 'labels at a bar never depend on later bars');
  const br = breadthOf([up, up, down]);
  assert.ok(Math.abs(br.above200 - 2 / 3) < 1e-12 && br.n === 3);
  const rep = regimeReport(up, [up, up, up, up, down]);
  assert.ok(rep.now.evidence.some((e) => /Breadth/.test(e)) && rep.macro.available === false && rep.limitations.length >= 3);
  assert.ok(rep.timeline.at(-1).trend === 'Bull' && rep.history.n >= 0);
});

test('break-even cost: the edge per unit of turnover, added to the current cost', async () => {
  const { breakeven } = await import('../evaluate.js');
  assert.equal(breakeven(0.02, 4, 5), 5 + 50, '2% a year over 4× turnover = 50 bps of room per side');
  assert.equal(breakeven(-0.01, 4, 5), null);
  assert.equal(breakeven(0.02, 0, 5), null);
});

test("White's Reality Check: noise strategies are not significant; a real drift is", async () => {
  const { realityCheck } = await import('../stats.js');
  const noise = (seed) => Array.from({ length: 500 }, (_, i) => Math.sin((i + 1) * (seed * 7.13)) * 0.01);
  const many = Array.from({ length: 10 }, (_, k) => noise(k + 1));
  const rc = realityCheck(many, { B: 300 });
  assert.ok(rc.p > 0.05 && rc.K === 10 && rc.n === 500);
  const strong = [...many, noise(42).map((x) => x + 0.003)];
  const rc2 = realityCheck(strong, { B: 300 });
  assert.equal(rc2.best, 10);
  assert.ok(rc2.p < 0.05);
  assert.equal(realityCheck([[0.1, 0.2]]), null, 'too short');
});
