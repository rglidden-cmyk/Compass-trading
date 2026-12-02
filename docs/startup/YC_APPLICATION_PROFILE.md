# YC application profile (honest draft)

A working draft so the founder can see what an application would say **today**. It must stay truthful: no invented
users, traction, revenue, interviews or investor interest. Fields only the founder can answer are marked
_founder to fill_.

**Company name:** Compass

**Describe what your company does in 50 characters or less:** A second opinion on your backtest

**What is your company going to make?**
A validator for people who write their own trading backtests. You export your strategy's daily returns from
whatever you use (Python, QuantConnect, a spreadsheet), tell Compass how many versions you tried and when you
stopped tuning, and get an honest verdict: is the edge real, or luck, overfitting, or just the market? It checks the
untouched holdout with a bootstrap confidence interval, corrects the Sharpe ratio for every version tried (Deflated
Sharpe), runs White's Reality Check across variants, and checks year-by-year consistency. It runs in the browser or
on the command line, and the data never leaves the user's machine.

**Why did you pick this idea? Do you have domain expertise?** _founder to fill_

**How far along are you?**
Working beta, open source, deployable. Evidence report on any backtest's returns (browser and CLI), plus built-in
strategy and portfolio labs, a reproducible research log, anonymous product analytics and in-app feedback. 139
automated tests and 19 browser test suites pass. Not yet launched; no outside user has run it.

**How many active users or customers do you have?** 0.

**Revenue:** $0.

**Who are your competitors, and what do you understand that they don't?**
QuantConnect, Backtrader, vectorbt and similar tools produce backtests; open-source statistics libraries can compute
individual tests. None gives a quick, complete, plain-English verdict that accounts for the holdout and the number
of versions tried, so most people skip the checks. _Founder to add what they understand from their own
experience._

**How do or will you make money?**
Hypothesis: the core report stays free and open source; about $10–15/month for report history, comparisons, factor
analysis and sharing; per-seat pricing for small teams. Unvalidated: no price has been offered to anyone.

**What is the biggest risk?**
That capable coders would rather write the checks themselves than use a tool, and that use is bursty. Payment is
unproven.

**Founders:** _founder to fill (names, roles, time commitment, background)._

**Have you formed a legal entity? Have you taken investment?** _founder to fill._

## What would make this application strong in 8–12 weeks

Real numbers for the metrics in [PRODUCT_METRICS.md](PRODUCT_METRICS.md): interviews completed, activated users,
week-2 research retention, and any payment from a real offer. Until then, the honest answer is "pre-launch".
