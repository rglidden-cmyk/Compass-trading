import test from 'node:test';
import assert from 'node:assert/strict';
import { tradeStats, dailyReturns, inOrder, longestLosing } from '../trades.js';
import { tradesHtml, tradesMarkdown, spendRoom, money } from '../ui/trades-view.js';
import { verify } from '../verify.js';

const day = (k) => new Date(Date.UTC(2022, 0, 3) + k * 864e5).toISOString().slice(0, 10);
const rows = (pnl) => pnl.map((x, k) => ({ d: day(k), pnl: x }));

test('trade figures: worked by hand on ten trades', () => {
  const t = tradeStats(rows([100, -50, -50, -50, 300, 10, -20, 0, -10, 20]), 10000);
  assert.equal(t.n, 10); assert.equal(t.total, 250); assert.equal(t.perTrade, 25); assert.equal(t.winRate, 0.4);
  assert.equal(t.avgWin, 107.5); assert.equal(t.avgLoss, 36);
  assert.ok(Math.abs(t.needWinRate - 36 / 143.5) < 1e-12);
  assert.equal(t.toErase, 1, 'the 300 alone holds the 250 profit');
  assert.equal(t.best.count, 4); assert.equal(t.best.profit, -180);
  assert.equal(t.streak.actual, 3);
  assert.deepEqual(t.costs.map((c) => c.profit), [250, 187.5, 125, 62.5]);
  assert.ok(t.costs.every((c, i) => !i || c.sharpe < t.costs[i - 1].sharpe), 'more cost, lower Sharpe');
  assert.ok(Math.abs(t.costs[0].sharpe) < 20, 'a yearly Sharpe, not a unit slip');
  assert.equal(t.bars.counts.reduce((a, b) => a + b, 0), 10, 'every trade is in a bar');
  assert.equal(tradeStats(rows([1, 2, 3]), 1000), null, 'too few trades to describe');
});

test('trade figures: the average is exactly the cost that erases the profit', () => {
  const list = rows([100, -50, 30, -20, 45, -5, 60, -40, 10, 25, -15]), t = tradeStats(list, 5000);
  const spent = dailyReturns(list, 5000, t.perTrade).r.reduce((eq, r) => eq * (1 + r), 5000);
  assert.ok(Math.abs(spent - 5000) < 1e-6);
});

test('trade figures: a newest-first file gives the same answer, and a losing one offers no cost room', () => {
  const same = [{ d: '2022-01-03', pnl: -5 }, { d: '2022-01-03', pnl: 8 }, ...rows([1, -2, -3, -4, 5, 6, -7, 8, 9]).map((x) => ({ ...x, d: `2022-02-${x.d.slice(8)}` }))];
  assert.deepEqual(inOrder([...same].reverse()), same);
  assert.deepEqual(tradeStats([...same].reverse(), 1000), tradeStats(same, 1000));
  const bad = tradeStats(rows([10, -20, -30, 5, -10, -10, 4, -8, 2, -1]), 1000);
  assert.equal(bad.toErase, null); assert.equal(bad.costs, null);
  assert.match(tradesHtml(bad), /no room for any extra cost/);
  assert.equal(longestLosing([-1, 0, -1, -1, 2]), 2, 'a break-even trade ends a run');
  for (const flat of [new Array(12).fill(0), new Array(12).fill(5), new Array(12).fill(-5)]) assert.doesNotMatch(tradesHtml(tradeStats(rows(flat), 1000)), /NaN|undefined|Infinity/);
});

test('trade figures: outliers share the end bars instead of flattening the rest', () => {
  const t = tradeStats(rows([...Array.from({ length: 199 }, (_, k) => (k % 2 ? 10 : -9)), 5000]), 100000);
  assert.ok(t.bars.beyondHigh && !t.bars.beyondLow); assert.ok(t.bars.step <= 2);
  assert.match(tradesHtml(t), /or better: \d+ trade/);
});

test('trade figures: in the report for a trade log only, without touching the score', () => {
  const log = ['Close time,Profit', ...rows(Array.from({ length: 300 }, (_, k) => (k * 37) % 101 - 45)).map((x) => `${x.d},${x.pnl}`)].join('\n');
  const rep = verify({ csv: log }, { trials: 1, accountSize: 20000 });
  assert.equal(rep.stats.trades.n, 300);
  assert.equal(rep.fromTrades.list, undefined, 'the saved report does not repeat every trade');
  assert.ok(!rep.steps.some((s) => s.id === 'turnover'), 'the cost question is already answered per trade');
  assert.match(tradesMarkdown(rep.stats.trades).join('\n'), /^## Your trades\n- Each trade kept [\d.]+ on average/);
  const plain = verify({ csv: ['date,r', ...rows(Array.from({ length: 300 }, (_, k) => ((k * 37) % 101 - 45) / 1e4)).map((x) => `${x.d},${x.pnl}`)].join('\n') }, { trials: 1 });
  assert.equal(plain.stats.trades, null); assert.ok(plain.steps.some((s) => s.id === 'turnover'));
});

test('trade figures: what a typed cost leaves', () => {
  assert.equal(spendRoom(5, 100, 1000), 'Leaves 500.00 of 1,000 (50%).');
  assert.equal(spendRoom(12, 100, 1000), 'Erases the profit: a 200.00 loss over 100 trades.');
  assert.equal(spendRoom(-1, 100, 1000), ''); assert.equal(money(-1e-12), '0.00', 'rounding dust, and no minus on zero');
});

test('small amounts and rare wins are not rounded away to 0.00 or 0%', () => {
  assert.deepEqual([0.0021, -0.0005277, 0.05, 0.25, 12, 1234, 0.00000012, 0].map(money), ['0.0021', '−0.00053', '0.050', '0.25', '12.00', '1,234', '0.00000012', '0.00']);
  const D = Array.from({ length: 200 }, (_, i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10)), log = (f) => tradesMarkdown(tradeStats(D.map((d, i) => ({ d, pnl: f(i) })), 10000)).join('\n');
  const rare = log((i) => (i === 50 ? 5000 : -10)); // 1 win in 200
  assert.match(rare, /0\.5% of trades made money.*needs about 0\.2% to break even/); assert.match(rare, /Taking away the best trade turns/);
  assert.match(log((i) => (i === 50 ? -900 : 10)), /99\.5% of trades made money.*needs about 98\.9% to break even/);
  assert.match(log((i) => (i % 2 ? 0.003 : -0.002)), /Each trade kept 0\.00050 on average/);
  assert.match(log((i) => (i % 3 ? 20 : -10)), /67% of trades made money.*needs about 33% to break even/);
});
