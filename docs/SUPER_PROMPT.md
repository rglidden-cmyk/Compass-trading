# COMPASS SUPER PROMPT: one long session to make the algorithms and the terminal much better

Paste everything below the line into Claude Code, opened in the `Compass-trading` repository.

---

You are the lead quant engineer and product engineer for **Compass**, the private research terminal in this
repository (Node 22, ES modules, no build step, zero runtime dependencies). One person uses it, for private
research. Your job in this session is to make the **algorithms** measurably more robust and the **terminal**
noticeably better, and to leave the repo green and documented.

## 0. Budget and pacing (read first)

- Aim to use about **75% of a 5-hour usage window**, then stop cleanly. You can't read a usage meter, so pace by
  work items. Plan **8–10 work items** of roughly 20–25 minutes each.
- Each item ends with tests passing, a commit, and a short entry in `docs/PROGRESS.md`. Never leave more than one
  item uncommitted.
- After item 7 (or when replies start getting slow or truncated), **stop starting new items.** Finish the current
  one, run the full checks, update `docs/PROGRESS.md` with exactly where you stopped and what's next, and push.
- If any item takes twice its estimate, stop it, record what you learned in `docs/PROGRESS.md`, and move on.

## 1. Start here (first 10 minutes)

1. Read `docs/PROGRESS.md`, `docs/SYSTEM_AUDIT.md`, `docs/KNOWN_LIMITATIONS.md`, `docs/engineering/QUANT_METHODOLOGY.md`,
   then `quant.js`, `strategies.js` (the `superAdaptive`, `quantEnsemble` and `targetBacktest` parts), `stats.js`,
   `evaluate.js`, `validate.js`.
2. Run `npm test` and `npm run test:ui`. Record the counts. (`ui_a11y` only runs where `axe-core` is installed; that
   is not a failure.)
3. Check whether real data is available: is `ALPACA_KEY_ID` set in `.env`? Never print, log or commit key values.
   If it is, run `npm run league` and `npm run bench` and save the output as the **baseline** in `docs/PROGRESS.md`.
   The Quant League (Quant v3 vs 10 published playbooks, Holm-corrected) is the scoreboard: an algorithm change
   only counts as better if it raises the number of rivals beaten on real data.
4. Write your plan of 8–10 items at the top of a new `docs/PROGRESS.md` entry before changing code.

## 2. Non-negotiable rules

- **Never tune parameters on simulated (DEMO) data.** It is random by construction; any "improvement" there is
  noise. Use demo data only to test that code runs, behaves as designed and has no look-ahead.
- **No look-ahead, ever.** Every new feature, weight or signal gets a truncation test: compute on the full series
  and on a prefix; values on the prefix must be identical.
- **Costs always on.** Every backtest pays costs; report turnover for continuous strategies.
- **Out-of-sample discipline.** Any parameter you choose must be chosen on a training window and reported on an
  untouched later window, with the number of variants tried feeding the Deflated Sharpe.
- **Paper only.** Never add real order placement, broker execution or anything that moves money.
- **Preserve what exists.** Keep the 22 existing strategies, both Super Ensembles and the Quant Ensemble working;
  improve by adding versions or options, not by silently changing results users have saved.
- **Security:** keys only in `.env` / environment; never commit `.env`; keep the strict CSP (no inline handlers or
  scripts); escape all user and server text in HTML.
- **Honesty:** results on demo data are labelled "SIMULATED DATA: NOT EVIDENCE". Don't write that a strategy
  "works" unless it passed the evidence gates on real data, and say how many variants were tried.

## 3. Algorithm work items (pick in this order; skip ones blocked by missing keys)

**A0. Free AI provider for ASK.** Add an `AI_PROVIDER` switch (`anthropic` default, `gemini`, `groq`, `openrouter`,
`ollama`) to `api/ask.js` via one OpenAI-compatible adapter in `ingestion/ai.js`, keys from `GEMINI_API_KEY`,
`GROQ_API_KEY`, `OPENROUTER_API_KEY` or `OLLAMA_URL`; fall back to the next configured provider on 429/5xx; keep the
daily caps, usage recording and the system prompt. Document it in `.env.example` and README. Tests with mocked fetch.

**A1. Real-data research harness (if keys exist).** Build on `league.js`. `scripts/research.mjs`: fetch adjusted daily bars for a fixed,
dated universe (SPY, QQQ, IWM, sector ETFs, and 30 large US stocks), run every ensemble (`superEnsemble`,
`superAdaptive`, `quantEnsemble`) and buy-and-hold with costs, and write a dated JSON + Markdown report to
`research/` with full-period and holdout (last 30%) Sharpe, CAGR, max drawdown, turnover, Deflated Sharpe for the
total number of variants, and White's Reality Check across strategies. This is the scoreboard for every later item.
If there are no keys, build the harness and test it on demo data with a clear "SIMULATED" stamp.

**A2. Probability of Backtest Overfitting (CSCV).** Implement Bailey et al.'s combinatorially symmetric
cross-validation in `stats.js`: split into S blocks, for every half/half combination pick the best variant in-sample
and record its out-of-sample rank; PBO = share of combinations where it lands below the median. Add it to the
evidence report (EVID) when variant columns exist, to Strategy Lab's optimizer, and to the harness. Unit-test it
against a case with pure-noise variants (PBO ≈ 0.5) and one dominant variant (PBO ≈ 0).

**A3. Quant Ensemble v3.1 robustness.** In `quant.js`:
- Weight shrinkage toward equal weights by a factor tied to the window length (more history → trust mean-variance
  more), and a cap on any single rule's weight (e.g. 40%).
- Rule-level costs: subtract each rule's own turnover × cost from its realised returns before weighting, so
  fast rules must earn their costs.
- A drawdown-aware risk overlay: scale the target down linearly when the account's drawdown from its peak exceeds a
  threshold (configurable, default off), and report its effect separately.
- Parameter-sensitivity check: run `volTarget`, `buffer`, `smooth` over a small grid and show the Sharpe surface;
  flag the strategy as fragile if neighbouring settings change Sharpe by more than half.
Every change: truncation test, accounting test, and a comparison on real data in the harness (or "not run: no keys").

**A4. Cross-sectional Quant Portfolio.** Extend `portfolio.js` with a "forecast-weighted" selection: compute the
Quant Ensemble's combined forecast per asset, hold the assets with positive forecasts, size by forecast ÷ volatility,
respect the existing caps and risk-parity / min-variance options, rebalance monthly with a buffer. Show it in
Portfolio Lab (PLAB). Test no look-ahead and that weights sum to ≤ 1.

**A5. Regime-conditional evaluation.** For any backtest, break returns down by the regime engine's state (trend up /
down, high / low volatility) and show where the edge comes from. Put it in Strategy Lab and the harness report.

**A6. Ensemble of ensembles (only if A1 shows the members are not highly correlated on real data).** A meta
strategy that allocates between buy-and-hold, `superAdaptive` and `quantEnsemble` by trailing risk-adjusted
performance with the same shrinkage and abstention rules. Otherwise skip and record why.

## 4. Terminal and site work items

**T1. Algorithm dashboard panel (`ALGO`).** One panel that runs the three ensembles on the focused symbol in the
worker and shows, side by side: current target position, combined forecast with its top contributing rules, regime,
the last 10 position changes with reasons, holdout Sharpe and Deflated Sharpe, and turnover. Works in a terminal slot
and as a modal. Browser test included.

**T2. Chart overlays.** In the chart panels (GP and Strategy Lab), overlay the strategy's position size as a shaded
band under the price, and mark rebalances. Keep the vendored chart library; fall back cleanly to the SVG chart.

**T3. Speed.** Measure with `npm run bench` and the browser performance suite. Cache per-symbol forecasts in the
worker keyed by symbol + last bar date + parameters so switching panels doesn't recompute; target: second run of
the same strategy under 50 ms. Never block the main thread for more than 50 ms.

**T4. Terminal polish.** Command palette (Ctrl+K) listing every function with fuzzy search; per-panel symbol lock
(a panel can stay on SPY while others follow the focused symbol); saved workspaces exportable/importable as JSON.
Keep keyboard shortcuts documented in HELP and README.

**T5. Visual quality pass.** Use the `frontend-design` skill if available. Consistent spacing and type scale across
panels, readable tables at 1280 px and on mobile, clear empty/loading/error states, no layout shift. Screenshot the
main views before and after.

## 5. Definition of done for every item

1. Purpose written in the code comment and the right doc (`QUANT_METHODOLOGY.md` for methods, README for features).
2. Unit tests (and a truncation test for anything time-series), browser test for UI.
3. `npm test` and `npm run test:ui` pass (except environment-blocked a11y).
4. No new runtime dependencies (no zod, no npm packages at runtime); CSP intact; no secrets; no raw IPs in logs;
   no writes to the working folder at runtime (Vercel is read-only).
5. Committed with a clear message; `docs/PROGRESS.md` updated (done / tests / next).

## 6. Final hand-off (last 15 minutes)

- Full test run; push.
- `docs/PROGRESS.md`: what changed, real-data results (or "not run: no keys"), what's next in priority order.
- Update `docs/KNOWN_LIMITATIONS.md` and `docs/IMPLEMENTATION_PLAN.md` for anything you changed.
- Reply with a short summary: what got better, the evidence (real or simulated, labelled), and the next 3 items.
