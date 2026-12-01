import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateState, SCHEMA_VERSION } from '../schema.js';

test('beta 0.7 saved state migrates to the current schema without losing account data', () => {
  const v1 = { mode: 'terminal', symbol: 'NVDA', watchlist: ['NVDA'], acct: { cash: 5, positions: { NVDA: { qty: 1, avg: 2 } }, orders: [], fills: [] }, train: { xp: 300, weeks: { 0: { passed: true } }, drills: {} }, missions: { lookup: true } };
  const v = migrateState(v1);
  assert.equal(v.schemaVersion, SCHEMA_VERSION);
  assert.equal(SCHEMA_VERSION, 3);
  assert.deepEqual(v.acct, v1.acct);
  assert.equal(v.mode, 'terminal');
  assert.deepEqual(v.equityLog, []);
  assert.equal(v.prefs.reducedMotion, 'system');
  assert.equal(v.missions.lookup, true);
  assert.equal(v.train, undefined, 'Academy progress is dropped');
  assert.equal(v.practice, undefined, 'practice tracking is dropped');
  assert.deepEqual(migrateState(v), v, 'idempotent');
  assert.equal(migrateState(null), null);
});

test('beta 0.8 (schema 2) state drops training and keeps everything else', () => {
  const v2 = { schemaVersion: 2, acct: { cash: 1, positions: {}, orders: [], fills: [] }, equityLog: [{ d: '2026-11-30', e: 1 }], prefs: { reducedMotion: 'reduce' }, train: { xp: 10, weeks: {}, drills: {} }, practice: { events: {} }, missions: { bt: true } };
  const v = migrateState(v2);
  assert.equal(v.schemaVersion, 3);
  assert.deepEqual(v.equityLog, v2.equityLog);
  assert.equal(v.prefs.reducedMotion, 'reduce');
  assert.equal(v.missions.bt, true);
  assert.ok(!('train' in v) && !('practice' in v));
});
