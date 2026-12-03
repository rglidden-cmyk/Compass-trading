"""Compass Verify for Python: check whether a trading strategy's edge is real.

    from compass_verify import verify, verify_batch
    report = verify(df["returns"], trials=12, holdout_start="2024-01-02")
    print(report["verdict"]["label"], report["score"]["score"])

Runs locally with numpy and pandas (the same formulas as the Compass engine, see FORMULAS.md), or calls a Compass
server's /api/verify when ``api_url`` (or COMPASS_VERIFY_URL) is set, which also returns the full report and a signed
badge token. Nothing here places trades. Past results do not predict future results; research use only.
"""
from .core import verify, verify_batch, screen, skill_score, data_flags, pbo, deflated_sharpe, psr, DEFAULT_THRESHOLDS

__all__ = ["verify", "verify_batch", "screen", "skill_score", "data_flags", "pbo", "deflated_sharpe", "psr", "DEFAULT_THRESHOLDS"]
__version__ = "0.1.0"
