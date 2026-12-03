// Chat providers for ASK. One small adapter so Compass can use a free provider (Groq, Gemini, OpenRouter, a local
// Ollama) or Anthropic, chosen with AI_PROVIDER in .env. No SDKs: plain fetch.
//
//   AI_PROVIDER=groq            (or anthropic | gemini | openrouter | ollama). Unset: the first provider with a key.
//   GROQ_API_KEY=...            console.groq.com -> API Keys (free tier, no card)
//   GROQ_MODEL=...              optional; default below
//   GEMINI_API_KEY / OPENROUTER_API_KEY / ANTHROPIC_API_KEY, OLLAMA_URL (+ OLLAMA_MODEL) likewise.
//
// If the chosen provider returns 429 or 5xx (rate limit or outage), the next configured provider is tried.
// Keys are only ever sent in request headers to the provider's own host, and never appear in errors or logs.
import { guarded } from './providers.js';
import { modelFor } from './ai.js';

export const PROVIDERS = {
  groq: {
    label: 'Groq', kind: 'openai', base: () => 'https://api.groq.com/openai/v1', key: 'GROQ_API_KEY',
    model: () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
  },
  gemini: {
    label: 'Google Gemini', kind: 'openai', base: () => 'https://generativelanguage.googleapis.com/v1beta/openai', key: 'GEMINI_API_KEY',
    model: () => process.env.GEMINI_MODEL || 'gemini-flash-latest',
  },
  openrouter: {
    label: 'OpenRouter', kind: 'openai', base: () => 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY',
    model: () => process.env.OPENROUTER_MODEL || 'openai/gpt-oss-120b:free',
  },
  ollama: {
    label: 'Ollama (local)', kind: 'openai', base: () => (process.env.OLLAMA_URL || '').replace(/\/$/, ''), key: null,
    model: () => process.env.OLLAMA_MODEL || 'llama3.1',
  },
  anthropic: {
    label: 'Anthropic', kind: 'anthropic', base: () => 'https://api.anthropic.com/v1', key: 'ANTHROPIC_API_KEY',
    model: () => modelFor('ask'),
  },
};

const isConfigured = (id) => {
  const p = PROVIDERS[id];
  if (!p) return false;
  if (id === 'ollama') return Boolean(process.env.OLLAMA_URL);
  return Boolean(process.env[p.key]);
};

/** Configured providers in the order they'll be tried: AI_PROVIDER first, then the rest with keys. */
export function providerOrder() {
  const want = String(process.env.AI_PROVIDER || '').toLowerCase().trim();
  const rest = Object.keys(PROVIDERS).filter((id) => id !== want && isConfigured(id));
  return isConfigured(want) ? [want, ...rest] : rest;
}

export const hasAnyAI = () => providerOrder().length > 0;

class RetryableError extends Error {}

async function callOne(id, { system, user, maxTokens }) {
  const p = PROVIDERS[id];
  const model = p.model();
  const key = p.key ? process.env[p.key] : null;
  let url, headers, body;
  if (p.kind === 'anthropic') {
    url = `${p.base()}/messages`;
    headers = { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' };
    body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] };
  } else {
    url = `${p.base()}/chat/completions`;
    headers = { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) };
    // Reasoning models (gpt-oss) spend tokens thinking before answering: give them room and keep the effort low.
    const reasoning = /gpt-oss/.test(model);
    body = {
      model,
      max_tokens: reasoning ? Math.max(maxTokens * 3, 2000) : maxTokens,
      temperature: 0.3,
      ...(reasoning && id === 'groq' ? { reasoning_effort: 'low' } : {}),
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    };
  }
  const r = await guarded(id, () => fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
    .then((x) => { if (x.status >= 500 || x.status === 429) throw new RetryableError(`${p.label} ${x.status}`); return x; }));
  const out = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = out?.error?.message || out?.error || r.status;
    return { ok: false, provider: id, model, status: r.status, error: String(msg).slice(0, 200) };
  }
  if (p.kind === 'anthropic') {
    const text = (out.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return { ok: true, provider: id, model, text, inputTokens: out?.usage?.input_tokens ?? null, outputTokens: out?.usage?.output_tokens ?? null };
  }
  const text = String(out?.choices?.[0]?.message?.content || '').trim();
  if (!text) return { ok: false, provider: id, model, status: 502, error: 'Empty answer from the model' };
  return { ok: true, provider: id, model, text, inputTokens: out?.usage?.prompt_tokens ?? null, outputTokens: out?.usage?.completion_tokens ?? null };
}

/**
 * Ask the configured providers in order. Returns the first success, or the last failure with ok: false.
 * Network errors, 429 and 5xx move on to the next provider; other errors (bad key, bad request) stop.
 */
export async function chat({ system, user, maxTokens = 700 }) {
  const order = providerOrder();
  if (!order.length) return { ok: false, status: 503, error: 'No AI provider is configured' };
  let last = null;
  for (const id of order) {
    try {
      const res = await callOne(id, { system, user, maxTokens });
      if (res.ok) return res;
      last = res;
      if (res.status !== 502) return res; // a real error from this provider (e.g. bad key): don't hide it
    } catch (e) {
      last = { ok: false, provider: id, model: PROVIDERS[id].model(), status: 503, error: String(e?.message || e).slice(0, 200) };
    }
  }
  return last;
}
