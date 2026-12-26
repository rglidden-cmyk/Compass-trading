import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../promotion.js';

const { PROMOTION_RULE, promotionReview, reviewPoint, isCandidate } = P;
import { lcg, gauss } from './helpers/synthetic.js';

const trend = (label = 'Challenger: x', opt = {}) => ({ label, kind: 'trend', opt });

/** A paper record of `days` booked days. books: { id: { def, ret(i, champRet) } }; the champion's returns are seeded noise. */
function record(days, books, { seed = 3, dip = null } = {}) {
  const r = lcg(seed), champ = [];
  for (let i = 0; i <= days; i++) champ.push(i === 0 ? 0 : dip && i >= dip[0] && i < dip[1] ? -0.005 : 0.0002 + 0.006 * gauss(r));
  const defs = { champion: trend('Champion'), ...Object.fromEntries(Object.entries(books).map(([id, b]) => [id, b.def])) };
  const entries = champ.map((c, i) => ({
    date: `d${String(i).padStart(4, '0')}`,
    books: { champion: { ret: c }, ...Object.fromEntries(Object.entries(books).map(([id, b]) => [id, { ret: i === 0 ? 0 : b.ret(i, c) }])) },
  }));
  return { books: defs, entries };
}

test('promotion: reviews are once a trading year, each with a smaller share of the error budget', () => {
  assert.deepEqual(reviewPoint(0), { review: 0, cutDays: 0, alpha: null, nextAt: 252 });
  assert.equal(reviewPoint(251).review, 0);
  assert.deepEqual(reviewPoint(252), { review: 1, cutDays: 252, alpha: 0.025, nextAt: 504 });
  assert.equal(reviewPoint(600).alpha, 0.0125);
  // Across every review ever made, the budget never exceeds α.
  let spent = 0; for (let k = 1; k < 60; k++) spent += reviewPoint(252 * k).alpha;
  assert.ok(spent <= PROMOTION_RULE.alpha);
});

test('promotion: no review before a year of forward days', () => {
  const rec = record(200, { better: { def: trend(), ret: (i, c) => c + 0.002 } });
  const out = promotionReview(rec);
  assert.equal(out.review, 0); assert.equal(out.promote, null); assert.match(out.reason, /No review yet/);
});

test('promotion: a clearly better challenger qualifies; a copy of the champion does not', () => {
  const rec = record(260, { better: { def: trend(), ret: (i, c) => c + 0.0015 }, same: { def: trend(), ret: (i, c) => c } });
  const out = promotionReview(rec);
  assert.equal(out.review, 1); assert.equal(out.promote, 'better');
  const same = out.rows.find((x) => x.id === 'same');
  assert.equal(same.qualifies, false);
  assert.equal(out.rows.find((x) => x.id === 'better').days, 252, 'review 1 only sees the first 252 days');
});

test('promotion: a review gives the same answer however long after its cut it is run', () => {
  // The challenger is only better after day 252: review 1 must not see it, whenever it runs.
  const books = { late: { def: trend(), ret: (i, c) => (i > 252 ? c + 0.004 : c - 0.0001) } };
  const at252 = promotionReview(record(252, books)), at500 = promotionReview(record(500, books));
  assert.deepEqual(at500.rows, at252.rows); assert.equal(at500.promote, null);
  assert.equal(promotionReview(record(504, books)).review, 2);
});

test('promotion: the drawdown guard and the Compass Verify verdict can each block a challenger', () => {
  // Three times the champion's moves plus a steady extra return: a higher Sharpe, but a far deeper fall in the dip.
  const books = { geared: { def: trend(), ret: (i, c) => 3 * c + 0.002 } };
  const out = promotionReview(record(260, books, { dip: [100, 125] }));
  const g = out.rows.find((x) => x.id === 'geared');
  assert.ok(g.sharpe > g.champSharpe && g.maxDD > g.champMaxDD + 0.05);
  assert.equal(g.qualifies, false); assert.match(g.why, /drawdown/);
  const v = promotionReview(record(260, { better: { def: trend(), ret: (i, c) => c + 0.0015 } }), { verdicts: { better: 'Likely overfit' } });
  assert.equal(v.promote, null); assert.match(v.rows[0].why, /Likely overfit/);
});

test('promotion: benchmarks, ablations and books allowed to borrow are never candidates', () => {
  assert.equal(isCandidate('champion', trend()), false);
  assert.equal(isCandidate('spy', { kind: 'fixed', label: 'Benchmark: SPY' }), false);
  assert.equal(isCandidate('no-overlay', trend('Ablation: without the risk overlay')), false);
  assert.equal(isCandidate('aggressive', trend('Aggressive', { maxGross: 2 })), false);
  assert.equal(isCandidate('tranched', trend('Challenger: tranched', { tranches: 4 })), true);
  const out = promotionReview(record(260, { aggressive: { def: trend('Aggressive', { maxGross: 2 }), ret: (i, c) => c + 0.01 } }));
  assert.equal(out.rows.length, 0); assert.equal(out.promote, null);
});

test('promotion: Holm correction across challengers; the strongest qualifying one is named', () => {
  const books = { a: { def: trend(), ret: (i, c) => c + 0.0010 }, b: { def: trend(), ret: (i, c) => c + 0.0016 } };
  const out = promotionReview(record(260, books));
  for (const r of out.rows) assert.ok(r.pHolm >= r.p);
  assert.equal(out.promote, 'b');
});

/** Replace entry k by one that covers `days` trading days. */
const gapAt = (rec, k, days, rets) => { rec.entries[k].days = days; for (const [id, ret] of Object.entries(rets)) rec.entries[k].books[id].ret = ret; return rec; };

test('promotion: an entry covering several days is not a daily return, but its fall still counts', () => {
  const mk = () => record(260, { x: { def: trend(), ret: (i, c) => c + 0.0002 } });
  const plain = promotionReview(gapAt(mk(), 1, 15, { x: 0, champion: 0 })).rows[0];
  const lucky = promotionReview(gapAt(mk(), 1, 15, { x: 0.12, champion: 0 })).rows[0];
  assert.equal(lucky.days, 252, 'the review still has a full year of single days');
  assert.deepEqual([lucky.sharpe, lucky.champSharpe, lucky.p], [plain.sharpe, plain.champSharpe, plain.p], 'a jump over the gap changes neither Sharpe nor the test');
  const fell = promotionReview(gapAt(mk(), 1, 15, { x: -0.3, champion: 0 })).rows[0];
  assert.equal(fell.sharpe, plain.sharpe); assert.ok(fell.maxDD >= 0.3); assert.match(fell.why, /drawdown/);
});

test('promotion: the year is counted in single days, so a gap moves the review later and never leaves it short', () => {
  const books = { better: { def: trend(), ret: (i, c) => c + 0.0015 } };
  assert.equal(promotionReview(gapAt(record(252, books), 10, 4, {})).review, 0);
  const out = promotionReview(gapAt(record(253, books), 10, 4, {}));
  assert.equal(out.review, 1); assert.equal(out.rows[0].tested, true); assert.equal(out.cutDate, 'd0253');
});

test('promotion: an outstanding challenger can still qualify at a late review with many rivals', () => {
  // 27 challengers is what three years of quarterly retrains lead to. With a fixed 2,000 draws the smallest corrected
  // p-value was 27/2001 = 0.0135, above the third review's 0.00625, so no result could ever have qualified.
  const r = lcg(11), rivals = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`r${i}`, { def: trend(), ret: (_i, c) => c + 0.002 * gauss(r) }]));
  const out = promotionReview(record(756, { star: { def: trend(), ret: (i, c) => c + 0.0015 }, ...rivals }));
  assert.equal(out.review, 3); assert.equal(out.rows.length, 27); assert.equal(out.promote, 'star');
});

test("promotion: Student's t tail matches published tables", () => {
  for (const [t, df, p] of [[1.796, 11, 0.05], [2.718, 11, 0.01], [4.025, 11, 0.001], [2.0301, 35, 0.025], [2.4377, 35, 0.01], [1.6449, 1e6, 0.05]]) assert.ok(Math.abs(P.tTail(t, df) / p - 1) < 0.003, `t ${t} df ${df}`);
  assert.equal(P.tTail(0, 5), 0.5); assert.ok(Math.abs(P.tTail(-1.796, 11) - 0.95) < 1e-3);
  assert.ok(P.tTail(12, 119) > 0 && P.tTail(12, 119) < 1e-20, 'no floor on small p-values');
});

test('promotion: with challengers no better than the champion, the first review stays within its error budget', () => {
  // 19 challengers, one year, fat-tailed days. The bootstrap used before promote-3 failed this: about 8% instead of 2.5%.
  const r = lcg(21), { alpha } = reviewPoint(252), runs = 1500, m = 19;
  let wrong = 0;
  for (let k = 0; k < runs; k++) {
    const champ = [], X = Array.from({ length: m }, () => []);
    for (let i = 0; i < 252; i++) { const s = 0.004 * Math.exp(0.5 * gauss(r)), z = gauss(r); champ.push(0.0001 + s * z); for (const x of X) x.push(0.0001 + s * (0.9 * z + 0.436 * gauss(r))); }
    if (X.some((x) => P.leadTest(x, champ).p * m < alpha)) wrong++;
  }
  assert.ok(wrong / runs < 0.035, `${wrong} of ${runs}`); // 2.5% plus 2.5 standard errors
});

test('promotion: interest on idle cash is not skill', () => {
  const champOpt = { volTarget: 0.1, xsTilt: 0 }, r = lcg(4), rate = 0.035 / 252;
  const bills = { def: { ...trend('Champion with idle cash in T-bills', { ...champOpt }), cash: 'BIL' }, ret: (i, c) => c + (0.2 + 0.1 * gauss(r)) * rate };
  const core = (lift) => ({ def: { ...trend('Challenger: core', { ...champOpt, core: 0.5 }), cash: 'BIL' }, ret: (i, c) => c + 0.2 * rate + lift + 0.0003 * gauss(r) });
  const run = (books) => { const rec = record(260, books); rec.books.champion.opt = champOpt; return promotionReview(rec); };
  // The champion plus interest beat the champion almost every day, so the test called it proven. It is not a candidate.
  const only = run({ 'tbill-cash': bills });
  assert.equal(only.promote, null); assert.equal(only.rows.length, 0);
  // Another book that earns interest is compared with the champion that earns it too, not with the one at 0%.
  const same = run({ 'tbill-cash': bills, core: core(0) }), better = run({ 'tbill-cash': bills, core: core(0.0015) });
  assert.equal(same.rows[0].against, 'tbill-cash'); assert.equal(same.promote, null, same.rows[0].why);
  assert.equal(better.promote, 'core');
  // Without that yardstick there is no fair comparison, so there is none.
  assert.equal(run({ core: core(0.0015) }).rows.length, 0);
});

test('promotion: in the real list of books, only the interest-earning ones are compared with the T-bill champion', async () => {
  const { earlyBooks, lateBooks } = await import('../scripts/_books.mjs'), champ = { volTarget: 0.1, xsTilt: 0 };
  const books = { ...earlyBooks(champ, {}), ...lateBooks(champ, { withCarry: true }) }, vs = {};
  for (const id of Object.keys(books)) { const y = P.yardstick(id, books); if (y !== 'champion') vs[id] = y; }
  assert.deepEqual(vs, { champion: null, 'no-overlay': null, aggressive: null, '60-40': null, spy: null, 'tbill-cash': null, 'core-satellite': 'tbill-cash' });
});
