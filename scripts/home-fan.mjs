// Draws the picture beside the headline: 40 made-up strategies with no edge at all, and the one that did best by luck.
// Run `node scripts/home-fan.mjs --write` to put it into index.html; test/home-fan.test.js fails if the page is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TRIES = 40;
const STEPS = 44, W = 560, H = 300, SEED = 283;
// The seed was picked so the winner is easy to see. Its gain is an ordinary one for the best of 40 fair walks (about 2.5 standard deviations).

function random(seed) { // mulberry32: the same picture every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Every walk is a sum of fair steps: the average gain is zero by design. */
export function walks() {
  const r = random(SEED), normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return Array.from({ length: TRIES }, () => { let v = 0; return [0, ...Array.from({ length: STEPS }, () => (v += normal()))]; });
}

export function fanSvg() {
  const all = walks(), flat = all.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
  const best = all.reduce((m, w, i) => (w.at(-1) > all[m].at(-1) ? i : m), 0);
  const line = (w) => w.map((v, i) => `${i ? 'L' : 'M'}${Math.round((i / STEPS) * W)} ${Math.round(8 + (1 - (v - lo) / (hi - lo)) * (H - 16))}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" preserveAspectRatio="none"><path class="fan-rest" d="${all.filter((_, i) => i !== best).map(line).join('')}"/><path class="fan-best" pathLength="1" d="${line(all[best])}"/></svg>`;
}

export const place = (html) => html.replace(/(<!-- fan -->)[\s\S]*?(<!-- \/fan -->)/, (_, a, b) => a + fanSvg() + b);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = fileURLToPath(new URL('../index.html', import.meta.url)), next = place(readFileSync(page, 'utf8'));
  if (process.argv.includes('--write')) writeFileSync(page, next);
  console.log(`${TRIES} walks, ${fanSvg().length} bytes`);
}
