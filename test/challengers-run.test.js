// `npm run challengers` (A-007 to A-009) is meant to run once, when a data key arrives. It must say what is wrong and
// write nothing unless every fund's training-era history loaded. Simulated prices throughout (test/helpers/sandbox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sandbox } from './helpers/sandbox.mjs';

const OUT = 'research/challengers.json';
const run = (s, opts) => s.run('scripts/challengers.mjs', ['--write'], opts);

test('without a key, or with a rejected or partial download, it fails clearly and writes nothing', (t) => {
  const s = sandbox(t), before = s.read(OUT);
  for (const [opts, says] of [
    [{ env: { TIINGO_API_KEY: '' } }, /Add a free TIINGO_API_KEY/],
    [{ fake: { status: 401 } }, /Tiingo rejected the key/],
    [{ fake: { status: 429 } }, /rate limit/i],
    [{ fake: { missing: ['XLY'] } }, /Only 24 of 25 funds loaded/],
    // A fund whose prices stop early would be carried forward as a flat line for the rest of the study.
    [{ fake: { short: { TLT: '2022-06-30' } } }, /TLT.*2022-06-30/],
  ]) {
    const r = run(s, opts);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, says);
    assert.equal(s.read(OUT), before, 'nothing written');
  }
});

test('a complete download runs all three studies, reports the A-007 diagnostic before any return, and saves them', (t) => {
  const s = sandbox(t), r = run(s);
  assert.equal(r.code, 0, r.out);
  assert.ok(r.out.indexOf('A-007 diagnostic') >= 0 && r.out.indexOf('A-007 diagnostic') < r.out.indexOf('Sharpe'), 'pre-registered: before any return is read');
  const saved = JSON.parse(s.read(OUT));
  assert.deepEqual(Object.keys(saved.decisions), ['A-007', 'A-008', 'A-009']);
  assert.equal(saved.funds, 25);
  assert.equal(saved.expectations.length, 7);
});
