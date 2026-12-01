# Compass Terminal (free beta)

A Bloomberg-style quant trading console: TradingView-style charts, a 20-strategy backtesting lab with machine learning, a quant trading counsel that scores any stock and sizes a trade plan, and paper trading. Paper money only.

## What's in the beta

- **Three modes:** Simple, Chart and Terminal (Alt+1/2/3).
- **Command line:** codes (`AAPL GP`), plain English (`tesla news`), trades (`buy 5 msft`) or questions (`why is nvda down?`).
- **15 panels:** GP, GIP, DES, FA, N, TOP, WEI, SECT, MOST, W, TRADE, PORT, JRNL, RISK, HELP, plus the trading counsel (ASK).
- **Trading counsel (`ASK`, "counsel", "quant", "position size"):** a quant read of any stock on 5 years of daily bars. It scores the stock from −100 to +100 on six factors including a walk-forward machine-learning model (see [The trading counsel](#the-trading-counsel)), shows the market regime, the Compass Composite and Super Ensemble votes, a one-year chart with the plan's stop and target, twelve key numbers, the ML model's odds, out-of-sample record and today's drivers, and a poll of 19 strategies with their out-of-sample record, and proposes a paper trade plan: entry at the last close, a stop 2 × ATR(14) below, a 2R target, and a size that risks your RISK per-trade setting (1% by default) scaled by conviction and capped at your max position. One click opens the order ticket with the size and stop filled in. Questions to the counsel are answered by Claude from the same numbers plus the latest quote and headlines.
- **Explain:** hover any dotted word for a definition, or press `?` for a 30-second lesson.
- **Paper trading:** $100,000 of paper money, market/limit/stop orders, risk checks (position size, daily loss lock, cool-off) and an auto-journal with stats. Stored in each user's browser.
- **Replay (`REPLAY`, "practice"):** pick a past date (or a random one), see only what traders saw then, and step forward candle by candle while trading a separate practice account. Daily candles over up to 10 years, or one past day in 5-minute candles. Mystery mode hides the stock, dates and price level. Every session is scored against buy-and-hold with coaching notes. Nine famous scenarios (Feb 2018 volatility shock, Q4 2018, COVID crash, GameStop squeeze, 2022 bear market, 2023 bank crisis, 2023 AI boom, Aug 2024 sell-off, April 2025 tariff shock) load with one click; they need Alpaca keys to show real prices. Replay knows the NYSE calendar for any year: random dates are always trading days, early-close days end at 1:00 pm ET, and picking a holiday names it and offers the next open day.
- **Portfolio analytics (`PORT` and Simple mode):** a daily equity snapshot drawn as a curve against SPY (both starting at 100), sector exposure bars, and six stats with Explain tooltips: total return, worst drop, best and worst day, win rate, and expectancy in R (from your stop distances when you set them).
- **Price alerts (bell, or "Set alert" on any watchlist row and stock page):** a price level, or a percent move from yesterday's close (up, down or either way). Active levels show as dashed lines on the chart. Alerts fire once, or re-arm daily if you tick the box. Checked every 30 seconds while Compass is open, with an on-screen notice and an optional desktop notification.
- **Strategy Lab (`BT`, "backtest"):** test 16 classic techniques (golden cross, EMA cross, MACD, Connors RSI-2, Double 7s, RSI 30/70, Williams %R, Turtle breakout, 52-week high, Keltner, ADX, Ichimoku, Bollinger mean reversion, 12-month momentum, Faber timing, buy-and-hold) or build your own rule. Signals at the close, fills at the next open, costs and optional stop-loss included. Shows an in-sample vs out-of-sample check, Sortino, Calmar, profit factor and trade extremes, an honest optimizer (tunes settings on the first 70% only, then shows whether the tuned settings beat the defaults on the unseen 30%), a 10-stock robustness test, and a candle-by-candle playback that explains every trade. Backtests run in a Web Worker, so even a 14-year test never freezes the page.
- **Phones (under 800px):** Simple mode is one column with the stock card first; Terminal becomes a swipeable stack of full-width panels with position dots; the order ticket opens as a bottom sheet; badges and display toggles move into a header menu; every tap target is at least 44px; the status bar shows only the market session; nothing scrolls sideways.
- **Accessibility (WCAG 2.2 AA):** zero serious or critical axe-core findings on every mode, modal and popover in both themes. Every colour token clears 4.5:1 for text and 3:1 for field borders; every percentage and P&L shows a `+` or `−` sign, not colour alone. There's a skip link, visible 2px focus rings, full keyboard paths (order ticket, Replay, Strategy Lab, the counsel, alerts, rows and tiles), Explain tooltips on focus, and every chart has a text summary plus a "Show data table" toggle.
- **Super algorithms (`BT`):** Compass ML (a walk-forward logistic model on 12 features, refit monthly on only the outcomes known by then), the Regime switch (trend-following when ADX says the market trends, dip-buying when it ranges, out when volatility spikes) and the Compass Super Ensemble (Composite + ML + Regime; buys when 2 of 3 agree). See [Machine learning](#machine-learning).
- **Compass Composite, the "super formula" (`BT`):** a 17th strategy that combines four classic edges into one vote. See [The Compass Composite](#the-compass-composite) for exactly what it does and how well it holds up. Every strategy in Strategy Lab now shows its exact rule under "The exact rule".
- **Fast and locked down:** Lighthouse mobile performance 92–93 (was 80). Replay, Strategy Lab and the counsel's strategy engine load on first use; price history is cached in IndexedDB; fonts and the chart library are self-hosted; a strict Content-Security-Policy allows nothing but this site.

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

### The 20 strategies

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
| Super Ensemble | Votes: Composite ≥ 3, ML > 0.55, regime trend-long; buy at 2 of 3, sell at 0 (or 1 below SMA₂₀₀) | Compass |
| Build your own rule | Indicator A [above, below, crosses above, crosses below] indicator B, for entry and for exit; indicators are price, SMA n, EMA n, RSI n or a number | You |

### How a backtest is run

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
| Strategy poll (20%) | 2 × (weighted share of the 19 strategies currently holding − 0.5); a strategy that beat buy-and-hold on the newest 30% of the history counts 1, otherwise 0.5 |
| Machine learning (20%) | clamp(4 × (P(up) − 0.5)) × max(0.2, skill), skill = clamp((out-of-sample AUC − 0.5) ÷ 0.08, 0, 1); uses the pooled model when it has more proven skill than the stock's own |
| Mean reversion (8%) | RSI₁₄ < 30: +0.8, < 40: +0.35, > 65: −0.35, > 75: −0.8; positive readings × 0.4 when close < SMA₂₀₀ |
| Volatility regime (12%) | σ₂₀ ÷ σ₂₅₂ ≤ 0.9: +0.5, ≤ 1.3: +0.1, ≤ 1.8: −0.5, above: −1 |

Score = 100 × Σ weight × factor ÷ Σ weights used. Stance: ≥ 50 strong long bias (full per-trade risk), ≥ 20 long bias (half), above −20 neutral, above −50 defensive, otherwise strongly defensive (no size: long-only, so bearish means cash). Plan: stop = close − 2 × ATR₁₄, target = close + 2R, shares = floor(account × risk% × stance size ÷ (close − stop)), capped at the max position %.

### Demo data

Without market data keys, prices come from a seeded random walk:

- **One history per symbol.** Each symbol has a single daily history from January 2010 to today, seeded by a hash of the symbol (mulberry32 generator). Daily returns are Gaussian with a drift of 0.04% and a volatility of 1.2% to 3.1% depending on the symbol, plus a small overnight gap.
- **Realistic levels.** The history is scaled so it passes through an approximate real price level for that symbol on 27 November 2026 (`DEMO_REF` in `api/_lib.js`). These are sensible levels, not live quotes.
- **Every range is a slice.** 1D through MAX all come from that one history, so charts, quotes and Replay always agree. During a session, today's unfinished bar comes last, as with real data.
- **Intraday bars.** Each session's 5-minute bars are a random bridge from that day's open to its close, kept inside its high and low, with busier opens and closes.
- **Real calendar.** Bars fall only on NYSE trading days and inside the real session hours. The same symbol and moment always give the same prices.

## Machine learning

`learn.js`. Two models, averaged: an L2 logistic regression and gradient-boosted decision stumps (60 rounds, histogram splits, Newton leaf values), which catch thresholds the linear model blurs. Together they predict whether a stock closes higher 20 trading days later from 12 features: price vs its 50- and 200-day averages, 50 vs 200, 12-1 month momentum, 1-month and 5-day returns, RSI(14), the MACD histogram, 20-day volatility, volatility vs its yearly norm, ADX and distance from the 52-week high. Features are standardised on the training data only; L2 regularisation keeps the weights small.

**Walk-forward, so nothing is in-sample.** For each stock the logistic model is refit every 21 trading days and the boosted stumps every 63, on only the samples whose 20-day outcome was already known (sample i is usable at day t only if i + 20 ≤ t). Every probability the counsel shows, and every trade the ML strategies make, comes from a model that never saw that day's outcome. The counsel reports the model's record on those predictions: AUC (0.5 = coin flip), hit rate against how often the stock rose anyway, and what happened when it was more than 55% sure.

**Pooled training (`npm run train`).** Fetches up to 10 years of daily bars for ~50 liquid stocks and ETFs (needs Alpaca keys), splits each stock in time into fit (56%), validation (14%) and test (30%) with 20-day gaps, chooses the L2 strength on validation, refits both models on fit + validation, and scores each model and their average only on the untouched test part. It writes `model.js`; commit it and the counsel uses it wherever it has proven more skill than the stock's own model. `npm run train -- --demo` checks the pipeline on simulated data and never writes the model, because a model trained on a random walk learns only noise. Add symbols to train on your own list: `npm run train -- AAPL MSFT NVDA ...`.

**What to expect.** Daily stock direction is close to unpredictable; published models that hold up out of sample usually reach AUCs of 0.52 to 0.56. That small edge is why the counsel scales the ML factor by its proven skill and never lets it decide alone.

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
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys. Set a monthly spend limit there. | Questions to the trading counsel (the quant read itself needs no key) |
| `ASK_DAILY_LIMIT` | Questions per person per day (default 10) | Optional |
| `ASK_GLOBAL_DAILY_LIMIT` | Questions per day across everyone (default 500) | Optional |
| `ASK_MODEL` | Default `claude-haiku-5-5` | Optional |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Free database at upstash.com → REST API | Optional: ASK limits shared across restarts and servers (otherwise each server process counts on its own) |

| Part | Service | Cost |
| --- | --- | --- |
| Charts | TradingView Lightweight Charts 4.2.0, self-hosted (Apache 2.0) | Free |
| Fonts | IBM Plex Sans and Mono, self-hosted latin subsets (SIL OFL) | Free |
| Prices, news, movers | Alpaca market data, IEX feed | Free |
| Company financials | SEC EDGAR company facts | Free |
| ASK | Claude API (Haiku), capped per person and per day | Pay as you go |

Before inviting people: read Alpaca's market-data terms about showing data to others, and keep the beta free and invite-only.

## Test it

```bash
npm install          # dev-only: axe-core for the accessibility suite
npm test             # 97 unit tests
npm run train        # train the pooled ML model on real data (needs Alpaca keys)
npm run test:ui      # all 14 Playwright suites, against a temporary server that stops when they finish
npm run test:ui -- ui_mobile   # just the suites whose name matches
npm run bench        # every strategy on 10 years of SPY (real prices with Alpaca keys, otherwise demo)
```

The browser suites need Python with Playwright (`npm run test:ui` uses `uv` automatically if it's installed) and Chrome. Set `CHROME` to Chrome's path if it isn't `/usr/bin/google-chrome`; on Windows that's `$env:CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"`. Tests always run on demo data, even if you have a `.env` with real keys.

| Suite | What it proves |
| --- | --- |
| `npm test` | Parser, paper engine and risk rules, gap fills, Replay, every strategy has no look-ahead, deterministic demo data on the NYSE calendar, holidays, alerts, analytics, the counsel's factors, plan and sizing, the ML model (no look-ahead, AUC, pooled time-split training), saved-state migration, chart summaries, request cache, worker jobs, the server's file allow-list and headers, ASK limits |
| `ui_check`, `ui_replay`, `ui_bt`, `ui_extras`, `ui_polish`, `ui_features` | The core flows from beta 0.7 still work |
| `ui_a11y` | Zero serious or critical axe findings, every screen, both themes |
| `ui_keyboard` | Keyboard only: place a trade, step a replay, pass a quiz, use alerts |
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
     │                                                 /api/market       bars · snapshots · news · movers
 main.js ── ui/ (DOM)                                  /api/fundamentals SEC EDGAR annual facts
     │       shell · views · panels/* · charts         /api/ask          Claude, grounded in the counsel's quant read, capped
     │       alerts · analytics · keyboard · tour      /api/status       which sources are on (names only)
     │       lazy: replay · strategy-lab · counsel             │
     │                         │                                 ├── Alpaca (IEX)   or deterministic demo data
     │                         └── backtest.worker.js            ├── SEC EDGAR
     │                                                           └── Upstash Redis (optional ASK counters)
     └── pure modules (no DOM, unit-tested, shared with Node)
         core · strategies · counsel · schema · calendar · alerts
         analytics · chartinfo · themes · scenarios · fetchcache
 storage: localStorage (state, alerts, theme, tour) · IndexedDB (cached price history)
```

## Files

- `index.html`, `styles.css`, `boot.js`, `main.js`: the page, its styles, the pre-paint theme script and the one entry module
- `ui/`: everything that touches the DOM
- Pure modules (no DOM, unit-tested, also importable from Node):
  - `core.js`: command parser, paper-trading engine, risk checks, Replay engine, indicators, glossary
  - `strategies.js`: the backtester, 19 strategies and the custom rule builder; `backtest.worker.js` runs it off the main thread
  - `counsel.js`: the trading counsel's factors, strategy poll, stance and sized trade plan
  - `learn.js`: features, logistic regression, walk-forward predictions, scorecards and pooled training; `model.js`: the trained pooled model (written by `scripts/train.mjs`)
  - `analytics.js`: equity snapshots, portfolio stats, R-multiples, sector exposure
  - `calendar.js`: the NYSE calendar for any year; `alerts.js`: alert rules and migration
  - `schema.js`: saved-state migrations (beta 0.7 data always loads); `chartinfo.js`: chart text summaries
  - `fetchcache.js`: request cache with de-duplication; `themes.js`, `scenarios.js`
- `api/`: the four API routes and shared helpers (`_lib.js`)
- `vendor/`: self-hosted chart library and fonts, with their licences
- `server.js`: the production server; `test/`: unit tests, the dev server and the browser suites
- `DECISIONS.md`: every judgement call made while building beta 0.8

Educational beta with simulated paper money. Not investment advice.

