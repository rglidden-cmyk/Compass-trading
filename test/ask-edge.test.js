import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('allow() resets on a new UTC day, respects the global cap and persists hashed counts when ASK_COUNTS_FILE is set', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'compass-ask-'));
  const file = join(dir, 'counts.json');
  process.env.ASK_COUNTS_FILE = file;
  process.env.ASK_DAILY_LIMIT = '1';
  process.env.ASK_GLOBAL_DAILY_LIMIT = '2';
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    const { allow } = await import('../api/ask.js');
    const day1 = new Date('2026-11-30T10:00:00Z');
    assert.equal(await allow('1.1.1.1', day1), true);
    assert.equal(await allow('1.1.1.1', day1), false); // per-visitor cap
    assert.equal(await allow('2.2.2.2', day1), true);
    assert.equal(await allow('3.3.3.3', day1), false); // global cap
    const f1 = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(f1.day, '2026-11-30');
    assert.equal(f1.global, 2); // only allowed questions count
    assert.ok(!readFileSync(file, 'utf8').includes('1.1.1.1'), 'raw IPs are never written');

    const day2 = new Date('2026-12-01T10:00:00Z');
    assert.equal(await allow('1.1.1.1', day2), true);
    assert.equal(await allow('2.2.2.2', day2), true);
    assert.equal(await allow('1.1.1.1', day2), false);
    const f2 = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(f2.day, '2026-12-01');
    assert.equal(f2.global, 2);
  } finally {
    delete process.env.ASK_COUNTS_FILE;
    rmSync(dir, { recursive: true, force: true });
  }
});
