// Compass trading counsel: a quant read of one stock from its daily bars. Pure: no DOM, shared by the
// browser (ASK panel), the server (/api/ask grounds its answers in it) and the tests.
// Every figure uses only bars up to and including the latest close, so nothing here can peek ahead.
import { sma, rsi } from './core.js';
import { ema, atr, adx, realizedVol, compassVotes, STRATEGIES, backtest, splitTest, regimeAt, superVotes, metricsOf } from './strategies.js';
import { returnsOf } from './risk.js';
import { realityCheck } from './stats.js';
import { walkForward, features, predictBoth, explain, FEATURES } from './learn.js';
import { MODEL } from './model.js';
import { clamp, WEIGHTS, stanceFor, prepareCore, coreFactors, mlFactor, skillFromAuc, combine } from './factors.js';

export { WEIGHTS, stanceFor };

/** Small seeded RNG (mulberry32), for reproducible tests and random replay dates. */
export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shares so that hitting the stop loses riskPct of the account, capped so the position fits within maxPct of it. */
export function positionSize({ account, riskPct, entry, stop, maxPct = 100 }) {
  const perShare = Math.abs(entry - stop);
  if (!(perShare > 0) || !(entry > 0) || !(account > 0)) return { shares: 0, risk: 0, value: 0, capped: false };
  const risk = account * (riskPct / 100);
  let shares = Math.floor(risk / perShare);
  let capped = false;
  const cap = account * (maxPct / 100);
  if (shares * entry > cap) { shares = Math.floor(cap / entry); capped = true; }
  return { shares, risk: shares * perShare, value: shares * entry, capped, perShare };
}

/** Average result per trade, in units of the average loss when avgLoss = 1. */
export const expectancy = (winRate, avgWin, avgLoss) => winRate * avgWin - (1 - winRate) * avgLoss;

// Strategies the counsel polls. Buy-and-hold is the benchmark, not a vote; custom rules have no fixed meaning.
// The counsel's own score replays as a strategy; it is shown as a track record, not polled (it would vote for itself).
// Meta-strategies built from other strategies (superAdaptive) are left out of the poll so members aren't counted twice.
export const COUNSEL_STRATEGIES = Object.keys(STRATEGIES).filter((k) => k !== 'buyhold' && k !== 'custom' && k !== 'counselScore' && k !== 'superAdaptive' && k !== 'quantEnsemble' && k !== 'quantEnsemble31');

const last = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]; return null; };
const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);

/**
 * opt: { account = 100000, riskPct = 1, maxPositionPct = 20, atrStop = 2, rewardR = 2, strategies = true, ml = true, model = MODEL }
 * Returns null with fewer than 60 bars. Factors that need more history than exists are left out of the score.
 */
export function counsel(bars, opt = {}) {
  const o = { account: 100000, riskPct: 1, maxPositionPct: 20, atrStop: 2, rewardR: 2, strategies: true, ml: true, model: MODEL, volTarget: 0.3, track: true, ...opt };
  if (!Array.isArray(bars) || bars.length < 60) return null;
  const c = bars.map((b) => b.c);
  const n = c.length - 1;
  const px = c[n];

  const s50 = last(sma(c, 50)), s200 = c.length > 200 ? last(sma(c, 200)) : null;
  const e12 = ema(c, 12), e26 = ema(c, 26);
  const macdLine = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null));
  const sigLine = ema(macdLine.map((v) => v ?? 0), 9);
  const macdHist = macdLine[n] != null && sigLine[n] != null ? macdLine[n] - sigLine[n] : null;
  const rsi14 = last(rsi(c, 14));
  const atr14 = last(atr(bars, 14));
  const ad = adx(bars, 14);
  const adxNow = ad && ad.adx ? last(ad.adx) : null;
  const pdi = ad && ad.pdi ? last(ad.pdi) : null, mdi = ad && ad.mdi ? last(ad.mdi) : null;
  const vol20 = last(realizedVol(c, 20));
  const volLong = c.length > 253 ? last(realizedVol(c, 252)) : null;
  const mom = c.length > 252 ? c[n - 21] / c[n - 252] - 1 : null;
  const ret1M = pct(px, c[n - 21]), ret3M = c.length > 63 ? pct(px, c[n - 63]) : null;
  const yr = c.slice(-252);
  const hi52 = Math.max(...yr);
  let peak = yr[0], maxDD = 0;
  for (const v of yr) { peak = Math.max(peak, v); maxDD = Math.max(maxDD, 1 - v / peak); }
  const rets = yr.slice(1).map((v, i) => v / yr[i] - 1);
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length);

  const metrics = {
    price: px, sma50: s50, sma200: s200, vsSma200Pct: pct(px, s200), rsi14, macdHist, adx14: adxNow, plusDI: pdi, minusDI: mdi,
    atr14, atrPct: atr14 != null ? (atr14 / px) * 100 : null, vol20Pct: vol20 != null ? vol20 * 100 : null,
    volRatio: vol20 != null && volLong ? vol20 / volLong : null, mom12_1Pct: mom != null ? mom * 100 : null,
    ret1MPct: ret1M, ret3MPct: ret3M, offHigh52Pct: pct(px, hi52), maxDD1YPct: maxDD * 100,
    sharpe1Y: sd > 0 ? (mean / sd) * Math.sqrt(252) : 0,
  };

  const factors = coreFactors(prepareCore(bars), n);

  // Strategy poll: which classic rules are holding right now, weighted by whether they held up out of sample.
  let poll = null;
  if (o.strategies) {
    const rows = [];
    const excess = [];
    const n0 = bars.length - 1, v0 = Math.floor(n0 * 0.4), v1 = Math.floor(n0 * 0.7);
    for (const key of COUNSEL_STRATEGIES) {
      if (!o.ml && (key === 'ml' || key === 'superEnsemble')) continue;
      const st = STRATEGIES[key];
      if (bars.length <= st.warmup(st.params) + 30) continue;
      try {
        const r = backtest(bars, key);
        const lastTrade = r.trades.at(-1);
        const long = !!lastTrade && lastTrade.side === 'buy';
        const sp = splitTest(bars, r);
        const oosEdge = sp.outSample.strat && sp.outSample.bh ? sp.outSample.strat.totalPct - sp.outSample.bh.totalPct : null;
        const edge = r.metrics && r.bhMetrics ? r.metrics.totalPct - r.bhMetrics.totalPct : null;
        // Weighting window (40–70% of the history) ends where the "newest 30%" begins, so the poll is never
        // weighted on the same data it is then judged on.
        const vs = r.start < v1 - 60 ? metricsOf(bars, r.curve, Math.max(r.start, v0), v1, r.trades) : null;
        const vb = vs ? metricsOf(bars, r.bh, Math.max(r.start, v0), v1, []) : null;
        const valEdge = vs && vb ? vs.totalPct - vb.totalPct : null;
        rows.push({ key, name: st.name, long, totalPct: r.metrics?.totalPct ?? null, edgePct: edge, valEdgePct: valEdge, oosEdgePct: oosEdge, sharpe: r.metrics?.sharpe ?? null, maxDDPct: r.metrics?.maxDDPct ?? null });
        const rs = returnsOf(r.curve.slice(v1)), rb = returnsOf(r.bh.slice(v1));
        excess.push(rs.map((x, i) => x - rb[i]));
      } catch { /* a strategy that can't run on this history simply doesn't vote */ }
    }
    if (rows.length) {
      // A rule that lagged buy-and-hold in the weighting window (40–70%) still votes, at half weight.
      const w = (r) => (r.valEdgePct != null && r.valEdgePct > 0 ? 1 : 0.5);
      const tw = rows.reduce((a, r) => a + w(r), 0);
      const longShare = rows.reduce((a, r) => a + (r.long ? w(r) : 0), 0) / tw;
      // White's Reality Check on the newest 30%: is the best strategy's lead more than the luck of trying them all?
      const rc = excess.length > 1 ? realityCheck(excess, { B: 300 }) : null;
      poll = { rows, longCount: rows.filter((r) => r.long).length, total: rows.length, longShare, realityCheck: rc ? { ...rc, bestName: rows[rc.best]?.name } : null };
      factors.strategies = { score: clamp((longShare - 0.5) * 2), text: `${poll.longCount} of ${poll.total} classic strategies are holding it now (${Math.round(longShare * 100)}% after weighting by their record in an earlier window).` };
    }
  }

  // Machine learning: this stock's own walk-forward model, and the pooled model when one has been trained.
  let ml = null;
  if (o.ml && bars.length > 253 + 252 + 40) {
    const wf = walkForward(bars);
    const F = features(bars);
    const row = F[n];
    if (wf.model && row && wf.prob[n] != null) {
      const pooledOk = o.model && Array.isArray(o.model.w) && o.model.w.length === FEATURES.length;
      const pooled = pooledOk ? predictBoth(o.model, o.model.gbm, row) : null;
      const sc = wf.scorecard;
      const skill = skillFromAuc(sc?.auc);
      const pooledSkill = pooledOk ? skillFromAuc(o.model.oos?.auc) : 0;
      // Lean on whichever model has proven more skill out of sample.
      const useP = pooledOk && pooledSkill >= skill ? pooled : wf.prob[n];
      const useSkill = Math.max(skill, pooledOk ? pooledSkill : 0);
      const recent = wf.prob.slice(-60).filter((x) => x != null);
      ml = {
        prob: useP, stockProb: wf.prob[n], pooledProb: pooled, source: pooledOk && pooledSkill >= skill ? 'pooled' : 'stock', h: wf.h,
        skill: useSkill, scorecard: sc, refits: wf.refits, trainedFrom: bars[wf.start - wf.h]?.t ?? null,
        drivers: explain(wf.model, row).slice(0, 5), importance: wf.importance.slice(0, 6), gbmImportance: wf.gbmImportance.slice(0, 4), recent,
        models: { logistic: { prob: wf.probLin[n], auc: wf.linScorecard?.auc ?? null }, boosted: wf.gbm ? { prob: wf.probGbm[n], auc: wf.gbmScorecard?.auc ?? null, stumps: wf.gbm.stumps.length } : null },
        pooled: pooledOk ? { trainedOn: o.model.trainedOn?.length || 0, oos: o.model.oos, trainedAt: o.model.trainedAt || null } : null,
      };
      factors.ml = mlFactor(useP, useSkill, wf.h, sc?.auc ?? null);
    }
  }

  // Market regime (the Regime switch strategy's view) and the Super Ensemble's three votes.
  let regime = null, ensemble = null;
  if (bars.length > 260) {
    const rp = STRATEGIES.regime.params;
    const rc = STRATEGIES.regime.prepare(bars, rp);
    regime = regimeAt(rc, n, rp);
    if (o.ml && bars.length > STRATEGIES.superEnsemble.warmup(STRATEGIES.superEnsemble.params)) {
      const sp = STRATEGIES.superEnsemble.params;
      ensemble = superVotes(STRATEGIES.superEnsemble.prepare(bars, sp), n, sp);
    }
  }

  // The counsel's own track record: the same score replayed over history as a strategy (strategy poll excluded).
  let track = null;
  if (o.track && o.ml && bars.length > STRATEGIES.counselScore.warmup(STRATEGIES.counselScore.params) + 60) {
    try {
      const tr = backtest(bars, 'counselScore');
      const sp = splitTest(bars, tr);
      track = { metrics: tr.metrics, bh: tr.bhMetrics, outSample: sp.outSample, splitDate: sp.splitDate, trades: tr.trades.filter((t) => t.side === 'sell').length, long: tr.trades.at(-1)?.side === 'buy' };
    } catch { /* not enough history */ }
  }

  // Compass Composite votes, the app's own four-edge ensemble.
  let composite = null;
  const cp = STRATEGIES.compass.params;
  if (bars.length > STRATEGIES.compass.warmup(cp)) {
    const ctx = STRATEGIES.compass.prepare(bars, cp);
    composite = compassVotes(ctx, n, cp);
  }

  const score = combine(factors);
  const stance = stanceFor(score);
  const decision = ensembleDecision(factors, score, { bars: bars.length, mlSkill: ml?.skill ?? null });

  // Trade plan for the paper account: ATR stop, fixed reward in R, risk scaled by conviction.
  let plan = null;
  if (atr14 != null && atr14 > 0) {
    const stop = px - o.atrStop * atr14;
    const target = px + o.rewardR * o.atrStop * atr14;
    // Volatility targeting: full risk up to 30% annualised volatility, scaled down above it, so a wild stock
    // never gets the same risk budget as a calm one.
    const volScale = vol20 != null && vol20 > o.volTarget ? o.volTarget / vol20 : 1;
    const riskPct = +(o.riskPct * (decision.action === 'abstain' ? 0 : stance.size) * volScale).toFixed(3);
    const sz = positionSize({ account: o.account, riskPct, entry: px, stop, maxPct: o.maxPositionPct });
    plan = { entry: px, stop, target, rewardR: o.rewardR, stopPct: ((px - stop) / px) * 100, riskPct, volScale, ...sz };
  }

  const warnings = [];
  if (bars.length < 260) warnings.push('Less than a year of history: momentum, the volatility regime and most strategies are left out.');
  if (metrics.volRatio != null && metrics.volRatio > 1.8) warnings.push('Volatility is far above normal: wide stops and small size, or wait.');
  if (metrics.maxDD1YPct > 40) warnings.push(`It fell ${metrics.maxDD1YPct.toFixed(0)}% from a peak in the past year: expect large swings.`);
  if (poll && poll.longShare > 0.6 && factors.momentum && factors.momentum.score < 0) warnings.push('Strategies and momentum disagree: a trend change may be under way.');

  if (ml && ml.skill < 0.15) warnings.push('The ML model has shown little skill on this stock out of sample, so it barely moves the score.');
  if (decision.action === 'abstain' && stance.size > 0) warnings.push(`The ensemble abstains despite a ${stance.label.toLowerCase()} score: ${decision.reasons[0]}`);
  return { asOf: bars[n].t, bars: bars.length, score, stance, decision, factors, metrics, poll, composite, ml, regime, ensemble, track, plan, warnings, chart: chartOf(c, bars) };
}

/** The last year of closes with its 50- and 200-day averages, for the counsel's chart. */
function chartOf(c, bars) {
  const s50 = sma(c, 50), s200 = sma(c, 200);
  const from = Math.max(0, c.length - 252);
  return bars.slice(from).map((b, k) => ({ t: b.t, c: b.c, s50: s50[from + k], s200: s200[from + k] }));
}

/** Compact, numbers-only view of a counsel result, for the ASK model's DATA block. */
export function counselBrief(r) {
  if (!r) return null;
  const f = (x, d = 2) => (x == null ? null : Number(x.toFixed(d)));
  return {
    asOf: r.asOf.slice(0, 10), score: r.score, stance: r.stance.label,
    factors: Object.fromEntries(Object.entries(r.factors).map(([k, v]) => [k, { score: f(v.score), why: v.text }])),
    metrics: Object.fromEntries(Object.entries(r.metrics).map(([k, v]) => [k, f(v)])),
    composite: r.composite ? { votes: r.composite.score, of: 4, detail: r.composite.text } : null,
    ml: r.ml ? { probUpPct: f(r.ml.prob * 100, 1), horizonDays: r.ml.h, model: r.ml.source, outOfSample: r.ml.scorecard ? { auc: f(r.ml.scorecard.auc), hitRate: f(r.ml.scorecard.hitRate), baseRate: f(r.ml.scorecard.baseRate), n: r.ml.scorecard.n } : null, topDrivers: r.ml.drivers.map((d) => `${d.label} ${d.push >= 0 ? 'pushes up' : 'pushes down'}`) } : null,
    regime: r.regime ? { regime: r.regime.regime, trendEngineLong: r.regime.trendLong, volatilityHot: r.regime.hot } : null,
    superEnsemble: r.ensemble ? { yesVotes: r.ensemble.count, of: 3, detail: r.ensemble.text } : null,
    track: r.track ? { scoreStrategyPct: f(r.track.metrics.totalPct, 1), buyHoldPct: f(r.track.bh.totalPct, 1), unseenAfter: r.track.splitDate, unseenScoreStrategyPct: f(r.track.outSample.strat?.totalPct, 1), unseenBuyHoldPct: f(r.track.outSample.bh?.totalPct, 1), holdingNow: r.track.long } : null,
    strategies: r.poll ? { realityCheckP: r.poll.realityCheck ? Number(r.poll.realityCheck.p.toFixed(2)) : null, bestOnNewestData: r.poll.realityCheck?.bestName ?? null, holding: r.poll.longCount, of: r.poll.total, list: r.poll.rows.map((x) => `${x.name}: ${x.long ? 'in' : 'out'}, out-of-sample vs buy-and-hold ${x.oosEdgePct == null ? 'n/a' : `${x.oosEdgePct >= 0 ? '+' : ''}${x.oosEdgePct.toFixed(1)}%`}`) } : null,
    plan: r.plan ? { entry: f(r.plan.entry), stop: f(r.plan.stop), target: f(r.plan.target), rewardR: r.plan.rewardR, shares: r.plan.shares, riskDollars: f(r.plan.risk, 0), riskPctOfAccount: r.plan.riskPct, volatilityScaling: f(r.plan.volScale) } : null,
    warnings: r.warnings,
  };
}

/**
 * The ensemble's decision with full attribution (directive v3 §8.7). It may abstain: "no sufficiently reliable
 * signal". Abstains when the score is inside the neutral band, when fewer than three factors are available, or when
 * the factors pull hard in opposite directions (both sides contribute at least a third of the absolute total).
 * Attribution lists each factor's weight, score and share of the final score.
 */
export function ensembleDecision(factors, score, ctx = {}) {
  const used = Object.keys(factors).filter((k) => WEIGHTS[k] != null && Number.isFinite(factors[k]?.score));
  const wsum = used.reduce((a, k) => a + WEIGHTS[k], 0) || 1;
  const attribution = used.map((k) => {
    const contribution = (WEIGHTS[k] * factors[k].score) / wsum * 100;
    return { factor: k, weight: +(WEIGHTS[k] / wsum).toFixed(3), score: +factors[k].score.toFixed(3), contribution: +contribution.toFixed(1) };
  }).sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const pos = attribution.filter((a) => a.contribution > 0).reduce((s, a) => s + a.contribution, 0);
  const neg = -attribution.filter((a) => a.contribution < 0).reduce((s, a) => s + a.contribution, 0);
  const total = pos + neg;
  const reasons = [];
  if (used.length < 3) reasons.push(`only ${used.length} factor(s) could be computed`);
  if (Math.abs(score) < 20) reasons.push(`the score (${score}) is inside the neutral band of ±20`);
  if (total > 0 && Math.min(pos, neg) / total >= 1 / 3) reasons.push(`factors disagree: ${pos.toFixed(0)} points for, ${neg.toFixed(0)} against`);
  if (ctx.mlSkill != null && ctx.mlSkill < 0.15 && attribution[0]?.factor === 'ml') reasons.push('the largest contribution comes from an ML model without proven skill');
  return { action: reasons.length ? 'abstain' : 'signal', reasons, attribution, factorsUsed: used.length, agreement: total > 0 ? +(Math.abs(pos - neg) / total).toFixed(3) : null, model: 'counsel-ensemble v1' };
}
