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
- **Strategy Lab (`BT`, "backtest"):** test 16 classic techniques (golden cross, EMA cross, MACD, Connors RSI-2, Double 7s, RSI 30/70, Williams %R, Turtle breakout, 52-week high, Keltner, ADX, Ichimoku, Bollinger mean reversion, 12-month momentum, Faber timing, buy-and-hold) or build your own rule. Signals at the close, fills at the next open, costs and optional stop-loss included. Shows an in-sample vs out-of-sample check, a 10-stock robustness test, and a candle-by-candle playback that explains every trade. Backtests run in a Web Worker, so even a 14-year test never freezes the page.
- **Phones (under 800px):** Simple mode is one column with the stock card first; Terminal becomes a swipeable stack of full-width panels with position dots; the order ticket opens as a bottom sheet; badges and display toggles move into a header menu; every tap target is at least 44px; the status bar shows only the market session; nothing scrolls sideways.
- **Accessibility (WCAG 2.2 AA):** zero serious or critical axe-core findings on every mode, modal and popover in both themes. Every colour token clears 4.5:1 for text and 3:1 for field borders; every percentage and P&L shows a `+` or `−` sign, not colour alone. There's a skip link, visible 2px focus rings, full keyboard paths (order ticket, Replay, Strategy Lab, quizzes, drills, alerts, rows and tiles), Explain tooltips on focus, and every chart has a text summary plus a "Show data table" toggle.
- **Fast and locked down:** Lighthouse mobile performance 92–93 (was 80). Replay, Strategy Lab, the Academy and Drills load on first use; price history is cached in IndexedDB; fonts and the chart library are self-hosted; a strict Content-Security-Policy allows nothing but this site.

## Run it

Compass needs Node 22 or newer and nothing else: no build step and no runtime dependencies.

```bash
npm start            # http://localhost:3000  (set PORT to change it)
```

`server.js` serves the app and the `/api/*` routes with security headers (CSP, no framing, nosniff), gzip and caching. It serves only public app files, never `.env`, server code or tests. It runs on any host that can run a Node process: a small VPS, Render, Railway, Fly.io, or a computer at home.

With no keys set, Compass runs in **demo mode**: simulated, clearly labelled prices that follow the real NYSE calendar, plus real SEC financials.

## Switch on real data and ASK

Set these as environment variables on the server, then restart it. Keys stay on the server; the browser never sees them, and `/api/status` only reports which sources are on.

| Variable | Where to get it | Needed for |
| --- | --- | --- |
| `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY` | Free account at alpaca.markets → Paper trading → API keys | Real prices, news and movers (IEX feed) |
| `SEC_USER_AGENT` | Your name and email, e.g. `Jane Doe jane@example.com` (the SEC requires a contact) | Company financials (recommended) |
| `ANTHROPIC_API_KEY` | console.anthropic.com → API keys. Set a monthly spend limit there. | ASK, the AI analyst |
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
npm test             # 81 unit tests
node test/devserver.js 3123 &
for t in test/ui_*.py; do python3 "$t" http://localhost:3123 /tmp; done   # 15 Playwright suites
```

On Windows (PowerShell) with uv: set `$env:CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"`, then run `foreach ($t in Get-ChildItem test\ui_*.py) { uv run --with playwright python $t.FullName http://localhost:3123 $env:TEMP }`. The suites read the Chrome path from `CHROME` (default `/usr/bin/google-chrome`).

| Suite | What it proves |
| --- | --- |
| `npm test` | Parser, paper engine and risk rules, gap fills, Replay, every strategy has no look-ahead, deterministic demo data on the NYSE calendar, holidays, alerts, analytics, practice detection, saved-state migration, chart summaries, request cache, worker jobs, the server's file allow-list and headers, ASK limits |
| `ui_check`, `ui_replay`, `ui_bt`, `ui_extras`, `ui_training`, `ui_polish`, `ui_features` | The core flows from beta 0.7 still work |
| `ui_practice` | A finished COVID replay ticks Academy week 9 by itself |
| `ui_a11y` | Zero serious or critical axe findings, every screen, both themes |
| `ui_keyboard` | Keyboard only: place a trade, step a replay, pass a quiz, use alerts |
| `ui_alerts` | v1 alerts migrate; row buttons; dashed chart lines; percent alerts |
| `ui_analytics` | Analytics with zero, one and many daily snapshots, both themes |
| `ui_mobile` | 390×844 touch: every mode, Replay and the ticket; no sideways scroll; 44px targets |
| `ui_perf` | Big tools load on demand; no long task during a 14-year backtest or the 10-stock test |
| `ui_shots` | Every screen in both themes with real charts and the CSP on; fails on any console error or CSP violation |

## How it fits together

```
 browser                                              server.js (Node 22, any host)
 ───────                                              ──────────────────────────────
 index.html ─ boot.js (theme before paint)            static files (allow-list, gzip, ETag, CSP)
     │                                                 /api/market       bars · snapshots · news · movers
 main.js ── ui/ (DOM)                                  /api/fundamentals SEC EDGAR annual facts
     │       shell · views · panels/* · charts         /api/ask          Claude, grounded in market data, capped
     │       alerts · analytics · keyboard · tour      /api/status       which sources are on (names only)
     │       lazy: replay · strategy-lab · learn · drills        │
     │                         │                                 ├── Alpaca (IEX)   or deterministic demo data
     │                         └── backtest.worker.js            ├── SEC EDGAR
     │                                                           └── Upstash Redis (optional ASK counters)
     └── pure modules (no DOM, unit-tested, shared with Node)
         core · strategies · training · practice · schema · calendar · alerts
         analytics · chartinfo · themes · scenarios · fetchcache
 storage: localStorage (state, alerts, theme, tour) · IndexedDB (cached price history)
```

## Files

- `index.html`, `styles.css`, `boot.js`, `main.js`: the page, its styles, the pre-paint theme script and the one entry module
- `ui/`: everything that touches the DOM
- Pure modules (no DOM, unit-tested, also importable from Node):
  - `core.js`: command parser, paper-trading engine, risk checks, Replay engine, indicators, glossary
  - `strategies.js`: the backtester, 16 strategies and the custom rule builder; `backtest.worker.js` runs it off the main thread
  - `training.js`: the 12-week course, quizzes, XP and levels, drills; `practice.js`: automatic practice detection
  - `analytics.js`: equity snapshots, portfolio stats, R-multiples, sector exposure
  - `calendar.js`: the NYSE calendar for any year; `alerts.js`: alert rules and migration
  - `schema.js`: saved-state migrations (beta 0.7 data always loads); `chartinfo.js`: chart text summaries
  - `fetchcache.js`: request cache with de-duplication; `themes.js`, `scenarios.js`
- `api/`: the four API routes and shared helpers (`_lib.js`)
- `vendor/`: self-hosted chart library and fonts, with their licences
- `server.js`: the production server; `test/`: unit tests, the dev server and the browser suites
- `DECISIONS.md`: every judgement call made while building beta 0.8

Educational beta with simulated paper money. Not investment advice.

