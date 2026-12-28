"""Numbers as people write them are read as the page reads them (numberReader in ui/tidy.js)."""
import numpy as np
import pandas as pd
import pytest

from compass_verify.__main__ import main, read

N = 300
D = pd.bdate_range("2020-01-02", periods=N)
R = np.round(np.random.default_rng(3).normal(0.0006, 0.009, N), 6)
E = np.round(1e5 * np.cumprod(1 + R), 2)


def german(x, n):
    return f"{x:,.{n}f}".replace(",", "_").replace(".", ",").replace("_", ".")


STYLES = {
    "percent signs": (",", [f"{r * 100:.4f}%" for r in R]), "german": (";", [german(r, 6) for r in R]), "german percents": (";", [german(r * 100, 4) + " %" for r in R]),
    "brackets": (",", [f"{r}" if r >= 0 else f"({-r})" for r in R]), "long minus": (",", [str(r).replace("-", "\u2212") for r in R]),
}
BALANCES = {"dollars": (",", [f"${e:,.2f}" for e in E]), "thousands": (",", [f"{e:,.2f}" for e in E]), "german": (";", [german(e, 2) for e in E])}


def save(tmp_path, sep, **columns):
    path = tmp_path / "x.csv"; pd.DataFrame({"date": D.strftime("%Y-%m-%d"), **columns}).to_csv(path, index=False, sep=sep); return path


@pytest.mark.parametrize("style", STYLES)
def test_returns(style, tmp_path):
    sep, cells = STYLES[style]
    np.testing.assert_allclose(read(save(tmp_path, sep, result=cells))[1], R, atol=1e-6)


@pytest.mark.parametrize("style", BALANCES)
def test_balances(style, tmp_path):
    sep, cells = BALANCES[style]
    np.testing.assert_allclose(read(save(tmp_path, sep, equity=cells))[1], R[1:], atol=1e-6)


def test_a_percent_sign_gives_the_same_verdict_and_says_so(tmp_path, capsys):
    said = []
    for cells in (R, STYLES["percent signs"][1]):
        assert main([str(save(tmp_path, ",", result=cells))]) == 0; said.append(capsys.readouterr())
    assert said[0].out == said[1].out and '"result" was read as percents.' in said[1].err


def test_a_heading_and_a_sign_count_once(tmp_path):
    np.testing.assert_allclose(read(save(tmp_path, ",", **{"result %": STYLES["percent signs"][1]}))[1], R, atol=1e-6)


def test_words_and_blanks(tmp_path, capsys):
    got = read(save(tmp_path, ",", result=R, benchmark=["-"] * 5 + [f"{r / 2}" for r in R[5:]], note=["ok"] * N))
    np.testing.assert_allclose(got[1].dropna(), R[5:]); assert got[3] is None and "no numbers in them): note" in capsys.readouterr().err
    with pytest.raises(ValueError, match="not numbers"): read(save(tmp_path, ",", result=["oops", *map(str, R[1:])]))
