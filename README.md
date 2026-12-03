# Compass Verify

**Separate skill from luck in trading strategies.** Compass Verify checks a strategy's returns and tells you whether
the edge is real, or whether it's the luckiest of many tries, a look-ahead bug, bad data, or just the market. It's
built for firms that fund, list or promote traders (prop firms, strategy marketplaces, copy-trading apps, trading
communities, AI strategy tools), and anyone can use it free to check their own backtest.

> Beta · research only, not investment advice · Node 22, no build step, no runtime dependencies · tests run on every push

## What it does

- **Check one strategy:** drop a CSV of dates and returns. You get:
  - a verdict: Verified, Promising, Unproven, Likely overfit, Data problem or Underperforming;
  - a 0–100 skill score with a public formula, and the reasons behind both;
  - look-ahead and data flags, the Deflated Sharpe for every version tried, and the probability of backtest
    overfitting (PBO);
  - cost sensitivity, and what would make the case more convincing.
- **Screen many:** batch-check up to 200 strategies against your own pass rules, ranked, with reasons, and exported
  to CSV.
- **Track forward:** register a strategy and append live results to a tamper-evident hash chain, compared with what
  the backtest implied.
- **API:** `POST /api/verify` (single or batch) with API keys, plus signed "Verified by Compass" badges.
- **Python:** `clients/python`: `from compass_verify import verify`.

Files are processed in the browser and never uploaded. No analytics, no cookies.
Method: [docs/VERIFY_METHOD.md](docs/VERIFY_METHOD.md) · API: [docs/api/openapi.yaml](docs/api/openapi.yaml).

## Quick start

```
npm install
npm start            # then open http://localhost:3000
```

If `git pull` ever fails, run `npm run sync`. It backs up anything local, matches GitHub, and never touches `.env`.

## The quant algorithm (Quant Ensemble v3 / v3.1)

The repository also contains Compass's own systematic trend algorithm and the tools to improve it honestly. These
need Alpaca keys in `.env` (copy `.env.example`).

| Command | What it does |
| --- | --- |
| `npm run train-quant` | Tries improvements on the oldest 70% of each ETF's history only, and keeps only those that help on most symbols. Every attempt is counted in `research/trials.json`. |
| `npm run holdout` | Judges the trained version **once** on the newest 30%, against 10 published quant playbooks (the Quant League). |
| `npm run league` | The Quant League on any symbols: `npm run league -- SPY TLT GLD --challenger quantEnsemble31`. |
| `npm run research` | A dated report of every strategy on the fixed universe. |
| `npm run evidence -- returns.csv --trials 20` | The evidence report on any returns file, from the command line. |

Manual: [docs/ALGO_IMPROVEMENT_PLAYBOOK.md](docs/ALGO_IMPROVEMENT_PLAYBOOK.md). Formulas:
[docs/engineering/QUANT_METHODOLOGY.md](docs/engineering/QUANT_METHODOLOGY.md).

## Tests

`npm test` runs the unit tests and `npm run test:ui` runs the browser tests (Playwright; the accessibility audit
needs `npm install` for axe-core). GitHub Actions runs both, plus the Python client tests.

## Company docs

The YC draft, buyer discovery plan, pricing hypotheses and lawyer questions are in [docs/startup/](docs/startup/).
Progress and next steps: [docs/PROGRESS.md](docs/PROGRESS.md).

## Layout

| Path | Contents |
| --- | --- |
| `index.html`, `verify.css`, `ui/` | The checker page |
| `verify.js`, `verify.worker.js`, `cloud.js`, `track.js` | Verification engine, worker, outcome cloud, forward tracking |
| `validate.js`, `stats.js`, `risk.js` | Evidence report and statistics (PSR, DSR, bootstrap, Reality Check, PBO) |
| `api/verify.js` | The API (`server.js` serves it locally; Vercel deploys it as a function) |
| `quant.js`, `quant31.js`, `strategies.js`, `league.js` | The algorithm, the backtester and the Quant League |
| `scripts/` | Training, holdout, research, league, evidence and sync commands |
| `clients/python/` | Python client (not published) |
| `research/` | Fixed universe, trials ledger, and dated results |

MIT licence. Past results do not predict future results.

## Diversified trend portfolio (new)

`npm run portfolio` runs the 25-ETF trend portfolio (`portfolio-trend.js`) on real data: it picks a 10% or 12% volatility target on the first 70% of dates, then judges it once on the last 30% against 60/40, equal weight and SPY. It also reports an aggressive paper-only setting aimed at ~30% a year, with its drawdown. Results count as evidence only on real data and only the first holdout run.

The portfolio now has a risk overlay: it estimates the whole book's volatility from past data only and scales it toward the target (down when assets start moving together, up when the book is too sparse), never past 100% invested unless borrowing is chosen. Tested on synthetic data only so far.
