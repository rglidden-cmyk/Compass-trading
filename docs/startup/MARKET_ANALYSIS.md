# Market analysis and market size

Desk research, December 2026. Every number has a source or is marked as an assumption. Prices and user counts on
third-party sites change often; re-check before using them in a pitch. This file is the authoritative source for
market size (the directive's `docs/business/MARKET_SIZE.md` lives here).

## The market Compass is actually in

Not "financial markets" and not "the terminal market". The relevant market is **software that individual investors
pay for to research and test investment rules**: backtesters, screeners with strategy testers, portfolio analysis
tools. Comparable products: Portfolio Visualizer, Composer, QuantConnect (individual tiers), TradingView's paid
tiers (partly), TrendSpider, Koyfin (individual tiers).

## Facts we can lean on

| Fact | Source |
| --- | --- |
| 33% of US investors had self-directed accounts in 2025, up from 19% in 2018; self-directed accounts held 24% of assets | Broadridge, reported by Finance Magnates (Feb 2026): https://www.financemagnates.com/forex/why-isnt-self-directed-the-same-as-active-and-how-is-retail-autonomy-reshaping-brokers/amp/ |
| Retail investors are roughly 20–25% of daily US equity volume (JPMorgan estimate) | Same article |
| QuantConnect: about 483,000 registered users and 50,000 monthly active users (early 2026); its own site claims a community of 525,200 and 50,000 monthly users | https://www.newtrading.io/?p=13451 and https://www.quantconnect.com/splash |
| Composer (now part of SoFi): free build-and-backtest; $32/month (billed annually) Trading Pass for automation | https://www.composer.trade/pricing |
| Alpaca market data: Free plan (IEX feed, history since 2016) and Algo Trader Plus at $99/month | https://docs.alpaca.markets/docs/market-data |

## Bottom-up size (assumptions are explicit)

These are ranges with labelled assumptions, not forecasts.

**TAM: US individuals who pay for investment research or backtesting software.**
- Assumption T1 (Unvalidated): 1–3 million US individuals pay for some investing research tool (charting,
  screening, backtesting, portfolio analysis). Reasoning: TradingView alone claims ~100 million users worldwide with a
  small paying share; QuantConnect has ~50k monthly active users globally. No direct count was found.
- Assumption T2 (Supported by competitor prices): average spend $150–400/year.
- **TAM ≈ $150M – $1.2B per year.**

**SAM: of those, people who test rules (backtest or portfolio-test) at least occasionally, in US stocks/ETFs,
without writing code.**
- Assumption S1 (Unvalidated): 10–25% of T1 → 100k – 750k people.
- Assumption S2: Compass price $10–20/month → $120–240/year.
- **SAM ≈ $12M – $180M per year.**

**SOM (3 years): what a small team could plausibly win.**
- Assumption O1 (Unvalidated): 0.5–1% of SAM people become paying users → 500 – 7,500 payers.
- **SOM ≈ $60k – $1.8M ARR.**

What this means: rule-testing for individuals is a **real but modest** market. It is a good wedge (cheap to reach,
Compass already fits) but not, on its own, a venture-scale outcome. The venture case depends on expanding to small
research teams (segment C) and adjacent workflows once the evidence engine is trusted. Say this plainly to investors.

## Size for the decided wedge (independent quant coders)

- Assumption Q1 (Supported by evidence for one platform): QuantConnect alone has ~50,000 monthly active users
  worldwide; adding Python-library users (Backtrader, vectorbt, Zipline) plausibly gives **100k–300k active
  individual quant coders worldwide** (Unvalidated; no direct count found).
- Assumption Q2 (Unvalidated): 3–10% would pay $10–15/month for history, comparison and factor analysis.
- **SAM ≈ 3k–30k payers → $0.4M–$5M per year; SOM (3 years) ≈ 500–3,000 payers → $60k–$540k ARR.**
- Smaller than the rule-tester estimate, but with no data-licensing cost. The venture case rests on the team
  expansion (shared report history and audit trails for small funds and research groups).

## Data licensing

The single biggest constraint on a public launch.

- **Alpaca:** the market data API is licensed to the account holder. Alpaca's public terms restrict redistributing
  data to others for commercial use without written consent (summarised in third-party legal research of Alpaca's
  Terms and Conditions PDF, https://files.alpaca.markets/disclosures/library/TermsAndConditions.pdf; we have not
  obtained a written opinion). **Status: Researching.** Until resolved, a hosted Compass that shows Alpaca prices to
  visitors who don't have their own Alpaca account is a licensing risk.
- **Options:** (1) bring-your-own-key: each user connects their own free Alpaca account, so they are the licensee;
  (2) self-hosted: users run Compass with their own keys (already supported, see SETUP.md); (3) buy a redistribution
  licence or an end-of-day data feed licensed for display. Option 1 fits the wedge and costs nothing. Ask Alpaca in
  writing before launch.
- **SEC EDGAR:** US government data, free to use; requires a contact User-Agent and fair-access rate limits.
- **FRED:** free API with key; FRED's terms note that some series are third-party copyrighted. Check per series
  before displaying publicly.
- **Anthropic (ASK):** paid per token; capped per visitor and per day in code.
- **Demo data:** generated, labelled DEMO everywhere; never presented as market evidence.

## Hosting constraint

Vercel's Hobby plan is free but limited to non-commercial, personal use (https://vercel.com/docs/plans/hobby). A
free private beta for testing is fine; anything sold, or a company's public product, belongs on Pro ($20 per member
per month, https://vercel.com/pricing) or another host. Compass runs on any Node 22 host.
