# Data architecture

## Sources

| Source | Used for | Access | Licence / constraint |
| --- | --- | --- | --- |
| Alpaca Market Data (free IEX plan) | Daily and intraday bars, snapshots, news | `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` | Licensed to the account holder; redistribution restricted by default (see docs/startup/MARKET_ANALYSIS.md#data-licensing) |
| Deterministic demo generator | Everything above when no keys | built in (`api/_lib.js`) | Simulated; always labelled DEMO |
| SEC EDGAR | Financial statements, filings, filing dates | `SEC_USER_AGENT` contact string | US government data; fair-access limits |
| FRED | Macro series (yield curve, inflation, unemployment) | `FRED_API_KEY` | Free; some series third-party copyrighted |
| Anthropic | ASK answers | `ANTHROPIC_API_KEY` | Paid per token; capped |

## Flow

1. Browser asks `/api/market` for bars (`adjust=all` for research, split-only for charts and Replay).
2. The server fetches from Alpaca (or generates demo), then `dataquality.js` runs its checks and attaches
   **provenance**: provider, simulated vs historical, adjustment, feed, coverage, limitations, quality issues.
3. The browser caches responses in IndexedDB (`fetchcache.js`) and passes bars to the worker.
4. Results carry the provenance forward; simulated results are stamped "SIMULATED DATA: NOT EVIDENCE"; the counsel
   refuses to score data that fails quality checks.
5. Experiments store a FNV-1a fingerprint of the data so a re-run can say whether the data changed.

## Point in time

Fundamentals carry filing dates and `asOf()` lookups so a backtest can use only what was filed by each date. Price
universes are today's listings (survivorship bias, documented).

## Product data

Anonymous events and feedback: schema in `productmetrics.js`, storage in `api/event.js`, definitions in
docs/startup/PRODUCT_METRICS.md. No market data or personal data is stored server-side.
