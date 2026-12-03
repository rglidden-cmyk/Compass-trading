import test from 'node:test';
import assert from 'node:assert/strict';
import { verify } from '../verify.js';
import { register, append, checkChain, band } from '../track.js';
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

test('only successful reports can be registered; today must be a date', () => {
  assert.throws(() => register({ ok: false }, [], { today: '2020-01-01' }));
  const rep = verify({ dates: back, returns: backR }, {});
  assert.throws(() => register(rep, backR, { today: 'yesterday' }));
});
