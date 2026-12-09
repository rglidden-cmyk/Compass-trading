// The forward paper record books each day with the backtest's own accounting (paper-book.js). Synthetic prices, so
// nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookDay, PAPER_ACCOUNTING } from '../paper-book.js';
import { trendPortfolio, alignBars } from '../portfolio-trend.js';
import { trending } from './helpers/synthetic.js';

test('first day: nothing earned or traded yet', () => {
  assert.deepEqual(bookDay(null, { SPY: 0.5 }), { ret: 0, equity: 1, weights: { SPY: 0.5 } });
});

test('unchanged weights: the holdings earn their price changes and pay no costs', () => {
  const b = bookDay({ weights: { A: 0.5, B: 0.25 }, equity: 1.1 }, { A: 0.5, B: 0.25 }, { move: (s) => ({ A: 0.02, B: -0.04 })[s] });
  assert.equal(b.ret, 0);
  assert.equal(b.cost, undefined);
  const c = bookDay({ weights: { A: 0.5 }, equity: 1 }, { A: 0.5 }, { move: () => 0.01 });
  assert.equal(c.ret, 0.005);
  assert.equal(c.equity, 1.005);
});

test('trading pays the backtest cost on every traded amount, sells and buys alike', () => {
  // 30 points out of A, 10 into B, and C closed completely: 0.3 + 0.1 + 0.2 = 0.6 of the book traded.
  const b = bookDay({ weights: { A: 0.5, B: 0.1, C: 0.2 }, equity: 1 }, { A: 0.2, B: 0.2 }, { move: () => 0 });
  assert.equal(PAPER_ACCOUNTING.costBps, 5);
  assert.equal(b.cost, 0.0003);
  assert.equal(b.ret, -0.0003);
  // A book's own cost setting wins, and costs compound with the day's return as in the engine.
  const c = bookDay({ weights: { A: 1 }, equity: 2 }, { A: 0.5 }, { move: () => 0.1, costBps: 20 });
  assert.equal(c.cost, 0.001);
  assert.equal(c.ret, +(1.1 * 0.999 - 1).toFixed(6));
  assert.equal(c.equity, +(2 * 1.1 * 0.999).toFixed(6));
});

test('cash and financing: idle cash earns the cash fund only for books that hold one; borrowing pays for its days', () => {
  const held = { weights: { A: 0.6 }, equity: 1 };
  assert.equal(bookDay(held, { A: 0.6 }, { move: () => 0 }).ret, 0);
  assert.equal(bookDay(held, { A: 0.6 }, { move: () => 0, cashMove: 0.001 }).ret, 0.0004);
  const lev = bookDay({ weights: { A: 1.5 }, equity: 1 }, { A: 1.5 }, { move: () => 0, years: 1 / 365.25, financing: 0.05 });
  assert.equal(lev.ret, +(-(0.5 * 0.05) / 365.25).toFixed(6));
});

test('a missing price earns nothing that day rather than a made-up return', () => {
  assert.equal(bookDay({ weights: { A: 0.5, B: 0.5 }, equity: 1 }, { A: 0.5, B: 0.5 }, { move: (s) => (s === 'A' ? 0.02 : null) }).ret, 0.01);
});

test('booking the engine day by day reproduces its backtest: one accounting for both', () => {
  const s = {};
  for (let k = 0; k < 5; k++) s[`A${k}`] = trending(2200, { seed: 40 + k, period: 300 + 70 * k, amp: 0.3 });
  const res = trendPortfolio(s, { volTarget: 0.1 }), { close } = alignBars(s);
  let book = { weights: res.weights[res.start], equity: 1 }, costDays = 0;
  for (let t = res.start + 1; t < res.dates.length; t++) {
    book = bookDay(book, res.weights[t], { move: (sym) => close[sym][t] / close[sym][t - 1] - 1 });
    if (book.cost) costDays++;
  }
  const engine = res.curve.at(-1) / res.curve[res.start];
  assert.ok(Math.abs(book.equity / engine - 1) < 1e-4, `record ${book.equity} vs engine ${engine}`);
  assert.ok(costDays > 20, `costs charged on ${costDays} rebalance days`);
  // Without costs the record would have drifted above the backtest.
  let free = { weights: res.weights[res.start], equity: 1 };
  for (let t = res.start + 1; t < res.dates.length; t++) free = bookDay(free, res.weights[t], { move: (sym) => close[sym][t] / close[sym][t - 1] - 1, costBps: 0 });
  assert.ok(free.equity > book.equity * (1 + 1e-4), `${free.equity} vs ${book.equity}`);
});
