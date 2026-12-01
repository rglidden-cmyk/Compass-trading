// Compass trading counsel: a quant read of one stock from its daily bars. Pure: no DOM, shared by the
// browser (ASK panel), the server (/api/ask grounds its answers in it) and the tests.
// Every figure uses only bars up to and including the latest close, so nothing here can peek ahead.
import { sma, rsi } from './core.js';
import { ema, atr, adx, realizedVol, compassVotes, STRATEGIES, backtest, splitTest, regimeAt, superVotes } from './strategies.js';
import { walkForward, features, predictBoth, explain, FEATURES } from './learn.js';
import { MODEL } from './model.js';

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
export const COUNSEL_STRATEGIES = Object.keys(STRATEGIES).filter((k) => k !== 'buyhold' && k !== 'custom');

const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));
const last = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]; return null; };
const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);

/** Stance thresholds on the -100..+100 score. Long-only: the bearish side means "stay in cash". */
export function stanceFor(score) {
  if (score >= 50) return { key: 'strong-long', label: 'Strong long bias', size: 1 };
  if (score >= 20) return { key: 'long', label: 'Long bias', size: 0.5 };
  if (score > -20) return { key: 'neutral', label: 'Neutral: no edge', size: 0 };
  if (score > -50) return { key: 'defensive', label: 'Defensive: favour cash', size: 0 };
  return { key: 'strong-defensive', label: 'Strongly defensive: stay in cash', size: 0 };
}

// Factor weights: trend and momentum carry most evidence in the research the strategies cite; mean reversion and
// volatility act as timing and risk adjustments; the strategy poll is the ensemble's own vote; the ML model's
// weight is scaled down by its own out-of-sample skill, so a model that can't beat a coin flip barely counts.
export const WEIGHTS = { trend: 0.2, momentum: 0.2, strategies: 0.2, ml: 0.2, volatility: 0.12, meanReversion: 0.08 };

/**
 * opt: { account = 100000, riskPct = 1, maxPositionPct = 20, atrStop = 2, rewardR = 2, strategies = true, ml = true, model = MODEL }
 * Returns null with fewer than 60 bars. Factors that need more history than exists are left out of the score.
 */
export function counsel(bars, opt = {}) {
  const o = { account: 100000, riskPct: 1, maxPositionPct: 20, atrStop: 2, rewardR: 2, strategies: true, ml: true, model: MODEL, ...opt };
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

  const factors = {};
  // Trend: where price sits against its averages, and whether the averages agree.
  if (s50 != null) {
    let t = px > s50 ? 0.35 : -0.35;
    if (s200 != null) { t += px > s200 ? 0.35 : -0.35; t += s50 > s200 ? 0.3 : -0.3; } else t *= 2;
    if (adxNow != null && adxNow < 20) t *= 0.6; // weak trend strength: trust the direction less
    factors.trend = { score: clamp(t), text: `Price ${px > s50 ? 'above' : 'below'} its 50-day average${s200 != null ? `, ${px > s200 ? 'above' : 'below'} its 200-day, 50-day ${s50 > s200 ? 'above' : 'below'} 200-day` : ''}${adxNow != null ? `; ADX ${adxNow.toFixed(0)} (${adxNow >= 25 ? 'strong' : adxNow >= 20 ? 'moderate' : 'weak'} trend)` : ''}.` };
  }
  // Momentum: 12-1 month return (the classic factor), MACD for the short-term turn.
  if (mom != null || macdHist != null) {
    let m = 0;
    if (mom != null) m += clamp(mom / 0.3) * 0.7;
    if (macdHist != null) m += (macdHist > 0 ? 0.3 : -0.3);
    if (mom == null) m = clamp(m / 0.3 * 0.6);
    factors.momentum = { score: clamp(m), text: `${mom != null ? `12-1 month momentum ${mom >= 0 ? '+' : '−'}${Math.abs(mom * 100).toFixed(1)}%` : 'Not enough history for 12-month momentum'}; MACD ${macdHist != null && macdHist > 0 ? 'above' : 'below'} its signal line.` };
  }
  // Mean reversion: short-term stretch. Oversold inside an uptrend scores positive; overbought scores negative.
  if (rsi14 != null) {
    let r = rsi14 < 30 ? 0.8 : rsi14 < 40 ? 0.35 : rsi14 > 75 ? -0.8 : rsi14 > 65 ? -0.35 : 0;
    if (r > 0 && s200 != null && px < s200) r *= 0.4; // dips in a downtrend fail more often
    factors.meanReversion = { score: r, text: `RSI(14) ${rsi14.toFixed(0)}: ${rsi14 < 30 ? 'oversold' : rsi14 > 70 ? 'overbought' : 'not stretched'}.` };
  }
  // Volatility regime: calm markets reward holding; a volatility spike is a warning.
  if (metrics.volRatio != null) {
    const v = metrics.volRatio;
    factors.volatility = { score: v <= 0.9 ? 0.5 : v <= 1.3 ? 0.1 : v <= 1.8 ? -0.5 : -1, text: `20-day volatility ${metrics.vol20Pct.toFixed(0)}% a year, ${v.toFixed(2)}× its yearly norm (${v <= 1.3 ? 'calm' : 'elevated'}).` };
  }

  // Strategy poll: which classic rules are holding right now, weighted by whether they held up out of sample.
  let poll = null;
  if (o.strategies) {
    const rows = [];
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
        rows.push({ key, name: st.name, long, totalPct: r.metrics?.totalPct ?? null, edgePct: edge, oosEdgePct: oosEdge, sharpe: r.metrics?.sharpe ?? null, maxDDPct: r.metrics?.maxDDPct ?? null });
      } catch { /* a strategy that can't run on this history simply doesn't vote */ }
    }
    if (rows.length) {
      // A rule that lagged buy-and-hold on the newest 30% still votes, at half weight.
      const w = (r) => (r.oosEdgePct != null && r.oosEdgePct > 0 ? 1 : 0.5);
      const tw = rows.reduce((a, r) => a + w(r), 0);
      const longShare = rows.reduce((a, r) => a + (r.long ? w(r) : 0), 0) / tw;
      poll = { rows, longCount: rows.filter((r) => r.long).length, total: rows.length, longShare };
      factors.strategies = { score: clamp((longShare - 0.5) * 2), text: `${poll.longCount} of ${poll.total} classic strategies are holding it now (${Math.round(longShare * 100)}% after weighting for out-of-sample results).` };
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
      const skill = sc ? clamp((sc.auc - 0.5) / 0.08, 0, 1) : 0;
      const pooledSkill = pooledOk && o.model.oos ? clamp((o.model.oos.auc - 0.5) / 0.08, 0, 1) : 0;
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
      factors.ml = { score: clamp((useP - 0.5) * 4) * Math.max(0.2, useSkill), text: `${(useP * 100).toFixed(0)}% model odds of being higher in ${wf.h} trading days${sc ? `; out of sample it ranked ups above downs ${(sc.auc * 100).toFixed(0)}% of the time (50% = coin flip)` : ''}.` };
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

  // Compass Composite votes, the app's own four-edge ensemble.
  let composite = null;
  const cp = STRATEGIES.compass.params;
  if (bars.length > STRATEGIES.compass.warmup(cp)) {
    const ctx = STRATEGIES.compass.prepare(bars, cp);
    composite = compassVotes(ctx, n, cp);
  }

  const used = Object.keys(factors);
  const wsum = used.reduce((a, k) => a + WEIGHTS[k], 0);
  const score = wsum ? Math.round((used.reduce((a, k) => a + WEIGHTS[k] * factors[k].score, 0) / wsum) * 100) : 0;
  const stance = stanceFor(score);

  // Trade plan for the paper account: ATR stop, fixed reward in R, risk scaled by conviction.
  let plan = null;
  if (atr14 != null && atr14 > 0) {
    const stop = px - o.atrStop * atr14;
    const target = px + o.rewardR * o.atrStop * atr14;
    const riskPct = o.riskPct * stance.size;
    const sz = positionSize({ account: o.account, riskPct, entry: px, stop, maxPct: o.maxPositionPct });
    plan = { entry: px, stop, target, rewardR: o.rewardR, stopPct: ((px - stop) / px) * 100, riskPct, ...sz };
  }

  const warnings = [];
  if (bars.length < 260) warnings.push('Less than a year of history: momentum, the volatility regime and most strategies are left out.');
  if (metrics.volRatio != null && metrics.volRatio > 1.8) warnings.push('Volatility is far above normal: wide stops and small size, or wait.');
  if (metrics.maxDD1YPct > 40) warnings.push(`It fell ${metrics.maxDD1YPct.toFixed(0)}% from a peak in the past year: expect large swings.`);
  if (poll && poll.longShare > 0.6 && factors.momentum && factors.momentum.score < 0) warnings.push('Strategies and momentum disagree: a trend change may be under way.');

  if (ml && ml.skill < 0.15) warnings.push('The ML model has shown little skill on this stock out of sample, so it barely moves the score.');
  return { asOf: bars[n].t, bars: bars.length, score, stance, factors, metrics, poll, composite, ml, regime, ensemble, plan, warnings, chart: chartOf(c, bars) };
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
    strategies: r.poll ? { holding: r.poll.longCount, of: r.poll.total, list: r.poll.rows.map((x) => `${x.name}: ${x.long ? 'in' : 'out'}, out-of-sample vs buy-and-hold ${x.oosEdgePct == null ? 'n/a' : `${x.oosEdgePct >= 0 ? '+' : ''}${x.oosEdgePct.toFixed(1)}%`}`) } : null,
    plan: r.plan ? { entry: f(r.plan.entry), stop: f(r.plan.stop), target: f(r.plan.target), rewardR: r.plan.rewardR, shares: r.plan.shares, riskDollars: f(r.plan.risk, 0), riskPctOfAccount: r.plan.riskPct } : null,
    warnings: r.warnings,
  };
}
