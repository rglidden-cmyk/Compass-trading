import json, pathlib, shutil, subprocess
import numpy as np, pandas as pd, pytest
from compass_verify import verify, verify_batch, pbo, skill_score, deflated_sharpe
from compass_verify.core import _missing_periods, _unusual_absences

idx = pd.bdate_range("2012-01-02", periods=2520)
rng = np.random.default_rng(1)
bench = pd.Series(0.0003 + 0.011 * rng.standard_normal(len(idx)), index=idx)


def test_honest_edge_is_positive_and_deterministic():
    r = bench + pd.Series(0.0006 + 0.004 * np.random.default_rng(2).standard_normal(len(idx)), index=idx)
    a = verify(r, trials=3, holdout_start="2019-01-02", benchmark=bench)
    b = verify(r, trials=3, holdout_start="2019-01-02", benchmark=bench)
    assert a["verdict"]["key"] in ("verified", "promising"), a["reasons"]
    assert a["score"] == b["score"] and a["score"]["score"] >= 55


def test_look_ahead_is_a_data_problem():
    px = 0.0003 + 0.012 * np.random.default_rng(7).standard_normal(len(idx))
    rep = verify(pd.Series(np.abs(px) * 0.8, index=idx))
    assert rep["verdict"]["key"] == "data"
    assert rep["score"]["score"] <= 25


def test_best_of_many_noise_is_flagged():
    g = np.random.default_rng(3)
    V = pd.DataFrame(0.0002 + 0.01 * g.standard_normal((len(idx), 40)), index=idx)
    cut = int(len(idx) * 0.7)
    best = V.iloc[:cut].sum().idxmax()
    rep = verify(V[best], trials=40, benchmark=bench, variants=V.drop(columns=best))
    assert rep["verdict"]["key"] in ("overfit", "unproven", "under")
    assert rep["stats"]["pbo"] is not None and rep["stats"]["pbo"] > 0.3


def test_pbo_and_score_match_the_js_rules():
    g = np.random.default_rng(3)
    noise = 0.01 * g.standard_normal((1600, 12))
    assert pbo(noise) > 0.35
    edge = noise.copy(); edge[:, 0] += 0.003
    assert pbo(edge) < 0.1
    assert skill_score(1, 2, 1, 0, 10, 2, [])["score"] == 100
    assert skill_score(1, 2, 1, 0, 10, 2, [{"level": "critical"}])["score"] == 25
    assert 0 <= deflated_sharpe(g.standard_normal(500) * 0.01, 20) <= 1


def test_batch_ranks_and_screens():
    g = np.random.default_rng(5)
    df = pd.DataFrame({"good": bench + 0.0006 + 0.004 * g.standard_normal(len(idx)), "meh": 0.0001 + 0.012 * g.standard_normal(len(idx))}, index=idx)
    t = verify_batch(df, trials=2, benchmark=bench)
    assert list(t["strategy"])[0] == "good"
    assert set(t.columns) >= {"verdict", "score", "pass", "failed"}


def test_missing_returns_are_flagged_not_dropped_in_silence():
    r = pd.Series(0.0001 + 0.01 * np.random.default_rng(9).standard_normal(len(idx)), index=idx)
    hidden = r.copy(); hidden[r.iloc[1:-1].nsmallest(60).index] = np.nan
    rep = verify(hidden)
    assert rep["verdict"]["key"] == "data" and rep["reasons"][0].startswith("60 date(s)")
    few = r.copy(); few.iloc[100:103] = np.nan
    assert [f["level"] for f in verify(few)["flags"] if f["id"] == "blanks"] == ["warning"]
    late = r.copy(); late.iloc[:200] = np.nan
    assert not [f for f in verify(late)["flags"] if f["id"] == "blanks"]
    assert list(verify_batch(pd.DataFrame({"hidden": hidden, "whole": r}))["strategy"])[-1] == "hidden"
    assert verify(hidden, api_url="http://127.0.0.1:9")["verdict"]["key"] == "data" # refused before anything is sent


def test_blank_benchmark_dates_are_not_read_as_flat():
    r = pd.Series(0.0004 + 0.01 * np.random.default_rng(11).standard_normal(len(idx)), index=idx)
    holes = bench.copy(); holes.iloc[100:160] = np.nan
    rep = verify(r, benchmark=holes)
    assert rep["verdict"]["key"] == "data" and rep["reasons"][0].startswith("60 date(s)")


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
def test_absent_weekdays_are_explained_the_same_way_as_in_javascript():
    cases = []
    for k in range(30):
        g = np.random.default_rng(300 + k)
        d = pd.bdate_range("2011-01-03", periods=int(g.integers(100, 1500))) + pd.Timedelta(weeks=int(g.integers(0, 200)))
        keep = g.random(len(d)) > [0.02, 0.1, 0.4][k % 3]
        keep &= ~((d.day == 29) & (d.month == 2)) & ~((d.month == 1) & (d.day < 4))
        cases.append(d[keep])
    engine = pathlib.Path(__file__).resolve().parents[3] / "verify.js"
    js = ("import {missingPeriods} from %s;let t='';process.stdin.on('data',(d)=>{t+=d}).on('end',()=>"
          "console.log(JSON.stringify(JSON.parse(t).map((d)=>missingPeriods(d,'daily').unusual))))") % json.dumps(engine.as_uri())
    body = [[str(x.date()) for x in d] for d in cases]
    theirs = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(body), capture_output=True, text=True, check=True).stdout)
    for d, share in zip(cases, theirs):
        expected = _missing_periods(d, "daily") + sum(1 for x in d if x.weekday() < 5)
        assert _unusual_absences(d) == round(share * expected)


def test_duplicated_dates_are_refused():
    r = pd.Series(0.01 * np.random.default_rng(12).standard_normal(100), index=idx[:100])
    for bad in (pd.concat([r, r.iloc[:1]]), r.iloc[::-1]):
        rep = verify(bad)
        assert not rep["ok"] and rep["reasons"][0].startswith("Dates must increase")


@pytest.mark.skipif(shutil.which("node") is None, reason="needs node")
def test_same_verdict_score_flags_and_steps_as_the_javascript_engine():
    cases = []
    for k in range(12):
        g = np.random.default_rng(100 + k)
        freq, ppy, n = [("B", 252, 900), ("W-FRI", 52, 300), ("MS", 12, 120)][k % 3]
        d = pd.date_range("2012-01-02", periods=n, freq=freq)
        r = [0, 1, 2, 6][k % 4] * 0.15 / ppy + 0.15 / ppy ** 0.5 * g.standard_normal(n)
        b = 0.05 / ppy + 0.15 / ppy ** 0.5 * g.standard_normal(n) * (100 if k == 7 else 1)
        keep = np.ones(n, bool)
        if k % 5 == 3: keep[g.choice(np.arange(1, n - 1), n // 20, replace=False)] = False
        cases.append((pd.Series(r[keep], index=d[keep]), pd.Series(b[keep], index=d[keep]), [1, 5, 40][k % 3]))
    for k in range(4): # holidays, and the worst days deleted
        g = np.random.default_rng(200 + k)
        d = pd.bdate_range("2012-01-02", periods=1300)
        d = d[~(((d.month == 7) & (d.day == 4)) | ((d.month == 12) & (d.day == 25)) | ((d.month == 11) & (d.weekday == 3) & (d.day > 21) & (d.day < 29)))]
        r = 0.01 * g.standard_normal(len(d))
        keep = r > np.quantile(r, [0, 0.036, 0.055, 0.08][k])
        cases.append((pd.Series(r[keep], index=d[keep]), pd.Series(0.01 * g.standard_normal(len(d))[keep], index=d[keep]), 1))
    for k in range(8): # months that are nearly all gains, around the 80% and 90% limits
        g = np.random.default_rng(400 + k)
        d = pd.date_range("2012-01-01", periods=72, freq="MS")
        r = g.standard_normal(72)
        r = np.where(g.random(72) < [0, 0.6][k % 2], np.abs(r), r + [0.9, 1.2, 0.3, 0.7][k // 2]) * 0.01
        cases.append((pd.Series(r, index=d), pd.Series(0.01 * g.standard_normal(72), index=d), 1))
    for k in range(4): # seven days a week, with days deleted
        g = np.random.default_rng(300 + k)
        d = pd.date_range("2021-01-01", periods=900); r = 0.0008 + 0.02 * g.standard_normal(900)
        keep = r > np.quantile(r, [0, 0.005, 0.03, 0.2][k])
        cases.append((pd.Series(r[keep], index=d[keep]), pd.Series(0.02 * g.standard_normal(900)[keep], index=d[keep]), 1))
    for k in range(10): # the benchmark itself, more or less of it, and more of it with a little or a lot added
        g = np.random.default_rng(500 + k); d = pd.bdate_range("2012-01-02", periods=1800); b = 0.0006 + 0.009 * g.standard_normal(1800)
        cases.append((pd.Series([1, 2, 0.5, 3, 1.5][k % 5] * b + (0 if k < 5 else [0, 0.0001, 0.0006][k % 3] + 0.004 * g.standard_normal(1800)), index=d), pd.Series(b, index=d), 1))
    for k in range(12): # close followers, copies rounded as a file rounds them, and losses after many tries
        g = np.random.default_rng(600 + k); d = pd.bdate_range("2012-01-02", periods=1500); b = 0.0006 + 0.009 * g.standard_normal(1500); m = [1, 2, 0.7][k % 3]
        r = m * b + 0.0005 * g.standard_normal(1500) if k < 3 else np.round(m * b, 4 + 2 * (k % 2)) if k < 7 else [-0.0006, 0.0014][k % 2] * (np.arange(1500) < 1050) - 0.0004 + 0.008 * g.standard_normal(1500)
        cases.append((pd.Series(r, index=d), pd.Series(np.round(b, 6), index=d), 1 if k < 7 else 60))
    cases += [(r, None, t) for r, _, t in cases[::3]] # and without a benchmark, where the words differ
    engine = pathlib.Path(__file__).resolve().parents[3] / "verify.js"
    js = ("import {verify} from %s;let t='';process.stdin.on('data',(d)=>{t+=d}).on('end',()=>"
          "console.log(JSON.stringify(JSON.parse(t).map((c)=>verify(c,{trials:c.trials})))))") % json.dumps(engine.as_uri())
    body = [{"dates": [str(x.date()) for x in r.index], "returns": r.tolist(), "benchmark": None if b is None else b.tolist(), "trials": t} for r, b, t in cases]
    out = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(body), capture_output=True, text=True, check=True).stdout)
    for (r, b, t), theirs in zip(cases, out):
        mine = verify(r, trials=t, benchmark=b)
        assert mine["verdict"]["key"] == theirs["verdict"]["key"]
        assert mine["score"]["score"] == theirs["score"]["score"]
        assert [(f["id"], f["level"], f["text"]) for f in mine["flags"]] == [(f["id"], f["level"], f["text"]) for f in theirs["flags"]]
        assert mine["steps"] == theirs["steps"] and mine["reasons"] == theirs["reasons"]


def test_a_fade_alone_needs_a_year_of_unseen_results():
    from compass_verify.core import why_text
    say = lambda key, years: why_text(key, [], False, True, 1, 0.7, None, True, 2.0, 0.1, 50, years, 0.01, {"lo": -0.1, "hi": 0.2}, None)[-1]
    assert "fell from 2.00 before tuning stopped to 0.10 after" in say("unproven", 0.4) and "too short to tell" in say("unproven", 0.4)
    assert "simulations, up to about 1 in 6 fell" in say("overfit", 1.5)


def test_a_few_bad_days_are_not_called_overfitting():
    rng = np.random.default_rng(3); x = rng.normal(0, 1, 760); x = (x - x[:754].mean()) / x[:754].std()
    r = 0.0012 + 0.01 * x; r[754:] = -0.004 + 0.001 * np.arange(6)
    s = pd.Series(r, index=pd.bdate_range("2021-01-04", periods=760))
    few = verify(s, holdout_start=str(s.index[754].date()))
    assert few["verdict"]["key"] == "unproven" and "too short to tell" in few["reasons"][1]
    r[300:] = -0.0002 + 0.01 * (x[300:] - x[300:].mean())
    assert verify(pd.Series(r, index=s.index), holdout_start=str(s.index[300].date()))["verdict"]["key"] == "overfit"


def test_a_record_that_lost_money_says_so_first():
    s = pd.Series(np.random.default_rng(5).normal(0, 0.01, 260), index=pd.bdate_range("2022-01-03", periods=260)); s -= s.mean() + 0.0004
    mine = verify(s); assert mine["verdict"]["key"] == "unproven"
    assert mine["reasons"][0].startswith("It lost ") and [x["id"] for x in mine["steps"]][0] == "when" and "track" not in [x["id"] for x in mine["steps"]]
