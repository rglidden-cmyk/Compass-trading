# Compass: Verify trading strategies, plus a quant research terminal

**Compass Verify** separates skill from luck in trading strategies, for firms that fund, list or promote traders
(prop firms, strategy marketplaces, copy-trading apps, trading communities, AI strategy tools) and for anyone checking
their own backtest. Open `/verify.html` to:
- **check one strategy:** drop a returns CSV and get a verdict, a 0–100 skill score with a public formula,
  look-ahead and data flags, the Deflated Sharpe for every version tried, the probability of backtest overfitting,
  and cost sensitivity;
- **screen many:** batch-check strategies against your firm's pass rules;
- **track forward:** register a strategy and append live results to a tamper-evident chain;
- **use the API:** `POST /api/verify` with API keys and signed "Verified by Compass" badges.

Python: `clients/python` (`from compass_verify import verify`). Method: [docs/VERIFY_METHOD.md](docs/VERIFY_METHOD.md).
API: [docs/api/openapi.yaml](docs/api/openapi.yaml). Files are processed in the browser; nothing is stored.

The **Pro workspace** (`/`) is the Bloomberg-style quant terminal: TradingView-style charts, a 24-strategy
backtesting lab with machine learning, Quant Ensembles v3 and v3.1, a quant trading counsel, the Quant League
(your algorithm vs 10 published playbooks), and paper trading. Paper money only.

**Train the algorithm on real data** (needs Alpaca keys in `.env`):
1. `npm run train-quant`: tries improvements on the oldest 70% of each ETF's history only, and keeps only the ones
   that help.
2. `npm run holdout`: judges the trained version ONCE on the newest 30%, against the 10 rival playbooks.
3. `npm run research`: a dated report of everything.

Every attempt is counted in `research/trials.json`. Details: [docs/ALGO_IMPROVEMENT_PLAYBOOK.md](docs/ALGO_IMPROVEMENT_PLAYBOOK.md).

> **Status:** beta · paper money only · Node 22, no build step, no runtime dependencies · 220+ unit tests, 22 browser suites, Python tests, all run by GitHub Actions on every push.

**Quick start:** `npm install`, copy `.env.example` to `.env` and add your keys, then `npm start` and open
http://localhost:3000/verify.html (Compass Verify) or http://localhost:3000 (Pro workspace). If `git pull` ever
fails, run `npm run sync`. Docs index: [docs/README.md](docs/README.md); progress and next steps:
[docs/PROGRESS.md](docs/PROGRESS.md); Claude Code prompts: [docs/prompts/](docs/prompts/README.md).

**Already have a backtest? Get a second opinion.** Open **EVID** ("validate my backtest") and drop in a CSV of daily returns from any tool, or run `npm run evidence -- returns.csv --trials 20 --holdout 2023-01-01`. You get a verdict that accounts for the holdout, uncertainty and how many versions you tried. The file is analysed locally and never uploaded. Method: [docs/engineering/QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md#evidence-report-on-user-supplied-returns-evid).

**System monitor.** Type `SYS` (or "system monitor") to see each data provider's real health, the processing pipeline and what exists at each stage, and, with your admin token, the founder metrics dashboard and AI cost. Accounting screens (Altman Z'', Beneish M) now appear under **FA**. **INV** keeps investigations (question, sources, notes, calculations, cited conclusion; Markdown export), **REL** shows a company's SEC-reported connections with sources, and the counsel now says plainly when its ensemble abstains.

**Terminal workspaces.** In Terminal mode you can pick a layout (3×2, 2×2, 4×2, 2×3, one large + two, one wide + four, single), change row height, add up to nine panels, drag headers to rearrange, make any panel wider or taller, swap a panel's function from its header, remove panels, and save named layouts that survive reloads. Keyboard: Alt+←/→ moves focus between panels, Alt+Shift+←/→ moves the focused panel, Alt+Shift+W / Alt+Shift+H makes it wider / taller. A built-in **Evidence Lab** workspace opens EVID, the research log, investigations, regime, connections and the system monitor together.

**Super Ensemble v2 (adaptive).** A new strategy alongside the original Super Ensemble: twelve rule strategies plus the ML model, each weighted only by returns it has already earned over the past year (in the current market state when there's enough history), shrunk when the record is short, and discounted when it overlaps with other trusted members. It abstains and stays in cash when no member has earned trust. Tested for no look-ahead. On simulated demo data it beats the original Super Ensemble but not buy-and-hold; that is not evidence either way. Run it on real data with your keys to judge it.

**Quant Ensemble v3 (continuous, volatility-targeted).** The most systematic of the algorithms, built the way managed-futures and systematic equity desks build trend models: ten rules (trend crossovers at four speeds, breakouts at three lengths, risk-adjusted 6- and 12-month momentum, short-term reversal; optionally the ML model) give continuous forecasts scaled to common units; every month the rules are weighted by mean-variance on their own realised returns with a shrunk covariance matrix and no negative weights; a forecast diversification multiplier sizes up blends of uncorrelated rules; and the combined forecast sets a partial position sized to a volatility target (20% a year by default). It trades only when the target moves past a 10% buffer, pays costs on every traded amount, and goes to cash when no rule has an edge. Strategy Lab shows its average position, turnover and a position-size chart. Formulas: `quant.js`; tests check forecast scaling, weights, no look-ahead, accounting and turnover. On simulated demo data it is the best of the three ensembles by Sharpe but still behind buy-and-hold; that proves nothing. Judge it on real data.

**Company and product docs** (strategy, market, proposed initial wedge, MVP, metrics, backlog, engineering standards) are indexed in [docs/README.md](docs/README.md). Compass counts anonymous usage to learn what helps (never tickers, amounts or anything identifying; Do Not Track respected; opt out under **Feedback** in the footer). Details: [docs/startup/PRODUCT_METRICS.md](docs/startup/PRODUCT_METRICS.md).

**New here? Start with [SETUP.md](SETUP.md)**: keys, running on real data, training the model, and deploying a private test version to Vercel, step by step.

**Contents:** [What's in the beta](#whats-in-the-beta) · [Using your keys safely](#switch-on-real-data-and-ask) · [Quant methodology](#quant-methodology) · [Every formula](#every-formula-compass-uses) · [The trading counsel](#the-trading-counsel) · [Machine learning](#machine-learning) · [Model card](#model-card-compass-ml) · [The honest optimizer](#the-honest-optimizer) · [Data quality](#data-quality-and-provenance) · [Statistical validation](#statistical-validation) · [Portfolio backtesting](#portfolio-backtesting) · [Market regime](#market-regime) · [Research log](#research-log-and-monitoring) · [Metrics glossary](#metrics-glossary) · [The Compass Composite](#the-compass-composite) · [Run it](#run-it) · [Test it](#test-it) · [Architecture](#how-it-fits-together) · [FAQ](#faq) · [Roadmap](#roadmap)

## What's in the beta

- **Three modes:** Simple, Chart and Terminal (Alt+1/2/3).
- **Command line:** codes (`AAPL GP`), plain English (`tesla news`), trades (`buy 5 msft`) or questions (`why is nvda down?`).
- **20 panels:** GP, GIP, DES, FA, N, TOP, WEI, SECT, MOST, W, TRADE, PORT, JRNL, RISK, HELP, SCAN, REGIME, DATA, plus the trading counsel (ASK) and the research log (EXP). Strategy Lab (BT), Portfolio Lab (PLAB) and Replay open full-width. Workspace **Quant Research** puts REGIME, SCAN, ASK, GP, DATA and EXP on one screen.
- **Portfolio Lab (`PLAB`, "portfolio lab"):** backtest a whole basket. Universe (US sector ETFs, multi-asset, US mega caps, or your list); selection (every asset, cross-sectional momentum, trend filter, low volatility, counsel score); weighting (equal, inverse volatility, risk parity, long-only minimum variance); rebalance interval; caps per asset and per sector; costs. Compared with SPY and the equal-weight basket on the same dates, with the same evidence rules, a calendar-year table, the latest allocation and why, a correlation matrix, and a break-even cost. See [Portfolio backtesting](#portfolio-backtesting).
- **Market regime (`REGIME`):** bull, bear or sideways; low, normal or high volatility; stress and transition flags; confidence (never above 90%), the evidence, breadth across the 11 sector ETFs, how SPY behaved before under the same label, and macro regimes (yield curve, rates, inflation, unemployment) when a free FRED key is set. The counsel shows the current market regime. See [Market regime](#market-regime).
- **Research log (`EXP`, "experiments"):** every Strategy Lab and Portfolio Lab run is recorded with its settings, data source and coverage, app version and results. Compare two runs, export JSON, or re-run one to check it reproduces exactly. The **counsel monitor** tab scores every logged counsel read 20 trading days later: hit rate by stance, ML calibration, Brier score, and drift alerts.
- **Data center (`DATA`):** which providers are on, and the provenance and quality checks of the price history behind your watchlist.
- **Watchlist scan (`SCAN`, "rank my watchlist"):** runs the full counsel on up to 25 stocks and ranks them: score bar, stance, every factor, ML odds (starred when the model has little proven skill), regime, momentum, volatility, plan size and a 3-month sparkline. Click any row for that stock's counsel.
- **Trading counsel (`ASK`, "counsel", "quant", "position size"):** a quant read of any stock on 5 years of daily bars. It scores the stock from −100 to +100 on six factors including a walk-forward, calibrated two-model machine-learning ensemble (see [The trading counsel](#the-trading-counsel)), shows the market regime, the Compass Composite and Super Ensemble votes, a one-year chart with the plan's stop and target, twelve key numbers, the ML model's odds, out-of-sample record and today's drivers, and a poll of 19 strategies with their out-of-sample record, and proposes a paper trade plan: entry at the last close, a stop 2 × ATR(14) below, a 2R target, and a size that risks your RISK per-trade setting (1% by default) scaled by conviction and by volatility (full risk up to 30% a year), capped at your max position. It also replays its own score over the stock's history, so you can see whether the counsel itself would have beaten buy-and-hold on data it never saw. One click opens the order ticket with the size and stop filled in. Questions to the counsel are answered by Claude from the same numbers plus the latest quote and headlines.
- **Explain:** hover any dotted word for a definition, or press `?` for a 30-second lesson.
- **Paper trading:** $100,000 of paper money, market/limit/stop orders, risk checks (position size, daily loss lock, cool-off) and an auto-journal with stats. Simulated costs: market and stop orders fill 2 bps worse than the last price by default (limits don't slip), plus an optional commission; both are set in `RISK`, and the journal shows each fill's costs. Stored in each user's browser; nothing is sent to a broker.
- **Replay (`REPLAY`, "practice"):** pick a past date (or a random one), see only what traders saw then, and step forward candle by candle while trading a separate practice account. Daily candles over up to 10 years, or one past day in 5-minute candles. Mystery mode hides the stock, dates and price level. Every session is scored against buy-and-hold with coaching notes. Nine famous scenarios (Feb 2018 volatility shock, Q4 2018, COVID crash, GameStop squeeze, 2022 bear market, 2023 bank crisis, 2023 AI boom, Aug 2024 sell-off, April 2025 tariff shock) load with one click; they need Alpaca keys to show real prices. Replay knows the NYSE calendar for any year: random dates are always trading days, early-close days end at 1:00 pm ET, and picking a holiday names it and offers the next open day.
- **Portfolio analytics (`PORT` and Simple mode):** a daily equity snapshot drawn as a curve against SPY (both starting at 100), sector exposure bars, and six stats with Explain tooltips: total return, worst drop, best and worst day, win rate, and expectancy in R (from your stop distances when you set them).
- **Price alerts (bell, or "Set alert" on any watchlist row and stock page):** a price level, or a percent move from yesterday's close (up, down or either way). Active levels show as dashed lines on the chart. Alerts fire once, or re-arm daily if you tick the box. Checked every 30 seconds while Compass is open, with an on-screen notice and an optional desktop notification.
- **Strategy Lab (`BT`, "backtest"):** test 16 classic techniques (golden cross, EMA cross, MACD, Connors RSI-2, Double 7s, RSI 30/70, Williams %R, Turtle breakout, 52-week high, Keltner, ADX, Ichimoku, Bollinger mean reversion, 12-month momentum, Faber timing, buy-and-hold) or build your own rule. Signals at the close, fills at the next open, costs included. Optional risk tools: a fixed stop-loss, an ATR trailing stop, and volatility targeting (each entry sized to min(1, target ÷ σ₂₀) of the account). After any stop, the strategy must give its own exit signal before it may buy again, so a stop can't be undone by an instant re-entry. Shows an in-sample vs out-of-sample check, Sortino, Calmar, profit factor and trade extremes, an honest optimizer (research window picks candidates, a validation window chooses, a locked final test reports once), an evidence rating with statistics and risk measures, a break-even cost, a 10-stock robustness test, and a candle-by-candle playback that explains every trade. Backtests run in a Web Worker, so even a 14-year test never freezes the page.
- **Phones (under 800px):** Simple mode is one column with the stock card first; Terminal becomes a swipeable stack of full-width panels with position dots; the order ticket opens as a bottom sheet; badges and display toggles move into a header menu; every tap target is at least 44px; the status bar shows only the market session; nothing scrolls sideways.
- **Accessibility (WCAG 2.2 AA):** zero serious or critical axe-core findings on every mode, modal and popover in both themes. Every colour token clears 4.5:1 for text and 3:1 for field borders; every percentage and P&L shows a `+` or `−` sign, not colour alone. There's a skip link, visible 2px focus rings, full keyboard paths (order ticket, Replay, Strategy Lab, the counsel, alerts, rows and tiles), Explain tooltips on focus, and every chart has a text summary plus a "Show data table" toggle.
- **Super algorithms (`BT`):** Compass ML (a logistic model plus gradient-boosted stumps on 15 features, refit on only the outcomes known by then, averaged and calibrated), the Compass Counsel score (the counsel's own score, replayed day by day), the Regime switch (trend-following when ADX says the market trends, dip-buying when it ranges, out when volatility spikes) and the Compass Super Ensemble (Composite + ML + Regime; buys when 2 of 3 agree). See [Machine learning](#machine-learning).
- **Compass Composite, the "super formula" (`BT`):** a 17th strategy that combines four classic edges into one vote. See [The Compass Composite](#the-compass-composite) for exactly what it does and how well it holds up. Every strategy in Strategy Lab now shows its exact rule under "The exact rule".
- **Fast and locked down:** Lighthouse mobile performance 92–93 (was 80). Replay, Strategy Lab and the counsel's strategy engine load on first use; price history is cached in IndexedDB; fonts and the chart library are self-hosted; a strict Content-Security-Policy allows nothing but this site.

## Quant methodology

Every number Compass shows is built to survive one question: *could this have been known at the time?*

```mermaid
flowchart LR
  A[Daily bars<br/>Alpaca IEX or demo] --> B[Indicators<br/>SMA EMA RSI ATR ADX σ]
  B --> C[Features<br/>15 per bar, bar ≤ t]
  C --> D[Walk-forward models<br/>logistic + boosted stumps<br/>trained on i + h ≤ t]
  D --> E[Platt calibration<br/>on earlier scored predictions]
  B --> F[Core factors<br/>trend · momentum ·<br/>mean reversion · volatility]
  B --> G[Strategy poll<br/>19 backtests, weighted by<br/>out-of-sample edge]
  E --> H[ML factor<br/>× proven skill]
  F --> I[Counsel score<br/>−100 … +100]
  G --> I
  H --> I
  I --> J[Stance and plan<br/>ATR stop · 2R target ·<br/>risk × stance × vol scale]
  I --> K[Track record<br/>score replayed as a strategy]
```

**The rules every component follows**

| Rule | How it is enforced | Where it is tested |
| --- | --- | --- |
| Decisions use the close, fills use the next open | `backtest()` queues a signal at bar i and executes it at bar i + 1's open | `strategies.test.js` "no lookahead" (future prices × 3 change nothing earlier) |
| Indicators never read ahead | Every series is computed left to right; Donchian and Ichimoku exclude today or shift by 26 | indicator unit tests |
| Models only learn known outcomes | Sample i (label = return from i to i + h) is used at time t only if i + h ≤ t | `learn.test.js` walk-forward and calibration tests |
| Standardisation is fit on training data only | `fitLogistic` computes mean and σ from the rows it trains on | by construction |
| Calibration uses only earlier out-of-sample predictions | Platt pairs are (raw prediction made at i, outcome known by t) | `learn.test.js` calibration no-peek test |
| Tuning never sees the test period | The optimizer scores settings on the first 70% only; the pooled trainer tunes L2 on a validation slice | `strategies.test.js` optimizer test (changing the last 30% leaves the chosen settings unchanged) |
| Costs are always on | 5 bps per side by default, applied to both fills | backtest cost test |
| The counsel never votes for itself | `counselScore` is excluded from the poll and shown as a separate track record | `learn.test.js` |

**Validation hierarchy.** A result earns trust in this order: (1) it beats buy-and-hold after costs, (2) it still does on the newest 30% of the history, (3) it does across 10 random stocks, (4) its tuned settings beat the defaults on unseen data, (5) the ML part shows an out-of-sample AUC meaningfully above 0.5. Compass shows each of these checks next to the result rather than a single headline number.

## Every formula Compass uses

These are the exact rules in the code (`core.js`, `strategies.js`, `counsel.js`, `analytics.js`, `alerts.js`, `chartinfo.js`), not textbook approximations. `n` is a number of trading days; `c`, `h`, `l`, `o` are close, high, low and open.

### Indicators

| Indicator | Formula |
| --- | --- |
| Simple moving average | SMAₙ = (c₁ + … + cₙ) ÷ n over the last n closes |
| Exponential moving average | EMAₙ starts as SMAₙ, then EMA = c × k + EMA₋₁ × (1 − k), with k = 2 ÷ (n + 1) |
| RSI (Wilder) | First averages are simple means of n gains and losses; then avg = (avg₋₁ × (n − 1) + today) ÷ n. RSI = 100 − 100 ÷ (1 + avg gain ÷ avg loss); 100 when there are no losses |
| MACD | MACD = EMA₁₂ − EMA₂₆; signal = EMA₉ of MACD |
| Standard deviation | σₙ = √(Σ(c − SMAₙ)² ÷ n), population form |
| Bollinger Bands | SMA₂₀ ± 2σ₂₀ |
| True range and ATR (Wilder) | TR = max(h − l, \|h − c₋₁\|, \|l − c₋₁\|); ATR starts as the mean of n TRs, then ATR = (ATR₋₁ × (n − 1) + TR) ÷ n |
| Keltner Channel | EMA₂₀ ± 2 × ATR₂₀ |
| ADX, +DI, −DI (Wilder, 14) | +DM = h − h₋₁ if it beats l₋₁ − l and is positive (−DM mirrors it); +DI = 100 × smoothed +DM ÷ smoothed TR; DX = 100 × \|+DI − −DI\| ÷ (+DI + −DI); ADX = Wilder average of DX |
| Donchian channel | Highest high and lowest low of the previous n days (today excluded) |
| Ichimoku | Conversion = (9-day high + 9-day low) ÷ 2; base = same over 26; span A = (conversion + base) ÷ 2 and span B = 52-day midpoint, both taken from 26 bars ago, so the cloud never uses future data |
| Williams %R | (highest high₁₄ − c) ÷ (highest high₁₄ − lowest low₁₄) × −100 |
| Realized volatility | σₙ = standard deviation of daily log returns ln(c ÷ c₋₁) over n days × √252 |
| 12-1 momentum | c 21 days ago ÷ c 252 days ago − 1 (the past year, leaving out the latest month) |

### The 21 strategies

All are long-only and fully invested when in a trade. Each decides at a day's close and fills at the next day's open.

| Strategy | Rule | Source |
| --- | --- | --- |
| Buy and hold | Buy at the first open; never sell | Benchmark |
| Golden cross | Hold while SMA₅₀ > SMA₂₀₀ | Classic trend rule; Algorithms #323, #325 |
| MACD crossover | Hold while MACD > its signal line | Appel; Algorithms #326 |
| Connors RSI-2 | Buy when RSI₂ < 10 and c > SMA₂₀₀; sell when c > SMA₅ | Connors & Alvarez; Algorithms #341 |
| Turtle breakout | Buy when c > 20-day high; sell when c < 10-day low | Dennis & Eckhardt; Algorithms #321 |
| Bollinger mean reversion | Buy when c < SMA₂₀ − 2σ₂₀; sell when c ≥ SMA₂₀ | Bollinger; Algorithms #169 |
| 12-month momentum | Every 21 days: own it if c ÷ c₂₅₂ days ago > 1, else cash | Moskowitz, Ooi & Pedersen; Quant #61 |
| 10-month timing (Faber) | Every 21 days: own it if c > SMA₂₀₀, else cash | Faber; Algorithms #363 |
| EMA crossover | Hold while EMA₁₂ > EMA₂₆ | Algorithms #323 |
| RSI 30/70 | Buy when RSI₁₄ < 30; sell when RSI₁₄ > 70 | Wilder; Indicators #21 |
| Connors Double 7s | Above SMA₂₀₀: buy at a 7-day closing low; sell at a 7-day closing high | Connors; Algorithms #342 |
| 52-week high breakout | Buy when c > the highest close of the previous 252 days; sell when c < SMA₅₀ | George & Hwang; Quant #14 |
| Keltner breakout | Buy when c > EMA₂₀ + 2 ATR₂₀; sell when c < EMA₂₀ | Keltner; Algorithms #332 |
| ADX trend strength | Buy when ADX₁₄ > 25 and +DI > −DI; sell when +DI < −DI | Wilder; Algorithms #330 |
| Ichimoku cloud | Buy when c > cloud top and conversion > base; sell when c < cloud bottom | Hosoda; Algorithms #331 |
| Williams %R | Above SMA₂₀₀: buy when %R < −90; sell when %R > −20 | Williams; Indicators #24 |
| Compass Composite | Four votes; buy at 3 or more, sell at 1 or fewer (below) | Compass |
| Compass ML | Buy when the walk-forward model's P(up in 20 days) > 0.55; sell when < 0.45 | Compass |
| Regime switch | ADX₁₄ ≥ 20: hold while close > SMA₂₀₀ and EMA₂₀ > EMA₅₀; otherwise buy RSI₂ < 10 above SMA₂₀₀, sell above SMA₅; exit when σ₂₀ ÷ σ₂₅₂ > 1.5 | Compass |
| Counsel score | The counsel's score without the strategy poll, recomputed daily; buy at ≥ +20, sell below 0 | Compass |
| Super Ensemble | Votes: Composite ≥ 3, ML > 0.55, regime trend-long; buy at 2 of 3, sell at 0 (or 1 below SMA₂₀₀) | Compass |
| Build your own rule | Indicator A [above, below, crosses above, crosses below] indicator B, for entry and for exit; indicators are price, SMA n, EMA n, RSI n or a number | You |

### How a backtest is run

Risk options (all off by default, so the classic results stay comparable): **volatility target** v: shares bought = (cash × min(1, v ÷ σ₂₀ of yesterday)) ÷ (open × (1 + cost)), the rest stays in cash; **ATR trailing stop** k: exit when the low touches (highest close since entry) − k × ATR₁₄ of yesterday, filled at min(open, level); **after any stop**, buying waits until the strategy's own rule says sell (its reset).


- **Fills.** A signal at the close of day i trades at the open of day i + 1, so no rule can act on a price it hasn't seen. A test removes future bars and proves no earlier decision changes, for every strategy.
- **Costs.** Every buy pays open × (1 + cost) and every sell gets open × (1 − cost), with cost = 5 basis points per side by default.
- **Stop-loss (optional).** If a day's low touches entry × (1 − stop%), the position sells at min(open, stop level), so a gap down fills at the open.
- **Warm-up.** Trading starts only once every indicator a strategy needs has enough history.
- **Accounts.** The strategy and buy-and-hold both start at $10,000.

### Results and honesty checks

| Measure | Formula |
| --- | --- |
| Total return | final ÷ starting value − 1 |
| Yearly return (CAGR) | (1 + total)^(1 ÷ years) − 1, shown only for one year or more |
| Worst drop (max drawdown) | largest (1 − value ÷ running peak) |
| Sharpe ratio | mean daily return ÷ standard deviation of daily returns × √252 (no risk-free rate) |
| Win rate | closed trades with a positive result ÷ closed trades |
| Trade result | sell × (1 − cost) ÷ (buy × (1 + cost)) − 1 |
| Time in the market | days holding ÷ days tested |
| Honesty split | the same metrics on the first 70% of the period (where rules usually get tuned) and the last 30% (the fairer test) |
| 10-stock test | the same rule on 10 random stocks: how many it beat buy-and-hold on, and how many it had a smaller worst drop on |
| Verdict | flags fewer than 10 trades as too few to judge, beating buy-and-hold only in-sample, under 60% time in the market, and always that the past doesn't guarantee the future |

### Paper trading, risk and the journal

| Measure | Formula |
| --- | --- |
| Account value | cash + Σ shares × latest price |
| Share of account | order value ÷ account value |
| Loss if the stop is hit | (entry − stop) × shares |
| Position size (1% rule) | shares = floor(account × risk% ÷ (entry − stop)), capped at the max position % of the account |
| Order checks | blocked if over the max position % (default 20%), over the cash net of pending buy limits, during the one-hour cool-off, or once today's loss passes the daily limit (default 3% of the day's starting value); warnings for a stop wider than the per-trade risk guide (default 1%), no stop, a limit more than 10% from the price, or an order over 25% of the account |
| Realized P&L | (sell − average cost) × shares, average cost weighted by shares bought |
| Journal expectancy | average realized P&L per closed trade |
| R-multiple | realized P&L ÷ ((entry − stop) × shares), using the stop recorded with the buy |
| Expectancy in R | average R-multiple; with no stops recorded, the average loss stands in for 1R |
| Portfolio stats | total return = last ÷ first daily snapshot − 1; best and worst day = largest and smallest day-over-day change; curves rebased so the account and SPY both start at 100 |
| Sector exposure | value per sector (SPDR sector ETF names) ÷ total invested |
| Percent alerts | move = price ÷ yesterday's close − 1; fires at ≥ +X%, ≤ −X%, or \|move\| ≥ X% |

### The trading counsel

`counsel.js`. Every input uses bars up to the latest close only. Each factor scores from −1 to +1; factors without enough history are left out and the weights re-normalised. The read runs in the Web Worker.

| Factor (weight) | Rule |
| --- | --- |
| Trend (20%) | ±0.35 for close vs SMA₅₀, ±0.35 for close vs SMA₂₀₀, ±0.3 for SMA₅₀ vs SMA₂₀₀; × 0.6 when ADX₁₄ < 20 |
| Momentum (20%) | 0.7 × clamp(12-1 month return ÷ 30%) + 0.3 × sign(MACD − signal) |
| Strategy poll (20%) | 2 × (weighted share of the 19 strategies currently holding − 0.5); a strategy that beat buy-and-hold in an earlier window (40–70% of the history) counts 1, otherwise 0.5, so the poll is never weighted on the newest 30% it is judged on |
| Machine learning (20%) | clamp(4 × (P(up) − 0.5)) × max(0.2, skill), skill = clamp((out-of-sample AUC − 0.5) ÷ 0.08, 0, 1); uses the pooled model when it has more proven skill than the stock's own |
| Mean reversion (8%) | RSI₁₄ < 30: +0.8, < 40: +0.35, > 65: −0.35, > 75: −0.8; positive readings × 0.4 when close < SMA₂₀₀ |
| Volatility regime (12%) | σ₂₀ ÷ σ₂₅₂ ≤ 0.9: +0.5, ≤ 1.3: +0.1, ≤ 1.8: −0.5, above: −1 |

Implementation: `factors.js` holds the per-bar maths (shared with the Counsel-score strategy), `counsel.js` assembles today's read.

Score = 100 × Σ weight × factor ÷ Σ weights used. Stance: ≥ 50 strong long bias (full per-trade risk), ≥ 20 long bias (half), above −20 neutral, above −50 defensive, otherwise strongly defensive (no size: long-only, so bearish means cash). Plan: stop = close − 2 × ATR₁₄, target = close + 2R, shares = floor(account × risk% × stance size × vol scale ÷ (close − stop)), capped at the max position %, where vol scale = min(1, 30% ÷ σ₂₀). So a stock swinging 60% a year gets half the risk budget of a calm one.

**Track record.** The `counselScore` strategy recomputes the score (without the strategy poll, which would need 19 backtests per day) at every close using only data known then; ML skill at bar t comes from the AUC of predictions already scored by t. It buys at +20 and sells below 0. The counsel shows its full-period and newest-30% results against buy-and-hold.

```mermaid
sequenceDiagram
  participant U as You
  participant P as ASK panel
  participant W as Web Worker
  participant S as /api/ask
  participant C as Claude
  U->>P: open "NVDA counsel"
  P->>P: fetch 5 years of daily bars (IndexedDB cache)
  P->>W: counsel(bars, account, risk settings)
  W-->>P: score · factors · ML · poll · plan · track record
  U->>P: "Is this a good entry?"
  P->>S: question + symbol + account size
  S->>S: recompute the counsel server-side (never trusts client numbers)
  S->>C: system rules + DATA (quote, news, counsel brief)
  C-->>S: answer citing the figures it used
  S-->>P: answer + what it was grounded in
```

### Demo data

Without market data keys, prices come from a seeded random walk:

- **One history per symbol.** Each symbol has a single daily history from January 2010 to today, seeded by a hash of the symbol (mulberry32 generator). Daily returns are Gaussian with a drift of 0.04% and a volatility of 1.2% to 3.1% depending on the symbol, plus a small overnight gap.
- **Realistic levels.** The history is scaled so it passes through an approximate real price level for that symbol on 27 November 2026 (`DEMO_REF` in `api/_lib.js`). These are sensible levels, not live quotes.
- **Every range is a slice.** 1D through MAX all come from that one history, so charts, quotes and Replay always agree. During a session, today's unfinished bar comes last, as with real data.
- **Intraday bars.** Each session's 5-minute bars are a random bridge from that day's open to its close, kept inside its high and low, with busier opens and closes.
- **Real calendar.** Bars fall only on NYSE trading days and inside the real session hours. The same symbol and moment always give the same prices.

## Machine learning

`learn.js`. Two models, averaged: an L2 logistic regression and gradient-boosted decision stumps (60 rounds, histogram splits, Newton leaf values), which catch thresholds the linear model blurs. Together they predict whether a stock closes higher 20 trading days later from 15 features (table in the [model card](#model-card-compass-ml)). Features are standardised on the training data only; L2 regularisation keeps the weights small.

**Walk-forward, so nothing is in-sample.** For each stock the logistic model is refit every 21 trading days and the boosted stumps every 63, on only the samples whose 20-day outcome was already known (sample i is usable at day t only if i + 20 ≤ t). Every probability the counsel shows, and every trade the ML strategies make, comes from a model that never saw that day's outcome. The counsel reports the model's record on those predictions: AUC (0.5 = coin flip), hit rate against how often the stock rose anyway, and what happened when it was more than 55% sure.

**Pooled training (`npm run train`).** Fetches up to 10 years of daily bars for ~50 liquid stocks and ETFs (needs Alpaca keys), splits each stock in time into fit (56%), validation (14%) and test (30%) with 20-day gaps, chooses the L2 strength by 5-fold purged, embargoed cross-validation over fit + validation (contiguous time blocks; training samples whose 20-day label window touches a test block are purged, and 30 calendar days after each block are embargoed), refits both models on fit + validation, and scores each model and their average only on the untouched test part. It writes `model.js`; commit it and the counsel uses it wherever it has proven more skill than the stock's own model. `npm run train -- --demo` checks the pipeline on simulated data and never writes the model, because a model trained on a random walk learns only noise. Add symbols to train on your own list: `npm run train -- AAPL MSFT NVDA ...`.

**Calibration.** The averaged probability is passed through Platt scaling, p′ = σ(a · logit(p) + b), with a and b fit on earlier out-of-sample predictions whose outcomes are known (at least 120 pairs, refit with the logistic model). If the fit would reverse the ranking (a ≤ 0) it is discarded. On noise it shrinks the odds towards the base rate, which is exactly what an honest probability should do.

**What to expect.** Daily stock direction is close to unpredictable; published models that hold up out of sample usually reach AUCs of 0.52 to 0.56. That small edge is why the counsel scales the ML factor by its proven skill and never lets it decide alone.

## Model card: Compass ML

| | |
| --- | --- |
| **Task** | Binary: is close(t + 20) > close(t)? |
| **Models** | L2 logistic regression (full-batch gradient descent, 200–400 iterations, features clipped to ±5σ) and gradient-boosted decision stumps (60 rounds walk-forward / 120 pooled, learning rate 0.1, 16 quantile bins, λ = 5, min leaf 40), averaged, then Platt-calibrated |
| **Training data** | Per stock: its own daily history up to the prediction date. Pooled: ~50 liquid US stocks and ETFs, up to 10 years, IEX feed |
| **Refit cadence** | Logistic every 21 trading days, stumps every 63, calibration with the logistic model |
| **Evaluation** | Out of sample only: walk-forward predictions per stock; pooled model on the last 30% of each stock's history with a 20-day embargo |
| **Reported metrics** | AUC, hit rate vs base rate, accuracy, precision, recall, F1, log loss, PR-AUC, Brier score, 10-bin calibration, hit rate and average forward return when P > 0.55 |
| **Intended use** | One input among six to a paper-trading counsel, weighted by its own proven skill |
| **Not for** | Real-money decisions, intraday timing, short selling, leverage |
| **Known limits** | Daily direction is mostly noise (expect AUC 0.50–0.56); regimes change; IEX volume is a slice of the market; survivorship bias in the pooled universe (today's large caps); no fundamentals or macro inputs |

**Features** (all at bar t, from bars ≤ t)

| # | Feature | Formula |
| --- | --- | --- |
| 1 | Price vs 50-day | c ÷ SMA₅₀ − 1 |
| 2 | Price vs 200-day | c ÷ SMA₂₀₀ − 1 |
| 3 | 50 vs 200 | SMA₅₀ ÷ SMA₂₀₀ − 1 |
| 4 | 12-1 momentum | c₋₂₁ ÷ c₋₂₅₂ − 1 |
| 5 | 1-month return | c ÷ c₋₂₁ − 1 |
| 6 | 5-day return | c ÷ c₋₅ − 1 |
| 7 | RSI(14) | RSI₁₄ ÷ 100 − 0.5 |
| 8 | MACD histogram | (MACD − signal) ÷ c × 100 |
| 9 | 20-day volatility | σ₂₀ (annualised) |
| 10 | Volatility ratio | σ₂₀ ÷ σ₂₅₂ − 1 |
| 11 | ADX | ADX₁₄ ÷ 100 |
| 12 | Off 52-week high | c ÷ max(c over 252 days) − 1 |
| 13 | 3-month return | c ÷ c₋₆₃ − 1 |
| 14 | Risk-adjusted 1-year return | (c ÷ c₋₂₅₂ − 1) ÷ max(5%, σ₂₅₂) |
| 15 | Volume vs norm | mean(ln(1 + v), 20 days) − mean(ln(1 + v), 252 days) |

**Maths.** Logistic: minimise −Σ[y log p + (1 − y) log(1 − p)] ÷ n + λ‖w‖², p = σ(b + w·z). Stumps: at each round, per feature histogram of gradients gₖ = y − p and Hessians hₖ = p(1 − p); split gain = G_L² ÷ (H_L + λ) + G_R² ÷ (H_R + λ) − G² ÷ (H + λ); leaf value = G ÷ (H + λ) × learning rate. AUC is computed by rank sums with ties averaged.

## The honest optimizer

Strategy Lab's **Optimize settings** uses three locked windows:
1. **Research** (first 60% of the history): one pass of coordinate search. Each setting is tried at 0.5×, 0.75×, 1×, 1.25×, 1.5× and 2× its default (integers rounded, at least 1), keeping the best Sharpe so far, with at least 3 trades required.
2. **Validation** (60–80%): the five best research candidates and the defaults compete, and the best validation Sharpe wins.
3. **Final test** (last 20%): the winner and the defaults are each reported once. This window is never used to choose.

Changing any price in the final 20% cannot change the chosen settings (tested). If the chosen settings don't beat the defaults in the final test, Compass calls it overfitting and recommends the defaults. The ML strategies, the Counsel score and custom rules are excluded.

## Data quality and provenance

`dataquality.js`. Every daily bars response from the server carries:

- **Provenance:** provider (`alpaca` or `demo`), kind (`historical` or `simulated`), feed (IEX), adjustment, timeframe, retrieval time, coverage and known limitations.
- **Quality report:** checks for missing, zero or non-numeric prices; unsorted and duplicate timestamps; bars on weekends or NYSE holidays; missing trading days in the covered range; OHLC inconsistencies; one-day moves over 45% (a likely unadjusted split or bad print); and runs of 5+ identical closes (a dead feed). Each issue is `fail`, `warn` or `info`.

**Adjustment.** Charts and Replay use split-adjusted prices (what actually traded). Research paths (Strategy Lab, the counsel, SCAN, ASK grounding and `npm run train`) request `adjustment=all`: splits *and* dividends. Without dividends, a backtest and its buy-and-hold benchmark are price returns and can't be compared with a total-return index.

**Where it shows.** Strategy Lab's evidence panel and the counsel both show the quality result and the source. The counsel refuses to score a series that fails its checks, and the ASK model is told about any warnings. Simulated data is labelled everywhere, and Strategy Lab stamps it "SIMULATED DATA: NOT EVIDENCE".

**Known limits.** Universes are today's listings (survivorship bias). IEX volume is one exchange's slice. Point-in-time index membership and fundamentals by publication date are not yet available ([AUDIT.md](AUDIT.md), roadmap).

## Statistical validation

`risk.js`, `stats.js`, `evaluate.js`. Every Strategy Lab run is evaluated on the unseen last 30%, using the daily **excess return**: strategy minus buy-and-hold of the same stock, bought at the same open with the same costs.

| Test | Method | Assumptions and caveats |
| --- | --- | --- |
| 95% interval for annual excess return | Stationary block bootstrap (Politis & Romano 1994), 400 resamples, mean block 20 days, fixed seed | Keeps autocorrelation and volatility clustering within blocks; assumes the unseen period is representative of itself |
| Significance | Newey-West t-statistic of mean daily excess, Bartlett kernel, lag ⌊4(n/100)^(2/9)⌋ | Robust to autocorrelation and heteroskedasticity; \|t\| ≥ 2 is roughly 5% two-sided |
| Probabilistic Sharpe Ratio | P(true Sharpe > 0) from the observed Sharpe, n, skew and kurtosis (Bailey & López de Prado 2012) | Returns i.i.d. apart from the moments used |
| Deflated Sharpe Ratio | PSR against the best Sharpe expected from N skill-less trials (Bailey & López de Prado 2014); N = 21 (every Strategy Lab strategy) | Uses the sampling variance 1/(n−1) when trial Sharpes are unknown, which is conservative for short samples |
| White's Reality Check (counsel strategy poll) | Stationary bootstrap of max over K strategies of √n · mean daily excess on the newest 30% (White 2000), 300 resamples | Tests whether the best of the 19 polled strategies beats buy-and-hold beyond the luck of trying 19; less powerful than Hansen's SPA when many strategies are poor |

**Risk report** (full and unseen period): annualised volatility, 1-day historical VaR and expected shortfall at 95%, Ulcer index, worst drop vs buy-and-hold, recovery time, information ratio, up/down capture, beta to buy-and-hold, turnover per year. Beta and capture are against the same stock's buy-and-hold. **Nothing here is factor-adjusted alpha**; that needs factor return series (roadmap).

**Evidence classification**, applied in this order:

1. **Insufficient Evidence:** under 1 year of unseen data.
2. **Underperforming:** negative annual excess return out of sample, or a deeper drawdown *and* a lower Sharpe than buy-and-hold.
3. **Insufficient Evidence:** ahead, but on fewer than 5 closed trades.
4. **Competitive:** the 95% bootstrap interval for annual excess return includes zero.
5. **Promising:** interval above zero, but Deflated Sharpe < 95% or fewer than 7 of 10 stocks beaten (or the 10-stock test not run).
6. **Robust Historical Outperformance:** interval above zero, Deflated Sharpe ≥ 95%, and beat buy-and-hold on at least 7 of 10 random stocks.

The rules live in `classifyEvidence` and are unit-tested one by one. Buy-and-hold itself is labelled "Benchmark".

## Portfolio backtesting

`portfolio.js`, `benchmarks.js`. The portfolio engine follows the same rules as the single-stock backtester:

- **Alignment.** Series are aligned on the union of their dates. A missing bar makes that asset untradable that day (its last close still values the position) and is counted. It is never filled with an invented price.
- **Decisions and fills.** Target weights are set at a rebalance close using data up to that close, and traded at the next open.
- **Costs.** Costs are paid on every traded dollar, and targets are sized net of their own costs, so a fully invested book never borrows to pay them (a bug found and fixed in testing).
- **Selection** (at each rebalance): every asset; top K by 12-1 month return (positive only, else cash); assets above their 200-day average; K calmest by 63-day volatility; or top K by the counsel's core score (positive only).
- **Weighting:** equal; inverse volatility (1/σ₆₃); risk parity (equal risk contribution, multiplicative updates); long-only minimum variance (projected gradient on the capped simplex). Covariance is estimated on 63 days of log returns, with off-diagonals shrunk 20% towards zero for stability.
- **Constraints:** a per-asset cap and a per-sector cap (SPDR sector names; broad index, bond and gold funds count as their own group). Weight that can't be placed stays in cash.
- **Benchmarks:** SPY (S&P 500 total-return proxy with dividend-adjusted prices) bought at the first rebalance open, and the equal-weight basket rebalanced on the same schedule. `benchmarks.js` lists 15 ETF proxies (SPY, RSP, QQQ, DIA, IWB, IWD, IWF, IWM, URTH, EFA, EEM, AGG, IEF, SHY, BIL), each labelled as a proxy for its index, with a warning when a window starts before the fund existed.
- **Evidence:** the same rules as Strategy Lab, versus SPY on the last 30%, with Deflated Sharpe over 20 trials (5 selections × 4 weightings). Robustness = beating SPY in at least 7 of 10 complete calendar years.

Not yet: market-cap weighting (needs shares outstanding history), turnover limits, liquidity constraints, and point-in-time universe membership.

## Market regime

`regime.js`, `macro.js`, `api/macro.js`.

**Trend.** Each piece of evidence votes bullish (+1), bearish (−1) or neutral (0):

| Evidence | Bullish | Bearish |
| --- | --- | --- |
| Close vs SMA₂₀₀ | above | below |
| SMA₂₀₀ over 1 month | above +0.2% | below −0.2% |
| SMA₅₀ vs SMA₂₀₀ | above | below |
| 12-month return | above +5% | below −5% |
| Breadth (5+ assets) | over 60% above their own SMA₂₀₀ | under 40% |

A sum of ≥ 2 is Bull and ≤ −2 is Bear; anything between is Sideways.

**Other labels:**
- **Volatility:** σ₂₀ at or above the 80th percentile of the last 5 years is high; at or below the 20th is low.
- **Stressed:** drawdown from the 1-year high over 20%, σ₂₀ ÷ σ₂₅₂ over 1.8, or σ₂₀ at the 95th percentile or higher.
- **Transitional:** the price and the 200-day slope disagree, or the 50-day/200-day order disagrees with price vs the 200-day.

**Confidence** is the share of votes that agree, reduced when the market is transitional, stressed or weakly trending (ADX < 20), and capped at 90%.

**Historical behaviour** shows the average next-20-day SPY return and its volatility on past days with the same trend and volatility labels. It is descriptive and in-sample.

**Macro** (with `FRED_API_KEY`):
- Yield curve: 10-year minus 2-year (inverted below 0, flat below 0.5 pp).
- Rate direction: 10-year change over 6 months (beyond ±0.25 pp).
- CPI over 12 months and its trend against 6 months earlier.
- A Sahm-rule labour signal: 3-month average unemployment 0.5 pp or more above its 12-month low.
- The fed funds rate.

Without a key, Compass says macro is unavailable and never guesses.

## Research log and monitoring

`experiments.js`. Each run is stored with:
- a **config id**: an FNV-1a hash of its settings as sorted JSON;
- a **data id**: a hash of the provider, simulated or historical, the coverage and the bar count;
- the app version and the headline results.

**Re-run** fetches the data again and runs the same job. It reports one of three things: reproduced exactly, the data changed, or same data but different results (which would be a bug).

**Counsel monitor.** Every counsel read is logged with the date, score, stance, ML odds and price; simulated reads are flagged. Once 20 trading days have passed, each read gets its outcome. The monitor then reports:
- hit rate and average move by stance;
- ML calibration in 4 bins, and the Brier score.

It raises an alert when:
- Brier is above 0.26;
- the average odds over the last 50 resolved reads miss what happened by more than 10 points;
- long-bias reads lose money on average over 20 or more.

## Metrics glossary

| Metric | Formula | Read it as |
| --- | --- | --- |
| Total return | final ÷ initial − 1 | What you would have made |
| CAGR | (1 + total)^(1 ÷ years) − 1 (shown from 1 year up) | Return per year, compounded |
| Max drawdown | max over t of (1 − value ÷ running peak) | The worst loss you would have sat through |
| Sharpe | mean(daily r) ÷ σ(daily r) × √252, no risk-free rate | Return per unit of total volatility |
| Sortino | mean(daily r) ÷ √(Σ min(r, 0)² ÷ n) × √252 | Return per unit of downside volatility only |
| Calmar | CAGR ÷ max drawdown | Return per unit of worst pain |
| Profit factor | Σ winning trade % ÷ \|Σ losing trade %\| | Above 1 means winners outweigh losers |
| Win rate | winning closed trades ÷ closed trades | Low can still be profitable if wins are big |
| Exposure | days in a position ÷ days tested | How much risk it actually took |
| AUC | P(score of a random up case > score of a random down case) | 0.5 coin flip, 1.0 perfect ranking |
| Brier | mean((p − y)²) | Lower is better; 0.25 is always saying 50% |
| Expectancy (R) | mean(realized P&L ÷ initial risk) | Average result per unit risked |
| VaR 95% (1 day) | −5th percentile of daily returns (historical) | A loss exceeded on about 1 day in 20 |
| Expected shortfall 95% | −mean of daily returns at or below that percentile | The average loss on those bad days |
| Ulcer index | √mean((drawdown %)²) | Depth and length of drawdowns together |
| Information ratio | annualised mean(excess) ÷ tracking error | Excess return per unit of active risk |
| Up / down capture | mean(r on benchmark-up days) ÷ mean(benchmark-up r), same for down | Below 1 on the downside is good |
| Turnover | Σ position fractions traded ÷ years | 2× = the whole account bought and sold once a year |

## The Compass Composite

The Compass Composite is Compass's "super formula". Each of the four classic rules below has its own research history. The composite asks all four at every close and acts only when most of them agree.

| Vote | Question at today's close | Why it's there |
| --- | --- | --- |
| Trend | Is the price above its 200-day average? | Long trends tend to persist (Faber's timing model) |
| Momentum | Is the price higher than a year ago, leaving out the latest month? | Time-series momentum, the most-studied trend effect; skipping a month avoids short-term reversals |
| Alignment | Is the 20-day EMA above the 50-day? | Confirms the medium-term direction agrees with the long one |
| Calm | Is 20-day volatility at most 1.3 times its one-year level? | Sharp losses tend to cluster in high-volatility periods |

**Rule:** buy when 3 or 4 votes say yes, and sell when only 1 or 0 do. With 2 votes it keeps doing whatever it was doing. That dead zone stops it flipping in and out when the signals are mixed. Written out:

```
votes = [c > SMA₂₀₀] + [c₋₂₁ ÷ c₋₂₅₂ > 1] + [EMA₂₀ > EMA₅₀] + [σ₂₀ ÷ σ₂₅₂ ≤ 1.3]
buy at votes ≥ 3   ·   sell at votes ≤ 1   ·   decided at the close, filled at the next open, 5 bps per side
```

Every setting is editable in Strategy Lab. Every trade explains its votes, for example: *"3 of 4 votes: above the 200-day average yes, 12-1 month momentum +8.2% yes, 20-day EMA over 50-day yes, volatility 1.45× its yearly norm no."*

**How well it holds up.** These are measured results, not a promise:

- **On demo SPY.** Run with `npm run bench`, 2012–2026, 5 bps per side: +1,390% vs +2,221% for buy-and-hold, worst drop 50.8% vs 57.0%, Sharpe 0.83 vs 0.82. It gave up return to soften the worst fall, with about the same return per unit of risk.
- **Across 40 simulated stocks and ETFs.** It beat buy-and-hold's return on only 8 of 40. It had a smaller worst drop on 25 of 40, cutting it by 4.9 points on average, at a cost of about 3.4 points of yearly return. That return cost is the smallest of the trend rules tested: the golden cross and Faber timing each cost 4.5 points, and 12-month momentum 4.9.
- **What that means.** Demo prices are random walks with no trends to find, so the composite can't show a real edge on them. What these runs show is the property it was built for: it gets out during long, rough declines, and that costs some return in calm, rising markets.
- **On real prices.** Add Alpaca keys and run `npm run bench` (or `npm run bench -- QQQ`), then use Strategy Lab's 10-stock test.

Past results, real or simulated, don't predict future results. Compass is for learning with paper money and never tells anyone to buy or sell.

## Run it

Compass needs Node 22 or newer and nothing else: no build step and no runtime dependencies.

```bash
npm start            # http://localhost:3000  (set PORT to change it)
```

`server.js` serves the app and the `/api/*` routes with security headers (CSP, no framing, nosniff), gzip and caching. It serves only public app files, never `.env`, server code or tests. It runs on any host that can run a Node process: a small VPS, Render, Railway, Fly.io, or a computer at home.

With no keys set, Compass runs in **demo mode**: simulated, clearly labelled prices that follow the real NYSE calendar, plus real SEC financials.

## Switch on real data and ASK

The easy way: copy `.env.example` to `.env` in the project folder, fill in the keys you have, and run `npm start`. `.env` is git-ignored, so keys never reach GitHub. On a hosting service, set the same names as environment variables instead; real environment variables win over the file. Keys stay on the server; the browser never sees them, and `/api/status` only reports which sources are on.

| Variable | Where to get it | Needed for |
| --- | --- | --- |
| `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` | Free account at alpaca.markets → Paper trading → API keys | Real prices, news and movers (IEX feed) |
| `SEC_USER_AGENT` | Your name and email, e.g. `Jane Doe jane@example.com` (the SEC requires a contact) | Company financials (recommended) |
| `AI_PROVIDER` + `GROQ_API_KEY` | Free at console.groq.com → API Keys. Or use `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `OLLAMA_URL`, or `ANTHROPIC_API_KEY` (paid; set a spend limit). | Questions to the trading counsel (the quant read itself needs no key). If one provider is rate-limited, the next configured one is tried. |
| `ASK_DAILY_LIMIT` | Questions per person per day (default 10) | Optional |
| `ASK_GLOBAL_DAILY_LIMIT` | Questions per day across everyone (default 500) | Optional |
| `ASK_MODEL` | Default `claude-haiku-5-5` | Optional |
| `FRED_API_KEY` | Free at fred.stlouisfed.org → My Account → API Keys | Optional: macro regimes (yield curve, rates, inflation, unemployment) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Free database at upstash.com → REST API | Optional: ASK limits shared across restarts and servers (otherwise each server process counts on its own) |

| Part | Service | Cost |
| --- | --- | --- |
| Charts | TradingView Lightweight Charts 4.2.0, self-hosted (Apache 2.0) | Free |
| Fonts | IBM Plex Sans and Mono, self-hosted latin subsets (SIL OFL) | Free |
| Prices, news, movers | Alpaca market data, IEX feed | Free |
| Company financials | SEC EDGAR company facts | Free |
| ASK | Claude API (Haiku), capped per person and per day | Pay as you go |
| Macro data | FRED API | Free |

**What works without any keys:** everything, on clearly labelled simulated prices: charts, paper trading, Replay, Strategy Lab, Portfolio Lab, the counsel's quant read, SCAN, REGIME (without macro), the research log, and the data center. SEC financials are real and need no key. Keys add real prices (Alpaca), questions to the counsel (Anthropic) and macro regimes (FRED). **Results on simulated prices are never evidence about markets**, and every research screen says so.

Before inviting people: read Alpaca's market-data terms about showing data to others, and keep the beta free and invite-only.

## Test it

```bash
npm install          # dev-only: axe-core for the accessibility suite
npm test             # 171 unit tests
npm run train        # train the pooled ML model on real data (needs Alpaca keys)
npm run test:ui      # all 14 Playwright suites, against a temporary server that stops when they finish
npm run test:ui -- ui_mobile   # just the suites whose name matches
npm run bench        # every strategy on 10 years of SPY (real prices with Alpaca keys, otherwise demo)
```

The browser suites need Python with Playwright (`npm run test:ui` uses `uv` automatically if it's installed) and Chrome. Set `CHROME` to Chrome's path if it isn't `/usr/bin/google-chrome`; on Windows that's `$env:CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"`. Tests always run on demo data, even if you have a `.env` with real keys.

| Suite | What it proves |
| --- | --- |
| `npm test` | Parser, paper engine and risk rules, gap fills, Replay, every strategy has no look-ahead, deterministic demo data on the NYSE calendar, holidays, alerts, analytics, the counsel's factors, plan and sizing, the ML model (no look-ahead, AUC, purged CV, classification metrics, pooled time-split training), data quality and provenance, risk measures, statistical tests and evidence rules, the portfolio engine (constraints, risk parity, min variance, no look-ahead, costs, reproducibility), the optimizer's locked windows, the regime engine, macro rules (mocked FRED), point-in-time fundamentals, the experiment registry and counsel monitor, paper-trading costs, saved-state migration, chart summaries, request cache, worker jobs, the server's file allow-list and headers, ASK limits |
| `ui_check`, `ui_replay`, `ui_bt`, `ui_extras`, `ui_polish`, `ui_features` | The core flows from beta 0.7 still work |
| `ui_a11y` | Zero serious or critical axe findings, every screen, both themes |
| `ui_keyboard` | Keyboard only: place a trade, step a replay, open the counsel's strategy poll, use alerts |
| `ui_alerts` | v1 alerts migrate; row buttons; dashed chart lines; percent alerts |
| `ui_analytics` | Analytics with zero, one and many daily snapshots, both themes |
| `ui_mobile` | 390×844 touch: every mode, Replay and the ticket; nothing wider than the phone; 44px targets |
| `ui_funds` | A fund (GLD) shows what it is and skips P/E and EPS; a company (AAPL) shows growth, margins and returns; realistic demo prices |
| `ui_perf` | Big tools load on demand; no long task during a 14-year backtest or the 10-stock test |
| `ui_shots` | Every screen in both themes with real charts and the CSP on; fails on any console error or CSP violation |

## How it fits together

```
 browser                                              server.js (Node 22, any host)
 ───────                                              ──────────────────────────────
 index.html ─ boot.js (theme before paint)            static files (allow-list, gzip, ETag, CSP)
     │                                                 /api/market       bars · snapshots · news · movers (+ provenance, quality)
 main.js ── ui/ (DOM)                                  /api/fundamentals SEC EDGAR annual facts
     │       shell · views · panels/* · charts         /api/ask          Claude, grounded in the counsel's quant read, capped
     │       alerts · analytics · keyboard · tour      /api/status       which sources are on (names only)
     │                                                 /api/macro        FRED macro regime (optional key)
     │       lazy: replay · strategy-lab · counsel · scan · portfolio-lab · regime · data-center · experiments
     │                         │                                 ├── Alpaca (IEX)   or deterministic demo data
     │                         └── backtest.worker.js            ├── SEC EDGAR
     │                                                           └── Upstash Redis (optional ASK counters)
     └── pure modules (no DOM, unit-tested, shared with Node)
         core · strategies · factors · counsel · learn · model · portfolio · benchmarks · regime · macro
         dataquality · risk · stats · evaluate · experiments · schema · calendar · alerts
         analytics · chartinfo · themes · scenarios · fetchcache
 storage: localStorage (state, alerts, theme, tour) · IndexedDB (cached price history)
```

## FAQ

**Can you tune it until it makes 60% (or any target)?** No, on purpose. Trying settings until one clears a target on past data is overfitting: it finds what happened to work on that history, and the edge disappears on new data. A long-only strategy also can't promise a minimum return; in a falling market, cash is the best honest answer. Compass instead shows every result next to buy-and-hold, on unseen data, and across 10 stocks.

**Should I paste my API keys into a chat or an issue?** No. Put them in `.env` on the machine that runs Compass (git-ignored), or in your host's environment variables. Use Alpaca paper-trading keys. If a key was ever pasted somewhere shared, regenerate it.

**Is the counsel telling me what to buy?** No. It is a transparent model of a handful of well-known effects, sized for a paper account. Every factor, weight and out-of-sample check is on screen so you can disagree with it.

**Why is the ML model "barely moving the score"?** Because its out-of-sample AUC on that stock is close to 0.5. The ML factor is multiplied by its proven skill; a model that can't beat a coin flip gets 20% of its weight.

**Why do the demo results look random?** They are: demo prices are a seeded random walk. Any strategy or model that "wins" on demo data is fitting noise. Add Alpaca keys for real prices before judging anything.

**Why long-only?** It keeps the paper engine and the risk rules simple and matches how most people start. A bearish score means "stay in cash".

**How do I make the ML model better?** Run `npm run train` on real data, then commit `model.js`. Add symbols you care about to the training list. Watch the out-of-sample AUC it prints, not the training fit.

**Can I change the weights?** They live in `factors.js` (`WEIGHTS`). Change them, then open `BT` → *Compass Counsel score* on several stocks and compare the unseen-30% column before and after. If the new weights only win on the first 70%, you have overfit them.

## Roadmap

The full prioritised list, with what is done and what isn't, is in [AUDIT.md](AUDIT.md). Main open items:

- **Real-data runs:** train the pooled model and run the evidence checks on real history (needs Alpaca keys; nothing in this repo has been validated on real prices yet)
- **Point-in-time universes and delisted names** (survivorship bias), which needs a data provider with historical index membership
- **Fundamental factors** (value, quality) built on the point-in-time filing dates
- **Market-cap weighting, turnover limits and liquidity constraints** in Portfolio Lab
- **Market-relative ML features** (stock vs SPY and its sector) and a horizon ensemble (5, 20 and 60 days)
- **Factor-adjusted alpha** (Fama-French factors) and Hansen's SPA test
- **Short-side and market-neutral backtests**
- **ECC and Department of Internal Affairs sources** (pending links)

## Files

- `index.html`, `styles.css`, `boot.js`, `main.js`: the page, its styles, the pre-paint theme script and the one entry module
- `ui/`: everything that touches the DOM
- Pure modules (no DOM, unit-tested, also importable from Node):
  - `core.js`: command parser, paper-trading engine, risk checks, Replay engine, indicators, glossary
  - `strategies.js`: the backtester, 20 strategies, the custom rule builder and the honest optimizer; `backtest.worker.js` runs it off the main thread
  - `portfolio.js`: the portfolio backtester, weighting schemes and constraints; `benchmarks.js`: ETF benchmark proxies and universes
  - `regime.js`: market regime engine; `macro.js`: FRED macro regime rules
  - `experiments.js`: experiment records, reproducibility checks and the counsel monitor
  - `dataquality.js`: daily-bar checks and provenance; `risk.js`: central risk measures; `stats.js`: bootstrap, Newey-West, PSR/DSR, evidence rules; `evaluate.js`: per-backtest evaluation
  - `factors.js`: the counsel's per-bar factor maths, weights and stances (shared with the Counsel-score strategy)
  - `counsel.js`: the trading counsel: today's factors, ML, regime, ensemble, strategy poll, track record and sized trade plan
  - `learn.js`: features, logistic regression, walk-forward predictions, scorecards and pooled training; `model.js`: the trained pooled model (written by `scripts/train.mjs`)
  - `analytics.js`: equity snapshots, portfolio stats, R-multiples, sector exposure
  - `calendar.js`: the NYSE calendar for any year; `alerts.js`: alert rules and migration
  - `schema.js`: saved-state migrations (beta 0.7 data always loads); `chartinfo.js`: chart text summaries
  - `validate.js`: evidence report for returns from any backtester (CSV parsing, checks, verdict, text report); `productmetrics.js`: anonymous product-analytics definitions
  - `fetchcache.js`: request cache with de-duplication; `themes.js`, `scenarios.js`
- `scripts/train.mjs`: pooled ML training (`npm run train`); `scripts/evidence.mjs`: evidence report from the command line (`npm run evidence`)
- `api/`: the API routes (market, fundamentals with filing dates, filings, ask, status, macro, event for anonymous usage and feedback) and shared helpers (`_lib.js`)
- `vendor/`: self-hosted chart library and fonts, with their licences
- `server.js`: the production server; `test/`: unit tests, the dev server and the browser suites
- `AUDIT.md`: the repository audit, problems found and the prioritised research roadmap
- `DECISIONS.md`: every judgement call made while building beta 0.8

## License

Compass is released under the [MIT License](LICENSE). Third-party files in `vendor/` keep their own licences: TradingView Lightweight Charts is Apache 2.0 (`vendor/LICENSE-lightweight-charts.txt`), and the IBM Plex fonts are under the SIL Open Font License. Market data from Alpaca, SEC EDGAR and FRED is subject to each provider's terms, not to this licence.

Educational beta with simulated paper money. Not investment advice.

