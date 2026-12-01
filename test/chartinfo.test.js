import test from 'node:test';
import assert from 'node:assert/strict';
import { chartSummary, chartRows } from '../chartinfo.js';

const bars = [
  { t: '2024-01-02T00:00:00Z', o: 100, h: 102, l: 99, c: 101, v: 1000 },
  { t: '2024-01-03T00:00:00Z', o: 101, h: 110, l: 100, c: 108, v: 2000 },
  { t: '2024-01-04T00:00:00Z', o: 108, h: 109, l: 95, c: 96, v: 1500 },
];

test('chart summary names range, start, end, signed change, high and low', () => {
  const s = chartSummary(bars, { name: 'AAPL price' });
  assert.match(s, /^AAPL price, 3 points from 2024-01-02 to 2024-01-04\./);
  assert.match(s, /Started at \$100\.00 and ended at \$96\.00 \(−4\.00%\)/);
  assert.match(s, /High \$110\.00 on 2024-01-03; low \$95\.00 on 2024-01-04\./);
  assert.match(chartSummary(bars.slice(0, 2)), /\(\+8\.00%\)/);
});

test('chart summary uses the given labels, so Mystery replays never leak dates', () => {
  const s = chartSummary(bars, { name: 'Mystery stock', when: (_, i) => `day ${i}` });
  assert.doesNotMatch(s, /2024/);
  assert.match(s, /from day 0 to day 2/);
});

test('line series and empty data', () => {
  assert.match(chartSummary([{ t: '2024-01-02', c: 10000 }, { t: '2024-01-03', c: 12000 }], { name: 'Account' }), /\$10,000\.00 and ended at \$12,000\.00 \(\+20\.00%\)/);
  assert.equal(chartSummary([], { name: 'X' }), 'X: no data to show.');
});

test('data table rows are newest first and capped', () => {
  const t = chartRows(bars, { max: 2 });
  assert.equal(t.total, 3);
  assert.equal(t.shown, 2);
  assert.deepEqual(t.rows[0], ['2024-01-04', '108.00', '109.00', '95.00', '96.00', '1,500']);
  assert.equal(t.ohlc, true);
  assert.deepEqual(chartRows([{ t: '2024-01-02', c: 5 }]).rows[0], ['2024-01-02', '5.00']);
});
