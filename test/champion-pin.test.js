// The frozen champion, and every book already in the paper record, must keep giving exactly the same output. A book's
// meaning is fixed the day it starts: if the engine's output for its settings changes, the record no longer measures
// what was registered. This test runs every trend book on fixed synthetic prices and compares a fingerprint of the
// result with the one recorded when the book was added.
//
// If this fails after an engine change: the change altered an existing book. Put the new behaviour behind a new
// option that is off by default, and register a new book for it, rather than updating these fingerprints. Update a
// fingerprint only for a book that has not started yet, and say so in the commit.
// Synthetic data, so nothing here is evidence about markets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { trendPortfolio } from '../portfolio-trend.js';
import { earlyBooks, lateBooks } from '../scripts/_books.mjs';
import { trending, randomWalk } from './helpers/synthetic.js';

const runs = JSON.parse(readFileSync(new URL('../research/holdouts.json', import.meta.url), 'utf8')).runs;
const judged = runs.find((r) => r.type === 'portfolio' && !r.forced);
const champ = { volTarget: judged.volTarget, xsTilt: judged.xsTilt ?? 0 };

// Six trending funds of different rhythms and one random walk that starts later, so clustering, late starts and the
// overlay are all exercised. A seventh, flat-yield series stands in for a T-bill fund.
const series = {};
for (let k = 0; k < 6; k++) series[`A${k}`] = trending(2600, { seed: 10 + k, period: 380 + 60 * k, amp: 0.3 });
series.R = randomWalk(2000, { seed: 99 }).map((b, i) => ({ ...b, t: series.A0[i + 600].t }));
// A fund that falls 7% in a day every 97 days (fat tails), so the expected-shortfall overlay has something to catch.
let jump = 1;
series.J = trending(2600, { seed: 31, period: 300, amp: 0.4 }).map((b, i) => {
  if (i % 97 === 50) jump *= 0.93;
  return { ...b, o: b.o * jump, h: b.h * jump, l: b.l * jump, c: b.c * jump };
});
const cash = series.A0.map((b, i) => ({ ...b, o: 100 * 1.0001 ** i, h: 100 * 1.0001 ** i, l: 100 * 1.0001 ** i, c: 100 * 1.0001 ** i }));

/** Fingerprint of everything a book's record depends on. 12 significant digits absorbs last-bit float noise. */
function fingerprint(r) {
  const n = (x) => (typeof x === 'number' ? Number(x.toPrecision(12)) : x);
  const w = r.weights.map((o) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, n(v)])) : o));
  const m = Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [k, n(v)]));
  return createHash('sha256').update(JSON.stringify([r.curve.map(n), w, r.start, n(r.turnoverPerYear), m])).digest('hex').slice(0, 16);
}

// Do not edit to make a failing test pass (see the top of this file). Recorded 2026-12-07; the 17 books that existed
// before then were checked to give these same fingerprints on the code of 2026-12-06 (commit fa52ce9).
const PINNED = {
  champion: '3283ba8b93e10354',
  'xs-tilt': '5f91168c5c840f9b',
  'vol-12': 'dc097a21ca512e89',
  'slow-only': '56532defaf2110b0',
  weekly: '92ab201af1cc0fdd',
  'no-overlay': '871dfa5f860cc3fc',
  aggressive: '72b37849a0cbc8eb',
  kalman: 'fabeed040d1dc210',
  erc: '3abb28b69d51285e',
  'es-overlay': '6e237d9a1d00d0c8',
  barbell: '1129b02597257f57',
  'linear-trend': 'e599f8ad8efdfbaf',
  'yang-zhang': '759c4215574af4fe',
  regime: '05cc2617ebaced50',
  'tbill-cash': '4e3dff00763a532b',
  'core-satellite': '1618f1943686f1c7',
  advanced: 'b76ff37746cfbdd7',
  tranched: 'fecb1d62fb91c4ef', // added 2026-12-07 (A-001)
  'partial-trade': '25bcc262d769b466', // added 2026-12-10 (A-004)
  'equal-rules': '09e5e916ecb93a99', // added 2026-12-10 (A-005)
  'equal-partial': '4b2fefcbac874f6f', // added 2026-12-13 (A-006)
  'dd-brake': '3283ba8b93e10354', // added 2026-12-25 (A-009); the champion's own, since nothing here falls 10%: test/challenger-options.test.js covers the brake
};

test('champion and every registered trend book give the same output as when they were registered', () => {
  const books = { ...earlyBooks(champ, judged), ...lateBooks(champ) };
  const got = {};
  for (const [id, b] of Object.entries(books)) {
    if (b.kind !== 'trend') continue;
    got[id] = fingerprint(trendPortfolio(series, { ...b.opt, ...(b.cash ? { cash } : {}) })); // as npm run explore does
  }
  if (process.env.PRINT_PINS) console.log(JSON.stringify(got, null, 2));
  for (const [id, fp] of Object.entries(PINNED)) assert.equal(got[id], fp, `${id}: output changed`);
  assert.deepEqual(Object.keys(got).sort(), Object.keys(PINNED).sort(), 'every trend book needs a recorded fingerprint');
});
