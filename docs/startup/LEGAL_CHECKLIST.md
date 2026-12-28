# Questions for a lawyer (no legal conclusions here)

Compass is not a law firm and this file draws no conclusions. It lists the features that carry legal risk and the
questions to ask a qualified lawyer **before** any public launch or paid pilot. [FOUNDER: note the jurisdictions
you and your first customers are in.]

## Features that carry risk

| Feature | Why it may matter |
|---|---|
| The "Verified" verdict and the "Verified by Compass" badge | Could be read as an endorsement, a performance claim, or advice |
| Skill score and ranking of traders or strategies | Firms may rely on it for funding decisions; traders may dispute a low score |
| The trading counsel and ASK (in the Pro workspace) | Could look like personalised investment advice |
| Forward tracking records | Storage of firms' and traders' data; disputes over records |
| Market data shown (Alpaca, SEC, FRED) | Data licence terms for display and for commercial use |
| Uploaded files (CSV of returns) | Privacy, retention, confidentiality of firms' applicant data |

## Questions

1. Does labelling a strategy "Verified" or giving a skill score create liability if a firm relies on it and loses
   money? What wording and disclaimers reduce that risk? Is "Verified" itself too strong a word?
2. Could any part of Compass (the counsel, ASK, verdicts shown to individuals) count as investment advice or
   research in our jurisdictions? What would keep it clearly "research and education"?
3. What do our data providers' terms (Alpaca market data, SEC EDGAR, FRED) allow for commercial display, and for
   B2B resale of derived metrics?
4. For B2B pilots on firms' applicant data: what agreement do we need (DPA, confidentiality, retention, deletion),
   and what must the privacy policy say?
5. Can a trader demand correction or deletion of a verdict or tracking record about them? How should disputes work?
6. What should the terms of service and the badge usage terms say: revocation, no endorsement, no forgery?
7. Are there restrictions on marketing to prop firms or funded-trader programs that we should know about?
8. Company structure and IP: anything to do before taking pilot customers or investment?

## Wording already in the product (for the lawyer to review)

- On every report and badge: "Compass checked the returns it was given. It did not see the code and cannot confirm the
  returns came from real trading unless forward-tracked. Past results do not predict future results. Research and
  paper trading only; not investment advice."
- On the Verify page footer: "'Verified' means the statistics passed, not that the strategy will make money."
