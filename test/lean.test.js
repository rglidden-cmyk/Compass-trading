// QuantConnect results: the returns that come out must be the ones that went in, whichever way LEAN writes its points.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { leanResult } from '../lean.js';
import { isOrderList, parseReturnsCsv, periodicity } from '../validate.js';
import { tidy, tidyColumns, tidyMany } from '../ui/tidy.js';
import { verify } from '../verify.js';
import { example, leanJson, TRIES } from './helpers/lean-result.mjs';

const wave = (n, a, k) => Array.from({ length: n }, (_, i) => a * Math.sin(i * k) + 0.0003);
const S = wave(400, 0.01, 1.7), B = wave(400, 0.008, 0.9);
const near = (got, want, tol = 1e-6) => { assert.equal(got.length, want.length); got.forEach((x, i) => assert.ok(Math.abs(x - want[i]) < tol, `${i}: ${x} vs ${want[i]}`)); };

test('every way of writing points gives back the same dates, returns and benchmark', () => {
  const caps = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k.length > 1 ? k[0].toUpperCase() + k.slice(1) : k, caps(v)])) : x);
  for (const opt of [{}, { shape: 'pair' }, { shape: 'xy' }, { wrap: caps }, { wrap: (x) => ({ backtest: x, success: true }) }]) {
    const { json, dates } = leanJson(S, B, opt), q = leanResult(JSON.stringify(json)); assert.ok(!q.error, JSON.stringify(q.error));
    const p = parseReturnsCsv(q.csv);
    assert.deepEqual(p.dates, dates, 'no weekend days, and Friday stays Friday through summer and winter time');
    near(p.strategy.r, S); near(p.benchmark.r, B, 1e-5); assert.equal(periodicity(p.dates).ppy, 252);
  }
});

test('a crypto result keeps its weekends', () => {
  const { json, dates } = leanJson(S, B, { week: 7 }), p = parseReturnsCsv(leanResult(JSON.stringify(json)).csv);
  assert.deepEqual(p.dates, dates); near(p.strategy.r, S);
  assert.equal(periodicity(dates).ppy, 365, 'and a year of it is 365 days');
});

test('files that cannot be judged say why, and a chart that stops short is told', () => {
  const j = () => structuredClone(leanJson(S, B).json), read = (x) => leanResult(JSON.stringify(x));
  assert.match(leanResult('{"charts": {').error.what, /damaged/);
  assert.match(read({ a: 1 }).error.what, /not a QuantConnect result/);
  let x = j(); x.charts['Strategy Equity'].series.Equity.values = []; assert.match(read(x).error.what, /no daily account values/);
  x = j(); x.charts['Strategy Equity'].series.Equity.values.at(-1)[4] = 0; assert.match(read(x).error.what, /reaches zero/);
  x = j(); delete x.charts.Benchmark; assert.equal(read(x).csv.split('\n')[0], 'date,strategy'); assert.match(read(x).notes.join(' '), /compared with cash/);
  x = j(); x.statistics['End Equity'] = '$1,000,000.00'; assert.match(read(x).notes.join(' '), /may be missing/);
  assert.doesNotMatch(read(j()).notes.join(' '), /may be missing/);
});

const H = 'Entry Time,Symbols,Exit Time,Direction,Entry Price,Exit Price,Quantity,P&L,Fees,MAE,MFE,Drawdown,IsWin,Order Ids';
test('the trades file is read with its fees taken off, on the day each trade closed', () => {
  const t = tidy(`${H}\n2024-01-02T14:31:00Z,SPY,2024-01-03T20:00:00Z,Buy,470,472.53,10,25.3,2,-3,30,5,1,"1,2"\n2024-01-04T14:31:00Z,SPY,2024-01-05T20:00:00Z,Sell,470,475,10,-50,2,-60,3,53,0,"3,4"`);
  assert.match(t.notes.join(' '), /QuantConnect.*Download Results/);
  assert.deepEqual(parseReturnsCsv(t.csv).trades, [{ d: '2024-01-03', pnl: 23.3 }, { d: '2024-01-05', pnl: -52 }]);
});

test('a list of orders is refused, never judged by its share counts', () => {
  const o = 'Time,Symbol,Price,Quantity,Type,Status,Value,Tag\n2024-01-02T14:31:00Z,SPY,470,10,Market,Filled,4700,\n2024-01-03T14:31:00Z,SPY,472,-10,Market,Filled,-4720,\n2024-01-04T14:31:00Z,SPY,472,-10,Market,Filled,-4720,';
  assert.match(tidy(o).error.what, /list of orders/); assert.equal(tidyMany(o), null); assert.equal(tidyColumns(o), null);
  assert.throws(() => parseReturnsCsv(o), /list of orders/);
  const heads = [o.split('\n')[0], H, 'date,strategy,benchmark', 'date,price,quantity,type,return', 'date,price,volume,returns', 'Date,Symbol,Side,Qty,Avg Price', 'Trade #,Type,Signal,Date/Time,Price USD,Quantity,Net P&L USD'].map((x) => x.split(','));
  assert.deepEqual(heads.map(isOrderList), [true, false, false, false, false, true, false]);
  const py = spawnSync('python3', ['-c', 'import json,sys\nfrom compass_verify.__main__ import is_orders\nprint(json.dumps([bool(is_orders(h)) for h in json.loads(sys.argv[1])]))', JSON.stringify(heads)], { cwd: fileURLToPath(new URL('../clients/python', import.meta.url)), encoding: 'utf8' });
  if (/No module named/.test(py.stderr)) return; // Python without pandas
  assert.deepEqual(JSON.parse(py.stdout), heads.map(isOrderList), py.stderr);
});

test('the example is up to date, and the QuantConnect page tells the truth about it', () => {
  const file = readFileSync(new URL('../examples/quantconnect-results.json', import.meta.url), 'utf8'), page = readFileSync(new URL('../quantconnect.html', import.meta.url), 'utf8');
  assert.deepEqual(JSON.parse(file), example(), 'run: node test/helpers/lean-result.mjs');
  const q = leanResult(file), rep = verify({ csv: q.csv }, { trials: TRIES });
  assert.equal(rep.verdict.label, 'Likely overfit'); assert.match(q.notes[0], /100,000 to 238,503/);
  for (const said of ['238,503', rep.stats.reportedSharpe.toFixed(2), `to ${rep.stats.haircut.sharpe.toFixed(2)}`, `best of ${TRIES}`, rep.verdict.label]) assert.ok(page.includes(said), said);
  const cli = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/evidence.mjs', import.meta.url)), fileURLToPath(new URL('../examples/quantconnect-results.json', import.meta.url)), '--trials', '30'], { encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr); assert.match(cli.stderr, /Read as a QuantConnect result/);
});
