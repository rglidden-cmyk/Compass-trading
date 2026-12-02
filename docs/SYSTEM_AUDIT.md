# System audit and capability matrix

Phase 0 of the Universal Intelligence directive (§2). Audited 1 Dec 2026 on `main` after `427ff98` by reading the
code and running the tests (151 unit tests, 17 browser suites). Nothing below is taken from earlier descriptions
without checking the code.

## Stack and shape

- **Runtime:** Node 22, ES modules, **no build step, no runtime dependencies** (dev: axe-core). Lockfile present.
- **Server:** `server.js` (static allow-list, strict CSP, gzip, ETag) mounting `api/*.js` handlers that also run as
  Vercel functions. No database: browser storage (localStorage, IndexedDB) plus optional Upstash Redis.
- **Client:** `index.html` → `main.js` → `ui/*`; heavy computation in a Web Worker (`backtest.worker.js`).
- **Size:** about 11,700 lines of JavaScript (excluding vendored chart library); 10 commits on `main`.

## Verification of previously described capabilities

| Claimed capability | Verified? | Evidence |
| --- | --- | --- |
| 21 strategies | Yes: 21 strategies plus buy-and-hold | `strategies.js` STRATEGIES has 22 keys: buyhold, smaCross, macd, rsi2, donchian, bollinger, tsmom, faber, emaCross, rsiRev, double7, high52, keltner, adxTrend, ichimoku, williams, compass, ml, regime, superEnsemble, counselScore, custom |
| ML ensemble | Yes, small | `learn.js`: L2 logistic regression + gradient-boosted stumps, averaged, Platt-calibrated; walk-forward; purged/embargoed CV. `model.js` exports `MODEL = null` until `npm run train` runs with real keys |
| Alpaca | Yes (code); never run with real keys in this environment | `api/_lib.js`, `api/market.js`; demo fallback |
| FRED | Yes (code); mock-tested only | `api/macro.js`, `macro.js` |
| SEC EDGAR | Yes | `api/fundamentals.js` (XBRL facts with filing dates), `api/filings.js` |
| Anthropic | Yes (code); disabled without key | `api/ask.js`, capped per visitor and per day |
| Vercel | Yes | `vercel.json` (headers mirror server CSP), `.vercelignore` |
| Six-panel terminal | Yes | Terminal mode in `ui/views.js`, slots in `ui/state.js` |
| Historical replay | Yes | `ui/replay.js`, `test/ui_replay.py` |
| Backtesting | Yes | `core.js` fills at next open with costs; `strategies.js`; `portfolio.js` |
| Research logging | Yes | `experiments.js`, `ui/expstore.js`, EXP panel |
| Model configuration | Partial | ML hyperparameters in `learn.js`; no model registry module yet |

## Capability matrix

Recommendation key: **Preserve** (works, keep as is), **Extend** (works, build on it), **Refactor** (works, structure
should change when next touched), **Replace** (should be rebuilt).

| Component | Location | Purpose | Depends on | Data in | Output | Quality | Tests | Limitations | Rec. |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Market data API | `api/market.js`, `api/_lib.js` | Bars, snapshots, news, movers | Alpaca or demo generator; provider guard | Alpaca REST | JSON bars with provenance and quality | Good | `api.test.js` | IEX feed on free plan; survivorship in universes | Extend |
| Data quality (bars) | `dataquality.js` | Gaps, bad OHLC, jumps, staleness on bars | — | bars | issues + provenance | Good | `research.test.js` | Bars only; separate from the new event engine | Refactor into ingestion/ later |
| Provider registry & health | `ingestion/providers.js` | Registry, health, circuit breaker | — | every outbound call | status for SYS | New, good | `system.test.js` | In-process state | Extend |
| Event envelope & quality | `ingestion/events.js` | Bitemporal events, quarantine, idempotency | — | FRED observations | accepted/quarantined events | New, good | `system.test.js` | Only FRED uses it so far; memory only | Extend |
| Fundamentals | `api/fundamentals.js` | Annual XBRL facts with filing dates, `asOf` | SEC EDGAR | companyfacts JSON | yearly rows | Good | `api.test.js` | Annual only; tag coverage varies by company | Extend |
| Accounting screens | `audit.js` | Altman Z'', Beneish M, cash conversion | fundamentals | yearly rows | screens with inputs | New, good | `audit.test.js` | Not for banks/insurers; missing tags | Extend |
| Filings | `api/filings.js` | Recent filings with 8-K item descriptions | SEC EDGAR | submissions JSON | filing list | Good | `api.test.js` | No document text extraction | Extend |
| Macro | `api/macro.js`, `macro.js` | Yield curve, inflation, labour, policy labels | FRED key | FRED series | regime labels with evidence + quality | Good | `research.test.js`, `system.test.js` | No vintage (first-release) dates yet | Extend |
| Strategies | `strategies.js` | 21 strategies, optimizer (60/20/20), custom rule | `core.js`, indicators | bars | signals, trades, metrics | Good | `strategies.test.js` | Long-only; daily | Preserve (split file when touched) |
| Backtest engine | `core.js` | Next-open fills, costs, stops, sizing | — | bars + signals | equity, trades | Good | `core.test.js` | No intraday, no shorting | Preserve |
| ML | `learn.js`, `model.js`, `scripts/train.mjs` | Direction odds with calibration | features | bars | probabilities, AUC | Good method, untrained on real data | `learn.test.js` | Needs real-data training | Extend (model registry) |
| Counsel | `counsel.js` | Factor score, stance, plan, track record | strategies, learn, risk | bars | score, plan, evidence | Good | `counsel.test.js` | Sizing is personalized (regulatory note) | Preserve |
| Statistics | `stats.js`, `evaluate.js` | Bootstrap, NW t, PSR/DSR, Reality Check, evidence labels | — | returns | statistics | Good | `research.test.js` | — | Preserve |
| Evidence report | `validate.js`, `ui/evidence-view.js`, `scripts/evidence.mjs` | Second opinion on user returns | stats, risk | CSV | verdict, stats, factor alpha | Good | `validate.test.js`, `ui_evidence.py` | Can't see inside user's backtest | Extend |
| Portfolio | `portfolio.js` | Basket backtests, 4 weightings, caps | risk | bars | equity, weights | Good | `portfolio.test.js` | No Black-Litterman / mean-variance with views yet | Extend |
| Risk | `risk.js` | Sharpe, Sortino, Calmar, VaR, ES, beta, capture, drawdowns | — | equity curves | metrics | Good | several | Not a separate service; paper limits in UI | Preserve |
| Regime | `regime.js` | Trend/vol/breadth votes with confidence | bars | SPY + sectors | regime + confidence | Good | `research.test.js` | Rules, not HMM | Extend |
| Experiments | `experiments.js`, `ui/expstore.js` | Reproducible run records | — | run settings | records, compare, reproduce | Good | `experiments.test.js` | Browser-only storage | Extend (investigations) |
| ASK (AI) | `api/ask.js`, `ingestion/ai.js` | Grounded Q&A, labelled statements | Anthropic | counsel + data | answer + usage | Good | `api.test.js` | One model, one task | Extend |
| Product analytics | `productmetrics.js`, `api/event.js`, `ui/telemetry.js` | Anonymous events, metrics, feedback | Upstash optional | events | founder metrics | Good | `metrics.test.js`, `ui_feedback.py` | Memory store without Upstash | Preserve |
| System monitor | `api/system.js`, `ui/system-view.js` | Real operational state | providers, ai, client counters | counters | SYS panel | New | `ui_system.py` | Per process | Extend |
| Paper trading | `core.js`, `ui/panels/trading.js` | Orders with slippage/commission, journal, limits | prices | — | positions | Good | `core.test.js`, UI | Paper only, by design | Preserve |
| Replay | `ui/replay.js` | Candle-by-candle practice | bars | — | — | Good | `ui_replay.py` | Training-oriented | Preserve (de-emphasise) |
| Security | `server.js`, `vercel.json` | CSP, allow-list, headers, input validation, rate limits | — | — | — | Good | `server.test.js` | No authentication (no accounts) | Extend when accounts exist |

## Findings

1. **The core is sound and tested;** the gaps are breadth (no alternative data, documents, graph, accounting
   beyond screens) and persistence (no database).
2. **No database is the right call today** (no accounts, computation in the browser). Several directive features
   (knowledge graph, event history, multi-user workspaces) need one; see TECHNICAL_DECISIONS.md ADR-005.
3. **Real data has never flowed through this environment** (no keys, network restricted). Everything is verified
   against mocks and demo data.
4. **The directive's breadth conflicts with the founder's wedge decision** (quant coders). The plan keeps the
   wedge and builds shared foundations that serve both; see IMPLEMENTATION_PLAN.md.
