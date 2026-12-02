# Testing

## Commands

| Command | What it runs | Time |
| --- | --- | --- |
| `npm test` | All `test/*.test.js` with Node's built-in runner (160 tests) | ~10 s |
| `npm run test:ui` | Every `test/ui_*.py` Playwright suite against an in-process server | ~2–3 min |
| `node test/run-ui.mjs feedback` | Only suites whose name contains `feedback` | seconds |
| `npm run bench` | Backtest performance benchmark | ~10 s |

UI suites need Python Playwright and Chrome (`CHROME` env var or `/usr/bin/google-chrome`). `ui_a11y` also needs
`npm install` (axe-core).

## What is covered

- **Correctness of the quant core:** indicators, every strategy, fills at next open, costs, stops, benchmark
  alignment, risk metrics on hand-computed series, statistics against theory, evidence rules, portfolio engine
  (including the cost-sizing bug regression), regime engine, macro rules (mocked FRED).
- **No look-ahead:** features, walk-forward ML, calibration, counsel score strategy, optimizer final window, portfolio
  engine, regime engine are tested by truncating the future and checking past outputs don't change.
- **API:** input cleaning, demo data determinism, rate limits (ASK and events), Upstash calls (mocked), admin token,
  status never leaking keys.
- **Server:** static allow-list (no `.env`, `api/`, `test/`), security headers.
- **Evidence report:** CSV parsing (delimiters, date formats, percent/equity columns), input checks, verdict rules on
  constructed series (strong edge, noise, lag), holdout handling, trial count, Reality Check, determinism
  (`test/validate.test.js`); browser flow including that the returns are never posted (`ui_evidence.py`).
- **Product analytics:** event and feedback cleaning (no tickers or unknown props), metric definitions on a
  constructed dataset, endpoint behaviour (`test/metrics.test.js`).
- **Browser:** every mode and panel, keyboard shortcuts, mobile layout, performance budget (longest main-thread task),
  accessibility (axe), replay, alerts, Strategy Lab, feedback form and analytics opt-out (`ui_feedback.py`).

## Rules

1. Every pure module change ships with a unit test; every UI change keeps the browser suites green.
2. Any new calculation needs a hand-computed or theory-based expected value, not a snapshot of its own output.
3. Any new feature that uses future data needs a no-look-ahead test.
4. Tests never call real providers; network is mocked.
5. A browser suite must not leave requests pending (e.g. `keepalive` fetches stall Playwright's network-idle wait;
   see `ui/telemetry.js`).
