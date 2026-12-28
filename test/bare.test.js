import test from 'node:test';
import assert from 'node:assert/strict';
import { bare, bareSheet, dated, monthTable, tidyFile, undated } from '../ui/bare.js';
import { tidy } from '../ui/tidy.js';
import { parseReturnsCsv, periodicity } from '../validate.js';
import { plainProblem } from '../ui/fmt.js';
import { verify } from '../verify.js';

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
  assert.deepEqual(bare('n,a,b\n1,0.1,0.2\n2,0.1,0.3\n3,0.4,0.1'), { head: ['a', 'b'], list: ['0.1,0.2', '0.1,0.3', '0.4,0.1'] }, 'two columns of results are not one');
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

test('columns side by side without dates stay apart, and Compass says which one it took for the strategy', () => {
  const N = 80, a = Array.from({ length: N }, (_, i) => ((i * 37) % 41 - 19) / 1000), b = a.map((_, i) => ((i * 53) % 37 - 17) / 1000), rows = (sep, show = String) => a.map((x, i) => `${show(x)}${sep}${show(b[i])}`).join('\n');
  for (const text of [`strategy,SPY\n${rows(',')}`, `SPY\tstrategy\n${a.map((x, i) => `${b[i]}\t${x}`).join('\n')}`, `strategy;SPY\n${rows(';', (x) => x.toFixed(4).replace('.', ','))}`, `,strategy,SPY\n${rows(',').split('\n').map((l, i) => `${i},${l}`).join('\n')}`, `strategy,SPY\n${rows(',', (x) => `${(x * 100).toFixed(1)}%`)}`]) {
    const t = tidyFile(text), p = parseReturnsCsv(t.csv), near = (x, y) => x.every((v, i) => Math.abs(v - y[i]) < 1e-9) && x.length === N;
    assert.ok(near(p.strategy.r, a) && near(p.benchmark.r, b), text.slice(0, 40)); assert.ok(t.standIn); assert.match(t.notes[0], /each row counts as one trading day/); assert.equal(t.notes[1], '“strategy” was read as the strategy, compared with “SPY”.');
    assert.equal(periodicity(parseReturnsCsv(undated(t.standIn.list, 'month').csv).dates).name, 'monthly', 'the period can be changed');
  }
  assert.match(tidyFile(`v1,v2,v3\n${rows(',').split('\n').map((l, i) => `${l},${b[(i + 7) % N]}`).join('\n')}`).notes[1], /“v1” was read as the strategy\. The other 2 columns count as other versions tried\./);
  for (const sep of [',', '\t', ' ']) assert.match(tidyFile(rows(sep)).error.what, /2 columns of numbers here with no dates and no names/, 'never mixed into one list');
  assert.equal(bare(`Trade,Profit,Size\n${a.map((x, i) => `${i * 3},${x * 1e4},2`).join('\n')}`), null, 'trades without dates are not returns');
  // A list from code that wraps over several lines is still one list.
  const four = Array.from({ length: 20 }, (_, i) => a.slice(i * 4, i * 4 + 4).join(', ')); for (const t of [four.join(',\n'), `[${four.join(',\n ')}]`, `[${four.join('\n ').replace(/,/g, '')}]`]) assert.deepEqual(bare(t).list.map(Number), a);
});

test('dates that give only the month, and Excel day numbers, are read as dates and never as results', () => {
  const N = 90, r = Array.from({ length: N }, (_, i) => ((i * 37) % 41 - 19) / 1000), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], y = (i) => 2015 + Math.floor(i / 12), mm = (i) => String(i % 12 + 1).padStart(2, '0');
  const file = (head, show) => `${head}${r.map((x, i) => `${show(i)},${x}`).join('\n')}`;
  const ways = [(i) => `${y(i)}-${mm(i)}`, (i) => `${y(i)}/${mm(i)}`, (i) => `${mm(i)}/${y(i)}`, (i) => `${M[i % 12]} ${y(i)}`, (i) => `${y(i)}M${mm(i)}`, (i) => `${M[i % 12]}-${y(i) % 100}`, (i) => `${M[i % 12]} '${y(i) % 100}`];
  const ok = (text, note) => { const t = tidyFile(text), p = parseReturnsCsv(t.csv); assert.deepEqual(p.strategy.r, r, text.slice(0, 40)); assert.equal(p.dates[0], '2015-01-31'); assert.equal(p.dates[1], '2015-02-28'); assert.equal(periodicity(p.dates).name, 'monthly'); assert.ok(t.notes.some((n) => note.test(n)), t.notes.join()); assert.ok(!t.standIn); };
  for (const w of ways) { ok(file('Month,Return\n', w), /only the month/); ok(file('', w), /only the month/); }
  ok(file('Date,Return\n', (i) => `${y(i)}${mm(i)}`), /only the month/); ok(`${file('Month,Return\n', ways[0])}\nTotal,0.3`, /totals at the end/);
  assert.throws(() => parseReturnsCsv(tidyFile(`Date,Return\n${r.slice(0, 28).map((x, i) => `Jan-${String(i + 1).padStart(2, '0')},${x}`).join('\n')}`).csv), /is not a date/, 'Jan-15 is a month only when the months run on');
  // 43831 is 1 January 2020 in Excel.
  const days = r.map((_, i) => 43831 + i + 2 * Math.floor((i + 2) / 5)), serial = tidyFile(`Date,Return\n${r.map((x, i) => `${days[i]},${x}`).join('\n')}`), p = parseReturnsCsv(serial.csv);
  assert.equal(p.dates[0], '2020-01-01'); assert.deepEqual(p.strategy.r, r); assert.match(serial.notes[0], /Excel’s day numbers/);
  const bad = `Date,Return\n${r.map((x, i) => `${i * 7 % 100},${x}`).join('\n')}`; assert.equal(bare(bad), null, 'a date column that can not be read is not a strategy'); assert.ok(!tidyFile(bad).standIn);
  assert.equal(parseReturnsCsv(tidyFile(`equity,spy\n${r.map((x, i) => `${25000 + i * 13 + (i % 3) * 40},${40000 + i * 11}`).join('\n')}`).csv).dates[0].slice(0, 4), '2001', 'a balance is no date');
});

test('an empty cell is the same however a program writes it, and only the first may go unsaid', () => {
  const N = 80, r = Array.from({ length: N }, (_, i) => ((i * 37) % 41 - 19) / 1000), D = r.map((_, i) => new Date(Date.UTC(2021, 0, 1 + i)).toISOString().slice(0, 10)), file = (k, mark) => parseReturnsCsv(tidyFile(`date,return\n${r.map((x, i) => `${D[i]},${i === k ? mark : x}`).join('\n')}`).csv);
  for (const mark of ['', 'NaN', 'nan', '#N/A', 'n/a', '<NA>', 'None', '-', '--', '#DIV/0!']) {
    const first = file(0, mark), mid = file(40, mark);
    assert.deepEqual(first.strategy.r, r.slice(1), mark); assert.equal(first.blanks, 0); assert.equal(mid.strategy.r.length, N - 1, mark); assert.equal(mid.blanks, 1, 'one in the middle is counted, because it can hide a loss');
  }
  for (const t of [`nan\n${r.join('\n')}`, `[nan, ${r.join(', ')}]`, `returns\nNaN\n${r.join('\n')}`]) assert.deepEqual(bare(t).list.map(Number), r);
  assert.deepEqual(parseReturnsCsv(tidyFile(`strategy,SPY\nNaN,NaN\n${r.map((x) => `${x},${x / 2}`).join('\n')}`).csv).strategy.r, r);
  assert.equal(bare(`${r.slice(0, 40).join('\n')}\nnan\n${r.slice(40).join('\n')}`), null, 'a gap inside a list is not closed up');
});

test('a refusal says what was found and what to do', () => {
  assert.deepEqual(plainProblem('Row 2: "0.0012" is not a date (use YYYY-MM-DD).')[0], 'The first column should hold dates, but it starts with “0.0012”.');
  assert.match(plainProblem('Row 9: "x" is not a date (use YYYY-MM-DD).').join(' '), /^Row 9 has “x” where its date should be\. Correct that row/);
  assert.match(plainProblem('2021-03-04 has more than one row. Give each day one row, and each stock or strategy a column of its own.').join(' '), /^4 Mar 2021 has more than one row\. Keep one row for each date/);
  assert.deepEqual(plainProblem('Something else on 2021-03-04.'), ['Something else on 4 Mar 2021.']);
  // The checker still says these in the words the page looks for.
  assert.throws(() => parseReturnsCsv('date,return\nx1,0.1\nx2,0.2\nx3,0.1'), (e) => plainProblem(e.message).length === 2);
  assert.equal(plainProblem(verify({ dates: ['2021-01-04', '2021-01-04', '2021-01-05'], returns: [0.1, 0.1, 0.1] }, {}).reasons[0]).length, 2);
});

test('one result a year or a quarter is named as such, never turned into days', () => {
  const Y = Array.from({ length: 34 }, (_, i) => 1990 + i), ret = (i) => ((i * 37 % 23) - 9).toFixed(1), says = (t) => tidyFile(t).error?.what, year = 'This has one result for each year.', quarter = 'This has one result for each quarter.';
  const rows = Y.map((y, i) => [y, `${ret(i)}%`]), Q = Array.from({ length: 40 }, (_, i) => [2005 + (i >> 2), (i % 4) + 1]);
  for (const [k, t] of Object.entries({ csv: `year,return\n${rows.map((r) => r.join(',')).join('\n')}`, bare: rows.map((r) => r.join(',')).join('\n'), tabs: rows.map((r) => r.join('\t')).join('\n'), newest: `Year;Return\n${[...rows].reverse().map((r) => r.join(';')).join('\n')}`,
    average: `Year,Return,S&P 500\n${rows.map((r) => `${r.join(',')},5%`).join('\n')}\nAverage,8%,5%`, markdown: `| Year | Return |\n|---|---|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}` })) { assert.equal(bare(t)?.error?.what, year, k); assert.equal(says(t), year, k); }
  for (const [k, t] of Object.entries({ after: `quarter,return\n${Q.map(([y, q], i) => `${y} Q${q},${ret(i)}%`).join('\n')}`, before: `Period,Return\n${Q.map(([y, q], i) => `Q${q} ${y},${ret(i)}%`).join('\n')}`, short: Q.map(([y, q], i) => `Q${q}'${String(y).slice(2)}\t${ret(i)}`).join('\n'),
    grid: `Year,Q1,Q2,Q3,Q4\n${Y.map((y, i) => [y, ret(i), ret(i + 1), ret(i + 2), ret(i + 3)].join(',')).join('\n')}` })) assert.equal(says(t), quarter, k);
  // Row numbers and balances near two thousand are still what they were.
  assert.deepEqual(bare(L.map((x, i) => `${i + 1}. ${x}`).join('\n')).list.map(Number), R);
  assert.equal(bare('2000\n2001\n2002\n2003').list.length, 4); assert.equal(bare('2000.5\n2010.2\n1999.1').list.length, 3);
  // With whole dates the checks find the gaps themselves, and the page says so in the same words.
  const ends = Q.map(([y, q], i) => [new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10), +ret(i) / 100]), rep = verify({ dates: ends.map((r) => r[0]), returns: ends.map((r) => r[1]) });
  assert.equal(rep.ok, false); assert.match(rep.reasons.flatMap(plainProblem).join(' '), /three months apart, which is too far to check\. Export daily, weekly or monthly returns/);
});

test('balances beside a clock count of seconds are read as dated, though nothing has a name', () => {
  for (const ms of [1, 1000]) { const raw = Array.from({ length: 8 }, (_, i) => `${(1609718400 + i * 86400) * ms},${(10000 + i * 7.5).toFixed(2)}`).join('\n'), p = parseReturnsCsv(tidyFile(raw).csv);
    assert.equal(bare(raw), null, 'left to the reader of files'); assert.equal(p.dates.at(-1), '2021-01-11'); assert.equal(p.strategy.kind, 'equity'); }
  assert.ok(bare('100001\t1\n100002\t2\n100003\t4\n100005\t3').error, 'other large numbers are not dates');
});
