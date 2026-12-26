// The sliders under "What it checks": what each one claims must be what Compass's own checks say about its record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHECKS, TRIES, demo, paths } from '../ui/try-checks.js';

const all = (id) => Array.from({ length: CHECKS[id].max + 1 }, (_, v) => demo(id, v));

test('luck: more tries never look worse, and none of them passes the luck check', () => {
  const x = all('luck'), best = x.map((d) => Number(d.big));
  assert.equal(x.length, TRIES.length);
  best.forEach((s, i) => assert.ok(!i || s >= best[i - 1]));
  assert.ok(best.at(-1) > 1.5, 'the luckiest of a thousand should look good');
  assert.ok(x.every((d) => d.tone === 'bad'), 'no coin flip may pass');
});

test('mistakes: no peeking raises no flag, half the days stops the verdict', () => {
  const x = all('mistakes'), rank = { neutral: 0, warn: 1, bad: 2 };
  assert.equal(x[0].tone, 'neutral'); assert.equal(x.at(-1).tone, 'bad');
  x.forEach((d, i) => assert.ok(!i || rank[d.tone] >= rank[x[i - 1].tone], `step ${i}`));
});

test('costs: the profit is gone at the cost the panel names', () => {
  const x = all('costs'), gone = Math.round(parseFloat(x[0].call.match(/[\d.]+/)[0]) * 100);
  assert.equal(x[0].big, '15.0%');
  assert.equal(x[gone].big, '0.0%');
  assert.ok(parseFloat(x[gone - 1].big) > 0 && x[gone + 1].big.startsWith('−'));
});

test('bad runs: every order ends at the same profit, and one in twenty falls past the named drop', () => {
  const x = all('runs'), end = x[0].line.at(-1), named = Number(x[0].call.match(/past (\d+)%/)[1]);
  assert.ok(x.every((d) => Math.abs(d.line.at(-1) - end) < 1e-9));
  assert.equal(x.filter((d) => d.tone === 'bad').length, x.length / 20 - 1);
  assert.ok(x.filter((d) => d.tone === 'bad').every((d) => parseInt(d.big.slice(1), 10) >= named));
});

test('every position draws inside the picture and is marked simulated', () => {
  for (const id of Object.keys(CHECKS)) for (const d of all(id)) {
    const p = paths(d); assert.ok(!/NaN|Infinity/.test(p.line + p.crowd + p.area)); assert.ok(p.end >= 0 && p.end <= 1); assert.ok(d.say && d.call);
  }
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), stage = html.slice(html.indexOf('id="tcStage"'));
  assert.ok(stage.slice(0, 400).includes('SIMULATED'));
  for (const id of Object.keys(CHECKS)) assert.ok(html.includes(`data-check="${id}"`));
});
