// Motion for the tool pages: numbers that roll to their new value, lines that bend into their new shape, rows that
// glide to their new places, a marker that slides between options, and panels that rise into place.
//
// Three rules hold for every helper here:
// - Time-based: a motion takes the same time on a 30, 60 or 144 Hz screen.
// - Under Reduce motion (the system setting or the site's own switch) nothing moves: the end state is put in place at
//   once.
// - The page ends on exactly the markup it was given. In-between frames are drawn over it and then removed, so what a
//   test, a screen reader or a copy and paste finds never depends on the animation.
import { reduced } from './fmt.js';

/** Fast start, long gentle stop (close to the CSS --ease-out curve). */
export const easeOut = (t) => 1 - (1 - t) ** 4;
/** Slow start and stop, for a shape that changes in place. */
export const easeInOut = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
/** The CSS curves, for the Web Animations API. */
export const EASE_OUT = 'cubic-bezier(.16,1,.3,1)', EASE = 'cubic-bezier(.2,.7,.2,1)';

const still = () => typeof requestAnimationFrame !== 'function' || reduced();
const canAnimate = (el) => !reduced() && typeof el?.animate === 'function';

/**
 * Calls step(k) once now with k = 0 and then on each frame for `ms` milliseconds, k rising to 1 along `ease`; the
 * last call is always step(1). Returns a function that stops it where it is. Under Reduce motion only step(1) runs.
 */
export function tween(ms, step, { ease = easeOut, done, delay = 0 } = {}) {
  if (still() || !(ms > 0)) { step(1); done?.(); return () => {}; }
  let t0 = null, raf = 0, stopped = false;
  const frame = (now) => {
    if (stopped) return;
    if (t0 == null) t0 = now + delay;
    if (now < t0) { raf = requestAnimationFrame(frame); return; } // waiting: the first value stays on screen
    const t = Math.min(1, (now - t0) / ms);
    step(t < 1 ? ease(t) : 1);
    if (t < 1) raf = requestAnimationFrame(frame); else done?.();
  };
  step(ease(0));
  raf = requestAnimationFrame(frame);
  return () => { stopped = true; cancelAnimationFrame(raf); };
}

// ---------- numbers that roll ----------

// A number as the site writes it: an optional sign (+, - or the minus sign −), digits with optional thousands commas
// (only before groups of three digits, so the comma in "3, 4" stays punctuation) and an optional decimal part.
// Dashes between years ("1996–2018") are not signs.
const NUM = /[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;

/**
 * The numbers in a piece of text and the text between them. "−17.6% (from 1,234)" gives the parts "", "% (from " and
 * ")", the numbers −17.6 and 1234, and how each number is written: its decimals, thousands commas and sign.
 */
export function numberShape(text) {
  const s = String(text ?? ''), parts = [], nums = [], fmts = [];
  let last = 0;
  for (const m of s.matchAll(NUM)) {
    const raw = m[0], sign = raw[0], neg = sign === '−' || sign === '-', body = /^[+\-−]/.test(raw) ? raw.slice(1) : raw;
    parts.push(s.slice(last, m.index));
    nums.push((neg ? -1 : 1) * Number(body.replace(/,/g, '')));
    fmts.push({ dec: (body.split('.')[1] || '').length, comma: body.includes(','), plus: sign === '+', minus: sign === '-' ? '-' : '−' });
    last = m.index + raw.length;
  }
  parts.push(s.slice(last));
  return { parts, nums, fmts };
}

/** x written the way `f` describes (see numberShape). A value that rounds to zero carries no sign. */
export function writeNumber(x, f) {
  let s = Math.abs(x).toFixed(f.dec);
  const zero = Number(s) === 0;
  if (f.comma) { const [i, d] = s.split('.'); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? `.${d}` : ''); }
  return (zero ? '' : x < 0 ? f.minus : f.plus ? '+' : '') + s;
}

/**
 * The text part way (k from 0 to 1) from `from` to `to`, rolling each number and keeping the words around them. When
 * the two texts are not the same words around the same count of numbers, or hold a date, the answer is just `to`.
 */
export function rollText(from, to, k) {
  if (k >= 1 || from === to) return to;
  if (/\d{4}-\d\d/.test(`${from} ${to}`)) return to;
  const a = numberShape(from), b = numberShape(to);
  if (!b.nums.length || a.nums.length !== b.nums.length || a.parts.some((p, i) => p !== b.parts[i])) return to;
  let out = b.parts[0];
  b.nums.forEach((y, i) => {
    const x = a.nums[i], f = { ...b.fmts[i], plus: b.fmts[i].plus || a.fmts[i].plus };
    out += writeNumber(x + (y - x) * k, f) + b.parts[i + 1];
  });
  return out;
}

/**
 * Rolls the text of `el` (which already shows its new value) from the value it showed before, `from`. Only plain
 * text is rolled, never markup, and never inside a live region, where every frame would be read out.
 */
export function roll(el, from, { ms = 700, ease = easeOut, delay = 0 } = {}) {
  // Inside a live region the passing values would be read out one by one, so a figure there only counts while the
  // region is marked busy (a screen reader then reads the final text once) or when it is hidden from screen readers.
  const live = el?.closest('[aria-live]');
  if (!el || el.children.length || (live && live.getAttribute('aria-busy') !== 'true' && !el.closest('[aria-hidden="true"]'))) return false;
  const to = el.textContent;
  if (from == null || rollText(from, to, 0) === to) return false;
  el.__roll?.();
  el.classList.add('mo-rolling');
  el.__roll = tween(ms, (k) => { el.textContent = rollText(from, to, k); }, {
    ease, delay, done: () => { el.textContent = to; el.classList.remove('mo-rolling'); el.__roll = null; },
  });
  return true;
}

/**
 * Notes the text of every element in `root` matching `sel`, keyed by key(el), so that after `root` is drawn again,
 * rollAll() can roll the ones that changed.
 */
export function texts(root, sel, key) {
  const m = new Map();
  root?.querySelectorAll(sel).forEach((el) => { const k = key(el); if (k != null && !m.has(k)) m.set(k, el.textContent); });
  return m;
}
export function rollAll(root, sel, key, before, opt) {
  if (!before?.size) return 0;
  let n = 0;
  root?.querySelectorAll(sel).forEach((el) => { const k = key(el); if (before.has(k) && roll(el, before.get(k), opt)) n++; });
  return n;
}

/**
 * Marks the elements in `root` matching `sel` whose text is not what it was (texts() noted it), with a short glow
 * that fades: for tables, where rolling every cell would be noise, this says what moved.
 */
export function flashChanged(root, sel, key, before) {
  if (!before?.size || reduced()) return 0;
  let n = 0;
  root?.querySelectorAll(sel).forEach((el) => {
    const k = key(el);
    if (before.has(k) && before.get(k) !== el.textContent && typeof el.animate === 'function') {
      el.animate([{ backgroundColor: 'rgba(159,215,255,.22)' }, { backgroundColor: 'rgba(159,215,255,0)' }], { duration: 1400, easing: 'ease-out' });
      n++;
    }
  });
  return n;
}

// ---------- lines that bend into their new shape ----------

/** The points of an SVG path drawn with M and L commands ("M1 2L3 4"), or of a polyline's points ("1,2 3,4"). */
export function linePoints(src) {
  const v = String(src ?? '').match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [], out = [];
  for (let i = 0; i + 1 < v.length; i += 2) out.push([Number(v[i]), Number(v[i + 1])]);
  return out;
}

/** The height at each x in `xs` (rising) of a line through `pts` (left to right), held level beyond its ends. */
export function sampleLine(pts, xs) {
  const ys = new Array(xs.length);
  let j = 0;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    while (j < pts.length - 2 && pts[j + 1][0] < x) j++;
    const [x0, y0] = pts[j], [x1, y1] = pts[Math.min(j + 1, pts.length - 1)];
    ys[i] = x <= x0 ? y0 : x >= x1 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return ys;
}

/**
 * The frames of a line changing shape: n points evenly spaced across both lines, and at(k) gives the line part way,
 * as path data (`d`) or polyline points.
 */
export function lineFrames(from, to, { n, as = 'd' } = {}) {
  const a = linePoints(from), b = linePoints(to);
  if (a.length < 2 || b.length < 2) return null;
  // As many samples as the finer line has (up to 600), so a long daily line does not lose its detail mid-way.
  const m = n ?? Math.min(600, Math.max(a.length, b.length));
  const lo = Math.min(a[0][0], b[0][0]), hi = Math.max(a.at(-1)[0], b.at(-1)[0]);
  const xs = Array.from({ length: m }, (_, i) => lo + ((hi - lo) * i) / (m - 1));
  const ya = sampleLine(a, xs), yb = sampleLine(b, xs);
  return {
    xs,
    at: (k) => xs.map((x, i) => {
      const y = (ya[i] + (yb[i] - ya[i]) * k).toFixed(1), px = x.toFixed(1);
      return as === 'd' ? `${i ? 'L' : 'M'}${px} ${y}` : `${px},${y}`;
    }).join(as === 'd' ? '' : ' '),
  };
}

/**
 * Bends a line (a path or polyline, already drawn in its new shape) out of its old shape `from`, then puts its exact
 * new shape back. Gaps in a line close for the few frames it moves, and open again at the end.
 */
export function morphLine(el, from, { ms = 800, ease = easeInOut, tail = '' } = {}) {
  if (!el) return false;
  const attr = el.tagName.toLowerCase() === 'polyline' ? 'points' : 'd', to = el.getAttribute(attr);
  if (!from || from === to || still()) return false;
  // An area is its line plus a fixed closing edge (tail): the line part moves and the edge is kept as it is.
  const body = tail && to.endsWith(tail) ? to.slice(0, -tail.length) : to, end = body === to ? '' : tail;
  const fr = lineFrames(from, body, { as: attr === 'd' ? 'd' : 'points' });
  if (!fr) return false;
  el.__morph?.();
  el.__morph = tween(ms, (k) => el.setAttribute(attr, k >= 1 ? to : fr.at(k) + end), { ease, done: () => { el.__morph = null; } });
  return true;
}

// ---------- rows and items that glide ----------

/** Where each element is now, keyed by key(el): note it before the markup changes, then call glide(). */
export function positions(els, key) {
  const m = new Map();
  for (const el of els) { const k = key(el); if (k != null) m.set(k, el.getBoundingClientRect()); }
  return m;
}

/**
 * Moves each element from where it was (positions() noted it) to where it is now, as one smooth slide; elements
 * that were not there before fade in. Only elements near the screen move, so a long table stays cheap.
 */
export function glide(els, key, before, { ms = 460, ease = EASE_OUT, fadeNew = true } = {}) {
  if (!before || reduced()) return 0;
  const near = (r) => r.bottom > -innerHeight * 0.5 && r.top < innerHeight * 1.5;
  let n = 0;
  for (const el of els) {
    if (typeof el.animate !== 'function') continue;
    const was = before.get(key(el)), now = el.getBoundingClientRect();
    if (was) {
      const dx = was.left - now.left, dy = was.top - now.top;
      if ((Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) && (near(was) || near(now))) { el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: ms, easing: ease }); n++; }
    } else if (fadeNew && near(now)) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.8, easing: 'ease-out' }); n++; }
  }
  return n;
}

/**
 * A highlight that travels: a box drawn in `host` at the place `fromRect` (a screen rectangle) slides and resizes
 * onto `toEl`, then goes, leaving the real highlight on `toEl`. While it moves, the host has the class mo-moving, so
 * CSS can keep the real highlight hidden until the box arrives.
 */
export function travel(host, fromRect, toEl, { ms = 380, cls = 'mo-travel' } = {}) {
  if (!host || !fromRect || !toEl || !canAnimate(host)) return false;
  const hr = host.getBoundingClientRect(), to = toEl.getBoundingClientRect();
  if (Math.abs(fromRect.top - to.top) < 1 && Math.abs(fromRect.left - to.left) < 1) return false;
  const at = (r) => ({ x: r.left - hr.left - host.clientLeft + host.scrollLeft, y: r.top - hr.top - host.clientTop + host.scrollTop, w: r.width, h: r.height });
  const a = at(fromRect), b = at(to);
  host.querySelector(`:scope > .${cls}`)?.remove();
  const box = document.createElement('span');
  box.className = cls; box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
  host.append(box); host.classList.add('mo-moving');
  const anim = box.animate([
    { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.w / b.w}, ${a.h / b.h})` },
    { transform: 'none' },
  ], { duration: ms, easing: EASE_OUT });
  const end = () => { box.remove(); if (!host.querySelector(`:scope > .${cls}`)) host.classList.remove('mo-moving'); };
  anim.onfinish = end; anim.oncancel = end;
  return true;
}

// ---------- a marker that slides between options ----------

/**
 * Keeps a marker (a span with class `cls`, hidden from screen readers) under the option of `group` that matches the
 * selector `current`. verify.css draws and moves it; it does not slide when first placed or when the page is resized.
 */
export function marker(group, current, { cls = 'mo-ind' } = {}) {
  if (!group) return null;
  let ind = group.querySelector(`:scope > .${cls}`);
  const sel = group.querySelector(current);
  if (!sel) { if (ind) ind.hidden = true; return null; }
  const first = !ind || ind.hidden;
  if (!ind) {
    ind = document.createElement('span'); ind.className = cls; ind.setAttribute('aria-hidden', 'true'); group.append(ind);
    group.classList.add('has-ind');
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => { const s = group.querySelector(ind.__sel); if (s) place(ind, s, true); }).observe(group);
    }
  }
  ind.hidden = false; ind.__sel = current;
  place(ind, sel, first);
  return ind;
}
function place(ind, sel, now) {
  if (now) ind.classList.add('mo-now');
  ind.style.setProperty('--x', `${sel.offsetLeft}px`);
  ind.style.setProperty('--y', `${sel.offsetTop}px`);
  ind.style.setProperty('--w', `${sel.offsetWidth}px`);
  ind.style.setProperty('--h', `${sel.offsetHeight}px`);
  if (now) { void ind.offsetWidth; ind.classList.remove('mo-now'); }
}

// ---------- panels that change ----------

/**
 * Changes what `el` shows: update() rewrites it, the box eases from its old height to its new one, and the new
 * content rises into place, its first few blocks one after another.
 */
export function swap(el, update, { ms = 340, stagger = 40, rise = 8, instant = false } = {}) {
  if (instant || !el || !canAnimate(el)) { update(); return; }
  const h0 = el.getBoundingClientRect().height;
  update();
  const h1 = el.getBoundingClientRect().height;
  if (Math.abs(h1 - h0) > 2 && h0 > 0) {
    el.animate([{ height: `${h0}px`, overflow: 'hidden' }, { height: `${h1}px`, overflow: 'hidden' }], { duration: ms, easing: EASE_OUT });
  }
  riseIn(el, { ms, stagger, rise });
}

/** The children of `el` rise and fade into place, the first few one after another. */
export function riseIn(el, { ms = 340, stagger = 40, rise = 8, max = 6 } = {}) {
  if (!canAnimate(el)) return;
  [...el.children].slice(0, 24).forEach((c, i) => {
    if (typeof c.animate !== 'function') return;
    c.animate([{ opacity: 0, transform: `translateY(${rise}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, delay: Math.min(i, max) * stagger, easing: EASE_OUT, fill: 'backwards' });
  });
}
