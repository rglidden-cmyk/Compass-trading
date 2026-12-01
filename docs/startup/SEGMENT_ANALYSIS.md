# Segment analysis

Status: **decided** (1 Dec 2026): the founder chose **A, independent quant coders**; see [INITIAL_WEDGE.md](INITIAL_WEDGE.md) for why the returns-file design improves A's competition, data-availability and differentiation scores relative to the table below (which is kept as originally scored). No customer interviews have happened yet, so every score
below is a desk-research prior, not evidence. The scores exist to make the reasoning explicit and arguable, not to
decide for us. They should be re-scored after the first 10 interviews (see [CUSTOMER_DISCOVERY.md](CUSTOMER_DISCOVERY.md)).

## Method

Each segment is scored 1 (bad for Compass) to 5 (good for Compass) on the 13 criteria the directive lists. For
"existing competition", "implementation complexity" and "regulatory complexity", **5 means less** of the problem.
Weighted total = Σ(weight × score) / 5, so the maximum is 100.

| Criterion | Weight | Why this weight |
| --- | --- | --- |
| Problem severity | 10 | A mild problem won't change behaviour |
| Frequency | 8 | Weekly problems create weekly use (our north star) |
| Existing spending | 8 | People already paying for tools are easier to convert |
| Willingness to pay | 10 | Revenue is the test of value |
| Ease of reaching customers | 10 | A solo founder with no budget must reach them for free |
| Existing competition (5 = less) | 6 | Crowded segments need sharper differentiation |
| Workflow dissatisfaction | 8 | Satisfied users don't switch |
| Retention potential | 10 | Retention is the north star |
| Data availability | 8 | We can only serve segments whose data we can legally show |
| Implementation complexity (5 = simpler) | 6 | What Compass already does matters |
| Regulatory complexity (5 = simpler) | 6 | Advice and data-licensing rules can stop a launch |
| Potential differentiation | 6 | Do we have something others don't? |
| Expansion opportunities | 4 | Matters later, not for the wedge |

## Scores

Segments are the eight the directive lists. B and G turned out to describe the same people for Compass and score
the same; they are treated as one segment ("B/G") from here on.

| Criterion (weight) | A Indep. quant researchers | B Serious individual researchers | C Small research teams | D Students & educators | E Financial analysts | F Developers | G Indep. portfolio researchers | H Small orgs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Severity (10) | 3 | 3 | 4 | 2 | 3 | 3 | 3 | 3 |
| Frequency (8) | 4 | 3 | 4 | 3 | 5 | 3 | 3 | 4 |
| Spending (8) | 4 | 3 | 4 | 1 | 5 | 3 | 3 | 3 |
| WTP (10) | 3 | 3 | 4 | 1 | 4 | 3 | 3 | 3 |
| Reach (10) | 3 | 4 | 2 | 4 | 2 | 3 | 4 | 2 |
| Competition (6) | 2 | 3 | 2 | 3 | 1 | 2 | 3 | 3 |
| Dissatisfaction (8) | 2 | 3 | 3 | 3 | 2 | 3 | 3 | 3 |
| Retention (10) | 4 | 3 | 4 | 2 | 4 | 3 | 3 | 4 |
| Data availability (8) | 3 | 4 | 2 | 4 | 1 | 2 | 4 | 1 |
| Impl. complexity (6) | 2 | 4 | 2 | 4 | 1 | 3 | 4 | 1 |
| Regulatory (6) | 4 | 3 | 3 | 5 | 3 | 4 | 3 | 2 |
| Differentiation (6) | 2 | 4 | 3 | 3 | 1 | 2 | 4 | 2 |
| Expansion (4) | 3 | 4 | 4 | 3 | 3 | 3 | 4 | 3 |
| **Weighted total** | **61.2** | **66.8** | **64.0** | **56.0** | **56.4** | **57.2** | **66.8** | **53.6** |

## Reasoning per segment

**A. Independent quantitative researchers.** They backtest often and some pay (QuantConnect reports about 50,000
monthly active users and a $60/month Researcher tier, per a 2026 review: https://www.newtrading.io/?p=13451).
But they are well served by code-first platforms with years of data, a large community and live trading. Compass's
statistics (Deflated Sharpe, Reality Check, purged CV) are table stakes for this group, not a differentiator, and
Compass has no code interface. Low dissatisfaction, strong competition.

**B/G. Serious individual and independent portfolio researchers.** Self-directed investors who run, or are
considering, a rules-based approach to their own stock or ETF money (momentum rotation, trend filters, risk-parity
baskets). Broadridge data cited by Finance Magnates puts US investors with self-directed accounts at 33% in 2025, up
from 19% in 2018 (https://www.financemagnates.com/forex/why-isnt-self-directed-the-same-as-active-and-how-is-retail-autonomy-reshaping-brokers/amp/).
Their alternatives (TradingView's strategy tester, Portfolio Visualizer, Composer, spreadsheets) show a backtest but
rarely say whether it is luck, overfit or eaten by costs. Compass already does exactly this, without code, which is
the main reason it scores highest on differentiation and implementation. They are reachable for free (Reddit
communities such as r/Bogleheads, r/algotrading, r/portfolios; Discords; YouTube comments). Weak points: willingness
to pay is unproven, many are content with free tools, and the founder's own earlier request for a strategy with "60%
minimum growth" is a reminder that many retail users want flattering returns more than honest ones.

**C. Small financial research teams.** Higher willingness to pay and real pain, but they need licensed real-time
data, multi-user accounts, permissions and audit trails Compass doesn't have, and they are hard to reach without a
network. Strong expansion target after the wedge, not the wedge.

**D. Finance students and educators.** Easy to reach, low regulatory risk, but almost no budget, low retention after
a course ends, and the founder deliberately removed the training features in this refocus. A possible distribution
channel later (investment clubs), not a paying wedge.

**E. Financial analysts.** Use the product daily and pay a lot, but are served by Bloomberg, FactSet, Koyfin and
CapIQ. Compass lacks the data (licensed real-time quotes, estimates, transcripts) and would need years to compete.

**F. Developers building financial apps.** They want data APIs. Compass's data comes from Alpaca and SEC EDGAR and
cannot be resold (see [MARKET_ANALYSIS.md](MARKET_ANALYSIS.md#data-licensing)). Compass's value is analysis, not
infrastructure.

**H. Small organizations needing affordable research infrastructure.** Real need, but procurement, compliance and
data licensing dominate. Not reachable or serviceable by a solo founder now.

## Sensitivity

The top three are within six points of each other, which is inside the error of these guesses.

- If willingness to pay and existing spending are doubled in weight, C (small teams) moves ahead of B/G.
- If reach is halved, A and C close the gap.
- B/G stays on top whenever implementation complexity and data availability carry weight, because Compass can serve
  it today and can't serve C or E without licensed data.

That is the honest summary: B/G is the segment Compass can serve **now**, with defensible differentiation; C is the
better business if B/G proves the workflow. See [INITIAL_WEDGE.md](INITIAL_WEDGE.md).
