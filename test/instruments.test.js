import test from 'node:test';
import assert from 'node:assert/strict';
import { isFund, financialRows, priceFacts, FUNDS, describe8K } from '../instruments.js';

test('change over a number of sessions', async () => {
  const { changeOver } = await import('../instruments.js');
  const c = [100, 101, 102, 103, 104, 110];
  assert.equal(+changeOver(c, 5).toFixed(6), 10, '5 sessions back from the last close');
  assert.equal(+changeOver(c, 1).toFixed(6), +((110 / 104 - 1) * 100).toFixed(6));
  assert.equal(+changeOver(c).toFixed(6), 10, 'whole series when no count is given');
  assert.equal(changeOver(c, 9), null, 'not enough history');
  assert.equal(changeOver([5], 1), null);
});

test('8-K item codes in plain English', () => {
  assert.equal(describe8K('2.02,9.01'), 'Earnings results');
  assert.equal(describe8K('5.02, 7.01'), 'Leadership change, Public announcement');
  assert.equal(describe8K('9.01'), '');
  assert.equal(describe8K('6.99'), 'Item 6.99');
  assert.equal(describe8K(''), '');
});

test('funds are recognised by list or by an SEC name with no revenue', () => {
  assert.ok(isFund('GLD', null) && isFund('SPY') && FUNDS.GLD.includes('gold'));
  assert.ok(isFund('ZZZT', { name: 'SPDR GOLD TRUST', years: [{ year: 2025, revenue: null }] }));
  assert.ok(!isFund('BRK.B', { name: 'BERKSHIRE HATHAWAY INC', years: [{ year: 2025, revenue: 3e11 }] }));
  assert.ok(!isFund('XYZ', { name: 'Royalty Trust Inc', years: [{ year: 2025, revenue: 5e6 }] }), 'a "trust" with revenue is a company');
  assert.ok(!isFund('AAPL', null));
});

test('financial rows: growth, margins, ROE and leverage; empty rows dropped', () => {
  const f = financialRows([
    { year: 2025, revenue: 120, netIncome: 30, eps: 3, opCashFlow: 40, assets: 500, liabilities: 300, equity: 200 },
    { year: 2024, revenue: 100, netIncome: 20, eps: 2, opCashFlow: 0, assets: 450, liabilities: 280, equity: 170 },
  ]);
  assert.deepEqual(f.years, [2024, 2025], 'oldest first');
  const get = (k) => f.rows.find((r) => r.key === k)?.values;
  assert.deepEqual(get('revGrowth'), [null, 20]);
  assert.deepEqual(get('margin'), [20, 25]);
  assert.deepEqual(get('epsGrowth'), [null, 50]);
  assert.deepEqual(get('roe').map((v) => +v.toFixed(2)), [11.76, 15]);
  assert.equal(get('de')[1], 1.5);
  assert.deepEqual(get('opCashFlow'), [null, 40], 'a reported $0 cash flow is treated as missing');
  const fund = financialRows([{ year: 2025, revenue: null, netIncome: 10, eps: 29, opCashFlow: 0, assets: 1e11, liabilities: 2e8, equity: null }]);
  assert.deepEqual(fund.rows.map((r) => r.key), ['netIncome', 'eps', 'assets', 'liabilities'], 'no walls of dashes');
});

test('price facts: 1-year range position, return and volume vs usual', () => {
  const bars = Array.from({ length: 40 }, (_, i) => ({ c: 100 + i, h: 101 + i, l: 99 + i, v: 1000 }));
  const p = priceFacts(bars, { price: 120, volume: 2000 });
  assert.equal(p.hi52, 140); assert.equal(p.lo52, 99);
  assert.equal(+p.rangePos.toFixed(2), +((21 / 41) * 100).toFixed(2));
  assert.equal(+p.yearReturn.toFixed(9), 20);
  assert.equal(p.relVol, 2);
  assert.deepEqual(priceFacts([], null).hi52, null);
});
