# Quant methodology: standards and gates

The champion's rules, settings and evidence are in [ALGORITHM.md](../ALGORITHM.md), and the statistics behind the
checker are in the README's "The math" section and [VERIFY_METHOD.md](../VERIFY_METHOD.md). This page holds the
**standards every result must meet**, the gates that decide what Compass is allowed to claim, and the engine's
optional features with their equations.

## Non-negotiable standards

1. **No look-ahead.** Signals use data up to the close. In the single-fund backtester fills happen at the next
   open; in the portfolio, weights set at a close earn the following day's return. ML labels respect `i + h ≤ t`;
   cross-validation is purged and embargoed. Each is enforced by tests.
2. **Costs always on.** Default slippage and commission in backtests and paper trading; break-even cost reported.
3. **Fair benchmark.** Buy-and-hold enters at the same open with the same cost, on the same dates.
4. **Out of sample.** The portfolio's two trained settings were chosen on the first 70% of dates and judged once on
   the last 30%. Every later idea is judged only on the forward paper record, on days after it was registered
   ([RESEARCH_PROTOCOL.md](../RESEARCH_PROTOCOL.md)). The single-fund optimizer tunes on 60%, validates on 20% and
   reports the untouched final 20%.
5. **Multiple testing.** Deflated Sharpe uses the number of trials; batch checks of several variants use White's Reality Check and
   Hansen's SPA test; the
   promotion review uses Holm's correction across challengers and a halving significance level across reviews.
6. **Uncertainty shown.** Stationary block bootstrap intervals and Newey-West t-statistics accompany headline numbers.
7. **Provenance shown.** Every result names its data source and adjustment; simulated data is labelled as such.
8. **Registered output never changes.** Every book in the paper record gives the same output on fixed synthetic
   prices as when it was registered (`test/champion-pin.test.js`). New behaviour is a new option, off by default.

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

### Core and satellite (`core: 0.5`)

A share c of capital is held as an equal-weight buy-and-hold core across the funds live at each rebalance; the trend
book runs on the rest, so each fund's weight is (1 − c) × trend weight + c ÷ (live funds). The overlays size the trend
sleeve only. Paired with `cash` in the `core-satellite` book.

### Idle cash in T-bills (`cash: bars`)

The uninvested share 1 − gross earns the daily return of the given cash fund's bars (BIL in the paper record) instead
of 0%. Bars are matched to the portfolio's dates using the latest close known on each date.

### Rebalance phase and tranches (`phase: d`, `tranches: K`; added 7 December 2026, experiment A-001)

- `phase` shifts every rebalance day by d days: the first decision is on day window + d, then every `rebalance` days.
- `tranches` splits capital into K equal parts with phases round(j × rebalance ÷ K) for j = 0 … K − 1 (0, 5, 11, 16
  for K = 4 and 21-day rebalancing). Each part pays its own costs. The book's daily return is the average of the
  parts' returns, and its weights are the average of their weights. It starts on the day every part is invested.
- Why: a strategy rebalanced on fixed dates carries rebalance timing luck (Hoffstein, Faber & Braun 2020). On the
  training era the champion's Sharpe ranges 0.43–0.60 across the 21 possible phases. Tranching keeps the average and
  removes most of the dependence on the calendar.
