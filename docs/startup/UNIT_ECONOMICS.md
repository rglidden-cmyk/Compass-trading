# Unit economics (model, not results)

There is no revenue and no paying customer, so there are no unit economics yet, only a cost model. The point of
this page is to show that serving a user is cheap and to find the costs that could break that.

## Cost to serve one active user per month (estimates)

| Cost | Driver | Estimate | Basis / label |
| --- | --- | --- | --- |
| Hosting | Static files + small API functions; backtests run in the user's browser | ~$0.00–0.05 | Vercel Pro includes $20 monthly usage credit per team (https://docs.vercel.com/docs/plans/pro-plan); Compass's per-user server work is a few API calls. Plausible |
| Market data | None for the evidence report (users bring their own returns); built-in labs use a bring-your-own Alpaca key (free IEX plan) | $0 | Supported by Alpaca's free plan. If Compass licenses data centrally, this line becomes the largest cost: **unknown, Researching** |
| ASK (Anthropic) | Capped at 10 questions/visitor/day and 500/day globally in code | ≤ a few cents per question; global cap bounds the daily worst case | Check current model prices at docs.claude.com before launch. Unvalidated |
| Analytics / feedback storage | Upstash free tier or in-memory | $0 at beta scale | Plausible |
| Payments | Card processing | ~3% + a fixed fee per charge | Typical published processor rates; verify with the chosen processor |

Fixed costs: Vercel Pro $20/month per member once commercial (https://vercel.com/pricing); domain; legal review
(one-off, unknown).

## Illustrative margin at the hypothesised price

At $12/month (Unvalidated, see [PRICING_RESEARCH.md](PRICING_RESEARCH.md)): processing ≈ $0.65, hosting and storage
≈ $0.05, ASK with heavy use ≈ $1 → **gross margin ≈ 85–90%** if data stays bring-your-own-key. If Compass must buy a
redistribution licence, recompute: data fees are often per user per month and can exceed the subscription price.

## Acquisition cost

Planned channels are unpaid (communities, content, the public rule library; see
[GROWTH_STRATEGY.md](GROWTH_STRATEGY.md)), so cash CAC is near zero and founder time is the real cost. No paid
acquisition until retention is proven.

## What would break the model

1. Central data licensing with per-user display fees.
2. Unbounded AI usage (the caps exist for this reason; keep them).
3. Moving backtests from the browser to servers (keep them client-side).
