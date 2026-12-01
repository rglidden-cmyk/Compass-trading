# Experiment registry (company and product experiments)

Not to be confused with the in-app research log (quant backtests, `experiments.js`). This registry records
**business and product experiments**: what we believed, what we did, what happened, what we decided.

Rules: write the hypothesis and success threshold **before** running; record results even when they are bad;
never count a compliment as a result.

| ID | Date started | Hypothesis | Method | Metric and success threshold | Result | Decision | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E-001 | _not started_ | Rule testers activate (run a backtest) within 3 minutes of landing once "Test a rule" is the home screen | Ship B-03/B-05, invite the first 10 interviewees, compare with current home | Median time to activation ≤ 3 min; activation ≥ 40% | — | — | Proposed |
| E-002 | _not started_ | Seeing an honest verdict on their own rule makes users test a second variation in the same session | Observe in interviews; count `backtest_run` ≥ 2 per activated visitor | ≥ 50% run a second test | — | — | Proposed |
| E-003 | _not started_ | Users return in week 2 without a reminder | First cohort, no emails | ≥ 20% of activated users do research in week 2 | — | — | Proposed |
| E-004 | _not started_ | A $99/yr founding-member offer converts ≥ 5% of retained users | Real offer, after legal checklist and founder approval | ≥ 5% pay | — | — | Proposed (needs founder approval and legal review) |
| E-005 | Dec 2026 | Anonymous analytics can be added without breaking the app or tests | Implemented `api/event.js`, `ui/telemetry.js`; ran all suites | All unit tests and browser suites pass (except environment-blocked a11y) | 132/132 unit, 14/15 browser (a11y blocked by missing axe-core) | Keep | Complete |
