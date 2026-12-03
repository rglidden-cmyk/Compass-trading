import test from 'node:test';
import assert from 'node:assert/strict';

test('allow() and askStore() apply per-visitor limits in memory', async () => {
  process.env.ASK_DAILY_LIMIT = '2';
  process.env.ASK_GLOBAL_DAILY_LIMIT = '50';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.ASK_COUNTS_FILE;
  const { allow, askStore } = await import('../api/ask.js');
  assert.equal(askStore(), 'memory');
  const now = new Date('2026-11-29T10:00:00Z');
  assert.equal(await allow('10.0.0.1', now), true);
  assert.equal(await allow('10.0.0.1', now), true);
  assert.equal(await allow('10.0.0.1', now), false);
  assert.equal(await allow('10.0.0.2', now), true);
});

test('logger never throws and stays quiet under the test runner', async () => {
  const { info, warn, error } = await import('../utils/logger.js');
  assert.doesNotThrow(() => {
    info('Test info', { requestId: '123' });
    warn('Test warn', { requestId: '123' });
    error('Test error', new Error('fail'), { requestId: '123' });
  });
});
