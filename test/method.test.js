// The method page says which column is used for what, so that anyone can check a verdict. Its examples are run here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseReturnsCsv } from '../validate.js';

const page = await readFile(new URL('../docs/VERIFY_METHOD.md', import.meta.url), 'utf8');
const days = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10));
const read = (names, cell = (i, j) => (((i * (7 + j)) % 11) - 5) / 1000) => parseReturnsCsv([['date', ...names], ...days.map((d, i) => [d, ...names.map((n, j) => cell(i, j))])].map((r) => r.join(',')).join('\n'));

test('the method page tells the truth about which column is judged, compared with, left out or counted', () => {
  const part = page.split('## Which column is used for what')[1].split('\n## ')[0];
  const rows = part.split('\n').filter((l) => /^\| `/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, '').split(', ').filter(Boolean)));
  assert.ok(rows.length >= 12, 'the table was found');
  for (const [names, judged, benchmark, out, versions] of rows) {
    const p = read(names);
    assert.deepEqual([[p.strategy.name], p.benchmark ? [p.benchmark.name] : [], p.ignored, p.variants.map((v) => v.name)], [judged, benchmark, out, versions], names.join(', '));
  }
});

test('the method page tells the truth about how figures are read', () => {
  const file = (head, ...rows) => parseReturnsCsv([head, ...rows].join('\n')), near = (a, b) => assert.deepEqual(a.map((x) => +x.toFixed(6)), b);
  near(file('date,equity', '2024-01-02,100', '2024-01-03,110', '2024-01-04,99').strategy.r, [0.1, -0.1]);
  const growth = (n, name = 'my rule') => file(`date,${name}`, ...Array.from({ length: n }, (_, i) => `${new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10)},${i % 2 ? 1.002 : 0.999}`)).strategy;
  near(growth(120).r.slice(0, 2), [-0.001, 0.002]); assert.equal(growth(119).kind, 'equity'); assert.equal(growth(20, 'growth').kind, 'returns'); assert.equal(growth(19, 'growth').kind, 'equity');
  for (const m of [['2024-01', '2024-02', '2024-03'], ['Jan 2024', 'Feb 2024', 'Mar 2024'], ['202401', '202402', '202403']]) assert.deepEqual(file('date,ret', ...m.map((x) => `${x},0.01`)).dates, ['2024-01-31', '2024-02-29', '2024-03-31']);
  for (const w of ['NaN', 'NA', 'null', '#N/A']) assert.equal(file('date,ret', '2024-01-02,0.01', `2024-01-03,${w}`, '2024-01-04,0.02').blanks, 1, w);
});
