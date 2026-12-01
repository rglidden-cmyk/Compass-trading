// The counsel's factor maths, computable at any bar. Pure: no DOM. Shared by counsel.js (today's read) and the
// "Compass Counsel score" strategy (the same score replayed over history, so the counsel can be backtested).
// Every value at bar i uses bars up to and including i only.
import { sma, rsi } from './core.js';
import { ema, adx, realizedVol } from './strategies.js';

export const clamp = (x, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));

// Factor weights: trend and momentum carry most evidence in the research the strategies cite; mean reversion and
// volatility act as timing and risk adjustments; the strategy poll is the ensemble's own vote; the ML model's
// weight is scaled down by its own out-of-sample skill, so a model that can't beat a coin flip barely counts.
export const WEIGHTS = { trend: 0.2, momentum: 0.2, strategies: 0.2, ml: 0.2, volatility: 0.12, meanReversion: 0.08 };

/** Stance thresholds on the -100..+100 score. Long-only: the bearish side means "stay in cash". */
export function stanceFor(score) {
  if (score >= 50) return { key: 'strong-long', label: 'Strong long bias', size: 1 };
  if (score >= 20) return { key: 'long', label: 'Long bias', size: 0.5 };
  if (score > -20) return { key: 'neutral', label: 'Neutral: no edge', size: 0 };
  if (score > -50) return { key: 'defensive', label: 'Defensive: favour cash', size: 0 };
  return { key: 'strong-defensive', label: 'Strongly defensive: stay in cash', size: 0 };
}

/** Indicator arrays for every bar. */
export function prepareCore(bars) {
  const c = bars.map((b) => b.c);
  const e12 = ema(c, 12), e26 = ema(c, 26);
  const macd = c.map((_, i) => (e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null));
  const sig = ema(macd.map((v) => v ?? 0), 9);
  return { c, s50: sma(c, 50), s200: sma(c, 200), rsi14: rsi(c, 14), macd, sig, adx: adx(bars, 14).adx, v20: realizedVol(c, 20), v252: realizedVol(c, 252) };
}

/** Trend, momentum, mean-reversion and volatility factors at bar i, each { score in −1..1, text }. */
export function coreFactors(x, i) {
  const px = x.c[i], s50 = x.s50[i], s200 = x.s200[i], adxNow = x.adx[i], r14 = x.rsi14[i];
  const mom = i >= 252 ? x.c[i - 21] / x.c[i - 252] - 1 : null;
  const macdHist = x.macd[i] != null && x.sig[i] != null ? x.macd[i] - x.sig[i] : null;
  const f = {};
  // Trend: where price sits against its averages, and whether the averages agree.
  if (s50 != null) {
    let t = px > s50 ? 0.35 : -0.35;
    if (s200 != null) { t += px > s200 ? 0.35 : -0.35; t += s50 > s200 ? 0.3 : -0.3; } else t *= 2;
    if (adxNow != null && adxNow < 20) t *= 0.6; // weak trend strength: trust the direction less
    f.trend = { score: clamp(t), text: `Price ${px > s50 ? 'above' : 'below'} its 50-day average${s200 != null ? `, ${px > s200 ? 'above' : 'below'} its 200-day, 50-day ${s50 > s200 ? 'above' : 'below'} 200-day` : ''}${adxNow != null ? `; ADX ${adxNow.toFixed(0)} (${adxNow >= 25 ? 'strong' : adxNow >= 20 ? 'moderate' : 'weak'} trend)` : ''}.` };
  }
  // Momentum: 12-1 month return (the classic factor), MACD for the short-term turn.
  if (mom != null || macdHist != null) {
    let m = 0;
    if (mom != null) m += clamp(mom / 0.3) * 0.7;
    if (macdHist != null) m += (macdHist > 0 ? 0.3 : -0.3);
    if (mom == null) m = clamp(m / 0.3 * 0.6);
    f.momentum = { score: clamp(m), text: `${mom != null ? `12-1 month momentum ${mom >= 0 ? '+' : '−'}${Math.abs(mom * 100).toFixed(1)}%` : 'Not enough history for 12-month momentum'}; MACD ${macdHist != null && macdHist > 0 ? 'above' : 'below'} its signal line.` };
  }
  // Mean reversion: short-term stretch. Oversold inside an uptrend scores positive; overbought scores negative.
  if (r14 != null) {
    let r = r14 < 30 ? 0.8 : r14 < 40 ? 0.35 : r14 > 75 ? -0.8 : r14 > 65 ? -0.35 : 0;
    if (r > 0 && s200 != null && px < s200) r *= 0.4; // dips in a downtrend fail more often
    f.meanReversion = { score: r, text: `RSI(14) ${r14.toFixed(0)}: ${r14 < 30 ? 'oversold' : r14 > 70 ? 'overbought' : 'not stretched'}.` };
  }
  // Volatility regime: calm markets reward holding; a volatility spike is a warning.
  if (x.v20[i] != null && x.v252[i] > 0) {
    const v = x.v20[i] / x.v252[i];
    f.volatility = { score: v <= 0.9 ? 0.5 : v <= 1.3 ? 0.1 : v <= 1.8 ? -0.5 : -1, text: `20-day volatility ${(x.v20[i] * 100).toFixed(0)}% a year, ${v.toFixed(2)}× its yearly norm (${v <= 1.3 ? 'calm' : 'elevated'}).` };
  }
  return f;
}

/** Model skill from out-of-sample AUC: 0 at a coin flip (0.5), 1 at 0.58 or better. */
export const skillFromAuc = (auc) => (auc == null ? 0 : clamp((auc - 0.5) / 0.08, 0, 1));

/** The ML factor: odds of "up" pushed through the model's proven skill. */
export function mlFactor(prob, skill, h, auc) {
  return { score: clamp((prob - 0.5) * 4) * Math.max(0.2, skill), text: `${(prob * 100).toFixed(0)}% model odds of being higher in ${h} trading days${auc != null ? `; out of sample it ranked ups above downs ${(auc * 100).toFixed(0)}% of the time (50% = coin flip)` : ''}.` };
}

/** Weighted score from −100 to +100; factors that are missing are left out and the weights re-normalised. */
export function combine(factors, weights = WEIGHTS) {
  const used = Object.keys(factors).filter((k) => weights[k] != null);
  const wsum = used.reduce((a, k) => a + weights[k], 0);
  return wsum ? Math.round((used.reduce((a, k) => a + weights[k] * factors[k].score, 0) / wsum) * 100) : 0;
}
