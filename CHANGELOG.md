# Changelog

Notable changes, newest first.

## 2027-01-01

- **The page grows with a large monitor.** From 1,600 pixels wide, the headline, the landscape of random strategies, the
  cards and the report are larger; they used to stand small in the middle. Laptops and phones are unchanged.

- **The example charts look finished.** Their flat grey fill now fades out below the line, in the colour of the answer once
  it is given.

- **The report wears one typeface.** The score and the Sharpe figures were set in typewriter digits beside a large headline
  in another face. Warnings in a report now have the same round box as everything else on the page.

- **The last year on a chart is no longer cut off** when a record ends just after New Year.

- **"Check my backtest" stays beside the questions** while you read long answers on a wide screen.

- **The README matches the site.** It describes the one page as it is, links to it, names every file type it reads, and has
  new pictures and a new demo.

## 2026-12-28

- **Results from the future are noticed.** A file with dates in 2033 got an ordinary report. It is now a data problem, with
  how many returns are dated after today and what to check. A month or week dated by its last day is fine, and so are
  lists without dates. A file that holds only a benchmark is told how to add its own returns or rename the column.

- **A strategy that is often flat is read right when its returns carry percent signs.** Flat days written "0" outvoted the
  few cells with a sign, so 1.2% was read as 120% and the file was called a data problem. A zero now says nothing about the
  unit. When some figures carry a sign and others do not, the file is refused with one of each and its date; the unsigned
  ones used to be divided by 100 without a word if most cells had a sign. The page, the API and the Python client agree.

- **A file with days missing says where they are.** The report counted the missing rows but left you to find them; it now
  names the dates on each side of the longest gap. What broke the file comes before what is only worth a look, and a
  broken file is no longer followed by questions about tuning, versions and costs, which could not change its verdict.

- **A file that can't be read says exactly why.** A day that does not exist gave "comes after Invalid Date"; it now names
  the row and what it says. Text among the numbers is quoted with its date. A balance of zero or less was answered with
  "Are these percents? … 3371972%"; it now says so, and what to do if the column is a running profit.

- **"1.5%" in a cell is one and a half percent everywhere.** The page and the Python client read it so, but the API
  dropped the sign, took it for 150% and called the file a data problem. A percent sign in most cells of a column now
  counts like one in its heading, also for the benchmark, other versions and running totals.

- **Your returns are never sent for nothing.** Pressing "Get a signed certificate" on a site without a signing key used
  to send the returns to the server and then say certificates were not switched on. The page now asks first, with a
  short made-up series, and sends the returns only if the site can sign.
- **Several stocks in one column are refused.** Rows for three stocks, each at its own hour of the day, were compounded
  into one daily return. They are now refused with a reason. Hours of one strategy are still combined.
- **The API reads two more kinds of dates.** Files with Excel's day numbers (45292) or Unix times (1704067200) were
  refused there, though the page and the Python client read them. All three now give the same verdict.
  The page also reads Excel's day numbers when their column has no heading; it took the heading row for data.
- **A comma inside quotes no longer splits a column in the API.** A strategy named "my, rule" lost its benchmark and could
  be called "Likely overfit", and a balance written "10,050.20" was read as 10. The page and Python had both right.
- **The API reads files with the newest day first.** It called them a data problem ("Dates must increase"), though the page
  and the Python client turn them around. Dates in no order at all are still refused.
- **The API reads figures as people write them.** "$1,234.50", "1.234,50 €", "(0.4)" for a loss, "0,5" and a typeset minus
  sign were refused there, though the page and the Python client read them.
- **The Python client reads three more kinds of files, or says what is wrong.** A "Total" or "Average" row at the end, and
  dates whose distance to UTC changes with summer time, ended in a Python error; both are now read. A cell that is no date is
  named with its row, as on the page.

- **The reasons come sooner on a phone.** The two questions above them keep their answers on one line ("10k", "50",
  "200+"), and a warning such as an unusually high Sharpe now stands under "Why" with the other reasons. On a computer
  that fills an empty space beside the next steps. Dates under the verdict no longer break in the middle.

- **LibreOffice and Google Sheets files open.** An `.ods` workbook used to be refused with advice to convert it. It is
  now read like an Excel one: dates, percents, notes, several sheets, also inside a ZIP.
- **A workbook with a password says so.** A locked `.xlsx` was called "an older Office file".

- **The ranking says how many tries it assumes.** Every ranked strategy is judged as the best of 10 versions, while a
  single check starts at one, so the same file could be "Likely overfit" in one and "Underperforming" in the other. The
  number now stands above the ranking, with a button that leads to it.
- **A low mark for length has a reason.** A ten-year record could score 0 of 10 for its length. The score now says how
  many years were needed, or that no length is enough when it lost money after tuning stopped.

- **Whether it lowered risk is answered, not asked.** A strategy behind its benchmark was told to "check that its falls
  were smaller", though Compass had both records. The report now gives both worst falls, and says which was deeper.
- **The benchmark's worst fall** stands beside the strategy's in the key numbers and the downloaded summary.

- **The report no longer contradicts itself on time.** It could say "Only 8 months. It needs at least 12" and, further
  down, "0.7 years, needs 0.1". Both now ask for a year at least, and a time that falls short never rounds up to enough.
- **Half marks have a reason.** Two rows of the score gave 7.5 out of 15 without a word when there was nothing to check
  them with. Each now says what is missing. "Enough data", full marks beside "not enough evidence", is now "Length of
  the whole record", which is what it measures.
- **The balance you pick shows its worst fall at once.** The example trade log falls 2.8% on 100,000 and 68% on 2,000.

- **A certificate now always says what your report says.** The starting balance entered for a trade log never reached the
  server, which assumed its own. The example log at 2,000 showed a worst fall of 68%, and its certificate 2.8%. Compass
  now signs the returns behind the report and refuses to hand over a certificate that differs from it.
- **The certificate link stays on the page.** Browsers can block a tab that opens by itself, yet Compass said it had
  opened. There are now three buttons: open it, copy the link, or copy a badge. Nothing is copied unless you ask.
- **Less is sent, and failures are explained.** For most files only dates and returns go, not the file. A busy server, a
  lost connection and a mismatch each get their own plain sentence.

- **A good certificate is no longer blamed for a bad connection.** When the server was busy, or the visitor offline, the
  page said the link "may be cut short or changed". It now says Compass could not check it just now, with "Try again".
- **The luck check is never rounded up.** A result at 94.8% could read "95%, needs 95%" and still fail, and a strong one
  read "100%". The report, its written summary and the certificate now round down, as the verdict already did.
- **The certificate page lines up with the rest.** The logo stays put there too, and at the largest text size the score no
  longer runs off the card.

- **The pages behind the front page now match it.** Privacy, Terms, the QuantConnect page, the certificate page and the
  "off the chart" page had the old look. They now share the front page's buttons, and the three reading pages its width
  and heading size too, so the logo no longer jumps when you open one.
- **Less scrolling to the point.** The empty gap above those headings is gone, the boxes are plain text, and on a wide
  screen each heading sits beside its text. On a phone the QuantConnect page's two buttons fit side by side.
- **Only real steps are numbered.** Privacy and Terms counted their sections as if they were steps. Terms also said
  everything twice, so the repeated summary is gone. Privacy says "signed certificate", the name on the button itself.

- **The report can be read in Windows High Contrast.** That setting removed the score inside its ring, the bars for each
  year, the score and the prop-firm replays, the whole "worst fall" drawing and the compass in the logo. All are back.
- **Larger text no longer pushes figures off a phone.** With the browser's text set to 20px or 24px, the Benchmark column
  ran off the edge; at 32px the score's figures did too. Everything now fits, and "Restore a saved record" wraps.
- **The latest years come first into view** when a small phone can't fit them all.

- **A loss is no longer called a lucky pick.** With ten or more tries, a strategy that only lost money was told "luck
  alone could produce a result this good". It now reads "After tuning stopped, it lost money", with how much. One that
  shone before tuning stopped and lost afterwards is still "Likely overfit". The Python client agrees.
- **A copy of the benchmark is recognised in real files,** where figures are rounded. Twice the benchmark could still be
  called "Underperforming" over a gap that was only rounding. A fund that follows its benchmark closely is said to be
  "nearly the same", not the same file.
- **Clearer rankings:** when no file could be checked, the page no longer says they are ranked, and an empty file is called empty.

- **Holding more of the market is no longer mistaken for skill.** Twice the benchmark's daily returns was praised in 22
  of 60 simulated records. Now none is. The report says "It moves exactly with the benchmark, 2 times as much. That is
  more money in the market, not skill." A lead that is only extra market risk is "Unproven", and says why. The Python client agrees.
- **A rounding speck no longer decides "Underperforming"** when a strategy and its benchmark did equally well for the risk.
- **Clearer data problems.** Returns that are all the same are refused with that reason, instead of a Sharpe of
  438226581794565.1. An impossible return is named with its size and day.

### A losing record is called a losing record

- **Fixed:** a strategy that lost money over its whole record, with too little history to judge, was told "It could be skill and it could be luck" and advised to track it forward. The report, the copied result and the certificate now say first that it lost money, and the first step is to find out when the losses started. The Python client does the same.
- **Fixed:** without a benchmark, yearly results were "ahead" and "behind" of nothing. They now say that the year made or lost money.
- **Polish:** the score's "Enough data" is now "Enough data for this result", since a long record that loses money still scores 0 there. The line on how a trade log was read is a whole sentence.

### A few bad days are not called overfitting

- **Fixed:** a strategy with only days or months of results after tuning stopped could be called "Likely overfit" because of a bad spell. In simulations, a steady edge with ten unseen days met that fate up to 4 times in 10. That verdict now needs a year of unseen results, as praise does. In a shorter record the fall is still reported, as too short to judge. The Python client does the same.
- **Fixed:** balances or returns pasted beside Unix timestamps, with no column names, were refused as having no dates. They are now read as dates, as they already were in a file.
- **Fixed:** when tuning stopped near the end of a record, the chart's "Unseen" label was cut off at the edge.

### Faulty returns no longer earn good news

- **Fixed:** a report that said "Something is wrong with these returns" still went on to say "Prop-firm challenge: 100% of replays pass", marked a "best balance" position size and gave the returns 100% on the luck check. Those parts, with costs, best days and market conditions, are now left out, and the report says why. The saved summary and the certificate do the same.
- **Fixed:** a record with no real fall showed "Deepest fall +0.0%", and large returns in "Without its best days" had no thousands separators.
- **Fixed:** on a phone, yearly returns above 100% ran into each other under "Year by year".

### A forged certificate shows nothing it claims

- **Fixed:** a certificate link that had been altered said "Not verified", then still listed the altered figures with "No problems found in the data" and "Compass verified the returns provided". It now says not to rely on it, why, and what to ask for, and repeats nothing from the link.
- **Added:** a printed or saved certificate says that a printout can be altered, and links to the signed one online.
- **Polish:** the certificate, Privacy and Terms line up with the top and foot of their page on a computer.

### A tracked strategy says how bad it really is

- **Fixed:** any strategy below its likely range was told "About 1 sound strategy in 20 is this low by bad luck", even at 51% down. The figure now depends on how far below it is, down to "Fewer than 1 in 100".
- **Improved:** a strategy that falls far below its range before its first 20 results is told to look for the cause now, instead of only "Too early to judge".
- **Polish:** a tracked card and the growth chart say day, week or month to suit the file. The column headings of a printed ranking line up.

### A ranking you can print

- **Fixed:** printing a ranking of many strategies printed the whole website, with the table on the last page and cut off after about a dozen rows. It now prints the table alone, whole, with the rules used and every reason a strategy failed.
- **Improved:** a file that could not be checked says why in its own row ("Only 40 daily returns; need at least 60") instead of "Open to see why". The exported CSV says it too.
- **Polish:** very large returns in the ranking have thousands separators.

## 2026-12-27

### A report printed from a phone looks like one printed from a computer

- **Fixed:** the growth chart was stretched to more than twice its size on paper, and left most of the first page empty. It is now drawn again for the sheet, then put back.
- **Fixed:** the step numbers under "What to do next" now really use the page's font. The rule added in the entry below had no effect on them.
- **Fixed:** on a phone, the star after a part year stays beside the year.

### A report no longer contradicts itself

- **Fixed:** the prop-firm table could put a green "Best balance" on a position size that passed 1% of the time. A size is now marked only when at least half of its replays pass, with breaches under 15%.
- **Fixed:** "Years needed" could say 1.7 beside 9.1 years of data and the verdict "Unproven", because it counted the tuned part too. The row now says how long the unseen part is and how long it needs to be, which matches the advice above it.
- **Added:** when a trade log gives no balance, the prop-firm odds say which balance is assumed.
- **Polish:** table heads, the cost box, the step numbers and the sentence about luck now use the page's own colours and font.

### ZIP files are opened

- **Added:** ZIP and gzip files are unpacked in the browser. If only one file inside holds results, that one is checked and the report says so. If several do, they are ranked. This works in the main box, the ranking and on tracked strategies. Locked, damaged or oversized files get a clear reason.
- **Added:** Freqtrade results are read, with their starting balance. So is JSON with one record on each line.
- **Fixed:** every report ended with "Compass verified the returns provided", even one that said "Unproven". It now says "Compass checked the returns it was given", also in the Python client.

### Reports open without freezing the page

- **Faster:** opening a report no longer locks a slow phone for half a second, twice. On a simulated slow phone, the two freezes fell from 516 and 458 ms to 198 and 146 ms. The page read each file three times, two of them while nothing else could move. It now reads it once, in the background.
- **Polish:** on wide screens, the golden light under the opening picture fades out before the words below it. It used to end in a hard edge there.

### Honest about short records

- **Fixed:** when a strategy is called "Likely overfit" only because its results faded, the report says how often a real edge does that by chance. It said up to about 1 in 6. With under six months of unseen results it is about 1 in 4, and the report and the Python client now say so. The verdict rule is unchanged, because it still catches lucky picks about three times as often.
- **Added:** dates kept in separate year, month and day columns are read.

### The right column is judged

- **Fixed:** a running total of a flat strategy was read as daily returns, even when the column was called "Cumulative Return". In a test, a gain of 5.75% became 4,781%.
- **Fixed:** in a table of cash, holdings and total, the cash or the holdings were judged as the strategy. The total is now used.
- **Fixed:** beside "Starting Equity" and "Ending Equity", the first was judged and the second counted as another version. Only the end of the day is used now.
- **Fixed:** backtesting.py's "DrawdownPct" counted as another version tried, which can lower the score.
- **Added:** tables drawn with bars (`| date | return |`), as chat assistants and databases print them.

### More platforms' trades, on the day they closed

- **Added:** closed trades in the layouts of Bybit, Topstep and cTrader are read as they are. Bybit's and Topstep's were refused, and cTrader's was read as a balance dated by when each trade opened.
- **Added:** when no column name says when a trade closed, Compass uses the column that is never earlier than the others, and says which one it used.
- **Fixed:** a table whose first column is called "#" lost its row of names and was refused.
- **Fixed:** a list of trades without a closing date was told it had no profit column. It is now told what is missing.

### Weekly results are no longer judged as daily ones

- **Fixed:** a strategy checked on daily returns accepted weekly results, and counted each week as one day. A strategy doing exactly what its backtest promised was called "Ahead of its backtest", and monthly records given daily results were called "Falling short". Added results can't be taken back, so the record stayed wrong. These are now refused, with what to add instead. Skipped days are still fine.

### A tracked strategy is no longer praised for luck

- **Fixed:** a tracked strategy inside its likely range was called "Keeping up with its backtest" in green, even with flat results. Early on, that range is so wide that a strategy with no edge fits it too. The card now says "Too close to call" until the results are more than luck would usually give, and about how long that takes.
- **Fixed:** the dots in the "How do I get my file?" list hung outside the column.

### A refused file says why, and keeps saying it

- **Fixed:** when new results for a tracked strategy were refused, for example for a date in the future, the reason showed in a corner for under three seconds and the card looked as if nothing had happened. It now stays on the card until you close it. A saved record that can't be restored does the same.
- **Fixed:** choosing the same file again after correcting it did nothing. It is now read again.
- **Changed:** other corner messages stay long enough to read, and the ranking's rows have more room.

### One report, wherever it opens

- **Changed:** a strategy opened from the ranking had a small, plain version of the report. It now looks the same as the main one.
- **Fixed:** a tracked strategy's card said "its backtest had a Sharpe of 2.04" when the report said 2.61. The figure is the unseen part of the backtest, which is what tracking is measured against, and the card now says so.

### Every file you drop is checked

- **Fixed:** several files dropped on the main box were cut down to the first one, without a word. They are now all checked and ranked, and the page opens the ranking for you. "Choose a file" takes several files too.
- **Changed:** the ranking's filter box and table heading match the rest of the page.

### A form you can read

- **Changed:** the fields under "Add details" had small grey names and black boxes. The names are larger, the fields are taller and match the page, and "From the starting balance" is no longer cut off on a phone.
- **Changed:** the prop-firm rules' title and its usual values were squeezed into two columns. The values now sit under the title.
- **Changed:** the paste box says what it found in one line, without giving the unit twice.
- **Fixed:** a message under one field no longer pushes the field beside it down.

### The chart says how it ended

- **Changed:** the line under the growth chart only said to hover. It now gives the whole record, the benchmark and the deepest fall, until you pick a day.
- **Changed:** the report's folded parts open with the same small arrow as the questions on the page, and their titles line up with the text around them.

### The API and the Python client no longer grade a price as a strategy

- **Fixed:** the website already refused a file with prices and signals but no returns. The API, the command line and the Python client still graded it. All four now follow one rule and say what is missing. **Check earlier results from such files again.**
- Prices beside indicators, or daily bars with open, high and low, are checked there as buying and holding too.

### Cards that say what they do

- **Changed:** the four example strategies had a blank space under their names. Each now says "Check it" there, until its answer takes the place.
- **Changed:** the drawing for "Luck" fills its tile, on phones too.
- **Fixed:** on a phone, "Draw 40 more" and "Pause" sat alone at the right edge. They line up with the caption now.

## 2026-12-26

### The Python client reads numbers as the page does

- **Fixed:** returns written with a percent sign ("1.5%") were read a hundred times too large, as a gain of 150%, without a warning. Amounts such as "$1,234.50", "1.234,5" and
  "(0.4)" were refused, and so was any file with a column of words. All of them are now read as on the page.

### Dates that Excel saved as numbers

- **Fixed:** files whose dates show as numbers such as 45292 were refused. Excel saves dates this way when the column has lost its date format. The page and the Python
  client now read them and say which day the first one is.

### The same strategy under two names counts once

- **Fixed:** screening the same results under two names counted them as two strategies, so "2 of 4 pass" could mean only one did. Exact repeats are now left out, and the
  page says which ones and what they repeat.

### The Python client reads dates as the page does

- **Fixed:** `python -m compass_verify` stopped with an error on dates like 31.12.2024 and on Unix times, and refused files saved with pandas' own `to_csv()`, which puts row
  numbers in front, and files with the newest row first. It reads them all now, and says how. A date that can mean two days is refused with a reason.

### Profit in money per strategy

- **Fixed:** a file with a column of profit in money for each strategy ("alpha pnl", "beta pnl") was read as returns of thousands of percent, and every strategy was called
  a data problem. Each one is now read as money, as a plain "pnl" column already was, and the page says so. The same goes for one such column on its own.

### Trade lists accept the same dates as returns

- **Fixed:** a list of trades with dates like 02-Jan-2024 or "Jan 2, 2024", with a weekday in front, or with Unix times (as many crypto exports have) was refused. These are
  read now, and the page says how. A weekday in front is also accepted in a table of returns.

### Basis points and log returns are read correctly

- **Fixed:** a column named "return (bps)" was read as returns of thousands of percent and called a data problem. A column named "log return" was compounded as if it held
  ordinary returns, so the total came out too low (21.1% in place of 23.2% in one test). Both are converted now, and the page says so. The Python client does the same.

### More dates can be read

- **Fixed:** files with dates like 01/02/14 or 02-Jan-14, with Unix times (as TradingView's chart export writes them), or with the row numbers that pandas adds in front were
  refused. They are read now, and the page says how. Two-digit years are read only when the column shows which part is the year.

### Adding to a tracked strategy never loses the first day

- **Fixed:** a running profit in money that started after the last recorded day put a wrong profit, often 0%, on its first day, for good. It now asks for the last recorded
  day's total too. Balances that start on a new day say that the first one has no return of its own.

### A running profit in money can be checked

- **Fixed:** a file with only "Cumulative P&L ($)" was read as returns of thousands of percent and called a data problem. Each day's profit is now worked out from the
  total, and the account size is asked for, as it is for daily profits. A file that starts partway through a total says so.

### Running totals with a strategy's name are recognised

- **Fixed:** "alpha cumulative return %", "Cumulative return pct" and "cum pnl %" were read as if each running total were one day's return, so an ordinary strategy could
  show a 100% loss. Each day's return is now worked out from the total, as it already was for "cumulative return %". The Python client does the same.

### Trade comments with commas no longer break a screen

- **Fixed:** in a trade log holding many strategies, a comment such as "tp, partial" before the strategy name pushed every later column along: all the strategies became
  one that could not be read. Quoted cells now stay whole.

### Screening says why a file could not be checked

- **Fixed:** a file that could not be read said only "Could not be verified", in the table and in the export. Both now say what is wrong, such as "Only 20 daily returns;
  need at least 60", and show no score where they used to say 0. Hovering a failed strategy lists every rule it missed.

### Accounts smaller than 1 work, such as 0.05 bitcoin

- **Fixed:** a tracked record rounded its balance to two decimals. On an account of 0.004 that turned a true live gain of 9.1% into 4.8%.
- **Fixed:** the account size box took whole numbers only, so 0.05 did nothing. It now takes any size, and shows it as typed.

### Small amounts and rare wins are no longer rounded away

- **Fixed:** for a trade log in a large unit such as bitcoin, "Your trades" said each trade kept 0.00. Amounts under a tenth now show two figures: 0.0021.
- **Fixed:** a strategy that wins 1 trade in 200 "needs about 0% to break even". Shares near 0% or 100%, or too close to tell apart, now have a decimal.

### The saved summary says what the report says

- **Fixed:** the Markdown summary left out the yearly return after tuning stopped and its range, the figure most verdicts rest on. It is there now.
- **Fixed:** a strategy that breaks even at 0.4 bps of cost was saved as "about 0 bps". A renamed example lost its "simulated" mark in the saved file.

### A report id now covers everything behind the verdict

- **Fixed:** the same returns got the same report id with and without a benchmark, or with other versions beside them, although the verdict can differ.
  Those now change the id. Reports without a benchmark or other versions keep theirs, and strategies already tracked are still recognised.

### "Best balance" is no longer given to a size that fails

- **Fixed:** in the prop-firm challenge, when every position size breached too often, the one with the most passes was still marked "best balance": double
  size with a 55% chance to breach, in one case. The mark now needs breaches under 15% and more passes than breaches, and the page says when no size earns it.

### Tracking no longer plays down a collapse

- **Fixed:** whenever live results fell below the likely range, the page said "about 1 sound strategy in 20 is this low by bad luck", even at -30%
  against a range of -6% to +16%. It now gives the odds for the actual shortfall, down to "less than 1 time in 500".

### The first year after tuning stops

- **Fixed:** a few weeks after tuning stopped, a report said "Only 0.0 years of results. It needs at least 1", then advised that the lead would probably be
  clear in 2 more months. The reason now counts in months, and the step gives the same target: a full year of results.

### No more advice to wait 42 years

- **Fixed:** when a lead was tiny, the next step could read "leave the rules as they are for about 509 more months". If the wait would be more than five
  years, Compass now says waiting will not settle it, gives the figure in years, and suggests other markets or earlier years instead.

### A return is no longer called a lead when there is nothing to lead

- **Fixed:** for a file without a benchmark, the report's key numbers called the strategy's own return an "excess return", as if it had beaten something.
  It now reads "Return a year after holdout".

### Printed reports and exported tables come out right

- **Fixed:** the growth chart in a printed report or saved PDF was a solid black block that hid the benchmark. It now prints as it looks on screen.
- **Fixed:** in the exported screening table, a figure of 1,000 or more was written with a comma, which moved every later column along by one. Figures that
  do not exist are now empty cells instead of dashes, accents survive Excel, and a name such as "-2x gold" is no longer worked out as a formula.

### Turnover now says that buys and sells both count

- **Fixed:** trading costs are charged on every buy and every sale, but the turnover box did not say so. Someone who bought and later sold the whole
  account once a year and entered 1 saw half the real cost. The box, the cost table, the API reference and the method page now say this counts as 2.

### The advice to wait no longer promises too much

- **Fixed:** the step that says how many more months to wait said that this "is enough" for a lead to be statistically clear. In simulations where the
  lead kept its size exactly, it was clear by then about 6 times in 10. The step now says "probably".

### A very short file is told it is too short

- **Fixed:** a file of two or three daily rows with a weekend among them could be told its dates were irregular. It now says that there are too few rows, and how many to export.

### Backtest says when funds are missing

- **Fixed:** when the price source had nothing for some funds, a backtest ran without them and did not say so. It now names them above the
  results and in the downloaded settings. A benchmark that can't be built is named too, in place of "Cannot read properties of undefined".

### Screening many strategies says how many would pass by luck

- **Added:** above the ranking, Compass says how many of the strategies would clear your luck check with no edge at all, once that is one or
  more, and says so when no more than that pass. With 200 strategies, one version tried each and the usual 80% rule, it is about 40.

### Tracking says when the browser won't keep a record

- **Fixed:** when the browser refused to store a record (storage blocked or full), the page still said "Now tracking" or "Added 3 new
  periods", and the change was lost. The record now stays on the page with a warning, so a copy can be saved before leaving.

### The Python client matches dates by day

- **Fixed:** when the other versions' dates carried a time of day, none of them met the strategy's. Every version was then read as 0% each
  day, and the verdict (often "overfit") came from those zeros. Dates now match by day, whatever their time or time zone, for the benchmark
  too. Versions with no date in common with the strategy are refused.

### The API refuses lists that don't line up

- **Fixed:** the API gave a verdict when the benchmark or a version had more or fewer returns than there were dates, with every figure set
  beside the wrong day, or a lead that was not a number. It now says which list is wrong and by how much. Files checked on the site were
  never affected, because each row carries its own date.

### The likely range is as wide as it should be

- **Fixed:** "The likely range for its return" was meant to be right 95% of the time, but was right 86 to 94% of the time, and least often
  for short monthly records. It now allows for how little a short record says, which brings it to 91 to 96%. A few borderline results
  that were Promising or Verified become Unproven. Long records hardly change.

### Fewer false alarms on tracked strategies

- **Fixed:** a tracked strategy could be called "Falling short of its backtest" too easily. The report says about 1 sound strategy in 20 is
  that low by bad luck, but after a year it was up to 1 in 5 when the backtest had only a few unseen months. The likely range now allows
  for how uncertain the backtest itself was. Records already being tracked use the new range too; their results are untouched.

### A bad few months is not proof of overfitting

- **Fixed:** with one or two years of data, about 1 in 6 simulated strategies with a real, steady edge were called "Likely overfit",
  because the last few months happened to be weak. A fall over less than a year is now reported under "Unproven", with both explanations:
  chance, or a rule fitted to the past. Longer records, declared tries and files with several versions are judged as before.

### Holding the benchmark at another size is not skill

- **Fixed:** an index bought at twice its size was called promising (87/100), with "a lead of 12% to 45% a year, all of it above zero". The
  report now says that it moves exactly like its benchmark and that the lead comes from the size. A column that repeats the benchmark is
  named too. A fund that tracks an index, or a strategy that leaves the market for a few days, is judged as before.

### Returns that never change, and blanks in the Python client

- **Fixed:** a file with the same return in every row (0.0004, 0.0004, …) got a Sharpe in the quadrillions and advice about look-ahead, or
  "unproven" when it was a loss. It now says the returns never change, as it already did for zeros.
- **Fixed:** the Python client lost two returns for each blank in a balance column beside a benchmark, so its figures differed from the page.
  It also now uses the page's words for dates with no figure.

### Files with other dates say what to bring instead

- **Changed:** quarterly, yearly and irregular files all got "the median gap between dates is neither". The report now says how far apart the
  returns are and what to export instead. For irregular dates it covers both usual causes: a list of trades, or days left out.

### Trying other position sizes is not overfitting

- **Fixed:** the same strategy at two sizes, such as 1x and 2x, always has the same Sharpe, and the overfitting test read the tie as a bad pick. Two
  equal versions got a 100% chance of overfitting. Sizes of one strategy now stand as one candidate in that test. **Check such a file again.**

### The same returns written twice are one version

- **Fixed:** returns in both decimals and percent (`return, return_pct`), or both simple and log, counted as two versions tried, which could end in
  a false "overfit". The second one is left out now, and simple returns are judged rather than log ones. **Check such a file again.**

### "NaN" in a cell no longer stops the check

- **Fixed:** one cell with "NaN", "NA", "null" or "#N/A" stopped the whole check, even on the first day, where a calculated return has nothing
  to compare with. It now counts as an empty cell: that date is left out, and the report warns when the missing dates could hide losses. "inf" is
  still refused.

### QQQ, VOO or Bitcoin beside the strategy is the benchmark

- **Fixed:** only SPY and the S&P 500 were known by name. Any other index, fund or coin beside the strategy counted as a version tried, which could
  end in a false "overfit". Common ones (QQQ, VOO, Nasdaq 100, Dow, FTSE, DAX, Nifty, BTC, ETH) are now what the strategy is compared with. In a file
  of only such names, each is still a strategy. **Check such a file again.**

### The lead over the benchmark is not another version

- **Fixed:** a column such as `excess_return`, `alpha` or "Outperformance" beside the strategy's returns was judged in their place when it came
  first, and otherwise counted as a version tried. It is left out now, and the report names it. On its own it is still checked.

### Extra columns beside the result are left out

- **Fixed:** indicators (RSI, moving averages), cash, trade counts, costs, rolling figures and the profit in money were judged when they came
  first, or counted as versions tried, which could end in a false "overfit" or "data problem". The report names what it left out. A name that can
  also be a strategy, such as "RSI", is only left out beside a price or a column named as returns. **Check such a file again.**

### Trade lists written by your own code are read

- **Fixed:** a list of trades with names like `exit_date` and `net_pnl` was refused, and so was a daily profit in money (`daily_pnl`). With profits
  both before and after costs, the ones after costs count. With only `gross_pnl`, listed costs are taken off; without any, the report says
  that the real result is lower.

### Running totals beside the returns are not versions

- **Fixed:** a file laid out as in most pandas tutorials (`market_return`, `strategy_return`, `cumulative_market`, `cumulative_strategy`) had its
  running totals counted as versions tried, and could be called overfit for it. They are left out now. With only the two totals, the strategy is
  compared with the market. **Check such a file again.**

### Hourly files are read

- **Added:** a file with several rows a day (hourly bars, or a Date and a Time column) is combined into daily returns, and the report says so.
  It was refused with "Dates must increase with no duplicates". A day that repeats without a time is still refused, with a reason that helps,
  and in an hourly file the row that repeats or is out of order is named.

### Money paid into an account is pointed out

- **Added:** in a file of account balances, a deposit looks like a gain and a withdrawal like a loss. The report now warns about a day that
  moved more than 5% and more than 10 times a strong day, names the date and says what to do. Smaller payments can't be told from results.

### Buy and hold is the benchmark

- **Fixed:** a buy-and-hold column (`buy_and_hold`, `B&H`, `HODL`, `S&P 500`) was counted as another version of the strategy, and judged in its
  place when it came first. It is the benchmark now, so the strategy's lead over it is tested. **Check such a file again.** On its own, it can
  still be checked like any other record.

### Growth factors are told apart from a balance

- **Fixed:** a column of growth factors (1.002 for a gain of 0.2%) was taken for an account balance, so every number was wrong. It is read as
  returns now, and the report says so. This needs 120 rows or more; a shorter column can't be told apart. **Check such a file again.**

### Monthly returns are read as funds write them

- **Fixed:** months without a day (`2018-01`, `Jan 2018`, `01/2018`, `201801`) were refused as "not a date". Each is read as the end of its
  month. A mix of months and days is still refused, and so is `Jan-18`, which can also be a day.

### Results are judged after costs

- **Fixed:** in a file with both `gross_return` and `net_return`, the figures before costs were judged when they came first, which flatters the
  strategy, and the others counted as a second version. The figures after costs are judged now, and the report says which column it left out.
  **Check such a file again.**

### A cumulative return is read as a running total

- **Fixed:** in a file with only a cumulative return column, each running total was judged as that day's return, so the verdict and every number
  were wrong without a warning. Each day's return is worked out from the total now, and the report says so. **Check such a file again.**

### The strategy is judged, not the market

- **Fixed:** in a file with the columns `date,returns,strategy`, the layout many Python tutorials end with, the market's returns were judged
  and the strategy counted as a second version. The strategy is judged now, against those returns, and the report says so. **Check such a
  file again: its earlier verdict was about the wrong column.**
- **Fixed:** `market_returns`, `benchmark_returns` or `spy_return`, written with an underscore, is the benchmark, no longer another version.

### Try the checks yourself

- **New:** "What it checks" can be tried. Pick luck, mistakes, costs or bad runs, move one slider and see what Compass says. The answers come
  from the same checks that judge a real file, on simulated records.

### Crypto records get a full year

- **Fixed:** records that run seven days a week were scaled as if a year had 252 days, like a stock market. Their Sharpe and yearly
  return came out too low, and one real year counted as almost a year and a half of evidence. A year is 365 days there now, and
  the key numbers say so. Weekday records are read as before.
- **Fixed:** missing days were not looked for in such records, so deleted losing days went unnoticed. Every missing day now counts.
- **Fixed:** in a list of crypto trades, weekends without a trade count as flat days, as weekdays already did.

### QuantConnect results, read as they are

- **Added:** drop the file from QuantConnect's "Download Results" and Compass reads the account's daily value and the benchmark. It
  works on the site, when screening many files, and on the command line. A new page, `/quantconnect.html`, shows how, with an example.
- **Fixed:** a list of orders (QuantConnect's "Download Orders", for one) was judged by its share counts, as if they were
  returns. It is now refused, with what to export instead. **Ignore any earlier result from such a file.**

### Twice the size is not a second try

- **Fixed:** the same strategy at two sizes in one file, such as `returns` and `returns_2x`, or in decimals and in percents, counted as two versions tried and lowered the score. Size changes neither skill nor luck, so it now counts once, and the report names the column it left out.
- A version with costs, a delay, a filter or the opposite trades still counts. Same rule in the API, the command line and the Python client.

### Prices and signals are not a result

- **Fixed:** a file with a price and a buy signal or a position, but no returns, was graded as if the price were the strategy, and nothing said so. The page now says what is missing. **Check such files again.**
- A price with moving averages, bands or an RSI is read as what it is, a file of prices, and checked as buying and holding. Before, the first indicator was judged.

### A moving average is never judged as the strategy

- **Fixed:** with an indicator, a buy flag or a setting in front of the returns, Compass judged that column and counted the real returns as another version tried. Behind the returns, each one counted as a version. **Check such files again.**
- They are now told from returns by their figures, whatever they are called: a price level, whole numbers, a value that never changes, or moves of over 50% at a time. The report names each one.
- Cash and holdings beside an account's total are left out too. Same rule in the API, the command line and the Python client.

### Extra columns no longer change the verdict

- **Fixed:** an “Excess Return”, “Risk Free” or “Alpha” column, or long and short halves beside their total, counted as other versions tried. The same returns could then be called “Likely overfit”. **Check such files again.**
- **Fixed:** with returns before and after costs in one file, the ones before costs could be judged. The ones after costs are now.
- The report still names every column that it did not use. The API, the command line and the Python client follow the same rule.
- A “P/L Day” column is read as money, not as returns.

### Yearly and quarterly results are named, not misread

- A file with one return a year was read as that many trading days in 2001: the years looked like row numbers and were dropped. The page now says that it has one result for each year, and what to export instead. The same for quarters, however they are written.

### The chart from the keyboard, and a clearer market table

- The growth chart can be read with the arrow, Page, Home and End keys, and a screen reader hears each day's figures. Before, only a pointer or a finger could reach them.
- The market table has column headings, and no longer uses the word “capture”. The sentence under it still says when the record only follows the market.

### The report's tables in plain words

- “Sharpe before → after holdout”, “Not overfit (1 − PBO)”, “Hansen SPA p” and the rest now say what they measure. The expert's name for a figure follows in small type.
- The yearly return in the key numbers covers only the time after tuning stopped. The label did not say so; it does now.
- The luck check shows the 95% it needs, chances are percentages, and the cost table explains a basis point.

### No score when the data is wrong

- With a problem in the data, the report showed a large skill score and then said to ignore it. It now shows none: not in the report, the list of strategies and its download, the saved summary, the certificate or a saved record. The verdict comes first and says what to fix.

### Hourly results

- A file with several results a day is now read: returns are compounded and a balance is taken at the day's end, and the report says so. It was refused before, because its dates repeat. A date that repeats with no time to tell the rows apart is still refused.
- Fixed: a column of log returns was read as plain returns, which made gains look smaller and losses larger than they were.

### Tables straight from Python

- JSON is now read in every layout pandas saves, and as lists of dates and values from charting tools. Before, Compass read JSON only from QuantConnect, or as the simplest lists.
- A table that Python printed can be pasted or saved as text. If Python shortened it, Compass says that rows are missing and how to save them all, instead of judging a part.
- Files joined end to end, with the column names repeated between them, are read.

### Empty cells, however they are written

- Fixed: one “NaN” or “#N/A” refused a whole file, though an empty cell did not. Python and Excel often write it for the first day, which has no return yet. All of these are now read as empty; one before the first result is left out, and one in the middle is still counted, because it can hide a loss.
- When dates are missing or repeat, Compass now says what it found and what to do, instead of “use YYYY-MM-DD”.
- Fixed: on a phone, the heading “Data problem” stood below its own explanation.

### Monthly records are judged, and described, as monthly

- Fixed a false alarm: a good monthly record was told that its share of gains is “unusually high”. A strategy with a yearly Sharpe of 2 gains on about 55% of days but in 72% of months, and one limit was used for both. In simulations the warning now appears for about 6% of such records, down from 83%. It also catches somewhat fewer records with losses turned into gains: 78% instead of 92% when 40% of the losses were changed.
- The report and the saved summary speak of months or weeks when that is what the record holds. The Python client matches.

### More ways to write a date

- Dates that give only the month are read: 2015-01, 01/2015, Jan 2015, Jan-15 and similar. Each result is put at the month's end, and the report says so.
- Excel's day numbers, such as 43831 for 1 January 2020, are read as dates under a heading like “Date”.
- Fixed: a date column that could not be read was, since the change below, taken for the strategy.

### Columns side by side, without dates

- Fixed: two columns of numbers with no dates and no names, such as a strategy beside its benchmark, were mixed into one list twice as long. Compass now asks for a name above each column.
- With names, the columns are read together, and the report says which one it took for the strategy, what it was compared with, and how many count as other versions tried.

### Monthly returns, the way fact sheets print them

- A table with a row for each year and a column for each month is now read, from CSV, Excel, a web page or a paste, alone or among several files. So is a file with the year and the month in columns of their own.
- Yearly totals are left out, and so are empty months before the first result and after the last. If a month is missing in between, a year appears twice or a cell is no number, Compass says so instead of guessing.
- Fixed: such a table pasted with only spaces between its cells could be read as one long list, with the years counted as returns.

### Dates as people write them

- The report, its chart, the saved summary and the copied result now write "16 Nov 2021", like the certificate, instead of "2021-11-16". Files, the exported table and the API keep the sortable form.
- The saved summary now says what its verdict means, and "holdout" and "Deflated Sharpe" gave way to plain words when a setting changes.

### A certificate anyone can read, and a chart that prints

- The certificate page now says what its verdict means, uses the report's words and ordinary dates, and leaves out figures that were not measured. It was written for the person who ran the check, but read by the person they sent it to.
- In a printed or saved PDF report, the growth chart was a solid black shape. It now prints as a line over a light area.

### A wrong answer is explained, and the report stays

- A mistyped "Stopped tuning on" date replaced the whole report with "Data problem" and help about file formats. The record is now checked without that date, and the page says why the date was not used. It says so too for numbers pasted without dates.
- An impossible number, such as −5 versions tried, was ignored without a word. Each field now says what it needs, right underneath.

### Many strategies at once: every verdict, on every screen

- On a phone the ranking left out the verdict, so "pass" could mean Verified or only Promising. It now stands beside the rules.
- A file that could not be checked was ranked as a failed strategy with a score of 0. It now has no score, is counted on its own ("1 file could not be checked"), and says to open it for the reason. The exported file matches.

### Following a strategy: say why, and room for a finger

- Adding results from before a record began showed "Added 0 new periods" for a moment and nothing else. The card now says when the record began and why only later results count.
- Its buttons look like the rest of the page. On phones, the fields and buttons in the forms are at least 44px tall.

### Figures that agree with each other

- The challenge table's "as given" row now matches the challenge result above it; one record showed 4% and 3% for the same thing. The shares add up to 100%.
- "Only 0.1 years of results" is now "Only 1 month". "Years needed: 0.0" and "∞" are said in words, a small year reads "-0.3%" instead of "-0%", and a record that is the same as its benchmark is told so.

### Advice a person can act on

- "What to do next" could say to wait "about 249 more months", and in one test 33,016. When waiting would take more than two years, it now says to test the strategy on other markets first, with the wait in years, or simply "more than 30 years". The Python client says the same.
- A file without dates is no longer asked for the date tuning stopped, which could not be used, and a date in the advice stays on one line.

### Files without dates are read too

- A file with one column of results and no dates, or with row numbers beside it as pandas and Excel save them, was refused. It is checked now, as CSV, Excel or JSON, one file or many.
- The report asks what each number covers, a trading day, a week or a month, and changes at once with the answer.

### Paste numbers, just the numbers

- "Paste numbers" needed a date beside every number. A plain list works now: one column from a spreadsheet, a list from Python, JSON or a Markdown table, as returns, percents, a balance or profits in money.
- Without dates, the page asks whether each number covers a trading day, a week or a month. The report shows stand-in dates and says so beside the name, wherever the result is copied or saved.

### Nightly polish: steadier and easier to read

- **Fixed:** the page moved down a little while it loaded. The header and the picture's buttons now have their room from the start, so nothing moves.
- **Fixed:** "Assumed end of tuning" was printed over the chart's own line. It moves to the top when the line runs low.
- Labels in the report and its charts are at least 12px (they were 11px).
- No word is left alone on a last line, and the report's id is no longer cut in two.

### When the score and the verdict disagree

- A strategy could be called "Underperforming" next to a score of 80, with no word on which to believe. The answer now says it: "That outweighs the score." An "Unproven" record with a high score says so too. No score or verdict changed.

### See your record race luck

- The chart on the answer now shows strategies with no edge, as faint lines leaving from the day tuning stopped. They move as much as yours did: 40 of them, or one for each version you tried, up to 200.
- One sentence counts how many ended higher. They are simulated, and labelled so. The score and the verdict are unchanged.

### Running totals are not mistaken for returns

- **Fixed:** returns written as growth (1.004 for a gain of 0.4%) were read as a balance and got the wrong verdict. They are read as returns now.
- **Running totals** ("cumulative_return", "total return", "cumulative_pnl") were called a data problem and blamed on tomorrow's prices. Each day's result is now worked out from them. Returns in basis points are read too.
- **Fixed:** a file with only a drawdown or a position was judged as if it held returns. The page now asks for the returns, the balance or the trades.
- The report says how the figures were read. Ordinary returns are left exactly as they are.

### "Likely overfit" says what was found

- **Fixed:** someone who had tried one version could be told "This looks like a lucky pick from many tries". That sentence now appears only when many tries were counted. Otherwise the report says what happened: it did well at first, then the edge mostly faded.
- **Honest about its limits:** when that fall is the only evidence, the report adds that a real edge can do this too, up to about 1 in 6 times in our simulations. The rule for the verdict is unchanged. The Python client says the same.

### Files are read the way your tools write them

- **Python files with row numbers** (what `df.to_csv()` writes) used to stop at `"0" is not a date`. They are read now. So are two-digit years (1/4/21), short Excel dates (4-Jan-21), weekday names, times as seconds since 1970, lines above the table, totals below it, and dates that are not in the first column.
- **Closed trades** are found under more names: "Closed Date" with "Gain/Loss ($)", "Closing time (UTC+0)" with "Net USD", `close_date` with `profit_abs`, and "Daily P&L".
- **Fixed:** in a file of prices (Date, Open, High, Low, Close, Adj Close) the opening price was judged and the others counted as versions tried. It is now judged as buying and holding, on the adjusted close, and the report says so.
- What a file leaves open is still asked, not guessed, and every change is listed under "How your data was read".

### From the game to your own file

- **"Now, what about yours?"** stands right under an example's answer, with the buttons to check a file or paste numbers. Before, the way on was at the very end of the report.
- **Fixed:** after you checked your own file, the words about your guess ("Fooled. A was only lucky.") still stood above your own answer, and the example was still marked as chosen.
- **Fixed:** a printed page could catch the example cards halfway between their screen and paper colours.

### Can you spot the real one?

- **The examples are a guessing game.** Four charts that give nothing away, one with a real edge. Pick one: Compass checks it, says whether you were fooled, and names all four. The lucky one shows the tries it was hiding.
- **The charts are drawn from the returns that are checked.** Some were sketches before.
- **"What it checks" is a set of tiles**, with luck, the question the page asks, as the large one.
- **One last button beside the questions**, "Check my backtest", opens the file window.

### The sea in full 3D

- **The picture beside the headline is now real 3D**: smooth water with light, shadows, hollows and distance, drawn on the graphics chip. The lantern lights the waves it passes and sparks rise from the lucky line.
- **Drag it and it turns.** Let go and it finds its way back. Left alone, it turns slowly by itself. However far it is turned, all of it stays in view.
- **The four "What it checks" drawings are solid shapes**, and the example cards lean towards the pointer.
- **No graphics chip?** The earlier drawing takes its place, so there is always a picture. Reduced motion still shows it at rest.
- New share picture to match.

### Honest about what was assumed

- **No date given?** The report's drawings now say the unseen part was assumed. They used to say "Tuning stopped", as if you had told it so.
- **A phone held sideways** shows the tool on the first screen, before the picture.
- **"How many versions did you try?"**, the question that most changes the answer, has large buttons and its own panel.
- **A file that cannot be read** gives its reason under the heading, in words the same size as the rest.

### The right column is judged

- **Fixed:** in a file such as `date,close,returns` or `date,drawdown,returns`, Compass judged the first column: the asset's price
  or the drawdown, not the strategy. The real returns were counted as another version tried. Prices, positions, signals, weights,
  drawdowns and running totals are now left out when there is a column of returns. **Check such files again.**
- **Added:** the report says which column was judged and which were not used. The API gives them as `column` and `ignored`; the
  command line and the Python client follow the same rule.

## 2026-12-25

### The sea is the whole scene

- **The sea fills the first screen, under a night sky.** It ripples where you touch it or move the pointer, and the view tilts down as you scroll.
- **Draw 40 more** sends a wave through the water that leaves the new strategies behind it.
- **Slower phones and laptops** get a sea that is three to five times smoother than the first version of this change: it is cheaper to draw, and softens itself when a device cannot keep up.
- Pause stops all of it, and nothing moves for people who ask for less motion.

### The answer shows the moment it was found out

- **The strategy's own line runs along the foot of the answer.** It is pale while the strategy was being tuned and turns the answer's colour once it met data it had never seen.
- **Phones and tablets:** the sea runs from edge to edge, the lantern's glow is never cut off, and the answer's words sit together.
- **The growth chart** has a filled line and a tinted unseen period.

### One look everywhere

- **New picture for shared links:** posting the Compass link now shows the lit sea and its lucky line, marked SIMULATED, in place of the old black card.
- **Privacy, Terms, shared reports and the "page not found" page** wear the front page's deep sea colours.

### A bolder look

- **New colours:** deep sea blue in place of plain black, amber for luck, and green or red for the answer.
- **The picture is a landscape now:** 40 random strategies form a solid 3D sea beside the tool, and the lucky one runs across it as a glowing amber line. The water swells gently, and a lantern sails along the line, lights the water near it and follows the pointer. "Pause" stops it, and it never moves with reduced motion or the calm setting.
- **The answer is the biggest thing on the page:** a wide panel in the verdict's own colour, with a large score and larger words throughout the report. It sweeps in when a check finishes.
- **Examples are full cards** with filled charts, and the one you opened stays marked.
- **"What it checks" is drawn,** one small picture for each check.

### Losing trades no longer go missing

- **Fixed:** in a list of trades, losses written with a real minus sign (−50) or a minus at the end (50-) were left out without a
  word, so only the winning trades counted and a losing strategy could look like a winner. **If your file writes losses that
  way, check it again.** Reports from TradingView were not affected; MetaTrader's were only by a minus at the end.
- **Fixed:** a trade with a profit, cost or date that can't be read is now an error that names it, not a missing trade.
- **Added:** amounts like "CHF 1'234.50", "50 USD" and "¥5000" are read. Profits in more than one currency are refused.
- **Added:** the report says how many rows had no profit, such as open or cancelled trades, and were left out.

### Money is not mistaken for returns

- **Fixed:** a list of trades whose columns are called "Profit/Loss", "Realized PnL" or "Trade Date" was read as daily
  returns, so a $100 profit counted as 10,000%. On the website this ended in "Data problem"; the command line printed an
  excess return of 459,200% a year. These lists are now read as trades, in the API too.
- **Fixed:** a column called "Profit (%)" was read as money: a 0.5% gain counted as 50 cents on a balance of 100,000. It is
  now read as a percent return. **Check such files again:** their returns and falls were far too small.
- **Added:** `npm run evidence` takes `--account`, the starting balance of a trade log, and says how it read the file.

### A live picture of luck

- **New:** the front-page picture is now a glowing 3D surface made of 40 random strategies. The lines grow in, the surface turns with the pointer, and "Draw 40 more" makes it flow into a new shape. With reduced motion or the calm setting it stays still.
- **Changed:** a larger headline, and the picture runs to the edge of the screen.

### Draw your own luck

- **New:** "Draw 40 more" under the front-page picture makes 40 new random strategies. One looks brilliant every time, which is the point of Compass.
- **Better:** buttons, drop boxes and labels look the same everywhere on the page.
- **Fixed:** the picture's animation ignored the calm setting.

### A front page with one picture and one button

- **New:** a picture beside the headline shows the whole idea: 40 random strategies with no edge, where one still looks brilliant. It is marked SIMULATED.
- **Better:** "Choose a file" and "Paste numbers" are real buttons instead of links inside a sentence.
- **Better:** a wider page with larger example charts, headings beside their lists, and colour kept for the verdicts.

### Chart labels that fit

- **Fixed:** very large percents beside the growth chart were cut off on phones. They are shortened, as in "+50M%".

### A plainer report

- **Changed:** the report looks like the page around it: no boxes, ordinary headings, and fewer technical words up front.
  The size of the luck correction and its source are under "What was checked".
- **Changed:** after an example, the main button is "Check your own file". An example no longer asks for its own details, and
  one that failed is not offered for tracking. For your own file, tracking is no longer the main button when it failed.

### Broker files read as they are

- **Added:** an Interactive Brokers activity statement (CSV) can be dropped whole. Only closing orders are counted, and their
  profit is already after commission. Trades in several currencies are refused, not added up.
- **Added:** Tradovate's performance report. It lists no fees, and the report says so.
- **Fixed:** a list with "Date/Time" and "Realized P/L" columns was read as daily returns. It is read as trades.
- **Fixed:** trade logs with decimal commas ("1.095,90 $"), as NinjaTrader writes in much of Europe, gave an error.

### A shorter page

- **Changed:** the page is three parts instead of six: the tool with its four examples, what it checks, and one list of
  questions. The examples sit right under the drop box, so a first try takes far less scrolling.
- **Changed:** how to get your file, our own strategy's result, checking many traders and following a strategy are now
  questions in that list. Nothing was removed; links to `#batch` and `#track` still open them.

### Trading costs are taken off, not added on

- **Fixed:** in a trade log that lists fees or commission as positive amounts, as QuantConnect does, Compass added them to
  the profit. A $10 win with $2 of fees counted as $12, not $8. Reports made from such files looked better than they
  should: check them again.
- **Fixed:** where the profit is already after costs (backtesting.py, vectorbt, NinjaTrader, or a column named "Net"), they are
  no longer counted a second time. If the file does not settle it, costs come off.
- **Added:** the report says how costs were treated. vectorbt's "Exit Timestamp" and cTrader's "Net USD" are now read.

### A report worth printing

- **Better on paper:** the example reports now take three A4 pages, not four or five. The verdict, reasons, next steps
  and chart come first; the tables follow side by side. Nothing is left out.
- **Fixed:** the margins of a printed page could come out black.
- **Added:** a saved PDF is named after the strategy, and says when and where it was printed. With a report open, the
  browser's own Print now gives the report too, not the whole page.

### A short file is not a broken file

- **Fixed:** a good file with too few returns was called a "Data problem", in red, and told how files should look. It now
  says "Not enough results yet", shows how far there is to go, and how the file was read.
- **Added:** ways to get there: test further back without changing the rules, or wait, with the time left. Weekly and monthly
  files are told when the same period in daily returns would already be enough.

### Don't lose a track record

- **Added:** a saved record can be brought back, on this computer or another: choose "Restore a saved record", or drop the
  file where returns go. Before, a record could be exported but nothing could open the file again.
- A copy that was changed or damaged is refused. If this browser already holds the record, the one with more results is kept,
  and two copies with different results are never mixed.
- **Changed:** "Export record" is now "Save a copy", and the page says that a browser can clear what it keeps.

### Is it keeping up with its backtest?

- **Changed:** a tracked strategy now says how it is doing in plain words: keeping up, falling short, ahead, or too early to
  judge, with the figures behind it and what to look at next. It used to say "Below the expected band: investigate".
- **Changed:** its chart has figures, dates and a key. It had none.
- **Fixed:** results dated after today are refused. A mistyped year could not be taken back, and shut out every later result.

### Tracking trades forward, on the right balance

- **Fixed:** trades added to a tracked strategy were always read on a balance of 100,000, whatever the account held. A
  strategy tracked from a trade log now carries its own balance forward, and says what it goes from and to before you add.
- **Fixed:** weekdays without a trade between two additions were left out, which made the live record look better than it was.
  They now count as 0%.
- **Fixed:** a single new trade, or several closed on the same day, can now be added.
- **Added:** a record without a balance asks for it when you give it trades.

### Trade logs: how big was the account?

- **Added:** when a trade log gives no starting balance, the report asks for it under the verdict. One press checks again and
  shows what changed. Before, 100,000 was assumed and the only mention was a line further down.
- **Fixed:** the growth chart, and the returns a tracked strategy is compared with, ignored the account size and always used
  100,000. A smaller account showed one worst fall in the table and another in the chart.

### Take the result with you

- **Added:** "Copy the result" under every report. It copies four plain lines for a message or a post: the verdict, the main
  reason, the period and number of versions it was judged on, and a link. Simulated examples say so.
- **Changed:** the downloaded summary is in plain words. It used to say things like "PBO: n/a" and "1 versions tried".

### The question that decides luck is asked where you see it

- **Added:** under the verdict, the report asks "How many versions did you try?". One press judges the result again and
  shows what changed. Before, a file was quietly judged as your only try unless you found the setting under "Add details",
  and the reminder was often folded away.

### Ready sooner, and nothing you do early is lost

- **Fixed:** a button pressed while the page was still loading did nothing, and a file dropped then opened in place of the
  page. Both are now remembered and done as soon as the page is ready.
- **Added:** a file can be dropped anywhere on the page. One that missed the box used to open in place of the page.
- **Faster:** on a slow phone connection the page can be used after about 1.7 seconds instead of 2.0. It no longer loads
  code that only the older pages need, and asks for the rest all at once. The first view appears as quickly as before.

### Percents put right in one press

- **Added:** a file where 0.5 means 0.5% but nothing says so used to end at "Data problem", and you had to edit it. The
  report now asks "Are these percents?", and one press checks it again. It never assumes: you decide, and the report notes it.

### Nightly: reports that come to you, warnings in plain words

- **Fixed, screening:** choosing a strategy opened its report below the whole table, usually off screen, so it looked as if
  nothing had happened. The page now goes to the report, and "Back to the list" returns to the same row.
- **Fixed, screening:** buttons such as "Enter the date" and "Track it" did nothing in those reports. They are replaced by
  "Open the full check", which checks that strategy on its own with the same settings, chart, downloads and tracking.
- **Fixed, crash:** when one huge gain made up a result, its report failed to open at all. One of our own 30 sample
  applicants was affected.
- **Warnings without jargon:** "autocorrelated", "skew", "look-ahead" and "period(s)" are gone. Each warning says what was
  found, why it matters and what to look for. The Python client uses the same words, and its test now compares them.
- **Clearer forward tracking:** the card says since when a strategy is tracked and when Compass will judge it.
- **Clearer error:** a file that is not a list of returns is told what it needs, not "Need a header row".

### A shortlist for prop firms

- **Screening opens on the decision:** name, verdict, score, your rules and return, all in view without sideways scrolling.
  On a phone each row shows the name, the score and the rule it missed. Every other figure is behind "All columns".
- **Added:** one line above the table counts why the others failed, such as "likely overfit (20), luck check below 80% (7)". It
  follows your rules as you change them, and you can filter by a reason.
- **Plain words:** the rule "Deflated Sharpe below 80%" is now "Luck check below 80%", also in the API and the Python client.
- **Fixed:** a fall of nothing read "−0%", and losses used a hyphen instead of a minus sign.

### Reasons in plain words

- **"Why" reads without statistics:** each reason says what happened and what was needed, such as "It scores 87% on the luck
  check, counting 1 version tried. It needs 95%." The terms behind them stay in the key numbers.
- **Fixed, no benchmark:** a losing file without one was told it "did worse than the benchmark". It now says how much it lost.
- **Fixed:** "only 70% (need 70%)" from rounding, "1 trials", and a data problem listed twice.
- **Added:** when an otherwise sound result is not "Verified", the report says what is missing.
- The Python client says exactly the same, now also tested without a benchmark. Verdicts and scores have not changed.

### A report that opens on the answer

- **Shorter report:** on the one-page site a check now shows the verdict, any warnings, why, the first three steps, the
  chart and one line about your trades. Costs, luck, key numbers, falls, the prop-firm challenge, how the file was read and
  the downloads each wait behind a labelled line. A trade log's report on a phone went from about 3,400 px to 2,100.
- **Nothing is lost:** printing and saving still include every part.
- **Fixed:** the prop-firm table marked a "Best balance" size even when no size ever passed. Table headings no longer cover
  the last row of a short table while you scroll.

### A lighter page and a share image that matches it

- **Faster first view:** the home page waits for 17 KB of styles instead of 49 KB (compressed). `home.css` is made from
  `verify.css` with only the rules the public pages use; a browser test checks that every element still looks the same.
- **Share image:** a link to Compass now shows the page's own question and an example verdict. It still had the old headline.

### One page

- **The site is now a single page.** One question, one place to drop a file, the verdict, four examples to try, what is checked,
  and short answers. No tabs, no menu. Screening up to 200 strategies and forward tracking are on it, one press away.
- **The report opens on the answer** at every width: verdict, reasons, what to do next, the chart and your trades. The long tables
  are one press away, and a printed report still has everything.
- **New, for trade logs:** "Your trades" says how much extra cost per trade would erase the profit, how few trades hold it, the
  win rate needed to break even, and the losing streak to expect. Type your own cost to see what is left. It does not change the score.
- The older pages (Overview, Strategies, Backtest, Evidence, Screening and the old landing page) are kept in the code and still
  run locally. On the public site their addresses lead to the home page.

### Screening reads TradingView, MetaTrader and Excel files as they are

- **Fixed:** a TradingView "List of trades" could not be checked at all: its trade numbers were taken for dates. Each trade now
  counts once, on the day it closed, and trades still open are left out.
- **New:** Excel workbooks (.xlsx) and MetaTrader reports saved as web pages open directly. They used to be refused. Files are
  still read only in your browser, with no new dependency.
- **New:** the starting balance is taken from the file when it gives one, so returns are no longer worked out on an assumed
  100,000. An account size you enter comes first.
- **Fixed:** in a MetaTrader history, money paid into the account could be counted as profit.
- **New:** "How do I get my file?" says where to find the export in TradingView and MetaTrader.

### Answers first, and a fairer checker

- **Screening:** "Why" and "What to do next" now come right after the verdict; on a phone they were about 1,370px further down.
  The phone report went from 4,519 to about 2,020px, with the longer parts one tap away. Checking a file again shows how the
  score changed, and a file that can't be read gets an example of the right format.
- **Track forward:** you can paste returns, even a single day, and see the values before they join the record.
- **Overview:** it opens by saying what Compass does.
- **Strategies:** each version opens with "Does it work?", answered from its own test results. On a phone the status used to be at
  the bottom. Both pages are shorter there, and use the same words as Evidence.
- **Checker, fixed:** random noise with its worst 5% of days deleted usually read "Verified". Simulated records like that are now
  called a data problem at least 97% of the time. From 3% it warns; fewer missing days than that are still not noticed.
- **Checker, fixed:** good monthly records are much less often mistaken for look-ahead. In simulated honest 7-year records with a
  Sharpe ratio of 2.5, that fell from 19% to 2%. The Python client gives the same answers.

### Backtest's Run button stays put, and safer studies

- **Fixed:** opening Backtest from a link to a changed version moved the Run button by up to 62px while the page loaded. The
  version's fixed settings now come after the button, which also puts it 260px higher on a computer.
- **Research:** the next challenger study cannot overwrite its first result, counts its own tries, and stops if a price is stuck
  for 10 trading days.
- **Research:** three notes on earning more, with their sources. They are ideas only: nothing was registered or run. Two of
  them would mostly add risk, and say so.

### Shorter pages on phones, and real results on Backtest

- **Backtest:** this site has no market data, so the page only offered a run on simulated prices, which could look like a real
  result. It now shows each version's published results on real prices first, with the verdict. On a phone it starts with the
  version and the Run button; the other settings are one tap away.
- **Evidence on phones:** the two longest tests show the answer and the main rows first, and one tap shows the rest. Cross-market
  went from 2,913 to 947px at 390px wide, the paper record from 2,846 to 1,578px. Printing still shows everything.
- **Home page:** its result cards take their words from the same records as Overview and Evidence. On phones the chart of famous
  rules and "How it works" are shorter, with every rule and layer still shown.
- **Home page:** it is built in pieces, so it responds sooner while loading. The longest wait fell from 531 to 181 ms on a
  simulated slow phone.

### The checker notices deleted days

- **Fixed:** deleting a strategy's worst days, rows and all, could turn random noise into "Verified". With the worst 8% of days
  removed, that happened in 91% of 200 simulated files. It is now 0%. A file with more than 10% of weekdays missing, or more than
  1% of weeks or months, is a data problem. Lighter deletions can still pass: with 5% of days removed, 62% still do.
- **Fixed:** a benchmark typed in percent made good strategies look far behind it. It is now called out as a units problem.
- **Changed:** a daily file that lists only the days a strategy was invested is now a data problem. Add the other days as 0.
- **Python client:** local reports now give the same verdict, score, flags and next steps as the site, and a blank benchmark
  value is no longer read as 0%.

### Quantum and physics ideas, tested on the algorithm

- **Tested:** six ideas on 28 training years, each with its rule fixed beforehand. Two come from quantum and physics
  research: eigenrisk parity and quantum-style fund selection. Neither beat the best version so far, and both were dropped.
- **Added:** one new challenger, "Loss brake" (`dd-brake`), on Strategies and Backtest. It joins the forward record on its next
  booking day. It made almost no difference on the training years. The champion is unchanged.
- **Added:** "New ideas" on the Evidence page: every idea, what it did and whether it was kept.

### Interest is not skill

- **Fixed:** the version that is just the champion plus interest on idle cash would have been called "proven better" at the first
  yearly review, without trading any better. It can no longer be promoted by the test, and the other version that earns
  interest is now compared with the champion earning the same. The rule is `promote-4`, declared before any forward day.

### A fairer yearly review

- **Fixed:** the test that decides whether a version may replace the champion was wrong both ways. On one year of data it let
  through a version that was no better about 8% of the time instead of 2.5%, and from the third year on nothing could ever have
  passed. The new test keeps to its limit on simulated records. That rule was `promote-3`, declared before any forward day.
- **Added:** the docs and the Evidence page say how large a lead the review can find. Small ones would take decades to prove.

### Retraining waits for the close

- **Fixed:** in winter the quarterly retrain ran seven minutes after the close and could use that day's unfinished price. It now runs
  later and follows the same rule as the daily booking.
- **Fixed:** the carry version could change its holdings when dividend data was missing for some funds. It now keeps them.
- **Tested:** the published record's restart after its outage, from the first entry to the integrity check, on simulated prices.

### The paper record tries again the same night

- **Better:** two retries before the next session, so one late price or a skipped run no longer costs a day. A retry never books twice.
- **Fixed:** a booked day was lost if anyone pushed to GitHub while it was being saved.
- **Changed:** rejected keys fail the nightly run only. The hourly look and the retries report it without another failure.

### No booking while a fund's price is late

- **Fixed:** if one fund's latest price had not arrived, the paper record still booked the day. That fund counted as 0% and its
  real move was lost for good; if it was the first fund in the list, the whole entry got the wrong date. The daily run and
  the quarterly retrain now stop, name the fund and try again on the next run.

### Missed days in the paper record are not one big day

- **Fixed:** when the daily run is down, the next entry covers the whole gap. It was then read as a single day's return, which
  could distort every Sharpe, the health checks and the yearly review. The entry now says how many days it covers. It counts in
  totals and falls, but not as a daily return. The promotion rule is now `promote-2`, declared before any forward day.

### Algorithm studies and the paper record

- **Fixed before any real-data run:** two waiting challenger options did not do what their registration says. The drawdown brake
  had no effect on funds at the 25% limit, and the volatility buffer used the wrong middle value with an even number of funds. The
  champion is unchanged.
- The study refuses price histories that stop early. A paper-record run that fails now says whether trying again can help, and
  never books or retrains on missing data.

### Screening: what to do next

- **New:** a report now ends its reasons with numbered steps, the one that matters most first. Steps about a form field have a
  link that takes you to it.
- **Fixed:** a strategy called "Likely overfit" was told that declaring a date and tracking it forward "would make it more
  convincing". It is now told to stop adjusting it, test it unchanged on unseen data, and let it go if it fails there.
- A data problem gets the step that fixes that problem. Many small gains with rare big losses get a step about a crash.
- **API:** reports have a new `steps` list (`id`, `text`). `improve` stays, and holds the same sentences.

### Overview and Evidence now give the same answers

- **Changed:** Overview's "Evidence at a glance" is now "What the tests found". It asks the same plain questions as Evidence, with
  the figures and the answer beside each.
- **Fixed:** most of Overview's result words were typed in by hand ("0 survive", "Not proven"), so they would have stayed the
  same if a record changed. Both pages now take every word from the records.
- **Fixed:** "Would it have coped with 2000 and 2008?" was answered "No clear edge". It now says "Smaller falls only": it fell far
  less than 60/40, with about the same return for its risk.

## 2026-12-24

### What each strategy does, in plain words

- **New:** every strategy page now starts with the algorithm in four plain steps: read the trends, share out the money, keep
  the swings steady, trade rarely. The steps a version changes are marked and say what is different. The exact rules follow.
- The "Methodology" tab is now called "How it works".
- **Fixed:** the Python client dropped dates with no return without saying so, which can hide losses. It now flags them the way
  the site does.

### Evidence starts with the answers

- **New:** "What the tests found" at the top of Evidence. Each of the six tests has a plain question, a short answer and a
  one-word result, and links to its details. Before, you had to read the whole page and add it up yourself.
- The answers are worked out from the same published records as the sections below, so the two can't disagree.

### Blank cells no longer pass for flat days

- **Fixed:** a blank cell was read as a 0% day, so blanking the worst days made a strategy look better with no warning. In
  our test, noise went from "Unproven" to "Promising". Those dates are now left out and flagged, and more than 1% of them
  is a "Data problem". Write 0 for a day with no change.
- **Fixed:** a comma at the end of each line, common in spreadsheet exports, counted as another version tried and could
  raise the score. Empty columns are now ignored.
- **Fixed:** one blank in an account balance made the whole file a "Data problem". The change now carries over.
- The API refuses `null` in a list of returns instead of reading it as 0%.
- Files with blank cells or empty columns can get a different verdict and report number than before.

### A spreadsheet with a column for each strategy

- **Fixed:** "Screen many strategies" ranks every column of such a file. It used to rank the first and count the others as
  versions of it, without saying so.
- **New:** the page says which columns it found, and one click reads them as versions of one strategy instead. Versions
  are tested for overfitting together.
- Strategies in one file can start on different days.

### Many strategies in one file, written your way

- **Fixed:** a file with a `strategy_id` column can now use day-first dates, decimal commas, percent signs, semicolons or
  tabs. Day-first dates used to mark every strategy "Data problem", and semicolon or tab files were not split at all.
- **New:** "Screen many strategies" lists how your files were read, above the ranking.
- **New:** Track forward shows how it read your live results and asks before adding them, whenever the file had to be
  interpreted. Added results can't be changed later.
- **Fixed:** more than 200 strategies were cut to 200 without a word. The page now says how many were left out.
- **Fixed:** the same strategy name in two files opened the wrong report. The second is now called "alpha (2)".
- **Fixed:** accounts numbered in a `strategy_id` column (101, 102) are read as separate strategies.
- "About 1 more months" now reads "About 1 more month".
- **Fixed:** the short messages at the bottom of the screen no longer block a click on the button underneath them.

### A shorter home page on phones

- **New:** the seven "Catch what backtests hide" cards are one row to swipe on a phone, with arrows and a count. They used
  to be a stack almost five screens tall.
- On phones the first of those cards lists the top three applicants instead of five.
- The gaps between sections are smaller on phones. In all, the page is about 17% shorter at 390px.
- **Fixed:** the text of the three benchmark figures touched the edge of its panel on phones and tablets.
- "Point at a layer" no longer appears on touch screens, where there is nothing to point with.

### How many tries can a result survive?

- **New:** Screening reports and Backtest results show how many versions you could have tried before luck explains the
  result. One scale marks where luck is unlikely, where it is possible and where it does as well, with your own count on it.
- It appears only when there is a gain to explain and the data has no critical problem.

### Screening: paste your numbers

- **New:** copy a date column and a returns column from a spreadsheet and paste them on Screening. No file is needed. The
  box says what it found (how many returns, which dates, percents or decimals) before you check anything, and Ctrl+V works
  anywhere on the page.
- **New:** pasted cells and files can use day-first dates, month names, decimal commas, % signs, brackets for losses,
  newest row first, and no column names. The report lists how the data was read.
- **Fixed:** a day-first date such as 31/12/2024 was read as "month 31", and in a trade log 31.12.2024 was dropped without a
  word. Screening now reads both, and the engine refuses a date it can't read.
- **Fixed:** cells such as "0.5%" under a column name without a % sign were read as 50%.

### Overview: the answer first

- **New:** Overview opens by answering "Does it work?": the verdict so far, what held up, what did not and what is still
  open, each with a link to its evidence. The words are chosen by the published records and change with them.
- The "No live prices" panel moved from the top of the page to the bottom.
- **Fixed:** the current allocation showed six of its fourteen rows and hid the rest in a scrolling box. All are in view.
- **Fixed:** a large empty area beside "Evidence at a glance". That table now has the full width, with one line per test.
- "EW" and "DD" in that table are now written out.

### Evidence: every column in view on a phone

- **Fixed:** on phones, all five results tables on Evidence ran off the edge. The worst drawdown, the luck-adjusted Sharpe
  and the "Likely overfit" verdict were the parts out of sight. Each version's name now has a line of its own with its
  figures under it, and the verdict beside it. The same tables on the Strategies page change with it.
- **Fixed:** the paper record's table was also cut off on tablets.
- Screen readers still read these tables' rows and headings in the narrow layout, and the holdout and backcast tables now
  have names.
- In the paper record's table, "Observations" now reads "Days booked".
- The plain-words guide no longer touches the timeline card below it.

### Strategies: settings in plain words

- **Fixed:** the Settings tab showed code names and raw values, and never showed what the champion does. It now lists what
  a version changes, in words, beside the champion's own setting. The settings they share are one click away.
- **Fixed:** Backtest ran "Core and satellite" with idle cash earning nothing. The version is defined with idle cash in
  T-bills, and now runs that way. The paper record and the published tests always did it correctly.
- **Fixed:** the settings listed for "Core and satellite" left out the T-bills.
- On Backtest, "Fixed by the version" uses the same words and marks what the version changes; before, most versions looked
  the same as the champion there.
- If prices for the T-bill fund are missing, Backtest says so instead of running with cash at 0%.
- Benchmarks say what they hold, instead of offering a comparison that was not there.

### Backtest: results that say when they are out of date

- **Fixed:** changing a setting after a run left the old results on screen as if they were current. A note now lists what
  changed, with a "Run again" button.
- **Fixed:** on phones and narrow windows, the out-of-sample columns of "Performance by segment" were off the right edge.
  Each benchmark now sits under its strategy figure, so all three periods are in view.
- The six headline figures fill whole rows at every width, instead of leaving one alone on the last row.
- **New:** a second run shows what the change did to each headline figure, before and after.
- **New:** the page's address holds your settings, so a reload or a shared link brings them back. "Copy link" is in the
  Reproducibility card. Opening a link never starts a run.

### Screening: results follow the rules on screen, and tracked records are safe

- **Fixed:** changing your pass rules after screening many strategies left the old pass and fail marks in the table. It
  now answers at once, says how many passed before, and keeps your sort, filter and open report. An empty rule is off.
- **Fixed:** "Remove" in Track forward deleted a chained record with no way back. It can now be undone until you leave
  the page.
- **Fixed:** tracking the same report twice made a second record, or replaced the first. The one record is now kept.
- **Fixed:** on laptop-sized windows, the values in "Key numbers" were hidden under the next column.
- **New:** when you change a setting, the report shows what it did: each figure that moved, before and after.
- Screen readers hear one line about a new result instead of the whole report or table.

### Screening: every year shown, honest costs, and settings that take effect

- **Fixed:** a file checked after trying a sample was judged by the sample's name, versions tried and turnover. The form
  now goes back to what it held before, keeping anything you changed yourself.
- **Fixed:** without a turnover, the report showed a trading-cost table in which costs changed nothing. It now shows how
  much cost per side would erase the return, for accounts traded twice a year up to every day.
- **New:** changing a setting (versions tried, dates, turnover, challenge rules) checks the same returns again straight
  away. Before, you had to choose the file a second time.
- **New:** "Year by year" shows each calendar year against the benchmark, under the consistency score it explains.
- With a turnover given, the cost table also says what cost would erase the whole return.

### Backtest: how fragile is this result?

- Every run now ends with the two checks a Screening report has: what is left without the best 1, 5 and 10 days, and how
  deep the worst fall could have been if the same days had come in another order.
- **Chart labels:** Backtest charts were drawn wider than the space they had, which shrank their labels to 10px; they are
  now drawn at their real width and drawn again when the window changes (a turned phone used to leave them tiny). Large
  dollar amounts no longer lose their "$", and the in-sample and out-of-sample marks no longer run off a phone's chart.
- The score ring's "skill score" caption is larger (it showed at under 9px), as are the landing chart's depth figures.
- **Tests:** the check for small chart text measured Backtest before any run, so it saw no charts. It now runs a backtest
  and a Screening report first, at phone and desktop widths and after narrowing the window.

### Screening reports: readable on phones, tidier on desktops, and the falls that could have been

- **Growth chart:** drawn at the width it is shown. On a phone its labels used to shrink to about 4px; they are now 11px
  everywhere, and the chart is redrawn when a phone is turned. The axis uses round values (0%, +100%, +200%).
- **How deep the worst fall could have been:** a new section replays the same returns 500 times in another order and shows
  the reported worst drawdown against the middle and usual range. It says when the record had a kinder order than most.
  Descriptive only: no verdict or score changes. Also in the summary download and the API (`stats.drawdowns`).
- **Tables:** the short ones sit two by two on wide screens, so labels and numbers are no longer a screen apart. All of
  them now have the same frame, and their notes no longer touch them.
- **Form:** on phones, the help button for "Account size" stays beside its label.

### Screening reports: what is left without the best days

- Every report with at least 100 active periods now has a "Without its best days" section: total return and Sharpe after
  removing the best 1, 5 and 10 periods, and how many it takes to erase the whole gain.
- That count is compared with evenly spread returns of the same average and volatility, because every record looks worse
  without its best days. The report says so plainly when the profit leans on a few big wins.
- It is descriptive: no verdict or score changes. It is also in the summary download and the API (`stats.concentration`).

### Decorative clock icon hidden from screen readers

- Evidence's "0 trading days booked so far" state drew a clock icon that a screen reader announced as an unnamed image.
  It is now hidden from assistive technology. A browser test checks that no large graphic on the landing page, Overview,
  Strategies or Evidence is both unnamed and exposed.

### Data tables are named for screen readers

- Overview, Strategies and Evidence tables were announced as just "table". Each one now takes the title of its own card or
  section as its accessible name (for example "Current allocation", "Evidence at a glance", "Forward paper record"),
  unless the page already named it. A browser test checks Overview and Evidence.

### Progress notes

- `docs/PROGRESS.md` records tonight's shipped fixes and the audits that found nothing, so later runs do not repeat them.

### A returns file with stray text now says which column and row

- A strategy column that was mostly numbers but had a few entries like "n/a" or "Infinity" was rejected with "No numeric
  column found", which sent people looking for a missing column. It now names the column, how many values are not numbers,
  and the first bad row and cell. A unit test covers it; a file with nothing numeric keeps the old message.

### Finger-sized sliders and file buttons on phones

- The landing page's three demo sliders were 23px tall and the Screening "choose a file" buttons 20px. On touch screens the
  sliders are now 44px tall and the buttons carry a larger invisible tap area. A phone-size browser test checks both.

### Privacy, Terms and empty-certificate pages print legibly

- Bold labels on the at-a-glance grids of Privacy and Terms, and the heading and steps of the empty certificate page, were
  written as plain white for the dark page and printed invisibly. In print they now use the dark text colour. A browser
  test checks each one.

### The landing page now prints

- Printed or saved as PDF, the dark landing page came out as pale words on white paper, with its not-yet-scrolled blocks
  still invisible and ten near-empty sheets. In print it is now plain ink on white, every block shown, no black footer,
  and the animated canvases left out (12 readable pages instead of 15 mostly blank ones). A browser test checks it.

### Empty research files no longer crash the landing page or Evidence

- If a research file loaded as valid but empty JSON (for example after a bad deploy), the landing page and the Evidence page
  threw while drawing the strategy-zoo section. Both now skip that section when it has no rows. A browser test loads all
  six data pages with every research file emptied and fails on any script error.

### Docs

- The README said 163 unit tests and the company overview said 160 unit tests and 19 browser suites. The real numbers are
  166 and three; both now say so.

## 2026-12-23 (afternoon)

### Small links are easier to hit with a mouse

- The legal links, the card links, the mail and evidence links and the Compass name in the header and footer were 15 to 23 px
  tall for a mouse (phones already had a bigger area). They now answer a click a few pixels outside their text, so every
  one is at least 24 px tall as a target. Nothing moves. A browser test checks it.

### Collapsible panels look collapsible

- The screening rules and the plain-words guides (Evidence, Backtest, Screening reports) are `<details>` panels, but their
  summaries are block or flex boxes, which drop the browser's triangle, so nothing said they open. A small chevron now
  shows it and turns when the panel is open (it only animates when motion is allowed). A browser test checks it.

### Support for "more contrast"

- When the system asks for more contrast (`prefers-contrast: more`), borders and gridlines are firmer and the grey
  secondary text is lighter. Nothing changes otherwise. A browser test checks both settings.

### Pages say so when scripts are off

- Overview, Strategies, Backtest, Evidence, Screening and the certificate page are drawn by script and showed only
  their headings with scripts off (the certificate page said "Checking the signature…" forever). Each now shows a short
  note that it needs JavaScript. Nothing changes when scripts are on. A browser test covers all six.

### Signed certificate: no false "copied"

- Screening's "Get a signed certificate" said the badge Markdown was copied even when the browser refused the clipboard.
  It now says so when the copy failed and points to the certificate page's address. A browser test covers it.

### Backtest: finish no longer announced twice

- The bearing test could read its samples one frame before the sampler saw the final write (72.01 against 72), so it
  failed on a fast machine. It now waits two frames first.
- The backtest's own toast already says a run finished, so the new status line now only says where the results are
  ("The results are below the form.") instead of repeating it. Start and failure messages are unchanged.

### Docs

- `docs/PROGRESS.md` lists what is waiting on the owner (Tiingo key, Alpaca keys, computer folder) and the landing-page
  paint finding, so the next session does not repeat the measurement.

### Backtest runs are announced to screen readers

- **Backtest.** The results appear below the form, away from the Run button, and nothing told a screen-reader user
  that a run had started, finished or failed. A hidden status line now says "Running <version>", "Backtest finished:
  <version>. The results are below the form." (naming simulated prices when that is what ran), or the reason it
  could not run. Sighted users see no change. A browser test covers it.

## 2026-12-23

### Three new challengers are registered, not yet run

- **Algorithm.** With the owner's "yes, add challengers", three ideas are now pre-registered (A-007 to A-009 in the
  experiments log): fixing the way the last two groups of funds are joined, a trade buffer that follows each fund's own
  volatility, and a brake that cuts the book when it is well below its own high. Each is a new option that is off by
  default, so the frozen champion and every book already in the record give exactly the same numbers as before.
- **Not run yet.** The study needs a Tiingo data key, which this session did not have. Nothing is claimed about how
  any of them performs. `npm run challengers` runs them once a key is in `.env`.

## 2026-12-19

### Strategies no longer mislabels versions when the record is missing

- **Strategies.** If the paper record file does not load, every version used to read "Experimental", which wrongly
  suggested none had been tracked. They now read "Status unavailable", with a note to reload.
- Audit of 10 pages at 4 sizes was clean, and the search palette holds up at 150% to 200% text on phone and desktop.
- A unit test and a browser test cover the new wording.

## 2026-12-18

### Printed pages are readable; missing records are said out loud

- **Printing and PDFs.** The accent word in every page title and the verdict words on certificates ("Likely overfit",
  badges, pills) used pale colours made for the dark page, which almost vanished on white paper. On paper they now
  use darker colours.
- **Overview.** If the paper record file does not load, the performance note now says so instead of leaving empty tiles
  that looked like nothing had been booked yet.
- **Landing page.** If the published records do not load, the results section says so rather than staying blank.

## 2026-12-17 (night)

### Search finds the plain-words guide; Overview holds still on phones again

- **Search.** Pressing Ctrl+K (or tapping the search icon) and typing "glossary", "meaning" or a term such as "drawdown"
  now offers "Terms in plain words". It opens the Evidence page with the guide already open. Before, the guide was only
  reachable by scrolling to it.
- **Overview on a phone.** The market note under "Market overview" became one line after yesterday's wording change,
  but the page still reserved two lines for it, so the cards below jumped up by 18px as the page loaded (layout shift
  0.011). It now reserves one line, and the shift is 0.
- **History notes.** Seven dead file links in the old progress log are now plain names marked as no longer in the
  repository.
- Two new browser tests cover the search entry and the Overview shift.

## 2026-12-17

### Clearer Evidence, a less templated landing page, and one honest "no live prices"

- **Evidence.** A collapsible "New to these terms?" guide explains Sharpe ratio, worst drawdown, volatility, holdout,
  backcast, tries, luck-adjusted, p-value, bps and the paper record in plain words. The wide tables on a phone now
  scroll sideways inside their card with an edge fade, and can be reached with the keyboard.
- **Overview.** "No live prices" is said once in full in the Market panel; the header chip stays as the status light, and
  the page header says "Paper record to <date>". Navigation, header and footer links have clearer focus rings and a
  small press state (off under reduced motion).
- **Strategies.** The Sharpe number in the list now says where it comes from: the cross-market check on 25
  never-used funds, one run. It is not the holdout and not the paper record.
- **Landing.** The three identical record cards now have a lead result (Holdout 1.28 is the big one); the benchmark
  cards are a ruled strip instead of boxes; the closing link points to the repository, not its issue list; the
  "( Set a heading )" label reads "( Check before you sail )"; the phone hint says "Swipe the strip".
- **404 page** now carries the same strict content-security policy as the other pages.
- **Tests and docs.** New browser tests cover the Backtest retry state, both plain-words guides, the bps note and the
  hero strip. The README test count and one dead command in the playbook are corrected.

## 2026-12-16 (later)

### Clearer Backtest and Screening, steadier Overview, a stronger landing hero

- **Backtest no longer hangs if the calculation engine cannot start.** It now says so, says nothing was recorded, and
  offers "Try again". Before, "Running…" stayed on screen forever.
- **Plain-words guides.** Backtest has a collapsible "Reading these numbers in plain words" (Sharpe, CAGR, drawdown,
  turnover, cost drag, in-sample vs out-of-sample); Screening has "What do these columns mean?". The cost field
  explains basis points ("5 bps costs 5 cents on every $100 traded").
- **Overview.** The asset detail card stays in view while you read the list, and the "needs N days" cards are readable (they were faint grey on a nearly invisible track).
- **Strategies.** The Status card stays beside the long Methodology text on wide screens; list sub-lines are 12px.
- **Landing.** The "50 ETFs / 17 versions / 1996–2026" strip is now three large serif figures, and the smallest
  decorative labels (9 to 10px) are 11px with more contrast.
- **Two calculation bugs fixed** (found by review, each with a test that failed first): the risk report returned NaN
  when the benchmark was empty, and a missing price change could write NaN into a paper-record book. The champion's
  results are unchanged.

## 2026-12-16

### The site works when the reader's browser text is set larger

People who raise their browser's text size (or whose phone does) got a broken layout. Tested with the default text at
24px and 32px (the normal size is 16px):

- **Wide windows now switch layouts at the right time.** The page changed layout at fixed pixel widths, so large text
  never triggered the narrow layout. At 24px text a 1280px window lost its "Check a trader" button and search, 623px
  off the right edge. Every width breakpoint is now in `em`, so a window with large text gets the layout it would
  have if it were narrower. At the normal text size nothing moves.
- **Phones at large text no longer cut things off.** The Backtest form was 84px too wide, so its Run button was cut
  off. The footers cut "Methodology" in half. Status badges on Evidence, Lab and Screening ("Insufficient
  observations"), the Screening file name line and the landing page's values column ran past the edge. They now wrap
  onto a second line, and the footer drops to one column when two do not fit. The Backtest form also no longer
  overflows its card between 540 and 600px wide at the normal size.
- **Windows High Contrast mode shows what is selected.** In forced-colours mode the browser removes background
  tints, so the chosen period, the current strategy, the current page in the menu and the chosen tab all looked the
  same as their neighbours, and every tab but the chosen one was underlined. The chosen option is now filled,
  outlined or underlined in the system highlight colour.
- Two new browser tests cover large text (no text runs past the screen edge on six pages at 24 and 32px) and forced
  colours (the chosen option differs from the rest).

## 2026-12-15

### Pages hold still while they load, on big screens and in-between sizes

Earlier fixes kept the pages still at the four sizes the nightly check uses. Checking other sizes found more pages that
jump as they load:

- **Strategies and Evidence on tall screens.** The footer appeared in the middle of the screen while the page loaded,
  then jumped away as the content arrived. The layout-shift score was 0.13 on Strategies at 1280×1300; Google counts
  anything over 0.1 as poor. The score was 0.07 on Evidence. Both pages now hold the room their content will take, and
  the Strategies list shows faint rows while it loads. The score is now 0 on both.
- **Overview and Backtest between 800 and 1020px wide.** The status line under the title appeared after the first
  paint. It no longer fitted beside the introduction, so it dropped to a line of its own and pushed the page down 38px.
  At those widths it now has its own line from the start.
- **The monospaced font loads with the page.** Labels, buttons and numbers set in it now arrive with the first paint.
  Before, they re-flowed when the font arrived, which nudged the Backtest and Screening forms by 3 to 7px.
- **The landing page's "Screen 30 traders" list.** The list grew when its results arrived: by 48px on 320px phones and
  by 16px at 521 to 525px wide. It now holds its finished height at every width, and its rows keep to one line on the
  narrowest phones.

### The champion's health checks line up

On the Evidence page each health check reads: its name, a status badge, then an explanation. A short badge ("Yes") pulled
its explanation 123px to the left of the others. All three explanations now start in the same column. On phones the
layout is as before.

### "Who it is for" pictures between 400 and 530px wide

Last night's fix kept these pictures' words at 11px or more on phones and tablets. Between 400 and 530px wide, a large
phone on its side or a narrow window, they were still 9.7 to 10.9px. The tighter framing now applies there too, so the
words show at 11px or more at every width from 360px up.

### Tests

New browser tests check:
- the layout shift on Strategies and Evidence on tall screens, and on Overview and Backtest at 900 and 1000px;
- that every page preloads both fonts;
- that the "Screen 30 traders" list keeps its height at 320 and 522px;
- that the health checks share their columns on a computer and keep their phone layout.

The "Who it is for" check now covers 540, 480 and 460px as well. Each new check fails on the old code.

## 2026-12-14

### The Strategies list is easier to scan

Each row in the Strategies list showed the name with its status badge beside it. The badge took most of the row, so
6 of the 24 names broke over two lines on a computer and 14 on a phone. "· Sharpe 0.52" often started a line of its own.

- Each row now reads: the name, then what it does, then its status on the left and its Sharpe on the right.
  - No name wraps.
  - The Sharpe values line up down the right edge, so they can be compared at a glance.
- On a computer the list scrolls inside its card.
  - It now fades at the bottom while more strategies are below. It used to stop at a row cut in half.
  - It fades at the top once scrolled.
- A link to one strategy, from search or the Evidence page, now scrolls the list to it. Before, the strategy was
  selected but out of sight further down the list.

### The "Who it is for" pictures can be read on phones and tablets

The pictures beside the landing page's "Who it is for" list were drawn at one size and shrunk to fit. On a tablet their
words came out at 6.5 to 8.5px, and on a phone at 5.5 to 7.5px.

- On a narrow screen each picture is framed more tightly, and its small words grow back as far as the picture has room.
  They now show at 11px or more on phones from 360px wide up.
- Below 760px the list and the picture share one column. The picture gets the full width instead of a 257 to 315px
  strip beside the list.

### Clearer "i" marks

The small "i" buttons that explain Overview's figures and Screening's fields used a 9px monospaced letter that read as a
speck. They are now an italic serif "i" at 12px, in the same face as the accents in the page titles, and they brighten
on hover and keyboard focus. The area that answers a pointer is 25px across, and 33px on a touch screen.

### Smaller fixes

- **Overview.** The allocation table scrolls inside its card. It now fades at the bottom while rows are hidden below,
  instead of cutting a row in half.
- **Landing page.** On phones, the night chart's "N" and the file name on the layer stack are now 11px. They were 9 and
  10px.
- **404 page.** The chart's two labels stay at 11px on the narrowest phones. They were about 10px at 360px.

### Tests

New browser tests check:
- the Strategies rows at two computer and two phone sizes: no name wraps, status and Sharpe share a line, the list's
  fades, and links to one strategy;
- every "Who it is for" picture at seven widths: no word under 11px, nothing cut off, nothing under the caption;
- the 404 labels, the "i" marks and the allocation fade.

Each new check fails on the old code.

### The night chart can be read at every screen size

The landing page's chart of "the backtest passage" is drawn once, large, and shrunk to fit the screen, and its words
shrank with it. On a 1024px laptop screen the place names came out at about 10px, the waypoint numbers at 7px and the
"Illustration · not to scale" line at 6px. On a phone the names were about 10px, the numbers 6px and the title 9px.

- The words now keep a readable size at any width.
  - Place names and waypoint labels stay at 12 to 13px.
  - The waypoint numbers and the chart's title block stay at 11px or more.
  - The waypoint markers and the title block grow with the words on smaller screens.
- "Illustration · not to scale" now sits under the map at every width, at the size of the site's other labels. It
  used to be a tiny line inside the title block. The map is a little smaller to make room, so the section still fits
  the screen.
- On a phone, the labels for waypoints 1, 2 and 3 move so that none overlaps another label, a marker or the course.

### Small chart words brought up to 11px

- **Landing page.**
  - The words on the verdict dial, the luck curve's axis numbers and the strategy zoo's axis are now 11px or more.
  - The dial's "luck" and "skill" are no longer cut off by the edge of a phone screen.
- **Evidence.** The strategy zoo and backtest-shortcuts charts were drawn wider than their cards on tablets and then
  shrunk, so their numbers showed at 9px. They are now drawn at their card's width and redrawn when the window
  changes size. The timeline's years are 11px on wide screens too.
- **Overview.** The word "invested" in the allocation ring.
- **Backtest.** The chart axes, the in-sample and out-of-sample labels, and the placeholder shown before the first run.

### The header holds still while it loads

The market-data and paper-record chips at the top right first showed "…". When their values arrived, they grew and
pushed the buttons beside them sideways, by 13 to 73px depending on the screen width. Each value now has a slot as
wide as the text it usually gets, so nothing moves.

### Settings close with a tap outside, on iPhone too

On an iPhone, tapping plain text outside the settings panel did nothing, because Safari sends no click for that tap.
The panel now closes on any tap or click outside it, and when keyboard focus moves out of it.

### The strategy zoo's dots slide without nudging the page

In the landing page's strategy zoo, each dot slides from the reported result back to what is left after counting the
tries. The dots moved by changing their place in the page layout, so the browser counted every frame as the page
shifting. They now slide by transform, with the same motion and no layout shift. The page's layout-shift score on a
laptop went from 0.024 to 0.0003.

### Tests

Five new browser tests cover these changes:

- the chart's word sizes, overlaps and caption at six widths;
- chart words under 11px on the four pages;
- the header chips while the status loads;
- the settings panel and taps outside it;
- the zoo's dots.

Each test fails on the code from before this change.

## 2026-12-13

### Logbook drawings: arms stay on when the figures move

The people in the landing page's logbook act out their moment when a card comes into view or the pointer rests on it.
Their arms came off while they moved. On the 2015 card the traders' raised arms floated away from their bodies, and
the coin maker's hammer arm drifted far from the shoulder. Each arm turned around a point measured on the whole
picture instead of on the figure, so it swung around a spot well away from the body. Some arms also slid instead of
turning.

- Every moving arm now turns at its shoulder and bends at its elbow, so it stays joined to the body the whole way
  through. The hammer comes down onto the coin, the traders signal and wave, the handshake pumps, and the typists'
  hands tap the keys.
- A browser test freezes each moving arm at ten points in its motion. It fails if a shoulder or elbow comes apart by
  more than half a pixel, or if an arm stops moving.

### Motion on the tool pages: things move from where they were to where they go

Until now almost every change on the tool pages was instant. Picking another strategy or period, sorting a table or
running a backtest again swapped the page in one frame. Now each change shows where things went, and every animation
ends exactly on the final text and lines. With Reduce motion on (the system setting or the site's own switch),
everything is instant again.

- **Every page.**
  - The underline under the current page in the header glides to the next page as you move between pages.
  - The bearing beside each page title swings like a compass needle, from the last page's heading to this one's.
  - Settings, the command palette, tooltips and the phone menu fade out as smoothly as they open.
- **Strategies.** The highlight in the list travels to the strategy you pick, its page rises into place, and the tab
  underline slides to the tab you choose.
- **Overview.** The period switch's pill slides to the period you pick. The figures count from their old values to
  the new ones, once the forward record has enough days to show them.
- **Evidence.** Sorting the cross-market table moves each row to its new place, so you can follow a version up or down.
  The card for the version you pick rises in.
- **Backtest.** A second run no longer blanks the page.
  - The last results stay on screen, dimmed, while the engine works, and the button says "Running…".
  - Then every figure counts from its old value to its new one, and changed cells in the segment table glow for a
    moment.
  - Each chart line moves to its new shape.
- **Screening.** A verdict arrives in order.
  - The score ring fills while the score counts up, then the verdict lands.
  - The Sharpe ratio after the luck correction counts down from the one reported.
  - Screen readers hear the finished report once, not every passing number.
  - Rows in the batch table glide when sorted or filtered.
- **How it is built.** One small shared file, `ui/motion.js`, with no new dependencies. It has its own unit tests, and
  the browser tests check each animation with motion on and with Reduce motion on.

### Algorithm: the two turnover fixes together, now a challenger; site: a night chart, quieter headings, plain footers

**Algorithm (study A-006).**
- **What was tested.** Two earlier studies each found a change that made the trend book trade less and score better on
  the training years. A-004 moves only half-way to the new weights at each rebalance ("half-way trading"). A-005 gives
  each fund's trend rules equal weight. A-006 asked whether the two add up. The question, the expected results and the
  rule for acting on them were written down and committed before the run, as the research protocol requires.
- **How.** It was run once, on the training years only (February 1996 to December 2023), on the 25 funds, over 21
  rebalancing calendars. The years from 2024 on were not touched.
- **The result: they mostly add up.** The average Sharpe ratio over the 21 calendars was:
  - 0.53 for the champion;
  - 0.57 with half-way trading;
  - 0.60 with equal rule weights;
  - 0.63 with both.

  With both, the book trades half as much (2.0 times its value a year, against 3.7). Its worst drop is smaller (15.4%
  against 17.6%). It scored higher than the champion on 20 of the 21 calendars; on the other one it was lower by less
  than 0.01. Under A-003's realistic accounting (20 basis points a trade, trading the day after the signal), its
  Sharpe ratio was 0.57 against the champion's 0.43, and higher on all 21 calendars.
- **So it is now a challenger: "Equal rules, half-way trading" (`equal-partial`).** The rule fixed in advance held. It
  beat each fix alone, and its worst drop was no more than 2 points deeper than the champion's. It is listed on
  Strategies with the other challengers.
- **The champion has not changed.** Its fingerprint test still passes. A challenger can replace it only on days after
  it was registered, under the promotion rule.
- **Read these numbers with care.** This is the third look at the same 28 years: A-004 and A-005 chose the two parts on
  these years. It is a reason to watch the combined book on unseen days, not evidence that it is better.
- **Its forward record has not started.** The paper record has been stuck at 3 December since its Alpaca data keys
  were rejected. Until the keys are renewed in the repository's GitHub settings, no book adds forward days.

**Site: more its own, less clutter.**
- **The home page opens on a night chart.** The field of random characters behind the headline is gone. In its place
  is a nautical chart at night, with depth contours and soundings, lit by a slowly drifting light that leans toward
  your pointer. The seabed is invented and fixed: it is decoration, not data, and screen readers skip it. On a wide
  screen the chart stays dim under the headline, so the words are never read through soundings. With Reduce motion on
  (the site's switch or the system setting), the chart is drawn once and holds still.
- **Headings rise out of a blur, word by word.** Before, their letters scrambled through random characters. Only
  the words' opacity and sharpness change, so no line moves. With Reduce motion on, headings appear at once, as
  before.
- **The home page takes less scrolling.** The compass tile, the "how it works" stack and the eras strip each stay
  pinned for a shorter stretch. On a 1440 × 900 screen the page is 1,744 pixels shorter (18,351 instead of 20,095).
- **The other pages end with a plain footer.** The moving heading tape and the giant Compass wordmark now appear only
  at the foot of the home page. On the other pages, the empty space above the footer is 120 pixels instead of 184 on a
  wide screen, and 80 instead of 120 on a phone.
- Browser tests cover each of these:
  - the chart's light drifts, and holds still with Reduce motion on;
  - a heading surfaces word by word, and gets its own text and markup back afterwards;
  - the other pages' footers have no wordmark, and the home page keeps it.

### Site: a menu that closes, files Screening can read, a timeline that holds still

- **The menu on a phone or tablet closes the way you expect.** Before, only another tap on the menu button closed it. Now:
  - a tap outside the menu, or Escape, closes it;
  - opened from the keyboard, it moves you to its first link. The links come before the button in the page, so Tab from the button used to skip past them;
  - moving out of the menu with the keyboard closes it;
  - on a phone turned on its side, the menu scrolls inside itself. It is taller than the screen there, and its last link, "Screening", was cut off at the bottom;
  - on a touch screen, the Compass name in the header and footer answers a tap up to 12 pixels above and below it. The one in the header is only 23 pixels tall.
- **Screening reads more of the files that spreadsheets and trading platforms save.** This applies to all three places Screening takes a file: checking one strategy, screening many, and adding days to a tracked strategy.
  - Some exports save text as UTF-16 without a marker at the start of the file. Screening stopped at the first date of such a file ("Row 2: "2014-01-02" is not a date"). It now reads it like any CSV.
  - Accented letters and "£" or "€" signs in files saved by older Windows programs showed as "�". This includes strategy names in a batch file, so "Stratégie €" showed as "Strat�gie �". They now show as written.
  - A file that isn't text gets a plain reason and what to do instead. An Excel workbook, a PDF, a picture or a MetaTrader statement saved as a web page used to get a misleading message, such as "Need a header row and at least two rows of data". A workbook now gets "“book.xlsx” is a packed file, such as an Excel workbook (.xlsx) or a ZIP archive, not text", followed by how to save it as CSV.
  - In "Screen many", such a file is named and left out, and the other files are screened.
- **Screening several ordinary files gives one row per file.** In a file laid out like the examples (date, strategy, benchmark), Screening took the column called "strategy" for strategy names and split the file by it. Two such files came out as 200 "strategies" of one or two days each. A "strategy" column that holds numbers is now read as returns, so each file is one strategy, named after the file. Files with a column of strategy names are split as before.
- **Evidence's timeline holds still while the page loads.** Before, the space kept for it while loading was a fixed height that no longer matched the drawn timeline. When the timeline arrived, everything below it moved:
  - down about 35 pixels on a tablet or laptop;
  - up 87 pixels on screens a little narrower than a tablet;
  - by up to 33 pixels on phones and small tablets.

  Now:
  - the key and the note under the timeline are in the page from the start;
  - the space kept for the chart is exactly the height it is drawn at.

  At 768 pixels wide, the layout shift fell from 0.015 to 0.0006. What remains is the header's data chip filling in.
- **On a phone, the timeline's text is full size.** The timeline was drawn 32 pixels wider than its card and shrunk to fit, so its 10- and 11-pixel labels came out at about 9 and 10 pixels. It is now drawn at the card's inner width. On a phone, the years and the row names are also a size larger, at 11 and 12 pixels.
- **The smallest labels are now the same size as the site's other labels, 11 pixels.** They were 9 to 10.5 pixels:
  - on the home page: "score" in the score ring and the "Sharpe as reported", "After … tries" and "Worst drop" labels under it, the sample buttons on a phone, the "Illustration · not to scale" captions on a phone, the "MT5 statement → Daily returns" example, the "files uploaded / cookies / analytics scripts" counts, the pass and breach odds under the prop-challenge bars, and the captions over the comparison bars;
  - across the site: the "Simulated" stamps, the timeline's key, and code such as `npm run zoo` in small notes.

  The labels fit their boxes at every width from 360 to 1440 pixels. The "i" marks are icons and keep their size.
- **Reduce motion now stops Screening's outcome cloud.** With the site's Reduce motion switch on, the cloud kept turning, and Screening and Backtest still scrolled smoothly to their results. Both pages checked only the system setting. They now follow the switch too.
- Browser tests cover each of these changes, and a unit test covers the batch split. Run against the previous version, the new checks fail. There are two exceptions:
  - the check for UTF-16 with the marker passes, because Chrome already read those files;
  - the Escape check passes only because an earlier failure had left the menu shut.

## 2026-12-12

### Site: charts you can read with a finger, links you can hit, notes you can read

- **Backtest's charts show a day's values on a phone.** With a mouse, pointing at a chart shows that day's values in every chart. On a phone, the browser took a finger sliding along a chart for a scroll, so the charts never showed a value. Now a tap or a sideways slide along a chart shows that day in every chart. The reading stays after you lift your finger, so you can scroll down to the drawdown and rolling charts at the same date. A swipe up or down still scrolls the page, and a tap anywhere else puts the charts back to their latest values. On a touch screen the hint above them says "Tap or slide along any chart".
- **Screening's growth chart keeps its reading.** On a phone the values vanished as soon as your finger lifted, and the hint said "Hover the chart". The reading now stays until you tap somewhere else, and the hint says "Tap or slide along the chart".
- **The outcome cloud keeps turning on a phone.** A swipe across Screening's turning cloud started a drag, and when the browser turned the swipe into a scroll, the drag never ended, so the cloud stopped turning for good. It now starts turning again, and a sideways drag turns it, as with a mouse.
- **Hints say "tap" on a touch screen**: "Tap a bar for details" on Evidence, and "Tap a column to sort, a row for its full report" in Screening's batch results.
- **Small links are easier to tap on a phone.** The names in Evidence's paper-record table and in Overview's "Evidence at a glance" were 17 pixels tall. The home page's "Open screening" link, GitHub address and legal links were 15 to 19 pixels tall. On a touch screen:
  - a name in a table answers a tap anywhere in its cell;
  - on a phone, Overview's tests are stacked as a list, and each test answers a tap anywhere in its entry except its badge, which still opens the badge's explanation;
  - the other links answer a tap up to 12 pixels above and below their text.

  Only the area that answers a tap is bigger; nothing moves, and no link's area covers another control. The "Live or forward-tracked" box on Screening is 20 pixels instead of 13.
- **Evidence's section bar fades at its edges on a phone.** The bar that jumps between the tests scrolls sideways on a narrow screen, and its edge cut a name in half: the left edge showed "ut", the end of "Holdout". The side with more links now fades out, so you can see there is more. At the bottom of the page, the bar also brings "Paper record" into view. Before, the bar marked it as the test you were reading but could leave it past the edge. With the site's Reduce motion switch on, the bar now jumps to the test you are reading instead of sliding there; before, it obeyed only the system setting.
- **Notes are easier to read on a wide screen.** Notes ran to between 110 and 142 characters a line, past the point where the eye easily finds the next line: the readings under Evidence's tables, the "record is behind" notes on Overview and Evidence, Screening's notes and the Privacy page. They now stop at about 100. The entry for 7 December said they already stopped at about 100, but the limit used a unit wider than an average letter, so lines ran to about 140.
- A browser test on an emulated phone covers each of these, and fails on the previous version.

## 2026-12-11

### Site: phones and touch screens get what a mouse gets

- **On a phone, the results cards no longer jump as they arrive.** Last night's arrival light was styled only for cards that lean under a pointer, and a phone has no pointer to lean them. On a phone, each of the six results cards on the home page ("Tested on our own algorithm first" and "The textbook rules, checked") grew by a line while its light ran and then shrank back, moving everything below it. Scrolling through the whole page on a phone added up to 0.18 of layout shift, the browser's measure of content moving on its own. The light also showed as a large blur beside the cards instead of running along their edge. It now runs around the card's edge as it does on a computer, and the page holds still: the shift is 0.
- **"How it works" shows all four samples on a phone.** The samples sat in one row that scrolled sideways with no scroll bar, so "Martingale" was hidden past the edge of the screen. On a phone they now sit in two rows of two under their "Simulated" label, and each button is 36 pixels tall, so it is easy to tap.
- **Screening's fields explain themselves on any screen.** What "Versions tried", "Stopped tuning on", "Turnover / year", "Account size" and "Consistency rule" mean was kept in a pop-up that only a mouse can show, so on a phone or tablet, or from the keyboard, the fields had no explanation. Each now has an "i" beside its name, as on Overview. It opens on hover, on a tap or from the keyboard, and a screen reader still hears just the field's name.
- **The prices chip in the header explains itself on a tap.** On a phone the chip shows only an orange dot, and its explanation was also kept in a mouse-only pop-up. It is now a button, so a tap, the keyboard or a pointer opens it. It explains in plain words that this site has no market data and never invents prices. Before, it showed the server's note about keys and its settings file.
- A browser test on an emulated phone covers each of these, and fails on the previous version.

## 2026-12-10

### Algorithm and research: the same share for each rule (experiment A-005)

- **Giving each of the ten rules the same share did better than fitting the shares every month (experiment A-005).** In each fund, the champion blends ten rules that follow or fade the trend. Every month it fits how much each rule counts from the past year, and a year is far too short for that: most of what the fit sees is noise. Published studies predicted this (DeMiguel, Garlappi & Uppal 2009; Carver 2015). A-005 tested one change, chosen before the run: the same share for every rule that has a forecast that day, with nothing fitted. On the training years, 1996 to 2023, over the same 21 trading calendars:
  - the mean Sharpe ratio rose from 0.53 to 0.60. It was higher on 14 of the 21 calendars, and lower on 7 by up to 0.05;
  - the worst fall was 16.5%, against 17.6%;
  - turnover fell by 16%, from 3.7 to 3.1 times the book a year;
  - with real holdings, next-day trading and 20 basis points a trade, the mean Sharpe was 0.51 against 0.43.

  The diagnosis held: the fitted shares used about 5 of the 10 rules at a time, put 43% on the largest, and moved 22% of the weight every month. Four of the five predictions were met. The fifth, a Sharpe change between −0.03 and +0.06, was missed on the upside. As with A-004, a better result than expected calls for more caution, not less. The gain is also less steady across calendars than A-004's, and only days nobody has seen will decide.
- **A new challenger, `equal-rules`**, is the champion with that one change. By the rule fixed before the run, it joins the forward paper record as a challenger, and it can replace the champion only under the promotion rule. The champion is unchanged. Equal shares were not combined with half-way trading; that would need its own pre-registration.
- **The per-fund model has a new weighting, `'equal'`**, off by default, so every other book is unchanged. Tests check that each share is exactly one over the number of rules with a forecast, that the scaling for diversification uses the champion's own formula, and that nothing looks ahead.
- **New command:** `npm run rule-weights`. Add `-- --write` to save `research/rule-weights.json`.

### Site: cards that move like things you can pick up

- **A light runs once around each card as it arrives.** On the home page, as a feature card or a case card lands, a light runs clockwise around its edge from the top-left corner, and its glow spills onto the card. It runs once, takes about a second and a quarter whatever the card's shape, and stops if your pointer reaches the card first. It costs almost nothing: the light is two small layers that only move and fade, so nothing is redrawn, and both are removed when it ends. On a processor slowed to a phone's speed, the page kept the same frame rate, within run-to-run variation. With reduced motion, or the site's Reduce motion switch, it never runs.
- **Cards have depth.** When you point at a card, its heading rises above its face and the rest of its content rises half as far, so it leans like an object rather than a flat picture.
- **Cards move at the same speed on every screen, with a little give.** A card's lean, lift and press used to move a fixed share of the way each frame. A 144 Hz monitor shows more frames each second, so it ran them two to three times as fast as a 60 Hz screen, and a busy computer that drew fewer frames made them drag. They now follow a spring timed in real time. A card lifts to 90% in about a tenth of a second on either screen (112 and 111 ms in the test; before, 293 and 102), and settles about half a second after the pointer leaves. The lean follows the pointer without overshooting; the lift and the press overshoot by a few percent and settle back. The drawn plates in the money logbook use the same spring.
- **Controls inside a card hold still.** Pressing a slider in a card, such as "Prop challenge replays" or "The luck correction", used to lean the card and press it in, so the slider slid out from under the pointer as you dragged it. A card now holds still while a control in it is pressed, and follows the pointer again once you let go.
- **Keyboard users can see which card they are in.** Tabbing into a card lights its edge and raises its shadow, as pointing at it does, without the lean.
- A browser test covers each of these, including that the arrival light never runs with reduced motion or the Reduce motion switch.

### Site: page fades that don't drop out, and Reduce motion from the first frame

- **Pages fade into each other on slow connections too.** Chrome decides whether a page takes part in the fade from the styles it has when it starts reading the page's content, and the site's styles could still be loading then. Whenever a page's own script arrived after its first frame, as it can on a slow connection, the page appeared with no fade and the browser logged an error. A small script at the top of every page now waits for the styles first. In a test that slows a page's script by a second and a half, the fade dropped every time before (4 of 4) and never after (0 of 4).
- **Reduce motion holds from the first frame.** The site's own Reduce motion switch was applied by each page's main script, so on a slow load the page could start animating before the setting took effect. The same small script applies it, and the Compact setting, before anything is drawn.
- Browser tests cover both, including a page whose script is held back.

### Site: a smoother home page that speaks only when asked
- **Scrolling past the "lucky pick" film is smooth on a phone.** The film drew all forty of its lines again on every frame. On a processor as fast as a mid-range phone's, that held the whole page to about 16 frames a second while the film was on screen. The grey lines never change, so they are now drawn once and reused, and the page keeps about 54 frames a second there. The picture is the same.
- **The glow behind the headline costs less.** Each frame it worked out a separate colour for each of up to a few thousand characters. It now uses 16 shades and changes only how bright each character is. On a laptop that is about a sixth less work, and the picture is the same.
- **Animations keep their speed on fast screens.** The film, the research marquee, the glow behind the headline and Screening's turning cloud moved a fixed step per frame. A 120 Hz phone or a 144 Hz monitor shows more frames each second, so it ran them two to two and a half times too fast: the film took 1.4 seconds instead of 3.3. They now move by the clock, at the same speed on any screen.
- **Screen readers no longer announce things you didn't ask for.** The film's day counter was announced on every frame, for as long as the film played. The demo cards that fill themselves in as you reach them ("Screen 30 traders", the sample report and the prop-challenge replays) announced their results too. Scrolling through the page without touching anything made about 60 announcements, besides the film's. Now nothing on the page announces itself. A card's results are read out once you press, type or slide something in it. The film's counter and the sliders' readouts are still on screen.
- **Overview's exposure bars are readable on a phone.** Squeezed between each name and its two shares, each bar was 40 pixels long, too short to tell 52% from 22%. On a phone, the name and the shares now share a line, and the bars use the card's full width beneath them.
- A browser test covers each of these.

### Site: explanations you can read, names in full, no zoom on an iPhone
- **The explanations behind the numbers can be read again.** Each number on Overview has an "i" that explains it. The explanation was drawn inside the box of numbers, which cuts off anything that reaches past its edge, so hovering an "i" in the top row showed only a sliver of it. On a wide screen, where all eight numbers sit in one row, none could be read. Tables could cut off the reasons behind their status badges in the same way. Explanations now open in a bubble of their own that nothing cuts off. It sits beside its "i" or badge, inside the screen and below the header.
- **On a phone, a tap opens an explanation, and a tap elsewhere closes it.** It opens inside the screen; before, a bubble near the right edge ran about 80 pixels off it. The "i" marks keep their size, but the area that answers a tap is now 32 pixels across.
- **Screen readers hear a badge's reason.** While a status badge's explanation is open, it describes the badge.
- **Long names in bar charts are shown in full.** In Evidence's cross-market check, "Expected-shortfall overlay" was cut to "Expected-shortfall ov…". A long name now takes a second line.
- **Headings no longer end on a single word.** A heading that wraps now shares its words between its lines. On a phone, "Backtest and trade-log screening" no longer leaves "screening" alone, and the same goes for headings on Evidence, the 404 page and the home page's cards and questions. The home page's headline keeps its own line breaks.
- **Typing on an iPhone no longer zooms the page.** An iPhone zooms the whole page into any field whose text is smaller than 16 pixels, and leaves it zoomed. The 18 fields on Screening and the 6 on Backtest used 13-pixel text. On phones and touch screens, fields now use 16-pixel text.
- **On a phone, the backtest's placeholder chart fits its card.** Its bottom labels ran a few pixels past the edge.

### Algorithm and research: trading less (experiment A-004)

- **Trading half of the gap cut turnover by 38% (experiment A-004).** A-003 showed that trading costs move the champion's result more than anything else the backtest leaves out. The champion trades 3.7 times its book a year. A-004 tested one rule, chosen before the run: at each rebalance, move each holding only half of the way to its target (Gârleanu & Pedersen 2013). It used training-era data only: 25 funds, 1996–2023, all 21 rebalance calendars. Results, as averages over the 21 calendars:
  - turnover fell from 3.7 to 2.3 times the book a year;
  - the mean Sharpe ratio rose from 0.53 to 0.57, and it rose on every calendar, by between 0.02 and 0.07;
  - the worst fall was 16.3%, against 17.6%;
  - volatility was 6.0% a year against 6.8%, and the return was 0.1 point lower (3.3% against 3.4%);
  - with real holdings, next-day trading and 20 basis points a trade, the mean Sharpe was 0.50 against 0.43.

  Four of the five predictions were met. The fifth, a Sharpe change between −0.05 and +0.02, was missed on the upside. A better result than expected is a reason for more caution, not less: this is one rule on 28 years of one set of funds.
- **A new challenger, `partial-trade`**, is the champion with that one change. By the rule fixed before the run, it joins the forward paper record as a challenger. Like every challenger, it can replace the champion only under the promotion rule, on days nobody has seen. The champion is unchanged, and the pin test still passes.
- **The engine has a `tradeRate` option**, off by default, so every other book is unchanged. A holding the signals want closed is still closed in full, and no trade ends above the 25% cap. Tests check both rules and that the option never looks ahead.
- **New command:** `npm run turnover`. Add `-- --write` to save `research/turnover.json`.

### Site: animations that explain the charts, and cost less

- **Charts draw themselves in, once, as you reach them.** Lines and shaded areas sweep in from the left, bars grow from their baseline, and labels arrive last. On Evidence:
  - in the strategy zoo, each blue dot slides back from the Sharpe ratio a rule reported to what is left after the luck correction;
  - in the shortcuts chart, each dot moves out from "As tested" to its average, then its range opens around it.

  The allocation ring on Overview sweeps round, and the backtest and screening charts wipe in. A chart redrawn when the window changes size stays still.
- **Pages fade into each other.** The content of the page you leave fades out and the next page's content rises into place, while the header holds still. This needs a browser that supports it (Chrome and Edge, recent Safari); elsewhere pages change as before.
- **Animations you cannot see stop running.** The home page's endless loops kept running while their sections were off screen: eleven of them, among them the compass rose, the night chart's sweep, the terminal's scan line and the blinking carets. They now pause, and carry on where they were when you scroll back.
- **The "Live check" dot pulses without repainting its card.** Its pulse is now a growing, fading ring.
- **A smoother scroll on the home page.** When "How it works" came near, the page parsed the same 2,500-row sample file twice in one frame. It now parses it once.
- **"Reduce motion" covers all of it.** With the system setting or the site's own switch, charts are drawn at once, nothing waits to appear, and pages change without a fade. Printing always shows the finished charts.
- A browser test covers each of these.

## 2026-12-09

### Algorithm and research: is the backtest too kind to itself?

- **The backtest's shortcuts are measured (experiment A-003).** Every published test took three shortcuts:
  - it reset each fund to its target share every day, instead of letting holdings move with prices between trades;
  - it traded at the same close it decided on, not the next day;
  - it earned nothing on cash.

  On training-era data (25 funds, 1996–2023, all 21 rebalance calendars), real holdings plus next-day trading cost the frozen champion 0.02 Sharpe on average (0.53 → 0.52; between −0.07 and +0.02 by calendar). That is well inside calendar luck. Costs matter more: at 10 or 20 basis points a trade instead of 5, the average Sharpe falls by 0.04 or 0.10. Interest on idle cash, which the backtest also left out, adds about 0.02 back: with all three made real, the average is 0.54. All four pre-registered predictions were met. By the rule fixed before the run, no new book was added, and the champion is unchanged.
- **The engine can trade the way an account would.** New options `drift` (holdings move with prices between trades) and `lag` (trade a set number of days after deciding) are off by default, so every registered book is unchanged; the pin test still passes. The engine now also returns the trades it made.
- **The paper record now charges trading costs**: 5 basis points of every amount traded, the same as the backtest. Before, it charged nothing. No return day had been booked yet, so no booked number changes. The rule is `paper-book.js` (version `book-2`). A test books the backtest day by day and gets the same curve.
- **Health checks for the champion (rule `health-1`)**, fixed before any return day is booked. Each band comes from A-003's training-era run. The three checks:
  - Within its limits: no fund above 25%, and never more than 100% invested.
  - Day-to-day swings: within the training years' usual range of 2.5% to 10.8% a year, over 63 days.
  - Fall from its one-year high: usually under 8.6%; the worst training year fell 15.6%.

  The checks describe the record and never change a book. `npm run paper -- --check` prints them.
- **New command:** `npm run shortcuts`. Add `-- --write` to save `research/shortcuts.json`.

### Site: the new evidence, and a backtest that trades like an account

- **Evidence has a Shortcuts section.** A chart shows how far each shortcut moves the champion's Sharpe: the average over the 21 calendars, with the full range. A table lists every version of the run.
- **Evidence shows the champion's health checks** above the paper record's table, each with its status in words.
- **Overview's "Evidence at a glance"** now lists the shortcuts test and the health checks.
- **The backtest page has an Execution choice:** "As every test measured it" or "Real holdings, traded the next day". The rebalance history now lists the trades the engine made. Before, it listed every day the weights changed, which with real holdings is every day.
- A browser test covers each of these.

### Site: a steadier Overview, an easier FAQ

- **Overview no longer jumps when it loads.** The note under the champion's numbers and the "record is behind" notice arrive with the record, a moment after the page first draws, and pushed every card below them down by about 150 pixels on a tablet. Those cards now wait, hidden, until the record is in, then fade into their final place (layout shift on a tablet: 0.053 before, 0.0006 after). They are shown after four seconds even if the record never arrives.
- **On a phone, FAQ questions get the whole row.** "SHOW ANSWER +" took about a third of each row, so short questions broke over two or three lines. A round + (− when open) now stands in for the words, which screen readers still hear.
- **Tap anywhere on a question to open its answer**, on any screen, not only the small button beside it.
- **Each answer button names its question for screen readers.** The five buttons were all just "Show answer"; each is now described by its own question.
- **Less empty space before the close on a phone.** The last section kept its desktop spacing, leaving most of a screen of black between the questions and "Set a heading". It now matches the other sections on phones.
- A browser test covers each of these.

## 2026-12-08

### Site: pages hold still as they fill in

- **A certificate no longer shoves the footer down.** While the signature was being checked, the certificate page was one short line, with the footer just under it; when the certificate appeared, the footer jumped down by its full height. The footer now starts below the first screen, so nothing moves (layout shift on a tablet: 0.22 before, 0.0006 after).
- **Headings keep their lines while their letters scramble.** On a phone, "What the research says." broke onto a second line during the scramble and pushed the section below down, then pulled it back up. Each heading now keeps exactly the line breaks it will end with.
- **The prop-challenge chart is its finished size from the start.** It used to be a thin empty strip that grew about 150 pixels when its replays ran, pushing the cards below it. The four columns and the key are there before the numbers arrive.
- **The "Screen 30 traders" list keeps room for its summary line.** The top five and the "1 of 30 pass" line no longer push the card taller when the run finishes, including on phones, where the summary takes two lines.
- **The setup terminal is the height of its longest step.** On narrow phones the clone address wraps over several lines, and the terminal grew as it typed, pushing the step cards down. It now measures its longest step for the screen width and holds that height.
- Layout shift measured while scrolling the whole home page on a phone: 0.09 before, 0.01 after. A browser test checks each of these.

## 2026-12-07

### Paper record and site: later the same day

- **The paper record's calendar can no longer drift.** Each booking used to fetch a rolling ten years of prices. From about late 2028 that window's start would have slid forward a day at a time, moving every book's rebalance days. Bookings now fetch from a fixed date stored in the record (`dataFrom`), the same start its first day used, so today's weights are unchanged. A test covers the request.
- **The site says when the paper record is behind.** Overview and Evidence show "The record is behind" once a closed trading day has gone unbooked for five hours (weekends and market holidays never count), and explain that the gap will be booked as one step, with nothing filled in with hindsight. It shows now: the record's last day is 3 December.
- **Strategy pages are plain words and correct.** The champion's page said its rules were grouped into correlation clusters; it is the funds that are clustered, and the rules are weighted by how well they paid for their risk over the past year. The pages for the Kalman, tilt, expected-shortfall and regime versions showed formulas; they are now described in words, and a test keeps formulas out. The tilt description is fixed (it scales fund weights, not forecasts). The champion's history lists the calendar check and the promotion rule.
- **Calendar tests.** The NYSE holiday rules are now tested against the exchange's published 2025–2027 calendar, as the code's header always claimed.
- **Docs:** the research roadmap and the literature list are up to date (tranching, core and satellite, what A-001 and A-002 changed, the papers behind the promotion rule).

### Algorithm and research

- **Calendar luck measured (experiment A-001).** On training-era data, the frozen champion run on each of the 21 possible rebalance days ranges from 0.43 to 0.60 Sharpe and from 13.5% to 22.7% worst drawdown. Its own calendar was average on Sharpe and lucky on drawdown. Differences between versions smaller than this are noise.
- **New challenger: `tranched`.** The champion split into four parts that rebalance on different days, so its results don't hang on the calendar. On the training era it keeps the median Sharpe (0.54) with a smaller worst drawdown (14.8%) and the same turnover. It joins the forward paper record on the next booking day. The champion is unchanged.
- **Every version compared with calendar luck averaged out (A-002).** Run as four tranches each, 13 of the 16 other versions land within ±0.05 Sharpe of the champion. `slow-only` stands out modestly (+0.09). Only `core-satellite` reaches equal weight's Sharpe, and none is better than luck after counting 18 tries. Training-era data; nothing was changed because of it.
- **New engine options `phase` and `tranches`**, both off by default.
- **A promotion rule, fixed before any forward data exists** (`promotion.js`, `npm run paper -- --promote`). Once a year a challenger may replace the champion only if it beats it on unseen days by more than luck explains (corrected for every challenger and every yearly look) without a fall more than 5 points deeper. The rule recommends; a person decides.
- **Every registered version is pinned by a test.** `test/champion-pin.test.js` fails if a code change alters the output of the champion or any book in the paper record.
- **New commands:** `npm run timing-luck`; `npm run explore -- --tranches 4`.
- **The Evidence page explains the promotion rule** in plain words and counts down to the first review.

### Docs

- **[docs/ALGORITHM.md](docs/ALGORITHM.md):** the algorithm's exact rules, frozen settings, every version, all evidence and its known limitations, in one place.
- **[docs/RESEARCH_PROTOCOL.md](docs/RESEARCH_PROTOCOL.md):** how an idea is tested and how a challenger could replace the champion.
- **[docs/research/EXPERIMENTS.md](docs/research/EXPERIMENTS.md):** every pre-registered study and its result.
- The docs index is grouped by task, and SETUP.md covers deployment, the Actions and what to do when the paper record stops. Stale references to removed files are gone.

### Readiness (7 Dec 2026)
- Demo GIF of a check and a 30-trader screen at the top of the README; one-page summary in `docs/ONE_PAGER.md`.
- Deploy guard: `.vercelignore` now also keeps `research/trials.json`, the Python client and the lockfile out of a
  Vercel deploy; `test/deploy.test.js` fails if keys, private records or the local-only market API would ship.

### Site: card animations

- **Cards follow the pointer smoothly.** The lean toward the pointer used to trail it by almost a second on the home page's feature and case cards (their scroll-in fade was also animating every tilt), and snapped on the "how it works" steps. Tilt, lift and light are now eased every frame, so a card follows the pointer closely, then settles back flat when the pointer leaves.
- **A card lifts as it tilts**, with a soft shadow beneath it and a thin rim of light on its edge that is brightest nearest the pointer. Pressing a card gives a slight press-in.
- **Cards that scroll into view together arrive one after another**, top to bottom and left to right, at most about half a second apart, rising from slightly smaller. The example conversation inside a feature card waits for its card.
- **On touch screens the sample cards on the Screening page give a little when pressed**, since there is no tilt there.
- **The "Money keeps changing shape" plates draw themselves.** The first time a plate comes into view its drawing is sketched in line by line, each colour printing in just after its outline and the offset print colour sliding into place. The plate settles onto the page, then the scene acts out its moment once: the hammer strikes, the trader waves, the code pings. The words and the paper are there from the start; only the drawing waits.
- **With a mouse, a plate is picked up.** It straightens, lifts and leans toward the pointer while its shadow drops away, and pressing pushes it back down onto the page. It settles back to its resting angle when the pointer leaves.
- Unchanged: no tilt on touch screens, and nothing moves with the system's reduced-motion setting or the site's "Reduce motion" setting. No layout shift (measured 0 on the home page).

### Site: icon, home screen and search engines

- **The browser-tab icon is the Compass compass**, the same mark as the header logo and the link-preview card. It replaces an orange square left over from an earlier design that appeared nowhere else on the site.
- **Adding the site to a phone's home screen shows the compass** instead of a blank or screenshot tile.
- **A sitemap lists the public pages**, linked from `robots.txt`. The local server serves `/sitemap.xml` and no other XML file; a unit test covers this.
- **"Screen 30 traders" says which rules it applies.** "1 of 30 pass the default screening rules" links to where those rules are set on the Screening page.
- **Notes and readings wrap at a comfortable width on wide screens.** On Evidence and Overview they ran past 200 characters a line at 1440px; they now stop at about 100.

### App: header and search

- **The prices chip in the header never reads as a bare "off".** On 1280px laptops it now says "Live prices off" in full; it used to cut the label at exactly that width. Tablets show "Prices off". Hover still explains why.
- **Search on a phone is easier to scan.** Each result's description sits under its name, instead of in a second column whose left edge moved from row to row. The group tag that repeated the heading on every row is left to screen readers.
- **Keyboard hints are hidden where there is no keyboard** (↑ ↓ move, Enter open, Esc close).
- **The search placeholder is shorter** ("Search pages, strategies, tickers, reports…") and ends in an ellipsis rather than being cut mid-word.
- **Test:** the header chip must read "Prices off" or "Live prices off" at tablet and laptop widths, with every header control still inside the bar.

### App: Overview allocation on a phone

- **Every holding shows on a phone.** The allocation table used to be a 240px box scrolling inside the page, with its next row cut in half at the bottom. On a phone it now lists all rows. Wider screens keep the short box beside the donut.
- **Tickers stay next to their colour swatch** ("XLRE" and "Cash" used to drop to a line of their own), and the card keeps its full height while it loads, so nothing below it jumps.

### App: a strategy's report on a phone

- **Every number in the report now stays on screen on a phone.** "Key numbers", "How the score is made" and "Market conditions" used to push their values past the right edge, out of sight. Labels now wrap instead, and a range such as "(−57.3% to −4.0%)" moves to its own line rather than splitting.
- **"Market conditions" reads top to bottom on a phone:** what is measured on one line, the two figures under it.
- **Prop-challenge and trading-cost tables fit a 320px phone:** their headings wrap, and so does the "best balance" tag.
- **"Trading costs" has the same small heading as the other sections** of the report, instead of a larger heading of its own.
- **Test:** on a phone, every table in a report must end inside the report.

### App: tracking a strategy forward

- **"Add live returns" can be reached with the keyboard.** Its file picker was hidden completely, so Tab skipped it. It now takes focus and shows a focus ring.
- **It is the main action on a tracked strategy:** blue, in the same style as "Export record" and "Remove", instead of a capitalised button that matched nothing next to it.
- **The empty "Track forward" box links to "Check a strategy"**, the step that comes first.

### Home page

- **"Screen 30 traders, live" names its colours.** Under the bar, a key lists every verdict with its count. Verdicts nobody got are dimmed. The bar now runs in the same order, best first.
- **On a portrait tablet the live-check card in the hero is wider**, instead of leaving half the screen empty next to it.

### Backtest

- **On a 320px phone the "Try the engine" box fits inside its card.** Its right edge and the "Run on simulated prices" button were cut off. The button text now wraps if it has to.

### App: strategy list

- **The Sharpe figure stays in one piece** next to each strategy's description ("Sharpe 0.52", never "SR" on one line and the number on the next), a shade brighter so it is easy to find.
- **On a phone the row of strategy cards fades at its right edge** while there are more cards to swipe to.

### App: certificates look like certificates

- **A signed certificate carries the Compass seal**, coloured by its verdict, inside a faint double frame in chart ink. A certificate whose signature fails gets no seal at all, only the warning.
- **Every value is set in one typeface**, and on a phone each line reads as a ledger: what it is on the left, the value on the right.
- **Print or save as PDF** sits next to "Check your own strategy", with room between them and the card. The printed page is white, with no site header or buttons.
- **A shared certificate link previews properly** in chat apps and social posts, with a description and the Compass card. The browser tab names the strategy and its verdict.
- **Test:** the browser tests sign a certificate on a throwaway key, check the seal and the print button, then edit one number in the link and check the seal is gone.

### App: settings that say what they do

- **Compact tables and Reduce motion are switches** with a line under each saying what it changes.
- **The "Default chart" picker is gone.** Nothing on the site read it, so choosing candles or lines changed nothing.

### App: smaller fixes

- **"Compare with champion" compares.** On a challenger's page it now opens the Settings tab, where every setting sits next to the champion's, instead of just jumping to the champion's own page.
- **The SIMULATED notice above backtest results is readable:** a normal sentence with the SIMULATED stamp in front, instead of four lines of capital letters.

### App: tables fit their cards at laptop widths

- **Evidence at a glance** switches to its stacked rows whenever its card is too narrow for four columns, not only on phones. At 1024 to 1280 pixels the Reading column (the verdict) was scrolled out of sight.
- **Evidence tables** let their column headings take two lines when space is short, so the cross-market and paper-record tables fit at 1024 pixels with every status label on one line. On a tablet, long version names and labels wrap too.
- **Overview performance tiles** come in rows of 2, 4 or 8, never 5 and 3 with a hole at the end.
- **The 404 page** stacks its three ways back at one width on a phone, and its chart labels are big enough to read.
- **Phones** have less empty space above the footer.
- **Backtest monthly returns** show all twelve months and the year total from tablet width up (December and the total used to sit off the edge). On a phone the table scrolls with the year pinned on the left.
- **Overview "No live prices" card** keeps its dial beside the text on tablets instead of on a row of its own.
- **Backtest page no longer jumps while it loads on a phone** (layout shift 0.13 → 0): the status line and the version's fixed settings keep their room, and the empty-state box appears once its text is final.
- **Test:** at 1024 pixels no table on Overview or Evidence may be wider than its card, and the monthly returns table fits. On a phone, every app page must load with layout shift under 0.05.

### App: screening results lead with the verdict

- **The batch table follows its own ranking:** strategy, verdict, score and your rules come first, then the numbers behind them. On a phone the first screen now shows what matters, not three columns of returns.
- **Account and Trades are hidden** when none of the files was a trade log, instead of showing a column of dashes.
- **The strategy name stays pinned** while the table scrolls sideways.
- **Strategies page tabs switch again:** Settings, Evidence and History no longer show up underneath the Methodology text. A hidden element now always stays hidden, whatever layout class it carries.

### App: backtest charts you can read

- **The legend sits above each backtest chart**, not on top of it: the latest values (or the hovered day's) no longer cover the lines. Its height is reserved, so hovering doesn't make the page jump.
- **"In-sample | Out-of-sample"** is drawn above the lines with a dark outline, so the exposure and rolling-Sharpe lines no longer run through it.

### App: a shorter footer, the whole allocation on phones

- **Footer:** the brand line runs across the top. On phones the four link groups sit in a 2×2 grid and on tablets in one row, so the footer is about a third shorter.
- **Overview allocation on phones:** the class column wraps, so the weight column is visible instead of cut off at the edge.

### App: find your way around the evidence

- **The Evidence page has a section bar:** Holdout, Backcast, Cross-market, Strategy zoo and Paper record. A jump lands just below it, and the test you're reading is marked as you scroll.
  - On phones the bar is a strip that keeps the current test in view.
  - It tucks away while you read down and returns when you scroll up.
- **Strategy zoo on phones:** the chart is drawn at the card's real width with each rule's name above its line, instead of shrinking to text too small to read.
- **Front page, "The Backtest Passage" on phones:** the island and waypoint names are about twice as large (around 10px on screen instead of 5px). The decorative depth numbers are gone, and "Illustration · not to scale" sits under the chart where it can be read.

### App: a search that finds things, a solid menu

- **Search (Ctrl K):**
  - finds tickers: each one says which universe it belongs to and opens the cross-market check;
  - finds topic words: "sharpe" or "drawdown" lead to the reports that measure them, and "trade log" or "prop firm" lead to Screening;
  - ranks exact and word-start matches first, keeps each group together, and opens a page before its look-alikes;
  - says plainly when nothing matches, instead of showing loosely spelled results.
- **Search box:** no stray focus box.
- **Phone menu:** the panel is solid, so page text no longer shows through behind the links.
- **Date fields:** show a focus ring when their calendar button is reached with the keyboard.

### App: reports print on paper

- **"Print / save PDF" on a strategy report prints just the report.** It comes out on white paper with dark text, a "Compass · strategy check" header, and charts and bars in print-safe colours. Before, it printed the whole Screening page as dark cards with invisible headings.
- **Every page prints light:** the dark theme swaps for a paper palette, cards and tables don't split across pages, and headings stay with what follows them.
- A browser test checks the print view.
- **Privacy and Terms** have the same page details as the rest of the site: a description, a share card, a canonical link, the dark theme colour, and the font loaded early.

### App: the header fits laptops and tablets

- **At 1024px wide (iPad landscape, small laptops)**, "Check a backtest" no longer runs off the right edge of the app header. Between 861 and 1120px, search shows as an icon; its shortcut stays in the tooltip.
- **Front page, "Who it's for":** on tablets the list and its illustration stay side by side, instead of leaving a half-empty row. On phones the illustration is wider and shorter.
- A browser test checks that every header control stays inside the bar at five widths.

### App: forms that fit, a readable cloud, a table for phones

- **Screening:** the seven pass-rule boxes no longer run into each other, and the last one stays inside its card.
- **Outcome cloud:** its labels sit on top of the dots, outlined in the card colour, so they stay readable as it turns.
- **Backtest:** the settings are spaced once instead of twice, so the form is shorter. On tablets the settings sit in two columns.
- **Overview:**
  - "Evidence at a glance" becomes stacked rows on phones, instead of a table cut off at the right edge;
  - long readings wrap inside their badge;
  - the allocation table no longer says "Real estate · Real estate".
- **Footer:** the line above the disclaimer runs the full width.

### App: pages hold still while they load

- **Overview, Evidence and Strategies no longer jump** as their data arrives. Each box keeps the space its content will need, and the eight performance tiles are drawn in their final layout straight away, with a quiet loading line.
- Measured layout shift on the Overview fell from 0.275 to under 0.015 at every screen width; Evidence and Strategies are near zero on phones too.

### App: honest labels, a record that shows progress, strategies to swipe

- **The public site has no market data, so nothing promises "real data" any more:**
  - the Strategies page button says "Backtest this version";
  - the menu and the search palette describe the backtest plainly;
  - the Backtest intro says runs use real prices only where the site has a data key, and simulated prices otherwise, labelled as such.
- **Overview:** each performance figure that is still waiting for trading days shows a thin bar of how many it has (for example "0 of 60 booked").
- **Strategies on phones and tablets:** the list is a row of cards you swipe through, instead of a short box that scrolls inside the page.
- **"Screen 30 traders"** on the front page shows placeholder rows and a sweeping bar while it runs, and the button says "Checking 30…", instead of a greyed-out button over an empty box.

### Website: privacy and terms, the setup terminal

- **Privacy and Terms** now open like the app pages: a bearing and a serif title, then four plain facts "at a glance", restated from the page itself. Sections are numbered on a dashed rail.
- **The setup terminal** on the front page has a small compass and "your machine" in its head, instead of borrowed window buttons.
- The accessibility check now also covers Privacy, Terms, the certificate page and the 404 page in dark and light. It caught a faint "Blank" stamp on the certificate page, which is now darker.

### App pages: readable on a phone

- **Evidence, "Where each test sits in time":** the chart is now drawn at the card's real width. On a phone, each row's name sits above its bar and a small key explains the colours. Before, the chart was cut off at 2006 and its text was about 3 pixels tall.
- **Tables cut off at the edge of the screen** now fade there, so it is clear you can swipe for more.
- **Card headers** on phones put their badges on a second line instead of squeezing the title into four lines.
- **Screening forms** on phones show two fields to a row, and the "Live or forward-tracked" checkbox has its own line.
- A new browser test checks that the timeline fits its card on a phone.

### Website: fuller cards, no dead ends

- **Phones:** the front page no longer scrolls sideways when animations are turned down. That setting also no longer leaves a screen of black under the passage chart.
- **"Works with your files"** shows three trades from an MT5 statement becoming two days of returns, with costs taken out (labelled as an illustration).
- **"The luck correction"** draws the whole curve: what is left of a Sharpe ratio of 1.0 as versions tried go from 1 to 200. The dot follows the slider, and the curve comes from the same function.
- **"Stays on this machine"** shows its three zeros: files uploaded, cookies and analytics scripts.
- **A certificate link with no certificate** now shows a blank certificate, the three steps to make a real one, and a way onward, instead of one bare line.
- **The menu bar** says "Live prices off" instead of "Market data not connected"; the Backtest and Overview pages use the same plain wording.
- **On phones, the "Tested on" line** in the hero no longer wraps with a stray dot.
- New browser tests guard the phone overflow, the still layout, the luck curve and the certificate page.

### Website: How it works fits the screen

- On laptop screens (720 to 1080 pixels tall) the heading, the sample picker and all four layer cards now fit in the pinned frame. Before, the heading was clipped under the menu and the first layer's result ran off the bottom.
- Short screens drop the one-line intro and tighten the cards; the results stay.
- On phones the sample picker is one row you can swipe instead of wrapping.

## 2026-12-05

### Website: How it works runs a real check
- Pick a sample (Best of 40, Steady, Peeks, Martingale; all SIMULATED) and the stack runs it through the real engine.
  As the stack opens, each layer card fills in from the bottom up with what the engine found: the file and how many
  versions were tried, any data or look-ahead problems, the Sharpe ratio before and after counting tries, and the
  verdict with its score, each with a pass, warning or fail light. The slabs show the sample's own first rows and its
  last 196 returns, with stamps for the scan result, the luck cut and the verdict.

### App: works on the public site, reports you can see
- Backtest runs on the public site. With no market data (as on the Vercel deployment, which has no data service),
  it used to offer a simulated run that then failed. It now says up front that a run uses SIMULATED prices made in
  the browser, runs the real research engine on them, and labels every result as simulated. With a data key it
  runs on real prices as before. After a run, the results scroll into view.
- Screening reports open with a growth-and-drawdown chart drawn from the checked returns: the strategy, the
  benchmark, the holdout shaded, and how far below its peak it was each day, with a hover readout. The lucky pick's
  collapse after tuning stopped is visible at a glance.
- Overview without market data: one compact line with the ten markets as chips, instead of a large empty panel, so
  the champion's record and book come up first.

### Website: How it works, steadier
- Fixed a flicker: pointing at a layer lifted it out from under the pointer, which dropped the hover, so it fell back
  and lifted again, many times a second. The stack now picks the nearest layer from where the layers rest, and only
  switches when another is clearly closer. Tapping a layer on a phone still lifts it.
- The connector lines follow a layer as it glides out, instead of jumping once it lands, and the stack no longer
  restyles itself on frames where nothing moved. A browser test guards against the flicker.

### Website: people, paper and a pointer that matters
- New front-page section, "Money keeps changing shape": eleven hand-drawn plates on how trading, currency and payments
  changed, from stamped coins in Lydia to phone payments in India and today's thousand-backtest afternoons, ending at
  the problem Compass checks. Each plate has people drawn in a two-colour print style; their heads and eyes turn toward
  the mouse, and hovering a plate makes it act out its moment. On wide screens the strip slides sideways as you scroll
  and can be dragged; on phones it is a swipeable strip. Still with reduced motion.
- A small compass now follows the mouse on every page: its needle swings the way you move and settles back to north;
  it opens up over anything clickable. Buttons lean toward the pointer.
- Less gloss: a light film grain over the site, and buttons press like a print block instead of glowing.

### Website: ready to share
- Link previews: every page has Open Graph and Twitter card tags and a 1200×630 preview image (`og.jpg`), so a shared
  link shows the compass rose, the headline and the four verdicts.
- "Off the chart" 404 page: an engraved chart with a course that runs off the map, and the way back. Served by Vercel
  and by the local server.
- `robots.txt` (pages open to search engines, the API not).

### Algorithm: real-data exploration
- `npm run explore` compares every algorithm version on real Tiingo prices up to the end of 2023, before the
  champion's holdout years, and writes nothing. Findings in docs/PROGRESS.md: the champion trails equal weight;
  core-and-satellite is the only clear gain, sits on a plateau, and behaves as a blend rather than new skill.

### Website: verdict dial, public deployment
- "What Compass is" gains an engraved verdict dial; app page titles take the serif accent.
- The Vercel deployment is public.

### Website: evidence you can see
- Benchmarks: a before-and-after chart of all 15 textbook rules from the published strategy-zoo record. Each rule
  starts where its backtest put it and slides to what is left after counting 15 tries; values and a text version
  for screen readers on every row.
- Record cards: each result now has a two-bar comparison from the same record (Compass against equal weight, or
  against 60/40 for the worst drop).
- Research findings are set like a journal: serif quotes with a hanging quotation mark.
- Deployed to Vercel: `vercel.json` now says the site is static pages plus API functions with no build step.

## 2026-12-04

### Website: its own voice
- The metal emblem showcase is replaced by an engraved night chart: "The Backtest Passage". Scrolling plots a course
  from your backtest past Overfit Reef, Look-ahead Shoals, Survivorship Bank and Lucky Isle, through four waypoints
  (data checked, look-ahead cleared, luck counted, verdict) to a lighthouse. Labelled illustration, not to scale.
- Headings move to sentence case with the turn of each line in a lamplit italic serif ("Backtests that tell
  *the truth.*"). The scramble-in effect now keeps those accents.
- The closing dictionary card is replaced by a ruled paper "Log of the passage" with today's date, blank lines for
  your strategy's numbers and an UNCHECKED stamp.
- Each part now has its own look: night beam and report card, engraved chart, machined plates, paper log.

### Website: How It Works rebuilt
- The four layers are now machined plates with real thickness, and each one shows its own job: the returns file with a
  live cursor, a scanner sweeping a grid of daily returns with three problem days flagged, a fan of 40 tries with the
  lucky best one lit and pulled back to the luck level, and the metal compass verdict on top. All illustration.
- Title on top, layer cards alternate left and right with side-aware connectors; single column on phones. Scanner and
  cursor stop under reduced motion and calm mode.

### Website: app pages share the personality
- Every app page has its own bearing beside the breadcrumb (Overview 000° N, Strategies 072° E, Backtest 144° SE,
  Evidence 216° SW, Screening 288° W), a larger light title, and the hero's beam and dot-screen glow behind the header.
- Overview: without a price source, one honest panel names the ten markets and the keys that switch them on, instead
  of ten empty tiles.

### Website: FAQ way forward, clearer benchmark
- FAQ: a sticky "Still off course?" card beside the questions, with a needle that swings and settles, and links to
  the method and to GitHub issues.
- Benchmarks: the third card shows the 15 rules' average Sharpe before and after the luck correction (0.68 → 0.06,
  from research/zoo.json) instead of a median share; card numbers scale so they never overflow.

### Website: its own personality (navigation, true north)
- New palette: night-sea blue with the peach kept as a dusk accent (every violet hue shifted to blue; contrast
  re-checked by the axe audit). The hero beam, glows, 3D stack and charts follow it.
- Section labels are compass bearings (000° N, 036° NE … 324° NW), each with a small needle pointing that way.
- The top bar shows a heading: a needle and a 000°–360° readout that turn as you scroll, on every page.
- The final section stands on a compass rose with a slow sweep; its kicker reads "( Set a heading )".
- Every footer has a compass tape that slides with the page, and the wordmark is COMPASS with a turning needle for
  the O.
- README screenshots regenerated.

### Website: light, depth and a closing wordmark
- Hero: the character field is now lit by a slowly swaying diagonal beam (violet into pink) over a soft blurred band,
  with a dark scrim keeping the copy readable; the pointer only nudges the light.
- A dot-screen glow (violet and peach, lit from below) sits behind the setup terminal, the engine cards and the
  results.
- The final call to action stands in a receding grid corridor that drifts forward (still with reduced motion).
- Every page ends with a giant Compass wordmark over the same glow. Our own name, type (Geist) and colours; nothing
  copied from other sites.

### Website: live report in the hero
- The landing hero now has a report card that runs the real engine (in a Web Worker) on the four SIMULATED
  samples: score ring, verdict, equity curve, Sharpe before and after the tries, worst drop, and four checks (data,
  look-ahead, luck, tail risk). It rotates every 6.5 s while visible, stops on hover, focus or a chosen sample, has a
  pause button, and stays still with reduced motion. On phones it stacks below the copy, with a scrim behind the text.
- Benchmarks get a third card (median share of Sharpe removed by the luck correction, from `research/zoo.json`).
  The screening card runs its 30 simulated applicants when it scrolls into view; the luck slider starts at 20 tries.
- Backtest page: the empty state previews the layout of a result (no numbers) with a run button.

### Algorithm: core-and-satellite challenger
- New `core` option in `portfolio-trend.js` (off by default; the champion's output is unchanged) and a new
  pre-registered late book, `core-satellite`: half the capital in equal-weight buy-and-hold, half in the champion, idle cash in T-bills.
  Added to the strategy catalogue. No real-data result yet: it is judged only on forward paper days.
- README: the strategy-zoo image is regenerated in the night style and shown with the detailed results.

### Night style, finished
- **Compass tile rebuilt** as a machined, brushed-aluminium slab: rounded square (22% radius), bevelled edge, layered
  conic sheen with fine horizontal grain, real thickness from stacked side slices (`preserve-3d`), a contact shadow and
  violet glow, and an SVG compass emblem engraved into the face (inner shadow top-left, highlight bottom-right, raised
  centre pin). A specular highlight slides across the metal via `--lx`/`--ly`. It turns about 60° and scales up while
  pinned, leans toward the pointer with per-frame easing (scroll only on touch), and sits square-on with reduced
  motion. The same tile is the top layer of the How It Works stack.
- **Tokens and type**: pure black surfaces, hairline borders, one violet accent (`#B19FFF`) for glows and focus,
  peach for code and data, green only for live dots. Geist and Geist Mono are self-hosted (OFL, Latin subset);
  Plus Jakarta Sans and IBM Plex Mono removed. App pages keep their variable names, so every page follows.
- **Landing**: character-field parallax and stronger flicker under the glow, live "Tested on" row computed from the
  records (ETFs, versions, year span), film scrubber with a moving "now" line, pinned exploding stack with connector
  lines and layer focus, typewriter terminal, accordion with a changing illustration, count-up record numbers,
  auto-scrolling research marquee with previous/next/pause, one-open-at-a-time FAQ with animated height, a rising
  closing glow and a reading-progress line. Scramble-in headings no longer shift layout (CLS 0).
- **App pages**: floating blurred navigation with a numbered full-screen menu on small screens, white mono buttons,
  12px hairline cards, violet focus and hover states, violet drop-zone glow on drag-over, pointer tilt on sample and
  market tiles only (never tables or forms).
- **Tests**: browser checks for the tile turning with scroll, the stack exploding, connector lines, the film
  scrubber, the typing terminal, marquee controls, count-ups reaching their final values, one-open FAQ, and no
  horizontal overflow at 320, 390, 768, 1024 and 1920 px.

## 2026-12-03

### Night style (4 Dec 2026)
- Markets page and chart engine removed at the founder's request.
- Landing rebuilt section by section in the same style: hero with a copyable command, logo panel with a scroll cue,
  an animated "lucky pick" film with pause, a four-layer "how it works" stack, three setup steps with terminal tabs,
  feature cards, a numbered carousel, Compass's own test results, paraphrased research findings (no invented
  testimonials or customers), benchmarks, an FAQ with show/hide answers, a closing definition and a full footer.
- New look across the site: black background, animated character field and scramble-in headline on the landing
  page, floating navigation with a white call-to-action, white uppercase buttons, framed panels, an animated
  "lucky pick" illustration, big-number results and an FAQ.
- Formulas removed from the website at the founder's request (the Mathematics page and equation cards); they
  remain in the README and docs.

### Platform redesign (4 Dec 2026)
- **Eight-page research platform** on one design system: Overview (command center), Markets (charts), Strategies
  (laboratory), Backtest, Evidence, Mathematics, Screening, and the landing page ("Most backtests are lying to you",
  with an interactive luck-correction chart). Shared navigation with market-data and paper-record status, settings,
  and a Ctrl+K command palette.
- **Chart engine** (`ui/chart.js`, canvas, no dependencies): candles, OHLC, line, area; log and % scales; volume,
  SMA, EMA, Bollinger, RSI, MACD, ADX, ATR; Kalman, linear-trend and Yang–Zhang overlays from `quant31.js`; drawdown
  and momentum regimes; synchronized crosshair, zoom, pan, Shift+drag range, fullscreen, PNG snapshots, saved layouts.
- **Backtest workspace**: any version on real data via the research engine in a worker; in-sample and out-of-sample
  always separate; monthly heatmap, rolling risk, exposure, rebalances; hashed reproducibility record.
- **Evidence page** separating historical from forward results; clickable cross-market versions and zoo rules.
- **Mathematics workspace**: 20 formulas in native MathML with definitions, implementations and interactive examples.
- **Screening table** adds account size, total return, Sortino, profit factor, trades and a filter
  (`verify.js descriptive()`, additive only).
- No invented prices: without market-data keys every market view shows an unavailable state; samples are stamped SIMULATED.
- `GET /api/market?fn=status`; `/api/market` served locally; `research/zoo.json` (results only) and the fund lists published.
- Tests: `test/ui-modules.test.js` (indicators are causal; the catalog matches `_books.mjs`), `test/ui_pages.py`
  (every page, palette, interactions, phone widths); the accessibility audit now covers every page.
- Removed the decorative 3D background.

### Algorithm and evidence
- **Cross-market check recorded** (25 never-used funds, 1999–2026, 17 versions): champion Sharpe 0.52 vs equal weight
  0.47 with a much smaller worst drop (30% vs 52%); T-bill cash best at 0.57; advanced 0.37 and aggressive 0.28 worst;
  no version proven after correcting for 17 tries.
- `npm run crosscheck`: one-shot test of all 17 versions on a pre-registered second universe of 25 never-used funds;
  version definitions shared with the paper record (`scripts/_books.mjs`). Paper record never books an unclosed day.
- Fix: haircut Sharpe can no longer exceed the reported Sharpe or become infinite.
- Regime sizing: four momentum states per asset with walk-forward Sharpe-optimal exposure (opt-in, tested,
  champion unchanged); `regime` paper challenger.
- Carry: `etfCarry` proxy (distribution yield minus T-bill yield) and an opt-in filter that halves longs in income
  funds with negative carry; `carry` paper challenger when a Tiingo key is present. Tiingo bars now carry
  distributions. Champion unchanged.
- **Backcast recorded** (1996–2018, one run): crash protection held (worst drop 15.6% vs 40–55%), but no
  risk-adjusted edge (Sharpe 0.60 vs 60/40 0.59, p = 0.48). Shown on the website. New `tbill-cash` challenger and a
  `cash` option so idle cash can earn a T-bill fund.
- Research pass: barbell horizons, linear-trend t-stat signal and Yang-Zhang volatility as new challengers (with
  equations and tests); research roadmap with next steps (carry, regime allocation, turnover control).
- Advanced options with equations and tests: Kalman-filter trend, equal-risk-contribution weights, expected-shortfall
  overlay. Added as four new paper-record challengers (each alone, and all together); the champion is unchanged.
- Data: optional Tiingo long history; `npm run data` (coverage, quality, Alpaca vs Tiingo cross-check);
  `npm run backcast` (one-time pre-2016 test of the frozen champion); `npm run zoo` (textbook strategies judged by
  Compass Verify). Fix: haircut Sharpe no longer breaks on overwhelming evidence.
- Paper record runs on GitHub: daily booking, an hourly live look during market hours, and a quarterly retrain.
- **First real-data result.** The 25-ETF trend portfolio was judged once on the untouched last 30% of real data:
  Sharpe 1.28 and an 8.4% worst drawdown, against 60/40 at 0.90 and 10.5%, and SPY at 0.81 and 18.7%.
- **Forward paper record** (`npm run paper`). The champion runs beside pre-registered challengers (cross-sectional
  tilt, 12% vol, no overlay, aggressive) and benchmarks. It is hash-chained, booked daily by a GitHub Action, never
  trades and stores no prices. `--report` judges each book with Compass Verify.
- Two more pre-registered challengers (slow signals only; weekly rebalancing) and `npm run robustness`, a
  training-dates-only plateau check around the champion. Per-asset models are cached across portfolio variants.
- Quarterly retrain loop: retrain on all data to date, register the winner as a new challenger judged only on
  later days (automatic in the paper Action). First real robustness check: mixed (see README).
- Rule exclusion option in Quant v3.1 (`exclude: ['EWMAC 8/', ...]`).
- **Diversified trend portfolio** (`portfolio-trend.js`) with correlation clusters, a shrunk-correlation IDM, a
  portfolio vol target, a two-way risk overlay, an optional cross-sectional momentum tilt, costs, caps and a buffer.
- `npm run portfolio` reports significance against 60/40, year-by-year results and the worst-months check.

### Checker
- **Market conditions** in every report: up/down benchmark months with capture ratios, and calm vs turbulent
  Sharpe, with a plain-language note (e.g. "rises and falls with the market").
- Screen many accepts trade logs, with a batch account size and a "trade log" tag on those rows.
- **Trade logs:** MetaTrader, NinjaTrader and broker exports (one row per closed trade) are detected and turned into
  daily returns on the account size you enter, with commission and swap included. Example file and tests added.
- **Signed certificate page** (`report.html`): shareable verdict and key numbers (including haircut Sharpe and
  challenge odds), with the signature checked by the server; edited links show as not verified.
- **Prop-firm challenge simulator:** pass, breach and out-of-time odds under editable rules, replayed from the
  strategy's own returns, with static or trailing loss limits, an optional consistency rule and a position-size
  sweep; also a sortable column in the batch screen and the CSV export, and `meta.challenge` in the API.
- Haircut Sharpe (Harvey & Liu): "Sharpe as reported → after correcting for tries" at the top of every report.
- Hansen's SPA test beside White's Reality Check.
- Minimum track record length (how long a record must be to show the edge is real).
- New flags: drawdown too shallow to be believable (permutation test), and martingale / "picking up pennies" tail
  risk, no longer mistaken for look-ahead.
- Fix: strategies with no edge were credited with "enough data".

### Website
- "The math" section: eight key equations (PSR, Deflated Sharpe, haircut Sharpe, minimum track record, PBO, position
  sizing, ERC, regime sizing), each with a plain-English line; menu now has Math and Results.
- "The textbook vs. reality" section with the real zoo result, and a side-by-side leaderboard of every paper-record
  version (shown from the second recorded day).
- Night editorial design with a 3D probability-surface hero, pointer tilt and a perspective word band.
- "What it catches" gallery with one-click examples, a "We test ourselves" section with the real result, a research
  section, a full footer, and phone layouts for report and batch tables.

### Project
- README rebuilt: banner, results-at-a-glance table, cross-market chart, flow diagram, collapsible reference sections.
- README: "The math" section with every check's and the portfolio's equations in LaTeX.
- University outreach plan with templates (docs/customers/OUTREACH_UNIVERSITIES.md).
- Repository cut down to the checker, the algorithm and the startup docs.
- README rewritten with screenshots. CI is about 10× faster because it uses the runner's Chrome.
- `npm run sync` keeps local research records.
