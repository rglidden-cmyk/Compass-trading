# Master architecture

How the directive's eight layers (§3.2) map onto the code that exists. The directive's folder layout (§3.1:
`apps/`, `packages/`, `src/…`) is explicitly optional; Compass keeps its flat, no-build structure (ADR-001) and adds
domain folders only when a domain has real code. Structural detail for the existing app is in
[engineering/ARCHITECTURE.md](engineering/ARCHITECTURE.md).

## Layers → code

| Layer | Directive meaning | In Compass today | Status |
| --- | --- | --- | --- |
| 1 Source acquisition | Collect external information | `api/market.js`, `api/fundamentals.js`, `api/filings.js`, `api/macro.js`, `api/ask.js`, all calls through `ingestion/providers.js` `guarded()` | Built for 4 providers |
| 2 Normalization | Provider formats → standard events | Per-provider normalisers (bars, XBRL years, filings); `ingestion/events.js` envelope used for FRED | Partial |
| 3 Storage | Raw, normalised, history | Browser IndexedDB price cache; in-memory event log; Upstash for counters/analytics | Partial (no database; ADR-005) |
| 4 Intelligence | Entities, events, features, relationships | Features (`learn.js`, `factors.js`), regime, accounting screens | Partial (no entity graph) |
| 5 Research | Models, calculations, statistics | `strategies.js`, `core.js`, `portfolio.js`, `stats.js`, `evaluate.js`, `validate.js`, `counsel.js`, `audit.js` | Built |
| 6 Orchestration | Agents, workflows, tools | Worker job runner (`backtest.worker.js`, `ui/btworker.js`); single AI task with policy (`ingestion/ai.js`) | Minimal by design (ADR-004) |
| 7 Presentation | Terminal | `ui/*`: Simple / Chart / six-panel Terminal, command line, SYS monitor | Built |
| 8 Governance | Permissions, audit logs, model versions, provenance, validation | Provenance on data and experiments, evidence gates, CSP, rate limits, admin token | Partial (no accounts, no model registry) |

## Data flow (as built)

```
Alpaca / SEC / FRED / Anthropic ──guarded()──► api/* normalisers ──► JSON with provenance + quality
                                                    │
                                    FRED ──► ingestion/events.js (envelope, checks, quarantine, versioned log)
Browser: fetchcache (memory + IndexedDB) ──► worker: features → models/strategies → ensemble/counsel
         → risk + evidence statistics → research log / evidence report → ASK (labelled synthesis)
Server counters (providers, AI) + tab counters (cache, jobs) ──► /api/system ──► SYS panel
```

## Interfaces (stable contracts)

- **Provider call:** `guarded(providerId, () => Promise<T>)`; registry entry in `REGISTRY`; status via
  `providerStatus(configured)`.
- **Event:** `makeEvent({type, source, entities, observedAt, publishedAt, ingestedAt, value, raw, geo, confidence,
  provenance})`; `checkEvents(events, {now, range, maxAgeDays, jumpZ, policy})`; `EventLog.add/latest/asOf`.
- **AI call:** `modelFor(task)`; `recordAI({task, model, inputTokens, outputTokens, latencyMs, ok, error})`.
- **Worker job:** `runBacktestJob({type, ...})` with types run, optimize, multi, portfolio, counsel, scan, regime,
  evidence.
- **Evidence:** `parseReturnsCsv(text)` → `evidenceReport(parsed, {trials, holdoutStart})`.

## Where future domains go

When a domain from the directive gets real code it gets a top-level folder beside `ingestion/`
(e.g. `documents/`, `graph/`), keeping pure modules testable in Node and the browser. Nothing is created empty.
