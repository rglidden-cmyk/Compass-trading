# Technical debt and repository audit

Repository audit (directive Task 1), 1 Dec 2026, commit after `7374972`. Research-quality findings and their status
live in [../../AUDIT.md](../../AUDIT.md); this page covers engineering debt.

## Audit snapshot

| Check | Result |
| --- | --- |
| Unit tests (`npm test`) | 151 / 151 pass (~10 s) |
| Browser suites (`npm run test:ui`) | 16 / 17 pass; `ui_a11y` can't run here (axe-core not installed, package installs blocked) |
| Runtime dependencies | None (Node built-ins only); dev dependency: axe-core |
| Vendored code | TradingView Lightweight Charts 4.2.0 (Apache-2.0), IBM Plex fonts (OFL) |
| Size | ~10,000 lines of JS across core, API, UI and tests |
| Secrets in repo | None found; `.env` ignored; `.env.example` has placeholders only |

## Debt register

| ID | Area | Debt | Impact | Fix | Priority |
| --- | --- | --- | --- | --- | --- |
| T-1 | Tests | `ui_a11y` depends on a local `node_modules/axe-core` and silently can't run in locked environments | Accessibility regressions could slip through | Run it in CI (GitHub Actions with `npm ci`) | P1 |
| T-2 | Tests | No CI at all; tests run only when someone runs them | Regressions reach `main` | Add a GitHub Actions workflow for `npm test` and UI suites | P1 |
| T-3 | Storage | Research log and paper account live only in the browser | Users lose work on device change or storage clear | Export/import (exists for the log) → optional sync later | P2 |
| T-4 | Analytics | In-memory event store resets per process (and per Vercel instance) | Founder metrics are incomplete without Upstash | Configure Upstash before inviting users (documented) | P1 (ops) |
| T-5 | Code | `core.js` CODES still carry `lesson` and `level` fields from the training era | Confusing naming; the lessons are now "explain" text | Rename when the wedge copy is rewritten (B-03) | P3 |
| T-6 | Code | `strategies.js` (754 lines) mixes indicators, strategies and the optimizer | Harder to review | Split indicators and optimizer into modules when next touched | P3 |
| T-7 | Data | Survivorship bias in built-in universes; Alpaca history starts 2016 | Optimistic portfolio results | Licensed data (B-17); documented in provenance | P3 |
| T-8 | Data | Price cache keyed by symbol/range; no version tag for adjustment changes | Stale adjusted bars after a corporate action until cache expiry | Include adjustment and fetch date in cache key | P2 |
| T-9 | API | `api/ask.js` and `api/event.js` each implement Upstash calls | Duplication | Move to a shared `_upstash.js` helper | P3 |
| T-10 | Ops | No error monitoring in production | Failures invisible to the founder | Vercel runtime logs at first; add a lightweight error event later | P2 |

## Non-debt (deliberate)

No framework and no build step; no accounts; no server-side backtests; no real order placement.
