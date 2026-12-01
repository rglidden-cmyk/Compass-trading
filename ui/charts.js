// Charts: one themed factory for every TradingView chart, a registry of live charts for re-theming, and SVG fallbacks.
import { sma } from '../core.js';
import { chartOptions, formatPrice, formatVolume } from '../themes.js';
import { chartSummary, chartRows } from '../chartinfo.js';
import { esc } from './util.js';
import { theme } from './theme.js';
import { live } from './state.js';

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a?.[k] || {}, v) : v;
  return out;
};

/** Current chart colours, plus translucent up/down for volume bars. */
export const C = () => { const t = theme(); return { ...t, upA: t.up + '59', downA: t.down + '59', sma20: t.blue }; };

/** Price-axis format for price series: separators, sensible decimals (never "300000.00"). */
export const PRICE_FORMAT = { type: 'custom', formatter: formatPrice, minMove: 0.01 };

/**
 * TradingView-style readout in the chart's top-left corner: open, high, low, close, change and volume for the
 * candle under the crosshair (the latest one otherwise), plus moving-average values. Visual only: the chart's
 * text summary and data table carry the same information for screen readers.
 */
export function attachLegend(el, chart, candles, data, extras = []) {
  if (!data.length) return;
  let box = el.querySelector('.chart-legend');
  if (!box) { box = document.createElement('div'); box.className = 'chart-legend'; box.setAttribute('aria-hidden', 'true'); el.appendChild(box); }
  const index = new Map(data.map((b, i) => [b.time, i]));
  const show = (i) => {
    const b = data[i];
    if (!b) return;
    const prev = data[i - 1]?.close ?? b.open;
    const ch = prev ? (b.close / prev - 1) * 100 : 0;
    const cls = ch > 0 ? 'up' : ch < 0 ? 'down' : '';
    const sign = ch > 0 ? '+' : ch < 0 ? '−' : '';
    box.innerHTML = `<span class="lg-row">O <b>${formatPrice(b.open)}</b> H <b>${formatPrice(b.high)}</b> L <b>${formatPrice(b.low)}</b> C <b class="${cls}">${formatPrice(b.close)}</b> <b class="${cls}">${sign}${Math.abs(ch).toFixed(2)}%</b>${b.volume != null ? ` Vol <b>${formatVolume(b.volume)}</b>` : ''}</span>`
      + (extras.length ? `<span class="lg-row">${extras.map((x) => (x.values[i] == null ? '' : `<i style="background:${x.color}"></i>${x.label} <b>${formatPrice(x.values[i])}</b>`)).join(' ')}</span>` : '');
  };
  show(data.length - 1);
  chart.subscribeCrosshairMove((p) => {
    const i = p && p.time != null ? index.get(typeof p.time === 'object' ? `${p.time.year}-${String(p.time.month).padStart(2, '0')}-${String(p.time.day).padStart(2, '0')}` : p.time) : undefined;
    show(i ?? data.length - 1);
  });
}

/** Create a chart with the theme applied and register it so theme changes and cleanup reach it. */
export function makeChart(el, opts = {}) {
  const chart = window.LightweightCharts.createChart(el, merge(opts, chartOptions(theme())));
  live.charts.add({ el, chart, candles: [] });
  return chart;
}

/** Themed candlestick series (TradingView-style teal and red). */
export function addCandles(chart) {
  const t = theme();
  const s = chart.addCandlestickSeries({ upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down, borderVisible: false, priceFormat: PRICE_FORMAT });
  for (const rec of live.charts) if (rec.chart === chart) rec.candles.push(s);
  return s;
}

/** Re-colour every open chart after a theme switch. */
export function retheme() {
  const t = theme();
  for (const rec of [...live.charts]) {
    try {
      rec.chart.applyOptions(chartOptions(t));
      rec.candles.forEach((s) => s.applyOptions({ upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down }));
    } catch { live.charts.delete(rec); }
  }
}

/** "Mar 15, 10:05 AM ET": label for an intraday bar. */
export const etTime = (b) => new Date(b.t).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';

/**
 * Give a chart a text alternative: an aria-label summary and, unless table is false,
 * a "Show data table" toggle placed right after it. Safe to call again on every update.
 * opts: name, when(bar, i), fmt(number) for the summary; table (default true).
 */
export function describeChart(el, bars, opts = {}) {
  if (!el) return;
  el.setAttribute('role', 'figure'); // not "img": the chart library renders a focusable link inside
  el.setAttribute('aria-label', chartSummary(bars, opts));
  if (opts.table === false) return;
  let box = el.nextElementSibling;
  if (!box || !box.classList.contains('chart-a11y')) {
    box = document.createElement('div');
    box.className = 'chart-a11y';
    box.innerHTML = '<button type="button" class="link" data-dtable aria-expanded="false">Show data table</button><div class="dtable hidden" tabindex="0" role="region" aria-label="Chart data"></div>';
    el.after(box);
    const btn = box.querySelector('[data-dtable]');
    btn.setAttribute('aria-controls', (box.querySelector('.dtable').id = 'dt' + Math.random().toString(36).slice(2, 8)));
    btn.onclick = () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? 'Hide data table' : 'Show data table';
      box.querySelector('.dtable').classList.toggle('hidden', !open);
      if (open) renderTable(box);
    };
  }
  box._chart = { bars, opts };
  if (box.querySelector('[data-dtable]').getAttribute('aria-expanded') === 'true') renderTable(box);
}

function renderTable(box) {
  const { bars, opts } = box._chart;
  const t = chartRows(bars, { when: opts.when, fmt: opts.cell });
  const head = t.ohlc ? ['When', 'Open', 'High', 'Low', 'Close', 'Volume'] : ['When', opts.valueLabel || 'Value'];
  box.querySelector('.dtable').innerHTML = `<table><caption class="muted">${t.shown < t.total ? `Latest ${t.shown} of ${t.total} points, newest first` : `${t.total} points, newest first`}</caption>
    <thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${t.rows.map((r) => `<tr>${r.map((c, k) => (k ? `<td class="mono">${esc(c)}</td>` : `<th scope="row" class="mono">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
}

export function clearCharts(root) {
  for (const c of [...live.charts]) {
    if (!root || root.contains(c.el)) { try { c.chart.remove(); } catch { /* already gone */ } live.charts.delete(c); }
  }
}

/** Plain SVG line (the fallback when the chart library can't load). `levels` adds dashed alert lines. */
export function svgLine(el, closes, levels = []) {
  const w = 600, h = 200;
  // Levels near the data widen the axis; far-away levels are pinned to the edge so the price line isn't squashed.
  const dlo = Math.min(...closes), dhi = Math.max(...closes), pad = (dhi - dlo || dhi * 0.02) * 0.25;
  const near = levels.filter((l) => l.price >= dlo - pad && l.price <= dhi + pad).map((l) => l.price);
  const lo = Math.min(dlo, ...near), hi = Math.max(dhi, ...near);
  const yRaw = (v) => h - ((v - lo) / (hi - lo || 1)) * (h - 10) - 5;
  const y = (v) => Math.min(h - 2, Math.max(2, yRaw(v)));
  levels = levels.map((l) => (near.includes(l.price) ? l : { ...l, label: `${l.label} (off chart ${l.price > hi ? '↑' : '↓'})` }));
  const pts = closes.map((c, i) => `${(i / (closes.length - 1 || 1)) * w},${y(c)}`).join(' ');
  const color = closes.at(-1) >= closes[0] ? 'var(--up)' : 'var(--down)';
  const lines = levels.map((l) => `<line data-alert="${l.price}" x1="0" x2="${w}" y1="${y(l.price)}" y2="${y(l.price)}" stroke="var(--warn)" stroke-width="1" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><polyline fill="none" stroke="${color}" stroke-width="2" points="${pts}" vector-effect="non-scaling-stroke"/>${lines}</svg>`
    + levels.map((l) => `<span class="alert-tag" style="top:${(y(l.price) / h) * 100}%">${esc(l.label)}</span>`).join('');
}

/** Dashed price lines for alert levels on a drawn chart (or its SVG fallback). Records them on the element for tests and summaries. */
export function drawAlertLevels(el, drawn, levels, closes) {
  el.dataset.alertLines = levels.map((l) => l.price.toFixed(2)).join(',');
  if (!levels.length) return;
  if (drawn?.candles) {
    const color = C().warn;
    for (const l of levels) drawn.candles.createPriceLine({ price: l.price, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: l.label });
  } else {
    svgLine(el, closes, levels);
  }
}

export function drawChart(el, data, intraday, withSma) {
  if (!window.LightweightCharts || !data.length) return svgLine(el, data.map((b) => b.c));
  const c = C();
  const chart = makeChart(el, {
    autoSize: true,
    timeScale: { timeVisible: intraday, secondsVisible: false },
    crosshair: { mode: 0 },
  });
  const time = (b) => (intraday ? Math.floor(Date.parse(b.t) / 1000) : b.t.slice(0, 10));
  const candles = addCandles(chart);
  const ohlc = data.map((b) => ({ time: time(b), open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v }));
  candles.setData(ohlc.map(({ volume, ...x }) => x));
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  vol.setData(data.map((b) => ({ time: time(b), value: b.v, color: b.c >= b.o ? c.upA : c.downA })));
  const extras = [];
  if (withSma) {
    const closes = data.map((b) => b.c);
    for (const [n, color] of [[20, c.blue], [50, c.accent]]) {
      const s = sma(closes, n);
      const line = chart.addLineSeries({ color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, priceFormat: PRICE_FORMAT, crosshairMarkerVisible: false });
      line.setData(data.map((b, i) => (s[i] == null ? null : { time: time(b), value: +s[i].toFixed(4) })).filter(Boolean));
      extras.push({ label: `SMA ${n}`, color, values: s });
    }
  }
  attachLegend(el, chart, candles, ohlc, extras);
  chart.timeScale().fitContent();
  return { chart, candles };
}
