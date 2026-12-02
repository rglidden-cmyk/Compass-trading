import test from 'node:test';
import assert from 'node:assert/strict';
import { guarded, providerStatus, classifyError, CircuitOpenError, CIRCUIT, _resetProviders, REGISTRY } from '../ingestion/providers.js';
import { recordAI, aiSummary, costOf, modelFor, _resetAI } from '../ingestion/ai.js';
import { makeEvent, checkEvents, EventLog } from '../ingestion/events.js';

test('guarded records latency and outcome, opens the circuit after repeated failures, and half-opens later', async () => {
  _resetProviders();
  let t = 1000; const now = () => t;
  assert.equal(await guarded('alpaca', async () => { t += 30; return 1; }, now), 1);
  for (let i = 0; i < CIRCUIT.FAIL_THRESHOLD; i++) await assert.rejects(guarded('alpaca', async () => { throw new Error('Alpaca 503: down'); }, now));
  await assert.rejects(guarded('alpaca', async () => 1, now), CircuitOpenError);
  let st = providerStatus({ alpaca: true }, t).find((p) => p.id === 'alpaca');
  assert.equal(st.circuit, 'open');
  assert.equal(st.health, 'down');
  assert.equal(st.shortCircuited, 1);
  assert.equal(st.lastError.type, 'server');
  assert.equal(st.latencyMs.p50, 30);
  t += CIRCUIT.OPEN_MS + 1;
  assert.equal(await guarded('alpaca', async () => 2, now), 2); // trial call closes it
  st = providerStatus({ alpaca: true }, t).find((p) => p.id === 'alpaca');
  assert.equal(st.health, 'ok');
  assert.equal(providerStatus({}, t).find((p) => p.id === 'fred').health, 'not configured');
  assert.deepEqual(Object.keys(REGISTRY).sort(), ['alpaca', 'anthropic', 'demo', 'fred', 'sec']);
  assert.equal(classifyError(new Error('Alpaca 429')), 'rate_limit');
  assert.equal(classifyError(new Error('HTTP 401')), 'auth');
  assert.equal(classifyError(Object.assign(new Error('x'), { name: 'TimeoutError' })), 'timeout');
});

test('AI usage: cost only with configured prices; failure rate and latency percentiles', () => {
  _resetAI();
  delete process.env.AI_PRICE_IN_PER_MTOK; delete process.env.AI_PRICE_OUT_PER_MTOK;
  recordAI({ task: 'ask', model: 'm', inputTokens: 1000, outputTokens: 200, latencyMs: 800, ok: true }, 1);
  recordAI({ task: 'ask', model: 'm', latencyMs: 100, ok: false, error: 'boom' }, 2);
  let s = aiSummary(3);
  assert.equal(s.requests, 2);
  assert.equal(s.failureRatePct, 50);
  assert.equal(s.estimatedCostUsd, null);
  assert.match(s.costNote, /AI_PRICE_IN_PER_MTOK/);
  process.env.AI_PRICE_IN_PER_MTOK = '1'; process.env.AI_PRICE_OUT_PER_MTOK = '5';
  assert.equal(costOf(1e6, 1e6), 6);
  s = aiSummary(3);
  assert.equal(s.estimatedCostUsd, 0.002); // 1000·1/1e6 + 200·5/1e6
  delete process.env.AI_PRICE_IN_PER_MTOK; delete process.env.AI_PRICE_OUT_PER_MTOK;
  process.env.AI_MODEL_ASK = 'special';
  assert.equal(modelFor('ask'), 'special');
  delete process.env.AI_MODEL_ASK;
});

test('event envelope: idempotent, revisions kept, availability never before ingestion', () => {
  const a = makeEvent({ type: 'macro.observation', source: 'fred', entities: ['fred:UNRATE'], observedAt: '2026-10-01', ingestedAt: '2026-11-07T00:00:00Z', value: 4.1 });
  const dup = makeEvent({ type: 'macro.observation', source: 'fred', entities: ['fred:UNRATE'], observedAt: '2026-10-01', ingestedAt: '2026-11-08T00:00:00Z', value: 4.1 });
  const rev = makeEvent({ type: 'macro.observation', source: 'fred', entities: ['fred:UNRATE'], observedAt: '2026-10-01', ingestedAt: '2026-12-05T00:00:00Z', value: 4.2 });
  assert.equal(a.id, dup.id);
  assert.notEqual(a.id, rev.id);
  assert.equal(a.key, rev.key);
  assert.equal(a.availableAt, '2026-11-07T00:00:00Z');
  const log = new EventLog();
  assert.equal(log.add(a), 'new');
  assert.equal(log.add(dup), 'duplicate');
  assert.equal(log.add(rev), 'revision');
  assert.equal(log.latest(a.key).value, 4.2);
  assert.equal(log.asOf(a.key, '2026-11-30T00:00:00Z').value, 4.1); // what a backtest could know then
  assert.equal(log.asOf(a.key, '2026-11-01T00:00:00Z'), null);
  assert.equal(log.versions(a.key).length, 2);
  const early = makeEvent({ type: 't', source: 's', observedAt: '2026-01-01', publishedAt: '2026-02-01T00:00:00Z', ingestedAt: '2026-01-15T00:00:00Z', value: 1 });
  assert.equal(early.availableAt, '2026-02-01T00:00:00Z');
});

test('quality checks: duplicates dropped, missing/future/unit quarantined, jumps and order flagged, staleness reported', () => {
  const ev = (d, v) => makeEvent({ type: 'm', source: 'fred', entities: ['x'], observedAt: d, ingestedAt: '2026-12-01T00:00:00Z', value: v });
  const series = [ev('2026-01-01', 4.0), ev('2026-02-01', 4.1), ev('2026-02-01', 4.1), ev('2026-03-01', null), ev('2026-04-01', 4.0), ev('2026-05-01', 4.1), ev('2026-06-01', 40), ev('2026-05-15', 4.2), ev('2027-01-01', 4.0)];
  const q = checkEvents(series, { now: '2026-12-01T00:00:00Z', range: [0, 30], maxAgeDays: 60 });
  assert.equal(q.dropped.length, 1);
  const types = q.issues.map((i) => i.type);
  for (const t of ['duplicate', 'missing', 'unit', 'out_of_order', 'future', 'jump']) assert.ok(types.includes(t), `missing ${t}: ${types}`);
  assert.ok(q.quarantined.some((e) => e.value === 40), 'out-of-range value quarantined');
  assert.ok(q.quarantined.some((e) => e.observedAt === '2027-01-01'));
  assert.ok(q.accepted.some((e) => e.quality.status === 'flagged' && e.observedAt === '2026-05-15'));
  assert.equal(checkEvents([ev('2026-01-01', 1)], { now: '2026-12-01T00:00:00Z', maxAgeDays: 60 }).seriesIssues[0].type, 'stale');
});
