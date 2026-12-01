// Price alerts UI: the header bell, the popover, the 30-second check, and alert buttons elsewhere.
import { dueAlertsV2, markFired, migrateAlerts, validAlertV2, isArmed, describeAlert, firedText } from '../alerts.js';
import { nyToday } from '../calendar.js';
import { PANELS } from './panels/registry.js';
import { icon } from './theme.js';
import { toast } from './shell.js';
import { esc } from './util.js';

const ALERTS_V1 = 'compass-alerts-v1';
const ALERTS = 'compass-alerts-v2';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* blocked */ } };
let alerts = [];
let pop = null;
let bell = null;

/** Armed and recently fired alerts, for charts and panels. */
export const getAlerts = () => alerts;

function save() {
  store(ALERTS, alerts);
  updateBell();
  if (pop && !pop.classList.contains('hidden')) renderAlerts();
  redrawCharts();
}

/** Re-draw open price charts so their dashed alert lines match. */
function redrawCharts() {
  document.querySelectorAll('[data-gp-sym]').forEach((body) => {
    if (body.isConnected) PANELS.GP(body, body.dataset.gpSym, { range: body.dataset.gpRange });
  });
}

const DIRS = {
  price: [['above', 'rises to'], ['below', 'falls to']],
  pct: [['either', 'moves either way by'], ['above', 'is up by'], ['below', 'is down by']],
};

function renderAlerts(prefill) {
  const today = nyToday();
  const armed = alerts.filter((a) => isArmed(a, today));
  const fired = alerts.filter((a) => a.firedAt).sort((a, b) => b.firedAt - a.firedAt).slice(0, 5);
  const keep = prefill || (() => { const f = pop.querySelector('[data-alert-form]'); return f ? { sym: f.sym.value, kind: f.kind.value, dir: f.dir.value, value: '', rearm: f.rearm.checked } : {}; })();
  const kind = keep.kind === 'pct' ? 'pct' : 'price';
  pop.innerHTML = `<div class="pop-head">Price alerts</div>
    <form class="stack" data-alert-form style="gap:6px">
      <div class="row">
        <input name="sym" placeholder="AAPL" aria-label="Symbol" style="width:76px" value="${esc(keep.sym || '')}" />
        <select name="kind" aria-label="Alert type"><option value="price" ${kind === 'price' ? 'selected' : ''}>Price level</option><option value="pct" ${kind === 'pct' ? 'selected' : ''}>% move today</option></select>
      </div>
      <div class="row">
        <select name="dir" aria-label="Direction">${DIRS[kind].map(([v, l]) => `<option value="${v}" ${keep.dir === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <input name="value" type="number" step="any" min="0" placeholder="${kind === 'pct' ? '%' : 'Price'}" aria-label="${kind === 'pct' ? 'Percent' : 'Price'}" style="width:90px" value="${esc(keep.value ?? '')}" />
        <button class="primary">Add</button>
      </div>
      <label class="row" style="font-size:12px"><input type="checkbox" name="rearm" ${keep.rearm ? 'checked' : ''} /> Re-arm daily (fires at most once a day)</label>
      <div class="muted" data-alert-msg aria-live="polite" style="font-size:12px"></div>
    </form>
    <div class="pop-list">${armed.length ? armed.map((a) => `<div class="pop-row"><span>${esc(describeAlert(a))}${a.rearm ? ' <span class="muted">· daily</span>' : ''}</span><button class="link" data-del="${a.id}" aria-label="Remove alert: ${esc(describeAlert(a))}">Remove</button></div>`).join('') : '<p class="muted" style="margin:6px 0">No active alerts. Prices are checked every 30 seconds while Compass is open.</p>'}</div>
    ${fired.length ? `<div class="pop-sub">Triggered</div>${fired.map((a) => `<div class="pop-row muted"><span>${esc(describeAlert(a))}</span><span class="mono">${new Date(a.firedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>`).join('')}` : ''}
    <p class="muted" style="font-size:11.5px;margin:8px 0 0">${'Notification' in window && Notification.permission !== 'granted' ? '<button class="link" data-notify>Turn on desktop notifications</button>' : 'Alerts show here and as a notice on screen.'}</p>`;
  const f = pop.querySelector('[data-alert-form]');
  f.kind.onchange = () => { renderAlerts({ sym: f.sym.value, kind: f.kind.value, value: '', rearm: f.rearm.checked }); pop.querySelector('[name=dir]').focus(); };
  f.onsubmit = (e) => {
    e.preventDefault();
    const a = { id: Date.now(), sym: f.sym.value.trim().toUpperCase(), kind: f.kind.value, dir: f.dir.value, value: Number(f.value.value), rearm: f.rearm.checked, createdAt: Date.now() };
    if (!validAlertV2(a)) {
      f.querySelector('[data-alert-msg]').innerHTML = '<span class="warn">Enter a ticker like AAPL and a level above zero (percent moves under 100).</span>';
      (SYM_OK(a.sym) ? f.value : f.sym).focus();
      return;
    }
    alerts.push(a);
    save();
    checkNow();
    pop.querySelector('[name=sym]')?.focus(); // ready for the next alert
  };
  pop.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      alerts = alerts.filter((a) => a.id !== Number(b.dataset.del));
      save();
      (pop.querySelector('[data-del]') || pop.querySelector('[name=sym]'))?.focus(); // focus never falls back to the page
    };
  });
  const n = pop.querySelector('[data-notify]');
  if (n) n.onclick = () => Notification.requestPermission().then(() => renderAlerts());
}
const SYM_OK = (s) => /^[A-Z][A-Z.\-]{0,9}$/.test(s);

function updateBell() {
  if (!bell) return;
  const n = alerts.filter((a) => isArmed(a, nyToday())).length;
  bell.innerHTML = icon('bell') + (n ? `<span class="count">${n}</span>` : '');
  bell.title = n ? `${n} active price alert${n > 1 ? 's' : ''}` : 'Price alerts';
  bell.setAttribute('aria-label', bell.title);
}

function openPop(prefill) {
  pop.classList.remove('hidden');
  bell.setAttribute('aria-expanded', 'true');
  const r = bell.getBoundingClientRect();
  pop.style.top = r.bottom + 6 + 'px';
  pop.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
  renderAlerts(prefill || {});
  (prefill?.sym ? pop.querySelector('[name=value]') : pop.querySelector('input'))?.focus();
}
const closePop = (refocus) => { pop.classList.add('hidden'); bell.setAttribute('aria-expanded', 'false'); if (refocus) bell.focus(); };

/** Open the alerts popover with a symbol and the current price filled in (watchlist rows, stock page). */
export function openAlertFor(sym, price) {
  if (!pop) return;
  openPop({ sym, kind: 'price', dir: 'above', value: price > 0 ? price.toFixed(2) : '' });
}

function addBell() {
  const ctrl = document.querySelector('.ui-ctrl');
  if (!ctrl || ctrl.querySelector('[data-ui-alerts]')) return;
  bell = document.createElement('button');
  bell.type = 'button';
  bell.dataset.uiAlerts = '1';
  bell.setAttribute('aria-haspopup', 'dialog');
  bell.setAttribute('aria-expanded', 'false');
  ctrl.prepend(bell);
  updateBell();
  pop = document.createElement('div');
  pop.className = 'pop hidden';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Price alerts');
  document.body.appendChild(pop);
  // Tabbing out of the popover closes it, so keyboard users never leave it open behind them.
  pop.addEventListener('focusout', (e) => { if (e.relatedTarget && !pop.contains(e.relatedTarget) && e.relatedTarget !== bell) closePop(false); });
  bell.onclick = (e) => { e.stopPropagation(); if (pop.classList.contains('hidden')) openPop(); else closePop(false); };
  document.addEventListener('click', (e) => {
    const t = e.target.closest?.('[data-alert-sym]');
    if (t) { e.stopPropagation(); openAlertFor(t.dataset.alertSym, Number(t.dataset.alertPx)); return; }
    const path = e.composedPath();
    if (!path.includes(pop) && !path.includes(bell) && e.target.isConnected) closePop(false);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.classList.contains('hidden')) closePop(true); });
}

async function checkNow() {
  const today = nyToday();
  const syms = [...new Set(alerts.filter((a) => isArmed(a, today)).map((a) => a.sym))];
  if (!syms.length) return;
  try {
    const d = await (await fetch('/api/market?fn=snapshots&symbols=' + syms.join(','))).json();
    const quotes = Object.fromEntries((d.snapshots || []).map((s) => [s.symbol, { price: s.price, prevClose: s.prevClose }]));
    const hits = dueAlertsV2(alerts, quotes, today);
    if (!hits.length) return;
    alerts = markFired(alerts, hits, quotes, Date.now(), today);
    save();
    const msg = hits.map((a) => firedText(a, quotes[a.sym]));
    toast(`<b>Price alert</b><br>${msg.map(esc).join('<br>')}`, 6000);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Compass price alert', { body: msg.join('\n') });
  } catch { /* try again next cycle */ }
}

export function initAlerts() {
  const v2 = load(ALERTS, null);
  // Beta 0.7 kept alerts under compass-alerts-v1. Migrate once; the old key is left as it was.
  alerts = Array.isArray(v2) ? migrateAlerts(v2) : migrateAlerts(load(ALERTS_V1, []));
  if (!Array.isArray(v2)) store(ALERTS, alerts);
  addBell();
  setInterval(checkNow, 30000);
  setTimeout(checkNow, 1500);
}
