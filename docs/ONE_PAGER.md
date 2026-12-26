# Compass Verify: one-page summary

**Compass tells you whether a trading strategy's results show skill or luck.**

## The problem

Most backtests are the best of many tries. Test 40 versions of a strategy and one will look excellent by chance alone.
Firms that fund, list or promote traders (prop firms, strategy marketplaces, copy-trading apps) make decisions on
track records that are often overfit, leak future data, ignore costs, or hide blow-up risk. Published research on
backtest overfitting has shown how to correct for this for over a decade, but few tools apply it.

## What Compass does

Drop in a strategy's daily returns or a raw trade log (TradingView, MetaTrader, NinjaTrader or a broker
export). In a few seconds, in the browser, with nothing uploaded, Compass:

- **Corrects for luck:** counts every version tried and reports the Sharpe ratio that survives (for example, 0.75 as
  reported becomes 0.11 after 40 tries).
- **Checks the data:** flags impossible returns, look-ahead, smoothed prices and drawdowns too shallow to believe.
- **Checks the risk:** spots martingale-style profiles, tests trading costs, and replays a prop-firm challenge 2,000
  times to estimate pass and breach odds.
- **Gives a verdict with reasons:** Verified, Promising, Unproven, Likely overfit or Data problem, a 0–100 score, and a
  signed certificate that can be shared.
- **Screens in bulk:** up to 200 traders at once, ranked, with each firm's own pass rules.

## Proof that it is honest: it tests its own algorithm first

Compass's own trend-following portfolio was judged by the same rules, each test run once on data it never saw:

| Test | Result |
| --- | --- |
| Holdout (last 30% of dates) | Sharpe 1.28 vs 1.17 for equal weight; worst drop 8% |
| Backcast 1996–2018 | Worst drop 16% vs 46% for 60/40, but no risk-adjusted edge |
| 25 never-used funds, 17 versions | Sharpe 0.52 vs 0.47; not proven once all 17 tries are counted |
| 15 famous textbook strategies | 0 of 15 survive the luck correction |

It reports its own weaknesses as plainly as its strengths.

## Where it stands (December 2026)

- Working beta: website, API and Python client; automated tests on every change; open source (MIT).
- No paying customers or users yet. Customer interviews with quant clubs, prop firms and platforms started in
  December 2026.
- Live on Vercel; every change merged to main deploys automatically.
- A forward paper record of the algorithm began on 3 December 2026. It is paused until its market-data keys are replaced.

## Built by

Rowen Glidden · [github.com/rglidden-cmyk/Compass-trading](https://github.com/rglidden-cmyk/Compass-trading)

_Research and paper trading only. Not investment advice. Past results do not predict future results._
