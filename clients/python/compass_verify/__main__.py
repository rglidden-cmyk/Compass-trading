"""CLI: compass-verify returns.csv --trials 20 --holdout 2023-01-01 [--json]
The CSV needs a date column first, then the strategy's returns (decimals, a "%" column or an account balance). A column
named like a benchmark is the benchmark; working columns (a price, a position, a drawdown) are left out; other numeric
columns are versions you also tried."""
import argparse, json, math, re, sys
import pandas as pd
from .core import verify

BENCH = re.compile(r"^(bench(mark)?|spy|market|index|bm)\b", re.I) # as in validate.js
FACTOR = re.compile(r"^(mkt[-_ ]?rf|mktrf|smb|hml|rmw|cma|mom|umd|wml|rf)\s*(%|\(%\))?$", re.I)

_PRICE = re.compile(r"^((adj(usted)?\.? )?close|price)$")
_HELPER = re.compile(r"^((adj(usted)?\.? )?close|price|volume|vwap|positions?|signals?|weights?|exposure|leverage|turnover|draw ?downs?|dd|(cum(ulative)?|total)( strategy)? (returns?|rets?|pnl|profit)|cum(ret|returns?|pnl)|(excess|active|relative|abnormal)( (returns?|rets?))?|(risk ?free|t ?bills?)( (rate|returns?|rets?))?)$")
_BAR = re.compile(r"^(open|high|low|last)$")
_WORTH = re.compile(r"^((account|portfolio) )?(equity|balance|nav|value)( curve)?$")
_BESIDE = re.compile(r"^(alpha|beta|(rolling |realized )?(volatility|vol|sharpe)|((trading|transaction) )?costs?|fees?|commissions?|slippage|interest|(number of |num |n )?trades)$")
_GROSS = re.compile(r"^gross\b|\bgross$|\bbefore (costs?|fees?)$")
_NET = re.compile(r"^net\b|\bnet$|\bafter (costs?|fees?)$")
_LEG = re.compile(r"^(long|short)( (only|leg|side|book))?( (returns?|rets?|pnl|profit))?$")
_WHOLE = re.compile(r"^(total|net|combined|overall|portfolio|long short)( (returns?|rets?|pnl|profit))?$")


def helpers(names):
    """Columns that only support the others, by the same rule as helperColumns in validate.js."""
    plain = [re.sub(r"[_\s-]+", " ", re.sub(r"\(?%\)?|\(.*\)", "", str(n).lower())).strip() for n in names]
    priced = any(_PRICE.match(n) for n in plain)
    result = lambda n: bool(not _HELPER.match(n) and not BENCH.match(n) and re.search(r"(^| )(rets?|returns?)$|^strat(egy)?$", n))
    returns = any(result(n) for n in plain)
    words = [re.sub(r"[()%_\s-]+", " ", str(n).lower()).strip() for n in names]
    gross = [bool(_GROSS.search(w) and not BENCH.match(w)) for w in words]
    net = any(not g and ((_NET.search(w) and not BENCH.match(w)) or result(p)) for w, p, g in zip(words, plain, gross))
    halves = all(any(n.startswith(s) and _LEG.match(n) for n in plain) for s in ("long", "short"))
    whole = halves and any(_WHOLE.match(n) or (result(n) and not _LEG.match(n)) for n in plain)
    helper = lambda p: (_LEG.match(p) or (_HELPER.match(p) and not _WHOLE.match(p))) if whole else _HELPER.match(p)
    found = [n for n, p, g in zip(names, plain, gross) if helper(p) or (priced and _BAR.match(p)) or (returns and (_WORTH.match(p) or _BESIDE.match(p))) or (net and g)]
    left = [n for n in names if n not in found and not BENCH.match(str(n)) and not FACTOR.match(str(n))]
    return found if left else []


_ORDER = [re.compile(p, re.I) for p in (r"^((filled?|order)\s*)?(quantity|qty)$|^shares$", r"price$", r"^((order\s*)?(type|status|side|action)|direction)$")]
_MADE = re.compile(r"\b(rets?|returns?|strategy|equity|balance|nav|pnl|profit)\b|p\s*[&/]\s*l|%", re.I)


def is_orders(names):
    """A list of orders has share counts and prices but no result (isOrderList in validate.js)."""
    h = [str(n).strip() for n in names]
    return all(any(p.search(x) for x in h) for p in _ORDER) and not any(_MADE.search(x) for x in h)


def _kind(col: pd.Series) -> str:
    if re.search(r"%|pct|percent", str(col.name), re.I): return "percent"
    v = col.dropna()
    return "equity" if len(v) and (v > 0).all() and v.median() > 0.5 else "returns"


_RESULT = re.compile(r"(^| )(rets?|returns?)$|^strat(egy)?$")
_BOOK = re.compile(r"^(cash|holdings?|invested|margin( used)?|buying power)$")


def not_results(df, cols):
    """Columns whose figures cannot be results, by the same rule as notResults in validate.js."""
    plain = {c: re.sub(r"[_\s-]+", " ", re.sub(r"\(?%\)?|\(.*\)", "", str(c).lower())).strip() for c in cols}
    own = [c for c in cols if not BENCH.match(str(c)) and not FACTOR.match(str(c))]
    v = {c: df[c].dropna() for c in cols}; kind = {c: _kind(df[c]) for c in cols}
    def typical(c):
        x = sorted(v[c][v[c] != 0].abs()); return x[len(x) // 2] / (100 if kind[c] == "percent" else 1) if x else math.nan
    still = lambda c: len(v[c]) > 1 and v[c].nunique() == 1
    at = next((c for c in own if _RESULT.search(plain[c]) and not _HELPER.match(plain[c]) and not still(c)), None)
    small = at is not None and kind[at] != "equity" and typical(at) < 0.05
    account = any(kind[c] == "equity" and _WORTH.match(plain[c]) for c in own)
    def out(c):
        if c == at or len(v[c]) < 20: return False
        if still(c) or (account and kind[c] == "equity" and _BOOK.match(plain[c])): return True
        if not small: return False
        if kind[c] == "equity": return not re.search(r"(equity|balance|nav|value)$", plain[c])
        return kind[c] == "returns" and bool((v[c] % 1 == 0).all() or typical(c) > 0.5)
    found = [c for c in own if out(c)]
    return found if len(found) < len(own) else []


_PRICES = re.compile(r"^(open|high|low|close|price|adj(usted)?\.? close|volume|dividends|stock splits|capital gains)$")
_STUDY = re.compile(r"^((sma|ema|wma|hma|dema|tema|vwap|rsi|macd|atr|adx|cci|roc|obv|mfi|stoch(astic)?|z ?score|momentum|volatility|bollinger|boll|bb|donchian|keltner|ma|moving average|(fast|slow|short|long) (sma|ema|ma)|(upper|lower|middle|mid)( (bb|band|channel))?)( ?[a-z]?\d+)*( (signal|hist(ogram)?|line|upper|lower|middle|mid|band|k|d))*|\d+ ?(day )?(sma|ema|ma))$")
_HELD = re.compile(r"^((target )?(positions?|weights?|exposure)|(trade |trading )?signals?|(buy|sell|entry|exit|long|short)( or sell)? (signals?|flags?))$")


def price_file(df):
    """The price and a benchmark in a table of prices with no result, or None (priceFile in validate.js). Signals raise."""
    cols = [c for c in df.columns if df[c].notna().any()]
    plain = {c: re.sub(r"[()_\s-]+", " ", str(c).lower()).strip() for c in cols}
    price, study = (lambda c: bool(_PRICES.match(plain[c]))), (lambda c: bool(_STUDY.match(plain[c])))
    flag = lambda c: all(re.match(r"^(-?[01](\.0+)?|true|false)$", str(x).strip(), re.I) for x in df[c].dropna().unique())
    signal = lambda c: not study(c) and (bool(_HELD.match(plain[c])) or flag(c))
    bench = [c for c in cols if not price(c) and BENCH.match(str(c)) and not FACTOR.match(str(c))][:1]
    rest = [c for c in cols if c not in bench]
    at = next((c for c in rest if re.match(r"^adj(usted)?\.? close$", plain[c])), None) or next((c for c in rest if plain[c] in ("close", "price")), None)
    if at is None or len(rest) < 2 or not all(price(c) or study(c) or signal(c) for c in rest): return None
    if any(not price(c) and signal(c) for c in rest): raise ValueError("This file has prices and signals, but not what the strategy made. Add a column with its daily returns or its balance, then check it again.")
    return [at, *bench]


def same_bets(a, b):
    """The same returns at another size, within rounding (sameBets in validate.js)."""
    n = min(len(a), len(b)); x, y = a.to_numpy(float)[len(a) - n:], b.to_numpy(float)[len(b) - n:]
    if n < 20: return False
    xx, xy, yy = float((x * x).sum()), float((x * y).sum()), float((y * y).sum())
    return xy > 0 and xx > 0 and yy - xy * xy / xx < 1e-4 * yy


def read(path):
    """The strategy, benchmark and versions in a CSV, as decimal returns."""
    df = pd.read_csv(path, index_col=0, parse_dates=True, comment="#", sep=None, engine="python")
    if is_orders(df.columns): raise ValueError("This is a list of orders. It shows what was bought and sold, but not what was made or lost. Export daily returns or the account's value instead.")
    bars = price_file(df)
    if bars:
        if len(bars) < len(df.columns): print(f"A file of prices: buying and holding “{bars[0]}” is checked.", file=sys.stderr)
        df = df[bars]
    aside = [] if bars else helpers([c for c in df.columns if df[c].notna().any()])
    if aside:
        print(f"Not used (working columns, not strategies): {', '.join(map(str, aside))}", file=sys.stderr)
        df = df.drop(columns=aside)
    for c in df.columns:
        if not pd.api.types.is_numeric_dtype(df[c]):
            raw = df[c].astype("string").str.strip().str.replace("%", "", regex=False)
            num = pd.to_numeric(raw, errors="coerce")
            filled = int(raw.fillna("").ne("").sum())
            if num.notna().sum() < 0.9 * filled or (num.isna() & raw.fillna("").ne("")).any():
                raise ValueError(f'Column "{c}" has values that are not numbers. Fix or remove those rows.')
            df[c] = num
    cols = [c for c in df.columns if df[c].notna().any() and not FACTOR.match(str(c))]
    odd = not_results(df, cols)
    if odd: print(f"Not used (these figures are not returns): {', '.join(map(str, odd))}", file=sys.stderr)
    cols = [c for c in cols if c not in odd]
    bench = next((c for c in cols if BENCH.match(str(c))), None)
    others = [c for c in cols if c != bench]
    if not others: raise ValueError("Only a benchmark column was found; add your strategy returns.")
    kinds = {c: _kind(df[c]) for c in cols}
    need = [others[0]] + ([bench] if bench is not None else [])
    balances = all(kinds[c] == "equity" for c in need)
    if balances: df = df.dropna(subset=need) # the change carries over to the next figure
    for c in cols:
        if kinds[c] == "percent": df[c] = df[c] / 100
        elif kinds[c] == "equity": df[c] = df[c].ffill() / df[c].ffill().shift() - 1 if c not in need else df[c] / df[c].shift() - 1
    if "equity" in kinds.values(): df = df.iloc[1:]
    kept, copies = [], []
    for c in others[1:]: (copies if any(same_bets(df[k], df[c].fillna(0)) for k in [others[0], *kept]) else kept).append(c)
    if copies: print(f"Not used (the same strategy at another size): {', '.join(map(str, copies))}", file=sys.stderr)
    variants = df[kept] if kept else None
    return str(others[0]), df[others[0]], None if bench is None else df[bench], variants, balances


def _finite(x):
    """JSON has no Infinity: write null, as the JavaScript engine does."""
    if isinstance(x, dict): return {k: _finite(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [_finite(v) for v in x]
    if isinstance(x, float) and not math.isfinite(x): return None
    return x


def main(argv=None):
    p = argparse.ArgumentParser(prog="compass-verify", description="Check whether a strategy's edge is real.")
    p.add_argument("csv"); p.add_argument("--trials", type=int, default=1); p.add_argument("--holdout")
    p.add_argument("--json", action="store_true"); p.add_argument("--name", default=None)
    a = p.parse_args(argv)
    try:
        strat, returns, bench, variants, balances = read(a.csv)
    except ValueError as e:
        print(f"Data problem: {e}"); return 1
    rep = verify(returns, trials=a.trials, holdout_start=a.holdout, benchmark=bench, variants=variants, name=a.name or strat, balances=balances)
    if a.json: print(json.dumps(_finite(rep), default=float, indent=2)); return 0
    print(f"{rep['verdict']['label']}  ·  skill score {rep.get('score', {}).get('score', 0)}/100")
    for r in rep.get("reasons", []): print(f"  - {r}")
    for f in rep.get("flags", []): print(f"  ! {f['level']}: {f['text']}")
    if rep.get("improve"):
        print("What to do next:")
        for i, t in enumerate(rep["improve"], 1): print(f"  {i}. {t}")
    print(rep.get("disclaimer", ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
