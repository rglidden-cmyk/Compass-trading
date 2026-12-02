# Experiment registry (company and product experiments)

Not to be confused with the in-app research log (quant backtests, `experiments.js`). This registry records
**business and product experiments**: what we believed, what we did, what happened, what we decided.

Rules: write the hypothesis and success threshold **before** running; record results even when they are bad;
never count a compliment as a result.

| ID | Date started | Hypothesis | Method | Metric and success threshold | Result | Decision | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| E-001 | _not started_ | Quant coders run their own returns through EVID within 5 minutes of opening it | First 10 interviewees, observed | ≥ 5 of 10 produce a report on their own file | — | — | Proposed |
| E-002 | _not started_ | A verdict on their own returns makes coders change what they do next (run a variant, extend the holdout, drop the strategy) | Ask in follow-up two weeks later | ≥ 3 of 10 report a concrete change | — | — | Proposed |
| E-003 | _not started_ | Users return in week 2 without a reminder | First cohort, no emails | ≥ 20% of activated users do research in week 2 | — | — | Proposed |
| E-004 | _not started_ | A $99/yr founding-member offer converts ≥ 5% of retained users | Real offer, after legal checklist and founder approval | ≥ 5% pay | — | — | Proposed (needs founder approval and legal review) |
| E-006 | Dec 2026 | The evidence report can classify constructed series correctly (strong edge → Robust with holdout, noise → not Robust, lag → Underperforming) | `test/validate.test.js` | All cases pass | 7/7 pass | Keep | Complete |
| E-005 | Dec 2026 | Anonymous analytics can be added without breaking the app or tests | Implemented `api/event.js`, `ui/telemetry.js`; ran all suites | All unit tests and browser suites pass (except environment-blocked a11y) | 132/132 unit, 14/15 browser (a11y blocked by missing axe-core) | Keep | Complete |
