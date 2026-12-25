// The versions of the algorithm that are tracked and compared: the frozen champion, pre-registered challengers and
// benchmarks. Shared by the paper record (scripts/paper.mjs) and the cross-market check (scripts/crosscheck.mjs), so
// both always use identical settings. Changing a definition after a book has started changes what it means: add a
// new book instead.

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
  tranched: { label: 'Challenger: the champion in 4 rebalance tranches, so its results do not hang on which days it trades (Hoffstein, Faber & Braun 2020; experiment A-001)', kind: 'trend', opt: { ...champ, tranches: 4 } },
  'partial-trade': { label: 'Challenger: trades half of the gap to its targets at each rebalance, to cut turnover (Gârleanu & Pedersen 2013; experiment A-004)', kind: 'trend', opt: { ...champ, tradeRate: 0.5 } },
  'equal-rules': { label: 'Challenger: the same share for each of the ten rules in every fund, instead of weights fitted each month (DeMiguel, Garlappi & Uppal 2009; experiment A-005)', kind: 'trend', opt: { ...champ, model: { weights: 'equal' } } },
  'equal-partial': { label: 'Challenger: equal rule weights and half-way trading together, the two turnover fixes combined (experiments A-004, A-005 and A-006)', kind: 'trend', opt: { ...champ, tradeRate: 0.5, model: { weights: 'equal' } } },
  'dd-brake': { label: 'Challenger: + a brake on the book\'s own losses, down to half size between a 10% and a 20% fall (experiment A-009)', kind: 'trend', opt: { ...champ, ddBrake: true } },
  };
  if (withCarry) books.carry = { label: 'Challenger: carry filter, halve longs in income funds with negative carry (Koijen et al. 2018)', kind: 'trend', needsCarry: true, opt: { ...champ } };
  return books;
}
