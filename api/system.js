// GET /api/system -> live operational state of this server (directive v3 §14): every registered provider with its
// configuration, health, circuit state, latency and last error, plus the processing pipeline and which stages
// actually exist. With "Authorization: Bearer <ADMIN_TOKEN>" it also returns AI usage and cost.
// Everything here is observed by this server process since it started; nothing is simulated.
import { hasAlpaca, hasAnthropic, send } from './_lib.js';
import { hasAnyAI, providerOrder } from '../ingestion/llm.js';
import { hasFred } from './macro.js';
import { adminOk } from './event.js';
import { providerStatus } from '../ingestion/providers.js';
import { aiSummary } from '../ingestion/ai.js';

const STARTED = Date.now();

/** The processing pipeline from the directive, with what Compass really has at each stage. */
export const PIPELINE = [
  { stage: 'Global data', status: 'partial', detail: 'Market (Alpaca or demo), filings (SEC EDGAR), macro (FRED). No satellite, shipping, energy, weather or agriculture sources yet.' },
  { stage: 'Provider adapters', status: 'built', detail: 'Registry, health tracking and circuit breaker in ingestion/providers.js' },
  { stage: 'Normalization', status: 'partial', detail: 'Bars, fundamentals and FRED observations are normalised per provider; a shared event envelope exists in ingestion/events.js and is used for macro observations' },
  { stage: 'Event processing', status: 'partial', detail: 'Idempotent, versioned event log with quality checks and quarantine; FRED first releases and revisions (point in time); no queue or streaming (not needed at current load)' },
  { stage: 'Knowledge graph', status: 'partial', detail: 'SEC-reported company facts and filings with provenance (graph.js, REL panel); no supplier, customer or facility links yet' },
  { stage: 'Feature engineering', status: 'built', detail: '15 ML features, factor scores, regime inputs (learn.js, counsel.js, regime.js), run in the browser worker' },
  { stage: 'Quant models', status: 'built', detail: '21 strategies, logistic + boosted stumps, portfolio engine, evidence statistics' },
  { stage: 'Ensemble', status: 'built', detail: 'Counsel factor blend with explicit abstention and attribution; model registry for every model used' },
  { stage: 'Risk validation', status: 'built', detail: 'risk.js metrics, paper-trading limits, evidence gates' },
  { stage: 'AI synthesis', status: 'built', detail: 'ASK, grounded in Compass data, labelled Data / Calculated / Model estimate / Interpretation' },
  { stage: 'Research output', status: 'built', detail: 'Evidence reports, research log (export/import), investigations with cited conclusions, share links' },
];

export function systemState(req, now = Date.now()) {
  const configured = { alpaca: hasAlpaca(), sec: true, fred: hasFred(), anthropic: hasAnthropic(), groq: Boolean(process.env.GROQ_API_KEY), ai: hasAnyAI(), aiProvider: providerOrder()[0] || null, demo: !hasAlpaca() };
  const out = {
    generatedAt: new Date(now).toISOString(), uptimeSeconds: Math.round((now - STARTED) / 1000),
    scope: 'This server process only (resets on restart; each serverless instance has its own).',
    providers: providerStatus(configured, now), pipeline: PIPELINE,
  };
  if (adminOk(req.headers?.authorization)) out.ai = aiSummary(now);
  return out;
}

export default function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'GET only' });
  return send(res, 200, systemState(req));
}
