# Compass documentation

**Resuming work? Start with [PROGRESS.md](PROGRESS.md). For a long improvement session, paste [prompts/SUPER_PROMPT_HOME.txt](prompts/SUPER_PROMPT_HOME.txt) into Claude Code (see [prompts/README.md](prompts/README.md)).**

## Compass Verify (the product)

| Topic | File |
| --- | --- |
| Exactly how verdicts and the skill score are computed | [VERIFY_METHOD.md](VERIFY_METHOD.md) |
| API reference | [api/openapi.yaml](api/openapi.yaml) |
| Algorithm improvement manual (training, holdout, ideas) | [ALGO_IMPROVEMENT_PLAYBOOK.md](ALGO_IMPROVEMENT_PLAYBOOK.md) |
| YC application draft (B2B verification) | [startup/YC_APPLICATION_DRAFT.md](startup/YC_APPLICATION_DRAFT.md) |
| Buyer discovery plan (10 conversations) | [startup/BUYER_DISCOVERY_PLAN.md](startup/BUYER_DISCOVERY_PLAN.md) |
| Pricing hypotheses (B2B) | [startup/PRICING_PLAN.md](startup/PRICING_PLAN.md) |
| Questions for a lawyer | [startup/LEGAL_CHECKLIST.md](startup/LEGAL_CHECKLIST.md) |

One authoritative file per topic. If two files disagree, the one listed here for that topic wins and the other
should be fixed.

## Company and product (`startup/`)

| Topic | File |
| --- | --- |
| What Compass is, stage, team | [startup/COMPANY_OVERVIEW.md](startup/COMPANY_OVERVIEW.md) |
| Mission, strategy, bets, risks | [startup/COMPANY_STRATEGY.md](startup/COMPANY_STRATEGY.md) |
| Market, market size (TAM/SAM/SOM), data licensing | [startup/MARKET_ANALYSIS.md](startup/MARKET_ANALYSIS.md) |
| Segment scoring matrix | [startup/SEGMENT_ANALYSIS.md](startup/SEGMENT_ANALYSIS.md) |
| Initial wedge (now: firms that fund or list traders; see YC_APPLICATION_DRAFT) | [startup/INITIAL_WEDGE.md](startup/INITIAL_WEDGE.md) |
| Competitors and alternatives | [startup/COMPETITIVE_ANALYSIS.md](startup/COMPETITIVE_ANALYSIS.md) |
| Feature-by-feature product audit | [startup/PRODUCT_AUDIT.md](startup/PRODUCT_AUDIT.md) |
| MVP definition, journey, scope | [startup/MVP_SPECIFICATION.md](startup/MVP_SPECIFICATION.md) |
| Prioritised work (single list) | [startup/MASTER_BACKLOG.md](startup/MASTER_BACKLOG.md) |
| Roadmap phases and exit tests | [startup/PRODUCT_ROADMAP.md](startup/PRODUCT_ROADMAP.md) |
| Metric definitions, analytics, privacy of events | [startup/PRODUCT_METRICS.md](startup/PRODUCT_METRICS.md) |
| Customer discovery process, problem library, objections | [startup/CUSTOMER_DISCOVERY.md](startup/CUSTOMER_DISCOVERY.md) |
| First 10 / first 100 users | [startup/GROWTH_STRATEGY.md](startup/GROWTH_STRATEGY.md) |
| Pricing hypotheses | [startup/PRICING_RESEARCH.md](startup/PRICING_RESEARCH.md) |
| Cost model | [startup/UNIT_ECONOMICS.md](startup/UNIT_ECONOMICS.md) |
| Business and product experiments | [startup/EXPERIMENT_REGISTRY.md](startup/EXPERIMENT_REGISTRY.md) |
| Earlier YC draft (individual quant coders; superseded by YC_APPLICATION_DRAFT) | [startup/YC_APPLICATION_PROFILE.md](startup/YC_APPLICATION_PROFILE.md) |

## Customer research (`customers/`)

| Topic | File |
| --- | --- |
| Interview script | [customers/INTERVIEW_TEMPLATE.md](customers/INTERVIEW_TEMPLATE.md) |
| Interview log (one row per interview; currently empty) | [customers/discovery-log.csv](customers/discovery-log.csv) |

## Engineering (`engineering/`)

| Topic | File |
| --- | --- |
| Structure, state, key decisions | [engineering/ARCHITECTURE.md](engineering/ARCHITECTURE.md) |
| Repository audit and debt register | [engineering/TECHNICAL_DEBT.md](engineering/TECHNICAL_DEBT.md) |
| How to test, what's covered, rules | [engineering/TESTING.md](engineering/TESTING.md) |
| Threat model and controls | [engineering/SECURITY.md](engineering/SECURITY.md) |
| Data sources, flow, provenance | [engineering/DATA_ARCHITECTURE.md](engineering/DATA_ARCHITECTURE.md) |
| Research standards and claim gates | [engineering/QUANT_METHODOLOGY.md](engineering/QUANT_METHODOLOGY.md) |
| Release, deploy, launch checklist | [engineering/RELEASE_PROCESS.md](engineering/RELEASE_PROCESS.md) |

## Elsewhere in the repository

| Topic | File |
| --- | --- |
| Formulas, strategies, model card, statistics | [../README.md](../README.md) |
| Research-quality findings and their status | [../AUDIT.md](../AUDIT.md) |
| Decision log | [../DECISIONS.md](../DECISIONS.md) |
| Keys, local run, Vercel | [../SETUP.md](../SETUP.md) |

## Where the directive's other file names live

`docs/market/SEGMENT_ANALYSIS.md`, `INITIAL_WEDGE.md` → `startup/`; `docs/market/COMPETITIVE_ALTERNATIVES.md` →
`startup/COMPETITIVE_ANALYSIS.md`; `docs/business/MARKET_SIZE.md` → `startup/MARKET_ANALYSIS.md`;
`docs/customers/CUSTOMER_DISCOVERY.md`, `PROBLEM_LIBRARY.md`, `OBJECTIONS.md` → `startup/CUSTOMER_DISCOVERY.md`.

## Platform engineering (Universal Intelligence directive)

| Topic | File |
| --- | --- |
| Session continuity: done, current, next, blocked | [PROGRESS.md](PROGRESS.md) |
| Capability matrix and verification of existing features | [SYSTEM_AUDIT.md](SYSTEM_AUDIT.md) |
| Eight layers mapped to code, interfaces | [MASTER_ARCHITECTURE.md](MASTER_ARCHITECTURE.md) |
| Phases 0–10 with status | [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) |
| Architecture decision records (continues ../DECISIONS.md) | [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) |
| What Compass doesn't do yet | [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) |

## YC master prompt file names (document 7)

| Name in the prompt | Authoritative file |
| --- | --- |
| docs/STARTUP_MASTER_PLAN.md | [STARTUP_MASTER_PLAN.md](STARTUP_MASTER_PLAN.md) |
| docs/INITIAL_MARKET_SELECTION.md | [INITIAL_MARKET_SELECTION.md](INITIAL_MARKET_SELECTION.md) |
| docs/CUSTOMER_DISCOVERY.md | [startup/CUSTOMER_DISCOVERY.md](startup/CUSTOMER_DISCOVERY.md) (+ [customers/](customers/INTERVIEW_TEMPLATE.md)) |
| docs/MVP_SPECIFICATION.md | [startup/MVP_SPECIFICATION.md](startup/MVP_SPECIFICATION.md) |
| docs/PRODUCT_METRICS.md | [startup/PRODUCT_METRICS.md](startup/PRODUCT_METRICS.md) |
| docs/GROWTH_EXPERIMENTS.md | [startup/GROWTH_STRATEGY.md](startup/GROWTH_STRATEGY.md) and [startup/EXPERIMENT_REGISTRY.md](startup/EXPERIMENT_REGISTRY.md) |
| docs/COMPETITIVE_RESEARCH.md | [startup/COMPETITIVE_ANALYSIS.md](startup/COMPETITIVE_ANALYSIS.md) |
| docs/YC_STARTUP_PROFILE.md | [startup/YC_APPLICATION_PROFILE.md](startup/YC_APPLICATION_PROFILE.md) |
| docs/ENGINEERING_BACKLOG.md | [startup/MASTER_BACKLOG.md](startup/MASTER_BACKLOG.md) (P0–P3 and Deferred) and [engineering/TECHNICAL_DEBT.md](engineering/TECHNICAL_DEBT.md) |

## Archive (`archive/`)

Old one-off files kept for history: the original one-shot prompt and the PR #1 notes.
