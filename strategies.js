// Compass Strategy Lab - backtest classic trading techniques on past data. Pure logic, shared with tests.
import { sma, rsi } from './core.js';
import { walkForward, auc } from './learn.js';
import { returnsOf, drawdown } from './risk.js';
import { prepareCore, coreFactors, mlFactor, skillFromAuc, combine } from './factors.js';
import { quantModel } from './quant.js';
import { quantModel31 } from './quant31.js';

export function ema(values, n) {
  const out = new Array(values.length).fill(null);
  const k = 2 / (n + 1);
  let prev = null;
  for (let i = 0; i < values.length; i++) {
    if (i === n - 1) { prev = values.slice(0, n).reduce((a, b) => a + b, 0) / n; out[i] = prev; }
    else if (i >= n) { prev = values[i] * k + prev * (1 - k); out[i] = prev; }
  }
  return out;
}

export function stdev(values, n) {
  const out = new Array(values.length).fill(null);
  for (let i = n - 1; i < values.length; i++) {
    const w = values.slice(i - n + 1, i + 1);
    const m = w.reduce((a, b) => a + b, 0) / n;
    out[i] = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n);
  }
  return out;
}

/** Average True Range (Wilder): first value at bar n = mean of the first n true ranges. */
export function atr(bars, n) {
  const out = new Array(bars.length).fill(null);
  let sum = 0;
  let prev = null;
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], pc = bars[i - 1].c;
    const tr = Math.max(b.h - b.l, Math.abs(b.h - pc), Math.abs(b.l - pc));
    if (i < n) { sum += tr; continue; }
    if (i === n) { prev = (sum + tr) / n; }
    else prev = (prev * (n - 1) + tr) / n;
    out[i] = prev;
  }
  return out;
}

/** ADX with +DI / -DI (Wilder). */
export function adx(bars, n) {
  const len = bars.length;
  const res = { adx: new Array(len).fill(null), pdi: new Array(len).fill(null), mdi: new Array(len).fill(null) };
  let trS = 0, pS = 0, mS = 0, dxSum = 0, adxPrev = null;
  for (let i = 1; i < len; i++) {
    const b = bars[i], p = bars[i - 1];
    const up = b.h - p.h, dn = p.l - b.l;
    const pdm = up > dn && up > 0 ? up : 0;
    const mdm = dn > up && dn > 0 ? dn : 0;
    const tr = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
    if (i <= n) { trS += tr; pS += pdm; mS += mdm; if (i < n) continue; }
    else { trS = trS - trS / n + tr; pS = pS - pS / n + pdm; mS = mS - mS / n + mdm; }
    const pdi = trS ? (100 * pS) / trS : 0;
    const mdi = trS ? (100 * mS) / trS : 0;
    res.pdi[i] = pdi; res.mdi[i] = mdi;
    const dx = pdi + mdi ? (100 * Math.abs(pdi - mdi)) / (pdi + mdi) : 0;
    if (i < 2 * n) { dxSum += dx; if (i === 2 * n - 1) { adxPrev = dxSum / n; res.adx[i] = adxPrev; } }
    else { adxPrev = (adxPrev * (n - 1) + dx) / n; res.adx[i] = adxPrev; }
  }
  return res;
}

const midHL = (bars, i, n) => (i >= n - 1 ? (Math.max(...bars.slice(i - n + 1, i + 1).map((x) => x.h)) + Math.min(...bars.slice(i - n + 1, i + 1).map((x) => x.l))) / 2 : null);

/** Ichimoku: conversion (9), base (26), and the cloud as it stands today (spans computed 26 bars ago). */
export function ichimoku(bars) {
  const ten = bars.map((_, i) => midHL(bars, i, 9));
  const kij = bars.map((_, i) => midHL(bars, i, 26));
  const sb = bars.map((_, i) => midHL(bars, i, 52));
  const spanA = bars.map((_, i) => (i >= 26 && ten[i - 26] != null && kij[i - 26] != null ? (ten[i - 26] + kij[i - 26]) / 2 : null));
  const spanB = bars.map((_, i) => (i >= 26 ? sb[i - 26] : null));
  return { ten, kij, spanA, spanB };
}

const f2 = (x) => (x == null ? '—' : Number(x).toFixed(2));

/** Annualised realized volatility: standard deviation of daily log returns over n days, times √252. */
export function realizedVol(closes, n) {
  const out = new Array(closes.length).fill(null);
  let s = 0, s2 = 0;
  for (let i = 1; i < closes.length; i++) {
    const r = Math.log(closes[i] / closes[i - 1]);
    s += r; s2 += r * r;
    if (i > n) { const old = Math.log(closes[i - n] / closes[i - n - 1]); s -= old; s2 -= old * old; }
    if (i >= n) { const m = s / n; out[i] = Math.sqrt(Math.max(0, s2 / n - m * m)) * Math.sqrt(252); }
  }
  return out;
}

/**
 * The Compass Composite's four votes at bar i, from data up to and including bar i only.
 * Returns { score, votes: { trend, momentum, align, calm }, mom, volRatio, text } or null during warm-up.
 */
export function compassVotes(c, i, p) {
  if (i < p.momN || c.tr[i] == null || c.f[i] == null || c.s[i] == null || c.vs[i] == null || c.vl[i] == null || !(c.vl[i] > 0)) return null;
  const mom = c.c[i - p.skipN] / c.c[i - p.momN] - 1;
  const volRatio = c.vs[i] / c.vl[i];
  const votes = { trend: c.c[i] > c.tr[i], momentum: mom > 0, align: c.f[i] > c.s[i], calm: volRatio <= p.volCap };
  const mark = (ok) => (ok ? 'yes' : 'no');
  const text = `above the ${p.trendN}-day average ${mark(votes.trend)}, 12-1 month momentum ${mom >= 0 ? '+' : '−'}${Math.abs(mom * 100).toFixed(1)}% ${mark(votes.momentum)}, `
    + `${p.fastN}-day EMA over ${p.slowN}-day ${mark(votes.align)}, volatility ${volRatio.toFixed(2)}× its yearly norm ${mark(votes.calm)}`;
  return { score: Object.values(votes).filter(Boolean).length, votes, mom, volRatio, text };
}

/**
 * Each strategy: prepare(bars, p) -> ctx of indicator arrays; warmup(p) -> first usable bar;
 * signal(ctx, i, long, p) -> { action: 'buy'|'sell', reason } decided at the CLOSE of bar i,
 * executed at the OPEN of bar i + 1 (so no strategy can trade on information it didn't have yet).
 */
export const STRATEGIES = {
  buyhold: {
    name: 'Buy and hold', ref: 'Benchmark', params: {},
    desc: 'Buy on the first day and never sell. Every other strategy has to beat this after costs to be worth the effort.',
    prepare: () => ({}), warmup: () => 1,
    signal: (c, i, long) => (!long ? { action: 'buy', reason: 'Buy and hold: buy once and keep it.' } : null),
  },
  smaCross: {
    name: 'Golden cross (moving-average crossover)', ref: 'Algorithms #323, #325', params: { fast: 50, slow: 200 },
    desc: 'Own the stock while the fast moving average is above the slow one; sell when it drops below. A classic trend-following rule.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { f: sma(c, p.fast), s: sma(c, p.slow) }; },
    warmup: (p) => Math.max(p.fast, p.slow),
    signal: (c, i, long, p) => {
      if (!long && c.f[i] > c.s[i]) return { action: 'buy', reason: `${p.fast}-day average (${f2(c.f[i])}) is above the ${p.slow}-day (${f2(c.s[i])}): uptrend.` };
      if (long && c.f[i] < c.s[i]) return { action: 'sell', reason: `${p.fast}-day average fell below the ${p.slow}-day: trend turned down.` };
      return null;
    },
  },
  macd: {
    name: 'MACD crossover', ref: 'Algorithms #326, Indicators #11', params: { fast: 12, slow: 26, signal: 9 },
    desc: 'Own the stock while the MACD line is above its signal line (momentum improving); sell when it crosses back below.',
    prepare: (b, p) => {
      const c = b.map((x) => x.c);
      const fe = ema(c, p.fast), se = ema(c, p.slow);
      const m = c.map((_, i) => (fe[i] != null && se[i] != null ? fe[i] - se[i] : null));
      const start = m.findIndex((v) => v != null);
      const sig = new Array(c.length).fill(null);
      const tail = ema(m.slice(start), p.signal);
      tail.forEach((v, k) => { sig[start + k] = v; });
      return { m, sig };
    },
    warmup: (p) => p.slow + p.signal,
    signal: (c, i, long) => {
      if (c.sig[i] == null) return null;
      if (!long && c.m[i] > c.sig[i]) return { action: 'buy', reason: `MACD (${f2(c.m[i])}) crossed above its signal line (${f2(c.sig[i])}).` };
      if (long && c.m[i] < c.sig[i]) return { action: 'sell', reason: 'MACD crossed below its signal line: momentum fading.' };
      return null;
    },
  },
  rsi2: {
    name: 'Connors RSI-2 dip buying', ref: 'Algorithms #341', params: { rsiN: 2, entry: 10, exitN: 5, trendN: 200 },
    desc: 'In a long-term uptrend (price above its 200-day average), buy sharp short-term dips (2-day RSI under 10) and sell on the bounce (close above the 5-day average). A mean-reversion technique.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { c, r: rsi(c, p.rsiN), ex: sma(c, p.exitN), tr: sma(c, p.trendN) }; },
    warmup: (p) => Math.max(p.trendN, p.exitN, p.rsiN + 1),
    signal: (c, i, long, p) => {
      if (!long && c.r[i] < p.entry && c.c[i] > c.tr[i]) return { action: 'buy', reason: `RSI(${p.rsiN}) dropped to ${c.r[i].toFixed(0)} while price is above its ${p.trendN}-day average: dip in an uptrend.` };
      if (long && c.c[i] > c.ex[i]) return { action: 'sell', reason: `Price bounced above its ${p.exitN}-day average: take the rebound.` };
      return null;
    },
  },
  donchian: {
    name: 'Turtle breakout (Donchian channel)', ref: 'Algorithms #321, #322', params: { entryN: 20, exitN: 10 },
    desc: 'The Turtle Traders\' rule: buy when price closes above its highest high of the last 20 days; sell when it closes below its lowest low of the last 10.',
    prepare: (b, p) => {
      const hi = b.map((_, i) => (i >= p.entryN ? Math.max(...b.slice(i - p.entryN, i).map((x) => x.h)) : null));
      const lo = b.map((_, i) => (i >= p.exitN ? Math.min(...b.slice(i - p.exitN, i).map((x) => x.l)) : null));
      return { c: b.map((x) => x.c), hi, lo };
    },
    warmup: (p) => Math.max(p.entryN, p.exitN),
    signal: (c, i, long, p) => {
      if (!long && c.c[i] > c.hi[i]) return { action: 'buy', reason: `Closed at ${f2(c.c[i])}, above the ${p.entryN}-day high of ${f2(c.hi[i])}: breakout.` };
      if (long && c.c[i] < c.lo[i]) return { action: 'sell', reason: `Closed below the ${p.exitN}-day low of ${f2(c.lo[i])}: breakout failed or trend ended.` };
      return null;
    },
  },
  bollinger: {
    name: 'Bollinger Band mean reversion', ref: 'Algorithms #169, Indicators #46', params: { n: 20, k: 2 },
    desc: 'Buy when price closes below the lower Bollinger Band (unusually far below average); sell when it returns to the middle band.',
    prepare: (b, p) => { const c = b.map((x) => x.c); const m = sma(c, p.n); const sd = stdev(c, p.n); return { c, m, lo: m.map((v, i) => (v == null ? null : v - p.k * sd[i])) }; },
    warmup: (p) => p.n,
    signal: (c, i, long, p) => {
      if (!long && c.c[i] < c.lo[i]) return { action: 'buy', reason: `Closed at ${f2(c.c[i])}, below the lower band (${f2(c.lo[i])}): ${p.k} standard deviations under average.` };
      if (long && c.c[i] >= c.m[i]) return { action: 'sell', reason: `Back to the ${p.n}-day average (${f2(c.m[i])}): mean reversion done.` };
      return null;
    },
  },
  tsmom: {
    name: '12-month time-series momentum', ref: 'Quant #61', params: { lookback: 252, every: 21 },
    desc: 'Once a month, own the stock if it is up over the past year, otherwise hold cash. The research-backed trend rule used by many managed-futures funds.',
    prepare: (b) => ({ c: b.map((x) => x.c) }),
    warmup: (p) => p.lookback,
    signal: (c, i, long, p) => {
      if (i % p.every !== 0) return null;
      const r = c.c[i] / c.c[i - p.lookback] - 1;
      if (!long && r > 0) return { action: 'buy', reason: `Monthly check: up ${(r * 100).toFixed(1)}% over the lookback, so own it.` };
      if (long && r <= 0) return { action: 'sell', reason: `Monthly check: down ${(r * 100).toFixed(1)}% over the lookback, so go to cash.` };
      return null;
    },
  },
  faber: {
    name: '10-month moving-average timing (Faber)', ref: 'Algorithms #363', params: { n: 200, every: 21 },
    desc: 'Once a month, own the stock if it closes above its 200-day (about 10-month) average; otherwise hold cash. Designed to sidestep long bear markets.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { c, m: sma(c, p.n) }; },
    warmup: (p) => p.n,
    signal: (c, i, long, p) => {
      if (i % p.every !== 0) return null;
      if (!long && c.c[i] > c.m[i]) return { action: 'buy', reason: `Monthly check: price ${f2(c.c[i])} is above its ${p.n}-day average (${f2(c.m[i])}).` };
      if (long && c.c[i] < c.m[i]) return { action: 'sell', reason: `Monthly check: price fell below its ${p.n}-day average, so step aside.` };
      return null;
    },
  },
  emaCross: {
    name: 'EMA crossover (12/26)', ref: 'Algorithms #323, Indicators #2', params: { fast: 12, slow: 26 },
    desc: 'A faster version of the golden cross using exponential averages, which react quicker to new prices. More trades, earlier entries, more false signals.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { f: ema(c, p.fast), s: ema(c, p.slow) }; },
    warmup: (p) => Math.max(p.fast, p.slow),
    signal: (c, i, long, p) => {
      if (!long && c.f[i] > c.s[i]) return { action: 'buy', reason: `${p.fast}-day EMA (${f2(c.f[i])}) is above the ${p.slow}-day EMA (${f2(c.s[i])}).` };
      if (long && c.f[i] < c.s[i]) return { action: 'sell', reason: `${p.fast}-day EMA dropped below the ${p.slow}-day EMA.` };
      return null;
    },
  },
  rsiRev: {
    name: 'RSI 30/70 oversold bounce', ref: 'Indicators #21', params: { n: 14, entry: 30, exit: 70 },
    labels: { n: 'RSI period', entry: 'Buy when RSI below', exit: 'Sell when RSI above' },
    desc: 'The textbook RSI rule: buy when RSI says "oversold" (under 30), sell when it says "overbought" (over 70). Good for learning why textbook signals often fail in strong trends.',
    prepare: (b, p) => ({ r: rsi(b.map((x) => x.c), p.n) }),
    warmup: (p) => p.n + 1,
    signal: (c, i, long, p) => {
      if (!long && c.r[i] < p.entry) return { action: 'buy', reason: `RSI(${p.n}) is ${c.r[i].toFixed(0)}, below ${p.entry}: "oversold".` };
      if (long && c.r[i] > p.exit) return { action: 'sell', reason: `RSI(${p.n}) is ${c.r[i].toFixed(0)}, above ${p.exit}: "overbought".` };
      return null;
    },
  },
  double7: {
    name: 'Connors Double 7s', ref: 'Algorithms #342', params: { n: 7, trendN: 200 },
    labels: { n: 'Lookback (days)' },
    desc: 'Above the 200-day average, buy when the close is the lowest of the last 7 days; sell when it is the highest of the last 7. Simple short-term mean reversion.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { c, tr: sma(c, p.trendN) }; },
    warmup: (p) => Math.max(p.trendN, p.n),
    signal: (c, i, long, p) => {
      const w = c.c.slice(i - p.n + 1, i + 1);
      if (!long && c.c[i] === Math.min(...w) && c.c[i] > c.tr[i]) return { action: 'buy', reason: `Lowest close in ${p.n} days while above the ${p.trendN}-day average.` };
      if (long && c.c[i] === Math.max(...w)) return { action: 'sell', reason: `Highest close in ${p.n} days: take the bounce.` };
      return null;
    },
  },
  high52: {
    name: '52-week high breakout', ref: 'Quant #14', params: { lookback: 252, exitN: 50 },
    labels: { exitN: 'Exit when below this average' },
    desc: 'Buy when the stock closes at a new 52-week high (strength often continues); sell when it closes below its 50-day average.',
    prepare: (b, p) => { const c = b.map((x) => x.c); return { c, m: sma(c, p.exitN) }; },
    warmup: (p) => Math.max(p.lookback, p.exitN),
    signal: (c, i, long, p) => {
      const prior = Math.max(...c.c.slice(i - p.lookback, i));
      if (!long && c.c[i] > prior) return { action: 'buy', reason: `New 52-week closing high at ${f2(c.c[i])} (previous best ${f2(prior)}).` };
      if (long && c.c[i] < c.m[i]) return { action: 'sell', reason: `Closed below the ${p.exitN}-day average (${f2(c.m[i])}).` };
      return null;
    },
  },
  keltner: {
    name: 'Keltner Channel breakout', ref: 'Algorithms #332, Indicators #49', params: { n: 20, k: 2 },
    labels: { k: 'Channel width (ATRs)' },
    desc: 'Buy when price closes above its 20-day EMA plus 2 Average True Ranges (an unusually strong move); sell when it falls back below the EMA.',
    prepare: (b, p) => { const c = b.map((x) => x.c); const e = ema(c, p.n); const a = atr(b, p.n); return { c, e, up: e.map((v, i) => (v == null || a[i] == null ? null : v + p.k * a[i])) }; },
    warmup: (p) => p.n + 1,
    signal: (c, i, long, p) => {
      if (c.up[i] == null) return null;
      if (!long && c.c[i] > c.up[i]) return { action: 'buy', reason: `Closed at ${f2(c.c[i])}, above the upper channel (${f2(c.up[i])}): strong breakout.` };
      if (long && c.c[i] < c.e[i]) return { action: 'sell', reason: `Back below the ${p.n}-day EMA (${f2(c.e[i])}): momentum faded.` };
      return null;
    },
  },
  adxTrend: {
    name: 'ADX trend strength', ref: 'Algorithms #330, Indicators #12', params: { n: 14, adxMin: 25 },
    labels: { n: 'ADX period', adxMin: 'Minimum ADX' },
    desc: 'Only own the stock when a trend is both up (+DI above -DI) and strong (ADX above 25). Sell when the down-side takes over.',
    prepare: (b, p) => adx(b, p.n),
    warmup: (p) => 2 * p.n,
    signal: (c, i, long, p) => {
      if (c.adx[i] == null) return null;
      if (!long && c.adx[i] > p.adxMin && c.pdi[i] > c.mdi[i]) return { action: 'buy', reason: `ADX ${c.adx[i].toFixed(0)} shows a strong trend, and +DI (${c.pdi[i].toFixed(0)}) leads -DI (${c.mdi[i].toFixed(0)}).` };
      if (long && c.pdi[i] < c.mdi[i]) return { action: 'sell', reason: `-DI moved above +DI: sellers took control.` };
      return null;
    },
  },
  ichimoku: {
    name: 'Ichimoku cloud', ref: 'Algorithms #331, Indicators #16', params: {},
    desc: 'Japanese trend system: buy when price is above the cloud and the conversion line is above the base line; sell when price falls below the cloud.',
    prepare: (b) => ({ c: b.map((x) => x.c), ...ichimoku(b) }),
    warmup: () => 78,
    signal: (c, i, long) => {
      const a = c.spanA[i], b = c.spanB[i];
      if (a == null || b == null || c.ten[i] == null) return null;
      const top = Math.max(a, b), bot = Math.min(a, b);
      if (!long && c.c[i] > top && c.ten[i] > c.kij[i]) return { action: 'buy', reason: `Price ${f2(c.c[i])} is above the cloud (${f2(top)}) and the conversion line is above the base line.` };
      if (long && c.c[i] < bot) return { action: 'sell', reason: `Price fell below the cloud (${f2(bot)}).` };
      return null;
    },
  },
  williams: {
    name: 'Williams %R dip buying', ref: 'Indicators #24', params: { n: 14, entry: -90, exit: -20, trendN: 200 },
    labels: { n: '%R period', entry: 'Buy when %R below', exit: 'Sell when %R above' },
    desc: 'Above the 200-day average, buy when Williams %R is deeply oversold (under -90) and sell when it reaches overbought (above -20).',
    prepare: (b, p) => {
      const c = b.map((x) => x.c);
      const wr = b.map((_, i) => {
        if (i < p.n - 1) return null;
        const w = b.slice(i - p.n + 1, i + 1);
        const hi = Math.max(...w.map((x) => x.h)), lo = Math.min(...w.map((x) => x.l));
        return hi === lo ? -50 : ((hi - c[i]) / (hi - lo)) * -100;
      });
      return { c, wr, tr: sma(c, p.trendN) };
    },
    warmup: (p) => Math.max(p.trendN, p.n),
    signal: (c, i, long, p) => {
      if (!long && c.wr[i] < p.entry && c.c[i] > c.tr[i]) return { action: 'buy', reason: `%R at ${c.wr[i].toFixed(0)} (deeply oversold) while above the ${p.trendN}-day average.` };
      if (long && c.wr[i] > p.exit) return { action: 'sell', reason: `%R at ${c.wr[i].toFixed(0)}: overbought, take profits.` };
      return null;
    },
  },
  compass: {
    name: 'Compass Composite (four-vote ensemble)', ref: 'Compass "super formula": trend + momentum + alignment + calm',
    params: { trendN: 200, momN: 252, skipN: 21, fastN: 20, slowN: 50, volN: 20, volLongN: 252, volCap: 1.3, entry: 3, exit: 1 },
    labels: { trendN: 'Trend average (days)', momN: 'Momentum lookback (days)', skipN: 'Skip latest (days)', fastN: 'Fast EMA', slowN: 'Slow EMA', volN: 'Short volatility (days)', volLongN: 'Long volatility (days)', volCap: 'Calm if volatility ratio at most', entry: 'Buy at votes', exit: 'Sell at votes' },
    desc: 'Four classic edges vote at each close: price above its 200-day average (trend), up over the past year leaving out the latest month (momentum), 20-day EMA above the 50-day (alignment), and volatility no more than 1.3 times its yearly norm (calm). Buy at 3 or 4 votes, sell at 1 or 0. Built to sit out long, violent declines, not to beat buy-and-hold every year.',
    prepare: (b, p) => {
      const c = b.map((x) => x.c);
      return { c, tr: sma(c, p.trendN), f: ema(c, p.fastN), s: ema(c, p.slowN), vs: realizedVol(c, p.volN), vl: realizedVol(c, p.volLongN) };
    },
    warmup: (p) => Math.max(p.trendN, p.momN + 1, p.slowN, p.volLongN + 1),
    signal: (c, i, long, p) => {
      const v = compassVotes(c, i, p);
      if (!v) return null;
      if (!long && v.score >= p.entry) return { action: 'buy', reason: `${v.score} of 4 votes: ${v.text}.` };
      if (long && v.score <= p.exit) return { action: 'sell', reason: `Only ${v.score} of 4 votes left: ${v.text}.` };
      return null;
    },
  },
  ml: {
    name: 'Compass ML (walk-forward logistic + boosted model)', ref: 'Compass machine learning: 15 features, refit monthly, calibrated',
    params: { h: 20, entry: 0.55, exit: 0.45, step: 21 },
    labels: { h: 'Predict this many days ahead', entry: 'Buy when P(up) above', exit: 'Sell when P(up) below', step: 'Refit every (days)' },
    desc: 'A logistic regression and gradient-boosted stumps learn from 15 features (trend, momentum, RSI, MACD, volatility, ADX, distance from the high, volume, risk-adjusted return) whether the stock was higher 20 days later. They are refit on only the outcomes known by then, averaged, and calibrated on earlier predictions, so every probability is out of sample. Buy when the odds of "up" are high, sell when they drop.',
    prepare: (b, p) => ({ prob: walkForward(b, { h: p.h, step: p.step }).prob }),
    warmup: (p) => 253 + 252 + (p.h || 20),
    signal: (c, i, long, p) => {
      const pr = c.prob[i];
      if (pr == null) return null;
      if (!long && pr > p.entry) return { action: 'buy', reason: `The model gives ${(pr * 100).toFixed(0)}% odds of being higher in ${p.h} days (above ${(p.entry * 100).toFixed(0)}%).` };
      if (long && pr < p.exit) return { action: 'sell', reason: `Model odds fell to ${(pr * 100).toFixed(0)}% (below ${(p.exit * 100).toFixed(0)}%).` };
      return null;
    },
  },
  regime: {
    name: 'Regime switch (trend or mean reversion)', ref: 'Compass: ADX regime filter over Algorithms #323 and #341',
    params: { adxMin: 20, trendN: 200, fastN: 20, slowN: 50, rsiN: 2, entry: 10, exitN: 5, volCap: 1.5 },
    labels: { adxMin: 'Trending when ADX at least', trendN: 'Long-term average', fastN: 'Fast EMA', slowN: 'Slow EMA', rsiN: 'Dip RSI period', entry: 'Buy dips when RSI below', exitN: 'Dip exit average', volCap: 'Exit if volatility ratio above' },
    desc: 'First decide what kind of market it is. Trending (ADX at least 20): ride it while the 20-day EMA is above the 50-day and price is above its 200-day average. Ranging: buy short, sharp dips (RSI-2 below 10) above the 200-day and sell the bounce. In both, step aside when volatility jumps 1.5 times above its yearly norm.',
    prepare: (b, p) => regimeCtx(b, p),
    warmup: (p) => Math.max(p.trendN, p.slowN, 253, 28),
    signal: (c, i, long, p) => regimeSignal(c, i, long, p),
  },
  superEnsemble: {
    name: 'Compass Super Ensemble (Composite + ML + Regime)', ref: 'Compass "super algorithm": three engines vote',
    params: { h: 20, mlEntry: 0.55, adxMin: 20 },
    labels: { h: 'ML horizon (days)', mlEntry: 'ML votes yes above', adxMin: 'Regime: trending when ADX at least' },
    desc: 'Three independent engines vote at each close: the Compass Composite (3+ of its 4 edges), the ML model (odds of "up" above 55%), and the Regime switch\'s trend test. Buy when 2 of 3 agree. Sell when none agree, or when only one does and price is below its 200-day average. Built so no single model can drag you into a trade.',
    prepare: (b, p) => {
      const cp = STRATEGIES.compass.params;
      return { comp: STRATEGIES.compass.prepare(b, cp), cp, prob: walkForward(b, { h: p.h }).prob, reg: regimeCtx(b, { ...STRATEGIES.regime.params, adxMin: p.adxMin }) };
    },
    warmup: (p) => 253 + 252 + (p.h || 20),
    signal: (c, i, long, p) => {
      const e = superVotes(c, i, p);
      if (!e) return null;
      if (!long && e.count >= 2) return { action: 'buy', reason: `${e.count} of 3 engines say yes: ${e.text}.` };
      if (long && (e.count === 0 || (e.count === 1 && !e.above200))) return { action: 'sell', reason: `Support faded to ${e.count} of 3: ${e.text}.` };
      return null;
    },
  },
  quantEnsemble: {
    name: 'Compass Quant Ensemble v3 (continuous, volatility-targeted)', ref: 'Systematic trend/momentum forecasts, mean-variance rule weights, forecast diversification multiplier, volatility targeting',
    params: { volTarget: 20, window: 252, buffer: 10, smooth: 5, ml: 0, h: 20 },
    labels: { volTarget: 'Volatility target (% a year)', window: 'Days of rule returns used for weights', buffer: 'Trade only when the target moves by (% of account)', smooth: 'Forecast smoothing (days, 1 = none)', ml: 'Include the ML model (1 = yes)', h: 'ML horizon (days)' },
    desc: 'Ten rules (trend crossovers at four speeds, breakouts at three lengths, risk-adjusted 6- and 12-month momentum, short-term reversal; optionally the ML model) each give a continuous forecast, scaled so they speak the same units. Every month the rules are re-weighted by mean-variance on their own realised returns (covariance shrunk toward independence, no negative weights), boosted by a diversification multiplier, and the combined forecast sets a position sized to a volatility target. It holds partial positions, trades only when the target moves past a buffer, and goes to cash when no rule has an edge.',
    prepare: (b, p) => quantModel(b, { window: p.window, volTarget: (p.volTarget ?? 20) / 100, smooth: p.smooth, ml: !!p.ml, h: p.h }),
    // Rules join as they become ready (scaling needs 250 of their own values); weights need `window` days of returns.
    warmup: (p) => Math.max(300, (p.window || 252) + 2),
    target: (c, i) => c.target[i],
    explain: (c, i) => c.why(i),
    signal: (c, i, long) => {
      const t = c.target[i];
      if (t == null) return null;
      if (!long && t > 0.05) return { action: 'buy', reason: c.why(i) };
      if (long && t <= 0.05) return { action: 'sell', reason: c.why(i) };
      return null;
    },
  },
  quantEnsemble31: {
    name: 'Compass Quant Ensemble v3.1 (experimental)',
    ref: 'v3 + clustered, capped rule weights; rule-level costs; forecast-based FDM; volatility floor; optional long-bias floor and aggressive profile',
    params: { volTarget: 20, window: 756, buffer: 10, smooth: 5, ml: 0, h: 20, weights: 'handcrafted', refit: 252, ruleCosts: 1, maxRuleWeight: 25, fdmFrom: 'forecasts', volFloorPct: 5, floor: 0, offset: 0 },
    labels: {
      volTarget: 'Volatility target (% a year)', window: 'Days of history for rule weights', buffer: 'Trade only when the target moves by (% of account)',
      smooth: 'Forecast smoothing (days)', ml: 'Include the ML model as a rule (1 = yes)', h: 'ML horizon (days)', weights: 'Rule weights (mv, shrunk, handcrafted)',
      refit: 'Days between weight refits', ruleCosts: 'Charge each rule its trading costs (1 = yes)', maxRuleWeight: 'Max weight of one rule (%)',
      fdmFrom: 'Diversification multiplier from (returns, forecasts)', volFloorPct: 'Volatility floor percentile (%)', floor: 'Long-bias floor (0 = off)', offset: 'Forecast offset (0 = off)',
    },
    desc: 'Experimental successor to v3 with the same rules. Rule weights are grouped by similarity and capped instead of chasing recent returns, fast rules pay their own trading costs, and volatility has a floor so quiet spells do not cause oversized positions. Settings are chosen on older data and judged once on newer data (docs/ALGO_IMPROVEMENT_PLAYBOOK.md).',
    prepare: (b, p) => quantModel31(b, {
      window: p.window, refit: p.refit, volTarget: (p.volTarget ?? 20) / 100, smooth: p.smooth, ml: !!p.ml, h: p.h,
      weights: p.weights, ruleCosts: !!p.ruleCosts, maxRuleWeight: (p.maxRuleWeight ?? 100) / 100, fdmFrom: p.fdmFrom,
      volFloorPct: p.volFloorPct == null || p.volFloorPct === '' ? null : p.volFloorPct / 100, floor: p.floor, offset: p.offset,
    }),
    warmup: (p) => Math.max(300, (p.window || 252) + 2),
    target: (c, i) => c.target[i],
    explain: (c, i) => c.why(i),
    signal: (c, i, long) => {
      const t = c.target[i];
      if (t == null) return null;
      if (!long && t > 0.05) return { action: 'buy', reason: c.why(i) };
      if (long && t <= 0.05) return { action: 'sell', reason: c.why(i) };
      return null;
    },
  },
  superAdaptive: {
    name: 'Compass Super Ensemble v2 (adaptive weights)', ref: 'Compass: walk-forward reliability weighting, correlation-aware, regime-conditional, with abstention',
    params: { window: 252, entry: 0.6, exit: 0.3, minMembers: 3, minWeight: 0.25, ml: 1, h: 20 },
    labels: { window: 'Look-back for member reliability (days)', entry: 'Buy when weighted agreement reaches', exit: 'Sell when weighted agreement falls below', minMembers: 'Members with positive weight needed', minWeight: 'Abstain below total weight', ml: 'Include the ML model (1 = yes)', h: 'ML horizon (days)' },
    desc: 'Twelve rule strategies and the ML model are members. Every 5 days each member is scored only on returns it has already earned over the look-back (its Sharpe, in the current market state when there is enough history: above or below the 200-day average), shrunk toward zero when the record is short, and divided by how much it overlaps with the other trusted members so that look-alike strategies don\'t outvote everyone. Members with no edge get no weight. Buy when the weighted share of members that are long reaches the entry level; sell when it falls below the exit level, or when no member has earned enough trust (the ensemble abstains and stays in cash).',
    prepare: (b, p) => adaptivePrepare(b, p),
    warmup: (p) => 253 + (p.window || 252) + (p.ml ? (p.h || 20) : 0),
    signal: (c, i, long, p) => {
      const s = c.score[i];
      if (s == null) return null;
      const why = () => c.why(i);
      if (!long && c.wsum[i] >= p.minWeight && c.nPos[i] >= p.minMembers && s >= p.entry) return { action: 'buy', reason: `Weighted agreement ${(s * 100).toFixed(0)}% (needs ${(p.entry * 100).toFixed(0)}%): ${why()}.` };
      if (long && c.wsum[i] < p.minWeight) return { action: 'sell', reason: 'No member has earned enough trust recently; the ensemble abstains.' };
      if (long && s < p.exit) return { action: 'sell', reason: `Weighted agreement fell to ${(s * 100).toFixed(0)}%: ${why()}.` };
      return null;
    },
  },
  counselScore: {
    name: 'Compass Counsel score (the counsel, replayed)', ref: 'Compass: the trading counsel\'s own factors, every day of the history',
    params: { entry: 20, exit: 0, h: 20 },
    labels: { entry: 'Buy when the score is at least', exit: 'Sell when the score falls below', h: 'ML horizon (days)' },
    desc: 'The trading counsel\'s score (trend, momentum, mean reversion, volatility regime and the ML model, weighted by its proven skill) recomputed at every close with only the data known then. Buy at a long bias (+20), sell when it turns negative. This is how you check whether the counsel itself has an edge. The strategy poll is left out here, since it would need 19 backtests per day.',
    prepare: (b, p) => counselSeries(b, p),
    warmup: (p) => 253 + 252 + (p.h || 20),
    signal: (c, i, long, p) => {
      const sc = c.score[i];
      if (sc == null) return null;
      if (!long && sc >= p.entry) return { action: 'buy', reason: `Counsel score ${sc >= 0 ? '+' : '−'}${Math.abs(sc)} (at least +${p.entry}): ${c.why(i)}.` };
      if (long && sc < p.exit) return { action: 'sell', reason: `Counsel score fell to ${sc >= 0 ? '+' : '−'}${Math.abs(sc)}: ${c.why(i)}.` };
      return null;
    },
  },
  custom: {
    name: 'Build your own rule', ref: 'Your idea', params: {},
    desc: 'Combine an indicator, a condition and a level for entry and exit. Every rule is tested the same honest way.',
    prepare: (b, p) => ({ entry: ruleSeries(b, p.entry), exit: ruleSeries(b, p.exit) }),
    warmup: (p) => Math.max(ruleWarm(p.entry), ruleWarm(p.exit)) + 1,
    signal: (c, i, long, p) => {
      if (!long && ruleHit(c.entry, i, p.entry.op)) return { action: 'buy', reason: `Entry rule: ${describeRule(p.entry)}.` };
      if (long && ruleHit(c.exit, i, p.exit.op)) return { action: 'sell', reason: `Exit rule: ${describeRule(p.exit)}.` };
      return null;
    },
  },
};

// ------------------------------------------------------------------ the counsel score over history
/** The counsel's score at every bar, using only data known at that bar (ML skill from predictions already scored). */
export function counselSeries(b, p) {
  const core = prepareCore(b);
  const wf = walkForward(b, { h: p.h });
  const score = new Array(b.length).fill(null);
  let skill = 0, aucNow = null;
  for (let i = 0; i < b.length; i++) {
    if (wf.prob[i] == null) continue;
    if (i % 21 === 0) {
      const ps = [], ys = [];
      for (let k = 0; k + p.h <= i; k++) if (wf.prob[k] != null) { ps.push(wf.prob[k]); ys.push(wf.fwd[k] > 0 ? 1 : 0); }
      aucNow = ps.length >= 60 ? auc(ps, ys) : null;
      skill = skillFromAuc(aucNow);
    }
    const f = coreFactors(core, i);
    f.ml = mlFactor(wf.prob[i], skill, p.h, aucNow);
    score[i] = combine(f);
  }
  const why = (i) => {
    const f = coreFactors(core, i);
    const top = Object.entries(f).sort((x, y) => Math.abs(y[1].score) - Math.abs(x[1].score))[0];
    return top ? top[1].text.replace(/\.$/, '') : 'no factors';
  };
  return { score, why };
}

// ------------------------------------------------------------------ honest optimizer
/** Candidate values around a default: integers stay whole and at least 1; fractions keep two decimals. */
export function candidates(v) {
  const mult = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const out = mult.map((m) => (Number.isInteger(v) ? Math.max(1, Math.round(v * m)) : +(v * m).toFixed(2)));
  return [...new Set(out)];
}
export const NOT_OPTIMIZABLE = new Set(['buyhold', 'custom', 'ml', 'superEnsemble', 'superAdaptive', 'quantEnsemble', 'quantEnsemble31', 'counselScore']);

/**
 * Tune a strategy's settings with three locked windows:
 *   research (first 60%): one pass of coordinate search, maximising Sharpe (3+ trades);
 *   validation (60–80%): the 5 best research candidates (and the defaults) compete; the best validation Sharpe wins;
 *   final test (last 20%): reported once for the winner and the defaults, never used to choose.
 * Changing prices in the final 20% cannot change the choice (tested).
 */
export function optimize(bars, key, opt = {}) {
  if (NOT_OPTIMIZABLE.has(key)) throw new Error('This strategy has no settings to tune here.');
  const strat = STRATEGIES[key];
  const def = { ...strat.params };
  const n = bars.length;
  const c60 = Math.floor(n * 0.6), c80 = Math.floor(n * 0.8);
  const research = bars.slice(0, c60), throughVal = bars.slice(0, c80);
  const sharpeOn = (b, p, from) => {
    try {
      const r = backtest(b, key, p, opt);
      const m = metricsOf(b, r.curve, Math.max(r.start, from), b.length - 1, r.trades);
      return m && (from === 0 ? r.metrics.trades >= 3 : true) ? m.sharpe : -Infinity;
    } catch { return -Infinity; }
  };
  const score = (p) => sharpeOn(research, p, 0);
  const pool = [{ p: { ...def }, s: score(def) }];
  let best = pool[0];
  for (const k of Object.keys(def)) {
    for (const v of candidates(def[k])) {
      if (v === best.p[k]) continue;
      const p = { ...best.p, [k]: v };
      const cand = { p, s: score(p) };
      pool.push(cand);
      if (cand.s > best.s + 1e-9) best = cand;
    }
  }
  const uniq = [...new Map(pool.map((x) => [JSON.stringify(x.p), x])).values()].filter((x) => Number.isFinite(x.s)).sort((a, b) => b.s - a.s);
  const finalists = [...new Map([...uniq.slice(0, 5), pool[0]].map((x) => [JSON.stringify(x.p), x])).values()]
    .map((x) => ({ ...x, v: sharpeOn(throughVal, x.p, c60) }));
  const chosen = finalists.reduce((a, b) => (b.v > a.v + 1e-9 ? b : a), finalists.find((x) => JSON.stringify(x.p) === JSON.stringify(def)) || finalists[0]);
  const judge = (p) => {
    const r = backtest(bars, key, p, opt);
    const seg = (a, z) => ({ strat: metricsOf(bars, r.curve, Math.max(r.start, a), z, r.trades), bh: metricsOf(bars, r.bh, Math.max(r.start, a), z, []) });
    return { research: seg(0, c60), validation: seg(c60, c80), final: seg(c80, n - 1), outSample: seg(c80, n - 1), sharpe: r.metrics.sharpe };
  };
  const tuned = chosen.p;
  const changed = Object.keys(def).filter((k) => def[k] !== tuned[k]);
  const dates = { validationFrom: bars[c60].t.slice(0, 10), finalFrom: bars[c80].t.slice(0, 10) };
  return {
    key, defaults: def, tuned, changed, runs: pool.length, finalists: finalists.map((x) => ({ params: x.p, research: x.s, validation: x.v })),
    inSampleSharpe: { defaults: pool[0].s, tuned: chosen.s }, validationSharpe: { defaults: finalists.find((x) => JSON.stringify(x.p) === JSON.stringify(def))?.v ?? null, tuned: chosen.v },
    defaultsResult: judge(def), tunedResult: judge(tuned), splitDate: dates.finalFrom, ...dates,
  };
}

// ------------------------------------------------------------------ regime and ensemble helpers
function regimeCtx(b, p) {
  const c = b.map((x) => x.c);
  return { c, tr: sma(c, p.trendN), f: ema(c, p.fastN), s: ema(c, p.slowN), adx: adx(b, 14).adx, r: rsi(c, p.rsiN), ex: sma(c, p.exitN), vs: realizedVol(c, 20), vl: realizedVol(c, 252) };
}
/** Regime at bar i: 'trend' or 'range', and whether the trend engine is long. */
export function regimeAt(c, i, p) {
  if (c.tr[i] == null || c.adx[i] == null || c.f[i] == null || c.s[i] == null) return null;
  const trending = c.adx[i] >= p.adxMin;
  return { regime: trending ? 'trend' : 'range', trendLong: c.c[i] > c.tr[i] && c.f[i] > c.s[i], hot: c.vs[i] != null && c.vl[i] > 0 && c.vs[i] / c.vl[i] > p.volCap };
}
function regimeSignal(c, i, long, p) {
  const g = regimeAt(c, i, p);
  if (!g) return null;
  if (long && g.hot) return { action: 'sell', reason: `Volatility jumped above ${p.volCap}× its yearly norm: step aside.` };
  if (g.regime === 'trend') {
    if (!long && g.trendLong && !g.hot) return { action: 'buy', reason: `Trending market (ADX ${c.adx[i].toFixed(0)}): EMA ${p.fastN} above EMA ${p.slowN} and price above its ${p.trendN}-day average.` };
    if (long && !g.trendLong) return { action: 'sell', reason: 'Trend engine turned off: the EMAs crossed down or price fell below its long-term average.' };
    return null;
  }
  if (!long && !g.hot && c.r[i] != null && c.r[i] < p.entry && c.c[i] > c.tr[i]) return { action: 'buy', reason: `Ranging market (ADX ${c.adx[i].toFixed(0)}): RSI-${p.rsiN} at ${c.r[i].toFixed(0)}, a sharp dip above the ${p.trendN}-day average.` };
  if (long && c.ex[i] != null && c.c[i] > c.ex[i] && !g.trendLong) return { action: 'sell', reason: `Ranging market: price bounced above its ${p.exitN}-day average, take the reversion.` };
  return null;
}
/** The Super Ensemble's three votes at bar i. */
export function superVotes(c, i, p) {
  const v = compassVotes(c.comp, i, c.cp);
  const pr = c.prob[i];
  const g = regimeAt(c.reg, i, { ...STRATEGIES.regime.params, adxMin: p.adxMin });
  if (!v || pr == null || !g) return null;
  const votes = { composite: v.score >= 3, ml: pr > p.mlEntry, regime: g.trendLong && !g.hot };
  const yn = (x) => (x ? 'yes' : 'no');
  return { count: Object.values(votes).filter(Boolean).length, votes, prob: pr, compositeScore: v.score, above200: c.reg.c[i] > c.reg.tr[i],
    text: `Composite ${v.score}/4 ${yn(votes.composite)}, ML ${(pr * 100).toFixed(0)}% ${yn(votes.ml)}, regime ${g.regime}${g.trendLong ? ' and up' : ''} ${yn(votes.regime)}` };
}

/** The exact rule each strategy trades, as a formula. Shown in Strategy Lab and documented in the README. */
export const FORMULAS = {
  buyhold: 'Buy at the first open after warm-up; never sell.',
  smaCross: 'SMAₙ = mean of the last n closes. Hold while SMA_fast > SMA_slow; sell when SMA_fast < SMA_slow.',
  macd: 'MACD = EMA₁₂ − EMA₂₆; signal = EMA₉ of MACD; EMAₙ uses k = 2 ÷ (n + 1). Hold while MACD > signal.',
  rsi2: 'RSI = 100 − 100 ÷ (1 + avg gain ÷ avg loss), Wilder-smoothed. Buy when RSI₂ < 10 and close > SMA₂₀₀; sell when close > SMA₅.',
  donchian: 'Buy when close > highest high of the previous 20 days; sell when close < lowest low of the previous 10.',
  bollinger: 'Lower band = SMA₂₀ − 2σ₂₀ (σ = standard deviation of closes). Buy when close < lower band; sell when close ≥ SMA₂₀.',
  tsmom: 'Every 21 days: r = close ÷ close 252 days ago − 1. Own it if r > 0, else cash.',
  faber: 'Every 21 days: own it if close > SMA₂₀₀, else cash.',
  emaCross: 'Hold while EMA₁₂ > EMA₂₆; sell when EMA₁₂ < EMA₂₆.',
  rsiRev: 'Buy when RSI₁₄ < 30; sell when RSI₁₄ > 70.',
  double7: 'Above SMA₂₀₀: buy when the close is the lowest of the last 7; sell when it is the highest of the last 7.',
  high52: 'Buy when close > highest close of the previous 252 days; sell when close < SMA₅₀.',
  keltner: 'Upper channel = EMA₂₀ + 2 × ATR₂₀ (ATR = Wilder average of true range). Buy when close > upper; sell when close < EMA₂₀.',
  adxTrend: '+DI, −DI and ADX are Wilder-smoothed directional movement (14). Buy when ADX > 25 and +DI > −DI; sell when +DI < −DI.',
  ichimoku: 'Conversion = (9-day high + low) ÷ 2, base = 26-day, cloud = spans from 26 bars ago. Buy when close > cloud top and conversion > base; sell when close < cloud bottom.',
  williams: '%R = (highest high₁₄ − close) ÷ (high₁₄ − low₁₄) × −100. Above SMA₂₀₀: buy when %R < −90; sell when %R > −20.',
  compass: 'Votes: [close > SMA₂₀₀] + [close₂₁ days ago ÷ close₂₅₂ days ago > 1] + [EMA₂₀ > EMA₅₀] + [σ₂₀ ÷ σ₂₅₂ ≤ 1.3], where σₙ = std of daily log returns × √252. Buy at ≥ 3 votes; sell at ≤ 1.',
  ml: 'P = Platt(½ σ(b + Σ wⱼ zⱼ) + ½ σ(b₀ + Σ stumps)), zⱼ = standardised feature j (15 features); trained on samples i with i + h ≤ t (logistic refit every 21 days, stumps every 63); Platt fit on earlier out-of-sample predictions. Buy when P > 0.55; sell when P < 0.45.',
  regime: 'Trending if ADX₁₄ ≥ 20: hold while close > SMA₂₀₀ and EMA₂₀ > EMA₅₀. Ranging: buy when RSI₂ < 10 and close > SMA₂₀₀, sell when close > SMA₅. Always exit when σ₂₀ ÷ σ₂₅₂ > 1.5.',
  superEnsemble: 'Votes: [Composite ≥ 3 of 4] + [ML P(up) > 0.55] + [close > SMA₂₀₀ and EMA₂₀ > EMA₅₀ and σ₂₀ ÷ σ₂₅₂ ≤ 1.5]. Buy at ≥ 2; sell at 0, or at 1 with close < SMA₂₀₀.',
  quantEnsemble: 'fₖ = rule forecast scaled to mean |fₖ| = 10 (expanding window), capped ±20: EWMAC(f,4f) = (EMA_f − EMA_4f) ÷ σ_price for f = 8, 16, 32, 64; Breakout(n) = (close − range midpoint) ÷ range for n = 20, 80, 160; Momentum(n) = n-day return ÷ (σ_daily·√n) for n = 126, 252; Reversal = −(close − EMA₅) ÷ σ_price. Monthly: w ∝ max(0, Σ⁻¹μ) on the rules\' realised returns over the window, Σ shrunk 50% to its diagonal; FDM = 1 ÷ √(wᵀCw) ≤ 2.5. F = EWMA_smooth(clip(FDM·Σwₖfₖ, ±20)). Target weight = min(1, clip(F ÷ 10, 0, 2) × σ* ÷ σ), σ = 0.7·σ₃₆ + 0.3·σ₂₅₂. Rebalance at the next open when |target − current| > buffer; costs on the traded amount.',
  quantEnsemble31: 'Same rules and scaling as v3. Yearly: rules grouped by forecast correlation (average linkage, merge above ρ = 0.7), equal weight per group then per rule, each weight capped (25%) and renormalised; optional rule costs subtract |Δposition| × cost from each rule\'s returns. FDM = 1 ÷ √(wᵀCw) with C from forecast correlations floored at 0, ≤ 2.5. σ = max(0.7·σ₃₆ + 0.3·σ₂₅₂, 5th percentile of its own history). F = EWMA_smooth(clip(FDM·Σwₖfₖ + offset, ±20)); target = min(1, clip(F ÷ 10, 0, 2) × σ* ÷ σ), raised to floor × σ* ÷ σ when F > 0 if a floor is set.',
  superAdaptive: 'Members m = 12 rule strategies (+ ML if on), each long (1) or flat (0) at the close. Every 5 days, on the last W days of returns already earned: Sₘ = Sharpe of member m (in the current state, close vs SMA₂₀₀, when ≥ 60 such days), shrunk by n ÷ (n + 126); wₘ = max(0, Sₘ) ÷ (1 + mean positive correlation with other trusted members). Agreement = Σ wₘ·posₘ ÷ Σ wₘ. Buy when agreement ≥ entry, Σ wₘ ≥ minWeight and ≥ minMembers have wₘ > 0; sell when agreement < exit or Σ wₘ < minWeight.',
  counselScore: 'Score = 100 × Σ wₖ fₖ ÷ Σ wₖ over trend (0.2), momentum (0.2), ML (0.2), volatility (0.12), mean reversion (0.08), each fₖ in [−1, 1] as in the counsel; ML skill from the AUC of predictions already scored. Buy at ≥ +20; sell below 0.',
  custom: 'Your entry rule and exit rule, each "indicator A [above | below | crosses above | crosses below] indicator B".',
};

// ------------------------------------------------------------------ custom rules
export const RULE_INDICATORS = { close: 'Price', sma: 'SMA', ema: 'EMA', rsi: 'RSI', value: 'Number' };
export const RULE_OPS = { '>': 'is above', '<': 'is below', xa: 'crosses above', xb: 'crosses below' };

function series(bars, spec) {
  const c = bars.map((x) => x.c);
  if (spec.k === 'close') return c;
  if (spec.k === 'sma') return sma(c, spec.n);
  if (spec.k === 'ema') return ema(c, spec.n);
  if (spec.k === 'rsi') return rsi(c, spec.n);
  return c.map(() => Number(spec.v));
}
function ruleSeries(bars, rule) { return { a: series(bars, rule.a), b: series(bars, rule.b) }; }
function ruleWarm(rule) { return Math.max(rule.a.k === 'close' || rule.a.k === 'value' ? 1 : rule.a.n, rule.b.k === 'close' || rule.b.k === 'value' ? 1 : rule.b.n); }
function ruleHit(s, i, op) {
  const a = s.a[i], b = s.b[i], pa = s.a[i - 1], pb = s.b[i - 1];
  if (a == null || b == null) return false;
  if (op === '>') return a > b;
  if (op === '<') return a < b;
  if (pa == null || pb == null) return false;
  if (op === 'xa') return a > b && pa <= pb;
  if (op === 'xb') return a < b && pa >= pb;
  return false;
}
const side = (x) => (x.k === 'value' ? String(x.v) : x.k === 'close' ? 'price' : `${RULE_INDICATORS[x.k]}(${x.n})`);
export function describeRule(r) { return `${side(r.a)} ${RULE_OPS[r.op]} ${side(r.b)}`; }

// ------------------------------------------------------------------ the backtester
/**
 * Long-only, fully invested when in a trade. Signals at the close, fills at the next open.
 * opt: {
 *   costBps (per side, default 5) - legacy single cost parameter,
 *   spreadBps (default 1), impactBps (default 4) - new split cost model (total = spread + impact),
 *   maxVolumePct (0..1, default 0 = no cap) - max % of daily volume per trade,
 *   stopPct (0 = off), trailAtr (ATR multiple for trailing stop, 0 = off),
 *   volTarget (annualised %, 0 = off), start (first bar to trade)
 * }
 */
export function backtest(bars, key, params = {}, opt = {}) {
  const strat = STRATEGIES[key];
  if (!strat) throw new Error('Unknown strategy');
  const p = { ...strat.params, ...params };
  const ctx = strat.prepare(bars, p);
  const warm = Math.max(1, strat.warmup(p));
  const start = Math.max(warm, opt.start ?? warm);
  // Cost model v2: spreadBps + impactBps per side when either is given, else the legacy costBps (default 5).
  const costPerSide = (opt.spreadBps != null || opt.impactBps != null)
    ? ((opt.spreadBps ?? 1) + (opt.impactBps ?? 4)) / 1e4
    : (opt.costBps ?? 5) / 1e4;
  const maxVolPct = Math.max(0, Number(opt.maxVolumePct) || 0);
  if (strat.target) return targetBacktest(bars, key, strat, ctx, p, start, costPerSide);
  const stop = (opt.stopPct ?? 0) / 100;
  const trail = opt.trailAtr ?? 0;
  const vt = (opt.volTarget ?? 0) / 100;
  const atrS = trail > 0 ? atr(bars, 14) : null;
  const volS = vt > 0 ? realizedVol(bars.map((x) => x.c), 20) : null;
  let cash = 10000;
  let shares = 0;
  let entry = null;
  let peak = 0;
  let stoppedOut = false;
  let pending = null;
  const trades = [];
  const curve = [];
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (pending && i > 0) {
      if (pending.action === 'buy' && shares === 0) {
        // Apply volume cap if configured
        let frac = 1;
        if (maxVolPct > 0 && b.v > 0) {
          const maxShares = (b.v * maxVolPct) / b.o;
          const targetShares = cash / (b.o * (1 + costPerSide));
          frac = Math.min(1, maxShares / targetShares);
        }

        const px = b.o * (1 + costPerSide);
        // Volatility targeting: invest only target ÷ σ₂₀ of the account (decided with yesterday's σ), rest in cash.
        const sig = volS ? volS[i - 1] : null;
        const volFrac = vt > 0 && sig > 0 ? Math.min(1, vt / sig) : 1;
        frac = Math.min(frac, volFrac);

        shares = (cash * frac) / px; cash -= cash * frac;
        entry = { i, price: b.o, frac };
        peak = b.o;
        let reason = pending.reason;
        if (frac < 1) {
          const reasons = [];
          if (volFrac < 1) reasons.push(`Sized to ${(volFrac * 100).toFixed(0)}% of the account to hold volatility near ${(vt * 100).toFixed(0)}% a year.`);
          if (maxVolPct > 0 && frac < volFrac) reasons.push(`Capped at ${(maxVolPct * 100).toFixed(0)}% of daily volume.`);
          reason += ' ' + reasons.join(' ');
        }
        trades.push({ side: 'buy', i, t: b.t, price: b.o, reason, frac });
      } else if (pending.action === 'sell' && shares > 0) {
        cash += shares * b.o * (1 - costPerSide); shares = 0;
        trades.push({ side: 'sell', i, t: b.t, price: b.o, reason: pending.reason, pnlPct: (b.o * (1 - costPerSide)) / (entry.price * (1 + costPerSide)) * 100 - 100, bars: i - entry.i });
        entry = null;
      }
      pending = null;
    }
    // Trailing stop: highest close since entry minus k × ATR (yesterday's), checked against today's low.
    if (trail > 0 && shares > 0 && atrS[i - 1] != null && i > entry.i) {
      const level = peak - trail * atrS[i - 1];
      if (b.l <= level) {
        const px = Math.min(b.o, level);
        cash += shares * px * (1 - costPerSide); shares = 0;
        trades.push({ side: 'sell', i, t: b.t, price: px, reason: `Trailing stop: price fell ${trail} ATR below its best close since entry.`, pnlPct: (px * (1 - costPerSide)) / (entry.price * (1 + costPerSide)) * 100 - 100, bars: i - entry.i, stop: true });
        entry = null; stoppedOut = true;
      }
    }
    if (shares > 0) peak = Math.max(peak, b.c);
    if (stop > 0 && shares > 0 && b.l <= entry.price * (1 - stop)) {
      const px = Math.min(b.o, entry.price * (1 - stop));
      cash += shares * px * (1 - costPerSide); shares = 0;
      trades.push({ side: 'sell', i, t: b.t, price: px, reason: `Stop-loss: price fell ${(stop * 100).toFixed(1)}% below the entry.`, pnlPct: (px * (1 - costPerSide)) / (entry.price * (1 + costPerSide)) * 100 - 100, bars: i - entry.i, stop: true });
      entry = null; stoppedOut = true;
    }
    curve.push(cash + shares * b.c);
    if (i >= start - 1 && i < bars.length - 1) {
      if (stoppedOut) {
        // After a stop, wait for the strategy's own exit signal to reset before buying again (no instant re-entry).
        const reset = strat.signal(ctx, i, true, p);
        if (reset && reset.action === 'sell') stoppedOut = false;
      } else {
        const s = strat.signal(ctx, i, shares > 0, p);
        if (s) pending = s;
      }
    }
  }
  const from = Math.max(0, start - 1);
  // Benchmark on the same terms as the strategy: bought at the first tradable open (bar `start`), paying the same
  // cost, and flat at 10,000 before that.
  const bhIdx = Math.min(start, bars.length - 1);
  const bhShares = 10000 / (bars[bhIdx].o * (1 + costPerSide));
  const bh = bars.map((b, i) => (i < bhIdx ? 10000 : bhShares * b.c));
  return { key, params: p, start: from, trades, curve, bh, metrics: metricsOf(bars, curve, from, bars.length - 1, trades), bhMetrics: metricsOf(bars, bh, from, bars.length - 1, []), costPerSide };
}

/** Metrics for curve[a..b]. */
export function metricsOf(bars, curve, a, b, trades) {
  const seg = curve.slice(a, b + 1);
  if (seg.length < 2) return null;
  // Daily returns and drawdown come from risk.js, the single source of truth for risk measures.
  // (Sharpe here keeps the population standard deviation used since beta 0.7, so old results stay comparable.)
  const rets = returnsOf(seg);
  const mean = rets.reduce((x, y) => x + y, 0) / rets.length;
  const sd = Math.sqrt(rets.reduce((x, y) => x + (y - mean) ** 2, 0) / rets.length);
  const maxDD = drawdown(seg).maxDD;
  const years = Math.max((Date.parse(bars[b].t) - Date.parse(bars[a].t)) / (365.25 * 86400000), 1e-9);
  const total = seg.at(-1) / seg[0] - 1;
  const closed = trades.filter((t) => t.side === 'sell' && t.pnlPct != null && t.i >= a && t.i <= b);
  const inMarket = trades.length ? exposure(trades, a, b) : 1;
  const down = rets.filter((x) => x < 0);
  const dsd = Math.sqrt(down.reduce((x, y) => x + y * y, 0) / rets.length);
  const wins = closed.filter((t) => t.pnlPct > 0), losses = closed.filter((t) => t.pnlPct <= 0);
  const sumW = wins.reduce((x, t) => x + t.pnlPct, 0), sumL = -losses.reduce((x, t) => x + t.pnlPct, 0);
  const cagr = years >= 1 ? ((1 + total) ** (1 / years) - 1) * 100 : null;
  return {
    totalPct: total * 100,
    cagrPct: cagr,
    sortino: dsd > 0 ? (mean / dsd) * Math.sqrt(252) : 0,
    calmar: cagr != null && maxDD > 0 ? cagr / (maxDD * 100) : null,
    profitFactor: closed.length ? (sumL > 0 ? sumW / sumL : null) : null,
    avgWinPct: wins.length ? sumW / wins.length : null,
    avgLossPct: losses.length ? -sumL / losses.length : null,
    bestTradePct: closed.length ? Math.max(...closed.map((t) => t.pnlPct)) : null,
    worstTradePct: closed.length ? Math.min(...closed.map((t) => t.pnlPct)) : null,
    maxDDPct: maxDD * 100,
    sharpe: sd > 0 ? (mean / sd) * Math.sqrt(252) : 0,
    trades: closed.length,
    winRate: closed.length ? closed.filter((t) => t.pnlPct > 0).length / closed.length : null,
    avgTradePct: closed.length ? closed.reduce((x, t) => x + t.pnlPct, 0) / closed.length : null,
    exposurePct: inMarket * 100,
    years,
  };
}

function exposure(trades, a, b) {
  let inside = 0;
  let openAt = null;
  for (const t of trades) {
    if (t.side === 'buy') openAt = Math.max(t.i, a);
    else if (openAt != null) { inside += Math.max(0, Math.min(t.i, b) - openAt); openAt = null; }
  }
  if (openAt != null) inside += Math.max(0, b - openAt);
  return inside / Math.max(1, b - a);
}

/** Split the tested period: first 70% (where people usually tune) vs last 30% (the honest check). */
export function splitTest(bars, result, frac = 0.7) {
  const a = result.start;
  const b = bars.length - 1;
  const mid = a + Math.floor((b - a) * frac);
  return {
    inSample: { strat: metricsOf(bars, result.curve, a, mid, result.trades), bh: metricsOf(bars, result.bh, a, mid, []) },
    outSample: { strat: metricsOf(bars, result.curve, mid, b, result.trades), bh: metricsOf(bars, result.bh, mid, b, []) },
    splitDate: bars[mid].t.slice(0, 10),
  };
}

/** Plain-English verdict that teaches what the numbers mean. */
export function verdict(result, split) {
  const m = result.metrics, h = result.bhMetrics;
  const out = [];
  out.push(m.totalPct > h.totalPct
    ? `The strategy beat buy-and-hold here (${m.totalPct.toFixed(1)}% vs ${h.totalPct.toFixed(1)}%), after costs.`
    : `Buy-and-hold beat the strategy here (${h.totalPct.toFixed(1)}% vs ${m.totalPct.toFixed(1)}%), after costs. That is the most common result, and worth knowing before you trade it.`);
  if (m.maxDDPct < h.maxDDPct - 5) out.push(`It cut the worst drop from ${h.maxDDPct.toFixed(0)}% to ${m.maxDDPct.toFixed(0)}%. Smaller drops are easier to stick with, even when total return is lower.`);
  if (split && split.inSample.strat && split.outSample.strat) {
    const ins = split.inSample.strat.totalPct - split.inSample.bh.totalPct;
    const oos = split.outSample.strat.totalPct - split.outSample.bh.totalPct;
    if (ins > 0 && oos < 0) out.push(`Warning sign: it beat buy-and-hold before ${split.splitDate} but lagged after. Results that fade on newer data are often luck or overfitting.`);
    else if (ins > 0 && oos > 0) out.push(`It beat buy-and-hold both before and after ${split.splitDate}, which is more convincing than one good stretch. Next, test it on other stocks.`);
  }
  if (m.trades > 0 && m.trades < 10) out.push(`Only ${m.trades} completed trades. That is too few to judge; a handful of lucky trades can make any rule look good.`);
  if (m.exposurePct < 60) out.push(`It was in the market only ${m.exposurePct.toFixed(0)}% of the time, so part of its job is avoiding risk, not maximizing return.`);
  out.push('Past results never guarantee future ones. Use this to understand how a technique behaves, not to predict what it will do next.');
  return out;
}

// ------------------------------------------------------------------ Super Ensemble v2 (adaptive)
/** Members of the adaptive ensemble: rule strategies with default parameters (no meta-strategies, no look-ahead). */
export const ADAPTIVE_MEMBERS = ['smaCross', 'macd', 'rsi2', 'donchian', 'bollinger', 'tsmom', 'faber', 'emaCross', 'keltner', 'adxTrend', 'high52', 'williams'];

/** Long (1) / flat (0) decided at each close by running a strategy's own signals, frictionless. */
export function memberPositions(bars, key, params = {}) {
  const st = STRATEGIES[key];
  const p = { ...st.params, ...params };
  const ctx = st.prepare(bars, p);
  const warm = Math.max(1, st.warmup(p));
  const pos = new Array(bars.length).fill(null);
  let long = false;
  for (let i = warm; i < bars.length; i++) {
    const s = st.signal(ctx, i, long, p);
    if (s?.action === 'buy') long = true;
    else if (s?.action === 'sell') long = false;
    pos[i] = long ? 1 : 0;
  }
  return pos;
}

const sharpeOf = (xs) => {
  if (xs.length < 20) return 0;
  let m = 0; for (const x of xs) m += x; m /= xs.length;
  let v = 0; for (const x of xs) v += (x - m) ** 2; v /= xs.length - 1;
  return v > 0 ? (m / Math.sqrt(v)) * Math.sqrt(252) : 0;
};
const corrOf = (a, b) => {
  const n = a.length; if (n < 20) return 0;
  let ma = 0, mb = 0; for (let k = 0; k < n; k++) { ma += a[k]; mb += b[k]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let k = 0; k < n; k++) { const x = a[k] - ma, y = b[k] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
};

/**
 * Weights at bar i use only returns already realised by the close of bar i: member m earned pos[k−1]·r[k] on day k,
 * for k ≤ i. Recomputed every `step` bars and held in between.
 */
export function adaptivePrepare(b, p, step = 5) {
  const c = b.map((x) => x.c);
  const n = b.length;
  const s200 = sma(c, 200);
  const keys = [...ADAPTIVE_MEMBERS];
  const pos = keys.map((k) => memberPositions(b, k));
  if (p.ml) {
    const prob = walkForward(b, { h: p.h || 20 }).prob;
    keys.push('ml');
    pos.push(prob.map((x) => (x == null ? null : x > 0.55 ? 1 : 0)));
  }
  const r = c.map((x, i) => (i > 0 ? x / c[i - 1] - 1 : 0));
  const W = p.window || 252;
  const score = new Array(n).fill(null), wsum = new Array(n).fill(0), nPos = new Array(n).fill(0);
  const weightsAt = new Array(n).fill(null);
  let cur = null;
  for (let i = 0; i < n; i++) {
    if (i - W < 201) continue; // need the 200-day state for every day in the window
    if (cur == null || (i % step) === 0) {
      const state = c[i] > s200[i];
      const rets = pos.map((ps) => { const out = []; for (let k = i - W + 1; k <= i; k++) out.push(ps[k - 1] == null ? 0 : ps[k - 1] * r[k]); return out; });
      const same = []; for (let k = i - W + 1; k <= i; k++) same.push((c[k - 1] > s200[k - 1]) === state);
      const nSame = same.filter(Boolean).length;
      const raw = rets.map((xs) => {
        const sub = nSame >= 60 ? xs.filter((_, j) => same[j]) : xs;
        const sh = sharpeOf(sub);
        return Math.max(0, sh) * (sub.length / (sub.length + 126));
      });
      const trusted = raw.map((w, m) => (w > 0 ? m : -1)).filter((m) => m >= 0);
      const w = raw.map((wm, m) => {
        if (wm <= 0) return 0;
        const others = trusted.filter((j) => j !== m);
        if (!others.length) return wm;
        const pc = others.map((j) => Math.max(0, corrOf(rets[m], rets[j])));
        return wm / (1 + pc.reduce((a, x) => a + x, 0) / others.length);
      });
      cur = w;
    }
    weightsAt[i] = cur;
    let sw = 0, sp = 0, np = 0;
    for (let m = 0; m < keys.length; m++) {
      if (pos[m][i] == null || cur[m] <= 0) continue;
      sw += cur[m]; sp += cur[m] * pos[m][i]; np++;
    }
    wsum[i] = sw; nPos[i] = np;
    score[i] = sw > 0 ? sp / sw : 0;
  }
  const why = (i) => {
    const w = weightsAt[i];
    if (!w) return 'warming up';
    const tot = w.reduce((a, x) => a + x, 0) || 1;
    const top = keys.map((k, m) => ({ k, share: w[m] / tot, long: pos[m][i] === 1 })).filter((x) => x.share > 0).sort((a, b) => b.share - a.share).slice(0, 3);
    return top.length ? `top members ${top.map((x) => `${STRATEGIES[x.k]?.name?.split(' (')[0] || 'ML model'} ${(x.share * 100).toFixed(0)}% ${x.long ? 'long' : 'flat'}`).join(', ')}` : 'no trusted members';
  };
  return { score, wsum, nPos, weightsAt, keys, why };
}

// ------------------------------------------------------------------ continuous (target-weight) backtests
/**
 * For strategies that set a target weight (0–1 of the account) at each close instead of all-in/all-out signals.
 * The target decided at the close of bar i is traded at the open of bar i+1, only when it differs from the current
 * weight by more than the buffer (or goes to zero), paying `cost` on the traded amount. Round trips (from flat to
 * invested and back to flat) are reported as trades with their result; partial adjustments carry the weights.
 * Stops and the separate volatility-target option don't apply: the strategy sizes itself.
 */
export function targetBacktest(bars, key, strat, ctx, p, start, cost) {
  const buffer = (p.buffer ?? 10) / 100;
  let cash = 10000, shares = 0, pending = null;
  let tripStart = null, tripCost = 0, tripProceeds = 0;
  const trades = [], curve = [], weights = [];
  let traded = 0;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    if (pending != null && i > 0) {
      const eq = cash + shares * b.o;
      const w = eq > 0 ? (shares * b.o) / eq : 0;
      const tgt = pending.w;
      if ((tgt <= 0.0001 && shares > 0) || (Math.abs(tgt - w) > buffer)) {
        const desiredValue = tgt * eq;
        const delta = desiredValue - shares * b.o;
        if (delta > 0) {
          const spend = Math.min(cash, delta);
          const px = b.o * (1 + cost);
          const add = spend / px;
          if (shares === 0) { tripStart = { i, t: b.t }; tripCost = 0; tripProceeds = 0; }
          shares += add; cash -= spend; tripCost += spend; traded += spend / eq;
          trades.push({ side: 'buy', i, t: b.t, price: b.o, weightFrom: w, weightTo: tgt, reason: `Target ${(tgt * 100).toFixed(0)}% of the account (from ${(w * 100).toFixed(0)}%): ${pending.reason}`, frac: tgt });
        } else if (delta < 0) {
          const sell = tgt <= 0.0001 ? shares : Math.min(shares, -delta / b.o);
          const proceeds = sell * b.o * (1 - cost);
          shares -= sell; cash += proceeds; tripProceeds += proceeds; traded += (sell * b.o) / eq;
          const closed = shares <= 1e-12;
          if (closed) shares = 0;
          const t = { side: 'sell', i, t: b.t, price: b.o, weightFrom: w, weightTo: closed ? 0 : tgt, reason: `${closed ? 'Exit to cash' : `Trim to ${(tgt * 100).toFixed(0)}%`} (from ${(w * 100).toFixed(0)}%): ${pending.reason}` };
          if (closed && tripStart) { t.pnlPct = (tripProceeds / tripCost) * 100 - 100; t.bars = i - tripStart.i; tripStart = null; }
          else t.pnlPct = null;
          trades.push(t);
        }
      }
      pending = null;
    }
    const eqClose = cash + shares * b.c;
    curve.push(eqClose);
    weights.push(eqClose > 0 ? (shares * b.c) / eqClose : 0);
    if (i >= start - 1 && i < bars.length - 1) {
      const tgt = strat.target(ctx, i, p);
      if (tgt != null) pending = { w: Math.max(0, Math.min(1, tgt)), reason: strat.explain ? strat.explain(ctx, i, p) : '' };
    }
  }
  const from = Math.max(0, start - 1);
  const bhIdx = Math.min(start, bars.length - 1);
  const bhShares = 10000 / (bars[bhIdx].o * (1 + cost));
  const bh = bars.map((b, i) => (i < bhIdx ? 10000 : bhShares * b.c));
  const metrics = metricsOf(bars, curve, from, bars.length - 1, trades);
  if (metrics) {
    const seg = weights.slice(from);
    metrics.exposurePct = (seg.reduce((a, x) => a + x, 0) / Math.max(1, seg.length)) * 100;
    metrics.avgWeightPct = metrics.exposurePct;
    // Turnover: sum of traded amounts as a fraction of the account at the time, per year (1 = the whole account once).
    metrics.turnoverPerYear = metrics.years > 0 ? traded / metrics.years : null;
    metrics.rebalances = trades.filter((t) => t.i >= from).length;
  }
  return { key, params: p, start: from, trades, curve, bh, weights, continuous: true, metrics, bhMetrics: metricsOf(bars, bh, from, bars.length - 1, []) };
}
