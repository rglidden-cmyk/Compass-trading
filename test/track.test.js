import test from 'node:test';
import assert from 'node:assert/strict';
import { verify } from '../verify.js';
import { register, append, checkChain, band, mergeRecord, readRecord, tradesToLive, sameStrategy } from '../track.js';
import { parseReturnsCsv } from '../validate.js';
import { lcg, gauss } from './helpers/synthetic.js';

const D = []; { let t = Date.UTC(2015, 0, 2); while (D.length < 1300) { const d = new Date(t); if (d.getUTCDay() % 6) D.push(d.toISOString().slice(0, 10)); t += 864e5; } }
const R = (() => { const r = lcg(8); return D.map(() => 0.0006 + 0.009 * gauss(r)); })();
const back = D.slice(0, 1000), backR = R.slice(0, 1000);
const live = D.slice(1000).map((date, i) => ({ date, r: R[1000 + i] }));

test('register → append → chain holds; history cannot be edited or back-dated', () => {
  const rep = verify({ dates: back, returns: backR }, { name: 's', trials: 2 });
  const rec = register(rep, backR, { name: 's', today: back.at(-1) });
  assert.equal(rec.rows.length, 0);
  assert.equal(checkChain(rec), true);
  const { record, added, skipped } = append(rec, [...live, { date: back[10], r: 0.5 }]);
  assert.equal(added, live.length);
  assert.equal(skipped, 1); // dated before registration
  assert.equal(checkChain(record), true);
  const tampered = { ...record, rows: record.rows.map((x, i) => (i === 5 ? { ...x, r: x.r + 0.01 } : x)) };
  assert.equal(checkChain(tampered), false);
  const dropped = { ...record, rows: record.rows.filter((_, i) => i !== 3) };
  assert.equal(checkChain(dropped), false);
  const again = append(record, [live.at(-1)]);
  assert.equal(again.added, 0);
});

test('band: same-process live data sits inside; a collapse falls below', () => {
  const rep = verify({ dates: back, returns: backR }, { trials: 2 });
  const rec = append(register(rep, backR, { today: back.at(-1) }), live).record;
  const b = band(rec);
  assert.equal(b.chainOk, true);
  assert.ok(['inside', 'above'].includes(b.status), b.status);
  const bad = append(register(rep, backR, { today: back.at(-1) }), live.map((x) => ({ ...x, r: x.r - 0.004 }))).record;
  assert.equal(band(bad).status, 'below');
  assert.equal(band(append(register(rep, backR, { today: back.at(-1) }), live.slice(0, 5)).record).status, 'too-early');
});

test('band: a sound strategy is called too low about 1 time in 20, however short its backtest', () => {
  const day = (n) => new Date(Date.UTC(2010, 0, 4) + n * 864e5).toISOString().slice(0, 10), weekdays = Array.from({ length: 1400 }, (_, i) => day(i)).filter((d) => new Date(d).getUTCDay() % 6), g = lcg(61);
  for (const m of [76, 252]) {
    let low = 0, high = 0; const runs = 1500, k = 252;
    for (let i = 0; i < runs; i++) {
      const x = Array.from({ length: m + k }, () => 0.0006 + 0.01 * gauss(g)), seen = x.slice(0, m), mu = seen.reduce((a, b) => a + b, 0) / m, sd = Math.sqrt(seen.reduce((a, b) => a + (b - mu) ** 2, 0) / (m - 1));
      const s = band({ report: { holdoutStart: weekdays[0], to: weekdays[m - 1] }, periodsPerYear: 252, expected: { mean: mu, sd }, rows: x.slice(m).map((r, j) => ({ date: weekdays[m + j], r })) }).status;
      if (s === 'below') low++; if (s === 'above') high++;
    }
    for (const share of [low / runs, high / runs]) assert.ok(share > 0.03 && share < 0.075, `${m}: ${share}`);
  }
  // A record without those dates still gets the plain band.
  const p = band({ periodsPerYear: 252, expected: { mean: 0, sd: 0.01 }, rows: [{ date: weekdays[0], r: 0 }] }).path[0];
  assert.ok(Math.abs(p.hi - 0.01645) < 1e-9 && Math.abs(p.lo + 0.01645) < 1e-9);
});

test('only successful reports can be registered; today must be a date', () => {
  assert.throws(() => register({ ok: false }, [], { today: '2020-01-01' }));
  const rep = verify({ dates: back, returns: backR }, {});
  assert.throws(() => register(rep, backR, { today: 'yesterday' }));
});

test('later trades continue on the balance the record has reached, whatever size the account started with', () => {
  // The same trades in one go, and split into a backtest and two later additions, must give the same returns.
  const rnd = lcg(3), all = D.slice(0, 400).filter((_, i) => i % 3 !== 1).map((d) => ({ d, pnl: Math.round(120 * gauss(rnd) + 15) }));
  const csv = (list) => 'close time,profit\n' + list.map((t) => `${t.d} 15:00,${t.pnl}`).join('\n');
  const cut = 200, bt = all.slice(0, cut), end = bt.at(-1).d;
  const rep = verify({ csv: csv(bt) }, { accountSize: 10000 }), size = { accountSize: 10000 };
  const rec = register(rep, parseReturnsCsv(csv(bt), size).strategy.r, { name: 't', today: end });
  assert.ok(Math.abs(rec.balance - (10000 + bt.reduce((s, t) => s + t.pnl, 0))) < 1, `${rec.balance}`);
  const add = (r, list) => { const x = tradesToLive(r, list), a = append(r, x.rows); return { ...a.record, balance: x.to, x }; };
  const one = add(rec, all.slice(cut, 230)), two = add(one, all); // the second file is a full history again
  assert.equal(two.x.old, 230, 'trades already in the record are left out');
  const whole = parseReturnsCsv(csv(all), size), want = whole.dates.map((date, i) => ({ date, r: whole.strategy.r[i] })).filter((r) => r.date > end);
  assert.deepEqual(two.rows.map((r) => r.date), want.map((r) => r.date), 'quiet weekdays are there too');
  two.rows.forEach((r, i) => assert.ok(Math.abs(r.r - want[i].r) < 1e-5, `${r.date}: ${r.r} ${want[i].r}`));
  assert.ok(checkChain(two));
});

test('tracked trades: quiet days count, days before registration are not recorded but move the balance, a ruined account is named', () => {
  const rec = { rows: [], lastDate: '2024-01-05', registeredAt: '2024-01-10', balance: 1000, genesis: 'g', head: 'g' }; // a Friday, a Wednesday
  const x = tradesToLive(rec, [{ d: '2024-01-04', pnl: 5 }, { d: '2024-01-09', pnl: 1000 }, { d: '2024-01-15', pnl: 200 }]);
  assert.deepEqual(x.rows, [{ date: '2024-01-11', r: 0 }, { date: '2024-01-12', r: 0 }, { date: '2024-01-15', r: 0.1 }]);
  assert.deepEqual([x.from, x.to, x.old, x.quiet], [1000, 2200, 2, 2]);
  assert.equal(tradesToLive(rec, [{ d: '2024-01-09', pnl: 5 }]).rows.length, 0, 'nothing after registration, nothing to add');
  assert.equal(tradesToLive(rec, [{ d: '2024-01-15', pnl: -1500 }]).wiped, '2024-01-15');
  assert.equal(append(rec, [{ date: '2024-01-11', r: 0.5 }]).record.balance, 1500, 'returns in percent move the balance too');
});

test('a saved copy comes back whole; a changed, damaged or foreign file does not', () => {
  const rep = verify({ dates: back, returns: backR }, { name: 's', trials: 2 });
  const rec = append(register(rep, backR, { name: 's', today: back.at(-1) }), live.slice(0, 30)).record, text = JSON.stringify(rec, null, 2);
  assert.deepEqual(readRecord(text).record, JSON.parse(text));
  const bad = (f) => { const x = JSON.parse(text); f(x); return readRecord(JSON.stringify(x)); };
  for (const f of [(x) => { x.rows[3].r += 0.01; }, (x) => x.rows.pop(), (x) => { x.registeredAt = '2010-01-01'; }, (x) => { x.expected.sd = '1'; }, (x) => { x.rows[2].date = 'soon'; }, (x) => { x.id = 'tr-1'; }, (x) => { x.rows[1] = null; }]) assert.match(bad(f).error, /changed or damaged/);
  for (const t of ['', '[]', 'null', '{"v":"track-1"}', 'date,return']) assert.match(readRecord(t).error, /not a saved/);
  const odd = bad((x) => { x.report.label = '<b>'.repeat(99); x.report.score = '<img>'; x.extra = 1; x.report.more = { a: 1 }; }).record;
  assert.ok(odd.report.score === null && odd.report.label.length === 60 && !('extra' in odd) && !('more' in odd.report));
});

test('restoring keeps the longer copy and never joins two that part ways', () => {
  const rep = verify({ dates: back, returns: backR }, { trials: 2 }), rec = register(rep, backR, { today: back.at(-1) });
  const five = append(rec, live.slice(0, 5)).record, nine = append(rec, live.slice(0, 9)).record, other = append(rec, live.slice(0, 7).map((x) => ({ ...x, r: x.r + 0.001 }))).record;
  const state = (a, b) => { const m = mergeRecord(a, b); return [m.state, m.record]; };
  assert.deepEqual(state(undefined, five), ['new', five]); assert.deepEqual(state(five, nine), ['longer', nine]); assert.deepEqual(state(nine, five), ['older', nine]);
  assert.deepEqual(state(five, five), ['same', five]); assert.deepEqual(state(five, other), ['split', five]); assert.deepEqual(state(rec, five), ['longer', five]);
});

test('band: how rare a shortfall is depends on its size', () => {
  const weekdays = Array.from({ length: 1100 }, (_, i) => new Date(Date.UTC(2020, 0, 1 + i))).filter((d) => d.getUTCDay() % 6).map((d) => d.toISOString().slice(0, 10));
  const n = 60, m = 700, mean = 0.0005, sd = 0.01, reach = sd * Math.sqrt(n * (1 + n / m));
  const at = (z) => band({ report: { holdoutStart: weekdays[0], to: weekdays[m - 1] }, periodsPerYear: 252, expected: { mean, sd }, rows: weekdays.slice(m, m + n).map((date) => ({ date, r: mean + (z * reach) / n })) });
  assert.equal(at(-1).oneIn, null); assert.equal(at(2).oneIn, null);
  for (const [z, want] of [[-1.7, 20], [-2.33, 100], [-2.9, 500], [-3.05, 500], [-3.2, Infinity], [-9, Infinity], [-60, Infinity]]) assert.equal(at(z).oneIn, want, `z ${z}`);
});

test('sameStrategy: a record saved under an older report id is still recognised, and other claims are not', () => {
  const rec = { name: 'x', periodsPerYear: 252, expected: { mean: 0.001, sd: 0.01 }, report: { id: 'cv-new', from: 'a', to: 'b', holdoutStart: 'h', trials: 3 }, rows: [] };
  const old = JSON.parse(JSON.stringify({ ...rec, lastDate: 'later', rows: [{ date: 'c', r: 0.01 }], report: { ...rec.report, id: 'cv-old' } }));
  assert.ok(sameStrategy(old, rec));
  assert.ok(!sameStrategy({ ...old, report: { ...old.report, trials: 50 } }, rec)); assert.ok(!sameStrategy({ ...old, name: 'y' }, rec)); assert.ok(!sameStrategy({ ...old, expected: { mean: 0.002, sd: 0.01 } }, rec));
});

test('an account in bitcoin keeps its balance: live returns are the same whatever the unit', () => {
  const rnd = lcg(9), pct = D.slice(0, 400).map(() => 0.0004 + 0.006 * gauss(rnd)), live = (acct) => {
    const csv = 'close time,profit\n' + pct.slice(0, 300).map((x, i) => `${D[i]},${(x * acct).toFixed(10)}`).join('\n'), size = { accountSize: acct };
    let rec = register(verify({ csv }, size), parseReturnsCsv(csv, size).strategy.r, { name: 't', today: D[299] });
    for (let k = 300; k < 400; k += 5) { const x = tradesToLive(rec, D.slice(k, k + 5).map((d, i) => ({ d, pnl: pct[k + i] * acct }))); rec = { ...append(rec, x.rows).record, balance: x.to }; }
    return rec.rows.reduce((s, r) => s + r.r, 0);
  };
  const want = live(100000); assert.ok(Math.abs(want) > 0.001);
  for (const acct of [1.2345, 0.05, 0.004]) assert.ok(Math.abs(live(acct) - want) < 1e-4, `${acct}: ${live(acct)} is not ${want}`);
});
