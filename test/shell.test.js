import test from 'node:test';
import assert from 'node:assert/strict';
import { marketSession } from '../calendar.js';

test('market session follows New York time, DST included', () => {
  assert.equal(marketSession(new Date('2026-12-01T15:00:00Z')).state, 'open');   // Tue 10:00 ET (EST)
  assert.equal(marketSession(new Date('2026-07-01T13:00:00Z')).state, 'pre');   // Wed 09:00 EDT
  assert.equal(marketSession(new Date('2026-12-05T17:00:00Z')).state, 'closed'); // Saturday
  assert.equal(marketSession(new Date('2026-12-01T22:00:00Z')).state, 'after');  // Tue 17:00 ET
  assert.match(marketSession(new Date('2026-12-01T15:00:00Z')).label, /closes in 6h 0m/);
});
