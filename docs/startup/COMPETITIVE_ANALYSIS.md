# Competitive analysis

Covers the directive's `COMPETITIVE_ALTERNATIVES`. Desk research, December 2026; features from public product pages
and reviews, not hands-on testing of every product. Re-check before relying on any single cell.

## The real alternatives for the wedge customer

The strongest competitor is not a product. It is **doing nothing** (trusting a backtest they saw online) or **a
spreadsheet**. Any Compass pitch has to beat "I'll just try it with a small amount of money".

| Alternative | What they get | Price (as published / reported) | Weakness for "is my rule real?" |
| --- | --- | --- | --- |
| Nothing / trust a YouTube or Reddit backtest | Free, instant | $0 | No costs, cherry-picked periods, no out-of-sample test |
| Spreadsheet | Full control | $0 | Slow, error-prone, look-ahead mistakes are easy, no statistics |
| TradingView strategy tester | Huge community, Pine scripts, charts | Free tier; paid tiers about $13–200/month (third-party aggregators) | Single-asset, in-sample by default; no overfitting or multiple-testing adjustment |
| Portfolio Visualizer | Asset-allocation and factor backtests, Monte Carlo | Basic $360/yr, Pro $660/yr (reported) | Portfolio-focused; limited rule logic; statistical honesty depends on the user |
| Composer (SoFi) | No-code "symphonies", AI builder, auto-trading | Backtesting free; Trading Pass $32/month billed annually (https://www.composer.trade/pricing) | Built to get you trading; backtests are in-sample curves |
| Open-source statistics (code it yourself) | PSR/DSR and bootstrap functions exist in Python libraries and papers | $0 | Pieces, not a verdict: the coder must handle the holdout, trial count, Reality Check, year robustness and interpretation |
| QuantConnect | Code-first research and live trading, deep data | Free tier; Researcher about $60/month (https://www.newtrading.io/?p=13451) | Requires Python/C#; steep learning curve |
| TrendSpider | Automated technical analysis, strategy lab, bots | From about $82/month (https://www.stockbrokers.com/review/tools/trendspider) | Expensive; technical-analysis focus |
| Koyfin | Fundamentals, dashboards, charts | Free; paid from about $39/month (reported) | Research terminal, not a rule tester |

## Feature matrix (wedge-relevant features only)

✓ = has it, ~ = partly, ✗ = no, ? = not verified.

| Capability | Compass | TradingView | Portfolio Visualizer | Composer | QuantConnect |
| --- | --- | --- | --- | --- | --- |
| No code needed | ✓ | ~ (Pine) | ✓ | ✓ | ✗ |
| Next-bar fills and costs by default | ✓ | ~ (configurable) | ? | ? | ✓ |
| Buy-and-hold on same dates and costs | ✓ | ✓ | ✓ | ✓ | ~ |
| Locked out-of-sample window / walk-forward optimizer | ✓ | ✗ | ✗ | ✗ | ~ (user-built) |
| Deflated / probabilistic Sharpe, multiple-testing check | ✓ | ✗ | ✗ | ✗ | ~ (user-built) |
| Plain-English evidence verdict with reasons | ✓ | ✗ | ✗ | ✗ | ✗ |
| Portfolio backtests with risk parity / min variance | ✓ | ✗ | ✓ | ~ | ✓ |
| Reproducible experiment log | ✓ (browser) | ✗ | ✗ | ~ | ✓ |
| Live trading / automation | ✗ (by design) | ~ (brokers) | ✗ | ✓ | ✓ |
| Real-time licensed data for all users | ✗ (needs keys) | ✓ | n/a | ✓ | ✓ |
| Community and sharing | ✗ | ✓ | ~ | ✓ | ✓ |
| Years of history, delisted names | ✗ (Alpaca since 2016, today's listings) | ✓ | ✓ | ? | ✓ |

For the decided wedge (quant coders), the key alternative is the "code it yourself" row: Compass must be faster to
a complete, trustworthy answer than writing the checks, and must accept returns from any tool.

## Where Compass can win

1. **Honesty as the product.** Nobody in the no-code tier leads with "here is why your backtest is probably luck".
2. **Plain English.** The verdict and reasons are written for a non-quant.
3. **Low cost to serve.** Static app, computation in the browser's worker; no per-user servers.

## Where Compass loses today

1. **Data depth and rights.** Fewer years, survivorship bias, and a licensing question for hosted real data.
2. **No community or sharing.** Rule-testers learn from each other; Compass has no shareable result yet.
3. **No brand or distribution.** Zero users, no audience.
4. **No automation.** Deliberate (Compass never places real orders), but Composer users will see it as missing.

## Defensibility (honest view)

Statistics can be copied. Durable advantages would have to come from: a trusted reputation for honest verdicts, a
public library of tested rules with their verdicts (content and SEO), and the experiment history users accumulate.
None exists yet.

## Competitor profiles (YC master prompt, Part VIII)

Prices are list prices reported in December 2026; verify before quoting. "Complaints" are themes from reviews and
forums, not Compass user research (there is none yet).

| Product | Target customer | Main use case | Pricing | Strengths | Weaknesses / complaints | Missing workflow Compass targets |
| --- | --- | --- | --- | --- | --- | --- |
| Bloomberg Terminal | Institutional professionals | Real-time data, news, analytics, messaging | About $31,980/yr for a single terminal, $28,320/yr each for two or more, on two-year contracts (https://privateequitylist.com/intelligence/bloomberg-terminal-cost) | Unmatched data breadth, fixed income, messaging network | Cost; steep learning curve; overkill for individuals | Not built for an individual validating their own backtest |
| TradingView | Retail traders, chartists | Charts, Pine scripts, social ideas | Free tier; paid tiers roughly $13–200/month (aggregators) | Charts, community, broker links | Strategy tester is in-sample by default; no overfitting adjustment | Honest out-of-sample verdict with trial correction |
| Koyfin | Advisors, self-directed researchers | Fundamentals, dashboards, charts | Free; paid from roughly $39/month (reported) | Clean fundamentals and dashboards | Not a backtester | Strategy validation |
| Finviz | Retail screeners | Screening, heat maps, quick research | Free; Elite $39.50/month or $299.50/year (https://finviz.com/api-and-exports) | Fast, simple screener; Elite adds real-time data and backtests | Backtesting basic; screen-and-refresh workflow | Statistical evidence for a strategy |
| Portfolio Visualizer | Allocation researchers | Asset-allocation backtests, Monte Carlo | $360/yr Basic, $660/yr Pro (reported) | Allocation analytics | Limited rule logic | Validation of arbitrary returns from any tool |
| QuantConnect | Quant coders | Code-first research and live trading | Free tier; Researcher about $60/month (2026 review) | Data depth, engine, community | Validation statistics are left to the user to build | Ready-made, plain-English evidence report on any returns |
