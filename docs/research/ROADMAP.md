# How to make the algorithm better: research roadmap

Last updated 3 December 2026. Each idea becomes a pre-registered challenger in the paper record. It is judged only
on days after it was added, with every challenger counted as a try. The champion never changes on in-sample evidence.

## Built and running as challengers

| Idea | Research | Status |
| --- | --- | --- |
| Barbell horizons: fast and slow signals, drop the medium ones | Etienne, Ohana, Benhamou et al. (2025): removing the ~125-day layer improved Sharpe and drawdowns; a short-plus-long "barbell" captured most of the performance | Challenger `barbell` |
| Linear-trend t-stat signal | Baltas & Kosowski (2013): signals from a linear fit to the price path cut turnover by about two thirds and led after costs | Challenger `linear-trend` |
| Range-based volatility (Yang-Zhang) | Baltas & Kosowski (2013, 2015): more efficient volatility estimators reduce turnover and improve net results | Challenger `yang-zhang` |
| Kalman-filter trend | Benhamou (2016) | Challenger `kalman` |
| Equal risk contribution weights | Maillard, Roncalli & Teïletche (2010) | Challenger `erc` |
| Expected-shortfall overlay | Rockafellar & Uryasev (2000) | Challenger `es-overlay` |
| Slow signals only | Studies finding short-horizon trend has weakened | Challenger `slow-only` (note: the barbell result above points the other way; the record will settle it) |
| Cross-sectional momentum tilt, 12% vol, weekly rebalancing | Asness, Moskowitz & Pedersen (2013) and others | Challengers |
| Idle cash in T-bills | Backcast: the portfolio sat partly in cash earning 0% while T-bills paid several percent | Challenger `tbill-cash`; `cash` option for research scripts |
| Quarterly retrain | All data to date, 16 candidates | Automatic, as new challengers |

## Next, in order

1. ~~Carry~~ **Built (4 Dec):** ETF carry proxy (trailing distribution yield minus BIL's) as a filter that halves
   longs in income funds with negative carry. Challenger `carry`, registered only where a Tiingo key is available
   (add `TIINGO_API_KEY` as a GitHub secret to run it in the daily record). Next step if it helps: proper bond carry
   (duration-adjusted yield plus roll-down) from Treasury yield data.
2. ~~Regime-dependent allocation~~ **Built (4 Dec):** four momentum states (bull, bear, correction, rebound) per
   asset, each sized by its walk-forward Sharpe-optimal exposure relative to bull. Challenger `regime`. Zakamulin's
   article reports average out-of-sample Sharpe rising from 0.208 (time-series momentum) to 0.506 with two regimes
   across 18 datasets, and optimal bear exposure near zero.
3. **Turnover control.** Research on path-dependent trading rules and turnover penalties reports large cost
   reductions. Compass already has a buffer; next is a partial-trade rule (move part of the way to the target)
   tested as a challenger.
4. **Dynamic horizon weights.** Etienne et al. learn horizon weights per asset with a persistence filter against
   overfitting. Only worth trying after the barbell challenger shows whether horizon choice matters here.

## What the research warns against

- **Volatility scaling, not trend, drives much of the classic result.** Kim, Tse & Wald (2016) found that without
  volatility scaling, time-series momentum and buy-and-hold had similar returns. Compass keeps volatility targeting
  and judges every change against buy-and-hold benchmarks.
- **Asset-by-asset evidence for time-series momentum is weak.** Huang et al. (2020) found little evidence of it in
  asset-by-asset regressions. This is why Compass diversifies across 25 ETFs and doesn't trust any single-asset
  backtest.
- **Most published anomalies shrink out of sample.** That is why each idea above is a challenger, not a change.

## Sources

- Etienne, Ohana, Benhamou, Guez, Setrouk & Jacquot (2025), *Revisiting the Structure of Trend Premia*, arXiv 2510.23150
- Baltas & Kosowski (2013), *Improving Time-Series Momentum Strategies* (CME Group); (2015), *Demystifying Time-Series Momentum Strategies*
- Kim, Tse & Wald (2016), *Time Series Momentum and Volatility Scaling*, Journal of Financial Markets 30
- Huang, Li, Wang & Zhou (2020), *Time-Series Momentum: Is It There?*, Journal of Financial Economics
- *Carry and Trend in Lots of Places* (Wharton Jacobs Levy Center, 2015); Research Affiliates (2026), *Should Trend Follow Carry?*
- Alpha Architect (May 2026), *Rethinking Trend Following: Optimal Regime-Dependent Allocation*
- Yang & Zhang (2000), *Drift-Independent Volatility Estimation Based on High, Low, Open, and Close Prices*, Journal of Business
