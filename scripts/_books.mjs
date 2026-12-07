// The versions of the algorithm that are tracked and compared: the frozen champion, pre-registered challengers and
// benchmarks. Shared by the paper record (scripts/paper.mjs) and the cross-market check (scripts/crosscheck.mjs), so
// both always use identical settings. Changing a definition after a book has started changes what it means: add a
// new book instead.

/** Rule weights for the handcrafted challenger: equal per correlation cluster, FDM from the forecasts' own correlations. */
export const HANDCRAFTED = { weights: 'handcrafted', fdmFrom: 'forecasts' };

/** Members of the blend challenger: unlevered trend versions that use only the universe's prices. */
export const BLEND_MEMBERS = ['champion', 'xs-tilt', 'vol-12', 'slow-only', 'weekly', 'no-overlay', 'kalman', 'erc', 'es-overlay', 'barbell', 'linear-trend', 'yang-zhang', 'regime', 'handcrafted'];

/** Books present from the start of the paper record. `judged` is the holdout record that chose the champion. */
export function earlyBooks(champ, judged) {
  return {

  champion: { label: 'Champion (frozen holdout configuration)', kind: 'trend', opt: champ },
  'xs-tilt': { label: 'Challenger: + cross-sectional momentum tilt', kind: 'trend', opt: { ...champ, xsTilt: 0.5 } },
  'vol-12': { label: 'Challenger: 12% volatility target', kind: 'trend', opt: { ...champ, volTarget: 0.12 } },
  'slow-only': { label: 'Challenger: medium and slow signals only (short-horizon trend has weakened in recent studies)', kind: 'trend', opt: { ...champ, model: { exclude: ['EWMAC 8/', 'Breakout 20', 'Reversal'] } } },
  weekly: { label: 'Challenger: rebalance weekly instead of monthly', kind: 'trend', opt: { ...champ, rebalance: 5 } },
  'no-overlay': { label: 'Ablation: without the risk overlay', kind: 'trend', opt: { ...champ, riskOverlay: false } },
  aggressive: { label: 'Aggressive (up to 2× gross, financing charged)', kind: 'trend', opt: { ...champ, volTarget: judged.aggressiveVolTarget ?? 0.3, maxGross: 2, maxAsset: 0.6 } },
  '60-40': { label: 'Benchmark: 60% SPY / 40% IEF', kind: 'fixed', weights: { SPY: 0.6, IEF: 0.4 } },
  spy: { label: 'Benchmark: SPY', kind: 'fixed', weights: { SPY: 1 } },
  };
}

/** Challengers added later (each starts on its own date in the paper record). `withCarry` needs Tiingo data. */
export function lateBooks(champ, { withCarry = false } = {}) {
  const books = {

  kalman: { label: 'Challenger: + Kalman-filter trend signal (Benhamou 2016)', kind: 'trend', opt: { ...champ, model: { kalman: true } } },
  erc: { label: 'Challenger: equal-risk-contribution weights (Maillard, Roncalli & Teïletche 2010)', kind: 'trend', opt: { ...champ, weighting: 'erc' } },
  'es-overlay': { label: 'Challenger: + expected-shortfall risk overlay (Rockafellar & Uryasev 2000)', kind: 'trend', opt: { ...champ, esOverlay: true } },
  barbell: { label: 'Challenger: barbell horizons, fast and slow signals without the medium ones (Etienne et al. 2025)', kind: 'trend', opt: { ...champ, model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] } } },
  'linear-trend': { label: 'Challenger: + linear-trend t-stat signal (Baltas & Kosowski 2013)', kind: 'trend', opt: { ...champ, model: { lintrend: true } } },
  'yang-zhang': { label: 'Challenger: Yang-Zhang range-based volatility (Yang & Zhang 2000)', kind: 'trend', opt: { ...champ, model: { volEstimator: 'yz' } } },
  regime: { label: 'Challenger: regime sizing, Sharpe-optimal exposure per momentum state (Zakamulin 2026; Goulding, Harvey & Mazzoleni 2023)', kind: 'trend', opt: { ...champ, regime: true } },
  'tbill-cash': { label: 'Champion with idle cash in T-bills (BIL) instead of 0%', kind: 'trend', cash: 'BIL', opt: { ...champ } },
  'core-satellite': { label: 'Challenger: core and satellite, half equal-weight buy-and-hold, half the champion, idle cash in T-bills (playbook 3.6 option C)', kind: 'trend', cash: 'BIL', opt: { ...champ, core: 0.5 } },
  advanced: { label: 'Challenger: all three (Kalman + ERC + expected shortfall)', kind: 'trend', opt: { ...champ, weighting: 'erc', esOverlay: true, model: { kalman: true } } },
  handcrafted: { label: 'Challenger: handcrafted rule weights, equal per correlation cluster instead of mean-variance (DeMiguel, Garlappi & Uppal 2009; Carver 2015)', kind: 'trend', opt: { ...champ, model: HANDCRAFTED } },
  };
  // Registered 2026-12-07, before any data was seen with it: the equal-capital blend of every unlevered trend
  // version that needs no extra data. The member list is fixed by that rule, not by results.
  const pool = { ...earlyBooks(champ, {}), ...books };
  books.blend = { label: `Challenger: equal-capital blend of ${BLEND_MEMBERS.length} trend versions (Timmermann 2006)`, kind: 'trend', opt: { ...champ, blend: BLEND_MEMBERS.map((id) => pool[id].opt) } };
  if (withCarry) books.carry = { label: 'Challenger: carry filter, halve longs in income funds with negative carry (Koijen et al. 2018)', kind: 'trend', needsCarry: true, opt: { ...champ } };
  return books;
}
