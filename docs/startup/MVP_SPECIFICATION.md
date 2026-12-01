# MVP specification: "Second opinion on my backtest"

For the decided wedge, independent quant coders ([INITIAL_WEDGE.md](INITIAL_WEDGE.md)). Rewritten on 1 Dec 2026
after the founder's decision; the earlier rule-tester version is in git history.

## Definition

| Element | Definition |
| --- | --- |
| User | Individual who writes their own backtests (Python, QuantConnect, Backtrader, vectorbt, spreadsheets) |
| Problem | No quick, trustworthy way to tell a real edge from luck, overfitting or the benchmark |
| Entry point | Home card "Is your backtest real?", command `EVID` / "validate my backtest", or `npm run evidence` |
| Inputs | CSV of daily returns (decimals, percent or equity curve), optional benchmark and variant columns; number of versions tried; first date not tuned on |
| Actions | Upload/paste → run → read verdict and reasons → inspect statistics, years, Reality Check → download report |
| Results | Verdict with reasons; holdout excess return with bootstrap interval; Newey-West t; PSR; DSR for the trial count; full-period risk; calendar-year table; Reality Check across variants; warnings about the input |
| Saved state | Trials and holdout remembered in the browser; report downloadable as text or JSON. The CSV itself is not stored |
| Return reason | Every new variant or parameter change in their own research gets a fresh check |
| Success condition | Activation: an evidence report on their own (non-sample) returns. Retention: another report in a later week |

## Activation

`evidence_report_run` with source `file` or `paste` (the sample doesn't deliver value, but is tracked). For now the
metrics endpoint counts any `evidence_report_run` (including the sample) or a Strategy/Portfolio Lab backtest as
activation; split by source when there are enough users (backlog B-27). Target hypothesis: median time to
activation under 5 minutes (they must export a file first).

## User journey and friction

| Step | Friction | Fix |
| --- | --- | --- |
| 1 Discover | No audience among quant coders | Answer overfitting questions in quant communities with real reports (GROWTH_STRATEGY) |
| 2 Understand value | Home still opens on a paper portfolio | "Is your backtest real?" card added (done); coder-facing landing copy (B-25) |
| 3 Export returns | They must write the export | Snippets in the File format box (pandas done; Backtrader, vectorbt, QuantConnect: B-24) |
| 4 First report | Input format errors | Tolerant parser (delimiters, date formats, percent/equity detection) with specific errors (done) |
| 5 Understand the result | Verdict vocabulary | Plain-English reasons, labelled statistics, methodology note (done) |
| 6 Save / share | Only downloads | Save in the research log (B-23); shareable report link without the data (B-26) |
| 7 Return | Nothing reminds them | CLI and JSON output fit their pipeline (done) |

## Acceptance criteria

| Criterion | State |
| --- | --- |
| Works reliably | Yes: 7 unit tests on the validator (parser, checks, verdict rules on constructed series, determinism) and a browser suite |
| Explains primary functionality | Yes: intro, file-format help, methodology note in every report |
| No fake data | The only simulated input is the clearly labelled sample ("SAMPLE DATA: NOT EVIDENCE") |
| Shows source information | Report names the strategy and benchmark columns, dates, holdout and whether it was declared |
| Handles unavailable providers | No provider is needed for this workflow |
| Loading and error states | Yes ("Running the evidence checks…", specific parse and data errors) |
| Saves important work | Downloads; settings remembered. Report history is next (B-23) |
| Accessible | Labelled inputs; chart has a text alternative; covered by the a11y suite when it can run |
| Supported screen sizes | Uses the existing responsive modal and tile layout |
| Automated tests | `test/validate.test.js`, `test/ui_evidence.py` |
| Deployable | Yes; no new environment variables |

## Scope

**Build now (done in this pass):** EVID panel, `validate.js`, CLI with JSON and exit codes, home entry point,
analytics event, tests.

**Build next:** B-23 save reports in the research log; B-24 export snippets for Backtrader, vectorbt and
QuantConnect; B-25 coder-facing landing copy; B-26 shareable report link (no data); B-28 minimum backtest length and
"how much more holdout would make this significant"; B-29 a documented way to call it from a Python notebook.

**Do not build yet:** user accounts, hosted report storage, team features, live trading, more ML, weekly/monthly or
intraday returns (daily only for now), ECC and Department of Internal Affairs sources (links pending).
