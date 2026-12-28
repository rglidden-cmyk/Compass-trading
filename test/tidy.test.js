// Pasted cells and files: whatever way the numbers are written, the same returns must come out, and every change is told.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { asPercents, fromTables, tidy, tidyColumns, tidyMany, withoutRepeats } from '../ui/tidy.js';
import { htmlRows, unpack, workbookSheets } from '../ui/report-file.js';
import { parseReturnsCsv, tradesToReturnsCsv } from '../validate.js';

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

test('tidyColumns: a column for each strategy becomes a strategy each, with the benchmark beside it', () => {
  const m = tidyColumns(`Datum;trend;carry;SPY\n${row(([y, m, d], r) => `${d}.${m}.${y};${String(r).replace('.', ',')};${String(-r).replace('.', ',')};0,001`)}`);
  assert.deepEqual([m.names, m.versions], [['trend', 'carry'], false]); assert.match(m.notes.join(' '), /day first.*decimal commas/);
  m.items.forEach((x, k) => { const p = parseReturnsCsv(x.csv); assert.deepEqual(p.dates, D); assert.equal(p.benchmark.name, 'SPY'); assert.equal(p.variants.length, 0); p.strategy.r.forEach((v, i) => assert.ok(Math.abs(v - (k ? -R[i] : R[i])) < 1e-12)); });
  // A strategy that starts late, or has no figure for a day, loses those dates; a blank is never read as a 0% day.
  const late = tidyColumns('date,a,b\n2024-01-01,0.1,\n2024-01-02,0.1,n/a\n2024-01-03,0.1,0.2\n2024-01-04,0.1,\n2024-01-05,0.1,0.3');
  const b = parseReturnsCsv(late.items[1].csv); assert.deepEqual([b.dates, b.blanks], [['2024-01-03', '2024-01-05'], 1]);
  // Names that look like versions are taken as versions first; one strategy, trade logs and strategy_id files are not this shape.
  for (const h of ['strategy,v1,v2', 'fast,v2,v3', 'strategy,benchmark,other', '10,20,30']) assert.equal(tidyColumns(`date,${h}\n2024-01-02,0.1,0.2,0.1\n2024-01-03,0.1,0.2,0.1`).versions, true, h);
  for (const h of ['date,mine,SPY\n2024-01-02,0.1,0.2\n2024-01-03,0.1,0.2', 'date,strategy_id,return\n2024-01-02,a,0.2\n2024-01-03,a,0.2', 'Close Time,Profit,Swap\n2024-01-30,10,1\n2024-01-31,-5,1', '2024-01-02,0.1,0.2\n2024-01-03,0.1,0.2']) assert.equal(tidyColumns(h), null, h);
});

// ---------- the files platforms save (SIMULATED trades) ----------
const total = (csv) => csv.split('\n').slice(1).reduce((a, l) => a + Number(l.split(',')[1]), 0);
const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) < d, `${a} vs ${b}`);
const TV = { now: 'Trade #,Type,Date and time,Signal,Price USD,Position size (qty),Net P&L USD,Net P&L %,Cumulative P&L USD,Cumulative P&L %', old: 'Trade #,Type,Date/Time,Signal,Price USD,Contracts,Profit USD,Profit %,Cum. Profit USD,Cum. Profit %', newest: 'Trade number,Type,Date and time,Signal,Price USDT,Size (qty),Net PnL USDT,Net PnL %,Cumulative PnL USDT,Cumulative PnL %' };
const PL = [500, -120.5, 300, 80, -40];
/** Newest trade first, an entry and an exit row each, both with the trade's profit. */
const tvRows = (head, { open = false, when = (k, h) => `2024-0${k}-05 ${h}:00` } = {}) => {
  let cum = 0; const out = PL.map((p, i) => { cum += p; const tail = [p, 1, cum.toFixed(2), (cum / 100).toFixed(2)]; return [[i + 1, 'Exit long', when(i + 1, 15), 'Close', 100, 1, ...tail], [i + 1, 'Entry long', when(i + 1, 10), 'Buy', 99, 1, ...tail]]; });
  if (open) out.push([[6, 'Exit long', '2024-06-05 15:00', 'Open', 100, 1, 9999, 1, 9999, 99], [6, 'Entry long', '2024-06-05 10:00', 'Buy', 100, 1, 9999, 1, 9999, 99]]);
  return [head.split(','), ...out.reverse().flat().map((r) => r.map(String))];
};
const text = (rows, d = ',') => rows.map((r) => r.join(d)).join('\n');

test('TradingView: each trade counts once, on its exit date, whichever names the export uses', () => {
  for (const head of Object.values(TV)) for (const d of [',', '\t']) {
    const t = tidy(text(tvRows(head), d)); assert.ok(!t.error, JSON.stringify(t.error));
    assert.equal(t.csv.split('\n').length - 1, 5); near(total(t.csv), 719.5); assert.match(t.notes.join(' '), /TradingView.*5 closed trades/);
    assert.equal(t.account, 10000, 'the starting balance follows from the cumulative columns');
    assert.equal(parseReturnsCsv(t.csv, { accountSize: t.account }).fromTrades.trades, 5);
    assert.equal(tidyColumns(text(tvRows(head), d)), null, 'its columns are not strategies'); assert.equal(tidyMany(text(tvRows(head), d)), null);
  }
  const o = tidy(text(tvRows(TV.now, { open: true }))); near(total(o.csv), 719.5); assert.match(o.notes.join(' '), /1 trade was still open and left out/);
  // Cumulative columns that don't agree on a balance give none, rather than a wrong one.
  const odd = tvRows(TV.now); odd.slice(1).forEach((r, i) => { r[9] = String(3 + (i % 5) * 7); }); assert.equal(tidy(text(odd)).account, null);
  const bad = tvRows(TV.now); bad[1][2] = 'someday'; assert.match(tidy(text(bad)).error.what, /Trade 5 .*someday/);
});

const DEALS = [['Strategy Tester Report'], ['Orders'], ['Open Time', 'Order', 'Symbol', 'Type', 'Volume', 'Price', 'Time', 'State'], ['2024.01.02 10:00:00', '2', 'EURUSD', 'buy', '1', '1.1', '2024.01.02 10:00:00', 'filled'], ['Deals'],
  ['Time', 'Deal', 'Symbol', 'Type', 'Direction', 'Volume', 'Price', 'Order', 'Commission', 'Swap', 'Profit', 'Balance', 'Comment'],
  ['2024.01.01 00:00:00', '1', '', 'balance', '', '', '', '', '0.00', '0.00', '10 000.00', '10 000.00', ''],
  ['2024.01.02 10:00:00', '2', 'EURUSD', 'buy', 'in', '1', '1.1', '2', '-3.50', '0.00', '0.00', '9 996.50', ''],
  ['2024.01.03 10:00:00', '3', 'EURUSD', 'sell', 'out', '1', '1.2', '3', '-3.50', '-1.00', '1 200.00', '11 192.00', 'tp'],
  ['2024.01.04 09:00:00', '4', '', 'balance', '', '', '', '', '0.00', '0.00', '5 000.00', '16 192.00', 'Deposit'],
  ['2024.01.04 10:00:00', '5', 'EURUSD', 'sell', 'in', '1', '1.2', '4', '-3.50', '0.00', '0.00', '16 188.50', ''],
  ['2024.01.08 10:00:00', '6', 'EURUSD', 'buy', 'out', '1', '1.3', '5', '-3.50', '0.00', '-200.00', '15 985.00', 'sl'],
  ['', '', '', '', '', '', '', '', '-14.00', '-1.00', '1 000.00', '15 985.00', '']];
const html = (rows) => `<!DOCTYPE html><html><head><style>td{color:red}</style></head><body><table>${rows.map((r) => `<tr align="right">${r.length === 1 ? `<th colspan="13"><b>${r[0]}</b></th>` : r.map((c) => `<td>${c.replace('&', '&amp;')}</td>`).join('')}</tr>`).join('\n')}</table></body></html>`;

test('MetaTrader: deposits are not profits, and opening costs are counted; the result ties out to the balance', () => {
  for (const rows of [htmlRows(html(DEALS)), DEALS]) {
    const t = fromTables([rows]); near(total(t.text), 15985 - 15000); assert.equal(t.account, 10000);
    assert.equal(t.text.split('\n').length - 1, 2); assert.match(t.notes.join(' '), /2 closing deals.*1 later payment in or out/);
  }
  // A plain trade log with a deposit among its rows.
  const log = 'Open Time,Type,Close Time,Profit\n2024.01.01,balance,2024.01.01,10000\n2024.01.02,buy,2024.01.02,50\n2024.01.03,sell,2024.01.03,-20';
  assert.equal(parseReturnsCsv(log).fromTrades.trades, 2);
});

test('web pages: entities, spans and hidden cells are read, scripts are not', () => {
  assert.deepEqual(htmlRows('<script>"<tr><td>x</td></tr>"</script><table><TR><TD colspan=2>P&amp;L&nbsp;&#8364;</TD><td class="hidden">no</td><td>1<br>2</td></TR></table>'), [['P&L €', '', '1 2']]);
  assert.equal(fromTables([htmlRows('<table><tr><td>Profit</td></tr></table>')]), null);
});

/** A small workbook, zipped here so that the test needs no file or library. */
function book(sheets, { store = false } = {}) {
  const parts = { 'xl/workbook.xml': '<workbook><workbookPr/></workbook>', 'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/><numFmt numFmtId="165" formatCode="[Red]0.0&quot; d&quot;"/></numFmts><cellStyleXfs><xf numFmtId="9"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="10"/><xf numFmtId="165"/></cellXfs></styleSheet>', 'xl/sharedStrings.xml': '<sst><si><t>date</t></si><si><r><t>P&amp;L</t></r><r><t xml:space="preserve"> USD</t></r></si></sst>' };
  sheets.forEach((s, i) => { parts[`xl/worksheets/sheet${i + 1}.xml`] = `<worksheet><cols><col min="1"/></cols><sheetData>${s}</sheetData></worksheet>`; });
  return zip(parts, { store });
}
function zip(parts, { store = false, locked = false } = {}) {
  const body = [], dir = []; let at = 0;
  for (const [name, xml] of Object.entries(parts)) {
    const raw = Buffer.from(xml), data = store ? raw : deflateRawSync(raw), n = Buffer.from(name), l = Buffer.alloc(30), c = Buffer.alloc(46);
    l.writeUInt32LE(0x04034b50); l.writeUInt16LE(store ? 0 : 8, 8); l.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50); c.writeUInt16LE(locked ? 1 : 0, 8); c.writeUInt16LE(store ? 0 : 8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    body.push(l, n, data); dir.push(c, n); at += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50); e.writeUInt16LE(Object.keys(parts).length, 10); e.writeUInt32LE(d.length, 12); e.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...body, d, e]));
}
test('workbooks: dates, percents and shared text come out as they look in the sheet', async () => {
  const serial = (d) => (Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5;
  const s = `<row r="1"><c r="A1" t="inlineStr"><is><t>My report</t></is></c></row><row r="3"><c r="A3" t="s"><v>0</v></c><c r="C3" t="s"><v>1</v></c></row>${D.map((d, i) => `<row r="${i + 4}"><c r="A${i + 4}" s="1"><v>${serial(d) + 0.5}</v></c><c r="B${i + 4}" s="3"/><c r="C${i + 4}" s="2"><v>${R[i]}</v></c></row>`).join('')}`;
  for (const store of [false, true]) {
    const sheets = await workbookSheets(book(['<row r="1"><c r="A1"><v>7</v></c></row>', s], { store }));
    assert.deepEqual(sheets[1][1], ['date', '', 'P&L USD']); assert.deepEqual(sheets[1][2], ['2024-01-30 12:00', '', '0.5%']);
    const t = fromTables(sheets), p = parseReturnsCsv(tidy(t.text).csv);
    assert.deepEqual(p.dates, D); p.strategy.r.forEach((x, i) => near(x, R[i], 1e-12));
  }
  assert.equal(await workbookSheets(new Uint8Array([0x50, 0x4B, 3, 4, ...Array(60).fill(0)])), null, 'a damaged one');
});

test('OpenDocument workbooks: the same table as in Excel, whatever is repeated, spanned, noted or locked', async () => {
  const cell = (type, v, text = '', more = '') => `<table:table-cell table:style-name="ce1" office:value-type="${type}" ${type === 'date' ? `office:date-value="${v}"` : type === 'string' ? '' : `office:value="${v}"`} calcext:value-type="${type}"${more}><text:p>${text}</text:p></table:table-cell>`;
  const row = (cells, more = '') => `<table:table-row table:style-name="ro1"${more}>${cells}</table:table-row>`, gap = (n) => `<table:table-cell table:number-columns-repeated="${n}"/>`;
  const sheet = (rows) => `<table:table table:name="S" table:style-name="ta1"><table:table-column table:default-cell-style-name="Default"/>${rows}</table:table>`;
  const head = row(cell('string', '', 'date') + gap(1) + '<table:table-cell office:value-type="string"><office:annotation><text:p>a note</text:p></office:annotation><text:p>P&amp;L <text:span>US</text:span>D</text:p></table:table-cell>' + gap(16381));
  const xml = `<office:document-content><office:body><office:spreadsheet>${sheet(row(gap(16384), ' table:number-rows-repeated="1048576"'))}${sheet(`<table:table-header-rows>${head}</table:table-header-rows><table:table-row/>`
    + D.map((d, i) => row(cell('date', `${d}T12:00:00`, 'shown another way') + gap(1) + cell('percentage', R[i], '1%') + gap(16381))).join('') + row(gap(16384), ' table:number-rows-repeated="1048000"'))}</office:spreadsheet></office:body></office:document-content>`;
  const parts = { mimetype: 'application/vnd.oasis.opendocument.spreadsheet', 'content.xml': xml, 'META-INF/manifest.xml': '<manifest:manifest/>' }, sheets = await workbookSheets(zip(parts));
  assert.equal(sheets.length, 1, 'an empty sheet is left out'); assert.equal(sheets[0].length, D.length + 1);
  assert.deepEqual(sheets[0].slice(0, 2), [['date', '', 'P&L USD'], ['2024-01-30 12:00', '', '0.5%']]);
  const p = parseReturnsCsv(tidy(fromTables(sheets).text).csv); assert.deepEqual(p.dates, D); p.strategy.r.forEach((x, i) => near(x, R[i], 1e-12));
  const twice = await workbookSheets(zip({ ...parts, 'content.xml': sheet(row(cell('float', '7', '7', ' table:number-columns-repeated="2"') + '<table:covered-table-cell/>' + cell('currency', '-3.5', '$3.50'), ' table:number-rows-repeated="2"')) }));
  assert.deepEqual(twice, [[['7', '7', '', '-3.5'], ['7', '7', '', '-3.5']]]);
  await assert.rejects(workbookSheets(zip({ ...parts, 'META-INF/manifest.xml': '<manifest:encryption-data/>' })), /locked/);
  assert.equal(await workbookSheets(zip({ ...parts, mimetype: 'application/vnd.oasis.opendocument.text' })), null, 'a letter is not a workbook');
});

test('percents with nothing to say so are offered, never assumed, and only where the figures call for it', () => {
  const r = [0.4, -1.1, 0.7, 2.3, -0.2, 0], b = r.map((x) => x / 200), csv = (f) => ['date,return,benchmark', ...r.map((x, i) => `2024-01-0${i + 1},${f(x)},${b[i]}`)].join('\n');
  const got = asPercents(csv((x) => x)); assert.deepEqual(got.names, ['return']);
  const p = parseReturnsCsv(got.csv); p.strategy.r.forEach((x, i) => assert.ok(Math.abs(x - r[i] / 100) < 1e-12)); assert.deepEqual(p.benchmark.r, b, 'a benchmark already in decimals is left alone');
  assert.equal(asPercents(csv((x) => x / 100)), null, 'decimals');
  assert.equal(asPercents(csv((x) => (x === 2.3 ? 2.3 : x / 100))), null, 'one wild figure is an error, not a unit');
  assert.equal(asPercents(csv((x) => 100 + x)), null, 'a balance');
  assert.equal(asPercents(got.csv), null, 'already marked');
  assert.equal(asPercents(csv((x) => x / 10), false), null, 'months can move by several percent');
});

const IB = `Statement,Header,Field Name,Field Value
Statement,Data,BrokerName,Interactive Brokers
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,C. Price,Proceeds,Comm/Fee,Basis,Realized P/L,MTM P/L,Code
Trades,Data,Order,Stocks,USD,SPY,"2024-01-02, 10:00:00",10,470,471,-4700,-1,4701,0,10,O
Trades,Data,Order,Stocks,USD,SPY,"2024-01-03, 10:00:00",-10,471,471,4710,-1,-4701,8,0,C;P
Trades,Data,Order,Stocks,USD,SPY,"2024-01-04, 10:00:00",-10,471,471,4710,-1,-4709,0,0,C
Trades,Data,Order,Stocks,USD,SPY,"2024-01-05, 10:00:00","-1,000",469,469,"469,000",-1,"-470,200","-1,201",0,C
Trades,SubTotal,,Stocks,USD,SPY,,0,,,0,-4,0,-1193,10,
Trades,Header,DataDiscriminator,Asset Category,Currency,Symbol,Date/Time,Quantity,T. Price,,Proceeds,Comm in USD,,,MTM in USD,Code
Trades,Data,Order,Forex,USD,EUR.USD,"2024-01-05, 11:00:00",100,1.1,,-110,-2,,,0,`;
test('Interactive Brokers: only closing orders count, totals and commission are not counted twice', () => {
  const t = tidy(IB);
  assert.equal(t.csv, 'Close time,Profit\n2024-01-03,8\n2024-01-04,0\n2024-01-05,-1201');
  assert.match(t.notes.join(' '), /already after commission/); assert.match(t.notes.join(' '), /1 currency conversion/);
  assert.match(tidy(IB.replace('USD,SPY,"2024-01-05', 'EUR,SPY,"2024-01-05')).error.what, /several currencies \(USD, EUR\)/);
  // The trades alone used to be read as daily returns, with the number of shares as the strategy.
  const only = tidy('Date/Time,Symbol,Quantity,Realized P/L,Comm/Fee\n"2024-01-03, 10:00:00",SPY,-10,10,-1\n"2024-01-05, 10:00:00",SPY,-10,-10,-1');
  assert.equal(only.csv, 'Close time,Profit\n2024-01-03,10\n2024-01-05,-10');
});

test('Tradovate: a trade closes at the later of bought and sold, and the missing fees are said', () => {
  const t = tidy('symbol,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration\nMESH4,4700,4701,$5.00,01/02/2024 09:31:00,01/03/2024 09:35:00,1d\nMESH4,4699,4700,"$(1,005.00)",01/16/2024 09:31:00,01/15/2024 09:35:00,1d');
  assert.equal(t.csv, 'Close time,Profit\n2024-01-03,5\n2024-01-16,-1005'); assert.match(t.notes[0], /no fees/);
});

test('trade logs with decimal commas: "1.095,90 $" is money, and such a file puts the day first', () => {
  const t = tidy('Trade number;Exit time;Profit;Commission\n1;02/01/2024 09:45:00;1.095,90 $;4,10 $\n2;03/01/2024 09:45:00;-104,10 $;4,10 $');
  assert.deepEqual(t.csv.split('\n').slice(1), ['1,2024-01-02 09:45:00,1095.90,4.10', '2,2024-01-03 09:45:00,-104.10,4.10']);
  assert.match(t.notes.join(' '), /“Profit” and “Commission” use decimal commas/);
});

test('two-digit years, Unix times and pandas row numbers are read, and a date that could mean two days is not', () => {
  const D = Array.from({ length: 70 }, (_, i) => new Date(Date.UTC(2023, 11, 1) + i * 864e5).toISOString().slice(0, 10)), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const file = (f, head = 'date,return') => [head, ...D.map((d, i) => `${f(d, i)},${(i % 7) / 1000}`)].join('\n'), want = tidy(file((d) => d)).csv, us = (d) => `${d.slice(5, 7)}/${d.slice(8)}/${d.slice(2, 4)}`;
  const same = { us, eu: (d) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(2, 4)}`, named: (d) => `${d.slice(8)}-${M[+d.slice(5, 7) - 1]}-${d.slice(2, 4)}`, unix: (d) => Date.parse(d) / 1000 + 52200, float: (d) => `${Date.parse(d) / 1000}.0`, ms: (d) => Date.parse(d), ns: (d) => `${Date.parse(d)}000000` };
  for (const [k, f] of Object.entries(same)) { const t = tidy(file(f)); assert.equal(t.csv, want, k); assert.ok(t.notes.length, `${k} says how the dates were read`); }
  for (const head of [',date,return', 'index,date,return', 'Unnamed: 0,date,return']) assert.equal(tidy(file((d, i) => `${i},${d}`, head)).csv, want, head);
  // The year first, or too few days to tell: left as written, for the checker to refuse.
  assert.match(tidy(file((d) => d.slice(2))).csv, /\n23-12-01,/); assert.match(tidy('date,return\n01/02/24,0.1').csv, /\n01\/02\/24,/);
  // Hours of one day keep their time. A numbered column is left out, whatever its name.
  assert.match(tidy('time,return\n1700000000,0.1\n1700003600,0.2').csv, /2023-11-14 22:13:20,0\.1\n2023-11-14 23:13:20/);
  assert.match(tidy('id,date,return\n0,2024-01-02,0.1\n1,2024-01-03,0.2').csv, /^date,return\n2024-01-02,0\.1/);
  // A list of trades is read the same way.
  assert.match(tidy(file((d) => `${us(d)} 15:00`, 'close time,profit')).csv, /\n2023-12-01 15:00,/);
});

test('a list of trades is read with the same date styles as a table of returns', () => {
  const M = ['Jan', 'Feb', 'Mar', 'Apr'], rows = [['2024-01-30', 120], ['2024-01-31', -80.5], ['2024-02-01', 40], ['2024-02-02', 15]], p = (d) => d.split('-');
  const file = (f, head = 'close time,profit') => [head, ...rows.map(([d, x], i) => `${f(d, i)},${x}`)].join('\n'), read = (t) => { const r = tidy(t); return [parseReturnsCsv(r.csv).trades.map((x) => [x.d, x.pnl]), r.notes.join(' ')]; };
  const styles = { named: [(d) => `${p(d)[2]}-${M[p(d)[1] - 1]}-2024 15:00`, /month names/], short: [(d) => `${p(d)[2]}-${M[p(d)[1] - 1]}-24`, /month names/], words: [(d) => `"${M[p(d)[1] - 1]} ${+p(d)[2]}, 2024 3:05 PM"`, /month names/], weekday: [(d) => `"${new Date(d).toUTCString().slice(0, 16)}"`, /month names/],
    unix: [(d) => Date.parse(d) / 1000 + 54000, /UTC/], ms: [(d) => Date.parse(d) + 54000000, /UTC/] };
  for (const [k, [f, note]] of Object.entries(styles)) { const [list, said] = read(file(f)); assert.deepEqual(list, rows, k); assert.match(said, note, k); }
  assert.match(tidy(file(styles.words[0])).csv, /\n2024-01-30 15:05:00,120/); // the time of day is kept
  // Both ends of a trade share one note, and an order's long number is not a time.
  const both = tidy(file((d, i) => `170000000${i},${styles.named[0](d)},${styles.named[0](d)}`, 'order id,entry time,exit time,profit'));
  assert.equal(both.notes.length, 1); assert.match(both.notes[0], /“entry time” and “exit time”/); assert.match(both.csv, /\n1700000000,2024-01-30 15:00:00,2024-01-30 15:00:00,120/);
  const plain = file((d) => `${d} 15:00`); assert.deepEqual(tidy(plain), { csv: plain, notes: [] });
});

test('a profit in money headed with a strategy\'s name is money, one column or several', () => {
  const X = [[120, -30], [-80.5, 44], [40, 61], [15, -9]], sum = (k) => X.map((x, i) => X.slice(0, i + 1).reduce((a, y) => a + y[k], 0)), made = (csv) => parseReturnsCsv(csv).trades?.map((t) => Math.round(t.pnl * 100) / 100);
  const file = (head, f) => [head, ...D.map((d, i) => `${d},${f(i)}`)].join('\n'), one = X.map((x) => x[0]), two = X.map((x) => x[1]);
  for (const [head, f] of [['date,alpha pnl,beta pnl', (i) => X[i]], ['date,pnl_alpha,pnl_beta', (i) => X[i].map((v) => `$${v}`)], ['date,alpha cumulative pnl,Beta Cum. P&L ($)', (i) => [sum(0)[i], sum(1)[i]]], ['date,alpha pnl,beta profit,benchmark', (i) => [...X[i], 0.001]]]) {
    const c = tidyColumns(file(head, f)); assert.deepEqual(c.items.map((x) => made(x.csv)), [one, two], head); assert.match(c.notes.join(' '), /hold profit in money, so the account size matters/); assert.equal(/not used beside/.test(c.notes.join(' ')), head.includes('benchmark'));
  }
  const t = tidy(file('date,alpha pnl', (i) => one[i])); assert.deepEqual(made(t.csv), one); assert.match(t.notes[0], /“alpha pnl” holds profit in money/);
  // Small figures and percents are returns, and a figure that is not profit made is left as it is.
  for (const head of ['date,alpha pnl,beta pnl', 'date,Profit taking,Momentum']) assert.ok(tidyColumns(file(head, (i) => X[i].map((v) => v / 1e4))).items.every((x) => !made(x.csv)), head);
  for (const head of ['date,alpha pnl %', 'date,alpha unrealized pnl', 'date,profit target']) assert.equal(tidy(file(head, (i) => one[i])).csv.split('\n')[0], head);
});

test('the same results under two names are screened once, and anything that differs is kept', () => {
  const csv = (r, head = 'date,return') => [head, ...D.map((d, i) => `${d},${r[i]}`)].join('\n'), other = [...R.slice(0, 3), 0.0011];
  const got = withoutRepeats([{ id: 'A', csv: csv(R) }, { id: 'A copy', csv: csv(R.map((x) => x.toFixed(6)), 'date,alpha') + '\n' }, { id: 'B', csv: csv(other) }, { id: 'A again', csv: csv(R) }]);
  assert.deepEqual([got.items.map((x) => x.id), got.repeated], [['A', 'B'], [['A copy', 'A'], ['A again', 'A']]]);
  // The same figures in another unit, or on another account, are not the same results.
  const kept = [{ id: 1, csv: csv(R) }, { id: 2, csv: csv(R, 'date,return %') }, { id: 3, csv: csv(R, 'date,log return') }, { id: 4, csv: csv(R), meta: { accountSize: 5000 } }, { id: 5, csv: 'date,x' }, { id: 6, csv: 'date,x' }];
  assert.deepEqual(withoutRepeats(kept), { items: kept, repeated: [] });
});

test('dates stored as Excel day numbers are read, and prices that look like them are not', () => {
  const n = D.map((d) => Date.parse(d) / 864e5 + 25569), rows = n.map((x, i) => `${x},${R[i]}`), dates = (csv) => csv.split('\n').slice(1).map((l) => l.split(',')[0]);
  for (const text of [['Date,return', ...rows].join('\n'), rows.join('\n'), [',Date,return', ...rows.map((r, i) => `${i},${r}`)].join('\n')]) {
    const t = tidy(text); assert.deepEqual(dates(t.csv), D, text); assert.match(t.notes.join(' '), new RegExp(`Excel’s day numbers were read as in “${n[0]}” = `));
  }
  assert.match(tidy(['date,return', '45292.375,0.01', '45292.5,0.02', '45293.375,-0.01'].join('\n')).csv, /2024-01-01 09:00:00,0.01\n2024-01-01 12:00:00,0.02\n2024-01-02 09:00:00/);
  // A trade list: the times are read, the prices beside them are left alone.
  const trades = tidy(['Open time,Close time,Close price,Profit', '45292.375,45292.5,45300,12.5', '45293.375,45293.5,45310,-4'].join('\n'));
  assert.match(trades.csv, /2024-01-01 09:00:00,2024-01-01 12:00:00,45300,12.5/);
  assert.ok(!tidy(['price,return', '45292,0.01', '45293,0.02'].join('\n')).csv.includes('2024'));
  assert.match(tidy(rows.map((r) => `${r},0.01`).join('\n')).error.what, /no names/);
  assert.equal(tidyColumns(rows.map((r) => `${r},0.01`).join('\n')), null);
});

// ---------- layouts that people's own tools write ----------
const days = []; for (let t = Date.UTC(2021, 0, 4); days.length < 300; t += 864e5) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
const ret = days.map((_, i) => ((i * 37) % 21 - 9) / 1000), won = days.map((_, i) => ((i * 37) % 21 - 9) * 20 + 0.5);
const file = (head, row, above = '', below = '') => `${above}${head}\n${days.map((d, i) => row(d, i, d.split('-'))).join('\n')}${below}`;
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

test('returns laid out by other tools read as the same dates and returns', () => {
  const same = {
    'pandas row numbers': file(',date,returns', (d, i) => `${i},${d},${ret[i]}`),
    'pandas row numbers, saved twice': file('Unnamed: 0,date,returns', (d, i) => `${i},${d},${ret[i]}`),
    'two-digit years': file('Date,Return', (d, i, [y, m, a]) => `${+m}/${+a}/${y.slice(2)},${ret[i]}`),
    'two-digit years, day first': file('Date,Return', (d, i, [y, m, a]) => `${a}.${m}.${y.slice(2)},${ret[i]}`),
    'Excel short dates': file('Date,Return', (d, i, [y, m, a]) => `${a}-${SHORT[m - 1]}-${y.slice(2)},${ret[i]}`),
    'weekday names': file('Date,Return', (d, i, [y, m, a]) => `"Mon, ${SHORT[m - 1]} ${+a}, ${y}",${ret[i]}`),
    'seconds since 1970': file('time,returns', (d, i) => `${Date.parse(d) / 1000},${ret[i]}`),
    'milliseconds since 1970': file('time,returns', (d, i) => `${Date.parse(d)},${ret[i]}`),
    'lines above': file('Date,Return', (d, i) => `${d},${ret[i]}`, 'My report\nAccount: 12345\n\n'),
    'lines above, with commas': file('Date,Return', (d, i) => `${d},${ret[i]}`, 'Account,12345\nPeriod,2021\n'),
    'a total below': file('Date,Return', (d, i) => `${d},${ret[i]}`, '', '\nTotal,0.4\n'),
    'dates last': file('returns,date', (d, i) => `${ret[i]},${d}`),
    'dates in the middle': file('symbol,date,quantity,return', (d, i) => `SPY,${d},${i + 5},${ret[i]}`),
  };
  for (const [name, text] of Object.entries(same)) {
    const t = tidy(text); assert.equal(t.error, undefined, name);
    const p = parseReturnsCsv(t.csv); assert.deepEqual(p.dates, days, name); assert.deepEqual(p.strategy.r, ret, name); assert.equal(p.variants.length, 0, `${name}: nothing else is counted as a version`);
  }
  assert.match(tidy(same['pandas row numbers']).notes.join(' '), /only numbers the rows/);
  assert.match(tidy(same['lines above']).notes.join(' '), /2 lines above the table were left out/);
  assert.match(tidy(same['a total below']).notes.join(' '), /totals at the end/);
});

test('closed trades under a broker’s own names keep every profit and day', () => {
  for (const [name, text] of Object.entries({
    schwab: file('Symbol,Closed Date,Quantity,Gain/Loss ($),Gain/Loss (%)', (d, i, [y, m, a]) => `SPY,${m}/${a}/${y},1,"$${won[i]}",1%`, 'Realized gains\n'),
    'closing time, day first': file('Symbol,Closing time (UTC+0),Net USD', (d, i, [y, m, a]) => `EURUSD,${a}/${m}/${y} 10:00:00.000,${won[i]}`),
    freqtrade: file('pair,open_date,close_date,profit_ratio,profit_abs', (d, i) => `BTC/USDT,2020-12-31 01:00:00+00:00,${d} 10:00:00+00:00,0.01,${won[i]}`),
    'two-digit years': file('Trade Date,Symbol,P/L', (d, i, [y, m, a]) => `${+m}/${+a}/${y.slice(2)},SPY,"$${won[i]}"`),
    'money made each day': file('Date,Daily P&L', (d, i) => `${d},${won[i]}`),
  })) {
    const t = tidy(text); assert.equal(t.error, undefined, name);
    assert.deepEqual(parseReturnsCsv(t.csv).trades.map((x) => [x.d, x.pnl]), days.map((d, i) => [d, won[i]]), name);
  }
});

test('a file of prices is judged as buying and holding, on the adjusted close', () => {
  const t = tidy(file('Date,Open,High,Low,Close,Adj Close,Volume', (d, i) => `${d},100,300,50,${200 + i},${100 + i},1000`)), p = parseReturnsCsv(t.csv);
  assert.equal(p.strategy.name, 'Adj Close'); assert.equal(p.variants.length, 0); assert.ok(Math.abs(p.strategy.r[0] - 0.01) < 1e-12);
  assert.match(t.notes.join(' '), /buying and holding/);
});

test('what a layout leaves open is asked, not guessed', () => {
  assert.match(tidy(file('Symbol,Date Sold,Quantity,Proceeds,Cost', (d, i) => `SPY,${d},${i + 1},100,${90 + i}`)).error.what, /no column says/);
  assert.match(tidy(file('Time(UTC),Symbol,Side,Price,Quantity,Fee,Realized Profit', (d, i) => `${d} 10:00:00,BTC,SELL,1,1,0.1,${i % 2 ? won[i] : 0}`)).error.what, /single fills/);
  // 21-01-04 with the year first is not taken for 21 January 2004.
  assert.throws(() => parseReturnsCsv(tidy(file('Date,Return', (d, i) => `${d.slice(2)},${ret[i]}`)).csv), /not a date/);
  // A line that is no date inside the table is still pointed at; only totals at the very end are left out.
  assert.throws(() => parseReturnsCsv(tidy(file('Date,Return', (d, i) => `${i === 9 ? 'Total' : d},${ret[i]}`)).csv), /Row 11/);
  // A file that already reads well is not touched.
  assert.deepEqual(tidy(file('date,returns', (d, i) => `${d},${ret[i]}`)).notes, []);
});

// ---------- what a column's figures mean ----------
const path = (r) => { let e = 1; return r.map((x) => (e *= 1 + x)); }, alike = (a, b, msg) => { assert.equal(a.length, b.length, msg); a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 2e-5, `${msg}: ${i} ${x} ${b[i]}`)); };
let seed = 11; const noisy = days.map(() => ((seed = (seed * 48271) % 2147483647) / 2147483647 - 0.5) * 0.03 + 0.0009), grown = path(noisy);

test('one record, given as a running total, as growth or in basis points, gives the same returns', () => {
  const read = (name, f) => { const t = tidy(file(`date,${name}`, (d, i) => `${d},${f(i)}`)); assert.equal(t.error, undefined, name); const s = parseReturnsCsv(t.csv).strategy, said = [...t.notes, s.running && 'running total', s.factors && '1.004 is a gain of 0.4%', s.unit === 'bps' && 'basis points'].filter(Boolean); assert.equal(said.length, 1, `${name}: converted once, and said once`); return { notes: said.join(' '), r: s.r }; };
  for (const name of ['cumulative_return', 'Cum. Returns', 'total return', 'return']) { const x = read(name, (i) => (grown[i] - 1).toFixed(7)); alike(x.r, noisy.slice(1), name); assert.match(x.notes, /running total/, name); }
  const pc = read('Cumulative Return %', (i) => ((grown[i] - 1) * 100).toFixed(5)); alike(pc.r, noisy.slice(1), 'percent'); assert.match(pc.notes, /running total/);
  const g = read('returns', (i) => (1 + noisy[i]).toFixed(7)); alike(g.r, noisy, 'growth'); assert.match(g.notes, /1\.004 is a gain of 0\.4%/);
  const b = read('return_bps', (i) => (noisy[i] * 1e4).toFixed(3)); alike(b.r, noisy, 'basis points'); assert.match(b.notes, /basis points/);
  // A total that has passed 50% is still a total, and one that counts from 1 is a balance.
  const strong = noisy.map((x) => x + 0.006), far = path(strong); for (const name of ['cumulative_return', 'returns']) alike(read(name, (i) => (far[i] - 1).toFixed(7)).r, strong.slice(1), name);
  alike(read('cumulative_return', (i) => far[i].toFixed(7)).r, strong.slice(1), 'counted from 1');
  // The newest row first: a running total is still read in the order it was built.
  const turned = tidy(`date,cumulative_return\n${days.map((d, i) => `${d},${(grown[i] - 1).toFixed(7)}`).reverse().join('\n')}`); alike(parseReturnsCsv(turned.csv).strategy.r, noisy.slice(1), 'newest first');
});

test('a running total of money becomes each day’s profit', () => {
  let s = 0; const t = tidy(file('date,cumulative_pnl', (d, i) => `${d},${(s += won[i]).toFixed(2)}`));
  assert.deepEqual(parseReturnsCsv(t.csv).trades.map((x) => x.pnl), won); assert.match([...t.notes, parseReturnsCsv(t.csv).fromTrades.costNote].join(' '), /^“[^”]+” is a running total, so each row's profit was worked out from it\.$/, 'said once');
});

test('figures that only look like a running total are left alone', () => {
  const same = (name, v) => { const t = tidy(file(`date,${name}`, (d, i) => `${d},${v[i]}`)); assert.deepEqual(t.notes, [], name); return parseReturnsCsv(t.csv).strategy; };
  const interest = days.map((_, i) => +(0.00001 + i * 6e-7).toFixed(8)); // a savings rate that rises slowly
  for (const name of ['return', 'total return']) assert.deepEqual(same(name, interest).r, interest);
  const trend = noisy.map((_, i) => +(0.002 + 0.0005 * Math.sin(i / 40)).toFixed(6)); assert.deepEqual(same('return', trend).r, trend); // smooth returns
  assert.equal(same('balance', grown.map((x) => +(x * 1e5).toFixed(2))).kind, 'equity');
  const rate = grown.map((x) => +(1 + (x - 1) / 9).toFixed(5)); assert.equal(same('equity', rate).kind, 'equity'); // a balance or exchange rate that stays near 1
  // Beside a column of returns, the running total is only a helper, as before.
  assert.deepEqual(parseReturnsCsv(tidy(file('date,return,cumulative_return', (d, i) => `${d},${ret[i]},${(grown[i] - 1).toFixed(6)}`)).csv).strategy.r, ret);
});

test('a column that holds no results is asked about', () => {
  for (const name of ['drawdown', 'Max Drawdown', 'position', 'signal']) assert.match(tidy(file(`date,${name}`, (d, i) => `${d},${-(i % 9) / 100}`)).error.what, /does not say what was made or lost/, name);
});

test('prices with signals are not judged as the strategy, and indicators beside a price are left out', async () => {
  const { tidyFile } = await import('../ui/bare.js'), N = 120, day = (i) => new Date(Date.UTC(2024, 0, 1 + Math.floor(i / 5) * 7 + (i % 5))).toISOString().slice(0, 10), px = (i) => 100 + 9 * Math.sin(i / 7) + i / 9, flag = (i) => (i * 7) % 3 > 1 ? 1 : 0;
  const file = (cols) => `date,${Object.keys(cols).join(',')}\n${Array.from({ length: N }, (_, i) => [day(i), ...Object.values(cols).map((f) => f(i))].join(',')).join('\n')}`;
  for (const c of [{ close: px, signal: flag }, { price: px, position: (i) => flag(i) / 2 }, { Close: px, Buy: flag, Sell: (i) => 1 - flag(i) }, { close: px, sma_50: px, 'Buy Signal': flag }, { Open: px, High: px, Low: px, Close: px, Volume: (i) => 1000 + i, in_market: (i) => (flag(i) ? 'True' : 'False') }]) assert.match(tidyFile(file(c)).error?.what ?? '', /prices and signals, but not what the strategy made/, Object.keys(c).join());
  for (const c of [{ Close: px, SMA_50: (i) => (i < 49 ? '' : px(i)), SMA_200: px }, { close: px, rsi_14: (i) => 50 + flag(i) * 3.5, macd: (i) => flag(i) - 0.45, macd_signal: (i) => flag(i) - 0.4 }, { Close: px, 'Upper Band': px, 'Lower Band': px, ATR: (i) => 1 + i / 99, 'EMA 12': px }, { price: px, '50 day MA': px }]) {
    const t = tidyFile(file(c)), p = parseReturnsCsv(t.csv); assert.deepEqual([p.strategy.name, p.variants.length, p.strategy.kind], [Object.keys(c)[0], 0, 'equity'], Object.keys(c).join()); assert.match(t.notes.join(' '), /prices and indicators, so the check is of buying and holding/);
  }
  const b = parseReturnsCsv(tidyFile(file({ Close: px, SMA_50: px, SPY: (i) => 400 + i })).csv); assert.deepEqual([b.strategy.name, b.benchmark.name], ['Close', 'SPY']);
  // The API, the command line and the Python client read the file as it stands, and must not grade it either.
  const { verify } = await import('../verify.js'), { spawnSync } = await import('node:child_process'), sig = file({ Close: px, SMA_50: px, 'Buy Signal': flag, long: (i) => (flag(i) ? 'True' : 'False') }), bars = file({ Open: px, Close: px, RSI: (i) => 50 + flag(i) * 3.5, SPY: (i) => 400 + i, blank: () => '' });
  const no = verify({ csv: sig }); assert.equal(no.ok, false); assert.match(JSON.stringify(no), /not what the strategy made/);
  const direct = parseReturnsCsv(bars); assert.deepEqual([direct.strategy.name, direct.benchmark.name, direct.variants.length], ['Close', 'SPY', 0]);
  const py = spawnSync('python3', ['-c', 'import io,json,sys\nfrom compass_verify.__main__ import read\na,b=json.load(sys.stdin)\ns,r,k,v,_=read(io.StringIO(b)); out=[s, None if k is None else k.name, v is None, len(r)]\ntry: read(io.StringIO(a)); out.append("read")\nexcept ValueError as e: out.append(str(e))\nprint(json.dumps(out))'], { cwd: new URL('../clients/python', import.meta.url).pathname, encoding: 'utf8', input: JSON.stringify([sig, bars]) });
  if (py.status === 0) { const out = JSON.parse(py.stdout); assert.deepEqual(out.slice(0, 4), ['Close', 'SPY', true, direct.strategy.r.length]); assert.match(out[4], /not what the strategy made/); } // skipped where pandas is not installed
  else assert.match(py.error?.message ?? py.stderr, /ENOENT|No module named/);
  // With a result of any kind in the file, that is what is judged.
  for (const [c, want] of [[{ close: px, signal: flag, balance: (i) => 1000 * px(i) }, 'balance'], [{ close: px, signal: flag, returns: (i) => (flag(i) - 0.4) / 100 }, 'returns'], [{ close: px, 'Fund A': px }, 'Fund A']]) assert.equal(parseReturnsCsv(tidyFile(file(c)).csv).strategy.name, want);
});

test('closed trades are read from more platforms, on the day each one closed', () => {
  // Layouts as these platforms name them, with made-up trades: opened on day i, closed two days later.
  const day = (k) => new Date(Date.UTC(2025, 0, 6 + k)).toISOString().slice(0, 10), at = Array.from({ length: 12 }, (_, i) => ({ o: `${day(i)} 09:00:00`, c: `${day(i + 2)} 15:00:00`, p: i % 3 ? 40.5 + i : -70.25 }));
  const want = at.map((t) => [t.c.slice(0, 10), t.p]), read = (head, row) => { const t = tidy([head, ...at.map(row)].join('\n')); assert.ok(!t.error, `${head}: ${t.error?.what}`); return tradesToReturnsCsv(t.csv).list.map((x) => [x.d, Math.round(x.pnl * 100) / 100]); };
  assert.deepEqual(read('Contracts,Closing Direction,Qty,Entry Price,Exit Price,Closed P&L,Exit Type,Filled/Settlement Time(UTC+0),Create Time', (t) => `X,Sell,1,1,2,${t.p},Trade,${t.c},${t.o}`), want, 'Bybit');
  assert.deepEqual(read('Id,ContractName,EnteredAt,ExitedAt,PnL,Size', (t, i) => `${i},X,${t.o},${t.c},${t.p},1`), want, 'Topstep');
  assert.deepEqual(read('Symbol,Opening time (UTC+0),Closing time (UTC+0),Commissions,Net $,Balance $', (t, i) => `X,${t.o},${t.c},-2,${t.p},${1000 + i}`), want, 'cTrader: the net profit has its costs off already');
  assert.deepEqual(read('#,Type,Date/Time,Profit/Loss', (t, i) => `${i + 1},Sell,${t.c},${t.p}`), want, 'a first column called # is not a comment');
  assert.deepEqual(read('Deal,Began,Finished,PnL', (t, i) => `${i},${t.o},${t.c},${t.p}`), want, 'no name says it: the latest date in the row');
  assert.deepEqual(read('timestamp,symbol,pnl', (t) => `${t.c},X,${t.p}`), want);
  const none = tidy(['Deal,Entry time,PnL,Size', ...at.map((t, i) => `${i},${t.o},${t.p},1`)].join('\n')).error; assert.match(none.what, /“PnL” holds the profit.*when the trade closed/); assert.match(none.how, /close time/);
  assert.ok(tidy(['# made by my script', 'date,return', '2025-01-06,0.01', '2025-01-07,0.02'].join('\n')).csv.includes('return'), 'a comment is still a comment');
});

test('the result is judged, not a part of it, a day behind it or a running total of it', () => {
  // A flat, made-up strategy: 160 days that end 5.75% up. Each layout must give exactly that.
  const days = []; for (let t = Date.UTC(2024, 0, 2); days.length < 160; t += 864e5) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
  const r = days.map((_, i) => (i ? Math.round((((i * 37) % 23) - 10.6) * 8) / 10000 : 0)); let e = 1; const eq = r.map((x) => (e *= 1 + x)), total = e - 1, cash = (i) => 1 - (i % 5) * 0.2;
  const check = (what, head, row) => {
    const t = tidy([head, ...days.map((d, i) => row(d, i))].flat().join('\n')); assert.ok(!t.error, `${what}: ${t.error?.what}`);
    const p = parseReturnsCsv(t.csv), got = p.strategy.r.reduce((a, x) => a * (1 + x), 1) - 1;
    assert.ok(Math.abs(got - total) < 0.001, `${what}: ${p.strategy.name} gave ${got}`); assert.deepEqual(p.variants.map((v) => v.name), [], `${what}: nothing else counts as a version`);
  };
  const m = (x) => (x * 1e4).toFixed(2);
  check('cumulative percent', 'Date,Cumulative Return (%)', (d, i) => `${d},${((eq[i] - 1) * 100).toFixed(4)}`);
  check('cumulative decimals', 'date,cum_return', (d, i) => `${d},${(eq[i] - 1).toFixed(6)}`);
  check('account parts', 'Date,Cash,Holdings,Total', (d, i) => `${d},${m(cash(i))},${m(i % 5 ? eq[i] - cash(i) : 0)},${m(eq[i])}`);
  check('net liquidation', 'Date,Cash,Stock Value,Net Liquidation Value', (d, i) => `${d},${m(cash(i))},${m(eq[i] - cash(i))},${m(eq[i])}`);
  check('start and end of day', 'Date,Starting Equity,Ending Equity', (d, i) => `${d},${m(i ? eq[i - 1] : 1)},${m(eq[i])}`);
  check('backtesting.py', ',Equity,DrawdownPct,DrawdownDuration', (d, i) => `${d},${m(eq[i])},${(i % 9) / 1000},`);
  check('a table drawn with bars', ['| Date | Return |', '|:---|---:|'], (d, i) => `| ${d} | ${(r[i] * 100).toFixed(2)}% |`);
  check('year, month and day apart', 'Year,Month,Day,Return', (d, i) => `${d.split('-').map(Number).join(',')},${r[i]}`);
  check('the same, day first and last in the row', 'Return;Day;Month;Year', (d, i) => `${r[i]};${d.split('-').map(Number).reverse().join(';')}`);
  check('daily returns are still daily returns', 'date,returns', (d, i) => `${d},${r[i]}`);
});

test('packed files are opened, and what is inside is told apart from what only came along', async () => {
  const { gzipSync } = await import('node:zlib'), text = (f) => new TextDecoder().decode(f.bytes), names = (x) => x.files.map((f) => f.name);
  for (const store of [false, true]) { const one = await unpack(zip({ 'out/returns.csv': 'date,return', '__MACOSX/out/._returns.csv': 'x', 'out/.hidden.csv': 'x', 'README.txt': 'hi', 'run_config.json': '{}', 'code.py': 'x' }, { store })); assert.deepEqual(names(one), ['returns.csv']); assert.equal(text(one.files[0]), 'date,return'); }
  assert.deepEqual(names(await unpack(zip({ 'a/r.csv': '1', 'b/r.csv': '2', 'c.JSON': '3' }))), ['a r.csv', 'b r.csv', 'c.JSON'], 'two of one name keep their folders');
  const gz = await unpack(new Uint8Array(gzipSync('date,return')), 'mine.csv.gz'); assert.deepEqual([names(gz), text(gz.files[0])], [['mine.csv'], 'date,return']);
  // Why there is nothing: said in each case, and a small file that unpacks to something enormous is stopped on the way.
  assert.equal((await unpack(zip({ 'r.csv': 'x' }, { locked: true }))).error, 'locked'); assert.equal((await unpack(zip({ 'code.py': 'x' }))).error, 'empty');
  assert.equal((await unpack(zip({ 'big.csv': '0'.repeat(81e6) }))).error, 'large'); assert.equal((await unpack(new Uint8Array(gzipSync('0'.repeat(81e6))))).error, 'large');
  assert.equal((await unpack(new Uint8Array(gzipSync('date,return\n'.repeat(99))).slice(0, 30))).error, 'damaged');
  // Not packed, or a document that is a ZIP file of its own kind: left to the other readers.
  assert.equal(await unpack(new TextEncoder().encode('date,return')), null); assert.equal(await unpack(book(['<row r="1"><c r="A1"><v>7</v></c></row>'])), null); assert.equal(await unpack(zip({ mimetype: 'x', 'content.xml': 'x' })), null);
});
