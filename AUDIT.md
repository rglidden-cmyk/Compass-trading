# Compass audit and research roadmap

Phase 1 of the master development prompt ("Compass Quantitative Trading Platform"). Written 1 December 2026 against commit `4a4bc76`, then updated with what Phase 2–3 work changed. Everything below was checked in the code or by running it; estimates are labelled as such.

## 1. Architecture (as found)

Node 22, plain ES modules, no build step, one dev dependency (`axe-core`, tests only). About 10,400 lines excluding vendored files.

| Layer | Modules | Notes |
| --- | --- | --- |
| Server | `server.js`, `api/market.js`, `api/fundamentals.js`, `api/filings.js`, `api/ask.js`, `api/status.js`, `api/_lib.js` | Static allow-list, CSP, gzip/ETag. Alpaca (IEX) bars, snapshots, news, movers; SEC EDGAR facts and filings; Claude for ASK; deterministic demo data when no keys |
| Pure logic (Node and browser) | `core.js` (parser, paper engine, risk checks, Replay), `strategies.js` (backtester, 20 strategies, optimizer), `factors.js`, `counsel.js`, `learn.js`, `model.js`, `analytics.js`, `calendar.js`, `alerts.js`, `schema.js`, `chartinfo.js`, `fetchcache.js`, `themes.js`, `scenarios.js`, `instruments.js` | Unit-tested; shared by the worker, the server and the tests |
| Added in this pass | `dataquality.js`, `risk.js`, `stats.js`, `evaluate.js` | Data checks and provenance, central risk measures, statistical validation, evidence classification |
| Worker | `backtest.worker.js` (+ `ui/btworker.js`) | Backtests, counsel, scan, optimizer, evaluation off the main thread |
| UI | `ui/*` | Simple / Chart / Terminal modes, panels, Strategy Lab, counsel, scan, Replay |
| Scripts | `scripts/train.mjs` | Pooled ML training on real data |

## 2. Baseline (before this pass)

- `npm test`: **102 tests, 102 passed** at the start of the audit; **125 tests, 125 passed** after the second pass (both run 1 Dec 2026).
- `npm run test:ui`: **13 of 14 suites passed**. `ui_a11y` cannot run in the audit environment because `node_modules/axe-core` is not installed and package installs are blocked there. It is not a code failure.
- No real market data was available in the audit environment (no Alpaca keys, no outbound network to providers). **Every backtest number produced here is on simulated data and is not evidence about markets.**

## 3. Problems found

Severity: **High** = can produce a misleading result; **Medium** = limits research quality; **Low** = cosmetic or documentation.

| # | Severity | Finding | Status |
| --- | --- | --- | --- |
| 1 | High | Daily bars requested with `adjustment=split` only. Dividends are excluded, so every return is a **price return**, understating long-run returns by roughly the dividend yield (estimate: ~1.3–2%/yr for the S&P 500) and making any comparison with a total-return benchmark invalid | **Fixed**: research paths (Strategy Lab, counsel, scan, ASK, training) now request `adjustment=all`; charts and Replay keep traded prices. Labelled in provenance |
| 2 | High | Buy-and-hold benchmark was bought at the **close before** the strategy's first possible fill and paid **no cost**, while the strategy fills at the next open with costs. Small but systematic bias in every comparison | **Fixed**: benchmark now buys at the same open with the same cost |
| 3 | High | No data-quality checks: duplicate/unsorted bars, unadjusted splits, stale feeds or missing days would flow silently into backtests and the counsel | **Fixed**: `dataquality.js` checks every daily response on the server; the counsel refuses to score data that fails |
| 4 | High | No statistical test of any result: a backtest "beating buy-and-hold" was shown without uncertainty or a multiple-testing correction, despite 21 strategies and an optimizer | **Fixed**: bootstrap interval, Newey-West t, PSR, Deflated Sharpe and a rule-based evidence label on every Strategy Lab run |
| 5 | Medium | Survivorship bias: universes (`SCAN`, training list, 10-stock test) are today's listed large caps | **Documented** in provenance and README; point-in-time membership needs a data source Compass doesn't have |
| 6 | Medium | Single-asset backtests only; no portfolio-level simulation, rebalancing or cross-sectional strategies | Open, roadmap item 1 |
| 7 | Medium | Cost model is one bps number per side; no spread/impact split, no volume constraints, fractional shares | Open; documented |
| 8 | Medium | Paper trading fills at the last price with no spread or commission | Open, roadmap |
| 9 | Medium | ML labels overlap (20-day forward returns, daily samples), so the AUC on walk-forward predictions has fewer independent observations than it appears | Documented; Newey-West used for return tests; purged k-fold on the roadmap |
| 10 | Medium | The strategy poll weights rules by their result on the last 30%, the same window the counsel calls "unseen". Mild selection on the evaluation window | **Fixed**: weights from 40–70%, judged on the last 30%; plus White's Reality Check across the poll |
| 11 | Low | Risk metrics were computed in three places (`metricsOf`, `analytics.js`, counsel) | Partly fixed: `risk.js` is the source for the new risk report; `metricsOf` kept for compatibility (roadmap: route it through `risk.js`) |
| 12 | Low | `ui_keyboard` had a racy alert step (fixed in the previous pass) | Fixed |

## 4. What changed in this pass (Phases 2–3, first slice)

- **Data integrity:** dividend-adjusted research bars; `dataquality.js` (10 checks); provenance (provider, simulated vs historical, adjustment, feed, coverage, limitations) on every bars response; quality and source shown in the counsel and Strategy Lab; the counsel won't score failing data; ASK is told about data warnings.
- **Benchmark fairness:** same entry open and cost for buy-and-hold.
- **Central risk (`risk.js`):** volatility, downside deviation, Sharpe, max drawdown with recovery time and longest time underwater, Ulcer index, historical VaR and expected shortfall (95%), tracking error, information ratio, up/down capture, beta, correlation, turnover.
- **Statistics (`stats.js`):** Newey-West t, stationary block bootstrap, Probabilistic and Deflated Sharpe, and the evidence classifier with documented rules.
- **Evaluation (`evaluate.js`):** every Strategy Lab run is classified as Insufficient Evidence / Underperforming / Competitive / Promising / Robust Historical Outperformance, with reasons. The 10-stock test feeds into robustness. Simulated runs are stamped "SIMULATED DATA: NOT EVIDENCE".
- **Tests:** `test/research.test.js` (7 tests, covering each data-quality check, provenance, the risk measures on hand-computed series, the statistical functions against theory, each evidence rule, benchmark alignment and reproducibility).

## 5. Roadmap status (updated after the second pass, same day)

| # | Item | Status |
| --- | --- | --- |
| 1 | Portfolio backtester (multi-asset, rebalancing, equal / inverse-vol / risk parity / min variance, asset and sector caps) | **Done**: `portfolio.js`, Portfolio Lab. Open: market-cap weighting, turnover and liquidity limits |
| 2 | Benchmark library (ETF proxies, labelled, inception warnings) | **Done**: `benchmarks.js` (15 proxies). Open: fund-by-fund comparisons on published histories |
| 3 | Locked validation windows | **Done**: optimizer (research 60% / validation 20% / final 20%), and the counsel's strategy poll is now weighted on 40–70% and judged on the last 30% (finding 10 fixed) |
| 4 | Purged, embargoed k-fold CV and full classification metrics | **Done**: `purgedKFold`, `classification` |
| 5 | Experiment registry with reproducibility checks | **Done**: `experiments.js`, EXP panel (browser storage; export JSON). Open: server-side or file-based registry |
| 6 | Cost model v2 and costs in paper trading | **Partly done**: paper trading slippage and commission; break-even cost per strategy. Open: spread vs impact split, volume caps in backtests |
| 7 | Regime engine v2 with confidence; macro from FRED | **Done**: `regime.js`, `macro.js` (FRED needs a key; mock-tested only, as the audit environment can't reach FRED) |
| 8 | Point-in-time fundamentals | **Partly done**: filing dates and `asOf()`. Open: value and quality factors built on them |
| 9 | Drift monitoring of counsel calls | **Done**: counsel monitor (hit rate, calibration, Brier, alerts) |
| 10 | One source of truth for risk metrics | **Done** for drawdown and returns (`metricsOf`, `analytics.maxDrawdownPct` use `risk.js`) |

Other work in this pass:
- **Bug found and fixed:** the portfolio engine paid rebalance costs out of cash after full investment, which meant about 0.05% hidden leverage.
- **Data center panel.**
- **Quant Research workspace.**

Still not done anywhere:
- Validation on real market data: nothing in this repository has been run on real prices yet.
- Survivorship-free universes.
- Factor-adjusted alpha.
- Hansen's SPA test. (White's Reality Check is done, in the counsel's strategy poll.)
- Short-side backtests.
- Intraday backtests.
- Institutional fund comparisons.

## 6. Research (Part 4) scope note

Compass will not reproduce or claim knowledge of any institution's proprietary methods. Where the roadmap cites a method, it cites the public research it comes from (for example Moskowitz, Ooi & Pedersen 2012 for time-series momentum; Bailey & López de Prado 2012 and 2014 for PSR and DSR; Politis & Romano 1994 for the stationary bootstrap; Newey & West 1987). Fund comparisons will use the funds' own published, distribution-adjusted histories only, and only over periods in which the funds existed.
