import test from 'node:test';
import assert from 'node:assert/strict';
import { overScore, nextSteps, whyText, verify, verifyBatch, luckyPasses, screen, splitBatchCsv, publicSummary, badgeSvg, dataFlags, skillScore, fnv1a, lossFloor, missingPeriods } from '../verify.js';
import { sampleCsv } from '../ui/verify-samples.js';
import { pbo, normInv, deflatedSharpe, passByLuck } from '../stats.js';
import { parseReturnsCsv } from '../validate.js';
import { lcg, gauss } from './helpers/synthetic.js';

// Business-day dates from 2012, n rows.
function dates(n) {
  const out = []; let t = Date.UTC(2012, 0, 2);
  while (out.length < n) { const d = new Date(t); if (d.getUTCDay() % 6) out.push(d.toISOString().slice(0, 10)); t += 864e5; }
  return out;
}
const series = (n, seed, mu, vol) => { const r = lcg(seed); return Array.from({ length: n }, () => mu + vol * gauss(r)); };

const N = 2520; // ~10 years
const D = dates(N);
const bench = series(N, 99, 0.0003, 0.011);

test('honest edge: verified or promising, score high, deterministic id', () => {
  const r = series(N, 1, 0.0006, 0.004).map((x, i) => x + bench[i]); // benchmark plus a steady, modest alpha
  const a = verify({ dates: D, returns: r, benchmark: bench }, { name: 'honest', trials: 3, holdoutStart: D[Math.floor(N * 0.7)] });
  const b = verify({ dates: D, returns: r, benchmark: bench }, { name: 'honest', trials: 3, holdoutStart: D[Math.floor(N * 0.7)] });
  assert.equal(a.ok, true);
  assert.ok(['verified', 'promising'].includes(a.verdict.key), a.verdict.key + ' ' + a.reasons.join(' | '));
  assert.ok(a.score.score >= 55, `score ${a.score.score}`);
  assert.equal(a.id, b.id);
  assert.deepEqual(a.score, b.score);
});

test('pure noise picked as the best of 40 variants: likely overfit', () => {
  const vars = Array.from({ length: 40 }, (_, k) => series(N, 200 + k, 0.0002, 0.01));
  const sh = (x) => x.reduce((s, v) => s + v, 0);
  const isEnd = Math.floor(N * 0.7);
  vars.sort((x, y) => sh(y.slice(0, isEnd)) - sh(x.slice(0, isEnd)));
  const [best, ...rest] = vars;
  const rep = verify({ dates: D, returns: best, benchmark: bench, variants: rest.map((v, i) => ({ name: `v${i}`, returns: v })) }, { name: 'lucky', trials: 40 });
  assert.equal(rep.ok, true);
  assert.ok(['overfit', 'under', 'unproven'].includes(rep.verdict.key), rep.verdict.key);
  assert.ok(rep.stats.pbo != null && rep.stats.pbo > 0.3, `pbo ${rep.stats.pbo}`);
  assert.ok(rep.score.score < 60, `score ${rep.score.score}`);
});

test('look-ahead: knows each day\'s direction (long and short) → data problem', () => {
  const px = series(N, 7, 0.0003, 0.012);
  const peek = px.map((x) => Math.abs(x) * 0.8); // always on the right side of the same day's move
  const rep = verify({ dates: D, returns: peek }, { name: 'peeker', trials: 1, prices: px });
  assert.equal(rep.verdict.key, 'data');
  assert.ok(rep.flags.some((f) => f.id === 'win-rate' || f.id === 'sharpe-too-high'));
});

test('bad data: extreme returns and unreadable CSV are reported, not verified', () => {
  const r = series(N, 3, 0.0004, 0.01); r[100] = 3; // +300% in a day
  assert.equal(verify({ dates: D, returns: r }, {}).verdict.key, 'data');
  const bad = verify({ csv: 'hello\nworld' }, {});
  assert.equal(bad.ok, false);
  assert.equal(bad.verdict.key, 'data');
});

test('same-day check only fires when the strategy also shorts', () => {
  const px = series(600, 5, 0.0003, 0.012);
  const longOnly = px.map((x) => (x > -1 ? 0.5 * x : 0));
  assert.ok(!dataFlags(dates(600), longOnly, { prices: px }).some((f) => f.id === 'same-day'));
});

test('skill score formula: bounds and penalties', () => {
  const top = skillScore({ dsr: 1, oosSharpe: 2, robustShare: 1, pboValue: 0, haveYears: 10, minYears: 2, flags: [] });
  assert.equal(top.score, 100);
  const pen = skillScore({ dsr: 1, oosSharpe: 2, robustShare: 1, pboValue: 0, haveYears: 10, minYears: 2, flags: [{ level: 'critical' }, { level: 'warning' }] });
  assert.equal(pen.score, 25); // a critical flag caps the score
  const warn = skillScore({ dsr: 1, oosSharpe: 2, robustShare: 1, pboValue: 0, haveYears: 10, minYears: 2, flags: [{ level: 'warning' }] });
  assert.equal(warn.score, 95);
  assert.equal(skillScore({ dsr: 0, oosSharpe: -1, robustShare: 0, pboValue: 1, haveYears: 0, minYears: 5, flags: [{ level: 'critical' }] }).score, 0);
});

test('batch: split one CSV by strategy_id, rank, screen with thresholds', () => {
  const rows = ['date,strategy_id,return,benchmark'];
  const good = series(N, 11, 0.0009, 0.008), meh = series(N, 12, 0.0001, 0.012);
  for (let i = 0; i < N; i++) { rows.push(`${D[i]},alpha,${good[i]},${bench[i]}`); rows.push(`${D[i]},beta,${meh[i]},${bench[i]}`); }
  const parts = splitBatchCsv(rows.join('\n'));
  assert.deepEqual(parts.map((p) => p.id).sort(), ['alpha', 'beta']);
  const res = verifyBatch(parts.map((p) => ({ id: p.id, csv: p.csv, meta: { trials: 2 } })));
  assert.equal(res.total, 2);
  assert.equal(res.rows[0].id, 'alpha');
  assert.ok(res.rows[0].report.score.score >= res.rows[1].report.score.score);
  const strict = screen(res.rows[0].report, { minYears: 50, minScore: 0, minDsr: 0, maxDrawdown: 1, maxPbo: 1 });
  assert.equal(strict.pass, false);
});

test('batch: a file whose "strategy" column holds returns is one strategy, not one per day', () => {
  const one = ['date,strategy,benchmark', ...D.slice(0, 80).map((d, i) => `${d},${(i % 7 - 3) / 1000},${bench[i]}`)].join('\n');
  assert.deepEqual(splitBatchCsv(one), []);
  const pct = ['date,strategy', ...D.slice(0, 80).map((d, i) => `${d},${(i % 5 - 2) / 10}%`)].join('\n');
  assert.deepEqual(splitBatchCsv(pct), []);
  const named = ['date,strategy,return', ...D.slice(0, 80).flatMap((d, i) => [`${d},alpha,${(i % 7 - 3) / 1000}`, `${d},beta,${(i % 5 - 2) / 1000}`])].join('\n');
  assert.deepEqual(splitBatchCsv(named).map((p) => p.id).sort(), ['alpha', 'beta']);
});

test('public summary and badge carry no return series and escape text', () => {
  const rep = verify({ dates: D, returns: series(N, 1, 0.0009, 0.008), benchmark: bench }, { name: '<script>x</script>', trials: 2 });
  const sum = publicSummary(rep);
  assert.ok(!('returns' in sum) && !JSON.stringify(sum).includes('curve'));
  const svg = badgeSvg({ ...sum, label: '<b>Verified</b>' });
  assert.ok(!svg.includes('<b>') && svg.includes('&lt;b&gt;'));
  assert.match(badgeSvg(null), /not verified/);
});

test('pbo: the same trades at another size are one candidate, not a rival that ties', () => {
  const r = lcg(3), T = 1600, a = Array.from({ length: T }, () => 0.0004 + 0.01 * gauss(r)), b = Array.from({ length: T }, () => 0.01 * gauss(r)), c = Array.from({ length: T }, () => 0.01 * gauss(r));
  const of = (...cols) => pbo(a.map((_, t) => cols.map((f) => +f(t).toFixed(6)))), x = (v, k = 1) => (t) => v[t] * k;
  // Two equal columns used to give 100%, and 1x beside 2x whatever the rounding decided.
  for (const only of [[x(a), x(a)], [x(a), x(a, 2)], [x(a, 0.5), x(a), x(a, 3)]]) assert.equal(of(...only), null);
  assert.deepEqual([of(x(a), x(a, 2), x(b), x(c)).pbo, of(x(a), x(a, 2), x(b), x(c)).variants], [of(x(a), x(b), x(c)).pbo, 3]);
  // Real versions stay apart: one that costs more, one that sits out a few days, one that takes the other side.
  assert.equal(of(x(a), (t) => a[t] - 0.0001).variants, 2); assert.equal(of(x(a), (t) => (t % 100 ? a[t] : 0)).variants, 2); assert.equal(of(x(a), x(a, -1)).variants, 2);
  // In a report: not "overfit" for trying two sizes, while both still count as tries.
  const d = dates(T), v = (h, k) => verify({ csv: [`date,${h}`, ...d.map((y, t) => [y, a[t].toFixed(6), ...k.map((m) => (a[t] * m).toFixed(6))].join(','))].join('\n') });
  const two = v('1x,2x', [2]); assert.equal(two.stats.pbo, null); assert.equal(two.verdict.key, v('1x', []).verdict.key);
});

test('pbo: noise is high, a dominant edge is near zero, deterministic', () => {
  const r = lcg(3); const noise = Array.from({ length: 1600 }, () => Array.from({ length: 12 }, () => 0.01 * gauss(r)));
  const a = pbo(noise), b = pbo(noise);
  assert.ok(a.pbo > 0.35, `noise pbo ${a.pbo}`);
  assert.equal(a.pbo, b.pbo);
  const edge = noise.map((row) => row.map((x, j) => (j === 0 ? x + 0.003 : x)));
  assert.ok(pbo(edge).pbo < 0.1);
  assert.equal(pbo([[1]]), null);
  assert.equal(fnv1a('compass'), fnv1a('compass'));
});

test('shallow-drawdown flag: a sorted (too smooth) path is flagged, a random order is not', async () => {
  const { dataFlags } = await import('../verify.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(21), r = Array.from({ length: 600 }, () => 0.0004 + 0.01 * gauss(g));
  const dates = Array.from({ length: 600 }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10));
  // Interleave losses evenly between gains: the same returns, arranged so losses never cluster.
  // Each loss placed right after the largest remaining gain, leftover gains spread through: losses never pile up.
  const gains = r.filter((x) => x >= 0).sort((a, b) => b - a), losses = r.filter((x) => x < 0).sort((a, b) => a - b);
  const smooth = [];
  while (gains.length || losses.length) { if (gains.length) smooth.push(gains.shift()); if (losses.length) smooth.push(losses.shift()); }
  assert.ok(dataFlags(dates, smooth).some((f) => f.id === 'drawdown-shallow'));
  assert.ok(!dataFlags(dates, r).some((f) => f.id === 'drawdown-shallow'));
});

test('pennies flag: frequent small wins with rare large losses is called tail risk, not look-ahead', async () => {
  const { dataFlags } = await import('../verify.js');
  const { lcg } = await import('./helpers/synthetic.js');
  const g = lcg(31);
  const r = Array.from({ length: 800 }, () => (g() < 0.9 ? 0.002 + 0.001 * g() : -0.02 - 0.03 * g()));
  const dates = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2020, 0, 1) + i * 864e5).toISOString().slice(0, 10));
  const ids = dataFlags(dates, r).map((f) => f.id);
  assert.ok(ids.includes('pennies'));
  assert.ok(!ids.includes('win-rate'));
});

test('warnings are written for a reader without statistics', () => {
  const u = lcg(8), g = () => gauss(u), days = [];
  for (let t = Date.UTC(2018, 0, 1); days.length < 600; t += 864e5) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
  const make = (f) => days.map((_, i) => f(i)); let last = 0;
  const cases = [make(() => 0.5 * g()), make(() => 0.004 + 0.001 * g()), make(() => 0.002 + 0.01 * g()), make((i) => (i % 12 ? 0.002 : -0.02 - 0.001 * g())), make(() => (last = 0.8 * last + 0.004 * g()))];
  const flags = [...cases.flatMap((r) => dataFlags(days, r)), ...dataFlags(days, cases[2], { benchmark: make((i) => (i === 5 ? 2 : 0)) }), ...dataFlags(days.map((d, i) => (i < 300 ? d : d.replace(/^20(..)/, (m, y) => `20${Number(y) + 1}`))), cases[2])];
  const seen = new Set(flags.map((f) => f.id));
  for (const id of ['extreme', 'sharpe-too-high', 'win-rate', 'pennies', 'autocorr', 'benchmark-units', 'gaps']) assert.ok(seen.has(id), `${id} should be covered: ${[...seen]}`);
  for (const f of flags) assert.doesNotMatch(f.text, /skew|autocorrelat|look-ahead|survivorship|\(s\)|volatility|undefined|NaN/i);
});

test('challenge simulator: a strong steady edge passes more, a wild one breaches more; rules are clamped', async () => {
  const { challengeSim } = await import('../stats.js');
  const { sanitizeChallenge } = await import('../verify.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(51), steady = Array.from({ length: 1000 }, () => 0.004 + 0.006 * gauss(g)), wild = Array.from({ length: 1000 }, () => 0.001 + 0.04 * gauss(g));
  const a = challengeSim(steady), b = challengeSim(wild);
  assert.ok(a.pass > 0.5 && a.pass > b.pass, `steady ${a.pass} wild ${b.pass}`);
  assert.ok(b.breach > a.breach);
  assert.ok(Math.abs(a.pass + a.breach + a.timeout - 1) < 1e-9);
  assert.equal(challengeSim(steady.slice(0, 30)), null);
  assert.deepEqual(sanitizeChallenge({ target: 'x', maxDaily: -1, maxLoss: 5, days: 9999 }), { target: 0.1, maxDaily: 0.05, maxLoss: 0.1, days: 30, drawdown: 'static', consistency: null });
});

test('challenge rules: trailing limits breach at least as often; consistency only removes passes; size trades pass for breach', async () => {
  const { challengeSim, challengeSizes } = await import('../stats.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(5), r = Array.from({ length: 1500 }, () => 0.0015 + 0.01 * gauss(g));
  const st = challengeSim(r), tr = challengeSim(r, { drawdown: 'trailing' }), co = challengeSim(r, { consistency: 0.2 });
  assert.ok(tr.breach >= st.breach);
  assert.ok(co.pass <= st.pass && co.inconsistent > 0);
  assert.ok(Math.abs(co.pass + co.breach + co.inconsistent + co.timeout - 1) < 1e-9);
  const z = challengeSizes(r), whole = challengeSim(r), given = z.find((x) => x.size === 1);
  assert.deepEqual([given.pass, given.breach], [whole.pass, whole.breach], 'the size as given says what the main result says');
  assert.ok(z[0].breach <= z.at(-1).breach && z[0].pass <= z.at(-1).pass);
});

test('batch: trade-log files are screened with the batch account size; returns files are unaffected', async () => {
  const { verifyBatch } = await import('../verify.js');
  const { readFileSync } = await import('node:fs');
  const { sampleCsv } = await import('../ui/verify-samples.js');
  const log = readFileSync(new URL('../examples/trade-log-mt5-simulated.csv', import.meta.url), 'utf8');
  const r = verifyBatch([{ id: 'mt5', csv: log, meta: { accountSize: 50000 } }, { id: 'mt5-default', csv: log }, { id: 'returns', csv: sampleCsv('honest').csv }]);
  const by = Object.fromEntries(r.rows.map((x) => [x.id, x.report]));
  assert.equal(by.mt5.fromTrades.accountSize, 50000);
  assert.equal(by['mt5-default'].fromTrades.assumedAccount, true);
  assert.equal(by.returns.fromTrades, null);
  assert.ok(by.mt5.ok && by.returns.ok);
});

test('market conditions: a pure market copy captures ~100% both ways; a hedge makes money in down months', async () => {
  const { marketConditions } = await import('../verify.js');
  const { lcg, gauss } = await import('./helpers/synthetic.js');
  const g = lcg(71), n = 1500;
  const dates = Array.from({ length: n }, (_, i) => new Date(Date.UTC(2015, 0, 1) + i * 864e5).toISOString().slice(0, 10));
  const b = Array.from({ length: n }, () => 0.0003 + 0.01 * gauss(g));
  const copy = marketConditions(dates, b.slice(), b);
  assert.ok(Math.abs(copy.months.up.capture - 1) < 1e-9 && Math.abs(copy.months.down.capture - 1) < 1e-9);
  const hedge = marketConditions(dates, b.map((x) => 0.0002 - 0.5 * x), b);
  assert.ok(hedge.months.down.strategy > 0 && hedge.months.up.strategy < 0);
  assert.ok(copy.volatility.calm.n > 0 && copy.volatility.source === 'benchmark');
  const noBench = marketConditions(dates, b, null);
  assert.equal(noBench.months, undefined);
  assert.equal(noBench.volatility.source, 'strategy');
});

test('concentration: a steady record matches the even baseline; one carried by a few big days is called out', async () => {
  const { concentration } = await import('../verify.js');
  const steady = concentration(series(1500, 5, 0.0006, 0.01));
  assert.equal(steady.concentrated, false);
  assert.ok(steady.toErase > 0.8 * steady.even, `${steady.toErase} vs ${steady.even}`);
  assert.deepEqual(steady.rows.map((x) => x.drop), [0, 1, 5, 10]);
  for (let i = 1; i < 4; i++) assert.ok(steady.rows[i].totalReturn < steady.rows[i - 1].totalReturn);

  // Flat noise plus four +15% days: removing five days leaves nothing.
  const lucky = series(1500, 5, 0, 0.004); const m = lucky.reduce((a, x) => a + x, 0) / lucky.length;
  const spiky = lucky.map((x, i) => (i % 375 === 100 ? 0.15 : x - m));
  const c = concentration(spiky);
  assert.equal(c.concentrated, true);
  assert.ok(c.toErase <= 5 && c.rows[2].totalReturn < 0.02, JSON.stringify(c));
  assert.ok(Math.abs(c.rows[0].totalReturn - (spiky.reduce((a, x) => a * (1 + x), 1) - 1)) < 1e-12);

  const loser = concentration(series(500, 9, -0.002, 0.01));
  assert.equal(loser.toErase, null); assert.equal(loser.concentrated, false);
  assert.equal(concentration(series(99, 9, 0.001, 0.01)), null, 'too short to say');
  assert.equal(concentration([...series(200, 9, 0.001, 0.01), -1]), null, 'a total loss has no gain to split');
});

test('drawdownRange: ordered percentiles, repeatable, and a lucky order is seen as lucky', async () => {
  const { drawdownRange } = await import('../stats.js');
  const r = series(1500, 21, 0.0004, 0.01), d = drawdownRange(r);
  assert.deepEqual(d, drawdownRange(r), 'same returns, same answer');
  assert.ok(0 < d.low && d.low < d.median && d.median < d.high && d.high < 1);
  let eq = 1, pk = 1, dd = 0; for (const x of r) { eq *= 1 + x; pk = Math.max(pk, eq); dd = Math.max(dd, 1 - eq / pk); }
  assert.ok(Math.abs(d.actual - dd) < 1e-12);
  // The same returns, dealt so that every loss is followed by a gain: a much shallower fall than chance gives.
  const s = r.slice().sort((a, b) => a - b), kind = [];
  for (let i = 0, j = s.length - 1; i <= j; i++, j--) { kind.push(s[j]); if (i < j) kind.push(s[i]); }
  const k = drawdownRange(kind, { block: 1 });
  assert.ok(k.deeper > 0.9 && k.actual < k.low, JSON.stringify(k));
  assert.equal(drawdownRange(r.slice(0, 249)), null);
  assert.equal(drawdownRange(new Array(300).fill(0.001)), null, 'no fall, nothing to compare');
  const rep = verify({ dates: dates(1500), returns: r }, { name: 'x' });
  assert.deepEqual(rep.stats.drawdowns, d);
});

test('unknown turnover is not zero turnover: no flat cost table, and costRoom gives the break-even cost instead', async () => {
  const { costSensitivity, costRoom } = await import('../verify.js');
  const r = series(1000, 33, 0.0005, 0.01), m = r.reduce((a, x) => a + x, 0) / r.length;
  assert.equal(costSensitivity(r, 252, null), null);
  assert.equal(costSensitivity(r, 252, 0).length, 4, 'a stated turnover of zero is still an answer');
  const c = costRoom(r, 252, 10);
  assert.ok(Math.abs(c.annualReturn - m * 252) < 1e-12);
  // Charging exactly the break-even cost leaves nothing.
  assert.ok(Math.abs(costSensitivity(r, 252, 10, [c.bps])[0].annualReturn) < 1e-9);
  assert.equal(costRoom(r, 252).bps, null);
  assert.ok(c.speeds.every((x, i) => i === 0 || x.bps < c.speeds[i - 1].bps), 'faster trading leaves less room');
  assert.equal(costRoom(r.map((x) => -Math.abs(x)), 252), null, 'no return, no room');
  const rep = verify({ dates: dates(1000), returns: r }, { name: 'x' });
  assert.equal(rep.costs, null); assert.ok(rep.stats.costRoom.speeds.length === 4);
});

test('triesRoom: the counts are exactly where the Deflated Sharpe crosses 95% and 50%', async () => {
  const { triesRoom, deflatedSharpe } = await import('../stats.js');
  for (const [seed, mu] of [[3, 0.0006], [4, 0.0009], [5, 0.0012]]) {
    const r = series(900, seed, mu, 0.01), t = triesRoom(r); if (!t) continue;
    const at = (n) => deflatedSharpe(r, n).dsr;
    assert.ok(t.convincing <= t.coinFlip);
    if (t.convincing) assert.ok(at(t.convincing) >= 0.95); else assert.ok(at(1) < 0.95);
    if (t.convincing < t.cap) assert.ok(at(t.convincing + 1) < 0.95);
    if (t.coinFlip < t.cap) assert.ok(at(t.coinFlip) >= 0.5 && at(t.coinFlip + 1) < 0.5);
  }
  assert.equal(triesRoom(series(900, 3, 0.0006, 0.01).map((x) => -Math.abs(x))), null, 'a loss needs no luck to explain');
  assert.equal(triesRoom(series(900, 3, 0.02, 0.01)).convincing, 1e6);
});

test('triesHtml: says what the counts mean, and where the reader stands', async () => {
  const { triesHtml } = await import('../ui/robust.js');
  const t = { alone: 0.99, convincing: 12, coinFlip: 240, cap: 1e6 }, text = (...a) => triesHtml(...a).replace(/<[^>]+>/g, '');
  assert.match(text(t, { tried: 5 }), /up to 12 versions tried\. From 241 versions, luck alone.*You entered 5: luck is unlikely/s);
  assert.match(text(t, { tried: 50 }), /You entered 50: it could be luck/); assert.match(text(t, { tried: 5000 }), /You entered 5,000: luck does as well/);
  assert.match(text({ ...t, convincing: 0 }), /could be luck even as the only version/); assert.doesNotMatch(text(t), /You entered/);
  assert.match(text({ ...t, convincing: 1e6, coinFlip: 1e6 }), /even after 1,000,000 tries/); assert.doesNotMatch(text({ ...t, convincing: 1e6, coinFlip: 1e6 }), /luck alone|Luck does/);
  assert.match(text({ ...t, convincing: 1 }), /only if this was the one version you tried/);
});

test('blank cells: never a 0% day, flagged inside the record, and an empty column is not a version tried', () => {
  const rng = lcg(5), days = [], r = [];
  for (let t = Date.UTC(2020, 0, 1); days.length < 1250; t += 864e5) if (new Date(t).getUTCDay() % 6) { days.push(new Date(t).toISOString().slice(0, 10)); r.push(0.0001 + 0.01 * gauss(rng)); }
  const csv = (blank = new Set(), end = '') => [`date,ret${end}`, ...days.map((d, i) => `${d},${blank.has(i) ? '' : r[i].toFixed(6)}${end}`)].join('\n');
  const worst = (k) => new Set(r.map((x, i) => [x, i]).slice(1, -1).sort((a, b) => a[0] - b[0]).slice(0, k).map((x) => x[1]));
  const base = verify({ csv: csv() }, { trials: 1 }), flag = (v) => v.flags.find((f) => f.id === 'blanks');
  // Blanking the worst days used to turn noise into "Promising".
  const hidden = verify({ csv: csv(worst(40)) }, { trials: 1 });
  assert.equal(hidden.verdict.key, 'data'); assert.match(hidden.reasons[0], /^40 dates have no figure/); assert.ok(hidden.score.score <= 25);
  assert.equal(flag(verify({ csv: csv(worst(3)) }, { trials: 1 })).level, 'warning');
  // Blanks before the first or after the last figure only say when it ran.
  const late = parseReturnsCsv(csv(new Set([0, 1, 2, 1249]))); assert.deepEqual([late.blanks, late.dates[0], late.dates.length], [0, days[3], 1246]);
  // A comma at the end of each line changes nothing.
  for (const end of [',', ',,']) { const v = verify({ csv: csv(new Set(), end) }, { trials: 1 }); assert.deepEqual([v.score, v.meta.trials, v.id], [base.score, 1, base.id]); }
  // A balance carries over a blank; a blank benchmark counts; a blank version is flat; a list with a hole is refused.
  const eq = parseReturnsCsv('date,equity\n2024-01-01,100\n2024-01-02,\n2024-01-03,121\n2024-01-04,121');
  assert.deepEqual([eq.blanks, eq.strategy.kind, eq.dates, eq.strategy.r.map((x) => +x.toFixed(4))], [0, 'equity', ['2024-01-03', '2024-01-04'], [0.21, 0]]);
  const b = parseReturnsCsv('date,s,spy,v1\n2024-01-01,0.01,0.01,0.02\n2024-01-02,0.01,,0.02\n2024-01-03,0.01,0.01,\n2024-01-04,0.01,0.01,0.02');
  assert.deepEqual([b.blanks, b.benchmark.r, b.variants[0].r], [1, [0.01, 0.01, 0.01], [0.02, 0, 0.02]]);
  assert.equal(verify({ dates: days, returns: r.map((x, i) => (i === 9 ? null : x)) }, { trials: 1 }).ok, false);
});

// Both records are in the file, so the report says whose fall was deeper instead of asking the reader to look.
test('a strategy behind its benchmark is told whether it at least fell less', () => {
  const by = (k, drop) => { const b = bench.map((x) => x + 0.0006); return verify({ dates: D, returns: b.map((x) => x * k - drop), benchmark: b }, { trials: 1 }); };
  const worst = (r) => { let e = 1, p = 1, d = 0; for (const x of r) { e *= 1 + x; p = Math.max(p, e); d = Math.max(d, 1 - e / p); } return `${(d * 100).toFixed(1)}%`; };
  const less = by(0.5, 0), more = by(1.2, 0.0008), said = (rep) => rep.reasons.find((x) => /lower risk/.test(x));
  for (const rep of [less, more]) { assert.equal(rep.verdict.key, 'under'); assert.equal(`${(rep.stats.benchMaxDrawdown * 100).toFixed(1)}%`, worst(bench.map((x) => x + 0.0006))); }
  assert.match(said(less), /lower risk, it did: its worst fall after tuning stopped was \d/); assert.match(said(more), /^It did not lower risk either: /);
  const [a, b] = said(less).match(/\d+\.\d(?=%)/g).map(Number); assert.ok(a < b);
  assert.equal(verify({ dates: D, returns: bench }, { trials: 1 }).stats.benchMaxDrawdown, null, 'no benchmark, no figure');
  assert.ok(!less.steps.some((x) => /falls/.test(x.text)), 'nobody is sent to look it up');
});

// The advice starts from the verdict: a result that looks lucky is not told that filling in a field would make it convincing.
test('results from days that have not come are a data problem; a month dated by its last day and stand-in dates are not', () => {
  const now = Date.now(), iso = (t) => new Date(t).toISOString().slice(0, 10), r = (n) => Array.from({ length: n }, (_, i) => Math.sin(i * 12.9898) / 100 + 0.0004);
  const daily = (last, n = 300) => Array.from({ length: n }, (_, i) => iso(now + (last - n + 1 + i) * 864e5)), flag = (rep) => rep.flags.find((f) => f.id === 'future');
  const late = verify({ dates: daily(40), returns: r(300) });
  assert.equal(late.verdict.key, 'data'); assert.match(flag(late).text, new RegExp(`^40 of 300 returns are dated after today, the last on ${iso(now + 40 * 864e5)}\\.`)); assert.equal(late.steps[0].id, 'dates');
  for (const ahead of [0, 1, 2]) assert.equal(flag(verify({ dates: daily(ahead), returns: r(300) })), undefined, `${ahead} days: it may be tomorrow there`);
  const t = new Date(now), months = Array.from({ length: 72 }, (_, i) => iso(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 71 + i + 1, 0)));
  assert.equal(flag(verify({ dates: months, returns: r(72) })), undefined, 'this month, dated by its last day');
  assert.equal(flag(verify({ dates: daily(4000), returns: r(300) }, { undated: true })), undefined, 'stand-in dates say nothing about when');
});

test('missing rows: the report says where the longest gap is, and asks for nothing that would not mend the file', () => {
  const all = []; for (let t = Date.UTC(2021, 0, 4); all.length < 600; t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) all.push(d.toISOString().slice(0, 10)); }
  const look = (dates) => verify({ dates, returns: dates.map((_, i) => Math.sin(i * 12.9898) / 100 + 0.0004) });
  const year = look(all.filter((d) => !d.startsWith('2022'))), said = (rep, id) => rep.flags.find((f) => f.id === id)?.text;
  assert.equal(said(year, 'gaps'), 'Nothing between 2021-12-31 and 2023-01-02, a gap of more than 10 days. Missing periods can hide losses.');
  assert.deepEqual(year.steps.map((x) => x.id), ['rows', 'ignore'], 'no question about tuning, versions or costs until the file is whole');
  const two = look(all.filter((d) => !d.startsWith('2022-03') && !(d > '2021-06-01' && d < '2021-06-20')));
  assert.match(said(two, 'gaps'), /^2 gaps of more than 10 days, the longest between 2022-02-28 and 2022-04-01\./);
  const months = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2019, i + 1, 0)).toISOString().slice(0, 10)).filter((_, i) => i !== 20 && i !== 21);
  assert.match(said(look(months), 'missing-rows'), /The longest gap is between 2020-08-31 and 2020-11-30\.$/);
});

test('next steps: the first one answers the verdict, and only sound results are sent to be tracked', () => {
  const base = { sufficiency: { enough: true, moreMonthsNeeded: 0 }, holdoutStart: '2020-01-02', trials: 1, benchmark: false, turnover: null };
  const ids = (o) => nextSteps({ ...base, ...o }).map((x) => x.id);
  assert.deepEqual(ids({ key: 'overfit' }), ['stop', 'unseen', 'simpler', 'holdout', 'trials', 'benchmark', 'turnover']);
  assert.equal(ids({ key: 'data', flags: [{ id: 'win-rate', level: 'critical' }] })[0], 'lookahead');
  assert.equal(ids({ key: 'data', flags: [{ id: 'blanks', level: 'critical' }, { id: 'win-rate-high', level: 'warning' }] })[0], 'fill');
  assert.equal(ids({ key: 'data', flags: [{ id: 'new-flag', level: 'critical' }] })[0], 'data');
  assert.equal(ids({ key: 'under', benchmark: true })[0], 'compare'); assert.equal(ids({ key: 'under' })[0], 'when'); assert.ok(!ids({ key: 'under' }).includes('track'));
  assert.equal(ids({ key: 'under', flags: [{ id: 'pennies', level: 'warning' }] })[0], 'tail');
  assert.equal(ids({ key: 'unproven' })[0], 'wait');
  assert.equal(ids({ key: 'unproven', sufficiency: { enough: true, moreMonthsNeeded: 7 } })[0], 'months');
  // Nobody can act on "249 more months": past two years the advice is other data, and past thirty no number is given.
  const wait = (n) => nextSteps({ ...base, key: 'unproven', sufficiency: { enough: true, moreMonthsNeeded: n } })[0].text;
  assert.match(wait(1), /about 1 more month\./); assert.match(wait(24), /about 24 more months\./); assert.match(wait(25), /^Test it, unchanged.*about 2 years/); assert.match(wait(249), /about 21 years/); assert.match(wait(33016), /more than 30 years/); assert.doesNotMatch(wait(33016), /2751|33016/);
  for (const key of ['data', 'overfit']) assert.ok(!ids({ key, sufficiency: { enough: false, minBacktestYears: 20, haveYears: 5, moreMonthsNeeded: 3 } }).some((x) => ['track', 'months', 'years'].includes(x)), key);
  const done = { declared: true, trials: 5, benchmark: true, turnover: 4 };
  assert.deepEqual(ids({ key: 'verified', ...done }), ['track']);
  assert.deepEqual(ids({ key: 'verified', ...done, live: true }), []);
  const rep = verify({ dates: D, returns: bench }, { trials: 40 });
  assert.deepEqual(rep.improve, rep.steps.map((x) => x.text), 'the API keeps its list of sentences');
});

test('a good monthly record may win most months; one that wins more than its returns explain may not', () => {
  const months = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2015, i, 1)).toISOString().slice(0, 10));
  const win = (r) => dataFlags(months, r).find((f) => f.id === 'win-rate')?.level;
  const z = g0(2), raw = months.map(() => z()), m = raw.reduce((a, x) => a + x, 0) / 60, s = Math.sqrt(raw.reduce((a, x) => a + (x - m) ** 2, 0) / 59);
  // 85% of months up, with an average that explains it (evenly spread around it).
  const honest = months.map((_, i) => 0.01 * (1.05 + Math.sqrt(2) * erfInv(2 * ((i * 37) % 60 + 0.5) / 60 - 1)));
  assert.equal(win(honest), undefined);
  // An ordinary good month-by-month record (75% of months up, as its average and swings give) is not called suspicious.
  const good = months.map((_, i) => 0.03 * (0.6745 + Math.sqrt(2) * erfInv(2 * ((i * 37) % 60 + 0.5) / 60 - 1))), high = (d, r) => dataFlags(d, r).find((f) => f.id === 'win-rate-high');
  assert.equal(high(months, good), undefined);
  const weeks = months.map((_, i) => new Date(Date.UTC(2015, 0, 2 + 7 * i)).toISOString().slice(0, 10)); assert.match(high(weeks, good).text, /^75% of the weeks that moved are gains/);
  // The same share of gains from an average too small to give it still is.
  const lifted = months.map((_, i) => (i % 4 ? 0.01 : -0.024)); assert.match(high(months, lifted).text, /^75% of the months that moved are gains/);
  // Peeking: most losses turned into gains, so the average stays too small for the share of gains.
  const peeked = raw.map((x, i) => (i % 4 ? Math.abs((x - m) / s) : (x - m) / s) * 0.02);
  assert.equal(win(peeked), 'critical');
  assert.equal(win(months.map((_, i) => (i % 15 ? 0.01 : -0.005))), 'critical', 'over 90% is flagged whatever the average');
});

// Rows that were deleted leave no blank cell to count, so the calendar has to show them.
const g0 = (seed) => { let a = seed >>> 0; const u = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u()); };
const calendar = (n, step) => { const out = []; for (let i = 0, t = Date.UTC(2015, 0, 5); out.length < n; i++) { const d = step === 'month' ? new Date(Date.UTC(2015, i, 1)) : new Date(t + i * step * 864e5); if (step !== 1 || (d.getUTCDay() % 6)) out.push(d.toISOString().slice(0, 10)); } return out; };
const without = (dates, r, share) => { const cut = new Set(r.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]).slice(0, Math.round(share * r.length)).map((a) => a[1])); return { dates: dates.filter((_, i) => !cut.has(i)), returns: r.filter((_, i) => !cut.has(i)) }; };
const erfInv = (x) => normInv((x + 1) / 2) / Math.SQRT2;
const rowFlag = (rep) => rep.flags.find((f) => f.id === 'missing-rows')?.level;

test('noise with its worst periods deleted is a data problem, not an edge', () => {
  for (const [step, n, ppy, share] of [[1, 1260, 252, 0.12], [7, 364, 52, 0.05], ['month', 120, 12, 0.05]]) {
    const z = g0(5), r = Array.from({ length: n }, () => (0.15 / Math.sqrt(ppy)) * z());
    const rep = verify(without(calendar(n, step), r, share));
    assert.equal(rep.verdict.key, 'data', `${step}`);
    assert.equal(rowFlag(rep), 'critical');
    assert.ok(rep.steps.some((s) => s.id === 'rows'));
  }
});

test('holidays and whole records are not read as deleted rows', () => {
  const z = g0(8), r = Array.from({ length: 1260 }, () => 0.01 * z());
  const D = calendar(1350, 1).filter((_, i) => i % 13 !== 0).slice(0, 1260); // 20 holidays a year, more than major markets have
  assert.equal(rowFlag(verify({ dates: D, returns: r })), undefined);
  assert.equal(rowFlag(verify({ dates: calendar(200, 7), returns: r.slice(0, 200) })), undefined);
  assert.equal(rowFlag(verify({ dates: calendar(120, 'month'), returns: r.slice(0, 120) })), undefined);
  const week = []; for (let t = Date.UTC(2015, 0, 4); week.length < 500; t += 864e5) if (new Date(t).getUTCDay() < 5) week.push(new Date(t).toISOString().slice(0, 10));
  assert.equal(rowFlag(verify({ dates: week, returns: r.slice(0, 500) })), undefined, 'a Sunday to Thursday week');
  // A balance with rows missing loses nothing: the change carries over to the next one.
  let eq = 1000;
  const csv = ['date,equity', ...calendar(120, 'month').map((d, i) => [d, (eq *= 1 + r[i])]).filter((_, i) => i % 10 !== 3).map((x) => x.join(','))].join('\n');
  assert.equal(rowFlag(verify({ csv })), undefined);
});

// A market with holidays on the same dates every year.
const holidays = ['01-01', '01-19', '02-16', '04-03', '05-25', '06-19', '07-03', '09-07', '11-26', '12-25'];
const trading = (n) => calendar(2 * n, 1).filter((d) => !holidays.includes(d.slice(5))).slice(0, n);

test('a few deleted worst days are seen in the calendar and in the losses that stop short', () => {
  const z = g0(5), D = trading(1260), r = D.map(() => 0.01 * z()), cut = without(D, r, 0.05);
  const rep = verify(cut, { holdoutStart: cut.dates[600] });
  assert.equal(rep.verdict.key, 'data'); assert.equal(rowFlag(rep), 'critical');
  assert.match(rep.flags.find((f) => f.id === 'missing-rows').text, /losses stop short/);
  assert.equal(rowFlag(verify({ dates: D, returns: r })), undefined, 'the whole record');
  // In between it only warns: an honest stop-loss where holidays move looks the same.
  const some = verify(without(D, r, 0.036)); assert.equal(rowFlag(some), 'warning'); assert.notEqual(some.verdict.key, 'data');
  // Neither sign is enough alone: rows missing at random, or a hard stop-loss with every row present.
  assert.equal(rowFlag(verify({ dates: D.filter((_, i) => i % 19 !== 3), returns: r.filter((_, i) => i % 19 !== 3) })), undefined);
  const stopped = r.map((x) => Math.max(x, -0.015));
  assert.ok(lossFloor(cut.returns) && !lossFloor(r) && !lossFloor(stopped), 'an exact stop-loss repeats its level');
  assert.equal(rowFlag(verify({ dates: D, returns: stopped })), undefined);
  assert.equal(missingPeriods(D, 'daily').unusual < 0.01, true, 'yearly holidays are explained');
});

test('a benchmark written in percent is called out instead of beating every strategy', () => {
  const z = g0(3), D = calendar(1260, 1), r = D.map(() => 0.0006 + 0.008 * z()), b = D.map(() => 0.04 + 0.9 * z());
  const rep = verify({ dates: D, returns: r, benchmark: b });
  assert.equal(rep.verdict.key, 'data');
  assert.ok(rep.flags.some((f) => f.id === 'benchmark-units' && f.level === 'critical'));
  assert.ok(rep.steps.some((s) => s.id === 'units'));
});

test('reasons: a benchmark is only spoken of when there is one, and a missed limit never reads as met', () => {
  const u = lcg(5), g = () => gauss(u), dates = [], r = [];
  for (let t = Date.UTC(2015, 0, 1); dates.length < 1500; t += 864e5) { const d = new Date(t); if (d.getUTCDay() % 6) { dates.push(d.toISOString().slice(0, 10)); r.push(-0.0008 + 0.01 * g()); } }
  const alone = verify({ dates, returns: r }), beside = verify({ dates, returns: r, benchmark: r.map(() => 0.0004) });
  assert.equal(alone.verdict.key, 'under'); assert.equal(beside.verdict.key, 'under');
  const said = (x) => [x.verdict.blurb, ...x.reasons, ...x.steps.filter((y) => y.id !== 'benchmark').map((y) => y.text)].join(' ');
  assert.doesNotMatch(said(alone), /benchmark/i); assert.match(said(alone), /lost \d+\.\d% a year/);
  assert.match(said(beside), /a year less than the benchmark/);

  const base = { key: 'promising', benchmark: true, declared: true, trials: 1, dsr: 0.9499, score: 80, years: 3, excess: 0.1, ci: { lo: 0.02, hi: 0.2 }, share: 0.6999 };
  const near = whyText(base).join(' ');
  assert.match(near, /scores 94% on the luck check, counting 1 version tried\. It needs 95%/); assert.match(near, /only 69% of full calendar years\. It needs 70%/);
  assert.match(whyText({ ...base, key: 'unproven', years: 0.98 })[0], /^Only 11 months of results/);
  assert.match(whyText({ ...base, key: 'unproven', years: 0.1 })[0], /^Only 1 month of/); assert.match(whyText({ ...base, key: 'unproven', years: 0.05 })[0], /^Less than a month of/);
  assert.match(whyText({ ...base, key: 'unproven', years: 3, benchmark: true, excess: 0, ci: { lo: 0, hi: 0 } })[0], /same as the benchmark/);
  // Whatever keeps a sound result from "Verified" is named.
  const sound = { ...base, dsr: 0.99, share: 0.9 };
  assert.match(whyText({ ...sound, declared: false }).at(-1), /needs that date/); assert.match(whyText({ ...sound, pbo: 0.35 }).at(-1), /needs under 30%/); assert.match(whyText({ ...sound, score: 66 }).at(-1), /needs 70\.$/);
  // Falling away alone is weaker evidence, and the report says so; beside a failed luck check it is not softened.
  const fell = { ...base, key: 'overfit', dsr: 0.7, decay: true, isSharpe: 2, oosSharpe: 0.1 };
  assert.match(whyText(fell).at(-1), /real edge can do this too/); assert.doesNotMatch(whyText({ ...fell, trials: 40, dsr: 0.2 }).join(' '), /real edge can/);
  assert.match(whyText({ ...fell, key: 'unproven', years: 0.4 }).at(-1), /fell from 2\.00 before tuning stopped to 0\.10 after\. .*too short to tell/); assert.match(whyText({ ...fell, years: 1.5 }).at(-1), /simulations, up to about 1 in 6 fell/);
  // No statistics terms without an explanation.
  for (const key of ['promising', 'verified', 'unproven', 'overfit', 'under']) assert.doesNotMatch(whyText({ ...base, key, trials: 40, dsr: 0.2, pbo: 0.6, decay: true, isSharpe: 2, oosSharpe: 0.1 }).join(' '), /deflated|out.of.sample|holdout|in.sample|interval/i, key);
});

test('a few bad days or months are not called overfitting; a year of them is', () => {
  const g = g0(5), D = calendar(1260, 1), z = Array.from({ length: 1260 }, g), at = (n) => { const r = z.map((x, i) => 0.01 * x + (i < 1260 - n ? 0.0016 : -0.0012)); return verify({ dates: D, returns: r }, { trials: 1, holdoutStart: D[1260 - n] }); };
  for (const n of [6, 60, 180]) { const v = at(n); assert.equal(v.verdict.key, 'unproven', `${n} days`); assert.match(v.reasons[0], /needs at least 12 months/); }
  assert.match(at(60).reasons[1], /too short to tell/); assert.equal(at(300).verdict.key, 'overfit');
});

test('a record that lost money says so first, and is not sent on to be tracked', () => {
  const g = g0(6), D = calendar(260, 1), z = Array.from({ length: 260 }, g), m = z.reduce((a, b) => a + b, 0) / 260, at = (mu, bench) => verify({ dates: D, returns: z.map((x) => mu + 0.01 * (x - m)), ...(bench ? { benchmark: z.map((x) => -0.002 + 0.01 * x) } : {}) }, { trials: 1 });
  const bad = at(-0.0004); assert.equal(bad.verdict.key, 'unproven'); assert.match(bad.reasons[0], /^It lost \d+\.\d% over the whole record/); assert.match(bad.verdict.blurb, /lost money overall/); assert.doesNotMatch(bad.verdict.blurb, /could be skill/);
  assert.equal(bad.steps[0].id, 'when'); assert.ok(!bad.steps.some((x) => x.id === 'track' || x.id === 'wait'));
  assert.doesNotMatch(at(0.0008).reasons.join(' '), /It lost/); assert.doesNotMatch(at(-0.0004, true).reasons.join(' '), /over the whole record/, 'with a benchmark, a small loss can still be a lead');
});

test('holding more of the market is not skill, however long it paid', () => {
  const n = 2500, D = calendar(n, 1), run = (k, add, noise, seed) => { const g = g0(seed), b = D.map(() => 0.0006 + 0.009 * g()); return verify({ dates: D, returns: b.map((x) => k * x + add + noise * g()), benchmark: b }, { trials: 1, holdoutStart: D[1200] }); };
  for (let seed = 1; seed <= 12; seed++) for (const k of [2, 1.5]) assert.ok(!['verified', 'promising'].includes(run(k, 0, 0, seed).verdict.key), `${k} times the benchmark, seed ${seed}`);
  const two = [1, 2, 3, 4, 5, 6, 7, 8].map((s) => run(2, 0, 0, s)).find((v) => v.verdict.key === 'unproven'); assert.match(two.reasons.join(' '), /exactly with the benchmark, 2 times as much\. That is more money/); assert.equal(two.reasons.length, 1);
  assert.equal(two.steps[0].id, 'copy'); assert.ok(!two.steps.some((x) => ['track', 'months', 'wait'].includes(x.id))); assert.match(two.verdict.blurb, /no skill here to judge/);
  const same = run(1, 0, 0, 3); assert.match(same.reasons[0], /same as the benchmark/); assert.match(same.steps[0].text, /pasted twice/);
  assert.equal(run(1.3, 0.0008, 0.004, 3).verdict.key, 'verified', 'a real lead on top of more market still counts');
});

test('returns that are all the same are refused, and an impossible one is named with its day', () => {
  const D = calendar(600, 1), g = g0(4), r = D.map(() => 0.001 + 0.01 * g()); r[300] = -1.3;
  assert.deepEqual(verify({ dates: D, returns: D.map(() => 0.0005) }).reasons, ['Every return is the same, so there is nothing to test.']);
  const f = verify({ dates: D, returns: r }).flags.find((x) => x.id === 'extreme').text; assert.ok(f.includes(`the largest -130.0% on ${D[300]}`) && f.includes('Nothing can lose more than 100%'), f);
});

test('a fund that follows the benchmark closely is not said to be the same file', () => {
  const D = calendar(1500, 1), near = (seed) => { const g = g0(seed), b = D.map(() => 0.0006 + 0.01 * g()); return verify({ dates: D, returns: b.map((x) => x + 0.0007 * g()), benchmark: b }, { trials: 1, holdoutStart: D[900] }); };
  const v = [1, 2, 3, 4, 5, 6, 7, 8].map(near).find((x) => x.verdict.key === 'unproven');
  assert.match(v.reasons[0], /nearly the same as the benchmark/); assert.match(v.verdict.blurb, /almost exactly/); assert.match(v.steps[0].text, /holding the benchmark, which gives nearly the same/);
});

test('a loss is not called a lucky pick, however many tries it took', () => {
  const D = calendar(1500, 1);
  for (let seed = 1; seed <= 10; seed++) {
    const g = g0(seed), r = D.map(() => -0.0006 + 0.008 * g()), v = verify({ dates: D, returns: r }, { trials: 40, holdoutStart: D[900] });
    if (v.stats.oosSharpe > 0) continue;
    assert.equal(v.verdict.key, 'under', `seed ${seed}`); assert.doesNotMatch(JSON.stringify([v.verdict, v.reasons, v.steps]), /lucky|this good/); assert.match(v.reasons[0], /it lost/);
  }
});

test('the rounding in a real file does not make a copy of the benchmark look worse', () => {
  const D = calendar(1500, 1), round = (x, k) => Number(x.toFixed(k));
  for (let seed = 1; seed <= 12; seed++) for (const k of [4, 6]) {
    const g = g0(seed), b = D.map(() => 0.0008 + 0.009 * g()), v = verify({ dates: D, returns: b.map((x) => round(2 * x, k)), benchmark: b.map((x) => round(x, k)) }, { trials: 1, holdoutStart: D[900] });
    assert.ok(!/less for the risk taken|0\.0% a year less/.test(v.reasons.join(' ')), `seed ${seed}, ${k} decimals: ${v.reasons}`);
    if (v.verdict.key === 'unproven') assert.match(v.reasons[0], /exactly with the benchmark, 2 times/);
  }
});

test('"many tries" is only said of someone who had them', () => {
  const g = g0(8), D = calendar(1260, 1), shape = Array.from({ length: 1260 }, g), r = shape.map((x, i) => 0.01 * x + (i < 880 ? 0.0012 : -0.0002));
  const once = verify({ dates: D, returns: r }, { trials: 1 }), often = verify({ dates: D, returns: r }, { trials: 200 });
  assert.equal(once.verdict.key, 'overfit'); assert.equal(often.verdict.key, 'overfit');
  assert.doesNotMatch(once.verdict.blurb, /tries|lucky/); assert.match(once.verdict.blurb, /edge mostly faded/); assert.match(once.reasons.at(-1), /never seen would settle it/);
  assert.match(often.verdict.blurb, /lucky pick from many tries/); assert.doesNotMatch(often.reasons.join(' '), /real edge can|a result this good/); assert.match(often.reasons.at(-1), /look this good before tuning stops by luck alone/);
});

test('a record that runs seven days a week has 365 days a year, and its missing days are seen', async () => {
  const { dailyReturns, everyDay } = await import('../trades.js'), { tradesToLive } = await import('../track.js');
  const all = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2021, 0, 1) + i * 864e5).toISOString().slice(0, 10)), g = g0(5), r = all.map(() => 0.001 + 0.02 * g());
  const full = verify({ dates: all, returns: r }), m = full.evidence.meta;
  assert.equal(m.periodsPerYear, 365); assert.equal(m.frequency, 'daily'); assert.equal(rowFlag(full), undefined); assert.ok(full.stats.challenge, 'the challenge replay still runs');
  const mean = r.reduce((a, x) => a + x, 0) / 800, sd = Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / 799);
  assert.ok(Math.abs(full.stats.reportedSharpe - (mean / sd) * Math.sqrt(365)) < 0.01);
  assert.equal(rowFlag(verify(without(all, r, 0.03))), 'critical', 'deleted worst days');
  assert.equal(rowFlag(verify(without(all, r, 0.004))), 'warning');
  // A Sunday open, or a stray weekend row, is still a market with 252 days.
  const day = (d) => new Date(d).getUTCDay();
  assert.equal(everyDay(all.filter((d) => day(d) !== 6)), false); assert.equal(everyDay(all.filter((d, i) => day(d) % 6 || i < 20)), false);
  // Trades: quiet weekends count as flat days only where trades also close on weekends, and the live record goes on that way.
  const pnl = (ds) => ds.map((d) => ({ d, pnl: 1 })), some = all.filter((_, i) => i % 3 === 0);
  assert.equal(dailyReturns(pnl(some), 1000).days.length, Date.parse(some.at(-1)) / 864e5 - Date.parse(some[0]) / 864e5 + 1);
  assert.ok(dailyReturns(pnl(some.filter((d) => day(d) % 6)), 1000).days.every((d) => day(d) % 6));
  const rec = (periodsPerYear) => ({ rows: [], lastDate: '2024-01-05', registeredAt: '2024-01-05', balance: 1000, periodsPerYear }); // a Friday
  assert.deepEqual([365, 252].map((p) => tradesToLive(rec(p), [{ d: '2024-01-09', pnl: 5 }]).rows.length), [4, 2]);
});

test('money paid into an account is pointed out, and a market shock or a returns file is not', () => {
  let seed = 7; const u = () => (seed = (seed * 48271) % 2147483647) / 2147483647, z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  const d = []; for (let t = Date.UTC(2015, 0, 1); d.length < 900; t += 864e5) if (new Date(t).getUTCDay() % 6) d.push(new Date(t).toISOString().slice(0, 10));
  const r = d.map(() => 0.0004 + 0.01 * z()), wild = r.map((x, i) => (i === 500 ? -0.12 : Math.abs(i - 500) < 40 ? 4 * x : x)); // a crash, with wild days around it
  const file = (rets, paid = 0) => { let b = 1e5; return ['date,balance', ...rets.map((x, i) => `${d[i]},${((b *= 1 + x) + (i >= 400 ? paid : 0)).toFixed(2)}`)].join('\n'); };
  const find = (input) => verify(input).flags.find((f) => f.id === 'money-moved');
  for (const [paid, word] of [[50000, 'rose'], [-40000, 'fell']]) {
    const v = verify({ csv: file(r, paid) }), f = v.flags.find((x) => x.id === 'money-moved');
    assert.equal(f.level, 'warning'); assert.ok(f.text.includes(`${word} `) && f.text.includes(d[400]), f.text); assert.equal(v.steps[0].id, 'money');
  }
  assert.equal(find({ csv: file(r) }), undefined); assert.equal(find({ csv: file(wild) }), undefined);
  assert.equal(find({ csv: ['date,strategy', ...r.map((x, i) => `${d[i]},${i === 400 ? 0.33 : x}`)].join('\n') }), undefined); // returns hold no payments
});

test('holding the benchmark at another size is not called skill', () => {
  const z = g0(31), D = calendar(2500, 1), b = D.map(() => 0.0007 + 0.009 * z()), round = (x) => Math.round(x * 1e5) / 1e5;
  const copy = (r) => verify({ dates: D, returns: r, benchmark: b });
  for (const [size, words] of [[1, /the same as the benchmark’s/], [2, /with the benchmark, 2 times as much/], [1.5, /1\.5 times as much/], [0.7, /0\.7 times as much/]]) {
    for (const r of [b.map((x) => size * x), b.map((x) => round(size * x)), b.map((x) => size * x - 0.000001)]) {
      const rep = copy(r); assert.equal(rep.verdict.key, size < 1 ? 'under' : 'unproven', String(size)); assert.match(rep.reasons.join(' '), words); if (size >= 1) assert.equal(rep.steps[0].id, 'copy');
    }
  }
  // Sold short, or with nothing to compare it with, it is not a copy.
  for (const rep of [copy(b.map((x) => -x)), verify({ dates: D, returns: b })]) assert.doesNotMatch(rep.reasons.join(' '), /benchmark’s|times as much/);
});

test('a fall in results over less than a year is reported, not called overfitting', () => {
  const D = calendar(1260, 1), z = g0(77), shape = (n, before, after) => { // the exact average before and after, so that only the length differs
    const k = Math.floor(n * 0.7), part = (len, sharpe) => { const x = Array.from({ length: len }, () => z()), m = x.reduce((a, b) => a + b, 0) / len, s = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (len - 1)); return x.map((v) => 0.01 * ((v - m) / s + sharpe / Math.sqrt(252))); };
    return { dates: D.slice(0, n), returns: [...part(k, before), ...part(n - k, after)] };
  };
  const short = verify(shape(500, 2, 0.1)), long = verify(shape(1260, 2, 0.1));
  assert.equal(short.verdict.key, 'unproven'); assert.match(short.reasons[0], /^Only 7 months/); assert.match(short.reasons[1], /fell from 2\.\d+ before tuning stopped to 0\.\d+ after.*too short to tell/);
  assert.equal(long.verdict.key, 'overfit'); assert.match(long.reasons.join(), /typical of a rule fitted to the past/);
  assert.equal(verify(shape(500, 2, 1.8)).reasons.length, 1, 'no fall, nothing to report');
  const many = verify(shape(500, 2, 0.1), { trials: 200 }); assert.equal(many.verdict.key, 'overfit', 'declared tries still count at any length'); assert.doesNotMatch(many.reasons.join(), /typical of/);
});

test('lists of returns must line up with the dates: a benchmark or version of another length is refused', () => {
  const z = g0(5), D = calendar(900, 1), list = () => D.map(() => 0.0003 + 0.01 * z()), r = list(), b = list(), v = list(), ask = (o) => verify({ dates: D, returns: r, ...o });
  assert.equal(ask({ benchmark: b, variants: [{ name: 'fast', returns: v }] }).ok, true);
  assert.equal(ask({ benchmark: null }).ok, true); assert.equal(ask({ variants: [] }).ok, true);
  for (const [o, says] of [[{ benchmark: b.slice(1) }, /^The benchmark has 899 returns for 900 dates/], [{ benchmark: [0, ...b] }, /has 901 returns for 900 dates/], [{ benchmark: [] }, /has 0 returns/], [{ benchmark: 'SPY' }, /needs a list of returns/],
    [{ variants: [{ name: 'fast', returns: v.slice(0, 300) }] }, /^Version “fast” has 300 returns for 900 dates/], [{ variants: [{ returns: v }, { returns: [...v, 0] }] }, /^Version “variant 2” has 901/], [{ variants: [{ name: 'x' }] }, /needs a list/], [{ variants: [null] }, /needs a list/],
    [{ variants: [{ name: 'fast', returns: v.map((x, i) => (i === 5 ? 'abc' : x)) }] }, /“fast” has a return that is not a number/]]) {
    const rep = ask(o); assert.equal(rep.verdict.key, 'data'); assert.match(rep.reasons[0], says);
  }
});

test('passByLuck: the share of strategies with no edge that clear the luck check, as simulated', () => {
  const z = g0(91), noise = Array.from({ length: 3000 }, () => Array.from({ length: 252 }, () => 0.01 * z()));
  for (const [tries, level] of [[1, 0.8], [1, 0.95], [10, 0.5], [10, 0.8]]) {
    const seen = noise.filter((r) => deflatedSharpe(r, tries).dsr >= level).length / noise.length, said = passByLuck(tries, level);
    assert.ok(Math.abs(seen - said) < 4 * Math.sqrt((said * (1 - said)) / noise.length) + 0.002, `${tries} tries at ${level}: ${seen} seen, ${said} said`);
  }
  assert.ok(Math.abs(passByLuck(1, 0.8) - 0.2) < 1e-6); assert.equal(passByLuck(5, 0), 1); assert.equal(passByLuck(1, 1), 0);
  const D = calendar(252, 1), t = { minYears: 0, minScore: 0, minDsr: 0.8, maxDrawdown: 1, maxPbo: 1 };
  const b = verifyBatch([...noise.slice(0, 50).map((returns, i) => ({ id: `n${i}`, dates: D, returns, meta: { trials: 1 } })), { id: 'broken', csv: 'x' }], t);
  assert.ok(Math.abs(luckyPasses(b.rows, t) - 10) < 1e-3, 'one in five of the 50 that could be checked');
});

test('a file of a few rows is told it is too short, not that its dates are irregular', () => {
  const say = (dates) => verify({ dates, returns: dates.map((_, i) => 0.01 * Math.sin(i + 1)) }).reasons[0];
  for (const d of [['2014-01-02', '2014-01-03', '2014-01-06'], ['2014-01-03', '2014-01-07'], ['2014-01-02', '2014-01-20', '2014-01-24', '2014-02-20']]) assert.match(say(d), new RegExp(`^Only ${d.length} rows are not enough to check\\. Export at least 60 daily, 52 weekly or 36 monthly`));
  assert.match(say(['2014-03-31', '2014-06-30', '2014-09-30', '2014-12-31']), /three months apart/);
});

test('the waiting step promises only what waiting can do: a lead that keeps its size is usually, not always, clear by then', () => {
  const z = g0(9), D = calendar(4200, 1); let clear = 0, cases = 0;
  for (let k = 0; k < 600 && cases < 60; k++) {
    const r = Array.from({ length: 700 }, () => 0.0006 + 0.01 * z()), h = r.slice(400), m = h.reduce((a, x) => a + x, 0) / 300;
    const rep = verify({ dates: D.slice(0, 700), returns: r }, { holdoutStart: D[400] }), step = rep.steps.find((x) => x.id === 'months');
    if (!step || /^Test it/.test(step.text)) continue;
    assert.match(step.text, /it will probably be statistically clear by then/);
    const add = Math.ceil((Number(step.text.match(/about (\d+)/)[1]) * 252) / 12); if (700 + add > D.length) continue;
    const q = Array.from({ length: add }, () => 0.01 * z()), qm = q.reduce((a, x) => a + x, 0) / add;
    cases++; if (verify({ dates: D.slice(0, 700 + add), returns: [...r, ...q.map((x) => x - qm + m)] }, { holdoutStart: D[400] }).stats.excessCI.lo > 0) clear++;
  }
  assert.ok(cases >= 40 && clear / cases > 0.5 && clear / cases < 0.95, `${clear} of ${cases}`);
});

test('turnover counts buys and sells, and every place that asks for it says so', async () => {
  const D = calendar(504, 1), rep = verify({ dates: D, returns: D.map((_, i) => 0.001 + (i % 2 ? 0.004 : -0.004)) }, { turnoverPerYear: 2 });
  const at = (bps) => rep.costs.find((c) => c.bps === bps).annualReturn, [a, b] = rep.costs;
  // In and out of the whole account once a year is a turnover of 2, so it pays the cost per side twice.
  assert.ok(Math.abs((at(a.bps) - at(b.bps)) - 2 * (b.bps - a.bps) / 1e4) < 3e-5, `${at(a.bps)} ${at(b.bps)}`);
  const { readFileSync } = await import('node:fs'), root = new URL('../', import.meta.url);
  for (const f of ['index.html', 'screen.html', 'docs/api/openapi.yaml', 'docs/VERIFY_METHOD.md']) assert.match(readFileSync(new URL(f, root), 'utf8').replace(/\s+/g, ' '), /[Bb]uying and later selling the whole account counts as 2/, f);
});

test('under a year after tuning stopped, the reason and the next step ask for the same thing: a full year', () => {
  const z = g0(5), D = calendar(1000, 1), r = D.map(() => 0.0008 + 0.01 * z());
  for (const [rows, have] of [[1, 0], [5, 0], [21, 1], [50, 2], [240, 11], [251, 11]]) {
    const v = verify({ dates: D, returns: r }, { trials: 3, holdoutStart: D[1000 - rows] }), steps = v.steps.filter((x) => ['months', 'wait'].includes(x.id)), left = 12 - have;
    assert.equal(v.verdict.key, 'unproven');
    assert.equal(v.reasons[0], `${have ? `Only ${have} month${have === 1 ? '' : 's'}` : 'Less than a month'} of results after tuning stopped. It needs at least 12 months.`);
    assert.deepEqual(steps.map((x) => x.text), [`Leave the rules as they are for about ${left} more month${left === 1 ? '' : 's'}. A verdict needs a full year of results after tuning stopped.`], `${rows} rows`);
  }
});

test('no position size is called best when it breaches 15% of the time, or more often than it passes', async () => {
  const { bestSize } = await import('../stats.js'), z = (...rows) => rows.map(([size, pass, breach]) => ({ size, pass, breach }));
  assert.equal(bestSize(z([0.5, 0.42, 0.55], [1, 0.41, 0.6], [2, 0.45, 0.55])), null, 'a coin flip at double size');
  assert.equal(bestSize(z([0.5, 0, 0], [1, 0.02, 0.13], [2, 0.17, 0.52])), null, 'a losing strategy'); assert.equal(bestSize(z([1, 0.23, 0.04])), null, 'one that mostly runs out of time');
  assert.equal(bestSize(z([1, 0, 0], [2, 0.001, 0])), null, 'nothing passes');
  assert.equal(bestSize(z([0.5, 0.01, 0], [1, 0.53, 0.04], [1.5, 0.63, 0.16])).size, 1);
});

test('report id: a benchmark or other versions can change the verdict, so they change the id', () => {
  const z = g0(3), D = calendar(600, 1), r = D.map(() => 0.0006 + 0.01 * z()), b = D.map(() => 0.0004 + 0.01 * z()), c = D.map(() => 0.01 * z());
  const id = (input) => verify({ dates: D, returns: r, ...input }, { name: 'x', trials: 2 }).id;
  const ids = [id({}), id({ benchmark: b }), id({ benchmark: c }), id({ variants: [{ returns: b }] }), id({ variants: [{ returns: b }, { returns: c }] })];
  assert.equal(new Set(ids).size, ids.length, ids.join(' '));
  assert.equal(id({ benchmark: b }), ids[1]); assert.equal(id({ variants: [] }), ids[0]);
});

test('splitting a table of many strategies keeps quoted cells whole, wherever they stand', () => {
  const parts = splitBatchCsv('close time,comment,strategy_id,profit\n2024-01-02,"tp, partial",alpha,"1,234.50"\n2024-01-03,"said ""go"", then",beta,-5\n2024-01-04,,alpha,7\n2024-01-05,x,"gold, long",3');
  assert.deepEqual(parts, [
    { id: 'alpha', csv: 'close time,comment,profit\n2024-01-02,"tp, partial","1,234.50"\n2024-01-04,,7' },
    { id: 'beta', csv: 'close time,comment,profit\n2024-01-03,"said ""go"", then",-5' },
    { id: 'gold, long', csv: 'close time,comment,profit\n2024-01-05,x,3' },
  ]);
});

test('a high score beside a poor verdict says which of the two counts', () => {
  const s = sampleCsv('martingale'), rep = verify({ csv: s.csv }, s.meta);
  assert.equal(rep.verdict.key, 'under'); assert.ok(rep.score.score >= 60);
  assert.equal(rep.verdict.blurb, 'After tuning stopped, it did worse than the benchmark. That outweighs the score.');
  const good = sampleCsv('honest'), bad = sampleCsv('overfit');
  for (const x of [verify({ csv: good.csv }, good.meta), verify({ csv: bad.csv }, bad.meta)]) assert.doesNotMatch(x.verdict.blurb, /score/, 'no contradiction, nothing to explain');
  assert.match(overScore('unproven', 92, 'x'), /even with a score of 92/);
  for (const [k, n] of [['verified', 92], ['promising', 92], ['data', 60], ['under', 59], ['unproven', 0]]) assert.equal(overScore(k, n, 'x'), 'x');
});

test('a file is read once: its report comes with the dates and returns the page draws', async () => {
  const { checkFile } = await import('../verify.js'), { sampleCsv } = await import('../ui/verify-samples.js'), { parseReturnsCsv } = await import('../validate.js');
  for (const kind of ['honest', 'overfit', 'martingale', 'peek']) {
    const { csv, meta } = sampleCsv(kind, 900), out = checkFile({ csv }, meta), p = parseReturnsCsv(csv);
    assert.deepEqual(out.report, verify({ csv }, meta), kind);
    assert.deepEqual(out.series, { dates: p.dates, returns: p.strategy.r, bench: p.benchmark.r }); assert.equal(out.end, p.dates.at(-1));
  }
  // A trade log too, at the account size given. What the caller passes in is never taken for a file already read.
  const log = ['Entry time,Exit time,Profit', ...calendar(200, 1).map((d, i) => `${d} 10:00,${d} 15:00,${(i * 37) % 11 - 4}`)].join('\n'), big = checkFile({ csv: log }, { accountSize: 5000 });
  assert.deepEqual(big.report, verify({ csv: log }, { accountSize: 5000 })); assert.equal(big.series.returns.length, big.series.dates.length);
  assert.equal(verify({ csv: 'nonsense', parsed: {}, read: {} }).ok, false);
  // A date after the results end is set aside; an unreadable file has its reasons and nothing else.
  const { csv } = sampleCsv('honest', 900); assert.deepEqual(checkFile({ csv }, { holdoutStart: '2099-01-01' }).report, verify({ csv }, {}));
  const none = checkFile({ csv: 'date,return\nyesterday,1\ntoday,2' }, { holdoutStart: '2020-01-01' }); assert.equal(none.report.ok, false); assert.ok(none.report.reasons.length); assert.equal(none.end, undefined); assert.equal(none.series, null);
});

test('the luck check is never rounded up: just short of 95% does not read as 95%, and nothing is 100% sure', async () => {
  const { luckPct } = await import('../ui/fmt.js');
  for (const [x, s] of [[0.948, '94%'], [0.9499, '94%'], [0.95, '95%'], [0.29, '29%'], [0.57, '57%'], [0.9999, '99%'], [1, '99%'], [0, '0%'], [null, '—'], [NaN, '—']]) assert.equal(luckPct(x), s, String(x));
});
