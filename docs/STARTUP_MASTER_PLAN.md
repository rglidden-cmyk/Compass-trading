# Startup master plan

One page that ties the founder's three directives together and says what happens next. Detail lives in the files
linked from [README.md](README.md).

## How the directives fit together

| Directive | What it asks | How Compass applies it |
| --- | --- | --- |
| YC-aligned master directive v3.0 (doc 6) | Find a wedge, build an MVP, measure, iterate | Wedge decided (quant coders); EVID built; metrics and feedback live |
| YC startup master prompt (doc 7) | Same philosophy; 30-day plan; founder dashboard; specific doc names | This file, INITIAL_MARKET_SELECTION, SYS founder metrics, doc-name map in README |
| Universal Intelligence directive (attachment, v3) | Platform breadth: alternative data, graph, agents, accounting, legal | Long-term vision. Shared foundations built first (providers, events, AI policy, observability, accounting screens); breadth waits for wedge evidence |

Where they conflict (breadth vs focus), the YC priority system below decides, and the founder can override.

## Priority system (doc 7, Part XIII)

1. A real customer problem that prevents adoption. 2. A reliability problem that destroys trust. 3. A defect in the
primary workflow. 4. A problem preventing return. 5. A capability customers repeatedly request. 6. Activation.
7. Distribution experiment. 8. Monetisation experiment. 9. Long-term infrastructure. 10. Speculative features.

## 30-day plan (doc 7, Part X), with status on 1 Dec 2026

| Days | Deliverable | Status |
| --- | --- | --- |
| 1–3 Understand the problem | Initial market thesis: audit, segments, alternatives, interview questions, hypothesis | **Done**: SYSTEM_AUDIT, startup/SEGMENT_ANALYSIS, startup/COMPETITIVE_ANALYSIS, customers/INTERVIEW_TEMPLATE, startup/INITIAL_WEDGE |
| 4–7 Customer discovery | Validated or revised hypothesis from real interviews | **Not started: needs the founder.** 0 interviews. No interview has been invented |
| 8–14 Build the MVP | One core workflow, onboarding, feedback, preview | **Done** (prototype): EVID + CLI, tour step, feedback form, metrics. Preview deployment needs the founder's approval |
| 15–21 Launch and iterate | Recruit, onboard personally, observe, fix | Waiting on days 4–7 |
| 22–30 Evaluate traction | Retention, strongest workflows, willingness to pay, channels | Waiting; the founder dashboard (SYS → Founder metrics) is ready to measure it |

## The founder's next five actions

1. Set `ADMIN_TOKEN` and Upstash in Vercel so metrics persist; opt your own browsers out (Feedback → "Don't count my usage").
2. Approve a protected preview deployment (Vercel preview with password protection) for interviewees.
3. Book 10 interviews with people who code their own backtests (customers/INTERVIEW_TEMPLATE.md).
4. Run each interviewee's own returns through EVID during the call; log rows in customers/discovery-log.csv.
5. After 5 interviews, revisit the wedge assumptions in startup/INITIAL_WEDGE.md.
