// Pasted cells and files: whatever way the numbers are written, the same returns must come out, and every change is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tidy, tidyMany } from '../ui/tidy.js';
import { parseReturnsCsv } from '../validate.js';

const D = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02'], R = [0.005, -0.012, 0.0125, 0.001];
const same = (text, opt) => {
  const t = tidy(text, opt); assert.ok(!t.error, JSON.stringify(t.error));
  const p = parseReturnsCsv(t.csv); assert.deepEqual(p.dates, D, text);
  p.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - R[i]) < 1e-12, `${text}\n${x} vs ${R[i]}`));
  return t.notes.join(' ');
};
const p1 = (x, comma) => { const s = (x * 100).toFixed(2); return comma ? s.replace('.', ',') : s; };
const row = (f) => D.map((d, i) => f(d.split('-'), R[i])).join('\n');
const MON = { '01': 'Jan', '02': 'Feb' };

test('tidy: every common way of writing the same returns gives the same returns', () => {
  same(`date,ret\n${row(([y, m, d], r) => `${y}-${m}-${d},${r}`)}`);
  assert.match(same(row(([y, m, d], r) => `${y}-${m}-${d}\t${r}`)), /no row of column names/);
  assert.match(same(row(([y, m, d], r) => `${y}-${m}-${d}   ${p1(r)}%`)), /read as percents/);
  assert.match(same(`Date\tReturn\n${row(([y, m, d], r) => `${d}/${m}/${y}\t${p1(r)}%`)}`), /day first/);
  same(`Date\tReturn\n${row(([y, m, d], r) => `${m}/${d}/${y}\t${p1(r)}%`)}`);
  assert.match(same(`Datum;Rendite\n${row(([y, m, d], r) => `${d}.${m}.${y};${p1(r, true)} %`)}`), /day first.*decimal commas/);
  same(row(([y, m, d], r) => `${d}.${m}.${y};${String(r).replace('.', ',')}`));
  same(row(([y, m, d], r) => `${d}.${m}.${y} ${p1(r, true)}%`));
  same(row(([y, m, d], r) => `${d} ${MON[m]} ${y}\t${p1(r)}%`));
  same(row(([y, m, d], r) => `${MON[m]} ${+d}, ${y}\t${r < 0 ? `(${p1(-r)}%)` : `${p1(r)}%`}`));
  same(row(([y, m, d], r) => `${y}-${m}-${d}\t${p1(r).replace('-', '−')}%`));
  assert.match(same(`date,ret\n${row(([y, m, d], r) => `${y}-${m}-${d},${r}`).split('\n').reverse().join('\n')}`), /newest row came first/);
  same(row(([y, m, d], r) => `${y}-${m}-${d}\t${p1(r)}`), { percent: true });
});

test('tidy: balances keep their thousands marks apart from decimal commas', () => {
  for (const t of ['date\tequity\n2024-01-02\t$1,000.00\n2024-01-03\t$1,100.00\n2024-01-04\t$1,210.00', 'date;equity\n2024-01-02;1.000,00\n2024-01-03;1.100,00\n2024-01-04;1.210,00', 'date\tequity\n2024-01-02\t1,000\n2024-01-03\t1,100\n2024-01-04\t1,210'])
    parseReturnsCsv(tidy(t).csv).strategy.r.forEach((x) => assert.ok(Math.abs(x - 0.1) < 1e-9, t));
});

test('tidy: asks instead of guessing', () => {
  assert.match(tidy('').error.what, /nothing/);
  assert.match(tidy('0.1\n0.2\n0.3').error.what, /one column/);
  assert.match(tidy('2024-01-02,0.1,0.2\n2024-01-03,0.1,0.2').error.what, /3 columns and no names/);
  assert.match(tidy('date,r\n03/04/2024,0.1\n03/05/2024,0.2').notes.join(), /month first/);
});

test('trade logs: a day-first close date is read, and is never dropped without a word', () => {
  const log = 'Close Time,Profit\n30/01/2024 10:00,"1,000.00"\n31/01/2024 10:00,-50\n01/02/2024 10:00,20';
  const p = parseReturnsCsv(tidy(log).csv); assert.deepEqual([p.dates[0], p.dates.at(-1), p.fromTrades.trades], ['2024-01-30', '2024-02-01', 3]);
  assert.ok(Math.abs(p.strategy.r[0] - 0.01) < 1e-9);
  assert.throws(() => parseReturnsCsv(log), /not a date/); assert.throws(() => parseReturnsCsv(log.replaceAll('/', '.')), /not a date/);
  assert.throws(() => parseReturnsCsv('date,r\n30/01/2024,0.1\n31/01/2024,0.2'), /not a date/);
  const iso = 'Close Time,Profit\n2024-01-30,10\n2024-01-31,-5'; assert.equal(tidy(iso).csv, iso);
});

test('tidy: files that were already read well are left exactly as they were read', async () => {
  const { sampleCsv } = await import('../ui/verify-samples.js');
  for (const k of ['honest', 'overfit', 'peek', 'martingale']) {
    const t = tidy(sampleCsv(k).csv); assert.deepEqual(t.notes, [], k);
    assert.deepEqual(parseReturnsCsv(t.csv), parseReturnsCsv(sampleCsv(k).csv), k);
  }
});

test('tidyMany: one table of many strategies reads the same however it is written', () => {
  const long = (sep, f) => [['alpha', 1], ['beta', -1]].flatMap(([id, s]) => D.map((d, i) => f(d.split('-'), R[i] * s, id))).join('\n');
  const check = (text, note, ids = ['alpha', 'beta']) => {
    const m = tidyMany(text); assert.deepEqual(m.items.map((x) => x.id), ids, text);
    m.items.forEach((x, k) => { const p = parseReturnsCsv(x.csv); assert.deepEqual(p.dates, D); p.strategy.r.forEach((v, i) => assert.ok(Math.abs(v - R[i] * (k ? -1 : 1)) < 1e-12, x.csv)); });
    assert.match(m.notes.join(' '), note);
  };
  check(`date,strategy_id,return\n${long(',', ([y, m, d], r, id) => `${y}-${m}-${d},${id},${r}`)}`, /^$/);
  check(`strategy_id,date,return\n${long(',', ([y, m, d], r, id) => `${id},${d}/${m}/${y},${r}`)}`, /day first/);
  check(`Datum;Strategy ID;Rendite\n${long(';', ([y, m, d], r, id) => `${d}.${m}.${y};${id};${String(r).replace('.', ',')}`)}`, /day first.*decimal commas/);
  check(`date\ttrader\treturn\n${long('\t', ([y, m, d], r, id) => `${y}-${m}-${d}\t${id}\t${(r * 100).toFixed(2)}%`)}`, /read as percents/);
  check(`date,strategy_id,return\n${long(',', ([y, m, d], r, id) => `${y}-${m}-${d},${id},${r}`).split('\n').reverse().join('\n').replace(/alpha/g, 'x').replace(/beta/g, 'alpha').replace(/x/g, 'beta').replace(/,(-?)([\d.]+)$/gm, (_, s, n) => `,${s ? '' : '-'}${n}`)}`, /newest row came first/);
  // Accounts numbered in a strategy_id column keep their names exactly; "strategy" holding numbers is still one strategy.
  check(`date,strategy_id,return\n${long(',', ([y, m, d], r, id) => `${y}-${m}-${d},${id === 'alpha' ? '0101' : '0102'},${r}`)}`, /^$/, ['0101', '0102']);
  assert.equal(tidyMany('date,strategy,benchmark\n2024-01-02,0.1,0.2\n2024-01-03,0.1,0.2'), null);
  // One strategy's days alone could be read either way; the whole table settles it.
  const early = tidyMany('date,strategy_id,return\n03/04/2024,a,0.1\n04/04/2024,a,0.2\n29/04/2024,b,0.1\n30/04/2024,b,0.1');
  assert.deepEqual(parseReturnsCsv(early.items[0].csv).dates, ['2024-04-03', '2024-04-04']);
});
