# Progress log (read this first when resuming)

Newest entry first. When resuming: read this file, then `git log -5`, then run `npm test` before changing anything.
Entries before 2026-12-03 describe the earlier, broader product (terminal, counsel, Strategy Lab). Those features were
removed when Compass was cut down to the checker and the algorithm; the entries are kept for history.

## 2027-01-01 (site polish and README, asked for by the owner)

- **Polish:** a wider page from 1,600 pixels (1,240 instead of 1,040), fading fills under the example charts, one typeface
  and round warnings in the report, and the closing button kept beside long answers.
- **Found while taking the README's new pictures:** the kept button lay over the full-width table of traders. It now stands
  still once that table is open, and a test holds it there.
- **README:** rewritten where it described the site, with new pictures, a new demo and the link. No result changed.
- **Not changed:** the algorithm, its records, the API and the workflows.

## 2026-12-28 (21:25 hourly run): dates that have not come yet

- Read what eleven more odd files get. One with dates in 2031 to 2033 was judged as if they had happened. Why: no check
  knew what day it was. It is now passed in, so stand-in dates (26 years of undated daily returns reach 2027) are left alone.
- Weeks and months are often dated by their last day, so up to 31 days ahead is allowed there, and 2 for days (time zones).
- Comparable products, from general knowledge, not looked up this hour: bookkeeping and tax software warns about entries
  dated ahead, usually because a year was mistyped.
- Shipped in the same pull request as the 19:25 and 20:25 runs, which was not merged yet.

## 2026-12-28 (20:25 hourly run): percents beside plain zeros

- A strategy flat on 80% of days, written "0", with the other days as "1.2%", showed a worst fall of 122.5%. Why: a column
  counted as percent only when most cells had the sign, and a bare 0 counted against it. Zeros no longer vote.
- With them gone, any other mix is a real one, and it can't be read safely ("0.8" may be 0.8% or 80%). It is refused with an
  example of each. Before, a mix with mostly signs was read silently and wrongly.
- Comparable products, from general knowledge, not looked up this hour: spreadsheets store 0 and 0% as the same number,
  and importers such as pandas leave a mixed column as text rather than guess.
- Shipped in the same pull request as the 19:25 run, which was not merged yet.

## 2026-12-28 (19:25 hourly run): the report on a broken file

- Read the whole report for a file with one year missing. It said 260 rows were absent without saying where, put the mild
  note above the real problem, and asked for four more details although no verdict counts until the file is mended.
  All three are fixed, in the Python client too.
- Why did it ask? The steps about details were added for every verdict, and only the first step looked at which one it was.
- Comparable products, from general knowledge, not looked up this hour: data checkers such as Great Expectations point at
  the rows that failed, because a count alone sends people searching.
- Pull request 128 is live and was checked on the live site. The live site still has no signing key (needs the owner).

## 2026-12-28 (18:25 hourly run): failure messages read in full

- **How:** 27 bad or unusual files (SIMULATED) dropped on the page, and every answer read word for word.
- **Found and fixed:** a date no calendar has, text among the numbers, and a balance of zero or less. All three in `parseReturnsCsv()`, so the API says the same.
- **Why did a balance end up as "3371972%"?** `columnKind()` calls a column a balance only when every figure is above zero, so one that starts at 0 was taken for returns.
- **Known limit:** a column where only a few cells carry "%" is still taken for decimals. It ends as a data problem, with advice about units.
- **Comparable products:** from general knowledge, not looked up this hour: good import screens name the row, quote the cell and say what to write instead.

## 2026-12-28 (17:25 hourly run): percent signs in cells

- **Why did only the API get it wrong?** `parseReturnsCsv()` in `validate.js` looked for "%" in the heading and threw the sign in a cell away. The page never showed it, because `ui/tidy.js` rewrites the file first.
- **Now:** one line in `parseReturnsCsv()` with the page's rule (more than half the filled cells), checked on 14 layouts against the same figures with "%" in the heading.
- **Known limit:** a column where only a few cells carry the sign is still read as decimals, on the page too.
- **Looked at:** the page after 125 and 126 were combined, phone and desktop: in order. The chart's "Tap or slide" wording is right on a touch screen.
- **Comparable products:** from general knowledge, not looked up this hour: spreadsheets and data tools treat the sign in a cell as part of the number.

## 2026-12-28 (pull requests 125 and 126 combined)

- Both had rewritten the file reader, so where they overlapped one rule was kept. `figuresOf()` in `validate.js` turns running totals, growth, basis points and logs into returns; `ui/tidy.js` only settles dates, numbers and headings, so nothing is converted twice.
  Python's `read()` does the same steps in the same order. After a change, compare the page, the API and Python on one file of each kind.
- Still different: the API refuses Excel's day numbers. The page and Python read them. (Percent signs in cells: fixed at 17:25.)

## 2026-12-28 (numbers in the Python client)

- `_numbers()` in `clients/python/compass_verify/__main__.py` follows `numberReader()` in `ui/tidy.js`. A percent sign counts once, also under a heading that says percent.

## 2026-12-28 (22:16 hourly run): written figures in the API

- `plainFigures()` in `validate.js` follows the rule of `numberReader()` in `ui/tidy.js`. A test reads nine ways of writing figures through both and compares them with the plain ones, so the two can't drift apart unseen.
- Two copies for now, because pull request 131 edits `numberReader()`. Once it is merged, the page can use the one in `validate.js`.
- Left alone on purpose: a lone "-" or "#DIV/0!" is still refused in the API; an existing test says that is for the owner of the file to settle.

## 2026-12-28 (21:16 hourly run): newest day first in the API

- `parseReturnsCsv()` in `validate.js` turns a file around when every date is earlier than the one before it, by the page's rule. The same figures in either order now give the same report.
- Known limit, on the page too: several rows a day with the newest first are refused.

## 2026-12-28 (20:16 hourly run): dates the Python client could not read

- `_days()` in `compass_verify/__main__.py` turns the first column into days or names the cell that is none. Before, pandas left the column as text and the command ended in a traceback about a `DatetimeIndex`.
- Checked by reading 17 ways of writing dates (SIMULATED), each with and without a "Total" row, with the old and the new client: files that worked before give the same days and figures.

## 2026-12-28 (19:16 hourly run): commas inside quotes in the API

- `parseReturnsCsv()` in `validate.js` now cuts lines with `splitCsv()`, as the trade-list reader already did. Found by giving 19 unusual files (SIMULATED) to the page, the API and Python.
- Still page and Python only: a "Total" row. The API refuses it with a reason.

## 2026-12-28 (18:16 hourly run): Excel's day numbers and Unix times in the API

- `excelDays()` and `unixTime()` moved from `ui/tidy.js` to `validate.js`; `parseReturnsCsv()` and the page now share them. Python has its own copy of the rule in `_dates()`.
- Still page and Python only: dates with the day first or a two-digit year, and month names with a day.

## 2026-12-28 (Excel day numbers)

- `excelDays()` in `ui/tidy.js`, and the same rule in the Python client's `_dates()`. It needs a column named as a date (or no name), since a price can look the same.
  Old Mac workbooks that count from 1904 would come out four years early; the note names the first date so that this shows. Pull request 126 reads files split by "|".

## 2026-12-28 (repeats in a screen)

- `withoutRepeats()` in `ui/tidy.js`, used when files are dropped for screening. The API and the Python client still count every strategy they are sent.

## 2026-12-28 (dates in the Python client)

- `_open()` and `_dates()` in `clients/python/compass_verify/__main__.py`, with `tests/test_dates.py`. Excel's day numbers are still refused, on the page too.

## 2026-12-28 (profit in money per strategy)

- `moneyHeading()` in `ui/tidy.js` gives such a column the heading of a list of trades. Only the page does this; the API still wants a plain "pnl".

## 2026-12-28 (dates in trade lists)

- The trade branch of `tidy()` in `ui/tidy.js` rewrites such columns, only when their name is about time, so an order's id is left alone.

## 2026-12-28 (units by name)

- `BPS_RE` and `LOG_RE` in `validate.js`, `_BPS` and `_LOG` in the Python client. Log returns are converted after `repeats()`, which still finds the same returns in two forms.

## 2026-12-28 (more dates)

- `dateReader()`, `unixTime()` and `unnumbered()` in `ui/tidy.js`. Still refused: Excel's day numbers, and pandas row numbers in the Python client.

## 2026-12-28 (first day of what is added)

- `tradesToReturnsCsv()` returns `runningFrom`; `liveTrades()` and `readLive()` in `ui/verify-page.js` compare the first day with the last recorded one.

## 2026-12-28 (running profit in money)

- `runningProfit()` in `validate.js` finds the column; `tradesToReturnsCsv()` takes the differences. The Python client reads no money columns, so it is unchanged.

## 2026-12-28 (running totals by name)

- `isRunning()` in `validate.js` and `_is_running()` in the Python client accept a strategy's name beside "cumulative return", "pct", and running profits in percent.

## 2026-12-28 (many strategies in one trade log)

- `splitBatchCsv()` reads quoted cells with `splitCsv()` from `validate.js`.

## 2026-12-28 (unreadable files in a screen)

- `failedText()` in `ui/summary.js` gives the full reasons for the table's hover text and the CSV.

## 2026-12-28 (small accounts)

- `track.js` keeps balances to eight figures; `balanceText()` shows them. Account size inputs are `min="0" step="any"`.

## 2026-12-28 (small amounts in "Your trades")

- `money()` keeps two figures under a tenth; `shares()` adds a decimal to win rates when whole numbers would mislead.

## 2026-12-28 (saved summary)

- `markdown()` adds the yearly return with its 95% range and takes `{ simulated }`. `bpsText()` is shared by the page and the file.

## 2026-12-27 (report id)

- `reportId()` hashes the benchmark and variants when present. Tracking no longer compares ids only: `sameStrategy()` also matches name, period, claims and expected returns, so records saved under an older id are not split in two.

## 2026-12-27 (best balance)

- `bestSize()` moved to `stats.js` and no longer falls back to a size over the breach limit.
- Seen, not changed: a returns file gets the same report id with and without a benchmark column.

## 2026-12-27 (odds of a shortfall)

- `band()` returns `oneIn` when a live record is below its range. 1 in 20 was only true at the edge.

## 2026-12-27 (under a year after tuning)

- `nextSteps()` takes `years` after the holdout starts. Under one, the `months` step counts to a full year instead of projecting from a few weeks of returns. The Python client does the same.

## 2026-12-27 (a wait that is not a plan)

- The `months` step changes its words above 60 months, in `verify.js` and the Python client. In a simulation of weak and edgeless records, 127 of the 232 that got this step were told to wait longer than that.

## 2026-12-27 (excess over nothing)

- Label only, in the key numbers: without a benchmark `excessAnnual` is the plain return after the holdout starts. Printed trade logs, screening and tracking were looked through too: no more black fills.

## 2026-12-27 (print and export)

- `.g-under` had a fill only inside `@media screen`, so paper got SVG's default black. The screening CSV moved to `batchCsv()` in `ui/summary.js`, with a test on column counts.

## 2026-12-27 (what turnover means)

- Words only: turnover = (bought + sold) / account, charged per side, as the engine and `costSensitivity` always did. A test holds the sum and the wording together.

## 2026-12-27 (the advice to wait)

- Words only: `moreMonthsNeeded` is unchanged. Of 240 simulated records whose lead kept its size exactly, 60 to 65% were clear after the months named; waiting 20% longer made it 70 to 76%.
- Also simulated: the challenge pass and breach odds come within 2 points of the truth. No change needed.

## 2026-12-27 (very short files)

- `spacingText()` and `_spacing_text()` call out fewer than 10 rows before judging the spacing. Files checked with odd names, 9,000 rows, a byte-order mark and Windows line ends, and broken page links, needed no change.

## 2026-12-27 (Backtest with missing funds)

- `backtest.js` compares what came back with the research universe. Fewer than 5 funds, or no prices for a benchmark's own funds, still stops the run.
- Only servers with a market-data key fetch prices here, so simulated runs are unchanged.

## 2026-12-27 (passes by luck when screening many)

- `passByLuck(trials, level)` in `stats.js` is the chance that one strategy with no edge clears the luck check; `luckyPasses()` in `verify.js` adds it up over a batch.
- Simulated: of 600 strategies with no edge, 72 to 108 passed the usual rules when judged as the only version tried, and 2 to 4 as the best of 10 (the form's default).
- It changes no verdict, score or rule. The Python `verify_batch` table does not have it.

## 2026-12-27 (records the browser won't store)

- `saveTracks()` keeps the records in memory (`unsaved`) when `localStorage` throws, and `loadTracks()` reads them from there. The next save that works clears it.
- Not built: a prompt on leaving the page while records are unsaved.

## 2026-12-27 (Python client: dates by day)

- `_by_day()` in `core.py` drops the time and zone from the strategy's, benchmark's and versions' dates before they are joined. A zoned date keeps its own calendar day.
- A version missing only some of the strategy's dates still counts 0 on those, as on the page.

## 2026-12-27 (lists sent to the API)

- `verify()` checks the length of `benchmark` and of each version, and that versions hold numbers. A missing value in a version still counts as 0, as in a file.
- Also simulated: pure noise passes the luck check at most 5 to 6% of the time at 1 to 100 tries, as it should. No change needed.

## 2026-12-27 (the likely range)

- `honestRange()` in `validate.js`, same in the Python client. Simulated coverage before and after is in `docs/VERIFY_METHOD.md`.
- Compass's own evidence scripts use the same report, so their ranges will be slightly wider when they next run. The champion is unchanged.

## 2026-12-27 (the range for tracked strategies)

- `band()` in `track.js` adds the error in the backtest's own average, from the dates already saved in each record. Figures in
  `docs/VERIFY_METHOD.md`. Not covered: looking every day gives more chances of a false alarm than one look does.

## 2026-12-27 (falls over less than a year)

- The Sharpe-fall rule now needs a year after the holdout, like every other verdict. Before and after figures are in `docs/VERIFY_METHOD.md`.
- Also checked 160 random trade lists: row order, split trades, times and account size with money scaled together change nothing.

## 2026-12-27 (rules that must always hold)

- Checked 220 random strategies: more tries never helps, half the size gives the same luck check, and column order changes nothing.
- A copy of the benchmark at another size is recognised. Since 2026-12-28 `marketSize()` in `verify.js` does this and the answer is Unproven.

## 2026-12-26 (page and Python client compared)

- Ran 160 random files through both. After two fixes they agree, except that the client raises an error for a benchmark-only file where the
  page returns a data problem (same words). The constant-returns check allows for rounding (`1e-9` of the average).

## 2026-12-26 (dates that can't be checked)

- `spacingText()` in `validate.js`, the same words in the Python client. Quarterly and yearly returns are still refused: too few rows to judge.

## 2026-12-26 (versions that differ in size)

- `candidates()` in `stats.js`, the same in the Python client: columns that match within 0.5% once scaled are one candidate in the overfitting test.
  With nothing else to compare, the test is left out. The luck check still counts every column as a try.

## 2026-12-26 (returns written twice)

- `repeats()` in `validate.js` compares the figures, not the names, and works on the page and in the Python client. Two equal columns in the same unit stay
  two versions.

## 2026-12-26 (the method page)

- `docs/VERIFY_METHOD.md` now says which column is judged, compared with, left out or counted as a version. `test/method.test.js` runs every example,
  so a change to the rules in `validate.js` fails until the page is changed too.
- **Left:** the README's pictures and demo show the old design. Pull request 126 changes the same screens, so retake them after it.

## 2026-12-26 (other benchmarks)

- `INDEX_RE` in `validate.js`, the same in the Python client. It needs a column named as the strategy, returns or a balance: `momentum,QQQ` still counts as
  two versions. "NaN" in a cell counts as empty (`EMPTY_RE`), as pandas already did for the Python client. "inf" and "-" are still
  refused: a dash can mean 0 in a sheet.

## 2026-12-26 (extra columns)

- `SIDE_RE`, `INDICATOR_RE` and `MADE_RE` in `validate.js`, the same in the Python client. `LEAD_RE` does it for `alpha` and
  `excess_return`, only beside the strategy's own returns. A row number before the date is read by pull request 126, on the page only.

## 2026-12-26 (trade lists from code)

- In `validate.js`, so it also works where `ui/tidy.js` is not used; pull request 126 reads some of the same names there and the two do not clash.
  `daily_pnl` is money only when half the days are above 5. Trades that give only a percent are still not read.

## 2026-12-26 (which hour is wrong)

- An hourly file with one bad row names that row, not the first day. **For whoever continues:** trade lists with names like `exit_date` are read by
  pull request 126 too.

## 2026-12-26 (running totals)

- `MARKET_SUM_RE` and `OWN_SUM_RE` in `validate.js`, the same in the Python client. Also in hourly files: the hour that comes twice when the clocks go
  back is accepted (Sunday, before 04:00), and blank hours are counted against the rows, not the days.

## 2026-12-26 (hourly files)

- `sameDay()` in `validate.js`: hours are compounded by calendar date, in the file's own time zone. The limit of 20,000 rows still counts the rows
  in the file, so a long record of minutes has to be shortened first.

## 2026-12-26 (deposits)

- `moneyMoves()` in `verify.js`, same rule in the Python client. The limit was tried on real daily prices of ten US funds and stocks: none of 508
  three-year stretches passed it. It only warns; the returns are not changed, because the file can't say how much was paid.

## 2026-12-26 (buy and hold)

- `marketColumns()` in `validate.js` (`markets()` in the Python client) finds buy and hold and the S&P 500 by whole name. A second benchmark is not
  used. Single tickers other than SPY (QQQ, BTC) still count as strategies, because the name can't say which they are.

## 2026-12-26 (growth factors)

- `factorReturns()` in `validate.js` (`_is_factors()` in the Python client): values near 1 whose day-to-day correlation is under 0.2. At 120 days,
  4,000 simulated balances had 0.72 or more, and choppy ones 0.21 or more. In between it stays a balance, as before.

## 2026-12-26 (months as dates)

- `monthEnd()` in `validate.js`, used only when no date has a day. Lists of trades still need the full date.

## 2026-12-26 (before and after costs)

- `beforeCosts()` in `validate.js` (`_before_costs()` in the Python client): a "gross" or "before costs" column is left out when another column
  has the same name without it, or with "net" or "after costs". Different names stay separate strategies.

## 2026-12-26 (cumulative returns)

- `runningBalance()` in `validate.js` (`_balance()` in the Python client) turns the total into a balance, by its name. The first day only sets
  the start, as with any balance. "Total return" is left alone: it can be one day's return with dividends.
- **Still open:** a cumulative profit in money has no account size.

## 2026-12-26 (which column is the strategy)

- `marketColumn()` in `validate.js` (`market()` in the Python client): bare "returns" beside a column called strategy are the market's own.
  They become the benchmark, or are left out when one is named. Without a column called strategy nothing is guessed.
- **Not covered:** "buy_and_hold" or "bh_ret" still count as a version; the names are too often strategies.

## 2026-12-26 (sliders under "What it checks", asked for by the owner)

- `ui/try-checks.js`: `demo(id, position)` is pure and calls `deflatedSharpe`, `dataFlags`, `costRoom` and `longestLosing`, so the page cannot
  claim what the engine does not say (`test/try-checks.test.js`). The tiles are now tabs for one panel; the page height limits did not change.
- Nothing is computed until the section is near. The first slide plays once, and not with reduced motion.

## 2026-12-26 (03:23 hourly run, algorithm): interest is not skill

- Read `quant31.js` and `portfolio-trend.js` against ALGORITHM.md and QUANT_METHODOLOGY.md: no new mismatch. The known one stays: fund
  grouping stops at two groups whatever their correlation (A-007).
- **Found on the way:** `tbill-cash` was a promotion candidate. It passed the Sharpe test in 60 of 60 simulated first years.
  `promote-4` compares like with like (`yardstick` in `promotion.js`).
- League bootstrap measured (02:23 run): about 6% false wins against 5% (8 of 130 full leagues, 780 of 12,767 single tests). Left as it is.
- Paper record: still nothing booked since 2026-12-03, Alpaca 401.

## 2026-12-26 (seven-day records)

- **What counts as seven days a week?** `everyDay()` in `trades.js`: Saturdays and Sundays are each over 10% of the days. A Sunday
  open alone (forex) stays at 252. `periodicity()` gives 365, and the Python client follows; the parity test has such records.
- **Absent days:** no holidays there, so the weekly rule applies (over 1% missing is a data problem).
- **Records already tracked** keep the days a year they were registered with.

## 2026-12-26 (QuantConnect)

- The owner asked how Compass compares with QuantConnect, then to make it better. The aim is to sit after it, not to compete.
- `lean.js` reads the results JSON. A day's value is stamped at the midnight that ends it, in New York or UTC, so five hours and a
  second come off first; otherwise every Friday lands on a Saturday. Written from QuantConnect's documentation: **not yet tried on a
  real download.** The example is made by `test/helpers/lean-result.mjs`.
- **Left:** the API does not read the JSON. Crypto results keep their weekends, and count 365 days a year.
- **Still stuck:** the paper record. Alpaca answered 401 again on 26 December; the owner is replacing both secrets.

## 2026-12-28 (16:25 hourly run): returns are never sent for nothing

- **Found:** right after PR 126 went live, by asking the live site for a certificate. Every local test runs with a signing key; the live site has none.
- **Why was it missed?** The tests accepted "not switched on" as a fine answer. It is not: the returns had been sent for nothing.
- **Now:** pressing the button first asks with a made-up series (named SIMULATED). The returns follow only on a yes.
- **Tried and dropped:** asking when "Save or share" opens, to hide the button. It sent a request nobody had asked for, against the page's own promise; an existing test caught it.
- **Correction:** earlier notes said the live site could sign a certificate that contradicted its report. It could not sign any.
- **Needs the owner:** whether to add `VERIFY_SIGNING_SECRET` in Vercel. The button then works by itself.
- **Comparable products:** from general knowledge, not looked up this hour: an action that is unavailable is hidden or explained before it is pressed.

## 2026-12-28 (15:25 hourly run): the reasons sooner

- **How:** looked at the closed report for a trade log and a QuantConnect result (SIMULATED), phone and desktop, as it first appears.
- **Why did "Why" start more than a screen down on a phone?** Two questions sat before it, each with one last answer alone on a second line, and then a warning box. Shorter answers fit one line; the warning is a reason, so it moved in with them.
- **What stays above:** a real problem in the data. That is the verdict, not one reason among several.
- **Comparable products:** from general knowledge, not looked up this hour: short preset amounts ("1k", "10k") are common on trading screens.

## 2026-12-28 (14:25 hourly run): one more kind of workbook

- **How:** read the tracking part in full first, with good, bad and too few live results (SIMULATED, clock moved on). Its odds, range and words agree, so nothing changed there.
- **Why was `.ods` refused?** Only because nobody had written the reader. It is a ZIP with XML inside, like `.xlsx`, so it needs no library: about 35 lines in `ui/report-file.js`.
- **Checked against the real thing:** LibreOffice saved the steady example (2,521 rows) and the trade log (1,279 rows) as `.ods`. Every cell equals its `.xlsx` twin (numbers to nine decimals). The tests use small ones made in the test.
- **The trap:** the format writes "the same cell again, 16,384 times" for empty space, and a million rows as one. Only cells with something in them are unrolled, with a ceiling.
- **Not tested:** an `.ods` saved by Google Sheets itself, and a real locked file. Still refused with advice: `.numbers`, `.xlsb`, `.tar.gz`, Parquet.
- **Comparable products:** from general knowledge, not looked up this hour: portfolio trackers mostly take CSV and Excel only.

## 2026-12-28 (13:25 hourly run): say what is assumed

- **How:** read the overfit and data-problem examples and a ranking of every example file in full (all SIMULATED).
- **Why did one file get two verdicts?** The ranking counts 10 tries for each strategy and a single check counts 1. Ten is the careful choice for many applicants, so it stays; saying nothing about it was the fault.
- **Why did ten years score 0 of 10 for length?** That mark compares the length with what the result needs, and a loss after tuning can never have enough. The new name from 11:25 made this easier to misread.
- **Verdicts and scores are unchanged.**
- **Comparable products:** from general knowledge, not looked up this hour: screening tools show their active settings above the results.

## 2026-12-28 (12:25 hourly run): answer it, do not assign it

- **How:** read the QuantConnect example and a made-up monthly fund (SIMULATED) in full, beside their written summaries.
- **Why was the reader sent to compare the falls?** The advice was written before the engine kept the benchmark's fall after tuning. It has had it since, and uses it for the verdict.
- **Why not leave it among the steps?** It was tried there first. A numbered list says what to do, and this is something found, so it moved up under "Why" and the list is one shorter.
- **The comparison is on the unseen part,** like the verdict. The key numbers row covers the whole record, like the chart. The Python client says the same words.
- **Verdicts and scores are unchanged.** A smaller fall does not lift "Underperforming": holding part of the money in cash also falls less.
- **Comparable products:** from general knowledge, not looked up this hour: fund factsheets print the benchmark's worst fall beside the fund's.

## 2026-12-28 (11:25 hourly run): a report that agrees with itself

- **How:** checked that tracking and the ranking use the same starting balance as a single check (they do), then read the example trade log's whole report as text, at two balances (SIMULATED).
- **Why "needs 12 months" above "needs 0.1 years"?** The table gave only the statistical sum. The verdict also asks for a year, whatever the sum says. The table now takes the larger.
- **Why half marks for two winning years out of two?** Consistency needs three full years, and half marks stand in until then. The rule was in the method document but not in the report.
- **The score itself is unchanged.** Still true: "Unproven" with 80 of 100, because the score adds up what is there and the verdict asks what is missing. **For the owner:** capping the score at 60 unless the verdict is good is an open question.
- **Comparable products:** from general knowledge, not looked up this hour: credit reports print the reason beside each part of the score.

## 2026-12-28 (10:25 hourly run): the certificate signs the report you saw

- **How:** followed the 09:25 work back to the button that makes a certificate, and compared what the server signs with the report for nine files (SIMULATED).
- **Why could they differ?** The page sent the raw file and trusted the server to read it the same way. The server reads no starting balance, so it assumed one. Two readers of one file will drift apart again, so the page now sends the returns themselves and compares the answer before showing a link.
- **Certificates made before this** from a trade log with a balance typed in may carry the wrong figures. They cannot be recalled: a signed link holds its own numbers. **For the owner:** `api/verify.js` could also accept `accountSize`; these runs may not edit `api/`.
- **Also removed:** a claim that a tab had opened (a blocked one reports nothing), a copy to the clipboard nobody asked for, and an error naming a server setting.
- **Comparable products:** from general knowledge, not looked up this hour: share dialogs show the link with a copy button and do not open tabs.

## 2026-12-28 (09:25 hourly run): a certificate is not to blame for the network

- **How:** opened a real signed certificate of a SIMULATED record with the server busy, broken, silent and offline, at 32px text and in forced colours.
- **Why did a busy server read as a tampered link?** Every failure went through one message. Only the server's own "this token can't be read" says anything about the link; the rest now say the check did not happen.
- **Why "95%, needs 95%"?** The verdict rounded down and the figures table rounded to nearest. All three places now share one helper.
- **Fine as it was:** forced colours; altered links are still refused without repeating their claims.
- **Comparable products:** from general knowledge, not looked up this hour: signature and ticket checkers separate "invalid" from "could not check".

## 2026-12-28 (09:09 nightly run): the pages behind the front page

- **How:** audited the front page at 1440, 1024, 768 and 390px (no errors, sideways scrolling or layout shift), then photographed the five pages it leads to, wide and on a phone.
- **Why did they look like another site?** The front page was redrawn; these kept the old buttons, a narrow column and room for a header that no longer floats. Earlier checks compared colours only. A new test compares buttons, logo position and the gap above the heading.
- **Left alone:** the older research pages keep their own look.
- **Comparable products:** from general knowledge, not looked up tonight: polished start-up sites give legal pages the same header, type and buttons as the front page.

## 2026-12-28 (08:25 hourly run): readable with larger text and in high contrast

- **How:** opened the page and a whole SIMULATED report on a phone held sideways, a 320px phone, with the browser's text at 20, 24 and 32px, and in forced colours.
- **Why had the tests missed it?** There was a large-text test and a forced-colours test, but neither opened a report. They checked pages, and the report only exists after a click. Both now open one, with every part unfolded.
- **Why did the drawings vanish?** Forced colours replace every background with the page's own, and the bars are nothing but backgrounds. They now keep their colours, and white parts take the text's colour.
- **Fine as it was:** the page held sideways. **Not tested:** a real Windows PC or a real phone.
- **Comparable products:** from general knowledge, not looked up this hour: government design systems test forced colours and 200% text on the result page, not only the form.

## 2026-12-28 (07:25 hourly run): a loss is not a lucky pick

- **How:** ranked four awkward sets of SIMULATED files (copies, losers, mixed periods, unreadable) and read each ranking as text.
- **Why was a 56% loss "a result this good"?** The luck check asks how likely a good result is, and a low score was read as "luck did it". A loss scores low too. All 154 losing records with 20 tries were called lucky picks. Now 24 are, the ones that made money after tuning stopped.
- **Why did last hour's fix miss real files?** It ignored gaps in the 16th decimal, but files are rounded to 4 or 6. A gap that would print as 0.0% a year, or as the same Sharpe, is no longer a difference.
- **Also corrected:** last hour's wording told close index followers that their file was the same as the benchmark's.
- **Comparable products:** from general knowledge, not looked up this hour: screening tools show the plain reason for a rejection (lost money) before any statistical one.

## 2026-12-28 (06:25 hourly run): more of the market is not skill

- **How:** read ten unusual SIMULATED records as text: a copy of the benchmark, twice the benchmark, all zeros, a loss of more than 100%, monthly returns and others.
- **Why was plain leverage praised?** The lead over the benchmark was a simple difference, so in good years twice the market "beat" it. The report's own small print said "market exposure, not skill", but the verdict never looked.
- **Fix:** the unseen part is compared with the benchmark at the same size. Praise for a strategy that moves over 1.05 times the benchmark needs a lead left over after that (95%, one side).
- **Measured** (simulated): twice the benchmark went from 22 of 60 praised to none. A real 10% a year lead at 1.3 times kept its praise in 39 of 40.
- **What it costs:** a real but modest lead (5% a year at 1.5 times) is praised in 25 of 40, down from 36. The rest read "Unproven", with the reason.
- **Not covered:** a file without a benchmark column cannot be checked this way.
- **Comparable products:** from general knowledge, not looked up this hour: fund reports separate alpha from beta for this reason.

## 2026-12-28 (05:25 hourly run): a losing record is called a losing record

- **How:** read three whole reports as text: a SIMULATED trade log that wins, one that loses, and a losing weekly record without a benchmark.
- **Why was a losing strategy told "it could be skill"?** "Unproven" only looks at the unseen part and its length. Under a year it stops there, and nothing looked at whether the whole record made money.
- **Fix:** without a benchmark, an unproven record that lost money says so first, on the page, in the copied text and on the certificate. With a benchmark nothing changes, because losing less than the market can be the point.
- **Comparable products:** from general knowledge, not looked up this hour: broker statements put net profit or loss first, before any ratio.

## 2026-12-28 (04:25 hourly run): a few bad days are not called overfitting

- **How:** pasted 14 kinds of numbers and gave the form odd answers, such as a tuning date six trading days before the end.
- **Why was a strategy accused over six days?** Praise needed 12 unseen months; the "fell after tuning" accusation had no minimum. The report even admitted that it was wrong up to 1 time in 4.
- **Measured** (docs/VERIFY_METHOD.md): wrong up to 40% of the time with ten unseen days, 15% or less from a year on.
- **What it costs:** an earlier run kept the rule because it also catches lucky picks with understated tries. Under a year, those are now "Unproven" with a warning. They were never at risk of being praised.
- **Comparable products:** from general knowledge, not looked up this hour: A/B testing tools hold back a verdict in both directions until a minimum sample is in.

## 2026-12-28 (03:25 hourly run): faulty returns no longer earn good news

- **How:** opened every part of all four example reports and read them from top to bottom as text.
- **Why did a data problem show a 100% pass rate?** The score and gauge were removed for faulty returns when that verdict was added, but every section added later had to remember to do the same, and most didn't.
- **Fix:** everything worked out from the returns to judge them (luck, costs, best days, market conditions, prop-firm odds) is left out, and one sentence says so. What helps to find the fault stays: the chart, the years, the Sharpe and the worst fall.
- **Comparable products:** from general knowledge, not looked up this hour: a lab does not print results from a spoiled sample; it says the sample was spoiled and asks for another.

## 2026-12-28 (02:25 hourly run): a forged certificate shows nothing it claims

- **How:** opened a real certificate from a SIMULATED report at phone and desktop size and on paper, then changed the last six characters of its signature, then opened the page with no certificate.
- **Why did a forged one still say "No problems found"?** One template drew both, with a few parts switched off when the signature failed. Everything new on the page had to remember to switch itself off.
- **Fix:** a failed signature has its own short page that takes nothing from the link, so nothing can be forgotten.
- **Needs the owner:** the certificate's wording now says "Compass checked the returns it was given", but `api/verify.js` still sends the old "verified the returns provided" to API users.
- **Comparable products:** from general knowledge, not looked up this hour: browsers do not show a page whose certificate fails, only a warning and what to do.

## 2026-12-28 (01:25 hourly run): how bad a shortfall is

- **How:** tracked three SIMULATED strategies (monthly on pace, daily and losing, one with nothing added) at phone and desktop size.
- **Why was "1 in 20" wrong?** It is the chance of leaving the range at all, and it was said however far outside the result was.
- **Fix:** `band()` returns `lowOdds`, the chance of a result this low or lower at the backtest's pace. Words stop at "Fewer than 1 in 100": real returns have fatter tails than the sum assumes, so a finer figure would be false precision.
- **Unchanged:** the range, the 20-result wait and every status.
- **Comparable products:** from general knowledge, not looked up this hour: forecast and A/B-test tools say how unusual a result is, not only that it is outside the range.

## 2026-12-28 (00:25 hourly run): a ranking you can print

- **How:** ranked six SIMULATED files (good, weak, losing, too short, not results) and the 30 samples at phone and desktop size, and printed both.
- **Why was the printed table cut off?** On screen it scrolls inside a box 520 px tall, and paper kept the box. Only a single report had print rules of its own.
- **Fix:** the ranking has them too. With a report and a ranking both open, the newer one is printed.
- **Seen, left alone:** "Unproven" can sit beside "pass", because the rules are the person's own and none of them asks for a verdict.
- **Comparable products:** from general knowledge, not looked up this hour: applicant-tracking tools print a shortlist with the criteria at the top, so whoever gets the sheet knows what was asked.

## 2026-12-27 (23:25 hourly run): printing from a phone

- **How:** made a SIMULATED monthly file with a benchmark, opened every part at phone size, then saved the summary, the copied text and the PDF.
- **Why was page one empty?** The chart is drawn at the screen's width. On paper it was scaled up to the sheet, grew too tall for the space left, and moved to page two.
- **Fix:** it is drawn again at 700 px before printing, and at the screen's width after.
- **Mistake found:** the last run said the step numbers had the page's font. They did not: `:is()` ignores `::before`, and its test looked only at elements. Both are fixed.
- **Not tested:** a real phone's own print sheet, which may not send the browser's "before print" event. The Print button in the report does not depend on it.
- **Comparable products:** from general knowledge, not looked up this hour: invoice and analytics tools lay a PDF out for the page, whatever the screen it was asked for on.

## 2026-12-27 (22:25 hourly run): a report no longer contradicts itself

- **How:** opened every part of a trade log's report at phone and desktop size, and read it as one text.
- **Why did it contradict itself?** Each part was right by its own sum. "Years needed" used all the returns, the verdict only the unseen ones. "Best balance" meant the best of four sizes, even when all four failed.
- **Fix:** the years row uses the same sum as the advice. A size is marked best only when at least half its replays pass. The 50% line is a judgement, not a measurement.
- **Left alone:** `minTrackYears` is still in the JSON download, the API and the Python client.
- **Comparable products:** from general knowledge, not looked up this hour: health apps show a result beside the range it should be in, which is what "2.7, needs 7.6" does.

## 2026-12-27 (21:25 hourly run): ZIP files are opened

- **How:** dropped 19 kinds of file on the page. ZIP, gzip, Freqtrade and line-by-line JSON files were refused, with advice to unpack or export again.
- **Why?** The page already unpacked ZIP files, because an Excel workbook is one, but it gave up when there was no workbook inside.
- **Fix:** `unpack` in `ui/report-file.js` gives the files inside, `opened` in `ui/verify-page.js` picks the ones with results. Unpacking stops at 80 MB, so a small file can't fill the memory.
- **Also:** the closing line said "verified" of strategies that were not. `api/verify.js` holds the same old sentence for signed badges, and these runs may not edit `api/`. **For the owner:** change it there too.
- **Known limits:** the Freqtrade layout is from general knowledge, not a real export. .tar.gz, .ods, .numbers and Parquet files are refused with advice.
- **Comparable products:** from general knowledge, not looked up this hour: Google Drive and GitHub take what people have and unpack or preview it, instead of asking for another format.

## 2026-12-27 (20:25 hourly run): reports open without freezing the page

- **How:** measured the page on a simulated slow phone (processor slowed four times, slow network). First words after 0.9 seconds, no jumps while loading, smooth scrolling. Opening the "best of 40" example froze it twice, for 516 and 458 ms.
- **Why?** The background worker read the file for the report. The page read it again to check the tuning date, and again to draw the chart. With 40 versions in the file, each reading is slow.
- **Fix:** `checkFile` in `verify.js` reads once and gives the report with the dates and returns. The freezes are now 198 and 146 ms. The report is the same, and a test compares the two.
- **Left:** most of the first freeze is making the example itself, which someone's own file doesn't need.
- **Known limit:** measured on one machine with a slowed browser, not on a real phone.
- **Comparable products:** from general knowledge, not looked up this hour: fast tools such as Linear and Figma keep heavy work off the part of the page people touch.

## 2026-12-27 (19:25 hourly run): honest about short records

- **How:** ran simulated strategies with a known edge, or none, through the verdict. Praise was rarely wrong. But on one-year files, up to 29% of small samples with a real edge were called "Likely overfit".
- **Why?** The rule compares results before and after tuning stopped. After one year only about four months are unseen, and a Sharpe over four months is mostly noise.
- **Why not change the rule?** It was measured over 3 to 10 years before, and kept on purpose. Measured now from 6 months up, it flags about 1 in 5 honest one-year records, but catches about 2 in 3 lucky picks. Dropping it would let those through.
- **What was wrong:** the reassurance beside it quoted the figure for longer records. It now depends on how much is unseen.
- **Known limit:** the simulations use independent daily returns. Real ones cluster, which would make short records noisier still.
- **Comparable products:** from general knowledge, not looked up this hour: medical tests publish how often they are wrong in both directions. Backtest tools rarely do.

## 2026-12-27 (18:25 hourly run): the right column is judged

- **How:** wrote one made-up strategy with a known total (5.75%) in 26 layouts of balances and returns, and compared what Compass read. 18 were right, two were refused, and six gave a confident wrong answer, which is worse than a refusal.
- **Why was a running total missed?** Compass already read them, but only when the total swung far more than its steps. A flat strategy's does not, and the column's name was not enough to settle it. A name that says "cumulative" now is.
- **Why was cash judged?** The rule that sets cash aside needed a column called equity, balance, value or NAV. "Total" is the usual name in tutorials. Holdings of zero on the first day also hid them from the rule.
- **Known limit:** year, month and day in three columns are still refused.
- **Comparable products:** from general knowledge, not looked up this hour: import tools for spreadsheets often ask people to match the columns. Compass chooses, so it has to be right, or say that it can't tell.

## 2026-12-27 (17:25 hourly run): more platforms' trades, on the day they closed

- **How:** wrote 80 made-up trades with a known total in the layouts of thirteen tools, and compared what Compass read. Seven were exact and one, a list of single fills, was rightly refused. The rest were refused, misread, or not a fair test.
- **Why were they refused?** Each platform's names had to be listed one by one, so every new one failed. A trade can't close before anything else in its row, so the latest date is now used when no name settles it.
- **Checked:** backtesting.py's own code (0.6.6) takes commission off its profit. Compass already handles that when the prices agree with the profit; the sample's did not.
- **Known limit:** the layouts are from general knowledge, not from real exports. For Myfxbook it is not known whether the profit already includes costs, so they are taken off, which never flatters.
- **Comparable products:** from general knowledge, not looked up this hour: trading journals usually ask people to pick their broker from a list. Compass reads the file without asking.

## 2026-12-27 (16:25 hourly run): weekly results are no longer judged as daily ones

- **How:** gave a tracked daily strategy 30 weekly results at exactly its backtest's pace. It was called "Ahead of its backtest". A monthly record given daily results was called "Falling short".
- **Why?** The likely range counts rows, and nothing checked what a row stands for. The checker works out the pace of a backtest, but the tracker never compared the two.
- **Why does it matter more here?** Results are chained and can't be edited, so one wrong file spoils the record for good.
- **What changed:** results at another pace are refused with the reason. Slow needs three dates that are all far apart, because skipped days are normal; two dates say too little. Turning daily results into weekly ones was left out, as the first and last week are often incomplete.
- **Known limit:** the first two results of a wrong pace, added one at a time, still get in. Records already spoiled are not repaired.
- **Comparable products:** from general knowledge, not looked up this hour: performance tools usually state the return frequency and keep one frequency per series.

## 2026-12-27 (15:25 hourly run): a tracked strategy is no longer praised for luck

- **How:** gave a tracked strategy 45 days of results that added up to +0.5%. The card said "Keeping up with its backtest", in green.
- **Why is that wrong?** The likely range was -5.3% to +16.9%. It holds zero, so a strategy with no edge fits it as well. Failing to rule the backtest out was reported as good news.
- **Why did no test catch it?** The test for "Keeping up" used flat results. It checked the words, not whether they were deserved.
- **What changed:** the total must now also beat what no edge would reach 19 times in 20. Until then the card says "Too close to call", with the time it takes at the backtest's own pace. The range and the "falling short" and "ahead" rules are unchanged.
- **Known limit:** the time given assumes the backtest's pace is real. If the edge is smaller, it takes longer. Checking after every new result also makes a lucky pass more likely than 1 in 20 over time.
- **Comparable products:** from general knowledge, not looked up this hour: tools for A/B tests commonly say how much more data is needed instead of naming a winner early.

## 2026-12-27 (14:25 hourly run): a refused file says why, and keeps saying it

- **How:** added a file of new results to a tracked strategy. The card did not change, and it looked broken.
- **Why?** The file was rightly refused, for its dates, but the reason was a corner message that left after 2.6 seconds whatever its length. Pasted results already gave their reason in place; files did not.
- **Why did a corrected file do nothing?** A browser only reports a choice when it changes, and the box was not emptied after a refusal.
- **Comparable products:** from general knowledge, not looked up this hour: common design guidance keeps passing messages for good news and puts errors next to the thing that caused them.

## 2026-12-27 (13:25 hourly run): one report, wherever it opens

- **How:** followed what comes after the ranking: opened a ranked strategy, checked it in full, then tracked it.
- **Why did two screens give two Sharpes for one file?** Tracking compares new results with the unseen part of the backtest only, which is the fairer yardstick. The card called that part "its backtest". The figure was right and the name was wrong.
- **Why did the ranked report look older?** The new look was written for the main report's place on the page, not for the report itself.
- **Comparable products:** not looked up this hour.

## 2026-12-27 (12:25 hourly run): every file you drop is checked

- **How:** dropped four files on the main box. It judged the first and never mentioned the other three.
- **Why?** The box was written for one file and took `files[0]`. The ranking had its own box inside a closed question, so nobody dropping files at the top would find it.
- **Why does it matter more here than elsewhere?** Several files are often several versions. Judging only one hides how many were tried, which is the first thing this page is meant to catch.
- **Comparable products:** from general knowledge, not looked up this hour: upload boxes commonly either accept every dropped file or say which ones they refused.

## 2026-12-27 (11:25 hourly run): a form you can read

- **How:** opened everything on the page that starts closed (the paste box, the details form, an error) at three widths.
- **Why did the form look like another site?** The page was redrawn part by part from what is open on arrival. The form starts closed, so it kept the old tool pages' small type and black fields.
- **Comparable products:** from general knowledge, not looked up this hour: checkout and sign-up forms commonly use fields about 44px tall with 14 to 16px type.

## 2026-12-27 (10:25 hourly run): the chart says how it ended

- **How:** looked at two open reports at computer and phone size, which the nightly run had left.
- **Why did the best line on the chart hold an instruction?** The figures only came with a pointer, so the space needed something at rest. The totals answer the first question a chart raises; the instruction moved to the caption.
- **Comparable products:** from general knowledge, not looked up this hour: finance charts commonly show the whole period's change until the pointer picks a day.

## 2026-12-27 (09:25 hourly run): one rule for price files

- **How:** took up what the 07:25 and 08:25 runs left open.
- **Why did only the website know?** The rule sat in the part that tidies files for the page, and the API does not use that part. It now sits in the shared checker, and the page asks it there.
- **Still open:** the API and the Python client do not read broker layouts, undated lists or several results a day; the page does.
- **Comparable products:** from general knowledge, not looked up this hour: services with an app and an API are expected to give the same answer in both.

## 2026-12-27 (nightly run): cards that say what they do

- **How:** measured the page at four sizes with no errors, sideways scrolling or layout shift, then looked at it for empty spots and strays.
- **Why was there a hole in each example card?** It holds the space for the answer, so that nothing jumps when it comes. The space now carries the invitation until then.
- **Comparable products:** from general knowledge, not looked up tonight: clickable cards on strong product pages carry a visible action, since a phone has no hover to give it away.

## 2026-12-27 (08:25 hourly run): twice the size is not a second try

- **How:** took up the leveraged copy that the 06:25 run left open.
- **Why was it wrong?** Trying many versions matters because each is another chance to be lucky. A copy at another size wins and loses on the same days, so it is no new chance. The score itself does not change with size.
- **How close is a copy?** The size may explain all but one part in ten thousand of the moves. That allows for rounding to two decimals of a percent. Taking a cost off each day already falls outside it.
- **Still open:** borrowing costs make a real leveraged version differ, so it counts; the API, the command line and the Python client judge the first column of a file with prices and signals.
- **Comparable products:** from general knowledge, not looked up this hour: published corrections for many trials advise counting independent tries, not every run.

## 2026-12-27 (07:25 hourly run): prices and signals are not a result

- **How:** took up the other case the last run left open. Of twelve price files, eight were judged on the wrong column: six on an indicator or a signal, two on the price itself with a signal beside it.
- **Why not work the returns out from the signal?** It could mean today's close or tomorrow's open, shares or a share of the account, with or without costs. Each gives another answer, and the flattering ones peek at the future. So the page asks for the returns.
- **Still open:** the API, the command line and the Python client judge the first column of such a file, as before.
- **Comparable products:** from general knowledge, not looked up this hour: backtesting libraries that take a price and signals ask for the execution delay and the costs as well.

## 2026-12-27 (06:25 hourly run): figures say what a column is

- **How:** took up what the last run left open, columns with names nobody listed. Nine layouts of the same returns gave six different answers; in three a moving average or a buy flag was judged as the strategy.
- **Why did names fail?** There is no end to the names of indicators. But returns have a look of their own: small, of both signs, not whole numbers. So the figures decide, and only beside a column that calls itself returns.
- **Left alone on purpose:** without a column named as returns, small figures of any name are still strategies.
- **Still open:** prices with indicators and no returns at all; a leveraged copy of the strategy still counts as a version.
- **Comparable products:** from general knowledge, not looked up this hour: spreadsheet importers guess a column's type from its values, not its title.

## 2026-12-27 (05:25 hourly run): extra columns are not versions tried

- **How:** dropped fourteen more layouts on the page. The same 900 returns scored “Unproven” alone, and “Likely overfit” with an excess return or a risk-free rate beside them.
- **Why?** Any column of numbers that was not a known helper counted as another version tried, and versions of one strategy that hardly differ, or a constant, distort the overfitting test. The list of helpers knew prices and positions, but not what analysts add: excess, alpha, costs, gross beside net, long and short.
- **The rule stays careful:** a name is left out only when a real result remains. “alpha, beta, gamma”, or long and short without a total, are still strategies. 19 new cases run in JavaScript and Python.
- **Still open:** a column with a name nobody listed is still counted as a version. The report names what was counted.
- **Comparable products:** from general knowledge, not looked up this hour: portfolio tools usually ask the person to map each column by hand.

## 2026-12-27 (04:25 hourly run): yearly results are not days

- **How:** dropped ten realistic layouts on the page and read each answer. Seven were right, one was too short on purpose and was told so, and quarterly files got an unhelpful refusal. The yearly one was wrong: “34 daily returns, 1 Jan 2001 to 15 Feb 2001”.
- **Why?** 1990, 1991, 1992 count up by one, as row numbers do, and row numbers are dropped before a list is read. With the years gone, stand-in dates were added.
- **Why not check yearly results?** The monthly check already needs 36 results. That many years or quarters is rare, and so few points can seldom tell skill from luck.
- **Comparable products:** from general knowledge, not looked up this hour: return-analysis libraries mostly assume daily data and annualise whatever they are given.

## 2026-12-27 (03:25 hourly run): the chart from the keyboard

- **How:** finished what the last run left (“capture”), and asked of each part of the report who cannot use it. The daily values in the growth chart needed a pointer; axe cannot find that, because a picture with a label passes.
- **Why a slider?** It is the standard control for one value along a range: keys, position and spoken value come with it. About a hundred steps cross any record.
- **Removed:** the capture percentages (one column divided by the other), and the phone layout that existed to fit them. `verify.js` still returns them.
- **Comparable products:** from general knowledge, not looked up this hour: some charting libraries offer keyboard reading as an accessibility add-on.

## 2026-12-27 (02:25 hourly run): the report's tables in plain words

- **How:** opened every part of a report on a phone and read it as somebody who does not know statistics. The verdict and reasons were plain; the tables under them were not.
- **Why?** The labels were the names of methods, not of what they answer. Checking each against `validate.js` also found a label that misled: “Excess return a year” is measured only after tuning stopped, and stood beside figures for the whole period.
- **Unchanged:** every figure, the API's field names and the documentation of the methods.
- **Left:** “capture” in the market table is still a term of art.
- **Comparable products:** from general knowledge, not looked up this hour: health apps that show lab results put the everyday name first and the clinical one after it.

## 2026-12-27 (01:25 hourly run): no score when the data is wrong

- **How:** looked at last hour's photo of a report with days missing. Its largest figure was a score of 25; its second step was “Ignore the score until then”.
- **Why was there an instruction?** Because the number was there. Taking the number away removes the need for it, and one step from the list.
- **Unchanged:** the API and the Python client still return the score, with the same step beside it, so that programs that read them keep working.
- **Comparable products:** from general knowledge, not looked up this hour: credit agencies that cannot rate a file say so and give no number.

## 2026-12-27 (00:25 hourly run): several results a day

- **How:** took the two failures that last hour's comparison left, hourly files and log returns, and tried 16 ways of writing them against a known answer.
- **Why by day?** The checks count days. 24 hourly rows would pass for 24 days of evidence, and results within a day are seldom independent.
- **Kept strict:** only times tell the rows of a day apart. Without them, or with several symbols in one table, the repeated date is still refused. A gap inside a day leaves that day without a figure, and it is counted.
- **Left:** quarters; the day ends at midnight in the file's own clock, also for futures sessions that run past it; the API and the Python client take one row a day.
- **Comparable products:** from general knowledge, not looked up this hour: QuantConnect reports its daily performance from the balance at the end of each day.

## 2026-12-26 (23:25 hourly run): tables straight from Python

- **How:** saved one record with a known total in 38 layouts and compared what Compass read. Most were right; JSON, printed tables and joined files were refused, with a message about QuantConnect.
- **Why?** JSON had been added for QuantConnect alone. `ui/code.js` now turns JSON tables and printed tables into CSV before anything else reads them, so every later check is shared.
- **Kept strict:** a printed table that Python shortened is refused, by its “...” or by the size printed under it. Nested or uneven JSON is not guessed at.
- **Left:** several results in one day (hourly returns or balances) are still refused; quarters too; a column named as log returns is read as plain returns (9.8% instead of 10.9% in the test record).
- **Comparable products:** from general knowledge, not looked up this hour: notebook report tools such as QuantStats take a pandas series directly, so their users have one at hand and no CSV.

## 2026-12-26 (22:25 hourly run): NaN is an empty cell

- **How:** put seven ways of writing “no figure” in four places in the same file, and compared each with an empty cell.
- **Why refused?** The page already knew these marks when it decided whether a column holds numbers, but passed them on as they were, and the checker only knows an empty cell as empty.
- **Kept strict:** a gap in the middle is still counted and shown, and inside a list without dates it is still refused, since closing it up would hide a day.
- **Left:** the API and the Python client take numbers as they are given.
- **Comparable products:** from general knowledge, not looked up this hour: pandas reads all of these as missing by default.

## 2026-12-26 (21:25 hourly run): a month is not a day

- **How:** read a whole report for a monthly and a weekly record, and listed each sentence that spoke of days.
- **Why the false alarm?** The limit of 68% gains was set for daily results. The stronger check beside it already allowed for months; the warning did not. It now asks whether the average and the swings explain the share, within 4 points.
- **What it costs:** 1,500 simulated monthly records of 120 months each. False alarms fall from 83% to 6% at a Sharpe of 2, and from 39% to 5% at 1.5. With 40% of losses turned into gains, 78% are caught instead of 92%; with 25%, 31% instead of 44%. Limits of 2, 3 and 5 points were tried too; 4 kept false alarms near 5%.
- **Left:** weekly records keep the daily limit (6% false alarms at a Sharpe of 2).
- **Comparable products:** from general knowledge, not looked up this hour: fund databases such as Morningstar list the share of positive months as an ordinary figure.

## 2026-12-26 (20:25 hourly run): dates without a day

- **How:** ran 35 made-up files through the reader and read what a person would see for each.
- **A mistake from the hour before:** a file with Excel day numbers used to be refused, and then had its date column judged as the strategy. It never went live. A column named as a date is no longer taken for results.
- **Why were months refused?** Dates were read one cell at a time, and “Jan-15” alone could be a day or a month. `wholeColumn` in ui/tidy.js looks at the column: it is a month only when the months run on without a gap.
- **Still refused:** quarters (Q1 2000), and days without a year (Jan-15, Jan-16).
- **Comparable products:** from general knowledge, not looked up this hour: Portfolio Visualizer's import and pandas both write monthly dates as year and month.

## 2026-12-26 (19:25 hourly run): two columns are not one list

- **How:** followed up last hour's file shapes. 500 rows of strategy and benchmark without names were judged as 1,000 days of one strategy, with no warning.
- **Why?** A list copied from code can wrap over several lines, so numbers across a line were always joined. Now rows of equal length with no brackets, no comma at the line's end and no short last line are columns.
- **Why ask for names and not guess?** The two orders are equally common, and a wrong guess judges the benchmark as if it were the strategy.
- **Still refused:** trades or prices without dates, and undated columns with an empty cell. A list printed by code without brackets whose last line is full now needs one number to a line.
- **Comparable products:** from general knowledge, not looked up this hour: spreadsheet importers such as Flatfile and Airtable show which column was matched to which field before they use it.

## 2026-12-26 (18:25 hourly run): the table every fund fact sheet has

- **How:** tried ten shapes of file people really have. The month-by-year table was refused with '"2010" is not a date', and worse, one pasted with spaces was read as a list with the years as returns.
- **Why refused?** Every reader looked for one date to a row, and here the date is split between the row and the column. `monthTable` in ui/bare.js puts it together; the checker itself is unchanged.
- **Percent or fraction?** Without a sign, figures are percents when a typical month is 0.2 or more, and the report says so.
- **Left:** two or more columns with no dates at all (done the next hour). Yearly returns are read as a plain list, and are too few to judge.
- **Comparable products:** from general knowledge, not looked up this hour: Morningstar, Portfolio Visualizer and most fund fact sheets print this table, so for many people it is the only record they can copy.

## 2026-12-26 (17:25 hourly run): dates, and the text people take away

- **How:** read the saved summary and the copied result for three kinds of record, then listed every computer-style date a visitor can see.
- **Why were there two styles?** The checker writes sortable dates because programs read its answer, and the page printed them as they came. They are now put right where they are shown (`longDay` and `plainDays` in ui/fmt.js), so the API, the Python client and the report ids are unchanged.
- **Left as they are:** the file examples, and errors that name a row, because there the date has to match what is in the file.
- **Comparable products:** from general knowledge, not looked up this hour: Stripe and Linear show "16 Nov 2021" on screen and keep the sortable form for exports.

## 2026-12-26 (16:25 hourly run): what leaves the page

- **How:** pressed every button under "Save", opened what came out, and read it as the person who receives it.
- **The certificate** showed "Unproven 91/100" with no reason, "Deflated Sharpe", "Holdout start (not declared)" and a dash for anything unmeasured. It now opens with one sentence on the verdict, written for a third person ("every version tried", not "you tried"). An edited certificate gets no such sentence. The signed data is unchanged, so old links still open.
- **The PDF's growth chart was black.** Why? The area's colour sat inside a screen-only block, and a shape with no fill prints black. Its base colour now applies everywhere, and a test looks for black shapes in print.
- **Comparable products:** from general knowledge, not looked up this hour: Credly and Coursera certificates put a plain sentence on what was shown first, and the proof of authenticity beside it.

## 2026-12-26 (15:25 hourly run): wrong answers in the details form

- **How:** checked a record, then typed answers a hurried person might: a year of 2030, minus five versions, zero versions.
- **Why did a typo cost the report?** The checker has one way to refuse, so a wrong setting looked like a wrong file. The page now tests the setting against the record first. The API still refuses such a date, which is right for a program that can't see a message under a field.
- **Why was −5 silent?** The page asked the browser whether the form was valid and stopped there. It now passes on what is wrong, tied to the field for screen readers.
- **Seen, left:** a tuning date before the record begins counts every result as unseen. That is correct if true, but a mistyped year can raise the score.
- **Comparable products:** from general knowledge, not looked up this hour: Stripe's forms put the message under the field and keep the rest of the page as it was.

## 2026-12-26 (14:25 hourly run): many strategies at once

- **How:** dropped five made-up records and one unreadable file on the ranking, at 390px and 1280px, and read it as someone choosing between them.
- **Verdict missing on phones.** The column was dropped for room because "the rule gives it", which is true only when the verdict is the rule that failed. It is now said in the rules column in every other case, so the table is no wider.
- **An unreadable file scored 0.** The table drew every row as a judged strategy, so "1 of 6 pass" blamed a strategy for a file problem. Those rows are now counted apart. The API's answer is unchanged.
- **Comparable products:** from general knowledge, not looked up this hour: bulk importers such as Stripe's and Airtable's report rows they could not read separately from the results.

## 2026-12-26 (13:25 hourly run): following a strategy, on a phone

- **How:** walked through "Track this strategy forward" as a first-time user, adding the results since the backtest ended. Nothing seemed to happen.
- **Why?** The record starts on the day it is registered, on purpose: results from before could have been seen. The rule was right, but a result with nothing to add took the same path as success, a message that fades. It now takes the path that waits for the reader.
- **Small controls:** every visible control was measured at 390px. The form fields were 35px, the sample button 26px, the record's buttons 30px and blue, left from the older design. These are 44px or more now and share the page's look. Links inside a sentence stay at text size, and the round "i" buttons already had a larger tap area.
- **Comparable products:** from general knowledge, not looked up this hour: services that publish live track records separate results from before tracking began, and Apple's guidance for a touch target is 44pt.

## 2026-12-26 (12:25 hourly run): reading every line of the report

- **How:** 13 unusual but valid records (a rare trader, a flat one, 40 years, a few months, one that is its own benchmark…) checked on the page, every fold opened, and the whole text searched and read.
- **Why did one report say 4% and 3% for the same challenge?** The table of position sizes replayed 1,000 times to save time and the headline 2,000. They share a seed, so with equal counts the two are the same replays and can't disagree. The extra replays take a few milliseconds.
- **Why "0.1 years"?** Every length was in years because the limit is. Short records are the ones that see the sentence, so it counts months.
- **Not changed:** verdicts, scores, limits. The Python client says the same words.
- **Comparable products:** prop-firm challenge simulators usually show one pass rate for one size; where they show several, one run feeds all of them.

## 2026-12-26 (11:25 hourly run): "wait about 249 more months"

- **How it was found:** in the photo of last hour's report. In 300 made-up records, 63 were told to wait; 28 of those for more than two years, 19 for more than five, the longest 33,016 months.
- **Why did it say that?** The sum is right: the time a lead that size needs to stand clear of luck. But it goes up with the square of how small the lead is, and the sentence was written for short waits. Past two years the honest reading is "waiting won't settle this", so the step now leads with what can: other markets, unchanged. Past thirty no figure is given, as none that long means anything.
- **Not changed:** verdicts, scores and the sum itself (`moreMonthsNeeded`).
- **Comparable products:** A/B test calculators meet the same problem; the good ones warn that a test would run too long and suggest looking for a larger effect, instead of only printing the days.

## 2026-12-26 (10:25 hourly run): the same numbers, as a file

- **How:** the list reader from 09:25 served only the paste box. Of 16 undated files dropped on the page (one column, pandas' and Excel's row numbers, JSON, workbooks), none was read; now 14. The other two are not lists: plain words, and two columns with nothing to say which is the strategy.
- **Why not ask before checking, as the paste box does?** A dropped file is answered at once everywhere else. So it is read as trading days, and the report asks what each number covers beside its other two questions.
- **Dates still come first:** the list reading is tried only when a file can't be read with dates.
- **Many files at once:** undated files are ranked as trading days, named "(stand-in dates)", with the note above the ranking. Opening one asks for its period.
- **Comparable products:** pandas-based report tools such as QuantStats need a date index and leave the fixing to the user; backtest import pages mostly ask people to map columns first. Here a guess is made, said, and one tap changes it.

## 2026-12-26 (09:25 hourly run): "Paste numbers" takes numbers

- **How:** 26 ways of pasting the same results. 2 were read; 24 were refused, most with "copy the date column together with the returns". Now 24 are read. Still refused: a sentence (rightly) and a pandas print with a stray year above it.
- **Why did it need dates?** Only to know how often results come and to cut the record into years. One question answers the first; for the second, a year of results in a row does as well as a calendar year.
- **Not invented:** the dates are called stand-ins in the paste box, in "How your data was read" and in the record's name, which goes along into copies, downloads and certificates. A "stopped tuning on" date is not used with them.
- **Comparable products:** calculators for the Sharpe ratio take a bare list and ask for the period, as here; backtest report tools want a dated series.
- **Left:** a dropped file with one column and no dates is still refused with a reason.

## 2026-12-26 (nightly run): holding still

- Audited at four sizes, closed and with every part of a report open: no errors, nothing too wide.
- The load moved the page by 0.015 to 0.048 (layout shift), now 0. **Why?** The header is empty until the script fills it and took the older pages' 68px, not its 80px. Behind that jump hid a second one: the picture's buttons pushed its caption onto a second row.
- Left: the small "i" buttons are 15px, with a larger area around them that takes the tap.

## 2026-12-26 (08:25 hourly run): which one counts, the score or the verdict

- **Seen:** the martingale example says "Underperforming" beside a score of 80. **How common?** Of 400 seeded records with one version each, 153 of 203 "Unproven", 36 of 155 "Likely overfit" and 20 of 31 "Underperforming" scored 60 or more; the highest reached 92.
- **Why?** 60 of the 100 points look at the unseen returns alone (the luck check and their Sharpe) and 15 at the benchmark, year by year. The verdict goes by the lead over the benchmark. A strategy that simply rose with the market scores well.
- **Done:** the answer says that the verdict outweighs the score (`overScore` in `verify.js`).
- **For the owner:** the real cure is a score that cannot pass 60 unless the verdict does. That changes published scores in the site, the API and the Python client, so it needs a yes.
- **Comparable products:** credit scores and Lighthouse give one number whose colour follows the number. Ours follows the verdict, so a nearly full ring can be red; that is why the words are needed.

## 2026-12-26 (07:25 hourly run): the record races luck

- **Why?** "Likely a lucky pick" had to be believed: the chart showed one line with nothing to compare it to. A line that rises looks good until 40 without any skill rise beside it.
- **How:** `ui/race.js` redraws the unseen returns with their average replaced by the benchmark's (or by zero). Seeded, so a record always meets the same rivals. Returns with a data problem are not raced.
- **Checked:** over 60 records with no edge, about half the rivals end higher, as they should; over 20 with a strong edge, under 5%. In the examples, "Verified" beats all 40 and "Likely overfit" loses to all 40.
- **Comparable products:** Monte Carlo pictures in backtest tools mostly reshuffle a strategy's own trades, which shows how rough the ride could be, not whether there is an edge.
- **Limit:** days are drawn one by one, so streaks in the record are not kept. The picture explains the verdict; it does not decide it.

## 2026-12-26 (06:25 hourly run): what the figures mean

- **How:** one record was given with 18 different meanings. The layouts were right, but 9 were misread or refused with a wrong reason; the worst, growth written as 1.004, got a wrong verdict without a word.
- **Why?** The kind of a column was settled from its name and its middle value alone. How each value follows from the last says much more: `meaning()` in `ui/tidy.js` uses that.
- **The danger is the other way round**, changing a file that was right. 3,000 seeded ordinary files (5 sizes, smooth and jumpy, 6 names) were all left unchanged. A savings rate that drifts slowly is a test of its own.
- **Comparable products:** QuantStats guesses in the same way whether it was given prices or returns, but does not say what it chose. Here every reading is listed in the report.
- **Seen, not changed:** the same record can score 12 points less as a balance than as returns, because it has no return for its first day and one part of the score drops to 0 when the unseen Sharpe goes from just above 0 to just below. That is a change to the score, for the owner to decide.
- **Left:** a total with no name to say so, still under about 5% on average, is a data problem as before. The API and the Python client do not have these rules.

## 2026-12-26 (05:25 hourly run): "Likely overfit" says what was found

- **Found** on the first made-up file with a real edge: "a lucky pick from many tries" stood right above "Judged as your only try so far". One sentence was used for three different findings.
- **Why did nobody see it?** The examples and most tests give 40 tries. The mistake only shows for someone who tried once, which is what the form assumes at first.
- The fall-away rule was measured again (docs/VERIFY_METHOD.md). It was kept: earlier work found that every softer rule also misses more lucky picks. What was missing was telling the reader how sure it is.
- **Comparable products:** medical test reports give a false-alarm rate beside a positive result. The report now does the same for its weakest ground.
- **Waiting for the owner:** pull request 126 passed every check, but the permission system refused the merge.

## 2026-12-26 (04:25 hourly run): 32 ways to write the same record

- **How:** one made-up record was written out in 32 layouts and put through the page's own reader. 8 were read, 23 were refused and 1 (money made each day) was misread as returns. Now 30 are read and 2 are refused with a reason. `test/tidy.test.js` holds 18 of them to the exact dates and numbers.
- **Why so many?** Every rule assumed that the table starts on line 1 with the date first. `straighten()` in `ui/tidy.js` now finds the table before any rule runs. A file that already reads well passes through untouched.
- **Comparable products:** QuantStats takes a pandas series with a date index, and pyfolio does too, so people who use them save files just like the ones that failed here.
- **Not checked:** the broker layouts are written from memory of their column names, not from real downloads. Lists of single fills (Binance) and separate short- and long-term gains (Fidelity) are refused on purpose.
- **Left:** the API and the Python client do not have these rules; they still want the date first.

## 2026-12-26 (03:25 hourly run): from the game to your own file

- Played the game, then checked a file of my own, which no test did. "Fooled. A was only lucky." stood right above the visitor's own verdict and read as if it were about their strategy. `endGame()` in `ui/verify-page.js` now takes those words away.
- **Why would a player stop there?** On a phone the next step was about 1,900px below the answer. In the gallery studied last run, 29 of 108 pages end on a button; here the moment of interest is the answer, so the button stands under it.

## 2026-12-26 (the best of 108 AI pages, asked for by the owner)

- Looked at all 108 sites under onepagelove.com/tag/ai: pictures, reviews and features. The strongest have few and very large words, one scene, a product that shows itself without reading, tiles of mixed size (17 of 108) and a last button at the foot (29). The most memorable, Pre-stealth, asks visitors to spot the founder in a crowd.
- **Why did our examples not pull anyone in?** They gave the answer away in colour and caption before anyone could wonder. The same four are now a guess, and the guess runs the real check. No section was added.
- Nothing was copied: no pictures, words or code from those sites. Left out on purpose: logos of customers, quotes and prices, which Compass does not have.
- The page grew by about 175px on wide screens and 290px on phones, so the limits in `test/ui_home.py` were raised.

## 2026-12-26 (promotion rule): the test was miscalibrated

- **Found:** with 2,000 bootstrap draws, 27 challengers gave a smallest corrected p-value of 0.0135 against the third review's 0.00625.
  Checking the error rate showed a worse fault: 7.6% false promotions at the first review instead of 2.5% (607 of 8,021
  simulated records).
- **Fix (`promote-3`):** `leadTest` in `promotion.js`, a t-test on 21-day blocks of each day's contribution to the Sharpe difference.
  No random draws, no floor. α, Holm, the yearly schedule and the guards are unchanged. No market data was used.
- **Seen, not changed:** Compass Verify called 12 of 12 simulated one-year records with a true Sharpe of 1.0 "Likely overfit" once all tries
  were counted, so that guard alone blocks most promotions in the first years. Small sample; the guard is part of the declared rule.
- **Not checked:** `league.js` still uses the bootstrap. Its windows are longer, but its error rate has not been measured.

## 2026-12-26 (paper record rehearsed): the restart works, two holes closed

- **How:** the published record was restarted on simulated prices in a throwaway copy: gap entry, retry, late fund, no Tiingo, retrain,
  chain check. `test/paper-fail.test.js` now keeps the main part. `FAKE.now` in the test helpers sets the clock.
- **Found:** the retrain did not drop an unfinished day, and the carry version accepted partial dividend data. The published record was never
  affected: it has no retrain yet, and the Action has no Tiingo key.
- **Why 21:37 UTC:** dropping the day at 21:07 would date a January retrain in the old quarter and skip it as already registered.

## 2026-12-26 (the sea in full 3D, asked for by the owner)

- The owner said yes on 26 December to putting pull request 119 live once every test passes.
- New `ui/sea.js` paints the shape that `ui/fan.js` works out, with WebGL 2 and no library. One smooth surface goes through every point of all 40 strategies. Shadows are found by walking from each spot towards the light.
- `ui/fan.js` keeps its plain drawing for browsers without a real chip and for when the chip's drawing fails. That second case showed an empty space at first: a canvas keeps its first kind, so a fresh one is put in its place.
- Not measured on a real graphics chip: this machine only imitates one (4 to 12 pictures a second at full sharpness), and such machines get the plain drawing.

## 2026-12-26 (honest about what was assumed, hourly run)

- Looked at the new design where the tests had not: sideways phones, 900 and 2,560 px windows, a real visitor's file with no date, a short file and an unreadable one. The worst find: without a date Compass assumes the last 30% was unseen, but the new line said "Tuning stopped". Fixed, with a test. The sideways phone, the squashed error heading and the small buttons under the main question are fixed too.

## 2026-12-26 (00:16 hourly run): the right column

- **Why was a price judged as a strategy?** The first number column was always the strategy. `helperColumns()` in `validate.js`
  now names the working columns, by whole name only; `helpers()` in the Python client is the same rule, and a test compares them.
- **Careful by design:** "low" and "high" count only beside a price (they can be risk levels), "equity" only beside returns. If
  nothing else is left, nothing is left out.
- **Left:** `date,returns,strategy`, where "returns" is the market's: the first one is still judged. Seven-day (crypto) records
  are annualised with 252 days, which makes their Sharpe about 17% too low. Running totals alone end in "Data problem".

## 2026-12-25 (a sea slower devices can keep up with, hourly run)

- Measured in a browser slowed 4 to 6 times, with other tests running beside it: 5 to 6 pictures a second on a phone screen and 3 on a laptop. Why: every patch of water was filled and outlined on its own, over 4,000 pieces a picture. Neighbours of one colour are now painted as one piece, and the picture softens when it falls behind: 17 to 20 and 16 pictures a second. Not yet tried on a real phone.

## 2026-12-25 (the sea is the whole scene)

- The owner asked for more wow. The picture stood beside the headline like an illustration; it now spans the screen and answers the visitor (touch, pointer, scroll). No new section, text or library. On large screens it is drawn at 1.5 dots a pixel so it keeps up its 30 pictures a second.

## 2026-12-25 (the answer shows its own line)

- The answer panel had an empty right side and said nothing about when a strategy failed. Its own growth now runs along the foot, split at the date tuning stopped. It comes from the checked returns, never from made-up ones, and is left out when there are none.
- This makes the closed report about 120px longer, so the limits in `test/ui_home.py` were raised by that much.

## 2026-12-25 (one look everywhere, hourly run)

- The front page changed its colours, but the smaller pages and the picture shown with a shared link still had the black look. All now match, and `test/one-look.test.js` keeps them together.

## 2026-12-25 (a bolder look)

- The owner said the page looked horrible. Looking again: thin grey lines on flat black, small type in the report, and the verdict, the moment that matters, was one of the smallest things on it.
- Changed the colours, put the tool beside a much larger scene, made the verdict a panel in its own colour and drew the four checks. Still one page with three parts. The page may now be 2,200 px tall on wide screens and 2,700 on phones (was 2,050 and 2,600), and a closed report 1,900 (2,060 on tablets) and 2,800 on phones, 2,900 on the smallest (was 1,760 and 2,460), to make room for larger words.

## 2026-12-25 (23:16 hourly run): losing trades went missing

- **Why could a losing log look like a winner?** `tradesToReturnsCsv` skipped any row whose profit was not a plain number, meant
  for totals and cancelled orders. "−50" was not a plain number to it, so exactly the losses went. `readAmount()` in
  `validate.js` now reads every style in one place, also for the platform readers in `ui/tidy.js`.
- **The rule now:** a cell with digits that can't be read is an error; only a cell without digits counts as "no profit".
- **How it was found:** six trades written in 18 styles, comparing the sum. Worth repeating for any new reader.

## 2026-12-25 (22:16 hourly run): money is not returns

- `PROFIT_RE`, `CLOSE_RE` and the new `DAY_RE` in `validate.js` decide whether a file lists trades. They missed "Profit/Loss",
  "Realized P/L" and "Trade Date", and took "Profit (%)" for money. Bare "USD" and "PL" stay out: they may be a currency or a ticker.
- An Interactive Brokers list of trades is now read by the API and the command line. **Left:** a whole IBKR statement and
  Tradovate's report still give those two an error, not a wrong answer. "Daily P&L" is still read as returns.

## 2026-12-25 (README): the check process as it is now

- "How a check works" in `README.md` now covers costs, the two questions under the verdict, short files, and saving and
  restoring a tracked record. Stale page and test counts were replaced by wording that doesn't need updating.
- The landing, verdict and screening pictures and the demo GIF now show the one-page site.
- **Fixed:** 60/40's worst backcast fall is 46.499%, so 46%, not 47%.
- **The paper record is not being booked.** Only 3 December is in `research/paper.json`; Alpaca answers 401 to every run. The
  README said "booked daily". The owner has to replace both Actions secrets.

## 2026-12-25 (a live picture of luck)

- The owner asked for a cooler look with more wow. One bold thing, everything else quiet: `ui/fan.js` draws 40 fair random walks, sorted worst to best, as one surface on a 2D canvas. No library.
- It draws only while it is on screen and something is changing; measured at 60 frames a second in the test browser. It replaced the still picture and its generator script.

## 2026-12-25 (front page, after studying YC companies)

- The owner asked for the websites of ten years of YC companies, then for the closest ones to be studied and the site to look better.
- YC's public directory lists 5,236 launched companies from 2017 to 2026. No description among them says it checks whether a backtest is real; most of the 15 closest help people make or run strategies.
- 12 of those 15 homepages opened. The strong ones share one memorable picture, one solid button and a wide grid. Ours had none of the three, so it got them, without a new section.
- Not copied: gradient headlines, logo strips, cream-and-serif looks, and performance claims.

## 2026-12-25 (night): quantum research, A-007 to A-012

- The owner asked for the quantum trading research to be studied, the algorithm improved and the result put in the app.
- A-007 to A-009 ran for the first time (a Tiingo key was available). `dd-brake` registered; the other two dropped.
- A-010 to A-012 pre-registered (commit `d078c02`), run once, all dropped. Tries: 12.
- App: `dd-brake` in the catalog, "New ideas" on Evidence. New engine options are off by default; every pin is unchanged.
- **Still blocking everything:** the paper record has not booked a day since 2026-12-03, because Alpaca answers 401 to the
  GitHub secrets. No challenger can be judged until the owner replaces the two keys.

## 2026-12-25 (23:23, hourly): one missed night should not cost a day

- **Looked at:** the 37 latest runs of `paper.yml`. GitHub started many of them hours after their time, some the next morning, and there was one
  booking attempt a day. Since a late price now stops booking, two retries were added. `PAPER_RETRY` marks them.
- **Not tested on GitHub itself:** the schedule only runs from main. The booking was tested in the sandbox, and the save step in throwaway
  repositories: a push in between is fine, a changed record stops the save.

## 2026-12-25 (22:50): every version checked for peeking at the future

- **Result:** none of the registered versions looks ahead, and booking each one day by day matches its backtest.
- **Why a new test:** nine look-ahead bugs were planted in copies of `portfolio-trend.js`. The older mechanism tests caught two; the pin
  test would flag any change, but not say that it is a leak. `test/no-lookahead.test.js` catches all nine, and reads its list
  from `scripts/_books.mjs`, so later versions are covered too.
- **Lesson:** cut the data ON a decision day. The engine decides every 21 days, so a one-day leak is invisible at any other cut. The first
  draft of this test missed eight of the nine for that reason.

## 2026-12-25 (22:23, hourly): a late price is not a flat day

- **How it was found:** the T-bill fund had a "price for today" check and the 25 traded funds did not. The simulated feed with one
  fund cut two days short booked the day anyway. `latestDay` in `paper-book.js` now decides the day for booking and retraining.
- **Consequence:** a fund that stops trading for good blocks booking until a person decides. That is intended: books cannot change alone.

## 2026-12-25 (late): what happens when the paper record restarts

- **Why it mattered:** nothing has been booked since 2026-12-03, so the first entry after the keys are replaced covers weeks. Every
  reader took one entry as one day. `isGap` and `bookedDays` in `paper-book.js` are now the only way to count days.
- **Why now:** the promotion rule may only change while no forward day exists. After the restart this would be too late.

## 2026-12-25 (plainer report): the owner said "go" after the three-part page

- **Why did the report feel heavier than the page?** It kept the old dashboard's boxes, and treated an example like the visitor's
  own strategy: a blue "Track this strategy forward" on a simulated strategy that had just failed. `reportHtml` now takes
  `sample`. The look is under "The report wears the page's own plain look" in verify.css, for `body.one` only.

## 2026-12-25 (20:25 checkpoint): broker files

- **Why were broker files refused or misread?** The reader knew two platforms' layouts and guessed at the rest from the first
  line. A broker's statement is many tables in one file. `ibkr` and `tradovate` in `ui/tidy.js` now know those layouts.
- **Looked at:** IBKR's statement notes (commission is inside basis and proceeds, so inside realized profit) and Tradovate export
  guides (no commissions in the CSV), from search summaries. **Column names are from memory, not from a genuine export**, so a
  real file from each is still the most useful thing the owner or a user could send.
- **Left:** the API reads text without `ui/tidy.js`, so it does not know these layouts and still takes such a list as returns.

## 2026-12-25 (three parts): the owner asked again for only what a YC startup page needs

- **Why ask twice?** The page was one tab but had six headed sections and 2,531px of scrolling at 1440px wide. It is now three
  parts: tool with examples, what it checks, questions. `test/ui_home.py` fails if a heading or section is added.
- **Do not add sections.** Put anything new in the report, or as one question in the list, or leave it out.
- **Looked at:** write-ups of early startup homepages, from search summaries only (the originals are not reachable from here):
  one clear headline, one action, almost no navigation.

## 2026-12-25 (19:25 checkpoint): costs in trade logs

- **Why were costs added to profits?** Cost columns were summed with the profit, which is right only for MetaTrader, where
  a cost is written as a negative number. `readCosts()` in `validate.js` now works out the sign, and whether the profit is
  already after costs, from the column's name, the running total or the prices. When nothing settles it, costs come off.
- **How it was found:** feed the reader one small log per platform and add up the profits by hand. Worth repeating.
- **Sources:** LEAN's source calls its profit gross and its fees always positive. backtesting.py takes commission off a
  closed trade's profit, and vectorbt's documented examples do the same for fees. QuantConnect's and cTrader's column names
  come from search summaries, NinjaTrader's from its forum. No genuine export from any of them was tested.
- **Still not read:** Tradovate (no exit column: the later of "boughtTimestamp" and "soldTimestamp"), and NinjaTrader files
  with decimal commas. Both give an error, not a wrong answer.

## 2026-12-25 (18:25 checkpoint): the printed report

- **Why was the PDF so long?** Paper is about as wide as a tablet, so it got the tablet's one-column layout, and whole groups
  of tables were kept together, which left gaps. The last block in `verify.css` now lays paper out on its own terms.
- **Why black margins?** The page declares a dark colour scheme and Chrome paints a sheet's margins with it. Print is now light.
- **How to check:** `page.pdf()` with real margins, then look at the sheets. Emulating print on screen shows neither problem.
  Checked in Chrome only, on A4.
- **Looked at:** print guidance and one tearsheet library, from search summaries: set page geometry in one place, undo
  scrolling boxes on paper, and check with a real print preview.

## 2026-12-25 (17:25 checkpoint): too few returns

- **Why was a good file called a "Data problem"?** Every refusal used one label and one help text, about how files should
  look. A short file has nothing wrong with it. `shortfall()` in `validate.js` now names that case, and `shortHtml()` in
  `ui/verify-page.js` explains it. Files with a real fault are unchanged.
- **Not changed:** the minimums (60 daily, 52 weekly, 36 monthly), the server's answer and the Python client's.
- **Looked at:** how others talk about sample size, from search summaries. Rules of thumb run from 30 to several hundred
  trades, and one test found a no-edge system still looks good at 50 more than a quarter of the time. So the page says that
  reaching the minimum gives a report, not a firm verdict.

## 2026-12-25 (16:25 checkpoint): bringing a tracked record back

- **Why could months of tracking vanish?** Records live in this browser's storage only. A copy could be saved, but nothing
  could read it. `readRecord()` and `mergeRecord()` in `track.js` now can, and `restore()` puts it back.
- **What is checked:** the version, the id and starting hash, every date and number, and the chain of results. Only known
  fields are kept. The hash is not a signature: someone who works out a new chain can still make a file up, and the expected
  figures and the balance are not part of the chain.
- **Not done:** asking the browser to keep storage for good (`navigator.storage.persist`). It can show a permission prompt,
  and the sources disagree on what it protects.
- **Looked at:** browser storage rules, from search summaries. WebKit announced a seven-day limit on storage written by
  scripts; reports differ on how it treats localStorage. Not tested here.

## 2026-12-25 (15:25 checkpoint): what a tracked strategy says

- **Why did the tracking chart answer nothing?** It drew a shape with no scale, date or label, under a sentence of statistics
  in red. `trackSays()` now writes the answer, the figures and the next thing to check; `bandHtml()` puts the same figures on
  the chart. The band itself (90%, `track.js`) is unchanged, so 1 sound strategy in 20 falls below it at any one check.
- **Why could a typo ruin a record?** Rows only count when they are later than the last one, and can't be removed. One result
  dated 2099 blocked all the rest. Dates after tomorrow (UTC) are now refused with the date that is wrong.
- **Tests** that add results dated 2099 now move the page's clock forward first.
- **Looked at:** pyfolio's cone chart, from search summaries: the same idea, a band that widens from the live start date. The
  sources found say nothing on what to do below it, so the advice here is our own wording.

## 2026-12-25 (14:25 checkpoint): trades added to a tracked strategy

- **Why were later trades read on 100,000?** The record held returns only, so nothing knew what the account had grown to.
  `register()` in `track.js` now keeps the balance, `append()` moves it on, and `tradesToLive()` reads new trades against it.
  Splitting a trade log into a backtest and two additions gives the same returns as reading it whole (`test/track.test.js`).
- **Why did that hide a second fault?** A file of trades starts at its first trade, so the quiet days before it vanished. Fewer
  flat days means a higher live Sharpe. They are filled with 0%, and the confirmation says how many.
- **Older records** have no balance. They ask for one the first time they are given trades. Rows already added stay as they
  are: the chain can't be rewritten, so a record that gained trades on the wrong balance has to be tracked again.
- **Limits:** the balance is not part of the hash chain. Money paid in or out is not known, so it does not move the balance.
- **Looked at:** forum and paper summaries from one search, not the pages. One Quantopian thread reports a Sharpe of 2.60 on
  days with a position against 0.66 with the flat days included.

## 2026-12-25 (13:25 checkpoint): the balance behind a trade log

- **Why does a trade log look so calm?** Profits are in money, so returns need a balance, and 100,000 is assumed when the
  file gives none. The same 500 made-up trades fall 0.6% at worst on 100,000 and 12.4% on 1,000; the challenge passes in 0%
  or 62% of replays. The report now asks, beside the number of tries.
- **Why did the chart not follow the size that was entered?** `check()` read the file a second time for the chart and for
  "Track this strategy forward", without the size. It now uses the balance the report was made with. Strategies tracked
  earlier from a trade log with a size other than 100,000 keep the wrong comparison: track them again.
- **Left to do, done at 14:25:** new trades added later to a tracked strategy were still turned into returns on 100,000.
- The closed report of a trade log grew (limit in `test/ui_home.py` now 1760 px, 2460 px on phones).
- **Looked at:** trading journals, from search summaries only. LuxAlgo's needs an initial balance before it shows drawdown in
  percent, and TradesViz works percentages out against capital the person sets.

## 2026-12-25 (12:25 checkpoint): a result you can paste

- **Why did nobody have an easy way to pass on a verdict?** The ways out were built for records (JSON, Markdown, PDF, a
  signed page) and folded under "Save or share". None suits a message. `shareText` in `ui/summary.js` gives four lines, and
  the button sits beside "Track this strategy forward".
- **The words stay honest:** the text always says how many versions it was judged on, leaves out the score of a data problem,
  and marks simulated examples. It is not signed; the certificate is for proof.
- **Why was the saved summary full of jargon?** It was written before the report's wording was reworked, and no test read it.
  `test/summary.test.js` now does. The printed report was read too; its content is complete.
- **Looked at:** guides on copy buttons, from search summaries: name what is copied, confirm it, and never fail silently.

## 2026-12-25 (11:25 checkpoint): the report asks how many versions were tried

- **Why could a lucky pick be told "It passes the luck check"?** The count was 1 unless someone opened "Add details". The
  field was there, but nobody is told to look for it before dropping a file, and the reminder sat under "more steps". The
  steady sample's luck check falls from 100% at 1 try to 92% at 40 and 81% at 200, so the silent default matters.
- `askTries` in `ui/verify-page.js` asks under the verdict on the one-page site. It never picks an answer, says what was
  assumed, and is left out for samples and for files that already hold more versions.
- **Looked at:** search summaries of tools that compute the deflated Sharpe. The R package quantstrat stops when it is not
  told the number of trials. Asking after the first answer keeps Compass quick without hiding the assumption.

## 2026-12-25 (10:25 checkpoint): ready sooner, early presses kept

- **Why was the page dead for a second after it appeared?** The browser found the script in three layers, one after another,
  and some of it was for the older pages. `ui/plain.js` now holds what the home page needs from the frame, and `index.html`
  lists every module with `modulepreload`. `test/preload.test.js` fails if the list and the imports ever differ.
- **Measured** locally with a phone-sized page, 1.6 Mbit/s, 150 ms delay and a processor slowed 4 times, five runs each,
  middle value: usable at 1965 ms before, 1673 ms after; first paint 932 ms before, 916 ms after. The live site was not
  measured: this environment can't reach it.
- **Tried and dropped:** the same list at normal priority. The first paint slipped to 1.6 s, because scripts competed with
  the styles. They now ask at low priority, after the styles.
- **Why not faster still?** What is left is download size. So the wait was made harmless: `ui/early.js` keeps the last press
  or dropped file and does it when the page is ready.
- **Looked at:** web.dev and MDN on `modulepreload`: list every module, since browsers need not follow imports, and measure.

## 2026-12-25 (09:25 checkpoint): percents put right in one press

- **Why did a readable file end in "Data problem"?** The page knew the unit was wrong and could name the fix, but left the
  work to the reader. `asPercents` in `ui/tidy.js` now offers it when half of all daily moves are over 5% (30% for weekly
  and monthly). One wild figure among normal ones is still called an error.
- **Looked at:** advice on data imports, from search summaries: let people fix a problem where they see it. Nothing found
  covered wrong units.
- **Corrects the nightly note:** prices in a column named "return" are already read as prices. The test file was at fault.

## 2026-12-25 (nightly): reports that come to you, warnings in plain words

- **Audited:** the page at four sizes, eight kinds of bad file, the screening report and forward tracking. No console errors
  and no sideways scrolling.
- **Why did a hidden report go unnoticed?** The tests checked that it opened, not that it could be seen. The new test
  checks where it is on the screen.
- **Warning texts live in two places:** `dataFlags` in `verify.js` and `data_flags` in `clients/python/compass_verify/core.py`.
  The Python test now compares the words too.

## 2026-12-25 (08:25 checkpoint): a shortlist for prop firms

- **Why was the screening table hard to use?** It showed 11 columns at once in a page 720 px wide, so about half were cut off,
  and on a phone the reason for failing was off screen. It answered "what are the numbers?" before "who should I fund?".
- **Looked at:** general guidance on data tables, from search summaries: order columns by importance, keep the name fixed,
  and let the default view hide columns that people can bring back. Nothing found was specific to screening traders.
- **Rule wording lives in two places:** `screen` in `verify.js` and in `clients/python/compass_verify/core.py`.
- **Still open:** the warning texts (`dataFlags`) contain jargon such as "skew" and "autocorrelated".

## 2026-12-25 (07:25 checkpoint): reasons in plain words

- **How it was found:** print every sentence of the report for 13 kinds of file and read them. Worth repeating after any copy
  change. **Why did a wrong sentence survive?** The verdicts were tested, the words were not, and the reasons were borrowed
  from Strategy Lab, which always has a benchmark. Screening now has its own `whyText` in `verify.js`.
- **Any change to `whyText` or `nextSteps` must be made in `clients/python/compass_verify/core.py` too**; its test compares them.
- **Looked at:** UK statistics guidance, from search summaries: do not show an interval without saying in plain English what it means.
- **For the owner, not changed:** the score can be high beside a bad verdict (the hidden-cliff sample is 80 and
  "Underperforming"), because it does not count the gap to the benchmark. Capping it would change published scores.

## 2026-12-25 (06:25 checkpoint): the report opens on the answer

- **Why did a minimal page still feel long?** The page was cut to one question, but the answer was not: a trade log gave ten
  sections. Each had been added on its own and shown in full. Now `part()` in `ui/verify-page.js` puts a section behind a
  labelled line on the one-page site. **New report sections should use `part()`**, with the finding in the label if it is short.
- **Looked at:** progressive-disclosure guidance, from search summaries (GOV.UK: do not hide what most users need). So the
  verdict, warnings, reasons and first steps are never folded.
- **Defects found by opening everything:** a "Best balance" label with a 0% pass rate, and sticky headings over short tables.
- The older pages still show every section, and their tests still cover that.

## 2026-12-25 (05:25 checkpoint): lighter styles, a share image that matches

- **Why was a minimal page heavy?** It loaded all of `verify.css` (271 KB), which mostly styles the older pages. **Why not cut
  that file?** Those pages still run and are tested. So `scripts/home-css.mjs` makes `home.css` from it. **After any change to
  `verify.css`, or a new class in the public pages, run `npm run home-css`**; `test/home-css.test.js` fails when it is stale.
- `test/ui_home_css.py` compares computed styles with either file. It caught a lost rule: classes put together in scripts
  (`t-${tone}`) are not whole words, so names that start like one are kept.
- **Looked at:** share-image guides, from search summaries: 1200x630, words away from the edges, and the same look as the page.
- **Next:** `ui/shell.js`, `ui/catalog.js`, `ui/cursor.js` and `ui/spring.js` (about 72 KB before compression) also load on the
  home page mostly for the older pages' frame. Done in the 10:25 checkpoint.

## 2026-12-25 (one page): the owner asked for only what a YC startup needs, on one tab

- **The public site is `index.html`, and only that.** Improve this page. Do not add tabs, menus or sections to it without a reason
  a visitor would give; the owner wants it minimal. `overview`, `lab`, `backtest`, `evidence`, `screen` and `classic` (the old
  landing page) are kept and tested but redirected home by `vercel.json`, so work on them is not seen by visitors.
- **To undo:** remove `redirects` from `vercel.json`, and swap `classic.html` back to `index.html`.
- **Looked at:** YC's own advice, from search summaries: one plain sentence saying what it does, one action, next to the product's
  best moment. YC and startup sites themselves are blocked from here, so no page was copied or read directly.
- **`ui/verify-page.js` serves both** `index.html` (`body.one`) and the older `screen.html`: they need the same element ids.
  `mountShell('')` gives the plain frame; the older landing page asks for the full one. `test/ui_home.py` covers the new page.
- **`trades.js`, `ui/trades-view.js`:** figures per trade. A test caught the Sharpe column using a function with other arguments.
- **For the owner:** the page has no contact but GitHub issues. An email address or a waitlist would be a better way to reach you.

## 2026-12-25 (04:25): files people actually have

- **Looked at:** other backtest checkers (BacktestProof, Pineify, Strategy Lab, OfflineQuant), from search summaries. They take
  the platform's own export, Excel and web reports included. Compass took only text.
- **Why could a TradingView file not be read?** Its first column is a trade number, and the reader expects a date there. Each
  trade also has two rows. `tradingView` and `deals` in `ui/tidy.js` now recognise the tables; `ui/report-file.js` opens `.xlsx`
  (ZIP and XML, unpacked with the browser's own DecompressionStream) and `.htm`. Nothing in a file is run or put into the page.
- **Column names** come from search summaries of TradingView's help and of third-party parsers; its own pages are blocked from
  here. Old and new names are both accepted. **Not yet tried on a genuine export from either platform:** all test files are
  simulated, though two workbooks written by LibreOffice score the same as their CSVs. Reports in other languages are not read.
- **Starting balance:** from cumulative profit in money and in percent, used only when several rows agree within 1%.

## 2026-12-25 (second swarm): answers first, and a fairer checker

- **Pages:** Screening, Overview and Strategies put the answer first. Test sentences come from `ui/answers.js` everywhere;
  `versionStands` in `ui/standing.js` writes the top of each version's page, and phone folds share `foldBtn` in `ui/render.js`.
- **Deleted days:** `unusualAbsences` counts missing weekdays that yearly holidays don't explain, and `lossFloor` asks whether the
  losses stop short. Both must agree. The first draft's 3% limit was rejected on review: on simulated calendars with moving
  holidays it called nearly every honest stop-loss record a data problem. At 5% that is 0-1%; from 3% to 5% it only warns.
- **Tried, not changed:** the "fall after the holdout" rule. Every variant that flags fewer honest records catches fewer lucky
  picks, or moves the catches from short records to long ones. `docs/VERIFY_METHOD.md` has the numbers.
- **Not checked:** real market calendars and real track records (all rates are simulated), and real phones.

## 2026-12-25 (03:25 checkpoint): a button that moved, and the try count

- **Looked at:** web.dev on layout shift, from search summaries. It says to reserve room with CSS. That fails here, because the
  room needed depends on the version in the link, which CSS can't know.
- **Why did the button move?** First guess: its list waited for the records. Drawing it earlier helped only when scripts were
  fast. The real cause was the order: a list of changing length sat above the button. It now sits below.
- **Studies:** `scripts/challengers.mjs` never writes over a result, counts its tries once and refuses stuck prices. Notes in
  `EXPERIMENTS.md` say which rows decide A-007 to A-009. They were added before any real-data run, and no rule changed.
- **Try count, needs a decision:** `research/trials.json` says 6, but A-004, A-005 and A-006 each count as one try and are not
  in it. No published verdict uses that total (the paper record and the cross-market test count their own books), but a new
  holdout run would, and its luck correction would be too gentle. Settle this before the next one. `research/` is not edited by hand.
- **Ideas for more return** are in `docs/CHALLENGER_IDEAS.md`. The only gain found without more market risk is paying idle cash
  the T-bill rate, which is already the `tbill-cash` book.
- A second swarm is working on the checker, Screening, and Overview and Strategies; those follow separately.

## 2026-12-25 (02:25 checkpoint, part 2): the pages

- **Why was Backtest confusing?** Without a data key it showed good-looking results from random prices under real version names,
  and the real published results were not on the page. `showPublished` in `ui/backtest.js` now puts those first.
- **Why was the landing page's long task so long?** The whole page was built in one module task. `breathe()` in `ui/landing.js`
  now pauses between sections. Longest task, median of 7 runs with software rendering: 531 to 181 ms (390px, 4x slowdown), 230 to
  109 ms (1440px, no slowdown). Total blocking time fell less (2,222 to 1,932 ms at 1440px, 4x): the work is split, not removed.
- **Evidence:** parts marked `data-f` fold on phones only (`fold` in `ui/evidence.js`).
- **Tests:** the header needle's check waited for the first 72°, which the swing passes on its way. It now waits for stillness.
- **Left:** Backtest links with a changed version (`?v=erc`) still grow the settings list by about 43px while loading at 1440px. A
  small hero shift (0.039) shows at times on a slowed-down phone, also before this change. The FAQ's "Not proven" is fixed text.
  Backtest's empty state with a data key was not tried in a browser.

## 2026-12-25 (02:25 checkpoint): deleted rows, and the waiting studies

- **How:** the owner asked for a swarm. Four agents worked in their own worktrees. This entry covers the checker and the algorithm;
  the landing page and Evidence/Backtest follow separately.
- **Looked at:** how data tools find missing sessions, from search summaries. They compare the dates with an exchange calendar.
  The checker does not know the market, so it counts absent weekdays and allows for holidays.
- **Why could noise pass?** Only blank cells were counted. A deleted row leaves no blank, so nothing noticed it.
- **Checked:** US, China-style, crypto and Sunday to Thursday calendars, and a trade log, keep the same verdict as before.
- **Still open:** noise with only its worst 5% of days deleted is still "Verified" 62% of the time. Honest records (Sharpe 0.5 to 2)
  read "Likely overfit" 7 to 17% of the time, from the rule about falling after tuning stopped; the fix tried also lost about half
  of some real catches, so it was dropped. Honest monthly records with a Sharpe of 2 to 2.5 read "Data problem" 8 to 24%.
- **Studies A-007 to A-009:** still not run (no `TIINGO_API_KEY`). To settle before the run: A-007 and A-009 don't say which
  execution decides (the code uses as-tested), and `--write` neither adds the tries to `trials.json` nor keeps an earlier result.
- **Needs the owner:** new Alpaca keys in the repository's Actions secrets. The paper record has booked nothing since 2026-12-03.

## 2026-12-25 (01:25 checkpoint): what to do next

- **Looked at:** backtest checkers, from search summaries. They explain the statistics (Deflated Sharpe, PBO, minimum length).
  None found says what to do after a bad result.
- **Why did a failed strategy get hopeful advice?** The list was built from which form fields were empty and never looked at the
  verdict. `nextSteps` in `verify.js` now starts from the verdict. A test checks that lucky-looking or broken results are never
  told to track forward or add months.
- The verdict, the score and the report id are unchanged.
- **Left:** the Python client's local reports have no steps.

## 2026-12-25 (00:25 checkpoint): one source for the answers

- **Looked at:** Cochrane's guidance on writing up results, from search summaries. It asks for consistent wording, and for results
  that match between the summary, the abstract and the table.
- **Why did two pages describe one test differently?** Each page wrote its own words, and most of Overview's were fixed strings
  that never read the record. Now `ui/answers.js` feeds both, and a test turns each record around to check its word turns too.
- **Still separate:** `ui/standing.js` (Overview's top band) writes its own sentences from the same records, and the landing page
  has its own copy.

## 2026-12-24 (23:25 checkpoint): strategies in plain words

- **Looked at:** beginner guides to trend following (brokers, Nasdaq), from search summaries. They explain it as steps: find the
  trend, get in, get out. Nothing useful was found on how funds word it for beginners.
- **Why was Strategies hard to read?** It opened with "Four EWMA crossovers (8/32, 16/64...)", and challengers said "Same as
  the champion" three times. The plain version was only in `docs/ALGORITHM.md`.
- **Shipped:** `stepsOf` in `ui/catalog.js`. A test ties each changed setting to a step, so a new version can't be added without
  saying in plain words what it changes.
- **Python client:** the blank-return rule from 21:25 now applies there too. Blank benchmark dates are still read as 0% there.

## 2026-12-24 (22:25 checkpoint): Evidence starts with the answers

- **Looked at:** Nielsen Norman Group on long pages, from search summaries. On phones many people stop before the end, so
  give an overview with links first.
- **Why was Evidence hard to use?** It is about 15 phone screens, and each result sat inside its own section. No place said
  what they add up to. Now `answers()` in `ui/evidence.js` writes one line and one word per test from the same records.
- **Layout:** lines are held in `#evAns` for the text, so nothing moves when it loads. A longer answer needs a check at 320px.
- **Left:** the page is still long. Its two biggest phone sections are Cross-market and Paper record, about 2,900px each.

## 2026-12-24 (21:25 checkpoint): blank cells

- **Looked at:** how others treat missing returns, from search summaries. One blog says QuantStats fills them with 0; not
  checked against its code. The advice found: keep "no position" and "no data" apart, and say which was used.
- **Why could hiding losses raise a score?** `Number('')` is 0, so a blank was a flat day and nothing downstream could see
  it. Blanking the 40 worst of 1,250 noise days gave Promising 91 instead of Unproven 59. The parser now counts blanks and
  `dataFlags` judges them.
- **Same root:** an empty last column was all zeros, so it counted as a version tried (92 became 100), and `null` in the
  API's lists was 0%.
- **Limits:** deleting whole rows is only caught by the 10-day gap check. The 1% line is a judgement, not a measured one.
- **Left:** the Python client's command line and batch still drop blank rows without saying so (`dropna`).

## 2026-12-24 (20:25 checkpoint): a column for each strategy

- **Looked at:** QuantStats, pyfolio and qf-lib, from search summaries. They take one series, or compare two. None found
  takes a whole sheet of strategies.
- **Why did columns vanish?** Extra columns meant "versions tried", which is right for one strategy's file and wrong for a
  book of strategies. The text can't tell which, so the page picks from the names, says so, and offers the other.
- **Left:** in a file for one strategy, a blank cell is still read as a 0% day (`Number('')` in `parseReturnsCsv`). Changing it
  could change verdicts on files checked before, so it needs its own run and a note in the report.

## 2026-12-24 (19:25 checkpoint): many strategies in one file

- **Looked at:** advice on CSV importers (mostly vendor blogs, from search summaries). Show what was detected, never drop
  rows quietly, and say what was left out.
- **Why did every strategy fail on one date style?** The file was split into strategies first and never cleaned. Now
  `tidyMany` in `ui/tidy.js` cleans the whole table, then splits it, so one strategy's late dates settle the order for all.
- **Why ask in Track forward?** A chained row can't be corrected, so a wrong month would stay in the record.
- **Test fix:** `ui_a11y` audits from the top of the page. It used to audit wherever the last click had scrolled to, and one
  more line of text left a row of buttons halfway under the top bar, which axe counts as too small.
- **Left:** the command line and the direct API input still need ISO or US dates and decimal points. A sheet with one
  column per strategy and no `strategy_id` is still read as one strategy and its other versions.

## 2026-12-24 (18:25 checkpoint): the home page on a phone

- **Looked at:** advice on swipe rows, from search summaries (blogs, no authority such as NN/g): show the edge of the next
  card and snap to one card at a time. Swipe rows hide content, so the evidence cards stay stacked and in full view.
- **Why was the page 24 phone screens long?** Desktop gaps and a desktop grid of cards, stacked. 20,057px is now about
  16,700px at 390px.
- **Lesson:** content that loads when a card comes into view must watch the row. A card off to the side never comes into
  view, and the report card would have stayed empty.
- **Left:** the page is still long. The chart (1,139px) and "How it works" (1,500px) are the next to shorten.

## 2026-12-24 (17:25 checkpoint): how many tries a result survives

- **Looked at:** writing on the Deflated Sharpe and open-source overfitting checkers, from search summaries. All need the
  number of tries, and none found shows the count at which a result stops holding.
- **Why is that a problem?** The number of tries decides the verdict, only the owner knows it, and the form starts at 1.
- **Shipped:** `triesRoom` in `stats.js` turns the question around, using the same Deflated Sharpe as the verdict. It is on
  Screening and Backtest. The verdict and score did not change.
- **Wording:** "unlikely to be luck", not "convincing". A strategy can pass this and still trail its benchmark.

## 2026-12-24 (16:25 checkpoint): pasting, and dates written day first

- **Looked at:** Sharpe calculators (EcoFinLearn, Quantzee, Tradelyser, IQ Calculators), from search summaries. They take a
  pasted column. Screening took files only, which is hardest on a phone.
- **Why only files?** The parser needed ISO or US dates, decimal points and a header row, which copied cells often lack.
- **Shipped:** `ui/tidy.js`, used for pasted cells and for files. It rewrites how values are written, lists each change, and
  asks when the meaning can't be settled (no dates, or several columns without names). It never makes up dates.
- **Left:** `/api/verify`, the command line and the batch file with a `strategy_id` column still need ISO or US dates and
  decimal points. They now refuse a day above 12 in the month's place.

## 2026-12-24 (15:25 checkpoint): Overview answers the question

- **Looked at:** dashboard guidance (Zoho, Glide), from search summaries. Someone new should get the overall status from the
  top of the page in about five seconds.
- **Why did Overview fail that?** It opened with an empty prices panel and eight tiles waiting for data. The conclusion was
  only on Evidence, spread over several sections.
- **Shipped:** `whereItStands` in `ui/standing.js`. It picks each sentence from the records; the unit test reverses the
  records and checks that the words change. Edit the words there, never in the page.

## 2026-12-24 (14:25 checkpoint): Evidence tables on phones

- **Looked at:** guidance on responsive tables (Smashing, Lullabot, Accessibility Developer Guide), from search summaries.
  Sideways scrolling is acceptable for data tables, but it hides columns, and changing a table's layout needs ARIA roles.
- **Why change tables that could scroll?** The hidden columns were the unfavourable ones. On a phone the page showed each
  Sharpe ratio and hid "Likely overfit".
- **Correction:** the 12:25 entry says one Evidence table scrolls at 430px. At 390px it was all five.
- **Reuse:** give a table the class `fit` inside a `.fit-b` box, pass its markup through `tableRoles` (`ui/render.js`), and
  set its column widths with `--fit`. The test covers ten widths from 320 to 1024px.

## 2026-12-24 (13:25 checkpoint): what each version changes

- **Looked at:** comparison-table research (Baymard, NN/G), from search summaries. Baymard advises removing identical rows,
  or at least highlighting the differences. The Settings tab now shows only the differences first.
- **Why did the page show code names?** Settings had no description anywhere, so each page made up its own. They now live
  once, in `describeSettings` (`ui/catalog.js`). A test fails if a setting has no words, or if the catalog differs from
  `scripts/_books.mjs`.
- **What that test found:** the catalog left the T-bill cash out of "Core and satellite", and Backtest ran it without.
  Backtest had checked for one version's name instead of reading the setting.
- **Checked:** `scripts/paper.mjs` and `scripts/crosscheck.mjs` read the cash setting from the book, so no published number
  is affected.

## 2026-12-24 (12:25 checkpoint): Backtest and its settings

- **Looked at:** user reports about other backtest tools, from search summaries. NinjaTrader and Wealth-Lab users describe
  settings that no longer match the results on screen. Compass had the same fault; it now flags it.
- **Audited every page at 13 widths from 430 to 1440px** for tables and boxes that lose content. Only Backtest's segment
  table needed a fix. Nothing was found on Overview or Screening. Evidence has one table that scrolls inside its card at
  430px.

## 2026-12-24 (11:25 checkpoint): stale rules, lost records

- **Looked at:** how scenario tools (Visier, Pega, Infor, Smartsheet) show a changed assumption, from search summaries.
  They keep the old figure beside the new one, so the report now does.
- **Method:** act, change something, act again. It found four defects on Screening that single actions had missed.
- **Why was the wide table missed?** Reports were rendered at 390 and 1440px, and it only broke in between. The test now
  measures the report at six widths from 768 to 1440px.
- **Lesson:** the pages share one stylesheet. A new class called `moved` also styled the Strategies list, which already used
  that name. Search for a class name before adding it.
- **Known limit:** Undo in Track forward lasts until the page is left. "Export record" is still the lasting copy.

## 2026-12-24 (10:25 checkpoint): years, costs, and a form that listens

- **Looked at:** what tear sheets from QuantConnect, wraquant and pyfolio show. Yearly returns are standard; none of the
  pages found gave a break-even trading cost.
- **Shipped:** the years behind the consistency score, and the break-even cost when the turnover is unknown (listed as
  missing at 08:25).
- **Bugs found by testing the new section with a real upload after a sample:** a sample's settings carried over to the next
  file, and an unknown turnover was treated as zero (`null >= 0` is true), giving a cost table where costs did nothing.
- **Lesson:** test Screening with sequences (sample, then file, then an edit), not one action on a fresh page.

## 2026-12-24 (09:25 checkpoint): why tiny chart labels were missed

- **Why were labels too small?** Charts were scaled to fit. **Why?** Backtest measured its card with the padding included.
- **Why did no test catch it?** The text-size test loaded Backtest but never ran one, so it measured an empty page.
- **Root fix:** the test now drives each page to its real state first. When adding a check, make sure the thing it checks is
  on the page.
- **Looked at:** write-ups on responsive SVG charts. The common advice is to redraw at the container's width, not scale.
- **Measured at 390, 1024 and 1440px on seven pages:** no chart text under 10.5px is left, except the faint decorative
  compass letters behind the landing headline on phones (9.4px, hidden from screen readers).

## 2026-12-24 (08:25 checkpoint): what other checkers do, and the best-days test

- **Looked at:** robustness-test write-ups (CME Group, MQL5 and LuxAlgo articles) and the open overfitting tools
  (Bailey et al., pypbo, the R `pbo` package), from search summaries rather than full reads.
- **Compass already has:** a holdout, costs, trial-count deflation, PBO, market conditions and drawdown reshuffling.
- **Missing, now added:** whether the profit survives without its few best days.
- **Added the same night:** the range of worst drawdowns the same returns could have produced in another order.
- **Still missing:** a cost-stress grid when turnover is unknown.
- **Lesson:** the automated audit (errors, overflow, layout shift) was clean while the report's chart labels were about
  4px on phones. An SVG that scales with its box shrinks its text too: draw charts at the width they are shown.

## 2026-12-24 (hourly checkpoints): empty data, print, touch, clearer errors

- Shipped (PRs 63 to 67): empty research JSON no longer crashes the landing page or Evidence; the landing page, Privacy,
  Terms and the empty certificate page print legibly; the landing demo sliders and Screening file buttons are
  finger-sized on touch screens; a returns file with stray text now names the column and row.
- Audited with nothing left to fix, so later runs need not repeat them: reflow at 320px and 280px (no sideways scroll),
  200% text size at 390px, console errors and failed requests on every page, palette focus return on Escape, odd
  uploads to Screening (empty, header only, one column, text, all non-numeric, duplicate dates, Infinity), extreme
  Backtest inputs, print layout of Overview, Strategies, Backtest and Evidence, head metadata and sitemap coverage.
- Still open, and still needing the owner: the three items listed under 2026-12-23 below.

## 2026-12-23 (hourly checkpoints): backtest announcements, and what is waiting on the owner

- Backtest now announces run start, finish and failure through a hidden `role="status"` line (PR 54). Metadata,
  `lang`, image `alt` and `rel` checks across all ten pages found nothing else to fix.
- Landing page long task: profiled, and the cost is canvas paint in headless software rendering. A quarter-size
  light mask made no measurable difference here, so it was reverted. Needs a real-device trace before more work.
- **Waiting on the owner (nothing here can be done without them):**
  1. A Tiingo key in `.env` (or the environment) to run `npm run challengers -- --write` for A-007 to A-009.
     Without it the study stays unrun; the trials count stays at 6.
  2. The paper record is stuck at 2026-12-03 because the Alpaca keys were rejected.
  3. A usable computer folder (Remote Control, a plain folder) and one sentence naming the shared job, before any
     "20 chats" setup can start.

## 2026-12-23: challengers A-007 to A-009 pre-registered

Owner said "yes, add challengers". Added engine options `clusterFix`, `bufferVol` and `ddBrake` (off by default),
`scripts/challengers.mjs`, tests (including no look-ahead), and the three pre-registrations. Champion pin test passes.
Next: run `npm run challengers -- --write` with a Tiingo key, then record the results and decisions in EXPERIMENTS.md.

## 2026-12-19: Strategies status when the record is missing

Audit clean at 4 sizes; the search palette is fine at large text. One honest-empty-state fix: Strategies says "Status
unavailable" instead of "Experimental" when the paper record fails to load. A short night, nothing else was broken.

## 2026-12-18: print colours, honest empty states

Audit of 10 pages at 4 sizes was clean. Fixed pale text on printed pages and added "could not be loaded" notes on
Overview and the landing page. Left for later: the landing page's long task, the search palette at large text.

## 2026-12-17 (night): palette entry, Overview shift regression

- **Audit:** 10 pages x 4 sizes, scrolled in viewport steps: no console errors, no overflow, no text under 11px.
  One regression: Overview at 390px shifted 0.0107 (`#quotes` and `#perfSec` moved up 18px). Cause: the earlier
  change to `#mktNote`'s text made it one line while `@media (max-width: 33.75em)` still reserved two (40px).
  Removed that reservation; shift is 0 at 390 and 360.
- **Palette (`ui/shell.js`, `ui/evidence.js`):** "Terms in plain words" links to `/evidence.html#evGloss`; Evidence
  opens a `<details>` target on load and on `hashchange`.
- **Tests (`test/ui_pages.py`):** palette finds the guide and the link opens it (fails on the old code with a
  navigation timeout); Overview 390px layout shift under 0.005.
- **Known gap:** if market data is ever connected, `#mktNote` holds a two-line sentence on phones and will shift
  by about 18px; the site has no live prices today.
- **Left for later:** landing page 515 ms long task; the `clusterRules` decision (needs "yes, add challengers").

## 2026-12-17: second four-agent pass (Evidence, landing, Overview/Strategies, tests)

- Areas: Evidence/Report/legal, landing pass 2, Overview/Strategies/shell, tests/performance/docs. Each agent had its own
  worktree and one labelled block at the end of `verify.css`; conflicts at merge were only those appended blocks.
- **Sharpe in the Strategies list** = `rec.crosscheck` (25 never-used funds, one run), confirmed in `lab.js` and
  `ui/catalog.js`; it is neither the holdout nor the paper record.
- **"50 ETFs"** on the landing page = 25 in `research/universe.json` + 25 in the cross-market check, no overlap.
- **Performance (390px, 4x CPU throttle):** 174 to 243 KB and 20 to 32 requests per page, first contentful paint
  196 to 312 ms. The landing page has one 515 ms long task in its own script; not changed (touching it risks the
  animation).
- **Left for later:** `docs/PROGRESS.md` links 7 files that do not exist (SYSTEM_AUDIT.md, MASTER_ARCHITECTURE.md and
  others). The search palette, menu and header at large text were not re-audited. `clusterRules` is still withheld
  (see the 2026-12-16 entry); no challenger was registered.
- **Worktrees need `node_modules`** (or `npm ci`) before `npm run test:ui` can run the accessibility suite.

## 2026-12-16 (later): four-agent polish pass

- Four parallel agents, each in its own worktree: landing, Overview/Strategies, Backtest/Screening, algorithm review.
  Changes are in `verify.css` (one labelled block per area), `backtest.html`, `ui/backtest.js`, `ui/verify-page.js`,
  `risk.js` and `paper-book.js`. See the changelog for what users see.
- **Withheld, owner's decision:** `clusterRules` in `quant31.js` never merges the last two clusters
  (`while (cl.length > 2)`), so three funds at 0.95 correlation weigh 0.25/0.25/0.5. Fixing it changes champion
  weights, so it is a `todo` test and challenger idea 1 in `docs/CHALLENGER_IDEAS.md`. Nothing was registered.
- **Not done:** "No live prices" appears three times on Overview; the Strategies list's "Sharpe 0.52" has no label for
  which test it comes from.

## 2026-12-16 (night): larger browser text, forced colours

- **How this was found.** The four-size audit was clean (no console errors, no overflow, layout shift at most
  0.0008). Raising the browser's default text size (Chrome profile `default_font_size` 24 and 32, which also moves
  em media queries; a CSS `font-size` override does not) broke the layout.
- **Breakpoints (`verify.css`).** 123 width and height media queries converted from px to em (N/16, exact), so they
  are identical at 16px text. `@container` queries are untouched.
- **Larger-text block at the end of `verify.css`.** Form fields, key/value grids, segmented controls, badges and
  chips can shrink and wrap. Rules that change a button's height or line height, the footer columns and the
  landing zoo/top-five columns sit in `@media (max-width: 19.9em)`, so they never apply at 16px text (19.9em is
  318px) and default-size boxes do not move. The old-vs-new default-size comparison now differs only where the old
  layout overflowed: Backtest form 540 to 600px, a badge or code line that wrapped at 320px.
- **Forced colours.** A `forced-colors: active` block restores the pressed, selected and current states using
  `Highlight`, `HighlightText` and `Canvas`.
- **Tests (`test/ui_pages.py`).** A large-text block (cut-off text detector over six pages at 24px, three at 32px,
  header at 1280/24px, landing footer and lists) and a forced-colours block. Both fail on the old CSS.
- **Left alone.** The landing night chart's small labels, the `.mx-tape` marquee and the stamp at 32px.

## 2026-12-15 (night): load shifts beyond the audit sizes, health-check columns, art framing 400–530px

- **How these were found.** The four audit sizes were clean. Running the same audit at 1280, 1180, 900, 600, 480,
  360 and 320 wide, and loading the app pages in 1300px-tall windows, found the shifts below.
- **Strategies (`verify.css`).**
  - At 861px or more, `#stratList:empty` holds `min(100vh - 96px, 2000px)`. That is the loaded height: the 24 rows take
    2,186px and fill the `max-height: calc(100vh - 96px)` box on any screen up to about 2,280px tall.
  - It draws faint rows with two repeating gradients.
  - Before, the empty card plus the 500px detail skeleton left the footer in view on screens over about 950px tall.
    Layout shift was 0.131 at 1280×1300, 0.089 at 1920×1300 and 0.066 at 2560×1300. It is now 0.
- **Evidence (`verify.css`).**
  - `#sections:has(> .skel:only-child) { min-height: 100vh }`. The loaded sections are 5,400 to 9,700px.
  - Before: 0.074 at 1280×1300 and 0.070 at 1920×1300. Now: 0.
- **Overview and Backtest page heads (`verify.css`).**
  - `@media (max-width: 1019px) { .page-head > .status { flex-basis: 100% } }`.
  - The intro div is 78ch (724px). The filled status (229–236px) only fits beside it from 1020px up. Below about
    784px the empty status already wrapped, and its `min-height` held the row.
  - In between, the status went from beside the intro (empty) to under it (filled): 38px down, 0.023–0.026 of shift
    from 820 to 1019px. Now 0.
- **Fonts (all 10 HTML pages).**
  - Every page now preloads `geist-mono-latin-var.woff2` as well as Geist. 404 had neither.
  - The `swap` from the fallback mono re-flowed form fields 3–7px (about 0.001 of shift on Backtest, Screening and
    404). Now 0.
- **Landing top-five (`verify.css`).**
  - The finished list is 160px plus the summary row: 28, 44 or 60px for one, two or three lines.
  - The summary ("1 of 30 pass the default screening rules · see the rules") is 404px in 12px Geist Mono, plus 20px
    of padding.
  - Reservations are now 188px, 204px at 540px or less, and 220px at 339px or less. The old 204px breakpoint was 520,
    so 521–525px grew 16px.
  - At 359px or less, the rows use `1fr auto 3ch` with a 10px gap, so "applicant-03 Promising 87" stays on one line
    in a 230px list. It wrapped to 44px at 320, and with the three-line summary the list grew 48px.
- **Health checks (`verify.css`).**
  - `.hchecks` is the grid (`minmax(150px,190px) max-content minmax(0,1fr)`), and each `li` spans it with
    `grid-template-columns: subgrid`. A per-row template comes first as a fallback.
  - At 760px or less, each row's grid is back to `minmax(0,1fr) auto`. That keeps each badge flush right as before.
- **Art (`ui/landing.js` `fitArt`).**
  - The crop viewBox is now also used when the whole picture would be shown below 11.5/14 of its size.
  - Below that scale, even the 14-unit cap is under 11.5px: 9.7px at 460, 10.0px at 480, 10.5px at 500 and 10.9px at
    520. Now ≥ 11.1px from 360 to 1440.
- **Tests (`test/ui_pages.py`).**
  - A new block covers:
    - layout shift below 0.005 on Strategies at 1280×1300 and 1920×1300, Evidence at 1280×1300, Overview at
      900/1000 and Backtest at 900;
    - both font preloads in every page's head;
    - the top-five list keeping its height at 320 and 522.
  - A new health-check block covers shared columns at 1440 and 1024, and the phone layout at 390.
  - The art block adds 540, 480 and 460.
  - Each new check was run against the previous code and fails there.
- **Left.**
  - Backtest's empty `#vSel` and `#fixed` are filled by script. They change by a few pixels but now shift nothing
    measurable.
  - The night chart's `.rn` shows at 10.4–10.6px on phones (`.ct1` and `.wpn` at 10.8–10.9px). The CSS asks for
    11px. This is last night's area, left for another night.
  - The paper record is still stuck at 2026-12-03 until the Alpaca secrets are set.

## 2026-12-14 (day): Strategies list rows, "Who it is for" words, serif "i" marks, scroll-box fades

- **Strategies list (`ui/lab.js` `list()`, `verify.css`).**
  - A row is `.nm`, `.sub`, then `.foot` (`.badge` + `.shp` "Sharpe 0.52", `margin-left: auto`).
    - The button grid is one column with rows `auto auto 1fr`. `.foot` has `align-self: end`, so on phones it sits at
      the bottom of each stretched card.
    - Before, the badge shared the name's row: 6 of 24 names wrapped at 1440, and 14 on phones. The Sharpe was inline in
      `.sub`, so it started a line with "·" in 13 rows.
  - Phone cards are `min(264px, 72vw)` with 14px side padding, so badge + Sharpe fit on one line down to 360px.
    - The loading reservation `#stratList:empty` is now 127px (the new card row height). It was 143.
  - Edge fades.
    - `.at-end` now needs both axes at their end. `.moved` is set once `scrollTop > 2`.
    - At 861px or more: a bottom mask of 64px while not `.at-end`, and a top mask of 40px when `.moved`.
    - Before, desktop always had `.at-end` (horizontal test only), so it showed no cue.
  - `reveal()` runs on load and on `hashchange`. It scrolls the list itself, not the page:
    - vertically, the active row lands a third of the way down the box;
    - on phones, horizontally, the active card lands 12px from the left edge.
- **"Who it is for" art (`ui/landing.js` `fitArt`, `verify.css`).**
  - In a box under 400px wide, the viewBox is `22 40 388 330`. It is otherwise `0 0 440 400`.
    - The crop keeps ≥ 30 units below the content for the `.cap`.
  - `--k = min(w / vbW, h / vbH)` is set on the SVG by a ResizeObserver on `#accArt`.
  - Small words carry `.l11`–`.l14`, sized `clamp(<drawn>, 11.5px / k, 14px)`. Larger is cut off by the 14-unit cap:
    "SIGNED VERDICT" just fits its box (now 160 wide, was 150).
  - The one-column breakpoint for `.mx-who` moved from 640 to 760.
    - The art's height there is `max(280px, (100vw - 48px) / 1.5)`.
    - Not `aspect-ratio` + `min-height`: the min-height transferred through the ratio to a 420px min-width.
  - Measured on-screen size of the smallest words:
    - before: 7.8px at 768, 6.2px at 390, 5.7px at 360;
    - now: ≥ 11.1px from 360 to 1440. At 320 the cap leaves them at 9.7px.
- **"i" marks.** `.i-tip` is 15px with `italic 500 12px var(--serif)`. Its hover/focus colour is `--ink`. The hit
  area (`::before`) is 25px, and 33px on touch.
- **Scroll-box fades (`ui/shell.js` `keyboardScrollers`).**
  - `edge()` also sets `data-more-y="b"` on a box with `overflow-y: auto|scroll` while rows are hidden below.
    `#stratList` is left to its own rules.
  - CSS masks the bottom 36px. With `data-more`, both masks are combined with `mask-composite: intersect`.
  - Only Overview's `.alloc-rows` (240px max) is affected at present.
- **Labels.**
  - Night chart `.rn`: `max(18px, 11px / k)`, was `9px / k`.
  - `.file-h` 10 → 11px.
  - 404 at 420px or less: `.nf-isl` and `.nf-lbl` 20px.
- **Tests (`test/ui_pages.py`).**
  - The passage-chart block now includes `.rn` at 11px. The SMALL block now includes `#stack .file-h` at 390.
  - New blocks:
    - Strategies rows at 1440/1024/390/360 (wraps, one-line foot, deep link shows the row without page scroll,
      desktop fades);
    - all six arts at seven widths (size, cut off, SIGNED VERDICT in its box, nothing under the caption);
    - 404 words at 390/360;
    - `.i-tip` size, style and hit area;
    - the allocation fade.
  - Each new or changed check was run against the previous code and fails there.
- **Left.**
  - The stack's CSV text on phones is still 9.5px. It sits under the upper slabs in a 3D view and is decoration.
  - The closing rose's N/E/S/W are 9.4px at 390. They are faded out by the rose's mask.
  - The paper record is still stuck at 2026-12-03 until the Alpaca secrets are set.

## 2026-12-14 (night): chart words by shown width, steady header chips, settings tap, zoo dots

- **Night chart (`ui/landing.js` `chartMotion`, `verify.css`).**
  - `trackSize(svg)`: a ResizeObserver sets `--k` on a drawing, its shown width over its viewBox width.
  - Label CSS uses `max(<drawn size>, calc(<px floor> / var(--k, 1)))`.
    - On a large screen a label keeps its drawn size. On a small one it never shows under the floor: 12px for names,
      11px for numbers.
  - Waypoints are `.wp > .wpm` (circle + number) and `.wpt` (label). Both are CSS-scaled about the waypoint:
    `.wpm` by `1.15 / k`, `.wpt` by `max(1, .87 / k)`. The gaps grow with the words.
  - The title block is `.cart`. It scales about its top-right corner (960, 40) by `clamp(1, .97 / k, 1.8)`.
    - At 560px or less, `ct2` is hidden, and the block scales by `max(1, .6 / k)`.
  - The in-SVG `ct3` ("ILLUSTRATION · NOT TO SCALE") was 4–8px. It is gone; `.mx-chart-cap` now shows at every width.
    - The figure keeps room for the caption: `100svh - 356px`, was `330px`.
  - At 560px or less, waypoint labels 1, 2 and 3 are moved with CSS transforms, clear of each other and of the course.
  - The rose's N moved to `y=-108`.
- **Other drawings measured with `--k`.** `#luckCurve .ax`, and `#dialSvg .dz/.dn/.dt/.ds`.
  - The dial's "luck" and "skill" are `.ds.l` and `.ds.r`, anchored inside the drawing. At 390px they had been cut by
    the section edge.
- **Evidence (`ui/evidence.js`).**
  - The zoo and shortcuts SVGs are drawn at `W = min(avail, 760)`. They used to be a fixed 760 at 560px or more, so
    they were shown at 0.84× on tablets.
  - After the cards are inserted, and on resize, each chart is redrawn when `|min(avail, 760) - drawn width| >= 24`
    (`fits()`).
  - Tick and "As tested" text 10 → 11. Timeline years are 11 at every width.
- **Overview and Backtest.**
  - Overview: "invested" 9 → 11.
  - Backtest:
    - `tsChart` axis and IN/OUT-OF-SAMPLE text 10 → 11;
    - `.bt-ghost-k span` and `.bt-ghost-l` 10px → 11px.
- **Header chips (`ui/shell.js`, `verify.css`).**
  - The first wording is the usual one: "Live prices" / "Prices".
  - The value slots have `min-width`: data `b` 3ch, `.lbl-s` 6ch, sync `b` 10ch.
  - Measured movement before: 13px at 1024 and 1440, 26px at 768, 73px at 1600.
- **Settings (`wireSettings`).**
  - Outside taps are caught at `pointerdown`, as `wireMenu` already does. iOS sends no click for a tap on plain text.
  - `focusout` to outside `.pop-wrap` also closes the panel.
- **Zoo dots (`.zc`).**
  - The box spans `--a` to `--b`, and the dot is its `::after` at the right end. `.fall` slides the box by
    `translateX(-100%)`.
  - It used to transition `left`, which counted as layout shift. Landing CLS at 1440: 0.0237 → 0.0003.
- **Tests (`test/ui_pages.py`).** Five new blocks:
  1. the passage chart at six widths (sizes measured without the figure's scroll transform);
  2. no chart words under 11px (SVG measured with `getCTM`, so reveal and tilt transforms don't count);
  3. chip boxes steady while `/api` and `/research` are held;
  4. settings `pointerdown` outside, inside, and Tab out;
  5. no layout-shift sources in `#zooFig`, and each dot ends on `--a`.
  - Each block was run against the previous code and fails there.
- **Left.**
  - Landing: `#accArt` text 8.5px at 768; the stack's labels 9.5–10px.
  - 404: island label 10.8px at 390.
  - The paper record is still stuck at 2026-12-03 until the Alpaca secrets are set.

## 2026-12-13 (late): logbook arms stay joined (`ui/eras.js`, `verify.css`)

- **Cause.**
  - Each animated arm had `transform-box: view-box` with a `transform-origin` in whole-picture coordinates
    (`x + X(sx) * s`, `y + sy * s`).
  - An SVG element's transform-origin is read in the coordinate system the element is drawn in. Here that is the
    figure's, inside `translate(x y) scale(s)`.
  - So each arm turned about a point far from its shoulder. Measured in the browser: up to 131px off on the 600 BCE
    hammer, and 32–50px on the 2015 traders.
  - `eraShake`, `eraOffer` and `eraType` also translated whole arms, 1.5–6.5px off the body.
- **Fix.**
  - `person()` draws a moving arm as `.arm.act-*`: the upper arm, with its pivot at the shoulder. It holds `.fore`:
    the forearm, hand and held object, with its pivot at the elbow.
  - Both pivots are in the figure's coordinates. `--f` mirrors the turn for a figure facing left.
  - Motions are rotations only: `eraShoulder` turns by `--sh` and `eraElbow` bends by `--el`. Both use the timing
    `--t` that each `act-*` class sets.
  - The 1020s banknote's class is now `act-note`, with its own `eraNote`, so it no longer picks up the arm variables.
- **Test.**
  - `test/ui_pages.py` freezes every `.arm` at ten points of its motion.
  - It checks that dots at the shoulder and elbow stay within 0.5px of the body and the upper arm, and that the hand
    moves at least 0.8px.
  - Checked against sabotage: an off pivot or a slide fails it.

## 2026-12-13 (evening): motion on the tool pages (`ui/motion.js`)

- **`ui/motion.js`** (new, no dependencies).
  - Its helpers are time-based. They do nothing under Reduce motion (`reduced()`: the media query or `html.calm`), and
    they always end on the exact final markup.
  - `tween(ms, step, { ease, delay, done })`: a requestAnimationFrame loop that returns a cancel function.
  - Rolling numbers:
    - `numberShape` and `rollText` keep the format (sign, thousands commas, decimals, %); they jump straight to the
      end for dates or a change of shape;
    - `roll(el, from, { ms, delay })` is skipped inside a live region, unless the region is `aria-busy` or the figure
      is `aria-hidden`;
    - `texts` and `rollAll`, plus `flashChanged`.
  - Lines:
    - `linePoints`, `sampleLine` and `lineFrames` (up to 600 samples);
    - `morphLine(el, from, { tail })`: an area keeps its closing edge.
  - Layout:
    - `positions` and `glide`: FLIP, only for rows near the screen;
    - `travel`: a highlight box moving between list items;
    - `marker`: a sliding tab or segment indicator, placed by `--x/--y/--w/--h`, with a ResizeObserver;
    - `swap(el, update, { instant })`: height plus rise; and `riseIn`.
- **Shell** (`ui/shell.js`, `verify.css`):
  - `.nav-ind` with `view-transition-name: nav-ind`;
  - `pageBearing()` springs the needle from the previous page's bearing (sessionStorage `compass-bearing`), the short
    way round;
  - exits for `.pop`, `.palette`, `.tipbox` and the phone `.nav`, using `transition-behavior: allow-discrete` and
    `@starting-style`.
- **Strategies** (`ui/lab.js`):
  - `travel()` between list items;
  - `swap()` of `#detail`, but not on the first render;
  - `marker()` on the tabs, and `riseIn()` on a newly chosen panel.
- **Overview** (`ui/overview.js`):
  - `marker()` on `#period`;
  - `rollAll()` of `.m-v` and `.m-s b`, keyed by metric label.
- **Evidence** (`ui/evidence.js`):
  - `glide()` when `#ccTable` is sorted;
  - `swap()` of `#ccDetail` and `#zooDetail`.
- **Backtest** (`ui/backtest.js`):
  - Before a re-run:
    - `snapshot()` records the current results;
    - `#out.rerun` dims them under a sweep bar;
    - `#runBtn` gets `aria-busy` and the label "Running…", so the form keeps its width.
  - After `render()`, which is now awaited:
    - `flashChanged()` and `rollAll()` on `#segTable td.n`;
    - `rollAll()` on the tiles;
    - `morphLine()` on every `.ch-line` and `.ch-area`.
  - `tsChart({ still })` sets `data-anim="done"` on a re-run.
  - The first run's results `riseIn()`.
- **Screening** (`ui/verify-page.js`):
  - `reveal()`, in order:
    - the gauge arc's `stroke-dasharray`;
    - the score rolling up from 0;
    - the verdict stamp;
    - the haircut rolling down from the reported Sharpe;
    - the score-part bars.
  - The live region is `aria-busy` for 1.8 s while it plays.
  - `redrawBatch()` glides sorted and filtered rows, and the batch detail reveals in the same way.
- **Tests.**
  - `test/motion.test.js` (7 tests): number shapes, rolling, line frames, easing, and tween timing with a delay and
    with reduced motion on a fake clock.
  - A motion block in `test/ui_pages.py`, run with motion on and with the Reduce motion switch:
    - the nav underline, the period pill, and the bearing swing;
    - the list highlight travel and the tabs;
    - the sort glide and the detail rise;
    - the Screening reveal: a busy region, counting, and settled text identical to the still run;
    - the batch glide and the popover exit;
    - the Backtest re-run: busy state, steady form width, counting, the line morph back to full resolution, and tiles
      that agree with the table.

## 2026-12-13 (day): A-006 `equal-partial`; night-chart hero, surfacing headings, plain footers

- **A-006**: half-way trading (A-004) and equal rule weights (A-005) together.
  - It was pre-registered in 266ea85 before the run.
  - `scripts/stack.mjs` (`npm run stack`) runs these variants on 21 calendars:
    - `champion`;
    - `partial` (`tradeRate: 0.5`);
    - `equal` (`model: { weights: 'equal' }`);
    - `both`;
    - `champion-real-20` and `both-real-20` (`drift`, `lag: 1`, 20 bps).
  - It ran once, at 2026-12-13 17:14 UTC, with `--write`, which wrote `research/stack.json`.
  - 21-calendar mean Sharpe: 0.5306, 0.5747, 0.5984 and 0.6333; under real-20, 0.4337 against 0.5686.
  - `both` against the champion: +0.10, higher on 20 of 21 calendars, worst calendar −0.0026. Worst drawdown 15.35%
    against 17.65%; turnover 1.98× against 3.71×.
  - E1, E2, E3 and E5 were met. E4 was not: the drawdown was 2.3 points shallower, outside the expected ±2.
  - D1 and D2 held, so `equal-partial` is registered as a late book:
    - in `scripts/_books.mjs` and `ui/catalog.js` (the list and `engineOptions`);
    - pinned at `4b2fefcbac874f6f`. Every other pin is unchanged; the champion is still `3283ba8b93e10354`.
  - Docs: EXPERIMENTS (the result), ROADMAP, RESEARCH_PROTOCOL (`npm run stack`), ALGORITHM (24 books, 18
    challengers, §8.3) and README.
- **Hero** (`field()` in `ui/landing.js`, replacing the character field):
  - A night chart drawn once per size into an offscreen canvas:
    - a graticule every 160 px;
    - depth contours by marching squares on a 12 px grid of a fixed, seeded relief (nine bumps), at levels 0.2 to
      0.76;
    - soundings in 10 px mono on a staggered 66 px grid.
  - Each frame (about 30 a second) builds a mask: a radial pool, plus a beam ellipse through it (`scale(1, 0.16)`,
    `lighter`). The light drifts on its own and leans 30% of the way toward the pointer.
  - The canvas shows the chart at α 0.16, then the chart kept only under the mask. It repaints after
    `document.fonts.ready`.
  - With calm or reduced motion, it is drawn once and holds still.
  - Above 980 px, a `mask-image` dims the left of the canvas (α 0.4 to 32%, full by 60%), under the headline.
  - Lit pixels: 46,182 at 1440 and 24,710 at 390. The test needs more than 2,000.
- **Headings** (`surface()`, replacing `scramble()`):
  - The heading gets its text as its `aria-label`, as before.
  - Unless calm, each word goes into a `span.mx-surf` (`aria-hidden`, `--i`), and the original `innerHTML` comes back
    after 1000 + 75·n ms.
  - The `surf` keyframes change only opacity and blur, so no line breaks or moves.
  - In `index.html`, `data-scramble` became `data-surface`. `GLYPHS` and `pick()` are gone.
- **Scroll lengths.**
  - `.mx-tile-sec` 220vh → 170vh, and `.mx-how` 260vh → 210vh.
  - The eras section's pinned height is `travel / (0.94 × 1.4) + innerHeight`: the strip moves 1.4 px per pixel
    scrolled.
  - Home at 1440 × 900: 20,095 → 18,351 px.
- **Footer** (`footer()` in `ui/shell.js`).
  - The tool pages no longer render `.mx-tape` or `.mx-word`. The home page's own `.mx-foot` keeps both.
  - `.footer` margin-top went from `--s10` to `--s8`, and from `--s9` to `--s7` at ≤ 560 px.
  - The blank above the footer line went from 184 to 120 px at 1440, and from 120 to 80 px at 390.
  - `report.html` keeps its full-screen `.cert-main` min-height, so its footer still starts below the first screen.
- **Tests.** A new block in `test/ui_pages.py`:
  - the hero canvas's hash changes over 700 ms, and stays the same with calm;
  - there is no `.mx-scr`;
  - `#featTitle` surfaces as `Catch`, `what`, `backtests`, keeps its `aria-label`, and gets
    `Catch what backtests <em>hide.</em>` back;
  - `/overview.html` has no `.footer .mx-word` or `.footer .mx-tape`, and `/` keeps `.mx-word`.

  `npm test` passes 151 of 151, and `npm run test:ui` passes 3 of 3 suites (a11y, pages, verify). The new block was
  not run against the previous version.
- **Still open:**
  - the Alpaca secrets for the paper record (see 2026-12-10). The record is still at 2026-12-03, and the "paper
    record" workflow failed again on 2026-12-12;
  - the header data chip widening as it fills in (0.0006);
  - chart axis text under 11 px.

## 2026-12-13 (night): phone menu, file reading, Evidence timeline, label sizes

- **Audit.** 10 pages at 1440×900, 1024×768, 768×1024 and 390×844 (phone: touch, `pointer: coarse`), plus 320 and
  360 px:
  - no console errors, no sideways scroll, no broken links;
  - every focusable element shows a visible change on focus;
  - tabbing backwards never leaves focus under the header once smooth scrolling settles. A first probe said it did,
    but it measured mid-scroll.
- **Layout shift.**
  - Evidence at 768: 0.0147, three times out of three, at about 160 ms. `#sections` moved 41 px.
  - Home: ≤ 0.0008 once scrolling settles. The audit's 0.011–0.013 came from its smooth-scroll steps.
- **Phone menu** (`wireMenu` in `ui/shell.js`). Before, it only toggled on a click.
  - A click with `detail === 0` (Enter or Space) moves focus to the first link. `#nav` comes before `#menuBtn` in the
    DOM, so Tab from the button skipped the links.
  - Escape closes it, and returns focus to the button if focus was inside.
  - `pointerdown` outside the nav and the button closes it. A phone sends `pointerdown` for a tap on plain text;
    iOS does not reliably bubble `click` from it.
  - `focusout` to anything but the nav or the button closes it.
  - CSS (≤ 980 px): `max-height: calc(100dvh - var(--nav-h) - 26px)`, with a `100vh` line first as a fallback, plus
    `overflow-y: auto; overscroll-behavior: contain`. At 844×390 the last link ended at 402 px.
  - `a.brand` joins the `(pointer: coarse)` `::after` tap areas (−12px −6px).
- **Evidence timeline.**
  - It was drawn with `viewBox` width = `#timeline.clientWidth`, which includes the card's 2 × 16 px padding. The SVG
    was scaled by (cw − 32)/cw: 0.912 at 390, 0.873 at 320.
  - `tlWidth()` is now the content-box width. "Narrow" is a content width under 608 px, the same breakpoint as the
    old `clientWidth < 640`. The minimum W is 240 (it was 300).
  - The key (`.tl-key`) and the note are static in `evidence.html`, and the start date is in `#tlFwd`.
  - `#timeline` is a size container named `tl`. `.tl-chart > .skel` is 158 px, or 192 px under
    `@container tl (width < 608px)`, where the key also shows.
  - The old min-heights (213 / 333 px, set on 2026-12-07), measured against the drawn height at each viewport width:

    | Width | Error |
    |---|---|
    | ≥ 770 px | 34–36 px short |
    | 690–760 px | 86–87 px too tall |
    | 480–680 px | 16–33 px too tall |
    | 320–360 px | 18–30 px short |

  - The `#sections` placeholder's margin is now `var(--s7)` (32 px), like `.section`; it was 24 px, which gave the
    other 8 px.
  - Placeholder and drawn heights now match exactly at every width tried from 320 to 1440 px, including both
    sides of the width where the chart switches to its narrow layout.
  - CLS at 768 went from 0.0147 to 0.0006: the header's data chip widens 27 px when it fills in. At 1440 it went from
    0.0023 to 0.0001.
  - If an older cached `evidence.html` meets the new script, the script falls back to drawing into `#timeline`.
- **File reading** (`readText` in `ui/verify-page.js`), used by the single check, the batch and the track append.
  - By magic number: zip (`PK\x03\x04` / `PK\x05\x06`: xlsx/ods/zip), OLE2 (`.xls`), `%PDF`, PNG/JPEG/GIF.
  - FF FE / FE FF byte-order marks give UTF-16LE/BE. Without one, UTF-16 is recognised when more than 30% of the
    first 4 KB are zero bytes at odd (LE) or even (BE) positions and under 2% at the other. Any other zero byte
    means a binary file.
  - Otherwise strict UTF-8, falling back to `windows-1252`. A leading `<!doctype|html|?xml|head|body|table` means a
    web page or XML file.
  - Chrome's `Blob.text()` already honoured UTF-16 byte-order marks. It did not read UTF-16 without one (zero bytes
    between letters) or Windows-1252 (a "�").
  - The old messages, checked against last night's build:
    - xlsx, xls and htm got "Need a header row and at least two rows of data";
    - PDF and PNG got "Need at least two columns";
    - random bytes got `Row 2: "<garbage>" is not a date`;
    - in a batch, an unreadable file became a failing row of its own;
    - a Windows-1252 batch file showed "Stratégie €" as "Strat�gie �".
- **`splitBatchCsv`** (`verify.js`, the Screening batch, not the trading algorithm): an id column whose first 200
  values are more than half numbers (a trailing `%` is allowed) is returns, so the file is not split. Before, a
  `date,strategy,benchmark` file (the documented single-strategy format) became one "strategy" per distinct return,
  capped at 200.
- **Labels.** 9–10.5 px raised to 11 px:
  - `.mx-hv-ring small` (now at `bottom: 18px`), `.mx-hv .sim`, `.mx-hv-stats dt`, `.mx-hv-tabs button` (≤ 760 px)
    and `.mx-cb small` (it inherited `smaller`);
  - `.mx-cmp .cap`, `.mx-conv .cv-h`/`figcaption`/`.cv-a span`, `.mx-zero span`, `.mx-chart-cap` and `.tl-key`;
  - `.sim`, `code` and `.q-off code` became `max(11px, …em)`.

  No overflow from 360 to 1440 px. Still under 11 px:
  - icons and art: `.i-tip` glyphs, sort arrows, decorative art (`.mx-glyph`, `.slab`, `.file-h`);
  - the Backtest empty-state ghost labels;
  - SVG chart text at 8.5–10 px (`#chartSvg .ct3`/`.wpn`, `#dialSvg .dn`, `.growth .g-ax`/`.g-lbl`,
    `.mx-luck-curve .ax`, `.mx-zoo-ax i`). These need a pass of their own.
- **Reduce motion.** `ui/verify-page.js` had its own `reduced()` that checked the media query only, so with the calm
  switch on, the cloud loop kept turning (canvas hash changed in 700 ms). It now uses `reduced` from `fmt.js`, which
  checks the media query or `.calm`, and so does Backtest's scroll to results.
- **Tests.** A new block in `test/ui_pages.py`, and a unit test in `test/verify.test.js` that fails on the old
  splitter.
  - On the old code the browser block fails 25 checks.
  - Two checks pass there: Chrome already read UTF-16 that has a byte-order mark, and the Escape check passes only
    because an earlier failure left the menu shut. The first probe showed Escape did not close it.
- **Still open:**
  - the Alpaca secrets for the paper record (see 2026-12-10);
  - the header data chip widening as it fills in (0.0006);
  - chart axis text under 11 px.

## 2026-12-12 (night): reading by touch, tap areas, line length

- Audit at 1440×900, 1024×768, 768×1024 and 390×844 (phone: touch, `pointer: coarse`): no console errors, no sideways
  scroll, no broken links. One 0.015 shift at load on the home page at 1440 did not reproduce (0 in nine fresh
  contexts, three cold browsers, and with the fonts held back 700 ms: ≤ 0.007 on every page), so nothing was changed.
- Touch readouts: `scrub(el, show, clear)` and `touchFirst()` in `ui/fmt.js`. A mouse or pen reads on move and clears
  on leave. A finger reads on a tap or a sideways slide and the reading is kept after the finger lifts (one at a time,
  module-level `kept`). `pointercancel` (the browser took a vertical swipe as a scroll) clears this chart and restores
  the kept reading. A touch `pointerup` outside every `[data-scrub]` clears it (one capture listener, added once).
  `[data-scrub], #cloud { touch-action: pan-y pinch-zoom }`.
  - Before: Backtest's `tsChart` svg had no touch-action, so a slide got `pointercancel` after two moves and showed
    nothing; Screening's `.growth svg` read while sliding but `pointerleave` cleared it on lift.
  - Both use `scrub` now. Their hints, Evidence's "Click a bar" and the batch table's "Click a column" read "Tap"
    when `(hover: none) and (pointer: coarse)`.
- Outcome cloud: `pointerdown` set `cloud.drag`, and only `pointerup` cleared it. After a `pointercancel`, `loop()`
  skipped the auto-rotation forever. `pointercancel` now ends the drag too.
- Tap areas, `(pointer: coarse)` only and layout-neutral:
  - `.cardtable td:first-child > a[href]::after` covers its cell (the td is `position: relative`; Screening's batch
    table has no links there, so its sticky first column is untouched).
  - In Overview's stacked `#glance` (container ≤ 650 px), the `::after` covers the whole `tr`, and the badge cell is
    `z-index: 1`, so its tip still opens on a tap.
  - `.mx-link`, `.mx-legal a`, `.mx-mail a` and `.ev-go a` (new class on the cross-market detail's links) reach
    12 px above and below.
  - `.meta .chk` is 40 px tall, with a 20 px box.
  - Probe at 390 and 768: no extended area covers another control's corners or centre.
- Evidence section bar: the links moved into `.ev-toc-in` (the scroller). The nav keeps its border and shadow, which a
  mask on it would have cut. `.more-l`/`.more-r` mask the side with more, set on scroll/resize/fonts.ready.
  - `mark(id)` now does both the marking and the centring. The centring is measured with `getBoundingClientRect`,
    because `offsetLeft` is now relative to the nav. The bottom-of-page rule calls it too: before, it marked "Paper
    record" without scrolling the bar. It scrolls with `reduced()` (the media query or the calm switch); before, it
    checked the media query only, so with the switch on it still slid (185 px in the test).
- Line length: in Geist, 1ch (the width of a "0") ≈ 1.4 average characters, so the `100ch` cap from 2026-12-07 gave
  116–142 characters a line on Evidence and Overview notes. Now `main .small-note, main .notice > p, .doc p` are capped
  at `72ch` (≈ 100 characters), and so are the two inline `90ch` notes on Screening (125 characters).
- Test: one block in `test/ui_pages.py`. It drives touch through CDP `Input.dispatchTouchEvent`, because Playwright's
  tap cannot slide. On the old code every behaviour check fails:
  - no date after a slide;
  - the Screening reading is cleared on lift;
  - the cloud is frozen after a swipe;
  - the checkbox is 13 px;
  - every tap-area point misses;
  - notes run to 142/127/125/111 characters a line.
- Still open: the Alpaca secrets for the paper record (see 2026-12-10).

## 2026-12-11 (night): touch screens

- Audit at 1440×900, 1024×768, 768×1024 and 390×844 (phone emulation: touch, `pointer: coarse`), scrolling in
  viewport steps. There were no console errors, no sideways scroll, no broken links, and keyboard focus was never
  hidden under the header once smooth scrolling settled. Layout shift on the home page: 0.0012 at 1440, 0.19 at 390.
- The 390 shift came from the arrival light (2026-12-10). `tilt()` returns early unless `(pointer: fine)`, so the
  JS-built `.mx-case` cards never get `.t3d`, while `revealIn` still calls `rimRun` on them. The light's styles were
  scoped to `.t3d >`, so its two `<i>` layers fell back to `.mx-case > * { position: relative }`: two flex items in a
  column with a 10 px gap, so the card grew 20 px for about 1.1 s. Their 340 and 600 px gradient discs were not
  clipped either. The fix scopes the rules to `:is(.t3d, .mx-case) >` and sets `.mx-case { position: relative }`.
  Shift at 390 is now 0.
- `#howPick` at ≤520 px is a 2×2 grid with the SIMULATED label across the top, so the row no longer scrolls with a
  hidden scroll bar; buttons are 36 px.
- Screening: the seven `label[title]` fields are now `.fld` wrappers (`label[for]`, `button.i-tip[data-tip]`, input
  with an id), using the shared `tips()` bubble. The input's accessible name stays the label text; `FormData` and
  `fillMetaForm` read by name, so the script is unchanged.
- `#dataChip` is a `button[data-tip]`, and `fillStatus` sets its `aria-label` ("Live prices off" or "Market data
  <provider>"), because at ≤520 px only the dot renders. The tip uses the site's own sentence, not `ms.reason` (the
  API's note names `.env`). `api/` is unchanged.
- Test: one phone block in `test/ui_pages.py`. It checks each card's `offsetHeight` sampled every 50 ms through the
  light, the light's layers are absolute, the layout shift while the cards arrive is under 0.005, all four samples
  are inside the picker and at least 32 px tall, no `.meta [title]`, 7 field tips, and the field's name is exact.
  It also taps a field's "i" and the chip and checks both bubbles. On the old code it fails at the first check
  (heights 364 → 384).
- Still open: the Alpaca secrets for the paper record (see 2026-12-10).

## 2026-12-10 (evening): equal rule weights (A-005), cards on a spring, dependable page fades

- A-005 (rule weights) was pre-registered in `docs/research/EXPERIMENTS.md` (commit `58ddbd9`) before any run, then
  run once on real Tiingo data: 25 funds, 1996-02-27 → 2023-12-29, 21 calendars. `quant31.js` has a new
  `weights: 'equal'` mode: 1/k for the k rules with a forecast at each refit, and the FDM from the champion's formula
  (`fdmOf` on the year's rule-return correlations) applied to those weights. The default stays `'mv'`; pins unchanged.
  - Result: mean Sharpe 0.53 → 0.60 (+0.07; −0.05..+0.20 by calendar, better on 14 of 21); worst drawdown 17.6% →
    16.5%; turnover 3.71× → 3.12× (−16%); real execution at 20 bps 0.43 → 0.51.
  - Diagnostics over 6,101 refits: the fitted weights use 5.1 of 10 rules, the top weight is 43%, 22% moves per
    refit, and the 5-day reversal rule averages 20% (used at 68% of refits).
  - E1, E2, E4 and E5 met; E3 missed on the upside. D1–D3 held, so `equal-rules` is registered (`scripts/_books.mjs`,
    `ui/catalog.js`, pin `09e5e916ecb93a99`). ALGORITHM (23 books, 17 challengers), README and ROADMAP updated; equal
    weights with half-way trading are not tested and need their own pre-registration.
  - Command: `npm run rule-weights [-- --write | -- --dry-run]`.
- Cards: `ui/spring.js` (new) is a damped spring stepped in real time (sub-steps ≤ 8 ms, frame dt capped at 64 ms).
  The card tilt (`tilt()` in `ui/shell.js`) and the logbook plates (`ui/eras.js`) use it instead of `cur += d · 0.18`
  per frame. Feel: lean x/y w 20, z 0.85 (no overshoot); lift and press w 20, z 0.62 (about 7% overshoot).
  - Measured in Chrome, lift to 90%: 112 ms at 60 Hz and 111 ms under a fake 144 Hz rAF (old: 293 and 102).
  - Rest after the pointer leaves: 531 and 518 ms (old: 598 and 266).
- Pressing a control inside a card (`input, select, textarea, button, a, label, canvas, [role=slider],
  [contenteditable]`) sets `held`: no press, and pointermove/pointerleave are ignored until a window `pointerup` or
  `pointercancel`, which returns the card to rest if the pointer ended outside it. Before, dragging a slider leaned the
  card and scaled it to 0.985.
- Depth: while tilting, the card's children get `translate: 0 0 calc(var(--lift) · 12px)`, and `h3`, `.catch-title`
  and `.v` get 24px (the card has `transform-style: preserve-3d`). Keyboard: a card matching
  `:is(:focus-visible, :has(:focus-visible))` that is not tilting lights its `::after` rim (opacity 0.6) and raises
  its shadow.
- Arrival light (`rimRun()`/`rimFrame()` in `ui/landing.js`, `.rim-run`/`.rim-glow` in `verify.css`):
  - When a `.mx-f` or `.mx-case` card is revealed, two `<i><b>` layers are added 380 ms after its reveal delay and
    removed after 1,250 ms.
  - Each frame sets only the `b`'s `transform`, a point along the perimeter by arc length, eased in and out, and the
    layers' `opacity`. One rAF loop serves every card; a tilt or the calm setting ends a run.
  - A first version moved gradients through custom properties on pseudo-elements. That repainted card-sized layers
    every frame: feature cards at a 4× throttle fell from 21.3 to 13.6 fps.
  - The layer version: main-thread busy share, unthrottled, 21–23% old vs 19–21% new. Phone at 4×, medians 28.3 →
    26.7 fps (feature cards) and 32.8 → 29.5 (case cards), within run-to-run spread.
  - Both layers clip to the card (`overflow: hidden`); page width is unchanged during a run at 390 and 1440.
- Tests (`test/ui_pages.py`):
  - the arrival adds layers that move (≥ 10 distinct positions) and are all removed, and never runs with reduced
    motion or the Reduce motion switch;
  - while a card is pointed at, its h3's z > its text's z > 0;
  - pressing and dragging `#cTarget` leaves the card's transform unchanged while the value moves, and the card
    follows the pointer after release;
  - Tab into the card gives its `::after` opacity > 0.3 with no lean;
  - the lift (90%) and rest times under a fake 144 Hz rAF are 0.7–1.4× those at 60 Hz;
  - a logbook plate lifts, then returns to `transform: ''`.

  Against the old site the arrival, depth, slider, focus and timing checks fail.
- Page fade (`@view-transition`): `test/ui_pages.py`'s fade check failed now and then ("cut"), and once the run's
  page errors held `InvalidStateError: Transition was aborted because of invalid state. ViewTransition opt-in
  disabled`. Cause, from Chromium's source (`view_transition_supplement.cc`): the new document computes its opt-in in
  `WillInsertBody()` (an active-style update when the parser inserts `<body>`), and `pagereveal` resolves the inbound
  transition with that value. The value is refreshed only by a later active-style update. `verify.css` loads
  asynchronously, so when no style update happened between the sheet loading and the first frame, the opt-in read
  "disabled". That happens when the page's module, which usually forces a style update, arrives after the first frame.
  The rejection came before shell.js had registered its quieting handler, so it reached the console.
  - Reproduced deterministically by delaying `/ui/overview.js` 1.5 s: 0 of 4 navigations faded, each with that error;
    4 of 4 without the delay.
  - Fix: `ui/early.js`, a classic script right after the stylesheet link on all ten pages. A classic script waits
    for the style sheets above it, so `verify.css` is active when `<body>` is inserted. It also applies the stored
    `calm`/`dense` classes before the first frame, and holds the transition handlers `quietTransitions()` had in
    shell.js (removed there). With the delay, 4 of 4 fade.
  - Tests: with `overview.js` delayed 1.2 s the navigation still fades; with the calm setting and `landing.js`
    blocked, `html.calm` is set and `.rv` is shown at opacity 1. The fade check's message now says whether the old
    page started a fade.
  - The page suite also closes each page when its block ends; four pages used to stay open, some animating.
- Still open: the paper record is stuck at 2026-12-03 until the Alpaca secrets are renewed, so `equal-rules` and
  `partial-trade` have no forward days yet.

## 2026-12-10 (day): home page cost, steady speeds, quiet live regions, exposure bars

- Method: Chrome CPU profile (CDP `Profiler`) with the part on screen for 4 s, main-thread busy share; 4× CPU throttle
  for a phone (390px, DPR 2). The app pages idle at ~1%; the home page did not. At 4× the film and the hero saturate
  the thread, so the frame rate of the whole page (an idle rAF counter) is the comparable figure there.
- Film (`film()` in `ui/landing.js`): stroking the 39 grey walks every frame was the cost (busy 86% unthrottled at
  390/DPR 2; 29% with them removed; the glow's `shadowBlur` and the DOM writes were ~5% each). They are now stroked
  once into a layer canvas at the canvas's device size (redrawn when that changes) and copied each frame with
  `drawImage` up to `ceil(X(now) · dpr)`. Source-over is associative, so the copy equals stroking them directly; a
  pixel diff of days 100, 200 and 259 at 390 and 1440 differs only at the clip edge (19 pixels). Busy 86% → 26%;
  page frame rate at 4× with the film on screen 16 → 54 fps. Scrubber/output/`aria-valuetext` are written only when
  the day changes.
- Hero field (`field()`): one `rgba()` string per character per frame (build + parse). Now 16 shades: characters are
  bucketed by glow level, each bucket sets `fillStyle` once and each character sets `globalAlpha`. Identical picture
  (max channel difference 5 under a seeded `Math.random`). Busy 34% → 30% (phone), 47% → 39% (1440). Tried and not
  adopted: copying each glyph from a pre-drawn sheet with `drawImage` (canvas or `ImageBitmap` source); in this software
  raster it was 2.5× slower than `fillText` (5.6 vs 2.2 ms a frame for 800 glyphs), and there is no GPU here to show
  it pays off elsewhere.
- Frame-rate independence: the film (1.3 days), marquee (0.4 px, and its 0.12 ease), the field (`t`, and ≥28 ms between
  draws instead of every other frame) and Screening's cloud (0.0035 rad) scale their step by `dt / 16.67 ms`, capped
  at 4 frames, with the clock reset when a loop restarts. Under a fake 144 Hz `requestAnimationFrame` the old film ran
  183 days/s and the marquee 59 px/s; now 78 and 24.
- Live regions: `#filmDay` (an `<output>`, so implicitly `role=status`) got a new text every frame. It and the slider
  readouts (`#cTargetOut`, `#cLossOut`, `#luckNOut`, which repeat the slider's own value) are `aria-live="off"`;
  `#speed` (a 700 ms tween, ~43 writes a run) is no longer live. The demo cards' polite regions (`#topList`,
  `#repJson`, `#chalBars`, `#chain`) start `off` (marked `data-speak`) and turn `polite` on the first `pointerdown`,
  `keydown` or `input` inside their `.mx-f` card, so the scroll-triggered auto-runs are silent. Scroll-through
  without input: 59 live mutations → 0.
- Overview exposure rows: class `hb pair` (was an inline `grid-template-columns: 150px 1fr 110px`); at ≤560px the
  track moves to a second grid row spanning the card (40px → 324px at 390).
- Tests (`test/ui_pages.py`): with a fake 144 Hz rAF, the film advances 40–110 days/s and the marquee 12–34 px/s; at
  day 100 the film has its walks before "now" and nothing between "now" and the pick; scrolling the whole home page
  changes no live region, and a pressed "Run" is announced; the hero canvas has lit pixels; on a phone the exposure
  tracks are ≥200px. Run against the old site, the new checks fail (410 film-counter and 110 timer announcements).
- Still open: the paper record is stuck at 2026-12-03 until the Alpaca secrets are renewed.

## 2026-12-10 (night): nightly polish (explanations, names, headings, fields)

- Audit at 1440, 1024, 768 and 390 px of every page: no console errors, no horizontal overflow, layout shift at most
  0.01. A second probe (tap targets, text cut off by its box, focus rings, headings ending on a lone word, field text
  size) found the defects fixed here.
- Explanations (`[data-tip]`): the bubble was a `::after` of its element, so any clipping ancestor cut it. Overview's
  `.metrics` grid has `overflow: hidden` (for its rounded 1px-gap grid), which hid the top row's bubbles (all eight at
  ≥1380px); `.tablewrap` clipped badge reasons on Evidence; on a 390px phone a centred 302px bubble ran 81px off the
  right edge. `tips()` in `ui/shell.js` now shows one `#tipbox` (`position: fixed`, `role="tooltip"`) placed in the
  viewport, below the header, above its element when there is room. Mouse: hover; keyboard: `:focus-visible` focus;
  touch: a tap toggles, a tap elsewhere or a scroll closes; Escape closes. While open it is the element's
  `aria-describedby`, unless the element's `aria-label` already contains the text. `html.tipjs` turns the CSS
  bubble off; without the script the old bubble remains. The `.i-tip` hit area is 24px (32px on coarse pointers).
- `.hb .lbl` (bar-chart names) wraps to two lines instead of an ellipsis. Headings `h1`–`h4` use
  `text-wrap-style: balance` (the longhand, so `white-space: nowrap` elsewhere still holds); `#heroTitle` keeps its
  set breaks. Fields use 16px text at ≤760px or on coarse pointers (iOS zooms into fields under 16px). The backtest
  placeholder's ghost chart is 160px tall at ≤640px so its labels stay inside the card.
- Test: `test/ui_pages.py` checks the bubble on hover (wholly on screen, closes on leave), a badge's description, a
  phone tap (inside the screen, closed by a tap elsewhere), no cut bar-chart names, no lone-word headings and no field
  under 16px on Screening, Evidence and Backtest on a phone.
- Seen once locally: the page-fade check (`window.__vt`) reported a cut instead of a fade in one full `ui_pages` run
  and passed on every rerun. Not explained; a likely cause is Chrome dropping a cross-document fade when the next page
  is slow to show. Watch it in CI.
- Still open: the paper record is stuck at 2026-12-03 until the Alpaca secrets are renewed.

## 2026-12-10: turnover control (A-004, `partial-trade`) and animations

- Engine (`portfolio-trend.js`): option `tradeRate` (off by default; the pin test is unchanged). Each trade moves a
  holding `tradeRate` of the way to its target; the trade/no-trade decision still uses the whole gap and the 2% buffer,
  a zero target still closes in full, and no trade ends above the 25% cap. Tests: off changes nothing, half-way
  arithmetic, full exits, caps with drift and lag, no look-ahead, trades add up to `turnoverPerYear`.
- A-004 (REAL DATA, Tiingo, 25 funds, 1996-02-27 to 2023-12-29, 21 calendars, one try): pre-registered in `33ae3d3`,
  then run once with `npm run turnover -- --write`, which saves `research/turnover.json`. 21-calendar means, as
  tested at 5 bps: turnover 3.7× → 2.3× a year (−38%); Sharpe 0.53 → 0.57 (higher on all 21 calendars, +0.02 to
  +0.07); worst drawdown 17.6% → 16.3%; volatility 6.8% → 6.0%; return 3.4% → 3.3%. With real execution at 20 bps:
  0.43 → 0.50. E1, E3, E4, E5 met; E2 missed on the upside. D1–D3 held, so `partial-trade` (the champion with
  `tradeRate: 0.5`) is registered: `scripts/_books.mjs`, `ui/catalog.js`, pinned in `test/champion-pin.test.js`. It
  books from the next booking day. Training-era evidence only; nothing here is a holdout claim.
- Site motion (`ui/shell.js`, `verify.css`):
  - Chart entrances: a chart drawn with `data-anim` holds its marks (`ch-line`, `ch-area`, `ch-bar`, `ch-dot`,
    `ch-slide`, `ch-seg`, `ch-label`) until it is in view, then plays once (`data-anim` "" → "play" → "done").
    Only with `html.anim` (set by the script), motion allowed, calm off and on screen; print and reduced motion show
    the finished chart. `animAttr(prev)` in `ui/render.js` keeps a redrawn chart still. Tagged: `hbars`, `lineSvg`,
    the Evidence timeline, zoo and shortcuts charts, the backtest charts, Overview's donut and exposure bars, and the
    screening growth and tracking charts.
  - Page transitions: `@view-transition` (motion allowed only); `main` fades up 8px, the header holds still. `main`
    is named only under `:active-view-transition`: a permanent name made it a stacking context (a z-index inside it
    could no longer rise above the header). `pageswap`/`pagereveal` skip the fade under calm. When the browser drops a
    fade (a key pressed before the new page's first frame, seen under CPU load), the rejection it raises is kept out
    of the console.
  - Off-screen loops: `main section` and `footer` get `data-off` outside the viewport (+120px), which pauses every CSS
    animation inside. The live dot's pulse is a transform/opacity ring instead of a box-shadow.
  - `ui/landing.js` parses each sample once (it parsed the overfit sample twice in the frame "How it works" ran in).
- Tests: `test/ui_pages.py` checks a below-the-fold chart waits, plays and ends as drawn, a resize redraw stays still,
  the page fade happens with motion and is a cut with reduced motion or calm, nothing is held back in either, and the
  home page's rose pauses off screen.
- Still open: the paper record is stuck at 2026-12-03. The Alpaca secrets are rejected with a 401 and need renewing;
  `partial-trade` starts booking when they are.

## 2026-12-09 (later): backtest shortcuts measured, paper costs, health checks

- Engine (`portfolio-trend.js`): options `drift` and `lag`, both off by default, so the pin test is unchanged.
  `trendPortfolio` and `tranchedPortfolio` return `trades` ([{ t, d: { sym: change } }]); their total over the years
  equals `turnoverPerYear`. Tests: accounting adds up with drift, no look-ahead with drift or lag, and the trades match
  the weight changes.
- A-003 (REAL DATA, Tiingo, 25 funds, 1996-02-27 to 2023-12-29, 21 calendars): pre-registered in `14c20b9`, then run
  once with `npm run shortcuts -- --write`, which saves `research/shortcuts.json`. Mean Sharpe:
  - as tested: 0.53;
  - real holdings plus next-day trading: 0.52 (−0.02; −0.07 to +0.02 by calendar);
  - the same at 20 bps: 0.43;
  - the same with T-bills on cash: 0.54.

  E1–E4 were met. No ablation book was added (the rule was a gap of more than 0.08), and no challenger was designed
  from the result (A-002's commitment).
- Paper record: `paper-book.js` (`bookDay`, accounting `book-2`) charges 5 bps per unit traded. `scripts/paper.mjs`
  uses it and stamps `costsFrom` on the record at its next booking. The fix came before any return day was booked.
  Test: `test/paper-book.test.js` replays the engine through `bookDay` and matches its curve within 1e-4.
- Health checks: `health.js` (`health-1`) takes its bands from A-003's as-tested run (calendar 0), and
  `test/health.test.js` ties them to `research/shortcuts.json`. `npm run paper -- --check` prints them.
- Site:
  - Evidence: a `#shortcuts` section (dot-and-range chart and a table) and a `#health` card in the paper section.
  - Overview glance: two new rows.
  - Backtest: an Execution select (`exec=real` sets drift and lag 1), and the rebalance history is built from
    `res.trades`.
  - `server.js` serves `research/shortcuts.json`.

  Audited at 1440 and 390 px: no overflow and no console errors. The glance table's longest result was shortened, so
  the table no longer runs 8px past its card at 1440.
- Tests: `test/ui_pages.py` checks the shortcuts table, the chart label, the health titles, the TOC link, a real-execution backtest
  and the phone chart's scale.
- Still open: the paper record is stuck at 2026-12-03. The Alpaca secrets are rejected with a 401 and need renewing.

## 2026-12-09: nightly polish (Overview load, FAQ)

- Audit at 1440, 1024, 768 and 390 px: no console errors or horizontal overflow; the only flagged item was Overview at
  768px (0.053, up from 0.03 as the unbooked gap grows). Fixed by holding the sections after `#perfSec` hidden
  (`.page.waiting`) until the record has rendered; `ui/overview.js` removes the class, with a 4s timer and a CSS
  animation as fallbacks. Now 0.0006.
- FAQ: question ids `q1`–`q5` describe their buttons; the button's hit area covers the whole question row; on phones
  (≤600px) the label is screen-reader only and a round sign remains. Closing section padding on phones 128/140px.
- Test: `test/ui_pages.py` checks Overview layout shift at 768px, the FAQ row on a phone, tapping a question, and the
  space before the close.
- Still open: the paper record is stuck at 2026-12-03 until the Alpaca secrets are renewed.

## 2026-12-08: nightly polish (layout shift)

- Audit at 1440, 1024, 768 and 390 px of every page: no console errors, no horizontal overflow. Fixed the layout
  shifts found: certificate page (0.22 at 768px, now ~0), home page on a phone (0.09, now 0.01). Causes: the
  certificate replacing a one-line placeholder; scrambled headings wrapping (Chrome stops kerning at each overlay
  glyph, so `scramble()` in `ui/landing.js` now keeps the measured line breaks while fonts are loaded); the challenge
  chart built only on view; the top-five list's reserved height not counting its summary; the setup terminal growing
  past its 196px floor when the clone URL wraps (`fitTerm`).
- Test: `test/ui_pages.py` checks each of these on a phone and the certificate footer at 1440px.
- Left: Overview at 768px still shifts 0.03 on load when its "record is behind" notice and paper note arrive after
  the first paint (below the 0.1 "good" mark).

## 2026-12-07 (evening): the paper record's data window fixed; honest status on the site

- `npm run paper` and `--retrain` now fetch from a fixed date stored in the record as `dataFrom` (default: ten years
  before the record started, i.e. the window its first day used), via `fetchDailySince` in `scripts/_data.mjs`. Same
  Alpaca request as before apart from the start, so today's data and weights are unchanged; no booking was run here
  (no Alpaca keys in this environment). Test: `test/data-since.test.js`.
- Overview and Evidence show "The record is behind" when closed trading days are unbooked (`missedSessions` in
  `calendar.js`, holidays and a five-hour grace after the close). Currently 1 day behind (4 Dec), growing until the
  Alpaca secrets are renewed.
- Catalog: champion construction text corrected (funds are clustered, rules are mean-variance weighted); formulas
  removed from the Kalman, xs-tilt, es-overlay and regime pages, with a test; tilt description corrected.
- `test/calendar.test.js`: NYSE rules reproduce the official 2025–2027 table; missedSessions cases.
- ROADMAP and LITERATURE updated. Candidates for a later session (not designed here, per A-002's decision): an overlay
  that only scales down; a tranched slow-only.

## 2026-12-07: calendar luck, a tranched challenger, the promotion rule, and the algorithm documented

- Research now runs under [RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md): every real-data study is pre-registered in
  [research/EXPERIMENTS.md](research/EXPERIMENTS.md) and committed before it runs. Training era only (to 2023-12-31).
- A-001 (REAL DATA, Tiingo, 25 funds, 1996-02-26 to 2023-12-29): the champion on its 21 possible rebalance calendars
  ranges 0.43–0.60 Sharpe and 13.5–22.7% worst drawdown; its own calendar is average on Sharpe (0.55 vs median 0.54)
  and lucky on drawdown (15.6% vs median 17.1%). Tranched into 4 calendars: Sharpe 0.54, worst drawdown 14.8%, same
  turnover. All five expectations met. New late book `tranched` (engine options `phase` and `tranches`, off by default).
- A-002 (REAL DATA, same funds, 1996-03-13 to 2023-12-29, every version as 4 tranches, 18 tries vs equal weight): all
  three expectations met. Champion 0.54 (its 4 calendars 0.43–0.56); 13 of the 16 other versions within ±0.05;
  slow-only 0.63 (+0.09; worst calendar 0.59 above the champion's best 0.56); no-overlay 0.57 with 9.9% worst
  drawdown vs 14.8%; core-satellite 0.66 vs equal weight 0.65; aggressive 0.31. All "Likely overfit" except
  core-satellite ("Underperforming"). Diagnostic only: nothing added, changed or dropped. Next look: the forward
  record, in particular slow-only and no-overlay against the champion.
- Promotion rule `promote-1` declared in `promotion.js` before the record had any forward day: yearly review (every 252
  booked days), paired bootstrap of the Sharpe difference with Holm across candidates and α halving per review
  (2.5%, 1.25%, …), at most 5 points more drawdown, no "Data problem"/"Likely overfit" verdict. It recommends; a person
  decides. `npm run paper -- --promote`. The Evidence page explains it in plain words.
- `test/champion-pin.test.js` pins the output of the champion and all 17 other trend books on synthetic prices. The 17
  that existed before today give the same fingerprints on the 2026-12-06 code (fa52ce9): the champion is unchanged.
- Docs: new [ALGORITHM.md](ALGORITHM.md) (exact rules, settings, every book, all evidence, limitations); docs index
  regrouped; SETUP.md refreshed.
- Found: the paper record fetched a rolling ten-year window, so from about late 2028 its data start, and with it every
  book's rebalance calendar, would have slid daily. Fixed the same evening (see above).
- Blocked: the paper record has one entry (2026-12-03). The Action's Alpaca keys are rejected; the owner needs to
  regenerate them on alpaca.markets and update the `ALPACA_KEY_ID` and `ALPACA_SECRET_KEY` repository secrets.
- Running scripts in a proxied sandbox needs `NODE_USE_ENV_PROXY=1` (Node's fetch ignores `HTTPS_PROXY` otherwise).

## 2026-12-05: first real-data look at every version (training era only), public site

- Site: deployed on Vercel (project `compass-trading`, team UPREP Hacks), public. Engraved verdict dial, zoo chart,
  comparison bars (see CHANGELOG). Champion and `research/` unchanged.
- New `npm run explore`: every trend version on the research universe with Tiingo prices, cut off at 2023-12-31 so
  the champion's holdout years are never touched; each version judged as one of 17 tries vs equal weight. Writes
  nothing. Tiingo's free plan allows about 50 symbols an hour, so one run per hour.
- Result (REAL DATA, 1996-01-26 to 2023-12-29, 25 funds): champion Sharpe 0.56, 3.4%/yr, worst drop 15.6%; equal
  weight 0.65, 9.1%/yr, 40.2%. core-satellite 0.67, 7.3%/yr, 32.9%. Every other version within about ±0.1 of the
  champion (noise); all "likely overfit" against equal weight after counting 17 tries.
- Diagnostics on core-satellite (training era, nothing chosen from them):
  - Plateau, not a spike: core share 0.25 / 0.4 / 0.5 / 0.6 / 0.75 gives Sharpe 0.69 / 0.68 / 0.67 / 0.67 / 0.65.
    The 0.5 pre-set stays; picking 0.25 after seeing this would be a fitted choice.
  - Split halves: 1996–2009 champion 0.67, core-satellite 0.62, equal weight 0.58; 2010–2023 champion 0.37,
    core-satellite 0.72, equal weight 0.73. So core-satellite behaves as a blend of the two, not as new skill.
- Reading: the trend book's edge has faded since 2010 (Sharpe 0.37, 1.9%/yr), in line with published work on
  weaker trend returns after 2009. The robust gain available from these settings is mixing in buy-and-hold, which
  core-satellite does; it is already pre-registered and is judged on the forward paper record only.
- Next: let the paper record judge core-satellite. Ideas tested here must be pre-registered before any one-shot run.

## 2026-12-04: core-and-satellite challenger, night-style site

- Site rebuilt in the night style (see CHANGELOG). Champion and research records unchanged.
- Algorithm: new option `core` in `portfolio-trend.js` (default off; the champion's output was checked
  byte-identical on synthetic data before and after). New late book `core-satellite`: 50% equal-weight
  buy-and-hold across live funds, 50% the champion, idle cash in T-bills (BIL). Why: the backcast showed crash protection but CAGR 3.7% vs
  7.5–9% for the benchmarks, with the book often partly in cash in calm uptrends (playbook 1.2, reason 1; 3.6
  option C). The 50% share was fixed in advance from the playbook, not fitted; no real-data run was made in this
  session (no keys), so there is no evidence for it yet. It joins the paper record on the next booking run and is
  judged only on later days, as one more try.

### Experiment: core and satellite
- Hypothesis: a buy-and-hold core collects premia the trend book misses in calm uptrends; the trend half keeps
  part of the crash protection. Expect a higher CAGR and a larger drawdown than the champion.
- Variants: one (core 0.5). Judged on: forward paper record, Sharpe and worst month, against 60/40 and equal weight.
- Simulated sanity check only (not evidence): gross stays within 0.5–1, the core is always held, no look-ahead.

## 2026-12-03 (afternoon): first real-data result and the paper record

- Founder ran `npm run portfolio` on real Alpaca data (12:28 PT). Training chose a 10% vol target with no
  cross-sectional tilt (5 variants logged). One-shot holdout: Sharpe 1.28, 10.1%/yr, 7.8% vol, 8.4% max drawdown,
  against 60/40 at 0.90 / 9.2% / 10.5%, equal weight 1.17 / 12.4% / 11.3%, SPY 0.81 / 13.1% / 18.7%. The aggressive
  setting reached 17.2%/yr with a 16.8% drawdown. Records committed from the founder's machine.
- That holdout is now used. No further tuning may be judged on it.
- `npm run paper`: forward, hash-chained paper record of the frozen configuration. `npm run sync` now keeps local
  research records when they have more entries than GitHub's.
- Later `npm run portfolio` runs save the bootstrap test of the lead over 60/40 and the holdout dates.

- Paper record upgraded before its first day: champion plus pre-registered challengers (XS tilt, 12% vol, no
  overlay, aggressive) and benchmarks (60/40, SPY); `--report` judges each with Compass Verify; the site shows the
  champion against 60/40. README now has screenshots; SECURITY.md and CHANGELOG.md added.

- Added challengers `slow-only` and `weekly` before the record's first day; `npm run robustness` (plateau check on
  training dates; never selects anything).

- Founder ran `npm run robustness` (real data, 15:57 PT): MIXED. 53% of 36 neighbours within 0.15 Sharpe; champion
  1.08 vs median 0.93; 42-day rebalancing consistently worse (0.49–0.83).
- Quarterly retrain loop: `npm run paper -- --retrain` and a quarterly schedule in the paper Action. Retrained
  configurations become new books judged only on later days; candidates logged as trials.

- `npm run data` (real, 17:07 PT): Alpaca free IEX daily history starts 2020-07-27 for 24 ETFs and 2018-11-01 for SPY
  (21% of SPY days missing before 2020); Alpaca vs Tiingo daily returns correlate 0.989–1.000. Backcast cut-off moved
  to 2018-11-01 before it was ever run.

- Backcast (real, founder's machine, ~17:14 PT): 1996–2018, Sharpe 0.60 vs 60/40 0.59 (p = 0.48), equal weight
  0.64, SPY 0.53; CAGR 3.7% vs 7.5–9.0%; max drawdown 15.6% vs 40–55%. Crash protection yes, risk-adjusted edge no.
  Realised vol 6.4% vs 10% target; idle cash earned 0%. Next challenger to consider: idle cash in T-bills.

- Cross-market check (real, founder's machine, 4 Dec ~08:48 PT): 25 never-used funds 1999–2026, 17 versions.
  Champion 0.52 vs equal weight 0.47 (DD 30% vs 52%); T-bill cash 0.57 best; no-overlay 0.56; carry 0.55; advanced 0.37;
  aggressive 0.28 (DD 77%). All 'Likely overfit' after 17 tries (haircut ≤ 0.38). One-shot; recorded.

- Platform redesign (4 Dec): eight pages on one design system (overview, markets/charts, strategy lab, backtest,
  evidence, mathematics, screening, landing), command palette, canvas chart engine, MathML equations. No new
  dependencies; champion and results unchanged.

**Next:** the founder adds the ALPACA_KEY_ID / ALPACA_SECRET_KEY repository secrets so the GitHub Action books
the record every weekday. After about
6–12 months, the forward record can be checked by Compass Verify itself.

## 2026-12-03: Compass Verify, portfolio and research pass

**State at stop:** `main` green: 85 unit tests, browser suites and the accessibility audit pass in CI.

**Completed**
- Repo cut down to Compass Verify (the checker), the algorithm, training scripts and startup docs.
- Website: night editorial redesign (black canvas, large type, hairline rules, drifting word band) and a 3D layer:
  a live probability-surface scene behind the hero (`ui/scene3d.js`, no libraries), pointer-driven 3D tilt on cards,
  perspective word band. Reduced-motion users get a still frame.
- Algorithm: `portfolio-trend.js`, a 25-ETF diversified trend portfolio (cluster weights, IDM with Schäfer–Strimmer
  correlation shrinkage, portfolio vol target, two-way risk overlay, optional cross-sectional momentum tilt, costs,
  caps, buffer). `npm run portfolio` trains on the first 70% of dates (4 trials counted) and judges once on the last 30%.
- Checker: Hansen's SPA test reported next to White's Reality Check.
- `docs/research/LITERATURE.md`: the papers behind Compass and what is used, optional or left out.
- README rewritten.

**Not done / needs the founder**
- Real-data runs (`npm run train-quant`, `npm run holdout`, `npm run portfolio`) need Alpaca keys on the founder's
  machine. Until then there is no real-data evidence for any of the algorithm changes.
- GitHub repo description and topics must be set by hand (the API returned 403).
- Buyer conversations; `[FOUNDER: ...]` gaps in the YC draft; lawyer questions.

**Next:** paste the real-data outputs; then decide on carry and value signals, which need yield or futures data.

## 2026-12-02 (evening): Quant v3 smoothing + super prompt

- Quant Ensemble v3: combined forecast smoothed (EWMA, `smooth` = 5 days) and sizing volatility blended
  (0.7·σ₃₆ + 0.3·σ₂₅₂). Demo turnover fell from 13× to 5.6× a year (principled change, not tuned on demo data).
  Test added: more smoothing → less turnover. 171 unit tests pass.
- `docs/SUPER_PROMPT.md` (since removed): a paced plan for one long Claude Code session (algorithm items A1–A6, terminal items
  T1–T5, rules, definition of done, hand-off). Start the next session with it.

## 2026-12-02 (later): Quant Ensemble v3

**State at stop:** `main` green: 171 unit tests; 20 of 21 browser suites (a11y in CI).

**Completed**
- `quant.js`: continuous forecasts (EWMAC ×4, breakout ×3, risk-adjusted momentum ×2, reversal, optional ML),
  expanding-window forecast scaling (|f| ≈ 10, cap ±20), monthly mean-variance rule weights with covariance shrunk
  50% to its diagonal and no negative weights, forecast diversification multiplier (cap 2.5), volatility-targeted
  long-only position.
- `targetBacktest` in `strategies.js`: target-weight execution at the next open with a buffer, costs on traded
  amounts, round-trip results, average position, turnover, rebalance count. Strategies with `target()` use it.
- `quantEnsemble` strategy, Strategy Lab rows for average position/turnover/rebalances and a position-size chart,
  registry entry, kept out of the counsel poll. Tests: `test/quant.test.js`, `test/ui_quant.py`.
- `/api/event` no longer rate-limits development traffic (tests were hitting 429s).

**Demo comparison (simulated, 8 symbols, 1,500 days; not evidence):** Sharpe buy-and-hold 0.52, Super v1 −0.17,
Super v2 0.18, Quant v3 0.23; max drawdown 56% / 53% / 33% / 36%; Quant v3 average position 31%, turnover 13×/yr.

**Next:** real-data comparison of v1/v2/v3 on the watchlist with the founder's keys; consider forecast smoothing if
real-data turnover is costly; short positions only with a separate decision (paper only).

## 2026-12-02: Terminal workspace engine and Super Ensemble v2

**State at stop:** `main` green: 166 unit tests; 19 of 20 browser suites (a11y runs in CI only).

**Completed**
- `layout.js` workspace engine (presets, 1–9 panels, spans, swap/add/remove/change, saved workspaces) wired into
  Terminal mode: layout and row-height pickers, panel header tools, drag-to-swap, keyboard (Alt+←/→, Alt+Shift+←/→,
  Alt+Shift+W/H), saved layouts that persist, new "Evidence Lab" built-in workspace. EVID, EXP, INV and SYS now load
  into the focused panel in Terminal mode (modal elsewhere). Tests: `test/layout.test.js`, `test/ui_terminal.py`.
- `superAdaptive` strategy (Super Ensemble v2): walk-forward member reliability, regime-conditional, shrinkage,
  correlation discount, abstention; excluded from the counsel poll (meta-strategy); in the model registry.
  Tests: no look-ahead, uptrend/downtrend behaviour. Demo comparison (8 symbols, 1,500 days, simulated):
  buy-and-hold Sharpe 0.52, v1 −0.17, v2 0.18; v2 max drawdown 33% vs 53–56%. Not evidence; thresholds deliberately
  not tuned on demo data.

**Next:** run v1/v2 on real data with the founder's keys (`npm run train` + Strategy Lab watchlist run) and record
results in the research log; then decide whether v2 replaces v1 in the counsel.

## 2026-12-01 (night): "Do everything" pass

**State at stop:** `main` green: 160 unit tests pass; 18 of 19 browser suites pass (`ui_a11y` environment-blocked;
it now runs in GitHub Actions CI).

**Completed**
- **Point-in-time macro (B-34):** monthly FRED series (CPI, unemployment, fed funds) fetched as first releases
  (`output_type=4`) with publication dates; later revisions stored as new versions; `/api/macro?asOf=YYYY-MM-DD` gives
  the regime as it could have been known on that date (`api/macro.js`, `EventLog.keys`).
- **Model registry (B-35):** `registry.js` (pooled model, per-stock walk-forward model, counsel ensemble) with
  version, dataset version, window, hyperparameters, features, metrics, status, weaknesses; `npm run train` now
  appends to `models/history.json` (never overwrites). Shown in SYS.
- **Ensemble abstention:** `ensembleDecision()` in `counsel.js`: abstains on neutral scores, fewer than 3 factors,
  strong disagreement, or an unskilled ML model dominating; full attribution; plan size is zero when abstaining.
  Shown in the counsel view.
- **Research workspace:** `investigations.js` + **INV** panel: question, sources (http/https only), notes, calculation
  snapshots from the research log, conclusion that must state confidence and cite evidence; Markdown export.
- **Knowledge-graph seed:** `graph.js` from SEC submissions (company, securities, SIC industry, regions, former names,
  key filings) with per-edge provenance; `/api/filings` returns the fragment; **REL** panel merges current symbol +
  watchlist and shows same-industry / same-region companies with sources.
- **Polish:** home "Your research" card replaces missions and the practice card (Replay still one click); new title
  and description for quant coders (B-25, B-04); `privacy.html` and `terms.html` linked in the footer (B-14);
  GitHub Actions CI running unit and browser suites including accessibility (B-22); research-log JSON import with
  validation and de-duplication (B-16).

**Next task:** see IMPLEMENTATION_PLAN.md "What's next" column. Highest leverage without the founder: Probability of
Backtest Overfitting (CSCV) in the evidence report; quarterly XBRL; filing text retrieval with passage citations
(10-K risk factors).

**Still blocked on the founder:** keys for live data, Upstash, protected preview deployment approval, interviews,
ECC / Department of Internal Affairs links, any paid data, lawyer review before charging.

## 2026-12-01 (evening): Universal Intelligence directive, Phase 0–1 slice

**State at stop:** `main` green: 151 unit tests pass; 16 of 17 browser suites pass (`ui_a11y` cannot run in the
agent environment because `axe-core` is not installed and package installs are blocked; it is not a code failure).

**Completed this session**
- Resumed the paused work, fixed its last failing test, committed and pushed (`427ff98`): evidence report v2
  (weekly/monthly, minimum backtest length, holdout needed, factor-adjusted alpha, share links, research-log
  records) and the full product-metrics set.
- Phase 0: repository audit and capability matrix (`SYSTEM_AUDIT.md` (file no longer in the repo)); architecture mapping
  (`MASTER_ARCHITECTURE.md` (file no longer in the repo)); plan (`IMPLEMENTATION_PLAN.md` (file no longer in the repo));
  decisions (`TECHNICAL_DECISIONS.md` (file no longer in the repo)); limitations (`KNOWN_LIMITATIONS.md` (file no longer in the repo)).
- Phase 1 foundations, all connected to real data flows:
  - `ingestion/providers.js`: provider registry (Alpaca, SEC EDGAR, FRED, Anthropic, demo) with coverage, auth,
    rate limits, licence; `guarded()` health tracking, error classification and circuit breaker, wired into every
    outbound call (`api/_lib.js`, `api/fundamentals.js`, `api/filings.js`, `api/macro.js`, `api/ask.js`).
  - `ingestion/events.js`: standard event envelope (bitemporal timestamps, schema version, provenance), quality
    engine with configurable quarantine policy, idempotent versioned event log. Used by `/api/macro` for FRED.
  - `ingestion/ai.js`: task-based model policy (`AI_MODEL_<TASK>`), per-request token/latency/failure tracking,
    cost estimate when prices are configured. ASK now records usage and labels Data / Calculated / Model estimate /
    Interpretation.
  - `/api/system` + **SYS System monitor** panel: provider health, circuit state, latency, last error, the
    processing pipeline with honest built/partial status, this tab's cache and worker counters, AI usage (admin),
    and a **Founder metrics** tab (product dashboard from `/api/event`).
  - `audit.js`: Altman Z'' and Beneish M-score screens from SEC XBRL, shown in **FA** with inputs and a
    "not evidence of wrongdoing" note. New XBRL concepts added to `api/fundamentals.js`.
- Docs for the YC master prompt (document 7): `STARTUP_MASTER_PLAN.md` (file no longer in the repo),
  `INITIAL_MARKET_SELECTION.md` (file no longer in the repo), competitor profiles for Finviz, Bloomberg, Koyfin.

**Files changed:** `ingestion/*` (new), `api/system.js` (new), `audit.js` (new), `ui/system-view.js` (new),
`api/_lib.js`, `api/ask.js`, `api/fundamentals.js`, `api/filings.js`, `api/macro.js`, `fetchcache.js`, `ui/data.js`,
`ui/btworker.js`, `ui/nav.js`, `ui/panels/registry.js`, `ui/panels/market.js`, `core.js`, `server.js`, `styles.css`,
tests `test/system.test.js`, `test/audit.test.js`, `test/ui_system.py`, docs listed above.

**Tests executed:** `npm test` (151/151), `npm run test:ui` (16/17; a11y environment-blocked).

**Next task (in order, see IMPLEMENTATION_PLAN.md):**
1. Point-in-time FRED vintages (ALFRED `output_type=4`) so macro features have true first-release dates.
2. Model registry as a first-class module (the pooled ML model, its version, training window, features, metrics).
3. Ensemble abstention made explicit in the counsel output ("no reliable signal") with attribution record.
4. Research workspace ("investigations": question, sources, calculations, notes, conclusion) built on the research log.
5. Knowledge-graph seed limited to SEC-sourced relationships (company ↔ filings ↔ facts), with provenance.

**Blocked on the founder:** real API keys for live runs (Alpaca, FRED, Anthropic), Upstash for persistent metrics,
ECC and Department of Internal Affairs links, choice of any paid data (satellite, shipping, options), and whether
the platform breadth in this directive should change the quant-coder wedge decided on 2026-12-01.

## 2026-12-01 (afternoon): YC directive v3.0 and wedge decision

Analytics and feedback, startup docs, founder chose quant coders, EVID evidence report and CLI. See git history
`4e19113`, `ac487d6` and DECISIONS.md.

## 2026-12-02 (late): repaired main after PR #1

PR #1 (merged on GitHub) left main unable to run. Fixed while keeping its useful ideas:
- `api/ask.js` was cut off after `await r.json()` (no response, no catch, unbalanced braces). Restored the response and error handling.
- Replaced the `zod` schema (no dependency was installed and Compass has zero runtime deps) with an exported `validateAsk()` that applies the same rules.
- `error(...)` was called while imported as `logError`. Fixed.
- Logs and counters held raw IP addresses. They now use the hashed visitor id only.
- Disk counters wrote `ask-counts.json` into the working folder on every call, which breaks on Vercel. Now opt-in via `ASK_COUNTS_FILE`. Only allowed questions count toward the global cap.
- `utils/logger.js` now writes real one-line JSON, is off in production and under `node --test`, and can be redirected with `COMPASS_LOG_FILE` or turned off with `COMPASS_LOG=0`.
- `package.json` was emptied, and `.gitignore` was re-saved as UTF-16, so git stopped ignoring `.env*`. Both restored, and `logs/` and `ask-counts.json` are now ignored too.
- `backtest()` lost its `costPerSide`/`maxVolPct` definitions and the target-strategy routing. Restored, and spread plus impact cost inputs are now accepted.
- Results: `npm test` 185/185. Browser suites: 20/21, with `ui_a11y` needing axe-core, which this workspace couldn't install (CI does).

## 2026-12-02 (night): Quant League

The goal is for the algorithm to outperform established quant traders. To measure that honestly I added `league.js` and `npm run league`.
- **Setup:** Quant v3 against 10 published playbooks: Moskowitz-Ooi-Pedersen TSMOM, Faber, Turtles, George-Hwang 52-week high, golden cross, MACD, Wilder ADX, Keltner, Connors RSI-2 and Bollinger. Buy-and-hold is shown for context.
- **Method:** same bars and costs for all. Judged only on the last 30% of a common window. A paired stationary block bootstrap tests the Sharpe difference, with a Holm correction across the 10 rivals.
- **Demo result:** beats 0 of 10 with significance; ahead of 3 on mean holdout Sharpe. That's expected, since demo data is a random walk with drift, where whatever stays fully invested wins.
- **Rule:** no tuning on demo. The first real-data league run, with Alpaca keys set, is the baseline any algorithm change must beat. Count every variant tried, which feeds the Deflated Sharpe.

## 2026-12-02 (evening): ASK runs on Groq (free)

- New `ingestion/llm.js`: one adapter for Groq, Gemini, OpenRouter, Ollama (all OpenAI-style) and Anthropic.
  - Chosen with `AI_PROVIDER`; falls back to the next configured provider on 429, 5xx or network errors.
  - Keys go only in request headers, never into errors or logs.
- `api/ask.js` uses it. `/api/status` and `/api/system` report the active provider.
- Groq's default model is `openai/gpt-oss-120b` (override with `GROQ_MODEL`). Reasoning effort is low, with extra token room so the reasoning doesn't use up the answer.
- `.env.example`, SETUP and README updated. Tests: `test/llm.test.js` plus a Groq ASK test in `api.test.js` (193/193).
- Not yet tested against the live Groq API from this workspace, because outside network access is off here. The first real check happens on the founder's machine.

## 2026-12-03: built the super prompt's plan directly (Claude)

CHECKPOINT: done = items below; next = the founder runs the real-data training on their machine (this workspace has
no internet access), then buyer conversations.

- **Quant v3.1** (`quant31.js`, `quantEnsemble31`):
  - What's new: clustered and capped rule weights, rule costs, FDM from forecasts, a volatility floor, an optional
    long-bias floor and an optional forecast offset.
  - Tests: equivalence with v3, no look-ahead, caps, and mechanism tests on synthetic trends and random walks.
  - Registered as experimental; kept out of the counsel.
- **Compass Verify engine** (`verify.js`): verdicts, a documented skill score, data and look-ahead flags, PBO via
  CSCV (`stats.js pbo`), cost sensitivity, batch screening, public summary and badge.
- **Verify API** (`api/verify.js`): single and batch, API keys, rate limits, 2 MB bodies, HMAC-signed summary tokens
  for badges and cards, OpenAPI spec.
- **Forward tracking** (`track.js`): registration, an append-only hash chain, and a live-vs-expected band.
- **`/verify.html`:**
  - an outcome-cloud hero (3D projection on canvas, no libraries, paused off-screen, static under reduced motion);
  - check one, screen many (30 applicants in about 1 s), track forward, the API section;
  - runs in a worker. Browser test `ui_verify.py` runs with the CSP enforced.
- **Real-data training:** `npm run train-quant` (staged; training window only; trials counted), `npm run holdout`
  (one shot, recorded, refuses reruns), `npm run research` (dated report). `league` now loads `.env` and uses
  dividend-adjusted bars. Fixed universe in `research/universe.json` (25 ETFs).
- **Python client** (`clients/python`): local mode matches the JS statistics to 1e-7; API mode; batch; CLI; pytest.
  NOT published.
- **Startup docs:** YC_APPLICATION_DRAFT (B2B), BUYER_DISCOVERY_PLAN (draft outreach, never sent), PRICING_PLAN
  (hypotheses), LEGAL_CHECKLIST (questions only), competitive update, VERIFY_METHOD.
- **Fix:** wide tables no longer push modals off-screen.
- **Not done:** anything needing real data (no internet here); vendored three.js (not downloadable here, so the hero
  uses a canvas projection instead); the full 3D/design-system pass across the Pro workspace.

NEEDS FOUNDER APPROVAL: deploying publicly, publishing the Python package, sending any outreach.

FOUNDER TO-DO:
1. On your machine: `git pull`, then `npm run train-quant`, then `npm run holdout` once, and send the output.
2. Fill the [FOUNDER: ...] gaps in docs/startup/YC_APPLICATION_DRAFT.md.
3. 10 buyer conversations (BUYER_DISCOVERY_PLAN.md).
4. Lawyer questions (LEGAL_CHECKLIST.md).

## 2026-12-03 (morning): repository cut down to the quant algorithm checker

The founder asked to remove everything except the checker. CHECKPOINT: the slim version is done and pushed; next,
run `npm run train-quant` and `npm run holdout` on the founder's machine, then the buyer conversations.

- **Kept:**
  - Compass Verify: the page (now `/`), the engine, the API, forward tracking and the Python client.
  - The algorithm: Quant v3 and v3.1, the backtester, the Quant League, and the training, holdout, research,
    league, evidence and sync scripts.
  - The YC and startup docs.
- **Removed (still in git history):**
  - the terminal, counsel, ASK/Groq, charts, paper trading and replay;
  - portfolio, regime, alerts, the graph, investigations, the system monitor and analytics/telemetry;
  - their tests, docs and prompts;
  - the chart library.
- The page no longer records any analytics. Privacy and terms are rewritten for what remains.
- `server.js` serves the page and `/api/verify`. `api/market.js` stays for the scripts and is excluded from Vercel.
- **Tests:** 75 unit tests pass. Browser tests: `ui_verify` passes, and `ui_a11y` was rewritten to audit this page
  (it runs in CI).
- **CI history:** the accessibility audit had failed on every run since it was added (terminal header buttons under
  24 px). It was fixed before the cut, and the old screens are now gone.
