# Practice files for Compass Verify

All simulated (made-up) data, for trying the checker. Open the site (`npm start`, then http://localhost:3000).

| File | Where to drop it | What you should see |
| --- | --- | --- |
| `1-steady-edge.csv` | Check one strategy. Set "Versions tried" to 3 and "Stopped tuning on" to 2020-12-01 | **Verified**, high score: a small, steady edge over the benchmark |
| `2-best-of-40-tries.csv` | Check one strategy, with "Versions tried" set to 40 | **Likely overfit**: the best of 40 no-skill versions; the other 39 are columns, so PBO is computed |
| `3-peeks-at-the-future.csv` | Check one strategy | **Data problem**: it wins almost every day, a look-ahead sign |
| `4-thirty-applicants-batch.csv` | Screen many strategies | 30 ranked "applicants": a few real edges, many lucky ones, two broken |
| `quantconnect-results.json` | Check one strategy, with "Versions tried" set to 30 | **Likely overfit**: the best of 30 no-skill strategies, in the layout of QuantConnect's "Download Results" |

Format: `date,strategy[,benchmark][,other versions...]` with returns as decimals (0.01 = 1%). The batch file
uses `date,strategy_id,return,benchmark`.

## Trade logs

`trade-log-mt5-simulated.csv` is a SIMULATED trade log in MetaTrader 5's export style (one row per closed trade,
with commission, swap and profit). Drop it on the page and set **Account size** (e.g. 50000): Compass sums each day's
net profit, turns it into daily returns on that balance, and runs the full check. Real exports from MetaTrader 4/5,
NinjaTrader and most brokers work the same way, as long as they have a close time and a profit column.
