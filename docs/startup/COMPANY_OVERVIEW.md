# Company overview

**Compass** is an open-source (MIT) research console that tells you whether a backtest is a real edge. It is a free beta with
**no users, no revenue and no external funding** as of December 2026.

- **What it is:** a browser app (Node 22, no build step) with charts, a 21-strategy backtesting lab, a portfolio
  backtester, a statistical evidence engine (out-of-sample windows, probabilistic and deflated Sharpe, bootstrap
  confidence, Reality Check) that also runs on returns from any backtester (EVID panel and CLI), a quant "counsel" view, paper trading, and a reproducible research log.
- **What it is not:** a broker, an adviser or a signal service. Compass never places real orders. Results on demo
  data are labelled simulated and are not evidence.
- **Focus (decided 1 Dec 2026):** independent quant coders who want an honest second opinion on their own backtests:
  upload daily returns, get a verdict that accounts for the holdout, uncertainty and how many versions were tried
  ([INITIAL_WEDGE.md](INITIAL_WEDGE.md)).
- **Team:** one founder (GitHub: rglidden-cmyk), building with AI assistance.
- **Stage:** pre-launch beta. The engine is tested (unit tests and browser suites on every change) but has not yet been run on
  real market data.
- **Code:** https://github.com/rglidden-cmyk/Compass-trading

Where to read more: strategy in [COMPANY_STRATEGY.md](COMPANY_STRATEGY.md), the product today in
[PRODUCT_AUDIT.md](PRODUCT_AUDIT.md), the plan in [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md).
