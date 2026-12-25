// The picture beside the headline: 40 made-up strategies with no edge at all, and the one that did best by luck.
// scripts/home-fan.mjs draws the first one into index.html; the button draws new ones here, with a new seed each time.
export const TRIES = 40, STEPS = 44;
// The first picture's seed was picked so the winner is easy to see. Its gain is an ordinary one for the best of 40 fair
// walks (about 2.5 standard deviations). Pictures drawn by the button are not picked.
export const FIRST = 283;
const W = 560, H = 300;

function random(seed) { // mulberry32: the same seed always gives the same picture
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Every walk is a sum of fair steps: the average gain is zero by design. */
export function walks(seed = FIRST) {
  const r = random(seed), normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  return Array.from({ length: TRIES }, () => { let v = 0; return [0, ...Array.from({ length: STEPS }, () => (v += normal()))]; });
}

export function fanSvg(seed = FIRST) {
  const all = walks(seed), flat = all.flat(), lo = Math.min(...flat), hi = Math.max(...flat);
  const best = all.reduce((m, w, i) => (w.at(-1) > all[m].at(-1) ? i : m), 0);
  const line = (w) => w.map((v, i) => `${i ? 'L' : 'M'}${Math.round((i / STEPS) * W)} ${Math.round(8 + (1 - (v - lo) / (hi - lo)) * (H - 16))}`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true" preserveAspectRatio="none"><path class="fan-rest" d="${all.filter((_, i) => i !== best).map(line).join('')}"/><path class="fan-best" pathLength="1" d="${line(all[best])}"/></svg>`;
}

/** The button under the picture: 40 new tries, and a new lucky winner, as often as you like. */
export function mountFan(el, say) {
  const btn = el?.querySelector('button'), text = el?.querySelector('.fan-say');
  if (!btn) return;
  let drawn = 1;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    el.querySelector('svg').outerHTML = fanSvg(Math.floor(Math.random() * 2 ** 32));
    drawn++;
    text.textContent = `Drawn ${drawn} times. One gets lucky every time.`;
    say?.(text.textContent);
  });
}
