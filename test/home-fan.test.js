import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TRIES, fanSvg, place, walks } from '../scripts/home-fan.mjs';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the picture beside the headline is what its caption says', () => {
  const svg = page.match(/<!-- fan -->([\s\S]*?)<!-- \/fan -->/)?.[1];
  assert.equal(svg, fanSvg(), 'run node scripts/home-fan.mjs --write');
  assert.equal(place(page), page);
  assert.equal(svg.match(/M/g).length, TRIES, 'every try is drawn');
  const ends = walks().map((w) => w.at(-1)), mean = ends.reduce((a, b) => a + b, 0) / TRIES;
  assert.ok(Math.abs(mean) < 2 * Math.sqrt(44 / TRIES), `no edge on average: ${mean}`);
  assert.match(page, /class="fan"[\s\S]{0,20000}?SIMULATED/, 'made-up data is labelled');
});
