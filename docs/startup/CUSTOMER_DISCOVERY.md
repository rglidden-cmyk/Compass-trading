# Customer discovery

**Interviews conducted: 0. Users: 0. Paying customers: 0.** Everything below is process and empty records waiting
for real evidence. Nothing here may be filled with hypothetical answers.

Covers the directive's CUSTOMER_DISCOVERY, PROBLEM_LIBRARY and OBJECTIONS. The interview script is
[../customers/INTERVIEW_TEMPLATE.md](../customers/INTERVIEW_TEMPLATE.md); the raw log is
[../customers/discovery-log.csv](../customers/discovery-log.csv).

## Process

1. **Recruit** 10 people from the wedge segment in two weeks (see "First 10" in [GROWTH_STRATEGY.md](GROWTH_STRATEGY.md)).
   Screening question: "In the last 3 months, did you write or run code to backtest a trading strategy?" Only "yes"
   counts as in-segment (the decided wedge is independent quant coders).
2. **Interview** for 20–30 minutes using the template. Ask about past behaviour, not opinions about Compass. Show
   Compass only in the last 10 minutes, on *their* rule if possible, and watch what they do.
3. **Log** within 24 hours: one row per interview in the CSV. Quotes only if they actually said them. No account
   numbers, balances or other sensitive financial details.
4. **Grade evidence** per row: Strong (behaviour: returned unprompted, replaced a workflow, shared output, asked for
   access, referred someone, paid), Medium (described a specific recent episode in detail), Weak (opinions,
   compliments, hypothetical "I would use").
5. **Report** after every 5 interviews (template below) and update the assumption labels in
   [INITIAL_WEDGE.md](INITIAL_WEDGE.md).

## Batch report template

Copy this section per batch; do not claim representativeness from a handful of conversations.

- Batch, dates, number of interviews, segments:
- Repeated pain points (with interview ids):
- Unexpected discoveries:
- Segment differences:
- Strongest problems (by evidence grade):
- Weakest hypotheses:
- Alternatives people actually use:
- Product implications (link backlog ids):
- Open questions:

## Problem library

Problems are added only when at least one interview row supports them. Format: problem, segment, interview ids,
frequency, severity, evidence grade.

_No problems recorded yet: no interviews have taken place._

## Objections

Objections heard in interviews, with how often and what (if anything) answered them.

_No objections recorded yet._

## Hypotheses going in (to be confirmed or killed)

| ID | Hypothesis | Label |
| --- | --- | --- |
| H1 | Quant coders rarely apply a Deflated Sharpe or Reality Check to their own backtests | Plausible |
| H2 | They don't count or record how many versions they tried | Plausible |
| H3 | Given a ready validator, they run their real returns through it rather than code the checks | Unvalidated |
| H4 | They re-run validation with each research iteration (weekly during active research) | Unvalidated |
| H5 | They pay for at least one research tool or data source today | Unvalidated |
