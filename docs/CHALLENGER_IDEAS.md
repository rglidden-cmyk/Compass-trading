# Challenger ideas

**Update 2026-12-23:** the owner said "yes, add challengers". The three ideas below are now pre-registered as A-007,
A-008 and A-009 in [EXPERIMENTS.md](research/EXPERIMENTS.md), with their engine options (off by default) and
`npm run challengers`. **Run once on 2026-12-25:** A-007 and A-008 were dropped, and A-009 joined the forward record as
`dd-brake`. The tries count is now 12, with A-010 to A-012.

The text below is the original proposal, kept as written. Nothing here is claimed to work. The holdout, backcast and
cross-market data stay closed ([RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md)). Each idea is explored on the training
era only (to 2023-12-31), then judged on the forward paper record under `promotion.js`.

Trials today: `research/trials.json` shows quantEnsemble 1, quantEnsemble31 0, trendPortfolio 5 (6 in all). Every idea
below would add to that count, which raises the luck-correction bar for every book.

## 1. Cluster-fix book: instrument weights from complete average-linkage clustering

- **Why.** `clusterRules` in `quant31.js` stops merging at two clusters (`while (cl.length > 2)`), so when only two
  groups remain, they are never joined even if they are as correlated as the rest. Three near-identical funds get
  weights 0.25 / 0.25 / 0.5 instead of one third each. The review found this with `test/algo-review.test.js` (marked
  todo). Fixing it inside the engine would change the frozen champion's weights whenever it applies, so it can only
  arrive as a new option, off by default, and a new book.
- **Hypothesis.** Instrument weights that follow the stated rule (merge above rho = 0.7 until no pair qualifies) give
  a steadier IDM and no accidental over-weight of a lone fund. Direction of any Sharpe change is unknown; this is
  mainly a correctness challenger.
- **Pre-registered test.** Training era, same 25 funds, all 21 rebalance calendars (as in `npm run timing-luck`).
  Decision rule fixed beforehand: register as a book only if the paired Sharpe difference vs the champion, averaged
  over calendars, is not negative and max drawdown is no more than 5 points worse (the guard in the promotion rule).
  Report how often the two-cluster case actually occurs in the training windows before looking at returns.
- **Trials added.** 1 (trendPortfolio family).

## 2. Volatility-scaled trade buffer

- **Why.** The fixed 2-point buffer treats a quiet bond fund and a volatile equity fund alike. A-004 (half-way
  trading) showed turnover noise is worth controlling; a buffer measured in units of each fund's own daily volatility
  is a different, literature-backed way to net out noise (no-trade zones in Gârleanu & Pedersen 2013 widen with
  volatility and trading cost).
- **Hypothesis.** Skipping trades smaller than k times the fund's recent weight-noise reduces turnover and cost
  without lowering exposure to real trend changes.
- **Pre-registered test.** One value of k fixed in the entry before running (chosen from the cited theory, not
  tuned), training era, all 21 calendars, compared with the champion on net Sharpe, turnover per year and max
  drawdown. Outcomes decided in advance: register if turnover falls and net Sharpe is not lower; otherwise log the
  failure and stop.
- **Trials added.** 1 (a single pre-fixed k; each extra k would add 1 more).

## 3. Own-drawdown exposure brake

- **Why.** The README shows the champion's strength is crash protection. A brake on the book's own trailing
  drawdown is a standard, simple risk-management overlay that is separate from the vol and ES overlays already in
  the engine, so it tests whether those leave drawdown risk on the table.
- **Hypothesis.** Scaling the whole book down when it is more than D below its own 252-day high, and back up
  linearly as it recovers, further limits worst drawdown with a small cost to Sharpe. The risk is whipsaw: selling
  after the fall and missing the rebound, so the test must report that cost.
- **Pre-registered test.** D and the scaling slope fixed in the entry in advance (single setting), training era only,
  all 21 calendars, also run on the 2000-02 and 2008 windows inside the training era (which the backcast overlaps, so
  those are in-sample for it and cannot confirm it). Judged on max drawdown, Sharpe and time under water against the
  champion. Register only if drawdown improves and Sharpe loses no more than a margin set in the entry.
- **Trials added.** 1 (a single pre-fixed setting).

Total if all three were run: 3 added, bringing the count to 9.

## 2026-12-25: can the book earn more without just taking more risk?

Proposals only: nothing here is registered, run or claimed to work. Sources marked *(summary)* were seen only as search
results or their summaries, not read in full. Returns from any borrowing or extra exposure are **more risk**, and are
called that below.

**The short answer.** The one gain that adds no market risk is paying idle cash the T-bill rate, and that is already
the `tbill-cash` book (A-002, training era: 3.6% a year against 3.4% with each split over 4 calendars). It corrects
the accounting and makes the trend rule no better. Also already covered: a higher volatility target without borrowing
(`vol-12`), heavy borrowing (`aggressive`), a core plus trend (`core-satellite`), and a faster or slower rule set
(`slow-only`, `barbell`). Dropping funds that dilute is not proposed: the fund list is fixed, and picking which to
drop from their past returns would be fitting.

### A. First, measure where the unused risk goes (not a challenger)

- **What.** The book aims at 10% volatility and ran at 6.8% in the training era (A-004). Report, per rebalance, the
  average share in cash and how often each limit binds: no signal, 25% per fund, 100% in total, the overlay.
- **Source.** Volatility targeting mainly cuts tail risk, with Sharpe gains mostly in risk assets
  ([Harvey et al. 2018](https://people.duke.edu/~charvey/Research/Published_Papers/P135_The_impact_of.pdf), *(summary)*).
  So hitting the target is not by itself a reason to expect a better Sharpe.
- **Why it might help.** B and C assume different causes. This says which, if either, is real.
- **What would show the premise wrong.** Realised risk is short of target mostly because funds have no up-trend. Then
  lifting limits or borrowing adds little, and the cash is the strategy working as designed.
- **Tries.** 0, if pre-registered as reporting holdings only: no returns, no Sharpe, and no setting chosen from it.

### B. The champion with modest borrowing, to compare at like risk

- **What.** `volTarget` 0.15 with `maxGross` 1.5 (one setting: 10% × 10 / 6.8, rounded), borrowing charged at the T-bill
  rate of the day plus a fixed spread written into the entry. Needs a new option; today's charge is a flat 5%.
- **Source.** A diversified, lower-risk portfolio levered to a stock-heavy one's risk has earned more
  ([Asness, Frazzini & Pedersen 2012](https://www.aqr.com/insights/research/journal-article/leverage-aversion-and-risk-parity),
  *(summary)*). Borrowing and trading costs can remove that edge
  ([Anderson, Bianchi & Goldberg 2012](https://cdar.berkeley.edu/sites/default/files/2012_Anderson-et-al.-WillRiskStrategyOutperfom.pdf),
  *(summary)*).
- **Plainly.** A higher return here is **only more risk**, with deeper falls. Borrowing does not raise Sharpe; after
  costs it usually lowers it. The first paper is about risk parity, not a long-only trend book.
- **What would show it wrong.** Mean Sharpe over 21 calendars more than 0.03 below the champion's after financing, or
  annual return per point of worst drawdown lower than the champion's.
- **Tries.** 1. `promotion.js` excludes books that borrow, so it could never replace the champion. It would only tell
  the owner what more return costs.

### C. A floor under positions in up-trends (long-bias floor)

- **What.** `model: { floor: 0.5 }`: while a fund's forecast is positive, hold at least half a typical position. The
  engine already has the option; it is listed in `scripts/train-quant.mjs` (playbook 3.6, option A) and, going by
  `research/trials.json`, has never been run on real data.
- **Source.** Much of the gap between time-series and cross-sectional momentum comes from the former's changing net
  long position in risky assets ([Goyal & Jegadeesh 2018](https://econpapers.repec.org/RePEc:oup:rfinst:v:31:y:2018:i:5:p:1784-1824.),
  *(summary)*; in several asset classes they found the scaled cross-sectional version did better, so this is indirect).
- **Why it might work.** Weak up-trends now leave money idle that could earn the assets' long-run premium.
- **Plainly.** Mostly **more market exposure**, not more skill. Weaker crash protection is the likely price.
- **What would show it wrong.** Mean Sharpe over 21 calendars below the champion's, or mean worst drawdown more than
  3 points deeper.
- **Tries.** 1 (floor 0.5 only; 0.3 or the forecast offset would each add 1).
