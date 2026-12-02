# Implementation plan (Universal Intelligence directive)

Phases from the directive's §22, with honest status and the order Compass will follow. The founder's decision of
1 Dec 2026 (wedge: independent quant coders) stays in force: the platform vision is long-term, and each phase is
picked for how much it helps the wedge's core workflow first (YC directives' priority system, see
[STARTUP_MASTER_PLAN.md](STARTUP_MASTER_PLAN.md)). Anything needing money, external accounts or public release
waits for the founder.

| Phase | Scope | Status | What's done | What's next | Needs the founder? |
| --- | --- | --- | --- | --- | --- |
| 0 Discovery | Audit, inventory, architecture, decisions | **Done** | SYSTEM_AUDIT, MASTER_ARCHITECTURE, ADRs | Re-run when large changes land | No |
| 1 Core foundation | Schemas, provider interfaces, events, database, demo mode, observability | **Mostly done** | Provider registry + guard, event envelope + quality + log, SYS monitor, demo mode (existing) | Database (ADR-005) | Yes, for a database |
| 2 Financial data | Market, macro, SEC, news, history | Partial | Alpaca/demo, FRED with first-release dates (point in time), SEC XBRL + filings, news | Quarterly XBRL; dividends/splits events through the envelope | Keys for live runs |
| 3 Quant research | Strategies, framework, model registry, ensemble, risk, backtesting, experiments | Largely done | 21 strategies, ML, model registry with history, counsel ensemble with abstention and attribution, risk, evidence stats, research log with import, EVID | PBO (CSCV); Black-Litterman | No |
| 4 Alternative intelligence | Satellite, geospatial, shipping, energy, weather, agriculture | Not started | — | Choose 1 open dataset with a clear link to a tested hypothesis (e.g. EIA energy inventories or NOAA weather) | Yes: dataset choice, licensing, possibly cost |
| 5 Knowledge graph | Entities, relationships, provenance, queries | Seeded | SEC-sourced graph (company, securities, industry, regions, former names, filings) with per-edge provenance; REL panel; related-by-industry/region queries | Supplier/customer links need a licensed source; persistence needs a database | Yes, for data and a database |
| 6 AI orchestration | Providers, agents, tools, verification | Foundations | Model policy, cost/latency tracking, labelled statements | Add a second task only with a measurable workflow (e.g. "explain this evidence report") | No |
| 7 Document intelligence | PDF, XBRL, statements, legal docs, search, citations | Partial (XBRL facts) | XBRL extraction with filing dates | Filing text retrieval with passage citations for one filing type (10-K risk factors) | No |
| 8 Professional terminal | Workspaces, charts, research panels, command bar, telemetry | Mostly done | Configurable terminal (layouts, 1–9 panels, resize, drag, saved workspaces, keyboard), command line, SYS, INV, REL | Free-form border resizing if users ask | No |
| 9 Business readiness | Usage analytics, cost controls, workflows, packaging | Mostly done | Product metrics, founder dashboard, AI caps and cost tracking | Pricing only after retention evidence | Yes, pricing |
| 10 Hardening | Tests, performance, security, deployment, docs | Ongoing | 166 unit tests, 20 browser suites, CI on GitHub Actions, CSP, rate limits, privacy and terms pages | Load testing on a preview deployment | Public release |

## Why alternative data and agents are not first

- The wedge customer (quant coders validating their own backtests) hasn't been interviewed yet; satellite or
  shipping data would be speculative breadth (YC priority 10) and usually paid or licence-restricted.
- Every alternative-data feature must connect to a testable hypothesis and the evidence engine, otherwise it is a
  "fake live indicator" by the directive's own §23.1.

## Definition of done (applies to every item)

Purpose documented, interfaces defined, working, connected data flow, error handling, security addressed, tests
pass, integrated into the UI where applicable, limitations documented (directive §23.2).
