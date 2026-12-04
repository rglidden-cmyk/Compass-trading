// Markets: chart workspace with indicators, the strategies' own quantitative estimators, saved layouts, and a
// market-conditions (momentum regime) analysis. Uses only this server's market data; when none is configured the page
// says so and offers a clearly stamped SIMULATED sample instead of inventing prices.
import { mountShell, settings, addCommands } from './shell.js';
import { $, $$, esc, num, pct, spct, price, records, marketStatus, getJSON, toast } from './fmt.js';
import { Chart } from './chart.js';
import * as I from './indicators.js';

addCommands([{ group: 'Chart', label: 'Toggle fullscreen chart', hint: 'Markets', run: () => $('#fsBtn')?.click() }, { group: 'Chart', label: 'Download chart snapshot', hint: 'Markets', run: () => $('#snapBtn')?.click() }]);
mountShell('markets');
const rec = await records();
const ms = await marketStatus();
const params = new URLSearchParams(location.search);

const INDICATORS = [
  ['Overlays', [['sma20', 'SMA 20'], ['sma50', 'SMA 50'], ['sma200', 'SMA 200'], ['ema21', 'EMA 21'], ['bb', 'Bollinger Bands (20, 2)'], ['spy', 'Compare with SPY'], ['volume', 'Volume']]],
  ['Oscillators', [['rsi', 'RSI (14)'], ['macd', 'MACD (12, 26, 9)'], ['adx', 'ADX (14)'], ['atr', 'ATR (14)']]],
  ['Quantitative (model outputs)', [['kalman', 'Kalman trend forecast'], ['lintrend', 'Linear trend t-stat'], ['yz', 'Yang–Zhang volatility'], ['rvol', 'Realised volatility (21d)'], ['dd', 'Drawdown'], ['regime', 'Momentum regime']]],
];
const PRESETS = {
  'price-volume': { label: 'Price + volume', on: ['volume', 'sma50', 'sma200'] },
  'price-rsi-macd': { label: 'Price + RSI + MACD', on: ['volume', 'ema21', 'rsi', 'macd'] },
  'returns-drawdown': { label: 'Returns + drawdown vs SPY', on: ['spy', 'dd'], scale: 'pct', type: 'line' },
  'price-vol-regime': { label: 'Price + volatility + regime', on: ['volume', 'yz', 'rvol', 'regime'] },
  quant: { label: 'Quant: Kalman + linear trend + regime', on: ['sma200', 'kalman', 'lintrend', 'regime'] },
};
const LKEY = 'compass-layouts-v1';
const saved = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '{}'); } catch { return {}; } };
const state = { sym: (params.get('s') || 'SPY').toUpperCase(), on: new Set(PRESETS['price-volume'].on), type: settings().chartType || 'candles', scale: 'lin', range: '1Y', data: null, spy: null, simulated: false };
const preset = params.get('layout');
if (PRESETS[preset]) { state.on = new Set(PRESETS[preset].on); state.scale = PRESETS[preset].scale || 'lin'; if (PRESETS[preset].type) state.type = PRESETS[preset].type; }

// ---------- toolbar ----------
const seg = (el, items, cur, on) => { el.innerHTML = items.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join(''); el.onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; $$('button', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); on(b.dataset.k); }; };
seg($('#rangeSeg'), ['1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'MAX'].map((k) => [k, k]), state.range, (k) => { state.range = k; chart?.range(k); });
seg($('#typeSeg'), [['candles', 'Candles'], ['ohlc', 'OHLC'], ['line', 'Line'], ['area', 'Area']], state.type, (k) => { state.type = k; apply(); });
seg($('#scaleSeg'), [['lin', 'Lin'], ['log', 'Log'], ['pct', '%']], state.scale, (k) => { state.scale = k; apply(); });
const syms = [...new Set([...(rec.universe?.symbols || []), ...(rec.crossUniverse?.symbols || []), 'BIL'])];
$('#symList').innerHTML = syms.map((s) => `<option value="${s}">`).join('');

function renderLayouts() {
  const s = saved();
  $('#layoutSel').innerHTML = `<option value="">Layout…</option><optgroup label="Presets">${Object.entries(PRESETS).map(([k, p]) => `<option value="p:${k}">${esc(p.label)}</option>`).join('')}</optgroup>${Object.keys(s).length ? `<optgroup label="Saved in this browser">${Object.keys(s).map((k) => `<option value="s:${esc(k)}">${esc(k)}</option>`).join('')}</optgroup>` : ''}`;
}
renderLayouts();
$('#layoutSel').addEventListener('change', (e) => {
  const v = e.target.value; if (!v) return;
  const p = v.startsWith('p:') ? PRESETS[v.slice(2)] : saved()[v.slice(2)];
  if (p) { state.on = new Set(p.on); if (p.scale) state.scale = p.scale; if (p.type) state.type = p.type; seg($('#typeSeg'), [['candles', 'Candles'], ['ohlc', 'OHLC'], ['line', 'Line'], ['area', 'Area']], state.type, (k) => { state.type = k; apply(); }); seg($('#scaleSeg'), [['lin', 'Lin'], ['log', 'Log'], ['pct', '%']], state.scale, (k) => { state.scale = k; apply(); }); apply(); }
  e.target.value = '';
});
$('#saveLayout').addEventListener('click', () => {
  const name = `Layout ${Object.keys(saved()).length + 1} (${[...state.on].slice(0, 3).join(', ')})`;
  try { localStorage.setItem(LKEY, JSON.stringify({ ...saved(), [name]: { on: [...state.on], scale: state.scale, type: state.type } })); toast(`Saved "${name}" in this browser.`); renderLayouts(); } catch { toast('This browser blocked storage, so the layout could not be saved.'); }
});
const pop = $('#indPop');
$('#indBtn').addEventListener('click', () => {
  const open = pop.hidden; pop.hidden = !open; $('#indBtn').setAttribute('aria-expanded', String(open));
  if (open) pop.innerHTML = INDICATORS.map(([g, list]) => `<h3>${g}</h3><div class="ind-menu">${list.map(([k, l]) => `<label><input type="checkbox" data-ind="${k}" ${state.on.has(k) ? 'checked' : ''}> ${l}</label>`).join('')}</div>`).join('');
});
pop.addEventListener('change', (e) => { const k = e.target.dataset.ind; if (!k) return; e.target.checked ? state.on.add(k) : state.on.delete(k); apply(); });
document.addEventListener('click', (e) => { if (!pop.hidden && !e.target.closest('#indPop, #indBtn')) { pop.hidden = true; $('#indBtn').setAttribute('aria-expanded', 'false'); } });
$('#fsBtn').addEventListener('click', () => { const c = $('#chartCard'); c.classList.toggle('full'); chart?.setOptions({ mainHeight: c.classList.contains('full') ? Math.max(360, innerHeight - 120 - paneCount() * 110) : 420 }); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#chartCard').classList.contains('full')) $('#fsBtn').click(); });
$('#snapBtn').addEventListener('click', () => chart?.snapshot(`compass-${state.sym}.png`));
$('#symForm').addEventListener('submit', (e) => { e.preventDefault(); const s = $('#sym').value.trim().toUpperCase(); if (/^[A-Z.]{1,10}$/.test(s)) load(s); });
const paneCount = () => ['rsi', 'macd', 'adx', 'atr', 'kalman', 'lintrend', 'yz', 'rvol', 'dd'].filter((k) => state.on.has(k)).length + (state.on.has('regime') ? 0.3 : 0);

// ---------- chart ----------
let chart = null, comp = null;
function apply() {
  const d = state.data; if (!d || !chart) return;
  const B = d.bars, c = B.map((b) => b.c), on = (k) => state.on.has(k);
  const overlays = [];
  if (on('sma20')) overlays.push({ label: 'SMA20', values: I.sma(c, 20), color: '#E8B45B' });
  if (on('sma50')) overlays.push({ label: 'SMA50', values: I.sma(c, 50), color: '#49C6DC' });
  if (on('sma200')) overlays.push({ label: 'SMA200', values: I.sma(c, 200), color: '#B48CFF' });
  if (on('ema21')) overlays.push({ label: 'EMA21', values: I.ema(c, 21), color: '#F59ECF' });
  if (on('bb')) { const b = I.bollinger(c); overlays.push({ label: 'BB', values: b.mid, band: { up: b.up, lo: b.lo }, color: 'rgba(160,169,183,.7)', dash: [3, 3] }); }
  const panes = [];
  if (on('rsi')) panes.push({ id: 'rsi', label: 'RSI 14', range: [0, 100], guides: [30, 70], series: [{ values: I.rsi(c), color: '#B48CFF', label: '' }], format: (v) => (v == null ? '—' : v.toFixed(1)) });
  if (on('macd')) { const m = I.macd(c); panes.push({ id: 'macd', label: 'MACD 12 26 9', zero: true, series: [{ type: 'hist', values: m.hist }, { values: m.line, color: '#4D8DFF', label: 'MACD' }, { values: m.signal, color: '#E8B45B', label: 'Signal' }] }); }
  if (on('adx')) { const a = I.adx(B); panes.push({ id: 'adx', label: 'ADX 14', range: [0, 60], guides: [25], series: [{ values: a.adx, color: '#F1F4F8', label: 'ADX' }, { values: a.pdi, color: '#20C997', label: '+DI' }, { values: a.mdi, color: '#F06464', label: '−DI' }], format: (v) => (v == null ? '—' : v.toFixed(1)) }); }
  if (on('atr')) panes.push({ id: 'atr', label: 'ATR 14', series: [{ values: I.atr(B), color: '#49C6DC', label: '' }] });
  if (on('kalman')) panes.push({ id: 'kalman', label: 'Kalman trend ŝ/√r (quant31.kalmanTrend)', zero: true, series: [{ values: I.kalman(c), color: '#4D8DFF', label: '' }] });
  if (on('lintrend')) panes.push({ id: 'lintrend', label: 'Linear trend t-stat, 252d (quant31.linearTrend)', zero: true, guides: [-2, 2], series: [{ values: I.linTrend(c), color: '#49C6DC', label: '' }], format: (v) => (v == null ? '—' : v.toFixed(2)) });
  if (on('yz')) panes.push({ id: 'yz', label: 'Yang–Zhang volatility, 60d (quant31.yangZhangVol)', series: [{ values: I.yzVol(B), color: '#E8B45B', label: '' }], format: (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`) });
  if (on('rvol')) panes.push({ id: 'rvol', label: 'Realised volatility, 21d', series: [{ values: I.rollingVol(c), color: '#F59ECF', label: '' }], format: (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`) });
  if (on('dd')) panes.push({ id: 'dd', label: 'Drawdown from peak', series: [{ type: 'area', values: I.drawdown(c), color: '#F06464', label: '' }], format: (v) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`), range: null, zero: true });
  if (on('regime')) panes.push({ id: 'regime', type: 'regime', label: 'Momentum regime', height: 40, states: I.regimes(c), colors: I.REGIMES.map((r) => r.color), names: I.REGIMES.map((r) => r.name) });
  comp = on('spy') && state.spy && state.sym !== 'SPY' ? alignTo(B, state.spy.bars) : null;
  chart.setOptions({ type: state.type, scale: state.scale, volume: on('volume'), overlays, panes, compare: comp ? { label: 'SPY', values: comp, color: '#B48CFF' } : null, mainHeight: $('#chartCard').classList.contains('full') ? Math.max(360, innerHeight - 120 - panes.length * 110) : 420 });
  const u = new URL(location.href); u.searchParams.set('s', state.sym); u.searchParams.delete('layout'); history.replaceState(null, '', u);
}
const alignTo = (B, other) => { const m = new Map(other.map((b) => [String(b.t).slice(0, 10), b.c])); return B.map((b) => m.get(String(b.t).slice(0, 10)) ?? null); };

async function fetchBars(sym) {
  const d = await getJSON(`/api/market?fn=bars&symbol=${encodeURIComponent(sym)}&range=MAX&adj=all`);
  return d && d.bars?.length ? d : null;
}

async function load(sym, { simulated = false } = {}) {
  state.sym = sym; $('#sym').value = sym;
  $$('#watch tr[data-s]').forEach((r) => r.setAttribute('aria-selected', String(r.dataset.s === sym)));
  if (!ms.connected && !simulated) return notConnected();
  $('#chartArea').innerHTML = '<div class="skel" style="height:460px;margin:12px"></div>';
  const [d, spy] = await Promise.all([fetchBars(sym), sym === 'SPY' ? null : fetchBars('SPY')]);
  if (!d) { $('#chartArea').innerHTML = `<div class="unavail"><strong>No data for ${esc(sym)}</strong><p>The provider returned no bars for this symbol.</p></div>`; return; }
  if (d.demo && !simulated) return notConnected();
  state.data = d; state.spy = spy || d; state.simulated = !!d.demo;
  $('#chartArea').innerHTML = '<div id="chart"></div>';
  chart = new Chart($('#chart'), { ariaLabel: `${sym} daily chart` });
  chart.setData(d.bars, { symbol: sym, simulated: state.simulated });
  apply(); chart.range(state.range);
  const last = d.bars.at(-1), prev = d.bars.at(-2);
  $('#mTitle').textContent = sym;
  $('#mSub').innerHTML = `${state.simulated ? '<span class="sim-stamp">SIMULATED</span> Sample bars generated by the server because no market data is configured. Not real prices. ' : ''}Last <b class="num" style="color:var(--text)">${price(last.c)}</b> <span class="num ${last.c >= prev.c ? 'pos' : 'neg'}">${spct(last.c / prev.c - 1, 2)}</span> · as of ${esc(String(last.t).slice(0, 10))} · ${d.bars.length.toLocaleString()} daily bars · ${esc(d.provenance?.adjustment || 'adjusted')}${d.quality?.issues?.length ? ` · ${d.quality.issues.length} data-quality note(s)` : ''}`;
  conditions(d, state.spy);
}

function notConnected() {
  $('#chartArea').innerHTML = `<div class="unavail" style="min-height:420px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg><strong>Market data is not connected on this server</strong><p>${esc(ms.reason || '')}</p><p>Compass never invents prices. You can explore the chart tools on a sample that is clearly stamped SIMULATED.</p><button type="button" class="btn sm" id="simBtn">Load a SIMULATED sample</button></div>`;
  $('#simBtn').addEventListener('click', () => load(state.sym, { simulated: true }));
  $('#condBody').innerHTML = '<div class="unavail"><strong>Needs market data</strong><p>Regime analysis runs on real daily bars for the selected instrument.</p></div>';
}

// ---------- market conditions ----------
function conditions(d, spy) {
  const c = d.bars.map((b) => b.c), st = I.regimes(c), bench = d === spy ? null : alignTo(d.bars, spy.bars);
  const S = I.regimeStats(c, st, bench), cur = st.at(-1);
  $('#regKey').innerHTML = I.REGIMES.map((r) => `<span><i style="background:${r.color}"></i>${r.name}</span>`).join('');
  // full-history timeline
  const W = 1000, H = 34, n = st.length, first = st.findIndex((x) => x != null);
  const segs = []; let s0 = first, k = st[first];
  for (let i = first + 1; i <= n; i++) { if (i === n || st[i] !== k) { if (k != null) segs.push([s0, i - 1, k]); s0 = i; k = st[i]; } }
  const X = (i) => ((i - first) / Math.max(1, n - 1 - first)) * W;
  const years = []; let ly = null; for (let i = first; i < n; i++) { const y = String(d.bars[i].t).slice(0, 4); if (y !== ly) { if (ly) years.push([i, y]); ly = y; } }
  $('#condBody').innerHTML = `
    ${state.simulated ? '<div class="notice sim" style="margin-bottom:12px"><p><span class="sim-stamp">SIMULATED</span> These statistics are computed on simulated bars and describe nothing real.</p></div>' : ''}
    <p style="margin:0 0 10px">Current state for <b>${esc(state.sym)}</b>: ${cur == null ? 'not enough history' : `<span class="badge" style="color:${I.REGIMES[cur].color};border-color:${I.REGIMES[cur].color}">${I.REGIMES[cur].name}</span>`} <span class="muted small-note">12-month and 1-month return signs, as of ${esc(String(d.bars.at(-1).t).slice(0, 10))}. A description of the recent past, not a forecast.</span></p>
    <svg viewBox="0 0 ${W} ${H + 16}" style="width:100%;height:auto;display:block" role="img" aria-label="Regime timeline for ${esc(state.sym)}">${segs.map(([a, b, k2]) => `<rect x="${X(a)}" y="0" width="${Math.max(0.8, X(b) - X(a) + 1)}" height="${H}" fill="${I.REGIMES[k2].color}" opacity=".8"><title>${I.REGIMES[k2].name}: ${String(d.bars[a].t).slice(0, 10)} → ${String(d.bars[b].t).slice(0, 10)}</title></rect>`).join('')}${years.filter((_, i) => years.length < 14 || i % 2 === 0).map(([i, y]) => `<text x="${X(i)}" y="${H + 13}" font-size="10" fill="var(--muted)" font-family="var(--mono)">${y}</text>`).join('')}</svg>
    <div class="tablewrap" style="margin-top:12px"><table class="cardtable"><thead><tr><th scope="col">Regime</th><th class="n" scope="col">Days</th><th class="n" scope="col">Share</th><th class="n" scope="col">${esc(state.sym)} return / yr</th><th class="n" scope="col">Volatility</th><th class="n" scope="col">Sharpe</th><th class="n" scope="col">Worst day</th>${bench ? '<th class="n" scope="col">SPY return / yr</th><th class="n" scope="col">SPY Sharpe</th>' : ''}</tr></thead><tbody>
    ${S.map((r) => `<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${r.color};margin-right:8px"></i>${r.name}</td><td class="n">${r.n.toLocaleString()}</td><td class="n">${pct(r.share, 0)}</td><td class="n ${r.s?.ret > 0 ? 'pos' : 'neg'}">${r.s ? spct(r.s.ret) : '—'}</td><td class="n">${r.s ? pct(r.s.vol) : '—'}</td><td class="n">${r.s ? num(r.s.sharpe) : '—'}</td><td class="n">${r.s ? spct(r.s.worst, 1) : '—'}</td>${bench ? `<td class="n">${r.b ? spct(r.b.ret) : '—'}</td><td class="n">${r.b ? num(r.b.sharpe) : '—'}</td>` : ''}</tr>`).join('')}
    </tbody></table></div>
    <p class="small-note" style="margin-top:8px">Each day's state uses closes up to that day; the return counted is the next day's, so there is no look-ahead. Small samples (under ~100 days) are noisy. This is the state definition used by the regime-sizing challenger; it describes history and does not predict future markets.</p>`;
}

// ---------- watchlist ----------
async function watchlist() {
  const groups = [['Research universe', rec.universe?.symbols || []], ['Cross-market', rec.crossUniverse?.symbols || []]];
  let quotes = {};
  if (ms.connected) { const all = [...new Set(groups.flatMap((g) => g[1]))]; const q = await getJSON(`/api/market?fn=snapshots&symbols=${all.slice(0, 50).join(',')}`); if (q && !q.demo) for (const s of q.snapshots) quotes[s.symbol] = s; }
  const any = Object.values(quotes)[0];
  $('#wlTime').textContent = any?.time ? `as of ${String(any.time).slice(0, 16).replace('T', ' ')} UTC` : (ms.connected ? '' : 'no live data');
  $('#watch').innerHTML = `<table class="wl"><tbody>${groups.map(([g, list]) => `<tr class="grp"><td colspan="3">${g}</td></tr>${list.map((s) => { const q = quotes[s], ch = q?.price && q.prevClose ? q.price / q.prevClose - 1 : null;
    return `<tr data-s="${s}" tabindex="0" aria-selected="${s === state.sym}"><td>${s}</td><td class="n">${q?.price ? price(q.price) : '<span class="faint">—</span>'}</td><td class="n ${ch > 0 ? 'pos' : ch < 0 ? 'neg' : ''}">${ch == null ? '' : spct(ch, 2)}</td></tr>`; }).join('')}`).join('')}</tbody></table>`;
}
$('#watch').addEventListener('click', (e) => { const r = e.target.closest('tr[data-s]'); if (r) load(r.dataset.s, { simulated: state.simulated }); });
$('#watch').addEventListener('keydown', (e) => { const r = e.target.closest('tr[data-s]'); if (r && e.key === 'Enter') load(r.dataset.s, { simulated: state.simulated }); });
$('#mStatus').innerHTML = `<span class="dot ${ms.connected ? 'on' : 'off'}"></span>${ms.connected ? `Connected · ${esc(ms.provider)}` : 'Market data not connected'}`;
document.addEventListener('compass:settings', (e) => { state.type = e.detail.chartType; seg($('#typeSeg'), [['candles', 'Candles'], ['ohlc', 'OHLC'], ['line', 'Line'], ['area', 'Area']], state.type, (k) => { state.type = k; apply(); }); apply(); });

watchlist();
await load(state.sym);
window.__pageReady = true;
