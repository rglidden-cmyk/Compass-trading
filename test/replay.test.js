import test from 'node:test';
import assert from 'node:assert/strict';
import { newReplay, replayStep, replayTrade, replayReport, replayLessons, fillBar, newAccount, placeOrder, DEFAULT_RISK, parseCommand } from '../core.js';

// Accounting tests check exact cash and P&L, so they run without slippage; costs have their own test.
const FRICTIONLESS = { ...DEFAULT_RISK, slippageBps: 0, commission: 0 };

const day = (i) => new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString();
const mk = (closes) => closes.map((c, i) => ({ t: day(i), o: c, h: c + 1, l: c - 1, c, v: 1000 }));

test('replay never reveals future bars and steps one bar at a time', () => {
  const r = newReplay(mk([10, 11, 12, 13, 14, 15]), 2);
  assert.equal(r.i, 2);
  assert.equal(r.bars[r.i].c, 12);
  replayStep(r);
  assert.equal(r.i, 3);
  replayStep(r); replayStep(r);
  assert.equal(r.done, true);
  assert.deepEqual(replayStep(r), []);
  assert.equal(r.i, 5);
});

test('replay trading, scoring vs buy-and-hold, drawdown', () => {
  // prices: start 100, rise to 120, dip to 90, end 110
  const r = newReplay(mk([100, 100, 100, 110, 120, 90, 110]), 2);
  const buy = replayTrade(r, { side: 'buy', qty: 100, type: 'market', stop: 80 }, FRICTIONLESS);
  assert.ok(buy.ok, buy.errors.join(';'));
  while (!r.done) replayStep(r);
  const rep = replayReport(r);
  assert.equal(rep.trades, 1);
  assert.equal(rep.stopsUsed, 1);
  assert.ok(Math.abs(rep.buyHoldPct - 10) < 1e-9);
  assert.ok(Math.abs(rep.returnPct - 1) < 1e-9); // 100 shares x +$10 on $100k
  // peak equity 102,000 -> trough 99,000
  assert.ok(Math.abs(rep.maxDrawdownPct - (3000 / 102000) * 100) < 1e-9);
  assert.ok(replayLessons(rep).length >= 1);
});

test('stop gaps fill at the open, not the stop price', () => {
  const a = newAccount(100000);
  placeOrder(a, { symbol: 'X', side: 'buy', qty: 10, type: 'market', stop: 95 }, 100, FRICTIONLESS, {}, Date.UTC(2020, 0, 1));
  const fills = fillBar(a, 'X', { t: day(1), o: 90, h: 92, l: 88, c: 91, v: 1 }, undefined, FRICTIONLESS);
  assert.equal(fills.length, 1);
  assert.equal(fills[0].price, 90);
  assert.equal(fills[0].realized, -100);
});

test('limit buy fills when the bar trades through it', () => {
  const a = newAccount(100000);
  placeOrder(a, { symbol: 'X', side: 'buy', qty: 10, type: 'limit', limit: 97 }, 100, FRICTIONLESS, {}, Date.UTC(2020, 0, 1));
  assert.equal(fillBar(a, 'X', { t: day(1), o: 99, h: 101, l: 98, c: 100, v: 1 }, undefined, FRICTIONLESS).length, 0);
  const f = fillBar(a, 'X', { t: day(2), o: 99, h: 99, l: 96, c: 98, v: 1 }, undefined, FRICTIONLESS);
  assert.equal(f.length, 1);
  assert.equal(f[0].price, 97);
});

test('daily loss lock works inside replay (per replayed day)', () => {
  const r = newReplay(mk([100, 100, 100, 100]), 1);
  replayTrade(r, { side: 'buy', qty: 199, type: 'market' }, FRICTIONLESS);
  // same replayed day: price collapses intrabar is not visible, so simulate by checking next trade after a big drop day
  r.bars[2] = { t: r.bars[1].t, o: 80, h: 80, l: 80, c: 80, v: 1 }; // same date as the entry day
  replayStep(r);
  const again = replayTrade(r, { side: 'buy', qty: 1, type: 'market' }, FRICTIONLESS);
  assert.equal(again.ok, false);
  assert.match(again.errors.join(' '), /Daily loss limit/);
});

test('parser routes practice phrases to REPLAY', () => {
  for (const s of ['replay', 'practice', 'tesla replay', 'time machine', 'AAPL REPLAY']) {
    assert.equal(parseCommand(s, 'MSFT').code, 'REPLAY', s);
  }
  assert.equal(parseCommand('tesla replay', 'MSFT').symbol, 'TSLA');
});
