"""CLI: compass-verify returns.csv --trials 20 --holdout 2023-01-01 [--json]
The CSV needs a date column first, then the strategy's returns (decimals); an optional 'benchmark' column."""
import argparse, json, sys
import pandas as pd
from .core import verify


def main(argv=None):
    p = argparse.ArgumentParser(prog="compass-verify", description="Check whether a strategy's edge is real.")
    p.add_argument("csv"); p.add_argument("--trials", type=int, default=1); p.add_argument("--holdout")
    p.add_argument("--json", action="store_true"); p.add_argument("--name", default=None)
    a = p.parse_args(argv)
    df = pd.read_csv(a.csv, index_col=0, parse_dates=True)
    bench = next((c for c in df.columns if str(c).lower() in ("benchmark", "bench", "spy", "market")), None)
    strat = next(c for c in df.columns if c != bench)
    rep = verify(df[strat].dropna(), trials=a.trials, holdout_start=a.holdout, benchmark=df[bench] if bench else None, name=a.name or str(strat))
    if a.json: print(json.dumps(rep, default=float, indent=2)); return 0
    print(f"{rep['verdict']['label']}  ·  skill score {rep.get('score', {}).get('score', 0)}/100")
    for r in rep.get("reasons", []): print(f"  - {r}")
    for f in rep.get("flags", []): print(f"  ! {f['level']}: {f['text']}")
    print(rep.get("disclaimer", ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
