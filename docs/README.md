# Compass documentation

Start with the [project README](../README.md) for what Compass is and its results. The files below are grouped by what
you want to do. Everything under **Current** describes the code as it is now. **History** is kept for the record and
may mention features that have since been removed.

## Current

### Understand the algorithm

| Read | For |
| --- | --- |
| [ALGORITHM.md](ALGORITHM.md) | **Start here.** The exact rules, the frozen settings, every version in the paper record, all evidence so far, known limitations, and how a challenger can replace the champion |
| [engineering/QUANT_METHODOLOGY.md](engineering/QUANT_METHODOLOGY.md) | The same rules as equations, with every option the engine supports |
| [research/LITERATURE.md](research/LITERATURE.md) | The published research each part comes from |

### Change the algorithm

| Read | For |
| --- | --- |
| [RESEARCH_PROTOCOL.md](RESEARCH_PROTOCOL.md) | **Start here.** The five rules, which data may be used for what, and the path from idea to champion |
| [research/EXPERIMENTS.md](research/EXPERIMENTS.md) | Every pre-registered study and its result (A-001 onward) |
| [research/ROADMAP.md](research/ROADMAP.md) | Ideas not yet tested |
| [ALGO_IMPROVEMENT_PLAYBOOK.md](ALGO_IMPROVEMENT_PLAYBOOK.md) | The long-form reasoning: why backtests mislead and how to improve a strategy honestly. Written for the earlier single-fund model; its methods still apply |

### Use the checker

| Read | For |
| --- | --- |
| [VERIFY_METHOD.md](VERIFY_METHOD.md) | How Compass Verify reaches a verdict and a skill score |
| [api/openapi.yaml](api/openapi.yaml) | The API (`POST /api/verify`) |
| [`clients/python/`](../clients/python/) | The Python client |

### Run and maintain it

| Read | For |
| --- | --- |
| [SETUP.md](../SETUP.md) | Keys, local commands, deployment and the GitHub Actions |
| [PROGRESS.md](PROGRESS.md) | What was done, newest first. Read it first when resuming work |
| [CHANGELOG.md](../CHANGELOG.md) | Changes to the site and the code |
| [SECURITY.md](../SECURITY.md) | Keys, data handling and reporting a problem |

### The business

| Read | For |
| --- | --- |
| [ONE_PAGER.md](ONE_PAGER.md) | Compass on one page |
| [startup/YC_APPLICATION_DRAFT.md](startup/YC_APPLICATION_DRAFT.md) | The YC application draft |
| [startup/BUYER_DISCOVERY_PLAN.md](startup/BUYER_DISCOVERY_PLAN.md) | Who might buy it and how to find out |
| [startup/PRICING_PLAN.md](startup/PRICING_PLAN.md) | Pricing hypotheses |
| [startup/LEGAL_CHECKLIST.md](startup/LEGAL_CHECKLIST.md) | Questions for a lawyer |
| [startup/COMPETITIVE_ANALYSIS.md](startup/COMPETITIVE_ANALYSIS.md) | Competitors |
| [startup/EXPERIMENT_REGISTRY.md](startup/EXPERIMENT_REGISTRY.md) | Business and product experiments |
| [customers/](customers/) | Interview template, discovery log, university outreach |

## History

The other files in [`startup/`](startup/) and [`prompts/`](prompts/) come from the earlier, broader product (a
research terminal with a markets page, a strategy lab and AI counsel). They are kept for history. Where they describe
features or plans, the current files above take precedence.
