// Price alerts UI: the header bell, the popover, and the 30-second price check.
import { dueAlerts, validAlert } from '../alerts.js';
import { icon } from './theme.js';
import { toast } from './shell.js';
import { esc } from './util.js';

const ALERTS = 'compass-alerts-v1';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };
let alerts = [];
const money = (x) => '$' + Number(x).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    pop.querySelector('[name=sym]')?.focus(); // ready for the next alert
  };
  pop.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      alerts = alerts.filter((a) => a.id !== Number(b.dataset.del)); store(ALERTS, alerts); renderAlerts(pop); updateBell();
      (pop.querySelector('[data-del]') || pop.querySelector('[name=sym]'))?.focus(); // focus never falls back to the page
    };
  });
  const n = pop.querySelector('[data-notify]');
  if (n) n.onclick = () => Notification.requestPermission().then(() => renderAlerts(pop));
}

function updateBell() {
  const b = document.querySelector('[data-ui-alerts]');
  if (!b) return;
  const n = alerts.filter((a) => !a.done).length;
  b.innerHTML = icon('bell') + (n ? `<span class="count">${n}</span>` : '');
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
  b.setAttribute('aria-expanded', 'false');
  const close = (refocus) => { pop.classList.add('hidden'); b.setAttribute('aria-expanded', 'false'); if (refocus) b.focus(); };
  // Tabbing out of the popover closes it, so keyboard users never leave it open behind them.
  pop.addEventListener('focusout', (e) => { if (e.relatedTarget && !pop.contains(e.relatedTarget) && e.relatedTarget !== b) close(false); });
  b.onclick = (e) => {
    e.stopPropagation();
    const open = pop.classList.toggle('hidden') === false;
    b.setAttribute('aria-expanded', String(open));
    if (open) {
      const r = b.getBoundingClientRect();
      pop.style.top = r.bottom + 6 + 'px';
      pop.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
      renderAlerts(pop);
      pop.querySelector('input')?.focus();
    }
  };
  document.addEventListener('click', (e) => { const path = e.composedPath(); if (!path.includes(pop) && !path.includes(b) && e.target.isConnected) close(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.classList.contains('hidden')) close(true); });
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
    toast(`<b>Price alert</b><br>${msg.map(esc).join('<br>')}`, 6000);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Compass price alert', { body: msg.join('\n') });
  } catch { /* try again next cycle */ }
}

export function initAlerts() {
  alerts = load(ALERTS, []);
  addBell();
  setInterval(checkNow, 30000);
  setTimeout(checkNow, 1500);
}
