// AI provider policy and cost tracking (directive v3 §10.5, §14, §18.4).
// - modelFor(task): task-specific model selection, configurable per task with AI_MODEL_<TASK>, falling back to
//   ASK_MODEL and then the default. Only tasks Compass actually runs are listed.
// - recordAI(): every model call records model, tokens, latency and outcome; aiSummary() reports requests, failure
//   rate, latency, tokens and estimated cost. Cost is only estimated when prices are configured
//   (AI_PRICE_IN_PER_MTOK / AI_PRICE_OUT_PER_MTOK, USD per million tokens): Compass doesn't hard-code prices that change.
// In-process state (resets on restart, per serverless instance).

export const DEFAULT_MODEL = 'claude-haiku-5-5';
export const TASKS = {
  ask: { purpose: 'Financial analysis: answer a question grounded in the counsel read, prices and news', maxTokens: 700 },
};

export function modelFor(task) {
  return process.env[`AI_MODEL_${task.toUpperCase()}`] || process.env.ASK_MODEL || DEFAULT_MODEL;
}

const MAX = 500;
const log = [];

export function priceConfig() {
  const pin = Number(process.env.AI_PRICE_IN_PER_MTOK), pout = Number(process.env.AI_PRICE_OUT_PER_MTOK);
  return Number.isFinite(pin) && pin >= 0 && Number.isFinite(pout) && pout >= 0 ? { inPerMTok: pin, outPerMTok: pout } : null;
}

export function costOf(inputTokens, outputTokens, prices = priceConfig()) {
  if (!prices) return null;
  return ((inputTokens || 0) * prices.inPerMTok + (outputTokens || 0) * prices.outPerMTok) / 1e6;
}

export function recordAI({ task, model, inputTokens = 0, outputTokens = 0, latencyMs, ok, error }, now = Date.now()) {
  log.push({ at: now, task, model, inputTokens, outputTokens, latencyMs, ok: Boolean(ok), error: error ? String(error).slice(0, 120) : null });
  if (log.length > MAX) log.shift();
}

export function aiSummary(now = Date.now(), windowMs = 24 * 3600000) {
  const xs = log.filter((x) => x.at > now - windowMs);
  const lat = xs.filter((x) => x.ok && Number.isFinite(x.latencyMs)).map((x) => x.latencyMs).sort((a, b) => a - b);
  const q = (p) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] : null);
  const tin = xs.reduce((s, x) => s + x.inputTokens, 0), tout = xs.reduce((s, x) => s + x.outputTokens, 0);
  const byModel = {};
  for (const x of xs) { byModel[x.model] ||= { requests: 0, failures: 0 }; byModel[x.model].requests++; if (!x.ok) byModel[x.model].failures++; }
  const cost = costOf(tin, tout);
  return {
    window: '24h (this server instance)', requests: xs.length, failures: xs.filter((x) => !x.ok).length,
    failureRatePct: xs.length ? Math.round((xs.filter((x) => !x.ok).length / xs.length) * 1000) / 10 : null,
    latencyMs: { p50: q(0.5), p95: q(0.95) }, tokens: { input: tin, output: tout },
    estimatedCostUsd: cost == null ? null : Math.round(cost * 10000) / 10000,
    costPerRequestUsd: cost == null || !xs.length ? null : Math.round((cost / xs.length) * 100000) / 100000,
    costNote: cost == null ? 'Set AI_PRICE_IN_PER_MTOK and AI_PRICE_OUT_PER_MTOK (USD per million tokens) to estimate cost.' : null,
    byModel, policy: Object.fromEntries(Object.entries(TASKS).map(([t, v]) => [t, { model: modelFor(t), ...v }])),
    lastErrors: xs.filter((x) => !x.ok).slice(-5).map((x) => ({ at: new Date(x.at).toISOString(), model: x.model, error: x.error })),
  };
}

export function _resetAI() { log.length = 0; }
