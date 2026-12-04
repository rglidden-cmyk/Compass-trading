// Tests for the browser modules that don't need a DOM: indicators, the strategy catalog, equations and descriptive
// report statistics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sma, ema, rsi, macd, bollinger, regimes, regimeStats, drawdown } from '../ui/indicators.js';
import { STRATEGIES, engineOptions, statusOf, byId, MIN_PAPER_DAYS } from '../ui/catalog.js';
import { EQUATIONS } from '../ui/equations.js';
import { earlyBooks, lateBooks } from '../scripts/_books.mjs';
import { descriptive } from '../verify.js';

const walk = (n, seed = 1) => { let x = 100, s = seed; return Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; x *= 1 + ((s / 2147483647) - 0.5) * 0.03; return x; }); };

test('indicators: simple values', () => {
  assert.deepEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const e = ema([1, 2, 3, 4, 5], 3); assert.equal(e[2], 2); assert.ok(Math.abs(e[4] - 4) < 1e-12);
  const up = rsi(Array.from({ length: 30 }, (_, i) => i + 1)); assert.equal(up.at(-1), 100);
  const b = bollinger([1, 1, 1, 1, 1], 3); assert.equal(b.up[4], 1); assert.equal(b.lo[4], 1);
  assert.deepEqual(drawdown([1, 2, 1, 3]), [0, 0, -0.5, 0]);
  const m = macd(walk(100)); assert.equal(m.line.length, 100); assert.ok(m.hist.at(-1) != null);
});

test('indicators: causal (no look-ahead): changing the future never changes the past', () => {
  const a = walk(400), b = a.slice(); for (let i = 300; i < 400; i++) b[i] *= 1.5;
  for (const f of [(x) => sma(x, 20), (x) => ema(x, 21), (x) => rsi(x), (x) => macd(x).line, (x) => bollinger(x).up, regimes]) {
    const fa = f(a), fb = f(b); assert.deepEqual(fa.slice(0, 300), fb.slice(0, 300));
  }
});

test('regimes: the four momentum states and next-day statistics', () => {
  const up = Array.from({ length: 300 }, (_, i) => 100 * 1.001 ** i);
  assert.equal(regimes(up).at(-1), 0); // bull
  const down = Array.from({ length: 300 }, (_, i) => 100 * 0.999 ** i);
  assert.equal(regimes(down).at(-1), 1); // bear
  const s = regimeStats(up, regimes(up));
  assert.equal(s[0].n, up.length - 1 - 252); assert.ok(s[0].s.ret > 0);
});

test('catalog: engine options match the books used by the paper record and the cross-market check', () => {
  const champ = { volTarget: 0.1, xsTilt: 0 };
  const books = { ...earlyBooks(champ, { aggressiveVolTarget: 0.5 }), ...lateBooks(champ, { withCarry: true }) };
  for (const [id, def] of Object.entries(books)) {
    if (def.kind !== 'trend') continue;
    assert.deepEqual(engineOptions(id, { aggressiveVolTarget: 0.5 }), JSON.parse(JSON.stringify(def.opt)), id);
    assert.ok(byId[id], `catalog has ${id}`);
  }
  assert.deepEqual(engineOptions('champion'), champ);
});

test('catalog: status labels never claim more than the record shows', () => {
  const paper = { books: { champion: {} }, entries: [{ date: 'a', books: { champion: {} } }, { date: 'b', books: { champion: {} } }] };
  assert.equal(statusOf(byId.champion, { paper }).key, 'insufficient');
  assert.equal(statusOf(byId.kalman, { paper }).key, 'experimental');
  assert.equal(statusOf(byId['60-40'], { paper }).key, 'benchmark');
  const long = { books: { champion: {} }, entries: Array.from({ length: MIN_PAPER_DAYS + 1 }, () => ({ books: { champion: {} } })), verdicts: { champion: 'Verified' } };
  assert.equal(statusOf(byId.champion, { paper: long }).label, 'Verified');
  assert.ok(STRATEGIES.every((s) => s.equation.includes('<math')));
});

test('equations: every formula renders as MathML and names its implementation', () => {
  assert.ok(EQUATIONS.length >= 18);
  for (const e of EQUATIONS) { assert.match(e.mathml, /<math/, e.id); assert.ok(e.impl && e.plain && e.vars.length, e.id); }
  assert.equal(new Set(EQUATIONS.map((e) => e.id)).size, EQUATIONS.length);
});

test('descriptive: total return, Sortino and profit factor', () => {
  const d = descriptive([0.1, -0.05, 0.02], 252);
  assert.ok(Math.abs(d.totalReturn - (1.1 * 0.95 * 1.02 - 1)) < 1e-12);
  assert.ok(Math.abs(d.profitFactor - 0.12 / 0.05) < 1e-12);
  assert.ok(d.sortino > 0);
  assert.equal(descriptive([0.01, 0.02], 252).profitFactor, null);
});
