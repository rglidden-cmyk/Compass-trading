"""Local verification: the core of Compass Verify ported to numpy/pandas.

Matches the JavaScript engine (verify.js, stats.js) for: Sharpe, PSR, Deflated Sharpe, PBO (CSCV), the block-bootstrap
interval (same seeded random numbers), data flags, minimum backtest length, the skill score, the verdict order and the
next steps. Not included: White's Reality Check, the cost, challenge and drawdown tables, and the trade-log and factor
inputs. Use the API for the full report.
"""
from __future__ import annotations

import json
import math
import os
import urllib.request
from itertools import combinations
from typing import Iterable

from datetime import date as _date
import numpy as np
import pandas as pd

ENGINE_VERSION = "verify-1.0-py"
GAMMA = 0.5772156649
DEFAULT_THRESHOLDS = {"minYears": 2, "minScore": 60, "minDsr": 0.8, "maxDrawdown": 0.35, "maxPbo": 0.4}
VERDICTS = {
    "verified": ("Verified", "good"), "promising": ("Promising", "ok"), "unproven": ("Unproven", "neutral"),
    "overfit": ("Likely overfit", "bad"), "data": ("Data problem", "bad"), "under": ("Underperforming", "bad"),
}
DISCLAIMER = ("Compass checked the returns it was given. It did not see the code and cannot confirm the returns came from "
              "real trading unless forward-tracked. Past results do not predict future results. Research and paper "
              "trading only; not investment advice.")


# ---------- statistics (same formulas as stats.js) ----------
def _norm_cdf(x: float) -> float:
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def _norm_inv(p: float) -> float:
    # Acklam's approximation, as in stats.js
    if p <= 0: return -math.inf
    if p >= 1: return math.inf
    a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
    lo = 0.02425
    if p < lo:
        q = math.sqrt(-2 * math.log(p))
        return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)
    if p > 1 - lo:
        q = math.sqrt(-2 * math.log(1 - p))
        return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1)
    q = p - 0.5; r = q * q
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)


def psr(r: np.ndarray, sr_star: float = 0.0) -> float:
    r = np.asarray(r, float); n = len(r)
    m, s = r.mean(), r.std()
    if not s > 0 or n < 3: return 0.5
    z = (r - m) / s
    skew, kurt = float((z ** 3).mean()), float((z ** 4).mean())
    sr = m / s
    denom = math.sqrt(max(1e-12, 1 - skew * sr + ((kurt - 1) / 4) * sr * sr))
    return _norm_cdf(((sr - sr_star) * math.sqrt(n - 1)) / denom)


def deflated_sharpe(r: np.ndarray, trials: int = 1) -> float:
    n = len(r); v = 1 / max(1, n - 1); N = max(1, int(trials))
    sr_star = math.sqrt(v) * ((1 - GAMMA) * _norm_inv(1 - 1 / N) + GAMMA * _norm_inv(1 - 1 / (N * math.e))) if N > 1 else 0.0
    return psr(r, sr_star)


def min_backtest_years(sr_annual: float, trials: int) -> float:
    if not sr_annual > 0: return math.inf # no edge: no amount of data makes the claim
    if not trials > 1: return 0.0
    e = (1 - GAMMA) * _norm_inv(1 - 1 / trials) + GAMMA * _norm_inv(1 - 1 / (trials * math.e))
    return e * e / (sr_annual * sr_annual)


def _rng(seed: int):
    """The seeded generator of stats.js (mulberry32), so samples match the JavaScript engine."""
    a = seed & 0xFFFFFFFF
    def rand():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((a ^ (a >> 15)) * (a | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return (t ^ (t >> 14)) / 4294967296
    return rand


def _js_round(x: float) -> int:
    return int(math.floor(x + 0.5))


def _bootstrap_ci(active: np.ndarray, ppy: int, block: int, seed: int = 11, B: int = 400) -> tuple[float, float]:
    """95% interval for the yearly mean, by the stationary block bootstrap (as blockBootstrap in stats.js)."""
    n, rand, out = len(active), _rng(seed), []
    for _ in range(B):
        idx = [0] * n
        i = int(rand() * n)
        for k in range(n):
            idx[k] = i
            i = int(rand() * n) if rand() < 1 / block else (i + 1) % n
        out.append(float(active[idx].sum()) / n * ppy)
    out.sort()
    q = lambda p: out[min(B - 1, max(0, _js_round(p * (B - 1))))]
    # Widened for a short record, as honestRange in validate.js.
    centre = float(active.mean() * ppy); blocks = n / block; k = (1 + 1.21 / blocks) / math.sqrt(1 - min(0.5, 1 / blocks))
    return centre + (q(0.025) - centre) * k, centre + (q(0.975) - centre) * k


def _sharpe(x: np.ndarray, ppy: int) -> float:
    x = np.asarray(x, float)
    s = x.std(ddof=1) if len(x) > 1 else 0.0
    return float(x.mean() / s * math.sqrt(ppy)) if s > 0 else 0.0


def _max_dd(x: np.ndarray) -> float:
    eq = np.cumprod(1 + np.asarray(x, float)); peak = np.maximum.accumulate(np.concatenate([[1.0], eq]))[1:]
    return float(np.max(1 - eq / np.maximum(peak, 1.0))) if len(eq) else 0.0


def _candidates(M: np.ndarray) -> list[int]:
    """The columns that are different candidates, not the same trades at another size (candidates in stats.js)."""
    size = np.sqrt((M ** 2).sum(0)); U = M / np.where(size > 0, size, 1); kept: list[int] = []
    for j in range(M.shape[1]):
        if not any(((U[:, i] - U[:, j]) ** 2).sum() <= 2e-5 for i in kept): kept.append(j)
    return kept


def pbo(M: np.ndarray, S: int = 16, max_combos: int = 1000, seed: int = 7) -> float | None:
    """Probability of Backtest Overfitting (CSCV). M: T x N returns (rows = periods, columns = variants)."""
    M = np.asarray(M, float); T, N = M.shape
    if N < 2 or T < S * 5: return None
    kept = _candidates(M)
    if len(kept) < 2: return None # one strategy at several sizes: nothing was picked
    M = M[:, kept]; N = len(kept)
    S -= S % 2
    size = T // S
    blocks = [M[b*size:(T if b == S-1 else (b+1)*size)] for b in range(S)]
    sums = np.array([blk.sum(0) for blk in blocks]); sq = np.array([(blk ** 2).sum(0) for blk in blocks]); cnt = np.array([len(blk) for blk in blocks])
    def sh(idx):
        n = cnt[idx].sum(); m = sums[idx].sum(0) / n; v = sq[idx].sum(0) / n - m * m
        return np.where(v > 0, m / np.sqrt(np.maximum(v, 1e-300)), 0.0)
    half = S // 2
    if math.comb(S, half) <= max_combos: combos = [list(c) for c in combinations(range(S), half)]
    else:
        rand, seen, combos = _rng(seed), set(), []
        while len(combos) < max_combos:
            idx = list(range(S))
            for i in range(S - 1, 0, -1):
                j = int(rand() * (i + 1)); idx[i], idx[j] = idx[j], idx[i]
            c = tuple(sorted(idx[:half]))
            if c not in seen: seen.add(c); combos.append(list(c))
    below_count = 0
    for ins in combos:
        oos = [k for k in range(S) if k not in ins]
        best = int(np.argmax(sh(ins))); o = sh(oos)
        omega = (int((o < o[best]).sum()) + 1) / (N + 1)
        if math.log(omega / (1 - omega)) <= 0: below_count += 1
    return below_count / len(combos)


# ---------- flags, score, verdict (same rules as verify.js) ----------
def _every_day(dates: pd.DatetimeIndex) -> bool:
    """Does this record run seven days a week, as crypto does? (everyDay in trades.js)"""
    week = [d.weekday() for d in dates]
    return week.count(5) > 0.1 * len(week) and week.count(6) > 0.1 * len(week)


def _longest_gap(dates: pd.DatetimeIndex) -> str:
    """Where the longest stretch without a row is (longestGap in verify.js)."""
    at = int(np.argmax(np.diff(pd.DatetimeIndex(dates).values.astype("datetime64[D]").astype("int64"))))
    return f"{dates[at]:%Y-%m-%d} and {dates[at + 1]:%Y-%m-%d}"


def _missing_periods(dates: pd.DatetimeIndex, name: str) -> int | None:
    """Rows that are not in the file at all (missingPeriods in verify.js)."""
    day = [d.toordinal() for d in dates]
    if name == "daily":
        week = [d.weekday() for d in dates] # 0 = Monday, 6 = Sunday
        if _every_day(dates): return day[-1] - day[0] + 1 - len(day) # no holidays: every absent day counts
        if week.count(6) > 0.1 * len(day): return None # a week that runs Sunday to Thursday
        expected = sum(1 for t in range(day[0], day[-1] + 1) if (t - 1) % 7 < 5)
        return expected - sum(1 for w in week if w < 5)
    missing = 0
    for i in range(1, len(day)):
        gap = day[i] - day[i - 1]
        if name == "weekly" and gap > 10: missing += _js_round(gap / 7) - 1
        if name == "monthly" and gap > 45: missing += (dates[i].year - dates[i - 1].year) * 12 + dates[i].month - dates[i - 1].month - 1
    return missing


def _unusual_absences(dates: pd.DatetimeIndex) -> int:
    """Absent weekdays a holiday calendar does not explain (unusualAbsences in verify.js)."""
    day = [d.toordinal() for d in dates]
    first, last, have = day[0], day[-1], set(day)
    gone, short, run = set(), [], []
    for t in range(first, last + 1):
        if (t - 1) % 7 >= 5: continue
        if t in have:
            if len(run) < 3: short += run
            run = []
        else:
            gone.add(t); run.append(t)
    if len(run) < 3: short += run

    def start_of(y: int, m: int) -> int: # first day of month m (13 rolls into the next year)
        return _date(y + (m - 1) // 12, (m - 1) % 12 + 1, 1).toordinal()

    out = 0
    for t in short:
        d = _date.fromordinal(t)
        w, nth, is_last = d.weekday(), -(-d.day // 7), _date.fromordinal(t + 7).month != d.month
        seen = hit = 0
        for other in range(_date.fromordinal(first).year, _date.fromordinal(last).year + 1):
            start, nxt = start_of(other, d.month), start_of(other, d.month + 1)
            same = start + d.day - 1 # 29 February rolls into March, as in JavaScript
            if other == d.year or same < first - 1 or same > last + 1: continue
            seen += 1
            sw = _date.fromordinal(same).weekday()
            nth_day = start + (w - _date.fromordinal(start).weekday()) % 7 + (nth - 1) * 7
            last_day = (nxt - 1) - (_date.fromordinal(nxt - 1).weekday() - w) % 7
            if same in gone or (sw == 5 and same - 1 in gone) or (sw == 6 and same + 1 in gone) or nth_day in gone or (is_last and last_day in gone): hit += 1
        if not (seen and hit >= 0.6 * seen): out += 1
    return out


def _loss_floor(r: np.ndarray) -> bool:
    """Do the losses stop short, as they do when the worst days are deleted? (lossFloor in verify.js)"""
    s = np.sort(r[r != 0]); n = len(s)
    if n < 400: return False
    def q(p):
        h = (n - 1) * p; i = int(h)
        return s[i] + (h - i) * ((s[i + 1] if i + 1 < n else s[i]) - s[i])
    mid = q(0.5); bad, good = mid - q(0.05), q(0.95) - mid
    if not (bad > 0 and good > 0): return False
    if int((s - s[0] < 1e-9).sum()) >= max(3, 0.01 * n): return False
    down, up = (mid - s[0]) / bad, (s[-1] - mid) / good
    return bool(down < 1.5 and up > 1.15 * down)


def _max_dd_loop(x) -> float:
    eq = pk = 1.0; worst = 0.0
    for v in x:
        eq *= 1 + v
        if eq > pk: pk = eq
        elif 1 - eq / pk > worst: worst = 1 - eq / pk
    return worst


def _below_shuffles(r: np.ndarray, obs: float, B: int = 200) -> int:
    """How many seeded reshuffles of the returns fell no further than the real path (same generator as verify.js)."""
    a, x, below = 2463534242, r.tolist(), 0
    for _ in range(B):
        for i in range(len(x) - 1, 0, -1):
            a ^= (a << 13) & 0xFFFFFFFF
            a ^= ((a - 0x100000000 if a & 0x80000000 else a) >> 17) & 0xFFFFFFFF
            a ^= (a << 5) & 0xFFFFFFFF
            j = int(a / 4294967296 * (i + 1))
            x[i], x[j] = x[j], x[i]
        if _max_dd_loop(x) <= obs: below += 1
        if below >= 0.01 * B: break # no longer rare: stop early
    return below


def _money_moves(r: np.ndarray) -> list[int]:
    """Days a balance moved so far that money was probably paid in or taken out (moneyMoves in verify.js)."""
    a = np.sort(np.abs(r[r != 0]))
    if len(a) < 60: return []
    limit = max(0.05, 10 * a[int(0.95 * (len(a) - 1))])
    return [int(i) for i in np.flatnonzero(np.abs(r) > limit)]


def data_flags(r: np.ndarray, dates: pd.DatetimeIndex, ppy: int = 252, blanks: int = 0, benchmark=None, balances: bool = False, today: str | None = None) -> list[dict]:
    r = np.asarray(r, float); flags = []
    daily = ppy >= 200
    limit = 0.5 if daily else 1.0
    add = lambda i, level, text: flags.append({"id": i, "level": level, "text": text})
    if today and len(dates) and (dates[-1] - pd.Timestamp(today)).days > (2 if daily else 31):
        ahead = int((dates > pd.Timestamp(today)).sum())
        add("future", "critical", f"{'All' if ahead == len(dates) else f'{ahead} of'} {len(dates)} returns {'is' if ahead == 1 else 'are'} dated after today, the last on {dates[-1]:%Y-%m-%d}. Nobody has those results yet. Check the years, and whether day and month were swapped.")
    extreme = int((np.abs(r) > limit).sum())
    top = int(np.argmax(np.abs(r))) if len(r) else 0
    if extreme: add("extreme", "critical", f"{extreme} return{'' if extreme == 1 else 's'} of more than {limit:.0%} in a single period, the largest {r[top]:.1%} on {pd.Timestamp(dates[top]).date()}. {'Nothing can lose more than 100%. ' if r[top] < -1 else ''}Either the file has errors, or it is in percent where decimals are expected.")
    moved = _money_moves(r) if balances else []
    if moved:
        at = max(moved, key=lambda i: abs(r[i]))
        more = "" if len(moved) == 1 else f" and moved as unusually on {len(moved) - 1} other date{'' if len(moved) == 2 else 's'}"
        add("money-moved", "warning", f"The balance {'rose' if r[at] > 0 else 'fell'} {abs(r[at]) * 100:.1f}% on {pd.Timestamp(dates[at]).date()}{more}, more than 10 times a strong day. If money was paid in or taken out, it was counted as a gain or a loss.")
    s = _sharpe(r, ppy)
    if s > 4: add("sharpe-too-high", "critical", f"A Sharpe of {s:.1f} (return for the risk taken) is far above what real strategies achieve. Look for prices used before they were known, failed companies left out, or a bug in the backtest.")
    elif s > 2.5: add("sharpe-high", "warning", f"A Sharpe of {s:.1f} (return for the risk taken) is unusually high. Before trusting it, make sure no price was used before it was known.")
    active = r[r != 0]
    if len(active) >= 50:
        g, l = active[active > 0], active[active < 0]
        win = len(g) / len(active)
        asd = active.std(ddof=1)
        skew = float((((active - active.mean()) / asd) ** 3).mean()) if asd > 0 else 0.0
        ratio = -l.mean() / g.mean() if len(g) and len(l) else 0.0
        unit = "days" if daily else "weeks" if ppy == 52 else "months"
        # A month adds up many days, so honest records win far more months: there the share must also beat what their average and swings explain.
        explained = lambda by: ppy == 12 and win <= 0.9 and asd > 0 and win - _norm_cdf(active.mean() / asd) <= by
        if win > 0.6 and skew < -1 and ratio > 2.5:
            add("pennies", "warning", f"{_js_round(win * 100)}% of periods are gains, but the average loss is {ratio:.1f} times the average gain. Small steady wins until one large loss is the pattern of martingale, grid and option-selling systems. The worst single period lost {-l.min():.1%}. The Sharpe hides this risk, so plan for the worst loss, not the usual swings.")
        elif win > 0.8 and not explained(0.05): add("win-rate", "critical", f"{_js_round(win * 100)}% of the {unit} that moved are gains. {'That is more than its average and its swings explain.' if ppy == 12 else 'Real strategies rarely pass 65%.'} It probably uses prices before they were known, or the prices are wrong.")
        elif win > 0.68 and not explained(0.04): add("win-rate-high", "warning", f"{_js_round(win * 100)}% of the {unit} that moved are gains, which is unusually high.")
    if len(r) >= 60:
        m = r.mean(); den = ((r - m) ** 2).sum(); ac = float(((r[1:] - m) * (r[:-1] - m)).sum() / den) if den > 0 else 0.0
        if ac > 0.4: add("autocorr", "warning", f"Each return is unusually like the one before it ({ac:.2f}, where 0 is normal and 1 is identical). That usually means old or smoothed prices, so the Sharpe is probably too high.")
    if len(r) >= 250:
        obs = _max_dd_loop(r.tolist())
        if obs > 0 and _below_shuffles(r, obs) / 200 < 0.01:
            add("drawdown-shallow", "warning", f"The biggest fall ({obs:.1%}) is smaller than in 99% of random reorderings of the same returns. Real results are rarely this smooth. Check for smoothed prices, hidden losses, or a result picked afterwards.")
    if daily and len(dates) > 1:
        gaps = int((pd.Series(dates).diff().dt.days > 10).sum())
        if gaps:
            where = _longest_gap(dates)
            found = f"Nothing between {where}, a gap of more than 10 days." if gaps == 1 else f"{gaps} gaps of more than 10 days, the longest between {where}."
            add("gaps", "warning", f"{found} Missing periods can hide losses.")
    name = "daily" if daily else "weekly" if ppy == 52 else "monthly"
    absent = None if balances or len(dates) < 2 else _missing_periods(dates, name)
    lost = 0 if absent is None else absent - blanks
    if lost > 0:
        share = lost / (len(dates) + lost)
        unit = "day" if daily else name[:-2]
        seven = ppy == 365
        if daily and not seven:
            if share > 0.1: add("missing-rows", "critical", f"{lost} weekdays have no row, far more than market holidays explain; missing days can hide losses. Include every trading day, with 0 for a day with no change.")
            else:
                expected = absent + sum(1 for d in dates if d.weekday() < 5)
                unusual = _unusual_absences(dates) / expected
                if unusual > 0.03 and _loss_floor(r):
                    sure = unusual > 0.05
                    why = " in a way real results rarely do. Losing days may have been removed." if sure else ". A stop-loss and moving holidays can explain that; so can losing days left out."
                    add("missing-rows", "critical" if sure else "warning", f"{lost} weekdays have no row, many of them not yearly holidays, and the worst losses stop short{why} Include every trading day, with 0 for a day with no change.")
        else:
            add("missing-rows", "critical" if share > 0.01 else "warning", f"{lost} {unit}{' has' if lost == 1 else 's have'} no row and {'was' if lost == 1 else 'were'} never counted; missing periods can hide losses. Include every {unit}{', weekends too' if seven else ''}, with 0 when nothing changed.{'' if daily or blanks else f' The longest gap is between {_longest_gap(dates)}.'}")
    wild = 0 if benchmark is None else int((np.abs(np.asarray(benchmark, float)) > limit).sum())
    if wild: add("benchmark-units", "critical", f"The benchmark moved more than {limit:.0%} in {wild} single period{'' if wild == 1 else 's'}. Either it has errors, or it is in percent where decimals are expected.")
    if blanks: add("blanks", "critical" if blanks > 0.01 * (len(r) + blanks) else "warning", _blank_text(blanks))
    return flags


def why_text(key, critical, benchmark, declared, trials, dsr, pbo_v, decay, is_sharpe, oos_sharpe, score, years, excess, ci, share) -> list[str]:
    """Why the verdict is what it is, in plain words (whyText in verify.js, word for word)."""
    near = lambda x: f"{_js_round(x * 100)}%"; down = lambda x: f"{math.floor(x * 100)}%"
    tried = f"{trials} version{'' if trials == 1 else 's'} tried"; out = []
    if key == "data": return [f["text"] for f in critical]
    if key == "overfit":
        if pbo_v is not None and pbo_v > 0.5: out.append(f"When the best version is picked on part of the data, it lands in the bottom half on the rest {near(pbo_v)} of the time.")
        if trials >= 10 and dsr < 0.5 and oos_sharpe > 0: out.append(f"With {tried}, luck alone could produce a result this good. It scores {down(dsr)} on the luck check and needs 95%.")
        if decay and years >= 1: out.append(f"Its Sharpe (return for the risk taken) fell from {is_sharpe:.2f} before tuning stopped to {oos_sharpe:.2f} after. That is typical of a rule fitted to the past.")
        if decay and trials >= 10 and dsr < 0.5 and not oos_sharpe > 0: out.append(f"With {tried}, the best of them can look this good before tuning stops by luck alone.")
        elif decay and years >= 1 and len(out) == 1: out.append("A real edge can do this too. In our simulations, up to about 1 in 6 fell this much by chance. Results it has never seen would settle it.")
        return out
    if years < 1:
        m = math.floor(years * 12)
        return [("Less than a month" if not m else f"Only {m} month{'' if m == 1 else 's'}") + " of results after tuning stopped. It needs at least 12 months."] + ([f"Its Sharpe (return for the risk taken) fell from {is_sharpe:.2f} before tuning stopped to {oos_sharpe:.2f} after. It could be a rule fitted to the past or a bad spell: this is too short to tell."] if decay else [])
    if benchmark and max(abs(ci[0]), abs(ci[1])) < 1e-9: return ["Its returns are the same as the benchmark’s, so there is no lead to judge."]
    if excess < (-0.0005 if benchmark else 0): return [f"After tuning stopped, it made {-excess:.1%} a year less than the benchmark." if benchmark else f"After tuning stopped, it lost {-excess:.1%} a year."]
    if key == "under": return ["After tuning stopped, it fell further than the benchmark and made less for the risk taken."]
    what = "lead over the benchmark" if benchmark else "return"; span = f"{ci[0]:.1%} to {ci[1]:.1%}"
    if not ci[0] > 0: return [f"The likely range for its {what} is {span} a year. That includes zero, so there may be no edge at all."]
    out.append(f"The likely range for its {what} is {span} a year, all of it above zero.")
    out.append(f"It passes the luck check, counting {tried}." if dsr >= 0.95 else f"It scores {down(dsr)} on the luck check, counting {tried}. It needs 95%.")
    did = "beat the benchmark" if benchmark else "made money"
    if share is None: out.append("It has fewer than 3 full calendar years, so it cannot be checked year by year.")
    elif share >= 0.7: out.append(f"It {did} in {near(share)} of full calendar years.")
    else: out.append(f"It {did} in only {down(share)} of full calendar years. It needs 70%.")
    if key == "promising":
        if pbo_v is not None and pbo_v >= 0.3: out.append(f"When the best version is picked on part of the data, it lands in the bottom half on the rest {near(pbo_v)} of the time. “Verified” needs under 30%.")
        passes = dsr >= 0.95 and share is not None and share >= 0.7
        if passes and score < 70: out.append(f"Its skill score is {score}. “Verified” needs 70.")
        if passes and not declared: out.append("You have not said when you stopped tuning, so the newest results may not be truly unseen. “Verified” needs that date.")
    return out


def _wait_for(months) -> str:
    """How long to wait, while waiting is something a person can do (waitFor in verify.js)."""
    if months <= 24: return f"Leave the rules as they are for about {months} more month{'' if months == 1 else 's'}. If the lead lasts, it will probably be statistically clear by then."
    years = math.floor(months / 12 + 0.5)
    return f"Test it, unchanged, on other markets. Waiting would take {'more than 30' if years > 30 else f'about {years}'} years to settle it."


def market_size(r, b, ppy: int) -> dict | None:
    """How much of a lead over the benchmark is only size (marketSize in verify.js)."""
    r, b = np.asarray(r, float), np.asarray(b, float); n = len(r); mr, mb = r.mean(), b.mean()
    sxx, sxy, syy = float(((b - mb) ** 2).sum()), float(((b - mb) * (r - mr)).sum()), float(((r - mr) ** 2).sum())
    if n < 3 or not sxx > 0 or not syy > 0: return None
    beta = sxy / sxx; alpha = float(mr - beta * mb); se = math.sqrt(max(0.0, syy - beta * sxy) / (n - 2) * (1 / n + mb * mb / sxx))
    clear = alpha * ppy > 0.002 and alpha > 1.645 * se; corr = sxy / math.sqrt(sxx * syy)
    return {"beta": beta, "alpha": alpha * ppy, "clear": clear, "copy": not clear and beta > 0 and corr > 0.995, "exact": corr > 0.9999}


def _times(beta: float) -> str:
    return f"{beta:.2f}".rstrip("0").rstrip(".")


def size_text(size: dict) -> str:
    """Why a lead that is only size does not count (sizeText in verify.js, word for word)."""
    beta, alpha = size["beta"], size["alpha"]
    if size["copy"]:
        if abs(beta - 1) < 0.005: return f"Its returns are {'' if size['exact'] else 'nearly '}the same as the benchmark’s, so there is no lead to judge."
        return f"It moves {'' if size['exact'] else 'almost '}exactly with the benchmark, {_times(beta)} times as much. That is {'more' if beta > 1 else 'less'} money in the market, not skill."
    return f"It moves {_times(beta)} times as much as the benchmark, which alone gives a lead in good years. " + (f"Allowing for that, its lead is {alpha:.1%} a year, too little to tell from luck." if alpha > 0.0005 else "Allowing for that, it has no lead.")


def falls_text(mine, theirs) -> str:
    """Whether a strategy behind its benchmark at least lowered risk (fallsText in verify.js)."""
    a, b = f"{mine:.1%}", f"{theirs:.1%}"; both = f"its worst fall after tuning stopped was {a}, against {b} for the benchmark."
    return f"If it is meant to lower risk, it did: {both}" if mine < theirs and a != b else f"It did not lower risk either: {both}"


def next_steps(key, flags, su, declared, holdout_start, trials, live, benchmark, turnover, years=1.0, lost=False, size=None) -> list[dict]:
    """What to do next, the step that matters most first (nextSteps in verify.js)."""
    out = []; add = lambda i, text: out.append({"id": i, "text": text})
    bad = [f["id"] for f in flags if f["level"] == "critical"]
    more = su.get("moreMonthsNeeded") or 0
    if key == "data":
        if "future" in bad: add("dates", "Correct the dates that have not come yet, then check it again.")
        if "blanks" in bad: add("fill", "Fill in the missing dates, then check it again. Write 0 only for days when nothing changed.")
        if "missing-rows" in bad: add("rows", "Export every period, the flat and losing ones too, then check it again.")
        if "extreme" in bad or "benchmark-units" in bad: add("units", "Check the units: 0.01, 1% and 1 are easy to mix up. Export the returns again if they are wrong.")
        if any(i in bad for i in ("sharpe-too-high", "win-rate", "same-day")): add("lookahead", "Look for tomorrow's prices in today's decision. Make each trade wait until the bar after its signal, then run the backtest again.")
        if not out: add("data", "Fix the problem named above, then check it again.")
        add("ignore", "Ignore the score until then. It describes the error, not the strategy.")
    elif key == "overfit":
        add("stop", "Stop adjusting it on these dates. Each new version is one more try, and one more chance to be lucky.")
        add("unseen", "Test it, unchanged, on data it has never seen: other markets, or earlier years.")
        add("simpler", "If it fails there too, let it go. Start again with a simpler idea, and count every version from the first.")
    elif (key == "under" and not benchmark) or (key == "unproven" and lost):
        add("when", "Find out when it started losing. One bad spell and a slow loss the whole time have different causes.")
    elif key == "under":
        add("compare", "Compare it with simply holding the benchmark, which did better after tuning stopped.")
    elif key == "unproven" and size and size["copy"]:
        same = abs(size["beta"] - 1) < 0.005; much = "" if same else f"{_times(size['beta'])} times "
        add("copy", "Check the file. The strategy and the benchmark hold the same figures, so one of them may have been pasted twice." if same and size["exact"] else f"Compare it with holding {much}the benchmark, which gives {'' if size['exact'] else 'nearly '}the same result without a strategy.")
    elif key == "unproven" and size:
        add("size", f"Compare it with {_times(size['beta'])} times the benchmark, so that both take the same market risk.")
    elif key == "unproven" and years >= 1 and not more > 0:
        add("wait", "Leave the rules as they are and collect more results. Changing them starts the count again.")
    if any(f["id"] == "money-moved" for f in flags): out.insert(0, {"id": "money", "text": "Check whether money was paid in or taken out on the dates named above. If so, export returns instead of the balance, and check those."})
    if key != "data" and any(f["id"] == "pennies" for f in flags):
        out.insert(0, {"id": "tail", "text": "Find out what one bad run costs. Many small gains can hide a rare loss that takes them all back, so test it through a crash."})
    opened = key not in ("data", "overfit")
    copy = bool(size and size["copy"])
    to_year = 12 - math.floor(years * 12)
    if opened and not size and not lost and years < 1: add("months", f"Leave the rules as they are for about {to_year} more month{'' if to_year == 1 else 's'}. A verdict needs a full year of results after tuning stopped.")
    elif opened and years >= 1 and not size and more > 0: add("months", _wait_for(more))
    if opened and not copy and not su.get("enough") and math.isfinite(su.get("minBacktestYears", math.inf)): add("years", f"Add earlier years if you have them. This Sharpe and number of tries need at least {su['minBacktestYears']:.1f} years; this has {su['haveYears']:.1f}.")
    if key == "data": return out  # more details about a broken file would not change its verdict
    if not declared: add("holdout", f"Enter the date you stopped tuning. Without it, the last 30% (from {holdout_start}) was treated as unseen, which may not be true.")
    if trials <= 1: add("trials", "Count every version you tried, dropped ones too. One is rarely true.")
    if not benchmark: add("benchmark", "Add a benchmark column, such as SPY's returns, so it is compared with something fair.")
    if turnover is None: add("turnover", "Enter the turnover per year, to see what trading costs would take.")
    if opened and key != "under" and not live and not lost and not copy: add("track", "Track it forward from today. Results that did not exist when you built it are the strongest evidence.")
    return out


def skill_score(dsr, oos_sharpe, robust_share, pbo_value, have_years, min_years, flags) -> dict:
    clip = lambda x, lo, hi: max(lo, min(hi, x))
    parts = {
        "dsr": 40 * clip(dsr if dsr == dsr else 0, 0, 1),
        "oosSharpe": 20 * clip((oos_sharpe or 0) / 1, 0, 1),
        "years": 7.5 if robust_share is None else 15 * robust_share,
        "pbo": 7.5 if pbo_value is None else 15 * (1 - pbo_value),
        "length": 10 * (clip(have_years / min_years, 0, 1) if min_years and min_years > 0 and math.isfinite(min_years) else (1 if min_years == 0 else 0)),
    }
    penalty = sum(15 if f["level"] == "critical" else 5 for f in flags)
    cap = 25 if any(f["level"] == "critical" for f in flags) else 100
    return {"score": _js_round(clip(sum(parts.values()) - penalty, 0, cap)), "parts": parts, "penalty": penalty}


def _blank_text(n: int) -> str:
    return f"{n} date{' has' if n == 1 else 's have'} no figure for the strategy or its benchmark and {'was' if n == 1 else 'were'} left out; missing periods can hide losses. Write 0 for a day with no change, and fill in the rest."


def _by_day(x, what: str):
    """x with its dates as plain days, so a close stamped 16:00, or in New York time, meets the same day stamped 00:00."""
    if not isinstance(x.index, pd.DatetimeIndex): raise ValueError(f"{what} need a DatetimeIndex (or pass dates=)" if what == "returns" else f"{what} need a DatetimeIndex")
    return x.set_axis(x.index.tz_localize(None).normalize())


def _to_series(returns, dates=None) -> pd.Series:
    s = returns if isinstance(returns, pd.Series) else pd.Series(np.asarray(returns, float), index=pd.to_datetime(dates) if dates is not None else None)
    return _by_day(s, "returns").astype(float)


def _failure(reasons: list[str]) -> dict:
    return {"ok": False, "verdict": {"key": "data", "label": "Data problem", "tone": "bad"}, "reasons": reasons, "errors": reasons,
            "flags": [], "score": {"score": 0, "parts": {}, "penalty": 0}}


def _periodicity(dates: pd.DatetimeIndex):
    """Daily, weekly or monthly from the median gap between dates; None if neither (periodicity in validate.js)."""
    if len(dates) < 2: return None
    gaps = sorted((dates[i] - dates[i - 1]).days for i in range(1, len(dates)))
    g = gaps[len(gaps) // 2]
    if g <= 1.6: return "daily", 365 if _every_day(dates) else 252, 60
    if 5 <= g <= 9: return "weekly", 52, 52
    if 25 <= g <= 35: return "monthly", 12, 36
    return None


def _spacing_text(dates: pd.DatetimeIndex) -> str:
    """Why dates that are not daily, weekly or monthly can't be checked, and what to bring instead (spacingText in validate.js)."""
    gaps = sorted((dates[i] - dates[i - 1]).days for i in range(1, len(dates)))
    if not gaps: return "One row is not enough to check. Export daily, weekly or monthly returns."
    g = gaps[len(gaps) // 2]
    if len(dates) < 10 and g <= 35: return f"Only {len(dates)} rows are not enough to check. Export at least 60 daily, 52 weekly or 36 monthly returns."
    if sum(abs(x - g) <= 0.2 * g for x in gaps) >= 0.8 * len(gaps):
        if g <= 35: return f"These returns are about {g} days apart. The check needs daily, weekly or monthly returns."
        every = "three months" if 85 <= g <= 95 else "a year" if 360 <= g <= 370 else f"about {g} days"
        return f"These returns are {every} apart, which is too far to check. Export daily, weekly or monthly returns instead."
    return f"The dates are irregular: usually {g} days apart, but not always. If each row is a trade, use a list with each trade’s profit in money. If days without a trade were left out, add them with a return of 0."


def verify(returns, trials: int = 1, holdout_start: str | None = None, benchmark=None, variants=None, name: str = "strategy",
           turnover_per_year: float | None = None, live: bool = False, dates=None, api_url: str | None = None, api_key: str | None = None,
           balances: bool = False) -> dict:
    """Verify one strategy. returns: pandas Series of periodic returns (decimals) indexed by date, oldest first.
    balances: the returns came from an account balance, so a missing row loses nothing."""
    api_url = api_url or os.environ.get("COMPASS_VERIFY_URL")
    s = _to_series(returns, dates)
    days = s.index.normalize()
    for i in range(1, len(days)):
        if days[i] <= days[i - 1]: return _failure([f"{days[i].date()} has more than one row. Give each day one row, and each stock or strategy a column of its own." if days[i] == days[i - 1] else f"Dates must increase: {days[i].date()} comes after {days[i - 1].date()}."])
    bs = None
    if benchmark is not None:
        bs = _to_series(benchmark)
        if not bs.index.is_unique: return _failure(["The benchmark has two values for the same date."])
        bs = bs.reindex(s.index)
    # A date needs a figure for both the strategy and the benchmark. Missing ones before the first or after the last only
    # say when it ran; the ones in between can hide losses. A blank is never read as 0%.
    full = (s.notna() & (bs.notna() if bs is not None else True)).to_numpy()
    if not full.any(): return _failure(["No date has a figure for both the strategy and the benchmark."])
    first, last = int(full.argmax()), len(full) - 1 - int(full[::-1].argmax())
    blanks = 0 if balances else int((~full[first:last]).sum())
    s = s[full]
    if bs is not None: bs = bs[full]
    if api_url and blanks: # the API takes only complete returns, so it could not know
        return _failure([_blank_text(blanks)])
    if variants is not None and variants.shape[1]:
        variants = _by_day(variants, "variants")
        if not variants.index.is_unique: return _failure(["The other versions have two rows for the same date."])
        if not variants.index.isin(s.index).any(): return _failure(["The other versions have no dates in common with the strategy."])
    columns = None if variants is None or not variants.shape[1] else [variants[c].reindex(s.index).fillna(0).to_numpy(float) for c in variants]
    if api_url:
        body = {"dates": [d.strftime("%Y-%m-%d") for d in s.index], "returns": s.tolist(), "trials": trials, "name": name,
                "holdoutStart": holdout_start, "turnoverPerYear": turnover_per_year, "live": live}
        if bs is not None: body["benchmark"] = bs.tolist()
        if columns is not None: body["variants"] = [{"name": str(c), "returns": v.tolist()} for c, v in zip(variants, columns)]
        req = urllib.request.Request(api_url.rstrip("/") + "/api/verify", data=json.dumps(body).encode(), method="POST",
                                     headers={"content-type": "application/json", **({"authorization": f"Bearer {api_key or os.environ.get('COMPASS_VERIFY_KEY')}"} if (api_key or os.environ.get("COMPASS_VERIFY_KEY")) else {})})
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode())

    r = s.to_numpy(); n = len(r)
    rb = bs.to_numpy(float) if bs is not None else np.zeros(n)
    if not (np.isfinite(r).all() and np.isfinite(rb).all()): return _failure(["A return is not a number."])
    per = _periodicity(s.index.normalize())
    if per is None: return _failure([_spacing_text(s.index.normalize())])
    freq, ppy, min_rows = per
    if n < min_rows: return _failure([f"Only {n} {freq} returns; need at least {min_rows}."])
    if not r.std() > 1e-9 * abs(r.mean()): return _failure(["Every return is the same, so there is nothing to test."])
    trials = max(1, int(trials or 1), 1 + (len(columns) if columns else 0))
    if holdout_start:
        h = pd.Timestamp(holdout_start)
        m = int((s.index.normalize() < h).sum())
        if m >= n: return _failure([f"The holdout start {h.date()} is after your last date ({s.index[-1].date()})."])
    else:
        m = int(n * 0.7)
    oos, oos_b = r[m:], rb[m:]
    active = oos - oos_b
    ex_ann = float(active.mean() * ppy)
    block = max(3, _js_round(20 * ppy / 252))
    min_ci = 40 if ppy >= 252 else 26 if ppy >= 52 else 12
    ci = _bootstrap_ci(active, ppy, block) if len(active) >= min_ci else (-math.inf, math.inf)
    dsr = deflated_sharpe(oos, trials)
    is_sh = _sharpe(r[:m], ppy) if m > 20 else None
    oos_sh = _sharpe(oos, ppy)
    years = s.groupby(s.index.year).apply(lambda x: (1 + x).prod() - 1)
    byears = pd.Series(rb, index=s.index).groupby(s.index.year).apply(lambda x: (1 + x).prod() - 1)
    counts = s.groupby(s.index.year).size()
    complete = counts[counts >= 0.9 * ppy].index
    robust = float((years[complete] > byears[complete]).mean()) if len(complete) >= 3 else None
    pbo_v = pbo(np.column_stack([r] + columns), S=16 if n >= 16 * 20 else 8) if columns else None
    flags = data_flags(r, s.index.normalize(), ppy, blanks, benchmark=None if bs is None else rb, balances=balances, today=pd.Timestamp.now(tz="UTC").strftime("%Y-%m-%d"))
    have = n / ppy; need = min_backtest_years(oos_sh, trials)
    score = skill_score(dsr, oos_sh, robust, pbo_v, have, need, flags)
    critical = [f for f in flags if f["level"] == "critical"]
    decay = is_sh is not None and is_sh > 1 and oos_sh < 0.3 * is_sh

    # The evidence ladder (classifyEvidence in stats.js).
    strong, dd, bdd, years = False, _max_dd(oos), _max_dd(oos_b), len(oos) / ppy
    if years < 1: level = "unproven"
    elif ex_ann < (-0.0005 if bdd > 0 else 0) or (dd > bdd and oos_sh < _sharpe(oos_b, ppy) - 0.005): level = "under"
    elif not ci[0] > 0: level = "unproven"
    else:
        level = "promising"
        strong = bool(dsr >= 0.95 and robust is not None and robust >= 0.7 and holdout_start)

    weak = trials >= 10 and dsr < 0.5  # many tries explain a good result, not a loss
    if critical: key = "data"
    elif (pbo_v is not None and pbo_v > 0.5) or (weak and oos_sh > 0) or (decay and years >= 1): key = "overfit"
    elif strong and (pbo_v is None or pbo_v < 0.3) and score["score"] >= 70: key = "verified"
    else: key = "unproven" if weak and level == "promising" else level
    # A lead that comes from holding more of the market is not praised, however long it lasted.
    size = None if bs is None else market_size(oos, oos_b, ppy); praised = key in ("verified", "promising")
    if size and not (size["copy"] or (size["beta"] > 1.05 and not size["clear"] and praised)): size = None
    if size and (praised or (key == "under" and size["copy"] and ex_ann >= -0.0005)): key = "unproven"  # more of the benchmark falls further, and that is all
    reasons = why_text(key, critical, bs is not None, bool(holdout_start), trials, dsr, pbo_v, decay, is_sh, oos_sh, score["score"], years, ex_ann, ci, robust)
    if key == "under" and bs is not None: reasons.append(falls_text(dd, bdd))
    if size and key == "unproven": reasons = [size_text(size)]
    elif size and key != "data": reasons.append(size_text(size))
    total = 0.0 if bs is not None else float(np.prod(1 + np.asarray(r, float)) - 1); lost = key == "unproven" and total <= -0.0005
    if lost: reasons.insert(0, f"It lost {-total:.1%} over the whole record, so there is no edge here to prove.")

    holdout_shown = str(s.index[min(m, n - 1)].date())
    mean_a = active.mean(); sd_a = active.std(ddof=1)
    needed = math.ceil((1.96 * sd_a / mean_a) ** 2) if mean_a > 0 and sd_a > 0 else None
    sufficiency = {"minBacktestYears": need, "haveYears": have, "enough": need <= have,
                   "moreMonthsNeeded": None if needed is None else max(0, math.ceil((needed - (n - m)) / ppy * 12))}
    steps = next_steps(key, flags, sufficiency, bool(holdout_start), holdout_shown, trials, live, bs is not None, turnover_per_year, years, lost, size)
    label, tone = VERDICTS[key]
    return {
        "ok": True, "engine": ENGINE_VERSION, "verdict": {"key": key, "label": label, "tone": tone}, "reasons": reasons, "flags": flags, "score": score,
        "steps": steps, "improve": [x["text"] for x in steps],
        "meta": {"name": name, "from": str(s.index[0].date()), "to": str(s.index[-1].date()), "returns": n, "periodsPerYear": ppy, "trials": trials,
                 "holdoutStart": holdout_shown, "holdoutDeclared": bool(holdout_start), "live": live},
        "stats": {"inSampleSharpe": is_sh, "oosSharpe": oos_sh, "excessAnnual": ex_ann, "excessCI": ci, "dsr": dsr, "pbo": pbo_v,
                  "robustShare": robust, "fullMaxDrawdown": _max_dd(r), "haveYears": have, "minBacktestYears": need},
        "disclaimer": DISCLAIMER,
    }


def screen(report: dict, t: dict = DEFAULT_THRESHOLDS) -> dict:
    if not report.get("ok"): return {"pass": False, "failed": ["Could not be verified"]}
    failed, st = [], report["stats"]
    if report["verdict"]["key"] in ("data", "overfit"): failed.append(report["verdict"]["label"])
    if st["haveYears"] < t["minYears"]: failed.append(f"Under {t['minYears']} years of data")
    if report["score"]["score"] < t["minScore"]: failed.append(f"Skill score below {t['minScore']}")
    if not st["dsr"] >= t["minDsr"]: failed.append(f"Luck check below {t['minDsr']:.0%}")
    if st["fullMaxDrawdown"] > t["maxDrawdown"]: failed.append(f"Drawdown above {t['maxDrawdown']:.0%}")
    if st["pbo"] is not None and st["pbo"] > t["maxPbo"]: failed.append(f"Overfitting probability above {t['maxPbo']:.0%}")
    return {"pass": not failed, "failed": failed}


def verify_batch(df: pd.DataFrame, trials: int = 10, thresholds: dict = DEFAULT_THRESHOLDS, benchmark=None) -> pd.DataFrame:
    """Screen many strategies: df has one column per strategy (returns, date index). Returns a ranked table."""
    order = {"verified": 0, "promising": 1, "unproven": 2, "under": 3, "overfit": 4, "data": 5}
    rows = []
    for col in df.columns:
        rep = verify(df[col], trials=trials, benchmark=benchmark, name=str(col))
        sc = screen(rep, thresholds)
        st = rep.get("stats", {})
        rows.append({"strategy": col, "verdict": rep["verdict"]["label"], "score": rep.get("score", {}).get("score", 0), "oos_sharpe": st.get("oosSharpe"),
                     "deflated_sharpe": st.get("dsr"), "max_drawdown": st.get("fullMaxDrawdown"), "pass": sc["pass"], "failed": "; ".join(sc["failed"]), "_o": order[rep["verdict"]["key"]]})
    return pd.DataFrame(rows).sort_values(["_o", "score"], ascending=[True, False]).drop(columns="_o").reset_index(drop=True)
