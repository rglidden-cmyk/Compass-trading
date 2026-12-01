import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { gunzipSync } from 'node:zlib';
import { publicFile, createHandler, loadRoutes, CSP } from '../server.js';

test('only public app files are served: never secrets, server code, tests or dot-paths', () => {
  for (const ok of ['/', '/index.html', '/main.js', '/styles.css', '/ui/views.js', '/vendor/fonts/ibm-plex-sans-latin-400-normal.woff2', '/vendor/LICENSE-lightweight-charts.txt', '/backtest.worker.js'])
    assert.ok(publicFile(ok), ok);
  for (const bad of ['/.env', '/.env.local', '/.git/config', '/api/ask.js', '/test/devserver.js', '/node_modules/axe-core/axe.js', '/package.json', '/server.js',
    '/../secret.js', '/%2e%2e/secret.js', '/ui/../../x.js', '/README.md', '/DECISIONS.md', '/settings.backup.json', '/notes.txt', '/%E0%A4%A'])
    assert.equal(publicFile(bad), null, bad);
});

test('the server sends security headers and a CSP, gzips text, and supports ETag revalidation', async () => {
  const server = http.createServer(createHandler(await loadRoutes()));
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(base + '/', { headers: { 'accept-encoding': 'gzip' } });
    assert.equal(page.status, 200);
    assert.equal(page.headers.get('content-security-policy'), CSP);
    assert.match(CSP, /script-src 'self'(;|$)/, 'no inline or eval scripts');
    assert.match(CSP, /frame-ancestors 'none'/);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    const raw = await fetch(base + '/main.js', { headers: { 'accept-encoding': 'gzip' }, decompress: false });
    const etag = raw.headers.get('etag');
    assert.ok(etag);
    const again = await fetch(base + '/main.js', { headers: { 'if-none-match': etag } });
    assert.equal(again.status, 304);
    assert.equal((await fetch(base + '/.env')).status, 404);
    const status = await (await fetch(base + '/api/status')).json();
    assert.equal(status.marketData, 'demo');
    assert.ok(gunzipSync(Buffer.from(await (await new Promise((res) => http.get(base + '/styles.css', { headers: { 'accept-encoding': 'gzip' } }, (r) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ arrayBuffer: async () => Buffer.concat(c) })); }))).arrayBuffer())).toString().includes('--bg'), 'gzip round-trips');
  } finally { server.close(); }
});
