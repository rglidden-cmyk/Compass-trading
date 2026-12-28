"""Whatever way a file writes its dates, the client reads the same days as the page (ui/tidy.js), or says that it can't."""
import numpy as np
import pandas as pd
import pytest

from compass_verify.__main__ import main, read

D = pd.bdate_range("2020-01-01", periods=300)
R = np.random.default_rng(3).normal(0.0006, 0.012, 300)
UNIX = (D - pd.Timestamp("1970-01-01")) // pd.Timedelta("1s")
STYLES = {
    "iso": D.strftime("%Y-%m-%d"), "month first": D.strftime("%m/%d/%Y"), "day first": D.strftime("%d/%m/%Y"), "dots": D.strftime("%d.%m.%Y"),
    "two digits": D.strftime("%m/%d/%y"), "two digits, day first": D.strftime("%d.%m.%y"), "names": D.strftime("%d-%b-%Y"), "compact": D.strftime("%Y%m%d"),
    "day first with a time": D.strftime("%d/%m/%Y 16:00"), "unix": UNIX, "unix with a time": UNIX + 52200, "milliseconds": UNIX * 1000,
    "excel days": UNIX // 86400 + 25569, "excel days with a time": UNIX / 86400 + 25569.625,
}


def check(path):
    got = read(path)[1]
    assert list(pd.DatetimeIndex(got.index).normalize()) == list(D)
    np.testing.assert_allclose(got, R)


@pytest.mark.parametrize("style", STYLES)
def test_date_styles(style, tmp_path):
    path = tmp_path / "x.csv"
    pd.DataFrame({"date": STYLES[style], "return": R}).to_csv(path, index=False)
    check(path)


def test_row_numbers_and_order(tmp_path):
    path, df = tmp_path / "x.csv", pd.DataFrame({"date": D, "return": R})
    for x in (df, df.rename_axis("index"), df.assign(date=STYLES["day first"]), df.assign(date=STYLES["excel days"])):
        x.to_csv(path); check(path)
    df[::-1].to_csv(path, index=False); check(path)
    with open(path) as text, open(path, "rb") as raw: check(text); check(raw)


def test_a_date_with_two_meanings_is_refused(tmp_path, capsys):
    path = tmp_path / "x.csv"
    pd.DataFrame({"date": D.strftime("%y-%m-%d"), "return": R}).to_csv(path, index=False)
    assert main([str(path)]) == 1
    assert "can mean more than one date" in capsys.readouterr().out


def test_a_cell_that_is_no_date_is_named(tmp_path, capsys):
    """It ended in a traceback about a DatetimeIndex; the page names the row."""
    path, iso = tmp_path / "x.csv", list(STYLES["iso"])
    for k, bad in ((42, "2020-02-31"), (7, "soon"), (0, "12"), (299, "")):
        pd.DataFrame({"date": iso[:k] + [bad] + iso[k + 1:], "return": R}).to_csv(path, index=False)
        assert main([str(path)]) == 1
        said = capsys.readouterr().out
        assert f"Data problem: Row {k + 2}: " in said and "is not a date" in said and f'"{bad}"' in said, said


def test_totals_and_summer_time(tmp_path):
    path = tmp_path / "x.csv"
    for style in STYLES:
        text = pd.DataFrame({"date": STYLES[style], "return": R}).to_csv(index=False)
        path.write_text(text + f"Average,{R.mean()}\nTotal,{R.sum()}\n"); check(path)
    # Midnight in New York, as yfinance writes it: the distance to UTC changes twice a year.
    york = D.tz_localize("America/New_York")
    df = pd.DataFrame({"Date": [str(d) for d in york], "return": R}); assert df.Date.str[-6:].nunique() == 2
    df.to_csv(path, index=False); check(path)
    df[::-1].to_csv(path, index=False); check(path)
