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

test('several results a day become one a day: returns compounded, balances at the close', () => {
  const H = ['09:30', '12:00', '15:30'], x = (i, k) => (((i * 3 + k) * 37) % 41 - 19) / 3000, day = D.map((_, i) => H.reduce((a, _, k) => a * (1 + x(i, k)), 1) - 1); let e = 1e4;
  const eq = D.map((_, i) => H.map((_, k) => (e *= 1 + x(i, k)))), all = (head, f) => `${head}\n${D.flatMap((d, i) => H.map((t, k) => f(d, t, i, k))).join('\n')}`, near = (got, want, why) => { assert.equal(got.length, want.length, why); got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-8, `${why} ${i}`)); };
  const rets = { stamp: all('time,return', (d, t, i, k) => `${d} ${t}:00,${x(i, k)}`), percent: all('time,return %', (d, t, i, k) => `${d} ${t},${x(i, k) * 100}`), unix: all('time,return', (d, t, i, k) => `${Date.parse(`${d}T${t}Z`) / 1000},${x(i, k)}`), ampm: all('time,return', (d, t, i, k) => `${d.slice(5, 7)}/${d.slice(8)}/${d.slice(0, 4)} ${+t.slice(0, 2) % 12 || 12}${t.slice(2)} ${+t.slice(0, 2) < 12 ? 'AM' : 'PM'},${x(i, k)}`) };
  for (const [k, t] of Object.entries(rets)) near(read(t).strategy.r, day, k);
  const [h, ...rows] = rets.stamp.split('\n'); near(read([h, ...rows.reverse()].join('\n')).strategy.r, day, 'newest first');
  for (const t of [all('time,equity', (d, t, i, k) => `${d}T${t}:00Z,${eq[i][k]}`), all('Date,Time,Equity', (d, t, i, k) => `${d},${t},${eq[i][k]}`)]) near(read(t).strategy.r.slice(1), day.slice(1), 'balance'); // the first day counts from its first balance
  assert.equal(read(rets.stamp).intraday, 240, 'the report says how many rows were combined');
  assert.equal(read(all('time,return', (d, t, i, k) => `${d} ${t},${i === 40 && k === 1 ? '' : x(i, k)}`)).blanks, 1, 'a gap inside a day is counted');
  // Nothing says how these rows belong together, so the repeated dates are left for the checker to refuse.
  for (const t of [all('date,return', (d, t, i, k) => `${d},${x(i, k)}`), all('time,return', (d, t, i, k) => `${d} 10:00,${x(i, k)}`), all('time,symbol,return', (d, t, i, k) => `${d} ${t},${'ABC'[k]},${x(i, k)}`)]) assert.equal(read(t).dates.length, 3 * N);
});

test('log returns are turned into plain ones', () => {
  for (const [name, k] of [['log_return', 1], ['Log return (%)', 100]]) { const p = read(`date,${name}\n${D.map((d, i) => `${d},${k * Math.log(1 + r[i])}`).join('\n')}`); p.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - r[i]) < 1e-9, name)); }
});

test('a Freqtrade result is a list of trades with its own starting balance', () => {
  const trades = D.map((d, i) => ({ pair: 'BTC/USDT', is_short: i % 2 === 1, open_date: `${d} 09:00:00+00:00`, close_date: `${d} 15:00:00+00:00`, profit_abs: r[i] * 1000, profit_ratio: r[i], orders: [{ a: 1 }] })), run = { trades, starting_balance: 5000 };
  const t = tidyFile(JSON.stringify({ strategy: { Mine: run }, strategy_comparison: [] })); assert.ok(!t.error, t.error?.what); assert.equal(fromCode(JSON.stringify({ strategy: { Mine: run } })).account, 5000);
  const p = parseReturnsCsv(t.csv, { accountSize: 5000 }); assert.deepEqual([p.dates.at(-1), p.fromTrades.trades], [D.at(-1), N]);
  assert.ok(Math.abs(p.strategy.r[0] - (r[0] * 1000) / 5000) < 1e-9, 'the first day against the balance it began with');
  assert.match(fromCode(JSON.stringify({ strategy: { A: run, B: run } })).error.what, /holds 2 strategies/);
});

test('JSON with one record on each line is read', () => {
  same(read(D.map((d, i) => JSON.stringify({ date: d, return: r[i] })).join('\n')), 'lines'); assert.equal(fromCode('{"a": 1}\n{"b": 2'), null);
});
