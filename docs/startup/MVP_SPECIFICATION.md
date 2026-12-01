# MVP specification: "Test my rule honestly"

**Status:** Proposed, contingent on the founder choosing the recommended wedge ([INITIAL_WEDGE.md](INITIAL_WEDGE.md)).
If a different wedge is chosen, this file is rewritten, not patched. No MVP code changes (beyond analytics and
feedback, which every wedge needs) are made until the decision is recorded.

## Definition

| Element | Definition |
| --- | --- |
| User | Self-directed investor with a rules-based idea for US stocks/ETFs; no code |
| Problem | Can't tell whether a backtest is real or luck/overfit/eaten by costs |
| Entry point | Home screen "Test a rule" (strategy rule or basket rule), or a shared result link |
| Inputs | A rule (one of 21 strategies, the existing custom entry/exit builder, or a portfolio rule), symbols, period, costs (sensible defaults) |
| Actions | Run → read verdict → open "why" → optionally optimize (walk-forward) → compare with another run |
| Results | Verdict (5 levels) with plain-English reasons; equity curve vs buy-and-hold; costs break-even; regime breakdown |
| Saved state | Every run in the research log with exact settings and data fingerprint |
| Return reason | Re-test as new data arrives ("does my rule still hold?"), compare variants, check drift |
| Success condition | User runs and saves a reproducible backtest (activation) and comes back in a later week to research again (retention) |

## Activation

**Activation event: ran a backtest, which is saved automatically to the research log** (`backtest_run` or
`portfolio_backtest_run`). Time to activation = minutes from first visit to that event. Target (hypothesis):
median under 3 minutes. Both are computed by `productmetrics.js` and shown at `GET /api/event` for the founder.

## User journey and friction

| Step | Today | Friction | Fix (backlog id) |
| --- | --- | --- | --- |
| 1 Discover | No channel | No audience | Public rule library pages (B-12), community posts (GROWTH_STRATEGY) |
| 2 Understand value | Banner says "Bloomberg-style console" | Message is "trading terminal", not "honest rule test" | New headline and home (B-03) |
| 3 Open | Fast static load | — | — |
| 4 Understand UI | Stock page, Buy/Sell, missions | Wrong first impression for the wedge | "Test a rule" home (B-03); hide Replay/missions (B-04) |
| 5 First useful task | BT is 2 clicks deep | Hidden | One-click example rules (B-05) |
| 6 Understandable result | Evidence panel exists | Jargon (PSR, DSR) up front | Verdict-first layout with plain reasons; stats behind "details" (B-06) |
| 7 Save | Automatic, browser-only | Lost on device change | Export/import exists; share link (B-07) |
| 8 Return | Nothing reminds them | No trigger | "Re-check my rules" on return, drift notes (B-09) |

## Acceptance criteria (from the directive) and current state

| Criterion | State |
| --- | --- |
| Works reliably | Yes on demo data; **real-data run pending (B-01)** |
| Explains primary functionality | Partly; rewrite for the wedge (B-03, B-06) |
| No fake data | Demo data is clearly labelled DEMO and "SIMULATED DATA: NOT EVIDENCE". For launch, real data must be the default (B-02) |
| Shows source information | Yes (provenance, Data center) |
| Handles unavailable providers | Yes (falls back to labelled demo; error states with retry) |
| Understandable loading states | Yes |
| Meaningful error states | Yes |
| Saves important work | Yes (browser); portability pending (B-07) |
| Accessible | Yes (axe suite when installed, keyboard tests) |
| Supported screen sizes | Yes (mobile suite) |
| Automated tests | Yes (132 unit, 15 browser suites) |
| Deployable | Yes (Node 22 or Vercel). Public deployment needs founder approval |

## Scope

**Build now** (required for the core workflow): B-01 real-data run, B-02 bring-your-own-key onboarding, B-03
"Test a rule" home, B-04 hide Replay/missions from main path, B-05 example rules, B-06 verdict-first result,
B-08 analytics and feedback (done).

**Build next** (activation, retention, differentiation): B-07 shareable result link, B-09 "re-check my rules",
B-10 rule-by-regime breakdown, B-11 richer custom rules (AND/OR, plain-English preview), B-12 public rule library.

**Do not build yet** (no demonstrated demand): accounts and cloud sync, live trading or broker execution, options,
crypto, intraday backtests, short selling, mobile app, teams/permissions, ECC and Department of Internal Affairs
sources (links still pending from the founder), more ML models.
