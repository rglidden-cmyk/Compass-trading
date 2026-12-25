import test from 'node:test';
import assert from 'node:assert/strict';
import { publicFile } from '../server.js';

test('publicFile: serves the pages and the published research records, nothing private', () => {
  assert.ok(publicFile('/'));
  for (const ok of ['/screen.html', '/research/holdouts.json', '/research/paper.json', '/research/zoo.json', '/research/universe.json', '/research/universe-crosscheck.json', '/research/shortcuts.json', '/research/challengers.json', '/research/quantum.json', '/sitemap.xml', '/robots.txt', '/apple-touch-icon.png']) assert.ok(publicFile(ok), ok);
  for (const bad of ['/package.json', '/research/trials.json', '/.env', '/api/verify.js', '/test/x.js', '/../etc/passwd', '/research/%2e%2e/package.json', '/server.js', '/research/notes.xml'])
    assert.equal(publicFile(bad), null, bad);
});
