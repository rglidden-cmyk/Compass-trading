# The Compass algorithm

This document gives the exact rules of the trading algorithm, the evidence recorded for it, and how a version gets
changed. It describes the code as it is. If the two ever disagree, the code is right and this file has a bug.

| | |
| --- | --- |
| **What it is** | A long-only, diversified trend-following portfolio of 25 ETFs, rebalanced monthly |
| **Champion** | Frozen on 2026-12-03 (configuration `46704d55`, recorded in [`research/holdouts.json`](../research/holdouts.json)) |
| **Code** | [`quant.js`](../quant.js) and [`quant31.js`](../quant31.js) (signals per fund), [`portfolio-trend.js`](../portfolio-trend.js) (the portfolio) |
| **Versions tracked** | 25 books in the forward paper record: the champion, 19 challengers, 1 ablation, 2 variants and 2 benchmarks ([list](#every-version-in-the-paper-record)) |
| **How it changes** | Never by editing the champion. New ideas are new books, judged on days nobody has seen ([RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md)) |
| **Status** | Research and paper trading only. It places no orders and is not investment advice |

**In one paragraph.** Each day, for each fund, ten simple trend and momentum rules each give an opinion on how strongly
the fund is trending. The model weights those opinions by how well each rule has worked recently and turns the result
into a position sized to the fund's own volatility. Once a month the portfolio combines the funds, giving equal weight
to each group of funds that move together. It then scales the whole book so the portfolio's expected volatility is 10%
a year. It holds no short positions and never borrows. Money not invested earns nothing.

---

## Contents

1. [What it trades](#1-what-it-trades)
2. [Signals for each fund](#2-signals-for-each-fund)
3. [Building the portfolio](#3-building-the-portfolio)
4. [Trading](#4-trading)
5. [The frozen settings](#5-the-frozen-settings)
6. [Guarantees, and how they are checked](#6-guarantees-and-how-they-are-checked)
7. [Every version in the paper record](#every-version-in-the-paper-record)
8. [Evidence so far](#8-evidence-so-far)
9. [Known limitations](#9-known-limitations)
10. [How a challenger can replace the champion](#10-how-a-challenger-can-replace-the-champion)

---

## 1. What it trades

Twenty-five US-listed ETFs, fixed on 2026-12-03 before any result existed
([`research/universe.json`](../research/universe.json)). Changing the list after seeing results would be a hidden try,
so it is never changed.

| Group | Funds |
| --- | --- |
| US stocks | SPY (S&P 500), QQQ (Nasdaq 100), IWM (small caps) |
| Other stocks | EFA (developed markets), EEM (emerging markets) |
| Government bonds | IEF (7–10 year), TLT (20+ year), TIP (inflation-linked) |
| Credit | LQD (investment grade), HYG (high yield) |
| Real assets | GLD (gold), DBC (commodities), VNQ (real estate) |
| Currency | UUP (US dollar) |
| US sectors | XLB, XLC, XLE, XLF, XLI, XLK, XLP, XLRE, XLU, XLV, XLY |

A fund can be held once its signals have about two years of history (one to put the rules on a common scale, one
to weight them). It then joins at the next yearly refit of the portfolio weights (section 3.1). Prices are daily
closes adjusted for splits and dividends.

A second list of 25 different funds, also fixed in advance, is used once only, as a cross-market check
([`research/universe-crosscheck.json`](../research/universe-crosscheck.json)).

## 2. Signals for each fund

`quantModel31` in [`quant31.js`](../quant31.js), using the building blocks in [`quant.js`](../quant.js). It runs at
every daily close and uses only prices up to that close.

### 2.1 Ten rules

| Rule | Looks at | Says "trend up" when |
| --- | --- | --- |
| EWMAC 8/32, 16/64, 32/128, 64/256 | Fast against slow moving average, at four speeds | The fast average is above the slow one, measured in units of the fund's daily price moves |
| Breakout 20, 80, 160 | Where the close sits in its 20-, 80- or 160-day range | The close is in the top half of the range |
| Momentum 126, 252 | The return over 6 or 12 months, divided by the fund's recent volatility scaled to that span | The fund has risen more than its noise |
| Reversal 5 | Distance from a 5-day average | The fund has just *fallen* (a short-term bounce rule; the weights decide whether to use it) |

Sources: time-series momentum (Moskowitz, Ooi & Pedersen 2012), trend at several speeds (Hurst, Ooi & Pedersen 2017),
and the forecast scaling of Carver (2015). Full references are in [LITERATURE.md](research/LITERATURE.md).

### 2.2 Putting the rules on one scale

Each rule's raw value is divided by its own average absolute value so far (once it has 250 days of history). After
that, every rule's typical value is 10. Values are capped at ±20, so no single rule can dominate on an extreme day.

### 2.3 Weighting the rules

Every 21 trading days the model looks back one year. It measures what each rule would have earned holding a position
equal to its forecast ÷ 10. It weights the rules by mean–variance: the expected return of each, against how risky and
how alike they are. Covariances are shrunk halfway toward their diagonal so the weights are less noisy. Rules with no
edge get weight 0, and the weights add up to 1. If no rule has an edge, the fund gets no position.

Blending rules that are not perfectly correlated gives a quieter signal than any single rule. A *diversification
multiplier* corrects for that so the blend is not under-sized. It is capped at 2.5.

### 2.4 From forecast to position

- The combined forecast is capped at ±20 and smoothed over about five days, so day-to-day noise does not cause trades.
- The position is the forecast ÷ 10, kept between 0 and 2, times 20% ÷ the fund's volatility, and capped at 100% of
  the fund's share of capital.
- Volatility blends a recent estimate (about seven weeks) with a one-year estimate, 70:30.
- A negative forecast means *hold none*: the algorithm never shorts.

In words: a fund with a typical up-trend gets a position that would make it run at 20% volatility on its own. A strong
trend gets up to twice that, and a down-trend gets nothing.

## 3. Building the portfolio

`trendPortfolio` in [`portfolio-trend.js`](../portfolio-trend.js). It decides at a close using data up to that close
only, and the new weights earn the next day's returns.

### 3.1 Weights between funds (refit once a year, on the last three years)

1. **Group funds that move together.** Funds are clustered by the correlation of their daily returns (average
   linkage, merging while the average correlation is above 0.7). Each cluster gets an equal share, split equally among
   its funds. Eleven sector funds that all track the stock market therefore count as roughly one idea, not eleven.
2. **Correct for diversification.** The portfolio of weakly correlated funds is quieter than any one of them, so the
   weights are scaled up by an *instrument diversification multiplier* (capped at 2.5). The correlations behind it are
   shrunk toward their average (Schäfer & Strimmer 2005). This keeps the multiplier from jumping when one correlation
   estimate is noisy.

### 3.2 Each fund's weight (every rebalance)

The fund's cluster weight, times the multiplier, times its signal position (section 2.4), times 10% ÷ 20% (the
portfolio's risk target over the fund's). The result is capped at 25% of capital per fund. If the total comes to more
than 100%, everything is scaled down to 100%.

### 3.3 Risk overlay

Volatility targets set fund by fund misjudge the portfolio's risk. They understate it when funds start falling
together, as in a crisis. They overstate it when only a few funds have signals or the signals offset each other.

So before trading, the overlay estimates the planned book's volatility from the funds' joint history. It weights the
last three months 70% and the last three years 30%. It then scales the whole book toward 10%:

- **down** whenever the estimate is above 10%;
- **up** by at most 2×, and never past 100% invested.

Sources: volatility-managed portfolios (Moreira & Muir 2017) and risk-managed momentum (Barroso & Santa-Clara 2015).

## 4. Trading

| | |
| --- | --- |
| **When** | Every 21 trading days, at the close (the first rebalance comes three years after the data start) |
| **Buffer** | A fund's weight is changed only if it moves by 2 percentage points or more (or goes to zero) |
| **Costs** | 5 basis points (0.05%) of every amount traded, in the backtest and in the forward paper record alike. Higher costs are the assumption that matters most (A-003, below) |
| **Idle cash** | Earns 0%. This understates returns whenever T-bills pay interest; the `tbill-cash` book measures the difference |
| **Borrowing** | None (gross exposure ≤ 100%). Only the `aggressive` variant may borrow, and it pays 5% a year on what it borrows |
| **Turnover** | About 3.7 times the portfolio a year (training era, A-001). The `partial-trade` challenger trades half of each gap and turns over 2.3 times (A-004) |
| **Holdings** | Each fund is held at a fixed fraction of the book between rebalances, and trades happen at the close they were decided on. The engine can also simulate real holdings (`drift`) and next-day trading (`lag`); both are off for every book, and A-003 measured what they change: very little |

## 5. The frozen settings

Only two settings were chosen from data, both on the first 70% of dates before the one-shot holdout. Everything else
was set in advance from the literature or the playbook and has never been tuned.

| Setting | Value | How it was set |
| --- | --- | --- |
| Portfolio volatility target | **10%** a year | Chosen in training from 5 logged variants |
| Cross-sectional momentum tilt | **off** | Chosen in training (same 5 variants) |
| Fund volatility target | 20% | Default, never tuned |
| Cap per fund · total | 25% · 100% | Default |
| Rebalance · buffer · cost | 21 days · 2 points · 5 bps | Default (the robustness check found 42 days consistently worse, 10–21 similar) |
| Correlation window · refit | 3 years · yearly | Default |
| Cluster threshold · multiplier caps | 0.7 · 2.5 | Default |
| Risk overlay | both directions, up to 2× | Default |
| Rule weights | mean–variance, refit every 21 days on one year | Default |

The paper record stores the two trained settings in its own file ([`research/paper.json`](../research/paper.json)). The
defaults live in the code, and `test/champion-pin.test.js` fails if a code change alters what they produce.

## 6. Guarantees, and how they are checked

| Guarantee | Checked by |
| --- | --- |
| **No look-ahead.** Every decision uses data up to that close only | Unit tests that change future prices and confirm earlier weights stay the same (`test/portfolio-trend.test.js`, `test/quant*.test.js`) |
| **Deterministic.** The same prices always give the same result | Every test, and the fingerprint test below |
| **The champion and every registered book never change** | `test/champion-pin.test.js` runs every trend book except `carry` (which needs live yield data) on fixed synthetic prices and compares fingerprints recorded when each was registered |
| **The paper record's calendar never shifts** | Every booking fetches prices from the same fixed date, stored in the record as `dataFrom`, rather than a rolling ten-year window that would start sliding once the provider's history grew longer (`test/data-since.test.js`) |
| **The paper record cannot be backfilled** | Each day's entry is hash-chained to the one before and committed by a GitHub Action after the close (`npm run paper -- --check` verifies the chain) |
| **No prices are stored** | The record keeps returns and weights only; data-provider terms are respected |
| **The paper record books what the backtest computes** | Each day is booked by [`paper-book.js`](../paper-book.js): yesterday's holdings earn today's price changes, and trades pay the backtest's 5 basis points. A test books the engine day by day and gets its backtest back (`test/paper-book.test.js`). Costs are charged from the first booked return day; before 2026-12-09 the record left them out, but it held only its start day |
| **Forward health is checked against fixed bands** | [`health.js`](../health.js) (rule `health-1`, declared 2026-12-09 before any return day was booked) compares the champion's record with its training years: limits, day-to-day swings, fall from its high. `npm run paper -- --check` prints it and the Evidence page shows it. The bands are tested against the run that measured them (`test/health.test.js`) |

## Every version in the paper record

Defined once in [`scripts/_books.mjs`](../scripts/_books.mjs), which both the paper record and the cross-market check
use. Each line changes one thing from the champion unless it says otherwise. *Early* books were in the record from its
first day (2026-12-03). *Late* books start on the first booking day after they were added and are judged only on days
from then on.

| Book | Type | What changes | Added |
| --- | --- | --- | --- |
| `champion` | Champion | Nothing: the frozen settings above | Early |
| `xs-tilt` | Challenger | Leans toward the funds with the best 12-month returns (Asness, Moskowitz & Pedersen 2013) | Early |
| `vol-12` | Challenger | 12% volatility target instead of 10% | Early |
| `slow-only` | Challenger | Drops the fastest rules (EWMAC 8, Breakout 20, Reversal) | Early |
| `weekly` | Challenger | Rebalances every 5 days instead of 21 | Early |
| `no-overlay` | Ablation | Without the risk overlay, to measure what it adds | Early |
| `aggressive` | Variant | Up to 2× gross, 60% per fund, 50% volatility target, financing charged | Early |
| `kalman` | Challenger | Adds a Kalman-filter trend rule (Benhamou 2016) | 2026-12-04 |
| `erc` | Challenger | Equal risk contribution between funds instead of clusters (Maillard, Roncalli & Teïletche 2010) | 2026-12-04 |
| `es-overlay` | Challenger | Also cuts risk when the past year's expected shortfall is worse than normal (Rockafellar & Uryasev 2000) | 2026-12-04 |
| `barbell` | Challenger | Fast and slow rules only, no medium ones (Etienne et al. 2025) | 2026-12-04 |
| `linear-trend` | Challenger | Adds a least-squares trend t-statistic rule (Baltas & Kosowski 2013) | 2026-12-04 |
| `yang-zhang` | Challenger | Volatility from open, high, low and close (Yang & Zhang 2000) | 2026-12-04 |
| `regime` | Challenger | Sizes by bull, correction, bear or rebound state (Zakamulin 2026; Goulding, Harvey & Mazzoleni 2023) | 2026-12-04 |
| `advanced` | Challenger | Kalman + ERC + expected shortfall together | 2026-12-04 |
| `carry` | Challenger | Halves longs in income funds whose yield is below T-bills (Koijen et al. 2018). Needs a Tiingo key on GitHub | 2026-12-04 |
| `tbill-cash` | Variant | Idle cash earns a T-bill fund's return (BIL) instead of 0% | 2026-12-04 |
| `core-satellite` | Challenger | Half equal-weight buy-and-hold, half the champion, idle cash in T-bills (playbook 3.6, option C) | 2026-12-04 |
| `tranched` | Challenger | The champion split into 4 parts that rebalance on different days (Hoffstein, Faber & Braun 2020; [A-001](research/EXPERIMENTS.md#a-001--rebalance-timing-luck-and-a-tranched-champion)) | 2026-12-07 |
| `partial-trade` | Challenger | Each rebalance trades half of the gap to the targets; exits still close in full (Gârleanu & Pedersen 2013; [A-004](research/EXPERIMENTS.md#a-004--turnover-control-trade-half-of-the-gap-at-each-rebalance)) | 2026-12-10 |
| `equal-rules` | Challenger | Inside each fund, the same share for every rule instead of weights fitted each month (DeMiguel, Garlappi & Uppal 2009; [A-005](research/EXPERIMENTS.md#a-005--rule-weights-the-same-share-for-every-rule-instead-of-weights-fitted-each-month)) | 2026-12-10 |
| `equal-partial` | Challenger | Both of the two above: equal rule weights inside each fund, and half of each gap traded at each rebalance ([A-006](research/EXPERIMENTS.md#a-006--both-fixes-together-equal-rule-weights-with-half-way-trading)) | 2026-12-13 |
| `dd-brake` | Challenger | Cuts the whole book, down to half size, between a 10% and a 20% fall from its own one-year high ([A-009](research/EXPERIMENTS.md#a-009--brake-on-the-books-own-drawdown)) | 2026-12-25 |
| `60-40` | Benchmark | 60% SPY, 40% IEF, rebalanced daily | Early |
| `spy` | Benchmark | 100% SPY | Early |

The quarterly retrain (`npm run paper -- --retrain`, run by the paper Action in January, April, July and October) adds
more. It picks the best of 16 settings (volatility target, rebalance interval, tilt) on all data to date and
registers it as a new late book, `retrain-YYYYqN`. All 16 are counted as tries.

## 8. Evidence so far

Every test below used real data and ran once. The records are in [`research/`](../research/). Sharpe is the return per
unit of risk; the worst drawdown is the largest fall from a peak.

### 8.1 One-shot tests (each used once; cannot be re-run)

| Test | Data the algorithm never saw | Champion | Benchmarks | What it shows |
| --- | --- | --- | --- | --- |
| **Holdout** (2026-12-03) | Last 30% of dates, late 2024 → Dec 2026, Alpaca data | Sharpe **1.28**, 10.1% a year, worst drop **8.4%** | Equal weight 1.17 / 11.3% · 60/40 0.90 / 10.5% · SPY 0.81 / 18.7% | Ahead, over one short period |
| **Backcast** (2026-12-04) | 1996 → Oct 2018, before the training data, Tiingo | Sharpe 0.60, 3.7% a year, worst drop **15.6%** | Equal weight 0.64 / 40.2% · 60/40 0.59 / 46.5% · SPY 0.53 / 55.2% | Large crash protection; no risk-adjusted edge (lead over 60/40: p = 0.48) |
| **Cross-market** (2026-12-04) | 25 other funds (17 countries, silver, oil, currencies, bonds), 1999 → 2026 | Sharpe 0.52, worst drop **30%** | Equal weight 0.47 / 52% | Slightly ahead; no version proven after counting 17 tries |

### 8.2 Training-era studies (real data to 2023-12-31; diagnostics, not proof)

These reuse data the settings were chosen on. They are good for finding problems and poor for proving anything.

- **Robustness** (2026-12-03): 53% of 36 nearby settings came within 0.15 Sharpe of the champion. That is a mixed
  result: neither a single spike nor a broad plateau.
- **Every version, one calendar each** (2026-12-05): the champion's Sharpe was 0.56 against equal weight's 0.65.
  `core-satellite` reached 0.67, and every other version was within about ±0.1 of the champion. The trend book's edge
  faded after 2009: Sharpe 0.67 from 1996 to 2009, then 0.37 from 2010 to 2023.
- **Rebalance timing luck** ([A-001](research/EXPERIMENTS.md#a-001--rebalance-timing-luck-and-a-tranched-champion),
  2026-12-07): the same champion run on the 21 possible rebalance calendars ranges from **0.43 to 0.60** Sharpe, and
  from 13.5% to 22.7% worst drawdown. The champion's own calendar is average on Sharpe (0.55, median 0.54) but lucky
  on drawdown (15.6% against a median of 17.1%). Splitting it into four calendars (`tranched`) gives the median Sharpe
  (0.54) with a smaller drawdown (14.8%) and the same turnover.
- **Every version with calendar luck averaged out**
  ([A-002](research/EXPERIMENTS.md#a-002--every-version-compared-with-calendar-luck-averaged-out), 2026-12-07): the
  training-era picture, below. Each version runs as four tranches on the same dates (1996-03 to 2023-12). Thirteen of
  the sixteen other versions are within ±0.05 Sharpe of the champion. `slow-only` stands out modestly (+0.09; its
  worst calendar beats the champion's best). Without the risk overlay, the drawdown is smaller (9.9% against 14.8%)
  at a similar Sharpe. Only `core-satellite` reaches equal weight's Sharpe. After counting 18 tries, none is better
  than luck.

| Version (4 tranches each) | Sharpe | Annual return | Worst drawdown | Range over its 4 calendars |
| --- | ---: | ---: | ---: | ---: |
| `core-satellite` | 0.66 | 7.1% | 33.9% | 0.63–0.67 |
| `slow-only` | 0.63 | 4.0% | 14.7% | 0.59–0.65 |
| `erc` | 0.58 | 3.7% | 15.6% | 0.45–0.64 |
| `no-overlay` | 0.57 | 2.3% | 9.9% | 0.48–0.60 |
| `tbill-cash` | 0.57 | 3.6% | 14.8% | 0.46–0.59 |
| `regime` | 0.57 | 3.6% | 15.3% | 0.48–0.57 |
| `linear-trend` | 0.56 | 3.6% | 15.7% | 0.46–0.61 |
| `xs-tilt` | 0.56 | 3.9% | 18.0% | 0.48–0.58 |
| `yang-zhang` | 0.55 | 3.5% | 14.9% | 0.46–0.56 |
| `vol-12` | 0.55 | 3.8% | 17.7% | 0.41–0.58 |
| **`champion`** (= `tranched` here) | **0.54** | **3.4%** | **14.8%** | **0.43–0.56** |
| `kalman` | 0.54 | 3.3% | 14.8% | 0.45–0.56 |
| `advanced` | 0.53 | 3.1% | 14.9% | 0.38–0.60 |
| `es-overlay` | 0.53 | 3.1% | 14.2% | 0.45–0.55 |
| `weekly` | 0.51 | 3.1% | 17.5% | 0.48–0.53 |
| `barbell` | 0.50 | 3.1% | 20.2% | 0.44–0.52 |
| `aggressive` | 0.31 | 4.1% | 49.6% | 0.17–0.37 |
| Equal weight | 0.65 | 9.0% | 40.2% | |

- **The backtest's shortcuts** ([A-003](research/EXPERIMENTS.md#a-003--how-much-do-the-backtests-shortcuts-flatter-the-champion),
  2026-12-09): the champion with real holdings and next-day trading, each variant on all 21 calendars so calendar
  luck cancels. The shortcuts flatter it very little, and costs matter more than either.

| The champion's settings, 21-calendar means | Sharpe | vs as tested | Annual return | Worst drawdown |
| --- | ---: | ---: | ---: | ---: |
| As tested (fixed fractions, trades at the deciding close, 5 bps) | 0.53 | | 3.4% | 17.6% |
| Real holdings and next-day trading | 0.52 | −0.02 | 3.3% | 17.8% |
| The same at 10 bps | 0.49 | −0.04 | 3.1% | 18.0% |
| The same at 20 bps | 0.43 | −0.10 | 2.7% | 18.4% |
| The same with idle cash in T-bills | 0.54 | +0.01 | 3.5% | 17.8% |

- **Turnover control** ([A-004](research/EXPERIMENTS.md#a-004--turnover-control-trade-half-of-the-gap-at-each-rebalance),
  2026-12-10): the champion moving each holding only half of the way to its target at every rebalance (engine option
  `tradeRate`, off for every other book). Each variant ran on all 21 calendars. Turnover fell by 38%, and the Sharpe
  ratio rose on every calendar. The mean Sharpe gain was more than the pre-registration expected, a reason for caution.
  By the rule fixed in advance, it joined the forward record as the `partial-trade` challenger. It is not a change to
  the champion.

| 21-calendar means | Sharpe | vs champion | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Champion as tested (5 bps) | 0.53 | | 3.4% | 6.8% | 17.6% | 3.7× |
| Half-way trading as tested (5 bps) | 0.57 | +0.04 | 3.3% | 6.0% | 16.3% | 2.3× |
| Champion, real execution, 20 bps | 0.43 | | 2.7% | 6.8% | 18.4% | 3.7× |
| Half-way trading, real execution, 20 bps | 0.50 | +0.07 | 2.9% | 6.0% | 16.4% | 2.3× |

- **Rule weights** ([A-005](research/EXPERIMENTS.md#a-005--rule-weights-the-same-share-for-every-rule-instead-of-weights-fitted-each-month),
  2026-12-10): the champion with the same share for every rule inside each fund, instead of weights fitted every
  month on the past year (model option `weights: 'equal'`, off for every other book). Each variant ran on all 21
  calendars. The fitted weights leaned on about five rules, moved a fifth of the weight each month and gave the
  reversal rule twice an equal share. With equal shares the mean Sharpe rose by 0.07, on 14 of the 21 calendars, and
  turnover fell by 16%. The gain was more than the pre-registration expected, a reason for caution. By the rule fixed
  in advance, it joined the forward record as the `equal-rules` challenger. It is not a change to the champion.

| 21-calendar means | Sharpe | vs champion | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Champion as tested (5 bps) | 0.53 | | 3.4% | 6.8% | 17.6% | 3.7× |
| Equal rule weights as tested (5 bps) | 0.60 | +0.07 | 3.7% | 6.5% | 16.5% | 3.1× |
| Champion, real execution, 20 bps | 0.43 | | 2.7% | 6.8% | 18.4% | 3.7× |
| Equal rule weights, real execution, 20 bps | 0.51 | +0.08 | 3.2% | 6.5% | 17.4% | 3.1× |

- **Both fixes together** ([A-006](research/EXPERIMENTS.md#a-006--both-fixes-together-equal-rule-weights-with-half-way-trading),
  2026-12-13): the champion with equal rule weights and half-way trading at once, against each change alone. Each
  variant ran on all 21 calendars. The gains mostly added up: the mean Sharpe was 0.63, above both parents, and
  higher than the champion's on 20 of the 21 calendars. Turnover halved. This is the third look at the same years, so
  it is a reason to watch the book, not evidence. By the rule fixed in advance, it joined the forward record as the
  `equal-partial` challenger. It is not a change to the champion.

| 21-calendar means | Sharpe | vs champion | Annual return | Volatility | Worst drawdown | Turnover |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Champion as tested (5 bps) | 0.53 | | 3.4% | 6.8% | 17.6% | 3.7× |
| Half-way trading alone | 0.57 | +0.04 | 3.3% | 6.0% | 16.3% | 2.3× |
| Equal rule weights alone | 0.60 | +0.07 | 3.7% | 6.5% | 16.5% | 3.1× |
| Both together as tested (5 bps) | 0.63 | +0.10 | 3.6% | 5.8% | 15.4% | 2.0× |
| Champion, real execution, 20 bps | 0.43 | | 2.7% | 6.8% | 18.4% | 3.7× |
| Both together, real execution, 20 bps | 0.57 | +0.13 | 3.2% | 5.9% | 15.9% | 1.9× |

### 8.3 What the evidence says

- **Crash protection is real.** In every test, the champion's worst fall was smaller than every benchmark's: 8%
  against 11–19% in the holdout, 16% against 40–55% in the backcast, and 30% against 52% across other markets.
- **A risk-adjusted edge over simple diversification is not proven.** Equal weight matched or beat it in the
  backcast and the training era. The holdout lead covers about two years, and the cross-market lead is within noise.
- **Small differences between versions mean nothing.** The rebalance calendar alone moves the Sharpe by up to 0.17,
  and with it averaged out most versions land within ±0.05 of the champion.
- **No version looks ahead.** A test changes every price after a decision day and checks that nothing before it moves, for
  every registered version ([`test/no-lookahead.test.js`](../test/no-lookahead.test.js)). It runs on every push.
- **The backtests do not lean on their shortcuts.** Real holdings and next-day trading together cost 0.02 Sharpe
  on average (A-003). Higher trading costs would cost more.
- **Trading less looks like the most promising improvement so far.** Moving half way to each target cut turnover by
  38% with no loss in the training years (A-004). Equal rule weights cut it by 16% (A-005). Together they halved it
  and raised the mean Sharpe from 0.53 to 0.63 (A-006). All three are looks at the same 28 years, so the forward
  record has to confirm them, as for every challenger.
- **The forward paper record will decide.** It started on 2026-12-03, and the first promotion review is due after
  252 booked days. It has booked no day since its start, because the data keys it uses were rejected and need
  renewing.

## 9. Known limitations

- **Idle cash earns 0%.** Real cash earned 4–5% a year in parts of the record, so the champion's returns are
  understated whenever it is partly in cash. `tbill-cash` measures this.
- **Weights do not drift between rebalances, and trades happen at the close they were decided on.** A real account's
  holdings move with prices, and its orders go in after the close. Measured in A-003 on the training era: together
  these cost 0.02 Sharpe and 0.1 point of annual return, averaged over all 21 calendars, against calendar
  luck of up to 0.17. The paper record keeps the backtest's accounting so the two stay comparable.
- **Costs are assumed, not measured.** Every book pays 5 basis points a trade. Each extra 5 basis points takes about
  0.2 points a year off the return, and at 20 basis points the Sharpe falls by 0.10 (A-003). The large funds trade
  for less than 5; the small ones may cost more. The `partial-trade` challenger is less exposed, because it trades
  38% less (A-004).
- **The holdout and the forward record use one exchange's prices.** Alpaca's free plan reports trades on IEX only, so a
  day's price is the last trade there, which can differ a little from the official close, most for thinly traded funds.
  Daily returns still matched Tiingo's consolidated ones closely (correlation 0.989 to 1.000 across the research funds,
  measured 2026-12-03 with `npm run data`). Every version is booked at the same prices, so comparisons between them are
  less affected than any single day's return. The training era, backcast and cross-market tests use Tiingo.
- **The calendar matters.** See A-001. Results from a single calendar overstate how precisely they are known.
- **Long only.** It cannot profit from falling markets, only step aside. Gains in bear markets come from bonds, gold
  or the dollar trending up.
- **Short holdout.** About two years, in a strong market for most of the funds.
- **Edge decay.** Published research and the training-era split both show weaker trend-following returns after 2009.
- **ETF history.** Many of the funds started between 1999 and 2007, and the backcast's first years (1996 to late 1998)
  hold SPY alone. Those years test a single-fund trend rule more than a diversified portfolio.

## 10. How a challenger can replace the champion

The rule is fixed in code before any forward data exists ([`promotion.js`](../promotion.js), version `promote-4`,
declared 2026-12-26, still before any forward day; `promote-2` added the missed-days rule, `promote-3` replaced the
statistical test and `promote-4` took interest on cash out of the comparison, for the reasons below). In short:

- **When:** after every 252 booked days of the forward record. The first review is after 252 days, the next after
  504, and so on.
- **Who:** every trend book except the champion, the ablation and any book that borrows (`aggressive`). Benchmarks
  are never candidates, and neither is `tbill-cash`, the champion plus interest on idle cash. Another book that earns
  interest (`core-satellite`) is compared with `tbill-cash` instead of the champion.
- **Test:** for each candidate, a paired t-test on 21-day blocks of whether its Sharpe beats the champion's on the same
  days. All candidates are corrected together (Holm). The significance level is 2.5% at the first review, 1.25% at
  the second, and keeps halving, so all reviews together aim at under 5%. Looking every year does not raise the
  chance of a false promotion.
- **Guards:** its worst drawdown may be at most 5 points deeper than the champion's over the same days, and Compass
  Verify must not call its record "Data problem" or "Likely overfit".
- **Missed days:** an entry that covers several trading days, because the daily run was down, counts toward totals and
  drawdowns, but not toward the Sharpe or the 252 days.
- **Outcome:** the rule only recommends. The candidate with the strongest evidence (lowest corrected p-value) is
  named, and replacing the champion stays a person's decision, recorded in git. Books are never removed from the
  record, so the old champion would keep booking beside the new one. If no candidate qualifies, the champion stays.
- **No second looks:** review *k* only reads the first *k* × 252 days. Running it again later in the same year gives
  the same answer, so nobody can keep checking until luck produces a yes.

**Why the test changed (2026-12-26).** The first version used a block bootstrap, and simulated records showed it was wrong
both ways. With 19 challengers no better than the champion, it passed one at the first review 7.6% of the time instead of 2.5%.
And its smallest possible p-value was too large for the bar from about the third review on, so nothing could have qualified.
The new test passed one 2.2% to 3.2% of the time at the first review, across four kinds of simulated market (plain,
clustered swings, skewed, persistent). At the third review it was 0.5% to 1.0%, against 0.6%.

**Why interest is taken out (2026-12-26).** `tbill-cash` trades exactly like the champion and adds a steady trickle of interest.
On simulated first years (T-bills at 3.5%, about 30% idle) it passed the Sharpe test 60 times out of 60, without trading any
better. Holding idle cash in T-bills can still be a sensible choice; it needs a decision, not a test.

**What the rule can and cannot find.** Real differences are hard to prove in few years. This is the Sharpe lead a challenger
needs for an 80% chance to pass the test, by its correlation with the champion (simulated, with four retrains added a year):

| Correlation with the champion | 1 year | 3 years | 5 years | 10 years |
| --- | ---: | ---: | ---: | ---: |
| 0.80 | 4.2 | 2.3 | 1.9 | 1.5 |
| 0.90 | 3.0 | 1.6 | 1.3 | 1.1 |
| 0.97 | 1.6 | 0.9 | 0.7 | 0.6 |

The training-era leads of the best challengers are about 0.1. A lead that small would take decades to prove, so expect the
rule to keep the champion. "Not promoted" means "not proven", not "worse".

Running `npm run paper -- --promote` prints the review. Until 252 days are booked, it says when the first one is due.

---

Related: [RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md) (how ideas are tested) ·
[EXPERIMENTS.md](research/EXPERIMENTS.md) (every pre-registered study and its result) ·
[QUANT_METHODOLOGY.md](engineering/QUANT_METHODOLOGY.md) (the equations) ·
[LITERATURE.md](research/LITERATURE.md) (the research behind it).
