# Architecture

Authoritative for structure. Formulas and methods are documented in the README ("Quant methodology" onward) and
summarised in [QUANT_METHODOLOGY.md](QUANT_METHODOLOGY.md).

## Shape

```
Browser (static ES modules, no build)                 Server (Node 22 http, or Vercel functions)
──────────────────────────────────────                ─────────────────────────────────────────
index.html → main.js → ui/*                           server.js: static allow-list, CSP, gzip, ETag
  ui/btworker.js ──postMessage──► backtest.worker.js    /api/market       Alpaca bars/snapshots/news or DEMO
     (strategies, counsel, learn, portfolio,            /api/fundamentals SEC EDGAR (+ filing dates)
      regime, evaluate, stats, risk)                    /api/filings      SEC EDGAR
  ui/telemetry.js ──► /api/event                        /api/ask          Anthropic (capped), grounded in counsel
  localStorage / IndexedDB (state, cache, log)          /api/macro        FRED (optional)
                                                        /api/status       which sources are on (never key values)
                                                        /api/event        anonymous events, feedback, founder metrics
```

- **Pure core modules** at the repository root (`core.js`, `strategies.js`, `counsel.js`, `learn.js`, `stats.js`,
  `risk.js`, `evaluate.js`, `portfolio.js`, `regime.js`, `macro.js`, `dataquality.js`, `experiments.js`,
  `productmetrics.js`, `validate.js`, …) have no DOM or network access, so the browser, the worker, the API and the tests share them.
- **Heavy computation runs in a Web Worker** (`backtest.worker.js`), falling back to the main thread if workers are
  unavailable. The server never runs backtests, which keeps hosting cost near zero.
- **API handlers** (`api/*.js`) have the Vercel `(req, res)` signature; `server.js` mounts the same files locally.
  Files starting with `_` are helpers, not routes.
- **Evidence report (EVID)**: `validate.js` parses a user's returns CSV and builds the report in the worker
  (`type: 'evidence'`); the file never leaves the browser. `scripts/evidence.mjs` runs the same code from the
  command line.
- **Demo mode**: with no Alpaca keys, `api/_lib.js` generates deterministic simulated prices, labelled DEMO everywhere.

## State

| What | Where | Lifetime |
| --- | --- | --- |
| Paper account, watchlist, settings | `localStorage` (`ui/state.js`, with schema migration) | Browser |
| Price cache | IndexedDB (`ui/idb.js`, `fetchcache.js`) | Browser |
| Research log, counsel calls | `localStorage` (`ui/expstore.js`) | Browser, last 200 |
| Anonymous id, analytics opt-out | `localStorage` (`ui/telemetry.js`) | Browser |
| ASK daily counters | Upstash Redis or process memory | 48 h |
| Product events, feedback | Upstash Redis or process memory (`api/event.js`) | Capped lists |

There are no user accounts and no server-side user data beyond anonymous events and voluntarily submitted feedback.

## Key decisions

Recorded in [../../DECISIONS.md](../../DECISIONS.md). Engineering-relevant ones: no build step; vendored chart
library with SVG fallback; strict CSP with no inline scripts; computation in the browser; demo data clearly labelled;
no real order placement.
