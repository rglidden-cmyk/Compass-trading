# Quant methodology: standards and gates

The formulas, strategies, model card and statistics are documented once, in the README (sections "Quant
methodology" through "Research log and monitoring"). This page holds the **standards every result must meet** and
the gates that decide what Compass is allowed to claim.

## Non-negotiable standards

1. **No look-ahead.** Signals use data up to the close; fills happen at the next open. ML labels respect
   `i + h ≤ t`; cross-validation is purged and embargoed. Each is enforced by tests.
2. **Costs always on.** Default slippage and commission in backtests and paper trading; break-even cost reported.
3. **Fair benchmark.** Buy-and-hold enters at the same open with the same cost, on the same dates.
4. **Out of sample.** The optimizer tunes on 60%, validates on 20% and reports the untouched final 20%. The counsel's
   strategy poll is weighted on 40–70% of history and judged on the last 30%.
5. **Multiple testing.** Deflated Sharpe uses the number of trials; the strategy poll uses White's Reality Check.
6. **Uncertainty shown.** Stationary block bootstrap intervals and Newey-West t-statistics accompany headline numbers.
7. **Provenance shown.** Every result names its data source and adjustment; simulated data is labelled as such.

## Evidence report on user-supplied returns (EVID)

- Same labels and rules as Strategy Lab, with robustness measured as the share of complete calendar years beating
  the benchmark (≥ 70% of at least 3 years).
- **No declared holdout → no "Robust".** Compass can't know whether the user tuned on the last 30%.
- Trials = max(what the user enters, 1 + number of variant columns).
- Without a benchmark column, excess is measured against cash and the report says so.
- Compass cannot see how the returns were produced: look-ahead or survivorship bias inside the user's backtest
  passes straight through, and every report says this.

## What Compass may claim

| Evidence label | Allowed wording |
| --- | --- |
| Insufficient evidence | "Not enough data or trades to say anything." |
| Underperforming | "Did worse than buy-and-hold after costs." |
| Competitive | "Roughly matched buy-and-hold; no reliable edge." |
| Promising | "Beat buy-and-hold out of sample, but the evidence isn't strong enough to rule out luck." |
| Robust historical outperformance | "Beat buy-and-hold out of sample with statistical support, in the past. Not a forecast." |

Never: "will", "guaranteed", target returns, or any result on demo data presented as evidence. Requests to tune
until a return target is hit (e.g. "minimum 60% growth") are declined: that is overfitting by definition.

## Gate before any public claim about performance

- Run on real (not demo) data, recorded in the research log with a reproduce check (B-01).
- Report the full period and the out-of-sample window, with costs, against the benchmark.
- Report the number of variants tried.
- A second person (or a separate review agent) re-runs it from the logged settings.

## Advanced options (added 3 December 2026; challengers in the paper record, off for the champion)

### Kalman-filter trend (`model: { kalman: true }`)

Local linear trend model on log price *y_t* (Kalman 1960; Benhamou 2016 for trend following):

- State: *x_t* = [ℓ_t, s_t]ᵀ (level, slope); transition *x_t* = F·*x_{t−1}* + *w_t*, F = [[1, 1], [0, 1]], *w_t* ~ N(0, Q)
- Observation: *y_t* = ℓ_t + *v_t*, *v_t* ~ N(0, r_t)
- Noise: r_t = EWMA of squared daily log returns (span 36); Q = diag(10⁻²·r_t, 10⁻⁴·r_t), ratios fixed in advance
- Predict: x̂⁻ = F·x̂, P⁻ = F·P·Fᵀ + Q. Update: K = P⁻Hᵀ(HP⁻Hᵀ + r)⁻¹, x̂ = x̂⁻ + K(y − Hx̂⁻), P = (I − KH)P⁻, H = [1, 0]
- Forecast: ŝ_t ÷ √r_t (drift per unit of noise), then scaled and blended like every other rule

### Equal risk contribution (`weighting: 'erc'`)

Instrument weights *w* ≥ 0, Σw = 1, such that each asset's risk contribution is equal (Maillard, Roncalli &
Teïletche 2010):

- RC_i = w_i·(Σw)_i = RC_j for all i, j, with Σ the shrunk correlation matrix of the assets
- Solved by cyclical coordinate descent (Griveau-Billion, Richard & Roncalli 2013):
  w_i ← (−b_i + √(b_i² + 4·Σ_ii·λ)) / (2·Σ_ii), b_i = Σ_{j≠i} Σ_ij·w_j, λ = 1/n, iterated to convergence, then normalised
- Replaces the default equal-weight-within-correlation-clusters scheme; the IDM is computed from the new weights

### Expected-shortfall overlay (`esOverlay: true`)

- ES₉₇.₅ = average of the worst 2.5% of the planned book's daily returns over the last 252 days (historical
  simulation; Rockafellar & Uryasev 2000)
- Allowed ES = 2.338 × (vol target ÷ √252), the 97.5% ES of a normal distribution with the target volatility
- If ES₉₇.₅ > allowed, scale the whole book by allowed ÷ ES₉₇.₅. Down only, applied after the volatility overlay

### Linear-trend signal (`model: { lintrend: true }`)

Least-squares fit of log price on time over the last L = 252 days: ln P_{t−L+1+k} = a + b·k + e_k, k = 0..L−1.
Forecast = b ÷ se(b), the slope's t-statistic, clipped to ±10, with se(b) = √(SSE / (L − 2) / Σ(k − k̄)²)
(Baltas & Kosowski 2013).

### Yang-Zhang volatility (`model: { volEstimator: 'yz' }`)

Over a rolling n = 60-day window: σ² = σ²_o + k·σ²_c + (1 − k)·σ²_RS, with k = 0.34 / (1.34 + (n + 1)/(n − 1)),
σ²_o = variance of ln(O_t / C_{t−1}), σ²_c = variance of ln(C_t / O_t), σ²_RS = mean of
ln(H/C)·ln(H/O) + ln(L/C)·ln(L/O); annualised × 252 (Yang & Zhang 2000). Replaces the fast close-to-close leg of the
volatility blend.

### Barbell horizons (`model: { exclude: ['EWMAC 16/64', 'EWMAC 32/128', 'Breakout 80', 'Momentum 126'] }`)

Keeps the fast (EWMAC 8/32, Breakout 20, Reversal 5) and slow (EWMAC 64/256, Breakout 160, Momentum 252) rules.

### Carry filter (`carry: { id: etfCarry(bars, bilBars) }`)

Carry is an asset's expected return if its price does not change (Koijen, Moskowitz, Pedersen & Vrugt 2018). ETF proxy:

- carry_t = (Σ distributions over the trailing 365 days ÷ raw close_t) − (the same for BIL, the T-bill proxy)
- null if the fund paid nothing in the last 400 days (gold, commodity and currency funds): left unfiltered, because a
  uniform filter would block gold, which is in negative carry almost all the time (Research Affiliates 2026)
- Filter: a long target with carry_t < 0 is multiplied by 0.5 (shrink, not block). Uses the latest carry known on
  each date. Needs Tiingo data (distributions); Alpaca bars have none.

### Regime sizing (`regime: true`)

States per asset from its 12-month return S_t = P_t / P_{t−252} − 1 and 1-month return F_t = P_t / P_{t−21} − 1
(Goulding, Harvey & Mazzoleni 2023): bull (S ≥ 0, F ≥ 0), bear (S < 0, F < 0), correction (S ≥ 0, F < 0), rebound
(S < 0, F ≥ 0).

- For each state k, pooled over all assets and only over pairs already observed: z = r_{t+1} ÷ σ_t, with σ_t the
  trailing 63-day volatility; μ_k and σ²_k are the mean and variance of z.
- Sharpe-optimal exposure (Zakamulin 2026): e_k = μ_k ÷ σ²_k. Multiplier m_k = clip(e_k ÷ e_bull, 0, 1.5); m_k = 1
  while state k has fewer than 250 observations or e_bull ≤ 0. Recomputed at each rebalance.
- Each long target is multiplied by m of the asset's current state. Long-only, so the bear state stays near zero
  anyway; the change is in corrections and rebounds.
