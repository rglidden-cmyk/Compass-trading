// Portfolio-level backtesting: many assets, periodic rebalancing, selection rules, weighting schemes and constraints.
// Pure: no DOM. Runs in the worker. Same honesty rules as the single-stock backtester: weights are decided at a
// close with data up to that close, traded at the next open, and every traded dollar pays costs.
import { sma } from './core.js';
import { prepareCore, coreFactors, combine } from './factors.js';
import { SECTOR_MAP } from './analytics.js';

const day = (t) => String(t).slice(0, 10);

/**
 * Align several daily series on the union of their dates. A missing bar leaves that asset untradable that day
 * (its last close still values the position) and is counted in `gaps`, never silently filled with a fake price.
 */
export function alignSeries(series) {
  const dates = [...new Set(series.flatMap((x) => x.bars.map((b) => day(b.t))))].sort();
  const idx = new Map(dates.map((d, i) => [d, i]));
  const syms = series.map((x) => x.s);
  const open = syms.map(() => new Array(dates.length).fill(null));
  const close = syms.map(() => new Array(dates.length).fill(null));
  const gaps = syms.map(() => 0);
  series.forEach((x, k) => { for (const b of x.bars) { const i = idx.get(day(b.t)); open[k][i] = b.o; close[k][i] = b.c; } });
  // Carry-forward copy for valuation only; `close` keeps the nulls so signals never use a carried price as new data.
  const mark = close.map((row, k) => { let last = null; return row.map((v, i) => { if (v == null) { if (last != null && i > 0) gaps[k]++; return last; } last = v; return v; }); });
  return { dates, syms, open, close, mark, gaps };
}

const logRets = (c, from, to) => { const out = []; for (let i = from + 1; i <= to; i++) if (c[i] != null && c[i - 1] != null && c[i - 1] > 0) out.push(Math.log(c[i] / c[i - 1])); return out; };
const sdv = (x) => { if (x.length < 2) return 0; const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };

/** Sample covariance of daily log returns over the window ending at t, shrunk towards its diagonal for stability. */
export function covariance(close, ids, t, window, shrink = 0.2) {
  const R = ids.map((k) => { const r = []; for (let i = t - window + 1; i <= t; i++) { const a = close[k][i - 1], b = close[k][i]; r.push(a > 0 && b > 0 ? Math.log(b / a) : 0); } return r; });
  const n = R[0]?.length || 0;
  const mu = R.map((r) => r.reduce((a, b) => a + b, 0) / Math.max(1, n));
  return R.map((ri, a) => R.map((rj, b) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += (ri[i] - mu[a]) * (rj[i] - mu[b]);
    const c = s / Math.max(1, n - 1);
    return a === b ? c : c * (1 - shrink);
  }));
}

const matVec = (M, w) => M.map((row) => row.reduce((a, v, j) => a + v * w[j], 0));

/** Equal risk contribution (risk parity), long-only, by multiplicative updates. */
export function riskParity(cov, iters = 200) {
  const n = cov.length;
  let w = cov.map((row, i) => 1 / Math.sqrt(Math.max(1e-12, row[i])));
  const norm = (v) => { const s = v.reduce((a, b) => a + b, 0); return v.map((x) => x / s); };
  w = norm(w);
  for (let it = 0; it < iters; it++) {
    const m = matVec(cov, w);
    const rc = w.map((wi, i) => wi * m[i]);
    const target = rc.reduce((a, b) => a + b, 0) / n;
    w = norm(w.map((wi, i) => wi * Math.sqrt(target / Math.max(1e-18, rc[i]))));
  }
  return w;
}

/** Long-only minimum variance with a per-asset cap, by projected gradient descent on the capped simplex. */
export function minVariance(cov, cap = 1, iters = 400) {
  const n = cov.length;
  let w = new Array(n).fill(1 / n);
  const scale = Math.max(...cov.map((r, i) => r[i])) || 1;
  for (let it = 0; it < iters; it++) {
    const g = matVec(cov, w);
    w = projectCapped(w.map((wi, i) => wi - (0.5 / scale) * g[i]), cap);
  }
  return w;
}

/** Euclidean projection onto { w ≥ 0, Σw = 1, w ≤ cap } (bisection on the shift). */
export function projectCapped(v, cap = 1) {
  const c = Math.max(cap, 1 / v.length);
  let lo = Math.min(...v) - c, hi = Math.max(...v);
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const s = v.reduce((a, x) => a + Math.min(c, Math.max(0, x - mid)), 0);
    if (s > 1) lo = mid; else hi = mid;
  }
  return v.map((x) => Math.min(c, Math.max(0, x - hi)));
}

/**
 * Apply a per-asset cap and a per-sector cap. Weight above a cap is redistributed pro rata to assets with room;
 * whatever can't be placed stays in cash. Returns weights summing to ≤ 1.
 */
export function applyCaps(w, syms, maxWeight = 1, maxSector = 1, sectors = SECTOR_MAP) {
  // Broad index, bond and gold funds aren't a sector: each counts as its own group.
  const grp = (sym) => { const g = sectors[sym]; return !g || g === 'Broad market' || g === 'Bonds and gold' ? sym : g; };
  let out = [...w];
  for (let pass = 0; pass < 10; pass++) {
    let excess = 0;
    out = out.map((x) => { if (x > maxWeight) { excess += x - maxWeight; return maxWeight; } return x; });
    const bySector = {};
    out.forEach((x, i) => { const s = grp(syms[i]); bySector[s] = (bySector[s] || 0) + x; });
    out = out.map((x, i) => { const s = grp(syms[i]); if (bySector[s] > maxSector) { const keep = x * (maxSector / bySector[s]); excess += x - keep; return keep; } return x; });
    if (excess < 1e-12) break;
    const room = out.map((x, i) => { const s = grp(syms[i]); return x > 0 && x < maxWeight && (bySector[s] || 0) < maxSector - 1e-12 ? maxWeight - x : 0; });
    const totalRoom = room.reduce((a, b) => a + b, 0);
    if (totalRoom < 1e-12) break; // nowhere to put it: cash
    out = out.map((x, i) => x + (room[i] / totalRoom) * Math.min(excess, totalRoom));
  }
  return out;
}

export const SELECTIONS = {
  all: 'Every asset',
  momentum: 'Cross-sectional momentum (top K by 12-1 month return, positive only)',
  trend: 'Trend filter (assets above their 200-day average)',
  lowvol: 'Low volatility (K calmest by 63-day volatility)',
  score: 'Counsel score (top K by the counsel\'s core factors, positive only)',
};
export const WEIGHTINGS = { equal: 'Equal weight', invvol: 'Inverse volatility', riskparity: 'Risk parity (equal risk contribution)', minvar: 'Minimum variance (long-only)' };

/**
 * cfg: { select, topK = 5, weighting, rebalance = 21, maxWeight = 0.35, maxSector = 0.5, spreadBps (default 1), impactBps (default 4), costBps (legacy, default 5), volWindow = 63, sectors }
 * Returns { dates, curve, start, rebalances: [{ date, weights: {sym: w}, why }], turnover (per year), costPaid, gaps, exposure[] }.
 */
export function portfolioBacktest(series, cfg = {}) {
  // Cost model v2: support both legacy costBps and new spreadBps/impactBps
  const spread = cfg.spreadBps ?? 1;
  const impact = cfg.impactBps ?? 4;
  const legacyCost = cfg.costBps ?? 5;
  let costPerSide;
  if (cfg.spreadBps != null || cfg.impactBps != null) {
    costPerSide = (spread + impact) / 1e4;
  } else {
    costPerSide = legacyCost / 1e4;
  }
  const c = { select: 'all', topK: 5, weighting: 'equal', rebalance: 21, maxWeight: 0.35, maxSector: 0.5, spreadBps: spread, impactBps: impact, costBps: legacyCost, volWindow: 63, sectors: SECTOR_MAP, ...cfg };
  const A = alignSeries(series);
  const n = A.dates.length, m = A.syms.length;
  const needs = { all: 1, momentum: 253, trend: 200, lowvol: c.volWindow + 1, score: 253 }[c.select] ?? 1;
  const warm = Math.max(needs, c.volWindow + 1);
  if (n < warm + 30) throw new Error('Not enough shared history for these settings.');
  // Trend filter: 200-day average of the valuation price (an asset needs 200 days of its own history; see targetWeights).
  const sma200 = c.select === 'trend' ? A.mark.map((row) => sma(row.map((v) => v ?? 0), 200)) : null;
  const cores = c.select === 'score' ? series.map((x) => ({ core: prepareCore(x.bars), map: new Map(x.bars.map((b, i) => [day(b.t), i])) })) : null;
  let cash = 10000;
  const shares = new Array(m).fill(0);
  const curve = new Array(n).fill(10000);
  const exposure = new Array(n).fill(0);
  const rebalances = [];
  let traded = 0, costPaid = 0, pending = null;
  for (let t = 0; t < n; t++) {
    if (pending) {
      // Trade at today's open (assets without an open today keep their old position).
      const px = A.syms.map((_, k) => A.open[k][t] ?? null);
      const val = cash + shares.reduce((a, s, k) => a + s * (px[k] ?? A.mark[k][t - 1] ?? 0), 0);
      // Size targets on equity net of this rebalance's own costs, so a fully invested book never borrows to pay them.
      let net = val;
      for (let it = 0; it < 4; it++) {
        const tradedValue = A.syms.reduce((a, _, k) => (px[k] == null ? a : a + Math.abs((pending[k] * net) / px[k] - shares[k]) * px[k]), 0);
        net = val - tradedValue * costPerSide;
      }
      for (let k = 0; k < m; k++) {
        if (px[k] == null) continue;
        const target = (pending[k] * net) / px[k];
        const dv = Math.abs(target - shares[k]) * px[k];
        traded += dv / val; costPaid += dv * costPerSide; cash -= (target - shares[k]) * px[k] + dv * costPerSide;
        shares[k] = target;
      }
      pending = null;
    }
    const invested = shares.reduce((a, s, k) => a + s * (A.mark[k][t] ?? 0), 0);
    curve[t] = cash + invested;
    exposure[t] = curve[t] > 0 ? invested / curve[t] : 0;
    if (t >= warm && t < n - 1 && (t - warm) % c.rebalance === 0) {
      const { weights, why } = targetWeights(A, t, c, sma200, cores);
      pending = weights;
      rebalances.push({ date: A.dates[t], weights: Object.fromEntries(A.syms.map((s, k) => [s, weights[k]]).filter(([, w]) => w > 1e-6)), why });
    }
  }
  const years = (n - warm) / 252;
  return { dates: A.dates, syms: A.syms, curve, start: warm, rebalances, turnover: years > 0 ? traded / years : 0, costPaid, gaps: Object.fromEntries(A.syms.map((s, k) => [s, A.gaps[k]])), exposure, config: c };
}

function targetWeights(A, t, c, sma200, cores) {
  const m = A.syms.length;
  const live = A.syms.map((_, k) => A.close[k][t] != null && A.close[k][t - c.volWindow] != null);
  let pick = A.syms.map((_, k) => k).filter((k) => live[k]);
  let why = '';
  const vol = (k) => sdv(logRets(A.close[k], t - c.volWindow, t)) * Math.sqrt(252);
  if (c.select === 'momentum') {
    const mom = (k) => (A.close[k][t - 21] && A.close[k][t - 252] ? A.close[k][t - 21] / A.close[k][t - 252] - 1 : null);
    pick = pick.filter((k) => mom(k) != null && mom(k) > 0).sort((a, b) => mom(b) - mom(a)).slice(0, c.topK);
    why = pick.length ? `Top ${pick.length} by 12-1 month return: ${pick.map((k) => `${A.syms[k]} ${(mom(k) * 100).toFixed(0)}%`).join(', ')}` : 'No asset has positive 12-1 month momentum: cash';
  } else if (c.select === 'trend') {
    pick = pick.filter((k) => A.close[k][t - 200] != null && sma200[k][t] != null && A.close[k][t] > sma200[k][t]);
    why = pick.length ? `Above the 200-day average: ${pick.map((k) => A.syms[k]).join(', ')}` : 'Nothing above its 200-day average: cash';
  } else if (c.select === 'lowvol') {
    pick = pick.sort((a, b) => vol(a) - vol(b)).slice(0, c.topK);
    why = `Calmest ${pick.length}: ${pick.map((k) => `${A.syms[k]} ${(vol(k) * 100).toFixed(0)}%`).join(', ')}`;
  } else if (c.select === 'score') {
    const sc = (k) => { const i = cores[k].map.get(A.dates[t]); return i == null ? null : combine(coreFactors(cores[k].core, i)); };
    const s = Object.fromEntries(pick.map((k) => [k, sc(k)]));
    pick = pick.filter((k) => s[k] != null && s[k] > 0).sort((a, b) => s[b] - s[a]).slice(0, c.topK);
    why = pick.length ? `Top ${pick.length} by counsel score: ${pick.map((k) => `${A.syms[k]} ${s[k] > 0 ? '+' : ''}${s[k]}`).join(', ')}` : 'No asset has a positive counsel score: cash';
  } else why = `All ${pick.length} assets`;
  const w = new Array(m).fill(0);
  if (!pick.length) return { weights: w, why };
  let sub;
  if (c.weighting === 'invvol') { const iv = pick.map((k) => 1 / Math.max(1e-6, vol(k))); const s = iv.reduce((a, b) => a + b, 0); sub = iv.map((x) => x / s); }
  else if (c.weighting === 'riskparity' && pick.length > 1) sub = riskParity(covariance(A.mark, pick, t, c.volWindow));
  else if (c.weighting === 'minvar' && pick.length > 1) sub = minVariance(covariance(A.mark, pick, t, c.volWindow), c.maxWeight);
  else sub = pick.map(() => 1 / pick.length);
  pick.forEach((k, j) => { w[k] = sub[j]; });
  const capped = applyCaps(w, A.syms, c.maxWeight, c.maxSector, c.sectors);
  const cashShare = 1 - capped.reduce((a, b) => a + b, 0);
  return { weights: capped, why: `${why}. ${WEIGHTINGS[c.weighting]}${cashShare > 0.005 ? `; ${(cashShare * 100).toFixed(0)}% cash after caps` : ''}.` };
}

/** Pairwise correlation of daily returns over the last `window` days, from aligned closes. */
export function correlationMatrix(A, window = 252) {
  const t = A.dates.length - 1;
  const ids = A.syms.map((_, k) => k);
  const cov = covariance(A.mark, ids, t, Math.min(window, t), 0);
  return cov.map((row, i) => row.map((v, j) => v / Math.sqrt(Math.max(1e-18, cov[i][i] * cov[j][j]))));
}