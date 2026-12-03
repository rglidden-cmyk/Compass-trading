import test from 'node:test';
import assert from 'node:assert/strict';
import { mdLite } from '../ui/util.js';

test('mdLite renders bold, code, headings and bullets', () => {
  assert.equal(mdLite('**Answer:** 5 + 5 = 10.'), '<strong>Answer:</strong> 5 + 5 = 10.');
  assert.equal(mdLite('## Plan'), '<strong>Plan</strong>');
  assert.equal(mdLite('- stop at 180\n* target `200`'), '• stop at 180\n• target <code>200</code>');
});

test('mdLite never lets model text inject HTML', () => {
  const out = mdLite('<img src=x onerror=alert(1)> **<b>x</b>**');
  assert.ok(!out.includes('<img') && !out.includes('<b>'));
  assert.match(out, /&lt;img/);
  assert.equal(mdLite(null), '');
});
