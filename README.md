# Compass Terminal (free beta)

A Bloomberg-style trading console for beginners, with TradingView-style charts, Robinhood-simple paper trading, and a teacher on every screen. Paper money only.

## What's in the beta

- **Three modes:** Simple, Chart and Terminal (Alt+1/2/3).
- **Command line:** codes (`AAPL GP`), plain English (`tesla news`), trades (`buy 5 msft`) or questions (`why is nvda down?`).
- **17 panels:** GP, GIP, DES, FA, N, TOP, WEI, SECT, MOST, W, TRADE, PORT, JRNL, RISK, LEARN, HELP, ASK.
- **Explain:** hover any dotted word for a definition, or press `?` for a 30-second lesson.
- **Paper trading:** $100,000 of paper money, market/limit/stop orders, risk checks (position size, daily loss lock, cool-off) and an auto-journal with stats. Stored in each user's browser.
- **Replay (`REPLAY`, "practice"):** pick a past date (or a random one), see only what traders saw then, and step forward candle by candle while trading a separate practice account. Daily candles over up to 10 years, or one past day in 5-minute candles. Mystery mode hides the stock, dates and price level. Every session is scored against buy-and-hold with coaching notes. Nine famous scenarios (Feb 2018 volatility shock, Q4 2018, COVID crash, GameStop squeeze, 2022 bear market, 2023 bank crisis, 2023 AI boom, Aug 2024 sell-off, April 2025 tariff shock) load with one click; they need Alpaca keys to show real prices. Replay knows the NYSE calendar for any year: random dates are always trading days, early-close days end at 1:00 pm ET, and picking a holiday names it and offers the next open day.
- **Academy (`LEARN`):** the full 12-week course. Each week has a short lesson, a 3-question quiz with explanations, and a practice task that opens the right tool (a Replay scenario, a Strategy Lab strategy, a drill). Practice ticks itself when you actually do it: placing a market, a limit and a stop order (week 1), viewing a chart in 3 ranges (week 2), 8 of the last 10 right in the linked drill (weeks 3, 4, 10, 11), running the linked backtest (weeks 5–7; week 7 also needs Test on 10 stocks), 3 trades with journal notes (week 8), or finishing the linked scenario replay (weeks 9, 12). "Mark done manually" stays as a fallback. Quizzes and practice earn XP; six levels from Rookie to Master; progress is saved in the browser and survives a paper-account reset.
- **Portfolio analytics (`PORT` and Simple mode):** a daily equity snapshot drawn as a curve against SPY (both starting at 100), sector exposure bars, and six stats with Explain tooltips: total return, worst drop, best and worst day, win rate, and expectancy in R (from your stop distances when you set them).
- **Price alerts (bell, or "Set alert" on any watchlist row and stock page):** a price level, or a percent move from yesterday's close (up, down or either way). Active levels show as dashed lines on the chart. Alerts fire once, or re-arm daily if you tick the box. Checked every 30 seconds while Compass is open, with an on-screen notice and an optional desktop notification.
- **Skill drills (`DRILL`):** position sizing, trend reading on hidden-price mystery charts, and expectancy, plus a position-size calculator that opens the order ticket with the computed size.
- **Strategy Lab (`BT`, "backtest"):** test 16 classic techniques (golden cross, EMA cross, MACD, Connors RSI-2, Double 7s, RSI 30/70, Williams %R, Turtle breakout, 52-week high, Keltner, ADX, Ichimoku, Bollinger mean reversion, 12-month momentum, Faber timing, buy-and-hold) or build your own rule. Signals at the close, fills at the next open, costs and optional stop-loss included. Shows an in-sample vs out-of-sample check, a 10-stock robustness test, and a candle-by-candle playback that explains every trade.

- **Phones (under 800px):** Simple mode is one column with the stock card first; Terminal becomes a swipeable stack of full-width panels with position dots; the order ticket opens as a bottom sheet; badges and display toggles move into a header menu; every tap target is at least 44px; the status bar shows only the market session; nothing scrolls sideways.
- **Accessibility (WCAG 2.2 AA):** zero serious or critical axe-core findings on every mode, modal and popover in both themes. Every colour token clears 4.5:1 for text and 3:1 for field borders; every percentage and P&L shows a `+` or `−` sign, not colour alone. There's a skip link, visible 2px focus rings, full keyboard paths (order ticket, Replay, Strategy Lab, quizzes, drills, alerts, rows and tiles), Explain tooltips on focus, and every chart has a text summary plus a "Show data table" toggle.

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
npm install                      # dev-only: axe-core for the accessibility suite (the app itself has no dependencies)
npm test                         # unit tests: parser, paper engine, risk rules, replay, backtester (incl. no-lookahead), practice detection, state migration, chart summaries, API
# Browser tests (Playwright + Chrome). Set CHROME to your Chrome path if it isn't /usr/bin/google-chrome.
for t in test/ui_*.py; do python3 "$t" http://localhost:3000 /tmp; done
# Windows (PowerShell), with uv:  $env:CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
#   foreach ($t in Get-ChildItem test\ui_*.py) { uv run --with playwright python $t.FullName http://localhost:3000 $env:TEMP }
```

## Files

- `index.html`, `styles.css`, `main.js`: the app shell and its single entry module (no build step)
- `ui/`: all DOM code: shell, state, panels, Replay, Strategy Lab, Academy, drills, alerts, theme, tour, practice tracking
- Pure modules (no DOM, unit-tested):
  - `core.js`: command parser, paper-trading engine, risk checks, replay engine, indicators, glossary
  - `strategies.js`: Strategy Lab backtester and the 16 classic strategies plus custom rules (with ATR, ADX and Ichimoku helpers)
  - `training.js`: academy content, quiz grading, XP and levels, drill generators
  - `practice.js`: the practice-events reducer and each week's automatic practice rule
  - `schema.js`: saved-state migrations (beta 0.7 data always loads)
  - `calendar.js`, `alerts.js`, `themes.js`, `scenarios.js`: NYSE calendar, alert rules, chart themes, famous Replay scenarios
- `api/market.js`, `api/fundamentals.js`, `api/ask.js`, `api/status.js`: Vercel serverless functions
- `test/`: unit tests, a local dev server and the Playwright browser suites

Educational beta. Not investment advice.
