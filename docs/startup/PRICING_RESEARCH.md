# Pricing research

**Status:** hypotheses only. Compass is free and has no paying users. Nothing here may be presented as validated.
Charging money also requires: a business entity, payment processing, terms of service, a privacy policy, and a
securities-law review of the counsel (see [INITIAL_WEDGE.md](INITIAL_WEDGE.md#regulatory-note-not-legal-advice)).
The founder must approve before any of these are set up.

## Reference prices (published or reported, Dec 2026)

| Product | Entry paid price | Notes |
| --- | --- | --- |
| Composer | $32/month billed annually ($384/yr) | Backtesting is free; you pay for automation |
| Portfolio Visualizer | $360/yr (Basic), $660/yr (Pro) | Reported by third-party aggregators |
| QuantConnect | About $60/month (Researcher) | 2026 review; QuantConnect's own pages list other figures over time |
| TradingView | About $13–60/month for the common tiers | Third-party aggregators |
| TrendSpider | From about $82/month, or $648/yr | Stockbrokers.com review |
| Koyfin | From about $39/month | Prices vary by source |
| Alpaca data (cost to a user who wants full SIP) | $99/month | Most Compass users would use the free IEX plan |

## Hypotheses to test (quant-coder wedge)

| ID | Hypothesis | Label | How to test |
| --- | --- | --- | --- |
| P1 | The core evidence report and CLI stay free and open source; that is the distribution | Plausible | Coders expect free tools; QuantConnect and vectorbt have free tiers |
| P2 | Coders pay **about $10–15/month** for report history, comparison across iterations, factor-adjusted alpha and shareable reports | Unvalidated | After activation, show a real founding-member offer to retained users only (founder approval and legal checklist first) |
| P3 | Small teams pay **per seat** for shared report history and an audit trail of what was tried | Plausible | Interviews with 3–5 small teams once individuals retain |
| P4 | A paid "audit my strategy" concierge report ($25–50) sells before any subscription | Plausible | Offer to interviewees; deliver by hand first |

## Rules

- Do not show prices to users until the founder approves the offer and the legal checklist above is done.
- A compliment or a feature request is not willingness to pay. Only a completed payment counts as Confirmed.
- Log every pricing test in [EXPERIMENT_REGISTRY.md](EXPERIMENT_REGISTRY.md).
