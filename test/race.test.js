import test from 'node:test';
import assert from 'node:assert/strict';
import { race, raceSays } from '../ui/race.js';
import { rng } from '../stats.js';

const draw = (seed, n, edge) => { const u = rng(seed); return Array.from({ length: n }, () => edge + 0.01 * Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u())); };

test('the race is the same every time, starts level and has a rival for each version tried', () => {
  const r = draw(1, 500, 0), a = race(r); assert.deepEqual(a, race(r));
  assert.equal(a.count, 40); assert.equal(race(r, null, 120).count, 120); assert.equal(race(r, null, 5000).count, 200);
  assert.ok(a.paths.every((p) => p[0] === 1 && p.length === a.at.length)); assert.equal(a.at.at(-1), 500);
});

test('rivals have no edge: over many records without one, about half end higher', () => {
  let share = 0; for (let s = 0; s < 60; s++) { const x = race(draw(100 + s, 500, 0)); share += x.higher / x.count / 60; }
  assert.ok(share > 0.4 && share < 0.6, String(share));
  // A record with a real edge leaves nearly all behind, however much the average itself made.
  let left = 0; for (let s = 0; s < 20; s++) left += race(draw(300 + s, 1000, 0.0015)).higher / 40 / 20;
  assert.ok(left < 0.05, String(left));
});

test('with a benchmark the rivals make what it made: following a rising market is no edge', () => {
  const market = draw(7, 750, 0.001), same = market.map((x, i) => x + (i % 2 ? 0.0001 : -0.0001));
  assert.ok(race(same).higher < race(same, market).higher); assert.ok(race(same, market).higher > 10);
});

test('records it can say nothing about get no race', () => {
  assert.equal(race([]), null); assert.equal(race(draw(1, 10, 0)), null); assert.equal(race(Array(100).fill(0)), null); assert.equal(race([...draw(1, 50, 0), NaN]), null);
});

test('the words fit the picture', () => {
  assert.equal(raceSays({ count: 40, higher: 0 }).result, 'None of 40 strategies with no edge ended higher.');
  assert.equal(raceSays({ count: 40, higher: 40 }, 1, true).result, 'All 40 strategies with no edge over the benchmark ended higher.'); assert.match(raceSays({ count: 40, higher: 7 }).result, /^7 of 40 /);
  assert.match(raceSays({ count: 50, higher: 3 }, 50).what, /one for each version you tried/); assert.doesNotMatch(raceSays({ count: 40, higher: 3 }, 1).what, /each version/); assert.doesNotMatch(raceSays({ count: 200, higher: 3 }, 900).what, /each version/);
});
