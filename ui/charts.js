// Charts: one themed factory for every TradingView chart, a registry of live charts for re-theming, and SVG fallbacks.
import { sma } from '../core.js';
import { chartOptions } from '../themes.js';
import { theme } from './theme.js';
import { live } from './state.js';

const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a?.[k] || {}, v) : v;
  return out;
};

/** Current chart colours, plus translucent up/down for volume bars. */
export const C = () => { const t = theme(); return { ...t, upA: t.up + '59', downA: t.down + '59', sma20: t.blue }; };

/** Create a chart with the theme applied and register it so theme changes and cleanup reach it. */
export function makeChart(el, opts = {}) {
  const chart = window.LightweightCharts.createChart(el, merge(opts, chartOptions(theme())));
  live.charts.add({ el, chart, candles: [] });
  return chart;
}

/** Themed candlestick series (TradingView-style teal and red). */
export function addCandles(chart) {
  const t = theme();
  const s = chart.addCandlestickSeries({ upColor: t.up, downColor: t.down, wickUpColor: t.up, wickDownColor: t.down, borderVisible: false });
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

export function clearCharts(root) {
  for (const c of [...live.charts]) {
    if (!root || root.contains(c.el)) { try { c.chart.remove(); } catch { /* already gone */ } live.charts.delete(c); }
  }
}

export function svgLine(el, closes) {
  const w = 600, h = 200;
  const lo = Math.min(...closes), hi = Math.max(...closes);
  const pts = closes.map((c, i) => `${(i / (closes.length - 1 || 1)) * w},${h - ((c - lo) / (hi - lo || 1)) * (h - 10) - 5}`).join(' ');
  const color = closes.at(-1) >= closes[0] ? 'var(--up)' : 'var(--down)';
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><polyline fill="none" stroke="${color}" stroke-width="2" points="${pts}"/></svg>`;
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
  candles.setData(data.map((b) => ({ time: time(b), open: b.o, high: b.h, low: b.l, close: b.c })));
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  vol.setData(data.map((b) => ({ time: time(b), value: b.v, color: b.c >= b.o ? c.upA : c.downA })));
  if (withSma) {
    const closes = data.map((b) => b.c);
    for (const [n, color] of [[20, '#4ea1ff'], [50, c.accent]]) {
      const s = sma(closes, n);
      const line = chart.addLineSeries({ color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      line.setData(data.map((b, i) => (s[i] == null ? null : { time: time(b), value: +s[i].toFixed(4) })).filter(Boolean));
    }
  }
  chart.timeScale().fitContent();
  return { chart, candles };
}
