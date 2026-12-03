# Pricing plan (hypotheses to test, not decisions)

**Nothing here is validated.** Every number is a starting guess to test in buyer conversations
(`BUYER_DISCOVERY_PLAN.md`). Update this file with what buyers actually say they'd pay, and who would approve it.

## Free (top of the funnel)

- Individuals check their own backtests at `/verify.html`, in the browser, without limits. This brings in traders,
  and over time those traders ask firms to accept Compass reports.
- The public API is rate-limited (single reports only).

## Firm plans (prop firms, communities)

| Plan | Hypothesis | Includes |
|---|---|---|
| Pilot | Free, 30 days | Screen up to 100 past applicants; review session with the founder |
| Screening | $X per strategy screened (test $5 / $15 / $40) | Batch screening, firm thresholds, exports |
| Firm | $Y per month (test $300 / $1,000 / $3,000) | Unlimited screening, forward tracking of funded traders, divergence alerts, signed badges |

## Platform API (marketplaces, copy-trading, AI tools)

| Tier | Hypothesis | Includes |
|---|---|---|
| Starter | $Z per month for N verifications (test $99 for 1,000) | API, signed badges |
| Scale | Usage-based beyond N (test $0.02–$0.10 per verification) | Batch endpoint, SLA |

## Questions to answer in interviews

1. What does a bad funding or listing decision cost, in dollars? (Prices should be a small fraction of that.)
2. Who approves the spend: risk, product, compliance or the founder?
3. Do they want to pay per applicant, per month, or per funded trader tracked?
4. Would a free pilot on past data be enough to convince the approver?
