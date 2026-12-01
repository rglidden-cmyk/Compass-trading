// Theme and density preferences, header icon buttons, line icons and price-tick flashes.
import { THEMES, parsePx } from '../themes.js';
import { retheme } from './charts.js';

const STORE = 'compass-ui-v1';
const pref = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } })();
const savePref = () => { try { localStorage.setItem(STORE, JSON.stringify(pref)); } catch { /* blocked */ } };

export const theme = () => THEMES[pref.theme === 'light' ? 'light' : 'dark'];

function applyPrefs() {
  document.documentElement.dataset.theme = pref.theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.density = pref.density === 'comfortable' ? 'comfortable' : 'compact';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = pref.theme === 'light' ? '#f7f7f5' : '#070708';
}

const ICONS = {
  sun: '<path d="M8 3V1.5M8 14.5V13M3 8H1.5M14.5 8H13M4.5 4.5 3.4 3.4M12.6 12.6l-1.1-1.1M4.5 11.5l-1.1 1.1M12.6 3.4l-1.1 1.1"/><circle cx="8" cy="8" r="2.75"/>',
  moon: '<path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z"/>',
  rows: '<path d="M2 4h12M2 8h12M2 12h12"/>',
  rowsWide: '<path d="M2 3.5h12M2 8h12M2 12.5h12"/><path d="M2 5.75h12M2 10.25h12" opacity=".35"/>',
  help: '<circle cx="8" cy="8" r="6.25"/><path d="M6.4 6.2a1.7 1.7 0 0 1 3.2.8c0 1.2-1.6 1.4-1.6 2.5"/><path d="M8 11.6v.1"/>',
  refresh: '<path d="M13.25 8A5.25 5.25 0 1 1 11.7 4.3"/><path d="M12 1.75v2.9H9.1"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  bell: '<path d="M4 11.5V7a4 4 0 0 1 8 0v4.5l1.2 1.3H2.8Z"/><path d="M6.6 14.2a1.5 1.5 0 0 0 2.8 0"/>',
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

function addControls() {
  const badges = document.querySelector('.badges');
  if (!badges || document.querySelector('.ui-ctrl')) return;
  const box = document.createElement('div');
  box.className = 'ui-ctrl';
  box.innerHTML = '<button type="button" data-ui-theme></button><button type="button" data-ui-density></button>';
  badges.after(box);
  const tb = box.querySelector('[data-ui-theme]');
  const db = box.querySelector('[data-ui-density]');
  const label = () => {
    const light = pref.theme === 'light';
    tb.innerHTML = icon(light ? 'moon' : 'sun');
    tb.title = light ? 'Switch to dark theme' : 'Switch to light theme';
    tb.setAttribute('aria-label', tb.title);
    const comfy = pref.density === 'comfortable';
    db.innerHTML = icon(comfy ? 'rows' : 'rowsWide');
    db.title = comfy ? 'Compact rows' : 'Comfortable rows';
    db.setAttribute('aria-label', db.title);
  };
  tb.onclick = () => { pref.theme = pref.theme === 'light' ? 'dark' : 'light'; savePref(); applyPrefs(); retheme(); label(); };
  db.onclick = () => { pref.density = pref.density === 'comfortable' ? 'compact' : 'comfortable'; savePref(); applyPrefs(); label(); };
  label();
}

function iconize(root = document) {
  root.querySelectorAll('.phead [data-lesson]:not([data-ico])').forEach((b) => { b.dataset.ico = '1'; b.innerHTML = icon('help'); b.setAttribute('aria-label', '30-second lesson'); });
  root.querySelectorAll('.phead [data-refresh]:not([data-ico])').forEach((b) => { b.dataset.ico = '1'; b.innerHTML = icon('refresh'); b.setAttribute('aria-label', 'Refresh'); });
  root.querySelectorAll('.modal-head .close:not([data-ico])').forEach((b) => { b.dataset.ico = '1'; b.innerHTML = icon('close'); });
}

const lastPx = new Map();
function flashPrices() {
  document.querySelectorAll('[data-live="W"] tr[data-sym]').forEach((tr) => {
    const cell = tr.cells[1];
    if (!cell) return;
    const px = parsePx(cell.textContent);
    const key = tr.dataset.sym;
    const prev = lastPx.get(key);
    if (px != null && prev != null && px !== prev && !cell.dataset.flashed) {
      cell.dataset.flashed = '1';
      cell.classList.add(px > prev ? 'tick-up' : 'tick-down');
    }
    if (px != null) lastPx.set(key, px);
  });
}

export function initTheme() {
  applyPrefs();
  const run = () => { iconize(); flashPrices(); };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; run(); });
  }).observe(document.body, { childList: true, subtree: true });
  addControls();
  run();
}
