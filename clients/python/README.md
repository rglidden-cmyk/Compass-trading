# compass-verify (Python)

Check whether a trading strategy's edge is real, from its returns. NOT PUBLISHED YET (needs founder approval).

```python
from compass_verify import verify
rep = verify(df["strategy"], trials=12, holdout_start="2024-01-02", benchmark=df["SPY"])
print(rep["verdict"]["label"], rep["score"]["score"])
```

Command line: `python -m compass_verify returns.csv --trials 12 --holdout 2024-01-02`

Batch: `verify_batch(df_with_one_column_per_strategy, trials=10)` returns a ranked pandas table with pass/fail reasons.

Local mode uses the same formulas as the Compass engine (Sharpe, PSR, Deflated Sharpe, PBO, data flags, skill
score, verdict order, next steps) and the same seeded block bootstrap. Not included: White's Reality Check and the cost,
challenge and drawdown tables. Dates must run oldest first and are matched by day, whatever their time or time zone, and a blank strategy or benchmark value is never read as 0%. Set `COMPASS_VERIFY_URL` (and `COMPASS_VERIFY_KEY`) to
get the full report and a signed badge token from a Compass server instead.

Compass verifies the returns it is given; it cannot see code. Past results do not predict future results.
Research and paper trading only; not investment advice.
