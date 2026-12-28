"""CLI: compass-verify returns.csv --trials 20 --holdout 2023-01-01 [--json]
The CSV needs a date column first, then the strategy's returns (decimals, a "%" column or an account balance). A column
named like a benchmark is the benchmark; working columns (a price, a position, a drawdown) are left out; other numeric
columns are versions you also tried."""
import argparse, io, json, math, re, sys
import numpy as np
import pandas as pd
from .core import verify

BENCH = re.compile(r"^(bench(mark)?|spy|market|index|bm)(\b|_((log|daily|adj)_)?(rets?|returns?|close|price|equity|nav|value)(\b|_))", re.I) # as in validate.js
FACTOR = re.compile(r"^(mkt[-_ ]?rf|mktrf|smb|hml|rmw|cma|mom|umd|wml|rf)\s*(%|\(%\))?$", re.I)

_PRICE = re.compile(r"^((adj(usted)?\.? )?close|price)$")
_HELPER = re.compile(r"^((adj(usted)?\.? )?close|price|volume|vwap|positions?|signals?|weights?|exposure|leverage|turnover|draw ?downs?|dd|(cum(ulative)?|total)( strategy)? (returns?|rets?|pnl|profit)|cum(ret|returns?|pnl))$")
_BAR = re.compile(r"^(open|high|low|last)$")
_WORTH = re.compile(r"^((account|portfolio|total|ending|closing) )*(equity|balance|nav|value)( curve)?$")
_SIDE = re.compile(r"^((starting|ending|available|free|idle) )?cash( balance)?$|^(starting|start|beginning|opening) (value|balance|equity)$|^(positions?|holdings?|invested) (value|exposure)|^(gross|net|long|short) exposure$|^((num(ber)?( of)?|n|no|#|total|open|daily) )?(trades|orders|positions held)$|^(trade|order) count$|^rolling .+|^.+ rolling( \d+d?)?$|^max( daily)? ?(draw ?down|dd)$|^win ?rate$|^((transaction|trading|total) )?(costs?|fees?|commissions?|slippage)$")
_INDICATOR = re.compile(r"^(sma|ema|wma|ma|rsi|macd|atr|adx|cci|roc|obv|stoch|z ?score|bb|bollinger|upper|lower|middle)( ?\d+)*( (signal|line|hist(ogram)?|band|upper|lower|middle|k|d|fast|slow))*$|^(fast|slow|short|long) (sma|ema|ma)$|^(k|d) ?\d+$|^((annuali[sz]ed|realized|daily|\d+d) )?(volatility|vol|sharpe( ratio)?|sortino( ratio)?)$")
_LEAD = re.compile(r"^((daily|cum(ulative)?) )?(excess|active|relative|abnormal)( strategy)?( (rets?|returns?))?( (vs|over) .+)?$|^(alpha|beta|outperformance|difference|diff|tracking (error|difference))$|^(strat(egy)?|returns?|portfolio) (minus|less|vs) (the )?(bench(mark)?|market|index|spy)$")
_RESULT = re.compile(r"^((strat(egy)?|portfolio|fund|account|daily|net|log|simple) )*(rets?|returns?)( net)?$|^strat(egy)?( net)?$")
_MADE_MONEY = re.compile(r"^((daily|net|gross|realized) )*(pnl|p ?& ?l|profit)( (usd|eur|gbp))?$")


_OWN = re.compile(r"^strat(egy)?( (log|daily|net|gross))?( (rets?|returns?))?( net)?$")
_MARKET = re.compile(r"^((asset|stock|underlying|log|daily|simple) )*(rets?|returns?)$")


def _plain(n):
    return re.sub(r"[_\s-]+", " ", re.sub(r"\(?%\)?|\(.*\)", "", str(n).lower())).strip()


_HOLD = re.compile(r"^(daily )?(buy ?(and|&|n)? ?hold|b ?& ?h|bh|hodl|s ?& ?p ?500|sp ?500|spx|\^?gspc)( (strategy|index|log|daily))*( (rets?|returns?|equity|balance|nav|value|close|price|curve))*$")


_MARKET_SUM = re.compile(r"^(market )?(cum(ulative)? (market|bench(mark)?|buy ?(and|&|n)? ?hold|bh|spy|asset|stock)( (rets?|returns?))?|(market|bench(mark)?|buy ?(and|&|n)? ?hold|bh|spy|asset|stock) cum(ulative)?( (rets?|returns?))?)$")
_OWN_SUM = re.compile(r"^(cum(ulative)? strat(egy)?( (rets?|returns?))?|strat(egy)? cum(ulative)?( (rets?|returns?))?)$")


_INDEX = re.compile(r"^\^?(qqqm?|voo|ivv|vti|vt|acwi|iwm|dia|ndx|dji|djia|nasdaq( ?100| composite)?|dow( jones)?|russell ?[123]000|msci (world|acwi|em)|nifty( ?50)?|sensex|ftse( ?100)?|dax( ?40)?|(euro )?stoxx ?(50|600)|nikkei( ?225)?|hang seng|(btc|bitcoin|eth|ethereum)([ /]?usd[tc]?)?)( (index|etf|log|daily|adj))*( (rets?|returns?|equity|balance|nav|value|close|price|curve))*$")


def markets(names):
    """The columns that hold what the market itself did, buy and hold first (marketColumns in validate.js)."""
    plain = [_plain(n) for n in names]
    priced = any(_PRICE.match(n) for n in plain)
    other = any(_OWN_SUM.match(p) or _RUNNING.match(p) or not _HOLD.match(p) and not _MARKET_SUM.match(p) and not _HELPER.match(p) and not _SIDE.match(p) and not (priced and _BAR.match(p)) and not BENCH.match(str(n)) and not FACTOR.match(str(n)) for n, p in zip(names, plain))
    held = [n for n, p in zip(names, plain) if _HOLD.match(p)] if other else []
    own = [n for n, p in zip(names, plain) if _MARKET.match(p)][:1] if any(_OWN.match(p) for p in plain) else []
    mine = any(_RESULT.match(p) or _WORTH.match(p) or re.search(r"\bstrat(egy)?\b", p) for p in plain)
    own += [n for n, p in zip(names, plain) if _INDEX.match(p)] if mine else []
    return held + own + ([n for n, p in zip(names, plain) if _MARKET_SUM.match(p)] if other else [])


def market(names):
    """The column to use as the benchmark when none is named as one, or None."""
    return next(iter(markets(names)), None)


_GROSS = re.compile(r"\bgross\b|\b(before|pre|excl(uding)?) (costs?|fees?|commissions?)\b")
_NET = re.compile(r"\bnet\b|\b(after|incl(uding)?) (costs?|fees?|commissions?)\b")


def _before_costs(n, plain):
    """The same result before costs as another column holds after them (beforeCosts in validate.js)."""
    base = lambda x: re.sub(r" +", " ", _NET.sub("", _GROSS.sub("", x, count=1), count=1)).strip()
    return bool(_GROSS.search(n)) and any(not _GROSS.search(x) and base(x) == base(n) for x in plain)


def helpers(names):
    """Columns that only support the others, by the same rule as helperColumns in validate.js."""
    plain = [_plain(n) for n in names]
    every = markets(names)
    own = every[0 if any(BENCH.match(str(n)) for n in names) else 1:] # one benchmark is enough
    priced = any(_PRICE.match(n) for n in plain)
    returns = any(not _HELPER.match(n) and not _SIDE.match(n) and not BENCH.match(n) and not _HOLD.match(n) and not _MARKET_SUM.match(n) and not _OWN_SUM.match(n) and re.search(r"(^| )(rets?|returns?)$|^strat(egy)?$", n) for n in plain)
    worth = any(_WORTH.match(n) for n in plain)
    result = any(_RESULT.match(n) for n in plain)
    found = [n for n, p in zip(names, plain) if n in own or _before_costs(p, plain) or _OWN_SUM.match(p) or _HELPER.match(p) or _SIDE.match(p) or (priced and _BAR.match(p)) or (returns and _WORTH.match(p))
             or ((priced or returns) and _INDICATOR.match(p)) or ((returns or worth) and _MADE_MONEY.match(p)) or (result and _LEAD.match(p))]
    left = [n for n in names if n not in found and n not in every and not BENCH.match(str(n)) and not FACTOR.match(str(n))]
    return found if left else []


_ORDER = [re.compile(p, re.I) for p in (r"^((filled?|order)\s*)?(quantity|qty)$|^shares$", r"price$", r"^((order\s*)?(type|status|side|action)|direction)$")]
_MADE = re.compile(r"\b(rets?|returns?|strategy|equity|balance|nav|pnl|profit)\b|p\s*[&/]\s*l|%", re.I)


def is_orders(names):
    """A list of orders has share counts and prices but no result (isOrderList in validate.js)."""
    h = [str(n).strip() for n in names]
    return all(any(p.search(x) for x in h) for p in _ORDER) and not any(_MADE.search(x) for x in h)


_RUNNING = re.compile(r"^(strat(egy)? )?(cum(ulative)?( strat(egy)?)? (rets?|returns?)|cum(ret|returns?))$")

# Basis points and logarithmic returns, by name (BPS_RE, LOG_RE in validate.js).
_BPS = re.compile(r"(^|[^a-z])(bps?|basis[\s_-]*points?)([^a-z]|$)", re.I)
_LOG = re.compile(r"(^|[^a-z])(log|ln)[\s_.-]*(rets?|returns?)([^a-z]|$)|(^|[^a-z])(rets?|returns?)[\s_(-]+log([^a-z]|$)", re.I)

# The same with a strategy's name on either side, and a running profit in percent (NAMED_SUM_RE, MADE_SUM_RE in validate.js).
_NAMED_SUM = re.compile(r"^(.+ )?(cum(ulative)? ((net|total) )?(rets?|returns?)|cum(ret|returns?))( .+)?$")
_MADE_SUM = re.compile(r"^(.+ )?cum(ulative)? ((net|total|gross) )?(pnl|p ?[&/] ?l|profit|gains?)$")


def _is_running(name) -> bool:
    n = re.sub(r" ?\b(pct|percent(age)?)\b", "", re.sub(r"\bcum\.", "cum", re.sub(r"\b(log|ln) ?(?=ret)", "", _plain(name), count=1))).strip()
    return any(x.match(n) for x in (_RUNNING, _OWN_SUM, _MARKET_SUM, _NAMED_SUM)) or bool(_MADE_SUM.match(n) and re.search(r"%|pct|percent", str(name), re.I))


def _balance(col: pd.Series):
    """A cumulative return as the balance it stands for (runningBalance in validate.js), or None."""
    if not _is_running(col.name) or col.dropna().empty: return None
    unit = 10_000 if _BPS.search(str(col.name)) else 100 if re.search(r"%|pct|percent", str(col.name), re.I) else 1
    if _LOG.search(str(col.name)): return np.exp(col / unit)
    return (1 if abs(col.dropna().iloc[0]) < unit / 2 else 0) + col / unit


def _kind(col: pd.Series) -> str:
    if re.search(r"%|pct|percent", str(col.name), re.I): return "percent"
    v = col.dropna()
    return "equity" if len(v) and (v > 0).all() and v.median() > 0.5 else "returns"


def _is_factors(col: pd.Series) -> bool:
    """Growth factors (1.002 is a gain of 0.2%), not a balance (factorReturns in validate.js)."""
    v = col.dropna()
    if len(v) < 120 or _kind(col) != "equity" or not 0.8 <= v.median() <= 1.25: return False
    x = (v - v.mean()).to_numpy(); swing = float((x * x).sum())
    return swing > 0 and float((x[1:] * x[:-1]).sum()) / swing < 0.2


def _twin(a, b, x, y, pct):
    """Which of two columns repeats the other in another unit or as log returns, or None (twin in validate.js)."""
    lim = 6e-5
    def close(f, g):
        if (np.abs(f(x[:50]) - g(y[:50])) > lim).any(): return False # most pairs end here
        u = f(x); d = u - g(y); ok = np.isfinite(d); k = int(ok.sum())
        return bool(k >= 20 and k >= 0.9 * len(d) and np.abs(d[ok]).max() <= lim and (u[ok] ** 2).mean() > 1e-6 and abs(d[ok].mean()) <= 1.8 * lim / math.sqrt(k))
    same, cent = lambda v: v, lambda v: v / 100
    log = lambda v: np.log1p(np.where(v > -1, v, np.nan))
    if close(same, same): return b if pct[a] != pct[b] else None
    if close(same, cent): return b
    if close(cent, same): return a
    return b if close(log, same) else a if close(same, log) else None


def repeats(df: pd.DataFrame, names, bps=()):
    """The columns left to judge, the strategy first, and the ones that only repeat another (repeats in validate.js)."""
    out, pct = {}, {n: bool(re.search(r"%|pct|percent", str(n), re.I)) for n in names}
    r = {n: df[n].to_numpy(dtype=float) / (100 if pct[n] and n not in bps else 1) for n in names}
    pct = {n: pct[n] or n in bps for n in names}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if a in out: break
            if b not in out and (t := _twin(a, b, r[a], r[b], pct)) is not None: out[t] = b if t == a else a
    first = names[0]
    while first in out: first = out[first]
    return [first] + [n for n in names if n != first and n not in out], [n for n in names if n in out]


def _has_hours(ix) -> bool:
    """Several rows a day with rising times (sameDay in validate.js). An hour may come twice on the Sunday night the clocks go back."""
    if not isinstance(ix, pd.DatetimeIndex) or not ix.normalize().is_monotonic_increasing or not ix.normalize().has_duplicates: return False
    turned = None; hours = any(b > a and b.date() == a.date() for a, b in zip(ix[:-1], ix[1:]))
    for a, b in zip(ix[:-1], ix[1:]):
        if b > a: continue
        if (a - b).total_seconds() >= 3600 or b.hour >= 4 or b.weekday() != 6 or b.date() == turned:
            if hours: raise ValueError(f"{b:%Y-%m-%d %H:%M} {'has more than one row' if a == b else 'comes after a later time'}. Give each time one row, in order, and each stock or strategy a column of its own.")
            return False
        turned = b.date()
    return True


_DMY = re.compile(r"^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d\d)(?=$|[\sT])")
_UNIX = {10: "s", 13: "ms", 16: "us", 19: "ns"}


def _dates(cells, name="date"):
    """Dates pandas would misread, or None to leave them to it: seconds since 1970, Excel's day numbers, and 31.12.2024, where the whole column says which
    number is the day (dateReader in ui/tidy.js)."""
    cells = [re.sub(r"\.0+$", "", str(c).strip()) for c in cells]
    if len(cells) > 1 and re.search(r"^$|date|time|day|datum|data|fecha|jour", str(name).strip(), re.I) and all(re.fullmatch(r"\d{5}(\.\d+)?", c) and 25569 <= float(c) < 62093 for c in cells):
        days = pd.DatetimeIndex([pd.Timestamp(round((float(c) - 25569) * 86400), unit="s") for c in cells]) # excelDays in ui/tidy.js
        print(f'Dates stored as Excel\'s day numbers were read as in "{cells[0]}" = {days[0]:%Y-%m-%d}.', file=sys.stderr)
        return days
    if cells and all(re.match(r"^[1-9]\d+$", c) and len(c) in _UNIX for c in cells):
        print("Dates written as seconds since 1970 were read as days in UTC.", file=sys.stderr)
        return pd.DatetimeIndex([pd.Timestamp(int(c), unit=_UNIX[len(c)]) for c in cells])
    parts = [_DMY.match(c) for c in cells]
    if not cells or not all(parts): return None
    turns = lambda k: sum(a[k] != b[k] for a, b in zip(parts, parts[1:]))
    if any(len(m[4]) < 4 for m in parts) and not (turns(4) < turns(1) and turns(4) < turns(3)): # 24-01-02 can put the year first
        raise ValueError(f'"{cells[0]}" can mean more than one date. Write dates as YYYY-MM-DD.')
    first = any(int(m[1]) > 12 for m in parts) or (not any(int(m[3]) > 12 for m in parts) and all(m[2] == "." for m in parts))
    if not first: return None
    print("Dates were read with the day first.", file=sys.stderr)
    year = lambda y: y if len(y) > 2 else str((2000 if int(y) < 70 else 1900) + int(y))
    try: return pd.DatetimeIndex(pd.to_datetime([f"{year(m[4])}-{int(m[3]):02d}-{int(m[1]):02d}{c[m.end():]}" for c, m in zip(cells, parts)]))
    except ValueError: raise ValueError("Some dates have a month above 12. Write dates as YYYY-MM-DD.") from None


_BLANK = re.compile(r"^(|-|n/?a|#n/a|nan|null|none)$", re.I)


def _numbers(col):
    """Numbers as people write them: "$1,234.50", "1.234,5", "(0.4)" and "1.5%" (numberReader in ui/tidy.js). None when none is a number."""
    cells = ["" if pd.isna(c) or _BLANK.match(str(c).strip()) else str(c).strip() for c in col]
    bare = [re.sub(r"^\((.*)\)$", r"-\1", re.sub("[\u2212\u2013]", "-", re.sub(r"[$\u20ac\u00a3%\s]", "", c))) for c in cells]
    filled = [c for c in cells if c]; pct = sum(c.endswith("%") for c in filled) > len(filled) / 2
    # A comma is a decimal comma when some cell can't be read with it as a thousands mark (0,5 or 1.234,5).
    decimal = any(re.match(r"^-?[\d.]*,\d+$", c) and not re.match(r"^-?[1-9]\d{0,2}(,\d{3})+$", c) for c in bare) or (pct and any("," in c for c in bare) and not any("." in c for c in bare))
    plain = [c.replace(".", "").replace(",", ".", 1) if decimal else re.sub(r",(?=\d{3}(\D|$))", "", c) for c in bare]
    num = pd.Series(pd.to_numeric(pd.Series(plain, dtype=object), errors="coerce").to_numpy(dtype=float), index=col.index, name=col.name)
    if not num.notna().any(): return None
    if (num.isna().to_numpy() & np.array([bool(c) for c in cells])).any(): raise ValueError(f'Column "{col.name}" has values that are not numbers. Fix or remove those rows.')
    if decimal: print(f'"{col.name}" uses decimal commas.', file=sys.stderr)
    if pct and not re.search(r"%|pct|percent", str(col.name), re.I):
        print(f'"{col.name}" was read as percents.', file=sys.stderr); num = num / 100
    return num


def _open(path):
    """The file with its dates as the index. pandas writes row numbers in front unless told not to: they are left out."""
    how = dict(comment="#", sep=None, engine="python"); at = 0
    text = path.read() if hasattr(path, "read") else None # an open file can be read only once
    source = lambda: path if text is None else io.BytesIO(text) if isinstance(text, bytes) else io.StringIO(text)
    head = pd.read_csv(source(), dtype=str, **how)
    if len(head.columns) > 2 and len(head) > 1 and re.match(r"^(index|unnamed: 0)$", str(head.columns[0]).strip(), re.I):
        n, day = head.iloc[:, 0].astype(str), head.iloc[:, 1].astype(str)
        if n.str.fullmatch(r"\d+").all() and (n.astype("int64").diff().dropna() == 1).all() and day.str.match(r"^\d{4}[-/]?\d|^\d{1,2}[./-]\d|^[1-9]\d{9}|^\d{5}(?:\.\d+)?$").all(): at = 1
    if at: head = head.iloc[:, 1:]
    dates = _dates(head.iloc[:, 0], head.columns[0]) if len(head.columns) else None
    df = pd.read_csv(source(), index_col=at, parse_dates=dates is None, **how)
    if at: df = df.iloc[:, 1:]
    if dates is not None: df.index = dates
    ix = df.index
    if isinstance(ix, pd.DatetimeIndex) and len(ix) > 1 and ix.is_monotonic_decreasing and ix.is_unique:
        print("The newest row came first, so the order was turned around.", file=sys.stderr); df = df.iloc[::-1]
    return df


def read(path):
    """The strategy, benchmark and versions in a CSV, as decimal returns."""
    df = _open(path)
    if len(df) and all(re.match(r"^(19|20)\d\d(0[1-9]|1[0-2])$", str(d)) for d in df.index): # 201801, as in Ken French's files
        df.index = pd.to_datetime(df.index.astype(str), format="%Y%m") + pd.offsets.MonthEnd(0)
    if len(df.columns) and re.match(r"^time$", str(df.columns[0]).strip(), re.I): # the date and the time in a column each
        df.index = pd.to_datetime([f"{pd.Timestamp(d).date()} {t}" for d, t in zip(df.index, df.iloc[:, 0])]); df = df.iloc[:, 1:]
    if is_orders(df.columns): raise ValueError("This is a list of orders. It shows what was bought and sold, but not what was made or lost. Export daily returns or the account's value instead.")
    aside = helpers([c for c in df.columns if df[c].notna().any()])
    if aside:
        print(f"Not used (working columns, not strategies): {', '.join(map(str, aside))}", file=sys.stderr)
        df = df.drop(columns=aside)
    words = []
    for c in df.columns:
        if not pd.api.types.is_numeric_dtype(df[c]):
            num = _numbers(df[c])
            if num is None and df[c].notna().any(): words.append(str(c))
            df[c] = np.nan if num is None else num
    if words: print(f"Not used (no numbers in them): {', '.join(words)}", file=sys.stderr)
    cols = [c for c in df.columns if df[c].notna().any() and not FACTOR.match(str(c))]
    bench = next((c for c in cols if BENCH.match(str(c))), None)
    if bench is None and (bench := market(cols)) is not None:
        print(f'"{bench}" was read as the market\'s own returns and used as the benchmark.', file=sys.stderr)
    others = [c for c in cols if c != bench]
    if not others: raise ValueError("Only a benchmark column was found; add your strategy returns.")
    running = {c: b for c in cols if (b := _balance(df[c])) is not None}
    for c, b in running.items(): df[c] = b
    if others[0] in running: print(f'"{others[0]}" is a running total, so each period\'s return was worked out from it.', file=sys.stderr)
    bps = [c for c in cols if c not in running and _BPS.search(str(c))]
    for c in bps: df[c] = df[c] / 10_000
    if others[0] in bps: print(f'"{others[0]}" was read as basis points: 25 is a gain of 0.25%.', file=sys.stderr)
    factors = [c for c in cols if c not in running and c not in bps and _is_factors(df[c])]
    for c in factors: df[c] = df[c] - 1
    if others[0] in factors: print(f'"{others[0]}" was read as growth factors: 1.002 is a gain of 0.2%.', file=sys.stderr)
    kinds = {c: "equity" if c in running else "returns" if c in factors or c in bps else _kind(df[c]) for c in cols}
    if all(kinds[c] != "equity" for c in others):
        others, again = repeats(df, others, bps)
        if again: print(f"Not used (the same returns in another unit): {', '.join(map(str, again))}", file=sys.stderr)
    for c in others + ([bench] if bench is not None else []): # after the same returns in another unit are left out
        if _LOG.search(str(c)) and c not in running and c not in factors and kinds[c] != "equity":
            df[c] = np.expm1(df[c] / (100 if kinds[c] == "percent" else 1)); kinds[c] = "returns"
            if c == others[0]: print(f'"{c}" was read as log returns and turned into ordinary ones.', file=sys.stderr)
    need = [others[0]] + ([bench] if bench is not None else [])
    balances = all(kinds[c] == "equity" for c in need)
    full = df[need].notna().all(axis=1); dates = df.index; df = df[full] # a balance carries its change over to the next figure it has
    for c in cols:
        if kinds[c] == "percent": df[c] = df[c] / 100
        elif kinds[c] == "equity": df[c] = df[c].ffill() / df[c].ffill().shift() - 1
    if not balances: df = df[~df.index.duplicated()].reindex(dates) if df.index.is_unique and dates.is_unique else df # dates left out are counted
    if "equity" in kinds.values(): df = df.iloc[1:]
    if _has_hours(df.index):
        print(f"The file has several rows a day, so its {len(df):,} rows were combined into daily returns.", file=sys.stderr)
        df = (1 + df).groupby(df.index.tz_localize(None).normalize()).prod(min_count=1) - 1 # hours compounded (sameDay in validate.js)
    variants = df[others[1:]] if len(others) > 1 else None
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
