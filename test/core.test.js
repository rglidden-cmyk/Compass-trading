import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCommand, sma, rsi, newAccount, placeOrder, processOrders, checkOrder, equity, journalStats, DEFAULT_RISK, cancelOrder,
} from '../core.js';

// Accounting tests check exact cash and P&L, so they run without slippage; costs have their own test.
const FRICTIONLESS = { ...DEFAULT_RISK, slippageBps: 0, commission: 0 };

test('parser: codes, aliases, names and questions', () => {
  const cases = [
    ['AAPL GP', 'GP', 'AAPL'],
    ['aapl gp', 'GP', 'AAPL'],
    ['GP', 'GP', 'MSFT'],
    ['chart', 'GP', 'MSFT'],
    ['apple chart', 'GP', 'AAPL'],
    ['show me apple chart', 'GP', 'AAPL'],
    ['apple', 'DES', 'AAPL'],
    ['aapl', 'DES', 'AAPL'],
    ['TSLA', 'DES', 'TSLA'],
    ['news', 'N', 'MSFT'],
    ['nvidia news', 'N', 'NVDA'],
    ['top news', 'TOP', 'MSFT'],
    ['my portfolio', 'PORT', 'MSFT'],
    ['biggest movers', 'MOST', 'MSFT'],
    ['world markets', 'WEI', 'MSFT'],
    ['nvda counsel', 'ASK', 'NVDA'],
    ['position size', 'ASK', 'MSFT'],
    ['help', 'HELP', 'MSFT'],
    ['why is nvda down today?', 'ASK', 'NVDA'],
    ['why is NVDA down', 'ASK', 'NVDA'],
    ['what is a pe ratio?', 'ASK', 'MSFT'],
    ['explain how stop orders work for beginners', 'ASK', 'MSFT'],
    ['tesla financials', 'FA', 'TSLA'],
    ['the s&p 500 chart', 'GP', 'SPY'],
  ];
  for (const [input, code, sym] of cases) {
    const r = parseCommand(input, 'MSFT');
    assert.equal(r.code, code, `${input} -> code ${r.code}`);
    assert.equal(r.symbol, sym, `${input} -> symbol ${r.symbol}`);
  }
});

test('parser: trade shortcut and unknown input', () => {
  const t = parseCommand('buy 5 shares of apple', 'MSFT');
  assert.equal(t.code, 'TRADE');
  assert.equal(t.symbol, 'AAPL');
  assert.deepEqual(t.trade, { side: 'buy', qty: 5 });
  const t2 = parseCommand('sell 2 TSLA');
  assert.equal(t2.symbol, 'TSLA');
  assert.equal(t2.trade.side, 'sell');
  assert.ok(parseCommand('').error);
  assert.ok(parseCommand('zzz qq').error);
});

test('indicators', () => {
  assert.deepEqual(sma([1, 2, 3, 4], 2), [null, 1.5, 2.5, 3.5]);
  const up = Array.from({ length: 30 }, (_, i) => i + 1);
  assert.equal(rsi(up, 14).at(-1), 100);
  const r = rsi([1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2], 14);
  assert.ok(r.at(-1) > 30 && r.at(-1) < 70);
});

test('paper: market buy, sell with realized P&L, cash and equity', () => {
  const a = newAccount(100000);
  const now = Date.UTC(2026, 10, 30, 15);
  let r = placeOrder(a, { symbol: 'AAPL', side: 'buy', qty: 10, type: 'market', stop: 190 }, 200, FRICTIONLESS, {}, now);
  assert.ok(r.ok, r.errors.join(';'));
  assert.equal(r.fills.length, 1);
  assert.equal(a.cash, 98000);
  assert.equal(a.positions.AAPL.qty, 10);
  assert.equal(a.orders.length, 1); // protective stop
  assert.equal(equity(a, { AAPL: 210 }), 100100);
  r = placeOrder(a, { symbol: 'AAPL', side: 'sell', qty: 4, type: 'market' }, 210, FRICTIONLESS, {}, now);
  assert.ok(r.ok);
  assert.equal(r.fills[0].realized, 40);
  assert.equal(a.positions.AAPL.qty, 6);
});

test('paper: risk checks block bad orders', () => {
  const a = newAccount(100000);
  const now = Date.UTC(2026, 10, 30, 15);
  // concentration: 20% max -> $20k at $100 = 200 shares max
  let c = checkOrder(a, { symbol: 'X', side: 'buy', qty: 250, type: 'market' }, 100, FRICTIONLESS, {}, now);
  assert.equal(c.ok, false);
  assert.match(c.errors.join(' '), /limit is 20%/);
  // short selling
  c = checkOrder(a, { symbol: 'X', side: 'sell', qty: 1, type: 'market' }, 100, FRICTIONLESS, {}, now);
  assert.equal(c.ok, false);
  // stop above entry
  c = checkOrder(a, { symbol: 'X', side: 'buy', qty: 10, type: 'market', stop: 120 }, 100, FRICTIONLESS, {}, now);
  assert.equal(c.ok, false);
  // cool-off
  c = checkOrder(a, { symbol: 'X', side: 'buy', qty: 1, type: 'market' }, 100, { ...DEFAULT_RISK, cooloffUntil: now + 1000 }, {}, now);
  assert.equal(c.ok, false);
  // per-trade risk warning (not a block)
  c = checkOrder(a, { symbol: 'X', side: 'buy', qty: 150, type: 'market', stop: 90 }, 100, FRICTIONLESS, {}, now);
  assert.equal(c.ok, true);
  assert.ok(c.warnings.some((w) => /per-trade/.test(w)));
});

test('paper: daily loss lock', () => {
  const a = newAccount(100000);
  const now = Date.UTC(2026, 10, 30, 15);
  placeOrder(a, { symbol: 'X', side: 'buy', qty: 200, type: 'market', stop: 99 }, 100, FRICTIONLESS, {}, now);
  // price crashes 20% -> -$4,000 = -4% of the day's starting equity
  const c = checkOrder(a, { symbol: 'Y', side: 'buy', qty: 1, type: 'market' }, 10, DEFAULT_RISK, { X: 80 }, now);
  assert.equal(c.ok, false);
  assert.match(c.errors.join(' '), /Daily loss limit/);
  // selling is still allowed
  const s = checkOrder(a, { symbol: 'X', side: 'sell', qty: 200, type: 'market' }, 80, DEFAULT_RISK, { X: 80 }, now);
  assert.equal(s.ok, true);
});

test('paper: resting limit fills later, then its stop triggers', () => {
  const a = newAccount(100000);
  const now = Date.UTC(2026, 10, 30, 15);
  const r = placeOrder(a, { symbol: 'X', side: 'buy', qty: 10, type: 'limit', limit: 95, stop: 90 }, 100, FRICTIONLESS, {}, now);
  assert.ok(r.ok);
  assert.equal(r.fills.length, 0);
  assert.equal(a.orders.length, 1);
  assert.equal(processOrders(a, { X: 97 }, now, FRICTIONLESS).length, 0);
  const f1 = processOrders(a, { X: 94 }, now, FRICTIONLESS);
  assert.equal(f1.length, 1);
  assert.equal(a.positions.X.qty, 10);
  assert.equal(a.orders.length, 1);
  assert.equal(a.orders[0].type, 'stop');
  const f2 = processOrders(a, { X: 89 }, now, FRICTIONLESS);
  assert.equal(f2.length, 1);
  assert.equal(a.positions.X, undefined);
  assert.equal(a.orders.length, 0);
  const st = journalStats(a.fills);
  assert.equal(st.trades, 1);
  assert.equal(st.winRate, 0);
  assert.equal(st.total, -50);
});

test('paper: cancel order and stops dropped when position is gone', () => {
  const a = newAccount(100000);
  const now = Date.UTC(2026, 10, 30, 15);
  placeOrder(a, { symbol: 'X', side: 'buy', qty: 10, type: 'market', stop: 90 }, 100, FRICTIONLESS, {}, now);
  placeOrder(a, { symbol: 'X', side: 'sell', qty: 10, type: 'market' }, 101, FRICTIONLESS, {}, now);
  processOrders(a, { X: 101 }, now, FRICTIONLESS);
  assert.equal(a.orders.length, 0);
  placeOrder(a, { symbol: 'Y', side: 'buy', qty: 1, type: 'limit', limit: 50 }, 100, FRICTIONLESS, {}, now);
  assert.equal(a.orders.length, 1);
  assert.ok(cancelOrder(a, a.orders[0].id));
  assert.equal(a.orders.length, 0);
});

test('paper costs: market and stop fills slip against you, limits do not, commission is charged', () => {
  const risk = { ...DEFAULT_RISK, slippageBps: 10, commission: 1 };
  const a = newAccount(100000);
  const now = Date.UTC(2026, 0, 5, 15);
  const buy = placeOrder(a, { symbol: 'X', side: 'buy', qty: 100, type: 'market', stop: 90 }, 100, risk, {}, now).fills[0];
  assert.ok(Math.abs(buy.price - 100.1) < 1e-9 && buy.quoted === 100 && buy.fee === 1);
  assert.ok(Math.abs(a.cash - (100000 - 100 * 100.1 - 1)) < 0.01);
  const stop = processOrders(a, { X: 89 }, now, risk)[0];
  assert.ok(Math.abs(stop.price - 89 * 0.999) < 1e-9, 'stop sells below the trigger price');
  assert.ok(Math.abs(stop.realized - ((89 * 0.999 - 100.1) * 100 - 1)) < 0.01);
  const b = newAccount(100000);
  placeOrder(b, { symbol: 'Y', side: 'buy', qty: 10, type: 'limit', limit: 95 }, 100, risk, {}, now);
  const lim = processOrders(b, { Y: 94 }, now, risk)[0];
  assert.equal(lim.price, 94, 'limit fills at the market price when better, no slippage');
  assert.equal(DEFAULT_RISK.slippageBps, 2);
});
