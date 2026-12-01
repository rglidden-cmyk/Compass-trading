import test from 'node:test';
import assert from 'node:assert/strict';
import { dueAlerts, validAlert } from '../alerts.js';
import { marketSession } from '../calendar.js';

test('alerts fire once in the right direction', () => {
  const a = [{ id: 1, sym: 'AAPL', dir: 'above', px: 200 }, { id: 2, sym: 'AAPL', dir: 'below', px: 150 }, { id: 3, sym: 'MSFT', dir: 'below', px: 400, done: true }];
  assert.deepEqual(dueAlerts(a, { AAPL: 201 }).map((x) => x.id), [1]);
  assert.deepEqual(dueAlerts(a, { AAPL: 149, MSFT: 1 }).map((x) => x.id), [2]);
  assert.deepEqual(dueAlerts(a, {}), []);
  assert.ok(validAlert('BRK.B', 'above', 1));
  assert.ok(!validAlert('aapl', 'above', 1));
  assert.ok(!validAlert('AAPL', 'sideways', 1));
});

test('market holidays and early closes', () => {
  assert.equal(marketSession(new Date('2026-12-25T15:00:00Z')).state, 'closed');
  assert.match(marketSession(new Date('2026-12-25T15:00:00Z')).label, /holiday/);
  const eve = marketSession(new Date('2026-12-24T17:30:00Z')); // 12:30 ET
  assert.equal(eve.state, 'open');
  assert.match(eve.label, /closes in 30m \(early close/);
  assert.equal(marketSession(new Date('2026-12-24T18:30:00Z')).state, 'after'); // 13:30 ET
});
