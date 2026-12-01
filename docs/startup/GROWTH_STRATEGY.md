# Growth strategy

Nothing in this plan is executed without the founder: Compass does not post, message or contact anyone on the
founder's behalf, create accounts, or spend money. The agent drafts; the founder sends.

## Principle

No paid acquisition and no launch announcements until retention is shown (WRRU growing week over week with a
first cohort). Before that, every user is a learning opportunity, so do things that don't scale.

Wedge: independent quant coders ([INITIAL_WEDGE.md](INITIAL_WEDGE.md)).

## First 10 users (weeks 1–2)

Goal: 10 discovery interviews with people who code their own backtests, each running their real returns through
EVID at the end.

| Channel | How | Notes |
| --- | --- | --- |
| r/algotrading, r/quant (feedback threads), r/Python finance posts | Reply to "is my backtest overfit?" posts with a real evidence report on the poster's own numbers, when they share them | Follow each subreddit's self-promotion rules |
| QuantConnect forum and Discord communities | Offer free second opinions on shared backtests | Concierge first: run their returns yourself and send the report |
| GitHub | Good README for the CLI (`npm run evidence`); tag the repo `backtesting`, `quant`, `overfitting` | Organic discovery by coders |
| People the founder knows who code strategies | Direct ask | Fastest; watch for politeness bias |

## First 100 users (weeks 3–8)

- **Concierge second opinions:** "Send me your daily returns and how many versions you tried; I'll send the
  report." Each becomes a case study with permission.
- **One technical post** (founder-approved): "We ran 20 public backtests through a Deflated Sharpe and a Reality
  Check. Here's how many survived." Use only returns that authors published themselves.
- **Shareable summary links** (B-26) so reports get passed around.
- **Show HN** once the CLI and docs are solid and WRRU is growing; founder approval required.

## Loops to build into the product

1. Report → shared summary → reader runs their own returns (B-26).
2. Each new variant in their research → new report → compare with the last (B-23).
3. CLI in their pipeline → habitual use.

## What we will measure

Per channel: visitors, activation rate and week-2 retention (add a `?src=` parameter to links; it is not stored with
personal data). Stop channels that bring visitors who don't activate.
