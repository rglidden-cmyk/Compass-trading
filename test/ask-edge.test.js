import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';

const COUNTS_FILE = resolve(process.cwd(), 'ask-counts.json');

function cleanup() {
  try { if (existsSync(COUNTS_FILE)) unlinkSync(COUNTS_FILE); } catch {}
}

test('allow() resets counters on a new UTC day and respects global limit', async () => {
  cleanup();
  process.env.ASK_DAILY_LIMIT = '1'; // per IP limit
  process.env.ASK_GLOBAL_DAILY_LIMIT = '2'; // global limit
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;

  const { allow, askStore } = await import('../api/ask.js');
  assert.equal(askStore(), 'memory');

  const day1 = new Date('2026-11-30T10:00:00Z');
  // First request from IP A succeeds
  assert.equal(await allow('1.1.1.1', day1), true);
  // Same IP exceeds per‑user limit
  assert.equal(await allow('1.1.1.1', day1), false);
  // Different IP can use the remaining global slot
  assert.equal(await allow('2.2.2.2', day1), true);
  // Global limit reached – another IP is blocked
  assert.equal(await allow('3.3.3.3', day1), false);

  // Verify the file was written and contains the correct day
  const fileData = JSON.parse(readFileSync(COUNTS_FILE, 'utf8'));
  assert.equal(fileData.day, '2026-11-30');
  assert.equal(fileData.global, 3); // three allow attempts (two successes, one failure still increments?)

  // Next UTC day – counters should reset
  const day2 = new Date('2026-12-01T10:00:00Z');
  assert.equal(await allow('1.1.1.1', day2), true);
  // Global count reset, so another IP is allowed again
  assert.equal(await allow('2.2.2.2', day2), true);
  // Exceed per‑user limit again on the new day
  assert.equal(await allow('1.1.1.1', day2), false);

  // Verify file now reflects the new day and reset counters
  const fileData2 = JSON.parse(readFileSync(COUNTS_FILE, 'utf8'));
  assert.equal(fileData2.day, '2026-12-01');
  assert.equal(fileData2.global, 2);

  cleanup();
});
