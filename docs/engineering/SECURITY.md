# Security

## Threat model (short)

Compass holds no user accounts, no money and no real brokerage access. The assets worth protecting are: the
operator's API keys (Alpaca, Anthropic, FRED, Upstash, ADMIN_TOKEN), the operator's AI budget, visitors' privacy, and
the integrity of what the app shows.

## Controls in place

| Area | Control | Where |
| --- | --- | --- |
| Secrets | Keys only in server environment variables; never sent to the browser; `/api/status` reports booleans only; `.env` git-ignored and blocked by the static allow-list | `api/_lib.js`, `api/status.js`, `server.js` |
| Static files | Allow-list by extension; no dot-paths, `api/`, `test/`, `node_modules`, server or package files | `publicFile()` in `server.js` |
| Headers | Strict CSP (no inline or eval scripts, `connect-src 'self'`, `frame-ancestors 'none'`), nosniff, DENY framing, referrer and permissions policies; mirrored in `vercel.json` | `server.js`, `vercel.json` |
| Input | Symbols validated by regex; request bodies capped at 64 KB; event names and props allow-listed; feedback text capped and stripped of control characters | `api/_lib.js`, `productmetrics.js` |
| Abuse / cost | ASK capped per visitor (hashed IP) and globally per day; events rate-limited per hashed IP per minute | `api/ask.js`, `api/event.js` |
| Founder metrics | `GET /api/event` off unless `ADMIN_TOKEN` (16+ chars) is set; constant-time comparison of hashes | `api/event.js` |
| Privacy | No IPs stored with events; random browser id; DNT and GPC respected; opt-out in the feedback dialog | `ui/telemetry.js` |
| Execution | Compass never places real orders; paper trading only | product decision (DECISIONS.md) |
| Prompt injection | ASK grounds answers in server-fetched prices and the counsel read; client-supplied context is capped at 1,500 characters; answers are shown as escaped text and never executed. ASK has no tools and no access to keys | `api/ask.js`, `ui/data.js` |

## Rules for contributors (and agents)

1. Never commit `.env` or paste keys into chat, issues or code.
2. Any new endpoint: validate input, cap size, rate-limit if it costs money or stores data, add a test.
3. Never render server or user text with `innerHTML` without `esc()`.
4. Don't loosen the CSP. If a feature needs it, write down why in DECISIONS.md first.
5. Bring-your-own-key (B-02) needs its own review: keys must stay in the user's browser, be sent only to Compass's own
   API, never be logged, and be removable.

## Reporting

Open a private security advisory on the GitHub repository rather than a public issue.
