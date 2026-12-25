// `npm run challengers` (A-007 to A-009) is meant to run once, when a data key arrives. It must say what is wrong and
// write nothing unless every fund's training-era history loaded. Simulated prices throughout (test/helpers/sandbox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox } from './helpers/sandbox.mjs';

const OUT = 'research/challengers.json';
const TRIALS = 'research/trials.json';
const run = (s, opts, script = 'scripts/challengers.mjs') => s.run(script, ['--write'], opts);
/** The sandbox as it was before a study ran: its result and its tries are taken out again (the real ones are published). */
function before(t, out, ids) {
  const s = sandbox(t), tr = JSON.parse(s.read(TRIALS)), log = tr.log.filter((x) => !ids.some((id) => x.variant.startsWith(id)));
  tr.families.trendPortfolio -= tr.log.length - log.length; tr.log = log;
  rmSync(join(s.dir, out), { force: true }); writeFileSync(join(s.dir, TRIALS), JSON.stringify(tr, null, 2));
  return s;
}
const FIRST = ['A-007', 'A-008', 'A-009'];

test('without a key, or with a rejected or partial download, it fails clearly and writes nothing', (t) => {
  const s = before(t, OUT, FIRST), was = s.read(OUT), tries = s.read(TRIALS);
  for (const [opts, says] of [
    [{ env: { TIINGO_API_KEY: '' } }, /Add a free TIINGO_API_KEY/],
    [{ fake: { status: 401 } }, /Tiingo rejected the key/],
    [{ fake: { status: 429 } }, /rate limit/i],
    [{ fake: { missing: ['XLY'] } }, /Only 24 of 25 funds loaded/],
    // A fund whose prices stop early would be carried forward as a flat line for the rest of the study.
    [{ fake: { short: { TLT: '2022-06-30' } } }, /TLT.*2022-06-30/],
    // So would a feed that repeats one price, or leaves a hole, for two trading weeks.
    [{ fake: { frozen: { TLT: ['2019-03-04', 10] } } }, /TLT at one price for 10 trading days from 2019-03-04/],
    [{ fake: { gap: { GLD: ['2019-03-04', 15] } } }, /GLD at one price for 16 trading days from 2019-03-01/],
  ]) {
    const r = run(s, opts);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, says);
    assert.equal(s.read(OUT), was, 'nothing written');
    assert.equal(s.read(TRIALS), tries, 'no try counted');
  }
});

test('a complete download runs all three studies, reports the A-007 diagnostic before any return, and saves them', (t) => {
  const s = before(t, OUT, FIRST), was = JSON.parse(s.read(TRIALS));
  // A price repeated on a few days is ordinary for a quiet fund, so nine in a row is still accepted.
  const r = run(s, { fake: { frozen: { TLT: ['2019-03-04', 9] } } });
  assert.equal(r.code, 0, r.out);
  assert.ok(r.out.indexOf('A-007 diagnostic') >= 0 && r.out.indexOf('A-007 diagnostic') < r.out.indexOf('Sharpe'), 'pre-registered: before any return is read');
  const saved = JSON.parse(s.read(OUT));
  assert.deepEqual(Object.keys(saved.decisions), ['A-007', 'A-008', 'A-009']);
  assert.equal(saved.funds, 25);
  assert.equal(saved.expectations.length, 7);

  // The three tries the entries say they add are counted, once, and the first result is never written over.
  const now = JSON.parse(s.read(TRIALS));
  assert.equal(now.families.trendPortfolio, was.families.trendPortfolio + 3);
  assert.deepEqual(now.log.slice(0, was.log.length), was.log, 'earlier tries untouched');
  assert.deepEqual(now.log.slice(was.log.length).map((x) => x.variant), ['A-007 cluster-fix', 'A-008 vol-buffer', 'A-009 dd-brake']);
  const first = [s.read(OUT), s.read(TRIALS)];
  const again = run(s);
  assert.equal(again.code, 2, again.out);
  assert.match(again.out, /research\/challengers\.json already holds a result/);
  assert.doesNotMatch(again.out, /Sharpe/, 'refused before anything is run');
  assert.deepEqual([s.read(OUT), s.read(TRIALS)], first);
});

test('`npm run quantum` (A-010 to A-012): refuses partial data, and never writes over its published result', (t) => {
  const Q = 'research/quantum.json', script = 'scripts/quantum.mjs', s = before(t, Q, ['A-010', 'A-011', 'A-012']), tries = s.read(TRIALS);
  for (const [opts, says] of [[{ env: { TIINGO_API_KEY: '' } }, /Add a free TIINGO_API_KEY/], [{ fake: { missing: ['XLY'] } }, /Only 24 of 25 funds loaded/], [{ fake: { short: { TLT: '2022-06-30' } } }, /TLT/], [{ fake: { frozen: { TLT: ['2019-03-04', 10] } } }, /Stale prices \(TLT/]]) {
    const r = run(s, opts, script);
    assert.equal(r.code, 2, r.out); assert.match(r.out, says);
    assert.equal(s.read(Q), null); assert.equal(s.read(TRIALS), tries);
  }
  const done = sandbox(t), saved = done.read(Q), r = run(done, {}, script);
  assert.equal(r.code, 2, r.out); assert.match(r.out, /already holds a result/); assert.equal(done.read(Q), saved);
});

test('the published A-007 to A-012 results agree with the books that were registered', async (t) => {
  const s = sandbox(t), { lateBooks } = await import('../scripts/_books.mjs'), books = lateBooks({ volTarget: 0.1, xsTilt: 0 });
  const c = JSON.parse(s.read(OUT)).decisions, q = JSON.parse(s.read('research/quantum.json')).decisions, tr = JSON.parse(s.read(TRIALS));
  for (const [exp, id] of [['A-007', 'cluster-fix'], ['A-008', 'vol-buffer'], ['A-009', 'dd-brake']]) assert.equal(!!books[id], c[exp].register, id);
  for (const d of Object.values(q)) assert.equal(!!books[d.id], d.register, d.id);
  for (const exp of ['A-007', 'A-008', 'A-009', 'A-010', 'A-011', 'A-012']) assert.equal(tr.log.filter((x) => x.variant.startsWith(exp)).length, 1, `${exp} is counted once`);
});
