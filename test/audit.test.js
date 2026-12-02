import test from 'node:test';
import assert from 'node:assert/strict';
import { altmanZ2, beneishM, accountingScreens } from '../audit.js';

const base = { year: 2024, revenue: 1000, costOfRevenue: 600, receivables: 100, assetsCurrent: 400, liabilitiesCurrent: 200, ppe: 300, assets: 1000, liabilities: 500, equity: 500, retainedEarnings: 300, operatingIncome: 150, depreciation: 50, sga: 150, netIncome: 100, opCashFlow: 120, longTermDebt: 200 };

test("Altman Z'' matches a hand calculation and zones", () => {
  const z = altmanZ2(base);
  // 6.56·0.2 + 3.26·0.3 + 6.72·0.15 + 1.05·1 = 1.312 + 0.978 + 1.008 + 1.05 = 4.348
  assert.ok(Math.abs(z.z - 4.348) < 1e-9);
  assert.equal(z.zone, 'safe');
  assert.equal(altmanZ2({ ...base, retainedEarnings: -800, operatingIncome: -50 }).zone, 'distress');
  const miss = altmanZ2({ ...base, retainedEarnings: undefined });
  assert.equal(miss.available, false);
  assert.deepEqual(miss.missing, ['retainedEarnings']);
});

test('Beneish M: an unchanged company scores the model constant plus the coefficients (all indices 1, TATA from accruals)', () => {
  const prev = { ...base, year: 2023 };
  const m = beneishM(base, prev);
  // All index ratios are 1; TATA = (100 − 120)/1000 = −0.02.
  const expected = -4.84 + 0.92 + 0.528 + 0.404 + 0.892 + 0.115 - 0.172 + 4.679 * -0.02 - 0.327;
  assert.ok(Math.abs(m.m - expected) < 1e-9, `${m.m} vs ${expected}`);
  assert.equal(m.flag, 'below -2.22 (no flag)');
  // Receivables doubling while sales are flat and big accruals push it up
  const hot = beneishM({ ...base, receivables: 300, netIncome: 300, opCashFlow: 20 }, prev);
  assert.ok(hot.m > m.m);
  assert.match(hot.flag, /look closer|borderline/);
  assert.equal(beneishM({ ...base, sga: undefined }, prev).available, false);
});

test('accountingScreens picks the latest year and its predecessor, and handles gaps', () => {
  const s = accountingScreens([base, { ...base, year: 2023, receivables: 80, revenue: 900 }]);
  assert.equal(s.year, 2024);
  assert.equal(s.altman.available, true);
  assert.equal(s.beneish.available, true);
  assert.ok(Math.abs(s.cashConversion - 1.2) < 1e-9);
  assert.ok(Math.abs(s.receivablesVsRevenueGrowth.receivables - 0.25) < 1e-9);
  assert.match(s.note, /not evidence of wrongdoing/);
  assert.equal(accountingScreens([base]).beneish.available, false);
  assert.equal(accountingScreens([]), null);
});
