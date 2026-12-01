import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateAlerts, dueAlertsV2, markFired, isArmed, alertLevels, describeAlert, validAlertV2, firedText } from '../alerts.js';

const q = (price, prevClose = 100) => ({ price, prevClose });

test('beta 0.7 alerts migrate to v2 without losing anything', () => {
  const v1 = [
    { id: 1700000000000, sym: 'AAPL', dir: 'above', px: 230, done: false },
    { id: 1700000000001, sym: 'MSFT', dir: 'below', px: 400, done: true, at: 1700000500000, hit: 399.5 },
    { id: 3, sym: 'bad', dir: 'above', px: 1 },
  ];
  const v2 = migrateAlerts(v1);
  assert.equal(v2.length, 2, 'invalid alerts are dropped');
  assert.deepEqual(v2[0], { id: 1700000000000, sym: 'AAPL', kind: 'price', dir: 'above', value: 230, rearm: false, createdAt: 1700000000000 });
  assert.equal(v2[1].firedAt, 1700000500000);
  assert.equal(v2[1].firedPrice, 399.5);
  assert.equal(v2[1].firedDay, '2023-11-14');
  assert.deepEqual(migrateAlerts(v2), v2, 'idempotent');
  assert.deepEqual(migrateAlerts(null), []);
});

test('price alerts fire at the level in the right direction', () => {
  const a = [{ id: 1, sym: 'AAPL', kind: 'price', dir: 'above', value: 200 }, { id: 2, sym: 'AAPL', kind: 'price', dir: 'below', value: 150 }];
  assert.deepEqual(dueAlertsV2(a, { AAPL: q(200) }, '2026-11-30').map((x) => x.id), [1]);
  assert.deepEqual(dueAlertsV2(a, { AAPL: q(150) }, '2026-11-30').map((x) => x.id), [2]);
  assert.deepEqual(dueAlertsV2(a, { AAPL: q(175) }, '2026-11-30'), []);
  assert.deepEqual(dueAlertsV2(a, {}, '2026-11-30'), []);
  assert.equal(validAlertV2({ sym: 'AAPL', kind: 'price', dir: 'either', value: 1 }), false, 'price alerts need a direction');
});

test('percent alerts measure the move from yesterday\'s close', () => {
  const up = { id: 1, sym: 'X', kind: 'pct', dir: 'above', value: 3 };
  const down = { id: 2, sym: 'X', kind: 'pct', dir: 'below', value: 3 };
  const either = { id: 3, sym: 'X', kind: 'pct', dir: 'either', value: 3 };
  const run = (price) => dueAlertsV2([up, down, either], { X: q(price) }, '2026-11-30').map((x) => x.id);
  assert.deepEqual(run(103), [1, 3]);
  assert.deepEqual(run(102.9), []);
  assert.deepEqual(run(97), [2, 3]);
  assert.deepEqual(dueAlertsV2([either], { X: { price: 50 } }, '2026-11-30'), [], 'no previous close, no percent alert');
  assert.equal(validAlertV2({ sym: 'X', kind: 'pct', dir: 'above', value: 150 }), false);
});

test('alerts fire once; re-arm brings them back the next day only', () => {
  let list = [{ id: 1, sym: 'X', kind: 'price', dir: 'above', value: 10, rearm: true }, { id: 2, sym: 'X', kind: 'price', dir: 'above', value: 10, rearm: false }];
  const quotes = { X: q(11) };
  const fired = dueAlertsV2(list, quotes, '2026-11-30');
  assert.equal(fired.length, 2);
  list = markFired(list, fired, quotes, 1000, '2026-11-30');
  assert.equal(list[0].firedPrice, 11);
  assert.deepEqual(dueAlertsV2(list, quotes, '2026-11-30'), [], 'not twice in one day');
  assert.deepEqual(dueAlertsV2(list, quotes, '2026-12-01').map((x) => x.id), [1], 'only the re-arming alert returns tomorrow');
  assert.ok(isArmed(list[0], '2026-12-01') && !isArmed(list[1], '2026-12-01'));
});

test('chart levels for armed alerts, including both sides of an either-way percent alert', () => {
  const list = [
    { id: 1, sym: 'X', kind: 'price', dir: 'above', value: 120 },
    { id: 2, sym: 'X', kind: 'pct', dir: 'either', value: 5 },
    { id: 3, sym: 'Y', kind: 'price', dir: 'below', value: 1 },
    { id: 4, sym: 'X', kind: 'price', dir: 'below', value: 90, firedAt: 1, firedDay: '2026-11-30' },
  ];
  const lv = alertLevels(list, 'X', '2026-11-30', 100);
  assert.deepEqual(lv.map((l) => l.price), [120, 105, 95]);
  assert.equal(lv[0].label, 'Alert ≥ 120.00');
  assert.deepEqual(alertLevels(list, 'X', '2026-11-30', null).map((l) => l.price), [120], 'percent levels need a previous close');
});

test('plain-English descriptions', () => {
  assert.equal(describeAlert({ sym: 'AAPL', kind: 'price', dir: 'above', value: 230 }), 'AAPL rises to $230.00');
  assert.equal(describeAlert({ sym: 'AAPL', kind: 'pct', dir: 'either', value: 3 }), "AAPL moves 3% either way from yesterday's close");
  assert.match(firedText({ sym: 'X', kind: 'pct', dir: 'below', value: 3 }, q(96)), /X at \$96\.00 \(−4\.00% today\)/);
});
