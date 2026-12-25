import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { place } from '../scripts/home-fan.mjs';
import { STEPS, TRIES, fanSvg, walks } from '../ui/fan.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the picture beside the headline is what its caption says', () => {
  const svg = page.match(/<!-- fan -->([\s\S]*?)<!-- \/fan -->/)?.[1];
  assert.equal(svg, fanSvg(), 'run node scripts/home-fan.mjs --write');
  assert.equal(place(page), page);
  assert.equal(svg.match(/M/g).length, TRIES, 'every try is drawn');
  const ends = walks().map((w) => w.at(-1)), mean = ends.reduce((a, b) => a + b, 0) / TRIES;
  assert.ok(Math.abs(mean) < 2 * Math.sqrt(STEPS / TRIES), `no edge on average: ${mean}`);
  assert.match(page, /class="fan"[\s\S]{0,20000}?SIMULATED/, 'made-up data is labelled');
});

test('new draws are fair, and luck alone always makes a winner', () => {
  const draws = 500, bests = [], all = [];
  for (let s = 1; s <= draws; s++) { const ends = walks(s * 7919).map((w) => w.at(-1) / Math.sqrt(STEPS)); all.push(...ends); bests.push(Math.max(...ends)); }
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  assert.ok(Math.abs(mean) < 0.03, `no edge on average: ${mean}`);
  assert.ok(Math.min(...bests) > 0.8, `the best of ${TRIES} is clearly up every time: ${Math.min(...bests)}`);
  assert.notEqual(fanSvg(1), fanSvg(2));
});
