# Master backlog

The single prioritised list. Anything not here is not planned. Statuses: Proposed, Researching, Ready, In progress,
Testing, Complete, Blocked, Deferred, Rejected. Priority: P0 (launch blocker for the wedge) … P3 (later).
Re-prioritised on 1 Dec 2026 for the decided wedge: **independent quant coders** ([INITIAL_WEDGE.md](INITIAL_WEDGE.md)).

**Score** = (Value + Frequency + Retention + Activation + Differentiation) − (Effort + Maintenance + Cost + Risk),
each 1–5, per the directive's prioritisation factors. Scores are judgement until interviews exist; the evidence
column says what they rest on. Effort: S ≤ 1 day, M ≤ 1 week, L > 1 week.

| ID | Pri | Category | Description | Customer value | Evidence | Depends on | Effort | Score | Acceptance criteria | Status | Verification |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B-30 | P0 | Product | EVID evidence report on the user's own returns (CSV upload/paste, trials, declared holdout, verdict, stats, years, Reality Check, downloads) and `npm run evidence` CLI | The wedge's core workflow | Founder's wedge decision | — | M | 13 | Parser handles delimiters, dates, percent/equity; specific errors; verdict rules match Strategy Lab; holdout-less runs can't be Robust; file never uploaded | **Complete** (Dec 2026) | `test/validate.test.js`, `test/ui_evidence.py` |
| B-08 | P0 | Measurement | Anonymous analytics, founder metrics endpoint, in-app feedback | Know whether the wedge works | Directive Task 8 | — | M | 11 | DNT/GPC respected; opt-out; no tickers/PII; admin token; tests | **Complete** (Dec 2026) | `test/metrics.test.js`, `test/ui_feedback.py` |
| B-03 | — | Product | "Test a rule" home screen (rule-tester wedge) | — | Superseded by the wedge decision | — | — | — | — | **Rejected** (replaced by the EVID home card, done in B-30) | — |
| B-14 | P0 | Legal / ops | Privacy policy and terms page | Required before public launch | Anonymous events and optional feedback contact are collected | B-08 | S | 8 | Pages linked in footer; match actual collection | Proposed | Review |
| B-24 | P1 | Activation | Export snippets for Backtrader, vectorbt, QuantConnect (and the pandas one already shown) in the File format box and README | Removes the main activation friction | MVP journey step 3 | — | S | 12 | Each snippet produces a CSV the parser accepts (tested with fixture files) | Proposed | Unit tests on fixtures |
| B-23 | P1 | Retention | Save each evidence report (settings, verdict, stats; not the data) in the research log; compare two reports | Return reason; tracks a strategy across iterations | MVP journey step 6 | — | S | 11 | Report appears in EXP; compare shows changed verdict and stats | Proposed | Unit + browser |
| B-25 | P1 | Product | Coder-facing landing copy (title, meta description, README top, home card wording) | Value clear to the segment in 5 seconds | Audit finding: copy says "trading terminal" | — | S | 10 | Existing modes still reachable; keyboard shortcuts intact | Proposed | Browser suites + review |
| B-28 | P1 | Differentiation | Minimum backtest length and "months of further holdout needed for significance" | Tells them what to do next, not just a verdict | Bailey et al. MinBTL; common question | — | M | 10 | Formula tested against published examples | Proposed | Unit tests |
| B-27 | P2 | Measurement | Split activation by source (file/paste vs sample) in the founder metrics | Honest activation number | PRODUCT_METRICS | B-08 | S | 8 | Endpoint reports both | Proposed | Unit test |
| B-26 | P2 | Growth | Shareable report link carrying the summary only (verdict, stats), never the returns | Sharing is strong evidence and a growth loop | Directive 4.3 | B-23 | M | 9 | Link renders read-only summary; no return series in the URL | Proposed | Browser test |
| B-29 | P2 | Activation | Run from a Python notebook (documented `subprocess` call or a tiny pip wrapper) | Meets coders where they work | Hypothesis | — | M | 8 | Example notebook cell works end to end | Proposed | Manual + fixture |
| B-31 | P2 | Product | Weekly and monthly return support (periodicity detection, annualisation) | Many export monthly returns | Hypothesis | — | M | 8 | Annualisation correct per periodicity; tests | Proposed | Unit tests |
| B-13 | P1 | Legal | Securities-law review of counsel copy and sizing before charging | Avoid adviser-registration risk | INITIAL_WEDGE regulatory note | Founder engages a lawyer | — | n/a | Written opinion on file | Proposed (founder) | Document on file |
| B-01 | P1 | Quant / data | Run the built-in strategies and train the pooled ML model on real Alpaca history | Credibility of the built-in labs | AUDIT.md: nothing run on real prices | Founder's Alpaca keys on their machine | S | 9 | `npm run train` completes; results recorded in EXPERIMENT_REGISTRY | Blocked (needs founder) | Registry entry + reproduce check |
| B-06 | P2 | Product | Verdict-first layout in Strategy Lab (same as EVID) | Consistency | Audit finding 5 | — | S | 8 | Verdict and reasons on top; stats under details | Proposed | Screenshots |
| B-04 | P2 | Product | Move Replay and missions off the home path (still reachable by command) | Less noise for coders | Founder removed training features | — | S | 7 | REPLAY works by command; no missions card on home | Proposed | Browser suites |
| B-02 | P2 | Data / legal | Bring-your-own Alpaca key for hosted real data in the built-in labs | Real data without redistribution risk | Alpaca terms restrict redistribution | Security review | M | 7 | Keys stay in the browser, sent only to Compass's API, never logged | Proposed | Unit tests + manual check |
| B-15 | P2 | Data | Ask Alpaca in writing about display to users with their own keys | Unblocks hosted real data | MARKET_ANALYSIS | Founder sends the email | S | n/a | Written answer on file | Proposed (founder) | Email on file |
| B-22 | P2 | Engineering | CI on GitHub Actions running unit tests and browser suites (including a11y) | Keeps quality guaranteed | a11y can't run in this environment | — | S | 7 | Workflow green on every push | Proposed | CI log |
| B-16 | P2 | Engineering | Import of an exported research log, with schema validation | Portability without accounts | Audit finding 4 | — | S | 7 | Import validates schema; duplicates skipped | Proposed | Unit tests |
| B-07 | P3 | Growth | Shareable Strategy Lab result link | Sharing for built-in strategies | — | B-26 first | M | 6 | — | Deferred | — |
| B-09 | P3 | Retention | Re-check saved built-in strategy runs on new data | Return reason for lab users | Hypothesis | B-01 | M | 6 | — | Deferred | — |
| B-10 | P3 | Differentiation | Performance by market regime (built-in labs and EVID) | "When does it work?" | Regime engine exists | — | M | 7 | Breakdown sums to the full result; no look-ahead | Proposed | Unit tests |
| B-11 | P3 | Product | Richer custom rules in Strategy Lab (AND/OR, plain-English preview) | Less relevant for coders | Builder exists | — | M | 5 | — | Deferred | — |
| B-05 | P3 | Activation | One-click example rules in Strategy Lab | Less relevant for coders | — | — | S | 5 | — | Deferred | — |
| B-12 | P3 | Growth | Public library of tested strategies with verdicts | Discovery | Hypothesis | Data display rights | L | 6 | — | Deferred | — |
| B-17 | P3 | Quant | Survivorship-free universes | Honest built-in portfolio tests | AUDIT finding 5 | Licensed data | L | 5 | — | Deferred | — |
| B-18 | P2 | Quant | Factor-adjusted alpha (Fama-French) and Hansen's SPA in EVID | Coders will ask "is it just beta / value / momentum?" | AUDIT open list; wedge | Factor data licence check | M | 9 | Matches published factor regressions on test data | Proposed | Unit tests |
| B-19 | P3 | Data | ECC and Department of Internal Affairs sources | Founder request | Links not yet provided | Founder sends links | ? | n/a | — | Blocked (needs founder) | — |
| B-20 | P3 | Product | Accounts and cloud sync | Multi-device | No demand evidence yet | Privacy policy | L | 4 | — | Deferred | — |
| B-21 | — | Product | Real order placement / broker execution | — | Contradicts safety stance; high regulatory risk | — | — | — | — | **Rejected** (needs a separate founder decision to reopen) | — |
