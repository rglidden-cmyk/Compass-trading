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

---

## A-003 · How much do the backtest's shortcuts flatter the champion?

**Registered:** 2026-12-09, before any run (commit `14c20b9`). **Status:** run once on 2026-12-09; no book added.

**Why.** Every backtest here, the holdout that chose the champion and the forward paper record use the same
accounting, with three shortcuts a real account could not take:
1. **Fixed fractions.** Between rebalances each holding stays at the same share of the book. That is the same as
   rebalancing back to it every day for free. In a real account each holding moves with its own price.
2. **Trading at the deciding close.** A decision made with the closing prices is traded at those same prices. A real
   account would see the close and trade the next day at the earliest.
3. **Costs of 5 basis points a trade.** Fair for the biggest funds; perhaps low for the smaller ones.

One shortcut runs the other way: idle cash earns 0%, where a real account would earn T-bill interest. The engine now
has options for real holdings (`drift`) and next-day trading (`lag: 1`), both off by default so no book changes.
(Separately, on the same day, the paper record started charging the backtest's trading costs, which it had left out.
That fixes an omission; it is not part of this experiment.)

**Data.** As A-001 and A-002: Tiingo daily closes adjusted for splits and dividends, the 25 funds in
`research/universe.json`, and BIL for the T-bill row. Training era only: nothing after 2023-12-31. All or nothing: if
any fund fails to load, nothing is computed and the run is tried again later.

**Method.** The champion's frozen settings, run as seven variants, each on all 21 rebalance calendars (phases 0–20),
every run measured on the same dates:

| Variant | What changes |
| --- | --- |
| `as-tested` | Nothing: the champion as every test so far measured it |
| `drift` | Holdings move with their prices between trades |
| `next-day` | Each decision is traded at the next day's close |
| `realistic` | Both of those together |
| `realistic-10`, `realistic-20` | Both, with costs of 10 and 20 basis points |
| `realistic-tbills` | Both, with idle cash in T-bills (context: the shortcut that understates) |

A one-day delay also moves the trading days, and A-001 showed that the calendar alone moves the Sharpe by up to 0.17.
Averaged over all 21 calendars every variant trades on the same set of days, so the average difference from
`as-tested` is the cost of the shortcut itself. Reported for each variant: Sharpe on calendar 0 (the champion's own),
the 21-calendar means of Sharpe, annual return, worst drawdown and turnover, and the mean and range of its
calendar-by-calendar Sharpe difference from `as-tested`.

**Expectations.**
- E1. Drift moves the mean Sharpe by less than 0.05 either way. Holdings drift for 21 days at most.
- E2. Next-day trading lowers the mean Sharpe by between 0 and 0.05. Most of the signals are slow.
- E3. A bug check: going from 5 to 10 and from 10 to 20 basis points lowers the mean annual return by about
  turnover × the extra cost a year, within ±0.1 percentage point.
- E4. Both shortcuts together (`realistic`) leave the mean Sharpe within 0.08 of `as-tested`, the calendar-luck band
  from A-001 and A-002.

**Decision, fixed now.**
- Whatever the result, the champion, every book, the paper record's accounting and the promotion rule stay as they
  are. No variant is a candidate setting.
- The `realistic` figures go into [ALGORITHM.md](../ALGORITHM.md) and onto the Evidence page next to the as-tested
  ones, whatever they show. The full table goes into this entry.
- If `realistic` comes out more than 0.08 below `as-tested` in mean Sharpe, an ablation book `realistic` (the champion
  with drift and next-day trading) joins the forward paper record. The record would then also show what an account
  that really followed the champion earned. Like every ablation it is never a candidate for promotion, and it counts
  as a try like every trend book. Otherwise no book is added: a gap inside calendar luck is too small for a forward
  record of a few years to measure.

**Health bands, from the same run.** The forward record will be checked against what the champion did in its training
years. The bands come from `as-tested` on calendar 0, which is the frozen champion exactly:
- the 5th and 95th percentiles of its realised volatility over 63 trading days;
- the 95th percentile of its daily fall from the highest value of the previous 252 trading days;
- its worst drawdown.

They are frozen in `health.js` (rule `health-1`) before any forward return day is booked, and are never refitted to
forward data. The checks describe the record. They never change a book.

**Counting.** The seven variants are one configuration under different accounting, not candidates. This is not a
try, and nothing is added to `research/trials.json`. Nothing here is holdout evidence.

**Command.** `npm run shortcuts -- --write`. It needs `TIINGO_API_KEY` and saves the summary numbers, never prices, to
`research/shortcuts.json`.

**Result** (run once, 2026-12-09 19:07 UTC; real data, all 25 funds, measured 1996-02-27 to 2023-12-29; every variant
on all 21 calendars, on the same dates). All four expectations were met.

| Variant | Sharpe, calendar 0 | Sharpe, 21-calendar mean | vs as tested | Its range over 21 calendars | Annual return | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`as-tested`** | **0.55** | **0.53** | | | **3.4%** | **17.6%** | **3.7×** |
| `drift` | 0.54 | 0.52 | −0.01 | −0.02 to +0.01 | 3.3% | 17.8% | 3.7× |
| `next-day` | 0.56 | 0.53 | 0.00 | −0.07 to +0.05 | 3.4% | 17.7% | 3.7× |
| `realistic` | 0.55 | 0.52 | −0.02 | −0.07 to +0.02 | 3.3% | 17.8% | 3.7× |
| `realistic-10` | 0.52 | 0.49 | −0.04 | −0.10 to 0.00 | 3.1% | 18.0% | 3.7× |
| `realistic-20` | 0.46 | 0.43 | −0.10 | −0.15 to −0.06 | 2.7% | 18.4% | 3.7× |
| `realistic-tbills` | 0.57 | 0.54 | +0.01 | −0.05 to +0.05 | 3.5% | 17.8% | 3.7× |

Annual return, worst drawdown and turnover are 21-calendar means. Calendar 0 of `as-tested` is the frozen champion
exactly: its 0.55 and 15.6% worst drawdown match A-001, so adding the options changed nothing by default.

- **E1 met.** Real holdings lower the mean Sharpe by 0.01, and no calendar moves by more than 0.02.
- **E2 met.** Next-day trading lowers the mean Sharpe by 0.0025, just inside the expected 0 to 0.05.
- **E3 met.** From 5 to 10 basis points the mean annual return falls 0.19 points, and from 10 to 20 by 0.38. Turnover
  × the extra cost predicts 0.19 and 0.38.
- **E4 met.** Both shortcuts together: 0.52 against 0.53, a gap of 0.02.

**What it means.**
- **The shortcuts flatter the champion very little.** With real holdings and next-day trading together, the mean
  Sharpe is 0.52 against 0.53, and the annual return 3.3% against 3.4%. That gap is a small fraction of the calendar
  luck A-001 measured (0.17). The earlier results did not depend on these shortcuts.
- **Trading a day later costs nothing measurable on average, but moves any one calendar by up to 0.07 either way.**
  On a single calendar the delay would look like a gain or a loss by luck alone. Averaging all 21 calendars is what
  isolates it. Most of the champion's signals are slow, so one day barely matters.
- **Costs matter more than either shortcut.** Each extra 5 basis points takes about 0.2 points a year off the
  return, at a turnover of 3.7 times the book a year. At 20 basis points the mean Sharpe falls by 0.10, to 0.43.
  Costs are the assumption to watch if the champion is ever run on less liquid funds.
- **The shortcut that understates roughly cancels the ones that flatter.** With idle cash in T-bills as well, the
  realistic book's mean Sharpe is 0.54, 0.01 above as tested.

**Health bands** (the frozen champion, 1996-01-26 to 2023-12-29): realised volatility over 63 trading days between
2.5% and 10.8% a year (5th to 95th percentile; median 5.7%); a fall from the one-year high deeper than 8.6% on 5% of
days (median 2.0%); worst drawdown 15.6%.

**Done as decided.** The `realistic` figures are in [ALGORITHM.md](../ALGORITHM.md) and on the Evidence page. No book
is added: `realistic` is 0.02 below `as-tested`, well inside the 0.08 threshold. The health bands are frozen in
`health.js` as rule `health-1`, before any forward return day was booked.

---

## A-004 · Turnover control: trade half of the gap at each rebalance

**Registered:** 2026-12-10, before any run (commit `33ae3d3`). **Status:** run once on 2026-12-10; `partial-trade` registered.

**Why.** A-003 found that trading costs move the champion's result more than any of the backtest's shortcuts: each
extra 5 basis points a trade takes about 0.2 points a year off its return, because it turns over 3.7 times the book
a year. Costs are also the assumption nobody has measured. The roadmap's next item since 4 December is turnover
control by a partial-trade rule. Gârleanu & Pedersen (2013, *Dynamic Trading with Predictable Returns and Transaction
Costs*, Journal of Finance) show that when trading costs money, the best policy moves only part of the way toward the
target each time. Part of every change in the target is noise that would be traded back later, and moving part of the
way nets some of it out before it is paid for. The price is following the signals more slowly, about one rebalance
later at half the gap. The idea predates this data and was not suggested by any result here.

**What changes.** A new engine option, `tradeRate`, off by default, so every registered book is unchanged (the pin
test checks this). At each rebalance, each holding moves only `tradeRate` of the way to its target. Three rules stay
as they are:
- whether to trade a fund is still decided on the whole gap, with the usual 2% buffer;
- a holding whose target is zero is still closed completely;
- no holding ends a trade above the 25% cap.

The candidate is `tradeRate: 0.5`, the plain half-way point, chosen before any run and not fitted. No other rate is
run under this entry.

**Data.** As A-001 to A-003:
- Tiingo daily closes, adjusted for splits and dividends, for the 25 funds in `research/universe.json`;
- training era only, with nothing after 2023-12-31;
- idle cash earns 0%, as in the champion;
- all or nothing: if any fund fails to load, nothing is computed and the run is tried again later.

**Method.** Eight variants, each on all 21 rebalance calendars (phases 0–20), all measured on the same dates:

| Variant | What it is |
| --- | --- |
| `champion` | The champion as every test measured it: fixed fractions, trades at the deciding close, 5 bps |
| `partial` | The same with `tradeRate: 0.5` (the candidate) |
| `champion-real`, `partial-real` | Both with A-003's real execution (holdings drift, next-day trading), at 5 bps |
| `champion-real-10`, `partial-real-10` | The same at 10 bps |
| `champion-real-20`, `partial-real-20` | The same at 20 bps |

For every variant the report gives the same figures as A-003:
- Sharpe on calendar 0;
- the 21-calendar means of Sharpe, annual return, worst drawdown and turnover.

For each half-way variant it adds three comparisons with the champion under the same accounting:
- its calendar-by-calendar difference in Sharpe;
- its calendar-by-calendar difference in worst drawdown;
- its cut in turnover.

**Expectations.**
- E1. Turnover falls by 30% to 50%. If changes in the targets were pure noise around a slow drift, moving half of
  the gap would cut turnover by about 42%. Complete exits are not halved.
- E2. As tested at 5 bps, the mean Sharpe moves by between −0.05 and +0.02. Lower costs add about 0.01, and
  following the signals more slowly costs a little, since most of them are slow.
- E3. With real execution at 20 bps, the half-way book's mean Sharpe is above the champion's.
- E4. The mean worst drawdown moves by less than 2 points either way. Exits are still made in full; only cuts in
  size are slower.
- E5. Bug check: `tradeRate: 1` gives the champion exactly, on every calendar.

**Decision, fixed now.**
- All three tests below use the as-tested rows, which is how the paper record keeps every book, and 21-calendar means:
  - D1: turnover is at least 25% lower than the champion's.
  - D2: the mean Sharpe is no more than 0.05 below the champion's (A-002's band for "close").
  - D3: the mean worst drawdown is no more than 2 points deeper.
- If all three hold, `partial-trade` (the champion with `tradeRate: 0.5`) joins the forward paper record as a
  challenger. Like every challenger, it can replace the champion only under the promotion rule, on forward days.
- Otherwise it is dropped and no book is added. A different rate would need a new pre-registration, not a retry
  under this one.
- If E5 fails, the option has a bug. The results are then void and nothing is registered. The run is repeated after
  the fix, and both runs are reported here.
- Whatever the result:
  - the champion and every existing book stay as they are;
  - the real-execution and cost rows are reported, but they decide nothing.

**Counting.** One candidate, so one try. The real-execution and cost rows evaluate the same candidate under different
accounting, and are not tries. The 21 calendars are diagnostics, as in A-001. If the book is registered, it also
counts as a try when the forward record is judged, like every trend book. Nothing here is holdout evidence.

**Command.** `npm run turnover -- --write`. It needs `TIINGO_API_KEY`, uses 25 Tiingo requests, and saves the summary
numbers, never prices, to `research/turnover.json`.

**Result** (run once, 2026-12-10 at 01:31 UTC). The run used real data for all 25 funds, measured from 1996-02-27 to
2023-12-29, with every variant on all 21 calendars and on the same dates. Four of the five expectations were met. E2
was not met, because the Sharpe ratio rose by more than expected.

| Variant | Sharpe, calendar 0 | Sharpe, 21-calendar mean | vs champion | Its range over 21 calendars | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`champion`** | **0.55** | **0.53** | | | **3.4%** | **6.8%** | **17.6%** | **3.7×** |
| **`partial`** | **0.58** | **0.57** | **+0.04** | **+0.02 to +0.07** | **3.3%** | **6.0%** | **16.3%** | **2.3×** |
| `champion-real` | 0.55 | 0.52 | | | 3.3% | 6.8% | 17.8% | 3.7× |
| `partial-real` | 0.57 | 0.56 | +0.04 | +0.01 to +0.08 | 3.2% | 6.0% | 16.1% | 2.3× |
| `champion-real-10` | 0.52 | 0.49 | | | 3.1% | 6.8% | 18.0% | 3.7× |
| `partial-real-10` | 0.55 | 0.54 | +0.05 | +0.01 to +0.09 | 3.1% | 6.0% | 16.2% | 2.3× |
| `champion-real-20` | 0.46 | 0.43 | | | 2.7% | 6.8% | 18.4% | 3.7× |
| `partial-real-20` | 0.51 | 0.50 | +0.07 | +0.03 to +0.11 | 2.9% | 6.0% | 16.4% | 2.3× |

Annual return, volatility, worst drawdown and turnover are 21-calendar means. Each half-way row is compared with the
champion row under the same accounting. Calendar 0 of `champion` is the frozen champion exactly: its 0.55 and 15.6%
worst drawdown match A-001 and A-003.

- **E1 met.** Turnover fell by 38%, from 3.7 to 2.3 times the book a year.
- **E2 not met, on the upside.** The mean Sharpe rose by 0.04, above the expected range of −0.05 to +0.02. It rose on
  every one of the 21 calendars, by between 0.02 and 0.07.
- **E3 met.** With real execution at 20 basis points, the mean Sharpe was 0.50 against 0.43.
- **E4 met.** The mean worst drawdown was 1.4 points shallower: 16.3% against 17.6%.
- **E5 met.** `tradeRate: 1` gave the champion exactly, on every calendar.

**Decision, as fixed.**
- D1 held: turnover fell 38%, against the 25% required.
- D2 held: Sharpe changed by +0.04, where the limit was −0.05.
- D3 held: worst drawdown was 1.4 points shallower, where the limit was 2 points deeper.

So `partial-trade` is registered.

**What it means.**
- **Trading half the gap cut turnover by 38% and cost nothing in these years.** The mean Sharpe was 0.04 higher, on
  every calendar, and the worst fall was shallower. The higher the trading costs, the larger the gain: +0.04 at
  5 basis points, +0.05 at 10 and +0.07 at 20, with real execution.
- **The half-way book carried less risk.** Its volatility was 6.0% a year against 6.8%, and its return was 0.1 point
  a year lower: 3.3% against 3.4%.
  - It builds a position over about two rebalances but still closes one in a single trade, so on average it is a
    little less invested.
  - With idle cash earning nothing, holding less does not by itself raise the Sharpe ratio. The gain more likely
    comes from trading less of the noise in the targets. That was not tested separately.
- **A result better than expected calls for more caution, not less.** It is one rule, chosen in advance, on 28 years
  of one set of funds. Those years can still flatter it, and it may do worse in the forward record. Only unseen days
  decide, under the promotion rule.

**Done as decided.**
- `partial-trade`, the champion with `tradeRate: 0.5`, is registered in `scripts/_books.mjs` and `ui/catalog.js`.
- It is pinned in `test/champion-pin.test.js`.
- It joins the paper record on its next booking day.
- The champion is unchanged, and no other rate was run.

---

## A-005 · Rule weights: the same share for every rule, instead of weights fitted each month

**Registered:** 2026-12-10, before any run (commit `58ddbd9`). **Status:** run once on 2026-12-10; `equal-rules` registered.

**Why.** Inside each fund the champion blends its ten rules with mean-variance weights. Every 21 trading days it
looks at the past year of each rule's returns and gives more weight to the rules that earned more for the risk they
took, and none to rules with a negative fitted weight. One year is far too short for that. A rule with a Sharpe ratio
of 0.3 has a t-statistic of about 0.3 after a year, so most of the differences the fit sees are noise, and the weights
follow whichever rules had a lucky year. The playbook lists this as one of the reasons the model lags (1.2, reason 3)
and ranks the fix third of its ideas (3.3). Three sources predate this data:
- DeMiguel, Garlappi & Uppal (2009, *Optimal Versus Naive Diversification*, Review of Financial Studies) tested 14
  fitted portfolio rules on seven datasets. None beat the plain 1/N split reliably out of sample. They estimate that
  mean-variance needs about 3,000 months of data to beat 1/N with 25 assets.
- Chopra & Ziemba (1993, Journal of Portfolio Management) found errors in estimated means to be about ten times as
  costly as errors in variances. Expected returns are what the monthly fit leans on most.
- Carver (2015, *Systematic Trading*) makes the same point for trading rules: their Sharpe ratios rarely differ by
  enough to tell apart without decades of data, so he blends them with fixed weights rather than fitted ones.

The idea was not suggested by any result here.

**What changes.** A new value for the per-fund model's existing `weights` option, `'equal'`. The default stays
`'mv'`, so every registered book is unchanged; the pin test checks this. With `'equal'`:
- at every refit, each rule that has a forecast that day gets the same share, 1/k for k such rules, and nothing is
  fitted;
- the diversification multiplier, which scales the blend back up because the rules partly cancel, is the champion's
  own formula (the rules' return correlations over the same year), applied to the equal weights;
- everything else is the champion's: the rules, the year-long window, the 21-day refit, the sizing and the portfolio.

The candidate is the champion with `model: { weights: 'equal' }`, chosen before any run and not fitted. The model's
other weight modes (`shrunk`, `handcrafted`) are not run under this entry.

**Data.** As A-001 to A-004:
- Tiingo daily closes, adjusted for splits and dividends, for the 25 funds in `research/universe.json`;
- training era only, with nothing after 2023-12-31;
- idle cash earns 0%, as in the champion;
- all or nothing: if any fund fails to load, nothing is computed and the run is tried again later.

**Method.** Four variants, each on all 21 rebalance calendars (phases 0–20), all measured on the same dates:

| Variant | What it is |
| --- | --- |
| `champion` | The champion as every test measured it: fixed fractions, trades at the deciding close, 5 bps |
| `equal` | The same with equal rule weights (the candidate) |
| `champion-real-20`, `equal-real-20` | Both with A-003's real execution (holdings drift, next-day trading) at 20 bps |

For every variant the report gives the same figures as A-004: Sharpe on calendar 0, and the 21-calendar means of
Sharpe, annual return, volatility, worst drawdown and turnover. For each equal-weight variant it adds, against the
champion under the same accounting:
- its calendar-by-calendar difference in Sharpe;
- its calendar-by-calendar difference in worst drawdown;
- its change in turnover.

It also describes the weights inside each fund at every monthly refit from the first measured day: how many rules
have any weight, how often a fund is switched off because every fitted weight is zero, the largest weight, how much
of the weight moves at each refit, the reversal rule's share and the diversification multiplier.

**Expectations.**
- E1. The diagnosis holds: the fitted weights use fewer than 6 of the 10 rules on average, and at least 10% of the
  weight moves at each monthly refit.
- E2. Turnover changes by less than 25% either way. Fixed weights remove the jumps at each refit, but every rule
  keeps its share, including the fast ones that the fit often drops.
- E3. As tested at 5 bps, the mean Sharpe moves by between −0.03 and +0.06. Removing the fitting noise should help,
  as in DeMiguel et al. The reversal rule's fixed tenth and the end of the fit's habit of switching a fund off after a
  bad year could cost something.
- E4. The mean worst drawdown moves by less than 2 points either way.
- E5. Plumbing and bug checks:
  - the `champion` rows reproduce A-004's champion row, to the precision it reported (Sharpe 0.55 on calendar 0,
    0.53 over 21 calendars, worst drawdown 17.6%, turnover 3.7×);
  - at every refit in every fund, each equal weight is exactly 1/k.

**Decision, fixed now.**
- All three tests below use the as-tested rows, which is how the paper record keeps every book, and 21-calendar means:
  - D1: the mean Sharpe is no more than 0.02 below the champion's. The candidate's whole case is that it does at
    least as well with nothing fitted, so the band is tighter than A-004's 0.05.
  - D2: the mean worst drawdown is no more than 2 points deeper.
  - D3: turnover is no more than 25% higher.
- If all three hold, `equal-rules` (the champion with equal rule weights) joins the forward paper record as a
  challenger. Like every challenger, it can replace the champion only under the promotion rule, on forward days.
- Otherwise it is dropped and no book is added. Another weighting (shrunk, handcrafted, capped) would need a new
  pre-registration, not a retry under this one.
- If E5 fails, the results are void and nothing is registered. The run is repeated after the fix, and both runs are
  reported here.
- Whatever the result:
  - the champion and every existing book stay as they are;
  - the real-execution rows and the weight diagnostics are reported, but they decide nothing.

**Counting.** One candidate, so one try. The real-execution rows evaluate the same candidate under different
accounting, and are not tries. The 21 calendars and the weight diagnostics are diagnostics, as in A-001. If the book
is registered, it also counts as a try when the forward record is judged, like every trend book. Nothing here is
holdout evidence.

**Command.** `npm run rule-weights -- --write`. It needs `TIINGO_API_KEY`, uses 25 Tiingo requests, and saves the
summary numbers, never prices, to `research/rule-weights.json`.

**Result** (run once, 2026-12-10 at 17:01 UTC). The run used real data for all 25 funds, measured from 1996-02-27 to
2023-12-29, with every variant on all 21 calendars and on the same dates. Four of the five expectations were met. E3
was not met, because the Sharpe ratio rose by more than expected.

| Variant | Sharpe, calendar 0 | Sharpe, 21-calendar mean | vs champion | Its range over 21 calendars | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`champion`** | **0.55** | **0.53** | | | **3.4%** | **6.8%** | **17.6%** | **3.7×** |
| **`equal`** | **0.67** | **0.60** | **+0.07** | **−0.05 to +0.20** | **3.7%** | **6.5%** | **16.5%** | **3.1×** |
| `champion-real-20` | 0.46 | 0.43 | | | 2.7% | 6.8% | 18.4% | 3.7× |
| `equal-real-20` | 0.59 | 0.51 | +0.08 | −0.04 to +0.21 | 3.2% | 6.5% | 17.4% | 3.1× |

Annual return, volatility, worst drawdown and turnover are 21-calendar means. Each equal-weight row is compared with
the champion row under the same accounting.

The weights inside the funds, at all 6,101 monthly refits from the first measured day:

| | Fitted (champion) | Equal (candidate) |
| --- | ---: | ---: |
| Rules with any weight, on average | 5.1 of 10 | 9.8 of 10 |
| Largest single weight, on average | 43% | 11% |
| Weight that moves at each refit | 22% | 1% |
| Reversal rule: refits where it has weight, and its average weight | 68%, 20% | 99%, 10% |
| Refits where the fund is switched off (every weight zero) | 0.6% | none |
| Diversification multiplier, average | 1.40 | 1.41 |

The equal book falls short of 10 rules, and moves 1% of its weight, only in young funds whose slowest rules are still
warming up.

- **E1 met.** The fitted weights used 5.1 of the 10 rules on average, and 22% of the weight moved at each refit.
- **E2 met.** Turnover fell by 16%, from 3.7 to 3.1 times the book a year.
- **E3 not met, on the upside.** The mean Sharpe rose by 0.07, above the expected range of −0.03 to +0.06. It was
  higher on 14 of the 21 calendars and lower on 7, by up to 0.05.
- **E4 met.** The mean worst drawdown was 1.2 points shallower: 16.5% against 17.6%.
- **E5 met.** The `champion` rows reproduced A-004's to four decimals (Sharpe 0.5507 on calendar 0 and 0.5306 over
  21, worst drawdown 17.65%, turnover 3.709×). Every equal weight was exactly 1/k at every refit.

**Decision, as fixed.**
- D1 held: the Sharpe ratio changed by +0.07, where the limit was −0.02.
- D2 held: the worst drawdown was 1.2 points shallower, where the limit was 2 points deeper.
- D3 held: turnover fell by 16%, where the limit was a rise of 25%.

So `equal-rules` is registered.

**What it means.**
- **The monthly fit was unsteady, as the sources predicted.** It leaned on about five rules at a time, put 43% of
  the weight on the largest, and moved a fifth of the weight every month.
- **The fit favoured the one rule that bets against the trend.** It gave the five-day reversal rule an average of
  20% of the weight, twice an equal share, and used it at two refits in three. Mean-variance weighting rewards a rule
  that moves against the others, because it lowers the blend's risk, even if it earns little. Equal shares halve it.
  Whether that is where the gain comes from was not tested separately.
- **The gain is less steady than A-004's.** Half-way trading was better on all 21 calendars. Equal rule weights were
  better on 14, and the difference ranged from −0.05 to +0.20, so the trading calendar matters a lot here.
- **The gain held at higher costs.** With real execution at 20 basis points the mean Sharpe was 0.51 against 0.43,
  helped by trading 16% less.
- **A result better than expected calls for more caution, not less.** It is one rule, chosen in advance, on 28 years
  of one set of funds. Equal and fitted weights are both made only from past data, so this was a fair race between
  two ways of weighting. But these years can still flatter the winner, and it may do worse in the forward record.
  Only unseen days decide, under the promotion rule.

**Done as decided.**
- `equal-rules`, the champion with `model: { weights: 'equal' }`, is registered in `scripts/_books.mjs` and
  `ui/catalog.js`.
- It is pinned in `test/champion-pin.test.js`.
- It joins the paper record on its next booking day.
- The champion is unchanged. No other weighting was run, and equal weights were not combined with half-way trading;
  that would be a new pre-registration.

## A-006 · Both fixes together: equal rule weights with half-way trading

**Registered:** 2026-12-13, before any run (commit `266ea85`). **Status:** run once on 2026-12-13; `equal-partial` registered.

**Why.** Two studies each registered one change that calms the champion's trading. Each was tested on its own:
- A-004, half-way trading (`partial-trade`; Gârleanu & Pedersen 2013). Each rebalance moves a holding half of the
  way to its target. Turnover fell by 38%, and the mean Sharpe rose from 0.53 to 0.57. It was better on all 21
  calendars.
- A-005, equal rule weights (`equal-rules`; DeMiguel, Garlappi & Uppal 2009). Each rule in a fund gets the same
  share, instead of weights refitted every month. Turnover fell by 16%, and the mean Sharpe rose from 0.53 to 0.60.
  It was better on 14 of the 21 calendars.

They work on different layers:
- equal weights remove noise from each fund's signal: the fitted weights moved a fifth of their total every month;
- half-way trading damps how the book follows its signals, whatever their source.

Carver (2015, *Systematic Trading*) uses the two kinds of control together: fixed forecast weights, plus a buffer
that trades only part of the way to a new position. A-005's entry said the pair had not been tested and that a
combined book would need its own pre-registration. This is that pre-registration.

The idea comes from A-004's and A-005's results on this same training era, so this run is in-sample for the choice
to combine them. That is why the bar below is both parents, not the champion. Both parents are already in the
forward record, so a combined book earns a place only if it adds something to them.

**What changes.** Nothing in the engine. The candidate is the champion with two existing options, `tradeRate: 0.5`
and `model: { weights: 'equal' }`, which were the parents' settings. They are fixed now and not fitted. No other
trade rate or weighting is run under this entry.

**Data.** As A-001 to A-005:
- Tiingo daily closes, adjusted for splits and dividends, for the 25 funds in `research/universe.json`;
- training era only, with nothing after 2023-12-31;
- idle cash earns 0%, as in the champion;
- all or nothing: if any fund fails to load, nothing is computed and the run is tried again later.

**Method.** Six variants, each on all 21 rebalance calendars (phases 0–20), all measured on the same dates:

| Variant | What it is |
| --- | --- |
| `champion` | The champion as every test measured it: fixed fractions, trades at the deciding close, 5 bps |
| `partial` | The champion with half-way trading (A-004's candidate) |
| `equal` | The champion with equal rule weights (A-005's candidate) |
| `both` | The champion with both (the candidate) |
| `champion-real-20`, `both-real-20` | The champion and the candidate with A-003's real execution (holdings drift, next-day trading) at 20 bps |

For every variant the report gives the same figures as A-005: Sharpe on calendar 0, and the 21-calendar means of
Sharpe, annual return, volatility, worst drawdown and turnover. For `both`, it also compares the candidate with each
parent and with the champion, calendar by calendar:
- the difference in Sharpe;
- the calendars on which it is higher;
- the difference in worst drawdown;
- the change in turnover.

**Expectations.**
- E1. Turnover is lower than both parents'. It should be below half-way trading's 2.3 times a year, probably about
  1.9 to 2.1 times.
- E2. As tested at 5 bps, the mean Sharpe is between 0.60 and 0.66. The lower bound is equal weights' own 0.60. The
  upper bound is the two gains added together (0.64), plus 0.02.
- E3. The gains overlap, because both changes cut some of the same trades. Adding half-way trading to equal weights
  raises the mean Sharpe by between 0 and +0.04, which was its gain on the champion.
- E4. The mean worst drawdown is within 2 points of the champion's 17.6%, and probably shallower.
- E5. Plumbing check: the `champion`, `partial` and `equal` rows reproduce the rows saved by A-004 and A-005 to the
  precision they reported (Sharpe within 0.005, worst drawdown within 0.05 points, turnover within 0.05 times).

**Decision, fixed now.**
- Both tests use the as-tested rows, which is how the paper record keeps every book, and 21-calendar means:
  - D1: the mean Sharpe is higher than both parents' on the same dates (`equal` and `partial`).
  - D2: the mean worst drawdown is no more than 2 points deeper than the champion's.
- If both hold, `equal-partial` (the champion with equal rule weights and half-way trading) joins the forward paper
  record as a challenger. Like every challenger, it can replace the champion only under the promotion rule, on
  forward days.
- Otherwise it is dropped and no book is added. The parents stay in the record. Another trade rate or weighting would
  need a new pre-registration, not a retry under this one.
- If E5 fails, the results are void and nothing is registered. The run is repeated after the fix, and both runs are
  reported here.
- Whatever the result:
  - the champion and every existing book stay as they are;
  - the real-execution rows are reported, but they decide nothing.

**Counting.** One candidate, so one try. The parents' rows reproduce earlier tries and are not new ones. The
real-execution rows evaluate the same candidate under different accounting, and are not tries. The 21 calendars are
diagnostics, as in A-001. If the book is registered, it also counts as a try when the forward record is judged, like
every trend book. Nothing here is holdout evidence.

**Command.** `npm run stack -- --write`. It needs `TIINGO_API_KEY`, uses 25 Tiingo requests, and saves the summary
numbers, never prices, to `research/stack.json`.

**Result** (run once, 2026-12-13 at 17:14 UTC). The run used real data for all 25 funds, measured from 1996-02-27 to
2023-12-29, with every variant on all 21 calendars and on the same dates. Four of the five expectations were met. E4
was not met, because the worst drawdown fell by more than expected.

| Variant | Sharpe, calendar 0 | Sharpe, 21-calendar mean | vs champion | Its range over 21 calendars | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **`champion`** | **0.55** | **0.53** | | | **3.4%** | **6.8%** | **17.6%** | **3.7×** |
| `partial` | 0.58 | 0.57 | +0.04 | +0.02 to +0.07 | 3.3% | 6.0% | 16.3% | 2.3× |
| `equal` | 0.67 | 0.60 | +0.07 | −0.05 to +0.20 | 3.7% | 6.5% | 16.5% | 3.1× |
| **`both`** | **0.67** | **0.63** | **+0.10** | **−0.00 to +0.19** | **3.6%** | **5.8%** | **15.4%** | **2.0×** |
| `champion-real-20` | 0.46 | 0.43 | | | 2.7% | 6.8% | 18.4% | 3.7× |
| `both-real-20` | 0.62 | 0.57 | +0.13 | +0.04 to +0.23 | 3.2% | 5.9% | 15.9% | 1.9× |

Annual return, volatility, worst drawdown and turnover are 21-calendar means. Each row is compared with the champion
under the same accounting.

The candidate against each parent and the champion, calendar by calendar, as tested:

| `both` against | Mean Sharpe | Its range | Higher on | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: |
| `partial` (half-way trading alone) | +0.06 | −0.03 to +0.14 | 17 of 21 | 0.9 points shallower | −13% |
| `equal` (equal rule weights alone) | +0.03 | −0.01 to +0.09 | 18 of 21 | 1.1 points shallower | −37% |
| `champion` | +0.10 | −0.00 to +0.19 | 20 of 21 | 2.3 points shallower | −47% |

- **E1 met.** Turnover was 1.98 times a year, below half-way trading's 2.29 and within the expected 1.9 to 2.1.
- **E2 met.** The mean Sharpe was 0.633, within the expected 0.60 to 0.66.
- **E3 met.** Adding half-way trading to equal weights raised the mean Sharpe by 0.035, less than its 0.044 gain on
  the champion, so the gains overlap a little.
- **E4 not met, on the better side.** The mean worst drawdown was 2.3 points shallower than the champion's (15.4%
  against 17.6%). The expected range was within 2 points either way.
- **E5 met.** The `champion`, `partial` and `equal` rows reproduced A-004's and A-005's to four decimals: Sharpe 0.5507,
  0.5755 and 0.6680 on calendar 0, and 0.5306, 0.5747 and 0.5984 over 21 calendars.

**Decision, as fixed.**
- D1 held: the mean Sharpe was 0.633, above both half-way trading's 0.575 and equal weights' 0.598.
- D2 held: the worst drawdown was 2.3 points shallower, where the limit was 2 points deeper.

So `equal-partial` is registered.

**What it means.**
- **The two fixes mostly add up.** Alone they raised the mean Sharpe by 0.04 and 0.07; together by 0.10. They act on
  different layers, and most of each gain survived the other.
- **Together they trade half as much.** Turnover fell from 3.7 to 2.0 times the book a year. At A-003's realistic
  20 basis points per trade, that is worth more: the candidate's Sharpe was 0.57 against the champion's 0.43, and it
  was higher on every calendar.
- **Its worst calendar is the best of the four.** Its lowest Sharpe over the 21 calendars was 0.55. That is above
  the lowest of half-way trading (0.50), equal weights (0.46) and the champion (0.43), and above the champion's
  average (0.53). It was below the champion on 1 calendar of 21, by less than 0.01.
- **It runs at lower risk.** Volatility fell from 6.8% to 5.8%, so the annual return is about the same (3.6% against
  3.4%) while the drawdown is smaller. The book still uses less than its 10% risk target, as the champion does.
- **This is the third look at the same 28 years.** A-004 and A-005 chose the parts on this data, and this run chose
  to put them together. Read it as a reason to watch the combined book on unseen days, not as evidence that it is
  better. Only the forward record decides, under the promotion rule.

**Done as decided.**
- `equal-partial`, the champion with `tradeRate: 0.5` and `model: { weights: 'equal' }`, is registered in
  `scripts/_books.mjs` and `ui/catalog.js`.
- It is pinned in `test/champion-pin.test.js`.
- It joins the paper record on its next booking day. The record has been stuck at 2026-12-03 since the Alpaca keys
  were rejected, so no challenger has any forward days yet.
- The champion is unchanged, and so are both parents. No other trade rate or weighting was run.

## A-007 · Complete clustering for the fund weights

**Registered:** 2026-12-23, before any real-data run. **Status:** run once on 2026-12-25 (`npm run challengers -- --write`, one run
covering A-007 to A-009); **dropped**. The owner said "yes, add challengers" on 2026-12-23.

**Why.** `clusterRules` in `quant31.js` stops merging at two clusters (`while (cl.length > 2)`), so two groups are
never joined even when they are as correlated as the rest. Three near-identical funds get weights 0.25, 0.25 and 0.5
instead of a third each. `test/algo-review.test.js` marks this as a known, withheld fix because it would change the
frozen champion's weights.

**What changes.** A new function, `clusterRulesFull`, and a new engine option `clusterFix` (default off). The frozen
`clusterRules` is untouched, and `test/champion-pin.test.js` shows every registered book gives the same output as
before. The candidate is the champion with `clusterFix: true`. No other setting is run under this entry.

**Data.** As A-001 to A-006: Tiingo daily closes, adjusted for splits and dividends, the 25 funds in
`research/universe.json`, training era only (nothing after 2023-12-31), idle cash earns 0%, all or nothing.

**Method.** The champion and the candidate on all 21 rebalance calendars (phases 0–20), as tested at 5 bps and under
A-003's real execution at 20 bps. The report includes, before any return is read: on what share of calendar 0's
invested days the candidate's fund weights differ from the champion's.

**Expectations.**
- E1. The weights differ on only a minority of days, since the two-cluster case is the exception.
- E2. The mean Sharpe moves by less than 0.05 either way. This is mainly a correctness change.
- E3. The mean worst drawdown moves by less than 2 points either way.

**Decision, fixed now.** Register `cluster-fix` as a forward challenger only if all three hold:
- D1 the mean Sharpe difference over the 21 calendars is not negative;
- D2 the mean worst drawdown is no more than 5 points deeper (the promotion rule's guard);
- D3 the weights differ on at least 1% of invested days (otherwise it is the same book).

Otherwise it is dropped and the result is logged here. **Trials:** adds 1.

**Clarification, 2026-12-25, added before any real-data run; no rule changes.** A-007's decisions use the "as tested" rows (5 bps, 21-calendar means), as `npm run challengers` computes them. The
real-execution 20 bps rows are reported and decide nothing. In the
diagnostic and in D3, "fund weights" means the book's daily holdings on calendar 0, after the trade buffer.

## A-008 · Trade buffer scaled by each fund's own volatility

**Registered:** 2026-12-23, before any real-data run. **Status:** run once on 2026-12-25; **dropped**.

**Why.** The fixed 2-point buffer treats a quiet bond fund and a volatile equity fund alike. No-trade zones in
Gârleanu & Pedersen (2013) widen with volatility and trading cost. A-004 showed that damping turnover noise is worth
something on this data.

**What changes.** A new engine option `bufferVol` (default off). At each decision, each fund's buffer is
`buffer × (its trailing 63-day volatility ÷ the median fund's)`, using only data up to that day. A fund as volatile
as the median keeps the 2-point buffer. The multiplier is fixed by that rule, not tuned; no other form is run.

**Data and method.** As A-007: the champion and the candidate on 21 calendars, as tested at 5 bps and under real
execution at 20 bps.

**Expectations.**
- E1. Turnover changes by less than 15% either way, because the median buffer stays at 2 points.
- E2. The mean Sharpe moves by less than 0.03 either way.

**Decision, fixed now.** Register `vol-buffer` only if both hold:
- D1 turnover (21-calendar mean, as tested) is lower than the champion's;
- D2 the mean Sharpe is not lower than the champion's.

Otherwise it is dropped and the result is logged here. **Trials:** adds 1.

**Clarification, 2026-12-25, added before any real-data run; no rule changes.** A-008's decisions use the "as tested" rows (5 bps, 21-calendar means), as `npm run challengers` computes them. The
real-execution 20 bps rows are reported and decide nothing.

## A-009 · Brake on the book's own drawdown

**Registered:** 2026-12-23, before any real-data run. **Status:** run once on 2026-12-25; `dd-brake` registered.

**Why.** The champion's strength is crash protection. A brake on the book's own drawdown is separate from the
volatility and expected-shortfall overlays already in the engine, so this tests whether those leave drawdown risk on
the table. The risk is whipsaw: selling after the fall and missing the rebound, and the report shows that cost.

**What changes.** A new engine option `ddBrake` (default off). At each decision the target book is multiplied by 1 when
the book is no more than 10% below its own 252-day high, falling in a straight line to 0.5 at a 20% drawdown, and back
up as the book recovers. The two numbers (10% and 0.5) are fixed here and not tuned; no other setting is run. It
uses only the book's own value up to that day.

**Data and method.** As A-007. Calendar-window checks (2000–02, 2008) are not run under this entry: they overlap the
backcast and could not confirm anything.

**Expectations.**
- E1. The mean worst drawdown is shallower by 1 to 4 points.
- E2. The mean Sharpe falls by 0 to 0.03, since the brake gives up some rebound.

**Decision, fixed now.** Register `dd-brake` only if both hold:
- D1 the mean worst drawdown is shallower than the champion's;
- D2 the mean Sharpe is no more than 0.03 below the champion's.

Otherwise it is dropped and the result is logged here. **Trials:** adds 1.

**Clarification, 2026-12-25, added before any real-data run; no rule changes.** A-009's decisions use the "as tested" rows (5 bps, 21-calendar means), as `npm run challengers` computes them. The
real-execution 20 bps rows are reported and decide nothing.

**All three.** If all are run, the trials count goes from 6 to 9. That raises the luck-correction bar for every book,
including these. Training-era results can only register a challenger for the forward record; only unseen days under
`promotion.js` decide anything.

**Result of A-007 to A-009** (run once, 2026-12-25). Real data for all 25 funds, 1996-02-27 to 2023-12-29, every
variant on all 21 calendars. The champion row reproduced A-006's (Sharpe 0.5507 and 0.5306). Numbers are 21-calendar
means; the saved record is `research/challengers.json`.

| Variant | Sharpe | vs champion | Its range | Better on | Annual return | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `champion` | 0.531 | | | | 3.4% | 17.6% | 3.71× |
| `cluster-fix` | 0.531 | 0.000 | none | 0 of 21 | 3.4% | 17.6% | 3.71× |
| `vol-buffer` | 0.564 | +0.033 | −0.001 to +0.062 | 20 of 21 | 3.7% | 17.3% | 3.78× |
| `dd-brake` | 0.530 | −0.001 | −0.017 to +0.011 | 6 of 21 | 3.4% | 17.4% | 3.68× |

- **A-007: dropped.** D3 failed: the fixed clustering changed the holdings on 0% of days. With these 25 funds the last
  two clusters are never correlated above 0.7, so the known flaw has never affected the champion. E1 to E3 met.
- **A-008: dropped.** D2 held (Sharpe was higher), but D1 failed: turnover rose by 2% instead of falling. The rule was
  fixed as "register only if turnover falls", because lower turnover was the reason to try it. The Sharpe gain is
  real in this table and tempting, and that is exactly when a rule fixed in advance has to be kept. Testing it for its
  Sharpe would be a new pre-registration and a new try. E2 was narrowly missed too: the move was 0.033, not under
  0.03. E1 met.
- **A-009: registered** as `dd-brake`. D1 held (0.3 points shallower) and D2 held (0.001 lower Sharpe). E1 was not
  met: 1 to 4 points were expected. The brake does almost nothing, probably (not tested) because the overlay has usually cut the book before
  a 10% fall. It joins the forward record because its rule says so, not because it looks useful.

---

## What "quantum trading" research offers a 25-fund trend book (2026-12-25)

The owner asked for the research on quantum trading to be studied and used. arXiv could not be opened from the session
that did this, so sources marked *(summary)* were read as search summaries and abstracts, not in full.

| Line of work | What it reports | What it means here |
| --- | --- | --- |
| Quantum annealing and QAOA for portfolio choice: *Quantum Portfolio Optimization: An Extensive Benchmark* (arXiv 2509.17876, 2025) *(summary)* | On 250 to 270 real-stock problems, ordinary heuristics clearly beat QAOA and quantum annealing on quality and feasibility | No reason to use quantum hardware. The *formulation* can be tested on a normal computer: A-011 |
| Hybrid annealing on real portfolios (arXiv 2504.08843; 2605.17623) *(summary)* | Works end to end; the authors do not claim an advantage, or credit the classical steps | Same |
| Tensor networks: Mugel et al. (2022, Physical Review Research; arXiv 2007.00017) *(summary)* | Large trading-path problems (52 assets, 8 years) solved on ordinary computers | Helps with problems too big to solve. 25 funds is not one |
| HSBC and IBM (September 2025) *(summary)* | Up to 34% better prediction of whether a bond quote is filled | Not a trading profit, and it disappeared when the quantum step was simulated without hardware noise; [criticised by Scott Aaronson](https://scottaaronson.blog/?p=9170) |
| Quantum machine learning for prices (arXiv 2601.03802, 2512.06630, 2304.12501) *(summary)* | Small, self-reported gains on a few stocks | Needs far more data than 25 funds; the risk is overfitting |
| Random matrix theory, from nuclear physics: Laloux, Cizeau, Bouchaud & Potters (1999, Physical Review Letters) *(summary)* | Most of a correlation matrix's small eigenvalues are noise, and can be cleaned | Useful and cheap: A-010 |
| Eigenrisk, or agnostic risk, parity: Benichou et al. (2017, Journal of Investment Strategies; arXiv 1610.08818); Valeyre (arXiv 2201.06635) *(summary)* | Trend signals times the inverse square root of the cleaned correlation matrix did best of the portfolios compared | The strongest candidate, because it was built for trend books: A-010 |

**In short:** nobody has shown a quantum computer making a better trading decision than a normal one. A quantum
computer solves a given optimisation problem; it does not know which problem is worth solving. Two ideas from this
literature can be tested here on ordinary hardware, and one older idea of our own is run with them.

## A-010, A-011, A-012 · Eigenrisk parity, quantum-style fund selection, and an overlay that only cuts

**Registered:** 2026-12-25, before any real-data run (commit `d078c02`). **Status:** run once on 2026-12-25; all three
**dropped**.

**Why.** See the table above for A-010 and A-011. A-012 was named in ROADMAP.md after A-002: without the overlay the
training-era drawdown was smaller at a similar Sharpe, and the likely cause was the overlay scaling up in calm years.
Cederburg, O'Doherty, Wang & Yan (2020, Journal of Financial Economics) *(summary)* found that scaling by volatility
does not systematically raise returns per unit of risk out of sample.

**What changes.** Each candidate is `equal-partial` (A-006, the best training-era version) plus one option, off by
default. Every registered book keeps its output (`test/champion-pin.test.js`).
- **A-010 `eigen-parity`**, `weighting: 'eigen'`. Positions in risk units are C^(−1/2) × signals, where a signal is
  the fund's blended forecast ÷ 10, and C is the yearly three-year correlation matrix with eigenvalues below the pure-noise
  edge (1 + √(n/T))² replaced by their average. Long only, and a fund not in an up-trend of its own is never held.
- **A-011 `qubo-select`**, `select: 'qubo'`. When more than half of the live funds are in up-trends, hold only half
  of the live funds: the set that minimises xᵀCx ÷ its average − signalᵀx ÷ its average, x ∈ {0,1}. This is the quadratic binary
  problem given to quantum annealers. It is solved by steepest descent from every start; a test checks it finds the
  exact optimum in at least 95% of small problems.
- **A-012 `cut-only`**, `riskOverlay: 'down'`. The overlay can cut the book, never scale it up.

None of these has a number that was tuned. No other setting is run under this entry.

**Data.** As A-001 to A-009: Tiingo, 25 funds, nothing after 2023-12-31, idle cash earns 0%, all or nothing.

**Method.** The champion, `equal-partial` and the three candidates on all 21 calendars at 5 bps, and the last four
under A-003's real execution at 20 bps. A paired block bootstrap (as in `promotion.js`) of each candidate's Sharpe against
`equal-partial`, on returns averaged over the calendars, with Holm's correction over the three, is reported and
decides nothing.

**Expectations.**
- E1. `eigen-parity`: Sharpe within −0.03 to +0.08 of `equal-partial`, with more turnover.
- E2. `qubo-select`: Sharpe lower by 0 to 0.06. Holding fewer funds gives up diversification, and choosing better among
  25 funds is not what limits this book.
- E3. `cut-only`: Sharpe within 0.03 either way; drawdown shallower by 2 points or more; lower return.
- E4. No candidate's Holm-corrected p-value is under 0.05.
- E5. Plumbing: `champion` and `equal-partial` reproduce A-006 (Sharpe within 0.005, drawdown within 0.05 points).
  If not, the run is void.

**Decision, fixed now, for each candidate.** Register it as a forward challenger only if all three hold (21-calendar
means):
- D1 its Sharpe is at least 0.02 above `equal-partial`'s. A bare "higher" is not enough for a seventh look at these years;
- D2 its worst drawdown is no more than 2 points deeper than the champion's;
- D3 under real execution at 20 bps its Sharpe is not below `equal-partial`'s.

Otherwise it is dropped and logged here. Whatever the result, the champion does not change.

**Counting.** Three tries: the count goes from 9 to 12.

**Command.** `npm run quantum -- --write`, which saves `research/quantum.json`.

**Result** (run once, 2026-12-25 at 21:01 UTC). An earlier start the same evening stopped before computing anything:
Tiingo's hourly limit let only 24 of 25 funds load. Real data for all 25 funds, 1996-02-27 to 2023-12-29, 21 calendars.
Numbers are 21-calendar means; the saved record is `research/quantum.json`.

| Variant | Sharpe | vs `equal-partial` | Better on | Annual return | Volatility | Worst drawdown | Turnover | Holm p |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `champion` | 0.531 | | | 3.4% | 6.8% | 17.6% | 3.71× | |
| `equal-partial` | 0.633 | | | 3.6% | 5.8% | 15.4% | 1.98× | |
| `eigen-parity` | 0.631 | −0.002 | 10 of 21 | 4.2% | 6.9% | 19.2% | 3.15× | 1.00 |
| `qubo-select` | 0.602 | −0.032 | 2 of 21 | 3.2% | 5.4% | 14.4% | 2.37× | 1.00 |
| `cut-only` | 0.649 | +0.015 | 20 of 21 | 2.4% | 3.7% | 9.8% | 1.11× | 0.96 |
| *Real execution, 20 bps:* `equal-partial` | 0.569 | | | 3.2% | 5.9% | 15.9% | 1.93× | |
| `eigen-parity` | 0.550 | −0.019 | 2 of 21 | 3.6% | 6.9% | 20.0% | 3.09× | |
| `qubo-select` | 0.523 | −0.046 | 1 of 21 | 2.8% | 5.5% | 15.3% | 2.33× | |
| `cut-only` | 0.580 | +0.011 | 17 of 21 | 2.2% | 3.9% | 10.6% | 1.08× | |

All five expectations were met.

**Decision, as fixed.**
- **A-010 `eigen-parity`: dropped** (D1 and D3 failed). It earned more only by taking more risk: the same Sharpe, a
  deeper fall and 59% more trading.
- **A-011 `qubo-select`: dropped** (D1 and D3 failed). Solving the "quantum" problem well made the book worse,
  because holding fewer funds gave up diversification. The test solves the same problem a quantum annealer would be
  given, so faster hardware would not change this.
- **A-012 `cut-only`: dropped** (D1 failed: +0.015, where 0.02 was needed). It cut the worst fall from 15.4% to 9.8%,
  but the annual return from 3.6% to 2.4%. That is mostly less risk, not more skill. Idle cash earns 0% in this
  accounting, which counts against a book that holds more of it. A version with T-bill cash on both sides would be a new
  pre-registration and a new try; it was not run.

**What it means.** Better mathematics for choosing or weighting the same 25 funds did not help. `equal-partial` is
still the best version on the training years, and only the forward record can show whether it is better than the
champion. The champion is unchanged, no book was added from this entry, and the count of tries is now 12.
