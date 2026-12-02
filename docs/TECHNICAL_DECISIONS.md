# Technical decisions (ADR log)

Architecture decisions for the Universal Intelligence directive, in the format its §2.3 asks for. Earlier product
and engineering decisions are in [../DECISIONS.md](../DECISIONS.md); this file continues from there.

### ADR-001 Keep the flat, no-build structure (no monorepo conversion)
- **Current:** root-level pure modules, `api/` handlers, `ui/` modules; no bundler; Vercel functions.
- **Problem:** the directive proposes `apps/`, `packages/`, `src/…`.
- **Alternatives:** full monorepo with workspaces and a bundler; gradual `src/` move; keep flat and add domain folders.
- **Migration cost:** a move touches every import (~70 files) and the static allow-list, for no user-visible gain.
- **Decision:** keep flat; add a domain folder only when it has real code (`ingestion/` now). The directive itself says
  not to force the conversion.

### ADR-002 Provider calls go through one guard with a circuit breaker
- **Problem:** a failing provider slowed every request and failures were invisible.
- **Alternatives:** per-endpoint retry code; a library (none allowed: zero runtime deps); a shared guard.
- **Decision:** `ingestion/providers.js` `guarded()`: latency samples, error classification, 5 consecutive failures
  open the circuit for 60 s, then one trial call. In-process state is acceptable because it is observability, not
  correctness; it is labelled per-process in the UI.
- **Security:** status reports booleans and messages, never keys.

### ADR-003 Event envelope adopted incrementally, starting with FRED
- **Problem:** the directive wants standardised, bitemporal, idempotent events with quarantine.
- **Decision:** a pure envelope + quality engine + versioned log, used first where it changes outcomes (macro data,
  where revisions and units matter). Bars keep `dataquality.js` until a database exists to hold their history.
- **Limitation:** FRED "publishedAt" is not yet the first-release date (needs ALFRED vintages); availability falls
  back to ingestion time, which is conservative (never earlier than real).

### ADR-004 No multi-agent orchestration yet
- **Problem:** the directive asks for 13 specialist agents and an orchestrator.
- **Decision:** not built. Compass has one AI task (ASK). Agents would need tools and data that don't exist yet
  (documents, graph, accounting beyond screens), and both YC directives say to add agents only when they measurably
  improve a workflow. What *was* built is the shared layer any future agent needs: model policy per task, cost and
  latency tracking, labelled outputs (Data / Calculated / Model estimate / Interpretation).

### ADR-005 No database yet
- **Problem:** knowledge graph, event history and workspaces eventually need persistence.
- **Alternatives:** PostgreSQL (+PostGIS), SQLite, Upstash Redis (already optional), browser storage.
- **Decision:** none now. There are no accounts, computation runs in the browser, and Vercel functions are stateless.
  When accounts or the graph arrive, PostgreSQL (managed, e.g. via Vercel Marketplace) is the default choice;
  it requires the founder's approval because it costs money and creates an external account.

### ADR-006 Accounting screens use book-equity Altman Z'' and Beneish M
- **Why:** both are computable from SEC XBRL alone (no market price, no paid data), widely taught, and explainable.
- **Guardrails:** inputs shown, "screening not evidence" note, missing inputs reported rather than guessed, models'
  unsuitability for financial firms stated.

### ADR-007 No mock AI provider in demo mode
- **Problem:** §20 asks for a mock AI provider in demonstration mode.
- **Decision:** not built. Without a key, ASK says it is off. A fake answer generator would produce "artificial
  AI-generated insights", which the YC directive forbids and users could mistake for analysis. Tests mock the
  provider instead.

### ADR-008 Point-in-time macro from FRED first releases
- **Problem:** revised macro values leak hindsight into historical analysis.
- **Decision:** fetch monthly series twice (latest and `output_type=4` first releases). First releases become events
  with `publishedAt` = the release date; differing latest values become revisions available from fetch time.
  `?asOf=` answers from what was published by that date. Daily yields are not double-fetched (rarely revised).

### ADR-009 Knowledge graph starts with SEC self-reported facts only
- **Problem:** the directive wants supplier, customer and facility relationships with provenance.
- **Decision:** seed only from EDGAR submissions (company, tickers, SIC industry, regions, former names, key filings);
  each edge records source URL, field, time, validity and verification. No language-model-inferred edges (the
  directive forbids them). Built per request and merged in the browser; persistence waits for ADR-005.

### ADR-010 Investigations and model history as files, not a service
- **Decision:** investigations live in the browser with Markdown export; research-log export/import is validated;
  model registry history is an append-only `models/history.json` written by `npm run train`. Simple, reviewable in
  git, no new infrastructure.
