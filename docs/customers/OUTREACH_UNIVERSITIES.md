# University outreach: TAs, quant clubs and business schools

**Goal:** get real trading strategies, and the people who write them, to test Compass Verify on. That also counts
as customer discovery: students and teaching staff are early users, and some will later work at the firms that buy.

**What to ask for:** a returns CSV, a strategy description, or 20 minutes of feedback. Formulas are less useful:
Compass already has about 20 published strategies built in (`npm run zoo`), and testing someone's *results* is what
the product does.

**What not to ask for:** homework solutions, exam material, graded assignments, or course files that aren't public.
Universities have honor codes, and TAs can't share these. Ask only for things people can freely give: their own
projects, public course reading lists, or their opinion.

## Who to contact, best first

| Who | Why they fit | Where to find them |
| --- | --- | --- |
| **Student quant and algo-trading clubs** | They already build and backtest strategies, enter competitions, and want feedback. | Club websites and university student-organisation directories (examples below) |
| **TAs and graduate students** in investments, financial engineering, econometrics and machine-learning-for-finance courses | They know which classic strategies are taught and what students get wrong in backtests. They often reply more than professors. | Course pages and syllabi list TAs; department "people" pages list PhD students |
| **Master's programs** in financial engineering or quant finance | Students do capstone backtests, and the programs need industry-relevant tools. | Program pages; capstone/practicum coordinators |
| **Student-managed investment funds** | They have real decisions and want a check on claims. | Business school pages |
| **Professors** in empirical finance | Credibility, and they may assign Compass as a teaching tool. Contact last, after you have some usage. | Faculty pages |

Example clubs with public pages (check each site for how they want to be contacted):

- **UC San Diego, Triton Quantitative Trading:** won QuantConnect's Open Quant League student competition in Q1 2025.
- **MIT, Traders@MIT:** runs a large yearly intercollegiate trading competition with students from many top schools.
- **University of Washington, Algorithmic Trading Club:** runs workshops on backtesting and deploying algorithms.
- **UCLA, Bruin Algorithmic Traders:** trains members on momentum, mean reversion, moving-average and
  stat-arb strategies, all types Compass can test.
- **Ramapo College, Quantitative Finance Club:** does hands-on backtesting projects and open-source collaboration on
  GitHub.
- **Emory, Algory Capital,** and **University of Florida, AlGoGators** (part of the Warrington quantitative finance track).

## How to write the email (what university advice pages agree on)

- **Short and specific:** say who you are and what you're asking for, in a few clear lines (UC Davis).
- **Personal, not mass-sent:** busy faculty spot generic mass emails immediately, so write fewer, better emails
  (Princeton).
- **Show you looked at their work:** mention the club's competition, a project of theirs, or the course topic (Cornell).
- **Start with grad students and TAs:** they often answer before professors do, and know what the group needs
  (Princeton).
- **Follow their rules:** some groups ask for a form or a specific address, or ask not to be contacted. Check first
  (Tufts).
- **Expect silence and don't take it personally:** no reply usually just means no time (University of Alberta). Send
  at most one polite follow-up after 7–10 days.
- **Write it yourself:** AI can help with structure, but the email should be in your own words (UC Davis). Treat
  the templates below as starting points.
- **Be honest** about who you are, how far along Compass is (beta, no paying customers), and that nothing is sold.

## Templates (rewrite in your own words before sending)

### 1. Quant club

> **Subject:** Free luck-vs-skill check for [Club]'s strategies
>
> Hi [name],
>
> I saw [Club] [placed in / ran] [competition or project]. I'm building Compass Verify, a free tool that checks
> whether a backtest's edge is real or the best of many tries. It corrects for every version tried, flags look-ahead,
> and estimates prop-firm challenge odds. Everything runs in the browser, and no files are uploaded.
>
> Would a few members be up for running one or two of their strategies through it and telling me where it's wrong
> or confusing? I'd be glad to do a 20-minute walkthrough at a club meeting. It's free, and there's nothing to buy.
>
> Thanks,
> [Your name] · [link]

### 2. TA or graduate student

> **Subject:** Question about common backtesting mistakes in [course]
>
> Hi [name],
>
> I'm [who you are] building a free tool that catches overfitting and look-ahead in trading backtests. Since you TA
> [course], I'd value your view: what mistakes do students make most often when they test a strategy? And are there
> classic strategies from the public reading list you'd like to see stress-tested?
>
> I'm not asking for any course materials or solutions, just 15 minutes of your opinion if you have time.
>
> Thank you,
> [Your name]

### 3. Professor, once there is some usage

> **Subject:** A free teaching tool for backtest overfitting (Deflated Sharpe, PBO)
>
> Dear Professor [name],
>
> Your work on [topic] shaped how I built Compass Verify, a free browser tool that applies the Deflated Sharpe ratio,
> the probability of backtest overfitting and Hansen's SPA test to any returns file. [N] students have used it so far.
> Would it be useful as an in-class demonstration of why most backtests are overfit? I'd welcome any criticism of the
> method (docs/VERIFY_METHOD.md).
>
> Respectfully,
> [Your name]

## Track it

Log every contact and reply in `docs/customers/discovery-log.csv` (date, school, role, channel, outcome). Never record
anything that wasn't said, and never present a conversation as more positive than it was.

## Sources

Cold-email guidance: UC Davis Psychology, Princeton PCUR, Cornell HECEC, Tufts Career Center, University of Alberta.
Club details: UC San Diego CSE news, MIT Traders@MIT, UW ATC, UCLA, Ramapo College (from their public pages).
