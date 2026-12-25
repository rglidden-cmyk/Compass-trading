// The home page asks for all of its script at once. A missing line brings back a slow start; an extra one is a wasted download.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function graph(p, seen = new Set()) {
  if (seen.has(p)) return seen;
  seen.add(p);
  for (const m of read(p).matchAll(/^(?:import|export)\b[^;]*?from\s+'(\.[^']+)'/gm)) graph(posix.join(posix.dirname(p), m[1]), seen);
  return seen;
}

test('the home page preloads exactly the script it imports, and none of the older pages\' script', () => {
  const html = read('index.html'), need = [...graph('ui/verify-page.js')].sort();
  const listed = [...html.matchAll(/<link rel="modulepreload" fetchpriority="low" href="\/([^"]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(listed, need);
  for (const old of ['ui/shell.js', 'ui/catalog.js', 'ui/cursor.js', 'ui/spring.js']) assert.ok(!need.includes(old), `${old} belongs to the older pages`);
});
