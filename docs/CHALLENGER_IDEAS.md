# Challenger ideas

**Update 2026-12-23:** the owner said "yes, add challengers". The three ideas below are now pre-registered as A-007,
A-008 and A-009 in [EXPERIMENTS.md](research/EXPERIMENTS.md), with their engine options (off by default) and
`npm run challengers`. They have not been run on real data yet, and no performance claim is made for any of them.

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
