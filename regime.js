// Market regime engine. Pure: no DOM. Classifies the market (SPY by default) at any bar from price data, plus
// breadth across a universe when given. Every label comes with a confidence, the evidence behind it, how the
// market behaved historically under the same label, and the model's limitations.
//
// It is a transparent rule-based classifier, not a forecast. Macro regimes (inflation, rates, liquidity) need
// FRED data, which Compass does not fetch yet; they are reported as unavailable rather than guessed.
import { sma } from './core.js';
import { adx, realizedVol } from './strategies.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Indicator arrays for the regime rules. */
export function prepareRegime(bars) {
  const c = bars.map((b) => b.c);
  const v20 = realizedVol(c, 20);
  return { c, t: bars.map((b) => b.t.slice(0, 10)), s50: sma(c, 50), s200: sma(c, 200), adx: adx(bars, 14).adx, v20, v252: realizedVol(c, 252) };
}

/** Percentile of x[i] within x[i-window+1..i] (past values only). */
function pctRank(x, i, window = 1260) {
  const lo = Math.max(0, i - window + 1);
  let below = 0, n = 0;
  for (let k = lo; k <= i; k++) if (x[k] != null) { n++; if (x[k] <= x[i]) below++; }
  return n >= 60 ? below / n : null;
}

/**
 * Classify bar i. breadth (optional): { above200: share 0..1, positiveMomentum: share 0..1, n }.
 * Returns { trend, volatility, stress, transitional, label, confidence, evidence[], indicators } or null in warm-up.
 */
export function classifyAt(x, i, breadth = null) {
  if (i < 253 || x.s200[i] == null || x.s200[i - 20] == null || x.v252[i] == null) return null;
  const c = x.c[i];
  const ret12 = c / x.c[i - 252] - 1;
  const slope200 = x.s200[i] / x.s200[i - 20] - 1;
  const above200 = c > x.s200[i];
  const ma50over200 = x.s50[i] > x.s200[i];
  const adxNow = x.adx[i];
  let peak = 0;
  for (let k = Math.max(0, i - 252); k <= i; k++) peak = Math.max(peak, x.c[k]);
  const dd = 1 - c / peak;
  const volPct = pctRank(x.v20, i);
  const volRatio = x.v252[i] > 0 ? x.v20[i] / x.v252[i] : null;

  // Trend votes: each is evidence for bull (+1) or bear (−1).
  const votes = [
    { k: 'Price vs 200-day average', v: above200 ? 1 : -1, text: `${above200 ? 'above' : 'below'} by ${(Math.abs(c / x.s200[i] - 1) * 100).toFixed(1)}%` },
    { k: '200-day average slope (1 month)', v: slope200 > 0.002 ? 1 : slope200 < -0.002 ? -1 : 0, text: `${slope200 >= 0 ? '+' : ''}${(slope200 * 100).toFixed(2)}%` },
    { k: '50-day vs 200-day', v: ma50over200 ? 1 : -1, text: ma50over200 ? '50-day above' : '50-day below' },
    { k: '12-month return', v: ret12 > 0.05 ? 1 : ret12 < -0.05 ? -1 : 0, text: `${ret12 >= 0 ? '+' : ''}${(ret12 * 100).toFixed(1)}%` },
  ];
  if (breadth && breadth.n >= 5) votes.push({ k: `Breadth: share above 200-day (${breadth.n} assets)`, v: breadth.above200 > 0.6 ? 1 : breadth.above200 < 0.4 ? -1 : 0, text: `${(breadth.above200 * 100).toFixed(0)}%` });
  const sum = votes.reduce((a, v) => a + v.v, 0);
  const strong = adxNow != null && adxNow >= 25;
  const trend = sum >= 2 ? 'Bull' : sum <= -2 ? 'Bear' : 'Sideways';
  const agree = votes.filter((v) => v.v === Math.sign(sum) && v.v !== 0).length;
  const trendConf = trend === 'Sideways' ? clamp01(1 - Math.abs(sum) / votes.length) * 0.8 : agree / votes.length;
  const volatility = volPct == null ? 'Normal volatility' : volPct >= 0.8 ? 'High volatility' : volPct <= 0.2 ? 'Low volatility' : 'Normal volatility';
  const stress = dd > 0.2 || (volRatio != null && volRatio > 1.8) || (volPct != null && volPct >= 0.95);
  // Transitional: the slow evidence and the fast evidence point different ways.
  const transitional = (above200 && slope200 < -0.002) || (!above200 && slope200 > 0.002) || (ma50over200 !== above200);
  const label = `${trend}${strong && trend !== 'Sideways' ? ' (strong trend)' : ''} · ${volatility}${stress ? ' · Stressed' : ''}${transitional ? ' · Transitional' : ''}`;
  // Capped at 90%: a label from past prices is never certain. Weak trend strength (ADX < 20) trims it further.
  const confidence = Math.min(0.9, clamp01(trendConf * (transitional ? 0.75 : 1) * (stress ? 0.9 : 1) * (adxNow != null && adxNow < 20 ? 0.85 : 1)));
  const evidence = [
    ...votes.map((v) => `${v.k}: ${v.text} (${v.v > 0 ? 'bullish' : v.v < 0 ? 'bearish' : 'neutral'})`),
    `ADX(14) ${adxNow == null ? '—' : adxNow.toFixed(0)}: ${strong ? 'strong' : 'weak or moderate'} trend strength`,
    `20-day volatility ${(x.v20[i] * 100).toFixed(0)}% a year, at the ${volPct == null ? '—' : `${Math.round(volPct * 100)}th`} percentile of the last 5 years`,
    `Drawdown from the 1-year high: ${(dd * 100).toFixed(1)}%`,
  ];
  if (breadth && breadth.n >= 5) evidence.push(`Breadth: ${(breadth.positiveMomentum * 100).toFixed(0)}% of ${breadth.n} assets have positive 12-1 month momentum`);
  return {
    date: x.t[i], trend, volatility, stress, transitional, strongTrend: strong, label, confidence, evidence,
    indicators: { ret12, slope200, above200, ma50over200, adx: adxNow, volPct, volRatio, drawdown: dd },
  };
}

/** Regime series for every bar (null in warm-up). Breadth is only used for the latest bar. */
export function regimeSeries(bars) {
  const x = prepareRegime(bars);
  return bars.map((_, i) => classifyAt(x, i));
}

/** Share of a universe above its 200-day average and with positive 12-1 momentum, at each one's last bar. */
export function breadthOf(list) {
  const ok = list.filter((b) => b && b.length > 253);
  if (!ok.length) return null;
  let above = 0, mom = 0;
  for (const b of ok) {
    const c = b.map((x) => x.c);
    const s = sma(c, 200);
    const n = c.length - 1;
    if (s[n] != null && c[n] > s[n]) above++;
    if (c[n - 21] / c[n - 252] > 1) mom++;
  }
  return { above200: above / ok.length, positiveMomentum: mom / ok.length, n: ok.length };
}

/**
 * How the market behaved after past bars with the same trend and volatility labels (descriptive, in-sample):
 * count, average and hit rate of the next-h-day return, and annualised volatility of daily returns in that state.
 */
export function historicalBehavior(bars, series, now, h = 20) {
  const c = bars.map((b) => b.c);
  const same = [];
  for (let i = 0; i + h < c.length; i++) {
    const r = series[i];
    if (r && r.trend === now.trend && r.volatility === now.volatility) same.push(i);
  }
  if (same.length < 20) return { n: same.length, note: 'Too few past days with this regime to describe.' };
  const fwd = same.map((i) => c[i + h] / c[i] - 1);
  const daily = same.map((i) => c[i + 1] / c[i] - 1);
  const m = daily.reduce((a, b) => a + b, 0) / daily.length;
  const vol = Math.sqrt(daily.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, daily.length - 1)) * Math.sqrt(252);
  return { n: same.length, avgFwd: fwd.reduce((a, b) => a + b, 0) / fwd.length, hit: fwd.filter((x) => x > 0).length / fwd.length, vol, h, note: 'Descriptive, from the same history: overlapping windows and no out-of-sample test. Not a forecast.' };
}

export const LIMITATIONS = [
  'Rule-based labels from prices (and breadth when available); thresholds are judgement calls, documented in regime.js.',
  'Macro regimes (inflation, interest rates, liquidity, credit spreads) need FRED or similar data, which Compass does not fetch yet: shown as unavailable.',
  'Labels describe the recent past. A regime is only known with hindsight; transitions are where the labels are least reliable.',
  'Historical behaviour is in-sample and uses overlapping windows.',
];

/** Full report for the latest bar of `bars` (e.g. SPY), with optional universe breadth. */
export function regimeReport(bars, universe = []) {
  const x = prepareRegime(bars);
  const series = bars.map((_, i) => classifyAt(x, i));
  const breadth = breadthOf(universe);
  const now = classifyAt(x, bars.length - 1, breadth);
  if (!now) return null;
  // Compact timeline: one entry per run of the same trend label.
  const timeline = [];
  series.forEach((r, i) => { if (!r) return; const lastRun = timeline.at(-1); if (lastRun && lastRun.trend === r.trend) { lastRun.to = r.date; lastRun.days++; } else timeline.push({ trend: r.trend, from: r.date, to: r.date, days: 1 }); });
  return { now, breadth, history: historicalBehavior(bars, series, now), timeline, limitations: LIMITATIONS, macro: { available: false, reason: 'No FRED data source configured.' } };
}
