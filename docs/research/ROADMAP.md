# How to make the algorithm better: research roadmap

Last updated 13 December 2026. Each idea becomes a pre-registered challenger in the paper record. It is judged only
on days after it was added, with every challenger counted as a try. The champion never changes on in-sample evidence.
How an idea moves from here to the record is in [RESEARCH_PROTOCOL.md](../RESEARCH_PROTOCOL.md); every study run so
far is in [EXPERIMENTS.md](EXPERIMENTS.md).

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
| Core and satellite: half equal-weight buy-and-hold, half the champion | Playbook 3.6, option C: the backcast showed the trend book often partly in cash in calm uptrends | Challenger `core-satellite` |
| Rebalance tranching | Hoffstein, Faber & Braun (2020): the arbitrary rebalance day moves results as much as a change of method; A-001 confirmed it here (0.43–0.60 Sharpe across 21 calendars) | Challenger `tranched` |
| Turnover control: trade half of the gap at each rebalance | Gârleanu & Pedersen (2013): with trading costs, move only part of the way to the target. A-004: 38% less turnover, Sharpe 0.57 against 0.53 over 21 calendars (training era) | Challenger `partial-trade` |
| Equal rule weights inside each fund | DeMiguel, Garlappi & Uppal (2009): fitted weights rarely beat an equal split out of sample. A-005: the monthly fit moved a fifth of the weight each month; equal shares gave Sharpe 0.60 against 0.53 over 21 calendars, 16% less turnover (training era) | Challenger `equal-rules` |
| Both turnover fixes together | Carver (2015) pairs fixed forecast weights with partial trading toward each new position. A-006: equal rule weights and half-way trading together gave Sharpe 0.63, above either alone (0.60, 0.57) and the champion's 0.53 over 21 calendars, with half the champion's turnover (training era; the third look at these years) | Challenger `equal-partial` |
| Loss brake | A-009: almost no effect on the training era (worst drawdown 17.4% against 17.6%), but it met its fixed rule | Challenger `dd-brake` |
| Quarterly retrain | All data to date, 16 candidates | Automatic, as new challengers |

## Tried and dropped (A-007, A-008, A-010 to A-012)

Fixed clustering (no effect), a volatility-scaled buffer (better Sharpe, but it failed its own turnover rule), eigenrisk
parity, quantum-style fund selection, and an overlay that only cuts. Results and reasons are in
[EXPERIMENTS.md](EXPERIMENTS.md). Two could be worth a fresh pre-registration, each a new try: the volatility-scaled buffer
judged on Sharpe, and the cut-only overlay with T-bill cash on both sides.

## What the training-era studies changed (A-001, A-002)

- **Compare versions on several calendars.** One calendar's result carries up to ±0.08 Sharpe of pure luck. Any new
  idea is explored with `npm run explore -- --tranches 4`, and a difference smaller than the versions' own calendar
  ranges is treated as noise.
- **Candidates worth a pre-registration in a later session** (A-002's decision fixed that none is designed from it in
  the session that ran it). Both would be judged on the forward record only, since they were suggested by training-era
  results:
  - *An overlay that only scales down.* Without the overlay the training-era drawdown was smaller (9.9% against
    14.8%) at a similar Sharpe. The engine already supports it (`riskOverlay: 'down'`). The likely cause, untested, is
    the overlay scaling the book up in calm years.
  - *Slow signals, tranched.* `slow-only` was the one method change whose worst calendar beat the champion's best.
    It is already in the record; a tranched copy would remove its calendar luck too.

## Next, in order

1. ~~Carry~~ **Built (4 Dec):** ETF carry proxy (trailing distribution yield minus BIL's) as a filter that halves
   longs in income funds with negative carry. Challenger `carry`, registered only where a Tiingo key is available
   (add `TIINGO_API_KEY` as a GitHub secret to run it in the daily record). Next step if it helps: proper bond carry
   (duration-adjusted yield plus roll-down) from Treasury yield data.
2. ~~Regime-dependent allocation~~ **Built (4 Dec):** four momentum states (bull, bear, correction, rebound) per
   asset, each sized by its walk-forward Sharpe-optimal exposure relative to bull. Challenger `regime`. Zakamulin's
   article reports average out-of-sample Sharpe rising from 0.208 (time-series momentum) to 0.506 with two regimes
   across 18 datasets, and optimal bear exposure near zero.
3. ~~Turnover control~~ **Built (10 Dec):** half-way trading (engine option `tradeRate`), pre-registered as A-004
   and registered as challenger `partial-trade` by its decision rule. Next step if the record supports it: a rate
   tied to each fund's trading cost, which needs measured costs first.
4. ~~Robust rule weights~~ **Built (10 Dec):** equal shares for the rules inside each fund (model option
   `weights: 'equal'`), pre-registered as A-005 and registered as challenger `equal-rules` by its decision rule.
   Equal rule weights together with half-way trading were then pre-registered as A-006 (13 Dec) and registered as
   challenger `equal-partial`: the two gains mostly added up on the training era.
5. **Dynamic horizon weights.** Etienne et al. learn horizon weights per asset with a persistence filter against
   overfitting. Only worth trying after the barbell challenger shows whether horizon choice matters here.
6. ~~Drifting weights in the simulation~~ **Built (9 Dec):** engine options `drift` and `lag`, off by default.
   A-003 measured them: together they cost the champion 0.02 Sharpe, well inside calendar luck.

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
- Hoffstein, Faber & Braun (2020), *Rebalance Timing Luck: The (Dumb) Luck of Smart Beta*, Newfound Research
- Gârleanu & Pedersen (2013), *Dynamic Trading with Predictable Returns and Transaction Costs*, Journal of Finance 68
- DeMiguel, Garlappi & Uppal (2009), *Optimal Versus Naive Diversification: How Inefficient Is the 1/N Portfolio Strategy?*, Review of Financial Studies 22
- Chopra & Ziemba (1993), *The Effect of Errors in Means, Variances, and Covariances on Optimal Portfolio Choice*, Journal of Portfolio Management 19
- Carver (2015), *Systematic Trading*, Harriman House
