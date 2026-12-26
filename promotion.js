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
// At a review, a challenger qualifies only if all of these hold, on the days it and the champion were both live:
//   1. at least `minDays` common days;
//   2. its Sharpe beats the champion's: one-sided paired stationary block bootstrap of the Sharpe difference, with
//      Holm's correction across every challenger tested at that review, below α_k;
//   3. its worst drawdown is at most `maxExtraDrawdown` (5 points) worse than the champion's on the same days;
//   4. Compass Verify does not call its own forward record "Data problem" or "Likely overfit" (when a verdict is given).
// Benchmarks, ablations (books that remove a part to measure it) and books allowed to borrow (maxGross > 1) are
// never candidates: replacing the champion with them would change what Compass is, not how well it does it.
// Pure: no DOM, no network, no clock. Deterministic (seeded bootstrap).
import { holm, pairedSharpeTest } from './league.js';
import { isGap } from './paper-book.js';

export const PROMOTION_RULE = Object.freeze({ version: 'promote-2', declared: '2026-12-25', reviewEvery: 252, minDays: 252, alpha: 0.05, maxExtraDrawdown: 0.05, block: 20, B: 2000, seed: 7 });

const YEAR = 252;
const mean = (x) => x.reduce((s, v) => s + v, 0) / (x.length || 1);
const sharpe = (r) => { const m = mean(r), v = r.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, r.length - 1); return v > 0 ? (m / Math.sqrt(v)) * Math.sqrt(YEAR) : 0; };
const maxDD = (r) => { let e = 1, pk = 1, dd = 0; for (const x of r) { e *= 1 + x; pk = Math.max(pk, e); dd = Math.max(dd, 1 - e / pk); } return dd; };

/** Which books may ever replace the champion (see the header). */
export function isCandidate(id, def) {
  if (id === 'champion' || !def || def.kind !== 'trend') return false;
  if (/^Ablation/i.test(def.label || '')) return false;
  return !((def.opt?.maxGross ?? 1) > 1);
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
  for (const [id, def] of Object.entries(record.books || {})) {
    if (!isCandidate(id, def)) continue;
    const a = [], b = [], allA = [], allB = [];
    for (let i = 1; i < E.length; i++) {
      const c = E[i].books?.[id], cp = E[i - 1].books?.[id], h = E[i].books?.champion, hp = E[i - 1].books?.champion;
      if (c && cp && h && hp) { allA.push(c.ret); allB.push(h.ret); if (!isGap(E[i])) { a.push(c.ret); b.push(h.ret); } }
    }
    const row = { id, days: a.length, sharpe: sharpe(a), champSharpe: sharpe(b), maxDD: maxDD(allA), champMaxDD: maxDD(allB), verdict: verdicts[id] ?? null };
    if (a.length < rule.minDays) { rows.push({ ...row, tested: false, why: `${a.length} common days; needs ${rule.minDays}` }); continue; }
    const t = pairedSharpeTest([{ a, b }], { B: rule.B, block: rule.block, seed: rule.seed });
    rows.push({ ...row, tested: true, diff: row.sharpe - row.champSharpe, p: t.p });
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
