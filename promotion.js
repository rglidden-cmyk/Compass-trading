// The promotion rule: when may a challenger in the forward paper record replace the frozen champion?
// Declared on 2026-12-07, before the record had any forward days, so no result could have shaped it. See
// docs/RESEARCH_PROTOCOL.md. It only RECOMMENDS: changing the champion stays a person's decision, recorded in git.
//
// Reviews happen at fixed points, once every `reviewEvery` booked days (252 ≈ one trading year). Review k only looks
// at the first k × reviewEvery days, so running it again later in the same year gives the same answer: nobody can
// keep checking until luck produces a "yes". Each review spends a share of the error budget: α_k = α / 2^k, so across
// all reviews ever made the chance of promoting a challenger that is not really better stays under α.
//
// Amended on 2026-12-25 (promote-2), still before any forward day was booked: an entry that covers several trading days
// (the daily run was down) is not one day's return. It counts toward drawdowns, but not toward the days or the Sharpe.
//
// Amended on 2026-12-26 (promote-3), still before any forward day was booked: a new test of the Sharpe lead. The old block
// bootstrap was wrong both ways. On one year of simulated days it passed a challenger that was no better 8% of the time
// instead of 2.5%. And its 2,000 draws could not give a p-value small enough for the bar from about the third review on, so
// nothing could ever have qualified. The bar itself (α, α_k, Holm) is unchanged.
//
// Amended again on 2026-12-26 (promote-4), still before any forward day was booked: interest is not skill. The champion's idle
// cash earns 0%. The champion plus T-bill interest differs from it by a steady trickle, which the test calls proven in the
// first year. That book is no longer a candidate, and other books that earn interest are compared with it (yardstick).
//
// At a review, a challenger qualifies only if all of these hold, on the days it and the champion were both live:
//   1. at least `minDays` common days;
//   2. its Sharpe beats the champion's: one-sided paired t-test of the Sharpe difference on 21-day blocks (leadTest), with
//      Holm's correction across every challenger tested at that review, below α_k;
//   3. its worst drawdown is at most `maxExtraDrawdown` (5 points) worse than the champion's on the same days;
//   4. Compass Verify does not call its own forward record "Data problem" or "Likely overfit" (when a verdict is given).
// Benchmarks, ablations (books that remove a part to measure it), books allowed to borrow (maxGross > 1) and the champion
// plus interest are never candidates: replacing the champion with them would change what Compass is, not how well it does it.
// Pure: no DOM, no network, no clock. Deterministic.
import { holm } from './league.js';
import { isGap } from './paper-book.js';

export const PROMOTION_RULE = Object.freeze({ version: 'promote-4', declared: '2026-12-26', reviewEvery: 252, minDays: 252, alpha: 0.05, maxExtraDrawdown: 0.05, block: 21 });

const YEAR = 252;
const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
const sharpe = (r) => { const m = mean(r), v = r.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, r.length - 1); return v > 0 ? (m / Math.sqrt(v)) * Math.sqrt(YEAR) : 0; };
const maxDD = (r) => { let e = 1, pk = 1, dd = 0; for (const x of r) { e *= 1 + x; pk = Math.max(pk, e); dd = Math.max(dd, 1 - e / pk); } return dd; };

/** Upper tail P(T > t) of Student's t with `df` degrees of freedom (regularised incomplete beta, continued fraction). */
export function tTail(t, df) {
  if (!(t > 0)) return t < 0 ? 1 - tTail(-t, df) : 0.5;
  const x = df / (df + t * t), a = df / 2, b = 0.5;
  const lg = (z) => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953]; let y = z, q = 1.000000000190015; for (const v of c) q += v / ++y; const w = z + 5.5; return (z + 0.5) * Math.log(w) - w + Math.log((2.5066282746310005 * q) / z); };
  const cf = (p, q, v) => { // Lentz's method
    const tiny = 1e-300; let c = 1, d = 1 - ((p + q) * v) / (p + 1); d = 1 / (Math.abs(d) < tiny ? tiny : d); let h = d;
    for (let m = 1; m < 300; m++) {
      for (const e of [(m * (q - m) * v) / ((p + 2 * m - 1) * (p + 2 * m)), (-(p + m) * (p + q + m) * v) / ((p + 2 * m) * (p + 2 * m + 1))]) {
        d = 1 + e * d; d = 1 / (Math.abs(d) < tiny ? tiny : d); c = 1 + e / c; if (Math.abs(c) < tiny) c = tiny; h *= d * c;
      }
      if (Math.abs(d * c - 1) < 1e-14) break;
    }
    return h;
  };
  const front = Math.exp(lg(a + b) - lg(a) - lg(b) + a * Math.log(x) + b * Math.log(1 - x));
  return 0.5 * (x < (a + 1) / (a + b + 2) ? (front * cf(a, b, x)) / a : 1 - (front * cf(b, a, 1 - x)) / b);
}

/**
 * One-sided paired test that Sharpe(a) − Sharpe(b) > 0. Each day's contribution to the Sharpe difference (the delta method of
 * Jobson & Korkie 1981 and Ledoit & Wolf 2008) is averaged over blocks of `block` days, which absorbs dependence between
 * days, and the block averages get a Student t-test with (blocks − 1) degrees of freedom, so few blocks means a higher bar.
 * Returns { diff, p, blocks }.
 */
export function leadTest(a, b, { block = 21 } = {}) {
  const n = a.length, diff = sharpe(a) - sharpe(b), q = Math.floor(n / block);
  if (q < 3) return { diff, p: 1, blocks: q };
  const part = (r) => { const m = mean(r), s = Math.sqrt(r.reduce((t, x) => t + (x - m) ** 2, 0) / (n - 1)); return s > 0 ? r.map((x) => { const z = (x - m) / s; return z - (m / s / 2) * (z * z - 1); }) : r.map(() => 0); };
  const da = part(a), db = part(b), avg = new Array(q).fill(0), size = new Array(q).fill(0);
  for (let i = 0; i < n; i++) { const k = Math.min(q - 1, Math.floor((i * q) / n)); avg[k] += da[i] - db[i]; size[k]++; }
  const x = avg.map((v, k) => v / size[k]), m = mean(x), se = Math.sqrt(x.reduce((t, v) => t + (v - m) ** 2, 0) / (q - 1) / q) * Math.sqrt(YEAR);
  return { diff, p: se > 1e-12 ? tTail(diff / se, q - 1) : diff > 1e-9 ? 0 : 1, blocks: q };
}

/** Which books may ever replace the champion (see the header). */
export function isCandidate(id, def) {
  if (id === 'champion' || !def || def.kind !== 'trend') return false;
  if (/^Ablation/i.test(def.label || '')) return false;
  return !((def.opt?.maxGross ?? 1) > 1);
}

/**
 * The book a candidate is compared with, or null when it is not a candidate: the champion, or for a book whose idle cash
 * earns interest, the champion with the same interest. Without such a book in the record there is no fair comparison.
 */
export function yardstick(id, books) {
  const def = books[id];
  if (!isCandidate(id, def)) return null;
  if (!def.cash) return 'champion';
  const key = (opt) => JSON.stringify(Object.entries(opt ?? {}).sort()), champ = key(books.champion?.opt);
  const base = Object.keys(books).find((k) => books[k].kind === 'trend' && books[k].cash === def.cash && key(books[k].opt) === champ);
  return base && base !== id ? base : null;
}

/** Where a record of `days` booked days stands in the review schedule. */
export function reviewPoint(days, rule = PROMOTION_RULE) {
  const k = Math.floor(Math.max(0, days) / rule.reviewEvery);
  return { review: k, cutDays: k * rule.reviewEvery, alpha: k ? rule.alpha / 2 ** k : null, nextAt: (k + 1) * rule.reviewEvery };
}

/** The latest due review of a record and the entries it may read: up to its k × reviewEvery-th single-day entry. */
export function reviewCut(record, rule = PROMOTION_RULE) {
  const all = record?.entries ?? [], single = [];
  for (let i = 1; i < all.length; i++) if (!isGap(all[i])) single.push(i);
  const at = reviewPoint(single.length, rule);
  return { days: single.length, at, entries: at.review ? all.slice(0, single[at.cutDays - 1] + 1) : [] };
}

/**
 * Run the latest due review on a paper record ({ books, entries }, entries[0] = the start day).
 * verdicts: optional { id: 'Verified' | 'Likely overfit' | … } from Compass Verify on each book's own forward days.
 * Returns { rule, review, alpha, cutDate, nextAt, rows, promote, reason }.
 */
export function promotionReview(record, { verdicts = {}, rule = PROMOTION_RULE } = {}) {
  const { days, at, entries: E } = reviewCut(record, rule); // review k never sees days after its cut
  const base = { rule: rule.version, days, review: at.review, alpha: at.alpha, nextAt: at.nextAt, rows: [], promote: null };
  if (!at.review) return { ...base, cutDate: null, reason: `No review yet: the first is due after ${rule.reviewEvery} booked days (the record has ${days}).` };
  const rows = [];
  for (const id of Object.keys(record.books || {})) {
    const against = yardstick(id, record.books);
    if (!against) continue;
    const a = [], b = [], allA = [], allB = [];
    for (let i = 1; i < E.length; i++) {
      const c = E[i].books?.[id], cp = E[i - 1].books?.[id], h = E[i].books?.[against], hp = E[i - 1].books?.[against];
      if (c && cp && h && hp) { allA.push(c.ret); allB.push(h.ret); if (!isGap(E[i])) { a.push(c.ret); b.push(h.ret); } }
    }
    const row = { id, against, days: a.length, sharpe: sharpe(a), champSharpe: sharpe(b), maxDD: maxDD(allA), champMaxDD: maxDD(allB), verdict: verdicts[id] ?? null };
    if (a.length < rule.minDays) { rows.push({ ...row, tested: false, why: `${a.length} common days; needs ${rule.minDays}` }); continue; }
    rows.push({ ...row, tested: true, diff: row.sharpe - row.champSharpe, p: leadTest(a, b, { block: rule.block }).p });
  }
  const tested = rows.filter((r) => r.tested), adj = holm(tested.map((r) => r.p));
  tested.forEach((r, i) => {
    r.pHolm = adj[i];
    const fails = [];
    if (!(r.diff > 0 && r.pHolm < at.alpha)) fails.push(`Sharpe lead not significant (Holm p ${r.pHolm.toFixed(3)} vs α ${at.alpha.toFixed(4)})`);
    if (r.maxDD > r.champMaxDD + rule.maxExtraDrawdown) fails.push(`worst drawdown ${(r.maxDD * 100).toFixed(1)}% vs champion ${(r.champMaxDD * 100).toFixed(1)}%`);
    if (r.verdict === 'Data problem' || r.verdict === 'Likely overfit') fails.push(`Compass Verify: ${r.verdict}`);
    r.qualifies = !fails.length; r.why = fails.join('; ') || 'qualifies';
  });
  const winner = tested.filter((r) => r.qualifies).sort((x, y) => x.pHolm - y.pHolm || y.diff - x.diff)[0] ?? null;
  return {
    ...base, cutDate: E.at(-1)?.date ?? null, rows, promote: winner?.id ?? null,
    reason: winner ? `${winner.id} qualifies at review ${at.review}: a person decides whether to promote it.` : `Keep the champion: no challenger qualifies at review ${at.review}.`,
  };
}
