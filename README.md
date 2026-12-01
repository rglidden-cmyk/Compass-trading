# Compass Terminal (free beta)

A Bloomberg-style trading console for beginners, with TradingView-style charts, Robinhood-simple paper trading, and a teacher on every screen. Paper money only.

## What's in the beta

- **Three modes:** Simple, Chart and Terminal (Alt+1/2/3).
- **Command line:** codes (`AAPL GP`), plain English (`tesla news`), trades (`buy 5 msft`) or questions (`why is nvda down?`).
- **17 panels:** GP, GIP, DES, FA, N, TOP, WEI, SECT, MOST, W, TRADE, PORT, JRNL, RISK, LEARN, HELP, ASK.
- **Explain:** hover any dotted word for a definition, or press `?` for a 30-second lesson.
- **Paper trading:** $100,000 of paper money, market/limit/stop orders, risk checks (position size, daily loss lock, cool-off) and an auto-journal with stats. Stored in each user's browser.
- **Replay (`REPLAY`, "practice"):** pick a past date (or a random one), see only what traders saw then, and step forward candle by candle while trading a separate practice account. Daily candles over up to 10 years, or one past day in 5-minute candles. Mystery mode hides the stock, dates and price level. Every session is scored against buy-and-hold with coaching notes. Nine famous scenarios (Feb 2018 volatility shock, Q4 2018, COVID crash, GameStop squeeze, 2022 bear market, 2023 bank crisis, 2023 AI boom, Aug 2024 sell-off, April 2025 tariff shock) load with one click; they need Alpaca keys to show real prices.
- **Academy (`LEARN`):** the full 12-week course. Each week has a short lesson, a 3-question quiz with explanations, and a practice task that opens the right tool (a Replay scenario, a Strategy Lab strategy, a drill). Quizzes and practice earn XP; six levels from Rookie to Master; progress is saved in the browser and survives a paper-account reset.
- **Skill drills (`DRILL`):** position sizing, trend reading on hidden-price mystery charts, and expectancy, plus a position-size calculator that opens the order ticket with the computed size.
- **Strategy Lab (`BT`, "backtest"):** test 16 classic techniques (golden cross, EMA cross, MACD, Connors RSI-2, Double 7s, RSI 30/70, Williams %R, Turtle breakout, 52-week high, Keltner, ADX, Ichimoku, Bollinger mean reversion, 12-month momentum, Faber timing, buy-and-hold) or build your own rule. Signals at the close, fills at the next open, costs and optional stop-loss included. Shows an in-sample vs out-of-sample check, a 10-stock robustness test, and a candle-by-candle playback that explains every trade.

## Free stack

| Part | Service | Cost |
| --- | --- | --- |
| Hosting + API functions | Vercel Hobby | Free |
| Charts | TradingView Lightweight Charts (open source, loaded from unpkg) | Free |
| Prices, news, movers | Alpaca market data (free account, IEX feed) | Free |
| Company financials | SEC EDGAR company facts API | Free |
| ASK (AI analyst) | Claude API, Haiku model, capped per user | Pay as you go, about $20–$100/month for a few hundred users |

With no keys set, the app runs in **demo mode** with simulated prices (clearly labeled), plus real SEC financials.

## Switch on real data and ASK

In Vercel, open the project, then **Settings → Environment Variables**, add these, then redeploy:

| Variable | Where to get it | Required |
| --- | --- | --- |
| `ALPACA_KEY_ID` | Free account at alpaca.markets → Paper trading → API keys | For real prices and news |
| `ALPACA_SECRET_KEY` | Same page | For real prices and news |
| `SEC_USER_AGENT` | Your name and email, e.g. `Jane Doe jane@example.com` (the SEC requires a contact) | Recommended |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys. Set a monthly spend limit there. | For ASK |
| `ASK_DAILY_LIMIT` | Questions per person per day (default 10) | Optional |
| `ASK_GLOBAL_DAILY_LIMIT` | Total questions per day across everyone (default 500) | Optional |
| `ASK_MODEL` | Default `claude-haiku-5-5` | Optional |

Keys stay on the server; the browser never sees them.

## Before inviting users

- Read Alpaca's market data terms about displaying data to other people, and Vercel's Hobby plan terms (non-commercial use).
- Keep the beta invite-only and free.
- The ASK limit counter is best-effort per server instance. Add a shared store (for example Upstash Redis) if usage grows.

## Run locally and test

```bash
node test/devserver.js 3000      # http://localhost:3000 (demo mode unless keys are exported)
npm test                         # 39 unit tests: parser, paper engine, risk rules, replay, backtester (incl. no-lookahead), API
python3 test/ui_check.py http://localhost:3000 /tmp   # browser tests (need Playwright + Chrome)
python3 test/ui_replay.py http://localhost:3000 /tmp
python3 test/ui_training.py http://localhost:3000 /tmp
python3 test/ui_bt.py http://localhost:3000 /tmp
```

## Files

- `index.html`, `styles.css`, `app.js`: the app (no build step)
- `core.js`: command parser, paper-trading engine, risk checks, replay engine, indicators, glossary (shared with tests)
- `strategies.js`: Strategy Lab backtester and the 16 classic strategies plus custom rules (with ATR, ADX and Ichimoku helpers)
- `training.js`: academy content, quiz grading, XP and levels, drill generators (shared with tests)
- `extras.js`: famous Replay scenarios and friendly Strategy Lab labels
- `api/market.js`, `api/fundamentals.js`, `api/ask.js`, `api/status.js`: Vercel serverless functions
- `test/`: unit tests, a local dev server and the browser test

Educational beta. Not investment advice.
