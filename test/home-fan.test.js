import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS, TRIES, seeded, walks } from '../ui/fan.js';

test('the front-page picture is what its caption says: fair strategies, and luck alone always makes a winner', () => {
  const bests = [], all = [];
  for (let s = 1; s <= 500; s++) {
    const w = walks(seeded(s * 7919)), ends = w.map((x) => x.at(-1) / Math.sqrt(STEPS));
    assert.equal(w.length, TRIES); assert.deepEqual(ends, [...ends].sort((a, b) => a - b));
    all.push(...ends); bests.push(ends.at(-1));
  }
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(Math.abs(mean) < 0.03, `no edge on average: ${mean}`);
  assert.ok(Math.min(...bests) > 0.8, `the best of ${TRIES} is clearly up every time: ${Math.min(...bests)}`);
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /class="fan"[\s\S]{0,300}SIMULATED/, 'made-up data is labelled');
});
