# COMPASS SUPER PROMPT v2: step-by-step session plan for the algorithms and the terminal

Open Claude Code in the `Compass-trading` repository and paste everything below the line.
Before you start, put your Alpaca paper keys in `.env`. Without them the session can only build tools and must not
claim any algorithm improvements.

---

You are the lead quant engineer and product engineer for **Compass**, a private research terminal in this repository.
It uses Node 22 and ES modules, with no build step and zero runtime dependencies. Vercel functions live in `api/`, and
heavy computation runs in a browser Web Worker. One person uses it, for private research and paper trading only.

**Goal:** make the trading algorithm beat more of the 10 rival playbooks in the Quant League on **real data**, and
make the terminal faster and nicer to use. Leave the repository green, committed, pushed and documented.

**Read `docs/ALGO_IMPROVEMENT_PLAYBOOK.md` first.** It is the detailed manual behind this plan: the diagnosis, every
algorithm idea with code and tests, the sprint checklists, a worked example and a reference implementation of
v3.1 (Appendix A). When a phase below names an item, follow the matching playbook section.

Work through the phases below **in order**, and the steps inside each phase in order too. Each numbered step is
small. Do it, check it, then move on. Do not skip the checks.

---

## PHASE 0: Ground rules (read once, obey all session)

### Budget
1. Aim to use about **75% of a 5-hour usage window** (about 3h45m of work), then stop cleanly.
2. You can't see a usage meter, so pace by items. Each work item below has a time estimate. Keep a running total
   in `docs/PROGRESS.md`.
3. When the total reaches about 3h15m, or replies start getting slow or cut off, **start no new item**. Go straight
   to PHASE 9 (hand-off).
4. If an item runs to twice its estimate, stop it:
   - commit whatever is working behind an option that is off by default;
   - write what you learned in `docs/PROGRESS.md`;
   - move on.

### Rules that never bend
1. **No tuning on DEMO data.**
   - Demo prices are a simulated random walk, so any "improvement" there is noise.
   - Use demo data only to prove code runs, matches its design and has no look-ahead.
   - Label every demo result "SIMULATED DATA: NOT EVIDENCE".
2. **No look-ahead.** Every new time-series function gets a **truncation test**:
   - compute it on `bars` and on `bars.slice(0, k)` for several `k`;
   - every value up to `k` must be identical.
3. **Costs always on.**
   - Every backtest pays at least 5 bps per side.
   - Continuous (position-sizing) strategies also report turnover per year.
4. **Out-of-sample discipline.**
   - Choose parameters only on the first 70% of the data.
   - Judge them only on the last 30%.
   - Count **every** variant you try, and pass that count to `deflatedSharpe` as `trials`.
5. **Paper only.** No real order placement, broker execution or anything that moves money.
6. **Preserve what exists.**
   - All current strategies, both Super Ensembles and Quant Ensemble v3 must keep giving the same results.
   - Improve by adding a new version (for example `quantEnsemble31`) or an option that is off by default.
7. **No new runtime dependencies.** No zod or other npm packages at runtime; write small helpers yourself.
8. **Security.**
   - Keys live only in `.env` or environment variables. Never print, log or commit their values.
   - Never commit `.env`.
   - Keep the strict CSP: no inline scripts or `onclick=` handlers. Escape all text you put into HTML.
   - Log hashed visitor ids only, never raw IP addresses.
   - Never write files into the working folder at runtime (Vercel's file system is read-only).
9. **Honesty.**
   - Never write that a strategy "works" or "beats" anything unless it passed the Quant League on **real** data.
   - Always say how many variants you tried.

### How every item ends (Definition of Done)
1. Code has a top comment saying what it does and why.
2. Unit tests are added, including a truncation test for any time-series code. UI changes get a browser test
   (Python Playwright, in the style of `test/ui_quant.py`).
3. `npm test` passes fully. `npm run test:ui` passes, except `ui_a11y` when `axe-core` isn't installed.
4. Docs are updated:
   - methods go in `docs/engineering/QUANT_METHODOLOGY.md`;
   - features go in `README.md`;
   - each item adds a line to `docs/PROGRESS.md` saying done, tests, results and next.
5. `git add -A && git commit -m "<clear message>"`. Never leave more than one item uncommitted. Push after every
   two items.

---

## PHASE 1: Orient and set the baseline (10 min)

1. Read these files in this order:
   - `docs/PROGRESS.md` (last three entries)
   - `docs/KNOWN_LIMITATIONS.md`
   - `docs/engineering/QUANT_METHODOLOGY.md`
   - `quant.js`: `rawForecasts`, `scaleForecasts`, `combineWeights`, `quantModel`
   - `league.js`
   - `strategies.js`: `STRATEGIES.quantEnsemble`, `superAdaptive`, `backtest`, `targetBacktest`, `metricsOf`
   - `stats.js`: `blockBootstrap`, `psr`, `deflatedSharpe`, `realityCheck`
   - `portfolio.js`
   - `regime.js`
2. Run `npm test` and `npm run test:ui`. Write the pass counts into a new `docs/PROGRESS.md` entry headed
   `YYYY-MM-DD: Super prompt v2 session`.
3. Check for real data without printing any values:
   `node -e "import('node:fs').then(f=>{const t=f.existsSync('.env')?f.readFileSync('.env','utf8'):'';console.log(/^ALPACA_KEY_ID=\S+/m.test(t)?'REAL DATA AVAILABLE':'NO KEYS: demo only')})"`
4. If real data is available:
   - Run `npm run league > /tmp/league-baseline.txt` and `npm run bench > /tmp/bench-baseline.txt`.
   - Copy the league table into `docs/PROGRESS.md` as **BASELINE**, with the headline "Beats N of 10".
   - This number is the score to beat for the whole session.
5. If there are no keys, write "BASELINE: not run (no keys)". Do PHASES 2, 3, 5 and 7–9, and in PHASE 4 build the
   options but don't choose or claim winners.
6. Write your plan in the PROGRESS entry: the items you'll do, in order, with estimates.

---

## PHASE 2: Item A0, free AI provider for ASK (DONE on 2026-12-02: ingestion/llm.js; skip unless broken)

**Why:** ASK only works with a paid Anthropic key. Free tiers from Gemini, Groq, OpenRouter, or a local Ollama make it
free.

1. In `ingestion/ai.js`, add `PROVIDERS`:
   - `anthropic`: the current behaviour.
   - `gemini`: base `https://generativelanguage.googleapis.com/v1beta/openai`, key `GEMINI_API_KEY`, default
     model `gemini-flash-latest`.
   - `groq`: base `https://api.groq.com/openai/v1`, key `GROQ_API_KEY`, default model `openai/gpt-oss-120b`.
   - `openrouter`: base `https://openrouter.ai/api/v1`, key `OPENROUTER_API_KEY`, a `:free` model.
   - `ollama`: base from `OLLAMA_URL` (default `http://localhost:11434/v1`), no key, model from `OLLAMA_MODEL`.

   Let every model be overridden with `AI_MODEL`.
2. Add `export function providerOrder()`. It returns `AI_PROVIDER` first, then every other provider that has a key
   set, then nothing.
3. Add `export async function chat({ system, user, maxTokens })`:
   - **Anthropic:** the current Messages API call.
   - **Everything else:** POST `{base}/chat/completions` with
     `{ model, max_tokens, messages: [{role:'system',content:system},{role:'user',content:user}] }`.
   - Read `choices[0].message.content` and the token counts from `usage.prompt_tokens` and
     `usage.completion_tokens`.
   - On a 429 or 5xx, try the next provider in `providerOrder()`.
   - Return `{ text, provider, model, inputTokens, outputTokens }`.
4. In `api/ask.js`:
   - Replace the inline Anthropic fetch with `chat(...)`.
   - `hasAnthropic()` becomes `hasAnyAI()`, which is true if any provider is configured.
   - Keep `validateAsk`, the daily caps, `recordAI`, `SYSTEM`, and the 200/502 response shapes. Add `provider` to
     the 200 body.
5. Update `.env.example` with a commented "Free AI" section listing each variable and where to get it.
6. Tests in `test/ai-providers.test.js`, with `globalThis.fetch` mocked:
   - (a) Gemini request shape and parsing;
   - (b) a 429 from the first provider falls back to the second;
   - (c) no provider means ASK returns `disabled: true`;
   - (d) no key value appears in any thrown error message.
7. Update `test/api.test.js` if response fields changed.
8. Definition of Done.

---

## PHASE 3: Item A1, real-data research harness (30 min)

**Why:** one dated, reproducible scoreboard that every later change is judged against.

1. Create `research/universe.json`:
   - `{ "asOf": "<today>", "symbols": [...] }`
   - symbols: SPY QQQ IWM DIA EFA EEM TLT IEF GLD and the 11 SPDR sector ETFs (XLB XLC XLE XLF XLI XLK XLP XLRE
     XLU XLV XLY), plus 30 large US stocks.
2. Create `scripts/research.mjs`:
   1. Load the universe and fetch `getBars(sym, 'MAX')` for each symbol, sequentially with a 250 ms pause.
      Record `demo` and `provenance`.
   2. For each symbol, run `backtest` with `costBps: 5` for `buyhold`, `superEnsemble`, `superAdaptive` and
      `quantEnsemble`, plus any new version added this session.
   3. Compute per symbol and strategy:
      - full and holdout (last 30%) Sharpe, CAGR and max drawdown;
      - turnover per year;
      - PSR;
      - DSR with `trials` = the variant count read from `research/trials.json` (create it at `{ "quantEnsemble": 1 }`
        and increase it every time you try a variant).
   4. Run `runLeague` from `league.js` on the same data.
   5. Run `realityCheck` across the strategies' holdout excess returns over buy-and-hold.
   6. Write `research/YYYY-MM-DD.json` (without curves) and `research/YYYY-MM-DD.md` (readable tables).
      - The first line says "REAL DATA" or "SIMULATED DATA: NOT EVIDENCE".
3. Add `"research": "node scripts/research.mjs"` to `package.json`.
4. Test `test/research-harness.test.js` with 3 synthetic symbols:
   - the report has every section;
   - the trials count reaches the DSR;
   - the demo stamp appears when the data is demo.
5. If real data is available, run it and paste the summary table into PROGRESS.
6. Definition of Done.

---

## PHASE 4: Item A3, Quant Ensemble v3.1 (60 min, the main algorithm item)

**Why:** rival playbooks win when they stay invested in trends. v3 may be under-exposed, give fast rules too much
weight, or pay too much cost.

Build **`quantEnsemble31`** as a new strategy. Leave `quantEnsemble` unchanged. Add every option below to
`quantModel(bars, p)`, each off by default so v3's numbers don't move.

1. **Rule-level costs** (`ruleCosts: true`):
   - Before `combineWeights`, subtract each rule's own daily turnover × `costPerSide` from its daily returns.
   - Test: a rule that flips every day gets a lower weight than it does without costs.
2. **Weight shrinkage and cap** (`shrinkToEqual`, `maxRuleWeight`):
   - Let `n` be the days of rule returns available. Final weights are `w = a·w_mv + (1−a)·equal`, where
     `a = min(1, n / (n + 750))`.
   - Then cap every weight at `maxRuleWeight` (default 0.4) and renormalise to sum 1.
   - Tests: weights sum to 1, all are ≥ 0 and ≤ the cap, and with little history the weights are close to equal.
3. **Long-bias floor** (`floor`, default 0):
   - When the smoothed combined forecast is > 0, hold at least `floor` × the vol-scaled target.
   - This targets the under-exposure seen against buy-and-hold.
   - Test: with `floor = 0` the positions equal v3's exactly.
4. **Drawdown overlay** (`ddStart`, `ddFull`; off when null):
   - Let `dd` be the strategy's own equity drawdown from its peak, computed inside `targetBacktest` from equity
     known at the previous close.
   - Scale the target by `clip(1 − (dd − ddStart)/(ddFull − ddStart), 0.25, 1)`.
   - Test: no look-ahead (truncation test), and with the option off the result is unchanged.
5. **Truncation tests** for every option, in `test/quant.test.js`.
6. Register `quantEnsemble31` in `STRATEGIES`:
   - params `{ ...v3 params, ruleCosts: 1, shrinkToEqual: 1, maxRuleWeight: 40, floor: 0, ddStart: null }`;
   - add it to `NOT_OPTIMIZABLE`;
   - add it to the `registry.js` entries as `quant-ensemble-v3.1` with the status "experimental".
7. **Choosing settings (real data only):**
   1. Try at most **6 variants**: `floor` ∈ {0, 0.3, 0.5} × drawdown overlay ∈ {off, (10%, 30%)}.
   2. Judge them only on each symbol's **first 70%**, using the mean Sharpe across the universe.
   3. Record all 6 in `research/trials.json`.
   4. Pick the best, then run `npm run league -- --challenger quantEnsemble31` **once**, on the holdout.
   5. Report the result as is, even if it's worse. Do not iterate on the holdout.
8. **Parameter sensitivity:**
   - Add `sensitivity(bars, key, grid)` to `evaluate.js`. It returns a Sharpe grid over `volTarget` {15, 20, 25} ×
     `smooth` {3, 5, 10}.
   - Flag the strategy "fragile" if any neighbouring cell differs by more than 50% of the centre value.
   - Show it in the harness report.
9. Write up v3.1 in `QUANT_METHODOLOGY.md`: each option, why it exists, its default, and the result with the number
   of trials.
10. Definition of Done.

---

## PHASE 5: Item A2, Probability of Backtest Overfitting (30 min)

1. In `stats.js`, add `export function pbo(M, S = 16)`:
   - `M` is a T×N matrix of returns (rows are days, columns are variants).
   - Cut the rows into `S` equal blocks. For every way of choosing S/2 blocks as in-sample (C(16,8) = 12,870; if
     that's too slow, sample 1,000 combinations with a seeded RNG):
     - find the best variant in-sample by Sharpe;
     - compute its out-of-sample rank `ω` in (0, 1);
     - compute the logit `λ = ln(ω / (1−ω))`.
   - Return `{ pbo: share of λ ≤ 0, logits, combos }`.
2. Tests:
   - 20 pure-noise variants give PBO between 0.3 and 0.7;
   - one variant with a constant +0.1%/day edge and 19 noise variants give PBO < 0.1;
   - the same seed gives the same result.
3. Show PBO in:
   - the evidence report (`validate.js` `evidenceReport` when there are 2 or more variant columns, plus the EVID
     view);
   - Strategy Lab's optimizer results ("Chance this pick is overfit: X%");
   - the research harness, using the 6 variants from PHASE 4.
4. Definition of Done, including a browser assertion that the optimizer shows the PBO line.

---

## PHASE 6: Item A4/A5, portfolio and regime breakdown (40 min, do only if over 1h20m remains)

1. **A4, forecast-weighted portfolio:**
   - In `portfolio.js` `SELECTIONS`, add `quantForecast`. At each monthly rebalance:
     - compute each asset's `quantModel` combined forecast at `t-1`;
     - keep the assets whose forecast is > 0;
     - raw weight = forecast ÷ volatility;
     - apply `applyCaps` and the chosen weighting;
     - skip trades smaller than a 2% buffer.
   - Tests: weights ≥ 0 and summing to ≤ 1, a truncation test, and an all-negative month means all cash.
   - Add it to the PLAB selection dropdown.
2. **A5, regime breakdown:**
   - Add `regimeBreakdown(bars, curve)` to `evaluate.js`, using `regimeSeries(bars)`. It returns, for each state
     (trend up/down × vol high/low): days, annualised return, Sharpe, and share of total P&L.
   - Show it as a small table in Strategy Lab and in the harness report.
   - Tests: the shares add up to 100%, and there's no look-ahead.

---

## PHASE 7: Terminal items (about 70 min total, in this order)

### T1. ALGO panel (30 min)
1. Add `ui/algo-view.js` with `renderAlgo(el, symbol)`.
2. In `backtest.worker.js`, handle a new message `{ type: 'algo', bars }`. It runs `superAdaptive`, `quantEnsemble`
   and `quantEnsemble31` and returns for each:
   - target position;
   - combined forecast;
   - the top 3 contributing rules (weight × forecast);
   - regime;
   - the last 10 position changes with dates and reasons;
   - holdout Sharpe;
   - DSR;
   - turnover per year.
3. Render three columns with the same rows. Use a colour only together with a sign or a word, never colour alone.
   Include an empty state, a loading state and an error state.
4. Register the `ALGO` command in `ui/nav.js`. It opens in a terminal slot, or as a modal outside terminal mode.
5. Write `test/ui_algo.py`: open ALGO for SPY, check that three columns render, switch the symbol, and check that it
   updates.

### T2. Position band on charts (20 min)
1. In the Strategy Lab chart and GP chart, draw the strategy's position size (0–100%) as a shaded band under the
   price, and mark rebalances with small ticks.
2. Use the vendored chart library if one is present, and fall back to SVG.
3. Browser test: the band element exists, and its height matches the latest position within 1 px.

### T3. Worker cache (20 min)
1. In the worker, cache results in memory, keyed by `symbol|lastBarTime|strategy|JSON.stringify(params)`. Keep it
   an LRU with 50 entries.
2. Measure: the second identical backtest must take under 50 ms. Add the timing to `test/ui_perf.py`.

### T4/T5. Polish, only if time remains
- Ctrl+K command palette with fuzzy search over every command (each item is a `<button>`, with no inline
  handlers).
- Per-panel symbol lock (a lock icon in the panel header).
- Export/import of workspaces as JSON.
- A spacing and type-scale pass using the `frontend-design` skill. Take screenshots before and after, at
  1280 px and on mobile.

---

## PHASE 8: Final verification (10 min)

1. Run `npm test` and `npm run test:ui`. Every suite must pass except the environment-blocked a11y suite.
2. Run `git status`. It must show no `.env`, `logs/` or `ask-counts.json`.
3. Search the repo for secrets: `git grep -nE "(sk-|AKIA|ALPACA_SECRET_KEY=\S)"`. It must return nothing outside
   `.env.example`.
4. If real data is available, run `npm run league` and `npm run research` one final time and keep the outputs.

## PHASE 9: Hand-off (last 15 min)

1. In `docs/PROGRESS.md`, record:
   - the items done, the tests and the time used;
   - **BEFORE vs AFTER** league headline ("Beats N of 10" → "Beats M of 10"), labelled REAL or SIMULATED;
   - the total number of variants tried, and PBO;
   - the next 3 items, in priority order.
2. Update `docs/KNOWN_LIMITATIONS.md` and `docs/IMPLEMENTATION_PLAN.md`.
3. Commit and `git push origin main`.
4. Reply to the user in under 200 words:
   - what got better;
   - the league result before and after, with its data label;
   - what's blocking further gains;
   - the next 3 steps.
