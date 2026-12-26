// The four example charts on the front page are a guessing game, so each must be drawn from the numbers that are checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sampleCsv } from '../ui/verify-samples.js';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const kind of ['overfit', 'martingale', 'honest', 'peek']) {
  test(`the ${kind} card shows the growth of its own returns`, () => {
    const card = html.split(`data-sample="${kind}"`)[1].split('</button>')[0];
    const line = card.match(/<path d="([^"]+)" class="hl"/)[1].split(/[ML]/).filter((p) => p.trim()).map((p) => Number(p.trim().split(' ')[1]));
    let sum = 0; const grown = [0];
    for (const row of sampleCsv(kind).csv.split('\n').slice(1)) { sum += Math.log(1 + Number(row.split(',')[1])); grown.push(sum); }
    const at = line.map((_, i) => grown[Math.round(i * (grown.length - 1) / (line.length - 1))]);
    const top = at.indexOf(Math.max(...at)), low = at.indexOf(Math.min(...at));
    const scale = (line[top] - line[low]) / (at[top] - at[low]); // one scale must fit every point
    at.forEach((v, i) => assert.ok(Math.abs(line[low] + scale * (v - at[low]) - line[i]) < 0.3, `point ${i}`));
    assert.ok(scale < 0, 'gains go up');
  });
}
