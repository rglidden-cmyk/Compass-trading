# Algorithm experiments: pre-registrations and results

Every test of an algorithm idea on real data is written here **before** it is run: what is tested, on which data,
what we expect, and what we will do with each possible result. The git commit that adds the entry is its timestamp.
The result is added afterwards, in the same entry, whatever it shows. Business and product experiments live in
[startup/EXPERIMENT_REGISTRY.md](../startup/EXPERIMENT_REGISTRY.md); the rules for this file are in
[RESEARCH_PROTOCOL.md](../RESEARCH_PROTOCOL.md).

Earlier real-data runs (holdout, robustness, backcast, cross-market check, training-era exploration) were recorded in
[PROGRESS.md](../PROGRESS.md) and in `research/` before this file existed.

---

## A-001 · Rebalance timing luck, and a tranched champion

**Registered:** 2026-12-07, before any run. **Status:** registered, not yet run.

**Why.** The champion rebalances every 21 trading days, counted from a fixed start. Which 21st day that is was never
a decision: it falls out of where the price history begins. Hoffstein, Faber & Braun (2020, *Rebalance Timing Luck*)
show that for monthly-rebalanced tactical strategies the arbitrary choice of day can move results by as much as a real
change of method. If that holds here, part of every result we have recorded (and part of the differences between
versions) is calendar luck, not skill. The standard remedy is tranching: split the capital into parts that run the
same strategy on different days of the cycle.

**Data.** Tiingo daily closes adjusted for splits and dividends, the 25 funds in `research/universe.json`. Training era
only: nothing after 2023-12-31, the cut-off used by `npm run explore`, so the champion's holdout years stay unseen.
Idle cash earns 0%, as in the champion.

**Q1, diagnostic (chooses nothing).** Run the champion's frozen settings 21 times, with the rebalance days shifted by
0, 1, …, 20 days (`phase`). Report Sharpe, annual return and worst drawdown for each, and their spread.
- *Expectation:* the Sharpe ratios span at least 0.05 from lowest to highest.
- None of the 21 runs can be picked as a new setting: they are the same strategy on different calendar days.

**Q2.** The tranched champion: the same settings with 4 tranches rebalancing at offsets 0, 5, 11 and 16 days
(`tranches: 4`), against the champion as it runs today (offset 0) and the median of the 21 offsets.
- *Expectations:*
  - Sharpe within ±0.05 of the 21-offset median;
  - worst drawdown no more than 1 percentage point worse than the median offset's;
  - turnover within ±10% of the champion's.

**Decision, fixed now.**
- `tranched` is registered as a forward paper challenger whatever Q1 and Q2 show. Its purpose is to reduce
  dependence on the calendar, not to raise the average result, so a training-era number is not a reason to keep or
  drop it.
- If the tranched Sharpe comes out more than 0.1 below the 21-offset median, that points to a bug in the tranching
  code (averaging offsets cannot plausibly cost that much), and it is investigated as a bug before registration.
- No other variant is run under this entry.

**Counting.** The 21 offsets are diagnostics of one configuration, not candidates. The tranched book counts as one
more try when the forward record is judged, like every other trend book. Nothing here is holdout evidence.

**Command.** `npm run timing-luck` (writes nothing; needs `TIINGO_API_KEY`).

**Result.** _Not run yet._
