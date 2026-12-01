// Compass features: price alerts, first-run tour, and modal keyboard accessibility.

const ALERTS = 'compass-alerts-v1';
const TOUR = 'compass-tour-v1';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Alerts that fire at these prices. An alert fires once, then is marked done. */
export function dueAlerts(alerts, prices) {
  return alerts.filter((a) => !a.done && prices[a.sym] > 0 && (a.dir === 'above' ? prices[a.sym] >= a.px : prices[a.sym] <= a.px));
}
export function validAlert(sym, dir, px) {
  return /^[A-Z][A-Z.\-]{0,9}$/.test(sym) && (dir === 'above' || dir === 'below') && Number(px) > 0;
}

let alerts = [];
const money = (x) => '$' + Number(x).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ICON_BELL = '<svg class="ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11.5V7a4 4 0 0 1 8 0v4.5l1.2 1.3H2.8Z"/><path d="M6.6 14.2a1.5 1.5 0 0 0 2.8 0"/></svg>';

function toast(html) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.innerHTML = html;
  t.classList.remove('hidden');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.add('hidden'), 6000);
}

function renderAlerts(pop) {
  const active = alerts.filter((a) => !a.done);
  const done = alerts.filter((a) => a.done).slice(-5).reverse();
  pop.innerHTML = `<div class="pop-head">Price alerts</div>
    <form class="row" data-alert-form>
      <input name="sym" placeholder="AAPL" aria-label="Symbol" style="width:76px" />
      <select name="dir" aria-label="Direction"><option value="above">rises to</option><option value="below">falls to</option></select>
      <input name="px" type="number" step="0.01" min="0" placeholder="Price" aria-label="Price" style="width:90px" />
      <button class="primary">Add</button>
    </form>
    <div class="pop-list">${active.length ? active.map((a) => `<div class="pop-row"><span class="mono">${esc(a.sym)}</span><span class="muted">${a.dir === 'above' ? 'rises to' : 'falls to'}</span><span class="mono">${money(a.px)}</span><button class="link" data-del="${a.id}" aria-label="Delete alert">Remove</button></div>`).join('') : '<p class="muted" style="margin:6px 0">No active alerts. Prices are checked every 30 seconds while Compass is open.</p>'}</div>
    ${done.length ? `<div class="pop-sub">Triggered</div>${done.map((a) => `<div class="pop-row muted"><span class="mono">${esc(a.sym)}</span><span>${a.dir === 'above' ? 'rose to' : 'fell to'} ${money(a.px)}</span><span class="mono">${new Date(a.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>`).join('')}` : ''}
    <p class="muted" style="font-size:11.5px;margin:8px 0 0">${'Notification' in window && Notification.permission !== 'granted' ? '<button class="link" data-notify>Turn on desktop notifications</button>' : 'Alerts show here and as a notice on screen.'}</p>`;
  const f = pop.querySelector('[data-alert-form]');
  f.onsubmit = (e) => {
    e.preventDefault();
    const sym = f.sym.value.trim().toUpperCase();
    const px = Number(f.px.value);
    if (!validAlert(sym, f.dir.value, px)) { f.px.focus(); return; }
    alerts.push({ id: Date.now(), sym, dir: f.dir.value, px, done: false });
    store(ALERTS, alerts);
    renderAlerts(pop);
    updateBell();
    checkNow();
  };
  pop.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { alerts = alerts.filter((a) => a.id !== Number(b.dataset.del)); store(ALERTS, alerts); renderAlerts(pop); updateBell(); }; });
  const n = pop.querySelector('[data-notify]');
  if (n) n.onclick = () => Notification.requestPermission().then(() => renderAlerts(pop));
}

function updateBell() {
  const b = document.querySelector('[data-ui-alerts]');
  if (!b) return;
  const n = alerts.filter((a) => !a.done).length;
  b.innerHTML = ICON_BELL + (n ? `<span class="count">${n}</span>` : '');
  b.title = n ? `${n} active price alert${n > 1 ? 's' : ''}` : 'Price alerts';
  b.setAttribute('aria-label', b.title);
}

function addBell() {
  const ctrl = document.querySelector('.ui-ctrl');
  if (!ctrl || ctrl.querySelector('[data-ui-alerts]')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.uiAlerts = '1';
  b.setAttribute('aria-haspopup', 'dialog');
  ctrl.prepend(b);
  updateBell();
  const pop = document.createElement('div');
  pop.className = 'pop hidden';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Price alerts');
  document.body.appendChild(pop);
  b.onclick = (e) => {
    e.stopPropagation();
    const open = pop.classList.toggle('hidden') === false;
    if (open) {
      const r = b.getBoundingClientRect();
      pop.style.top = r.bottom + 6 + 'px';
      pop.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
      renderAlerts(pop);
      pop.querySelector('input')?.focus();
    }
  };
  document.addEventListener('click', (e) => { const path = e.composedPath(); if (!path.includes(pop) && !path.includes(b) && e.target.isConnected) pop.classList.add('hidden'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.classList.contains('hidden')) { pop.classList.add('hidden'); b.focus(); } });
}

async function checkNow() {
  const syms = [...new Set(alerts.filter((a) => !a.done).map((a) => a.sym))];
  if (!syms.length) return;
  try {
    const d = await (await fetch('/api/market?fn=snapshots&symbols=' + syms.join(','))).json();
    const prices = Object.fromEntries((d.snapshots || []).map((s) => [s.symbol, s.price]));
    const hits = dueAlerts(alerts, prices);
    if (!hits.length) return;
    for (const a of hits) { a.done = true; a.at = Date.now(); a.hit = prices[a.sym]; }
    store(ALERTS, alerts);
    updateBell();
    const msg = hits.map((a) => `${a.sym} ${a.dir === 'above' ? 'rose to' : 'fell to'} ${money(a.hit)} (alert at ${money(a.px)})`);
    const pop = document.querySelector('.pop');
    if (pop && !pop.classList.contains('hidden')) renderAlerts(pop);
    toast(`<b>Price alert</b><br>${msg.map(esc).join('<br>')}`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Compass price alert', { body: msg.join('\n') });
  } catch { /* try again next cycle */ }
}

// ------------------------------------------------------------------ first-run tour
const STEPS = [
  { sel: '#cmd', title: 'One box for everything', text: 'Type a ticker and a code like AAPL GP, plain English like "tesla news", or a question ending in "?". Press / to jump here any time.' },
  { sel: '.modes', title: 'Three ways to see the market', text: 'Simple is the friendly home. Chart gives you a big chart. Terminal is the six-panel pro view. Same data, your choice.' },
  { sel: '.badge.paper', title: 'All paper money', text: 'You start with $100,000 of simulated cash. Practice freely: Replay the past, test strategies and take the Academy. Nothing here is real money or advice.' },
];

function tour(i = 0) {
  document.querySelector('.tour')?.remove();
  const step = STEPS[i];
  const target = step && document.querySelector(step.sel);
  if (!step || !target) { store(TOUR, true); document.querySelector('.tour-ring')?.remove(); return; }
  const r = target.getBoundingClientRect();
  let ring = document.querySelector('.tour-ring');
  if (!ring) { ring = document.createElement('div'); ring.className = 'tour-ring'; document.body.appendChild(ring); }
  Object.assign(ring.style, { top: r.top - 4 + 'px', left: r.left - 4 + 'px', width: r.width + 8 + 'px', height: r.height + 8 + 'px' });
  const box = document.createElement('div');
  box.className = 'tour';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Quick tour');
  box.innerHTML = `<div class="muted" style="font-size:11px">${i + 1} of ${STEPS.length}</div><b>${step.title}</b><p>${step.text}</p>
    <div class="row"><button class="primary" data-tnext>${i === STEPS.length - 1 ? 'Start practicing' : 'Next'}</button><button class="link" data-tskip>Skip tour</button></div>`;
  document.body.appendChild(box);
  const left = Math.min(Math.max(8, r.left), window.innerWidth - 340);
  Object.assign(box.style, { top: r.bottom + 12 + 'px', left: left + 'px' });
  box.querySelector('[data-tnext]').onclick = () => tour(i + 1);
  box.querySelector('[data-tskip]').onclick = () => tour(99);
  box.querySelector('[data-tnext]').focus();
}

// ------------------------------------------------------------------ modal accessibility
function trapFocus() {
  const modal = document.getElementById('modal');
  if (!modal) return;
  let last = null;
  new MutationObserver(() => {
    const open = !modal.classList.contains('hidden');
    if (open && !modal.dataset.trap) {
      modal.dataset.trap = '1';
      last = document.activeElement;
      setTimeout(() => modal.querySelector('.close')?.focus(), 0);
    } else if (!open && modal.dataset.trap) {
      delete modal.dataset.trap;
      if (last && document.contains(last)) last.focus();
    }
  }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  });
  modal.querySelector('.modal-card')?.setAttribute('aria-labelledby', 'modalTitle');
  document.getElementById('toast')?.setAttribute('aria-live', 'polite');
}

if (typeof document !== 'undefined') {
  alerts = load(ALERTS, []);
  trapFocus();
  // The header controls come from polish.js; wait for them.
  const wait = setInterval(() => { if (document.querySelector('.ui-ctrl')) { clearInterval(wait); addBell(); } }, 50);
  setTimeout(() => clearInterval(wait), 5000);
  setInterval(checkNow, 30000);
  setTimeout(checkNow, 1500);
  if (!load(TOUR, false) && !/[?&]notour\b/.test(location.search)) setTimeout(() => tour(0), 700);
}
