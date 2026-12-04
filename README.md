# Compass Verify

[![test](https://github.com/rglidden-cmyk/Compass-trading/actions/workflows/test.yml/badge.svg)](https://github.com/rglidden-cmyk/Compass-trading/actions/workflows/test.yml)
![licence](https://img.shields.io/badge/licence-MIT-black)
![node](https://img.shields.io/badge/node-22%2B-black)
![dependencies](https://img.shields.io/badge/runtime%20deps-0-black)

**Separate skill from luck before you fund a trader.**

![Compass Verify](docs/img/hero.png)

Most backtests are the best of many tries. Compass Verify checks a strategy's returns and tells you whether the edge is
real, or whether it comes from luck, a look-ahead bug, bad data, trading costs or simply the market going up.

It's built for firms that fund, list or promote traders: prop firms, strategy marketplaces, copy-trading apps and trading
communities. Anyone can use it free to check their own backtest.

> Beta. Research and paper trading only, not investment advice. Files are processed in your browser and never uploaded.
> No analytics, no cookies.

## Contents

- [Quick start](#quick-start)
- [What it checks](#what-it-checks)
- [The math](#the-math)
- [Using it](#using-it)
- [The Compass algorithm](#the-compass-algorithm)
- [How we keep results honest](#how-we-keep-results-honest)
- [Repository map](#repository-map)
- [Tests](#tests)
- [Docs](#docs)

## Quick start

You need [Node.js 22 or newer](https://nodejs.org).

```
git clone https://github.com/rglidden-cmyk/Compass-trading.git
cd Compass-trading
npm install
npm start
```

Then open **http://localhost:3000**. Press `Ctrl + C` in the terminal to stop it.

Already have the repo? Run `npm run sync` to get the newest version. It backs up anything local first, never
touches `.env`, and keeps your research records (holdouts, trials, paper record).

## What it checks

| Question | How Compass answers it |
| --- | --- |
| **Is it luck?** | Deflated Sharpe ratio (corrects for every version tried), probability of backtest overfitting (PBO), White's Reality Check and Hansen's SPA test, the haircut Sharpe (the reported Sharpe after correcting for tries), minimum backtest length, and the track record needed to be 95% sure the edge is real. |
| **Did it peek?** | Look-ahead and data checks: impossible returns, too-perfect hit rates, smoothed prices, gaps, gains that match the same day's move, drawdowns too shallow to be believable for the returns shown, and martingale-style "small wins, rare big losses" profiles. |
| **Does it survive costs?** | The result at 0, 5, 10 and 20 basis points per trade, from the stated turnover. |
| **Is it just the market?** | Returns against a benchmark and a factor regression. |
| **Is it just the market, or just calm markets?** | Results in months the benchmark rose vs fell (up/down capture), and Sharpe in calm vs turbulent periods (trailing volatility, split at its full-sample median; a description, not a trading signal). |
| **Would it pass a prop-firm challenge?** | Replays the strategy's own returns 2,000 times through your challenge rules (profit target, daily loss limit, max loss, days) and reports how often it passes, breaches or runs out of time. |
| **Does it hold up forward?** | Register it, then add live results. Each row extends a hash chain, so the record can't be edited without it showing. |

Every report gives a verdict (Verified, Promising, Unproven, Likely overfit, Data problem or Underperforming), a 0–100
skill score with a published formula, and the reasons behind both.

![A report: the best of 40 tries is flagged as likely overfit, and its Sharpe is cut from 0.75 to 0.11 after correcting for the tries](docs/img/verdict.png)

The page has four one-click examples of what it catches: a lucky pick, look-ahead, a martingale bot and a real edge.

![What it catches](docs/img/catches.png) The full method is in
[docs/VERIFY_METHOD.md](docs/VERIFY_METHOD.md).

## The math

Every number Compass reports comes from a published formula. Notation: $r_t$ are the strategy's returns, $T$ the
number of periods, $q$ periods per year, $\hat{SR}$ the per-period Sharpe ratio, $\gamma_3$ skewness and $\gamma_4$
kurtosis, $N$ the number of versions tried, $\Phi$ the standard normal CDF.

### Is it luck?

**Probabilistic Sharpe ratio** (Bailey & López de Prado 2012), the probability that the true Sharpe beats $SR^*$:

$$\mathrm{PSR}(SR^*) = \Phi\!\left(\frac{(\hat{SR} - SR^*)\sqrt{T-1}}{\sqrt{1 - \gamma_3\hat{SR} + \frac{\gamma_4 - 1}{4}\hat{SR}^2}}\right)$$

**Deflated Sharpe ratio** (Bailey & López de Prado 2014): the PSR against the Sharpe you would expect from the best
of $N$ tries of pure noise, with $\gamma \approx 0.5772$ (Euler–Mascheroni) and $V$ the variance of the tries' Sharpes:

$$SR^*_N = \sqrt{V}\left((1-\gamma)\,\Phi^{-1}\!\left(1 - \tfrac{1}{N}\right) + \gamma\,\Phi^{-1}\!\left(1 - \tfrac{1}{Ne}\right)\right), \qquad \mathrm{DSR} = \mathrm{PSR}(SR^*_N)$$

**Haircut Sharpe** (Harvey & Liu 2015), Bonferroni form, with $SR_a$ the annual Sharpe over $Y$ years:

$$t = SR_a\sqrt{Y}, \quad p = 2\,(1 - \Phi(t)), \quad p_N = \min(1, Np), \quad SR_a^{\text{haircut}} = \frac{\Phi^{-1}(1 - p_N/2)}{\sqrt{Y}}$$

**Minimum track record length** (Bailey & López de Prado 2012), the periods needed to be 95% sure the edge is real:

$$T^* = 1 + \left(1 - \gamma_3\hat{SR} + \frac{\gamma_4 - 1}{4}\hat{SR}^2\right)\left(\frac{\Phi^{-1}(0.95)}{\hat{SR} - SR^*}\right)^{2}$$

**Probability of backtest overfitting** (Bailey, Borwein, López de Prado & Zhu 2017): split time into $S$ blocks, and
for every way of choosing half of them as "in-sample", find the best version in-sample and its rank $\bar\omega$ out of
sample. With $\lambda = \ln\frac{\bar\omega}{1-\bar\omega}$, $\mathrm{PBO} = \Pr[\lambda \le 0]$: how often the in-sample
winner ends up at or below the median.

**White's Reality Check and Hansen's SPA test** bootstrap the best of all $N$ versions' excess returns. SPA studentises
each version, $T_{\text{SPA}} = \max\!\left(0, \max_k \sqrt{T}\,\bar d_k / \hat\omega_k\right)$, and leaves clearly bad
versions out of the null, so weak tries can't make luck look like skill.

### Is it real trading?

- **Shallow drawdown:** compare the worst drawdown $D$ with the drawdowns of 200 random reorderings of the same
  returns; flag it if $D$ is smaller than 99% of them.
- **Martingale profile:** flag if the win rate is above 60%, skewness is below −1 and the average loss is more than
  2.5× the average win.
- **Prop-firm challenge:** replay the returns with a stationary block bootstrap (mean block 10 days), with each path
  stopped by the first of: equity $\geq 1 + \text{target}$ (pass); a one-day loss $\geq$ the daily limit, or equity
  below the floor (breach); or running out of days. A static floor is $1 - L$; a trailing floor is $\min(\text{peak}, 1+L) - L$.

### The portfolio

For each of 25 ETFs, ten rules (four EWMA crossovers, three breakouts, two momentum rules and a 5-day reversal) give forecasts $f_{i,j,t}$, scaled to an
average absolute value of 10, capped at ±20, and blended with weights $w_j$ and a diversification multiplier.
Positions then target a fixed risk:

$$x_{i,t} = \underbrace{w_i \cdot \mathrm{IDM}}_{\text{instrument weight}} \cdot \underbrace{\frac{\sum_j w_j f_{i,j,t}}{10}\cdot\frac{\sigma^{\text{target}}_{\text{asset}}}{\hat\sigma_{i,t}}}_{\text{vol-scaled forecast}} \cdot \frac{\sigma_{\text{port}}}{\sigma^{\text{target}}_{\text{asset}}}, \qquad \mathrm{IDM} = \frac{1}{\sqrt{w^\top \tilde\Sigma\, w}}$$

$\tilde\Sigma$ is the correlation matrix shrunk toward its average (Schäfer & Strimmer 2005,
$\tilde\Sigma = \lambda^*\bar\rho + (1-\lambda^*)\hat\Sigma$, with $\lambda^*$ computed analytically). A **risk overlay** rescales
the whole book so that its ex-ante volatility $\hat\sigma_p = \sqrt{0.7\,\sigma^2_{63d} + 0.3\,\sigma^2_{\text{long}}}$ matches the
target, never past 100% invested. Options tested as challengers:

| Option | Equation |
| --- | --- |
| Equal risk contribution | $w_i(\Sigma w)_i = w_j(\Sigma w)_j\ \forall i,j$, solved by $w_i \leftarrow \frac{-b_i + \sqrt{b_i^2 + 4\Sigma_{ii}/n}}{2\Sigma_{ii}}$ |
| Kalman trend | state $x_t = [\ell_t, s_t]$, $x_t = Fx_{t-1} + w_t$, forecast $\hat s_t / \sqrt{r_t}$ |
| Linear trend | slope $t$-statistic of $\ln P$ on time over 252 days |
| Yang–Zhang volatility | $\sigma^2 = \sigma_o^2 + k\sigma_c^2 + (1-k)\sigma_{RS}^2$, $k = \frac{0.34}{1.34 + \frac{n+1}{n-1}}$ |
| Expected shortfall | scale down if $\mathrm{ES}_{97.5\%} > 2.338\,\sigma_{\text{target}}/\sqrt{252}$ |
| Regime sizing | exposure per momentum state $m_k = \mathrm{clip}\!\left(\frac{\mu_k/\sigma_k^2}{\mu_{\text{bull}}/\sigma^2_{\text{bull}}}, 0, 1.5\right)$ |
| Carry | $c_t = \frac{\text{distributions}_{12m}}{P_t} - y^{\text{T-bill}}_t$; halve longs when $c_t < 0$ |

Full derivations: [docs/VERIFY_METHOD.md](docs/VERIFY_METHOD.md) and
[docs/engineering/QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md).

## Using it

**In the browser.** Drop a CSV of dates and returns, **or a trade log** exported from MetaTrader, NinjaTrader or a
broker (one row per closed trade): Compass sums each day's net profit, including commission and swap, and turns it into
daily returns on the account size you enter. Or try one of the samples. Practice files are in
[`examples/`](examples/).

**Screen many at once.** Upload up to 200 strategies, set your own pass rules, and export the ranked results to CSV.

<img src="docs/img/batch.png" alt="Batch screen of 30 simulated applicants, ranked by verdict and score" width="720">

**Signed certificates.** "Get a signed certificate" opens a shareable page (`/report.html?t=…`) with the verdict and
key numbers, and copies a badge that links to it. The server checks the signature, so an edited link shows as
**not verified**. Needs `VERIFY_SIGNING_SECRET` set on the server.

**API.** `POST /api/verify` (single or batch), with API keys and signed "Verified by Compass" badges. See
[docs/api/openapi.yaml](docs/api/openapi.yaml).

```
curl -X POST http://localhost:3000/api/verify \
  -H "content-type: application/json" \
  -d '{"dates": ["2024-01-02", "..."], "returns": [0.004, "..."], "trials": 12}'
```

**Python.** In [`clients/python`](clients/python):

```python
from compass_verify import verify
report = verify(df["returns"], trials=12)
```

**Command line.** `npm run evidence -- returns.csv --trials 20`

## The Compass algorithm

The repository also holds Compass's own trend-following research system, used to test the checker on itself.
It needs free Alpaca market-data keys in `.env` (copy `.env.example`).

| Command | What it does |
| --- | --- |
| `npm run train-quant` | Tunes Quant Ensemble v3.1 on the oldest 70% of each ETF's history only. Every attempt is logged. |
| `npm run holdout` | Judges it **once** on the newest 30% against 10 published quant playbooks (the Quant League). |
| `npm run portfolio` | The 25-ETF diversified trend portfolio: trained on the first 70% of dates, judged once on the last 30% against 60/40, equal weight and SPY. |
| `npm run paper` | Forward paper record of the champion, challengers and benchmarks (runs automatically on GitHub every weekday once the Alpaca secrets are added). Hash-chained, never trades. `--check` verifies the chain; `--report` judges each book with Compass Verify; `--retrain` registers a quarterly retrained challenger. |
| `npm run robustness` | Checks whether the champion sits on a plateau or a spike: 36 nearby settings, training dates only. A diagnostic: it never changes the champion. |
| `npm run data` | Data report: coverage, gaps and bad prints for every ETF; with a free `TIINGO_API_KEY`, cross-checks Alpaca's single-exchange prices against consolidated ones. |
| `npm run backcast` | A second one-time out-of-sample test: the frozen champion on the years *before* November 2018 (Tiingo history, including 2000–02 and 2008), which were never used to choose anything. |
| `npm run crosscheck` | One-shot test of **every version** on a second, never-used universe of 25 funds (country equities, silver, oil, currencies, EM bonds…), full Tiingo history, each judged by Compass Verify as one of all the tries. Answers "which improvements help?" now instead of after months of paper trading. |
| `npm run zoo` | Runs ~16 textbook strategies (golden cross, MACD, RSI-2, turtle breakout, Faber…) through Compass Verify, each judged as one of 16 tries. `--long` uses Tiingo history. |
| `npm run league` | Quant League on any symbols, e.g. `npm run league -- SPY TLT GLD`. |
| `npm run research` | A dated report of every strategy on the fixed universe. |

**What the portfolio does** (`portfolio-trend.js`), with the research behind each step:

1. **Trend signals on each asset** at several speeds. Time-series momentum: Moskowitz, Ooi & Pedersen (2012); Hurst,
   Ooi & Pedersen (2017).
2. **Diversify by correlation clusters**, with correlations shrunk toward their average to cut noise (Schäfer &
   Strimmer 2005; Ledoit & Wolf 2004).
3. **Target portfolio volatility** with a risk overlay that cuts risk when assets start moving together and adds it
   when the book is too thin, never past 100% invested (Moreira & Muir 2017; Barroso & Santa-Clara 2015).
4. **Advanced options** (tested as challengers, off for the champion): a Kalman-filter trend signal, equal risk
   contribution weights and an expected-shortfall overlay. Equations in the methodology doc.
5. **Optional cross-asset momentum tilt** toward the strongest assets (Asness, Moskowitz & Pedersen 2013). Training
   decides whether it is switched on.
6. **Costs, caps and a no-trade buffer** so small changes don't trigger trades.

`npm run portfolio` also reports whether the lead over 60/40 is more than luck (paired block bootstrap), results
year by year, and how the portfolio did in the stock market's worst months.

The full map of papers, and what is used, optional or left out with reasons, is in
[docs/research/LITERATURE.md](docs/research/LITERATURE.md).

### First real-data result (3 December 2026)

The portfolio's settings were chosen on the first 70% of dates (5 variants tried, all logged in
`research/trials.json`), then judged **once** on the untouched last 30%. Real Alpaca daily data, 25 ETFs, 5 bps costs.

| Holdout (last 30% of dates) | Sharpe | Return a year | Volatility | Worst drawdown |
| --- | --- | --- | --- | --- |
| **Compass trend portfolio** (10% vol target) | **1.28** | 10.1% | 7.8% | **8.4%** |
| Aggressive setting (≤2× gross, paper only) | 1.04 | 17.2% | 16.7% | 16.8% |
| 60/40 (SPY/IEF) | 0.90 | 9.2% | 10.4% | 10.5% |
| Equal weight, all 25 ETFs | 1.17 | 12.4% | 10.4% | 11.3% |
| SPY | 0.81 | 13.1% | 17.1% | 18.7% |

**What this does and doesn't show.** The portfolio had the best risk-adjusted return and the smallest drawdown of
the five. It did *not* have the highest raw return: SPY and equal weight earned more, with larger losses. The
aggressive setting reached about 17% a year, not 30%. This is one holdout period: the statistical test of the lead
over 60/40 was not saved for this run (later runs save it), and one period can't rule out luck. The record source is
`research/holdouts.json`. From now on the evidence that matters is the forward paper record (`npm run paper`).

**Backcast (real data, 4 Dec 2026, one run):** the frozen champion on 1996–2018 (Tiingo history, never used to
choose anything), 25 ETFs as each became available:

| 1996-01 → 2018-10 | Sharpe | Return a year | Volatility | Worst drawdown |
| --- | --- | --- | --- | --- |
| **Compass trend portfolio** | 0.60 | 3.7% | 6.4% | **15.6%** |
| 60/40 | 0.59 | 7.5% | 13.9% | 46.5% |
| Equal weight | 0.64 | 9.0% | 15.2% | 40.2% |
| SPY | 0.53 | 8.6% | 19.1% | 55.2% |

**What this shows:** strong crash protection, with a worst drawdown of 15.6% against 40–55% for the others through
2000–02 and 2008, but no risk-adjusted edge. Its Sharpe matched 60/40 (lead p = 0.48, could be luck) and was below
equal weight, and it earned much less because it ran well under its 10% risk target and its idle cash earned 0% in
this test, while T-bills paid several percent for much of the period. The holdout's 1.28 Sharpe did not carry over.

**Robustness (real data, training dates only):** 53% of 36 nearby settings landed within 0.15 Sharpe of the
champion (median 0.93 against the champion's 1.08), so the verdict is *mixed*: the champion sits near the top of its
neighbourhood, and future results should be expected somewhat below the holdout. Rebalancing every 42 days was
consistently worse than every 10–21 days.

**Data check (3 Dec 2026, `npm run data`):** Alpaca's free daily data starts in July 2020 for most ETFs (SPY in
November 2018, with gaps until 2020), so the holdout above covers roughly the last two years. On the dates they share,
Alpaca's single-exchange returns match Tiingo's consolidated returns closely (correlation 0.989–1.000; average
absolute difference 0.02–0.06% a day). Tiingo adds about 448 ETF-years of earlier history, used by `npm run backcast`.

**Strategy zoo (3 Dec 2026, `npm run zoo -- --long`, Tiingo history from the 1990s, 25 ETFs, 5 bps costs):** none of
the textbook rules (golden cross, MACD, RSI-2, turtle breakout, Faber timing, Bollinger, Ichimoku and others) earned
"Verified" or "Promising". Reported Sharpe ratios of 0.40–0.93 fall to 0.00–0.41 after correcting for trying them all,
and the best of them (RSI 30/70) was marked as trailing SPY. (In that first run buy and hold was also counted as a try; it is now the reference.)

<img src="docs/img/zoo.png" alt="15 textbook strategies: Sharpe as reported versus after the luck correction" width="720">

### The forward paper record

Because the holdout has been used, new ideas can't be judged on it. Instead they're **pre-registered** as challengers
and paper-traded beside the frozen champion from the same day, on days nobody has seen yet:

| Book | What it tests |
| --- | --- |
| Champion | The configuration chosen in training and judged on the holdout (10% vol target, no tilt) |
| Challenger: XS tilt | Adds the cross-sectional momentum tilt |
| Challenger: 12% vol | A higher risk target |
| Challenger: slow only | Drops the fastest signals, which recent studies find have weakened |
| Challenger: weekly | Rebalances weekly instead of monthly: faster reactions against higher costs |
| Kalman trend *(joins 4 Dec)* | Adds a Kalman-filter estimate of each ETF's underlying drift as a signal |
| ERC *(joins 4 Dec)* | Equal-risk-contribution weights instead of equal weights within correlation clusters |
| ES overlay *(joins 4 Dec)* | Cuts risk when recent worst days are fatter-tailed than volatility implies |
| Advanced *(joins 4 Dec)* | All three together |
| Regime *(joins 4 Dec)* | Sizes each ETF by its momentum state (bull, bear, correction, rebound), using exposures learned only from past data |
| Carry *(needs a Tiingo key)* | Halves long positions in income funds whose yield is below the T-bill rate. Runs once `TIINGO_API_KEY` is added as a GitHub secret |
| T-bill cash *(joins 4 Dec)* | The champion, but idle cash earns a T-bill fund (BIL) instead of 0%; the backcast showed this matters |
| Barbell *(joins 4 Dec)* | Fast and slow signals only, dropping the medium ones (2025 research) |
| Linear trend *(joins 4 Dec)* | Adds a signal from a least-squares trend line, which research found trades much less |
| Yang-Zhang *(joins 4 Dec)* | Measures volatility from each day's open, high, low and close instead of closes only |
| Ablation: no overlay | The same portfolio without the risk overlay, to show what the overlay is worth |
| Aggressive | Up to 2× gross with 5% a year financing charged (paper only) |
| 60/40, SPY | Benchmarks |

**Continuous training, done honestly.** The algorithm already adapts as it runs: it re-weights its signals monthly on
the latest year, re-checks correlations yearly and updates risk estimates daily. On top of that, once a quarter the
GitHub Action retrains on *all* data to date (16 candidates, all logged as tries), freezes the winner and adds it as a
new challenger (`retrain-2027q1`, …) that is judged only on days after it was created. Existing books never change.

A GitHub Action books every weekday after the US close and commits the result, so the record is timestamped and
can't be backfilled. `npm run paper -- --report` runs Compass Verify on each book once there are 60+ days, counting
every trend book as a try. Prices are never stored, only weights and returns, because the market-data licence
restricts redistribution.

## How we keep results honest

- **Train on the past, test once on the future.** Tuning uses the first 70% of history; the last 30% is judged once
  and recorded in `research/holdouts.json`. Re-running a holdout is refused unless forced, and forced runs are marked.
- **Count every try.** Every variant is logged in `research/trials.json` and fed into the Deflated Sharpe.
- **Fixed universe.** The 25 ETFs in `research/universe.json` were chosen before seeing results.
- **Simulated means simulated.** Demo data is labelled SIMULATED everywhere and is never used for tuning.
- **No real orders.** Compass never places trades. Research and paper trading only.

## Repository map

| Path | Contents |
| --- | --- |
| `index.html`, `verify.css`, `ui/` | The website (Verify page, 3D hero scene, samples) |
| `verify.js`, `verify.worker.js`, `cloud.js`, `track.js` | Verification engine, background worker, outcome cloud, forward tracking |
| `validate.js`, `stats.js`, `risk.js` | Statistics: PSR, Deflated Sharpe, bootstrap, Reality Check, SPA, PBO |
| `api/verify.js`, `server.js` | The API (Vercel function) and local server |
| `quant.js`, `quant31.js`, `portfolio-trend.js` | The algorithm and the diversified portfolio |
| `strategies.js`, `league.js` | Backtester and the Quant League |
| `scripts/` | Training, holdout, portfolio, research, league, evidence and sync commands |
| `clients/python/` | Python client |
| `research/` | Fixed universe, trials ledger, holdout records |
| `examples/` | Practice CSV files |
| `docs/` | Method, API, research, startup docs |

## Tests

```
npm test          # unit tests (statistics, engine, algorithm, API)
npm run test:ui   # browser tests with Playwright, including an accessibility audit
```

GitHub Actions runs both on every push, plus the Python client tests.

## Status

| Area | State |
| --- | --- |
| Checker (website, API, Python) | Working beta, tested on every push |
| Algorithm | First real holdout passed on risk-adjusted terms (see above); forward record starting |
| Customers | Discovery stage: no paying customers yet |
| Deployment | Runs locally; not publicly deployed |

## Docs

| Doc | What's in it |
| --- | --- |
| [VERIFY_METHOD.md](docs/VERIFY_METHOD.md) | How verdicts and the skill score are computed |
| [research/LITERATURE.md](docs/research/LITERATURE.md) | The research behind Compass |
| [research/ROADMAP.md](docs/research/ROADMAP.md) | How to make the algorithm better: what's built, what's next, what the research warns against |
| [ALGO_IMPROVEMENT_PLAYBOOK.md](docs/ALGO_IMPROVEMENT_PLAYBOOK.md) | How to improve the algorithm without fooling yourself |
| [engineering/QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md) | Algorithm formulas |
| [PROGRESS.md](docs/PROGRESS.md) | What's done and what's next |
| [CHANGELOG.md](CHANGELOG.md) | Notable changes by date |
| [SECURITY.md](SECURITY.md) | Keys, data handling and how to report a problem |
| [startup/](docs/startup/) | YC draft, buyer discovery, pricing, legal checklist |
| [customers/OUTREACH_UNIVERSITIES.md](docs/customers/OUTREACH_UNIVERSITIES.md) | How to reach quant clubs, TAs and business schools, with templates |

## Licence

MIT. Past results do not predict future results. Nothing here is investment advice.
