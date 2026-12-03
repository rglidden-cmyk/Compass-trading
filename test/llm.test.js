import test from 'node:test';
import assert from 'node:assert/strict';
import { chat, providerOrder, hasAnyAI } from '../ingestion/llm.js';
import { _resetProviders } from '../ingestion/providers.js';

const KEYS = ['AI_PROVIDER', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'ANTHROPIC_API_KEY', 'OLLAMA_URL', 'GROQ_MODEL'];
function clean() { for (const k of KEYS) delete process.env[k]; _resetProviders(); }
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('provider order: AI_PROVIDER first, then others with keys; nothing configured means no AI', () => {
  clean();
  assert.equal(hasAnyAI(), false);
  process.env.GROQ_API_KEY = 'g'; process.env.ANTHROPIC_API_KEY = 'a';
  assert.deepEqual(providerOrder(), ['groq', 'anthropic']);
  process.env.AI_PROVIDER = 'anthropic';
  assert.deepEqual(providerOrder(), ['anthropic', 'groq']);
  process.env.AI_PROVIDER = 'gemini'; // chosen but no key: skipped
  assert.deepEqual(providerOrder(), ['groq', 'anthropic']);
  clean();
});

test('groq: OpenAI-style request, bearer key in header only, parsed answer and usage', async () => {
  clean();
  process.env.AI_PROVIDER = 'groq'; process.env.GROQ_API_KEY = 'secret-groq-key';
  let seen;
  globalThis.fetch = async (url, opts) => { seen = { url: String(url), opts }; return json({ choices: [{ message: { content: 'Hello from Groq.' } }], usage: { prompt_tokens: 12, completion_tokens: 5 } }); };
  const out = await chat({ system: 'SYS', user: 'Q', maxTokens: 700 });
  assert.equal(seen.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(seen.opts.headers.authorization, 'Bearer secret-groq-key');
  const body = JSON.parse(seen.opts.body);
  assert.equal(body.messages[0].role, 'system');
  assert.equal(body.messages[1].content, 'Q');
  assert.equal(body.reasoning_effort, 'low');
  assert.ok(!seen.url.includes('secret'));
  assert.deepEqual([out.ok, out.provider, out.text, out.inputTokens, out.outputTokens], [true, 'groq', 'Hello from Groq.', 12, 5]);
  clean();
});

test('a 429 from the first provider falls back to the next; errors never contain keys', async () => {
  clean();
  process.env.AI_PROVIDER = 'groq'; process.env.GROQ_API_KEY = 'gk-123'; process.env.GEMINI_API_KEY = 'gem-456';
  globalThis.fetch = async (url) => (String(url).includes('groq') ? json({ error: { message: 'rate limited' } }, 429)
    : json({ choices: [{ message: { content: 'Gemini answer' } }] }));
  const out = await chat({ system: 's', user: 'u' });
  assert.equal(out.provider, 'gemini');
  assert.equal(out.text, 'Gemini answer');
  globalThis.fetch = async () => json({ error: { message: 'Invalid API key' } }, 401);
  const bad = await chat({ system: 's', user: 'u' });
  assert.equal(bad.ok, false);
  assert.equal(bad.status, 401);
  assert.ok(!JSON.stringify(bad).includes('gk-123') && !JSON.stringify(bad).includes('gem-456'));
  clean();
});

test('empty answers and network failures are reported, not returned as blank text', async () => {
  clean();
  process.env.GROQ_API_KEY = 'k';
  globalThis.fetch = async () => json({ choices: [{ message: { content: '' } }] });
  assert.equal((await chat({ system: 's', user: 'u' })).ok, false);
  globalThis.fetch = async () => { throw new Error('ECONNRESET'); };
  const out = await chat({ system: 's', user: 'u' });
  assert.equal(out.ok, false);
  assert.match(out.error, /ECONNRESET/);
  clean();
});
