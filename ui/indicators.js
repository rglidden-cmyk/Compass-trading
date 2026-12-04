// Chart indicators. Classic indicators are computed here; the quantitative overlays call the same functions the
// strategies use (quant31.js, strategies.js), so what is drawn is the model's actual output. Every value at index t
// uses data up to t only.
import { kalmanTrend, linearTrend, yangZhangVol } from '../quant31.js';
import { atr as atrW, adx as adxW } from '../strategies.js';

export function sma(x, n) {
  const out = new Array(x.length).fill(null); let s = 0;
  for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
export function ema(x, n) {
  const out = new Array(x.length).fill(null), k = 2 / (n + 1); let prev = null, seen = 0, acc = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]; if (v == null) continue;
    if (prev == null) { acc += v; seen++; if (seen === n) { prev = acc / n; out[i] = prev; } continue; }
    prev = v * k + prev * (1 - k); out[i] = prev;
  }
  return out;
}
export function bollinger(x, n = 20, k = 2) {
  const mid = sma(x, n), up = new Array(x.length).fill(null), lo = new Array(x.length).fill(null);
  for (let i = n - 1; i < x.length; i++) { let q = 0; for (let j = i - n + 1; j <= i; j++) q += (x[j] - mid[i]) ** 2; const sd = Math.sqrt(q / n); up[i] = mid[i] + k * sd; lo[i] = mid[i] - k * sd; }
  return { mid, up, lo };
}
/** Wilder RSI. */
export function rsi(x, n = 14) {
  const out = new Array(x.length).fill(null); let g = 0, l = 0;
  for (let i = 1; i < x.length; i++) {
    const d = x[i] - x[i - 1], up = Math.max(0, d), dn = Math.max(0, -d);
    if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } continue; }
    g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function macd(x, f = 12, s = 26, sig = 9) {
  const a = ema(x, f), b = ema(x, s), line = x.map((_, i) => (a[i] != null && b[i] != null ? a[i] - b[i] : null));
  const signal = ema(line, sig), hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
  return { line, signal, hist };
}
export const atr = (bars, n = 14) => atrW(bars, n);
export const adx = (bars, n = 14) => adxW(bars, n);
export function drawdown(x) { let peak = -Infinity; return x.map((v) => { peak = Math.max(peak, v); return v / peak - 1; }); }
export function rollingVol(x, n = 21) {
  const r = x.map((v, i) => (i ? Math.log(v / x[i - 1]) : null)), out = new Array(x.length).fill(null);
  for (let i = n; i < x.length; i++) { let m = 0; for (let j = i - n + 1; j <= i; j++) m += r[j]; m /= n; let q = 0; for (let j = i - n + 1; j <= i; j++) q += (r[j] - m) ** 2; out[i] = Math.sqrt((q / (n - 1)) * 252); }
  return out;
}
/**
 * Momentum regime per day, the same definition as the regime challenger in portfolio-trend.js: the signs of the
 * 12-month (252-day) and 1-month (21-day) returns. 0 bull (+,+), 1 bear (−,−), 2 correction (+,−), 3 rebound (−,+).
 */
export function regimes(x) {
  return x.map((c, t) => { if (t < 252 || !c || !x[t - 252] || !x[t - 21]) return null; const slow = c / x[t - 252] - 1, fast = c / x[t - 21] - 1; return slow >= 0 ? (fast >= 0 ? 0 : 2) : (fast >= 0 ? 3 : 1); });
}
export const REGIMES = [{ k: 0, name: 'Bull', color: '#20C997' }, { k: 1, name: 'Bear', color: '#F06464' }, { k: 2, name: 'Correction', color: '#E8B45B' }, { k: 3, name: 'Rebound', color: '#49C6DC' }];
export const kalman = (x) => kalmanTrend(x);
export const linTrend = (x) => linearTrend(x, 252);
export const yzVol = (bars) => yangZhangVol(bars, 60);

/** Per-regime statistics of next-day returns (state known at the close of day t, return t→t+1: no look-ahead). */
export function regimeStats(close, states, bench = null) {
  const out = REGIMES.map((g) => ({ ...g, n: 0, r: [], b: [] }));
  for (let t = 0; t < close.length - 1; t++) {
    const s = states[t]; if (s == null) continue;
    out[s].n++; out[s].r.push(close[t + 1] / close[t] - 1);
    if (bench && bench[t] != null && bench[t + 1] != null) out[s].b.push(bench[t + 1] / bench[t] - 1);
  }
  const ann = (a) => { if (a.length < 2) return null; const m = a.reduce((x, y) => x + y, 0) / a.length; const sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); return { ret: m * 252, vol: sd * Math.sqrt(252), sharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : null, worst: Math.min(...a) }; };
  const total = out.reduce((a, g) => a + g.n, 0);
  return out.map((g) => ({ k: g.k, name: g.name, color: g.color, n: g.n, share: total ? g.n / total : 0, s: ann(g.r), b: ann(g.b) }));
}
