# Initial wedge (recommendation, awaiting founder decision)

**Decision owner:** the founder. **Status:** Proposed. Nothing here is validated by customers yet; there have been
zero interviews and zero users. The recommendation is the best reading of desk research and of what Compass can
already do. Record the decision and date at the bottom when it is made.

## Recommended wedge

> **COMPASS helps self-directed investors who follow, or want to follow, a rules-based stock or ETF strategy find
> out whether the rule really works before they put money behind it, because the tools they use today show a
> flattering backtest without saying whether the result is luck, overfitting, or wiped out by trading costs.**

- **Customer:** an individual investing their own money (not a professional), in US stocks and ETFs, who has a rule
  in mind: "rotate into the strongest sector ETFs monthly", "hold SPY only above its 200-day average", "risk-parity
  my five ETFs". Segment B/G in [SEGMENT_ANALYSIS.md](SEGMENT_ANALYSIS.md).
- **Problem:** they can't tell whether a backtest they see (their own or someone's on Reddit/YouTube) would have
  survived costs, a fair benchmark, and the luck of trying many variations.
- **Primary workflow: "Test my rule honestly."** Enter a rule (pick a strategy or a basket rule) → Compass runs it
  with next-day fills and costs → compares with buy-and-hold on the same dates → judges it on data it wasn't tuned
  on → gives a plain-English verdict (Insufficient evidence / Underperforming / Competitive / Promising / Robust) with
  the reasons → saves the run so it can be re-run and compared later.

Why this and not "a perfect trading counsel": a buy/sell recommendation tool for retail is the most crowded,
least trusted and most regulated position in the market (see Regulatory note), and Compass cannot show evidence that
its calls beat the market. "Is my rule real?" is a narrower question that Compass answers better than the
alternatives today, and the counsel can stay as a secondary view.

## Evidence for and against

| Claim | Label | Basis |
| --- | --- | --- |
| Self-directed investing is large and growing | **Supported by evidence** | Broadridge (via Finance Magnates): 33% of US investors had self-directed accounts in 2025, up from 19% in 2018 |
| People pay for retail backtesting tools | **Supported by evidence** | Published prices: Portfolio Visualizer ($360–660/yr), Composer Trading Pass ($32/mo, backtesting itself free), QuantConnect Researcher ($60/mo per a 2026 review), TrendSpider (from $82/mo per Stockbrokers.com). See [PRICING_RESEARCH.md](PRICING_RESEARCH.md) |
| Existing tools rarely correct for overfitting or multiple testing | **Plausible** | Founder/agent review of public product pages; not systematically verified across every competitor |
| Users of the target segment *care* about that honesty | **Unvalidated** | The central risk. Many retail users seek high returns; the founder's own "60% minimum growth" request points the other way |
| They will use it weekly | **Unvalidated** | Rule-testing may be bursty (a few sessions, then they act). The research log, counsel monitor and drift checks are the planned return reasons |
| They will pay $10–20/month | **Unvalidated** | Competitor prices suggest the range; no Compass user has been asked |
| Compass can legally show real prices to them | **Unvalidated / likely No for a hosted service** | Alpaca's default terms restrict redistribution of its market data (see [MARKET_ANALYSIS.md](MARKET_ANALYSIS.md#data-licensing)). Bring-your-own-key or a licensed end-of-day feed is required before a public launch on real data |
| Compass's engine is correct | **Supported by evidence** | 132 unit tests, 14 browser suites, no-look-ahead tests; but never run on real prices yet |

## Biggest uncertainties (in order)

1. **Demand for honesty.** Do these users want to be told their rule is probably luck? Test in interviews by
   showing a real verdict on their own rule and watching what they do next.
2. **Frequency.** Is this a weekly habit or a one-off? Watch Weekly Retained Research Users from the first cohort.
3. **Data rights.** Hosted real data needs a redistribution licence or each user's own key. This shapes onboarding.
4. **Willingness to pay.** Only a real offer answers this (see [PRICING_RESEARCH.md](PRICING_RESEARCH.md)).

## Alternatives the founder could choose instead

| Option | Upside | Main risk |
| --- | --- | --- |
| **1. Rule testers (recommended)** | Compass already does this better than free alternatives; reachable for free | Demand for honesty and frequency unproven |
| 2. Small research teams (C) | Higher willingness to pay; bigger contracts | Needs licensed data, accounts, permissions; hard to reach |
| 3. Independent quant researchers (A) | Frequent use, some pay | Strong code-first competitors; Compass has no code interface |
| 4. Daily counsel / signals for retail | Easiest to market | Crowded, low trust, regulatory exposure, no evidence the calls work |

## Regulatory note (not legal advice)

Compass is not a lawyer and this is not legal advice. In the US, giving personalized investment advice for
compensation can require registration as an investment adviser; publishers of impersonal, general, regularly
published content are generally excluded (Lowe v. SEC, 1985). The counsel currently sizes positions from the user's
paper account, which is personalized. Before charging money, have a securities lawyer review the counsel and the
marketing copy. The rule-testing wedge (historical analysis of a rule the user chooses) is lower risk than a
recommendation product, which is another reason to lead with it.

## What changes in the product if this is chosen

See [MVP_SPECIFICATION.md](MVP_SPECIFICATION.md): lead the first screen with "Test a rule", make the verdict and its
reasons the hero, move Replay practice and missions out of the main path, add a shareable read-only result, and
build bring-your-own-key onboarding for real data.

## Decision record

| Date | Decision | By | Notes |
| --- | --- | --- | --- |
| _pending_ | | founder | |
