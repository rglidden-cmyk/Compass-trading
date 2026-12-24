"""Local verification: the core of Compass Verify ported to numpy/pandas.

Matches the JavaScript engine (verify.js, stats.js) for: Sharpe, PSR, Deflated Sharpe, PBO (CSCV), data flags,
minimum backtest length, the skill-score formula, and the verdict order. Differences from the full engine (documented
in FORMULAS.md): the excess-return confidence interval uses an i.i.d. normal approximation instead of the block
bootstrap, and White's Reality Check is not included. Use the API for the full report.
"""
from __future__ import annotations

import json
import math
import os
import urllib.request
from itertools import combinations
from typing import Iterable

import numpy as np
import pandas as pd

ENGINE_VERSION = "verify-1.0-py"
GAMMA = 0.5772156649
DEFAULT_THRESHOLDS = {"minYears": 2, "minScore": 60, "minDsr": 0.8, "maxDrawdown": 0.35, "maxPbo": 0.4}
VERDICTS = {
    "verified": ("Verified", "good"), "promising": ("Promising", "ok"), "unproven": ("Unproven", "neutral"),
    "overfit": ("Likely overfit", "bad"), "data": ("Data problem", "bad"), "under": ("Underperforming", "bad"),
}
DISCLAIMER = ("Compass verified the returns provided. It did not see the code and cannot confirm the returns came from "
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
    if not trials > 1 or not sr_annual > 0: return 0.0
    e = (1 - GAMMA) * _norm_inv(1 - 1 / trials) + GAMMA * _norm_inv(1 - 1 / (trials * math.e))
    return e * e / (sr_annual * sr_annual)


def _sharpe(x: np.ndarray, ppy: int) -> float:
    x = np.asarray(x, float)
    s = x.std(ddof=1) if len(x) > 1 else 0.0
    return float(x.mean() / s * math.sqrt(ppy)) if s > 0 else 0.0


def _max_dd(x: np.ndarray) -> float:
    eq = np.cumprod(1 + np.asarray(x, float)); peak = np.maximum.accumulate(np.concatenate([[1.0], eq]))[1:]
    return float(np.max(1 - eq / np.maximum(peak, 1.0))) if len(eq) else 0.0


def pbo(M: np.ndarray, S: int = 16, max_combos: int = 1000, seed: int = 7) -> float | None:
    """Probability of Backtest Overfitting (CSCV). M: T x N returns (rows = periods, columns = variants)."""
    M = np.asarray(M, float); T, N = M.shape
    if N < 2 or T < S * 5: return None
    S -= S % 2
    size = T // S
    blocks = [M[b*size:(T if b == S-1 else (b+1)*size)] for b in range(S)]
    sums = np.array([blk.sum(0) for blk in blocks]); sq = np.array([(blk ** 2).sum(0) for blk in blocks]); cnt = np.array([len(blk) for blk in blocks])
    def sh(idx):
        n = cnt[idx].sum(); m = sums[idx].sum(0) / n; v = sq[idx].sum(0) / n - m * m
        return np.where(v > 0, m / np.sqrt(np.maximum(v, 1e-300)), 0.0)
    half = S // 2
    all_c = math.comb(S, half)
    rng = np.random.default_rng(seed)
    if all_c <= max_combos: combos = [list(c) for c in combinations(range(S), half)]
    else:
        seen, combos = set(), []
        while len(combos) < max_combos:
            c = tuple(sorted(rng.choice(S, half, replace=False)))
            if c not in seen: seen.add(c); combos.append(list(c))
    below_count = 0
    for ins in combos:
        oos = [k for k in range(S) if k not in ins]
        best = int(np.argmax(sh(ins))); o = sh(oos)
        omega = (int((o < o[best]).sum()) + 1) / (N + 1)
        if math.log(omega / (1 - omega)) <= 0: below_count += 1
    return below_count / len(combos)


# ---------- flags, score, verdict (same rules as verify.js) ----------
def data_flags(r: np.ndarray, dates: pd.DatetimeIndex, ppy: int = 252, blanks: int = 0) -> list[dict]:
    r = np.asarray(r, float); flags = []
    daily = ppy >= 200
    extreme = int((np.abs(r) > (0.5 if daily else 1.0)).sum())
    if extreme: flags.append({"id": "extreme", "level": "critical", "text": f"{extreme} period(s) with an extreme return: check units or data errors."})
    s = _sharpe(r, ppy)
    if s > 4: flags.append({"id": "sharpe-too-high", "level": "critical", "text": f"Full-period Sharpe of {s:.1f} is far above what real daily-bar strategies achieve."})
    elif s > 2.5: flags.append({"id": "sharpe-high", "level": "warning", "text": f"Full-period Sharpe of {s:.1f} is unusually high."})
    active = r[r != 0]
    if len(active) >= 50:
        win = float((active > 0).mean())
        if win > 0.8: flags.append({"id": "win-rate", "level": "critical", "text": f"{win:.0%} of active periods are gains: likely look-ahead."})
        elif win > 0.68: flags.append({"id": "win-rate-high", "level": "warning", "text": f"{win:.0%} of active periods are gains."})
    if len(r) >= 60:
        m = r.mean(); den = ((r - m) ** 2).sum(); ac = float(((r[1:] - m) * (r[:-1] - m)).sum() / den) if den > 0 else 0.0
        if ac > 0.4: flags.append({"id": "autocorr", "level": "warning", "text": f"Returns are strongly autocorrelated ({ac:.2f}): stale or smoothed prices."})
    if daily and len(dates) > 1:
        gaps = int((pd.Series(dates).diff().dt.days > 10).sum())
        if gaps: flags.append({"id": "gaps", "level": "warning", "text": f"{gaps} gap(s) of more than 10 calendar days."})
    if blanks: flags.append({"id": "blanks", "level": "critical" if blanks > 0.01 * (len(r) + blanks) else "warning", "text": _blank_text(blanks)})
    return flags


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
    return {"score": round(clip(sum(parts.values()) - penalty, 0, cap)), "parts": parts, "penalty": penalty}


def _blank_text(n: int) -> str:
    return f"{n} date(s) have no return and were left out; missing periods can hide losses. Write 0 for a day with no change, and fill in the rest."


def _to_series(returns, dates=None) -> pd.Series:
    s = returns if isinstance(returns, pd.Series) else pd.Series(np.asarray(returns, float), index=pd.to_datetime(dates) if dates is not None else None)
    if not isinstance(s.index, pd.DatetimeIndex):
        raise ValueError("returns need a DatetimeIndex (or pass dates=)")
    return s.astype(float).sort_index()


def verify(returns, trials: int = 1, holdout_start: str | None = None, benchmark=None, variants=None, name: str = "strategy",
           turnover_per_year: float | None = None, live: bool = False, dates=None, api_url: str | None = None, api_key: str | None = None) -> dict:
    """Verify one strategy. returns: pandas Series of periodic returns (decimals) indexed by date."""
    api_url = api_url or os.environ.get("COMPASS_VERIFY_URL")
    s = _to_series(returns, dates)
    # Missing returns before the first or after the last one only say when it ran. The ones in between can hide losses.
    if s.notna().any(): s = s.loc[s.first_valid_index():s.last_valid_index()]
    blanks = int(s.isna().sum()); s = s.dropna()
    if api_url and blanks: # the API takes only complete returns, so it could not know
        return {"ok": False, "verdict": {"key": "data", "label": "Data problem"}, "reasons": [_blank_text(blanks)]}
    if api_url:
        body = {"dates": [d.strftime("%Y-%m-%d") for d in s.index], "returns": s.tolist(), "trials": trials, "name": name,
                "holdoutStart": holdout_start, "turnoverPerYear": turnover_per_year, "live": live}
        if benchmark is not None: body["benchmark"] = _to_series(benchmark).reindex(s.index).fillna(0).tolist()
        if variants is not None: body["variants"] = [{"name": str(c), "returns": variants[c].reindex(s.index).fillna(0).tolist()} for c in variants]
        req = urllib.request.Request(api_url.rstrip("/") + "/api/verify", data=json.dumps(body).encode(), method="POST",
                                     headers={"content-type": "application/json", **({"authorization": f"Bearer {api_key or os.environ.get('COMPASS_VERIFY_KEY')}"} if (api_key or os.environ.get("COMPASS_VERIFY_KEY")) else {})})
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode())

    r = s.to_numpy(); n = len(r)
    if n < 60: return {"ok": False, "verdict": {"key": "data", "label": "Data problem"}, "reasons": ["Need at least 60 returns."]}
    gaps = s.index.to_series().diff().dt.days.median()
    ppy = 252 if gaps <= 4 else 52 if gaps <= 10 else 12
    trials = max(1, int(trials), 1 + (variants.shape[1] if variants is not None else 0))
    m = int(np.searchsorted(s.index.values, np.datetime64(holdout_start))) if holdout_start else int(n * 0.7)
    rb = _to_series(benchmark).reindex(s.index).fillna(0).to_numpy() if benchmark is not None else np.zeros(n)
    oos, oos_b = r[m:], rb[m:]
    active = oos - oos_b
    ex_ann = float(active.mean() * ppy); se = float(active.std(ddof=1) * math.sqrt(ppy) / math.sqrt(max(1, len(active) / ppy)))
    ci = (ex_ann - 1.96 * se, ex_ann + 1.96 * se)
    dsr = deflated_sharpe(oos, trials)
    is_sh = _sharpe(r[:m], ppy) if m > 20 else None
    oos_sh = _sharpe(oos, ppy)
    years = s.groupby(s.index.year).apply(lambda x: (1 + x).prod() - 1)
    byears = pd.Series(rb, index=s.index).groupby(s.index.year).apply(lambda x: (1 + x).prod() - 1)
    counts = s.groupby(s.index.year).size()
    complete = counts[counts >= 0.9 * ppy].index
    robust = float((years[complete] > byears[complete]).mean()) if len(complete) >= 3 else None
    pbo_v = pbo(np.column_stack([r] + [variants[c].reindex(s.index).fillna(0).to_numpy() for c in variants])) if variants is not None and variants.shape[1] else None
    flags = data_flags(r, s.index, ppy, blanks)
    have = n / ppy; need = min_backtest_years(oos_sh, trials)
    score = skill_score(dsr, oos_sh, robust, pbo_v, have, need, flags)
    critical = [f for f in flags if f["level"] == "critical"]
    decay = is_sh is not None and is_sh > 1 and oos_sh < 0.3 * is_sh
    if critical: key, reasons = "data", [f["text"] for f in critical]
    elif (pbo_v is not None and pbo_v > 0.5) or (trials >= 10 and dsr < 0.5) or decay:
        key, reasons = "overfit", ["Results are consistent with picking the luckiest of many versions."]
    elif len(oos) < ppy: key, reasons = "unproven", ["Under a year of out-of-sample data."]
    elif ex_ann < 0: key, reasons = "under", [f"Lagged the benchmark by {-ex_ann:.1%} a year out of sample."]
    elif ci[0] > 0 and dsr >= 0.95 and (robust or 0) >= 0.7 and (pbo_v is None or pbo_v < 0.3) and score["score"] >= 70 and holdout_start:
        key, reasons = "verified", [f"Excess return interval above zero ({ci[0]:.1%} to {ci[1]:.1%}); Deflated Sharpe {dsr:.0%} after {trials} tries."]
    elif ci[0] > 0: key, reasons = "promising", [f"Excess return interval above zero ({ci[0]:.1%} to {ci[1]:.1%}), but not every bar for Verified is met."]
    else: key, reasons = "unproven", [f"Excess return interval {ci[0]:.1%} to {ci[1]:.1%} includes zero."]
    label, tone = VERDICTS[key]
    return {
        "ok": True, "engine": ENGINE_VERSION, "verdict": {"key": key, "label": label, "tone": tone}, "reasons": reasons, "flags": flags, "score": score,
        "meta": {"name": name, "from": str(s.index[0].date()), "to": str(s.index[-1].date()), "returns": n, "periodsPerYear": ppy, "trials": trials,
                 "holdoutStart": str(s.index[min(m, n - 1)].date()), "holdoutDeclared": bool(holdout_start), "live": live},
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
    if not st["dsr"] >= t["minDsr"]: failed.append(f"Deflated Sharpe below {t['minDsr']:.0%}")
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
