# Initial market selection

The YC master prompt (document 7) asks for an evaluation of four product directions and one recommendation. The
founder already decided the target segment on 1 Dec 2026 (independent quant coders, see
[startup/INITIAL_WEDGE.md](startup/INITIAL_WEDGE.md)); this file maps that decision onto the four directions so the
reasoning is in one place. Scores are 1 (bad for Compass) to 5 (good), desk-research priors with zero interviews.

| Criterion | A. Quant research workspace | B. AI financial research assistant | C. Advanced retail terminal | D. Developer-focused infrastructure |
| --- | --- | --- | --- | --- |
| Customer urgency | 3 | 3 | 2 | 3 |
| Existing competition (5 = less) | 3 | 2 | 1 | 2 |
| Willingness to pay | 3 | 3 | 3 | 3 |
| Market accessibility | 4 | 3 | 3 | 4 |
| Development difficulty (5 = easier) | 5 | 3 | 2 | 4 |
| Existing Compass capabilities | 5 | 3 | 4 | 4 |
| Data costs (5 = cheaper) | 5 | 3 | 2 | 5 |
| Potential differentiation | 4 | 2 | 1 | 3 |
| Retention potential | 4 | 3 | 3 | 3 |
| **Total (of 45)** | **36** | **25** | **21** | **31** |

## Recommendation: A, with D as its delivery channel

**A. Quantitative research workspace**, narrowed to the founder's wedge: an honest second opinion on backtests that
quant coders already build. Compass's evidence engine (holdout, bootstrap, Deflated Sharpe, Reality Check,
minimum backtest length, factor alpha) is its most differentiated asset and needs no market-data licence when users
bring their own returns. **D** contributes the delivery: the CLI with JSON output and exit codes, so the check fits
into a coder's pipeline.

- **Why not B:** AI research assistants are crowded and AI alone isn't a moat (both directives say so); Compass's AI
  adds most value explaining its own deterministic results, which can follow A.
- **Why not C:** a Bloomberg/TradingView-style terminal for retail competes on breadth and data, where Compass is
  weakest (Bloomberg lists at about $31,980 a year per single terminal, while TradingView and Finviz offer
  inexpensive retail tiers); see [startup/COMPETITIVE_ANALYSIS.md](startup/COMPETITIVE_ANALYSIS.md).

## Approval

The founder approved the segment (quant coders) on 2026-12-01. Any change of direction is the founder's decision
and is recorded in the decision record of INITIAL_WEDGE.md.
