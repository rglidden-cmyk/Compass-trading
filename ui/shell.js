// App shell shared by every page: top navigation, data-status chips, settings, footer and the Ctrl+K command
// palette. Pages include <header class="top" id="top"></header> and <footer class="footer" id="foot"></footer>.
import { $, $$, esc, records, marketStatus, reduced } from './fmt.js';
import { STRATEGIES } from './catalog.js';
import { mountCursor } from './cursor.js';
import { spring, frameDt } from './spring.js';

export const LOGO = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.25" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="1"/><path d="M12 3.2 14.1 12 12 20.8 9.9 12Z" fill="#fff"/><path d="M12 3.2 14.1 12 12 20.8Z" fill="#9FD7FF"/><circle cx="12" cy="12" r="1.4" fill="#000" stroke="#fff" stroke-width=".8"/></svg>`;

export const PAGES = [
  { href: '/overview.html', label: 'Overview', key: 'overview', desc: 'Command center: markets, paper record, allocations' },
  { href: '/lab.html', label: 'Strategies', key: 'lab', desc: 'Champion and challengers, one research page each' },
  { href: '/backtest.html', label: 'Backtest', key: 'backtest', desc: 'Run any version through the research engine, fully reproducible' },
  { href: '/evidence.html', label: 'Evidence', key: 'evidence', desc: 'Holdout, backcast, cross-market, zoo, forward record' },
  { href: '/screen.html', label: 'Screening', key: 'screen', desc: 'Check a backtest or trade log; screen many at once', keys: 'verify luck deflated sharpe look-ahead overfitting prop firm challenge trade log mt4 mt5 ninjatrader csv certificate' },
];

const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
};

// ---------- settings (stored in this browser only) ----------
const SKEY = 'compass-settings-v1';
const DEFAULTS = { dense: false, calm: false };
export function settings() { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SKEY) || '{}') }; } catch { return { ...DEFAULTS }; } }
function saveSettings(s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch { /* storage blocked: settings last for this visit */ } applySettings(s); }
function applySettings(s) { document.documentElement.classList.toggle('dense', !!s.dense); document.documentElement.classList.toggle('calm', !!s.calm); }

function header(active) {
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  return `<div class="top-in">
    <a class="brand" href="/">${LOGO}<span>Compass</span><small>RESEARCH</small></a>
    <nav class="nav" id="nav" aria-label="Primary">${PAGES.map((p) => `<a href="${p.href}"${p.key === active ? ' aria-current="page"' : ''}>${p.label}${p.key === active ? '<i class="nav-ind" aria-hidden="true"></i>' : ''}</a>`).join('')}</nav>
    <div class="top-right">
      <span class="hdg" id="hdg" aria-hidden="true" title="Heading: how far down the page you are"><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5"/><path class="tk" d="M10 1.5v2.2M18.5 10h-2.2M10 18.5v-2.2M1.5 10h2.2"/><g class="nd"><path class="n" d="M10 4.2 11.6 10H8.4Z"/><path class="s" d="M10 15.8 8.4 10h3.2Z"/></g></svg><b>000°</b></span>
      <button type="button" class="status-chip data" id="dataChip" aria-label="Market data" data-tip="Checking for market data on this server."><span class="dot" aria-hidden="true"></span><span class="lbl">Live prices</span><span class="lbl-s">Prices</span> <b>…</b></button>
      <span class="status-chip sync" id="syncChip" title="Latest day in the forward paper record (published on GitHub)">Paper record <b>…</b></span>
      <button type="button" class="iconbtn search-btn" id="palBtn" title="Search and commands (${isMac ? '⌘' : 'Ctrl'}+K)">${ICON.search}<span class="lbl">Search</span> <kbd>${isMac ? '⌘' : 'Ctrl'} K</kbd></button>
      <div class="pop-wrap"><button type="button" class="iconbtn" id="setBtn" aria-label="Settings" aria-expanded="false" aria-controls="setPop">${ICON.gear}</button><div class="pop" id="setPop" hidden></div></div>
      <a class="cta-white" href="/screen.html">Check a backtest <span aria-hidden="true">›</span></a>
      <button type="button" class="iconbtn menu-btn" id="menuBtn" aria-label="Menu" aria-expanded="false" aria-controls="nav">${ICON.menu}</button>
    </div></div>`;
}

function footer() {
  const gh = 'https://github.com/rglidden-cmyk/Compass-trading';
  return `<div class="footer-in">
    <div><a class="brand" href="/">${LOGO}<span>Compass</span></a><p class="muted" style="margin-top:12px;max-width:34ch;font-size:.8125rem">A quantitative research platform that tests trading strategies against reality and corrects for luck.</p></div>
    <nav aria-label="Platform"><h3>Platform</h3>${PAGES.slice(0, 4).map((p) => `<a href="${p.href}">${p.label}</a>`).join('')}</nav>
    <nav aria-label="Research"><h3>Research</h3><a href="/evidence.html">The evidence</a><a href="${gh}/blob/main/docs/VERIFY_METHOD.md">Methodology</a><a href="${gh}/blob/main/docs/research/LITERATURE.md">Literature</a></nav>
    <nav aria-label="Resources"><h3>Resources</h3><a href="${gh}#readme">Documentation</a><a href="${gh}">GitHub</a><a href="${gh}/blob/main/docs/api/openapi.yaml">API</a><a href="${gh}/blob/main/SETUP.md">Data sources</a></nav>
    <nav aria-label="Legal"><h3>Legal</h3><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><span class="muted">MIT licence</span></nav>
    <p class="fine"><strong>Disclaimer.</strong> Research and paper trading only; Compass never places real orders and nothing here is investment advice. Backtests are hypothetical, past results do not predict future results, and a formula does not guarantee predictive performance. Market data comes from the provider configured on this server (Alpaca or Tiingo) and is not redistributed; anything simulated is labelled SIMULATED.</p>
  </div>`;
}

// ---------- status chips ----------
async function fillStatus() {
  const [ms, rec] = await Promise.all([marketStatus(), records()]);
  const chip = $('#dataChip');
  if (chip) {
    chip.querySelector('.dot').className = `dot ${ms.connected ? 'on' : 'off'}`;
    chip.querySelector('.lbl').textContent = ms.connected ? 'Market data' : 'Live prices';
    chip.querySelector('.lbl-s').textContent = ms.connected ? 'Data' : 'Prices';
    chip.querySelector('b').textContent = ms.connected ? (ms.provider || 'connected') : 'off';
    // A button, so its explanation opens on a tap or from the keyboard as well as on hover (a title shows on hover only).
    // On a phone only the dot shows, so the name is set here. Visitors get the site's own words, not the server's note
    // about keys.
    chip.setAttribute('aria-label', ms.connected ? `Market data ${ms.provider || 'connected'}` : 'Live prices off');
    chip.dataset.tip = ms.connected ? `Market data from ${ms.provider} (${ms.feed || 'daily bars'}).` : 'No market data on this site. Pages say so instead of inventing prices; run Compass on your own machine with a data key for live prices.';
  }
  const last = rec.paper?.entries?.at(-1)?.date;
  const s = $('#syncChip'); if (s) s.querySelector('b').textContent = last || 'none';
}

// ---------- settings popover ----------
function wireSettings() {
  const btn = $('#setBtn'), pop = $('#setPop'); if (!btn) return;
  const render = () => {
    const s = settings();
    pop.innerHTML = `<h3>Display</h3>
      <div class="row"><div><label for="sDense">Compact tables</label><span class="desc" id="sDenseD">Tighter rows in every table.</span></div><input type="checkbox" role="switch" id="sDense" aria-describedby="sDenseD" ${s.dense ? 'checked' : ''}></div>
      <div class="row"><div><label for="sCalm">Reduce motion</label><span class="desc" id="sCalmD">Stops animation. Your system setting is always followed too.</span></div><input type="checkbox" role="switch" id="sCalm" aria-describedby="sCalmD" ${s.calm ? 'checked' : ''}></div>
      <p class="small-note" style="margin:8px 0 0">Saved in this browser only. There are no accounts.</p>`;
  };
  btn.addEventListener('click', () => { const open = pop.hidden; pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) render(); });
  pop.addEventListener('change', (e) => { const s = settings(); if (e.target.id === 'sDense') s.dense = e.target.checked; if (e.target.id === 'sCalm') s.calm = e.target.checked; saveSettings(s); document.dispatchEvent(new CustomEvent('compass:settings', { detail: s })); });
  // A tap or click outside closes it. Taps are caught at pointerdown: an iPhone sends no click for a tap on plain text,
  // so a click listener left the panel open there. Focus moving out of it (Tab past the last switch) closes it too.
  const wrap = btn.closest('.pop-wrap');
  const close = () => { if (pop.hidden) return; pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  document.addEventListener('pointerdown', (e) => { if (!wrap.contains(e.target)) close(); });
  wrap.addEventListener('focusout', (e) => { if (e.relatedTarget && !wrap.contains(e.relatedTarget)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { close(); btn.focus(); } });
}

// ---------- the menu on phones and tablets ----------
// Its links come before the menu button in the page, so Tab from the button would skip past them: opened from the
// keyboard, the menu moves focus to its first link. Escape, a tap or click outside it, or focus moving out of it closes
// it. Outside taps are caught at pointerdown, which a phone sends for a tap on anything, plain text included.
function wireMenu(btn, nav) {
  const isOpen = () => nav.classList.contains('open');
  const set = (open) => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => {
    set(!isOpen());
    if (isOpen() && e.detail === 0) nav.querySelector('a')?.focus(); // detail 0: Enter or Space, not a pointer
  });
  document.addEventListener('pointerdown', (e) => { if (isOpen() && !nav.contains(e.target) && !btn.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    const inside = nav.contains(document.activeElement);
    set(false); if (inside) btn.focus();
  });
  nav.addEventListener('focusout', (e) => { const to = e.relatedTarget; if (isOpen() && to && !nav.contains(to) && to !== btn) set(false); });
}

// ---------- command palette ----------
const extraCommands = [];
// ---------- the one-page site ----------
// Everything is on the home page, so its frame is a name at the top and a line at the bottom. The older research pages
// keep the full frame above.
function mountPlain() {
  const gh = 'https://github.com/rglidden-cmyk/Compass-trading';
  const top = $('#top'), foot = $('#foot');
  document.body.classList.add('plain');
  if (top) top.innerHTML = `<div class="plain-in"><a class="brand" href="/">${LOGO}<span>Compass</span></a><a href="${gh}">GitHub</a></div>`;
  if (foot) foot.innerHTML = `<div class="plain-in"><p>Research only. Not investment advice.</p><nav aria-label="Footer"><a href="${gh}/issues">Ask us anything</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></nav></div>`;
  keyboardScrollers(); chartEntrances(); pauseOffscreen(); tips();
}

/** Pages can add their own commands: { group, label, hint, run }. */
export function addCommands(list) { extraCommands.push(...list); }

async function commandList() {
  const rec = await records();
  const gh = 'https://github.com/rglidden-cmyk/Compass-trading/blob/main/';
  const syms = [...new Set([...(rec.universe?.symbols || []), ...(rec.crossUniverse?.symbols || [])])];
  return [
    ...PAGES.map((p) => ({ group: 'Pages', label: p.label, hint: p.desc, href: p.href, keys: p.keys })),
    { group: 'Pages', label: 'Home', hint: 'Landing page', href: '/' },
    ...extraCommands,
    ...STRATEGIES.map((s) => ({ group: 'Strategies', label: s.name, hint: s.short, href: `/lab.html#${s.id}` })),
    ...STRATEGIES.filter((s) => s.role !== 'benchmark').map((s) => ({ group: 'Backtests', label: `Backtest: ${s.name}`, hint: 'Open in the backtest workspace', href: `/backtest.html?v=${s.id}` })),
    { group: 'Reports', label: 'Holdout result', hint: 'Evidence', href: '/evidence.html#holdout', keys: 'sharpe return volatility drawdown out-of-sample last 30%' },
    { group: 'Reports', label: 'Backcast 1996–2018', hint: 'Evidence', href: '/evidence.html#backcast', keys: 'drawdown crash 2000 2008 dot-com financial crisis sharpe' },
    { group: 'Reports', label: 'Cross-market check', hint: 'Evidence', href: '/evidence.html#crosscheck', keys: 'sharpe ratio by version universe etf funds never used' },
    { group: 'Reports', label: 'Strategy zoo', hint: 'Evidence', href: '/evidence.html#zoo', keys: 'textbook rules luck deflated sharpe trials' },
    { group: 'Reports', label: 'Terms in plain words', hint: 'Evidence', href: '/evidence.html#evGloss', keys: 'glossary meaning explain what is sharpe drawdown volatility holdout backcast tries luck p-value bps paper record' },
    { group: 'Reports', label: 'Forward paper record', hint: 'Evidence', href: '/evidence.html#paper', keys: 'live daily paper trading hash chain' },
    ...syms.map((x) => ({ group: 'Instruments', label: x, hint: rec.universe?.symbols?.includes(x) ? 'Research universe: settings were chosen here' : 'Cross-market universe: never used for anything else', href: '/evidence.html#crosscheck' })),
    ...[['Methodology', 'docs/VERIFY_METHOD.md'], ['Quant methodology', 'docs/engineering/QUANT_METHODOLOGY.md'], ['Literature map', 'docs/research/LITERATURE.md'], ['Roadmap', 'docs/research/ROADMAP.md'], ['Setup and data keys', 'SETUP.md'], ['API reference', 'docs/api/openapi.yaml']].map(([l, p]) => ({ group: 'Documentation', label: l, hint: 'GitHub', href: gh + p })),
  ];
}

function score(q, item) {
  if (!q) return 1;
  q = q.toLowerCase();
  const label = item.label.toLowerCase(), t = `${label} ${item.hint || ''} ${item.group} ${item.keys || ''}`.toLowerCase();
  if (label === q) return 5;
  if (label.startsWith(q)) return 4;
  if (label.split(/[\s:/–-]+/).some((w) => w.startsWith(q))) return 3;
  if (t.includes(q)) return 2;
  // Loose match (letters in order) on the label only, and only used when nothing matches properly.
  let i = 0; for (const ch of label) { if (ch === q[i]) i++; if (i === q.length) return 1; }
  return 0;
}

function wirePalette() {
  const root = document.createElement('div');
  root.className = 'palette'; root.hidden = true;
  root.innerHTML = `<div class="pal" role="dialog" aria-modal="true" aria-label="Command palette">
    <div class="pal-in">${ICON.search}<input id="palQ" type="text" role="combobox" aria-expanded="true" aria-controls="palList" aria-autocomplete="list" aria-label="Search pages, strategies, instruments, reports and documentation" placeholder="Search pages, strategies, tickers, reports…" autocomplete="off" spellcheck="false"></div>
    <ul id="palList" role="listbox" aria-label="Results"></ul>
    <div class="pal-f"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div></div>`;
  document.body.append(root);
  const q = $('#palQ', root), list = $('#palList', root);
  let items = [], shown = [], sel = 0, opener = null;
  const render = () => {
    const query = q.value.trim();
    let hits = items.map((it, n) => ({ it, n, s: score(query, it) })).filter((x) => x.s > 0);
    if (hits.some((x) => x.s > 1)) hits = hits.filter((x) => x.s > 1);
    // Best group first, then each group's best items, so every group heading appears once.
    const best = {}, first = {}; for (const x of hits) { best[x.it.group] = Math.max(best[x.it.group] || 0, x.s); first[x.it.group] = Math.min(first[x.it.group] ?? 1e9, x.n); }
    shown = hits.sort((a, b) => best[b.it.group] - best[a.it.group] || first[a.it.group] - first[b.it.group] || b.s - a.s || a.n - b.n).slice(0, 60).map((x) => x.it);
    if (!query) shown = items.filter((i) => ['Pages', 'Reports'].includes(i.group) || i.group === extraCommands[0]?.group).slice(0, 30);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    let g = null;
    list.innerHTML = shown.length ? shown.map((it, i) => `${it.group !== g ? `<li class="grp" role="presentation">${esc((g = it.group))}</li>` : ''}<li role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === sel}"><span>${esc(it.label)}</span>${it.hint ? `<span class="muted">${esc(it.hint)}</span>` : ''}<span class="k">${esc(it.group)}</span></li>`).join('') : `<li class="none" role="presentation">No matches for “${esc(query)}”. Try a page, a strategy, a ticker or a report.</li>`;
    q.setAttribute('aria-activedescendant', shown.length ? `pal-${sel}` : '');
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const go = (it) => { if (!it) return; close(); if (it.run) it.run(); else if (/^https?:/.test(it.href)) window.open(it.href, '_blank', 'noopener'); else location.href = it.href; };
  const open = async () => { opener = document.activeElement; items = await commandList(); root.hidden = false; q.value = ''; sel = 0; render(); q.focus(); };
  const close = () => { root.hidden = true; opener?.focus?.(); };
  q.addEventListener('input', () => { sel = 0; render(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { go(shown[sel]); e.preventDefault(); }
    else if (e.key === 'Escape') { close(); e.preventDefault(); }
    else if (e.key === 'Tab') e.preventDefault(); // focus stays in the dialog
  });
  list.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) go(shown[Number(li.dataset.i)]); });
  root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); root.hidden ? open() : close(); }
  });
  $('#palBtn')?.addEventListener('click', open);
  return { open, close };
}

/** Mount the shell. `active` is the page key from PAGES ('' for the landing page). */
export function mountShell(active = '', { full = !!active } = {}) {
  applySettings(settings());
  if (!full) return mountPlain();
  const top = $('#top'); if (top) top.innerHTML = header(active);
  const foot = $('#foot'); if (foot) foot.innerHTML = footer();
  const menu = $('#menuBtn'), nav = $('#nav');
  if (menu && nav) wireMenu(menu, nav);
  wireSettings();
  const pal = wirePalette();
  fillStatus();
  keyboardScrollers();
  if (active) tilt('.catch, .quote, [data-tilt]');
  heading();
  footMarks();
  pageBearing(active);
  mountCursor();
  chartEntrances();
  pauseOffscreen();
  tips();
  return pal;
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
function pauseOffscreen() {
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
function tips() {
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
function keyboardScrollers() {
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

/** Reveal elements with .reveal as they scroll into view (skipped when motion is reduced). */
export function reveal(sel = '.reveal') {
  const els = $$(sel);
  if (!('IntersectionObserver' in window) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach((e) => io.observe(e));
}

/**
 * Cards lean toward a fine pointer, lift a little and catch the light, then settle back when it leaves. Lean, lift,
 * light and a press follow a damped spring in real time (ui/spring.js), so a card moves the same on a 60, 120 or 144 Hz
 * screen; the lean follows the pointer without overshoot, the lift and the press spring a little. Pressing a control
 * inside a card (a slider, button, link or field) holds the card's lean still until release, so the control stays
 * under the pointer, and does not press the card in. Never on touch, never with reduced motion or the calm setting.
 * Idempotent.
 */
export function tilt(sel) {
  if (!window.matchMedia?.('(pointer: fine)').matches) return;
  const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm');
  const unit = (v) => Math.max(0, Math.min(1, v));
  const feel = { x: { w: 20, z: 0.85 }, y: { w: 20, z: 0.85 }, h: { w: 20, z: 0.62 }, p: { w: 20, z: 0.62 } };
  const control = 'input, select, textarea, button, a, label, canvas, [role="slider"], [contenteditable]';
  $$(sel).forEach((el) => {
    if (el.dataset.tilt === 'on') return; el.dataset.tilt = 'on'; el.classList.add('t3d');
    const rest = { x: 0.5, y: 0.5, h: 0, p: 0 }, cur = { ...rest }, to = { ...rest }, vel = { x: 0, y: 0, h: 0, p: 0 };
    let raf = 0, last = 0, held = false;
    const frame = (now) => {
      raf = 0;
      const moving = spring(cur, vel, to, frameDt(now, last), feel);
      last = moving ? now : 0;
      const { x, y, h, p } = cur;
      if (!moving && !h && !p) { // settled at rest: hand the card back to its stylesheet
        el.style.transform = ''; el.style.removeProperty('--lift'); el.classList.remove('tilting'); return;
      }
      el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      el.style.setProperty('--lift', Math.max(0, h).toFixed(3));
      el.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 6 * h).toFixed(2)}deg) rotateY(${((x - 0.5) * 8 * h).toFixed(2)}deg) translateZ(${(6 * h).toFixed(2)}px) scale(${(1 - 0.015 * p).toFixed(4)})`;
      if (moving) raf = requestAnimationFrame(frame);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    el.addEventListener('pointermove', (ev) => {
      if (still() || held) return;
      const r = el.getBoundingClientRect();
      to.x = unit((ev.clientX - r.left) / r.width); to.y = unit((ev.clientY - r.top) / r.height); to.h = 1;
      if (!el.classList.contains('tilting')) { cur.x = to.x; cur.y = to.y; el.classList.add('tilting'); } // light starts where the pointer came in
      go();
    });
    el.addEventListener('pointerleave', () => { if (!held) { Object.assign(to, rest); go(); } });
    el.addEventListener('pointerdown', (ev) => {
      if (still()) return;
      const c = ev.target.closest?.(control);
      if (c && c !== el && el.contains(c)) { held = true; return; } // a control inside the card: hold the lean
      to.p = 1; go();
    });
    // Released anywhere: let go of the lean (back to rest if the pointer ended up outside the card) and the press.
    const release = (ev) => {
      if (!held && !to.p) return;
      if (held) {
        held = false;
        const r = el.getBoundingClientRect();
        if (!(ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom)) Object.assign(to, rest);
      }
      to.p = 0; go();
    };
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release);
  });
}

/** The top bar's heading readout: scrolling the page turns the needle from 000° (top) to 360° (bottom). */
function heading() {
  const el = $('#hdg'); if (!el) return;
  const nd = el.querySelector('.nd'), out = el.querySelector('b');
  let tick = false;
  const upd = () => {
    tick = false;
    const max = document.documentElement.scrollHeight - innerHeight, deg = Math.round((max > 0 ? Math.min(1, scrollY / max) : 0) * 360);
    nd.style.transform = `rotate(${deg}deg)`; out.textContent = `${String(deg % 360).padStart(3, '0')}°`;
  };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
}

/** Footer marks: a compass tape (ticks every 5°, cardinal points every 45°) and the wordmark, whose O is a needle. */
function footMarks() {
  const P = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let tape = '';
  for (let d = 0; d < 720; d += 5) tape += d % 45 === 0 ? `<span class="c"><b>${P[(d % 360) / 45]}</b><i></i></span>` : `<span class="${d % 15 === 0 ? 'm' : ''}"><i></i></span>`;
  $$('.mx-tape').forEach((el) => { el.innerHTML = `<div class="mx-tape-in">${tape}</div>`; });
  const o = '<svg class="mx-o" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" class="ring"/><circle cx="50" cy="50" r="30" class="ring2"/><g class="nd"><path class="n" d="M50 14 58 50H42Z"/><path class="s" d="M50 86 42 50h16Z"/></g><circle cx="50" cy="50" r="4.5" class="pin"/></svg>';
  $$('.mx-word').forEach((el) => { el.innerHTML = `<span>C</span>${o}<span>MPASS</span>`; });
  const tapes = $$('.mx-tape-in'), nds = $$('.mx-o .nd');
  if (!tapes.length) return;
  let tick = false;
  const upd = () => {
    tick = false;
    const max = document.documentElement.scrollHeight - innerHeight, k = max > 0 ? Math.min(1, scrollY / max) : 0;
    tapes.forEach((t) => { t.style.transform = `translateX(${(-k * 50).toFixed(2)}%)`; });
    nds.forEach((n) => { n.style.transform = `rotate(${(k * 360 - 30).toFixed(1)}deg)`; });
  };
  addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
}

/**
 * App pages: each has its own bearing (Overview 000°, Strategies 072° …), shown as a needle beside the crumbs. Coming
 * from another page, the needle swings from that page's bearing to this one the short way round, overshoots a little
 * and settles, like a compass card, while the degrees count with it. Held still under Reduce motion.
 */
const PT = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const BRG_KEY = 'compass-bearing';
const brgText = (d) => { const v = ((Math.round(d) % 360) + 360) % 360; return `${String(v).padStart(3, '0')}° ${PT[Math.round(v / 45) % 8]}`; };
function pageBearing(active) {
  const i = PAGES.findIndex((p) => p.key === active), c = $('.page-head .crumbs');
  if (i < 0 || !c || c.querySelector('.brg')) return;
  const deg = i * 72;
  let prev = null;
  try { prev = sessionStorage.getItem(BRG_KEY); sessionStorage.setItem(BRG_KEY, String(deg)); } catch { /* storage off: no swing */ }
  const b = document.createElement('span'); b.className = 'brg'; b.setAttribute('aria-hidden', 'true');
  b.innerHTML = `<i></i><span class="brg-t">${brgText(deg)}</span>`;
  const nd = b.querySelector('i'), txt = b.querySelector('.brg-t');
  nd.style.transform = `rotate(${deg}deg)`;
  c.prepend(b);
  const from = prev == null ? null : Number(prev);
  if (from == null || !Number.isFinite(from) || from === deg || reduced()) return;
  // The short way round: from 288° to 000° turns 72° clockwise, not 288° back.
  const start = deg + ((((from - deg) % 360) + 540) % 360) - 180;
  const cur = { a: start }, vel = { a: 0 }, to = { a: deg }, feel = { a: { w: 11, z: 0.42 } };
  const draw = () => { nd.style.transform = `rotate(${cur.a.toFixed(2)}deg)`; txt.textContent = brgText(cur.a); };
  draw();
  let last = 0;
  const frame = (now) => {
    const moving = spring(cur, vel, to, frameDt(now, last), feel); last = now;
    draw();
    if (moving && !reduced()) requestAnimationFrame(frame); else { cur.a = deg; draw(); }
  };
  // Wait for the page to fade in (the view transition between pages), so the swing is seen.
  setTimeout(() => requestAnimationFrame(frame), 160);
}
