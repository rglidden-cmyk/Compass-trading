// Every registered version, on untidy simulated prices (a fund that starts late, missing days, a shared crash):
//   1. nothing decided or earned up to a day may change when every price after that day is changed;
//   2. booking it day by day, as the paper record does, gives the same result as its backtest.
// The list comes from scripts/_books.mjs, so a version registered later is checked without anyone remembering to.
// Simulated prices: this checks the code, and says nothing about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trendPortfolio } from '../portfolio-trend.js';
import { bookDay } from '../paper-book.js';
import { earlyBooks, lateBooks } from '../scripts/_books.mjs';
import { randomWalk, trending, lcg, gauss } from './helpers/synthetic.js';

const N = 1400, CRASH = [1120, 1150], day = (b) => b.t.slice(0, 10);
/** Multiply a whole bar, so opens, highs and lows stay consistent with the close. */
const scale = (b, k) => ({ ...b, o: b.o * k, h: b.h * k, l: b.l * k, c: b.c * k });

function prices() {
  const r = lcg(31); let k = 1;
  // One crash shared by all funds, with a few very bad days: it sets off the loss brake and the expected-shortfall overlay.
  const shock = Array.from({ length: N }, (_, i) => (k *= i >= CRASH[0] && i < CRASH[1] ? Math.exp(-0.012 + 0.025 * gauss(r)) : 1));
  const raw = [
    randomWalk(N, { seed: 2, drift: 0.0009, vol: 0.006 }), randomWalk(N, { seed: 5, drift: 0.0008, vol: 0.007 }), trending(N, { seed: 4, period: 300 }), randomWalk(N, { seed: 9, drift: 0.0007, vol: 0.009 }),
    trending(N, { seed: 11, period: 700 }), randomWalk(N, { seed: 21, drift: 0.001, vol: 0.008 }), randomWalk(N, { seed: 8, drift: 0.0006, vol: 0.005 }),
  ].map((bars) => bars.map((b, i) => scale(b, shock[i])));
  raw[5] = raw[5].slice(450); // starts late
  raw[1] = raw[1].filter((_, i) => i % 97 !== 0); // a missing day now and then
  raw[6] = raw[6].filter((_, i) => i <= 900 || i >= 906); // a week without prices
  return Object.fromEntries(raw.map((b, i) => [`F${i}`, b]));
}

const S = prices(), CASH = randomWalk(N, { seed: 77, drift: 0.0001, vol: 0.0001 });
const CARRY = Object.fromEntries(Object.keys(S).map((id, i) => [id, S[id].map((b, j) => ({ t: b.t, carry: Math.sin(j / 60 + i) }))]));
const champ = { volTarget: 0.1, xsTilt: 0 };
const books = Object.entries({ ...earlyBooks(champ, {}), ...lateBooks(champ, { withCarry: true }) }).filter(([, d]) => d.kind === 'trend');
const optOf = (d, cash = CASH, carry = CARRY) => ({ ...d.opt, ...(d.cash ? { cash } : {}), ...(d.needsCarry ? { carry } : {}) });
const full = Object.fromEntries(books.map(([id, d]) => [id, trendPortfolio(S, optOf(d))]));
const weightsOf = (p, to) => JSON.stringify(p.weights.slice(0, to + 1));

test('every registered version: changing all later prices changes nothing up to that day', () => {
  // The cut must fall ON a day the engine decides (every 21 days from day 756): a rule that peeks one day ahead is
  // invisible on any other day. 1134 is inside the crash and 1176 after it (also a weekly decision day); on 1260 the
  // correlations are fitted again (every 252 days).
  // Two different futures. Mixed: each fund jumps its own way, so rankings and correlations change too, not only sizes.
  // Falling: every fund drops at once, which is all that a rule looking only at losses can react to.
  const futures = { mixed: (i, k) => ((i + k) % 2 ? 1.6 + 0.2 * k : 0.7 - 0.05 * k), falling: (i, k) => 0.6 - 0.03 * k };
  for (const at of [1134, 1176, 1260]) for (const factor of Object.values(futures)) {
    const cut = full.champion.dates[at];
    const later = (bars, k) => bars.map((b, i) => (day(b) <= cut ? b : scale(b, factor(i, k))));
    const S2 = Object.fromEntries(Object.entries(S).map(([id, b], k) => [id, later(b, k)])), cash = later(CASH, 0);
    const carry = Object.fromEntries(Object.entries(CARRY).map(([id, c]) => [id, c.map((x) => (day(x) <= cut ? x : { ...x, carry: -x.carry }))]));
    for (const [id, d] of books) {
      const a = full[id], b = trendPortfolio(S2, optOf(d, cash, carry)), t = a.dates.indexOf(cut);
      assert.ok(t > a.start, `${id}: ${cut} is after its first trade`);
      assert.equal(weightsOf(b, t), weightsOf(a, t), `${id}: weights up to ${cut} used later prices`);
      assert.deepEqual(b.curve.slice(0, t + 1), a.curve.slice(0, t + 1), `${id}: value up to ${cut} used later prices`);
      assert.notEqual(weightsOf(b, b.dates.length - 1), weightsOf(a, a.dates.length - 1), `${id}: the later prices did change something`);
    }
  }
});

test('the simulated prices set off every version\'s own rule, so the check above is not empty', () => {
  const same = books.filter(([id]) => id !== 'champion' && JSON.stringify(full[id].weights) === JSON.stringify(full.champion.weights)).map(([id]) => id);
  assert.deepEqual(same, ['tbill-cash'], 'only the T-bill version holds the champion\'s funds (it differs in what idle cash earns)');
  assert.notDeepEqual(full['tbill-cash'].curve, full.champion.curve);
});

test('every registered version: booked day by day as the paper record does, it matches its backtest', () => {
  const closes = Object.fromEntries(Object.entries({ ...S, CASH }).map(([id, bars]) => { const m = new Map(bars.map((b) => [day(b), b.c])); let last = null; return [id, full.champion.dates.map((d) => (last = m.get(d) ?? last))]; }));
  const change = (id, t) => (closes[id][t - 1] && closes[id][t] ? closes[id][t] / closes[id][t - 1] - 1 : null);
  for (const [id, d] of books) {
    const p = full[id], from = p.start + 1;
    let prev = null, worst = 0;
    for (let t = from; t < p.dates.length; t++) {
      prev = bookDay(prev, p.weights[t], { move: (sym) => change(sym, t), cashMove: d.cash ? change('CASH', t) : null, years: 1 / 252 });
      worst = Math.max(worst, Math.abs(prev.equity / (p.curve[t] / p.curve[from]) - 1));
    }
    assert.ok(worst < 5e-4, `${id}: the record drifts ${(worst * 100).toFixed(3)}% from the backtest`);
  }
});
