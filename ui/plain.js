// The frame of the one-page site, and the small behaviours every page shares: settings, chart entrances, explanations
// and tables that scroll. It is all the home page loads; ui/shell.js adds the menus of the older research pages to it.
import { $ } from './fmt.js';

export const LOGO = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.25" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1"/><path d="M12 3.2 14.1 12 12 20.8 9.9 12Z" fill="#fff"/><path d="M12 3.2 14.1 12 12 20.8Z" fill="#9FD7FF"/><circle cx="12" cy="12" r="1.4" fill="#000" stroke="#fff" stroke-width=".8"/></svg>`;

// ---------- settings (stored in this browser only) ----------
const SKEY = 'compass-settings-v1';
const DEFAULTS = { dense: false, calm: false };
export function settings() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* storage blocked: settings last for this visit */ } applySettings(s); }
export function applySettings(s) { document.documentElement.classList.toggle('dense', !!s.dense); document.documentElement.classList.toggle('calm', !!s.calm); }

// ---------- the one-page site ----------
// Everything is on the home page, so its frame is a name at the top and a line at the bottom. The older research pages
// keep the full frame in ui/shell.js.
export function mountPlain() {
  applySettings(settings());
  const gh = 'https://github.com/rglidden-cmyk/Compass-trading';
  const top = $('#top'), foot = $('#foot');
  document.body.classList.add('plain');
  if (top) top.innerHTML = `<div class="plain-in"><a class="brand" href="/">${LOGO}<span>Compass</span></a><a href="${gh}">GitHub</a></div>`;
  if (foot) foot.innerHTML = `<div class="plain-in"><p>Research only. Not investment advice.</p><nav aria-label="Footer"><a href="${gh}/issues">Ask us anything</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></nav></div>`;
  keyboardScrollers(); chartEntrances(); pauseOffscreen(); tips();
}

const stillNow = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');

/**
 * Charts: a chart drawn with data-anim plays its entrance once, when it comes into view (CSS "chart entrances").
 * data-anim="" holds the marks back, "play" runs the entrance and "done" leaves the chart as drawn, so turning
 * "Reduce motion" off later never replays it. Charts drawn later are found too. `anim` on <html> tells the stylesheet
 * that this script runs; without it nothing is ever held back. Idempotent.
 */
export function chartEntrances() {
  const root = document.documentElement;
  if (root.classList.contains('anim') || !('IntersectionObserver' in window)) return;
  root.classList.add('anim');
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const el = e.target; io.unobserve(el);
    if (stillNow()) { el.dataset.anim = 'done'; return; }
    el.dataset.anim = 'play';
    setTimeout(() => { el.dataset.anim = 'done'; }, 2400);
  }), { rootMargin: '0px 0px -12% 0px' });
  watchNew('[data-anim]', (el) => { if (el.dataset.anim === '') io.observe(el); });
}

/** Endless decorative loops stop while their section is off screen, and carry on where they were when it returns. */
export function pauseOffscreen() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.toggleAttribute('data-off', !e.isIntersecting)), { rootMargin: '120px 0px' });
  watchNew('main section, footer', (el) => io.observe(el));
}

/**
 * Calls fn once for every element matching sel: those on the page now and those added later. Only added elements are
 * looked at, so text that changes on every frame (the heading readout, typing terminals) costs nothing.
 */
const visitors = [];
let addedWatch = null;
function watchNew(sel, fn) {
  const seen = new WeakSet(), take = (el) => { if (!seen.has(el)) { seen.add(el); fn(el); } };
  const visit = (n) => { if (n.matches(sel)) take(n); for (const el of n.querySelectorAll(sel)) take(el); };
  visitors.push(visit); visit(document.body);
  addedWatch ??= new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) visitors.forEach((v) => v(n)); });
  addedWatch.observe(document.body, { childList: true, subtree: true });
}

/**
 * Explanations ([data-tip]) open in one bubble of the page's own, placed on screen beside their element. Drawn inside
 * the element (the stylesheet's fallback without this script), a bubble was cut off by any box that clips: Overview's
 * metrics grid showed a sliver of each "i" explanation, and tables clipped the reasons behind their badges. A pointer
 * opens it on hover, the keyboard on focus, and a tap toggles it on a touch screen; Escape, a tap elsewhere or a touch
 * scroll closes it. It stays inside the screen and below the header (above its element when there is room, else
 * below), and while open it describes its element to screen readers, unless the element's name already says it.
 * Idempotent.
 */
export function tips() {
  const root = document.documentElement;
  if (root.classList.contains('tipjs')) return;
  root.classList.add('tipjs');
  const box = document.createElement('div');
  box.id = 'tipbox'; box.className = 'tipbox'; box.setAttribute('role', 'tooltip'); box.hidden = true;
  document.body.append(box);
  let on = null, touch = false;
  function hide() {
    if (!on) return;
    if (on.getAttribute('aria-describedby') === 'tipbox') on.removeAttribute('aria-describedby');
    on = null; box.hidden = true;
  }
  const place = () => {
    if (!on) return;
    if (!on.isConnected) { hide(); return; }
    const r = on.getBoundingClientRect(), m = 8, vw = root.clientWidth, vh = innerHeight;
    const top = Math.max(0, $('#top')?.getBoundingClientRect().bottom ?? 0);
    const w = box.offsetWidth, h = box.offsetHeight;
    const x = Math.min(Math.max(r.left + r.width / 2 - w / 2, m), Math.max(m, vw - m - w));
    const up = r.top - m - h >= top + m || r.top - top > vh - r.bottom;
    box.style.translate = `${Math.round(x)}px ${Math.round(up ? r.top - m - h : r.bottom + m)}px`;
  };
  const show = (el) => {
    if (on === el) return;
    hide();
    on = el; box.textContent = el.dataset.tip; box.hidden = false;
    if (!el.hasAttribute('aria-describedby') && !(el.getAttribute('aria-label') || '').includes(el.dataset.tip)) el.setAttribute('aria-describedby', 'tipbox');
    place();
  };
  const tipOf = (e) => e.target.closest?.('[data-tip]');
  addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; if (on && !on.contains(e.target)) hide(); }, { passive: true });
  addEventListener('pointerover', (e) => { const t = e.pointerType !== 'touch' && tipOf(e); if (t) show(t); }, { passive: true });
  addEventListener('pointerout', (e) => { if (e.pointerType !== 'touch' && on?.contains(e.target) && !on.contains(e.relatedTarget)) hide(); }, { passive: true });
  addEventListener('click', (e) => { const t = touch && tipOf(e); if (t) { if (on === t) hide(); else show(t); } });
  addEventListener('focusin', (e) => { const t = tipOf(e); if (t?.matches(':focus-visible')) show(t); });
  addEventListener('focusout', (e) => { if (on && !on.contains(e.relatedTarget)) hide(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', () => { if (on) { if (touch) hide(); else place(); } }, { passive: true, capture: true });
  addEventListener('resize', place, { passive: true });
}

/** A data table with no name is announced as just "table". Name each one from the title of its own card or
 *  section (the first heading, before the table: the one a sighted reader sees as its title), unless the page already named it. */
export function nameTables(root = document) {
  for (const tb of root.querySelectorAll('table:not([aria-label]):not([aria-labelledby])')) {
    if (tb.querySelector('caption')) continue;
    const box = tb.closest('.card, section, figure, details');
    if (!box) continue;
    let name = '';
    const h = box.querySelector('h1, h2, h3, h4'); if (h && (h.compareDocumentPosition(tb) & Node.DOCUMENT_POSITION_FOLLOWING)) name = h.textContent.replace(/\s+/g, ' ').trim();
    if (name) tb.setAttribute('aria-label', name.slice(0, 90));
  }
}

/** Scrollable regions must be reachable by keyboard: give any container that actually scrolls a tab stop and a name. */
export function keyboardScrollers() {
  let t = 0;
  const fix = () => {
    nameTables();
    for (const el of document.querySelectorAll('.tablewrap, .card-b, #watch, #stratList, #timeline, .eq-formula')) {
      const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      if (scrolls && !el.hasAttribute('tabindex') && !el.querySelector('a, button, input, select, [tabindex]')) {
        el.tabIndex = 0; if (!el.getAttribute('role')) el.setAttribute('role', 'region');
        if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.closest('section, .card, article')?.querySelector('h2, h3')?.textContent?.trim() || 'Scrollable content');
      }
      // A table cut off at an edge fades there, so it is clear there is more to swipe or scroll to: at the right or
      // left (data-more), and at the foot of a box that scrolls down while rows are hidden below (data-more-y; the
      // head row stays clear). Overview's allocation used to stop at a row cut in half. The strategy list has its own.
      if (el.scrollWidth > el.clientWidth + 1 || downs(el)) { if (!el.dataset.moreWired) { el.dataset.moreWired = '1'; el.addEventListener('scroll', () => edge(el), { passive: true }); } edge(el); }
      else { delete el.dataset.more; delete el.dataset.moreY; }
    }
  };
  const downs = (el) => el.id !== 'stratList' && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);
  const edge = (el) => {
    const l = el.scrollLeft > 2, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2; const v = (l ? 'l' : '') + (r ? 'r' : '');
    if (v) el.dataset.more = v; else delete el.dataset.more;
    if (downs(el) && el.scrollTop + el.clientHeight < el.scrollHeight - 2) el.dataset.moreY = 'b'; else delete el.dataset.moreY;
  };
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(fix, 120); }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fix, 120); });
  setTimeout(fix, 300);
}
