# Compass Verify: method

Exactly what `verify.js` does, so a firm, a trader or a lawyer can check every verdict. Engine `verify-1.0`.

## Inputs
- **Returns:** periodic returns (daily, weekly or monthly), as decimals, a % column, or an equity curve.
- **Optional benchmark column:** cash (0%) is used if it's missing. In a file with `returns` and `strategy`, `returns` is read as the market and used.
  A buy-and-hold or S&P 500 column is used the same way.
- **Several rows a day** (hourly bars) are compounded into one return for each calendar date.
- **Optional variant columns:** the other versions tried.
- **Claims:** versions tried (`trials`), holdout start (the first date not used for tuning), turnover per year,
  and live or forward-tracked yes/no.

## Which column is used for what
The first column is the date; the names of the others decide their part. One is judged, one can be the benchmark, columns that only support them
are left out, and the rest count as versions tried. The report names what it left out. These examples are run by the tests (`test/method.test.js`).

| Columns after the date | Judged | Benchmark | Left out | Versions |
| --- | --- | --- | --- | --- |
| `strategy, benchmark` | `strategy` | `benchmark` | | |
| `returns, SPY, v2, v3` | `returns` | `SPY` | | `v2, v3` |
| `strategy, QQQ` | `strategy` | `QQQ` | | |
| `QQQ, IWM, BTC` | `QQQ` | | | `IWM, BTC` |
| `returns, strategy` | `strategy` | `returns` | | |
| `strategy, buy_hold` | `strategy` | `buy_hold` | | |
| `gross_returns, net_returns` | `net_returns` | | `gross_returns` | |
| `equity, cash balance, num_trades` | `equity` | | `cash balance, num_trades` | |
| `rsi, close, position, returns` | `returns` | | `rsi, close, position` | |
| `RSI, MACD, SMA 50` | `RSI` | | | `MACD, SMA 50` |
| `returns, benchmark, excess_return, alpha` | `returns` | `benchmark` | `excess_return, alpha` | |
| `returns, drawdown, rolling_sharpe` | `returns` | | `drawdown, rolling_sharpe` | |
| `returns, strategy, cumulative_market, cumulative_strategy` | `strategy` | `returns` | `cumulative_market, cumulative_strategy` | |

A name that can also be a strategy (QQQ, RSI, alpha) only counts as something else beside a column that is clearly the result.

How the figures are read:
- **The same returns twice**, in decimals and in percent or simple and logarithmic, are one version. The simple ones are judged.
- **A balance or a running total** is turned into the return of each period. **Growth factors** (1.002 for a gain of 0.2%) are read
  as returns from 120 rows on, or from 20 when the column's name says returns, growth or factor. Any
  shorter file can't be told from a balance, and is read as one.
- **Months** written as `2024-01`, `Jan 2024` or `202401` are dated at the end of the month.
- **`NaN`, `NA`, `null` and `#N/A`** are blank cells. `inf`, `-` and other text stop the check, with the row named.
- **A list of trades** is added up by closing date and divided by the starting balance. Profits after costs are used when the file has both;
  otherwise the costs it lists come off, unless they already are.

## Steps
1. **Evidence report** (`validate.js`): splits at the declared holdout (or the last 30%) and computes:
   - out-of-sample excess return with a block-bootstrap 95% interval, widened for short records (`honestRange`);
   - Newey–West t-statistic;
   - PSR, and the Deflated Sharpe for the number of trials;
   - White's Reality Check across variants, and Hansen's SPA test (studentised, and less easily swamped by
     clearly bad variants);
   - calendar-year robustness and minimum backtest length.
2. **PBO** (`stats.js pbo`), when variant columns exist: combinatorially symmetric cross-validation over 16 blocks
   (1,000 sampled splits, seeded). The same trades at another size are one candidate, since their Sharpe is always equal; when there is
   nothing else to compare, this test is left out.
3. **Data and look-ahead flags** (`dataFlags`):
   - **Critical:** a return over 50% in a day (100% for longer periods); full-period Sharpe over 4; more than 80% of
     active periods are gains (in monthly data only if the share is also over 90%, or more than 5 points above what
     the record's own average and swings would give); gains matching the instrument's same-day direction over 75% of the time, including
     when short (only checked when prices are given); more than 1% of dates with a blank cell for the strategy or its
     benchmark; a benchmark that moves more than the extreme-return limit (it is usually in percent);
     dates that have not come yet (more than 2 days after today, or 31 for weeks and months, which are often dated by
     their last day); rows missing from
     the file (more than 1% of weeks or months; in daily data, see below).
   - **Warnings:** a balance that moves more than 5% and more than 10 times a strong day (the 95th percentile of its
     moves), which is usually money paid in or taken out; Sharpe over 2.5; more than 68% winning periods (for monthly records,
     only when the average and swings do not explain it); return autocorrelation over 0.4; calendar gaps of
     more than 10 days; any blank cell, up to 1% of dates; any missing week or month, up to 1%.
   - Dates with a blank cell are left out, never read as 0%. Blanks before the first or after the last figure are not
     counted, and in a balance column the change carries over to the next figure. An empty column is ignored.
   - Rows deleted outright are counted from the calendar. Weekly and monthly data have no holidays, so every gap counts.
     Daily data has holidays, so two things can tell:
     - more than 10% of Monday-to-Friday days have no row; or
     - more than 5% have no row and are **not explained by holidays, and the losses stop short**. From 3% to 5% this is
       only a warning, because an honest stop-loss on a market with moving holidays can look the same. Explained means a closure of three or more weekdays in a row, or a date (or weekday of the
       month, such as the second Monday) that is also absent in at least 60% of the other years. Losses stop short when
       the worst period reaches under 1.5 times as far below the middle period as the 1-in-20 bad one, while the best
       gain reaches further on its side (needs 400 active periods; a stop-loss that fills at one exact level is not
       counted).
   - A record that runs seven days a week (Saturdays and Sundays are each more than 10% of its rows, as in crypto) is
     annualised with 365 days. It has no holidays, so every absent day counts, as for weekly data.
   - Weeks that run Sunday to Thursday, and balance columns, are not checked.
4. **Skill score** (0–100):
   `40·DSR + 20·clip(OOS Sharpe/1, 0, 1) + 15·(share of complete years beating the benchmark; 7.5 if under 3)
   + 15·(1 − PBO; 7.5 without variants) + 10·clip(years/min backtest years, 0, 1) − 15 per critical flag
   − 5 per warning`, clipped to 0–100. Any critical flag caps it at 25.
5. **Verdict**, in this order:
   1. **Data problem:** any critical flag.
   2. **Likely overfit:** PBO > 50%, or Deflated Sharpe < 50% after 10+ tries, or Sharpe falling from above 1
      before the holdout to under 30% of that after it, when the holdout is a year or longer. In a shorter one the
      fall is reported as a warning beside "Unproven". The Deflated Sharpe rule needs a gain after tuning: tries can
      explain a good result, not a loss. A loss that fails it can't be Promising or Verified either.
   3. **Underperforming:** the evidence report says it lagged the benchmark out of sample. Gaps under 0.05% a year, or 0.005 of Sharpe,
      are treated as rounding.
   4. **Verified:** the evidence report rates it robust, Deflated Sharpe ≥ 95%, PBO < 30% (if known) and score ≥ 70.
   5. **Promising:** the evidence report rates it promising or robust.
   6. **Unproven:** everything else.

   Verified and Promising also need a lead that is not only size. On the unseen part, returns are regressed on the
   benchmark's. If they move more than 1.05 times as much and what is left over is not above zero (one side, 95%), or
   if they move exactly with the benchmark (correlation above 0.995, under 0.2% a year left over or not clear), the verdict is Unproven.
   In simulations, twice the benchmark was praised in 22 of 60 records before this rule and in none after it. A real
   5% a year at 1.5 times the benchmark was praised in 25 of 40, down from 36.

   The verdict has the last word. Only 15 of the score's points look at the benchmark (year by year), while 60
   look at the unseen returns alone, so it can be high beside a poor verdict: of 400 seeded records with one version each, 153 of 203 "Unproven" and 20 of 31
   "Underperforming" scored 60 or more. From 60 up, the answer says that the verdict outweighs the score.

## Determinism and records
- **Report id:** a hash of the engine version, the dates, the returns (rounded to 1e-10), the claims and, when given, the
  benchmark and the other versions. The same inputs always give the same id and report. Changing the challenge rules
  does not change the id: they never affect the verdict or the score.
- **Forward tracking** (`track.js`): registration freezes the public summary. Each appended return extends an FNV
  hash chain from a genesis hash, so editing, removing or reordering history breaks the chain. The live cumulative
  return is compared with the backtest's out-of-sample mean ± 1.645·sd·√(n·(1 + n/m)), a 90% band, where the mean came from
  m returns. The n/m part allows for the error in that mean. Without it (before 2026-12-27), a sound strategy was called too low
  22% of the time after a year when m was 76 days, and 13% when m was a year, instead of 5% (6,000 simulated records each).
- **Signed badges** (`api/verify.js`): an HMAC-SHA256 of the public summary with `VERIFY_SIGNING_SECRET`. Badges show
  the verdict only when the signature matches.

## Limits (say these to buyers)
- Compass sees returns, not code or trades. A fabricated returns series that is internally consistent can pass the
  statistics; forward tracking is the defence.
- Heuristic flags can misfire (for example, genuine market-neutral strategies with high hit rates).
- Statistics on short histories are weak whatever the verdict; the minimum-length check says how weak.

## What the simulations showed (seeded, 2026-12-25)
- **Honest strategies called "Likely overfit":** the fall-after-the-holdout rule does this to 7–17% of simulated
  records with a true Sharpe of 0.5 to 2 (normal daily returns, 3 and 7 years, 300 each), because a Sharpe measured
  over one or two years is very noisy. The same rule is what catches most best-of-many picks that understate the tries.
  Measured again on 2026-12-26 (seeded, 4,000 each, last 30% unseen): 9–16% over 3 years, 4–12% over 5, 3–10% over 7 and 1–8% over 10.
  It catches the best of 40 without an edge 66%, 51%, 30% and 10% of the time (400 each). Where it is the only ground, the report says that a real edge can do this too.
  Shorter records, measured on 2026-12-27 (seeded, normal daily returns, last 30% unseen, true Sharpe 0.5 to 3, 4,000 each):
  20–24% over 6 months, 12–22% over 1 year, 8–19% over 1.5 and 5–18% over 2. It still catches the best of 40 picked before
  tuning stopped 65–69% of the time (500 each).
  **Changed on 2026-12-28:** on its own, the rule now needs a year of unseen results. Drawing the two Sharpes directly
  (seeded, 60,000 each, true Sharpe 0.5 to 2, 2 and 5 years of tuning), a steady edge fell this far in up to 40% of records
  with about 10 unseen days, 27% with 3 months, 21% with 6, 17% with 9, 15% with 12 and 11% with 36. The cost: a lucky pick
  with a short holdout and its tries understated is now "Unproven", with the fall reported, instead of "Likely overfit".
- **Strategies without an edge that are praised:** of 300 each with fat-tailed returns, tested once, none was "Promising" or
  "Verified" over 1 or 3 years, and 2.7% were "Promising" over 7. The best of 50 on all the data, with the tries not
  given, was "Promising" 21% of the time over 7 years (100 records). Compass can't see tries it is not told about.
- **Honest monthly strategies called "Data problem":** under the plain 80% limit, simulated records of 3 to 10 years
  with a true Sharpe of 2.5 were flagged as look-ahead 15% of the time (11% at Sharpe 2 with fat tails). Asking the
  share to also exceed what the record's average and swings explain brings that to 2% and 6%. Simulated records that
  peek at the month's direction 50–100% of the time are caught about as often as before (within 2 points).
- **Falls after the holdout:** ratio rules, "beyond chance" rules and fixed floors were compared over their whole range.
  Each one that flags fewer honest records also catches fewer lucky picks. Requiring the earlier Sharpe to be clearly
  above zero for its length does better on average (7.6% honest and 51% caught, against 8.9% and 47%), but only by
  moving catches from 3-year records to 7-year ones, so the ratio is unchanged.
- **The likely range (2026-12-27):** a plain block bootstrap was too narrow. Over 250 simulated records each, with a true Sharpe of 0 or 1,
  the 95% range missed the true yearly return 6–10% of the time in daily and weekly data and 8–14% in monthly data. It understates
  the spread by about one block's share of the data, and a few blocks say little about how wide that spread is. Correcting both
  brings the misses to 4–9%. Of 1,500 records with no edge, 37 are now Promising or Verified, down from 59. Returns that
  run in streaks still miss a little more often.
- **Falls over less than a year (2026-12-27):** with 1 or 2 years of data in all, 17–18% of records with a true Sharpe of 1 or 1.5 were
  called "Likely overfit" (150 each), and so were 58–63% of the luckiest of 20 tries. All of them are now Unproven, which
  endorses neither. Declared tries and versions in the file are still judged at any length.
- **Deleted days:** simulated noise with its worst days deleted (US-like calendar, 150 records per case). With 5% deleted,
  97% are a data problem at 3, 5 and 8 years; with 6%, 99% or more. With 4% deleted only 10–71% are, and most of the rest
  get the warning. **Deleting fewer than about 3% of days is not detected.** Records with fewer than 400 active days are not
  checked for losses that stop short.
- **Why 5% and not lower:** an honest stop-loss that fills with slippage, on a simulated calendar with 11 holidays a year
  that move, was called a data problem in 100% of records at a 3% limit, 65–85% at 4%, 15–41% at 4.5% and 0–1% at 5%. Those
  records get the warning instead. On a US-like calendar none was flagged at any of these limits.

## The Python client
`clients/python` applies the same flags, score, verdict order and next steps, with the same seeded bootstrap. It does not
compute White's Reality Check or the cost, challenge and drawdown tables, and does not read trade logs.

## Without its best days

A record can pass on averages while a handful of days made all the money. The report drops the best 1, 5 and 10 active
periods (counting them as flat) and shows the total return and Sharpe that remain. It also counts how many of the best
periods it takes to erase the whole gain.

Every record looks worse this way, so the count is compared with a baseline: normal returns with the same number of
active periods, average and volatility. Below 60% of that baseline, the report says the profit leans on a few big wins.
The 60% line is a judgement, not a published standard. On simulated five-year records with normal returns, 1 of 798
profitable ones was flagged; with fat-tailed returns (about 4 degrees of freedom) it ranged from 2 of 300 for strong
records to 45 of 207 for weak ones.

It needs at least 100 active periods. It is descriptive: it changes no verdict and no score.

## How deep the worst fall could have been

The reported drawdown is one draw. The report replays the same returns 500 times in a different order (stationary block
bootstrap, blocks of 21 periods on average, so streaks stay together; fixed seed) and shows the middle worst drawdown and
the range that holds 9 in 10 replays, beside the reported one. It needs at least 250 returns and is not run for batches.

It assumes the future resembles the record, so a shock that is not in the record cannot appear. It changes no verdict and
no score. The shallow-drawdown check below is separate: it shuffles single periods and can raise a flag.

## How much trading cost it could take

Turnover is everything bought plus everything sold in a year, divided by the account: buying and later selling the whole
account counts as 2. Break-even cost per side = average yearly return ÷ turnover per year. With the turnover given, the report adds this figure
to its cost table. Without it, the report shows the figure for four trading speeds (2×, 12×, 52× and 252× the account a
year). It changes no verdict and no score.

## Shallow-drawdown check

The same returns are shuffled 200 times (fixed seed) and the worst drawdown of each shuffle is measured. If the real path's worst drawdown is smaller than in 99% of shuffles, a warning (`drawdown-shallow`) is raised: real records rarely look that smooth, and it can mean smoothed prices, hidden losses or a path chosen after the fact. Needs at least 250 returns.
