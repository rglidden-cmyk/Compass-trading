import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homeCss, HOME_PAGES } from '../scripts/home-css.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('home.css is up to date with verify.css and the pages (npm run home-css)', () => {
  assert.equal(read('home.css'), homeCss(), 'home.css is stale: run npm run home-css');
});

test('home.css: the public pages use it, it is much smaller, and it keeps classes that scripts put together', () => {
  for (const p of HOME_PAGES) assert.ok(read(p).includes('href="/home.css"') && !read(p).includes('href="/verify.css"'), p);
  const css = read('home.css');
  assert.ok(css.length < read('verify.css').length / 2);
  for (const x of ['.t-good', '.flag.critical', '.ex svg', '@view-transition', 'prefers-reduced-motion']) assert.ok(css.includes(x), x);
  assert.ok(!css.includes('.mx-hero'), 'no rules for the older landing page');
});
