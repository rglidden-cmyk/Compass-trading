// The paper record must never be booked on missing data, and a failed run must say what to fix. Simulated prices in a
// throwaway copy of the repository (test/helpers/sandbox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox } from './helpers/sandbox.mjs';

const REC = 'research/paper.json', TRIALS = 'research/trials.json';

/** A record with a T-bill book, last booked a week before the stand-in's latest day (2026-12-18). */
function seed(s) {
  const champion = { label: 'c', kind: 'trend', opt: { volTarget: 0.1 } };
  const books = { champion, 'tbill-cash': { ...champion, cash: 'BIL' } };
  const flat = { ret: 0, equity: 1, weights: {} };
  writeFileSync(join(s.dir, REC), JSON.stringify({ version: 'paper-2', started: '2026-12-03', dataFrom: '2016-12-05', genesis: 'g', champion: champion.opt, books, entries: [{ date: '2026-12-11', books: { champion: flat, 'tbill-cash': flat }, hash: 'h' }] }));
  return [s.read(REC), s.read(TRIALS)];
}

test('rejected keys: the daily run and the retrain say retrying will not help, and change nothing', (t) => {
  const s = sandbox(t), [rec, trials] = seed(s);
  for (const args of [[], ['--retrain']]) {
    const r = s.run('scripts/paper.mjs', args, { fake: { status: 401 }, env: { GITHUB_ACTIONS: 'true' } });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /::error title=Paper record stuck::Alpaca rejected the keys/);
    assert.match(r.out, /since 2026-12-11/);
    assert.doesNotMatch(r.out, /TypeError/);
    assert.deepEqual([s.read(REC), s.read(TRIALS)], [rec, trials]);
  }
});

test('rejected keys fail the nightly run, but not every retry and live look; any other problem still fails a retry', (t) => {
  const s = sandbox(t), [rec, trials] = seed(s), env = { GITHUB_ACTIONS: 'true' };
  for (const [args, extra] of [[['--live'], {}], [[], { PAPER_RETRY: '1' }]]) {
    const r = s.run('scripts/paper.mjs', args, { fake: { status: 401 }, env: { ...env, ...extra } });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /::notice title=Paper record stuck::Alpaca rejected the keys/);
  }
  assert.equal(s.run('scripts/paper.mjs', [], { fake: { missing: ['XLY'] }, env: { ...env, PAPER_RETRY: '1' } }).code, 2);
  assert.deepEqual([s.read(REC), s.read(TRIALS)], [rec, trials]);
});

test('a retry after the day is booked adds nothing', (t) => {
  const s = sandbox(t); seed(s);
  assert.equal(s.run('scripts/paper.mjs').code, 0);
  const booked = s.read(REC), r = s.run('scripts/paper.mjs', [], { env: { PAPER_RETRY: '1' } });
  assert.equal(r.code, 0, r.out); assert.match(r.out, /Already up to date/); assert.equal(s.read(REC), booked);
});

test('a retrain on a partial universe is refused: it would register a book and count tries for good', (t) => {
  const s = sandbox(t), [rec, trials] = seed(s);
  const r = s.run('scripts/paper.mjs', ['--retrain'], { fake: { missing: ['XLY'] } });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /24 of 25/);
  assert.deepEqual([s.read(REC), s.read(TRIALS)], [rec, trials]);
});

test('a T-bill book is not booked when the T-bill fund failed to load (its cash would earn 0% for good)', (t) => {
  const s = sandbox(t), [rec] = seed(s);
  for (const fake of [{ missing: ['BIL'] }, { short: { BIL: '2026-12-16' } }]) {
    const r = s.run('scripts/paper.mjs', [], { fake });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /BIL/);
    assert.equal(s.read(REC), rec);
  }
});

test('one fund without the latest price: nothing is booked or retrained, whichever fund it is', (t) => {
  const s = sandbox(t), [rec, trials] = seed(s), first = JSON.parse(s.read('research/universe.json')).symbols[0], id = first.symbol ?? first;
  for (const [sym, args] of [['XLE', []], [id, []], ['XLE', ['--retrain']]]) {
    const r = s.run('scripts/paper.mjs', args, { fake: { short: { [sym]: '2026-12-16' } } });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, new RegExp(`1 of 25 funds have no price for 2026-12-18 \\(${sym}: last 2026-12-16\\)`));
    assert.deepEqual([s.read(REC), s.read(TRIALS)], [rec, trials]);
  }
});

test('after a gap, the booked entry says how many trading days it covers', (t) => {
  const s = sandbox(t); seed(s);
  const r = s.run('scripts/paper.mjs');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /covers 5 trading days/);
  const { entries } = JSON.parse(s.read(REC));
  assert.equal(entries.length, 2);
  assert.equal(entries[1].days, 5, 'the entry itself says so, so no one reads it as one day');
});

test('until 16:15 in New York the day is not over: neither booking nor a retrain uses its unfinished price', (t) => {
  for (const [args, now, day] of [[[], '2026-12-18T21:07:00Z', '2026-12-17'], [['--retrain'], '2026-12-18T21:07:00Z', '2026-12-17'], [['--retrain'], '2026-12-18T21:20:00Z', '2026-12-18']]) {
    const s = sandbox(t); seed(s);
    const r = s.run('scripts/paper.mjs', args, { fake: { now } });
    assert.equal(r.code, 0, r.out);
    const rec = JSON.parse(s.read(REC));
    assert.equal(args.length ? rec.books['retrain-2026q4'].since : rec.entries.at(-1).date, day, `${args} at ${now}`);
  }
});

test('the carry version keeps its weights when dividend data is missing for some funds', (t) => {
  const s = sandbox(t); seed(s);
  const rec = JSON.parse(s.read(REC)), held = { SPY: 0.2, TLT: 0.1 };
  rec.books.carry = { label: 'c', kind: 'trend', needsCarry: true, opt: { volTarget: 0.1 } };
  rec.entries[0].books.carry = { ret: 0, equity: 1, weights: held };
  writeFileSync(join(s.dir, REC), JSON.stringify(rec));
  const r = s.run('scripts/paper.mjs', [], { fake: { noCarry: ['HYG'] } });
  assert.equal(r.code, 0, r.out); assert.match(r.out, /carry: no carry data this run/);
  assert.deepEqual(JSON.parse(s.read(REC)).entries.at(-1).books.carry.weights, held);
});

// The published record as it stood when the keys stopped working: its start day only, so later bookings cannot change this test.
test('the published record restarts after the outage: one entry for the gap, then ordinary days, and the chain holds', (t) => {
  const s = sandbox(t), real = JSON.parse(s.read(REC)), first = { ...real, entries: real.entries.slice(0, 1) };
  writeFileSync(join(s.dir, REC), JSON.stringify(first));
  for (const [end, days] of [['2026-12-17', 10], ['2026-12-18', undefined]]) {
    const short = end === '2026-12-18' ? {} : Object.fromEntries([...JSON.parse(s.read('research/universe.json')).symbols.map((x) => x.symbol ?? x), 'BIL'].map((x) => [x, end]));
    const r = s.run('scripts/paper.mjs', [], { fake: { short } });
    assert.equal(r.code, 0, r.out);
    const rec = JSON.parse(s.read(REC)), e = rec.entries.at(-1);
    assert.deepEqual([e.date, e.days], [end, days]);
    assert.deepEqual(Object.keys(e.books).sort(), Object.keys(rec.books).sort(), 'every version is booked');
    assert.deepEqual(rec.entries[0], real.entries[0], 'the start day is untouched');
  }
  const c = s.run('scripts/paper.mjs', ['--check']);
  assert.equal(c.code, 0, c.out); assert.match(c.out, /Chain intact: 3 entries/); assert.match(c.out, /1 booked return day\)/);
});
