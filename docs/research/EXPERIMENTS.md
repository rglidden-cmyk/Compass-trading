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

**Registered:** 2026-12-07, before any run (commit `06e511c`). **Status:** run once on 2026-12-07; `tranched` registered.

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

**Result** (run once, 2026-12-07; real data, 25 funds, measured 1996-02-26 to 2023-12-29; every book on the same dates).
All five pre-registered expectations were met.

| | Sharpe | Annual return | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: |
| Champion as it runs (offset 0) | 0.55 | 3.4% | 15.6% | 3.7× |
| 21 offsets: lowest to highest | 0.43 to 0.60 | 2.9% to 3.9% | 13.5% to 22.7% | 3.6× to 3.8× |
| 21 offsets: median | 0.54 | | 17.1% | |
| Tranched (4 tranches) | 0.54 | 3.4% | 14.8% | 3.7× |
| Equal weight, same dates (context) | 0.64 | 8.9% | 40.2% | |

**What it means.**
- **Timing luck is large here.** The same strategy, with nothing changed but the day of the month it trades, ranges
  0.17 in Sharpe and 9 points in worst drawdown. That is wider than the ±0.1 band in which every version differed from
  the champion in the 2026-12-05 exploration. So differences between versions of that size cannot be read as better or
  worse methods: the calendar alone produces them.
- **The champion's calendar was about average on Sharpe** (rank 12 of 21) but lucky on drawdown: 15.6% against a
  median of 17.1%. Its recorded worst drawdown understates what the method itself implies.
- **Tranching does what it should:** the median Sharpe with less dependence on the calendar, a smaller worst drawdown
  than the median offset, and the same turnover.
- **Not shown:** that tranching improves the average result. It isn't expected to, and on these data it doesn't.

**Done as decided.** `tranched` is registered as a forward paper challenger (late book). Comparisons between versions
should be read against a calendar-luck band of about ±0.08 Sharpe; see A-002.

---

## A-002 · Every version compared with calendar luck averaged out

**Registered:** 2026-12-07, after A-001 and before this run (commit `272ee2d`). **Status:** run once on 2026-12-07.

**Why.** A-001 showed that the rebalance calendar alone moves the champion's training-era Sharpe by up to 0.17. The
2026-12-05 exploration compared every version on one calendar each, so its ranking may be mostly calendar luck. Running
every version as 4 tranches averages that out, and running each of its 4 calendars separately shows how much of each
version's result depends on the calendar.

**Data.** As A-001: Tiingo, the 25 research funds, nothing after 2023-12-31. BIL bars for the books that hold idle
cash in T-bills (`tbill-cash`, `core-satellite`), as `npm run explore` does. Every version is measured on the same
dates.

**Method.** `npm run explore -- --tranches 4`: every trend book in the paper record's definitions (champion,
challengers, ablation; carry excluded, as in every exploration) with `tranches: 4`, judged by Compass Verify as one of
N tries against equal weight. The new `tranched` book is the tranched champion, so in this run it is identical to the
champion and adds nothing.

**Expectations.**
- E1. The champion's range across its 4 calendars spans at least 0.05 Sharpe (consistent with A-001).
- E2. Apart from `aggressive` and `core-satellite`, which change how much is invested rather than the method, every
  version's tranched Sharpe is within ±0.1 of the tranched champion's.
- E3. `core-satellite` has the highest tranched Sharpe, as in the 2026-12-05 exploration.

**Decision, fixed now.** None. This is a diagnostic: no book is added, changed or dropped because of it, and no new
book is designed from it in this session. The forward paper record still decides. The table goes into
[ALGORITHM.md](../ALGORITHM.md) as the training-era picture.

**Counting.** No new candidates; the same books as before. Training-era and in-sample for every book designed after
earlier looks at these data.

**Result** (run once, 2026-12-07 21:46 UTC; real data, 25 funds, measured 1996-03-13 to 2023-12-29; every version
as 4 tranches, on the same dates; 18 versions counted as 18 tries against equal weight). All three expectations were
met.

| Version | Sharpe | vs champion | Annual return | Worst drawdown | Its 4 calendars | Sharpe after 18 tries |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `core-satellite` | 0.66 | +0.12 | 7.1% | 33.9% | 0.63–0.67 | 0.49 |
| `slow-only` | 0.63 | +0.09 | 4.0% | 14.7% | 0.59–0.65 | 0.46 |
| `erc` | 0.58 | +0.04 | 3.7% | 15.6% | 0.45–0.64 | 0.39 |
| `no-overlay` | 0.57 | +0.03 | 2.3% | 9.9% | 0.48–0.60 | 0.37 |
| `tbill-cash` | 0.57 | +0.02 | 3.6% | 14.8% | 0.46–0.59 | 0.37 |
| `regime` | 0.57 | +0.02 | 3.6% | 15.3% | 0.48–0.57 | 0.37 |
| `linear-trend` | 0.56 | +0.02 | 3.6% | 15.7% | 0.46–0.61 | 0.37 |
| `xs-tilt` | 0.56 | +0.02 | 3.9% | 18.0% | 0.48–0.58 | 0.36 |
| `yang-zhang` | 0.55 | +0.01 | 3.5% | 14.9% | 0.46–0.56 | 0.35 |
| `vol-12` | 0.55 | +0.01 | 3.8% | 17.7% | 0.41–0.58 | 0.34 |
| **`champion`** | **0.54** | | **3.4%** | **14.8%** | **0.43–0.56** | **0.33** |
| `tranched` | 0.54 | 0.00 | 3.4% | 14.8% | 0.53–0.56 | 0.33 |
| `kalman` | 0.54 | −0.00 | 3.3% | 14.8% | 0.45–0.56 | 0.33 |
| `advanced` | 0.53 | −0.01 | 3.1% | 14.9% | 0.38–0.60 | 0.32 |
| `es-overlay` | 0.53 | −0.01 | 3.1% | 14.2% | 0.45–0.55 | 0.32 |
| `weekly` | 0.51 | −0.03 | 3.1% | 17.5% | 0.48–0.53 | 0.29 |
| `barbell` | 0.50 | −0.04 | 3.1% | 20.2% | 0.44–0.52 | 0.27 |
| `aggressive` | 0.31 | −0.23 | 4.1% | 49.6% | 0.17–0.37 | 0.00 |
| Equal weight (context) | 0.65 | | 9.0% | 40.2% | | |

Compass Verify's verdict against equal weight is "Likely overfit" for every version except `core-satellite`
("Underperforming": a lower return than equal weight).

- **E1 met.** The champion's 4 calendars span 0.43 to 0.56 (0.13), in line with A-001's 0.43 to 0.60 over all 21.
- **E2 met.** Every version except `aggressive` and `core-satellite` is within ±0.1 of the tranched champion. The
  largest gap is `slow-only` at +0.09.
- **E3 met.** `core-satellite` has the highest Sharpe (0.66), as on 2026-12-05.

**What it means.**
- **With calendar luck averaged out, the versions still sit close together.** Thirteen of the other sixteen versions
  are within ±0.05 of the champion, a band narrower than most versions' spread across their own four calendars.
- **`slow-only` is the one method change that stands out**, and only modestly: +0.09, and its worst calendar (0.59)
  beats the champion's best (0.56). It drops the fastest rules (EWMAC 8/32, Breakout 20, Reversal), in line with
  research showing short-horizon trend weakening. It has been in the forward record since its first day; that record
  decides.
- **The risk overlay did not help here.** Without it (`no-overlay`) the Sharpe is similar, the return lower and the
  worst drawdown smaller (9.9% against 14.8%). A likely reason, not tested: the overlay also scales the book *up*, by
  as much as 2×, whenever expected volatility is under 10%, so the champion carries more risk in calm years and
  falls further when calm ends. A diagnostic only: `no-overlay` is the ablation book, and the champion keeps the
  overlay.
- **Nothing beats equal weight on Sharpe except `core-satellite`, by 0.01.** After counting 18 tries, no version is
  better than luck. This matches every earlier test: the trend book protects against crashes; it does not yet show a
  risk-adjusted edge over holding everything.
- **The `tranched` book's own calendars span only 0.53 to 0.56.** That column is not the champion's comparison here:
  it shows the same tranched book started on four different days. It is the dependence on the calendar that
  tranching was registered to remove (A-001), observed directly. This was not a pre-registered expectation.

**Done as decided.** Nothing added, changed or dropped. This table is the training-era picture in
[ALGORITHM.md](../ALGORITHM.md).
