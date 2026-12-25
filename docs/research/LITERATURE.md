# Research behind Compass

This list covers the papers that shape the algorithm and the checker. Each entry says what Compass does with it.
**Used** means the frozen champion uses it. **Option** means it is built into the engine, off in the champion, and
running as a challenger in the forward paper record, which alone decides whether it earns a place
([RESEARCH_PROTOCOL.md](../RESEARCH_PROTOCOL.md)). **Not used** gives the reason.

This is a curated list of well-known, widely replicated work. It is not a list of 200 papers. A long list of findings that each
looked good once is exactly the multiple-testing problem Compass exists to catch: most published anomalies shrink or
vanish out of sample (McLean & Pontiff 2016; Hou, Xue & Zhang 2020). Every new idea goes in as an option that is chosen on
training data only, and every option tried is counted in `research/trials.json`.

## Trend and momentum (the signal)
| Paper | What it found | In Compass |
|---|---|---|
| Moskowitz, Ooi & Pedersen (2012), *Time Series Momentum*, JFE | An asset's own past 12-month return predicts its next month, across 58 futures | **Used**: core of `quant.js` / `quant31.js` |
| Hurst, Ooi & Pedersen (2017), *A Century of Evidence on Trend-Following Investing*, JPM | Trend worked in each decade since 1880, best in large bear markets | **Used**: long-history design, and the worst-months check in `npm run portfolio` |
| Baltas & Kosowski (2013/2020), trend-following and volatility estimation | Better volatility estimates and multi-speed signals improve trend portfolios | **Used**: multi-speed rules, vol scaling |
| Baz, Granger, Harvey, Le Roux & Rattray (2015), *Dissecting Investment Strategies in the Cross Section and Time Series* | Trend, carry and value, defined consistently across asset classes | **Used**: forecast scaling and blending |
| Jegadeesh & Titman (1993), *Returns to Buying Winners and Selling Losers*, JF | Cross-sectional 3–12 month momentum in stocks | **Option**: 12-1 month ranking in the tilt |
| Asness, Moskowitz & Pedersen (2013), *Value and Momentum Everywhere*, JF | Cross-sectional momentum works across asset classes | **Option**: `xsTilt` in `portfolio-trend.js` |
| Daniel & Moskowitz (2016), *Momentum Crashes*, JFE | Momentum crashes after market rebounds, when volatility is high | **Used**: reason for the risk overlay |
| Barroso & Santa-Clara (2015), *Momentum Has Its Moments*, JFE | Scaling momentum by its own volatility roughly halves the crashes | **Used**: risk overlay |
| Levine & Pedersen (2016), *Which Trend Is Your Friend?*, FAJ | Moving-average crossovers and time-series momentum are near-equivalent filters | **Used**: why near-identical rules share their weight (the rule weights account for how alike the rules are) instead of each counting in full |

## Risk and portfolio construction
| Paper | What it found | In Compass |
|---|---|---|
| Moreira & Muir (2017), *Volatility-Managed Portfolios*, JF | Cutting exposure when volatility is high raises Sharpe for many factors | **Used**: risk overlay |
| Harvey, Hoyle, Korgaonkar, Rattray, Sargaison & Van Hemert (2018), *The Impact of Volatility Targeting*, JPM | Vol targeting reliably reduces tail risk; Sharpe gains mainly in risk assets | **Used**: portfolio vol target |
| DeMiguel, Garlappi & Uppal (2009), *Optimal Versus Naive Diversification*, RFS | 1/N beats most optimisers out of sample | **Used**: equal weight within clusters; equal weight is a benchmark |
| Ledoit & Wolf (2004), *Honey, I Shrunk the Sample Covariance Matrix*, JPM; Schäfer & Strimmer (2005) | Shrinking the sample covariance improves out-of-sample risk | **Used**: correlation shrinkage for the IDM |
| López de Prado (2016), *Building Diversified Portfolios that Outperform Out of Sample*, JPM (HRP) | Hierarchical clustering allocation avoids matrix inversion | **Not used**: later out-of-sample comparisons are mixed; Compass uses a simpler cluster split |
| Carver (2015), *Systematic Trading* (book) | Forecast scaling, diversification multipliers, buffering | **Used**: IDM, FDM, buffer |
| Gârleanu & Pedersen (2013), *Dynamic Trading with Predictable Returns and Transaction Costs*, JF | Trade partly toward the target to save costs | **Used**: the no-trade buffer in every book, and half-way trading in the `partial-trade` challenger (A-004) |
| Frazzini, Israel & Moskowitz (2018), *Trading Costs*, working paper | Realistic institutional costs are lower than retail, but not zero | **Used**: 5 bps per side default, cost table in reports |
| Hoffstein, Faber & Braun (2020), *Rebalance Timing Luck: The (Dumb) Luck of Smart Beta*, Newfound Research | For strategies rebalanced on fixed dates, the arbitrary choice of day moves results as much as a change of method; splitting capital across rebalance days (tranching) removes it | **Option**: `tranches` in `portfolio-trend.js`, challenger `tranched`; measured in experiment A-001 |

| Kalman (1960); Benhamou (2016), *Trend without hiccups: a Kalman filter approach* | State-space estimate of trend that separates drift from noise | **Option**: Kalman trend signal, paper challenger |
| Maillard, Roncalli & Teïletche (2010), *The Properties of Equally Weighted Risk Contribution Portfolios*, JPM | Weights where every asset adds equal risk; sits between 1/N and minimum variance | **Option**: `weighting: 'erc'`, paper challenger |
| Rockafellar & Uryasev (2000), *Optimization of Conditional Value-at-Risk*, J. Risk | Expected shortfall as a coherent tail-risk measure | **Option**: ES overlay, paper challenger |

| Koijen, Moskowitz, Pedersen & Vrugt (2018), *Carry*, JFE; Research Affiliates (2026), *Should Trend Follow Carry?* | Carry predicts returns across asset classes; trend works better when carry agrees, but one filter does not fit every asset | **Option**: carry filter for income funds, paper challenger |

| Goulding, Harvey & Mazzoleni (2023), *Momentum Turning Points*; Zakamulin (2026), regime-dependent allocation (Alpha Architect) | Four momentum states from slow and fast returns; Sharpe-optimal exposure per state beat standard rules out of sample | **Option**: regime sizing, paper challenger |

## Was it luck? (the checker)
| Paper | What it found | In Compass |
|---|---|---|
| Bailey & López de Prado (2014), *The Deflated Sharpe Ratio*, JPM | Correct a Sharpe ratio for how many versions were tried | **Used**: `validate.js` |
| Bailey & López de Prado (2012), *The Sharpe Ratio Efficient Frontier*, J. Risk | Probabilistic Sharpe ratio and minimum track record length, with skew and fat tails | **Used**: PSR and MinTRL |
| Bailey, Borwein, López de Prado & Zhu (2017), *The Probability of Backtest Overfitting*, J. Comp. Finance | CSCV estimate of how often the best in-sample variant underperforms | **Used**: PBO |
| Bailey, Borwein, López de Prado & Zhu (2014), *Pseudo-Mathematics and Financial Charlatanism*, Notices AMS | Minimum backtest length for a given number of trials | **Used**: MinBTL |
| White (2000), *A Reality Check for Data Snooping*, Econometrica | Bootstrap test of the best of many rules | **Used**: Reality Check |
| Hansen (2005), *A Test for Superior Predictive Ability*, JBES | More powerful version of White's test | **Used**: SPA p-value in reports |
| Harvey, Liu & Zhu (2016), *…and the Cross-Section of Expected Returns*, RFS | With hundreds of factors tested, a t-statistic above 3 is needed | **Used**: strict thresholds and trial counts |
| Harvey & Liu (2015), *Backtesting*, JPM | Haircut a Sharpe ratio for the number of tests | **Used**: "Sharpe as reported → after correcting for tries" |
| Holm (1979), *A Simple Sequentially Rejective Multiple Test Procedure*, Scand. J. Statistics | Family-wise error control | **Used**: Quant League; the yearly promotion review (`promotion.js`) across all challengers |
| Politis & Romano (1994), *The Stationary Bootstrap*, JASA | Bootstrap that keeps time dependence | **Used**: block bootstrap, including the paired Sharpe test in the promotion review |
| Lo (2002), *The Statistics of Sharpe Ratios*, FAJ | Sharpe standard errors with serial correlation | **Used**: Sharpe confidence intervals |
| McLean & Pontiff (2016), *Does Academic Research Destroy Stock Return Predictability?*, JF | Anomaly returns fall about a third after publication | **Used**: why options must earn their place |
| Hou, Xue & Zhang (2020), *Replicating Anomalies*, RFS | Most of 452 anomalies fail to replicate with careful methods | **Used**: same |

## Ideas not used, and why
- **Quantum computing for portfolios** (annealing, QAOA, tensor networks, quantum machine learning): no published result
  read here shows a better trading decision than ordinary computers make. The survey, and which sources were read only as
  summaries, is in [EXPERIMENTS.md](EXPERIMENTS.md). The two ideas that could be tested here, eigenrisk parity (Benichou et al.
  2017, with the eigenvalue cleaning of Laloux et al. 1999) and binary fund selection, were tried once and dropped
  (A-010, A-011).
- **Short-horizon (days to weeks) trend:** recent studies report it has weakened as markets changed, while medium-term
  horizons hold up better (arXiv 2510.23150, 2025). Compass keeps its medium and slow speeds.
- **Machine-learning return forecasts** (Gu, Kelly & Xiu 2020, RFS): promising on thousands of stocks, but there is too little
  data for 25 ETFs to train them without overfitting.
- **Carry and value:** they need futures curves, yields or fundamentals that Compass does not have yet. They are the next
  data to add once a provider is chosen.
