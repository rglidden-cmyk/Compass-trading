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
