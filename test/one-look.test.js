import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('every page a visitor can reach wears the front page’s colours, from the first paint', () => {
  const sea = read('verify.css').match(/:is\(\.one, \.plain\) \{ --bg: (#[0-9A-F]{6});/)?.[1];
  assert.ok(sea, 'the sea colour is set in one place');
  for (const f of ['index.html', 'privacy.html', 'terms.html', 'report.html', 'quantconnect.html', '404.html']) {
    const html = read(f);
    assert.ok(html.includes(`name="theme-color" content="${sea}"`), `${f}: the browser's bar matches`);
    assert.match(html, /<body class="(one|plain|mx nf)">/, `${f}: coloured before any script runs`);
  }
  assert.ok(read('verify.css').includes(`body.mx.nf { background: ${sea}; }`), 'the page for a wrong address too');
});

test('the picture shown with a shared link is described the same way on every page, and as simulated', () => {
  const alts = ['index.html', 'privacy.html', 'terms.html', 'report.html', 'quantconnect.html', 'overview.html'].map((f) => read(f).match(/og:image:alt" content="([^"]+)"/)?.[1]);
  assert.equal(new Set(alts).size, 1); assert.match(alts[0], /simulated/i);
});
