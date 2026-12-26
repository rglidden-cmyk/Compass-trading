// Tables as code writes them: JSON from pandas and charting tools, and tables printed on the screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bare, tidyFile } from '../ui/bare.js';
import { CUT, fromCode } from '../ui/code.js';
import { parseReturnsCsv } from '../validate.js';

const N = 80, D = Array.from({ length: N }, (_, i) => new Date(Date.UTC(2021, 0, 1 + i)).toISOString().slice(0, 10)), r = D.map((_, i) => ((i * 37) % 41 - 19) / 1000), b = r.map((x) => x / 2), ms = D.map((d) => Date.parse(d));
const dict = (k, v) => Object.fromEntries(k.map((x, i) => [x, v[i]])), n = D.map((_, i) => i), read = (text) => { const t = tidyFile(text); assert.ok(!t.error, t.error?.what); return parseReturnsCsv(t.csv); };
const same = (p, why) => { assert.deepEqual([p.dates[0], p.dates.at(-1), p.strategy.r], [D[0], D.at(-1), r], why); };

test('JSON is read the way pandas saves it, whichever layout it was given', () => {
  const two = { frame: { strategy: dict(ms, r), SPY: dict(ms, b) }, byDate: dict(D, r.map((x, i) => ({ strategy: x, SPY: b[i] }))), split: { columns: ['strategy', 'SPY'], index: ms, data: r.map((x, i) => [x, b[i]]) }, records: D.map((d, i) => ({ Date: ms[i], strategy: r[i], SPY: b[i] })), lists: { name: 'x', dates: D, strategy: r, SPY: b } };
  for (const [k, v] of Object.entries(two)) { const p = read(JSON.stringify(v)); same(p, k); assert.equal(p.benchmark.name, 'SPY', k); }
  const one = { series: dict(ms, r), days: dict(D, r), pairs: ms.map((d, i) => [d, r[i]]), records: D.map((d, i) => ({ date: d, return: r[i] })), wrapped: { data: D.map((d, i) => ({ date: d, return: r[i] })) }, numbered: { date: dict(n, ms), return: dict(n, r) }, splitSeries: { name: 'returns', index: ms, data: r }, table: { schema: { fields: [] }, data: D.map((d, i) => ({ index: `${d}T00:00:00.000`, returns: r[i] })) } };
  for (const [k, v] of Object.entries(one)) same(read(JSON.stringify(v)), k);
  assert.equal(read(JSON.stringify(dict(ms.map((x) => x - 9862 * 864e5), r))).dates[0], '1994-01-01', 'dates before 2000 in milliseconds too');
  assert.deepEqual(bare(JSON.stringify({ returns: r })).list.map(Number), r, 'results without dates are still a list');
  assert.match(fromCode(JSON.stringify([{ symbol: 'A', closeTime: D[0], profit: 5 }, { symbol: 'B', closeTime: D[1], profit: -2 }])).text, /^symbol,close Time,profit\nA,2021-01-01,5/);
});

test('JSON that is no such table is not guessed at', () => {
  for (const v of [{ theme: 'dark', n: 3 }, { a: { b: { c: 1 } } }, { dates: D, returns: r.slice(1) }, { index: D, columns: ['a'], data: r.map((x) => [x, x]) }, [1], [{ a: { b: 1 } }, { a: { b: 2 } }], [[1, 2, 3], [4, 5, 6]], {}, []]) assert.equal(fromCode(JSON.stringify(v)), null, JSON.stringify(v).slice(0, 60));
  assert.equal(fromCode('{"cut": [1, 2'), null); assert.equal(fromCode(`date,return\n${D.map((d, i) => `${d},${r[i]}`).join('\n')}`), null);
});

test('a table printed by Python is read, and a shortened one is refused', () => {
  const p = (x) => x.toFixed(6).padStart(9), rows = D.map((d, i) => `${d}  ${p(r[i])}`), wide = D.map((d, i) => `${d}  ${p(r[i])}  ${p(b[i])}`), foot = `Name: returns, Length: ${N}, dtype: float64`;
  const prints = { series: `Date\n${rows.join('\n')}\n${foot}`, freq: `Date\n${rows.join('\n')}\nFreq: D, Name: returns, dtype: float64`, bare: `${rows.join('\n')}\ndtype: float64`, one: `              return\nDate                \n${rows.join('\n')}`, two: `            strategy       SPY\nDate                          \n${wide.join('\n')}\n\n[${N} rows x 2 columns]`, noIndexName: `            strategy       SPY\n${wide.join('\n')}`, numbered: `          date    return\n${rows.map((l, i) => `${String(i).padEnd(3)} ${l}`).join('\n')}`, clock: `                            return\nDate                              \n${D.map((d, i) => `${d} 16:00:00-05:00  ${p(r[i])}`).join('\n')}` };
  for (const [k, t] of Object.entries(prints)) { const x = read(t); same(x, k); if (/two|noIndex/.test(k)) assert.equal(x.benchmark.name, 'SPY'); }
  const gap = [...rows.slice(0, 40), '                ...   ', ...rows.slice(41)];
  assert.equal(tidyFile(`Date\n${gap.join('\n')}\nName: returns, Length: 900, dtype: float64`).error, CUT);
  assert.equal(tidyFile(`Date\n${rows.join('\n')}\nName: returns, Length: 900, dtype: float64`).error, CUT, 'the size gives it away when the dots are gone');
  assert.equal(tidyFile(`            strategy  ...       SPY\nDate                 ...          \n${D.map((d, i) => `${d}  ${p(r[i])}  ...  ${p(b[i])}`).join('\n')}\n\n[${N} rows x 9 columns]`).error, CUT, 'and columns left out');
});

test('files joined end to end repeat their names, which are no results', () => {
  const line = (d, i) => `${d},${r[i]}`; same(read(`date,return\n${D.slice(0, 40).map(line).join('\n')}\ndate,return\n${D.slice(40).map((d, i) => line(d, i + 40)).join('\n')}`));
});
