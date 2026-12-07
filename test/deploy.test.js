// Deployment guard: a Vercel deploy must never include keys, private records or the local-only market API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('.vercelignore keeps secrets, private records and local-only code out of a deploy', () => {
  const lines = readFileSync(new URL('../.vercelignore', import.meta.url), 'utf8').split('\n').map((l) => l.trim());
  for (const must of ['.env*', 'research/trials.json', 'api/market.js', 'scripts/', 'test/', 'server.js']) {
    assert.ok(lines.includes(must), `.vercelignore must list ${must}`);
  }
});

test('.env is never tracked by git', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.match(ignore, /^\.env\*?$/m);
});
