import numpy as np, pandas as pd
from compass_verify import verify, verify_batch, pbo, skill_score, deflated_sharpe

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
