import test from 'node:test';
import assert from 'node:assert/strict';
import { bare, bareSheet, dated, monthTable, tidyFile, undated } from '../ui/bare.js';
import { tidy } from '../ui/tidy.js';
import { parseReturnsCsv, periodicity } from '../validate.js';

const R = [0.0123, -0.004, 0.0007, -0.0151, 0.02, 0.00001, -0.0062, 0.0031], L = R.map(String);

test('a list of numbers is read however it was copied', () => {
  const ways = { column: L.join('\n'), windows: L.join('\r\n'), commas: L.join(', '), tight: L.join(','), python: `[${L.join(', ')}]`, spaces: L.join(' '), tabs: L.join('\t'), semicolons: L.join('; '), json: JSON.stringify(R),
    numpy: `array([ ${L.slice(0, 4).join(', ')},\n       ${L.slice(4).join(', ')}])`, printed: `[ ${L.slice(0, 5).join('  ')}\n ${L.slice(5).join('  ')}]`, numbered: L.map((x, i) => `${i + 1}. ${x}`).join('\n'), indexed: L.map((x, i) => `${i}    ${x}`).join('\n') + '\nName: returns, dtype: float64',
    minus: L.map((x) => x.replace('-', '−')).join('\n'), comma: R.map((x) => x.toFixed(5).replace('.', ',')).join('\n') };
  for (const [k, v] of Object.entries(ways)) assert.deepEqual(bare(v)?.list?.map(Number), R, k);
  assert.deepEqual(bare(`Daily return\n${L.join('\n')}`), { title: 'Daily return', list: bare(L.join('\n')).list });
  assert.deepEqual(bare('1.2%\n-0.3%\n0%').list, ['1.2%', '-0.3%', '0%']);
});

test('money is told from returns, and a balance from both', () => {
  assert.deepEqual(bare('$1,250.50\n-$300.25\n$80'), { title: 'Profit', list: ['1250.5', '-300.25', '80'] });
  assert.deepEqual(bare('120.5\n(80.25)\n(3.00)\n44'), { title: 'Profit', list: ['120.5', '-80.25', '-3', '44'] });
  assert.equal(bare('0.5\n-1.2\n0.8\n-0.1').title, '', 'percents without a sign are not money');
  assert.deepEqual(bare('10,000.00\n10,120.50\n9,980.10'), { title: '', list: ['10000', '10120.5', '9980.1'] });
});

test('tables keep their own dates', () => {
  const D = ['2024-01-02', '2024-01-03', '2024-01-04'];
  assert.equal(bare(D.map((d, i) => `${d}\t${L[i]}`).join('\n')), null, 'an ordinary table is left to the reader of files');
  const want = D.map((d, i) => [d, R[i]]);
  for (const v of [JSON.stringify(want), JSON.stringify(Object.fromEntries(want)), `| Date | Return |\n|---|---:|\n${want.map((x) => `| ${x.join(' | ')} |`).join('\n')}`]) { const p = parseReturnsCsv(tidy(bare(v).text).csv); assert.deepEqual([p.dates, p.strategy.r], [D, R.slice(0, 3)], v); }
});

test('what is not a list is not taken for one', () => {
  for (const v of ['', '0.5', 'my strategy made 40% last year', 'date,return\n2024-01-02,0.01', '100 0.01\n101 0.02\n105 -0.01 x', '01/02/2024 0.5\n01/03/2024 0.7', '{"a":1}', '[1']) assert.equal(bare(v), null, v);
});

test('stand-in dates follow what each number covers', () => {
  const list = Array.from({ length: 60 }, (_, i) => String(((i * 7) % 11 - 5) / 1000));
  for (const [every, name] of [['day', 'daily'], ['week', 'weekly'], ['month', 'monthly']]) {
    const p = parseReturnsCsv(tidy(dated({ title: '', list }, every)).csv);
    assert.equal(periodicity(p.dates).name, name); assert.deepEqual(p.strategy.r, list.map(Number)); assert.ok(p.dates[0].startsWith('2001-01')); assert.match(undated({ title: '', list }, every).notes[0], /stand-ins/);
  }
});

test('row numbers beside the results are not results', () => {
  const ways = { pandas: `,returns\n${L.map((x, i) => `${i},${x}`).join('\n')}`, unnamed: `,0\n${L.map((x, i) => `${i},${x}`).join('\n')}`, tabs: `\tret\n${L.map((x, i) => `${i + 1}\t${x}`).join('\n')}`, semicolons: `n;ret\n${L.map((x, i) => `${i + 1};${x}`).join('\n')}`, quoted: `"","x"\n${L.map((x, i) => `"${i + 1}","${x}"`).join('\n')}` };
  for (const [k, v] of Object.entries(ways)) assert.deepEqual(bare(v)?.list.map(Number), R, k);
  assert.equal(bare('n,a,b\n1,0.1,0.2\n2,0.1,0.3\n3,0.4,0.1'), null, 'two columns of results are not one');
});

test('a file is read by its dates first, and as a plain list only without them', () => {
  const dates = 'date,return\n2024-01-02,0.01\n2024-01-03,-0.02\n2024-01-04,0.005';
  assert.deepEqual(tidyFile(dates), tidy(dates));
  const f = tidyFile(`returns\n${L.join('\n')}`); assert.deepEqual(parseReturnsCsv(f.csv).strategy.r, R); assert.equal(f.standIn.every, 'day');
  assert.deepEqual(parseReturnsCsv(undated(f.standIn.list, 'month', true).csv).strategy.r.map((x) => +(x * 100).toFixed(7)), R, 'made again for another period, as percents');
  assert.deepEqual(tidyFile('hello there\nthis is not data'), tidy('hello there\nthis is not data'), 'the reason stays when it is not a list');
  assert.deepEqual(bare(bareSheet([[['Notes'], ['made by hand']], [['', 'Return'], ...L.map((x) => ['', x])]]).text).list.map(Number), R);
  assert.equal(bareSheet([[['Notes'], ['made by hand']]]), null);
});

test('a table with a row for each year and a column for each month is read, and nothing in it is guessed', () => {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], x = (y, m) => ((y * 7 + m * 13) % 90) / 10 - 3.95;
  const cell = (y, m) => (y === 2015 && m < 2) || (y === 2022 && m > 8) ? null : x(y, m), years = [2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015];
  const table = (sep, end = '', show = (v) => `${v.toFixed(2)}`, none = '') => [['Year', ...M, ...(end ? ['YTD'] : [])], ...years.map((y) => [y, ...M.map((_, m) => (cell(y, m) == null ? none : show(cell(y, m)))), ...(end ? [end] : [])])].map((r) => r.join(sep)).join('\n');
  const want = [...years].reverse().flatMap((y) => M.map((_, m) => cell(y, m))).filter((v) => v != null).map((v) => +(v / 100).toFixed(6));
  for (const text of [table(','), table('\t', '9.1'), table(',', '9.1%', (v) => `${v.toFixed(2)}%`, '-'), table(';', '', (v) => v.toFixed(2).replace('.', ',')), table(',', '', (v) => (v / 100).toFixed(4), '0'), `Fund A\n${table(',')}`]) {
    const t = tidyFile(text); assert.ok(!t.error, text.slice(0, 90));
    const p = parseReturnsCsv(t.csv); assert.deepEqual(p.strategy.r.map((v) => +v.toFixed(6)), want, text.slice(0, 90));
    assert.equal(p.dates[0], '2015-03-31'); assert.equal(p.dates.at(-1), '2022-09-30'); assert.equal(periodicity(p.dates).name, 'monthly'); assert.ok(!t.standIn);
    assert.equal(t.notes[0], `Read as a table of months: 91 monthly returns, Mar 2015 to Sep 2022.${/,0,/.test(text) ? ' 5 months of exactly 0 before the first result or after the last were left out.' : ''}`);
  }
  const long = `Year,Month,Return\n${want.map((v, i) => `${2015 + Math.floor((i + 2) / 12)},${(i + 2) % 12 + 1},${v}`).join('\n')}`;
  assert.deepEqual(parseReturnsCsv(tidyFile(long).csv).strategy.r, want); assert.deepEqual(parseReturnsCsv(tidyFile(long.replace(/,(\d+),/g, (_, m) => `,${M[m - 1]},`)).csv).strategy.r, want);
  const sheet = [['Track record'], ['Year', ...M], ...years.map((y) => [y, ...M.map((_, m) => cell(y, m) ?? undefined)])]; assert.deepEqual(parseReturnsCsv(tidy(bareSheet([sheet]).text).csv).strategy.r.map((v) => +v.toFixed(6)), want);
  const cells = (t) => t.split('\n').map((l) => l.split(','));
  assert.equal(monthTable(cells(table(',').replace(/^2019,[^,]*/m, '2019,'))), null, 'a month missing in the middle');
  assert.equal(monthTable(cells(`${table(',')}\n2020,${M.map(() => 1).join(',')}`)), null, 'a year given twice');
  assert.equal(monthTable(cells(table(',').replace(/^2019,[^,]*/m, '2019,see note'))), null, 'a cell that is no number');
  // Spaces alone hide which months are empty, and the years must never be counted as results.
  for (const text of [table(' '), table(',').replace(/^2019,[^,]*/m, '2019,')]) { assert.match(tidyFile(text).error.what, /table of months and years/); assert.ok(!bare(text).list); }
  const full = table(' ').split('\n').filter((l) => !/^20(15|22)/.test(l)).join('\n'); assert.equal(parseReturnsCsv(tidyFile(full).csv).strategy.r.length, 72, 'spaces are enough when every month is there');
  assert.ok(monthTable(cells(`${table(',')}\nAverage,1\nPast results are no promise`))); assert.equal(monthTable(cells(table(',').replace(/^2019/m, '2019*'))), null, 'a year it cannot read is not skipped');
});
