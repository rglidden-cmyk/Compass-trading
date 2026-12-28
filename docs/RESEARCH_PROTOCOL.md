# Research protocol: changing the algorithm without fooling ourselves

The rules for testing an idea and for letting a better version replace the champion. They exist because the easiest
way to get a good backtest is to try many ideas and keep the best. Each rule below closes off one way of doing that by
accident.

The algorithm itself is described in [ALGORITHM.md](ALGORITHM.md). Every study run under these rules is in
[EXPERIMENTS.md](research/EXPERIMENTS.md). The long-form reasoning is in the
[improvement playbook](ALGO_IMPROVEMENT_PLAYBOOK.md).

---

## The five rules

1. **The champion is frozen.** Its settings and its code path never change. A change to the engine must leave every
   registered book's output identical; `test/champion-pin.test.js` checks this on every push. New behaviour goes
   behind a new option that is off by default.
2. **Write it down before running it.** Every real-data study is pre-registered in
   [EXPERIMENTS.md](research/EXPERIMENTS.md) and committed before it runs: the question, the data, the expected result,
   and what will be done with each possible outcome. The commit is the timestamp. The result goes in the same entry
   afterwards, whatever it shows.
3. **Explore only on the training era.** Real-data exploration stops at 2023-12-31. The champion's holdout (2024
   onward), the backcast and the cross-market check have each been used once and are closed.
4. **Every try counts.** Every variant that is run is a try. Tries are logged in
   [`research/trials.json`](../research/trials.json), and the luck correction (Deflated Sharpe) uses the count. A new
   challenger raises the bar for every book, including itself.
5. **Only unseen days decide.** A challenger can replace the champion only on the forward paper record, under the
   promotion rule fixed in advance ([`promotion.js`](../promotion.js)). No backtest, however good, promotes anything.

## The data, and what each part may be used for

| Data | Span | Status | May be used for |
| --- | --- | --- | --- |
| **Training era** (Tiingo, 25 research funds) | 1993 → 2023-12-31 | Open | Exploration, diagnostics, designing challengers |
| **Holdout** (Alpaca, last 30% of dates) | late 2024 → 2026-12-03 | **Used** 2026-12-03 | Nothing. Re-running is refused unless forced, and forced runs are marked |
| **Backcast** (Tiingo) | 1996 → 2018-10-31 | **Used** 2026-12-04 | Nothing new |
| **Cross-market** (25 other funds) | 1999 → 2026 | **Used** 2026-12-04 | Nothing new |
| **Forward paper record** | 2026-12-03 onward | Growing daily | Judging books; the yearly promotion review |

Note that the training era overlaps the backcast (1996–2018). Anything designed on the training era is in-sample for
those years, so the backcast cannot confirm it.

## From idea to champion

```
 idea ──► pre-register ──► explore once ──► record result ──► register a book ──► forward record ──► yearly review
          (EXPERIMENTS)    (training era)   (same entry)      (_books.mjs)        (GitHub Action)    (promotion.js)
```

### 1. The idea

Write down why it should work, with a source. Prefer ideas from published research that predate our data or that
fix a problem a test has found, such as the backcast's idle cash or the calendar luck in A-001. Avoid ideas suggested
by staring at a chart of our own results: those are fitted to noise.

### 2. Pre-register

Add an entry to [EXPERIMENTS.md](research/EXPERIMENTS.md) with the next number (A-003, …) and commit it before
running anything. The entry fixes:

- **Why** and the source.
- **Data:** which funds, which dates, and what happens to idle cash.
- **What is run:** the exact variants. Usually one; a few at most.
- **Expectations:** what you think will happen, in numbers.
- **Decision:** what will be done with each outcome, written so that a disappointing result cannot quietly turn into
  "try a slightly different version".
- **Counting:** how many tries it adds.
- **Command:** what will be run.

### 3. Explore once, on the training era

```bash
npm run explore                    # every trend version vs equal weight, one calendar each
npm run explore -- --tranches 4    # the same with calendar luck averaged out
npm run timing-luck                # the champion on all 21 rebalance calendars
npm run shortcuts                  # the champion with real holdings, next-day trading and higher costs (A-003)
npm run turnover                   # the champion against half-way trading, on all 21 calendars (A-004)
npm run rule-weights               # the champion against equal rule weights, on all 21 calendars (A-005)
npm run stack                      # equal rule weights and half-way trading together, against each alone (A-006)
npm run robustness                 # 36 nearby settings: plateau or spike?
```

None of these write anything, except `npm run shortcuts -- --write`, `npm run turnover -- --write` and
`npm run rule-weights -- --write` and `npm run stack -- --write`, which save their summary numbers. They need a free Tiingo key and use about 26 of the roughly 50 requests an hour that the free plan
allows, so allow an hour between runs. Prices stay in memory and are never saved.

### 4. Record the result

Fill in the entry's result, whatever it shows, and say plainly which expectations held. If the decision says
"register", register. If it says "drop", drop it. A result that makes you want a different variant is a new
pre-registration, and its tries count.

### 5. Register a book

Add the book to `lateBooks` in [`scripts/_books.mjs`](../scripts/_books.mjs) with a label that names the source, and
add it to [`ui/catalog.js`](../ui/catalog.js) so the site can show it (a test checks the two agree). Add its
fingerprint to `test/champion-pin.test.js`. A book's definition never changes after it starts. If it is wrong, add a
corrected book under a new name.

### 6. The forward record books it

The paper Action ([`.github/workflows/paper.yml`](../.github/workflows/paper.yml)) runs every weekday at 22:23 UTC,
after the US close, and tries again at 01:23 and 09:23 UTC; a retry after a booked day adds nothing. It books one entry for every book: the day's return and the new weights, hash-chained to the
previous entry and committed to [`research/paper.json`](../research/paper.json). A late book starts on its first booking day and is
judged only on days from then on. Nothing is traded.

### 7. The yearly review

After every 252 booked days, `npm run paper -- --promote` applies the promotion rule (version `promote-4`, declared
2026-12-26, before the record had any forward days; `promote-2` added the missed-days rule, `promote-3` a better test,
`promote-4` the interest rule):

- **Candidates:** every trend book except the champion, the ablation, books that borrow and `tbill-cash` (the champion plus
  interest). A book that earns interest on idle cash is compared with `tbill-cash`, not with the champion.
- **Test:** a paired t-test of the Sharpe difference on 21-day blocks of common days, with Holm's correction across all
  candidates. The significance level is 2.5% at the first review and halves at each later one, so the total chance
  of a false promotion is held to about 5% however many years the record runs. How small a lead it can find is in
  [ALGORITHM.md](ALGORITHM.md), section 10.
- **Guards:** at most 5 points more drawdown than the champion, and Compass Verify must not call the record "Data
  problem" or "Likely overfit".
- **Fixed cut-offs:** review *k* reads only the first *k* × 252 days, so re-running it later gives the same answer.
- **Missed days:** when the daily run is down, the next entry covers the whole gap and records how many days (`days`).
  It counts toward totals and drawdowns. It is not one day's return, so it adds nothing to the Sharpe or the 252 days.
- **It recommends; a person decides.** The decision is recorded in git, in [PROGRESS.md](PROGRESS.md) and in a new
  EXPERIMENTS entry.

## Counting tries

| What | Counts as |
| --- | --- |
| A variant run on real data in a pre-registered study | One try in its family |
| A registered paper book | One try when the forward record is judged |
| The quarterly retrain | One try per candidate setting (16 each quarter) |
| Diagnostics that cannot choose anything (calendar offsets, fixed splits) | Not a try, if the entry says so in advance |
| Synthetic-data tests | Not a try: they check code, not markets |

## Things that are never done

- Editing the champion's settings, or engine code in a way that changes any registered book.
- Editing files in `research/` by hand. Scripts write them, and git keeps their history.
- Changing either fund list after results exist.
- Running a one-shot test again without `--force`, or presenting a forced run as a first run.
- Choosing a setting from holdout, backcast or cross-market results.
- Calling a training-era result evidence. It is a reason to register a book, nothing more.
- Placing real orders.

## Running the commands

| Command | Needs | Writes |
| --- | --- | --- |
| `npm run explore`, `timing-luck`, `robustness` | Tiingo key | Nothing |
| `npm run shortcuts -- --write` | Tiingo key | `research/shortcuts.json`: summary numbers, no prices (A-003, run once) |
| `npm run turnover -- --write` | Tiingo key | `research/turnover.json`: summary numbers, no prices (A-004, run once) |
| `npm run rule-weights -- --write` | Tiingo key | `research/rule-weights.json`: summary numbers, no prices (A-005, run once) |
| `npm run stack -- --write` | Tiingo key | `research/stack.json`: summary numbers, no prices (A-006, run once) |
| `npm run challengers -- --write` | Tiingo key | `research/challengers.json`: summary numbers, no prices (A-007 to A-009, run once; never written over), and 3 tries in `research/trials.json` |
| `npm run quantum -- --write` | Tiingo key | `research/quantum.json`: summary numbers, no prices (A-010 to A-012, run once; never written over), and 3 tries in `research/trials.json` |
| `npm run paper` | Alpaca keys | `research/paper.json` (normally only the Action runs it) |
| `npm run paper -- --check` / `--report` / `--promote` | Nothing | Nothing |
| `npm run paper -- --retrain` | Alpaca keys | A new book and its tries (quarterly, by the Action) |
| `npm run portfolio`, `backcast`, `crosscheck` | Keys | One-shot records, already used; refused without `--force` |
| `npm test` | Nothing | Nothing. Includes the fingerprint test of every book |

Keys go in `.env` (see [SETUP.md](../SETUP.md)) and never in code or commits. In a network sandbox that routes traffic
through a proxy, Node's built-in `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set:

```bash
NODE_USE_ENV_PROXY=1 npm run explore
```
