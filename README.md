<p align="center">
  <img src="docs/img/banner.svg" alt="Compass Verify: is your backtest skill or luck?" width="100%">
</p>

<p align="center">
  <a href="https://github.com/rglidden-cmyk/Compass-trading/actions/workflows/test.yml"><img src="https://github.com/rglidden-cmyk/Compass-trading/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <img src="https://img.shields.io/badge/licence-MIT-black" alt="MIT licence">
  <img src="https://img.shields.io/badge/node-22%2B-black" alt="Node 22+">
  <img src="https://img.shields.io/badge/runtime%20deps-0-black" alt="zero runtime dependencies">
  <img src="https://img.shields.io/badge/uploads-none%20(runs%20in%20your%20browser)-black" alt="no uploads">
</p>

<p align="center">
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#the-platform"><b>The platform</b></a> ·
  <a href="#results-at-a-glance"><b>Results</b></a> ·
  <a href="#what-it-checks"><b>What it checks</b></a> ·
  <a href="#the-math"><b>The math</b></a> ·
  <a href="#the-compass-algorithm"><b>The algorithm</b></a> ·
  <a href="#docs"><b>Docs</b></a>
</p>

---

**Is your backtest skill or luck?** Most backtests are the best of many tries. Drop in a strategy's returns, or a raw
trade log, and Compass tells you in seconds whether to trust it, and why: luck, a look-ahead bug, bad data, trading costs,
a martingale-style blow-up risk, or just the market going up.

**Try it: [compass-trading-kappa.vercel.app](https://compass-trading-kappa.vercel.app)**. It is free and needs no account.

It's for anyone about to risk money on a backtest, and for those who judge other people's: prop firms, strategy
marketplaces, copy-trading apps and trading communities.

> **Beta.** Research and paper trading only, not investment advice. Files are checked in your browser. Nothing is sent
> unless you ask for a signed certificate, and even then nothing is stored. No analytics, no cookies.

<p align="center"><img src="docs/img/demo.gif" alt="Demo: four simulated strategies; Strategy A is picked, turns out to be the best of 40 tries and is flagged as likely overfit, its Sharpe cut from 0.75 to 0.11; then 30 simulated applicants are ranked" width="760"></p>
<p align="center"><sub>Demo on the built-in SIMULATED samples: one guess and its report, then 30 traders ranked at once. The one-page summary is in <a href="docs/ONE_PAGER.md">docs/ONE_PAGER.md</a>.</sub></p>

## Results at a glance

Compass is tested on its own algorithm first. Every test below ran **once**, on real data, and is recorded in
[`research/holdouts.json`](research/holdouts.json).

| Test | Data the algorithm never saw | Compass | Benchmarks | What it shows |
| --- | --- | --- | --- | --- |
| **Holdout** | Last 30% of dates (late 2024 → Dec 2026), 25 ETFs | Sharpe **1.28**, worst drop **8%** | Equal weight 1.17 / 11% · 60/40 0.90 / 11% · SPY 0.81 / 19% | Ahead, but one short period |
| **Backcast** | 1996 → 2018, incl. 2000–02 and 2008 | Sharpe 0.60, worst drop **16%** | Equal weight 0.64 / 40% · 60/40 0.59 / 46% · SPY 0.53 / 55% | Strong crash protection, no risk-adjusted edge |
| **Cross-market** | 25 different funds (17 countries, silver, oil, FX, bonds), 1999 → 2026 | Sharpe 0.52, worst drop **30%** | Equal weight 0.47 / 52% | Slightly ahead; not proven after 17 tries |
| **Strategy zoo** | 15 textbook rules, 1990s → 2026 | 0 of 15 pass | — | Famous rules don't survive the luck correction |

**The honest summary:** the algorithm reliably cuts crash losses by roughly half to two-thirds. Whether it beats a
simple diversified portfolio on risk-adjusted terms isn't proven yet. The forward paper record,
started on 3 December 2026, is meant to settle it. It is paused: no day has been booked since the first, because the
market-data keys need replacing ([SETUP.md](SETUP.md#github-actions)).

<p align="center"><img src="docs/img/crosscheck.svg" alt="Cross-market check: Sharpe ratio of 17 versions" width="680"></p>

## The platform

<p align="center"><img src="docs/img/landing.png" alt="The public page: 'Is your backtest skill or luck?', a box to drop a file, 40 random strategies drawn as a landscape with the lucky one in gold, and four simulated examples" width="100%"></p>

**The public site is one page** ([index.html](index.html)) in three parts:

1. **The tool.** Choose a file or paste numbers. Beside it, 40 random strategies are drawn as a landscape; one got lucky.
   Below it is a small game: four simulated strategies, one with a real edge. Pick one and Compass checks it.
2. **What it checks.** Luck, mistakes, costs and bad runs, each with a small picture you can move.
3. **Questions.** How to get your file, what happens to your data, what it costs, and whether our own strategy passes
   (not yet). Ranking up to 200 traders and following a strategy as it trades open from here.

Beside it are only a [guide for QuantConnect](quantconnect.html), [privacy](privacy.html), [terms](terms.html) and the
certificate page.

The research pages below came before it. On the public site their addresses lead home (`redirects` in
[vercel.json](vercel.json)); run Compass on your own machine to use them, at `/classic.html`, `/lab.html` and so on.

| Page | What it does |
| --- | --- |
| **[Overview](overview.html)** | Command center: whether the algorithm works so far (not proven yet) and why, the champion's forward performance (1M → MAX, each metric shown only once it has enough observations), its current allocation with risk contributions, and exposure by asset class vs 60/40. |
| **[Strategies](lab.html)** | The strategy laboratory: a research page for the champion and every challenger, with methodology in plain English, settings compared with the champion, evidence and history. Status labels come only from published results. |
| **[Backtest](backtest.html)** | Runs any version on real data with the research engine in a web worker: in-sample and out-of-sample reported separately, equity, drawdown, rolling Sharpe and volatility, exposure, monthly returns, turnover and costs, every rebalance, and a hashed reproducibility record. |
| **[Evidence](evidence.html)** | Every test, with **historical** and **forward** results visibly separated: holdout, backcast, the cross-market check (click any version), the strategy zoo (click any rule) and the forward paper record. |
| **[Screening](screen.html)** | The checker: one backtest or trade log, or up to 200 at once in a sortable, filterable table (account size, total return, Sharpe, Sortino, drawdown, profit factor, trades, luck-adjusted Sharpe, verdict), plus forward tracking. |

<table>
<tr><td><img src="docs/img/evidence.png" alt="The Evidence page: what each test found, in short answers"></td><td><img src="docs/img/overview.png" alt="Overview: does it work, and the forward performance"></td></tr>
<tr><td><img src="docs/img/lab.png" alt="Strategy laboratory: the champion's research page"></td><td><img src="docs/img/backtest.png" alt="Backtest workspace: in-sample and out-of-sample, equity curve"></td></tr>
</table>

<sub>The Backtest screenshot uses the server's sample bars, stamped SIMULATED on screen, because the screenshot machine has
no market-data keys. With keys in <code>.env</code> the same pages use real Alpaca data. No page ever shows invented
prices as real: without data they show an unavailable state.</sub>

### How it's built

Plain ES modules, no framework and **zero runtime dependencies**, under a strict Content-Security-Policy (no inline or
third-party scripts). That rules out CDN libraries, so the pieces are built in:

| Piece | File | Notes |
| --- | --- | --- |
| Design system | `verify.css` | Tokens (colour, type, spacing, radii, motion) and components: navigation, cards, metrics, tables, badges, tooltips, toasts, skeletons, palette, equation cards |
| Home page frame | `ui/plain.js` | Top and bottom lines, settings, explanations and scrollable tables; shared by every page |
| App shell | `ui/shell.js` | Navigation, data-status chips, settings, footer, command palette, keyboard access to scrollable regions |
| Strategy catalog | `ui/catalog.js` | Mirrors `scripts/_books.mjs`; a unit test fails if they ever disagree |
| Backtests | `ui/backtest.worker.js` | Runs `portfolio-trend.js`, the same engine as the research scripts and the paper record |
| Market data | `api/market.js` | `?fn=status`, `bars`, `snapshots`; keys stay on the server |

```mermaid
flowchart LR
    K[".env keys<br/>(server only)"] --> M["/api/market"]
    M --> MK["Overview · Backtest"]
    R["research/*.json<br/>(results, never prices)"] --> EV["Evidence · Strategies · Overview"]
    GA["GitHub Action<br/>daily paper record"] --> R
    U["Your CSV or trade log"] --> W["verify.worker.js<br/>(in your browser)"] --> SC["Screening"]
```

## How a check works

```mermaid
flowchart LR
    A["Returns<br/>or trade log"] --> R["Read the layout<br/>costs · account size"]
    R --> B["Data & look-ahead<br/>flags"]
    B --> C["Luck tests<br/>DSR · PBO · SPA · haircut"]
    C --> D["Costs · market conditions<br/>prop-challenge replay"]
    D --> E{"Verdict<br/>+ 0–100 score"}
    E -->|"versions tried?<br/>account size?"| R
    E --> F["Copy · print · certificate<br/>track forward"]
```

1. **Drop a file or paste numbers.** Compass works out the layout. In a trade log, costs come off the profit once; if the
   file doesn't settle whether they are already off, they are taken off.
2. **Read the verdict** and the reasons for it. A file that is only too short gets "Not enough results yet" and how far there
   is to go: the minimum is 60 daily, 52 weekly or 36 monthly returns.
3. **Answer what the file can't say.** The report asks how many versions you tried and, for a trade log without a starting
   balance, how big the account was. Until you answer, it assumes 1 version and 100,000. One press checks again and shows
   what changed.
4. **Take it with you.** Copy the result as four plain lines, print it or save a PDF, or get a signed certificate.
5. **Follow it as it trades.** Add new results as they happen; Compass says whether the strategy is keeping up with its backtest.
   The record lives only in your browser, so use "Save a copy"; "Restore a saved record" brings it back.

<p align="center"><img src="docs/img/verdict.png" alt="A report: the best of 40 tries is flagged as likely overfit, its Sharpe cut from 0.75 to 0.11" width="760"></p>

## Quick start

You need [Node.js 22 or newer](https://nodejs.org).

```bash
git clone https://github.com/rglidden-cmyk/Compass-trading.git
cd Compass-trading
npm install
npm start          # then open http://localhost:3000
```

Checking a backtest needs no keys. For real prices on Overview and Backtest, add free Alpaca market-data keys to `.env`
([SETUP.md](SETUP.md)).

Already have it? `npm run sync` gets the newest version. It backs up local changes, never touches `.env`, and keeps your
research records.

## What it checks

| Question | How Compass answers it |
| --- | --- |
| **Is it luck?** | Deflated Sharpe ratio, probability of backtest overfitting, White's Reality Check, Hansen's SPA test, the haircut Sharpe ("0.75 as reported → 0.11 after 40 tries"), minimum backtest length and minimum track record. |
| **Did it peek or fake it?** | Impossible returns, too-perfect win rates, smoothed prices, gaps, same-day look-ahead, and drawdowns too shallow to be believable (permutation test). |
| **Will it blow up?** | Martingale and "picking up pennies" profiles: many small wins, rare large losses. |
| **Does it survive costs?** | The result at 0, 5, 10 and 20 basis points per trade. |
| **Is it just the market?** | Factor regression, up- and down-month capture, and Sharpe in calm vs turbulent periods. |
| **Would it pass a prop challenge?** | 2,000 replays of its own returns through your rules (target, daily limit, static or trailing max loss, consistency rule), plus a position-size sweep. |
| **Does it hold up live?** | Register it and add results; each row extends a hash chain, so the record can't be quietly edited. |

Every report gives a verdict (**Verified**, Promising, Unproven, Likely overfit, Data problem, Underperforming, or Not
enough results yet), a 0–100 score with a published formula, and the reasons for both. Method: [docs/VERIFY_METHOD.md](docs/VERIFY_METHOD.md).

## Ways to use it

| | |
| --- | --- |
| **Browser** | Paste two columns from a spreadsheet, or drop a returns file or a **trade log** from TradingView, QuantConnect, MetaTrader, NinjaTrader, Interactive Brokers, Tradovate or another broker: CSV, Excel (.xlsx), LibreOffice (.ods), JSON, a saved report, or any of these in a ZIP. Practice files are in [`examples/`](examples/). |
| **Check many** | Up to 200 strategies or trade logs at once, your own pass rules, ranked results, CSV export. Open "Can I check many traders at once?" on the page. |
| **Certificates** | "Get a signed certificate" gives a shareable page with the verdict and key numbers. An edited link shows **not verified**. Needs `VERIFY_SIGNING_SECRET`; without it, as on the public site today, the page says so and sends no returns. |
| **API** | `POST /api/verify`, single or batch, with API keys and signed badges. Send returns or a plain CSV: it does not read the Interactive Brokers and Tradovate layouts. See [openapi.yaml](docs/api/openapi.yaml). |
| **Python** | `from compass_verify import verify` in [`clients/python`](clients/python). |
| **Command line** | `npm run evidence -- returns.csv --trials 20`; for a trade log, add `--account 25000` (the starting balance) |

<details>
<summary><b>API and Python examples</b></summary>

```bash
curl -X POST http://localhost:3000/api/verify \
  -H "content-type: application/json" \
  -d '{"dates": ["2024-01-02", "..."], "returns": [0.004, "..."], "trials": 12,
       "challenge": {"target": 0.08, "maxDaily": 0.05, "maxLoss": 0.10, "drawdown": "trailing"}}'
```

```python
from compass_verify import verify
report = verify(df["returns"], trials=12)
print(report["verdict"]["label"], report["score"]["score"], report["stats"]["dsr"])
```
</details>

<p align="center"><img src="docs/img/batch.png" alt="Batch screen of 30 simulated applicants" width="720"></p>

## The math

Every number Compass reports comes from a published formula. Notation: $T$ periods, $\hat{SR}$ the per-period Sharpe
ratio, $\gamma_3$ skewness, $\gamma_4$ kurtosis, $N$ versions tried, $\Phi$ the standard normal CDF.

**Probabilistic Sharpe ratio** (Bailey & López de Prado 2012), the probability that the true Sharpe beats $SR^*$:

$$\mathrm{PSR}(SR^*) = \Phi\!\left(\frac{(\hat{SR} - SR^*)\sqrt{T-1}}{\sqrt{1 - \gamma_3\hat{SR} + \frac{\gamma_4 - 1}{4}\hat{SR}^2}}\right)$$

**Deflated Sharpe ratio** (Bailey & López de Prado 2014): the PSR against the Sharpe the best of $N$ tries of pure
noise would reach, with $\gamma \approx 0.5772$ and $V$ the variance of the tries' Sharpes:

$$SR^*_N = \sqrt{V}\left((1-\gamma)\,\Phi^{-1}\!\left(1 - \tfrac{1}{N}\right) + \gamma\,\Phi^{-1}\!\left(1 - \tfrac{1}{Ne}\right)\right), \qquad \mathrm{DSR} = \mathrm{PSR}(SR^*_N)$$

**Haircut Sharpe** (Harvey & Liu 2015), Bonferroni form, for an annual Sharpe $SR_a$ over $Y$ years:

$$p_N = \min\!\left(1,\; 2N\left[1 - \Phi\!\left(SR_a\sqrt{Y}\right)\right]\right), \qquad SR_a^{\text{haircut}} = \frac{\Phi^{-1}(1 - p_N/2)}{\sqrt{Y}}$$

**Minimum track record** (Bailey & López de Prado 2012), the periods needed to be 95% sure the edge is real:

$$T^* = 1 + \left(1 - \gamma_3\hat{SR} + \frac{\gamma_4 - 1}{4}\hat{SR}^2\right)\left(\frac{\Phi^{-1}(0.95)}{\hat{SR} - SR^*}\right)^{2}$$

**Probability of backtest overfitting** (Bailey, Borwein, López de Prado & Zhu 2017): over every split of the history
into in-sample and out-of-sample halves, take the in-sample winner's relative rank $\bar\omega$ out of sample;
$\mathrm{PBO} = \Pr\!\left[\ln\frac{\bar\omega}{1-\bar\omega} \le 0\right]$.

<details>
<summary><b>More: SPA test, data flags, the challenge simulator, the portfolio and every challenger</b></summary>

**Hansen's SPA test** studentises each version and leaves clearly bad ones out of the null:
$T_{\text{SPA}} = \max\!\left(0, \max_k \sqrt{T}\,\bar d_k / \hat\omega_k\right)$, with a stationary block bootstrap.

**Data flags.** *Shallow drawdown:* the worst drawdown is smaller than in 99% of 200 random reorderings of the same
returns. *Martingale profile:* win rate above 60%, skewness below −1, and an average loss above 2.5× the average win.

**Prop-challenge replay.** Stationary block bootstrap (mean block 10 days); a path passes at equity $\ge 1 +$ target and
breaches on a one-day loss $\ge$ the daily limit or equity below the floor: $1 - L$ (static) or
$\min(\text{peak}, 1+L) - L$ (trailing).

**Position sizing.** Ten rules (four EWMA crossovers, three breakouts, two momentum rules, a 5-day reversal) give
forecasts $f_{i,j,t}$, scaled to an average absolute value of 10 and capped at ±20:

$$x_{i,t} = w_i \cdot \mathrm{IDM} \cdot \frac{\sum_j w_j f_{i,j,t}}{10} \cdot \frac{\sigma_{\text{target}}}{\hat\sigma_{i,t}}, \qquad \mathrm{IDM} = \frac{1}{\sqrt{w^\top \tilde\Sigma\, w}}, \qquad \tilde\Sigma = \lambda^*\bar\rho + (1-\lambda^*)\hat\Sigma$$

A **risk overlay** rescales the book so that $\hat\sigma_p = \sqrt{0.7\,\sigma^2_{63d} + 0.3\,\sigma^2_{\text{long}}}$ matches the target,
never past 100% invested.

| Challenger | Equation |
| --- | --- |
| Equal risk contribution | $w_i(\Sigma w)_i = w_j(\Sigma w)_j$ for all $i,j$ |
| Kalman trend | $x_t = Fx_{t-1} + w_t$, $x = [\ell, s]$; forecast $\hat s_t / \sqrt{r_t}$ |
| Linear trend | $t$-statistic of the slope of $\ln P$ on time over 252 days |
| Yang–Zhang volatility | $\sigma^2 = \sigma_o^2 + k\sigma_c^2 + (1-k)\sigma_{RS}^2$, $k = \frac{0.34}{1.34 + \frac{n+1}{n-1}}$ |
| Expected shortfall | scale down if $\mathrm{ES}_{97.5\%} > 2.338\,\sigma_{\text{target}}/\sqrt{252}$ |
| Regime sizing | $m_k = \mathrm{clip}\!\left(\frac{\mu_k/\sigma_k^2}{\mu_{\text{bull}}/\sigma^2_{\text{bull}}}, 0, 1.5\right)$ per momentum state |
| Carry | $c_t = \frac{\text{distributions}_{12m}}{P_t} - y^{\text{T-bill}}_t$; halve longs when $c_t < 0$ |
| T-bill cash | idle weight $1 - \sum_i x_i$ earns the T-bill fund's return |

Full derivations: [VERIFY_METHOD.md](docs/VERIFY_METHOD.md) and [QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md).
</details>

## The Compass algorithm

A diversified trend-following portfolio across 25 ETFs (stocks, bonds, credit, gold, commodities, the dollar, real
estate and all 11 S&P sectors), built from published research:

1. **Trend signals at several speeds** on each asset: time-series momentum (Moskowitz, Ooi & Pedersen 2012; Hurst,
   Ooi & Pedersen 2017).
2. **Diversification by correlation clusters**, with correlations shrunk toward their average (Schäfer & Strimmer 2005).
3. **A portfolio risk target** with an overlay that cuts risk when assets start moving together (Moreira & Muir 2017;
   Barroso & Santa-Clara 2015).
4. **Costs, caps and a no-trade buffer**, so small changes don't trigger trades.

The exact rules, the frozen settings, all evidence and the known limitations are in
**[docs/ALGORITHM.md](docs/ALGORITHM.md)**. How ideas are tested and how a challenger could replace the champion is
in **[docs/RESEARCH_PROTOCOL.md](docs/RESEARCH_PROTOCOL.md)**.

**What the latest studies found** ([EXPERIMENTS.md](docs/research/EXPERIMENTS.md), training-era data only):

- **Calendar luck is large.** The same champion run on each of the 21 possible rebalance days ranges from 0.43 to
  0.60 Sharpe and from 13.5% to 22.7% worst drawdown (A-001). Differences between versions smaller than that are
  noise. The `tranched` challenger, which spreads the champion over four rebalance days, removes most of this
  dependence.
- **With that luck averaged out, the versions sit close together** (A-002). Thirteen of sixteen are within ±0.05
  Sharpe of the champion, and only the half buy-and-hold `core-satellite` matches equal weight. None is better than
  luck after counting every try.
- **The backtest's shortcuts flatter it very little** (A-003). Letting holdings move with prices and trading the
  day after each decision cost the champion 0.02 Sharpe on average, well inside calendar luck. Costs matter more: at
  20 basis points a trade instead of 5 it loses 0.10. The paper record now charges the same costs as the backtest, and
  three health checks, with bands from this run, say whether the champion is behaving as it did in training.
- **Trading half way to each target cut turnover by 38%** (A-004). On the training years, averaged over all 21
  calendars, the Sharpe ratio was 0.57 against the champion's 0.53, higher on every calendar, with a shallower worst
  fall. By the rule fixed before the run, it joined the forward record as the `partial-trade` challenger. The
  champion is unchanged, and only unseen days can promote it.
- **Equal shares for the ten rules did better than fitted weights** (A-005). Inside each fund the champion refits
  its rule weights every month on one year of returns, which is mostly noise. Giving every rule the same share raised
  the training-era Sharpe ratio from 0.53 to 0.60 averaged over 21 calendars, higher on 14 of them, with 16% less
  trading. It joined the forward record as the `equal-rules` challenger.
- **The two fixes add up** (A-006). The champion with equal rule weights and half-way trading together had a
  training-era Sharpe ratio of 0.63 averaged over 21 calendars. That is above either change alone (0.60 and 0.57),
  and higher than the champion's on 20 of the 21 calendars, with half the trading. It is the third look at the same
  years, so it joined the forward record as the `equal-partial` challenger rather than changing anything.
- **Quantum and physics ideas did not help** (A-010, A-011). Eigenrisk parity gave the same training-era Sharpe ratio as
  the best version so far (0.63) with a deeper worst fall. Picking funds with the puzzle that quantum computers are
  given did worse (0.60). Both were dropped by rules fixed before the run
  ([EXPERIMENTS.md](docs/research/EXPERIMENTS.md)).
- **The promotion rule is fixed before the evidence exists.** Once a year, a challenger may replace the champion only
  if it beats it on unseen days by a test corrected for every challenger and every review, without a deeper fall
  ([promotion.js](promotion.js)).

### The forward paper record

New ideas are **pre-registered challengers**, paper-traded beside the frozen champion on days nobody has seen. A
GitHub Action books every weekday after the US close and commits the result, so the record can't be backfilled. It
never trades and never stores prices.

<details>
<summary><b>All 25 books, and what the cross-market check said about each</b></summary>

| Book | What it tests | Cross-market Sharpe |
| --- | --- | --- |
| **Champion** | Settings chosen in training, judged on the holdout | 0.52 |
| T-bill cash | Idle cash earns T-bills instead of 0% | **0.57** |
| No overlay | Ablation: without the risk overlay | 0.56 |
| Carry | Halves longs in income funds yielding below T-bills (needs a Tiingo key on GitHub) | 0.55 |
| Yang–Zhang | Volatility from open, high, low and close | 0.53 |
| Weekly | Rebalances weekly | 0.53 |
| Kalman | Adds a Kalman-filter trend signal | 0.52 |
| Linear trend | Adds a least-squares trend signal | 0.51 |
| XS tilt | Leans toward the strongest assets | 0.50 |
| 12% vol | Higher risk target | 0.49 |
| Slow only | Drops the fastest signals | 0.49 |
| Barbell | Fast and slow signals, no medium | 0.48 |
| ERC | Equal-risk-contribution weights | 0.47 |
| Regime | Sizing by bull / bear / correction / rebound | 0.47 |
| ES overlay | Cuts risk on fat tails | 0.43 |
| Advanced | Kalman + ERC + ES together | 0.37 |
| Aggressive | Up to 2× gross, financing charged | 0.28 |
| Core and satellite | Half equal-weight buy-and-hold, half the champion, idle cash in T-bills (added 4 Dec 2026) | not run (registered after the check) |
| Tranched | The champion on four rebalance calendars at once (added 7 Dec 2026, A-001) | not run (registered after the check) |
| Partial trading | Trades half of the gap to its targets at each rebalance (added 10 Dec 2026, A-004) | not run (registered after the check) |
| Equal rule weights | The same share for each rule inside every fund, instead of fitted weights (added 10 Dec 2026, A-005) | not run (registered after the check) |
| Equal rules, half-way trading | Both of the two above together (added 13 Dec 2026, A-006) | not run (registered after the check) |
| Loss brake | Cuts the book, down to half, after a 10% fall of its own (added 25 Dec 2026, A-009) | not run (registered after the check) |
| 60/40, SPY | Benchmarks | — |

Equal weight of the 25 cross-market funds: 0.47. After correcting for 17 tries, no version was a proven winner. The
cross-market universe was fixed before anything ran on it ([universe-crosscheck.json](research/universe-crosscheck.json)).
</details>

<details>
<summary><b>Research commands</b></summary>

| Command | What it does |
| --- | --- |
| `npm run portfolio` | Train on the first 70% of dates, judge once on the last 30% |
| `npm run backcast` | One-shot test on the years before the training data (Tiingo) |
| `npm run crosscheck` | One-shot test of every version on 25 never-used funds (Tiingo) |
| `npm run paper` | Forward paper record; `--check` verifies the chain and prints the health checks, `--report` judges each book, `--promote` runs the yearly promotion review, `--live` gives an intraday look |
| `npm run explore` | Every version on training-era data (to 2023), judged against equal weight; `--tranches 4` averages out calendar luck (Tiingo) |
| `npm run timing-luck` | The champion on all 21 rebalance calendars (Tiingo) |
| `npm run shortcuts` | How much the backtest's shortcuts (fixed holdings, same-day trades, no interest on cash) and its cost assumption flatter the champion (Tiingo) |
| `npm run turnover` | The champion against half-way trading on all 21 calendars, as tested and with real execution at 5, 10 and 20 bps (Tiingo) |
| `npm run robustness` | Plateau or spike? 36 nearby settings, training dates only |
| `npm run zoo` | 15 textbook strategies judged by Compass Verify (`--long` for Tiingo history) |
| `npm run data` | Coverage, gaps and bad prints; Alpaca vs Tiingo cross-check |
| `npm run train-quant`, `holdout`, `league`, `research` | Single-asset model training and the Quant League |

Keys go in `.env` (copy `.env.example`): free Alpaca market-data keys, and optionally a free Tiingo key.
</details>

<details>
<summary><b>Detailed results: holdout, backcast, robustness, data quality, strategy zoo</b></summary>

**Holdout** (3 Dec 2026). Settings chosen on the first 70% of dates (5 variants, all logged), judged once on the last 30%:

| | Sharpe | Return a year | Volatility | Worst drawdown |
| --- | --- | --- | --- | --- |
| **Compass trend portfolio** | **1.28** | 10.1% | 7.8% | **8.4%** |
| Aggressive (≤2× gross) | 1.04 | 17.2% | 16.7% | 16.8% |
| 60/40 | 0.90 | 9.2% | 10.4% | 10.5% |
| Equal weight | 1.17 | 12.4% | 10.4% | 11.3% |
| SPY | 0.81 | 13.1% | 17.1% | 18.7% |

**Backcast** (4 Dec 2026, 1996 → 2018):

| | Sharpe | Return a year | Volatility | Worst drawdown |
| --- | --- | --- | --- | --- |
| **Compass trend portfolio** | 0.60 | 3.7% | 6.4% | **15.6%** |
| 60/40 | 0.59 | 7.5% | 13.9% | 46.5% |
| Equal weight | 0.64 | 9.0% | 15.2% | 40.2% |
| SPY | 0.53 | 8.6% | 19.1% | 55.2% |

It ran under its 10% risk target and its idle cash earned 0% while T-bills paid several percent. That's why the
T-bill cash challenger exists, and it came first in the cross-market check.

**Robustness** (training dates only): 53% of 36 nearby settings were within 0.15 Sharpe of the champion (*mixed*);
42-day rebalancing was consistently worse than 10–21 days.

**Data:** Alpaca's free daily data starts in mid-2020 for most ETFs. Its returns match Tiingo's consolidated returns
closely (correlation 0.989–1.000). Tiingo adds about 448 ETF-years of earlier history.

**Strategy zoo:** reported Sharpe ratios of 0.40–0.93 fell to 0.00–0.41 after the luck correction; none passed.

The interactive version, with every rule clickable, is on the [Evidence page](evidence.html#zoo).

<p align="center"><img src="docs/img/zoo.png" alt="Strategy zoo: 15 textbook rules, reported Sharpe against Sharpe after correcting for 15 tries; none pass" width="760"></p>
</details>

## How results are kept honest

- **Train on the past, judge once on the future.** Holdout, backcast and cross-market tests each run once; reruns are
  refused unless forced, and forced runs are marked.
- **Count every try.** Every variant goes into `research/trials.json` and into the Deflated Sharpe.
- **Fix the universe first.** Both fund lists were committed before any results existed.
- **New ideas are challengers, never edits.** The champion is verified unchanged after every change.
- **Simulated means simulated.** Demo data is labelled everywhere and never used for tuning.
- **No real orders.** Research and paper trading only.

## Status

| Area | State |
| --- | --- |
| Platform (website, API, Python) | Working beta: a one-page public site, free and without an account, plus research pages you run locally; unit tests, browser suites (including accessibility) and Python client tests on every pull request |
| Algorithm | Crash protection shown in three real tests; risk-adjusted edge not proven; forward record started but paused until its market-data keys are replaced; promotion rule fixed |
| Customers | Discovery stage, no paying customers yet |
| Deployment | Public on Vercel; every merge to `main` deploys |

<details>
<summary><b>Repository map and tests</b></summary>

| Path | Contents |
| --- | --- |
| `*.html`, `verify.css`, `ui/` | The public page, the local research pages, design system, chart engine, shell and page scripts |
| `report.html`, `quantconnect.html`, `privacy.html`, `terms.html` | The signed certificate, the QuantConnect guide and the legal pages |
| `verify.js`, `validate.js`, `stats.js`, `risk.js` | Verification engine and statistics |
| `api/`, `server.js` | API (Vercel functions) and local server |
| `quant.js`, `quant31.js`, `portfolio-trend.js` | The algorithm |
| `home.css` | Styles of the public pages, made from `verify.css` by `npm run home-css` (do not edit) |
| `trades.js` | What a trade log shows beyond daily returns: cost room, the few that matter, losing streaks |
| `promotion.js` | The rule for when a challenger may replace the champion |
| `strategies.js`, `league.js` | Backtester, textbook strategies, Quant League |
| `scripts/` | Research, paper-record and data commands |
| `research/` | Universes, trials ledger, one-shot test records, paper record |
| `clients/python/`, `examples/`, `docs/` | Python client, practice files, documentation |

```bash
npm test          # unit tests
npm run test:ui   # browser tests with Playwright: every page, the checker, and an accessibility audit
```
</details>

## Docs

| Doc | What's in it |
| --- | --- |
| [ALGORITHM.md](docs/ALGORITHM.md) | **The algorithm:** exact rules, frozen settings, every version, all evidence, known limitations |
| [RESEARCH_PROTOCOL.md](docs/RESEARCH_PROTOCOL.md) · [EXPERIMENTS.md](docs/research/EXPERIMENTS.md) | How ideas are tested and promoted; every pre-registered study and its result |
| [VERIFY_METHOD.md](docs/VERIFY_METHOD.md) | How verdicts and the skill score are computed |
| [QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md) | The algorithm's equations |
| [LITERATURE.md](docs/research/LITERATURE.md) · [ROADMAP.md](docs/research/ROADMAP.md) | The research behind Compass, and what's next |
| [ALGO_IMPROVEMENT_PLAYBOOK.md](docs/ALGO_IMPROVEMENT_PLAYBOOK.md) | Improving an algorithm without fooling yourself |
| [SETUP.md](SETUP.md) · [docs/README.md](docs/README.md) | Keys, commands, deployment; the full docs index |
| [PROGRESS.md](docs/PROGRESS.md) · [CHANGELOG.md](CHANGELOG.md) | What's done and what changed |
| [SECURITY.md](SECURITY.md) | Keys, data handling and reporting a problem |
| [startup/](docs/startup/) · [OUTREACH_UNIVERSITIES.md](docs/customers/OUTREACH_UNIVERSITIES.md) | YC draft, discovery, pricing, legal; university outreach |

<p align="center"><sub>MIT licence · Past results do not predict future results · Nothing here is investment advice</sub></p>
