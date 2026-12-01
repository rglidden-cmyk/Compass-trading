# Product audit (feature by feature)

Directive Task 2. Audited 1 December 2026 on `main` with `npm test` (132/132 passing) and the browser suites
(14/15 passing; `ui_a11y` can't run here because `axe-core` isn't installed and installs are blocked in this
environment). Every feature was checked in demo mode only: **no feature has been exercised on real market data.**

**Update, same day:** the founder chose the quant-coder wedge; the "Wedge fit" column below was written for the rule-tester recommendation, and the EVID row was added after the decision.

"Works?" means: behaves as designed in tests and in the browser, on demo data. "Wedge fit" refers to the recommended
wedge in [INITIAL_WEDGE.md](INITIAL_WEDGE.md) (rule testers). Maintenance cost is relative (Low / Med / High).

| Code | Feature | What it does | Works? | Intended user | User value | Maint. | Data needed | Limitations | Wedge fit / MVP call |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BT | Strategy Lab | 21 rule strategies including a custom entry/exit rule builder ("indicator A crosses above indicator B"); next-open fills, costs, stops; evidence verdict (PSR/DSR, bootstrap, Newey-West); walk-forward optimizer; watchlist run | Yes | Rule tester | **Core**: answers "is my rule real?" | High | Daily bars (adjusted) | Long-only; Alpaca history since 2016; today's listings only (survivorship) | **Build now: the hero** |
| PLAB | Portfolio Lab | Basket backtests: selection rules, equal/inv-vol/risk-parity/min-var weights, caps, rebalancing, vs SPY and equal weight | Yes | Rule tester (portfolio) | **Core** for ETF rotation and allocation rules | High | Daily bars for every asset | No market-cap weights, no turnover/liquidity limits | **Build now** |
| EXP | Research log | Saves every run with settings and data fingerprint; compare, export, reproduce; counsel monitor | Yes | Rule tester | Return reason; trust (reproducible) | Med | Browser storage | Browser-only: lost if storage is cleared; not shareable | **Build now**; add share link (Build next) |
| ASK | Trading counsel | Factor score −100…+100, ML odds, strategy poll, stop/target, sizing; optional AI Q&A | Yes (AI needs key) | Active trader | Secondary: a "second opinion" view | High | Bars, news, Anthropic for Q&A | No evidence its calls beat the market; personalized sizing raises advice questions | **Keep, secondary.** Reword as "quant read", not a recommendation |
| SCAN | Watchlist scan | Runs the counsel on a list and ranks | Yes | Active trader | Useful for a watchlist habit | Med | Bars per symbol | Same as counsel | Keep, secondary |
| REGIME | Market regime | Bull/bear/sideways with volatility, breadth, confidence; FRED macro rules | Yes (FRED mock-tested) | Rule tester | Context for "when does my rule work?" | Med | SPY + sector ETFs (5Y); FRED key | Descriptive, not predictive | Build next: "my rule by regime" |
| DATA | Data center | Source, adjustment, coverage, quality checks per symbol | Yes | All | Trust; required by MVP criteria ("show sources") | Low | Status + bars | — | **Build now** (keep) |
| GP / GIP | Charts | Candles, volume, MAs, indicators; intraday | Yes | All | Orientation; expected by users | Med | Bars | Vendor chart lib with SVG fallback | Keep |
| DES / FA | About / Financials | Snapshot; SEC EDGAR statements with filing dates | Yes (EDGAR live when reachable) | Researcher | Context; point-in-time fundamentals exist | Med | SEC EDGAR | No value/quality factors built on it yet | Keep; defer factor work |
| N / TOP | News | Symbol and market headlines | Yes (Alpaca) | Trader | Low for wedge | Low | Alpaca news | Display rights unclear for hosted use | Keep behind keys; review licence |
| WEI / MOST / SECT | Markets, movers, sectors | Indices, gainers/losers, sector heatmap | Yes | Trader | Low for wedge | Low | Snapshots | Movers list is from a fixed universe | Keep, de-emphasize |
| W | Watchlist | Personal list used by scan, multi-run, regime | Yes | All | Medium: personal state | Low | — | Browser storage | Keep |
| TRADE / PORT / JRNL / RISK | Paper trading | Simulated orders with slippage and commission, portfolio, journal with expectancy, daily loss limit and cool-off | Yes | Practising trader | Low-medium for wedge; "try the rule with fake money" | Med | Prices | Paper only, by design; never real orders | Keep, secondary. **Never** add real order placement without a separate founder decision |
| REPLAY | Replay practice | Step through history candle by candle, trade blind | Yes | Learner | Practice / training | Med | Bars | Training-oriented (the founder removed training features) | **Hide from main path**; keep reachable by command |
| Missions / tour / lessons | Onboarding | First-session missions, guided tour, 30-second lessons on `?` | Yes | Beginner | Helps beginners; off-message for rule testers | Low | — | Missions point to trading, not rule testing | Rewrite tour around "test a rule"; drop missions from home |
| HELP | Help | Command list | Yes | All | Low | Low | — | — | Keep |
| Alerts | Price alerts | Browser alerts on price levels | Yes | Trader | Low for wedge | Low | Prices | Only while the tab is open | Keep, de-emphasize |
| EVID | Evidence report | Verdict and statistics for returns from the user's own backtester (CSV), plus a CLI | Yes (unit + browser tested) | Quant coder | **Core for the decided wedge** | Low | None (user's file) | Daily returns only; can't detect look-ahead inside the user's backtest | **Built in this pass** |
| Feedback + analytics | Feedback form, anonymous events, founder metrics | New in this pass | Yes (unit + browser tested) | Founder | Measures the wedge | Low | Optional Upstash, ADMIN_TOKEN | Memory store resets on restart without Upstash | **Build now** (done) |

## Findings that matter most

1. **The best part of Compass is buried.** A new visitor lands on a stock page with Buy/Sell, missions and Replay.
   The evidence engine (Strategy Lab verdict) is two clicks deep. For the wedge, it should be the first screen.
2. **Real data has never been run.** The engine is tested for correctness, but no verdict has been produced on real
   prices. The first real-data run is a launch blocker, and it needs the founder's own Alpaca keys.
3. **Data rights block a hosted real-data launch** until bring-your-own-key exists or Alpaca confirms in writing.
4. **Work isn't portable.** Everything lives in one browser. A rule tester who switches devices loses history.
5. **Copy still sounds like a trading app** ("Buy", "counsel", missions). The wedge needs "test", "evidence", "verdict".
6. **Quality is high for a beta:** CSP and security headers, no secrets in the client, worker-based computation,
   explicit DEMO labelling, accessibility tests, mobile layout tests.
