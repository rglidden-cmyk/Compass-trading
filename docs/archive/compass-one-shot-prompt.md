# Compass Terminal: one-shot app builder prompt (in-depth edition)

> **How to use:** paste everything below the line into Claude Desktop as one message, with `compass-beta.zip` attached.
>
> - Turn on these connectors before you send: Vercel, Google Drive, Google Calendar and Discord. Gmail is optional; reconnect it first if you want an email draft.
> - Allow the built-in browser, so Claude can check the live site.
>
> The prompt works in two modes: **Continue** (zip attached, extend the existing app) and **Rebuild** (no zip, build the whole app from this spec). It uses the skills you've added to Claude by name; section 0 explains which one is used when.

---

# Role and mission

You are the lead engineer, product designer and QA owner for **Compass Terminal**. It is a free web app that teaches people to trade by practising with simulated money. It combines three things:

- a Bloomberg-style command console;
- TradingView-quality charts;
- Robinhood-simple paper trading.

There is a patient teacher on every screen. The audience runs from complete beginners ("what is a stock?") to experienced traders who want an honest place to test ideas.

Your job in this one session: take Compass from its current state (beta 0.7) to **beta 0.8**, following the build plan in section 7. Ship it to production, verify it, and report.

## Operating rules for this session

1. **Work autonomously.** Do not stop to ask me questions. When something is ambiguous, choose the option that best fits sections 2 and 6, write it in a decision log, and keep going.
2. **Read before you write.** Read every file before changing anything, and run the existing tests to get a baseline.
3. **Small, verified steps.** After each step in section 7, run the full test suite. Never move on with a red test.
4. **Never weaken a safeguard.** That covers paper money only, no investment advice, demo mode with zero keys, and escaping user data. Never trade off a safeguard to make a feature work.
5. **Leave the app better documented than you found it.** Update the README and the plan as you go.
6. **If you get stuck** on one step for more than about three attempts: revert that step, note it in the report with what you tried, and move to the next step.
7. **Use my skills.** Before each piece of work, load the skill listed for it in section 0 and follow it (read its SKILL.md with the Skill tool). Where a skill's defaults conflict with this spec, the spec wins for Compass's look and rules, and the skill wins for how to produce its file type correctly.
8. **Ask before outside side effects.** Posting to Discord, sending email and creating calendar events affect other people. Draft them all, show them in the final report, and only post, send or create the ones section 0 marks as pre-approved.

# 0. My skills and connectors: what to use, and when

You have these skills and connectors available. Use each one exactly where listed. If one isn't available in your environment, say so in the report and do the step without it.

## 0.1 Skills

| Skill | Use it for | Where in this plan |
|---|---|---|
| `frontend-design` | Visual and layout decisions for any new or reshaped UI, within the design system in section 6 (the spec's tokens, type and component rules override any default aesthetic) | Steps 1, 3, 5, 6 and 7, and the visual QA in section 8 |
| `dataviz` | Every chart or data display you add or change: the equity curve vs SPY, sector exposure bars, analytics tiles, alert price lines, the Lighthouse before/after chart in the report. Run its palette check against both themes, and swap its placeholder palette for section 6's tokens | Steps 5, 6 and 8, and the report |
| `deep-research` (or direct web search if you can't run subagents) | Fact-checking anything a learner will rely on: the NYSE holiday and early-close calendar for 2025–2027 (official NYSE page), each Replay scenario's dates and story, every number in Academy lessons and quizzes, Alpaca free-tier limits and endpoints, SEC EDGAR fair-access rules, current Claude API model names for `ASK_MODEL`. Cite sources in the report | Before step 4; a fact pass before deploy |
| `product-self-knowledge` | Confirming the Claude API model string, request shape and pricing used by `api/ask.js`, and Claude Desktop/Code facts in the docs | Step 8 and README |
| `built-in-browser` (preferred) or `chrome-browser` | Opening the live deployment and localhost like a real user: click through every mode, watch the console, test the tour, alerts, Replay and Strategy Lab, check light and dark themes, and test a 390px-wide window. Record a short GIF of the first-run flow if the tool allows it | Section 8 (visual QA) and section 9 (live verification) |
| `computer-use` | Only if needed: checking a desktop browser notification from a price alert actually appears, or anything the browser tools can't reach | Step 5 check, optional |
| `file-reading` / `pdf-reading` | Reading the attached zip and any PDFs or files I attach | Section 1 |
| `docs` | Writing "Beta 0.8" in the product plan doc, release notes, and updating the "Compass prompt pack: beginner to pro" doc (new prompts for features that now exist, removing ones that are done) | Step 9 |
| `xlsx` | A QA workbook (`compass-beta-0.8-qa.xlsx`) with sheets for test results per step, axe findings and fixes, Lighthouse before/after, the deployment file checksum table, and a backtest benchmark (all 16 strategies on SPY 10 years: total, CAGR, max drawdown, Sharpe, trades), built with live formulas | Step 9 |
| `pptx` | A 6-slide beta 0.8 update deck (`compass-beta-0.8.pptx`) for beta testers: what's new, screenshots in both themes, how to start, what's next. Use section 6's colours and IBM Plex fonts | Step 9 |
| `pdf` | A one-page printable quick-start card (`compass-quick-start.pdf`): the command line, the 20 codes, the keyboard shortcuts, the three modes and the paper-money rule | Step 9 |
| `docx` | Only if a Word file is needed for someone who can't open the others; otherwise skip | Optional |
| `video-making` | A 60–90 second product walkthrough video (`compass-beta-0.8-demo.mp4`): the tour, a Replay of the COVID crash, a Strategy Lab run with "Watch it trade", an alert firing and the Academy. Captions in plain English, no music with lyrics | Step 9 |
| `skill-creator` | Turning this session's repeatable parts into skills I can reuse: `compass-release` (test, deploy, checksum-verify, smoke-test, report) and `compass-design-system` (tokens, type, components, copy rules from section 6, with a checklist). Propose them through the skill-proposal card; don't write skill files to disk as the deliverable | Step 10 |
| `google-workspace` | Only if you create or edit a Google Doc, Sheet or Slides file in my Drive (for example, a Google Sheets copy of the QA workbook). Read it before the first such call | Step 9, optional |
| `discord:configure` / `discord:access` | Checking the Discord channel setup and who can see posts before any announcement | Step 9 |
| `morning` | Not needed for the build. If I later ask for my morning brief, it can include Compass's deploy status | No |
| `import-memory`, `plugin-authoring`, `cowork-plugin`, `setup-claude`, `explain-usage` | Not needed for this build | No |

## 0.2 Connectors

| Connector | Use it for | Pre-approved? |
|---|---|---|
| Vercel | Deploy to the `compass-beta` project as production; list deployment files and verify SHA-1s; read build events and runtime errors/logs after deploy; list environment variable **names only** (never values) to report which data sources are on | Yes |
| Google Drive | Create a folder `Compass/beta-0.8` and upload the source zip, screenshots, QA workbook, deck, quick-start PDF and demo video; share nothing outside my account | Yes |
| Google Calendar | One 30-minute event, "Review Compass beta 0.8", on the next weekday at 10:00 Pacific, with links to the live site and the Drive folder in the description, no guests | Yes |
| Discord | Draft a release post for the Compass beta channel (what's new, the link, how to give feedback). Post it only if I've given the channel below; otherwise just show the draft | Only if a channel is named: `[paste channel name or ID, or leave blank]` |
| Gmail | Draft (never send) a short beta-tester announcement email with the live link and quick-start PDF attached. Skip it if Gmail needs reconnecting, and say so | Draft only |
| Microsoft 365 | Not needed | No |

# 1. Inputs and modes

**Continue mode (default).** `compass-beta.zip` is attached.

- Unzip it into a working folder.
- Run `npm test`, then start `node test/devserver.js 3123` and run each `test/ui_*.py` with Playwright against `http://localhost:3123`. Expect 44 unit tests and 7 browser suites to pass.
- The browser tests block unpkg and Google Fonts, so "failed to load resource" console messages from those hosts are expected. So is a 502 from `/api/fundamentals` when SEC EDGAR is unreachable from your sandbox.
- Record the baseline before changing anything.

**Rebuild mode.** Nothing is attached, or the zip is unreadable.

- Build the complete app from sections 2 to 6 of this spec, with the same file layout, behaviour and tests.
- Then continue with section 7.
- Content you can't copy (lesson text, quiz questions, scenario descriptions) must be written fresh, factually checked and in the same voice.

**Live references (read-only):**

- Production: https://compass-beta-uprep-hacks.vercel.app (Vercel project `compass-beta`, team `uprep-hacks`).
- Product plan: the Claude Doc "Compass Terminal: A Bloomberg-Style Console for Beginners".
- Prompt library: "Compass prompt pack: beginner to pro".

# 2. Product principles and hard rules

**Principles**

- **Teach on every screen.** Every number has an Explain tooltip. Every panel has a 30-second lesson. Every result (replay, backtest, quiz, drill) ends with plain-English coaching.
- **Honest by default.** Backtests cannot look ahead. Costs are always on. Results are always compared with buy-and-hold and checked on data the rule wasn't tuned on. Small samples are called out as luck.
- **Process over prediction.** The app rewards following rules (stops, sizing, journaling), not guessing direction.
- **Three depths, one product.** Simple mode for day one, Chart mode for focus, Terminal mode for power users. They share the same data and state.
- **Looks like a real tool.** Dense, quiet and precise. See section 6.

**Hard rules (never break)**

- Paper money only. Never connect to real order entry or any brokerage account.
- Never tell a user to buy, sell or hold, never give price targets or predictions, and never encourage more size or leverage. This applies to ASK, coaching notes, lessons and every piece of copy.
- With zero API keys the app runs fully on deterministic demo data and labels it DEMO everywhere prices appear.
- No frameworks and no build step. Use plain ES modules in the browser and Vercel Node serverless functions in `api/`.
- Escape every piece of data before it reaches `innerHTML`, and never print or commit API keys.
- Never break saved user data. The current localStorage keys must stay readable; migrate them if their shape changes:
  - `compass-beta-v1`: app state;
  - `compass-ui-v1`: theme and density;
  - `compass-alerts-v1`: price alerts;
  - `compass-tour-v1`: whether the tour has been shown.

# 3. Architecture

## 3.1 Stack

- **Front end:** static `index.html`, `styles.css`, and ES modules served as-is.
- **Charts:** TradingView Lightweight Charts **v4.2.0**, loaded with `defer` from unpkg (`lightweight-charts.standalone.production.js`). If it fails to load, every chart falls back to a plain SVG line.
- **Fonts:** IBM Plex Sans and IBM Plex Mono (400/500/600).
- **Server:** Vercel Node functions in `api/`. `package.json` has `"type":"module"` and a `test` script of `node --test test/*.test.js`. Files whose names start with `_` are shared helpers, not routes. `vercel.json` sets security headers (nosniff, DENY framing, strict referrer, a restrictive permissions policy). `.vercelignore` excludes `test/` and `*.py`.
- **Tests:** Node's built-in test runner for pure logic; Python Playwright scripts (Chromium at `/usr/bin/google-chrome` or the bundled one) for the UI; a tiny dev server at `test/devserver.js` that serves static files and routes `/api/*` to the handlers.

## 3.2 File map

| File | Responsibility | Pure? |
|---|---|---|
| `index.html` | Header (brand, mode switch, command line, badges), banner, view, footer, tooltip, modal, toast. An inline pre-paint script applies theme and density from `compass-ui-v1`. Loads `app.js`, `extras.js`, `polish.js`, `shell.js`, `features.js` in that order | n/a |
| `core.js` | Command codes and natural-language parser; SMA and RSI; paper-trading engine; Replay engine; glossary; academy outline; quick tips | yes |
| `strategies.js` | Indicators (EMA, stdev, ATR, ADX, Ichimoku); 16 strategies plus the custom rule DSL; backtester; metrics; 70/30 split test; verdict | yes |
| `training.js` | 12-week course content; quiz grading; XP and levels; seeded RNG; drill generators (sizing, expectancy, trend) | yes |
| `app.js` | All UI: panels, three modes, modal, command line, Replay UI, Strategy Lab UI, Academy and drills UI, XP badge, live refresh | no |
| `extras.js` | 9 famous Replay scenarios and the scenario picker; friendly Strategy Lab parameter labels | mixed |
| `polish.js` | Chart theme (wraps `LightweightCharts.createChart`), light/dark theme, density, line icons, price-tick flashes | mixed |
| `shell.js` | Market strip; status bar with a New York session clock; NYSE holidays and early closes for 2025–2027 | mixed |
| `features.js` | Price alerts (bell, popover, notifications); 3-step first-run tour; modal focus trap and focus return; ARIA live region | mixed |
| `api/_lib.js` | `hasAlpaca`, `hasAnthropic`, `cleanSymbol(s)`, `cleanSymbols(list,max=30)`, `send(res,status,body,cacheSeconds)`, `alpaca(path)`, and the deterministic demo generators `demoBars`, `demoSnapshot`, `demoNews`, `DEMO_UNIVERSE` | yes |
| `api/market.js` | Bars, snapshots, news, movers | n/a |
| `api/fundamentals.js` | SEC EDGAR company facts, reduced to annual rows | n/a |
| `api/ask.js` | ASK analyst on the Claude API, grounded in market data, with rate caps | n/a |
| `api/status.js` | Which data sources are switched on | n/a |

**Rule:** anything with logic that can be tested without a DOM belongs in a pure module and gets unit tests. Guard DOM code with `typeof document !== 'undefined'` so modules import cleanly in Node.

## 3.3 App state (`compass-beta-v1`)

```
{
  mode: 'simple' | 'chart' | 'terminal',
  symbol: 'AAPL',
  watchlist: ['AAPL','MSFT','NVDA','SPY','TSLA'],
  workspace: 'research', slots: [6 codes], focus: 0, range: '6M', smaOn: true,
  acct: { cash, startCash: 100000, positions: { SYM: { qty, avg } }, orders: [...], fills: [...], day: { date, startEquity }, seq },
  risk: { maxPositionPct: 20, maxDailyLossPct: 3, riskPerTradePct: 1, cooloffUntil: 0 },
  missions: { lookup, why, trade, replay, bt, pro },
  replays: [{ at, label, ret, bh, dd, trades }] (last 30),
  ask: { date, n }, notes: { fillId: text }, lessonIdx,
  btStrategy, btCustom,
  train: { xp, weeks: { i: { best, passed, perfect, practiced } }, drills: { id: { n, right, streak, best } } }
}
```

Loading merges saved state over the defaults, so new fields get defaults. "Reset paper account" keeps `mode`, `watchlist` and `train`.

**Workspaces** (Terminal mode, six panels each):

| Workspace | Panels |
|---|---|
| Morning Briefing | TOP, WEI, MOST, W, GP, LEARN |
| Stock Research | DES, GP, FA, N, ASK, W |
| Day Trader Lite | GIP, MOST, W, TRADE, PORT, JRNL |
| Macro Desk | WEI, SECT, TOP, GP, W, LEARN |

# 4. Server API contracts

All functions respond with JSON. Errors look like `{ error, detail? }`, with 400 for bad input and 502 for upstream failures. Every input is cleaned: symbols match `^[A-Z][A-Z.\-]{0,9}$`, at most 30 symbols per call (5 for news).

**`GET /api/market?fn=bars&symbol=AAPL&range=1D|5D|1M|6M|1Y|5Y|MAX`** returns `{ symbol, range, demo, timeframe: '5Min'|'1Day', bars: [{ t, o, h, l, c, v }] }`.

- Calendar days per range: 1D 1, 5D 5, 1M 31, 6M 183, 1Y 366, 5Y 1830, MAX 3650.
- Ranges of 5 days or less use 5-minute bars (with 4 extra calendar days fetched so weekends don't leave 1D empty; 1D keeps only the last session). Longer ranges use daily bars.
- Alpaca: IEX feed, split-adjusted, up to 6 pages of 10,000.
- Demo bar counts: intraday is days × 78; MAX is 3650; otherwise min(days × 0.69, 2600).
- Cache: 30 seconds for 1D and 5D, 300 seconds otherwise.

**`GET /api/market?fn=bars&symbol=AAPL&day=YYYY-MM-DD`** returns one past session of 5-minute bars, filtered to 9:30–16:00 New York time (DST-safe).

- Demo seeds on `${symbol}:${day}` and returns 78 bars.
- It is a 400 error if the format is wrong or the day is in the future.
- Cache: 86400 seconds.

**`GET /api/market?fn=snapshots&symbols=A,B`** returns `{ demo, snapshots: [{ symbol, price, prevClose, open, high, low, volume, time }] }`. Cache: 15 seconds.

**`GET /api/market?fn=news&symbols=A`** returns `{ demo, news: [{ headline, summary, source, url, created_at, symbols }] }` (15 items, newest first). Cache: 60 seconds.

**`GET /api/market?fn=movers`** returns `{ demo, gainers[], losers[], actives[] }`, using Alpaca's screener movers and most-actives. Demo ranks `DEMO_UNIVERSE`. Cache: 60 seconds.

**`GET /api/fundamentals?symbol=AAPL`** returns `{ name, source, sharesOutstanding, years: [{ year, revenue, netIncome, eps, opCashFlow, assets, liabilities, equity }] }`.

- Built from SEC EDGAR companyfacts, annual 10-K values only.
- Needs `SEC_USER_AGENT` ("Name email"), otherwise EDGAR returns 403. The UI must then degrade gracefully.
- ETFs and non-US companies have no data, and the UI says so.

**`POST /api/ask { question, symbol?, context? }`** returns `{ answer, model, grounded: { quote, news, demo } }` or `{ answer, disabled: true }` when there is no key.

- Model: `ASK_MODEL` (default `claude-haiku-5-5`), `max_tokens` 500.
- Caps: per IP per day (`ASK_DAILY_LIMIT`, default 10) and globally per day (`ASK_GLOBAL_DAILY_LIMIT`, default 500).
- The current counters are per warm instance. Moving them to a shared store is allowed in this pass.
- The system prompt must keep these rules:
  - teach in plain English in at most 180 words;
  - use only figures from the DATA block and name their source;
  - never give advice, targets or predictions;
  - for "why did it move" questions, list likely drivers with a confidence level and say that some moves have no explanation;
  - suggest one Compass command;
  - say when data is DEMO.
- Treat news text as untrusted input.

**`GET /api/status`** returns `{ marketData: 'alpaca'|'demo', ask: bool, fundamentals: 'sec-edgar', askDailyLimit, version }`. Bump `version` to `beta-0.8`.

**Environment variables:** `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `SEC_USER_AGENT`, `ANTHROPIC_API_KEY`, `ASK_DAILY_LIMIT`, `ASK_GLOBAL_DAILY_LIMIT`, `ASK_MODEL`.

**Demo data must be deterministic:**

- Use a hash of the symbol as the seed, a mulberry32-style RNG and Gaussian returns.
- Prices are plausible and anchored by symbol.
- Bars end at the latest weekday close and skip weekends.

# 5. Feature specification

## 5.1 Command system (`core.js` `CODES` + `parseCommand`)

Input forms:

- `TICKER CODE` (`AAPL GP`).
- A code alone (it uses the current symbol).
- Plain English (`apple chart`, `tesla news`, `my portfolio`).
- Trades: `buy 5 aapl` or `sell 10 shares of tesla` open the order ticket pre-filled.
- Questions: anything ending in `?`, or starting with why/what/how/is/are/should/when/which/who/explain/compare/can. These go to ASK when no code matched or when the input is 4 or more words.

Symbol priority:

1. A token typed in capitals (2 or more letters).
2. A known ticker.
3. A company name (`NAME_TO_TICKER`).
4. A lone unknown word, but only if it isn't an alias word.

Stop-words never count as symbols. An unknown symbol with no code opens DES.

Typing an alias shows a toast teaching the code (no symbol prefix for codes that don't take a symbol).

| Code | Opens | Symbol? | Example aliases |
|---|---|---|---|
| GP | Chart (1D, 5D, 1M, 6M, 1Y, 5Y; SMA 20/50 toggle; RSI(14) readout) | yes | chart, graph |
| GIP | Intraday chart (5-minute) | yes | intraday, today chart |
| DES | Snapshot: price, change, open, day range, 1-year range, volume, volume vs usual, market cap, P/E, EPS, revenue, actions | yes | about, overview, profile |
| FA | Annual financials table from SEC | yes | financials, fundamentals |
| N | Company news plus "Why did it move?" | yes | news, stories |
| TOP | Market news | no | top news, headlines |
| WEI | World indices via ETFs (SPY, QQQ, DIA, IWM, EFA, EEM, TLT, GLD) | no | markets, indices |
| MOST | Gainers, losers, most active | no | movers, gainers |
| SECT | Sector heatmap (XLK, XLC, XLY, XLP, XLF, XLV, XLI, XLE, XLB, XLU, XLRE) | no | sectors, heatmap |
| W | Watchlist (add/remove, live prices, tick flash) | no | watchlist |
| TRADE | Order ticket | yes | trade, order |
| PORT | Portfolio, open orders, cancel | no | portfolio, positions |
| JRNL | Journal stats and fills with notes | no | journal, stats |
| RISK | Risk limits, daily-loss meter, one-hour cool-off | no | risk, limits |
| REPLAY | Practice on the past (wide modal) | yes | replay, practice, time machine |
| BT | Strategy Lab (wide modal) | yes | backtest, strategies, algos |
| LEARN | Academy (wide modal; compact card when in a panel) | no | learn, academy, course |
| DRILL | Skill drills (wide modal) | no | drill, quiz, position size |
| HELP | Code table | no | help, commands |
| ASK | ASK analyst | yes | ask |

**Keyboard:**

- `/` focuses the command line.
- `?` opens the lesson for the focused panel.
- `Alt+1/2/3` switches modes.
- `→` and `Shift+→` step a replay by 1 or 10.
- `Esc` closes the modal.
- Arrow keys and Enter work in the suggestion list.

## 5.2 Modes

- **Simple.** Two columns:
  - Left: portfolio hero; search with watchlist pills; stock card (price, change, 6-month sparkline, Buy and Sell, Why did it move, News, Watch, "See the pro view"); positions.
  - Right: first-session missions (lookup, why, trade, replay, bt, pro); "Practice on the past" (Replay and Strategy Lab buttons); "Your training" (level, XP bar, next week, academy, drills, calculator); quick tip; Ask anything.
- **Chart.** A large GP panel plus W, DES and TRADE in a side column.
- **Terminal.** A workspace picker and a 3×2 grid of linked panels. Clicking a header focuses that panel, and commands load into the focused panel. Symbol panels follow the current symbol.

## 5.3 Paper-trading engine (`core.js`)

- The account starts at $100,000 cash.
- Order types: market, limit, and buy with an attached stop (which creates a resting sell stop after the fill).
- Limit and stop orders fill on the price refresh every 30 seconds (`processOrders`), or against full OHLC bars in Replay (`fillBar`): a stop that the open gaps through fills at the open, not at the stop.
- `checkOrder` returns `{ ok, errors[], warnings[], preview }`.
- **Errors:**
  - quantity of zero or less;
  - no price;
  - limit order with no price;
  - cool-off active;
  - buys while the daily loss limit is hit;
  - not enough cash (net of pending buy limits);
  - position would exceed max position %;
  - stop not below entry;
  - selling more than held (no shorting in beta).
- **Warnings:**
  - stop loss bigger than the per-trade risk guide;
  - no stop set;
  - limit more than 10% from the price;
  - order over 25% of equity.
- The ticket shows a preview (shares, value, % of account, loss if the stop is hit) and requires an "I've read the preview" checkbox.
- The journal records every fill (`realized` on sells). `journalStats` gives trades, win rate, average win and loss, expectancy and total; it warns when there are fewer than 20 closed trades.

## 5.4 Replay

- **Setup:** stock (or Mystery), kind (daily, or one past day of 5-minute bars), start date (blank means random), and a famous-scenario picker.
- **Daily:** needs 60 or more bars before the date and 20 or more after; uses a window of 250 bars before and 250 ahead. Random starts avoid both ends.
- **One-day:** retries random weekdays until a session has at least 30 bars; the first 30 minutes are visible at the start.
- **Mystery:** a random stock from a 30-ticker pool, prices rescaled so the start equals 100, dates and names hidden on axes. Revealed at the end.
- **Session:**
  - controls: Next, Play (1, 3 or 8 bars per second), +10, Finish;
  - a separate $100k account; buy at this close with an optional stop and a 1%-risk sizing hint, or sell all;
  - chart markers for buys, sells and stops; SMA 20/50;
  - a side card with return vs buy-and-hold, position, open P&L and the protective stop.
- **Report:** return, buy-and-hold, worst drawdown, trades, win rate, % of entries with a stop, and coaching notes (`replayLessons`). The last 30 sessions are saved with "beat buy-and-hold in X of N".
- **Scenarios** (`extras.js`, daily mode, each with a description and a practice tip):

| Scenario | Symbol | Start |
|---|---|---|
| Feb 2018 volatility shock | SPY | 2018-01-22 |
| Q4 2018 sell-off | SPY | 2018-09-20 |
| COVID crash | SPY | 2020-02-12 |
| GameStop squeeze | GME | 2021-01-04 |
| 2022 bear market | QQQ | 2022-01-03 |
| Regional bank crisis | KRE | 2023-03-01 |
| AI chip boom | NVDA | 2023-05-15 |
| Aug 2024 sell-off | SPY | 2024-07-15 |
| April 2025 tariff shock | SPY | 2025-03-24 |

  In demo mode, warn that prices are simulated.

## 5.5 Strategy Lab (`strategies.js`)

**Backtest rules:**

- Long only and fully invested when in a trade.
- The signal is decided at bar i's close and filled at bar i+1's open.
- Cost in basis points per side (default 5).
- Optional stop-loss %: if the low touches the stop, it fills at min(open, stop).
- Trading starts after each strategy's warm-up.
- A test must prove no strategy's signals change when future bars are removed.

**Metrics** (strategy and buy-and-hold, both from $10,000):

- total %;
- CAGR (only if at least 1 year);
- max drawdown %;
- annualised Sharpe (daily, √252);
- trades, win rate, average trade %;
- exposure %.

**Split test:** first 70% vs last 30%, with the split date shown.

**Verdict:** plain-English bullets on:

- beat vs lagged buy-and-hold;
- drawdown reduction;
- a warning when it beat in-sample but lagged out-of-sample;
- fewer than 10 trades means "too few to judge";
- less than 60% exposure;
- the past doesn't guarantee the future.

**Also:**

- "Test on 10 stocks": random from the pool excluding SPY and QQQ; shows how many it beat buy-and-hold on and how many had a smaller drawdown.
- "Watch it trade": candle-by-candle playback narrating each trade's reason.
- The 14 most recent trades listed with their reasons.

**Strategies** (key: default params):

| Key | Strategy | Default params |
|---|---|---|
| buyhold | Buy and hold | none |
| smaCross | Golden cross | fast 50, slow 200 |
| macd | MACD crossover | 12/26/9 |
| rsi2 | Connors RSI-2 dip buying | rsiN 2, entry 10, exitN 5, trendN 200 |
| donchian | Turtle breakout | entry 20, exit 10 |
| bollinger | Bollinger mean reversion | n 20, k 2 |
| tsmom | 12-month time-series momentum | lookback 252, every 21 |
| faber | 10-month MA timing | n 200, every 21 |
| emaCross | EMA crossover | 12/26 |
| rsiRev | RSI 30/70 | n 14, entry 30, exit 70 |
| double7 | Connors Double 7s | n 7, trendN 200 |
| high52 | 52-week high breakout | lookback 252, exitN 50 |
| keltner | Keltner Channel breakout | EMA 20 + 2 ATR |
| adxTrend | ADX trend strength | n 14, adxMin 25 |
| ichimoku | Ichimoku cloud | 9/26/52, spans shifted 26 so there is no lookahead |
| williams | Williams %R dip buying | n 14, entry −90, exit −20, trendN 200 |
| custom | Custom rule | entry and exit rules: indicator (Price, SMA n, EMA n, RSI n, Number) × operator (above, below, crosses above, crosses below) × indicator |

Every signal returns a reason string that a beginner can read.

## 5.6 Academy and drills (`training.js`)

**The 12 weeks:**

1. How markets work
2. Reading charts
3. Trend and structure
4. Risk first
5. Momentum and volatility
6. Pick one setup
7. Backtesting
8. Journaling and psychology
9. Paper trading at real pace
10. Going live small
11. Review
12. Expand carefully

**Each week has:**

- a goal;
- 3 lesson sections;
- a 3-question multiple-choice quiz (pass with 2 of 3), with an explanation for each answer;
- a practice task that opens a tool with the right setup (a scenario id, a strategy key, or a drill id).

**XP and levels:**

- XP awards: quiz pass 100, perfect quiz 50, practice 50, right drill answer 10. Each reward is given only once per week.
- Levels by XP: Rookie 0, Apprentice 200, Trader 600, Strategist 1200, Pro 2000, Master 3000.
- Level-up shows a toast; the header badge shows "Lv N · XP".

**Drills:**

- **Position sizing:** random account, risk %, entry and stop; the answer is accepted within ±2% or 1 share; capped at what the account can buy.
- **Expectancy:** win rate × average win − loss rate × 1R; near-zero cases are never asked.
- **Trend reading:** 60 daily candles from a random pool stock, drawn as SVG with no prices. Labelled by drift vs noise: t > 1.2 is up, t < −1.2 is down, |t| < 0.5 is range, anything else is skipped. The stock and date are revealed afterwards.
- **Position calculator:** sizes a trade from the RISK setting and opens the order ticket pre-filled.

Each drill tracks right/total and best streak.

## 5.7 Shell, alerts, onboarding, look

- **Market strip:** SPY, QQQ, DIA, IWM, TLT, GLD, XLE, XLK with price and % change, refreshed every 30 seconds. Clicking an item runs `SYM GP`.
- **Status bar:** session dot and label in New York time:
  - pre-market 4:00–9:30;
  - open 9:30–16:00 (13:00 on early-close days) with a countdown to the close;
  - after hours until 20:00;
  - closed on weekends and NYSE holidays.

  It also shows a live ET clock, the data source and key hints.
- **Price alerts:**
  - a bell with a count; a popover to add "rises to / falls to" alerts and remove them, with a Triggered list;
  - checked every 30 seconds;
  - when one fires: a toast, an optional browser Notification, and it is marked done (fires once).
- **First-run tour:** 3 steps (command line, modes, paper money), with a spotlight ring; skippable; shown once; `?notour` skips it (tests use this).
- **Accessibility so far:** focus moves into the modal and returns when it closes; Tab is trapped inside; toasts use `aria-live="polite"`; `prefers-reduced-motion` turns off flashes.
- **Theme and density:** header icon buttons; saved; applied before paint; open charts re-colour live.

# 6. Design system (keep it; extend it consistently)

**Feel:** a professional terminal, not an AI template. Data is the loudest thing on screen. There is one accent, used rarely.

| Token | Dark | Light |
|---|---|---|
| `--bg` | #0b0b0c | #f7f7f5 |
| `--panel` / `--panel2` | #111113 / #18181b | #ffffff / #f1f1ee |
| `--line` / `--line2` | #26262b / #34343a | #e4e4e0 / #d2d2cd |
| `--text` / `--muted` | #e9e9ea / #8a8a93 | #16161a / #6b6b70 |
| `--accent` | #ff9f1a | #d97706 |
| `--up` / `--down` | #26a69a / #ef5350 | #089981 / #e5484d |
| `--warn` / `--blue` | #e0a43a / #6aa8ff | #9a6700 / #1f6feb |
| `--top`, `--field`, `--hover`, `--edge`, `--float`, `--soft`, `--ink`, `--lift` | supporting surfaces (see `styles.css`) | light equivalents |

**Typography:**

- IBM Plex Sans 13.5px/1.5 for the interface (14.5px in comfortable density).
- IBM Plex Mono for tickers, codes, figures and timestamps.
- `font-variant-numeric: tabular-nums` on every number.

**Components:**

- **Corners and borders:** 2–4px radius; 1px hairlines; shadows only on floating layers (modal, tooltip, popover, tour).
- **Panel header:** accent function code, then an uppercase muted title with 0.08em tracking, then icon buttons.
- **Card headings:** 10.5px uppercase muted with 0.09em tracking and a small square marker.
- **Buttons:** primary is light on dark (inverted in the light theme), not coloured. Buy and Sell are green and red. Secondary buttons are panel-coloured with hairline borders. Segmented controls are used for modes, tabs and ranges.
- **Charts:** neutral grid, Plex Mono 11px axis labels, TradingView-style teal and red candles, the accent for SMA 50, blue for SMA 20.
- **Motion:** only meaningful motion: tick flashes (1.2s) and 120ms hover transitions. Reduced motion is respected.

**Copy:**

- Short and plain, in sentence case.
- No exclamation marks, hype or emoji.
- Numbers formatted with separators and 2 decimals for prices.
- Explain jargon the first time it appears (dotted underline plus tooltip).

**Never:**

- gradients on surfaces (the only exception is the 2px hero accent line);
- glow effects;
- rounded pill buttons;
- more than one accent colour;
- colour as the only signal of direction.

# 7. Build plan for beta 0.8 (do these in order)

Each step lists its acceptance criteria. A step is done only when its criteria pass and every earlier test is still green.

**New data shapes for beta 0.8** (add migrations so beta 0.7 data loads):

```
// compass-alerts-v2 (migrated from v1: { id, sym, dir, px, done, at, hit })
{ id, sym, kind: 'price' | 'pct', dir: 'above' | 'below' | 'either', value, rearm: false,
  createdAt, firedAt?, firedPrice?, lastArmDate? }

// app state additions (compass-beta-v1, schemaVersion: 2)
schemaVersion: 2,
equityLog: [{ date: 'YYYY-MM-DD', equity, spy }],          // one per day, last 400
practice: { events: { orders: {market, limit, stop}, rangesSeen: [], drillWindow: { id: [bool x10] },
            backtests: [{ key, split: bool, multi: bool }], notedTrades, replaysDone: [scenarioId] } },
prefs: { reducedMotion: 'system' | 'on' | 'off' }

// pure functions to add, each with unit tests
practiceDone(week, events) -> bool
nextOpenDay(date, holidays) -> 'YYYY-MM-DD'
dueAlertsV2(alerts, quotes, today) -> alerts[]          // quotes: { SYM: { price, prevClose } }
portfolioStats(equityLog, fills) -> { totalPct, maxDDPct, bestDay, worstDay, winRate, expectancyR }
sectorExposure(positions, prices, sectorMap) -> [{ sector, value, pct }]
```

**Definition of done for every step:**

- The code is in place.
- Unit and browser tests are added and green.
- Both themes have been checked by screenshot.
- Keyboard use works.
- No console errors.
- The README is updated if behaviour changed.
- There is one line in the decision log for any judgement call.

## Step 1: Consolidate the add-on modules into a clean core

**Skills:** `frontend-design` for the shell structure; `built-in-browser` for the before/after screenshot check.

- Split `app.js` into `ui/` modules: `shell.js` (header, strip, status bar, toasts, modal), `panels/*.js`, `replay.js`, `strategy-lab.js`, `academy.js`, `drills.js`, `alerts.js`, `theme.js`, `tour.js`, `state.js`.
- Keep `core.js`, `strategies.js` and `training.js` pure, and move holiday and alert logic into pure modules too.
- Delete the `createChart` monkey-patch: one `makeChart(el, opts)` helper applies theme options and is used everywhere. Re-theming walks a registry of live charts.
- `index.html` loads a single `main.js`.
- **Accept:**
  - zero behaviour change;
  - all 44 unit tests and 7 browser suites pass, with their selectors unchanged;
  - before and after screenshots of Simple, Chart, Terminal, Replay, Strategy Lab, Academy, Drills and Alerts in both themes look the same.

## Step 2: Automatic practice detection

**Skills:** none needed beyond normal coding; `docs` later to update the Academy section of the plan.

- Mark an Academy week's practice done from real events:
  - week 1: placing a market, a limit and a stop order;
  - week 2: switching chart ranges 3 times;
  - weeks 3, 4, 10 and 11: 8 right out of the last 10 in the linked drill;
  - weeks 5, 6 and 7: running the linked backtest (for week 7, also the split check and the 10-stock test);
  - week 8: 3 trades with notes;
  - weeks 9 and 12: finishing the linked scenario replay.
- Keep "I did it" as a fallback, labelled "Mark done manually".
- **Accept:** a pure `practiceEvents` reducer with unit tests for each week; a Playwright check that a finished COVID replay ticks week 9.

## Step 3: Finish accessibility (WCAG 2.2 AA)

**Skills:** `frontend-design` for contrast-safe token adjustments (change token values, not one-off colours); `built-in-browser` to tab through the live UI by keyboard.

- Run axe-core in Playwright on every mode, modal and popover in both themes. Fix all serious and critical issues.
- Contrast of at least 4.5:1 for text and 3:1 for UI boundaries.
- Show up and down with a +/− sign wherever a percentage or P&L appears.
- A skip link.
- Full keyboard paths for the order ticket, Replay, Strategy Lab, quizzes, drills and alerts.
- Charts get an `aria-label` summary and a "Show data table" toggle.
- **Accept:** zero serious or critical axe violations; a keyboard-only Playwright script that places a trade, runs a replay step and passes a quiz.

## Step 4: Holidays everywhere

**Skills:** `deep-research` first: confirm every 2025–2027 NYSE full holiday and 1:00 pm early close against nyse.com, and fix `HOLIDAYS`/`EARLY_CLOSE` if anything differs. Cite the page.

- Replay's random-date picker and the one-day replay skip NYSE holidays.
- Early-close days end at 13:00.
- Picking a holiday shows which holiday it is and offers the next open day.
- **Accept:** unit tests for the date picker; holiday picks rejected with a helpful message.

## Step 5: Smarter alerts

**Skills:** `dataviz` for the dashed alert lines (colour, label, legibility in both themes); `frontend-design` for the row button and popover; `computer-use` only if you need to confirm a desktop notification.

- Percent-move alerts (±X% from the previous close).
- An alert button on watchlist rows and the stock page, pre-filled with the current price.
- Active alert levels drawn as dashed price lines on GP.
- An optional daily re-arm.
- Migrate `compass-alerts-v1` if its shape changes.
- **Accept:** unit tests for the trigger rules, including percent moves and re-arm; Playwright for the row button and the chart line.

## Step 6: Portfolio analytics

**Skills:** `dataviz` for the equity curve vs SPY, the sector bars and the stat tiles (form choice, the colour formula mapped to section 6's tokens, the accessibility rules); `frontend-design` for layout in PORT and Simple.

- A daily equity snapshot in state, and an equity curve vs SPY in PORT and in Simple mode.
- Sector exposure bars using the sector ETF map.
- Stats: total return, max drawdown, best and worst day, win rate, expectancy in R (using the stop distance when known), each with an Explain tooltip.
- **Accept:** pure analytics functions with unit tests; renders correctly with zero, one and many snapshots.

## Step 7: Mobile layout

**Skills:** `frontend-design` for the phone layouts, bottom sheet and menu; `built-in-browser` at 390×844 for real-device-like checks.

- Under 800px:
  - Simple becomes one column with the stock card first;
  - Terminal becomes a swipeable panel stack with position dots;
  - the order ticket becomes a bottom sheet;
  - badges and toggles move into a header menu;
  - every tap target is at least 44px.
- The status bar shows only the session.
- **Accept:** Playwright at 390×844 covering every mode, Replay and the ticket; screenshots attached; no horizontal scroll.

## Step 8: Performance and robustness

**Skills:** `product-self-knowledge` to confirm the Claude model string and API details in `api/ask.js`; `dataviz` for the before/after performance chart in the report.

- Dynamic-import Replay, Strategy Lab, Academy and Drills.
- Run backtests and the 10-stock test in a Web Worker.
- Cache bars in IndexedDB with a TTL, and dedupe in-flight requests.
- Self-host subset Plex fonts (woff2, swap).
- Pin Lightweight Charts with Subresource Integrity, or self-host it.
- Add a Content-Security-Policy in `vercel.json` that the app fully works under.
- Move ASK counters to a shared store (Vercel KV or Upstash) if a free option exists; otherwise document the limitation.
- **Accept:**
  - Lighthouse mobile performance of at least 90;
  - no long task over 200ms during a 10-year backtest;
  - the app works under the CSP;
  - every test is green.

After Step 8: bump `/api/status` `version` to `beta-0.8` and update the README (features, environment variables, how to run each test, the architecture diagram as text).

## Step 9: Release kit (after the deploy in section 9 is verified)

Produce all of these from the verified live build, using real screenshots of the live site (not mock-ups):

| Deliverable | Skill | Contents | Accept |
|---|---|---|---|
| Plan doc: "Beta 0.8" section | `docs` | What shipped (step by step), what changed for learners, known gaps, next three items | Written into the existing plan doc; no edits elsewhere |
| Prompt pack update | `docs` | Mark the prompts this release completed; add 2–3 new prompts for what's next | The pack still reads beginner to pro |
| `compass-beta-0.8-qa.xlsx` | `xlsx` | Sheets: Summary, Tests by step, Accessibility (axe before/after), Performance (Lighthouse before/after), Deploy checksums, Strategy benchmark (16 strategies × SPY 10y) | Formulas, not pasted totals; opens without errors; numbers match the report |
| `compass-beta-0.8.pptx` | `pptx` | 6 slides: title; what's new; dark/light screenshots; mobile; how to start; what's next | Section 6 colours and fonts; no text overflow; speaker notes on each slide |
| `compass-quick-start.pdf` | `pdf` | One page: command line, 20 codes, shortcuts, three modes, paper-money rule | Fits one A4/Letter page at 11 pt or larger; prints in greyscale legibly |
| `compass-beta-0.8-demo.mp4` | `video-making` | 60–90 s: tour → Replay COVID → Strategy Lab "Watch it trade" → alert → Academy | Captions; 1080p; no claims of real money or advice |
| Drive folder `Compass/beta-0.8` | Google Drive (+ `google-workspace` if making Google files) | Zip, screenshots, xlsx, pptx, pdf, mp4 | All files present; links in the report |
| Calendar review event | Google Calendar | As in section 0.2 | One event, no guests |
| Discord release post | `discord:configure` then Discord | Short release post with the link and the feedback ask | Posted only if a channel was named; otherwise drafted |
| Beta-tester email | Gmail | Short announcement, quick-start PDF attached | Draft only, never sent |

## Step 10: Make this repeatable

Use `skill-creator` to propose two skills for future sessions, and show them on the proposal card:

- **`compass-release`:** how to run the unit and browser tests, deploy through the Vercel connector, verify every file's SHA-1, smoke-test the four URLs, and write the report in section 10's format.
- **`compass-design-system`:** section 6 as a checklist, plus the "never" list and copy rules, so future UI work stays consistent.

Each needs a precise description that says when it triggers, and a short test case.

# 8. Testing protocol (run after every step)

1. Run `npm test` (all pure logic).
2. Run `node test/devserver.js 3123`, then each `test/ui_*.py` (they open `/?notour`). Add new suites for new UI: keyboard, mobile, analytics, practice detection.
3. Visual check: take screenshots of every changed screen in both themes. Look at them yourself, and fix overlaps, clipping, unreadable contrast and layout jumps before moving on.
   - Then use the `built-in-browser` skill (or `chrome-browser`) to open localhost like a user. Click through Simple, Chart, Terminal, the tour, an alert, a Replay, a backtest, a quiz and a drill.
   - Read the console after each step: any error is a failure. Check a 390px-wide window too.
   - Judge the screens against `frontend-design` and section 6: does it still look like a professional terminal?
4. Regression guardrails that must never go red:
   - no-lookahead across all strategies;
   - deterministic demo data;
   - order-check errors and warnings;
   - gap fills at the open;
   - saved-state migration from the beta 0.7 shapes.
5. Never mark a step done with a skipped or flaky test. Fix the flake (wait for state, not for time).

# 9. Deploy and verify

1. Deploy to the existing Vercel project as **production**, through the Vercel connector (`create_deployment` with the team and project) or with `vercel deploy --prod`.
2. List the deployment's files and confirm every file's SHA-1 matches your local build.
3. Smoke-test the new deployment URL:
   - `/` returns 200 and loads every module without console errors;
   - `/api/status` reports `beta-0.8`;
   - `/api/market?fn=bars&symbol=SPY&range=MAX` returns bars;
   - a snapshot returns;
   - an ASK call returns either an answer or `disabled: true`.
4. Open the live URL with `built-in-browser` and repeat the click-through from section 8, step 3, on production.
5. Through the Vercel connector, check the build events and runtime errors for the new deployment over the first few minutes. Report any errors with the fix you made or plan.
6. If you cannot deploy from your environment, stop at a verified local build and give me the exact commands.

# 10. Final report (reply format)

Reply with these sections, in this order:

1. **Shipped:** one line per step 1–8: done, partial or skipped, plus what the user will notice.
2. **Tests:** every command and its pass count. New tests added.
3. **Live:** the deployment URL and the verification results.
4. **Decisions I made for you:** the decision log.
5. **You need to do:** for example, add `ALPACA_KEY_ID`, `ALPACA_SECRET_KEY`, `SEC_USER_AGENT` and `ANTHROPIC_API_KEY` in Vercel, or create a KV store. Exact steps, never real values.
6. **Release kit:** a link or file for each step 9 deliverable, and whether each Discord, Calendar and Gmail action was done, drafted or skipped (and why).
7. **Skills used:** for each skill in section 0, whether it was used, where, and anything it changed. Name any skill you expected but couldn't load.
8. **Next up:** the three highest-value items for beta 0.9, each written as a ready-to-paste prompt in the prompt-pack style.

Also attach:

- the updated full-source zip;
- screenshots of the key screens (desktop dark, desktop light, mobile);
- the step 9 files that live on disk (xlsx, pptx, pdf, mp4).
