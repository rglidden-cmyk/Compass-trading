# COMPASS ALGORITHM IMPROVEMENT PLAYBOOK

> **Current state (2026-12-07):** the algorithm in use is the diversified trend portfolio (`portfolio-trend.js`), not
> the single-fund model this playbook was first written for. Its exact rules, frozen settings and evidence are in
> [ALGORITHM.md](ALGORITHM.md), and the rules for testing changes are in [RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md).
> Studies run since are in [research/EXPERIMENTS.md](research/EXPERIMENTS.md). This playbook's methods (Parts 1–3
> and 5) still apply; its build steps are history.
>
> **Note (2026-12-03):** the repository is now Compass Verify plus the algorithm. Modules this playbook mentions
> from the old terminal (portfolio.js, evaluate.js, regime.js, the Strategy Lab and Portfolio Lab UI) were removed;
> they're in git history. Quant v3.1 (`quant31.js`) and the training scripts (`npm run train-quant`, `npm run
> holdout`) are built.

A long, step-by-step guide to making Compass's trading algorithm (Quant Ensemble v3 and its successors) better,
written so a person or a Claude Code session can follow it item by item.

It was first read together with a session plan (`docs/SUPER_PROMPT.md`, since removed) that said *when* to work and in
what order. This playbook says *what* to build, *why*, *how*, *how to test it*, and *how to tell whether it helped*.

> **Honesty first.** Nothing in this document guarantees that Compass will beat any trader, fund or published
> strategy. Every idea below is a hypothesis. It earns a place in the live algorithm only by passing the
> Quant League and the evidence gates on **real** data that it was never tuned on. On demo data (a random walk)
> no idea can show a real edge, so demo data is for checking code, never for choosing ideas.

---

## Contents

- Part 1. Where we are and how to measure progress
  - 1.1 What the algorithm is today
  - 1.2 Why it lags the rivals and buy-and-hold (the diagnosis)
  - 1.3 The scoreboard: Quant League, holdout, trials
  - 1.4 The research loop, step by step
  - 1.5 The truncation test and other guard tests
  - 1.6 The experiment log and the trials ledger
  - 1.7 Ranking ideas by expected value
- Part 2. Better signals (forecast rules): 15 rules with code, tests and verdicts
- Part 3. Turning signals into positions: scaling, combining, costs, volatility, floor, leverage, overlays, buffer
- Part 4. Multi-asset portfolio, cross-sectional momentum, factors, ML meta-labelling, execution, validation, engineering
- Part 5. The roadmap, sprint by sprint (Sprints 0–10 with checkboxes)
- Part 6. Worked example (one day by hand), debugging guide, reading results, FAQ
- Part 7. Know your rivals: the 10 league playbooks and how to beat each
- Part 8. Formula cheat sheet
- Part 9. Ready-to-paste prompts for each sprint
- Part 10. Checklists and report template
- Part 11. Glossary
- Part 12. References
- Appendix A. Reference implementation `quant31.js` (checked: matches v3 exactly on default settings, no look-ahead)
- Appendix B. Registering v3.1 in `strategies.js`
- Appendix C. Test file skeleton
- Appendix D. Research harness skeleton
- Appendix E. Data dictionary

---

# PART 1. WHERE WE ARE AND HOW TO MEASURE PROGRESS

## 1.1 What the algorithm is today

Quant Ensemble v3 lives in `quant.js` (`quantModel`) and is registered in `strategies.js` as `quantEnsemble`.
It works on **one symbol at a time**, **long-only**, with daily bars.

The pipeline, in order:

1. **Raw forecasts.** `rawForecasts(bars)` computes a set of trading rules every day:
   - EWMAC (exponentially weighted moving-average crossover) at four speeds: 8/32, 16/64, 32/128 and 64/256,
     each divided by price volatility (EWMA span 36 of daily price changes).
   - Breakout at three lookbacks (20, 80, 160 days): where the close sits in its high–low range.
   - Risk-adjusted momentum at two lookbacks (126 and 252 days): past return ÷ (daily vol × √n).
   - A short-term reversal rule: −(close − EMA5) ÷ price volatility.
   - Optionally the ML model's odds, turned into a forecast.
2. **Scaling.** `scaleForecasts(raw)` rescales each rule so its average absolute value is about 10, using only
   past data (an expanding window), and caps each at ±20.
3. **Weights.** `combineWeights(R, λ)` chooses weights for the rules once a month. It does mean-variance on the
   rules' own past returns with a shrunk covariance (λ = 0.5), forces weights ≥ 0, and normalises them.
4. **Combination.** The weighted sum of scaled forecasts is multiplied by the forecast diversification multiplier
   (FDM, capped at 2.5) and smoothed with an EWMA (span 5 by default).
5. **Volatility.** `vol = 0.7 × σ36 + 0.3 × σ252`, using an exponentially weighted volatility of daily returns.
6. **Position.** `target = min(1, clip(F / 10, 0, 2) × σ* / σ)`, where σ* is the volatility target
   (20% a year by default). Negative forecasts mean cash. The position never exceeds 100% of the account.
7. **Execution.** `targetBacktest` only trades when the target moves by more than the buffer (10% of the account),
   pays costs on the traded amount, and counts turnover.

Known results so far (all on **simulated demo data**, which is not evidence):

| Strategy | Sharpe | Max drawdown |
|---|---|---|
| Buy-and-hold | 0.52 | 56% |
| Super v1 | −0.17 | 53% |
| Super v2 | 0.18 | 33% |
| Quant v3 | 0.33 | 31% |

Quant v3 turnover is 5.6× a year. On the Quant League (10 ETFs, demo data) it beats 0 of 10 rivals with
significance, and is ahead of 3 of them on mean holdout Sharpe.

## 1.2 Why it lags (the diagnosis)

Before changing anything, understand the likely reasons. Each reason below points at specific fixes later
in this playbook.

### Reason 1: It is capped at 100% invested while buy-and-hold is always 100% invested

- `target = min(1, ...)` means Compass can be *less* invested than buy-and-hold but never *more*.
- In a rising market with average volatility, `F/10 × σ*/σ` is often below 1, so Compass sits partly in cash
  while the market rises.
- Rival playbooks such as Faber or golden cross are either fully in or fully out. When they're in, they're
  100% in. That's why on a drifting random walk they score higher: their average exposure is higher.
- **Fix families:**
  - a long-bias floor (Part 3.6);
  - allowing modest leverage only when volatility is low, as an explicit option (Part 3.7);
  - judging on risk-adjusted terms (Sharpe), not raw return. This is already done, but even Sharpe favours
    being invested when the drift is positive.

### Reason 2: Single-asset trend following is weak by nature

- Trend following's long-run evidence (Moskowitz, Ooi and Pedersen; Hurst, Ooi and Pedersen) comes from
  **portfolios of dozens of markets**: stock indices, bonds, currencies and commodities.
- On a single asset the Sharpe of a trend rule is typically 0.2–0.5. Across 50 uncorrelated markets the
  portfolio Sharpe can be 2–3× higher, because individual losses partly cancel.
- **Fix family:** multi-asset portfolio construction (Part 4.1). This is probably the single biggest
  improvement available, and it's about structure, not cleverness.

### Reason 3: Mean-variance weights on noisy rule returns are unstable

- Rule returns are highly correlated (EWMAC 16/64 and 32/128 move together). Mean-variance on correlated, noisy
  inputs swings weights wildly.
- Shrinkage (λ = 0.5) helps, but weights can still concentrate on whichever rule had a lucky year.
- **Fix families:** handcrafted or bootstrapped weights, shrinkage toward equal weights, weight caps, and
  hierarchical risk parity (Part 3.3).

### Reason 4: Costs eat fast rules

- The fastest rules (EWMAC 8/32, Breakout 20, Reversal 5) flip often. With 5 bps per side they need a real edge just to break even.
- Weights are currently chosen on rule returns *before* costs.
- **Fix:** cost-aware rule returns, and dropping rules whose expected Sharpe after costs is below zero (Part 3.4).

### Reason 5: Long-only throws away half the signal

- A trend rule's short signals are worth something in bear markets. Long-only means going to cash.
- For stocks and stock ETFs, shorting is costly and the market drifts up, so long-only is a reasonable default.
- For a multi-asset portfolio (bonds, gold, inverse ETFs), the ability to hold assets that *rise* in a selloff
  replaces shorting. See Part 4.1.

### Reason 6: Data is daily bars only

- No intraday data, order book, options, analyst revisions or alternative data.
- Edges that professionals use often come from data Compass doesn't have.
- **Realistic stance:** focus on edges that live in daily data: trend, momentum, low volatility, quality,
  value with fundamentals from SEC XBRL, and carry where it can be proxied. Do not chase high-frequency edges.

## 1.3 The scoreboard

### What counts as better

A change is "better" only if **all** of these hold:

1. **Quant League:** the number of rivals beaten with significance (Holm-corrected, α = 0.05) goes up, *or*
   stays the same while mean holdout Sharpe goes up by at least 0.05.
2. **Holdout only:** the improvement shows on the last 30% of each symbol's history, which was not used to
   choose the change.
3. **Breadth:** it improves Sharpe on at least 60% of the universe's symbols, not just a few.
4. **Deflated Sharpe:** DSR ≥ 0.95 after counting every variant tried this session (`research/trials.json`).
5. **Costs and turnover:** turnover doesn't more than double, and results hold with costs doubled to 10 bps.
6. **No look-ahead:** truncation tests pass.
7. **No fragility:** neighbouring parameter settings don't change Sharpe by more than half.

If a change fails any of these, it may still be kept as an **option that is off by default**, with its results
written down, so the work isn't lost.

### Commands

```bash
npm run league                                  # Quant v3 vs 10 rivals, 10 ETFs
npm run league -- --challenger quantEnsemble31  # a new version as challenger
npm run league -- SPY QQQ TLT GLD --cost 10     # custom symbols, doubled costs
npm run zoo                                     # every built-in strategy, judged by Compass Verify
npm run research                                # full dated report (after Phase 3 of the super prompt)
npm run evidence -- returns.csv --trials 12     # evidence report on any returns file
```

### Reading the league table

- **Sharpe:** mean holdout Sharpe across symbols.
- **ΔSharpe:** challenger minus rival. Positive means the challenger is ahead.
- **Wins:** on how many symbols the challenger had the higher holdout Sharpe.
- **p(Holm):** the corrected probability of seeing a lead this big by luck. Under 0.05 means "beaten".
- **Verdict:**
  - "beaten": ahead and significant;
  - "ahead (not significant)": ahead, but could be luck;
  - "behind".

## 1.4 The research loop, step by step

Follow this loop for **every** idea in Parts 2–4. Don't skip steps.

1. **Write the hypothesis** in one sentence in `docs/PROGRESS.md`.
   - Example: "Charging each rule its own costs before weighting will move weight from fast rules to slow rules
     and raise after-cost holdout Sharpe."
2. **Say what would prove it wrong.**
   - Example: "If holdout Sharpe doesn't rise on at least 60% of symbols, the idea failed."
3. **Implement behind an option that is off by default.** Existing strategies must give identical results with
   the option off. Add a test that proves this.
4. **Unit-test the mechanics on synthetic data** where you know the right answer:
   - a pure sine-wave trend, which trend rules must profit from;
   - a pure random walk, which no rule should profit from beyond costs;
   - a mean-reverting AR(1) process, which reversal rules should profit from.
5. **Truncation test:** values on `bars.slice(0, k)` equal the full-series values up to `k`.
6. **Increment the trials ledger** (`research/trials.json`) for every variant you run on real data.
7. **Choose settings on the first 70%** of each symbol only.
8. **Run once on the holdout.** Record the result whatever it is.
9. **Decide using the checklist in 1.3.** Write the decision and the reason in `docs/PROGRESS.md`.
10. **Commit**, with a message that says whether the idea was adopted, kept as an option, or rejected.

### Synthetic test series

Put these helpers in `test/helpers/synthetic.js` (create it), so every idea can use them:

```js
// test/helpers/synthetic.js — deterministic synthetic price series for mechanism tests.
// None of these are evidence about real markets; they check that code does what it says.

export function lcg(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

export function gauss(r) {
  const u = Math.max(1e-12, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function toBars(closes, start = Date.UTC(2010, 0, 4)) {
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c;
    const t = new Date(start + i * 86400000).toISOString();
    return { t, o, h: Math.max(o, c) * 1.002, l: Math.min(o, c) * 0.998, c, v: 1e6 };
  });
}

/** Random walk with drift: no rule should earn more than the drift after costs. */
export function randomWalk(n = 2000, { seed = 1, drift = 0.0003, vol = 0.012 } = {}) {
  const r = lcg(seed); let px = 100; const c = [];
  for (let i = 0; i < n; i++) { px *= Math.exp(drift + vol * gauss(r)); c.push(px); }
  return toBars(c);
}

/** Slow sine-wave trend plus noise: trend rules must profit. */
export function trending(n = 2000, { seed = 2, period = 500, amp = 0.35, vol = 0.008 } = {}) {
  const r = lcg(seed); const c = [];
  for (let i = 0; i < n; i++) c.push(100 * Math.exp(amp * Math.sin((2 * Math.PI * i) / period) + vol * gauss(r) * Math.sqrt(i + 1) * 0.05));
  return toBars(c);
}

/** AR(1) mean reversion around a flat level: reversal rules must profit, trend rules shouldn't. */
export function meanReverting(n = 2000, { seed = 3, phi = 0.9, vol = 0.01 } = {}) {
  const r = lcg(seed); let x = 0; const c = [];
  for (let i = 0; i < n; i++) { x = phi * x + vol * gauss(r); c.push(100 * Math.exp(x)); }
  return toBars(c);
}

/** Regime switch: calm uptrend, then a volatile crash, then recovery. Risk overlays should cut the crash. */
export function regimeSwitch(n = 1500, { seed = 4 } = {}) {
  const r = lcg(seed); let px = 100; const c = [];
  for (let i = 0; i < n; i++) {
    const crash = i > n * 0.5 && i < n * 0.6;
    const mu = crash ? -0.004 : 0.0006, sd = crash ? 0.03 : 0.008;
    px *= Math.exp(mu + sd * gauss(r)); c.push(px);
  }
  return toBars(c);
}
```

Tests that **must** pass for any new trend rule:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { trending, randomWalk } from './helpers/synthetic.js';
import { backtest } from '../strategies.js';

test('new rule profits on a clean trend and does not invent profit on a random walk', () => {
  const t = backtest(trending(2500), 'quantEnsemble31', {}, { costBps: 5 });
  assert.ok(t.metrics.sharpe > 0.5, `trend Sharpe ${t.metrics.sharpe}`);
  const sharpes = [1, 2, 3, 4, 5].map((s) => backtest(randomWalk(2500, { seed: s, drift: 0 }), 'quantEnsemble31', {}, { costBps: 5 }).metrics.sharpe);
  const avg = sharpes.reduce((a, b) => a + b, 0) / sharpes.length;
  assert.ok(avg < 0.3, `random-walk Sharpe should be near or below zero, got ${avg}`);
});
```

## 1.5 Guard tests

### The truncation test (no look-ahead)

This is the most important test in the project. A model that peeks at the future looks brilliant in a backtest
and loses money in reality.

```js
// test/quant.test.js — add one of these for every new series or option.
import { quantModel } from '../quant.js';
import { randomWalk } from './helpers/synthetic.js';

test('quantModel v3.1 options have no look-ahead', () => {
  const bars = randomWalk(1200, { seed: 9 });
  const opts = { ruleCosts: true, shrinkToEqual: true, maxRuleWeight: 0.4, floor: 0.3 };
  const full = quantModel(bars, opts);
  for (const k of [400, 700, 1000]) {
    const part = quantModel(bars.slice(0, k), opts);
    for (let i = 0; i < k; i++) {
      assert.equal(part.target[i], full.target[i], `target differs at ${i} with prefix ${k}`);
      assert.equal(part.combined[i], full.combined[i], `forecast differs at ${i} with prefix ${k}`);
    }
  }
});
```

Things that commonly break it, and how to avoid them:

- **Normalising with full-sample statistics** (mean, standard deviation, min, max): use expanding or rolling
  windows that end at `i`.
- **Fitting a model once on all data:** refit on a schedule, using only data before the refit date.
- **Using today's close to trade at today's close:** decide at the close of day `i` and trade at the open of `i+1`.
  This is what `backtest` does.
- **Centred moving averages or smoothing:** only use trailing windows.
- **Forward-filling fundamentals by period end instead of filing date:** use the SEC filing date
  (`filed`), not the period end.
- **Survivorship:** a universe of today's large stocks excludes companies that failed. Say so in every report,
  and prefer ETFs, which survive by construction but still carry the bias of having been chosen today.

### The equivalence test (options off means nothing changed)

```js
test('quantEnsemble31 with every option off equals quantEnsemble', () => {
  const bars = randomWalk(1500, { seed: 21 });
  const a = backtest(bars, 'quantEnsemble', {}, { costBps: 5 });
  const b = backtest(bars, 'quantEnsemble31', { ruleCosts: 0, shrinkToEqual: 0, maxRuleWeight: 100, floor: 0, ddStart: null }, { costBps: 5 });
  assert.deepEqual(b.curve, a.curve);
});
```

### The accounting test (money is conserved)

- The sum of traded amounts × cost equals the total cost charged.
- Equity changes equal `position × return − costs` every day.
- With costs set to 0 and a constant target of 1, the curve equals buy-and-hold (apart from the entry day).

```js
test('targetBacktest with zero cost and target 1 equals buy-and-hold', () => {
  const bars = randomWalk(800, { seed: 5 });
  const r = backtest(bars, 'quantEnsemble31', { floor: 1, volTarget: 1000 }, { costBps: 0 });
  const i = r.start + 5, j = bars.length - 1;
  const stratRet = r.curve[j] / r.curve[i] - 1;
  const bhRet = bars[j].c / bars[i].c - 1;
  assert.ok(Math.abs(stratRet - bhRet) < 1e-9);
});
```

### The determinism test

The same inputs and seed must give the same outputs. Every random draw (bootstrap, ML initialisation) takes an
explicit seed.

## 1.6 The experiment log and the trials ledger

### `research/trials.json`

```json
{
  "asOf": "2026-12-02",
  "note": "Every variant run on REAL data counts, including failures. Feeds Deflated Sharpe.",
  "families": {
    "quantEnsemble": 1,
    "quantEnsemble31": 0
  },
  "log": []
}
```

Each run appends to `log`:

```json
{ "date": "2026-12-03", "family": "quantEnsemble31", "variant": "floor=0.3,dd=off",
  "window": "train", "meanSharpe": 0.41, "symbols": 41, "decision": "candidate" }
```

The total trials for DSR is the **sum over all families of every variant run on real data**, not just the ones you
kept. This stops you from running 200 variants and reporting the luckiest.

### Experiment record in `docs/PROGRESS.md`

Use this template for each idea:

```md
### Experiment: <short name>
- Hypothesis: ...
- Falsified if: ...
- Option(s): `name` (default off)
- Mechanism tests: trending ✓ / random walk ✓ / truncation ✓ / equivalence ✓
- Trials added: N (total now M)
- Train (first 70%): mean Sharpe X → Y on K symbols
- Holdout (run once): mean Sharpe X → Y; league beaten A → B; wins C/K
- Costs ×2: holds / fails
- Decision: adopted / kept as option / rejected, because ...
```

## 1.7 Ranking ideas by expected value

There are more ideas below than time to build them. Rank by
**(expected Sharpe gain × probability it's real) ÷ hours to build**.

| Rank | Idea | Part | Expected gain | Confidence | Hours |
|---|---|---|---|---|---|
| 1 | Multi-asset trend portfolio (bonds, gold, sectors, international) | 4.1 | High | High | 4 |
| 2 | Cost-aware rule weights; drop rules that can't pay their costs | 3.4 | Medium | High | 1.5 |
| 3 | Shrink rule weights toward equal or handcrafted weights | 3.3 | Medium | High | 1 |
| 4 | Long-bias floor in uptrends | 3.6 | Medium | Medium | 1 |
| 5 | Better volatility forecast (blend plus floor) | 3.5 | Small–medium | High | 1 |
| 6 | Trend-quality filter (R² of a log-price regression) | 2.6 | Small–medium | Medium | 1.5 |
| 7 | Nonlinear forecast mapping (cap weak, trim extreme) | 3.2 | Small | Medium | 1 |
| 8 | Cross-sectional momentum overlay on sectors | 4.2 | Medium | Medium | 3 |
| 9 | Drawdown and volatility-regime overlay | 3.8 | Small (mainly risk) | Medium | 1.5 |
| 10 | Residual (beta-adjusted) momentum for stocks | 2.9 | Small–medium | Medium | 2 |
| 11 | Meta-labelling with ML (trade or skip) | 4.4 | Uncertain | Low | 4 |
| 12 | Fundamental quality gate (Altman, Beneish, Piotroski) | 2.12 | Small | Medium | 2 |
| 13 | Macro regime tilt (yield curve, FRED) | 2.13 | Small | Low | 2 |
| 14 | Seasonality (turn of month) | 2.11 | Small | Low | 1 |

**Recommended order:** 2 → 3 → 5 → 4 → 1 → 6 → 7 → 9 → 8 → 10, then the rest only if the earlier ones
leave room.

---

# PART 2. BETTER SIGNALS (FORECAST RULES)

A **forecast rule** turns price history (and optionally other data) into a number every day. The number says
how strongly to be long. In Compass, every rule must:

1. Use only data up to and including today (bar `i`).
2. Be **risk-adjusted**: divided by the instrument's volatility, so the same rule means the same thing on a calm
   bond ETF and a volatile tech stock.
3. Return `null` until it has enough history, never `0`, so warm-up isn't mistaken for "no view".
4. Be scaled by `scaleForecasts` to an average absolute value of 10, and capped at ±20.
5. Have a written intuition: *why* should this predict anything? A rule without a reason is a data-mining risk.

## 2.0 How to add a rule (the recipe)

Every rule in this part follows the same eight steps.

1. **Write the function** in a new file `rules.js`, keeping `quant.js` small. Signature:

   ```js
   /** <What it measures>. <Why it might predict returns>. Returns an array of raw forecasts (null in warm-up). */
   export function ruleName(bars, ctx, params) { ... }
   ```

   `ctx` carries shared series that are computed once: closes, daily returns, price volatility `pv`, daily
   volatility `dv`, EMAs. Computing these once matters for speed.

2. **Register it** in a rule registry:

   ```js
   // rules.js
   export const RULES = {
     ewmac:    { fn: ewmac,    variants: [{ f: 8 }, { f: 16 }, { f: 32 }, { f: 64 }], family: 'trend' },
     breakout: { fn: breakout, variants: [{ n: 20 }, { n: 80 }, { n: 160 }],          family: 'trend' },
     momentum: { fn: momentum, variants: [{ n: 126 }, { n: 252 }],                    family: 'trend' },
     reversal: { fn: reversal, variants: [{ n: 5 }],                                  family: 'reversion' },
     // new rules are added here, each with family and variants
   };
   ```

3. **Make `rawForecasts` read the registry**, with a `rules` option listing which rules are on. Its default must
   be exactly today's set, so v3 doesn't change.
4. **Mechanism test** on synthetic data where you know the right answer (Part 1.4).
5. **Truncation test.**
6. **Correlation check:** compute the new rule's correlation with every existing rule over the training window.
   - Above 0.9: it adds almost nothing; drop it or replace a rule instead of adding one.
   - 0.5–0.9: it adds a little diversification.
   - Below 0.5: a genuinely new source; most valuable if it has any edge.
7. **Standalone check (training window, real data):** after-cost Sharpe of the rule alone, on each symbol.
   Record the mean and the share of symbols where it's positive.
8. **Ensemble check:** add it to `quantEnsemble31` as an option, then rerun the train and holdout protocol
   (Part 1.4).

### Shared context helper

```js
// rules.js — shared, computed-once inputs for every rule.
import { ema } from './strategies.js';
import { ewmaPriceVol, ewmaVol } from './quant.js';

export function ruleContext(bars) {
  const c = bars.map((b) => b.c);
  const r = c.map((x, i) => (i ? x / c[i - 1] - 1 : 0));
  const pv = ewmaPriceVol(c);                                     // price-unit volatility, span 36
  const dv = ewmaVol(c).map((v) => (v == null ? null : v / Math.sqrt(252))); // daily return volatility
  const emaCache = new Map();
  const E = (n) => { if (!emaCache.has(n)) emaCache.set(n, ema(c, n)); return emaCache.get(n); };
  return { bars, c, r, pv, dv, E, n: c.length };
}
```

---

## 2.1 EWMAC: keep it, but fix the speeds by cost

**What:** the difference between a fast and a slow exponential moving average, divided by price volatility.

**Why it works (when it does):** markets underreact to news, then overreact (herding), so prices trend over weeks
to months. Thoroughly documented across asset classes over a century (Hurst, Ooi and Pedersen, "A Century of
Evidence on Trend-Following Investing").

**Problem now:** the fastest speed (8/32) turns over the most. On liquid ETFs with 5 bps per side it can still
pay its way, but on single stocks with wider spreads it often can't.

**Improvement: cost-aware speed selection.**

1. For each EWMAC speed, estimate its turnover in **forecast units per year** on the training window.
2. Estimate the cost per year in Sharpe units:

   ```
   costSR ≈ turnover × 2 × costPerSide ÷ annualVol
   ```

   where turnover counts round trips of a full position per year. This is Carver's "speed limit" idea.
3. Drop any speed whose `costSR` exceeds one third of the typical pre-cost Sharpe of trend rules (≈ 0.1 SR units).
   The idea is that no rule should spend more than a third of its expected edge on costs.

```js
// rules.js
/** Annual cost of a rule in Sharpe units, from its forecast series and the per-side cost. */
export function ruleCostSR(forecast, annVol, costPerSide) {
  let turns = 0, prev = null, cnt = 0;
  for (const f of forecast) {
    if (f == null) continue;
    const pos = Math.max(0, f) / 10;             // long-only position in "average" units
    if (prev != null) turns += Math.abs(pos - prev);
    prev = pos; cnt++;
  }
  const perYear = cnt ? (turns / cnt) * 252 : 0;
  return annVol > 0 ? (perYear * costPerSide) / annVol : 0;
}
```

**Tests:**

- `ruleCostSR` of a constant forecast is 0.
- A forecast flipping between 0 and 20 every day gives a very large value.
- Faster EWMAC gives a higher cost than slower EWMAC on the same random walk.

**Decision rule:** adopt if, on the holdout, Sharpe after costs rises or stays the same while turnover falls by
20% or more.

---

## 2.2 Breakout: smooth it

**What:** where the close sits in its n-day high–low range, from −0.5 (at the low) to +0.5 (at the high).

**Why:** a new high is the purest form of trend. Turtle traders and Donchian channels use it.

**Problem now:** the raw breakout jumps when an old high or low drops out of the window, which creates turnover
with no information.

**Improvement:** smooth the breakout with an EMA of span n/4, as Carver does:

```js
export function breakout(ctx, { n }) {
  const { bars, c } = ctx, N = ctx.n;
  const raw = new Array(N).fill(null);
  // Monotonic deques give O(N) rolling max/min instead of O(N·n).
  const qMax = [], qMin = [];
  for (let i = 0; i < N; i++) {
    while (qMax.length && bars[qMax.at(-1)].h <= bars[i].h) qMax.pop();
    qMax.push(i); if (qMax[0] <= i - n) qMax.shift();
    while (qMin.length && bars[qMin.at(-1)].l >= bars[i].l) qMin.pop();
    qMin.push(i); if (qMin[0] <= i - n) qMin.shift();
    if (i >= n - 1) {
      const mx = bars[qMax[0]].h, mn = bars[qMin[0]].l;
      raw[i] = mx > mn ? (c[i] - (mx + mn) / 2) / (mx - mn) : 0;
    }
  }
  return emaNullable(raw, Math.max(2, Math.round(n / 4)));
}

/** EMA that starts at the first non-null value and passes nulls through as null. */
export function emaNullable(xs, span) {
  const a = 2 / (span + 1); let e = null;
  return xs.map((x) => { if (x == null) return null; e = e == null ? x : a * x + (1 - a) * e; return e; });
}
```

The monotonic-deque version is also much faster than the current double loop: O(N) instead of O(N × n).
That matters for the 160-day breakout over 30 years of data.

**Tests:**

- The deque max/min equals a brute-force max/min on random data.
- The smoothed breakout has lower turnover than the raw one.
- Truncation test.

---

## 2.3 Risk-adjusted momentum: skip the last month

**What:** the past n-day return divided by volatility × √n.

**Why:** classic time-series momentum (Moskowitz, Ooi and Pedersen, 2012).

**Improvement 1: skip the most recent month.** In stocks, the last month tends to *reverse* (the short-term
reversal effect, Jegadeesh 1990), which contaminates 12-month momentum. Academic momentum is usually
"12-1": the return from 12 months ago to 1 month ago.

```js
export function momentum(ctx, { n, skip = 0 }) {
  const { c, dv } = ctx;
  return c.map((_, i) => {
    if (i < n || dv[i] == null || !(dv[i] > 0)) return null;
    const end = i - skip, start = i - n;
    if (end <= start) return null;
    return (c[end] / c[start] - 1) / (dv[i] * Math.sqrt(n - skip));
  });
}
```

Variants to test: `{ n: 252, skip: 21 }` and `{ n: 126, skip: 21 }`, against the current `{ n: 252 }` and
`{ n: 126 }`.

**Improvement 2: volatility-scaled momentum.** Barroso and Santa-Clara (2015) found that momentum crashes cluster
when momentum's own volatility is high. Scaling momentum's forecast by a target volatility over its recent
realised volatility cuts the crashes. In Compass, the position sizing already does something similar at the
instrument level. Test whether an extra rule-level scaling adds anything, and drop it if not.

**Tests:** with `skip = 0` it equals the current rule; truncation test; on a series that rises for 11 months then
drops for 1, `skip = 21` gives a more positive forecast than `skip = 0`.

---

## 2.4 Short-term reversal: condition it on the trend

**What:** today's distance below the 5-day EMA, as a buy signal.

**Problem:** on its own, short-term reversal is often a negative-skill rule for ETFs, and the weights already
tend to give it zero.

**Improvement:** make it a **dip-buying rule inside an uptrend**, like Connors RSI-2:

- the forecast is the reversal signal only when the slow trend (EWMAC 64/256) is positive;
- otherwise it is 0.

```js
export function trendDip(ctx, { n = 5, trendF = 64 }) {
  const { c, pv, E } = ctx;
  const e = E(n), fast = E(trendF), slow = E(4 * trendF);
  return c.map((x, i) => {
    if (e[i] == null || slow[i] == null || !(pv[i] > 0)) return null;
    const up = fast[i] > slow[i];
    return up ? Math.max(0, -(x - e[i]) / pv[i]) : 0;
  });
}
```

**Why it might help:** the dip buyer adds exposure on pullbacks within a trend, which is exactly when the trend
rules are slowest to add. Its correlation with the trend rules is low, so it diversifies.

**Tests:** zero in a downtrend; positive after a sharp drop in an uptrend; truncation test.

---

## 2.5 Acceleration: is the trend speeding up or fading?

**What:** the change in an EWMAC forecast over the last n days.

```js
export function acceleration(ctx, { f = 32, lag = 21 }) {
  const { c, pv, E } = ctx;
  const fast = E(f), slow = E(4 * f);
  const x = c.map((_, i) => (fast[i] != null && slow[i] != null && pv[i] > 0 ? (fast[i] - slow[i]) / pv[i] : null));
  return x.map((v, i) => (v == null || i < lag || x[i - lag] == null ? null : v - x[i - lag]));
}
```

**Why:** trends that are accelerating tend to continue for a while; trends that have stalled are where trend
followers lose (whipsaw).

**Risk:** acceleration is a noisy derivative, so it turns over a lot. Test it with costs on.

**Expected correlation with EWMAC:** about 0.3–0.5, so it's a genuine diversifier if it has any edge.

---

## 2.6 Trend quality: how straight is the trend?

**What:** the R² of a linear regression of log price on time over the last n days, multiplied by the sign of the
slope.

**Why:** a smooth, steady trend (high R²) is more likely to continue than a jagged one. Clenow's "Stocks on the
Move" ranks stocks by slope × R². Also known as "trend efficiency".

```js
/** Signed R² × annualised slope of log price over n days. O(N) with rolling sums. */
export function trendQuality(ctx, { n = 90 }) {
  const { c } = ctx, N = ctx.n;
  const y = c.map((x) => Math.log(x));
  const out = new Array(N).fill(null);
  // x = 0..n-1 inside each window, so Σx and Σx² are constants.
  const Sx = (n * (n - 1)) / 2, Sxx = ((n - 1) * n * (2 * n - 1)) / 6;
  let Sy = 0, Syy = 0, Sxy = 0;
  for (let i = 0; i < N; i++) {
    // Simple version: recompute the window sums each bar (O(N·n)). See the note below for the O(N) rolling form.
    if (i >= n - 1) {
      Sy = 0; Syy = 0; Sxy = 0;
      for (let k = 0; k < n; k++) { const v = y[i - n + 1 + k]; Sy += v; Syy += v * v; Sxy += k * v; }
      const cov = Sxy - (Sx * Sy) / n, vx = Sxx - (Sx * Sx) / n, vy = Syy - (Sy * Sy) / n;
      if (vx > 0 && vy > 0) {
        const slope = cov / vx, r2 = (cov * cov) / (vx * vy);
        out[i] = Math.sign(slope) * r2 * Math.min(3, Math.abs(slope) * 252 * 10); // scaled; scaleForecasts normalises
      }
    }
  }
  return out;
}
```

(The inner loop makes this O(N × n). That's fine for n = 90 and a few thousand bars. If it shows up in the
profiler, switch to proper rolling sums with an index shift: when the window slides, Sxy changes by
`Sxy − Sy_old + y_out × 0 + (n − 1) × y_in`. Get it right with a test against the brute-force version.)

**Use as a rule or as a filter:**

- **As a rule:** add it to the ensemble like any other rule.
- **As a filter:** multiply the combined forecast by `clip(r2 / 0.5, 0.25, 1)`, which scales down positions in
  choppy markets.

Test both, and count both as trials.

**Tests:** a straight exponential line gives r² ≈ 1 with a positive sign; a pure random walk gives a low average
r²; a straight falling line gives r² ≈ 1 with a negative sign; truncation test; brute-force equality.

---

## 2.7 Volatility regime and the low-volatility effect

**Observation:** across stocks, lower-volatility stocks have historically delivered similar or better returns
than high-volatility ones, so much better *risk-adjusted* returns (Frazzini and Pedersen, "Betting Against Beta";
Ang et al.). Within one asset over time, periods of very high volatility tend to have worse risk-adjusted returns.

**Rule:** a "calm" forecast that is positive when the current volatility is below its own 1-year median.

```js
export function calm(ctx, { n = 252 }) {
  const { dv } = ctx;
  const out = new Array(ctx.n).fill(null);
  const win = [];
  for (let i = 0; i < ctx.n; i++) {
    if (dv[i] == null) continue;
    win.push(dv[i]); if (win.length > n) win.shift();
    if (win.length < n) continue;
    const sorted = [...win].sort((a, b) => a - b);
    const med = sorted[Math.floor(n / 2)];
    out[i] = Math.log(med / dv[i]); // >0 when calmer than usual
  }
  return out;
}
```

**Caution:** the vol-targeted position sizing *already* cuts exposure when volatility is high. This rule may
double-count. Check its correlation with the position size, and its incremental contribution in the ensemble.

---

## 2.8 Skewness: avoid lottery tickets

**Observation:** assets with highly positive recent return skewness (lottery-like) tend to underperform
afterwards (Boyer, Mitton and Vorkink; Bali, Cakici and Whitelaw's "MAX" effect).

**Rule:** the negative of the rolling 60-day skewness of daily returns.

```js
export function negSkew(ctx, { n = 60 }) {
  const { r } = ctx; const out = new Array(ctx.n).fill(null);
  for (let i = n; i < ctx.n; i++) {
    let m = 0; for (let k = i - n + 1; k <= i; k++) m += r[k]; m /= n;
    let s2 = 0, s3 = 0;
    for (let k = i - n + 1; k <= i; k++) { const d = r[k] - m; s2 += d * d; s3 += d * d * d; }
    const sd = Math.sqrt(s2 / n);
    out[i] = sd > 0 ? -(s3 / n) / sd ** 3 : 0;
  }
  return out;
}
```

**Expected:** weak on its own, nearly uncorrelated with trend. Mostly useful cross-sectionally (ranking stocks
against each other, Part 4.2), less so in time series. Expect it to get a small weight or zero.

---

## 2.9 Residual momentum (for single stocks)

**What:** momentum of a stock's return *after removing the market's contribution*.

**Why:** plain momentum in stocks partly just bets on the market (beta). Residual momentum (Blitz, Huij and Martens,
2011) isolates the stock-specific trend, has about half the volatility, and crashes less.

**Steps:**

1. For each day `i`, regress the stock's daily returns on SPY's daily returns over the previous 252 days:
   `r_stock = α + β × r_SPY + ε`.
2. Residuals `ε` for the last 252 days (skipping the last 21) are summed and divided by their standard deviation.
3. That ratio is the forecast.

```js
/** ctx.bench must hold the aligned benchmark closes (same dates). */
export function residualMomentum(ctx, { n = 252, skip = 21, beta = 252 }) {
  const { r } = ctx, rb = ctx.benchR;
  if (!rb) return new Array(ctx.n).fill(null);
  const out = new Array(ctx.n).fill(null);
  for (let i = Math.max(n, beta); i < ctx.n; i++) {
    let mx = 0, my = 0;
    for (let k = i - beta + 1; k <= i; k++) { mx += rb[k]; my += r[k]; }
    mx /= beta; my /= beta;
    let sxy = 0, sxx = 0;
    for (let k = i - beta + 1; k <= i; k++) { sxy += (rb[k] - mx) * (r[k] - my); sxx += (rb[k] - mx) ** 2; }
    const b = sxx > 0 ? sxy / sxx : 1, a = my - b * mx;
    let sum = 0, ss = 0, cnt = 0;
    for (let k = i - n + 1; k <= i - skip; k++) { const e = r[k] - a - b * rb[k]; sum += e; ss += e * e; cnt++; }
    const sd = Math.sqrt(ss / Math.max(1, cnt - 1));
    out[i] = sd > 0 ? sum / (sd * Math.sqrt(cnt)) : 0;
  }
  return out;
}
```

**Data requirement:** benchmark bars aligned by date. Use `alignSeries` from `portfolio.js` to align on common
dates, and fill `ctx.benchR`. Note that `beta` uses data up to `i` and the residuals use the same fitted
`α, β`. That's fine: everything ends at `i`, with no look-ahead.

**Only for stocks.** For ETFs, the benchmark *is* the market, and the residual is mostly noise.

---

## 2.10 Distance from the 52-week high

**What:** `close ÷ max(high over 252 days)`. A value near 1 means near the high.

**Why:** George and Hwang (2004) found that nearness to the 52-week high predicts returns better than past
returns, plausibly because investors anchor on the high and underreact as price approaches it.

```js
export function nearHigh(ctx, { n = 252 }) {
  const { bars, c } = ctx; const out = new Array(ctx.n).fill(null);
  const q = [];
  for (let i = 0; i < ctx.n; i++) {
    while (q.length && bars[q.at(-1)].h <= bars[i].h) q.pop();
    q.push(i); if (q[0] <= i - n) q.shift();
    if (i >= n - 1) out[i] = c[i] / bars[q[0]].h - 0.85; // centred near the typical value; scaling handles units
  }
  return out;
}
```

Correlated with breakout, so check it doesn't just duplicate Breakout 160.

---

## 2.11 Calendar effects: turn of the month

**Observation:** in US stocks a large share of monthly returns has historically come in the window from the last
trading day of a month to the third trading day of the next (Ariel 1987; Lakonishok and Smidt; McConnell and Xu,
2008). The likely cause is pension and payroll flows.

**Rule:** +1 on the last trading day and the first three trading days of each month, 0 otherwise.

**Caution:**

- Published calendar effects tend to weaken after publication.
- The rule trades about 12 round trips a year, so costs matter.
- Use it only as a small **overlay**: add a little exposure during the window when the trend is positive, never
  as a standalone strategy.
- Count it as one trial. Don't test five calendar variants and keep the best.

```js
export function turnOfMonth(ctx, { before = 1, after = 3 }) {
  const { bars } = ctx; const N = ctx.n;
  const month = bars.map((b) => b.t.slice(0, 7));
  // Index of each bar within its month, from the start and from the end.
  // Note: "is this the last day of the month" needs tomorrow's date. Using the trading calendar
  // (calendar.js) for known month ends is allowed; peeking at bars[i+1] is not.
  const out = new Array(N).fill(0);
  let startIdx = 0;
  for (let i = 0; i < N; i++) {
    if (i && month[i] !== month[i - 1]) startIdx = i;
    const dayOfMonth = i - startIdx; // 0-based trading day in month
    if (dayOfMonth < after) out[i] = 1;
    if (isLastTradingDaysOfMonth(bars[i].t, before)) out[i] = 1;
  }
  return out;
}
```

Implement `isLastTradingDaysOfMonth` with `calendar.js` (holidays known in advance), not by looking at the next
bar. **Add a test that fails if the function reads `bars[i + 1]`**: compute on a prefix ending exactly at a
month's last day, and check it still flags that day.

---

## 2.12 Fundamental quality gate (single stocks)

Compass already computes **Altman Z''** and **Beneish M** from SEC XBRL filings.

**Rules:**

- **Distress filter:** if Altman Z'' < 1.1 (the distress zone), cap the forecast at 0 (no long position).
- **Manipulation filter:** if Beneish M > −1.78 (the likely-manipulator zone), cap the forecast at 0.
- **Quality score (optional):** Piotroski F-score (0–9) from the same filings. Above 7 adds a small positive
  tilt; below 3 caps at 0.

**Point-in-time requirement:** use the **filing date** (`filed`) from SEC, not the period end. A 10-K for
fiscal 2023 filed in February 2024 can only affect positions from February 2024 on.

```js
/** fundamentals: [{ filed: 'YYYY-MM-DD', altmanZ, beneishM, fscore }] sorted by filed. */
export function qualityGate(ctx, fundamentals) {
  const out = new Array(ctx.n).fill(null);
  let j = -1;
  for (let i = 0; i < ctx.n; i++) {
    const day = ctx.bars[i].t.slice(0, 10);
    while (j + 1 < fundamentals.length && fundamentals[j + 1].filed <= day) j++;
    if (j < 0) continue;
    const f = fundamentals[j];
    const distressed = f.altmanZ != null && f.altmanZ < 1.1;
    const manip = f.beneishM != null && f.beneishM > -1.78;
    out[i] = distressed || manip ? 0 : 1; // multiplier on the long forecast
  }
  return out;
}
```

Apply it as a **multiplier** on the combined forecast, not as a rule in the weights.

**Expected effect:** few days affected for large caps, but it may avoid the worst blow-ups. Measure the effect on
the worst 5% of months, not just on Sharpe.

---

## 2.13 Macro regime tilt

Compass has point-in-time FRED data (`api/macro.js`, first releases with `?asOf=`).

**Candidate signals:**

- **Yield curve:** the 10-year minus 3-month Treasury spread. An inverted curve has preceded US recessions.
- **Credit spreads:** the BAA–Treasury spread, which widens in stress.
- **Unemployment trend:** the Sahm-style rule, where the 3-month average unemployment rises 0.5 points above its
  12-month low.

**Use:** a **risk dial** on equity exposure, between 0.5 and 1. Never a standalone strategy.

```js
// riskDial in [0.5, 1]: 1 normally; lower when two or more stress signals are on.
export function macroDial(macroAsOf) {
  const stress = [
    macroAsOf.curve10y3m != null && macroAsOf.curve10y3m < 0,
    macroAsOf.creditSpreadZ != null && macroAsOf.creditSpreadZ > 1.5,
    macroAsOf.sahm != null && macroAsOf.sahm >= 0.5,
  ].filter(Boolean).length;
  return stress >= 2 ? 0.5 : stress === 1 ? 0.8 : 1;
}
```

**Strong caution:** there are only a handful of US recessions since 1970, so any macro rule is fitted to maybe 7
events. Its statistical evidence will always be weak. Judge it by whether it cut drawdowns in the 2008 and 2020
crashes **without** being tuned on them. Fix its thresholds from the literature before looking at results, and
never adjust them afterwards.

---

## 2.14 Rules to NOT add (and why)

| Idea | Why not |
|---|---|
| Hundreds of indicator combinations (RSI × MACD × Stochastic...) | Pure data mining; DSR will kill it, and it should |
| Candlestick patterns | Weak evidence, many free parameters, high turnover |
| Fibonacci levels | No mechanism; self-fulfilling at best |
| Support/resistance from "visual" levels | Hard to define without look-ahead |
| Intraday or tick signals | Compass only has daily bars |
| Social sentiment scraped from the web | No point-in-time history, so it can't be backtested honestly |
| News sentiment from the LLM | Look-ahead risk (the model was trained on later text) and no stable history |
| Any rule found by searching > 20 variants with no prior reason | The trials ledger will show it's likely luck |

## 2.15 Rule family summary

| Rule | Family | Speed | Cost sensitivity | Expected correlation with EWMAC 32 | Status |
|---|---|---|---|---|---|
| EWMAC 8/32 | trend | fast | high | 0.8 | keep, cost-check |
| EWMAC 16/64 | trend | medium | medium | 0.95 | keep |
| EWMAC 32/128 | trend | slow | low | 1.0 | keep |
| EWMAC 64/256 | trend | very slow | very low | 0.9 | keep |
| Breakout 20/80/160 (smoothed) | trend | fast→slow | medium | 0.8 | improve (2.2) |
| Momentum 126/252 (12-1) | trend | slow | low | 0.8 | improve (2.3) |
| Trend dip | reversion-in-trend | fast | high | 0.2 | new (2.4) |
| Acceleration | trend change | medium | high | 0.4 | new, test (2.5) |
| Trend quality | trend filter | slow | low | 0.6 | new (2.6) |
| Calm | volatility | slow | low | 0.1 | test, may double-count (2.7) |
| Neg skew | distribution | slow | low | 0.0 | cross-sectional mainly (2.8) |
| Residual momentum | stock-specific trend | slow | low | 0.5 | stocks only (2.9) |
| Near 52-week high | anchoring | slow | low | 0.7 | test vs Breakout 160 (2.10) |
| Turn of month | calendar | fixed | medium | 0.0 | small overlay (2.11) |
| Quality gate | fundamentals | quarterly | none | n/a | multiplier, stocks (2.12) |
| Macro dial | macro | monthly | none | n/a | risk dial, weak evidence (2.13) |

**Rule of thumb for the whole set:** adding rules with low correlation helps only if each one has *some* edge.
Adding a zero-edge rule adds noise to the weight estimates. The weight method in Part 3.3 must be able to give a
useless rule zero weight, and shrinkage must stop it from giving a lucky rule too much.

---

# PART 3. TURNING SIGNALS INTO POSITIONS

Good signals are wasted by bad plumbing. Many professional trend followers would say most of the gain from a
well-built system comes from this part: how forecasts are scaled, combined, sized, buffered and risk-managed.

The order of operations, which matches `quantModel`:

```
raw rule values
  → 3.1 scale each rule (average |f| = 10, cap ±20)
  → 3.2 map nonlinearly (optional)
  → 3.3 combine with weights
  → 3.3 multiply by the diversification multiplier (FDM)
  → smooth
  → 3.5 divide by a volatility forecast, times the volatility target
  → 3.6 apply the long-bias floor (optional)
  → 3.7 apply the leverage cap
  → 3.8 apply risk overlays (drawdown, volatility regime, macro dial, quality gate)
  → 3.9 buffer (trade only big enough changes)
  → 3.4 pay costs
```

---

## 3.1 Forecast scaling: get the units right

**Now:** each rule's forecast is multiplied by `10 ÷ (mean |f| so far)`, using an expanding window that starts
after 250 observations, and capped at ±20.

**Issues and improvements:**

1. **Per-instrument scaling is noisy.** With 250–1,000 observations, the mean |f| of a slow rule (EWMAC 64/256)
   is based on very few independent swings, so its scale wanders.
   - **Improvement: pool the scalar across instruments.** Compute the scalar for each rule across every symbol
     in the universe (on the training data only), and use that fixed scalar for all symbols.
   - Carver recommends this: forecast scalars should be similar across instruments because rules are already
     volatility-normalised.
2. **Early warm-up.** The first 250 days produce no forecast at all.
   - **Improvement:** with pooled scalars, a symbol can trade as soon as its rule has enough history for the
     rule itself (e.g. 256 days for EWMAC 64/256), not 250 more on top.
3. **The cap at ±20 is binding rarely, and that's fine.** Keep it; it stops a single freak value dominating.

### Pooled scalars: implementation

```js
// scalars.js — fixed forecast scalars estimated once on the TRAINING window across a universe.
// Store the result in research/scalars.json with its date and universe, and load it at runtime.
import { rawForecasts } from './quant.js';

export function estimateScalars(universeBars, { trainFrac = 0.7 } = {}) {
  const sums = new Map(), counts = new Map();
  for (const bars of universeBars) {
    const cut = Math.floor(bars.length * trainFrac);
    const { names, raw } = rawForecasts(bars.slice(0, cut));
    names.forEach((name, k) => {
      for (const x of raw[k]) {
        if (x == null || !Number.isFinite(x)) continue;
        sums.set(name, (sums.get(name) || 0) + Math.abs(x));
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    });
  }
  const out = {};
  for (const [name, s] of sums) out[name] = s > 0 ? (10 * counts.get(name)) / s : null;
  return out; // { 'EWMAC 8/32': 3.9, ... }
}

/** Apply fixed scalars; falls back to the expanding method for rules without a stored scalar. */
export function applyScalars(names, raw, scalars, fallback) {
  return raw.map((xs, k) => {
    const s = scalars?.[names[k]];
    if (!(s > 0)) return fallback(xs);
    return xs.map((x) => (x == null ? null : Math.max(-20, Math.min(20, x * s))));
  });
}
```

**Look-ahead note:** scalars estimated on the training window of the universe are *fixed* during the holdout.
That's legitimate, because they're chosen from training data only. Store the training cut date in
`research/scalars.json`, and add a test that `estimateScalars` never reads bars after the cut.

**Tests:**

- Pooled scalars for EWMAC are positive and within a factor of 3 of each other across speeds. (They differ,
  because faster rules have smaller raw values.)
- With the scalar file absent, behaviour equals v3 (equivalence test).

---

## 3.2 Nonlinear forecast mapping

**Idea:** the relationship between forecast strength and future return is often not linear.

- **Very weak forecasts** are mostly noise, but still cause trading. Setting them to zero saves costs.
- **Very strong forecasts** often mark the end of a trend (exhaustion), so the expected return may flatten or
  fall.

**Options to test (each counts as a trial):**

1. **Dead zone:** `f' = 0` if `|f| < 2`, else `f`.
2. **Soft cap:** `f' = 20 × tanh(f ÷ 20)`.
3. **Double-hump (Carver):** full strength between 5 and 15, tapering above 15 toward 0 at 30. Carver tested
   this and found it slightly worse for most rules, so treat it as low-priority.

```js
export const MAPPINGS = {
  linear: (f) => f,
  deadzone: (f, z = 2) => (Math.abs(f) < z ? 0 : f),
  softcap: (f) => 20 * Math.tanh(f / 20),
};
```

**How to check if mapping matters, before building it in:**

1. On the training window, pool (forecast, next-21-day return ÷ vol) pairs across symbols.
2. Bucket forecasts into deciles.
3. Plot the mean forward risk-adjusted return per decile.

If the line is straight, keep linear mapping. Only bend it if the curve clearly bends in a way that appears in
most symbols. This analysis is cheap and stops wasted trials.

```js
// evaluate.js
/** Mean forward risk-adjusted return by forecast decile. pairs: [{ f, fwd }]. */
export function forecastResponse(pairs, buckets = 10) {
  const xs = pairs.filter((p) => p.f != null && p.fwd != null).sort((a, b) => a.f - b.f);
  const out = [];
  for (let b = 0; b < buckets; b++) {
    const lo = Math.floor((b * xs.length) / buckets), hi = Math.floor(((b + 1) * xs.length) / buckets);
    const slice = xs.slice(lo, hi);
    const mean = (k) => slice.reduce((s, p) => s + p[k], 0) / (slice.length || 1);
    out.push({ bucket: b + 1, f: mean('f'), fwd: mean('fwd'), n: slice.length });
  }
  return out;
}
```

**UI:** show this curve in Strategy Lab as a small chart, "How strong forecasts paid off". It's educational and
honest.

---

## 3.3 Combining rules: weights you can trust

### 3.3.1 The problem with mean-variance

Mean-variance (`w ∝ Σ⁻¹ μ`) is optimal *if you know μ and Σ exactly*. With estimates:

- **μ (mean rule return) is extremely noisy.** To estimate a Sharpe ratio of 0.3 with a standard error of 0.1
  takes about 100 years of daily data. With 1–3 years in the window, μ is almost pure noise.
- **Σ⁻¹ amplifies noise** when rules are correlated, as trend rules are (0.8–0.95).
- **Result:** weights swing monthly, and weight concentrates on recently lucky rules. That's
  "error maximisation" (Michaud, 1989).

### 3.3.2 Better options, from simplest to most complex

| Method | How | Pros | Cons |
|---|---|---|---|
| Equal weights | 1/K | Zero estimation error | Ignores costs and correlation |
| Equal by family | Split equally across families (trend, reversion...), then equally within | Avoids overweighting the 4 near-identical EWMACs | Still ignores edge |
| Handcrafted (Carver) | Group by correlation, equal-weight within groups, then across groups | Robust, intuitive | Some judgement |
| Inverse variance of rule returns | `w ∝ 1/σ²ₖ` | Simple, stable | Ignores correlation and edge |
| Hierarchical risk parity (HRP, López de Prado) | Cluster by correlation, allocate by inverse variance down the tree | No matrix inversion, stable | More code |
| Shrunk mean-variance | Mean-variance, then shrink toward equal weights | Keeps some information from μ | Still noisy |
| Bootstrapped mean-variance | Average mean-variance weights over many bootstrap resamples | Smooths noise (Michaud resampling) | Slow |

**Recommendation:** implement **handcrafted-by-correlation** as the new default for v3.1, with shrunk
mean-variance as an option. Test both on training data.

### 3.3.3 Shrinkage toward equal weights

```js
/** Blend mean-variance weights toward equal weights. More history → more trust in mean-variance. */
export function shrinkWeights(wMV, nDays, { half = 750, cap = 0.4 } = {}) {
  const K = wMV.length;
  if (!K) return wMV;
  const a = nDays / (nDays + half);               // 0 with no history, 0.5 at `half` days, → 1 with lots
  const eq = 1 / K;
  let w = wMV.map((x) => a * x + (1 - a) * eq);
  w = capAndRenormalise(w, cap);
  return w;
}

/** Cap each weight, redistribute the excess proportionally to uncapped weights; repeat until stable. */
export function capAndRenormalise(w, cap) {
  const K = w.length;
  if (cap * K < 1) cap = 1 / K;                    // impossible cap: fall back to equal
  let x = [...w];
  for (let iter = 0; iter < 20; iter++) {
    const s = x.reduce((a, v) => a + v, 0);
    x = x.map((v) => v / s);
    const over = x.map((v) => v > cap + 1e-12);
    if (!over.some(Boolean)) break;
    const excess = x.reduce((a, v, i) => a + (over[i] ? v - cap : 0), 0);
    const freeSum = x.reduce((a, v, i) => a + (over[i] ? 0 : v), 0);
    x = x.map((v, i) => (over[i] ? cap : freeSum > 0 ? v + (excess * v) / freeSum : v));
  }
  return x;
}
```

**Tests:**

- Weights sum to 1 (within 1e-9).
- All weights are ≥ 0 and ≤ the cap.
- With `nDays = 0` the weights are equal.
- With `nDays → ∞` and no cap binding, the weights equal the mean-variance weights.
- An impossible cap (K × cap < 1) gives equal weights instead of looping forever.

### 3.3.4 Handcrafted weights by correlation

**Algorithm:**

1. Compute the rules' forecast correlation matrix on the training data. This uses **forecasts**, not returns:
   forecast correlations are far more stable.
2. Cluster with a simple agglomerative method: repeatedly merge the two most correlated clusters until no pair
   is above 0.7, or until there are 3–5 clusters.
3. Give each cluster equal weight. Within a cluster, give each rule equal weight.
4. Optionally scale each rule's weight by a cost penalty (Part 3.4).

```js
/** Agglomerative clustering on a correlation matrix; average linkage. Returns array of clusters (index arrays). */
export function clusterRules(corr, threshold = 0.7) {
  let clusters = corr.map((_, i) => [i]);
  const link = (A, B) => {
    let s = 0; for (const i of A) for (const j of B) s += corr[i][j];
    return s / (A.length * B.length);
  };
  for (;;) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < clusters.length; i++) for (let j = i + 1; j < clusters.length; j++) {
      const l = link(clusters[i], clusters[j]);
      if (l > best) { best = l; bi = i; bj = j; }
    }
    if (best < threshold || clusters.length <= 2) break;
    clusters[bi] = clusters[bi].concat(clusters[bj]);
    clusters.splice(bj, 1);
  }
  return clusters;
}

export function handcraftedWeights(corr, threshold = 0.7) {
  const K = corr.length, w = new Array(K).fill(0);
  const cl = clusterRules(corr, threshold);
  for (const c of cl) for (const i of c) w[i] = 1 / cl.length / c.length;
  return { w, clusters: cl };
}
```

**Expected clusters for the current rules:**

- Slow trend: EWMAC 32/128, EWMAC 64/256, Momentum 252, Breakout 160.
- Medium trend: EWMAC 8/32, EWMAC 16/64, Breakout 80, Momentum 126.
- Fast: Breakout 20, and possibly EWMAC 8/32.
- Reversion: Reversal 5, Trend dip.

Each cluster then gets about a quarter, and the reversion rules no longer get either zero or a huge weight.

**Tests:** two identical rules plus one independent rule give weights ¼, ¼, ½; weights sum to 1; the result is
deterministic.

### 3.3.5 Hierarchical Risk Parity (optional)

Implement only if handcrafted weights look promising but you want a fully data-driven version.

1. Distance `d_ij = sqrt(0.5 × (1 − ρ_ij))`.
2. Single-linkage clustering, giving a dendrogram.
3. Quasi-diagonalise: order the rules by the dendrogram leaves.
4. Recursive bisection: split the ordered list in half, allocate between the halves in inverse proportion to each
   half's variance (inverse-variance weights within each half), and recurse.

It's about 80 lines of JS. Test it against a published small example (for instance López de Prado's 10-asset
toy). Keep it optional.

### 3.3.6 Should weights be refitted at all?

Consider **fixed weights chosen once on the training data**, never refitted during the holdout.

- **Pros:** no estimation noise during live use, and complete transparency.
- **Cons:** can't adapt if a rule stops working.

A good compromise: refit **yearly**, not monthly, with heavy shrinkage. Count the refit schedule as a design
choice (one trial), not something to tune.

### 3.3.7 Forecast Diversification Multiplier, done right

**Now:** `FDM = 1 ÷ √(wᵀ C w)`, capped at 2.5, with C estimated from rule *returns*.

**Improvement:** compute C from **forecasts** (more stable), floor negative correlations at 0 (Carver's
recommendation, which avoids over-boosting from unstable negative correlations), and smooth the FDM over time
with an EMA so it doesn't jump at each refit.

```js
export function fdmFromForecasts(F, w, { cap = 2.5 } = {}) {
  // F: K arrays of forecasts aligned in time (nulls skipped pairwise)
  const K = F.length;
  const C = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let i = 0; i < K; i++) for (let j = i; j < K; j++) {
    const rho = i === j ? 1 : Math.max(0, corrPairwise(F[i], F[j]));
    C[i][j] = C[j][i] = rho;
  }
  let q = 0;
  for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) q += w[i] * w[j] * C[i][j];
  return q > 0 ? Math.min(cap, 1 / Math.sqrt(q)) : 1;
}
```

**Test:** K identical rules give FDM 1; K independent rules with equal weights give FDM √K (capped).

---

## 3.4 Costs inside the model

### 3.4.1 Rule-level costs before weighting

**Now:** weights are chosen on rule returns *before* costs.

**Fix:** for each rule `k`, its daily return net of its own trading cost is

```
r_k,t = pos_k,t−1 × r_t − |pos_k,t − pos_k,t−1| × costPerSide
```

where `pos_k = clip(f_k / 10, 0, 2) × σ* / σ` (the same sizing as the full model, long-only). This makes fast
rules pay for their trading inside the weight estimate.

```js
/** Daily rule returns net of the rule's own trading costs (long-only, vol-targeted like the model). */
export function ruleReturnsNet(forecast, r, vol, volTarget, costPerSide) {
  const N = r.length, out = new Array(N).fill(null);
  let prev = 0;
  for (let t = 1; t < N; t++) {
    const f = forecast[t - 1], v = vol[t - 1];
    if (f == null || !(v > 0)) { out[t] = null; continue; }
    const pos = Math.min(1, Math.max(0, Math.min(2, f / 10)) * (volTarget / v));
    out[t] = prev * r[t] - Math.abs(pos - prev) * costPerSide;
    prev = pos;
  }
  return out;
}
```

(The position decided from yesterday's forecast earns today's return; the trade into today's position is charged
when it happens. Keep the timing consistent with `targetBacktest`, and test it against it with a single rule.)

### 3.4.2 A realistic cost model

| Instrument | Typical half-spread | Impact for small size | Suggested `costBps` per side |
|---|---|---|---|
| SPY, QQQ, IWM | 0.1–0.5 bp | ~0 | 1–2 |
| Sector ETFs, TLT, GLD | 0.5–2 bp | ~0 | 2–4 |
| Large-cap stocks | 1–3 bp | ~0–2 | 3–5 |
| Mid-caps | 3–10 bp | 2–10 | 8–15 |
| Small-caps | 10–50 bp | 10+ | 20–50 |

Compass's new `spreadBps` + `impactBps` options in `backtest()` support this. **Add a per-symbol default** from a
small table (by liquidity bucket) so the league and research harness use realistic costs automatically, and
always report results at both the realistic cost and double it.

### 3.4.3 Turnover budget

Set a hard rule: **the annual cost drag (turnover × cost per side) must stay under 1/3 of the expected gross
return (expected Sharpe × volatility).** Example: an expected gross Sharpe of 0.4 at 15% volatility is 6% a year,
so the drag must stay under 2%, which at 5 bps per side means turnover under 40× a year. In practice, anything
above about 20× a year deserves a closer look. v3 runs at 5.6×, a drag of about 0.3% a year.

---

## 3.5 Volatility forecasting

Sizing divides by a volatility forecast. Better volatility forecasts give steadier risk, which raises
risk-adjusted returns even with no change in signal.

**Now:** `σ = 0.7 × σ_EWMA36 + 0.3 × σ_EWMA252`, annualised.

**Options to test:**

1. **Volatility floor:** never assume volatility below the 5th percentile of its own 10-year history (or below
   5% a year for equities). This prevents huge positions after a quiet spell, which is exactly when volatility
   tends to spike.
2. **Asymmetric response (leverage effect):** volatility tends to rise more after falls than after rises. A
   simple fix: compute EWMA on `max(r, 0)²` and `min(r, 0)²` separately, and weight the downside one more.
   Or implement GJR-GARCH(1,1), Part 3.5.1.
3. **Range-based volatility:** Parkinson or Garman–Klass estimators use high and low, not just close-to-close.
   They're roughly 5× more efficient (less noisy) for the same window.

```js
/** Garman–Klass daily variance per bar; EWMA it like returns. Uses o, h, l, c of the same bar. */
export function garmanKlass(bars) {
  return bars.map((b) => {
    if (!(b.h > 0 && b.l > 0 && b.o > 0 && b.c > 0)) return null;
    const hl = Math.log(b.h / b.l), co = Math.log(b.c / b.o);
    return 0.5 * hl * hl - (2 * Math.log(2) - 1) * co * co;
  });
}
```

**Caution with range estimators:** they ignore overnight gaps. Combine with close-to-close for robustness, e.g.
`σ² = 0.5 × GK + 0.5 × close-to-close`. Demo bars have synthetic highs and lows, so check this only on real data.

**How to judge a volatility forecast (no strategy needed):**

1. For each day, record the forecast `σ̂_t` and the realised volatility over the next 21 days, `σ_t+1..t+21`.
2. Compute QLIKE loss: `mean( σ²/σ̂² − ln(σ²/σ̂²) − 1 )`. Lower is better, and it penalises under-forecasting.
3. Pick the volatility model with the lowest QLIKE on the training window across the universe.

This is clean, because it doesn't touch strategy returns and so doesn't use up trading-strategy trials.

### 3.5.1 GJR-GARCH(1,1) (optional)

```
σ²_t = ω + (α + γ·1[r_t−1 < 0]) · r²_t−1 + β · σ²_t−1
```

Fit ω, α, β, γ by maximum likelihood on the training window. A simple grid search over α ∈ [0.01, 0.15],
γ ∈ [0, 0.15], β ∈ [0.8, 0.98], with ω from variance targeting, is enough. Only adopt it if QLIKE beats the blended
EWMA by more than 5%. In practice EWMA blends are hard to beat out of sample.

---

## 3.6 The long-bias floor

**Problem (from Part 1.2):** v3 is often partly in cash during uptrends, because `F/10 × σ*/σ < 1`.

**Option A: floor in uptrends.** When the combined forecast is positive, hold at least `floor × σ*/σ`
(capped at 1).

```js
// inside quantModel, after computing the vol-scaled target
const scaled = Math.max(0, Math.min(2, F / 10)) * (vt / vol[i]);
let target = Math.min(1, scaled);
if (p.floor > 0 && F > 0) target = Math.max(target, Math.min(1, p.floor * (vt / vol[i])));
```

**Option B: forecast offset.** Add a constant `+k` to the combined forecast for asset classes with a long-run
positive risk premium (stocks, bonds). This is honest about a real economic prior, the equity risk premium,
rather than a fitted parameter. `k = 3` (about 30% of an average forecast) is a reasonable prior. Don't tune it.

**Option C: core plus satellite.** Hold a fixed core `c` of buy-and-hold (e.g. 50%) and run the trend model on the
remaining `1 − c`. This is easy to explain, robust, and directly trades off "beat buy-and-hold in bull markets"
against "cut drawdowns in bear markets".

**Which to test:** at most 3 variants: `floor ∈ {0.3, 0.5}` and `offset k = 3`. Count them as trials.

**What to expect:**

- Higher return and higher drawdown than v3, so Sharpe may rise or fall.
- More rivals beaten on the league on a drifting market, since the floor raises exposure.
- **Judge it on Sharpe and on the worst month**, not on total return.

---

## 3.7 Leverage, carefully (option, default off)

**Idea:** when an asset is calmer than the volatility target (e.g. a bond ETF at 7% volatility with a 20%
target), the model wants more than 100% exposure but is capped at 1.

**Option:** allow up to `maxLev` (e.g. 1.5) **only** for assets whose long-run volatility is below half the
target.

**Rules:**

- Paper only, and clearly labelled "uses leverage".
- Charge a financing cost: the risk-free rate (FRED `DTB3`) plus 1% a year on the borrowed part.
- Report results with and without leverage.

```js
const maxLev = p.maxLev ?? 1;
target = Math.min(maxLev, target);
// in targetBacktest: daily financing cost on (target − 1)+ at (rf + 1%)/252
```

**Caution:** leverage raises returns and drawdowns proportionally, but not Sharpe. It doesn't make a bad
strategy good. Its only legitimate use is to let a diversified portfolio of low-volatility assets reach the
same risk as stocks. Keep it off for single equities.

---

## 3.8 Risk overlays

Overlays don't change the forecast. They scale the final position down in dangerous conditions. They are
mainly for **drawdown control**, and usually cost a little Sharpe.

### 3.8.1 Drawdown overlay

Scale the target down as the **strategy's own** equity drawdown deepens.

```
scale = clip(1 − (dd − ddStart) / (ddFull − ddStart), minScale, 1)
```

- Example: `ddStart = 10%`, `ddFull = 30%`, `minScale = 0.25`.
- The drawdown at decision time `i` uses equity up to the close of `i`. It must be computed inside
  `targetBacktest`, because it depends on the strategy's own past results.

```js
// in targetBacktest, before deciding the next target:
peak = Math.max(peak, equity);
const dd = 1 - equity / peak;
let scale = 1;
if (p.ddStart != null) {
  scale = Math.max(p.ddMin ?? 0.25, Math.min(1, 1 - (dd - p.ddStart) / ((p.ddFull ?? 0.3) - p.ddStart)));
}
const tgt = rawTarget[i] * scale;
```

**Known problem:** drawdown overlays often **reduce exposure right before the recovery**, which hurts. Test on
the regime-switch synthetic series (Part 1.4): it should cut losses during the crash, but measure how much of
the recovery it misses.

### 3.8.2 Volatility-regime overlay

Already partly covered by vol targeting. An extra overlay could cut exposure when **correlations between assets
spike** (in a portfolio), since diversification fails in crises. This is relevant only to the multi-asset
portfolio (Part 4.1).

### 3.8.3 Stop-losses: usually don't

Fixed stop-losses on a continuous-position model add turnover and whipsaw. Evidence on stop-losses for trend
systems is mixed. The vol-targeted continuous position is already a "soft stop": as the trend weakens, the
forecast falls, and the position shrinks smoothly. **Don't add hard stops to Quant v3.1.**

### 3.8.4 Overlay accounting

Report three numbers for every overlay:

1. Sharpe with and without the overlay.
2. Max drawdown with and without.
3. **Worst 12-month return** with and without, which is what people actually feel.

Adopt an overlay if it cuts max drawdown by 20% or more relative, at a Sharpe cost under 0.05.

---

## 3.9 Buffering (no-trade zone)

**Now:** trade only when the target moves by more than 10% of the account.

**Improvement: volatility-aware buffer.** Carver's version: the buffer is a fraction of the **average** position,
not the account, e.g. ±10% of `σ*/σ` (the position at a forecast of 10). When trading, trade only **to the edge**
of the buffer, not all the way to the target. This cuts turnover further with very little tracking error.

```js
// buffer around the target; trade to the nearest edge
const avgPos = Math.min(1, volTarget / vol[i]);
const B = (p.bufferFrac ?? 0.1) * avgPos;
const lo = target - B, hi = target + B;
let next = current;
if (current < lo) next = lo;
else if (current > hi) next = hi;
```

**Test:** turnover with "trade to edge" is lower than "trade to target", and the tracking difference in returns
is small (under 0.5% a year on synthetic trend data).

---

## 3.10 Putting Part 3 together: Quant v3.1 parameter table

| Parameter | Meaning | v3 value | v3.1 default | Options to test (trials) |
|---|---|---|---|---|
| `scalars` | forecast scaling | expanding per symbol | pooled (training) | {per-symbol, pooled} = 1 trial |
| `mapping` | forecast mapping | linear | linear | {deadzone} only if the response curve says so |
| `weights` | combination | shrunk mean-variance, monthly | handcrafted, yearly | {handcrafted, shrunk MV + cap} = 2 |
| `ruleCosts` | costs in weights | off | on | 1 |
| `fdmFrom` | FDM source | returns | forecasts, ρ ≥ 0 | 1 |
| `volModel` | vol forecast | 0.7·σ36 + 0.3·σ252 | same + floor | {+floor, +GK blend} = 2 (via QLIKE, not trading trials) |
| `floor` | long bias | 0 | 0 | {0.3, 0.5, offset 3} = 3 |
| `maxLev` | leverage | 1 | 1 | portfolio only |
| `ddStart` | drawdown overlay | off | off | {10%/30%} = 1 |
| `bufferFrac` | buffer | 10% of account | 10% of avg position, trade to edge | 1 |

**Maximum trading trials for v3.1: about 12.** Write them all into `research/trials.json`. With 12 trials, the
Deflated Sharpe threshold rises noticeably, so the winner must be clearly better, which is exactly the point.

---

# PART 4. PORTFOLIO, MACHINE LEARNING, EXECUTION AND VALIDATION

## 4.1 The multi-asset trend portfolio (the biggest lever)

### 4.1.1 Why this matters most

Take a trend model with a Sharpe of 0.3 on each of N assets whose returns have average pairwise correlation ρ.
The portfolio Sharpe is roughly:

```
SR_portfolio ≈ SR_single × √( N ÷ (1 + (N − 1) × ρ) )
```

| N assets | ρ = 0.8 (all US equity ETFs) | ρ = 0.3 (stocks, bonds, gold, intl) | ρ = 0.1 (very diverse) |
|---|---|---|---|
| 1 | 0.30 | 0.30 | 0.30 |
| 5 | 0.33 | 0.47 | 0.64 |
| 10 | 0.33 | 0.53 | 0.80 |
| 20 | 0.33 | 0.56 | 0.90 |

The lesson: **adding more US equity ETFs barely helps, while adding genuinely different assets helps a lot.**
Moreover, trend *signals* on different assets are less correlated than the assets themselves, because trends turn
at different times, so the real gain is often larger than the table suggests.

This is the core reason professional trend followers trade 50–200 futures markets. Compass can approximate it
with ETFs.

### 4.1.2 The ETF universe for a diversified trend portfolio

| Bucket | ETFs (examples) | Why |
|---|---|---|
| US equity | SPY, QQQ, IWM | Core equity risk premium |
| International equity | EFA, EEM, EWJ, FXI | Different cycles |
| US sectors (optional) | XLE, XLK, XLU, XLV, XLF | Sector trends |
| Government bonds | SHY, IEF, TLT | Often rise when stocks fall |
| Inflation-linked | TIP | Inflation regime |
| Credit | LQD, HYG | Credit cycle |
| Gold and precious metals | GLD, SLV | Crisis and inflation hedge |
| Broad commodities | DBC, USO, DBA | Inflation, supply shocks |
| Currencies | UUP (dollar), FXE, FXY | Currency trends |
| Real estate | VNQ | Rate-sensitive equity |
| Volatility (careful) | none by default | VIX ETFs decay heavily; exclude |

Start with about 15: **SPY, QQQ, IWM, EFA, EEM, IEF, TLT, TIP, LQD, HYG, GLD, DBC, UUP, VNQ, XLE.**

**Data caveats:**

- Some ETFs start in the mid-2000s (DBC 2006, UUP 2007). Use only the dates each one existed, and let the
  portfolio hold fewer assets early on. Never backfill with proxies unless they're clearly labelled.
- Use **adjusted** prices (dividends reinvested), especially for bonds, where most of the return is income.

### 4.1.3 Portfolio construction, step by step

1. **Per-asset forecast:** run the v3.1 forecast pipeline on each asset (Parts 2–3) to get `F_a,t`, the combined
   forecast in [−20, 20].
2. **Per-asset position at the volatility target, as if trading alone:**
   `pos_a,t = max(0, F_a,t / 10) × (σ*_asset / σ_a,t)`, where σ*_asset is the asset-level volatility target.
3. **Instrument weights:** how much of the portfolio's risk budget each asset gets. Use handcrafted weights by
   **asset correlation** (cluster assets, equal-weight clusters, equal-weight within). Same method as Part 3.3.4,
   applied to assets instead of rules.
4. **Instrument diversification multiplier (IDM):** like the FDM, `1 ÷ √(wᵀ ρ w)`, using correlations of the
   assets' **strategy returns**, floored at 0 and capped at 2.5.
5. **Final position:** `w_a × IDM × pos_a,t`, as a fraction of the portfolio.
6. **Portfolio volatility target:** pick σ*_portfolio (e.g. 12% a year). Scale all positions together so that the
   expected portfolio volatility matches it, using the asset covariance (shrunk, Part 4.1.4).
7. **Constraints:**
   - Long-only per asset (in v1).
   - Gross exposure ≤ 1, or ≤ `maxLev` if leverage is enabled (Part 3.7).
   - Max 25% of capital in any single asset.
   - Max 40% in any bucket (equity, bonds, commodities...).
8. **Buffering:** per asset, as in Part 3.9.
9. **Costs:** per asset, with each asset's cost from the table in Part 3.4.2.
10. **Cash earns the risk-free rate** (FRED `DTB3`, point-in-time). Leaving cash at 0% understates a trend
    portfolio that is often partly in cash.

### 4.1.4 Covariance estimation for the portfolio

- Use **EWMA covariance** with a half-life of about 60 days for volatilities, and a longer one (about 250 days) for
  correlations. Correlations change more slowly and are noisier.
- **Shrink** the correlation matrix toward a constant-correlation target (Ledoit–Wolf style). `covariance()` in
  `portfolio.js` already has shrinkage, so reuse it.
- Compute **from returns up to t only.**

```js
// portfolio-trend.js
import { quantModel } from './quant.js';
import { alignSeries, covariance, applyCaps } from './portfolio.js';

/**
 * Diversified trend portfolio. series: { SYM: bars }. Returns daily weights and an equity curve.
 * All decisions at the close of t use data up to t; trades happen at the next open.
 */
export function trendPortfolio(series, p = {}) {
  const { dates, close, ids } = alignSeries(series);
  const models = Object.fromEntries(ids.map((s) => [s, quantModel(series[s], p.model || {})]));
  // map each model's target series onto the common date index (by date string), null if missing
  // ...
  // per rebalance day t:
  //   1. raw[a] = models[a].target[t] (already vol-scaled to the asset target)
  //   2. w_inst = handcrafted weights from asset strategy-return correlations (refit yearly)
  //   3. pos[a] = w_inst[a] × IDM × raw[a]
  //   4. scale to portfolio vol target with shrunk covariance at t
  //   5. applyCaps(pos, ids, 0.25, 0.4, BUCKETS)
  //   6. buffer: only trade assets whose weight moved more than bufferFrac
  // equity: Σ pos[a] × r[a] − Σ |Δpos[a]| × cost[a] + (1 − Σ pos) × rf
  return { dates, weights: [], curve: [], turnover: 0 };
}
```

Write this file properly. The sketch above lists every step in order.

### 4.1.5 Tests

1. **Accounting:** with zero costs and fixed weights, the curve equals the weighted sum of asset returns plus
   cash at rf.
2. **Caps:** no asset above 25%, no bucket above 40%, gross ≤ 1, on every day.
3. **Truncation:** weights on a prefix equal the full-run weights up to that point.
4. **Diversification:** on synthetic uncorrelated trending series, portfolio Sharpe > mean single-asset Sharpe.
5. **Missing data:** an asset that starts later is excluded before its start, with no errors and no NaN.

### 4.1.6 How to judge it

- **Benchmark 1:** a 60/40 portfolio (SPY/IEF, monthly rebalanced). The classic diversified benchmark.
- **Benchmark 2:** an equal-weight buy-and-hold of the same ETFs.
- **Benchmark 3:** SPY buy-and-hold.
- **Quant League for portfolios:** extend `league.js` with a `runPortfolioLeague` that compares the trend
  portfolio to the same 10 rival rules applied *equal-weight across the same ETFs*. This is a fair fight: same
  universe, same costs.

**Realistic expectation:** published diversified trend-following indices (e.g. SG Trend) have had long-run
Sharpe ratios around 0.4–0.8, with long flat periods (2012–2019 was poor). Equity-heavy ETF universes will do
worse than futures-based programmes. Beating 60/40 on Sharpe over a full cycle would be a good result. Crushing
it would be suspicious: look for a bug before celebrating.

### 4.1.7 UI

- PLAB gets a "Trend portfolio" mode: universe picker, portfolio volatility target, caps, and results with the
  three benchmarks.
- A weights-over-time stacked area chart.
- A table of the current weights, with each asset's forecast and its contribution to risk.

---

## 4.2 Cross-sectional momentum (relative strength)

**Time-series momentum** asks "is this asset going up?". **Cross-sectional momentum** asks "which assets are going
up *the most*?" Both have evidence. They overlap, but aren't identical.

### 4.2.1 Sector rotation

1. Universe: the 11 SPDR sector ETFs.
2. Each month, rank sectors by 12-1 month risk-adjusted momentum (Part 2.3).
3. Hold the top 3, equal weight, or vol-weighted.
4. **Absolute momentum filter** (Antonacci's "dual momentum"): only hold a top sector if its own 12-month return
   beats T-bills; otherwise hold IEF or cash.

Compass's `portfolio.js` has `SELECTIONS` for momentum ranks, so check what exists before writing new code.

**Number of trials:** top N ∈ {3}, lookback ∈ {12-1}. Use the literature defaults. Don't search.

### 4.2.2 Stock-level momentum (harder)

On individual stocks, cross-sectional momentum is a well-documented anomaly (Jegadeesh and Titman, 1993), but:

- It needs a **survivorship-free universe** to backtest honestly. Compass's free data doesn't provide one: today's
  S&P 500 members excludes the losers. Results will be biased upwards.
- It **crashes** occasionally (2009 momentum crash: −40%+ in weeks for the long/short version).
- Use residual momentum (Part 2.9) and vol scaling to reduce crash risk.

**Recommendation:** build sector rotation first. Stock-level momentum only with a clear warning in every report
that the universe is survivorship-biased.

---

## 4.3 Factor tilts with fundamentals (optional, stocks)

With SEC XBRL data, Compass can compute point-in-time:

- **Value:** earnings yield (E/P), book-to-market, free-cash-flow yield.
- **Quality:** gross profitability (Novy-Marx, 2013), return on equity, accruals (low is good), Piotroski F.
- **Investment:** asset growth (low is good).
- **Low volatility:** 1-year volatility (low is good).

**Composite score per stock:** the average of the cross-sectional z-scores (winsorised at ±3), each computed on the
**filing date** data. Combine with momentum for a "quality momentum" screen.

**Honest caveats:**

- Value has had a weak decade or more (2010–2020).
- Every factor has long drawdowns.
- Factor returns in a 30-stock universe are mostly noise. You need hundreds of stocks.
- Point-in-time XBRL only goes back to about 2009.

**Use in Compass:** as a **research tool** (rank today's watchlist by composite quality and momentum), not as
a backtested strategy claim, until there's enough history and breadth.

---

## 4.4 Machine learning, used carefully

Compass already has a walk-forward ML model (`learn.js`, two models averaged and calibrated) that can feed the
quant ensemble as a rule (`ml: 1`).

### 4.4.1 Where ML helps, and where it doesn't

| Use | Verdict |
|---|---|
| Predicting tomorrow's return from price features | Very weak; most published "accuracy" comes from leakage |
| Combining existing rules nonlinearly | Some value, high overfitting risk |
| **Meta-labelling**: deciding whether to take a trade the primary model wants | Most promising for Compass |
| Volatility forecasting | Useful, but EWMA/GARCH are hard to beat |
| Regime classification | Useful for explanation, weak for prediction |

### 4.4.2 Meta-labelling (López de Prado)

**Idea:** the primary model (v3.1) decides *direction*. A secondary ML model predicts *whether this signal will
be profitable*, and sizes the position by that probability.

**Steps:**

1. **Events:** each time the primary model's target rises by more than the buffer (a new or bigger long), record
   an event at bar t.
2. **Label with the triple-barrier method:**
   - upper barrier: price rises 2σ (σ = daily vol × √h), label 1;
   - lower barrier: price falls 1σ, label 0;
   - vertical barrier: h = 20 days with neither hit, label by the sign of the return.

   Barriers use future prices to make the **label**. That's correct for training labels, but the model may only
   be trained on events whose barrier period has **ended** before the training cut.
3. **Features at t:**
   - the primary forecast and each rule's forecast;
   - volatility and its percentile;
   - trend quality;
   - distance from the 52-week high;
   - recent skew;
   - the regime state;
   - the macro dial.

   All of them computed with data up to t only.
4. **Model:** L2-regularised logistic regression first (already in `learn.js`), and gradient boosting only if
   logistic clearly underfits. Prefer simple.
5. **Cross-validation: purged k-fold with an embargo.**
   - **Purge:** remove training events whose label period overlaps the test fold.
   - **Embargo:** also remove events just after the test fold (e.g. 1% of the sample), to stop serial-correlation
     leakage.
6. **Sizing:** `size = primaryTarget × g(p)`, where `p` is the calibrated probability and
   `g(p) = clip(2p − 1, 0, 1)`, or a step function. With `p ≤ 0.5`, skip the trade.
7. **Evaluate:** the same holdout protocol. The meta-labelled strategy must beat the primary-only strategy on
   holdout Sharpe, *after* counting the ML's trials (each feature set and model type tried is one).

```js
/** Triple-barrier label for an event at index t. Returns { y, tEnd } or null if the window is incomplete. */
export function tripleBarrier(c, dv, t, { up = 2, down = 1, h = 20 } = {}) {
  if (t + h >= c.length || !(dv[t] > 0)) return null;
  const s = dv[t] * Math.sqrt(h);
  const hiPx = c[t] * (1 + up * s), loPx = c[t] * (1 - down * s);
  for (let k = t + 1; k <= t + h; k++) {
    if (c[k] >= hiPx) return { y: 1, tEnd: k };
    if (c[k] <= loPx) return { y: 0, tEnd: k };
  }
  return { y: c[t + h] > c[t] ? 1 : 0, tEnd: t + h };
}

/** Purged, embargoed k-fold splits. events: [{ t, tEnd }] sorted by t. */
export function purgedKFold(events, k = 5, embargoFrac = 0.01) {
  const n = events.length, size = Math.ceil(n / k), emb = Math.ceil(n * embargoFrac);
  const folds = [];
  for (let f = 0; f < k; f++) {
    const a = f * size, b = Math.min(n, a + size);
    const testStart = events[a]?.t, testEnd = Math.max(...events.slice(a, b).map((e) => e.tEnd));
    const train = [];
    for (let i = 0; i < n; i++) {
      if (i >= a && i < b) continue;
      const e = events[i];
      const overlaps = e.tEnd >= testStart && e.t <= testEnd;
      const inEmbargo = i >= b && i < b + emb;
      if (!overlaps && !inEmbargo) train.push(i);
    }
    folds.push({ train, test: Array.from({ length: b - a }, (_, j) => a + j) });
  }
  return folds;
}
```

**Tests:**

- `tripleBarrier` on a straight rising line gives y = 1; on a straight falling line, y = 0.
- `purgedKFold`: no training event's `[t, tEnd]` overlaps the test span.
- **Shuffle test:** with labels randomly shuffled, cross-validated AUC is about 0.5 (between 0.45 and 0.55). If
  it's higher, there's leakage.

### 4.4.3 ML red flags (stop and look for a bug if you see these)

- Out-of-sample AUC above 0.60 on daily equity direction.
- Accuracy that is much higher on the first fold than the last.
- Performance that collapses when features are lagged by one extra day (the "+1 lag test").
- A feature importance ranking led by anything date-like (day index, year).

---

## 4.5 Execution realism

### 4.5.1 Timing

- **Decision:** at the close of day t, using data up to and including t.
- **Trade:** at the **open** of t+1. Compass's backtester does this.
- **Alternative:** trade at the **close** of t+1 (market-on-close). Test both: if results differ a lot, the
  strategy is sensitive to overnight gaps, which is worth knowing.

### 4.5.2 Gaps and limit days

- On a gap through the buffer, the trade happens at the open price. That's already realistic.
- Don't model fills inside the day's range (e.g. "bought at the low"). That's a classic backtest fantasy.

### 4.5.3 Capacity and liquidity

- Compass is a personal tool, so capacity isn't a constraint for ETFs.
- For stocks, cap any trade at 1% of the 20-day average dollar volume. The `maxVolumePct` option exists, so use it
  in the research harness for stocks.

### 4.5.4 Dividends and splits

- Use split- and dividend-adjusted bars. Alpaca's `adjustment=all` provides them.
- Check that `getBars(..., 'all')` is used everywhere in research. Unadjusted data creates fake crashes on
  split days and understates returns.

### 4.5.5 Taxes (informational)

High-turnover strategies realise short-term gains, which are taxed more heavily in many countries. Show
"estimated holding period" and the "% of trades held over one year" in Strategy Lab, so the user can judge.
Compass must not give tax advice.

---

## 4.6 Validation: proving it isn't luck

Compass already has PSR, DSR, block bootstrap, Newey–West, White's Reality Check, MinBTL and holdout-needed. Here
is how to use them together, and what to add.

### 4.6.1 The evidence ladder

| Rung | Test | Passes when | Compass status |
|---|---|---|---|
| 1 | Mechanism tests on synthetic data | Trend profits on trend, not on noise | build (Part 1.4) |
| 2 | Truncation, equivalence and accounting tests | All pass | partly exists |
| 3 | Training-window improvement | Mean Sharpe up across ≥ 60% of symbols | harness |
| 4 | Holdout run once | Same direction as training | harness |
| 5 | Costs ×2 | Still positive | harness |
| 6 | Parameter neighbourhood | Not fragile | `sensitivity()` |
| 7 | Deflated Sharpe with all trials | DSR ≥ 0.95 | exists |
| 8 | PBO (CSCV) | PBO < 0.3 | build (super prompt Phase 5) |
| 9 | Reality Check / SPA across all strategies | p < 0.05 | exists (Reality Check) |
| 10 | Quant League | More rivals beaten than before | exists |
| 11 | **Paper trading forward test** | Live paper results within the backtest's expected range | build (4.6.4) |

A strategy is called "**robust historical outperformance**" only after rungs 1–10. It is called "**validated**" only
after rung 11 for at least 6 months. Even then, past results don't predict future results.

### 4.6.2 Hansen's SPA test (upgrade to the Reality Check)

White's Reality Check is conservative when you include many bad strategies: bad strategies inflate the null
distribution. Hansen's Superior Predictive Ability (SPA) test fixes that by recentring only strategies that
aren't clearly worse.

**Implementation sketch** (same bootstrap as `realityCheck`):

1. For each strategy k: `d̄_k` = mean excess return and `ω_k` = its bootstrap standard deviation.
2. Statistic: `T = max(0, max_k √n · d̄_k / ω_k)`.
3. Recentring: `μ̂_k = d̄_k · 1[√n · d̄_k / ω_k ≤ −√(2 ln ln n)]`. Only clearly bad strategies keep their negative
   mean; others are recentred to 0.
4. Bootstrap: `T*_b = max(0, max_k √n · (d̄*_k − d̄_k + μ̂_k) / ω_k)`.
5. p = share of `T*_b ≥ T`.

**Test:** with one strategy of genuine edge plus 30 terrible ones, SPA's p is lower (more powerful) than the
Reality Check's.

### 4.6.3 Minimum backtest length and holdout length

- **MinBTL** (Bailey et al.): the minimum years of data needed so that the best of N trials isn't expected to look
  good by luck. Compass has `minBacktestYears(sr, trials)`. Show it in every report: "With 12 variants tried, you
  need at least X years of data for a Sharpe of Y to be meaningful."
- **Holdout length:** a holdout of 3 years with Sharpe 0.5 has a standard error of about 0.58. That's huge.
  Holdouts can only rule out disasters, not confirm modest edges. Be explicit about this in reports.

### 4.6.4 Forward paper test (rung 11)

1. Freeze a version: commit hash, parameters and scalars, recorded in `registry.js` with a date.
2. Every trading day, record its target positions in the paper account (Compass's own paper trading), **before**
   the next day's data arrives.
3. After 3, 6 and 12 months, compare live paper returns to the backtest's distribution:
   - Is the live Sharpe within the backtest's 90% bootstrap band for that length?
   - Is the live turnover within 30% of the backtest's?
   - Are live costs (from the paper fills) close to the modelled costs?
4. If live results fall outside the band, **don't adjust the strategy to fit**. Investigate for bugs or regime
   change, and record the finding.

The registry's append-only `models/history.json` is the right place for frozen versions.

### 4.6.5 Stress scenarios

Run every new version through these historical windows and report each separately:

| Window | What happened |
|---|---|
| 2000-03 → 2002-10 | Dot-com bust |
| 2007-10 → 2009-03 | Global financial crisis |
| 2010-05 | Flash crash |
| 2011-08 | US downgrade |
| 2015-08 | China devaluation |
| 2018-02 | Volmageddon |
| 2018-10 → 2018-12 | Q4 selloff |
| 2020-02 → 2020-04 | COVID crash and recovery |
| 2022-01 → 2022-10 | Rates shock (stocks *and* bonds fell) |
| 2023-03 | Regional bank failures |

`scenarios.js` exists. Make sure the research harness reports each window's return and drawdown for every
strategy against buy-and-hold. 2022 is especially important for the multi-asset portfolio, because bonds failed as
a hedge.

---

## 4.7 Engineering plan

### 4.7.1 New and changed files

| File | Change | Part |
|---|---|---|
| `rules.js` | New: rule registry, shared context, new rules | 2 |
| `quant.js` | Reads the rule registry; options for scalars, weights, FDM, floor, mapping | 2, 3 |
| `scalars.js` | New: pooled forecast scalars | 3.1 |
| `weights.js` | New: shrinkWeights, capAndRenormalise, clusterRules, handcraftedWeights, HRP | 3.3 |
| `volmodels.js` | New: GK, floor, QLIKE, (GJR-GARCH) | 3.5 |
| `strategies.js` | `quantEnsemble31` registration; drawdown overlay and trade-to-edge buffer in `targetBacktest` | 3.8, 3.9 |
| `portfolio-trend.js` | New: diversified trend portfolio | 4.1 |
| `metalabel.js` | New: triple barrier, purged k-fold, meta-label sizing | 4.4 |
| `stats.js` | PBO, SPA | 4.6 |
| `evaluate.js` | forecastResponse, sensitivity, regimeBreakdown | 3.2, 4.6 |
| `league.js` | runPortfolioLeague | 4.1.6 |
| `scripts/research.mjs` | Harness, all reports | 1.3 |
| `research/*.json` | trials, scalars, universe, dated reports | 1.6 |
| `test/helpers/synthetic.js` | Synthetic series | 1.4 |

### 4.7.2 Performance budget

- Single-symbol v3.1 on 30 years of daily bars: under 150 ms in Node.
- League (11 strategies × 10 symbols): under 10 s.
- Research harness on 41 symbols: under 2 minutes.
- Browser: all heavy work in the worker; the main thread never blocked over 50 ms.

**Hot spots to watch:**

- Rolling max/min: use monotonic deques (Part 2.2).
- Rolling regressions: use rolling sums.
- Weight refits: monthly or yearly, not daily.
- Bootstrap: B = 400 is enough for p-values around 0.05; use B = 2,000 only for final reports.

### 4.7.3 Code standards

- Pure functions: inputs in, outputs out, no hidden state, no `Date.now()` inside models.
- Every exported function has a one-line doc comment stating units (daily or annual, % or fraction).
- `null` for "unknown", never `0` or `NaN` in outputs.
- Seeds are explicit for anything random.
- No new runtime dependencies.

---

# PART 5. THE ROADMAP, SPRINT BY SPRINT

This part turns Parts 1–4 into an ordered list of sprints. Each sprint is about one session of focused work
(2–4 hours) and ends in a committed, tested, documented state. Tick the boxes in your copy as you go.

**Prerequisite for every sprint:** `npm test` is green before you start. If it isn't, fix that first.

**Dependency map:**

```
Sprint 0 (baseline) ─┬─> Sprint 1 (rule registry) ──> Sprint 2 (weights) ──> Sprint 3 (costs & buffer)
                     │                                                          │
                     │                                                          v
                     ├─> Sprint 4 (vol model) ─────────────────────────> Sprint 5 (v3.1 assembly + trials)
                     │                                                          │
                     │                                                          v
                     └─> Sprint 6 (validation: PBO, SPA) ─────────────> Sprint 7 (multi-asset portfolio)
                                                                                 │
                                                                                 v
                                     Sprint 8 (new rules) ──> Sprint 9 (meta-labelling) ──> Sprint 10 (forward test)
```

---

## Sprint 0: Baseline and harness (prerequisite for everything)

**Goal:** know exactly where v3 stands on real data, with a reproducible report.

### Steps

- [ ] 0.1 Confirm the Alpaca keys are set in `.env` (presence only, never print values).
- [ ] 0.2 Create `research/universe.json` with the 15-ETF diversified list (Part 4.1.2) and the 11 sector ETFs.
      Keep the list fixed for the whole roadmap. Changing the universe after seeing results is a hidden trial.
- [ ] 0.3 Create `research/trials.json` (Part 1.6) with `quantEnsemble: 1`.
- [ ] 0.4 Create `test/helpers/synthetic.js` (Part 1.4) and its smoke test: each generator returns the requested
      length, valid OHLC, and is deterministic for a seed.
- [ ] 0.5 Build `scripts/research.mjs` (super prompt Phase 3). Minimum sections:
  - [ ] data stamp (REAL / SIMULATED) and data range per symbol;
  - [ ] per-strategy table: full and holdout Sharpe, CAGR, max drawdown, turnover;
  - [ ] Quant League summary;
  - [ ] DSR with the trials total;
  - [ ] stress-window table (Part 4.6.5).
- [ ] 0.6 Run it on real data. Save `research/<date>.md` and commit it. **This is the baseline.**
- [ ] 0.7 Write in `docs/PROGRESS.md`:
  - [ ] baseline league headline;
  - [ ] v3 mean holdout Sharpe;
  - [ ] v3 turnover;
  - [ ] which rivals beat v3, and on which kind of asset (equity, bond, commodity).

### Done when

- Report generated from one command.
- Committed baseline file.
- Synthetic helpers tested.

### What to look for in the baseline

- **v3 lags on equities but leads on bonds or commodities:** the diversification story (Sprint 7) is your main lever.
- **v3 lags everywhere by a similar margin:** the exposure story (floor, Part 3.6) or weights (Sprint 2).
- **v3 has much higher turnover than the rivals:** costs (Sprint 3).
- **v3's holdout Sharpe is far below its training Sharpe:** overfitting in the weights (Sprint 2).

---

## Sprint 1: Rule registry (refactor with zero behaviour change)

**Goal:** make rules pluggable without changing v3's results.

### Steps

- [ ] 1.1 Create `rules.js` with `ruleContext` (Part 2.0) and move the existing rule code into registry
      entries: `ewmac`, `breakout`, `momentum`, `reversal`, and `ml` (wrapping `walkForward`).
- [ ] 1.2 Change `rawForecasts(bars, opts)` to build its list from the registry. Default `opts.rules` = exactly the
      current list, in the current order. **Order matters**, because weights are indexed by position.
- [ ] 1.3 **Equivalence test:** `rawForecasts` output before and after is identical (deep-equal) on 3 synthetic
      series and on a recorded real-data fixture if available.
- [ ] 1.4 Replace the breakout double loop with the monotonic-deque version (Part 2.2), *without* smoothing yet.
      Test: deque max/min equals brute force on 1,000 random bars; v3 results unchanged.
- [ ] 1.5 Measure speed before and after (`console.time` in a quick script). Record it in PROGRESS.
- [ ] 1.6 Run the full test suite and the league. Results must be identical to Sprint 0.
- [ ] 1.7 Commit: "Rule registry; O(N) breakout; no behaviour change".

### Done when

- All tests are green.
- League output is byte-identical to the baseline, demo or real.

---

## Sprint 2: Robust weights

**Goal:** replace monthly mean-variance with weights that don't chase noise.

### Steps

- [ ] 2.1 Create `weights.js` with `capAndRenormalise`, `shrinkWeights`, `clusterRules` and `handcraftedWeights`
      (Part 3.3).
- [ ] 2.2 Unit tests (Part 3.3.3 and 3.3.4 lists). Include an adversarial test: one rule with a lucky first
      year gets at most `cap` weight.
- [ ] 2.3 Add `fdmFromForecasts` with ρ floored at 0 (Part 3.3.7). Tests: identical rules give 1; independent
      rules give √K.
- [ ] 2.4 Add options to `quantModel`:
  - [ ] `weights: 'mv' | 'shrunk' | 'handcrafted'` (default `'mv'` = v3);
  - [ ] `refit: 21 | 252` (days, default 21 = v3);
  - [ ] `fdmFrom: 'returns' | 'forecasts'` (default `'returns'` = v3).
- [ ] 2.5 Equivalence test with defaults.
- [ ] 2.6 Truncation test for each new option.
- [ ] 2.7 **Diagnostics:** add `weightsHistory` to the model output (weights at each refit). Show it in Strategy
      Lab's existing weights chart (`weightsSvg`).
- [ ] 2.8 **Training-window comparison on real data** (count each variant in `trials.json`):
  - [ ] handcrafted, yearly, forecasts FDM;
  - [ ] shrunk MV with cap 0.4, yearly, forecasts FDM.
- [ ] 2.9 Record: mean training Sharpe, weight stability (average month-to-month weight change), and
      turnover. Don't run the holdout yet; that happens once, in Sprint 5.
- [ ] 2.10 Commit.

### Done when

- Both new weight methods work, are tested, and their training results are recorded.

### Expected outcome

Weight stability improves greatly (average weight change falls by 50% or more). Training Sharpe may move a
little either way. Stability is worth having even at a small Sharpe cost, because it reduces the gap between
training and holdout.

---

## Sprint 3: Costs and buffering

**Goal:** stop paying for trades that don't earn their cost.

### Steps

- [ ] 3.1 Add `ruleReturnsNet` (Part 3.4.1) and the `ruleCosts` option, so weights use net rule returns.
- [ ] 3.2 Test: a rule flipping daily gets less weight with `ruleCosts` on than off.
- [ ] 3.3 Test: with `costPerSide = 0`, `ruleCosts` on equals off.
- [ ] 3.4 Add `ruleCostSR` (Part 2.1) and a diagnostics table: each rule's turnover and cost in Sharpe units.
- [ ] 3.5 Add per-symbol default costs from a liquidity table (Part 3.4.2) in a new `costs.js`:
      `defaultCostBps(symbol)`. ETFs in the universe file can carry an explicit `costBps`.
- [ ] 3.6 In `targetBacktest`, add `bufferMode: 'account' | 'avgpos-edge'` (default `'account'` = v3), implementing
      trade-to-edge (Part 3.9).
- [ ] 3.7 Tests:
  - [ ] edge mode never trades when inside the buffer;
  - [ ] edge mode's position is always within the buffer after trading;
  - [ ] turnover is lower than account mode on synthetic trend data.
- [ ] 3.8 Training-window run (trials +1 or +2). Record turnover and net Sharpe.
- [ ] 3.9 Commit.

### Done when

- Cost-aware weights and edge buffering exist as tested options, with training results recorded.

---

## Sprint 4: Better volatility forecasts

**Goal:** steadier risk, chosen by forecast accuracy rather than by strategy returns.

### Steps

- [ ] 4.1 Create `volmodels.js`:
  - [ ] `ewmaVar(r, span)`;
  - [ ] `blendVol(r, { fast, slow, wFast })`, matching v3's 0.7/0.3;
  - [ ] `garmanKlass(bars)`;
  - [ ] `volFloor(sigma, history, pct = 0.05)`;
  - [ ] `qlike(forecastVar, realisedVar)`.
- [ ] 4.2 Tests:
  - [ ] QLIKE is 0 for perfect forecasts and positive otherwise;
  - [ ] QLIKE is larger for under-forecasts than for equal over-forecasts;
  - [ ] the floor never lowers a forecast;
  - [ ] GK on bars with h = l = o = c is 0.
- [ ] 4.3 Script `scripts/volstudy.mjs`: for each symbol, the QLIKE of each volatility model against the
      realised 21-day forward variance, **on the training window only**. Print a table.
- [ ] 4.4 Pick the best model by mean QLIKE across the universe. This choice uses no trading results, so it costs
      no trading trials. Record it.
- [ ] 4.5 Add `volModel` to `quantModel`, defaulting to v3's blend.
- [ ] 4.6 Equivalence and truncation tests.
- [ ] 4.7 Commit.

### Done when

- There's a volatility model choice backed by a forecast-accuracy study, wired in as an option.

---

## Sprint 5: Assemble Quant v3.1 and run the holdout once

**Goal:** a single new version, chosen on training data and judged once on the holdout.

### Steps

- [ ] 5.1 Decide the v3.1 configuration from Sprints 2–4 **using training results only**. Write it down in
      PROGRESS *before* running the holdout:

      ```
      weights: handcrafted (or shrunk), refit: 252, fdmFrom: forecasts,
      ruleCosts: on, bufferMode: avgpos-edge, volModel: <winner from Sprint 4>,
      floor: <0 / 0.3 / 0.5 / offset — choose on training>, ddStart: off
      ```
- [ ] 5.2 Long-bias floor (Part 3.6). Test at most 3 variants on the training window (trials +3). Choose one.
- [ ] 5.3 Register `quantEnsemble31` in `STRATEGIES` with that configuration as its defaults. Add it to
      `NOT_OPTIMIZABLE` and to `registry.js` as `quant-ensemble-v3.1` ("experimental").
- [ ] 5.4 Unit tests:
  - [ ] registration;
  - [ ] it runs on demo data;
  - [ ] truncation;
  - [ ] accounting with zero costs.
- [ ] 5.5 **Run the holdout once:**
      `npm run league -- --challenger quantEnsemble31` and `npm run research`.
- [ ] 5.6 Record **everything**:
  - [ ] league before → after;
  - [ ] holdout Sharpe;
  - [ ] wins;
  - [ ] costs ×2;
  - [ ] DSR with the trials total;
  - [ ] stress windows.
- [ ] 5.7 Decision (Part 1.3 checklist):
  - [ ] **adopt** (make it the default quant strategy in the counsel), or
  - [ ] **keep as an option** (it helps on some criteria), or
  - [ ] **reject** (holdout worse).
- [ ] 5.8 Update `QUANT_METHODOLOGY.md` with the v3.1 section, including the honest result.
- [ ] 5.9 Commit, and push.

### Done when

- v3.1 exists, its single holdout result is recorded, and a decision is written down.

### If the holdout disappoints

That's a real, useful result. Don't rerun with different settings on the same holdout. Doing so turns the holdout
into training data. Options:

- Keep v3 as the default and v3.1 as an option.
- Move on to the multi-asset portfolio (Sprint 7). It's a structural change with a strong prior.
- Wait for new data (the forward paper test) before trying again.

---

## Sprint 6: Validation upgrades

**Goal:** make the evidence tools match the ambition.

### Steps

- [ ] 6.1 Implement `pbo(M, S)` (CSCV) in `stats.js` (super prompt Phase 5).
- [ ] 6.2 Tests: noise variants give PBO about 0.5; a dominant variant gives PBO about 0; deterministic for a seed.
- [ ] 6.3 Implement `spaTest(excess, opts)` (Part 4.6.2).
- [ ] 6.4 Test: with 1 good and 30 bad strategies, SPA p < Reality Check p.
- [ ] 6.5 Wire both into the research harness and the EVID view (when variant columns exist).
- [ ] 6.6 Add MinBTL to the harness ("you need at least X years for this Sharpe after N trials").
- [ ] 6.7 Run on the Sprint 2–5 variants. Record PBO.
- [ ] 6.8 Commit.

### Done when

- PBO and SPA appear in the research report, with tests.

---

## Sprint 7: The diversified trend portfolio

**Goal:** the biggest structural improvement (Part 4.1).

### Steps

- [ ] 7.1 Create `portfolio-trend.js` (Part 4.1.4), with these parts in order:
  - [ ] date alignment (reuse `alignSeries`);
  - [ ] per-asset model runs (v3.1, or v3 if v3.1 was rejected);
  - [ ] asset clustering and handcrafted instrument weights (reuse `weights.js`);
  - [ ] IDM;
  - [ ] portfolio volatility scaling with shrunk covariance;
  - [ ] caps by asset and bucket (reuse `applyCaps`);
  - [ ] buffering;
  - [ ] costs per asset;
  - [ ] cash at the point-in-time T-bill rate.
- [ ] 7.2 Tests (Part 4.1.5): accounting, caps, truncation, diversification, missing data.
- [ ] 7.3 Benchmarks: 60/40, equal-weight buy-and-hold, SPY.
- [ ] 7.4 `runPortfolioLeague` in `league.js`: the trend portfolio vs each rival rule applied equal-weight across
      the same ETFs, with the paired bootstrap and Holm correction.
- [ ] 7.5 Choose **only** the portfolio volatility target (10% or 12%) on the training window. Everything else
      uses the defaults in this playbook. Trials +2.
- [ ] 7.6 Run the holdout once. Record the league result, Sharpe, drawdown, stress windows (especially 2008 and
      2022), and worst 12 months.
- [ ] 7.7 PLAB UI: the trend portfolio mode with its benchmarks, a weights stacked area chart and a current
      weights table (Part 4.1.7). Browser test.
- [ ] 7.8 Methodology doc and README.
- [ ] 7.9 Commit, and push.

### Done when

- The portfolio exists, is tested, benchmarked, league-tested once on the holdout, and visible in PLAB.

---

## Sprint 8: New rules, one family at a time

**Goal:** add diversifying signals carefully.

For each rule in this order: **trend dip (2.4) → trend quality (2.6) → 12-1 momentum (2.3) → smoothed breakout
(2.2) → acceleration (2.5)**:

- [ ] 8.x.1 Implement in `rules.js`, with a doc comment giving its intuition and source.
- [ ] 8.x.2 Mechanism test on synthetic data.
- [ ] 8.x.3 Truncation test.
- [ ] 8.x.4 Correlation with existing rules on the training window. If above 0.9 with any existing rule, stop and
      record "redundant".
- [ ] 8.x.5 Standalone after-cost training Sharpe across the universe.
- [ ] 8.x.6 Add it to the v3.1 rule set as an option, and run on training (trials +1).
- [ ] 8.x.7 Record: does adding it raise training Sharpe or stability?

After all five:

- [ ] 8.9 Pick the subset to keep from **training** results only, using a simple rule decided in advance: keep a
      rule if adding it raised mean training Sharpe by ≥ 0.02 **and** it's positive standalone on ≥ 50% of symbols.
- [ ] 8.10 Make `quantEnsemble32` with that rule set. Run the holdout **once**. Record it. Decide.
- [ ] 8.11 Commit.

### Done when

- Each candidate rule has a recorded verdict, and v3.2 has a holdout result.

---

## Sprint 9: Meta-labelling (optional, experimental)

**Goal:** test whether ML can filter the primary model's trades.

- [ ] 9.1 `metalabel.js`: `tripleBarrier`, `purgedKFold`, feature builder, logistic model reuse from `learn.js`.
- [ ] 9.2 Tests (Part 4.4.2), including the shuffle test (AUC about 0.5 with shuffled labels).
- [ ] 9.3 The +1 lag test: lag every feature by one extra day. Performance must not collapse. If it does, there's
      leakage.
- [ ] 9.4 Training-window evaluation with purged cross-validation. Report AUC, calibration, and the Sharpe of
      the meta-sized strategy.
- [ ] 9.5 Only if cross-validated AUC ≥ 0.53 and calibration is reasonable: holdout once (trials +number of
      feature sets tried).
- [ ] 9.6 Record, decide, commit.

### Done when

- There's a clear answer to "does ML filtering help this model?", with leakage tests passing.

---

## Sprint 10: Forward paper test

**Goal:** the only evidence that can't be overfit.

- [ ] 10.1 Freeze the chosen version in `registry.js` with its commit hash, parameters and scalars, and a
      `frozenAt` date.
- [ ] 10.2 Add a daily job, run by the user locally or as a Vercel cron after explicit approval, that:
  - [ ] fetches the latest bars;
  - [ ] computes target positions;
  - [ ] appends them to the paper journal (`paper/journal.json` locally, or the existing paper account store);
  - [ ] never places real orders.
- [ ] 10.3 Report page: live paper results vs the backtest's expected band, updated daily.
- [ ] 10.4 After 3, 6 and 12 months: write the comparison into PROGRESS (Part 4.6.4).

### Done when

- The journal is accumulating daily, and the report page shows live vs expected.

---

## Summary table of the roadmap

| Sprint | Output | Trading trials used (est.) | Holdout runs |
|---|---|---|---|
| 0 | Baseline report | 1 (v3) | 1 (baseline) |
| 1 | Rule registry | 0 | 0 |
| 2 | Robust weights | 2 | 0 |
| 3 | Costs and buffer | 2 | 0 |
| 4 | Vol model | 0 (QLIKE study) | 0 |
| 5 | Quant v3.1 | 3 | **1** |
| 6 | PBO, SPA | 0 | 0 |
| 7 | Trend portfolio | 2 | **1** |
| 8 | New rules, v3.2 | 5 | **1** |
| 9 | Meta-labelling | 2–4 | **0–1** |
| 10 | Forward test | 0 | ongoing |
| **Total** | | **~17–19** | **4–5** |

With about 18 trials, the Deflated Sharpe expects the luckiest of 18 no-skill strategies to show a Sharpe of about
0.5–0.6 over 10 years, depending on the variance of the trials. To be credible, a final version must clearly
exceed that.

---

# PART 6. WORKED EXAMPLE, DEBUGGING AND INTERPRETATION

## 6.1 Worked example: one day of Quant v3.1, by hand

Every number below is **illustrative**, chosen to make the arithmetic easy to follow. It isn't real SPY data. Use
this walk-through to check your understanding and to write a unit test that reproduces each step exactly.

### Setting

- Symbol: an equity ETF.
- Day: close of day t.
- Current position from previous days: 92% of the account.
- Volatility target σ* = 20% a year.

### Step 1: raw rule values

For EWMAC 32/128: fast EMA = 512.0, slow EMA = 498.0, price volatility (EWMA std of daily price changes) = 5.2.

```
raw = (512.0 − 498.0) ÷ 5.2 = 14.0 ÷ 5.2 = 2.692
```

### Step 2: scaling

The pooled scalar for EWMAC 32/128 is 3.0 (from `research/scalars.json`):

```
scaled = 2.692 × 3.0 = 8.08 ≈ 8.1   (within ±20, no cap)
```

Suppose the full set of scaled forecasts today is:

| Rule | Scaled forecast | Cluster |
|---|---|---|
| EWMAC 8/32 | 6.0 | medium/fast |
| EWMAC 16/64 | 9.0 | medium/fast |
| EWMAC 32/128 | 8.1 | slow |
| EWMAC 64/256 | 11.0 | slow |
| Breakout 20 | −2.0 | medium/fast |
| Breakout 80 | 7.0 | medium/fast |
| Breakout 160 | 12.0 | slow |
| Momentum 126 | 5.0 | medium/fast |
| Momentum 252 | 9.0 | slow |
| Reversal 5 | 3.0 | reversion |

### Step 3: handcrafted weights

Clustering on the training window gave three clusters:

- slow (4 rules);
- medium/fast (5 rules);
- reversion (1 rule).

Equal weight per cluster is ⅓ each:

- slow rules: ⅓ ÷ 4 = 0.0833 each;
- medium/fast rules: ⅓ ÷ 5 = 0.0667 each;
- reversion: ⅓ = 0.3333.

**Notice:** a single reversal rule gets a third of the weight. That is a known weakness of pure handcrafting with
an unbalanced cluster. The `maxRuleWeight` cap of 0.25 fixes it:

- excess = 0.3333 − 0.25 = 0.0833, redistributed in proportion to the other weights (which sum to 0.6667);
- factor = 1 + 0.0833 ÷ 0.6667 = 1.125;
- slow: 0.0833 × 1.125 = **0.09375** each;
- medium/fast: 0.0667 × 1.125 = **0.075** each;
- reversion: **0.25**.

Check: 4 × 0.09375 + 5 × 0.075 + 0.25 = 0.375 + 0.375 + 0.25 = **1.000** ✓

### Step 4: weighted sum

```
slow:        (8.1 + 11.0 + 12.0 + 9.0) × 0.09375 = 40.1 × 0.09375 = 3.759
medium/fast: (6.0 + 9.0 − 2.0 + 7.0 + 5.0) × 0.075 = 25.0 × 0.075 = 1.875
reversion:   3.0 × 0.25                              = 0.750
                                                      ──────
combined (before FDM)                                 = 6.384
```

### Step 5: diversification multiplier

The FDM from forecast correlations (ρ floored at 0) is 1.6:

```
F = 6.384 × 1.6 = 10.21    (within ±20)
```

### Step 6: smoothing

Yesterday's smoothed forecast was 9.50. Span 5 gives α = 2 ÷ (5 + 1) = ⅓:

```
F_smooth = 9.50 + ⅓ × (10.21 − 9.50) = 9.50 + 0.237 = 9.737 ≈ 9.74
```

### Step 7: volatility

σ36 = 14% a year and σ252 = 18% a year:

```
σ = 0.7 × 14% + 0.3 × 18% = 9.8% + 5.4% = 15.2%
```

The volatility floor (5th percentile of history, say 9%) doesn't bind.

### Step 8: target position

```
forecast part = clip(9.74 ÷ 10, 0, 2) = 0.974
vol part      = σ* ÷ σ = 20% ÷ 15.2% = 1.316
raw target    = 0.974 × 1.316 = 1.282
capped target = min(1, 1.282) = 1.00   (no leverage)
```

### Step 9: buffer

Average position = min(1, σ*/σ) = min(1, 1.316) = 1.0, and the buffer is ±10% of that = ±0.10.

- Lower edge = 1.00 − 0.10 = 0.90; upper edge = 1.10.
- Current position = 0.92, which is inside [0.90, 1.10], so **no trade today**.

(In v3's account-mode buffer: |1.00 − 0.92| = 0.08 < 0.10, so also no trade.)

### Step 10: what the user sees

```
QUANT v3.1 (EXPERIMENTAL)  target 100%  holding 92%  no trade (inside buffer)
Forecast +9.7 / 20  (strong-ish long)   Vol 15.2% (target 20%)
Top contributors: Breakout 160 (+1.13), EWMAC 64/256 (+1.03), Reversal 5 (+0.75)
```

Contribution = weight × forecast; FDM and smoothing are applied to the total. The ALGO panel should show these
exact quantities.

### Turn it into a test

```js
test('worked example from the playbook reproduces exactly', () => {
  const f = [6, 9, 8.1, 11, -2, 7, 12, 5, 9, 3];
  const w = [0.075, 0.075, 0.09375, 0.09375, 0.075, 0.075, 0.09375, 0.075, 0.09375, 0.25];
  const sum = f.reduce((s, x, i) => s + x * w[i], 0);
  assert.ok(Math.abs(sum - 6.384) < 1e-3);
  const F = sum * 1.6;
  const Fs = 9.5 + (F - 9.5) / 3;
  assert.ok(Math.abs(Fs - 9.737) < 1e-2);
  const vol = 0.7 * 0.14 + 0.3 * 0.18;
  const target = Math.min(1, Math.max(0, Math.min(2, Fs / 10)) * (0.2 / vol));
  assert.equal(target, 1);
});
```

### Variation: the same day in a downtrend

Suppose instead the slow rules average −8 and the medium/fast rules average −4, with reversion +6:

```
slow:        4 × (−8) × 0.09375 = −3.0
medium/fast: 5 × (−4) × 0.075   = −1.5
reversion:   6 × 0.25           = +1.5
sum = −3.0 ; × FDM 1.6 = −4.8
```

Long-only: clip(−0.48, 0, 2) = 0, so the target is **0% (cash)**. The reversion rule's positive view isn't enough
to buy against the trend. That's the intended behaviour of the combination, and the reason the trend-dip rule
(Part 2.4) is conditioned on an uptrend.

---

## 6.2 Debugging guide: symptoms, causes and checks

### "The new version looks amazing on the backtest"

Assume a bug until proven otherwise. Check in this order:

1. **Truncation test:** does it pass for the new code? If you didn't write one, write it now.
2. **Timing:** does the position decided at close t earn the return from t to t+1, never from t−1 to t?
   - Check `targetBacktest`'s index arithmetic with a one-rule, one-trade toy series where you can compute the
     answer by hand.
3. **Adjusted vs unadjusted prices:** mixing them creates fake jumps.
4. **Scalars or weights** estimated on data that includes the holdout.
5. **Survivorship:** a universe chosen with hindsight.
6. **Costs:** turned off, or charged on the wrong amount (e.g. on the target rather than the traded difference).
7. **Benchmark:** compared against price-only buy-and-hold while the strategy uses dividend-adjusted data, or vice
   versa.

### "The truncation test fails"

- Find the **first index** where the prefix and full values differ. Print both series around it.
- **Usual suspects:**
  - a `Math.max(...wholeArray)` or `mean(wholeArray)`;
  - a `.sort()` on a copy of all data;
  - a refit using `bars.length`;
  - a centred window;
  - reading `bars[i + 1]`;
  - an EMA initialised with a future value.
- **Floating point:** prefix and full results must be *identical*, not approximately equal. If they differ in
  the 15th digit, the computation order depends on the series length, which usually means a hidden future
  dependency.

### "Results differ between Node and the browser"

- The worker and Node must import the same modules. Check for a browser-only code path (e.g. a different EMA
  implementation in the UI).
- Date parsing: always `new Date(isoString)` in UTC. Never parse local dates.
- Sort stability: in JS, `Array.prototype.sort` is stable in modern engines, but comparator bugs (returning a
  boolean) give different results across engines.

### "Turnover suddenly doubled"

- Was the buffer mode or size changed?
- Did the smoothing span become 1 (no smoothing)?
- Is the volatility forecast jumping, for example because of a data gap producing a huge daily return?
- Are weights refitting more often than intended?

### "Weights swing wildly from month to month"

- Mean-variance on noisy μ: switch to handcrafted or shrunk weights (Part 3.3).
- A near-singular covariance: check the solve fallback is being used, and add a ridge.
- Very short window: the default 252 days is short for weight estimation. Consider 3–5 years with yearly refits.

### "Sharpe is great but CAGR is tiny"

- Average exposure is low (mostly cash). Report average exposure.
- Compare against buy-and-hold at the **same average exposure**, or against cash plus scaled buy-and-hold. A
  strategy at 30% average exposure should be compared with 30% buy-and-hold + 70% T-bills.

### "League says 'ahead' but never 'beaten'"

- Normal for real edges of modest size over a short holdout. The test has low power with 10 symbols and about
  3 years each.
- **Don't** respond by adding symbols chosen because the strategy did well on them.
- **Do:** use the full pre-registered universe (Sprint 0) and accept the result. Power grows with more
  independent assets and more time (the forward test).

### "PBO is high (> 0.5)"

- The variant search is choosing noise. Reduce the number of variants, rely more on literature defaults, and
  prefer structural changes (diversification) over parameter tuning.

---

## 6.3 How to read results honestly

### Sharpe ratio

- Annualised mean excess return ÷ annualised volatility.
- Rough guide for **daily, after-cost, out-of-sample** results on liquid assets:

| Sharpe | Meaning |
|---|---|
| < 0 | Losing relative to cash |
| 0–0.3 | Weak; indistinguishable from luck over a few years |
| 0.3–0.6 | Typical for a single long-only strategy or index |
| 0.6–1.0 | Good; typical of diversified trend portfolios in good decades |
| 1.0–2.0 | Excellent; rare for daily-bar strategies; verify hard |
| > 2.0 | Almost certainly a bug, look-ahead, or a tiny sample |

- **Standard error** of an annual Sharpe estimated over T years is about √((1 + SR²/2) ÷ T). For SR = 0.5 over
  4 years, that's about 0.53. So "0.5 vs 0.4" over 4 years is statistically meaningless.

### Max drawdown

- The worst peak-to-trough loss.
- One number from one path, so it's very noisy. Report it, but don't optimise it.
- Compare **with buy-and-hold over the same window**.

### CAGR vs Sharpe

- CAGR rewards exposure and leverage. Sharpe rewards efficiency.
- When a strategy has a higher Sharpe but lower CAGR than buy-and-hold, the honest statement is: "better return
  per unit of risk, lower total return because it was often partly in cash".

### Turnover

- Expressed as the account traded per year. 5× means trading five times the account value in a year.
- Compass charges the per-side cost on every unit traded, so the annual cost drag is turnover × cost per side.
  At 5× and 5 bps: 5 × 0.0005 = 0.25% a year. (A "round trip" in and out of a full position counts as 2× turnover.)

### Deflated Sharpe Ratio (DSR)

- The probability that the true Sharpe is above zero, **after** accounting for the number of variants tried and
  the non-normality of returns.
- ≥ 0.95 is the evidence bar. With many trials, even a decent observed Sharpe can have a low DSR. That's the test
  working, not failing.

### PBO

- The probability that the variant chosen as best in-sample is below median out of sample.
- Under 0.2 is good, 0.2–0.5 is weak, and above 0.5 means the selection process is likely choosing noise.

### What to write in a report, every time

1. Data: REAL or SIMULATED, source, date range, adjustment.
2. Universe and how it was chosen (and when).
3. Costs assumed.
4. Number of variants tried.
5. Training vs holdout split dates.
6. Results with uncertainty (bootstrap intervals).
7. What would change the conclusion.
8. "Past results do not predict future results. Paper trading only."

---

## 6.4 Frequently asked questions

**Q: Can Compass beat Renaissance, Two Sigma or Citadel?**
No. Those firms have proprietary data, execution infrastructure, hundreds of researchers, and in some cases
decades of fitted models. Their best funds are closed to outside money. A personal tool on free daily data
competes with **published, simple playbooks**, which is what the Quant League measures.

**Q: Then what's a realistic goal?**
A diversified, low-turnover trend and risk-premia portfolio that, after costs and on data it wasn't tuned on,
has a higher Sharpe and smaller drawdowns than 60/40 and than most simple published rules, and that holds up in a
forward paper test.

**Q: Why not just optimise every parameter for the best backtest?**
Because the best backtest of many tries is mostly luck. The Deflated Sharpe and PBO quantify this. Choosing
parameters from the literature and from structural reasoning, and testing a few variants, produces results that
survive.

**Q: Why long-only?**
For equities, shorting costs borrow fees and fights the long-run upward drift. For a multi-asset ETF portfolio,
holding assets that rise in selloffs (bonds, gold, dollar) replaces much of the benefit of shorting. Short
positions could be added as an option for the portfolio, but only with explicit borrow-cost modelling.

**Q: Why does buy-and-hold win on demo data?**
Demo data is a random walk with positive drift. With no trends to find, the best strategy is to be fully
invested all the time to collect the drift, and that's buy-and-hold.

**Q: Should I add more indicators?**
Only indicators with a reason to work and low correlation to existing rules (Part 2.15). More indicators without
that just add estimation noise.

**Q: How long until I know whether it works?**
A backtest can quickly reject bad ideas. Confirming a modest edge takes years of out-of-sample data. That's why
the forward paper test (Sprint 10) matters, and why patience is part of the method.

**Q: Can the AI (ASK) choose trades?**
ASK explains the quant model's view and the data. It doesn't decide trades, and its words are never inputs to the
backtested model, because there's no honest way to backtest an LLM's judgement (it has seen the future in its
training data).

**Q: What if v3.1 is worse on the holdout?**
Record it, keep v3 as default, and move on to structural changes. A negative result is real information. Rerunning
until it's positive destroys the holdout's value.

**Q: How many symbols should the league use?**
More independent assets give more statistical power. 15–25 diverse ETFs is a good balance. Adding 30 highly
correlated tech stocks adds little power.

**Q: Is it OK to use the 2020 crash to choose the drawdown overlay settings?**
No. Fix overlay thresholds from prior reasoning (e.g. 10% / 30%), then observe how they behave in 2020. If you
choose thresholds by looking at 2020, the 2020 result is no longer evidence.

---

# PART 7. KNOW YOUR RIVALS

The Quant League compares Compass against 10 published playbooks. To beat them, understand each one: what it
does, when it wins, when it loses, and what Compass can do better.

All 10 are **long-or-flat** in Compass (long when the rule says so, otherwise cash), with the same costs.

---

## 7.1 Time-series momentum (Moskowitz, Ooi and Pedersen, 2012), `tsmom`

**Rule:** once a month, go long if the trailing 12-month return is positive, otherwise cash.

**Strengths:**

- Very low turnover (about 1–3 switches a year).
- Catches big, long trends.
- Strong evidence across asset classes.

**Weaknesses:**

- Slow to exit: in a sharp crash, it may stay long for weeks until the 12-month return turns negative.
- Binary: fully in or fully out, so no sizing by conviction or volatility.
- One lookback only, which is a single point of failure.

**How Compass can beat it:**

- Several lookbacks blended (EWMAC at four speeds) means less dependence on one horizon.
- Volatility targeting cuts exposure when volatility spikes, often *before* the 12-month return turns negative.
- Continuous sizing.

**Where it will be hard to beat:** strong, steady bull markets with low volatility. TSMOM is 100% invested, while
Compass may be at 70–90% unless the floor (Part 3.6) is on.

---

## 7.2 Faber's 10-month moving average (Faber, 2007), `faber`

**Rule:** at each month end, long if the close is above its 10-month (≈200-day) simple moving average, otherwise cash.

**Strengths:**

- Simple and very low turnover.
- Historically halved drawdowns in 2000–02 and 2008 for US equities.

**Weaknesses:**

- Whipsaws in sideways markets around the average (e.g. 2011, 2015–16, 2018).
- Monthly checking can miss fast crashes (2020).

**How Compass can beat it:**

- Smoother forecast strength near the crossover. A small positive forecast means a small position, not 100%.
- Breakout and momentum rules add confirmation.

**Hard to beat in:** markets with a few long trends and clean crossovers.

---

## 7.3 Turtle breakout (Dennis and Eckhardt), `donchian`

**Rule:** buy on a 20-day high; exit on a 10-day low.

**Strengths:**

- Gets in early on new trends.
- Simple and objective.

**Weaknesses:**

- Many false breakouts in choppy markets, with high turnover.
- The original Turtle system used futures and pyramiding; the single-entry version is weaker.

**How Compass can beat it:**

- Smoothed breakouts at three lookbacks.
- Weights that learn whether fast breakouts pay their costs (Part 3.4).
- Volatility sizing.

---

## 7.4 52-week high breakout (George and Hwang, 2004), `high52`

**Rule:** buy when the price makes a new 252-day high; exit on a 50-day low.

**Strengths:** captures anchoring; prices near highs tend to keep going.

**Weaknesses:** late entries after a long decline; a long exit lag.

**How Compass can beat it:** the "near high" continuous rule (Part 2.10) as one input among many, plus volatility
sizing.

---

## 7.5 Golden cross (50/200-day SMA), `smaCross`

**Rule:** long when the 50-day SMA is above the 200-day SMA.

**Strengths:**

- Widely followed, which may make it partly self-fulfilling.
- Low turnover.

**Weaknesses:**

- Very slow: SMAs lag a lot.
- Exits well after a top and re-enters well after a bottom.

**How Compass can beat it:** EMAs lag less than SMAs of the same length; several speeds; volatility sizing.

**Why it often scores well on drifting data:** it's invested most of the time in a rising market. Same
exposure issue as TSMOM.

---

## 7.6 MACD crossover (Appel), `macd`

**Rule:** long when the MACD line (12/26 EMA difference) is above its 9-day signal line.

**Strengths:** fast.

**Weaknesses:** high turnover; many whipsaws.

**Why it may have scored high on demo:** with low costs and drift, a fast long-biased rule spends a lot of time
invested.

**How Compass can beat it:** cost-aware weights penalise fast rules that don't earn their costs; volatility sizing.

---

## 7.7 ADX trend strength (Wilder), `adxTrend`

**Rule:** long when ADX > 25 (a strong trend) and +DI > −DI (the trend is up).

**Strengths:** filters out sideways markets.

**Weaknesses:**

- ADX is slow to rise, so it misses the early part of trends.
- The 25 threshold is arbitrary.

**How Compass can beat it:** trend quality (R², Part 2.6) is a cleaner "trend strength" measure, used as a
continuous weight rather than a threshold.

---

## 7.8 Keltner channel breakout, `keltner`

**Rule:** buy when the price closes above the EMA + k × ATR band; exit back inside.

**Strengths:** adapts to volatility.

**Weaknesses:** whipsaws near the band; parameter-sensitive.

**How Compass can beat it:** continuous forecasts instead of thresholds; blending several breakout lengths.

---

## 7.9 Connors RSI-2 dip buying, `rsi2`

**Rule:** in a long-term uptrend (price above its 200-day SMA), buy when 2-day RSI < 10, and sell after a bounce.

**Strengths:**

- Exploits short-term mean reversion in equity indices.
- Historically a high win rate with short holding periods.
- **Low correlation with trend rules.**

**Weaknesses:**

- Many trades, so it's cost-sensitive.
- Large losses when a dip keeps going (2008, 2020).
- The edge has weakened since publication.

**How Compass can beat it:** don't, directly. **Borrow it.** The trend-dip rule (Part 2.4) brings this
diversifying idea into the ensemble with volatility sizing.

---

## 7.10 Bollinger band mean reversion, `bollinger`

**Rule:** buy when the price closes below the lower band (20-day SMA − 2σ); exit at the middle band.

**Strengths:** mean reversion in range-bound markets.

**Weaknesses:**

- Buys into crashes.
- In trending downturns it keeps buying.
- Low win size.

**How Compass can beat it:** the trend filter (only buy dips in uptrends), volatility sizing, and combination
with trend rules.

---

## 7.11 Benchmark context: buy-and-hold

**Not counted in the league, but always shown.**

- On real equity data over the last 15 years, buy-and-hold SPY has been extremely hard to beat on total return.
  That was a historically strong bull market.
- A trend strategy's job isn't to beat it on total return in bull markets. It's to provide **better risk-adjusted
  returns and smaller drawdowns across full cycles**, and to diversify.
- **Fair comparisons:**
  - Sharpe vs buy-and-hold.
  - Return at matched volatility: lever or de-lever buy-and-hold to the strategy's volatility, then compare
    returns.
  - Drawdown and recovery time.
  - Performance in the stress windows (Part 4.6.5).

## 7.12 League tactics summary

| Rival | Why it scores well | Compass counter |
|---|---|---|
| TSMOM, Faber, golden cross | Fully invested in long uptrends | Long-bias floor (3.6); diversified portfolio (4.1) |
| MACD | Long-biased and fast on drifting data | Cost-aware weights (3.4); realistic costs |
| Donchian, 52-week high, Keltner | Catch new trends early | Smoothed breakouts (2.2) + near-high rule (2.10) |
| ADX | Avoids chop | Trend-quality weighting (2.6) |
| RSI-2, Bollinger | Diversifying mean reversion | Trend-dip rule (2.4) inside the ensemble |

---

# PART 8. FORMULA CHEAT SHEET

All returns are simple daily returns `r_t = P_t / P_t−1 − 1` unless stated. Annualisation uses 252 trading days.

### Moving averages

```
SMA_n(t)  = (1/n) × Σ_{k=0}^{n−1} P_{t−k}
EMA_n(t)  = α × P_t + (1 − α) × EMA_n(t−1),   α = 2 / (n + 1)
```

### Volatility

```
EWMA variance:   σ²_t = λ × σ²_{t−1} + (1 − λ) × r²_t,   λ = 1 − 2/(span + 1)
Annualised:      σ_ann = σ_daily × √252
Price volatility (units of price): EWMA std of ΔP_t = P_t − P_{t−1}
Blend (v3):      σ = 0.7 × σ_36 + 0.3 × σ_252
Garman–Klass:    σ²_GK = ½ (ln H/L)² − (2 ln 2 − 1)(ln C/O)²
```

### Forecasts

```
EWMAC(f):        (EMA_f − EMA_{4f}) / σ_price
Breakout(n):     (P − (maxH_n + minL_n)/2) / (maxH_n − minL_n)
Momentum(n, s):  (P_{t−s} / P_{t−n} − 1) / (σ_daily × √(n − s))
Scaling:         f_scaled = clip(f_raw × 10 / mean|f_raw|, −20, 20)
Combination:     F = clip(FDM × Σ_k w_k f_k, −20, 20)
FDM:             1 / √(wᵀ ρ w),   ρ_ij ≥ 0,   capped at 2.5
Smoothing:       F_s(t) = F_s(t−1) + α (F(t) − F_s(t−1)),   α = 2/(span+1)
```

### Position sizing

```
target = min(maxLev, clip(F_s / 10, 0, 2) × σ* / σ)
floor option:  if F_s > 0: target = max(target, min(1, floor × σ*/σ))
DD overlay:    scale = clip(1 − (dd − ddStart)/(ddFull − ddStart), ddMin, 1)
Buffer (edge): B = bufferFrac × min(1, σ*/σ);  trade to nearest of [target − B, target + B]
```

### Costs

```
cost_t        = |pos_t − pos_{t−1}| × costPerSide
turnover/yr   = (Σ_t |Δpos_t|) / years
cost drag/yr  ≈ turnover × costPerSide         (one side per unit traded)
cost in SR    ≈ cost drag / σ_ann
```

(Compass charges cost on each unit traded, so a full round trip in and out of a position costs 2 × costPerSide.)

### Performance

```
Sharpe (annual)   = mean(r) / std(r) × √252        (excess over rf if rf is modelled)
CAGR              = (Equity_end / Equity_start)^(252/N) − 1
Max drawdown      = max_t (1 − Equity_t / max_{s≤t} Equity_s)
Sortino           = mean(r) / std(min(r, 0)) × √252
Calmar            = CAGR / MaxDD
SE(Sharpe_annual) ≈ √((1 + SR²/2) / years)
```

### Evidence statistics

```
PSR(SR*)    = Φ( (SR − SR*) √(n − 1) / √(1 − γ₃ SR + (γ₄ − 1)/4 × SR²) )      (per-period SR)
DSR         = PSR(SR*_N),  SR*_N = √V × ((1 − γ) Φ⁻¹(1 − 1/N) + γ Φ⁻¹(1 − 1/(N e)))
              γ = 0.5772 (Euler–Mascheroni), V = variance of trial Sharpes, N = trials
MinBTL      ≈ 2 ln N / SR²_annual   (years; rough form, see Bailey et al.)
PBO         = P(rank_OOS of in-sample best < median)  over CSCV splits
Holm        = sort p ascending; p_adj(k) = max_{j≤k} min(1, (m − j + 1) p_(j))
Portfolio SR ≈ SR × √(N / (1 + (N − 1) ρ̄))
```

### Point-in-time rules

```
Signal at close t  → trade at open t+1 → earns r from open t+1 onward
Fundamentals usable from filing date, not period end
Macro series usable from first-release date (FRED output_type=4, asOf)
Universe membership as of the start of each period (or label survivorship bias)
```

---

# PART 9. READY-TO-PASTE PROMPTS FOR EACH SPRINT

Use these in Claude Code, one per session, after the super prompt's PHASE 0 rules. Each one is self-contained.
Replace nothing; they refer to sections of this playbook by number.

### Prompt for Sprint 0 (baseline)

```text
Read docs/ALGO_IMPROVEMENT_PLAYBOOK.md Part 1 and Part 5 Sprint 0.
Do Sprint 0 exactly, step by step, ticking each box in docs/PROGRESS.md as you go.
Rules: never print key values; label demo results SIMULATED; no tuning.
Create test/helpers/synthetic.js, research/universe.json (15 diversified ETFs + 11 sectors),
research/trials.json, and scripts/research.mjs with every section listed in 0.5.
Run npm test, then npm run research. If real data is available, commit research/<date>.md as the baseline.
Finish with a PROGRESS entry answering the four "what to look for" questions in Sprint 0.
```

### Prompt for Sprint 1 (rule registry)

```text
Read Part 2.0 and Part 5 Sprint 1 of docs/ALGO_IMPROVEMENT_PLAYBOOK.md.
Refactor rules into rules.js with ruleContext and a RULES registry. rawForecasts must read the registry
with a default rule list identical, in name and order, to today's. Replace the breakout double loop with the
monotonic-deque version (no smoothing). Prove zero behaviour change: deep-equal tests on 3 synthetic series,
the full test suite, and an identical league output. Record timing before and after. Commit.
```

### Prompt for Sprint 2 (robust weights)

```text
Read Part 3.3 and Part 5 Sprint 2. Create weights.js with capAndRenormalise, shrinkWeights, clusterRules and
handcraftedWeights, plus fdmFromForecasts (correlations floored at 0). Add options weights, refit and fdmFrom to
quantModel, with defaults equal to v3. Write every test listed in 3.3.3, 3.3.4 and 3.3.7, plus truncation and
equivalence tests. Add weightsHistory to the output and show it in Strategy Lab's weights chart. On real data,
run only the training window (first 70%) for the two variants in 2.8, add them to research/trials.json, and
record training Sharpe, weight stability and turnover. Do NOT run the holdout. Commit.
```

### Prompt for Sprint 3 (costs and buffer)

```text
Read Parts 2.1, 3.4, 3.9 and Part 5 Sprint 3. Implement ruleReturnsNet and the ruleCosts option, ruleCostSR
diagnostics, costs.js with defaultCostBps(symbol) from the liquidity table, and bufferMode 'avgpos-edge' in
targetBacktest. Tests from 3.2, 3.3 and 3.7. Training-window run only; record turnover and net Sharpe; update
trials.json. Commit.
```

### Prompt for Sprint 4 (volatility)

```text
Read Part 3.5 and Part 5 Sprint 4. Create volmodels.js (ewmaVar, blendVol, garmanKlass, volFloor, qlike)
with the tests in 4.2. Write scripts/volstudy.mjs to compare QLIKE across volatility models on the TRAINING window
only, across the universe. Choose the lowest mean QLIKE (no trading trials used). Wire volModel into quantModel
with the v3 default. Equivalence and truncation tests. Commit with the study table in PROGRESS.
```

### Prompt for Sprint 5 (v3.1 and the one holdout run)

```text
Read Parts 1.3, 3.6, 3.10 and Part 5 Sprint 5. Write the full v3.1 configuration into PROGRESS BEFORE any
holdout run, choosing each option from the recorded training results. Test at most 3 floor variants on training
(record the trials). Register quantEnsemble31 (NOT_OPTIMIZABLE, registry entry "experimental"). Run the holdout
ONCE: npm run league -- --challenger quantEnsemble31, plus npm run research. Record everything listed in 5.6 and
decide using the Part 1.3 checklist. Update QUANT_METHODOLOGY.md with the honest result. Commit and push.
Never rerun the holdout with changed settings.
```

### Prompt for Sprint 6 (validation)

```text
Read Part 4.6 and Part 5 Sprint 6. Add pbo(M, S) with CSCV and spaTest to stats.js, with deterministic seeds and
the tests listed. Wire PBO, SPA and MinBTL into the research harness and EVID. Compute PBO for the Sprint 2–5
variants. Commit.
```

### Prompt for Sprint 7 (diversified trend portfolio)

```text
Read Part 4.1 and Part 5 Sprint 7. Build portfolio-trend.js following 4.1.3 and 4.1.4 step by step, reusing
alignSeries, covariance, applyCaps and weights.js. Tests from 4.1.5. Benchmarks: 60/40, equal-weight
buy-and-hold, SPY. Add runPortfolioLeague to league.js. Choose only the portfolio volatility target (10% or 12%)
on training, then run the holdout once. Add the PLAB "Trend portfolio" mode with a weights area chart and a
current weights table, plus a browser test. Document it. Commit and push.
```

### Prompt for Sprint 8 (new rules)

```text
Read Part 2 and Part 5 Sprint 8. For each rule in order (trend dip, trend quality, 12-1 momentum, smoothed
breakout, acceleration), do steps 8.x.1–8.x.7, recording each verdict. Then apply the pre-registered selection
rule in 8.9 on TRAINING results only, register quantEnsemble32, run the holdout once, record and decide. Commit.
```

### Prompt for Sprint 9 (meta-labelling)

```text
Read Part 4.4 and Part 5 Sprint 9. Build metalabel.js (tripleBarrier, purgedKFold, features at t only, logistic
model from learn.js). Write the shuffle test and the +1 lag test before evaluating anything. Only if
cross-validated AUC is at least 0.53 with reasonable calibration, run the holdout once. Record the result and
trials. Commit.
```

### Prompt for Sprint 10 (forward test)

```text
Read Part 4.6.4 and Part 5 Sprint 10. Freeze the chosen version in registry.js with its commit hash, params,
scalars and frozenAt. Build a local daily script (no deployment or cron without my explicit approval) that
computes target positions and appends them to the paper journal, never placing real orders. Add a report view
comparing live paper results with the backtest's expected band. Commit.
```

---

# PART 10. CHECKLISTS

### Before writing code for an idea

- [ ] Hypothesis written in one sentence.
- [ ] Falsification condition written.
- [ ] Source or reason for the idea noted (paper, mechanism).
- [ ] Expected correlation with existing rules estimated.
- [ ] Trials budget checked: will this push the total over about 20?

### Before committing

- [ ] `npm test` is green.
- [ ] A truncation test exists for any new time-series code.
- [ ] An equivalence test proves defaults are unchanged.
- [ ] No `console.log` left in library code.
- [ ] No secrets, no `.env`, no logs or counts files in `git status`.
- [ ] Doc comment on every new export, with units.
- [ ] PROGRESS entry written.

### Before running the holdout

- [ ] The configuration is written in PROGRESS **before** the run.
- [ ] Every training variant is in `research/trials.json`.
- [ ] The universe file is unchanged since Sprint 0.
- [ ] Costs set to the realistic defaults.
- [ ] You've accepted that this run is final, whatever it shows.

### After the holdout

- [ ] League before → after recorded.
- [ ] Holdout Sharpe with a bootstrap interval.
- [ ] Costs ×2 result.
- [ ] DSR with the trials total.
- [ ] PBO, if variants exist.
- [ ] Stress windows.
- [ ] Decision and reason recorded.
- [ ] `QUANT_METHODOLOGY.md` updated.

### Before calling anything "better" in the UI or docs

- [ ] It was measured on **real** data.
- [ ] It passed the Part 1.3 checklist.
- [ ] The wording says "historically, after costs, on data not used to build it", with the trials count.
- [ ] "Past results do not predict future results. Paper trading only." is visible.

### Report template

```md
# Research report <date>
Data: REAL (Alpaca, split/dividend adjusted) | SIMULATED DATA: NOT EVIDENCE
Universe: research/universe.json (fixed <date>), N symbols, <start>–<end>
Costs: per-symbol defaults (Part 3.4.2); also shown at ×2
Split: training = first 70% of each symbol; holdout = last 30%
Trials so far: <N> (research/trials.json)

## Summary
- Quant League: beats A of 10 (Holm α=0.05); ahead of B; mean holdout Sharpe X (vs buy-and-hold Y)
- DSR: Z  |  PBO: W  |  MinBTL: V years

## Strategy table (holdout)
| Strategy | Sharpe [95% CI] | CAGR | Max DD | Turnover | Avg exposure |

## Stress windows
| Window | Strategy | Buy & hold |

## What would change these conclusions
- ...

Past results do not predict future results. Paper trading only.
```

---

# PART 11. GLOSSARY

**Abstain.** The model holds no position because no rule has an edge, or signals cancel out. Compass's ensembles
can abstain on purpose.

**Adjusted prices.** Historical prices corrected for splits and dividends, so returns are continuous. Always use
them for backtests.

**Alpha.** Return not explained by exposure to the market or known factors. In Compass's evidence report, the
intercept of an OLS regression on factor returns.

**Annualise.** Convert a daily statistic to a yearly one: returns × 252, volatility × √252, Sharpe × √252.

**ATR (Average True Range).** The average daily range including gaps; a volatility measure in price units.

**Backtest.** A simulation of a strategy on historical data. Evidence only when it's out of sample, after costs,
and adjusted for the number of tries.

**Block bootstrap.** Resampling a time series in blocks (not single days) to keep autocorrelation and volatility
clustering, giving confidence intervals and p-values.

**Breakout.** A rule that goes long when the price moves to the top of its recent range.

**Buffer (no-trade zone).** A band around the target position inside which the model doesn't trade, to save costs.

**Buy-and-hold.** Buy once and hold. The default benchmark.

**CAGR.** Compound annual growth rate.

**Carry.** The return from holding an asset if prices don't change (dividends, interest, roll yield). Hard to
measure for ETFs with Compass's data.

**Clustering (of rules or assets).** Grouping similar items by correlation, so near-duplicates share one weight.

**Combinatorially symmetric cross-validation (CSCV).** The method behind PBO: many train/test splits of the
same data, checking whether the in-sample winner stays good out of sample.

**Cost per side.** The cost charged each time a unit is bought or sold, in basis points (1 bp = 0.01%).

**Covariance shrinkage.** Pulling an estimated covariance matrix toward a simple target to reduce estimation
error.

**Deflated Sharpe Ratio (DSR).** The probability that the true Sharpe is above zero after adjusting for the
number of trials and non-normal returns.

**Drawdown.** The fall from the highest equity so far, in percent.

**Embargo.** In cross-validation, dropping training samples just after a test fold to prevent leakage through
serial correlation.

**EMA, EWMA.** Exponential (weighted) moving average: recent values weigh more, decaying geometrically.

**EWMAC.** EWMA crossover: fast EMA minus slow EMA, divided by volatility. The core trend rule.

**Expanding window.** A statistic computed on all data from the start up to t, growing over time.

**FDM (forecast diversification multiplier).** Scales up a combined forecast to compensate for diversification
between rules, so the average forecast stays near 10.

**Forecast.** In Compass, a number between −20 and 20 saying how strongly to be long, with an average absolute
value of 10.

**Forward test (paper).** Running a frozen strategy on new data as it arrives, without changing it. The only
evidence that can't be overfit.

**Handcrafted weights.** Equal weights across clusters of similar items, then equal within each cluster.

**Holdout.** The part of the data not used for any choice. In Compass, the last 30% of each symbol's history.

**Holm correction.** A method to adjust p-values when testing many hypotheses, controlling the chance of any false
positive.

**HRP (hierarchical risk parity).** A clustering-based allocation method that avoids inverting a covariance matrix.

**IDM (instrument diversification multiplier).** Like FDM, but across assets in a portfolio.

**Look-ahead bias.** Using information not available at decision time. It's the most common backtest bug.

**Mean reversion.** The tendency of prices to move back toward an average after a short-term move.

**Mean-variance optimisation.** Choosing weights to maximise expected return for a given variance. It's
sensitive to estimation error.

**Meta-labelling.** A second model that decides whether to act on the first model's signal, and how big.

**MinBTL.** Minimum backtest length: the years of data needed for a Sharpe to be meaningful after N trials.

**Momentum (time-series).** Assets that have risen tend to keep rising for a while.

**Momentum (cross-sectional).** Assets that rose more than others tend to keep outperforming them for a while.

**Out of sample.** Data not used to build or choose the strategy.

**Overfitting.** Fitting noise in historical data, so the strategy looks good in the backtest and fails later.

**PBO (probability of backtest overfitting).** The chance that the variant chosen as best in-sample is below
median out of sample.

**Point-in-time data.** Data as it was known on each date, without later revisions.

**PSR (probabilistic Sharpe ratio).** The probability that the true Sharpe exceeds a threshold, given the observed
Sharpe, length and return shape.

**Purging.** Removing training samples whose labels overlap the test period.

**QLIKE.** A loss function for judging volatility forecasts; it penalises under-forecasting.

**Quant League.** Compass's head-to-head test of a challenger against 10 published playbooks with a paired
bootstrap and Holm correction.

**Reality Check (White).** A bootstrap test of whether the best of many strategies truly beats a benchmark.

**Regime.** A market state (e.g. uptrend and low volatility) defined by rules in `regime.js`.

**Residual momentum.** Momentum in the part of a stock's return not explained by the market.

**Risk parity.** Allocating so each asset contributes equal risk.

**Scaling (forecast).** Multiplying a raw rule output so its average absolute value is 10.

**Sharpe ratio.** Mean excess return divided by volatility, annualised.

**Shrinkage.** Pulling noisy estimates toward a simpler target (e.g. equal weights).

**Slippage.** The difference between the expected and actual fill price.

**Smoothing.** Averaging a forecast over recent days to reduce noise-driven trading.

**SPA (Hansen).** A more powerful version of White's Reality Check.

**Survivorship bias.** Testing only on assets that still exist today, which overstates results.

**Trend following.** Buying assets that are rising and selling (or avoiding) those that are falling.

**Trial.** One variant of a strategy run on real data. All trials count toward the DSR.

**Triple barrier.** A labelling method with profit-take, stop and time limits.

**Truncation test.** Checking that results on a prefix of the data equal the full results up to that point,
which proves no look-ahead.

**Turnover.** Total trading per year as a multiple of the account.

**Volatility targeting.** Sizing positions so expected volatility matches a target.

**Walk-forward.** Repeatedly fitting on past data and testing on the next period, moving forward in time.

---

# PART 12. REFERENCES

Read the original papers for any method before implementing it. Search titles to find current copies.

**Trend following and momentum**

- Moskowitz, T., Ooi, Y. H., Pedersen, L. H. (2012). *Time Series Momentum.* Journal of Financial Economics.
- Hurst, B., Ooi, Y. H., Pedersen, L. H. (2017). *A Century of Evidence on Trend-Following Investing.* AQR.
- Faber, M. (2007). *A Quantitative Approach to Tactical Asset Allocation.* Journal of Wealth Management.
- Jegadeesh, N., Titman, S. (1993). *Returns to Buying Winners and Selling Losers.* Journal of Finance.
- George, T., Hwang, C.-Y. (2004). *The 52-Week High and Momentum Investing.* Journal of Finance.
- Blitz, D., Huij, J., Martens, M. (2011). *Residual Momentum.* Journal of Empirical Finance.
- Barroso, P., Santa-Clara, P. (2015). *Momentum Has Its Moments.* Journal of Financial Economics.
- Antonacci, G. (2014). *Dual Momentum Investing.* McGraw-Hill.
- Clenow, A. (2015). *Stocks on the Move.*

**System design**

- Carver, R. (2015). *Systematic Trading.* Harriman House.
- Carver, R. (2019). *Leveraged Trading.* Harriman House.
- Carver, R. (2023). *Advanced Futures Trading Strategies.* Harriman House.

**Statistics and overfitting**

- Bailey, D., López de Prado, M. (2012). *The Sharpe Ratio Efficient Frontier.* (PSR)
- Bailey, D., López de Prado, M. (2014). *The Deflated Sharpe Ratio.* Journal of Portfolio Management.
- Bailey, D., Borwein, J., López de Prado, M., Zhu, Q. (2014/2017). *The Probability of Backtest Overfitting.*
- Bailey, D., Borwein, J., López de Prado, M., Zhu, Q. (2014). *Pseudo-Mathematics and Financial Charlatanism.*
  (MinBTL)
- White, H. (2000). *A Reality Check for Data Snooping.* Econometrica.
- Hansen, P. R. (2005). *A Test for Superior Predictive Ability.* Journal of Business & Economic Statistics.
- Politis, D., Romano, J. (1994). *The Stationary Bootstrap.* JASA.
- Holm, S. (1979). *A Simple Sequentially Rejective Multiple Test Procedure.* Scandinavian Journal of Statistics.
- Harvey, C., Liu, Y., Zhu, H. (2016). *…and the Cross-Section of Expected Returns.* Review of Financial Studies.

**Machine learning in finance**

- López de Prado, M. (2018). *Advances in Financial Machine Learning.* Wiley. (Triple barrier, meta-labelling,
  purged CV, HRP)
- López de Prado, M. (2016). *Building Diversified Portfolios that Outperform Out of Sample.* (HRP)

**Risk, volatility and factors**

- Glosten, L., Jagannathan, R., Runkle, D. (1993). (GJR-GARCH)
- Garman, M., Klass, M. (1980). *On the Estimation of Security Price Volatilities from Historical Data.*
- Patton, A. (2011). *Volatility Forecast Comparison Using Imperfect Volatility Proxies.* (QLIKE)
- Ledoit, O., Wolf, M. (2004). *Honey, I Shrunk the Sample Covariance Matrix.*
- Frazzini, A., Pedersen, L. H. (2014). *Betting Against Beta.*
- Novy-Marx, R. (2013). *The Other Side of Value: The Gross Profitability Premium.*
- Piotroski, J. (2000). *Value Investing: The Use of Historical Financial Statement Information.*
- Altman, E. (1968, and Z'' variants). *Financial Ratios, Discriminant Analysis and the Prediction of Corporate
  Bankruptcy.*
- Beneish, M. (1999). *The Detection of Earnings Manipulation.*
- Michaud, R. (1989). *The Markowitz Optimization Enigma: Is 'Optimized' Optimal?*

**Calendar and short-term effects**

- Jegadeesh, N. (1990). *Evidence of Predictable Behavior of Security Returns.* (Short-term reversal)
- McConnell, J., Xu, W. (2008). *Equity Returns at the Turn of the Month.*
- Connors, L., Alvarez, C. (2009). *Short Term Trading Strategies That Work.*

---

# CLOSING NOTE

The path to a better algorithm here is less about a secret indicator and more about discipline:

1. **Diversify** across genuinely different assets.
2. **Combine** rules robustly, with weights that don't chase noise.
3. **Size** by volatility, and **trade** only when it's worth the cost.
4. **Measure** honestly: count every try, judge once on unseen data, and keep a forward paper record.

Do these well, and Compass will have done what most published playbooks don't: shown, with evidence that
accounts for its own searching, whether it really is better.

Past results do not predict future results. Compass is for research and paper trading only.

---

# APPENDIX A. REFERENCE IMPLEMENTATION: `quant31.js`

A complete, self-contained sketch of Quant v3.1 that **reuses v3's building blocks** and leaves `quant.js`
untouched. It's written to match the conventions of `quant.js` and `targetBacktest` in this repository as of
2026-12-02. Treat it as a strong starting point, not finished code: every line still needs the tests in
Appendix C.

```js
// quant31.js — Compass Quant Ensemble v3.1 (experimental).
// Same pipeline as v3 (quant.js) with these options, each OFF when its value equals v3's:
//   weights:      'mv' (v3) | 'shrunk' | 'handcrafted'
//   refit:        days between weight refits (v3: 21)
//   ruleCosts:    charge each rule its own trading cost before weighting (v3: false)
//   costPerSide:  fraction per side used by ruleCosts (default 0.0005)
//   maxRuleWeight: cap on any rule's weight (v3: 1 = no cap)
//   fdmFrom:      'returns' (v3) | 'forecasts'
//   volFloorPct:  floor the vol forecast at this percentile of its own history (v3: null = off)
//   floor:        long-bias floor as a multiple of the vol-scaled position (v3: 0)
//   offset:       constant added to the combined forecast (v3: 0)
// Every value at bar i uses only data up to bar i. See docs/ALGO_IMPROVEMENT_PLAYBOOK.md Parts 3 and 5.
import { rawForecasts, scaleForecasts, combineWeights, ewmaVol } from './quant.js';

const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Cap each weight and renormalise, redistributing excess proportionally (Part 3.3.3). */
export function capAndRenormalise(w, cap) {
  const K = w.length;
  if (!K) return w;
  if (cap * K < 1) cap = 1 / K;
  let x = w.map((v) => Math.max(0, v));
  const s0 = x.reduce((a, v) => a + v, 0);
  if (!(s0 > 0)) return x;
  x = x.map((v) => v / s0);
  for (let it = 0; it < 50; it++) {
    const over = x.map((v) => v > cap + 1e-12);
    if (!over.some(Boolean)) break;
    const excess = x.reduce((a, v, i) => a + (over[i] ? v - cap : 0), 0);
    const free = x.reduce((a, v, i) => a + (over[i] ? 0 : v), 0);
    x = x.map((v, i) => (over[i] ? cap : free > 0 ? v + (excess * v) / free : v));
  }
  return x;
}

/** Average-linkage clustering on a correlation matrix (Part 3.3.4). */
export function clusterRules(corr, threshold = 0.7) {
  let cl = corr.map((_, i) => [i]);
  const link = (A, B) => { let s = 0; for (const i of A) for (const j of B) s += corr[i][j]; return s / (A.length * B.length); };
  while (cl.length > 2) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) {
      const l = link(cl[i], cl[j]); if (l > best) { best = l; bi = i; bj = j; }
    }
    if (best < threshold) break;
    cl[bi] = cl[bi].concat(cl[bj]); cl.splice(bj, 1);
  }
  return cl;
}

/** Pairwise correlation over indices where both series are non-null. */
function corrPair(a, b, from, to) {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let t = from; t <= to; t++) {
    const x = a[t], y = b[t];
    if (x == null || y == null) continue;
    n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  if (n < 30) return 0;
  const cov = sab / n - (sa / n) * (sb / n), va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
  return va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0;
}

/** Forecast correlation matrix over [from, to] with negatives floored at 0. */
function forecastCorr(f, from, to) {
  const K = f.length;
  const C = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let i = 0; i < K; i++) for (let j = i; j < K; j++) {
    const v = i === j ? 1 : Math.max(0, corrPair(f[i], f[j], from, to));
    C[i][j] = C[j][i] = v;
  }
  return C;
}

const fdmOf = (w, C, cap = 2.5) => {
  let q = 0;
  for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) q += w[i] * w[j] * C[i][j];
  return q > 0 ? Math.min(cap, 1 / Math.sqrt(q)) : 1;
};

export function quantModel31(bars, p = {}) {
  const window = Math.max(60, p.window ?? 252), refit = p.refit ?? 21, vt = p.volTarget ?? 0.2;
  const mode = p.weights ?? 'mv', cap = p.maxRuleWeight ?? 1, cps = p.costPerSide ?? 0.0005;
  const c = bars.map((b) => b.c), n = c.length;
  const { names, raw } = rawForecasts(bars, { ml: !!p.ml, h: p.h ?? 20 });
  const f = scaleForecasts(raw);
  const K = names.length;
  const r = c.map((x, i) => (i > 0 ? x / c[i - 1] - 1 : 0));

  // Volatility: v3 blend, plus an optional floor at a percentile of its own history up to i.
  const vFast = ewmaVol(c), vSlow = ewmaVol(c, 252);
  const vol = vFast.map((v, i) => (v == null ? null : vSlow[i] == null ? v : 0.7 * v + 0.3 * vSlow[i]));
  if (p.volFloorPct != null) {
    const hist = [];
    for (let i = 0; i < n; i++) {
      if (vol[i] == null) continue;
      hist.push(vol[i]);
      if (hist.length >= 252) {
        // O(n log n) per step is fine for a sketch; replace with a running order statistic if slow.
        const s = [...hist].sort((a, b) => a - b);
        const fl = s[Math.floor(p.volFloorPct * (s.length - 1))];
        vol[i] = Math.max(vol[i], fl);
      }
    }
  }

  const sa = 2 / ((p.smooth ?? 5) + 1);
  let Fs = null, cur = null;
  const combined = new Array(n).fill(null), target = new Array(n).fill(null);
  const weightsAt = new Array(n).fill(null), fdmAt = new Array(n).fill(null);

  for (let i = 0; i < n; i++) {
    const first = i - window + 1;
    if (first < 2) continue;
    if (cur == null || i % refit === 0) {
      // Rule returns over the window: v3 uses (f/10)·r; ruleCosts also charges each rule its own trades.
      const R = [];
      for (let k = 0; k < K; k++) {
        const xs = [];
        let prev = 0;
        for (let t = first; t <= i; t++) {
          const pos = f[k][t - 1] == null ? 0 : f[k][t - 1] / 10;
          let ret = pos * r[t];
          if (p.ruleCosts) {
            const lp = clip(pos, 0, 2);
            ret -= Math.abs(lp - prev) * cps;
            prev = lp;
          }
          xs.push(ret);
        }
        R.push(xs);
      }
      const base = combineWeights(R);
      let w = base.w;
      if (mode === 'shrunk') {
        const a = window / (window + 750), eq = 1 / K;
        w = w.map((x) => a * x + (1 - a) * eq);
      } else if (mode === 'handcrafted') {
        const C = forecastCorr(f, first, i);
        const cl = clusterRules(C, 0.7);
        w = new Array(K).fill(0);
        for (const g of cl) for (const k of g) w[k] = 1 / cl.length / g.length;
      }
      if (cap < 1) w = capAndRenormalise(w, cap);
      const fdm = (p.fdmFrom ?? 'returns') === 'forecasts' ? fdmOf(w, forecastCorr(f, first, i)) : base.fdm;
      cur = { w, fdm };
    }
    weightsAt[i] = cur.w; fdmAt[i] = cur.fdm;

    let F = 0, any = false;
    for (let k = 0; k < K; k++) if (f[k][i] != null && cur.w[k] > 0) { F += cur.w[k] * f[k][i]; any = true; }
    if (!any) { combined[i] = 0; target[i] = 0; Fs = 0; continue; }
    F = clip(cur.fdm * F + (p.offset ?? 0), -20, 20);
    Fs = Fs == null ? F : sa * F + (1 - sa) * Fs;
    F = Fs; combined[i] = F;

    const scale = vol[i] > 0 ? vt / vol[i] : 0;
    let tgt = clip(clip(F / 10, 0, 2) * scale, 0, 1);
    if ((p.floor ?? 0) > 0 && F > 0) tgt = Math.max(tgt, Math.min(1, p.floor * scale));
    target[i] = tgt;
  }

  const why = (i) => {
    const w = weightsAt[i];
    if (!w) return 'warming up';
    const top = names.map((nm, k) => ({ nm, c: f[k][i] != null ? w[k] * f[k][i] : 0, w: w[k] }))
      .filter((x) => x.w > 0).sort((a, b) => Math.abs(b.c) - Math.abs(a.c)).slice(0, 3);
    return `v3.1 forecast ${combined[i] == null ? '—' : combined[i].toFixed(1)} (FDM ${fdmAt[i].toFixed(2)}, vol ${vol[i] ? (vol[i] * 100).toFixed(0) : '?'}%); top ${top.map((x) => `${x.nm} ${x.c >= 0 ? '+' : ''}${x.c.toFixed(1)}`).join(', ') || 'none'}`;
  };
  return { names, forecasts: f, combined, target, weightsAt, fdmAt, vol, why };
}
```

**Important equivalence detail:** with `{ weights: 'mv', refit: 21, ruleCosts: false, maxRuleWeight: 1,
fdmFrom: 'returns', volFloorPct: null, floor: 0, offset: 0 }`, `quantModel31` must produce exactly the same
`target` as `quantModel`. The equivalence test in Appendix C proves this. If it fails, fix `quant31.js`, never
`quant.js`.

**Known simplifications to fix before relying on it:**

- `ruleCosts` charges the rule's change in *forecast-units position*, not the vol-scaled position. That's simpler
  but slightly different from Part 3.4.1. Decide which, and document it.
- The vol-floor percentile uses a sort on every bar (slow on 30 years of data). Replace it with a two-heap running
  percentile, or update only every 21 bars (still causal).
- The `handcrafted` mode recomputes correlations at each refit over the window. With `refit: 252` that's cheap.

---

# APPENDIX B. REGISTERING v3.1 IN `strategies.js`

```js
import { quantModel31 } from './quant31.js';

// inside STRATEGIES, after quantEnsemble:
quantEnsemble31: {
  name: 'Compass Quant Ensemble v3.1 (experimental)',
  ref: 'v3 + robust weights, rule costs, forecast-based FDM, vol floor, optional long-bias floor',
  params: { volTarget: 20, window: 756, buffer: 10, smooth: 5, ml: 0, h: 20,
            weights: 'handcrafted', refit: 252, ruleCosts: 1, maxRuleWeight: 25, fdmFrom: 'forecasts',
            volFloorPct: 5, floor: 0, offset: 0 },
  labels: {
    volTarget: 'Volatility target (% a year)', window: 'Days of history for weights', buffer: 'Trade only when the target moves by (% of account)',
    smooth: 'Forecast smoothing (days)', weights: 'Rule weights (mv, shrunk, handcrafted)', refit: 'Days between weight refits',
    ruleCosts: 'Charge each rule its trading costs (1 = yes)', maxRuleWeight: 'Max weight of one rule (%)',
    fdmFrom: 'Diversification multiplier from (returns, forecasts)', volFloorPct: 'Vol floor percentile (%, blank = off)',
    floor: 'Long-bias floor (0 = off)', offset: 'Forecast offset (0 = off)',
  },
  desc: 'Experimental successor to v3. Same rules; weights are clustered and capped instead of chasing recent returns; fast rules pay their own costs; volatility has a floor. Results are judged once on unseen data (see docs/ALGO_IMPROVEMENT_PLAYBOOK.md).',
  prepare: (b, p) => quantModel31(b, {
    window: p.window, refit: p.refit, volTarget: (p.volTarget ?? 20) / 100, smooth: p.smooth, ml: !!p.ml, h: p.h,
    weights: p.weights, ruleCosts: !!p.ruleCosts, maxRuleWeight: (p.maxRuleWeight ?? 100) / 100,
    fdmFrom: p.fdmFrom, volFloorPct: p.volFloorPct == null ? null : p.volFloorPct / 100,
    floor: p.floor, offset: p.offset,
  }),
  warmup: (p) => Math.max(300, (p.window || 252) + 2),
  target: (c, i) => c.target[i],
  explain: (c, i) => c.why(i),
  signal: (c, i, long) => {
    const t = c.target[i];
    if (t == null) return null;
    if (!long && t > 0.05) return { action: 'buy', reason: c.why(i) };
    if (long && t <= 0.05) return { action: 'sell', reason: c.why(i) };
    return null;
  },
},
```

Then:

- add `'quantEnsemble31'` to `NOT_OPTIMIZABLE`;
- exclude it from `COUNSEL_STRATEGIES` in `counsel.js` until it's adopted;
- add a `registry.js` entry `quant-ensemble-v3.1` with status `experimental`;
- update the strategy-count tests (they count strategies and UI options).

**Note:** a `window` of 756 days (3 years) means a longer warm-up than v3 (about 3 years before the first
position). That's a real cost on short histories. Count the choice of window as part of the configuration, and
show the warm-up in the UI.

---

# APPENDIX C. TEST FILE SKELETON: `test/quant31.test.js`

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { quantModel } from '../quant.js';
import { quantModel31, capAndRenormalise, clusterRules } from '../quant31.js';
import { backtest } from '../strategies.js';
import { randomWalk, trending, regimeSwitch } from './helpers/synthetic.js';

const V3_EQUIV = { weights: 'mv', refit: 21, ruleCosts: false, maxRuleWeight: 1, fdmFrom: 'returns', volFloorPct: null, floor: 0, offset: 0 };

test('v3.1 with v3 settings equals v3 exactly', () => {
  for (const seed of [1, 2, 3]) {
    const bars = randomWalk(1400, { seed });
    const a = quantModel(bars, { window: 252, volTarget: 0.2 });
    const b = quantModel31(bars, { window: 252, volTarget: 0.2, ...V3_EQUIV });
    assert.deepEqual(b.target, a.target);
  }
});

test('no look-ahead for every option', () => {
  const bars = randomWalk(1300, { seed: 9 });
  const opts = { weights: 'handcrafted', refit: 252, ruleCosts: true, maxRuleWeight: 0.25, fdmFrom: 'forecasts', volFloorPct: 0.05, floor: 0.3, offset: 3 };
  const full = quantModel31(bars, opts);
  for (const k of [500, 800, 1100]) {
    const part = quantModel31(bars.slice(0, k), opts);
    for (let i = 0; i < k; i++) assert.equal(part.target[i], full.target[i], `i=${i} k=${k}`);
  }
});

test('capAndRenormalise: sums to 1, respects the cap, handles impossible caps', () => {
  const w = capAndRenormalise([0.7, 0.2, 0.1], 0.4);
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(w.every((x) => x <= 0.4 + 1e-9));
  const eq = capAndRenormalise([0.9, 0.1], 0.3); // 2 × 0.3 < 1 → equal
  assert.deepEqual(eq.map((x) => +x.toFixed(6)), [0.5, 0.5]);
});

test('clusterRules groups near-duplicates', () => {
  const C = [[1, 0.95, 0.1], [0.95, 1, 0.1], [0.1, 0.1, 1]];
  const cl = clusterRules(C, 0.7).map((g) => g.sort()).sort((a, b) => a.length - b.length);
  assert.deepEqual(cl, [[2], [0, 1]]);
});

test('handcrafted weights sum to 1 and are capped', () => {
  const m = quantModel31(randomWalk(1500, { seed: 4 }), { weights: 'handcrafted', refit: 252, maxRuleWeight: 0.25 });
  const w = m.weightsAt.findLast((x) => x);
  assert.ok(Math.abs(w.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(w.every((x) => x <= 0.25 + 1e-9));
});

test('rule costs reduce turnover-heavy weight', () => {
  const bars = randomWalk(1500, { seed: 6 });
  const a = quantModel31(bars, { ruleCosts: false });
  const b = quantModel31(bars, { ruleCosts: true, costPerSide: 0.002 });
  const idx = a.names.indexOf('Reversal 5');
  const wa = a.weightsAt.at(-1)[idx], wb = b.weightsAt.at(-1)[idx];
  assert.ok(wb <= wa + 1e-12, `reversal weight ${wb} should not exceed ${wa}`);
});

test('floor raises exposure only when the forecast is positive', () => {
  const bars = trending(1500);
  const a = quantModel31(bars, { floor: 0 }), b = quantModel31(bars, { floor: 0.5 });
  for (let i = 0; i < bars.length; i++) {
    if (a.target[i] == null) continue;
    if (a.combined[i] <= 0) assert.equal(b.target[i], a.target[i]);
    else assert.ok(b.target[i] >= a.target[i] - 1e-12);
  }
});

test('mechanism: profits on a clean trend, no invented edge on a driftless walk', () => {
  const t = backtest(trending(2500), 'quantEnsemble31', {}, { costBps: 5 });
  assert.ok(t.metrics.sharpe > 0.3);
  const s = [11, 12, 13, 14, 15].map((seed) => backtest(randomWalk(2500, { seed, drift: 0 }), 'quantEnsemble31', {}, { costBps: 5 }).metrics.sharpe);
  assert.ok(s.reduce((a, b) => a + b, 0) / s.length < 0.3);
});

test('regime switch: the drawdown is smaller than buy-and-hold', () => {
  const bars = regimeSwitch(1500);
  const r = backtest(bars, 'quantEnsemble31', {}, { costBps: 5 });
  assert.ok(r.metrics.maxDDPct < r.bhMetrics.maxDDPct);
});
```

(Adjust field names, e.g. `maxDDPct` and `sharpe`, to match `metricsOf`'s actual output. Check them with a quick
`console.log(Object.keys(r.metrics))` once.)

---

# APPENDIX D. RESEARCH HARNESS SKELETON: `scripts/research.mjs`

```js
#!/usr/bin/env node
// Compass research harness: one dated, reproducible report. See docs/ALGO_IMPROVEMENT_PLAYBOOK.md Part 1.3 and Sprint 0.
//   npm run research [-- --challenger quantEnsemble31] [--holdout 0.3]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { getBars } from '../api/market.js';
import { backtest } from '../strategies.js';
import { runLeague, formatLeague } from '../league.js';
import { deflatedSharpe, realityCheck } from '../stats.js';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const challenger = flag('challenger', 'quantEnsemble');
const holdout = Number(flag('holdout', 0.3));
const STRATS = ['buyhold', 'superEnsemble', 'superAdaptive', 'quantEnsemble', ...(challenger !== 'quantEnsemble' ? [challenger] : [])];

const universe = JSON.parse(await readFile('research/universe.json', 'utf8'));
const trials = JSON.parse(await readFile('research/trials.json', 'utf8'));
const totalTrials = Object.values(trials.families).reduce((a, b) => a + b, 0);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let demo = false;
const data = [];
for (const s of universe.symbols) {
  const sym = typeof s === 'string' ? s : s.symbol;
  try {
    const r = await getBars(sym, 'MAX');
    demo ||= !!r.demo;
    data.push({ symbol: sym, bars: r.bars, provenance: r.provenance });
  } catch (e) { console.error(`${sym}: ${e.message}`); }
  await sleep(250);
}

const rows = [];
const excess = {};
for (const { symbol, bars } of data) {
  if (bars.length < 600) continue;
  const runs = Object.fromEntries(STRATS.map((k) => [k, backtest(bars, k, {}, { costBps: 5 })]));
  const from = Math.max(...STRATS.map((k) => runs[k].start));
  const cut = from + Math.floor((bars.length - 1 - from) * (1 - holdout));
  const rets = (curve) => { const out = []; for (let i = cut + 1; i < curve.length; i++) out.push(curve[i] / curve[i - 1] - 1); return out; };
  const bh = rets(runs.buyhold.curve);
  for (const k of STRATS) {
    const r = rets(runs[k].curve);
    const m = r.reduce((a, b) => a + b, 0) / r.length;
    const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
    const d = deflatedSharpe(r, totalTrials);
    rows.push({ symbol, strategy: k, holdoutSharpe: sd > 0 ? (m / sd) * Math.sqrt(252) : 0, dsr: d.dsr, turnover: runs[k].metrics.turnoverPerYear ?? null });
    if (k !== 'buyhold') (excess[k] ||= []).push(...r.map((x, i) => x - bh[i]));
  }
}

const league = runLeague(data, { challenger, holdout });
const rc = realityCheck(Object.values(excess));
const date = new Date().toISOString().slice(0, 10);
const stamp = demo ? 'SIMULATED DATA: NOT EVIDENCE' : 'REAL DATA';

const md = [
  `# Research report ${date}`,
  `**${stamp}**. Universe fixed ${universe.asOf}; ${data.length} symbols; holdout = last ${Math.round(holdout * 100)}%; trials so far: ${totalTrials}.`,
  '',
  '## Quant League',
  '```', formatLeague(league, { demo }), '```',
  '',
  '## Mean holdout Sharpe by strategy',
  '| Strategy | Mean Sharpe | Mean DSR | Mean turnover |', '|---|---|---|---|',
  ...STRATS.map((k) => {
    const rs = rows.filter((r) => r.strategy === k);
    const avg = (f) => rs.reduce((a, r) => a + (r[f] ?? 0), 0) / (rs.length || 1);
    return `| ${k} | ${avg('holdoutSharpe').toFixed(2)} | ${avg('dsr').toFixed(2)} | ${avg('turnover').toFixed(1)} |`;
  }),
  '',
  `## White's Reality Check (best strategy vs buy-and-hold): p = ${rc ? rc.p.toFixed(3) : 'n/a'}`,
  '',
  'Past results do not predict future results. Paper trading only.',
].join('\n');

await mkdir('research', { recursive: true });
await writeFile(`research/${date}.md`, md);
await writeFile(`research/${date}.json`, JSON.stringify({ date, stamp, totalTrials, rows, league: { ...league }, realityCheck: rc }, null, 2));
console.log(md);
```

(Check `realityCheck`'s return shape in `stats.js` and adjust `rc.p` if it's named differently. Add the
stress-window section from `scenarios.js` as Sprint 0 step 0.5 requires.)

---

# APPENDIX E. DATA DICTIONARY (COMPASS MODULES THIS PLAYBOOK TOUCHES)

| Module | What it provides | Used in |
|---|---|---|
| `quant.js` | `rawForecasts`, `scaleForecasts`, `combineWeights`, `quantModel`, `ewmaVol`, `ewmaPriceVol` | everywhere |
| `strategies.js` | `STRATEGIES`, `backtest`, `targetBacktest`, `metricsOf`, `splitTest`, `NOT_OPTIMIZABLE`, `ema` | registration, backtests |
| `league.js` | `RIVALS`, `runLeague`, `formatLeague`, `holm`, `pairedSharpeTest` | scoreboard |
| `stats.js` | `blockBootstrap`, `psr`, `deflatedSharpe`, `realityCheck`, `neweyWestT`, `classifyEvidence` | validation |
| `validate.js` | `evidenceReport`, `minBacktestYears`, `holdoutNeeded`, `ols` | EVID, reports |
| `evaluate.js` | breakeven costs and evaluation helpers | sensitivity, response curves |
| `portfolio.js` | `alignSeries`, `covariance`, `riskParity`, `minVariance`, `applyCaps`, `portfolioBacktest` | trend portfolio |
| `regime.js` | `regimeSeries`, `classifyAt`, `regimeReport` | regime breakdown |
| `learn.js` | `walkForward` (ML odds) | ML rule, meta-labelling |
| `scenarios.js` | historical stress windows | stress reports |
| `registry.js` | model registry, append-only history | freezing versions |
| `counsel.js` | `COUNSEL_STRATEGIES`, `ensembleDecision` | what the counsel uses |
| `api/market.js` | `getBars(symbol, range, ...)` | data in scripts |
| `api/macro.js` | point-in-time FRED series | macro dial |
| `backtest.worker.js` | browser worker for heavy runs | UI |

---

*End of playbook.*
