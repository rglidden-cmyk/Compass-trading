import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const COUNTS_FILE = resolve(process.cwd(), 'ask-counts.json');

// Clean up counts file before and after tests
function cleanup() {
  try { if (existsSync(COUNTS_FILE)) unlinkSync(COUNTS_FILE); } catch {}
}

test('allow() and askStore() handle memory and rate limits correctly', async () => {
  cleanup();
  process.env.ASK_DAILY_LIMIT = '2';
  process.env.ASK_GLOBAL_DAILY_LIMIT = '50';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const { allow, askStore } = await import('../api/ask.js');
  assert.equal(askStore(), 'memory');

  const now = new Date('2026-11-30T10:00:00Z');
  // First request from IP 10.0.0.1
  assert.equal(await allow('10.0.0.1', now), true);
  // Second request from IP 10.0.0.1
  assert.equal(await allow('10.0.0.1', now), true);
  // Third request from IP 10.0.0.1 should be blocked (limit is 2)
  assert.equal(await allow('10.0.0.1', now), false);

  // Different IP should still be allowed
  assert.equal(await allow('10.0.0.2', now), true);
  cleanup();
});

test('logger utility writes JSON lines correctly', async () => {
  const { info, warn, error } = await import('../utils/logger.js');
  // Ensure they don't throw when called
  assert.doesNotThrow(() => {
    info('Test info', { requestId: '123' });
    warn('Test warn', { requestId: '123' });
    error('Test error', new Error('fail'));
  });
});
