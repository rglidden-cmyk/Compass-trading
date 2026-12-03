# Buyer discovery plan: 14 days to 10 conversations

**Goal:** talk to 10 people who decide which traders or strategies a business funds, lists or promotes, and learn
whether screening is a painful, budgeted problem. Success is *learning*, not selling. Log every conversation in
`docs/customers/discovery-log.csv` the same day, with what they actually said. Never invent entries.

> Everything below is a **draft**. Compass (or Claude) does not send messages, post, or contact anyone: the founder
> does, after reading each community's rules.

## Who to talk to (in priority order)

| Buyer type | Who decides | What a bad pick costs them | Where to find them |
|---|---|---|---|
| Prop firms / funded-trader programs | Head of risk, founder, trader-evaluation lead | Payouts to lucky traders; churn; reputation | Their websites (team pages), LinkedIn, industry podcasts and conferences, prop-firm review sites |
| Strategy marketplaces | Founder, head of product or trust | Refunds, bad reviews, regulators' attention | Marketplace "about" pages, product forums, LinkedIn |
| Copy-trading / social-trading apps | Head of product, risk or compliance | User losses copying overfit leaders | App sites, fintech communities, LinkedIn |
| Trading education and signal communities | Founder, community lead | Credibility when promoted strategies fail | Discord/Slack owners, course creators, YouTube channels |
| AI strategy-generation tools | Founder, CTO | Users losing trust when generated strategies fail live | Product Hunt, GitHub, AI tooling communities |

**Target mix for the first 10:** 4 prop firms, 2 marketplaces or copy-trading apps, 2 communities, 2 AI tool founders.

## Day-by-day

| Day | Do |
|---|---|
| 1 | List 40 named targets (10 per row above, best first) in a sheet: name, role, company, link, how found. |
| 2 | Personalise and send 10 messages (drafts below). |
| 3 | Send 10 more. Prepare the pilot one-pager: what we'd run, what they get, and data handling (stays in the browser, or a deleted-after file). |
| 4–5 | Follow up once with anyone who hasn't answered (only once). Send 10 more. |
| 6–10 | Hold calls (aim for 2 a day). Log each one the same day. After every 3 calls, update the problem statement. |
| 11–12 | Offer a free pilot to the 2–3 most interested: "your last 100 applicants, anonymised". |
| 13–14 | Write up what was learned: is it painful? Who pays? How much? What would make them switch? Update `YC_APPLICATION_DRAFT.md` with **only true** facts. |

## Interview script (6 questions, 20 minutes)

Ask about the past, not hypotheticals. Don't pitch until the last 3 minutes.

1. Walk me through how you decided on the last trader or strategy you funded or listed. What did you look at?
2. Tell me about a time a trader or strategy looked great and then failed. What did that cost you?
3. How do you currently tell skill from luck? Who does it, and how long does it take per applicant?
4. What have you tried or bought to make this better? What was wrong with it?
5. Who would sign off on paying for a tool here, and what budget does that usually come from?
6. If a tool flagged 30% of your past funded traders as "likely lucky", what would you do with that?

Then show the demo (2 minutes) and ask: "Would you run your last 100 applicants through it as a free pilot?"

## Draft messages (DRAFTS ONLY: never sent by Compass)

**Prop firm (email or LinkedIn):**
> Subject: How do you tell skill from luck in applicants?
>
> Hi [name], I'm building a tool that checks whether a trader's track record shows real skill or a lucky run
> (corrected for how many strategies they tried, plus look-ahead and data checks). Before I build more I'm trying
> to learn how firms like [company] screen traders today. Would you have 20 minutes this or next week? I'm not
> selling anything yet: I'd just like to understand what works and what doesn't. [FOUNDER: name, one line about you]

**Marketplace or copy-trading app:**
> Hi [name], I noticed [platform] lists [N] strategies. How do you decide which ones are trustworthy enough to show
> or rank? I'm researching how platforms handle overfit or misleading track records and would value 20 minutes of
> your experience. Happy to share what I learn from others.

**Community owner (follow the community's self-promotion rules; ask a moderator first if unsure):**
> Hi [name], I'm researching how trading communities vet strategies before promoting them. Could I ask you a few
> questions about how you handle it in [community]? 15–20 minutes, no pitch.

**AI strategy tool founder:**
> Hi [name], as tools like [product] generate strategies faster, how do you keep users from trusting overfit
> backtests? I've built a verification engine (Deflated Sharpe, PBO, look-ahead checks) and I'm trying to learn
> whether an API for that would be useful to you. 20 minutes?

## Log format (`docs/customers/discovery-log.csv`)

`date,buyer_type,company_size,role,current_method,pain_1_to_5,cost_of_bad_pick,budget_owner,quote,next_step`

Record their words in `quote`, not your summary. Leave a field blank rather than guessing.
