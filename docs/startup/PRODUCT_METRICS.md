# Product metrics and analytics

Authoritative definitions. The code that computes them is `productmetrics.js`; if this page and the code disagree,
fix one of them in the same change.

## North star: Weekly Retained Research Users (WRRU)

A visitor who did at least one research action in this ISO week (Monday 00:00 UTC) **and** in the previous week.
Research actions: `counsel_read`, `backtest_run`, `optimize_run`, `multi_run`, `portfolio_backtest_run`, `scan_run`,
`ask_sent`, `experiment_reproduced`. Opening a panel or the app is not research.

Why: the wedge's risk is that rule-testing is a one-off. WRRU only grows if people come back to research.

## Supporting metrics

| Metric | Definition |
| --- | --- |
| Activation | Visitor ran a backtest (Strategy Lab or Portfolio Lab); every run is saved to the research log, so this is "ran and saved a reproducible backtest" |
| Activation rate | Activated visitors ÷ visitors |
| Time to activation | Median minutes from first event to first backtest |
| Research users (week) | Visitors with ≥ 1 research action that week |
| New visitors (week) | Visitors whose first event was that week |
| Funnel | visitors → read a counsel → ran a backtest → did research in a later week |
| Feature usage | Count per event and per panel code |
| Demo vs live | Share of research events on demo vs real data (a launch on real data should move this to live) |
| Feedback | Count, average 1–5 rating, latest 20 entries |

## How to read them (honesty rules)

- Under 30 visitors, every rate is an anecdote. The endpoint says so in a `caveat` field.
- Visitors are browsers, not people: clearing storage or a second device counts as a new visitor. Visitors with Do
  Not Track, Global Privacy Control or the opt-out aren't counted at all. So all numbers are lower bounds of usage and
  upper bounds of "distinct people".
- The founder's own testing counts. Opt out in your own browsers (Feedback → "Don't count my usage").
- Never put these numbers in a pitch without the date range, the count, and these caveats.

## What is collected

Per event: a random id generated in the browser, the event name, a server timestamp, and only the props listed in
`EVENTS` (mode, data source demo/alpaca, panel code, strategy key, rating). **Never** tickers, prices, amounts,
account values, IP addresses, names or emails. Feedback stores rating, type, text, the open panel code, and contact
details only if the user types them into the optional field.

Storage: Upstash Redis (if configured) or server memory; capped at 50,000 events and 2,000 feedback entries.

## How the founder reads them

1. Set `ADMIN_TOKEN` (a long random string) in `.env` or Vercel environment variables.
2. `curl -H "Authorization: Bearer $ADMIN_TOKEN" https://<your-site>/api/event`
3. Without Upstash, data resets whenever the server restarts (and on Vercel, per function instance), so configure
   Upstash before inviting real users.

## Targets (hypotheses, revisit after the first cohort)

| Metric | First-cohort target | Why |
| --- | --- | --- |
| Activation rate | ≥ 40% | The workflow is one click from home after B-03/B-05 |
| Median time to activation | ≤ 3 min | Same |
| Week-2 research retention | ≥ 20% of activated | Below this, the wedge is a one-off tool |
| Feedback entries | ≥ 1 per 10 activated users | Signal that people care enough to write |
