// Diversified trend portfolio (docs/ALGO_IMPROVEMENT_PLAYBOOK.md Part 4.1): run the Quant Ensemble on many different
// assets at once and combine them. The single biggest structural improvement available: a trend rule with Sharpe
// ~0.3 on one asset can reach roughly SR × √(N / (1 + (N−1)ρ̄)) across N weakly correlated assets.
//
// Every decision at the close of day t uses data up to t only; the weights then earn day t+1's returns.
//   1. Per asset: quantModel31 target (0–1 of capital at the asset volatility target).
//   2. Instrument weights, refit yearly on the trailing 3 years: assets clustered by return correlation (average
//      linkage, merge above ρ = 0.7), equal weight per cluster, then per asset in the cluster.
//   3. Instrument diversification multiplier IDM = 1 / √(wᵀρw) (ρ floored at 0, capped at 2.5).
//   4. Weight_a = w_a × IDM × target_a × (portfolio vol target ÷ asset vol target), capped per asset and in total.
//   5. Rebalance monthly; skip changes smaller than the buffer; pay costs on every traded amount; idle cash earns 0
//      (conservative: a real account would earn the T-bill rate).
// Pure: no DOM, no network. Deterministic.
import { quantModel31, clusterRules, clusterRulesFull } from './quant31.js';

const YEAR = 252;
const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Align bars by date. Returns { dates, ids, close[id][t] (null before an asset exists), idx[id] (bar index per t) }. */
export function alignBars(series) {
  const ids = Object.keys(series);
  const all = new Set();
  for (const id of ids) for (const b of series[id]) all.add(b.t.slice(0, 10));
  const dates = [...all].sort();
  const pos = new Map(dates.map((d, i) => [d, i]));
  const close = {}, idx = {};
  for (const id of ids) {
    close[id] = new Array(dates.length).fill(null);
    idx[id] = new Array(dates.length).fill(null);
    series[id].forEach((b, k) => { const t = pos.get(b.t.slice(0, 10)); close[id][t] = b.c; idx[id][t] = k; });
    // Carry the last known bar forward over holidays/missing days after an asset starts (no return on those days).
    let last = null, lastK = null;
    for (let t = 0; t < dates.length; t++) {
      if (close[id][t] != null) { last = close[id][t]; lastK = idx[id][t]; } else if (last != null) { close[id][t] = last; idx[id][t] = lastK; }
    }
  }
  return { dates, ids, close, idx };
}

function corrMatrix(R, ids, from, to) {
  const n = ids.length, M = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    if (i === j) { M[i][j] = 1; continue; }
    let k = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let t = from; t <= to; t++) {
      const a = R[ids[i]][t], b = R[ids[j]][t];
      if (a == null || b == null) continue;
      k++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
    }
    let c = 0;
    if (k > 60) { const cov = sab / k - (sa / k) * (sb / k), va = saa / k - (sa / k) ** 2, vb = sbb / k - (sb / k) ** 2; c = va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0; }
    M[i][j] = M[j][i] = c;
  }
  return M;
}

/**
 * series: { SYM: bars }. Options: model (quantModel31 params), volTarget (portfolio, default 0.12), assetVolTarget
 * (default 0.2), maxAsset (0.25), maxGross (1), rebalance (21 days), buffer (0.02), costBps (5), window (756),
 * core (0 = off; a share of capital held as an equal-weight core, the rest in the trend book), phase (0: shifts the
 * rebalance days by this many days) and tranches (1 = off; see tranchedPortfolio).
 * Realistic execution (both off by default, so every registered book keeps its output; experiment A-003):
 *   drift (false): between trades each holding moves with its own price, as in a real account. Off, the book holds
 *                  fixed fractions of its value, which is the same as rebalancing back to them every day for free.
 *   lag (0):       trade this many trading days after the decision, at that day's close (1 = the next close), not
 *                  at the close the decision was made on. Until then the old holdings stay in place.
 * Turnover control (off by default; experiment A-004):
 *   tradeRate (1): each trade moves a holding only this share of the way to its target (0.5 = half way), so noise in
 *                  the targets is partly netted out before it is traded (Gârleanu & Pedersen 2013). Whether to trade
 *                  is still decided on the whole gap with the usual buffer, and holdings whose target is zero are
 *                  still closed completely.
 * Challenger options (all off by default; experiments A-007 to A-009, settings fixed in their pre-registrations):
 *   clusterFix (false):  group the funds with complete average-linkage clustering (clusterRulesFull), so the last two
 *                        clusters are merged too when they are correlated above 0.7. A-007.
 *   bufferVol (false):   scale the trade buffer of each fund by its trailing 63-day volatility relative to the median
 *                        fund, so quiet funds trade on smaller gaps and volatile ones on bigger. A-008.
 *   ddBrake (false):     scale the whole target book by 1 at or above a 10% drawdown from its own 252-day high,
 *                        down linearly to 0.5 at a 20% drawdown, and back up as the book recovers. A-009.
 *   weighting 'eigen':   size the funds by eigenrisk parity instead of clusters (eigenRoot). A-010.
 *   select 'qubo':       hold only half of the live funds, picked by the binary problem quantum annealers are given
 *                        (quboSelect), solved here on an ordinary computer. A-011.
 */
const MODEL_CACHE = new WeakMap();

export function trendPortfolio(series, opt = {}) {
  if (opt.tranches > 1) return tranchedPortfolio(series, opt);
  const p = { volTarget: 0.12, assetVolTarget: 0.2, maxAsset: 0.25, maxGross: 1, rebalance: 21, buffer: 0.02, costBps: 5, window: 756, financing: 0.05, riskOverlay: 'both', maxScaleUp: 2, xsTilt: 0, ...opt };
  const { dates, ids, close, idx } = alignBars(series);
  // Carry filter (option): p.carry = { id: [{ t, carry }] } from etfCarry. Matched to dates using the latest value
  // known on each date (causal). Long targets with negative carry are multiplied by p.carryShrink (default 0.5).
  let carryAt = null;
  if (p.carry) {
    carryAt = {};
    for (const id of ids) {
      const m = new Map((p.carry[id] || []).map((x) => [String(x.t).slice(0, 10), x.carry]));
      let last = null; carryAt[id] = dates.map((d) => { const v = m.get(String(d).slice(0, 10)); if (v !== undefined) last = v; return last; });
    }
  }
  // Daily returns of the cash fund (p.cash: bars, not traded by the strategy), matched to the portfolio's dates.
  let cashRet = null;
  if (p.cash?.length) {
    const cm = new Map(p.cash.map((b) => [String(b.t).slice(0, 10), b.c]));
    let prev = null; cashRet = dates.map((d) => { const c = cm.get(String(d).slice(0, 10)); const r = c != null && prev != null ? c / prev - 1 : null; if (c != null) prev = c; return r; });
  }
  const T = dates.length;
  // Per-asset models depend only on the bars and model settings, so they are cached across portfolio variants.
  const mkey = JSON.stringify({ vt: p.assetVolTarget, m: p.model || {} });
  let byKey = MODEL_CACHE.get(series); if (!byKey) MODEL_CACHE.set(series, (byKey = new Map()));
  const models = Object.fromEntries(ids.map((id) => {
    const k = `${id}|${mkey}`;
    if (!byKey.has(k)) byKey.set(k, quantModel31(series[id], { volTarget: p.assetVolTarget, ...(p.model || {}) }));
    return [id, byKey.get(k)];
  }));
  const R = Object.fromEntries(ids.map((id) => [id, close[id].map((c, t) => (t > 0 && c != null && close[id][t - 1] != null ? c / close[id][t - 1] - 1 : null))]));
  const target = (id, t) => { const k = idx[id][t]; return k == null ? null : models[id].target[k] ?? null; };

  // Regime sizing (option p.regime): four momentum states per asset (Goulding, Harvey & Mazzoleni 2023) from the 12-month
  // and 1-month returns: 0 bull (+,+), 1 bear (−,−), 2 correction (+,−), 3 rebound (−,+). Each state's exposure is the
  // Sharpe-optimal μ/σ² of next-day vol-normalised returns (Zakamulin 2026), pooled over all assets, estimated only on
  // pairs already observed (walk-forward), relative to the bull state and capped to [0, 1.5]. 1 until a state has
  // 250 observations.
  const regimeState = (id, t) => { const c = close[id]; if (t < YEAR || !c[t] || !c[t - YEAR] || !c[t - 21]) return null; const slow = c[t] / c[t - YEAR] - 1, fast = c[t] / c[t - 21] - 1; return slow >= 0 ? (fast >= 0 ? 0 : 2) : (fast >= 0 ? 3 : 1); };
  const RS = p.regime ? [0, 1, 2, 3].map(() => ({ n: 0, s: 0, q: 0 })) : null;
  const zVol = p.regime ? Object.fromEntries(ids.map((id) => { const v = new Array(T).fill(null); for (let t = 64; t < T; t++) { let m = 0, k = 0; for (let j = t - 62; j <= t; j++) if (R[id][j] != null) { m += R[id][j]; k++; } if (k < 40) continue; m /= k; let q = 0; for (let j = t - 62; j <= t; j++) if (R[id][j] != null) q += (R[id][j] - m) ** 2; v[t] = Math.sqrt(q / (k - 1)); } return [id, v]; })) : null;
  const regimeMult = () => {
    const kelly = RS.map((x) => { if (x.n < 250) return null; const m = x.s / x.n, v = x.q / x.n - m * m; return v > 0 ? m / v : null; });
    if (!(kelly[0] > 0)) return [1, 1, 1, 1];
    return kelly.map((k) => (k == null ? 1 : Math.max(0, Math.min(1.5, k / kelly[0]))));
  };
  let regimeM = [1, 1, 1, 1];

  // Rebalance-day offset (option, default 0): the first decision is on day window + phase, then every `rebalance` days.
  const ph = Math.max(0, Math.floor(p.phase || 0));
  const weights = new Array(T).fill(null);
  let w = Object.fromEntries(ids.map((id) => [id, 0]));
  let inst = null, lastFit = -Infinity;
  const curve = new Array(T).fill(1);
  let eq = 1, traded = 0, start = null;
  // Move the holdings to the targets at today's close: changes smaller than the buffer are skipped (a holding is
  // always closed completely), and every traded amount pays costs. Each trading day is listed in `trades`.
  // Option tradeRate (experiment A-004): move only this share of the way to each target. The buffer still looks at
  // the whole gap, a holding whose target is zero is still closed completely, and none ends above the per-fund cap.
  const rate = p.tradeRate > 0 && p.tradeRate < 1 ? p.tradeRate : 1;
  const trades = [];
  let bufM = null; // per-fund buffer multipliers (option bufferVol), set at each decision from data up to that day
  const trade = (tgt, t) => {
    let did = null;
    for (const id of ids) {
      const full = tgt[id], nw = rate === 1 || full === 0 ? full : Math.min(p.maxAsset, w[id] + rate * (full - w[id]));
      if (Math.abs(full - w[id]) >= p.buffer * (bufM?.[id] ?? 1) || (full === 0 && w[id] !== 0)) {
        const d = Math.abs(nw - w[id]);
        if (d) (did ??= {})[id] = nw - w[id];
        traded += d; eq -= eq * d * (p.costBps / 1e4); w[id] = nw;
      }
    }
    if (did) trades.push({ t, d: did });
  };
  // Option lag: a decision waits this many days (fewer than the rebalance interval) before it is traded.
  const lag = Math.max(0, Math.min(p.rebalance - 1, Math.floor(p.lag || 0)));
  let pending = null;
  for (let t = 0; t < T; t++) {
    // 1. earn today's returns with yesterday's weights
    if (t > 0) {
      let r = 0;
      let gross = 0;
      for (const id of ids) { if (w[id] && R[id][t] != null) r += w[id] * R[id][t]; gross += w[id]; }
      // Borrowing above 100% invested (only possible when maxGross > 1) pays financing on the borrowed part.
      if (gross > 1) r -= (gross - 1) * p.financing / YEAR;
      // Option: uninvested cash earns a cash fund's return (e.g. a T-bill ETF's bars), not 0%.
      else if (cashRet && cashRet[t] != null) r += (1 - gross) * cashRet[t];
      eq *= 1 + r;
      // Option drift: each holding's share of the book moves with its own price until the next trade.
      if (p.drift && 1 + r > 0) for (const id of ids) if (w[id]) w[id] *= (1 + (R[id][t] ?? 0)) / (1 + r);
    }
    // Regime statistics: add yesterday's state → today's (vol-normalised) return, now that today's return is known.
    if (RS && t > 0) for (const id of ids) { const st = regimeState(id, t - 1), v = zVol[id][t - 1]; if (st != null && v > 0 && R[id][t] != null) { const z = R[id][t] / v; RS[st].n++; RS[st].s += z; RS[st].q += z * z; } }
    // Option lag: carry out the trade decided `lag` days ago, at today's close.
    if (pending && pending.at === t) { trade(pending.tgt, t); pending = null; if (start == null) start = t; }
    // 2. decide new weights at today's close (monthly), using data up to t only
    if (t >= p.window + ph && (t - p.window - ph) % p.rebalance === 0) {
      if (RS) regimeM = regimeMult();
      const live = ids.filter((id) => target(id, t) != null);
      if (live.length) {
        if (!inst || t - lastFit >= YEAR) {
          const M = corrMatrix(R, live, Math.max(1, t - p.window + 1), t);
          const S = shrinkCorr(R, live, Math.max(1, t - p.window + 1), t, M).M; // steadier IDM
          let wi, root = null;
          if (p.weighting === 'eigen') { root = eigenRoot(M, Math.min(p.window, t)); wi = new Array(live.length).fill(1 / live.length); }
          else if (p.weighting === 'erc') wi = ercWeights(S); // equal risk contribution (option)
          else {
            const cl = (p.clusterFix ? clusterRulesFull : clusterRules)(M.map((row) => row.map((x) => Math.max(0, x))), 0.7);
            wi = new Array(live.length).fill(0);
            for (const g of cl) for (const k of g) wi[k] = 1 / cl.length / g.length;
          }
          let q = 0;
          for (let i = 0; i < live.length; i++) for (let j = 0; j < live.length; j++) q += wi[i] * wi[j] * Math.max(0, S[i][j]);
          inst = { ids: live, w: Object.fromEntries(live.map((id, k) => [id, wi[k]])), idm: q > 0 ? Math.min(2.5, 1 / Math.sqrt(q)) : 1, root, corr: S };
          lastFit = t;
        }
        // Cross-sectional momentum tilt (Asness, Moskowitz & Pedersen 2013): rank live assets by their 12-month return
        // skipping the latest month, map ranks to [-1, 1], and multiply each weight by (1 + xsTilt × rank). Off by default.
        const tilt = {};
        if (p.xsTilt) {
          const mom = live.map((id) => { const a = close[id][t - YEAR], b = close[id][t - 21]; return a && b ? b / a - 1 : null; });
          const ok = live.map((id, k) => [id, mom[k]]).filter(([, m]) => m != null).sort((x, y) => x[1] - y[1]);
          ok.forEach(([id], k) => { tilt[id] = ok.length > 1 ? 1 + p.xsTilt * ((2 * k) / (ok.length - 1) - 1) : 1; });
        }
        if (p.bufferVol) {
          const sd = {};
          for (const id of live) { let m = 0, k = 0, q = 0; for (let j = t - 62; j <= t; j++) { const x = R[id][j]; if (x != null) { m += x; q += x * x; k++; } } if (k > 20) { m /= k; sd[id] = Math.sqrt(Math.max(0, q / k - m * m)); } }
          const v = Object.values(sd).filter((x) => x > 0).sort((a, b) => a - b), h = v.length >> 1, med = v.length ? (v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2) : 0;
          bufM = med > 0 ? Object.fromEntries(Object.entries(sd).map(([id, x]) => [id, x > 0 ? x / med : 1])) : null;
        }
        const want = {};
        let gross = 0;
        // The blended trend forecast in units of its average strength (−2 to 2); 0 for a fund without one today.
        const signal = (id) => { const k = idx[id][t], f = k == null ? null : models[id].combined[k]; return f == null ? 0 : clip(f / 10, -2, 2); };
        // Eigenrisk parity (option weighting 'eigen', A-010): positions in risk units are C^(−1/2) × signals. Divided by
        // √n, average signals everywhere give the whole book its volatility target. Long only: a fund that is not in an
        // up-trend of its own is never held, whatever the rotation says.
        const risk = inst.root ? Object.fromEntries(inst.ids.map((id, i) => [id, inst.ids.reduce((a, o, j) => a + inst.root[i][j] * signal(o), 0) / Math.sqrt(inst.ids.length)])) : null;
        for (const id of ids) {
          const tg = target(id, t), wi = inst.w[id];
          const rm = RS && tg > 0 ? (regimeState(id, t) == null ? 1 : regimeM[regimeState(id, t)]) : 1;
          const cs = carryAt && tg > 0 && carryAt[id]?.[t] != null && carryAt[id][t] < 0 ? (p.carryShrink ?? 0.5) : 1;
          want[id] = tg == null || wi == null ? 0 : clip(wi * inst.idm * tg * (p.volTarget / p.assetVolTarget) * (tilt[id] ?? 1) * cs * rm, 0, p.maxAsset);
          if (risk && want[id] > 0) { const v = models[id].vol[idx[id][t]]; want[id] = v > 0 ? clip((p.volTarget * risk[id]) / v, 0, p.maxAsset) : 0; }
          gross += want[id];
        }
        // Fund selection as a quadratic binary problem (option select 'qubo', A-011): at most half of the live funds.
        if (p.select === 'qubo') {
          const up = inst.ids.map((id, i) => [id, i]).filter(([id]) => want[id] > 0), most = Math.max(1, Math.round(inst.ids.length / 2));
          if (up.length > most) {
            const x = quboSelect(up.map(([id]) => signal(id)), up.map(([, i]) => up.map(([, j]) => inst.corr[i][j])), most);
            up.forEach(([id], i) => { if (!x[i]) { gross -= want[id]; want[id] = 0; } });
          }
        }
        let scale = gross > p.maxGross ? p.maxGross / gross : 1;
        // Risk overlay. Per-asset vol targets misjudge portfolio risk: they understate it when assets start moving
        // together (a crisis) and overstate it when few assets have signals or they offset each other. Estimate the
        // planned book's vol from history up to t only (70% last 3 months, 30% the long window) and scale the whole
        // book toward the target: down always ('down' or 'both'); up by at most maxScaleUp ('both'), and never past
        // maxGross, so it cannot borrow unless maxGross > 1 was chosen.
        if (p.riskOverlay && gross > 0) {
          const ev = exAnteVol(R, want, ids, t, 63) ** 2 * 0.7 + exAnteVol(R, want, ids, t, p.window) ** 2 * 0.3;
          const v = Math.sqrt(ev) * scale;
          if (v > 0) {
            let k = p.volTarget / v;
            if (p.riskOverlay !== 'both') k = Math.min(1, k);
            k = Math.min(k, p.maxScaleUp, p.maxGross / (gross * scale));
            scale *= k;
          }
        }
        // Expected-shortfall overlay (option): if the planned book's historical 97.5% expected shortfall over the last
        // year is worse than a normal distribution with the target vol would give, scale down by the ratio. Catches
        // fat tails and crash clustering that volatility alone understates (Rockafellar & Uryasev 2000). Down only.
        if (p.esOverlay && gross > 0) {
          const es = exAnteES(R, want, ids, t, YEAR, 0.975) * scale;
          const allowed = (p.volTarget / Math.sqrt(YEAR)) * 2.338; // ES of a normal at 97.5% = 2.338 σ
          if (es > allowed) scale *= allowed / es;
        }
        // Own-drawdown brake (option ddBrake, A-009): uses only the book's value up to today. It multiplies the finished
        // targets below, so the per-fund cap cannot absorb it.
        let brake = 1;
        if (p.ddBrake) {
          let peak = eq; for (let j = Math.max(0, t - 252); j < t; j++) if (curve[j] > peak) peak = curve[j];
          const dd = 1 - eq / peak;
          brake = Math.max(0.5, Math.min(1, 1 - (0.5 * (dd - 0.1)) / 0.1));
        }
        // Core and satellite (option p.core = share of capital, playbook 3.6 option C): hold `share` as an
        // equal-weight buy-and-hold core across the live assets and run the trend book on the rest. The overlays
        // above size the trend sleeve only. The core earns the assets' long-run premia in calm uptrends, when the
        // trend book is often partly in cash; the sleeve still cuts exposure in sustained falls.
        const coreW = p.core > 0 ? p.core / live.length : 0, liveSet = p.core > 0 ? new Set(live) : null;
        const tgt = {};
        for (const id of ids) {
          let nw = Math.min(p.maxAsset, want[id] * scale);
          if (liveSet) nw = (1 - p.core) * nw + (liveSet.has(id) ? coreW : 0);
          tgt[id] = nw * brake;
        }
        if (lag) pending = { at: t + lag, tgt };
        else { trade(tgt, t); if (start == null) start = t; }
      }
    }
    curve[t] = eq;
    weights[t] = { ...w };
  }
  const s = start ?? T - 1;
  const rets = []; for (let t = s + 1; t < T; t++) rets.push(curve[t] / curve[t - 1] - 1);
  const years = Math.max(1e-9, (T - 1 - s) / YEAR);
  return { dates, ids, curve, weights, start: s, trades, turnoverPerYear: traded / years, metrics: summarize(rets) };
}

/**
 * Rebalance tranching (Hoffstein, Faber & Braun 2020, "Rebalance Timing Luck"). A book that trades every 21 days on
 * fixed dates can look better or worse purely because of which days those are. Here the capital is split into
 * `tranches` equal parts that run the same strategy with rebalance days spread evenly over the cycle (offsets
 * round(j × rebalance / tranches)), and the parts are combined every day. Same signals, same settings, same average
 * exposure; only the dependence on the calendar is removed. The book counts from the day every tranche is invested.
 * Accounting matches trendPortfolio: each tranche pays its own trading costs, and the combined weights are the average
 * of the tranches' weights (so the combined daily return is the average of the tranches' daily returns).
 */
export function tranchedPortfolio(series, opt = {}) {
  const reb = opt.rebalance ?? 21, k = Math.max(1, Math.min(reb, Math.floor(opt.tranches || 1)));
  const subs = Array.from({ length: k }, (_, j) => trendPortfolio(series, { ...opt, tranches: 1, phase: (opt.phase || 0) + Math.round((j * reb) / k) }));
  const { dates, ids } = subs[0], T = dates.length;
  const start = Math.max(...subs.map((s) => s.start));
  const curve = new Array(T).fill(1), weights = new Array(T).fill(null);
  let eq = 1;
  for (let t = 0; t < T; t++) {
    if (opt.drift && t >= start) {
      // Realistic holdings (option drift): each tranche keeps the capital it started with on the common start day and
      // grows on its own; nothing moves money between tranches. Weights are each tranche's weights by its capital.
      const v = subs.map((s) => s.curve[t] / s.curve[start]), sum = v.reduce((a, b) => a + b, 0);
      curve[t] = sum / k;
      weights[t] = Object.fromEntries(ids.map((id) => [id, subs.reduce((a, s, j) => a + v[j] * (s.weights[t]?.[id] ?? 0), 0) / sum]));
      continue;
    }
    if (t > start) { let r = 0; for (const s of subs) r += s.curve[t] / s.curve[t - 1] - 1; eq *= 1 + r / k; }
    curve[t] = eq;
    weights[t] = Object.fromEntries(ids.map((id) => [id, subs.reduce((a, s) => a + (s.weights[t]?.[id] ?? 0), 0) / k]));
  }
  // Each tranche's trades, as changes to the combined weights: by its share of the capital on that day.
  const byDay = new Map();
  subs.forEach((s, j) => {
    for (const tr of s.trades) {
      const share = opt.drift && tr.t >= start ? (s.curve[tr.t] / s.curve[start]) / subs.reduce((a, x) => a + x.curve[tr.t] / x.curve[start], 0) : 1 / k;
      const m = byDay.get(tr.t) || {}; for (const [id, d] of Object.entries(tr.d)) m[id] = (m[id] || 0) + d * share; byDay.set(tr.t, m);
    }
  });
  const trades = [...byDay].sort((a, b) => a[0] - b[0]).map(([t, d]) => ({ t, d }));
  const rets = []; for (let t = start + 1; t < T; t++) rets.push(curve[t] / curve[t - 1] - 1);
  return { dates, ids, curve, weights, start, tranches: k, trades, turnoverPerYear: subs.reduce((a, s) => a + s.turnoverPerYear, 0) / k, metrics: summarize(rets) };
}

/**
 * Shrink a correlation matrix toward its average off-diagonal correlation with the analytic intensity of
 * Schäfer & Strimmer (2005) (the correlation form of Ledoit & Wolf 2004). Less noise means a steadier IDM.
 */
export function shrinkCorr(R, ids, from, to, M) {
  const n = ids.length; if (n < 3) return { M, lambda: 0 };
  const Z = ids.map((id) => { const x = []; for (let t = from; t <= to; t++) x.push(R[id][t] ?? 0); const m = x.reduce((a, b) => a + b, 0) / x.length; const sd = Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)) || 1; return x.map((v) => (v - m) / sd); });
  const L = Z[0].length;
  let bar = 0, cnt = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { bar += M[i][j]; cnt++; } bar /= cnt;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    let wm = 0; for (let t = 0; t < L; t++) wm += Z[i][t] * Z[j][t]; wm /= L;
    let q = 0; for (let t = 0; t < L; t++) q += (Z[i][t] * Z[j][t] - wm) ** 2;
    num += (L / (L - 1) ** 3) * q; den += (M[i][j] - bar) ** 2;
  }
  const lambda = den > 0 ? Math.min(1, Math.max(0, num / den)) : 1;
  return { M: M.map((row, i) => row.map((c, j) => (i === j ? 1 : lambda * bar + (1 - lambda) * c))), lambda };
}

/**
 * ETF carry proxy (Koijen, Moskowitz, Pedersen & Vrugt 2018: carry = expected return if the price does not change).
 * carry_t = (cash distributions over the trailing 365 days ÷ raw close_t) − (the same for a T-bill fund, the
 * risk-free proxy). Needs bars with `d` (distribution paid that day) and `rc` (raw close), e.g. from Tiingo.
 * Returns [{ t, carry }], with carry = null when the fund paid nothing in the last 400 days: non-income funds (gold,
 * commodity and currency funds) have no measurable carry here and are left unfiltered (Research Affiliates 2026:
 * gold was in negative carry >98% of the time since 1989, so one uniform filter does not fit every asset).
 */
export function etfCarry(bars, rfBars) {
  const day = (t) => String(t).slice(0, 10), ms = (t) => Date.parse(day(t));
  const trailing = (bs) => {
    const out = new Map(); let j = 0, sum = 0; let lastPay = -Infinity;
    for (let i = 0; i < bs.length; i++) {
      const now = ms(bs[i].t);
      sum += bs[i].d || 0; if (bs[i].d > 0) lastPay = now;
      while (ms(bs[j].t) <= now - 365 * 864e5) { sum -= bs[j].d || 0; j++; }
      const px = bs[i].rc ?? bs[i].c;
      out.set(day(bs[i].t), now - lastPay <= 400 * 864e5 && px > 0 ? sum / px : null);
    }
    return out;
  };
  const y = trailing(bars), rf = trailing(rfBars || []);
  let lastRf = null;
  return bars.map((b) => { const d = day(b.t); if (rf.get(d) != null) lastRf = rf.get(d); const yi = y.get(d); return { t: b.t, carry: yi == null || lastRf == null ? null : yi - lastRf }; });
}

/**
 * Equal risk contribution weights (Maillard, Roncalli & Teïletche 2010) for a covariance or correlation matrix C:
 * long-only w with w_i·(Cw)_i equal for every i, summing to 1. Solved by cyclical coordinate descent (Griveau-Billion,
 * Richard & Roncalli 2013): w_i = (−b_i + √(b_i² + 4·C_ii·λ)) / (2·C_ii), b_i = Σ_{j≠i} C_ij·w_j, then normalised.
 */
export function ercWeights(C, iters = 200) {
  const n = C.length; if (!n) return [];
  const w = new Array(n).fill(1 / n);
  for (let it = 0; it < iters; it++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let b = 0; for (let j = 0; j < n; j++) if (j !== i) b += C[i][j] * w[j];
      const a = Math.max(1e-12, C[i][i]);
      const nw = (-b + Math.sqrt(b * b + 4 * a * (1 / n))) / (2 * a);
      moved = Math.max(moved, Math.abs(nw - w[i])); w[i] = nw;
    }
    if (moved < 1e-12) break;
  }
  const s = w.reduce((x, y) => x + y, 0);
  return w.map((x) => x / s);
}

/** Eigenvalues and eigenvectors (columns of V) of a symmetric matrix, by cyclic Jacobi rotations. */
export function eigenSym(A) {
  const n = A.length, a = A.map((r) => [...r]), V = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] ** 2;
    if (off < 1e-22) break;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (Math.abs(a[i][j]) < 1e-15) continue;
      const th = (a[j][j] - a[i][i]) / (2 * a[i][j]), tn = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(tn * tn + 1), s = tn * c;
      for (let k = 0; k < n; k++) { const x = a[k][i], y = a[k][j]; a[k][i] = c * x - s * y; a[k][j] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = a[i][k], y = a[j][k]; a[i][k] = c * x - s * y; a[j][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = V[k][i], y = V[k][j]; V[k][i] = c * x - s * y; V[k][j] = s * x + c * y; }
    }
  }
  return { values: a.map((r, i) => r[i]), V };
}

/**
 * C^(−1/2) of a cleaned correlation matrix, for eigenrisk ("agnostic risk") parity (Benichou, Lempérière, Sérié,
 * Kockelkoren, Seager, Bouchaud & Potters 2017): every principal component of the market gets the same risk.
 * Cleaning is eigenvalue clipping (Laloux, Cizeau, Bouchaud & Potters 1999): eigenvalues under the largest one that
 * pure noise gives with n series of `obs` days, (1 + √(n/obs))², are replaced by their average, which keeps the total.
 */
export function eigenRoot(M, obs) {
  const n = M.length, build = ({ V }, f) => M.map((_, i) => M.map((__, j) => { let x = 0; for (let k = 0; k < n; k++) x += V[i][k] * f[k] * V[j][k]; return x; }));
  const e = eigenSym(M), edge = (1 + Math.sqrt(n / obs)) ** 2;
  const noise = e.values.filter((v) => v < edge), avg = noise.length ? noise.reduce((a, b) => a + b, 0) / noise.length : 0;
  const C = build(e, e.values.map((v) => (v < edge ? avg : v)));
  const D = C.map((row, i) => row.map((x, j) => x / Math.sqrt(C[i][i] * C[j][j]))); // ones on the diagonal again
  const d = eigenSym(D);
  return build(d, d.values.map((v) => 1 / Math.sqrt(Math.max(1e-6, v))));
}

/**
 * Pick exactly B of n funds: minimise xᵀCx / v̄ − sᵀx / s̄ over x ∈ {0,1}ⁿ, the mean-variance problem in the binary
 * quadratic form (QUBO) given to quantum annealers and QAOA. v̄ and s̄ are the average risk and average signal of all
 * portfolios of B funds, so the two terms weigh the same and nothing is tuned. Solved by swapping one fund at a time
 * from every single-fund start until no swap helps (steepest descent). Deterministic.
 */
export function quboSelect(s, C, B) {
  const n = s.length; if (B >= n) return new Array(n).fill(1);
  let off = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j) off += C[i][j];
  const vBar = Math.max(1e-9, B + (B * (B - 1) * off) / (n * (n - 1))), sBar = Math.max(1e-9, (B * s.reduce((a, b) => a + b, 0)) / n);
  const cost = (i, load) => (C[i][i] + 2 * load[i]) / vBar - s[i] / sBar; // of adding fund i to a set with this load
  let best = null, bestE = Infinity;
  for (let first = 0; first < n; first++) {
    const x = new Array(n).fill(0), load = new Array(n).fill(0); let E = 0;
    const flip = (i, on) => { x[i] = on; for (let j = 0; j < n; j++) if (j !== i) load[j] += (on ? 1 : -1) * C[i][j]; };
    E += cost(first, load); flip(first, 1);
    for (let m = 1; m < B; m++) { let pick = -1, c = Infinity; for (let i = 0; i < n; i++) if (!x[i]) { const y = cost(i, load); if (y < c) { c = y; pick = i; } } E += c; flip(pick, 1); }
    for (;;) {
      let gain = -1e-12, out = -1, inn = -1;
      for (let i = 0; i < n; i++) if (x[i]) for (let j = 0; j < n; j++) if (!x[j]) { const d = cost(j, load) - (2 * C[i][j]) / vBar - cost(i, load); if (d < gain) { gain = d; out = i; inn = j; } }
      if (out < 0) break;
      flip(out, 0); flip(inn, 1); E += gain;
    }
    if (E < bestE - 1e-12) { bestE = E; best = x; }
  }
  return best;
}

/** Historical expected shortfall (average loss beyond the `level` quantile) of the planned book over the last L days. */
function exAnteES(R, w, ids, t, L, level = 0.975) {
  const xs = [];
  for (let d = Math.max(1, t - L + 1); d <= t; d++) { let r = 0; for (const id of ids) if (w[id] && R[id][d] != null) r += w[id] * R[id][d]; xs.push(r); }
  if (xs.length < 60) return 0;
  xs.sort((a, b) => a - b);
  const k = Math.max(1, Math.floor(xs.length * (1 - level)));
  return -xs.slice(0, k).reduce((a, b) => a + b, 0) / k;
}

function exAnteVol(R, w, ids, t, L) {
  let n = 0, m = 0, q = 0;
  for (let d = Math.max(1, t - L + 1); d <= t; d++) {
    let r = 0; for (const id of ids) if (w[id] && R[id][d] != null) r += w[id] * R[id][d];
    n++; const dm = r - m; m += dm / n; q += dm * (r - m);
  }
  return n > 1 ? Math.sqrt((q / (n - 1)) * YEAR) : 0;
}

export function summarize(r) {
  const n = r.length;
  if (!n) return { sharpe: 0, cagr: 0, vol: 0, maxDD: 0 };
  const m = r.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1));
  let e = 1, pk = 1, dd = 0; for (const x of r) { e *= 1 + x; pk = Math.max(pk, e); dd = Math.max(dd, 1 - e / pk); }
  return { sharpe: sd > 0 ? (m / sd) * Math.sqrt(YEAR) : 0, cagr: e ** (YEAR / n) - 1, vol: sd * Math.sqrt(YEAR), maxDD: dd };
}

/** Fixed-weight benchmark rebalanced monthly (e.g. 60/40 SPY/IEF, or equal weight). weights: { SYM: w }. */
export function fixedMix(series, weights, { rebalance = 21, costBps = 5, start = 0 } = {}) {
  const { dates, close } = alignBars(series);
  const ids = Object.keys(weights);
  const T = dates.length;
  let w = Object.fromEntries(ids.map((id) => [id, 0]));
  let eq = 1; const curve = new Array(T).fill(1);
  for (let t = 0; t < T; t++) {
    if (t > 0) {
      let r = 0;
      for (const id of ids) { const a = close[id][t], b = close[id][t - 1]; if (a != null && b != null && w[id]) r += w[id] * (a / b - 1); }
      eq *= 1 + r;
      // weights drift with prices until the next rebalance
      for (const id of ids) { const a = close[id][t], b = close[id][t - 1]; if (a != null && b != null && w[id]) w[id] *= (a / b) / (1 + r); }
    }
    if (t >= start && (t - start) % rebalance === 0) {
      const live = ids.filter((id) => close[id][t] != null);
      const sum = live.reduce((a, id) => a + weights[id], 0) || 1;
      for (const id of ids) { const nw = live.includes(id) ? weights[id] / sum : 0; eq -= eq * Math.abs(nw - w[id]) * (costBps / 1e4); w[id] = nw; }
    }
    curve[t] = eq;
  }
  return { dates, curve };
}
