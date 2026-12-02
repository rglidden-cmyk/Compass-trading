# Progress log (read this first when resuming)

Session continuity file required by the "Universal Intelligence Platform" directive (v3, §1.3 and §23.4). Newest
entry first. When resuming: read this file, then `git log -5`, then run `npm test` before changing anything.

## 2026-12-01 (evening): Universal Intelligence directive, Phase 0–1 slice

**State at stop:** `main` green: 151 unit tests pass; 16 of 17 browser suites pass (`ui_a11y` cannot run in the
agent environment because `axe-core` is not installed and package installs are blocked; it is not a code failure).

**Completed this session**
- Resumed the paused work, fixed its last failing test, committed and pushed (`427ff98`): evidence report v2
  (weekly/monthly, minimum backtest length, holdout needed, factor-adjusted alpha, share links, research-log
  records) and the full product-metrics set.
- Phase 0: repository audit and capability matrix ([SYSTEM_AUDIT.md](SYSTEM_AUDIT.md)); architecture mapping
  ([MASTER_ARCHITECTURE.md](MASTER_ARCHITECTURE.md)); plan ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md));
  decisions ([TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md)); limitations ([KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)).
- Phase 1 foundations, all connected to real data flows:
  - `ingestion/providers.js`: provider registry (Alpaca, SEC EDGAR, FRED, Anthropic, demo) with coverage, auth,
    rate limits, licence; `guarded()` health tracking, error classification and circuit breaker, wired into every
    outbound call (`api/_lib.js`, `api/fundamentals.js`, `api/filings.js`, `api/macro.js`, `api/ask.js`).
  - `ingestion/events.js`: standard event envelope (bitemporal timestamps, schema version, provenance), quality
    engine with configurable quarantine policy, idempotent versioned event log. Used by `/api/macro` for FRED.
  - `ingestion/ai.js`: task-based model policy (`AI_MODEL_<TASK>`), per-request token/latency/failure tracking,
    cost estimate when prices are configured. ASK now records usage and labels Data / Calculated / Model estimate /
    Interpretation.
  - `/api/system` + **SYS System monitor** panel: provider health, circuit state, latency, last error, the
    processing pipeline with honest built/partial status, this tab's cache and worker counters, AI usage (admin),
    and a **Founder metrics** tab (product dashboard from `/api/event`).
  - `audit.js`: Altman Z'' and Beneish M-score screens from SEC XBRL, shown in **FA** with inputs and a
    "not evidence of wrongdoing" note. New XBRL concepts added to `api/fundamentals.js`.
- Docs for the YC master prompt (document 7): [STARTUP_MASTER_PLAN.md](STARTUP_MASTER_PLAN.md),
  [INITIAL_MARKET_SELECTION.md](INITIAL_MARKET_SELECTION.md), competitor profiles for Finviz, Bloomberg, Koyfin.

**Files changed:** `ingestion/*` (new), `api/system.js` (new), `audit.js` (new), `ui/system-view.js` (new),
`api/_lib.js`, `api/ask.js`, `api/fundamentals.js`, `api/filings.js`, `api/macro.js`, `fetchcache.js`, `ui/data.js`,
`ui/btworker.js`, `ui/nav.js`, `ui/panels/registry.js`, `ui/panels/market.js`, `core.js`, `server.js`, `styles.css`,
tests `test/system.test.js`, `test/audit.test.js`, `test/ui_system.py`, docs listed above.

**Tests executed:** `npm test` (151/151), `npm run test:ui` (16/17; a11y environment-blocked).

**Next task (in order, see IMPLEMENTATION_PLAN.md):**
1. Point-in-time FRED vintages (ALFRED `output_type=4`) so macro features have true first-release dates.
2. Model registry as a first-class module (the pooled ML model, its version, training window, features, metrics).
3. Ensemble abstention made explicit in the counsel output ("no reliable signal") with attribution record.
4. Research workspace ("investigations": question, sources, calculations, notes, conclusion) built on the research log.
5. Knowledge-graph seed limited to SEC-sourced relationships (company ↔ filings ↔ facts), with provenance.

**Blocked on the founder:** real API keys for live runs (Alpaca, FRED, Anthropic), Upstash for persistent metrics,
ECC and Department of Internal Affairs links, choice of any paid data (satellite, shipping, options), and whether
the platform breadth in this directive should change the quant-coder wedge decided on 2026-12-01.

## 2026-12-01 (afternoon): YC directive v3.0 and wedge decision

Analytics and feedback, startup docs, founder chose quant coders, EVID evidence report and CLI. See git history
`4e19113`, `ac487d6` and DECISIONS.md.
