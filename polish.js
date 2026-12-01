// Compass polish layer: chart theme, light/dark theme, density, price-tick flashes and line icons.
// Loaded as its own module so the main app stays untouched.

const STORE = 'compass-ui-v1';
const pref = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } })();
const savePref = () => { try { localStorage.setItem(STORE, JSON.stringify(pref)); } catch { /* blocked */ } };

export const THEMES = {
  dark: { text: '#8a8a93', grid: '#17171a', line: '#26262b', cross: '#55555d', label: '#26262b', up: '#26a69a', down: '#ef5350', accent: '#ff9f1a' },
  light: { text: '#6b6b70', grid: '#efefec', line: '#dcdcd8', cross: '#a0a0a6', label: '#3a3a3f', up: '#089981', down: '#e5484d', accent: '#d97706' },
};
const OLD = { up: '#2ea043', down: '#f85149', upA: 'rgba(46,160,67,.35)', downA: 'rgba(248,81,73,.35)', sma50: '#f2a900' };

export const theme = () => THEMES[pref.theme === 'light' ? 'light' : 'dark'];

/** Chart options layered over the app's own, so colours follow the theme. */
export function chartOptions(t = theme()) {
  return {
    layout: { background: { color: 'transparent' }, textColor: t.text, fontFamily: '"IBM Plex Mono", ui-monospace, monospace', fontSize: 11 },
    grid: { vertLines: { color: t.grid }, horzLines: { color: t.grid } },
    rightPriceScale: { borderColor: t.line },
    timeScale: { borderColor: t.line },
    crosshair: { vertLine: { color: t.cross, labelBackgroundColor: t.label }, horzLine: { color: t.cross, labelBackgroundColor: t.label } },
  };
}

/** Map the app's original colours to the current theme. */
export function recolor(c, t = theme()) {
  if (c === OLD.up) return t.up;
  if (c === OLD.down) return t.down;
  if (c === OLD.upA) return t.up + '59';
  if (c === OLD.downA) return t.down + '59';
  if (c === OLD.sma50) return t.accent;
  return c;
}

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a?.[k] || {}, v) : v;
  return out;
};

const charts = new Set();

function patchCharts() {
  const LWC = typeof window !== 'undefined' && window.LightweightCharts;
  if (!LWC || LWC.__compass) return;
  LWC.__compass = true;
  const create = LWC.createChart;
  LWC.createChart = (el, opts = {}) => {
    const chart = create(el, merge(opts, chartOptions()));
    const rec = { chart, candles: [] };
    charts.add(rec);
    const fixPoints = (pts) => pts.map((p) => (p && p.color ? { ...p, color: recolor(p.color) } : p));
    const wrapSeries = (s) => {
      const setData = s.setData.bind(s);
      const update = s.update.bind(s);
      s.setData = (pts) => setData(fixPoints(pts));
      s.update = (p) => update(p && p.color ? { ...p, color: recolor(p.color) } : p);
      if (s.setMarkers) { const sm = s.setMarkers.bind(s); s.setMarkers = (ms) => sm(ms.map((m) => ({ ...m, color: recolor(m.color) }))); }
      return s;
    };
    const addC = chart.addCandlestickSeries.bind(chart);
    chart.addCandlestickSeries = (o = {}) => {
      const t = theme();
      const s = wrapSeries(addC({ ...o, upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down, borderVisible: false }));
      rec.candles.push(s);
      return s;
    };
    const addH = chart.addHistogramSeries.bind(chart);
    chart.addHistogramSeries = (o = {}) => wrapSeries(addH(o));
    const addL = chart.addLineSeries.bind(chart);
    chart.addLineSeries = (o = {}) => wrapSeries(addL({ ...o, color: recolor(o.color) }));
    const remove = chart.remove.bind(chart);
    chart.remove = () => { charts.delete(rec); remove(); };
    return chart;
  };
}

function retheme() {
  const t = theme();
  for (const rec of charts) {
    try {
      rec.chart.applyOptions(chartOptions(t));
      rec.candles.forEach((s) => s.applyOptions({ upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down }));
    } catch { charts.delete(rec); }
  }
}

// ------------------------------------------------------------------ theme + density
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
};
const icon = (name) => `<svg class="ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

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

// ------------------------------------------------------------------ price-tick flashes
const lastPx = new Map();
export const parsePx = (s) => { const n = Number(String(s).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) && /\d/.test(s) ? n : null; };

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

if (typeof document !== 'undefined') {
  applyPrefs();
  patchCharts();
  // Charts load with `defer`; if they arrive late, patch them as soon as they exist.
  if (!window.LightweightCharts) window.addEventListener('load', patchCharts, { once: true });
  const run = () => { addControls(); iconize(); flashPrices(); };
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; run(); });
  }).observe(document.body, { childList: true, subtree: true });
  run();
}
