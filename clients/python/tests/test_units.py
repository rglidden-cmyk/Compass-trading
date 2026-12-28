"""Basis points and log returns are read by their column's name, as on the page (validate.js)."""
import numpy as np
import pandas as pd
import pytest

from compass_verify.__main__ import read

R = np.random.default_rng(3).normal(0.0006, 0.012, 200)
LOG = np.log1p(R)
CASES = [
    {"return (bps)": R * 1e4}, {"Basis points": R * 1e4}, {"log return": LOG}, {"Log returns (%)": LOG * 100}, {"returns (log)": LOG},
    {"cumulative log return": LOG.cumsum()}, {"return (bps)": R * 1e4, "return": R}, {"log_return": LOG, "return": R},
    {"cumulative return (bps)": (np.cumprod(1 + R) - 1) * 1e4}, {"backlog return": R},
]


@pytest.mark.parametrize("cols", CASES, ids=lambda c: ",".join(c))
def test_units_give_the_same_returns(cols, tmp_path):
    path = tmp_path / "x.csv"
    pd.DataFrame(cols, index=pd.bdate_range("2020-01-01", periods=len(R), name="date")).to_csv(path)
    _, got, _, versions, _ = read(path)
    np.testing.assert_allclose(got, R[-len(got):], atol=1e-9)
    assert len(got) >= len(R) - 1 and versions is None
