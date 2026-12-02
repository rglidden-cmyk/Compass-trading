# Beta 0.8 decision log

One line per judgement call made during the beta 0.8 build.

- **Setup:** Ran on Windows with no Python; installed `uv` and ran the Playwright suites with system Chrome. The suites now read the Chrome path from `CHROME` (default unchanged: `/usr/bin/google-chrome`).
- **Step 1:** Split `app.js` mechanically by section, so the code moved verbatim. The only edits were imports/exports, `S` becoming a const that "Reset" mutates in place, and the command-line keys moving into `ui/cmdline.js`.
- **Step 1:** Pure logic that lived in the add-on modules moved to root modules with unit tests: `calendar.js` (from shell.js), `alerts.js` (from features.js), `themes.js` (from polish.js) and `scenarios.js` (from extras.js). `recolor()` was deleted along with the monkey-patch; its test now checks both themes' chart options.
- **Step 1, bug found in beta 0.7:** With the chart CDN reachable (real users), `polish.js` threw while patching the frozen `window.LightweightCharts`. Production therefore had no theme, density or alerts buttons, raw "?"/"↻" panel icons, and un-themed volume colours. The browser suites block the CDN, so they never saw it. The `makeChart()` factory fixes it. `test/ui_shots.py` now runs every screen with the CDN allowed and fails on console errors.
- **Hosting:** Per the owner, no Vercel. The code lives on GitHub (`rglidden-cmyk/Compass-trading`, branch `main`) and is pushed after each finished step; every Vercel deploy and verify step is skipped.
- **Step 2:** Week 1's "stop order" counts as any buy with an attached stop, since that is how the ticket places stops. Market and limit are counted by order type.
- **Step 2:** Every Strategy Lab run shows the in-sample vs out-of-sample check, so each run of the linked strategy counts as the split check. Week 7 also needs "Test on 10 stocks" with that strategy.
- **Step 2:** A scenario replay only counts if the learner kept the scenario's stock, daily kind and start date, and didn't switch to Mystery.
- **Step 2:** Journal notes count on `change` (when the field loses focus), not every keystroke, and only notes on fills that still exist.
- **Step 2:** "Reset paper account" keeps practice progress and prefs along with training, because they record learning, not money.
- **Step 3:** Contrast was fixed by changing token values only. Light theme: `--up` #00745f, `--down` #c62828, `--accent` #a04d06, `--blue` #1a5fd0, `--warn` #865a00, each at least 4.5:1 on every light surface including hover. Two new tokens: `--on-fill` (Buy/Sell label text: near-black on the dark theme's teal/red, white on the light theme's darker fills) and `--field-edge` (text-field borders at 3:1). Chart candles keep their TradingView colours, which already clear 3:1 as graphics.
- **Step 3:** Buttons with text labels keep their quiet hairline borders; WCAG 1.4.11 does not require a visible boundary when the label identifies the button. Text fields, which have no label inside them, got the 3:1 border.
- **Step 3:** The ▴/▾ CSS arrows were replaced by real `+`/`−` signs in the text. Arrows in `::before` are read inconsistently by screen readers, and they also leaked onto non-number labels such as "· done".
- **Step 3:** Clickable rows, tiles, week cards, pills and Explain terms are made keyboard-reachable in one module (`ui/keyboard.js`) rather than in each template. Table rows keep row semantics instead of becoming buttons.
- **Step 3:** Charts use `role="figure"` with the summary as `aria-label`, not `role="img"`, because the chart library renders a focusable attribution link inside. Replay summaries and tables only cover candles already shown, and Mystery sessions label points by day or time, never date.
- **Step 3:** axe-core is a dev dependency (`npm install`), used only by `test/ui_a11y.py`. The app still has no build step and no runtime dependencies.
- **Step 4:** The 2025-2027 table already matched nyse.com and ICE's 2026-2028 announcement; no dates changed. Its comment claimed a check dated 2026-12-01 (a day in the future), so it now cites the sources with the real check date.
- **Step 4:** Replays reach back 10 years, past the official table, so `nyseHolidays(year)` applies the exchange's rules (fixed dates, nth-weekday holidays, Good Friday from Easter, weekend observance with no make-up for a Saturday New Year, Juneteenth from 2022, early closes on July 3, the day after Thanksgiving and Christmas Eve when they are trading days, and one-off closures such as Hurricane Sandy). A test proves the rules reproduce the official 2025-2027 table exactly; the official table stays the source for those years.
- **Step 4, bug found:** demo daily bars stepped every calendar day, including weekends, against the spec; and the demo one-day session was pinned to 21:00 UTC, so summer sessions ran 10:30-17:00 ET. Demo bars now fall only on NYSE trading days and inside the real session (13:00 close on early-close days), DST-safe. Still deterministic.
- **Step 4:** `nextOpenDay(day)` returns the day itself when it is open (the first open day on or after it). The API answers a one-day request for a closed day with a 400 that names the holiday and the next open day.
- **Step 5:** Alerts move to `compass-alerts-v2` with the spec's shape. On first load, v1 alerts are migrated (fired ones keep their time and price) and the v1 key is left untouched, so an older build can still read it.
- **Step 5:** A price alert can't be "either way" (it has one level); percent alerts can, and are measured from yesterday's close. Re-arm means "at most once per New York calendar day".
- **Step 5:** Alert lines use the `--warn` colour, dashed, with a text label ("Alert ≥ 50.69"), so they never compete with the SMA lines (blue and accent) or rely on colour alone. In the SVG fallback, levels far from the data are pinned to the edge and labelled "off chart" instead of squashing the price line.
- **Step 5, bug found while testing:** the alert value field had `step="0.1"`, so the browser silently refused values like 0.25% before the app's own validation could explain. Now `step="any"`.
- **Step 6:** The paper engine now keeps the attached stop on buy fills (`fill.stop`), so expectancy can be measured in R from the real stop distance. Old fills without it still load; for those, the average loss stands in for 1R and the tile says so.
- **Step 6:** One equity snapshot per New York day, written on each 30-second refresh (the day's last value wins), with SPY alongside. The curve rebases both to 100 on the first day so they compare fairly.
- **Step 6:** Sectors are named after the SPDR sector ETFs; index funds go under "Broad market", TLT and GLD under "Bonds and gold", and unknown tickers under "Other". Bars use one neutral hue with the value written next to each, so nothing relies on colour.
- **Step 6:** Simple mode shows three tiles (total return, worst drop, expectancy) plus the curve; PORT shows all six plus sector bars.
- **Step 7:** Phones get 44px targets (the spec's bar, above WCAG 2.2's 24px minimum) for every button, field, select, pill and checkbox label. Inline links in running text and Explain terms are exempt, as WCAG allows.
- **Step 7:** On phones only the header stays pinned; the market strip scrolls away, so two sticky bars don't fight for the top of a small screen. Wide modals fill the screen; only the order ticket is a bottom sheet (with a short slide-up that reduced motion turns off).
- **Step 7:** Terminal panels swipe with CSS scroll-snap; the dots are real buttons (44px) that scroll the panel row only, never the page, and mark the current panel with `aria-current`.
- **Step 7, bugs found:** the Strategy Lab and Replay single-column layout used `1fr`, which can't shrink below its content, so results ran off a phone screen with real charts; opening the header menu pushed the mode switch over the logo; the alerts popover opened off the left edge. All fixed and covered by `test/ui_mobile.py`. Also fixed "1 candles in".
- **Step 8, hosting:** with Vercel ruled out, the API functions needed another home. `server.js` (`npm start`) serves the app and the four API routes on any Node 22+ host, with the security headers that used to live in `vercel.json`, a CSP, gzip and ETags. `test/devserver.js` now uses the same handler, so tests exercise production code. `vercel.json` and `.vercelignore` are left in the repo untouched but unused.
- **Step 8, security bug found:** the old dev server served any file under the project folder except `api/` and `test/`, so `/.env`, `/.git/config` or `/package.json` would have been served if present. `server.js` uses an allow-list (known asset types only, no dot-paths, no server or test code) and has a unit test for it.
- **Step 8:** The CSP is set as a header by `server.js` and as a `<meta>` tag in `index.html`, so it still applies on a plain static host. `style-src` allows inline styles because the app sets `style=""` attributes for bars and chart sizes; scripts are `'self'` only (the pre-paint theme script moved to `boot.js`). Functional browser suites use Playwright's `bypass_csp` because Playwright's own helpers use eval; `ui_shots` keeps the CSP on and fails on any violation.
- **Step 8:** Lightweight Charts 4.2.0 is self-hosted instead of pinned with SRI, because self-hosting also removes the third-party request and lets the CSP be `'self'` only. Fonts are the six latin-subset woff2 files from `@fontsource` (SIL OFL), with `font-display: swap` and the two body weights preloaded.
- **Step 8:** Replay, Strategy Lab, LEARN and DRILL are lazy through stubs in the panel registry, so no caller changed. HELP and ASK moved out of the Academy module into `ui/panels/info.js` because they must open instantly. Backtests and the 10-stock test run in `backtest.worker.js`, with a main-thread fallback.
- **Step 8:** The biggest Lighthouse problem after the fixes was layout shift (CLS 0.30) from the async stock card on phones; reserving its height brought CLS to 0.001 and the score to 92-93 (from 80) across five runs on the local server.
- **Step 8:** ASK limits use Upstash Redis over its REST API when `UPSTASH_REDIS_REST_URL`/`TOKEN` are set (free tier), with visitor IPs hashed, and fall back to per-process counts if it's unset or down.
- **Owner request, "super formula":** built as the Compass Composite, a 17th strategy that votes four well-studied edges (200-day trend, 12-1 momentum, EMA 20/50 alignment, a calm-volatility filter) with a 3-to-buy, 1-to-sell dead zone. It goes through the same honesty machinery as every other strategy (next-open fills, costs, no-look-ahead test, 70/30 split, 10-stock test). The README reports measured results only and says plainly that on simulated data it reduces drawdowns at a small return cost rather than beating buy-and-hold; it never claims an edge on real markets that hasn't been measured. This keeps the "no advice, no predictions" rule.
- **Owner request, formulas:** the README documents every indicator, strategy rule, backtest mechanic, metric, risk check and analytics formula exactly as coded, and each strategy shows its rule in Strategy Lab under "The exact rule" (`FORMULAS` in `strategies.js`). `npm run bench` reruns the strategy table on 10 years of SPY, on real prices once Alpaca keys are set.
- **Polish pass, demo data:** each symbol now has one canonical daily history (2010 to today) scaled to an approximate real price level (`DEMO_REF`); every range is a slice of it, intraday sessions bridge the day's open to its close, and during a session today's unfinished bar comes last, as real feeds do. The reference levels are my approximations, not quotes. Simulated benchmark numbers in the README were re-measured after the change.
- **Polish pass, funds:** a ticker is treated as a fund if it's in the known list or its SEC name says Trust/ETF/Fund with no revenue reported. Funds show what they are and price facts, never P/E, EPS or market cap; FA explains why and shows only assets and liabilities. Margins and return on equity are levels, so they show without a sign or colour; growth rates are changes, so they keep both.
- **Polish pass, bug found:** the watchlist's visually hidden "Actions" header (position: absolute) escaped the phone's swipe row and made mobile Chrome zoom the whole page out. Panels are now positioning contexts. The phone suite's width check compared against `innerWidth`, which grows when the browser zooms out, so it couldn't catch this; it now checks against the real 390px screen.
- **Testing:** `npm run test:ui` runs every browser suite against an in-process server that stops when the run ends, so no server is left running. Tests never read `.env`.
- **Step 1:** The dev server's `/api/` and `/test/` source guard didn't work on Windows paths; it is now separator-agnostic.

## Quant refocus (Dec 2026)

- **Removed:** the Academy (`LEARN`: 12-week course, quizzes, XP, levels) and Skill drills (`DRILL`), with `training.js`, `practice.js` and automatic practice detection. Kept on purpose: Replay, Strategy Lab, paper trading, the tour and the 30-second `?` lessons.
- **Saved data:** schema v3 deletes `train` and `practice` from saved state; the paper account, journal, alerts, missions and prefs are untouched.
- **Workspaces:** the LEARN slot became ASK in Morning Briefing and N in Macro Desk.
- **Trading counsel:** ASK is now the trading counsel. A deterministic quant read (`counsel.js`) runs in the browser on 5 years of daily bars and needs no API key; the AI answers are grounded in the same read, computed server-side so the model never relies on client-supplied numbers.
- **Counsel weights:** trend 25%, momentum 25%, strategy poll 25%, volatility 15%, mean reversion 10%. Trend and momentum carry the most published evidence; mean reversion is a timing tweak. Strategies that lagged buy-and-hold on the newest 30% vote at half weight rather than not at all, so the poll doesn't shrink to a handful on hard stocks.
- **Sizing:** long-only, so a bearish score means cash, never a short. Full per-trade risk at ≥ +50, half at ≥ +20, none below. Always capped at the RISK max position.
- **Model guardrails changed:** the AI may now give a direct view for the paper account, but only from the counsel's stance, stop and size, must say what would change it, and may never suggest more risk than the plan or any leverage.
- **Performance:** Simple mode scores on a button press, so the first page load still never fetches the strategy engine.
- **Typing "counsel" or "position size"** opens the counsel without spending an AI question; only real questions auto-ask.
- **Not done yet:** ECC and the Department of Internal Affairs sources, pending links from the owner.

## Machine learning and super algorithms (Dec 2026)

- **"Train the AI":** Claude (the counsel's question answering) can't be trained from here; it is grounded in the counsel's numbers instead. What is trained is Compass's own model in `learn.js`.
- **Model choice:** L2 logistic regression on 12 standardised features. It is small, fast enough for the browser (about 0.3 s for 5 years, in the worker), and its weights can be shown as "what drives today's prediction". Bigger models overfit daily stock data easily.
- **Honesty rules:** walk-forward refits every 21 days on samples whose 20-day outcome was known (i + h ≤ t); standardisation uses training data only; the pooled trainer splits each stock in time with 20-day gaps and tunes L2 on validation, never on test.
- **The ML factor is weighted by proven skill:** score × max(0.2, (AUC − 0.5) ÷ 0.08), so a coin-flip model barely moves the counsel.
- **No model shipped yet:** `model.js` is `null` until `npm run train` runs on real Alpaca data. The `--demo` mode refuses to write a model, since training on a random walk would only learn noise. On demo data the walk-forward AUC sits near 0.5, as it should.
- **Super algorithms:** Compass ML, Regime switch and the Super Ensemble (2 of 3 engines: Composite, ML, regime trend). All three pass the same no-look-ahead test as the classics. Their demo-data results mean nothing; judge them on real data in Strategy Lab's out-of-sample column.
- **Counsel UI:** gauge, signal chips, one-year chart with stop and target, factor bars, 12 key-number tiles, ML card (odds, 60-day trend, skill, scorecard, today's drivers), stop/entry/target ladder, and the 19-strategy poll sorted by out-of-sample edge. The view and the strategy engine load only when a read is requested.

## Improvement pass (Dec 2026)

- **Bug:** with SEC EDGAR unreachable, FA showed a bare "SEC data unavailable" (and `ui_funds` timed out on it). It now explains that prices, charts and the counsel still work, and offers Try again. SEC and Alpaca requests time out after 12–15 s instead of hanging a panel.
- **Second ML model:** gradient-boosted stumps averaged with the logistic model. Stumps (depth 1) on 16 quantile bins keep it fast in the browser and hard to overfit; refit quarterly in the walk-forward to keep the counsel near 0.3 s. Both models' out-of-sample AUCs are shown so neither hides behind the average.
- **Backtest stats:** Sortino, Calmar, profit factor, average win/loss, best/worst trade.
- **Optimizer:** one pass of coordinate search over each setting at 0.5×–2× its default, maximising Sharpe on the first 70% only (at least 3 trades), then both default and tuned settings are judged on the last 30%. If the tuned settings don't win there, it says so and recommends the defaults. The ML strategies and custom rules are excluded; the ML ones already retrain themselves.
- **Styling:** the counsel's and Strategy Lab's stat tiles use `.stats .tile`, so the sector heatmap's `.tile` keeps its colours.
- **Not fixed here:** `ui_a11y` needs `npm install` (axe-core), which this environment can't run.

## Algorithm pass 2 (Dec 2026)

- **Features 12 → 15:** 3-month return, 1-year return per unit of volatility, and volume vs its yearly norm (log volume, 20 vs 252 days). Volume on IEX is a slice of the market, which is fine for a ratio against its own norm.
- **Calibration:** Platt scaling on earlier out-of-sample predictions only, discarded if it would invert the ranking. It makes "60%" mean something; on noise it pulls odds towards the base rate.
- **The counsel can be backtested:** the per-bar factor maths moved to `factors.js` and the `counselScore` strategy replays the score daily (without the strategy poll, which would be 19 backtests per bar). The counsel shows this track record and the AI mentions it.
- **Volatility targeting:** plan risk × min(1, 30% ÷ σ₂₀), so a stock swinging 60% a year gets half the risk budget.
- **Cost:** a fresh counsel read is now about 0.8 s, in the Web Worker, so the page stays responsive.

## Trading mechanics, scan and style (Dec 2026)

- **Speed:** walk-forward logistic refits warm-start from the previous fit (50 iterations instead of 200). About 2.7× faster with the same AUC to three decimals.
- **Volatility targeting and ATR trailing stop** in the backtester, both off by default so classic results stay comparable. On demo data, vol targeting trimmed drawdowns a little at similar Sharpe, and a 3-ATR trail hurt slow trend rules through whipsaw. That's why neither is forced on.
- **No instant re-entry after a stop** (fixed or trailing): the strategy must emit its own sell signal before buying again. This changes stop-loss results versus earlier builds, which could re-buy the next morning.
- **Declined: "keep testing until minimum growth is 60%".** Iterating until a return target is hit is data snooping, and demo prices are a random walk. The tools to judge an edge honestly (unseen 30%, 10 stocks, optimizer check, track record) are there instead.
- **SCAN:** ranks up to 25 tickers with the full counsel (track record skipped for speed), in the worker. About 0.35 s per stock.
- **Strategy Lab form:** grouped into Settings, Market, and Risk and costs.
- **Flaky test fixed:** `ui_keyboard` created a "rises to $1" alert, which fired on the next price check. It now uses an unreachable level.

## Master-prompt phases 1–3, first slice (Dec 2026)

- **Scope:** the 52-page master prompt is a multi-month programme. This pass did Phase 1 (audit, in `AUDIT.md`) and the parts of Phases 2–3 that most affect whether a result can be trusted: data integrity, benchmark fairness, central risk, statistical validation and evidence labels. Portfolio backtesting, the benchmark library, the experiment registry, purged CV and the cost model v2 are on the roadmap, not claimed.
- **Dividend adjustment for research only:** charts and Replay show prices as traded; research requests `adjustment=all`. Mixing them would make Replay prices disagree with the quote people see.
- **Benchmark alignment changed results:** buy-and-hold now starts at the strategy's first tradable open with costs. Earlier numbers in this log and in old screenshots used the previous convention.
- **Evidence rules order:** "Underperforming" is checked before the trade-count rule, because sitting out a rising market is informative even with few trades; "ahead with few trades" is Insufficient Evidence.
- **Deflated Sharpe trials = 21** (every Strategy Lab strategy), whatever the user actually tried. It is conservative for someone who tested one idea, and honest for someone who browsed them all.
- **Not done, on purpose:** no institution's returns were compared and no proprietary method was "reproduced"; that needs published, distribution-adjusted fund histories (Part 4/5 rules).

## Roadmap pass 2 (Dec 2026)

- **Portfolio engine on the union of dates, never filling gaps:** a missing bar means "can't trade today", valued at the last close. Interpolating would invent prices.
- **Covariance shrinkage of 20% towards the diagonal:** a fixed, documented choice for stability with 63-day windows. Ledoit-Wolf's data-driven intensity is a possible upgrade.
- **Sector caps treat broad index, bond and gold funds as their own groups:** otherwise SPY and EEM (both "Broad market") would share one cap.
- **Portfolio robustness = 7 of 10 calendar years beating SPY**, in place of the 10-stock test single strategies use.
- **Optimizer windows 60/20/20:** a validation window costs research data, but it is the only way to choose among candidates without touching the final test.
- **Regime confidence capped at 90%:** past prices can't make a regime certain.
- **Macro: FRED only, key required, mock-tested:** the audit environment can't reach FRED, so the adapter is tested with recorded-shape fake responses and documented as unverified on live data.
- **Paper slippage 2 bps by default, limits exempt:** a small, realistic half-spread for liquid US stocks. Accounting tests run frictionless explicitly, so they still check exact P&L; a separate test checks the costs.
- **Counsel reads on simulated data are logged but flagged,** and the monitor excludes them unless asked.

## Startup directive v3.0: measurement and wedge (Dec 2026)

- **Anonymous first-party analytics instead of a third-party tool:** a random browser id, an allow-list of events and props, no tickers, amounts, IPs or names. Keeps the CSP at `connect-src 'self'`, adds no dependency and no cookie banner. Do Not Track and Global Privacy Control are honoured, and there is an opt-out.
- **Activation = ran a backtest** (Strategy Lab or Portfolio Lab), because every run is saved to the research log, which matches the directive's example "successfully running and saving a reproducible backtest".
- **North star = Weekly Retained Research Users:** research actions in this week and the previous one.
- **Founder metrics behind `ADMIN_TOKEN`,** off by default; constant-time comparison.
- **No `keepalive` on event requests and the reply is read:** otherwise Chromium leaves the request open in DevTools and Playwright's network-idle waits never finish. Losing an event fired as a tab closes is acceptable.
- **Wedge recommended, not chosen:** "test my rule honestly" for self-directed investors (docs/startup/INITIAL_WEDGE.md). The founder decides; no MVP restructuring of the UI until then.
- **Docs consolidated** under `docs/startup`, `docs/customers` and `docs/engineering` with one authoritative file per topic (docs/README.md maps the directive's file names).

## Wedge decision: independent quant coders (1 Dec 2026)

- **Founder chose segment A (independent quant coders)** over the agent's recommendation (no-code rule testers). Recorded in docs/startup/INITIAL_WEDGE.md with both cases.
- **Compass validates returns from any backtester rather than asking coders to move their code.** A CSV of daily returns (decimals, percent or equity curve; optional benchmark and variant columns) is the interface, so it works with Python, QuantConnect, Backtrader, vectorbt and spreadsheets, and needs no market data licence.
- **Analysis stays in the browser (worker) and on the user's machine (CLI).** Users' returns are never uploaded; only an anonymous `evidence_report_run` event with the source (file/paste/sample) is counted.
- **No declared holdout → no "Robust" verdict.** Compass can't know which part of uploaded returns was used for tuning.
- **Trials can't be lower than 1 + the number of variant columns** provided.
- **Robustness for uploaded returns = calendar years beating the benchmark** (≥ 70% of 3+ complete years), the same rule as Portfolio Lab.
- **Daily returns only for now**: the risk and statistics modules annualise with 252 periods; weekly/monthly support is backlog B-31.
- **Home screen gets an "Is your backtest real?" card**; other home content is unchanged pending B-25/B-04 so existing tests and users aren't disrupted.

## Universal Intelligence directive (1 Dec 2026, evening)

Architecture decisions for the platform directive continue as ADRs in [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md): flat structure kept (ADR-001), guarded provider calls with a circuit breaker (ADR-002), event envelope starting with FRED (ADR-003), no agent orchestration yet (ADR-004), no database yet (ADR-005), accounting screens (ADR-006), no mock AI in demo mode (ADR-007).
