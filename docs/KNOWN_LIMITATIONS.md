# Known limitations

Honest list of what Compass does not do or does only partly, December 2026. Update it in the same change that
removes or adds a limitation.

## Data
- **No real data has been run through this development environment**: no API keys here and outbound network is
  restricted. Provider code is tested against mocks and the demo generator.
- Alpaca free plan: IEX exchange only, history from 2016, today's listings only (survivorship bias in built-in
  universes). Hosted display of Alpaca data to the public needs licence clearance.
- FRED: monthly series have first-release dates; daily Treasury yields count as known only from when Compass fetched them, so historical point-in-time views lack them.
- Fundamentals are annual XBRL only; tag coverage varies by company; no quarterly data, no estimates.
- No options, fixed income beyond FRED yields, FX, commodities, crypto, alternative or satellite data.

## Research
- Long-only, daily backtests; no shorting, intraday or options strategies.
- The pooled ML model is untrained until `npm run train` runs with real keys (`model.js` exports `null`).
- No Black-Litterman or mean-variance-with-views; no HMM regime model; no Probability of
  Backtest Overfitting (CSCV) yet.
- Evidence reports can't detect look-ahead or survivorship bias inside the user's own backtest.

## Platform
- No accounts, authentication or database. Research state lives in the browser; product analytics and AI usage live
  in memory unless Upstash is configured, and are per serverless instance on Vercel.
- System monitor counters are per server process since start.
- One AI task (ASK); no agents or document text intelligence. The knowledge graph holds only SEC self-reported facts (no suppliers, customers or facilities) and is rebuilt per session. No legal engine; accounting is screens only.
- Investigations and the research log live in one browser (export/import as files).
- Terminal panels resize in grid steps (1–2 columns/rows), not by free dragging of borders.
- `ui_a11y` cannot run in the agent environment (axe-core not installed).

## Business
- Zero users, zero interviews, zero revenue. All market sizes and pricing are labelled hypotheses.
- Never places real orders; paper trading only, by design.
