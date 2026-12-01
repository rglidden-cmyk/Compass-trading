import test from 'node:test';
import assert from 'node:assert/strict';
import { practiceEvents, practiceDone, newPracticeEvents, practiceRule } from '../practice.js';
import { migrateState, SCHEMA_VERSION } from '../schema.js';
import { COURSE } from '../training.js';

const run = (...actions) => actions.reduce(practiceEvents, newPracticeEvents());

test('week 1: market, limit and stop orders', () => {
  assert.equal(practiceDone(0, run({ type: 'order', kind: 'market' }, { type: 'order', kind: 'limit' })), false);
  assert.equal(practiceDone(0, run({ type: 'order', kind: 'market' }, { type: 'order', kind: 'limit' }, { type: 'order', kind: 'stop' })), true);
});

test('week 2: three different chart ranges, repeats do not count', () => {
  assert.equal(practiceDone(1, run({ type: 'range', range: '1D' }, { type: 'range', range: '1D' }, { type: 'range', range: '6M' })), false);
  assert.equal(practiceDone(1, run({ type: 'range', range: '1D' }, { type: 'range', range: '6M' }, { type: 'range', range: '5Y' })), true);
});

test('weeks 3, 4, 10, 11: 8 of the last 10 in the linked drill', () => {
  for (const w of [2, 3, 9, 10]) {
    const id = COURSE[w].practice.drill;
    const answers = (pattern) => pattern.map((ok) => ({ type: 'drill', id, ok }));
    assert.equal(practiceDone(w, run(...answers([1, 1, 1, 1, 1, 1, 1, 1]))), false, `week ${w + 1}: needs 10 answers`);
    assert.equal(practiceDone(w, run(...answers([1, 1, 1, 1, 1, 1, 1, 0, 0, 0]))), false, `week ${w + 1}: 7 of 10`);
    assert.equal(practiceDone(w, run(...answers([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0]))), true, `week ${w + 1}: last 10 has 8 right`);
    assert.equal(practiceDone(w, run(...answers([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]).map((a) => ({ ...a, id: 'other' })))), false, `week ${w + 1}: wrong drill`);
  }
});

test('weeks 5, 6, 7: the linked backtest; week 7 also needs the 10-stock test', () => {
  for (const w of [4, 5]) {
    const key = COURSE[w].practice.strategy;
    assert.equal(practiceDone(w, run({ type: 'backtest', key: 'buyhold', split: true })), false);
    assert.equal(practiceDone(w, run({ type: 'backtest', key, split: true })), true);
  }
  assert.equal(practiceDone(6, run({ type: 'backtest', key: 'smaCross', split: true })), false);
  assert.equal(practiceDone(6, run({ type: 'backtest', key: 'smaCross', split: true }, { type: 'backtest', key: 'smaCross', multi: true })), true);
});

test('week 8: three trades with notes; weeks 9 and 12: the linked replay', () => {
  assert.equal(practiceDone(7, run({ type: 'notes', count: 2 })), false);
  assert.equal(practiceDone(7, run({ type: 'notes', count: 3 })), true);
  assert.equal(practiceDone(8, run({ type: 'replay', scenario: 'tariff2025' })), false);
  assert.equal(practiceDone(8, run({ type: 'replay', scenario: 'covid' })), true);
  assert.equal(practiceDone(11, run({ type: 'replay', scenario: 'tariff2025' })), true);
  for (let w = 0; w < 12; w++) assert.ok(practiceRule(w), `week ${w + 1} explains its rule`);
});

test('the reducer never mutates its input', () => {
  const e = newPracticeEvents();
  practiceEvents(e, { type: 'order', kind: 'market' });
  assert.equal(e.orders.market, 0);
});

test('beta 0.7 saved state migrates to schemaVersion 2 without losing data', () => {
  const v1 = { mode: 'terminal', symbol: 'NVDA', watchlist: ['NVDA'], acct: { cash: 5, positions: { NVDA: { qty: 1, avg: 2 } }, orders: [], fills: [] }, train: { xp: 300, weeks: { 0: { passed: true } }, drills: {} }, missions: { lookup: true } };
  const v2 = migrateState(v1);
  assert.equal(v2.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(v2.acct, v1.acct);
  assert.deepEqual(v2.train, v1.train);
  assert.equal(v2.mode, 'terminal');
  assert.deepEqual(v2.equityLog, []);
  assert.equal(v2.prefs.reducedMotion, 'system');
  assert.equal(v2.practice.events.orders.market, 0);
  assert.equal(v2.missions.lookup, true);
  assert.equal(migrateState(v2), migrateState(v2).schemaVersion === 2 ? migrateState(v2) : null, 'idempotent');
  assert.equal(migrateState(v2).schemaVersion, 2);
});
