import test from 'node:test';
import assert from 'node:assert/strict';
import { publicFile } from '../server.js';

test('publicFile: serves the page and the two research records, nothing private', () => {
  assert.ok(publicFile('/'));
  assert.ok(publicFile('/research/holdouts.json'));
  assert.ok(publicFile('/research/paper.json'));
  for (const bad of ['/package.json', '/research/trials.json', '/research/universe.json', '/.env', '/api/verify.js', '/test/x.js', '/../etc/passwd', '/research/%2e%2e/package.json', '/server.js'])
    assert.equal(publicFile(bad), null, bad);
});
