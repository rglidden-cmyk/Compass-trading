# YC application draft: Compass Verify (B2B strategy verification)

An honest working draft for the founder. **No users, interviews, revenue or traction are claimed: there are none
yet.** Everything marked `[FOUNDER: ...]` needs the founder's own facts. Replaces the individual-trader positioning in
`YC_APPLICATION_PROFILE.md` (kept for history).

---

**Company name:** Compass

**Describe what your company does in 50 characters or less:**
Tells firms which traders have skill, not luck

**What is your company going to make?**
Compass Verify screens trading strategies for businesses that fund, list or promote traders: prop trading firms and
funded-trader programs, strategy marketplaces, copy-trading apps, trading communities, and AI tools that generate
strategies. A firm uploads applicants' or listings' returns (or calls our API), and gets back a ranked verdict for
each: Verified, Promising, Unproven, Likely overfit, Data problem or Underperforming, with a 0–100 skill score whose
formula is public.

Behind the verdict:
- **Look-ahead and data checks:** impossible returns, too-perfect hit rates, smoothed prices, gaps, and gains that
  match the same day's price move.
- **Overfitting checks:** the Deflated Sharpe corrects for how many versions were tried, and the probability of
  backtest overfitting (PBO) estimates how likely the best version was just lucky.
- **Other evidence:** cost sensitivity, minimum track length, and a ranking against 10 classic published strategies.

Then the part that is hard to copy: **forward tracking**. A strategy is registered, its report frozen, and new
results can only be appended to a tamper-evident chain and compared with what the backtest implied. Over time that
becomes a track record that can't be quietly rewritten, and a signed "Verified by Compass" badge platforms can show.

**Why did you pick this idea? Do you have domain expertise?**
[FOUNDER: your story: why trading, what you saw go wrong with backtests, what you built and learned.]

**How far along are you?**
Working product, not launched. As of 2026-12-03:
- Verification engine with documented formulas (`verify.js`, `docs/VERIFY_METHOD.md`).
- Batch screening in the browser (30 strategies in about a second).
- Forward tracking with a hash chain.
- A REST API with API keys and signed badges (`docs/api/openapi.yaml`).
- A Python client.
- The original research terminal behind it.

Over 220 automated tests and 20+ browser suites pass. Not yet deployed for outside users. **No outside user or firm
has used it.**

**How many active users or customers do you have?** 0. [FOUNDER: update after the first conversations or pilots.]

**Revenue:** $0.

**Who are your competitors, and what do you understand that they don't?**
- Individual "is my backtest real?" tools exist: falsify-quant (PyPI), free TradingView calculators, the R `pbo`
  package, and the robustness tests in StrategyQuant and Build Alpha. They serve the trader checking their own
  work, who has little budget and every incentive to keep searching.
- The buyer we target is the **firm on the other side**, which pays when it funds or promotes the wrong trader.
  Prop firms today mostly screen with rule-based challenges (profit targets and drawdown limits). Those reward luck
  and encourage gambling-style risk.
- Our insight: what a firm needs is not another backtester but a **neutral, repeatable verdict plus a growing
  record**. That is a different product with a different buyer, and the forward-tracked record is a moat that
  grows with use.

See `COMPETITIVE_ANALYSIS.md` for the fair, detailed version.

**How do or will you make money?**
Hypotheses to test in buyer interviews (`PRICING_PLAN.md`):
- per-strategy screening for firms (e.g. $X per applicant screened);
- monthly firm plans with forward tracking;
- API tiers for platforms, priced by verifications per month.

No prices have been validated.

**How will you get users?**
Founder-led sales to a short list of prop firms, strategy marketplaces and trading communities (`BUYER_DISCOVERY_PLAN.md`).
The opening offer is a free pilot: "send us your last 100 applicants; we'll show which ones our verdict would have
flagged, and you compare it with what happened." The free individual check at `/verify.html` brings in traders,
who then ask their firms to accept Compass reports.

**Why now?**
- AI coding tools now generate trading strategies in minutes, so the number of overfit backtests is growing faster
  than anyone can review them.
- Funded-trader programs have grown into a large market that needs better screening than profit targets.
- Copy-trading and strategy marketplaces need a defensible way to rank what they list.

[FOUNDER: add anything specific you've seen.]

**What's the biggest risk?**
Firms may not pay for screening if their current rules feel good enough, or may build it in-house. Liability around
a "verified" label also needs legal review (`LEGAL_CHECKLIST.md`). We'll learn both in the first 10 buyer
conversations.

**Founders:** [FOUNDER: name, background, time commitment, location.]

---

## 1-minute demo video script

1. **0:00–0:08.** "Prop firms fund traders based on backtests and short challenges. Most backtests are the best of
   many tries. Compass Verify tells you which traders have skill and which got lucky."
2. **0:08–0:25.** Open `/verify.html` → **Screen many** → "screen 30 sample applicants". The ranked table appears in
   about a second. Point at: 2 Data problems (one peeks at the future), many "Likely overfit", a few Promising.
   "These are simulated applicants; in a pilot we'd run your real ones."
3. **0:25–0:40.** Click the top applicant and show the report: the verdict, the skill score and how it's built, the
   Deflated Sharpe after the number of tries, and "what would make this more convincing".
4. **0:40–0:52.** "Track this strategy forward" → show the tracking card with the expected band and "chain intact".
   "Every new result extends a tamper-evident chain: a record nobody can quietly rewrite."
5. **0:52–1:00.** Show the API call and the badge. "Platforms can verify every listing automatically. We're
   looking for 3 firms to pilot."
