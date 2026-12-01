# Initial wedge

**Decision owner:** the founder. **Status: Decided, 1 December 2026: independent quant coders (segment A).**
The agent had recommended segment B/G (no-code rule testers); the founder chose A. Both options and the reasoning
are kept below so the decision can be revisited with evidence. Nothing here is validated by customers yet: zero
interviews, zero users.

## The wedge

> **COMPASS helps independent quant coders find out whether a backtest they built is a real edge, because their
> current tools leave the overfitting checks (a true holdout, a confidence interval, a Deflated Sharpe for every
> version they tried, a Reality Check across variants) for them to build by hand, so most skip them.**

- **Customer:** an individual who writes their own backtests (Python with pandas / Backtrader / vectorbt / Zipline,
  QuantConnect, or similar), trading their own money or aspiring to, not working at a fund. Segment A in
  [SEGMENT_ANALYSIS.md](SEGMENT_ANALYSIS.md).
- **Problem:** after weeks of iterating they have a good-looking equity curve and no quick, trustworthy way to tell
  whether it's luck, overfitting from trying many versions, or just the benchmark.
- **Primary workflow: "Second opinion on my backtest."** Export daily returns (plus benchmark and any variants) as a
  CSV → drop it into Compass (EVID) or run `npm run evidence -- returns.csv --trials N --holdout DATE` → get the
  verdict (Insufficient evidence / Underperforming / Competitive / Promising / Robust) with reasons, the statistics,
  calendar-year robustness, and a downloadable text/JSON report.

### Why this fits Compass better than it first scored

The segment matrix marked A down for strong competition and no code interface. The returns-file design changes two
of those scores:

- **Compass doesn't compete with their backtester; it sits after it.** QuantConnect, Backtrader and vectorbt users
  keep their tools. Compass is the validation step those tools don't make easy.
- **No market-data licensing problem.** Users bring their own returns; Compass never displays third-party prices for
  this workflow, which removes the biggest launch blocker of the other wedges.
- **The statistics are the product.** For coders, honest methodology is what they came for, and the report is
  machine-readable (JSON, CLI exit codes) so it can sit in their pipeline.

## Evidence for and against

| Claim | Label | Basis |
| --- | --- | --- |
| A sizeable population codes its own backtests | **Supported by evidence** | QuantConnect reports about 50,000 monthly active users (https://www.quantconnect.com/splash; a 2026 review says ~483k registered: https://www.newtrading.io/?p=13451) |
| Some pay for research tools | **Supported by evidence** | QuantConnect Researcher about $60/month (same review) |
| Overfitting is a known, felt problem for this group | **Plausible** | It is a standard topic in the literature Compass implements (Bailey & López de Prado) and on quant forums; not yet heard from a Compass user |
| They would use a separate validator rather than code the checks themselves | **Unvalidated** | The central risk: competent coders can implement DSR in an afternoon, and open-source libraries exist |
| They will come back weekly | **Unvalidated** | Plausible during active research (each new variant), bursty otherwise |
| They will pay | **Unvalidated** | Many expect free, open-source tools; a hosted report service or team features may be needed |
| Compass's statistics are correct | **Supported by evidence** | Unit tests against theory and hand-computed values (`test/research.test.js`, `test/validate.test.js`) |

## Biggest uncertainties (in order)

1. **Build vs use:** do coders prefer a ready validator over a few lines of their own code? Watch whether
   interviewees run their real returns through it and keep the report.
2. **Open source substitutes:** libraries that compute PSR/DSR exist. Compass must be faster to a trustworthy,
   plain-English answer, and complete (holdout handling, trial count, Reality Check, year robustness, warnings).
3. **Frequency and payment:** as above, only behaviour answers these.

## What changes in the product (done in this pass)

- New **EVID** evidence report (`validate.js`, `ui/evidence-view.js`): CSV upload or paste, trials, declared
  holdout, verdict, statistics, years, Reality Check, text/JSON download; analysed in the browser, never uploaded.
- New **CLI** `scripts/evidence.mjs` (`npm run evidence`) with JSON output and exit codes.
- Home screen card "Is your backtest real?" opens EVID; command line understands "validate my backtest".
- Activation now includes `evidence_report_run`.

## Options considered

| Option | Upside | Main risk |
| --- | --- | --- |
| **A. Quant coders (chosen)** | Statistics are the value; no data-licensing problem; complements their tools | Coders may build the checks themselves; payment unproven |
| B/G. No-code rule testers (agent's recommendation) | Compass already serves them; easy to reach | Unproven demand for honesty; data licensing for hosted prices |
| C. Small research teams | Higher willingness to pay | Needs licensed data, accounts, permissions |
| Daily counsel / signals | Easy to market | Crowded, low trust, investment-advice exposure |

## Regulatory note (not legal advice)

Analysing returns the user supplies is historical analysis, not personalized investment advice, which keeps this
wedge lower risk than a recommendations product. The counsel's position sizing is still personalized; get a
securities lawyer's view before charging money (backlog B-13).

## Decision record

| Date | Decision | By | Notes |
| --- | --- | --- | --- |
| 2026-12-01 | Wedge = independent quant coders (A) | founder | Agent recommended B/G; founder chose A. Revisit after 10 interviews or if week-2 retention < 10% |
