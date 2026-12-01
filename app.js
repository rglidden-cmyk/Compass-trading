// Compass Terminal beta - browser app. Plain ES modules, no build step.
import {
  CODES, parseCommand, sma, rsi, newAccount, equity, ensureDay, checkOrder, placeOrder, processOrders, cancelOrder,
  journalStats, DEFAULT_RISK, GLOSSARY, ACADEMY, WEEK1,
  newReplay, replayStep, replayTrade, replayReport, replayLessons, replayPrice,
} from './core.js';

import { STRATEGIES, backtest, splitTest, verdict, RULE_INDICATORS, RULE_OPS, describeRule } from './strategies.js';
import {
  COURSE, gradeQuiz, newTraining, levelFor, recordQuiz, recordPractice, recordDrill, weekDone, nextWeek, XP,
  rng, positionSize, sizingQuestion, checkSizing, expectancyQuestion, trendQuestion, DRILLS,
} from './training.js';
import { SCENARIOS } from './extras.js';

const MYSTERY_POOL = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AMD', 'NFLX', 'JPM', 'XOM', 'KO', 'DIS', 'INTC', 'WMT', 'COST', 'NKE', 'BA', 'PYPL', 'V', 'MA', 'UBER', 'SBUX', 'MCD', 'PLTR', 'CRM', 'ORCL', 'ADBE', 'SPY', 'QQQ'];

// ------------------------------------------------------------------ state
const STORE = 'compass-beta-v1';
const WORKSPACES = {
  briefing: { name: 'Morning Briefing', slots: ['TOP', 'WEI', 'MOST', 'W', 'GP', 'LEARN'] },
  research: { name: 'Stock Research', slots: ['DES', 'GP', 'FA', 'N', 'ASK', 'W'] },
  trader: { name: 'Day Trader Lite', slots: ['GIP', 'MOST', 'W', 'TRADE', 'PORT', 'JRNL'] },
  macro: { name: 'Macro Desk', slots: ['WEI', 'SECT', 'TOP', 'GP', 'W', 'LEARN'] },
};
const INDEX_ETFS = [['SPY', 'S&P 500 (US large caps)'], ['QQQ', 'Nasdaq-100 (US tech-heavy)'], ['DIA', 'Dow Jones 30'], ['IWM', 'Russell 2000 (US small caps)'], ['EFA', 'Developed markets ex-US'], ['EEM', 'Emerging markets'], ['TLT', 'Long US Treasuries'], ['GLD', 'Gold']];
const SECTOR_ETFS = [['XLK', 'Technology'], ['XLC', 'Communication'], ['XLY', 'Consumer discretionary'], ['XLP', 'Consumer staples'], ['XLF', 'Financials'], ['XLV', 'Health care'], ['XLI', 'Industrials'], ['XLE', 'Energy'], ['XLB', 'Materials'], ['XLU', 'Utilities'], ['XLRE', 'Real estate']];

function defaults() {
  return {
    mode: 'simple', symbol: 'AAPL', watchlist: ['AAPL', 'MSFT', 'NVDA', 'SPY', 'TSLA'],
    workspace: 'research', slots: [...WORKSPACES.research.slots], focus: 0, range: '6M', smaOn: true,
    acct: newAccount(100000), risk: { ...DEFAULT_RISK }, missions: { lookup: false, why: false, trade: false, replay: false, pro: false }, replays: [],
    ask: { date: '', n: 0 }, notes: {}, lessonIdx: 0, train: newTraining(),
  };
}
let S = load();
const live = { prices: {}, snaps: {}, status: { marketData: 'demo', ask: false, askDailyLimit: 10 }, charts: new Set() };

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (s && s.acct) return { ...defaults(), ...s, risk: { ...DEFAULT_RISK, ...s.risk }, train: { ...newTraining(), ...s.train } };
  } catch { /* ignore */ }
  return defaults();
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch { /* storage full or blocked */ } }

// ------------------------------------------------------------------ utils
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x, d = 2) => (x == null || isNaN(x) ? '—' : (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const num = (x, d = 2) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const big = (x) => {
  if (x == null || isNaN(x)) return '—';
  const a = Math.abs(x);
  const s = a >= 1e12 ? (a / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'K' : a.toFixed(0);
  return (x < 0 ? '-' : '') + s;
};
const pct = (x) => (x == null || isNaN(x) ? '<span>—</span>' : `<span class="${x > 0 ? 'up' : x < 0 ? 'down' : 'flat'}">${Math.abs(x).toFixed(2)}%</span>`);
const signed = (x) => (x == null || isNaN(x) ? '—' : `<span class="${x > 0 ? 'up' : x < 0 ? 'down' : 'flat'}">${money(Math.abs(x))}</span>`);
const term = (key, label) => `<span class="term" data-term="${key}">${label}</span>`;
const ago = (iso) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.innerHTML = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

// ------------------------------------------------------------------ data
const cache = new Map();
async function api(path, ttl = 15000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const r = await fetch('/api/' + path);
  const v = await r.json().catch(() => ({ error: 'Bad response' }));
  if (!r.ok || v.error) throw new Error(v.error || `HTTP ${r.status}`);
  cache.set(path, { t: Date.now(), v });
  return v;
}
async function quotes(symbols) {
  const list = [...new Set(symbols.filter(Boolean))];
  if (!list.length) return {};
  const out = {};
  for (let i = 0; i < list.length; i += 30) {
    const chunk = list.slice(i, i + 30);
    const d = await api('market?fn=snapshots&symbols=' + encodeURIComponent(chunk.join(',')), 10000);
    for (const s of d.snapshots) {
      out[s.symbol] = s;
      live.snaps[s.symbol] = s;
      if (s.price > 0) live.prices[s.symbol] = s.price;
    }
  }
  return out;
}
const bars = (sym, range) => api(`market?fn=bars&symbol=${encodeURIComponent(sym)}&range=${range}`, range === '1D' || range === '5D' ? 30000 : 300000);
const news = (syms) => api('market?fn=news&symbols=' + encodeURIComponent(syms.join(',')), 60000);
const fundamentals = (sym) => api('fundamentals?symbol=' + encodeURIComponent(sym), 3600000);
const chg = (s) => (s && s.prevClose ? ((s.price / s.prevClose) - 1) * 100 : null);

async function ask(question, symbol) {
  const today = new Date().toISOString().slice(0, 10);
  if (S.ask.date !== today) S.ask = { date: today, n: 0 };
  const limit = live.status.askDailyLimit || 10;
  if (S.ask.n >= limit) return { error: `You've used today's ${limit} ASK questions. They reset tomorrow. Try LEARN meanwhile.` };
  const eq = equity(S.acct, live.prices);
  const context = `Viewing ${symbol || S.symbol}. Paper account equity ${money(eq)}, positions: ${Object.entries(S.acct.positions).map(([s, p]) => `${s} ${p.qty}`).join(', ') || 'none'}.`;
  try {
    const r = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, symbol, context }) });
    const d = await r.json();
    if (!r.ok) return { error: d.error || 'ASK failed' };
    if (!d.disabled) { S.ask.n += 1; save(); }
    return d;
  } catch (e) {
    return { error: 'Could not reach ASK. Check your connection.' };
  }
}

// ------------------------------------------------------------------ charts
function clearCharts(root) {
  for (const c of [...live.charts]) {
    if (!root || root.contains(c.el)) { try { c.chart.remove(); } catch { /* already gone */ } live.charts.delete(c); }
  }
}
function svgLine(el, closes) {
  const w = 600, h = 200;
  const lo = Math.min(...closes), hi = Math.max(...closes);
  const pts = closes.map((c, i) => `${(i / (closes.length - 1 || 1)) * w},${h - ((c - lo) / (hi - lo || 1)) * (h - 10) - 5}`).join(' ');
  const color = closes.at(-1) >= closes[0] ? 'var(--up)' : 'var(--down)';
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%"><polyline fill="none" stroke="${color}" stroke-width="2" points="${pts}"/></svg>`;
}
function drawChart(el, data, intraday, withSma) {
  const LWC = window.LightweightCharts;
  if (!LWC || !data.length) return svgLine(el, data.map((b) => b.c));
  const chart = LWC.createChart(el, {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: '#8b96a5' },
    grid: { vertLines: { color: '#1a212b' }, horzLines: { color: '#1a212b' } },
    rightPriceScale: { borderColor: '#252d38' },
    timeScale: { borderColor: '#252d38', timeVisible: intraday, secondsVisible: false },
    crosshair: { mode: 0 },
  });
  const time = (b) => (intraday ? Math.floor(Date.parse(b.t) / 1000) : b.t.slice(0, 10));
  const candles = chart.addCandlestickSeries({ upColor: '#2ea043', downColor: '#f85149', borderVisible: false, wickUpColor: '#2ea043', wickDownColor: '#f85149' });
  candles.setData(data.map((b) => ({ time: time(b), open: b.o, high: b.h, low: b.l, close: b.c })));
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  vol.setData(data.map((b) => ({ time: time(b), value: b.v, color: b.c >= b.o ? 'rgba(46,160,67,.35)' : 'rgba(248,81,73,.35)' })));
  if (withSma) {
    const closes = data.map((b) => b.c);
    for (const [n, color] of [[20, '#4ea1ff'], [50, '#f2a900']]) {
      const s = sma(closes, n);
      const line = chart.addLineSeries({ color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      line.setData(data.map((b, i) => (s[i] == null ? null : { time: time(b), value: +s[i].toFixed(4) })).filter(Boolean));
    }
  }
  chart.timeScale().fitContent();
  live.charts.add({ el, chart });
}

// ------------------------------------------------------------------ panels
const PANELS = {
  async GP(body, sym, opt = {}) {
    const range = opt.range || S.range;
    body.innerHTML = `<div class="chart-ctrl">${['1D', '5D', '1M', '6M', '1Y', '5Y'].map((r) => `<button data-range="${r}" class="${r === range ? 'on' : ''}">${r}</button>`).join('')}
      <button data-sma class="${S.smaOn ? 'on' : ''}" title="20- and 50-period moving averages">${term('sma', 'SMA 20/50')}</button>
      <span class="muted" style="margin-left:auto" data-rsi></span></div><div class="chartbox"></div>`;
    const box = $('.chartbox', body);
    try {
      const d = await bars(sym, range);
      drawChart(box, d.bars, d.timeframe !== '1Day', S.smaOn);
      const r = rsi(d.bars.map((b) => b.c)).at(-1);
      if (r != null) $('[data-rsi]', body).innerHTML = `${term('rsi', 'RSI(14)')} ${r.toFixed(0)}`;
    } catch (e) { box.innerHTML = `<p class="muted">Chart unavailable: ${esc(e.message)}</p>`; }
    body.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.range) { S.range = b.dataset.range; save(); rerender(body, 'GP', sym, { range: b.dataset.range }); }
      if (b.hasAttribute('data-sma')) { S.smaOn = !S.smaOn; save(); rerender(body, 'GP', sym, opt); }
    };
  },
  async GIP(body, sym) { return PANELS.GP(body, sym, { range: '1D' }); },

  async DES(body, sym) {
    S.missions.lookup = true; save();
    body.innerHTML = '<p class="muted">Loading…</p>';
    const [q, h, f] = await Promise.allSettled([quotes([sym]), bars(sym, '1Y'), fundamentals(sym)]);
    const s = q.status === 'fulfilled' ? q.value[sym] : null;
    if (!s) { body.innerHTML = `<p>No data for <b>${esc(sym)}</b>. Check the ticker.</p>`; return; }
    const hb = h.status === 'fulfilled' ? h.value.bars : [];
    const vols = hb.slice(-31, -1).map((b) => b.v);
    const avgVol = vols.length ? vols.reduce((a, b) => a + b, 0) / vols.length : null;
    const hi52 = hb.length ? Math.max(...hb.map((b) => b.h)) : null;
    const lo52 = hb.length ? Math.min(...hb.map((b) => b.l)) : null;
    const fa = f.status === 'fulfilled' ? f.value : null;
    const last = fa?.years?.[0];
    const cap = fa?.sharesOutstanding ? fa.sharesOutstanding * s.price : null;
    const pe = last?.eps > 0 ? s.price / last.eps : null;
    const relVol = avgVol && s.volume ? s.volume / avgVol : null;
    body.innerHTML = `
      <div class="row"><div><div class="muted">${esc(fa?.name || sym)}</div><div class="big">${money(s.price)}</div></div>
      <div style="margin-left:auto;text-align:right">${pct(chg(s))}<div class="muted">${term('change', 'vs. yesterday')}</div></div></div>
      <div class="kv" style="margin-top:8px">
        <div>${term('open', 'Open')}</div><div>${money(s.open)}</div>
        <div>${term('dayrange', 'Day range')}</div><div>${money(s.low)} – ${money(s.high)}</div>
        <div>${term('range52', '1-year range')}</div><div>${money(lo52)} – ${money(hi52)}</div>
        <div>${term('volume', 'Volume')}</div><div>${big(s.volume)}</div>
        <div>${term('relvol', 'Volume vs. usual')}</div><div>${relVol ? relVol.toFixed(1) + '×' : '—'}</div>
        <div>${term('marketcap', 'Market cap')}</div><div>${cap ? '$' + big(cap) : '—'}</div>
        <div>${term('pe', 'P/E')}</div><div>${pe ? pe.toFixed(1) : '—'}</div>
        <div>${term('eps', 'EPS')} ${last ? '(' + last.year + ')' : ''}</div><div>${last?.eps != null ? money(last.eps) : '—'}</div>
        <div>${term('revenue', 'Revenue')} ${last ? '(' + last.year + ')' : ''}</div><div>${last?.revenue ? '$' + big(last.revenue) : '—'}</div>
      </div>
      ${fa ? `<p class="muted" style="font-size:12px">Fundamentals: <a href="${esc(fa.source)}" target="_blank" rel="noopener">SEC EDGAR</a>, fiscal ${last?.year ?? ''} annual filing.</p>` : '<p class="muted" style="font-size:12px">No SEC fundamentals for this symbol (ETFs and non-US companies aren\'t covered).</p>'}
      <div class="row" style="margin-top:6px">
        <button data-go="GP">Chart</button><button data-go="N">News</button><button data-go="FA">Financials</button>
        <button data-why>Why did it move?</button><button data-watch>${S.watchlist.includes(sym) ? '★ Watching' : '☆ Watch'}</button>
        <button class="buy" data-go="TRADE">Trade</button>
      </div>`;
    wireCommon(body, sym);
  },

  async FA(body, sym) {
    body.innerHTML = '<p class="muted">Loading SEC filings…</p>';
    try {
      const f = await fundamentals(sym);
      const ys = [...f.years].reverse();
      const row = (label, key, fmt) => `<tr><td>${label}</td>${ys.map((y) => `<td class="mono">${fmt(y[key], y)}</td>`).join('')}</tr>`;
      const usd = (v) => (v == null ? '—' : '$' + big(v));
      body.innerHTML = `<div class="muted" style="margin-bottom:6px">${esc(f.name)} · annual, from <a href="${esc(f.source)}" target="_blank" rel="noopener">SEC EDGAR</a></div>
        <table><tr><th>Fiscal year</th>${ys.map((y) => `<th>${y.year}</th>`).join('')}</tr>
        ${row(term('revenue', 'Revenue'), 'revenue', usd)}
        ${row(term('netincome', 'Net income'), 'netIncome', usd)}
        ${row(term('margin', 'Net margin'), 'revenue', (v, y) => (v && y.netIncome != null ? ((y.netIncome / v) * 100).toFixed(1) + '%' : '—'))}
        ${row(term('eps', 'EPS (diluted)'), 'eps', (v) => (v == null ? '—' : money(v)))}
        ${row(term('opcf', 'Operating cash flow'), 'opCashFlow', usd)}
        ${row(term('assets', 'Total assets'), 'assets', usd)}
        ${row(term('liabilities', 'Total liabilities'), 'liabilities', usd)}
        ${row(term('equity', 'Shareholder equity'), 'equity', usd)}</table>
        <p class="muted" style="font-size:12px">Tip: look for revenue and cash flow rising together. Press <kbd>?</kbd> for the lesson.</p>`;
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async N(body, sym) {
    body.innerHTML = '<p class="muted">Loading news…</p>';
    try {
      const d = await news([sym]);
      body.innerHTML = `<div class="row" style="margin-bottom:6px"><button data-why>Why did ${esc(sym)} move?</button></div>` + newsList(d.news);
      wireCommon(body, sym);
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },
  async TOP(body) {
    body.innerHTML = '<p class="muted">Loading headlines…</p>';
    try { body.innerHTML = newsList((await news([])).news); } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async WEI(body) { await etfTable(body, INDEX_ETFS, 'Index'); },
  async SECT(body) {
    body.innerHTML = '<p class="muted">Loading sectors…</p>';
    try {
      const q = await quotes(SECTOR_ETFS.map((x) => x[0]));
      const items = SECTOR_ETFS.map(([s, n]) => ({ s, n, c: chg(q[s]) })).sort((a, b) => (b.c ?? -99) - (a.c ?? -99));
      body.innerHTML = `<div class="tiles">${items.map((x) => {
        const a = Math.min(Math.abs(x.c || 0) / 2, 1) * 0.45 + 0.08;
        const bg = (x.c || 0) >= 0 ? `rgba(46,160,67,${a})` : `rgba(248,81,73,${a})`;
        return `<div class="tile" data-sym="${x.s}" style="background:${bg}"><b>${x.s}</b>${esc(x.n)}<div>${x.c == null ? '—' : (x.c >= 0 ? '+' : '') + x.c.toFixed(2) + '%'}</div></div>`;
      }).join('')}</div><p class="muted" style="font-size:12px">Sector ETFs, today's change. Click one to open it.</p>`;
      body.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym, 'DES'); };
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async MOST(body) {
    body.innerHTML = '<p class="muted">Loading movers…</p>';
    try {
      const d = await api('market?fn=movers', 60000);
      const list = (title, arr, showPct) => `<h4 style="margin:6px 0">${title}</h4><table>${arr.slice(0, 6).map((x) => `<tr class="click" data-sym="${esc(x.symbol)}"><td class="mono">${esc(x.symbol)}</td><td class="mono">${x.price ? money(x.price) : ''}</td><td>${showPct ? pct(x.percent_change) : big(x.volume)}</td></tr>`).join('')}</table>`;
      body.innerHTML = list('Top gainers', d.gainers, true) + list('Top losers', d.losers, true) + list('Most active (volume)', d.actives, false)
        + '<p class="muted" style="font-size:12px">Big movers are often small, risky companies, and big gaps often partly reverse. Study them; don\'t chase them.</p>';
      body.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym, 'DES'); };
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async W(body) {
    body.dataset.live = 'W';
    let q = {};
    try { q = await quotes(S.watchlist); } catch { /* show without prices */ }
    body.innerHTML = `<table><tr><th>Symbol</th><th>${term('price', 'Price')}</th><th>${term('change', 'Today')}</th><th></th></tr>
      ${S.watchlist.map((s) => `<tr class="click" data-sym="${s}"><td class="mono">${s === S.symbol ? '▸ ' : ''}${s}</td><td class="mono">${money(q[s]?.price)}</td><td>${pct(chg(q[s]))}</td><td><button class="link" data-rm="${s}" aria-label="Remove ${s}">×</button></td></tr>`).join('')}
      </table><form class="row" style="margin-top:8px" data-add><input name="s" placeholder="Add ticker" style="width:110px" /><button>Add</button></form>`;
    body.onclick = (e) => {
      const rm = e.target.closest('[data-rm]');
      if (rm) { e.stopPropagation(); S.watchlist = S.watchlist.filter((x) => x !== rm.dataset.rm); save(); rerender(body, 'W'); return; }
      const t = e.target.closest('[data-sym]');
      if (t) setSymbol(t.dataset.sym);
    };
    $('[data-add]', body).onsubmit = (e) => {
      e.preventDefault();
      const s = e.target.s.value.trim().toUpperCase();
      if (/^[A-Z][A-Z.\-]{0,9}$/.test(s) && !S.watchlist.includes(s)) { S.watchlist.push(s); save(); rerender(body, 'W'); }
    };
  },

  async TRADE(body, sym, opt = {}) {
    let q = {};
    try { q = await quotes([sym]); } catch { /* handled below */ }
    const price = q[sym]?.price;
    const held = S.acct.positions[sym]?.qty || 0;
    const side = opt.side || 'buy';
    body.innerHTML = `
      <div class="row"><b class="mono">${esc(sym)}</b><span class="mono">${money(price)}</span><span class="muted">You hold ${num(held, 4).replace(/\.?0+$/, '') || 0}</span></div>
      <form class="stack" data-ticket style="margin-top:8px">
        <div class="row"><label><input type="radio" name="side" value="buy" ${side === 'buy' ? 'checked' : ''}/> Buy</label><label><input type="radio" name="side" value="sell" ${side === 'sell' ? 'checked' : ''}/> Sell</label></div>
        <div class="row"><label>Amount <input name="amt" type="number" min="0" step="any" value="${opt.qty || ''}" style="width:100px" required /></label>
          <select name="unit"><option value="shares">shares</option><option value="dollars">dollars</option></select></div>
        <div class="row"><label>Type <select name="type"><option value="market">${'Market'}</option><option value="limit">Limit</option></select></label>
          <label data-lim class="hidden">${term('limit', 'Limit')} $<input name="limit" type="number" step="0.01" style="width:90px" /></label></div>
        <div class="row" data-stoprow><label>${term('stop', 'Stop')} $<input name="stop" type="number" step="0.01" placeholder="optional" style="width:100px" /></label></div>
        <div class="msgs" data-msgs></div>
        <label class="row"><input type="checkbox" name="ok" /> I've read the preview. Place this paper order.</label>
        <button class="primary" data-submit disabled>Place paper order</button>
      </form>`;
    const form = $('[data-ticket]', body);
    const build = () => {
      const fd = new FormData(form);
      const type = fd.get('type');
      $('[data-lim]', form).classList.toggle('hidden', type !== 'limit');
      $('[data-stoprow]', form).classList.toggle('hidden', fd.get('side') !== 'buy');
      const px = type === 'limit' ? Number(fd.get('limit')) || price : price;
      const amt = Number(fd.get('amt'));
      const qty = fd.get('unit') === 'dollars' ? +(amt / (px || 1)).toFixed(4) : amt;
      return { symbol: sym, side: fd.get('side'), qty, type, limit: type === 'limit' ? Number(fd.get('limit')) : null, stop: fd.get('side') === 'buy' && fd.get('stop') ? Number(fd.get('stop')) : null };
    };
    const preview = () => {
      const req = build();
      const msgs = $('[data-msgs]', form);
      if (!req.qty) { msgs.innerHTML = '<span class="muted">Enter an amount to see the preview.</span>'; $('[data-submit]', form).disabled = true; return; }
      const c = checkOrder(structuredClone(S.acct), req, price, S.risk, live.prices);
      const p = c.preview;
      msgs.innerHTML = `<div class="kv"><div>Shares</div><div>${num(req.qty, 4)}</div><div>Order value</div><div>${money(p.notional)}</div>
        <div>Share of account</div><div>${p.pctOfEquity.toFixed(1)}%</div>
        <div>${req.side === 'buy' ? (req.stop ? 'Loss if stop is hit' : 'Worst case (no stop)') : 'Realizes'}</div><div>${req.side === 'buy' ? money(p.worstCase) : money((price - (S.acct.positions[sym]?.avg || 0)) * req.qty)}</div></div>`
        + c.errors.map((e) => `<div class="err">✕ ${esc(e)}</div>`).join('') + c.warnings.map((w) => `<div class="wrn">! ${esc(w)}</div>`).join('');
      $('[data-submit]', form).disabled = !c.ok || !form.ok.checked;
    };
    form.oninput = preview;
    form.onchange = preview;
    form.onsubmit = (e) => {
      e.preventDefault();
      const req = build();
      const r = placeOrder(S.acct, req, price, S.risk, live.prices);
      if (!r.ok) { toast(r.errors.join(' ')); return; }
      S.missions.trade = true;
      save();
      toast(r.fills.length ? `Paper ${req.side} filled: ${num(req.qty, 4)} ${sym} at ${money(price)}. Logged in your journal (JRNL).` : `Paper ${req.type} order placed for ${sym}. It fills when the price reaches ${money(req.limit)}.`);
      refreshLivePanels();
      rerender(body, 'TRADE', sym);
      if (S.mode === 'simple') renderView();
    };
    preview();
  },

  async PORT(body) {
    body.dataset.live = 'PORT';
    const syms = Object.keys(S.acct.positions);
    try { await quotes(syms); } catch { /* use avg cost */ }
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const pend = S.acct.orders.filter((o) => o.side === 'buy' && o.type === 'limit').reduce((s, o) => s + o.qty * o.limit, 0);
    body.innerHTML = `<div class="kv"><div>Account value</div><div>${money(eq)}</div><div>Today</div><div>${signed(eq - day.startEquity)}</div>
      <div>Since start</div><div>${signed(eq - S.acct.startCash)}</div><div>${term('buyingpower', 'Buying power')}</div><div>${money(S.acct.cash - pend)}</div></div>
      <h4 style="margin:10px 0 4px">Positions</h4>
      ${syms.length ? `<table><tr><th>Symbol</th><th>Qty</th><th>Avg</th><th>Price</th><th>Value</th><th>${term('unrealized', 'Unrealized')}</th></tr>
      ${syms.map((s) => { const p = S.acct.positions[s]; const px = live.prices[s] ?? p.avg; return `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td class="mono">${num(p.qty, 2)}</td><td class="mono">${money(p.avg)}</td><td class="mono">${money(px)}</td><td class="mono">${money(px * p.qty)}</td><td>${signed((px - p.avg) * p.qty)}</td></tr>`; }).join('')}</table>`
        : '<p class="muted">No positions yet. Try <span class="mono">buy 5 aapl</span> in the command line.</p>'}
      <h4 style="margin:10px 0 4px">Open orders</h4>
      ${S.acct.orders.length ? `<table>${S.acct.orders.map((o) => `<tr><td class="mono">${o.symbol}</td><td>${o.side} ${num(o.qty, 2)}</td><td>${o.type} ${money(o.type === 'stop' ? o.stop : o.limit)}</td><td><button data-cancel="${o.id}">Cancel</button></td></tr>`).join('')}</table>` : '<p class="muted">None.</p>'}`;
    body.onclick = (e) => {
      const c = e.target.closest('[data-cancel]');
      if (c) { cancelOrder(S.acct, Number(c.dataset.cancel)); save(); rerender(body, 'PORT'); return; }
      const t = e.target.closest('[data-sym]');
      if (t) setSymbol(t.dataset.sym);
    };
  },

  async JRNL(body) {
    const st = journalStats(S.acct.fills);
    const fills = [...S.acct.fills].reverse().slice(0, 50);
    body.innerHTML = `<div class="kv"><div>Closed trades</div><div>${st.trades}</div><div>${term('winrate', 'Win rate')}</div><div>${st.trades ? (st.winRate * 100).toFixed(0) + '%' : '—'}</div>
      <div>Average win</div><div>${money(st.avgWin)}</div><div>Average loss</div><div>${money(st.avgLoss)}</div>
      <div>${term('expectancy', 'Expectancy')}</div><div>${st.trades ? money(st.expectancy) : '—'}</div><div>${term('realized', 'Realized P&L')}</div><div>${money(st.total)}</div></div>
      ${st.trades < 20 ? '<p class="muted" style="font-size:12px">Fewer than 20 closed trades: these stats are still mostly luck.</p>' : ''}
      <h4 style="margin:10px 0 4px">Fills</h4>
      ${fills.length ? fills.map((f) => `<div class="news-item"><div class="row"><b class="mono">${f.side.toUpperCase()} ${num(f.qty, 2)} ${f.symbol}</b><span class="mono">@ ${money(f.price)}</span>${f.realized != null ? signed(f.realized) : ''}<span class="muted" style="margin-left:auto">${new Date(f.time).toLocaleString()}</span></div>
        <input data-note="${f.id}" placeholder="Why did you take this trade? What was the plan?" value="${esc(S.notes[f.id] || '')}" style="width:100%;margin-top:4px" /></div>`).join('') : '<p class="muted">Your paper trades appear here automatically.</p>'}`;
    body.oninput = (e) => { const n = e.target.closest('[data-note]'); if (n) { S.notes[n.dataset.note] = n.value.slice(0, 500); save(); } };
  },

  async RISK(body) {
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const used = Math.max(0, -(eq - day.startEquity)) / ((S.risk.maxDailyLossPct / 100) * day.startEquity);
    const cool = S.risk.cooloffUntil > Date.now();
    body.innerHTML = `<form class="stack" data-risk>
      <label class="row">Max position size <input name="maxPositionPct" type="number" min="1" max="100" value="${S.risk.maxPositionPct}" style="width:70px" />% of account</label>
      <label class="row">${term('dailyloss', 'Daily loss limit')} <input name="maxDailyLossPct" type="number" min="0.5" max="50" step="0.5" value="${S.risk.maxDailyLossPct}" style="width:70px" />%</label>
      <label class="row">Per-trade risk guide <input name="riskPerTradePct" type="number" min="0.1" max="10" step="0.1" value="${S.risk.riskPerTradePct}" style="width:70px" />%</label>
      <button>Save limits</button></form>
      <h4 style="margin:12px 0 4px">Today's loss limit used</h4><div class="bar"><i style="width:${Math.min(used * 100, 100)}%;background:${used > 0.8 ? 'var(--down)' : 'var(--up)'}"></i></div>
      <p class="muted">${(used * 100).toFixed(0)}% of ${money((S.risk.maxDailyLossPct / 100) * day.startEquity)}</p>
      <h4 style="margin:12px 0 4px">Cool-off</h4>
      ${cool ? `<p class="warn">Trading paused until ${new Date(S.risk.cooloffUntil).toLocaleTimeString()}.</p>` : '<button data-cool>Pause trading for 1 hour</button><p class="muted" style="font-size:12px">Use it after a big loss or when you feel the urge to win it back.</p>'}`;
    $('[data-risk]', body).onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = { ...S.risk };
      for (const k of ['maxPositionPct', 'maxDailyLossPct', 'riskPerTradePct']) next[k] = Number(fd.get(k));
      // Loosening limits mid-day is a classic tilt move: allow tightening now, loosening tomorrow is the full product's rule.
      S.risk = next; save(); toast('Risk limits saved.'); rerender(body, 'RISK');
    };
    const c = $('[data-cool]', body);
    if (c) c.onclick = () => { S.risk.cooloffUntil = Date.now() + 3600000; save(); rerender(body, 'RISK'); toast('Trading paused for 1 hour. Take a walk.'); };
  },

  async LEARN(body, sym, opt = {}) {
    const t = S.train;
    const lv = levelFor(t.xp);
    const nxt = nextWeek(t);
    if (!opt.full) {
      body.innerHTML = `${levelHtml(t)}
        <p style="margin:8px 0">${nxt == null ? 'You finished all 12 weeks. Keep sharp with drills.' : `Next: <b>Week ${nxt + 1}: ${esc(COURSE[nxt].title)}</b>`}</p>
        <div class="row"><button class="primary" data-open-academy>Open the academy</button><button data-open-drills>Skill drills</button></div>`;
      $('[data-open-academy]', body).onclick = () => openCode('LEARN', S.symbol, nxt == null ? {} : { week: nxt });
      $('[data-open-drills]', body).onclick = () => openCode('DRILL');
      return;
    }
    if (opt.week != null && COURSE[opt.week]) return renderWeek(body, opt.week);
    body.innerHTML = `${levelHtml(t)}
      <p class="muted" style="margin:10px 0">Each week: a short lesson, a 3-question quiz (pass with 2 of 3), and a practice task in the console. Quiz pass +${XP.quizPass} XP, perfect quiz +${XP.quizPerfect}, practice +${XP.practice}.</p>
      <div class="course">${COURSE.map((w, i) => {
        const st = t.weeks[i] || {};
        const done = weekDone(t, i);
        return `<div class="week card ${done ? 'done' : ''} ${i === nxt ? 'next' : ''}" data-week="${i}">
          <div class="muted" style="font-size:12px">Week ${i + 1}${i === nxt ? ' · up next' : ''}</div>
          <b>${esc(w.title)}</b>
          <div class="muted" style="font-size:12px;margin-top:4px">${esc(w.goal)}</div>
          <div style="margin-top:6px;font-size:12px">${st.passed ? `<span class="up">Quiz ${st.best}/3</span>` : '<span class="muted">Quiz not passed</span>'} · ${st.practiced ? '<span class="up">Practice done</span>' : '<span class="muted">Practice to do</span>'}</div>
        </div>`;
      }).join('')}</div>`;
    body.onclick = (e) => { const w = e.target.closest('[data-week]'); if (w) renderWeek(body, Number(w.dataset.week)); };
  },

  async HELP(body) {
    body.innerHTML = `<p>Type <span class="mono">TICKER CODE</span> (for example <span class="mono">AAPL GP</span>), plain English (<span class="mono">tesla news</span>), a trade (<span class="mono">buy 5 msft</span>) or a question ending in <span class="mono">?</span>.</p>
      <table><tr><th>Code</th><th style="text-align:left">What it opens</th><th style="text-align:left">Also try typing</th></tr>
      ${Object.entries(CODES).map(([c, d]) => `<tr class="click" data-run="${c}"><td class="mono" style="color:var(--accent)">${c}</td><td style="text-align:left">${esc(d.name)}</td><td style="text-align:left" class="muted">${esc(d.aliases.slice(0, 2).join(', '))}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Keys: <kbd>/</kbd> command line · <kbd>?</kbd> lesson for the focused panel · <kbd>Alt</kbd>+<kbd>1/2/3</kbd> switch modes · hover dotted words for Explain.</p>`;
    body.onclick = (e) => { const t = e.target.closest('[data-run]'); if (t) run(t.dataset.run); };
  },

  async ASK(body, sym, opt = {}) {
    const remaining = Math.max(0, (live.status.askDailyLimit || 10) - (S.ask.date === new Date().toISOString().slice(0, 10) ? S.ask.n : 0));
    body.innerHTML = `<form class="row" data-ask><input name="q" placeholder="Ask about ${esc(sym)} or any market idea…" style="flex:1" value="${esc(opt.text || '')}" /><button class="primary">Ask</button></form>
      <p class="muted" style="font-size:12px">${live.status.ask ? `${remaining} questions left today.` : 'ASK is not switched on for this site yet.'} ASK teaches and cites data; it never tells you what to buy.</p>
      <div data-out class="stack"></div>`;
    const out = $('[data-out]', body);
    const go = async (q) => {
      if (!q) return;
      out.innerHTML = '<p class="muted">Thinking…</p>';
      const d = await ask(q, sym);
      if (d.error) { out.innerHTML = `<p class="warn">${esc(d.error)}</p>`; return; }
      if (/why|move/i.test(q)) { S.missions.why = true; save(); }
      const src = d.grounded?.news?.length ? `<p class="muted" style="font-size:12px">Sources used: latest ${esc(sym)} quote${d.grounded.demo ? ' (DEMO)' : ''} and ${d.grounded.news.length} recent headlines. Open <span class="mono">${esc(sym)} N</span> to read them.</p>` : '';
      out.innerHTML = `<div class="answer">${esc(d.answer)}</div>${src}`;
    };
    $('[data-ask]', body).onsubmit = (e) => { e.preventDefault(); go(e.target.q.value.trim()); };
    if (opt.text && opt.auto) go(opt.text);
  },
};

// ------------------------------------------------------------------ Training: academy weeks, drills, XP
function levelHtml(t) {
  const lv = levelFor(t.xp);
  const done = COURSE.filter((_, i) => weekDone(t, i)).length;
  return `<div class="lvl"><div><span class="lvl-badge">Lv ${lv.n}</span> <b>${esc(lv.name)}</b> <span class="muted">· ${t.xp} XP${lv.next ? ` · ${lv.next - t.xp} to next level` : ' · top level'}</span></div>
    <div class="bar" title="Progress to next level"><i style="width:${Math.round(lv.pct * 100)}%"></i></div>
    <div class="muted" style="font-size:12px">${done} of ${COURSE.length} weeks complete</div></div>`;
}

function award(gain, why) {
  if (!gain) return;
  const before = levelFor(S.train.xp - gain);
  const after = levelFor(S.train.xp);
  save();
  updateXpBadge();
  toast(after.n > before.n ? `+${gain} XP · Level up! You are now <b>${esc(after.name)}</b>.` : `+${gain} XP · ${esc(why)}`);
}

function updateXpBadge() {
  let b = $('#xpBadge');
  if (!b) {
    b = document.createElement('span');
    b.id = 'xpBadge';
    b.className = 'badge xp click';
    b.title = 'Your training level. Click to open the academy.';
    b.onclick = () => openCode('LEARN');
    $('.badges')?.prepend(b);
  }
  const lv = levelFor(S.train.xp);
  b.textContent = `Lv ${lv.n} · ${S.train.xp} XP`;
}

function doPractice(p) {
  if (p.strategy) { S.btStrategy = p.strategy; save(); }
  if (p.drill) return openCode('DRILL', S.symbol, { drill: p.drill });
  openCode(p.code);
  if (p.scenario) {
    // extras.js adds the scenario picker as soon as the Replay form appears.
    let tries = 0;
    const iv = setInterval(() => {
      const sel = document.querySelector('[data-scen]');
      if (sel || ++tries > 40) {
        clearInterval(iv);
        if (sel) { sel.value = p.scenario; sel.dispatchEvent(new Event('change')); }
      }
    }, 50);
  }
}

function renderWeek(body, i) {
  const w = COURSE[i];
  const st = S.train.weeks[i] || {};
  const scen = w.practice.scenario && SCENARIOS.find((s) => s.id === w.practice.scenario);
  body.onclick = null;
  body.innerHTML = `<div class="week-view">
    <div class="row" style="justify-content:space-between"><button data-back>← All weeks</button>
      <span class="muted">Week ${i + 1} of ${COURSE.length}</span>
      <span class="row">${i > 0 ? '<button data-prev>Previous</button>' : ''}${i < COURSE.length - 1 ? '<button data-nextw>Next week</button>' : ''}</span></div>
    <h2 style="margin:10px 0 2px">${esc(w.title)}</h2><p class="muted" style="margin:0 0 10px">Goal: ${esc(w.goal)}</p>
    <div class="lesson-grid">
      <div class="stack">${w.sections.map(([h, txt]) => `<div class="card"><h3>${esc(h)}</h3><p style="margin:0">${esc(txt)}</p></div>`).join('')}</div>
      <div class="stack">
        <form class="card quiz" data-quiz><h3>Check yourself ${st.passed ? `<span class="up" style="font-size:12px">· passed (best ${st.best}/3)</span>` : ''}</h3>
          ${w.quiz.map((q, k) => `<fieldset data-q="${k}"><legend>${k + 1}. ${esc(q.q)}</legend>
            ${q.o.map((o, j) => `<label class="opt"><input type="radio" name="q${k}" value="${j}" /> ${esc(o)}</label>`).join('')}
            <div class="why hidden"></div></fieldset>`).join('')}
          <div class="row"><button class="primary">Check answers</button><span data-qmsg></span></div>
        </form>
        <div class="card"><h3>Practice in the console ${st.practiced ? '<span class="up" style="font-size:12px">· done</span>' : ''}</h3>
          <p style="margin:0 0 8px">${esc(w.practice.text)}</p>
          ${scen ? `<p class="muted" style="font-size:12px;margin:0 0 8px">Loads the "${esc(scen.name)}" scenario.</p>` : ''}
          <div class="row"><button class="primary" data-go>Open ${esc(CODES[w.practice.code].name)}</button>
          ${st.practiced ? '' : `<button data-did>I did it (+${XP.practice} XP)</button>`}</div></div>
      </div>
    </div></div>`;
  $('[data-back]', body).onclick = () => PANELS.LEARN(body, S.symbol, { full: true });
  const pv = $('[data-prev]', body); if (pv) pv.onclick = () => renderWeek(body, i - 1);
  const nx = $('[data-nextw]', body); if (nx) nx.onclick = () => renderWeek(body, i + 1);
  $('[data-go]', body).onclick = () => doPractice(w.practice);
  const did = $('[data-did]', body);
  if (did) did.onclick = () => { award(recordPractice(S.train, i), `Week ${i + 1} practice done.`); renderWeek(body, i); };
  const form = $('[data-quiz]', body);
  form.onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const answers = w.quiz.map((_, k) => fd.get('q' + k));
    if (answers.some((a) => a == null)) { $('[data-qmsg]', form).innerHTML = '<span class="warn">Answer all three first.</span>'; return; }
    const res = gradeQuiz(i, answers);
    w.quiz.forEach((q, k) => {
      const fs = form.querySelector(`[data-q="${k}"]`);
      const ok = Number(answers[k]) === q.a;
      fs.classList.toggle('right', ok); fs.classList.toggle('wrong', !ok);
      const why = fs.querySelector('.why');
      why.innerHTML = `<b class="${ok ? 'up' : 'down'}">${ok ? 'Right.' : `Not quite: the answer is "${esc(q.o[q.a])}".`}</b> ${esc(q.why)}`;
      why.classList.remove('hidden');
    });
    const gain = recordQuiz(S.train, i, res);
    save();
    $('[data-qmsg]', form).innerHTML = res.passed ? `<span class="up">${res.right}/3: passed.</span>` : `<span class="warn">${res.right}/3. Read the explanations and try again.</span>`;
    award(gain, `Week ${i + 1} quiz ${res.right}/3.`);
  };
}

/** Plain SVG candles with no price axis, so drills can't be solved by recognizing a price level. */
function svgCandles(el, bs) {
  const w = 600, h = 240, pad = 8;
  const lo = Math.min(...bs.map((b) => b.l)), hi = Math.max(...bs.map((b) => b.h));
  const y = (v) => pad + (1 - (v - lo) / (hi - lo || 1)) * (h - 2 * pad);
  const cw = w / bs.length;
  el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="display:block;width:100%;height:100%">${bs.map((b, i) => {
    const x = i * cw + cw / 2;
    const col = b.c >= b.o ? 'var(--up)' : 'var(--down)';
    const top = y(Math.max(b.o, b.c)), bh = Math.max(1, Math.abs(y(b.o) - y(b.c)));
    return `<line x1="${x}" x2="${x}" y1="${y(b.h)}" y2="${y(b.l)}" stroke="${col}" stroke-width="1"/><rect x="${x - cw * 0.35}" y="${top}" width="${cw * 0.7}" height="${bh}" fill="${col}"/>`;
  }).join('')}</svg>`;
}

const drillRng = rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
const trendCache = {};

PANELS.DRILL = async function DRILL(body, sym, opt = {}) {
  const active = opt.drill && DRILLS[opt.drill] ? opt.drill : (live.drill || 'sizing');
  live.drill = active;
  const stat = (k) => { const d = S.train.drills[k]; return d && d.n ? `${d.right}/${d.n} right · best streak ${d.best}` : 'Not tried yet'; };
  body.innerHTML = `${levelHtml(S.train)}
    <div class="tabs row" style="margin:12px 0">${Object.entries(DRILLS).map(([k, d]) => `<button data-tab="${k}" class="${k === active ? 'primary' : ''}">${esc(d.name)}</button>`).join('')}</div>
    <p class="muted" style="margin:0 0 4px">${esc(DRILLS[active].desc)}</p>
    ${active === 'calc' ? '' : `<p class="muted" style="font-size:12px;margin:0 0 10px">Your record: ${stat(active)} · +${XP.drillRight} XP per right answer</p>`}
    <div data-drill></div>`;
  body.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => PANELS.DRILL(body, sym, { drill: b.dataset.tab }); });
  const box = $('[data-drill]', body);
  const answered = (k, ok, html) => {
    const gain = recordDrill(S.train, k, ok);
    save(); updateXpBadge();
    const lv = levelFor(S.train.xp);
    box.querySelector('[data-res]').innerHTML = `<div class="card ${ok ? 'good' : 'bad'}" style="margin-top:10px"><b class="${ok ? 'up' : 'down'}">${ok ? `Right! +${gain} XP` : 'Not this time.'}</b> ${html}
      <div class="row" style="margin-top:8px"><button class="primary" data-again>Next question</button><span class="muted" style="font-size:12px">Streak: ${S.train.drills[k].streak} · Lv ${lv.n} ${esc(lv.name)}</span></div></div>`;
    box.querySelector('[data-again]').onclick = () => PANELS.DRILL(body, sym, { drill: k });
    box.querySelectorAll('[data-answer] button, [data-answer] input').forEach((x) => { x.disabled = true; });
    box.querySelector('[data-again]').focus();
  };

  if (active === 'sizing') {
    const q = sizingQuestion(drillRng);
    box.innerHTML = `<div class="card"><p style="margin-top:0">Account <b>${money(q.account, 0)}</b> · risk per trade <b>${q.riskPct}%</b> · entry <b>${money(q.entry)}</b> · stop <b>${money(q.stop)}</b></p>
      <form class="row" data-answer><label>How many shares? <input name="n" type="number" min="0" step="1" style="width:110px" autofocus /></label><button class="primary">Check</button></form>
      <p class="muted" style="font-size:12px;margin:8px 0 0">Shares = (account × risk %) ÷ (entry − stop), rounded down. Within 2% counts.</p></div><div data-res></div>`;
    const f = $('[data-answer]', box);
    f.onsubmit = (e) => {
      e.preventDefault();
      const a = q.answer;
      if (f.n.value === '') return;
      answered('sizing', checkSizing(q, f.n.value), `Risk = ${money(q.account)} × ${q.riskPct}% = <b>${money(q.account * q.riskPct / 100)}</b>. Stop distance = ${money(a.perShare)}. Shares = <b>${a.shares.toLocaleString()}</b>${a.capped ? ' (capped: you can\'t buy more than the account holds)' : ''}, worth ${money(a.value, 0)}.`);
    };
    f.n.focus();
  }

  if (active === 'expect') {
    const q = expectancyQuestion(drillRng);
    box.innerHTML = `<div class="card"><p style="margin-top:0">A strategy wins <b>${Math.round(q.winRate * 100)}%</b> of the time. Winners average <b>+${q.avgWin}R</b>, losers average <b>−1R</b>.</p>
      <div class="row" data-answer><button class="primary" data-a="pos">Makes money over time</button><button class="primary" data-a="neg">Loses money over time</button></div></div><div data-res></div>`;
    box.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => answered('expect', b.dataset.a === q.answer, `Expectancy = ${q.winRate} × ${q.avgWin} − ${(1 - q.winRate).toFixed(2)} × 1 = <b class="${q.e > 0 ? 'up' : 'down'}">${q.e > 0 ? '+' : ''}${q.e.toFixed(2)}R</b> per trade. ${q.winRate >= 0.6 && q.e < 0 ? 'A high win rate can still lose money when the wins are small.' : q.winRate <= 0.4 && q.e > 0 ? 'A low win rate is fine when the winners are big.' : ''}`);
    });
  }

  if (active === 'trend') {
    box.innerHTML = '<p class="muted">Loading a mystery chart…</p>';
    const sym2 = MYSTERY_POOL[Math.floor(drillRng() * MYSTERY_POOL.length)];
    let q;
    try {
      trendCache[sym2] ||= (await bars(sym2, 'MAX')).bars;
      q = trendQuestion(drillRng, trendCache[sym2]);
    } catch (ex) { box.innerHTML = `<p class="warn">Could not load history: ${esc(ex.message)}</p>`; return; }
    if (!q) { box.innerHTML = '<p class="warn">Not enough history for this drill right now. Try again.</p>'; return; }
    const names = { up: 'Uptrend', down: 'Downtrend', range: 'Range (no clear trend)' };
    box.innerHTML = `<div class="card"><div class="drill-chart" data-chart></div>
      <div class="row" data-answer style="margin-top:8px">${Object.entries(names).map(([k, v]) => `<button class="primary" data-a="${k}">${v}</button>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">60 daily candles from a hidden stock and date. Prices are hidden so only the shape counts.</p></div><div data-res></div>`;
    svgCandles($('[data-chart]', box), q.window);
    const first = q.window[0].c, last = q.window.at(-1).c;
    box.querySelectorAll('[data-a]').forEach((b) => {
      b.onclick = () => answered('trend', b.dataset.a === q.label, `It was a <b>${names[q.label].toLowerCase()}</b>: ${((last / first - 1) * 100).toFixed(1)}% over 60 days. It was <b>${esc(sym2)}</b> ending ${q.window.at(-1).t.slice(0, 10)}. ${q.label === 'range' ? 'Ranges reward patience; trend tools whipsaw here.' : 'Look for the run of higher (or lower) highs and lows.'}`);
    });
  }

  if (active === 'calc') {
    const eq = equity(S.acct, live.prices);
    const px = live.prices[S.symbol];
    box.innerHTML = `<form class="card stack" data-calc>
      <div class="row"><label>Account <input name="account" type="number" value="${Math.round(eq)}" style="width:120px" /></label>
        <label>Risk % <input name="risk" type="number" step="0.1" value="${S.risk.riskPerTradePct}" style="width:70px" /></label></div>
      <div class="row"><label>Stock <input name="sym" value="${esc(S.symbol)}" style="width:80px" /></label>
        <label>Entry <input name="entry" type="number" step="0.01" value="${px ? px.toFixed(2) : ''}" style="width:100px" /></label>
        <label>Stop <input name="stop" type="number" step="0.01" value="${px ? (px * 0.95).toFixed(2) : ''}" style="width:100px" /></label></div>
      <div data-calcout class="answer"></div>
      <div class="row"><button type="button" class="primary" data-ticket>Open order ticket with this size</button></div>
      <p class="muted" style="font-size:12px;margin:0">Uses your RISK setting by default. Set the stop where your idea is proven wrong, not where the loss feels comfortable.</p></form>`;
    const f = $('[data-calc]', box);
    const calc = () => {
      const r = positionSize({ account: Number(f.account.value), riskPct: Number(f.risk.value), entry: Number(f.entry.value), stop: Number(f.stop.value) });
      const out = $('[data-calcout]', f);
      if (!r.shares) { out.innerHTML = '<span class="muted">Enter an entry and a stop below it.</span>'; return r; }
      out.innerHTML = `Buy <b>${r.shares.toLocaleString()} shares</b> (${money(r.value, 0)}, ${(r.value / Number(f.account.value) * 100).toFixed(1)}% of the account). If the stop is hit you lose about <b>${money(r.risk, 0)}</b>.${r.capped ? ' <span class="warn">Capped at what the account can buy.</span>' : ''}${r.value / Number(f.account.value) > S.risk.maxPositionPct / 100 ? ` <span class="warn">That is above your ${S.risk.maxPositionPct}% max position, so the order ticket will block it. Use a wider stop and smaller size, or skip the trade.</span>` : ''}`;
      return r;
    };
    f.oninput = calc; calc();
    $('[data-ticket]', f).onclick = () => {
      const r = calc();
      if (!r.shares) return;
      openCode('TRADE', String(f.sym.value).trim().toUpperCase() || S.symbol, { side: 'buy', qty: r.shares });
    };
  }
};

// ------------------------------------------------------------------ Replay: practice on the past
PANELS.REPLAY = async function REPLAY(body, sym) {
  stopReplayTimer();
  live.rp = null;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const hist = (S.replays || []).slice(-10).reverse();
  body.innerHTML = `<div class="replay-setup">
    <p>Go back to a past date, see only what traders saw then, and step forward one candle at a time. Trade with a separate practice account, then compare yourself with simply buying and holding.</p>
    <form class="stack" data-setup>
      <div class="row"><label>Stock <input name="sym" value="${esc(sym)}" style="width:100px" /></label>
        <label class="row"><input type="checkbox" name="mystery" /> Mystery stock (hides the name, dates and price level, so hindsight can't help)</label></div>
      <div class="row"><label>Replay <select name="kind"><option value="daily">Daily candles (weeks to months)</option><option value="day">One past day (5-minute candles)</option></select></label></div>
      <div class="row"><label>Start date <input type="date" name="date" max="${yesterday}" /></label><span class="muted">Leave blank for a random date</span></div>
      <div class="row"><button class="primary">Start replay</button><span class="muted" data-err></span></div>
    </form>
    ${hist.length ? `<h4 style="margin:14px 0 4px">Your recent practice</h4><table><tr><th>When</th><th style="text-align:left">Stock</th><th>You</th><th>Buy &amp; hold</th><th>Worst drop</th><th>Trades</th></tr>
      ${hist.map((h) => `<tr><td>${new Date(h.at).toLocaleDateString()}</td><td style="text-align:left">${esc(h.label)}</td><td>${pct(h.ret)}</td><td>${pct(h.bh)}</td><td class="mono">${h.dd.toFixed(1)}%</td><td class="mono">${h.trades}</td></tr>`).join('')}</table>
      <p class="muted" style="font-size:12px">Beat buy-and-hold in ${hist.filter((h) => h.ret > h.bh).length} of your last ${hist.length} sessions.</p>` : ''}
  </div>`;
  const form = $('[data-setup]', body);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const err = $('[data-err]', form);
    err.textContent = 'Loading history…';
    try {
      const rp = await startReplay({
        sym: String(fd.get('sym') || '').trim().toUpperCase(),
        mystery: fd.get('mystery') === 'on',
        kind: fd.get('kind'),
        date: fd.get('date'),
      });
      live.rp = rp;
      renderReplaySession(body, rp);
    } catch (ex) { err.textContent = ex.message; }
  };
};

function randomPastWeekday(yearsBack = 2) {
  for (;;) {
    const d = new Date(Date.now() - (2 + Math.floor(Math.random() * 365 * yearsBack)) * 86400000);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) return d.toISOString().slice(0, 10);
  }
}

async function startReplay({ sym, mystery, kind, date }) {
  if (mystery) sym = MYSTERY_POOL[Math.floor(Math.random() * MYSTERY_POOL.length)];
  if (!/^[A-Z][A-Z.\-]{0,9}$/.test(sym)) throw new Error('Enter a ticker like AAPL, or tick Mystery stock.');
  let bars;
  let idx;
  let demo;
  let day = null;
  if (kind === 'day') {
    for (let tries = 0; tries < 6; tries++) {
      day = date && tries === 0 ? date : randomPastWeekday();
      const d = await api(`market?fn=bars&symbol=${sym}&day=${day}`, 86400000);
      if (d.bars.length >= 30) { bars = d.bars; demo = d.demo; break; }
      if (date) throw new Error(`No regular-session data for ${sym} on ${date} (weekend, holiday or before the data starts). Try another day.`);
    }
    if (!bars) throw new Error('Could not find a trading day with data. Try again.');
    idx = 6; // the first 30 minutes are visible
  } else {
    const d = await bars_(sym, 'MAX');
    bars = d.bars; demo = d.demo;
    if (bars.length < 200) throw new Error(`Not enough history for ${sym}.`);
    if (date) {
      idx = bars.findIndex((b) => b.t.slice(0, 10) >= date);
      if (idx < 60 || idx > bars.length - 20) throw new Error('Pick a date with at least 3 months of history before it and 20 trading days after it.');
    } else {
      idx = 120 + Math.floor(Math.random() * (bars.length - 120 - 60));
    }
    // Only the replay window is needed: 250 bars of context plus up to 250 bars ahead.
    const from = Math.max(0, idx - 250);
    bars = bars.slice(from, Math.min(bars.length, idx + 250));
    idx -= from;
  }
  if (mystery) {
    // Rescale prices so the level doesn't give the stock away. Returns are unchanged.
    const f = 100 / bars[idx].c;
    bars = bars.map((b) => ({ ...b, o: +(b.o * f).toFixed(2), h: +(b.h * f).toFixed(2), l: +(b.l * f).toFixed(2), c: +(b.c * f).toFixed(2) }));
  }
  return { r: newReplay(bars, idx, 100000), sym, mystery, kind, day, demo, timer: null, markers: [], series: null };
}
const bars_ = (sym, range) => bars(sym, range);

function replayTime(rp, b) { return rp.kind === 'day' ? Math.floor(Date.parse(b.t) / 1000) : b.t.slice(0, 10); }

function replayWhen(rp) {
  const r = rp.r;
  const b = r.bars[r.i];
  const n = r.i - r.startIdx;
  if (rp.kind === 'day') {
    const tm = new Date(b.t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' }) + ' ET';
    return rp.mystery ? `Mystery day · ${tm}` : `${rp.day} · ${tm}`;
  }
  return rp.mystery ? `Day ${n} of practice` : `${b.t.slice(0, 10)} · day ${n}`;
}

function renderReplaySession(body, rp) {
  const r = rp.r;
  rp.body = body;
  body.innerHTML = `<div class="replay">
    <div class="rp-main">
      <div class="row"><b class="mono" style="font-size:16px">${rp.mystery ? 'Mystery stock' : esc(rp.sym)}</b><span class="muted" data-when></span>${rp.demo ? '<span class="badge demo">DEMO DATA</span>' : ''}
        <span class="muted" style="margin-left:auto" data-prog></span></div>
      <div class="rp-chart" data-rchart></div>
      <div class="row rp-ctrl"><button class="primary" data-rp-next>Next ▶</button><button data-rp-play>Play</button>
        <select data-rp-speed aria-label="Speed"><option value="1">1 candle/sec</option><option value="3" selected>3/sec</option><option value="8">8/sec</option></select>
        <button data-rp-skip>+10</button><button data-rp-finish>Finish &amp; score</button>
        <span class="muted" style="font-size:12px">Keys: <kbd>→</kbd> next · <kbd>Shift</kbd>+<kbd>→</kbd> +10</span></div>
    </div>
    <div class="rp-side stack">
      <div class="card" data-racct></div>
      <form class="card stack" data-rtrade>
        <div class="row"><label>Shares <input name="qty" type="number" min="0" step="any" style="width:90px" /></label>
          <label>${term('stop', 'Stop')} $<input name="stop" type="number" step="0.01" style="width:90px" placeholder="optional" /></label></div>
        <div class="muted" style="font-size:12px" data-size></div>
        <div class="row"><button class="buy" data-act="buy">Buy at this close</button><button class="sell" data-act="sell">Sell all</button></div>
        <div class="msgs" data-rmsg></div>
      </form>
      <div class="card" data-rnote><b>How to practice</b><p class="muted" style="margin:6px 0 0">Before each step, decide: would I enter, stay, or exit here, and why? Write the reason in one line. Hindsight is the enemy; this screen hides it.</p></div>
    </div>
  </div>`;
  drawReplayChart(rp, $('[data-rchart]', body));
  updateReplaySide(body, rp);

  body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-rp-next')) { e.preventDefault(); stepReplay(body, rp, 1); }
    if (b.hasAttribute('data-rp-skip')) { e.preventDefault(); stepReplay(body, rp, 10); }
    if (b.hasAttribute('data-rp-finish')) { e.preventDefault(); finishReplay(body, rp); }
    if (b.hasAttribute('data-rp-play')) {
      e.preventDefault();
      if (rp.timer) { stopReplayTimer(); b.textContent = 'Play'; return; }
      const speed = Number($('[data-rp-speed]', body).value);
      b.textContent = 'Pause';
      rp.timer = setInterval(() => { stepReplay(body, rp, 1); if (rp.r.done) { stopReplayTimer(); } }, 1000 / speed);
    }
    if (b.dataset.act) {
      e.preventDefault();
      const form = $('[data-rtrade]', body);
      const fd = new FormData(form);
      const held = r.acct.positions.X?.qty || 0;
      const req = b.dataset.act === 'buy'
        ? { side: 'buy', qty: Number(fd.get('qty')), type: 'market', stop: fd.get('stop') ? Number(fd.get('stop')) : null }
        : { side: 'sell', qty: held, type: 'market' };
      const res = replayTrade(r, req, S.risk);
      $('[data-rmsg]', body).innerHTML = res.errors.map((x) => `<div class="err">✕ ${esc(x.replace(/\bX\b/g, 'this stock'))}</div>`).join('')
        + res.warnings.map((x) => `<div class="wrn">! ${esc(x)}</div>`).join('');
      addReplayMarkers(rp, res.fills);
      updateReplaySide(body, rp);
    }
  };
  const form = $('[data-rtrade]', body);
  form.oninput = () => {
    const fd = new FormData(form);
    const stop = Number(fd.get('stop'));
    const px = replayPrice(r);
    const eq = equity(r.acct, { X: px });
    $('[data-size]', body).innerHTML = stop > 0 && stop < px
      ? `Sizing for 1% risk: about <b>${Math.floor((eq * (S.risk.riskPerTradePct / 100)) / (px - stop))}</b> shares (loses ~${money(eq * S.risk.riskPerTradePct / 100, 0)} if the stop is hit).`
      : 'Add a stop to see how many shares keep your risk at 1%.';
  };
  form.oninput();
  form.onsubmit = (e) => e.preventDefault();
}

function drawReplayChart(rp, el) {
  const r = rp.r;
  const shown = r.bars.slice(0, r.i + 1);
  const LWC = window.LightweightCharts;
  if (!LWC) { rp.series = null; svgLine(el, shown.map((b) => b.c)); return; }
  const blank = () => '';
  const chart = LWC.createChart(el, {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: '#8b96a5' },
    grid: { vertLines: { color: '#1a212b' }, horzLines: { color: '#1a212b' } },
    rightPriceScale: { borderColor: '#252d38' },
    timeScale: { borderColor: '#252d38', timeVisible: rp.kind === 'day', secondsVisible: false, ...(rp.mystery && rp.kind !== 'day' ? { tickMarkFormatter: blank } : {}) },
    localization: rp.mystery && rp.kind !== 'day' ? { timeFormatter: blank } : {},
    crosshair: { mode: 0 },
  });
  const candles = chart.addCandlestickSeries({ upColor: '#2ea043', downColor: '#f85149', borderVisible: false, wickUpColor: '#2ea043', wickDownColor: '#f85149' });
  const vol = chart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol' });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const s20 = chart.addLineSeries({ color: '#4ea1ff', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  const s50 = chart.addLineSeries({ color: '#f2a900', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  const t = (b) => replayTime(rp, b);
  candles.setData(shown.map((b) => ({ time: t(b), open: b.o, high: b.h, low: b.l, close: b.c })));
  vol.setData(shown.map((b) => ({ time: t(b), value: b.v, color: b.c >= b.o ? 'rgba(46,160,67,.35)' : 'rgba(248,81,73,.35)' })));
  const closes = r.bars.map((b) => b.c);
  rp.sma = { 20: sma(closes, 20), 50: sma(closes, 50) };
  s20.setData(shown.map((b, k) => (rp.sma[20][k] == null ? null : { time: t(b), value: rp.sma[20][k] })).filter(Boolean));
  s50.setData(shown.map((b, k) => (rp.sma[50][k] == null ? null : { time: t(b), value: rp.sma[50][k] })).filter(Boolean));
  candles.setMarkers(rp.markers);
  chart.timeScale().fitContent();
  rp.series = { chart, candles, vol, s20, s50 };
  live.charts.add({ el, chart });
}

function addReplayMarkers(rp, fills) {
  if (!fills.length) return;
  const b = rp.r.bars[rp.r.i];
  for (const f of fills) {
    rp.markers.push(f.side === 'buy'
      ? { time: replayTime(rp, b), position: 'belowBar', color: '#2ea043', shape: 'arrowUp', text: 'Buy' }
      : { time: replayTime(rp, b), position: 'aboveBar', color: f.orderType === 'stop' ? '#d29922' : '#f85149', shape: 'arrowDown', text: f.orderType === 'stop' ? 'Stop' : 'Sell' });
  }
  if (rp.series) rp.series.candles.setMarkers(rp.markers);
}

function stepReplay(body, rp, n) {
  const r = rp.r;
  for (let k = 0; k < n && !r.done; k++) {
    const fills = replayStep(r);
    const b = r.bars[r.i];
    if (rp.series) {
      const t = replayTime(rp, b);
      rp.series.candles.update({ time: t, open: b.o, high: b.h, low: b.l, close: b.c });
      rp.series.vol.update({ time: t, value: b.v, color: b.c >= b.o ? 'rgba(46,160,67,.35)' : 'rgba(248,81,73,.35)' });
      if (rp.sma[20][r.i] != null) rp.series.s20.update({ time: t, value: rp.sma[20][r.i] });
      if (rp.sma[50][r.i] != null) rp.series.s50.update({ time: t, value: rp.sma[50][r.i] });
    }
    addReplayMarkers(rp, fills);
    if (fills.length) toast(fills.map((f) => `${f.orderType === 'stop' ? 'Stop hit' : 'Filled'}: ${f.side} ${num(f.qty, 0)} at ${money(f.price)}`).join('<br>'));
  }
  if (!rp.series) svgLine($('[data-rchart]', body), r.bars.slice(0, r.i + 1).map((b) => b.c));
  updateReplaySide(body, rp);
  if (r.done) finishReplay(body, rp);
}

function updateReplaySide(body, rp) {
  const r = rp.r;
  const px = replayPrice(r);
  const eq = equity(r.acct, { X: px });
  const pos = r.acct.positions.X;
  const bh = (px / r.bars[r.startIdx].c - 1) * 100;
  $('[data-when]', body).textContent = replayWhen(rp);
  $('[data-prog]', body).textContent = `${r.i - r.startIdx} candles in · ${r.bars.length - 1 - r.i} left`;
  $('[data-racct]', body).innerHTML = `<div class="kv"><div>Price</div><div>${money(px)}</div>
    <div>Practice account</div><div>${money(eq)}</div><div>Your return</div><div>${pct((eq / 100000 - 1) * 100)}</div>
    <div>If you'd just held</div><div>${pct(bh)}</div>
    <div>Position</div><div>${pos ? `${num(pos.qty, 0)} sh @ ${money(pos.avg)}` : 'none'}</div>
    <div>${term('unrealized', 'Open P&L')}</div><div>${pos ? signed((px - pos.avg) * pos.qty) : '—'}</div>
    <div>Protective stop</div><div>${r.acct.orders.filter((o) => o.type === 'stop').map((o) => money(o.stop)).join(', ') || '—'}</div></div>`;
  $('[data-rp-next]', body).disabled = r.done;
}

function finishReplay(body, rp) {
  stopReplayTimer();
  if (rp.finished) return;
  rp.finished = true;
  const r = rp.r;
  r.done = true;
  const rep = replayReport(r);
  const startDay = r.bars[r.startIdx].t.slice(0, 10);
  const endDay = r.bars[r.i].t.slice(0, 10);
  const label = `${rp.mystery ? 'Mystery: ' : ''}${rp.sym} ${rp.kind === 'day' ? rp.day : `${startDay} → ${endDay}`}`;
  S.replays = [...(S.replays || []), { at: Date.now(), label, ret: rep.returnPct, bh: rep.buyHoldPct, dd: rep.maxDrawdownPct, trades: rep.trades }].slice(-30);
  S.missions.replay = true;
  save();
  $('[data-rnote]', body).innerHTML = `<b>Session report</b>
    ${rp.mystery ? `<p>The mystery stock was <b class="mono">${esc(rp.sym)}</b>, ${rp.kind === 'day' ? 'on ' + esc(rp.day) : `from ${startDay} to ${endDay}`}.</p>` : ''}
    <div class="kv"><div>Your return</div><div>${pct(rep.returnPct)}</div><div>Buy &amp; hold</div><div>${pct(rep.buyHoldPct)}</div>
    <div>Worst drop from peak</div><div>${rep.maxDrawdownPct.toFixed(1)}%</div><div>Trades</div><div>${rep.trades}</div>
    <div>${term('winrate', 'Win rate')}</div><div>${rep.closed ? (rep.winRate * 100).toFixed(0) + '%' : '—'}</div><div>Entries with a stop</div><div>${rep.trades ? (rep.stopsUsed * 100).toFixed(0) + '%' : '—'}</div></div>
    <ul>${replayLessons(rep).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
    <div class="row"><button class="primary" data-rp-again>New replay</button><button data-rp-same>Same stock, random date</button></div>`;
  $('[data-rp-again]', body).onclick = () => PANELS.REPLAY(body, S.symbol);
  $('[data-rp-same]', body).onclick = async () => {
    try { const n = await startReplay({ sym: rp.sym, mystery: false, kind: rp.kind, date: '' }); live.rp = n; clearCharts(body); renderReplaySession(body, n); } catch (e) { toast(esc(e.message)); }
  };
  updateReplaySide(body, rp);
}

function stopReplayTimer() {
  if (live.rp?.timer) { clearInterval(live.rp.timer); live.rp.timer = null; }
}

// ------------------------------------------------------------------ Strategy Lab: try past techniques and algorithms
const PARAM_LABELS = { fast: 'Fast period', slow: 'Slow period', signal: 'Signal period', rsiN: 'RSI period', entry: 'Buy when RSI below', exitN: 'Exit average', trendN: 'Trend average', entryN: 'Breakout days', n: 'Period', k: 'Band width (std devs)', lookback: 'Lookback (days)', every: 'Check every (days)' };
const ruleSide = (prefix, x) => `<select name="${prefix}k">${Object.entries(RULE_INDICATORS).map(([k, v]) => `<option value="${k}" ${x.k === k ? 'selected' : ''}>${v}</option>`).join('')}</select><input name="${prefix}n" type="number" value="${x.n ?? x.v ?? 14}" style="width:64px" />`;
const DEFAULT_CUSTOM = {
  entry: { a: { k: 'rsi', n: 14 }, op: 'xb', b: { k: 'value', v: 30 } },
  exit: { a: { k: 'rsi', n: 14 }, op: 'xa', b: { k: 'value', v: 55 } },
};

PANELS.BT = async function BT(body, sym) {
  live.bt = null;
  const sel = S.btStrategy && STRATEGIES[S.btStrategy] ? S.btStrategy : 'smaCross';
  body.innerHTML = `<div class="bt">
    <form class="stack bt-form" data-bt>
      <p class="muted" style="margin:0">Test a classic technique on years of past prices, with trading costs, and see whether it really beat simply buying and holding.</p>
      <label>Strategy <select name="strategy" data-strat>${Object.entries(STRATEGIES).map(([k, s]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <div class="muted" data-desc></div>
      <div class="stack" data-params></div>
      <div class="row"><label>Stock <input name="sym" value="${esc(sym)}" style="width:90px" /></label>
        <label>Period <select name="range"><option value="1Y">1 year</option><option value="5Y" selected>5 years</option><option value="MAX">Max (up to 10 years)</option></select></label></div>
      <div class="row"><label>Stop-loss % <input name="stop" type="number" min="0" max="50" step="0.5" value="0" style="width:64px" /></label>
        <label>Cost per trade (bps) <input name="cost" type="number" min="0" max="100" value="5" style="width:64px" /></label></div>
      <div class="row"><button class="primary">Run backtest</button><button type="button" data-multi>Test on 10 stocks</button><span class="muted" data-btmsg></span></div>
    </form>
    <div class="bt-out" data-btout><div class="card muted">Pick a strategy and press <b>Run backtest</b>. Every trade is decided at a day's close and filled at the next day's open, so the test can't peek at the future.</div></div>
  </div>`;
  const form = $('[data-bt]', body);
  const drawParams = () => {
    const key = form.strategy.value;
    const st = STRATEGIES[key];
    $('[data-desc]', form).innerHTML = `${esc(st.desc)} <span class="mono" style="font-size:11px">(${esc(st.ref)})</span>`;
    const box = $('[data-params]', form);
    if (key === 'custom') {
      const c = S.btCustom || DEFAULT_CUSTOM;
      const rule = (pre, r, label) => `<div class="row"><b style="min-width:42px">${label}</b> when ${ruleSide(pre + 'a', r.a)}
        <select name="${pre}op">${Object.entries(RULE_OPS).map(([k, v]) => `<option value="${k}" ${r.op === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${ruleSide(pre + 'b', r.b)}</div>`;
      box.innerHTML = rule('en', c.entry, 'Buy') + rule('ex', c.exit, 'Sell') + '<div class="muted" style="font-size:12px">The number box is the period for SMA/EMA/RSI, or the level when you choose Number.</div>';
    } else {
      box.innerHTML = Object.entries(st.params).map(([k, v]) => `<label class="row">${esc(PARAM_LABELS[k] || k)} <input name="p_${k}" type="number" step="any" value="${v}" style="width:80px" /></label>`).join('') || '<span class="muted">No settings.</span>';
    }
  };
  form.strategy.onchange = () => { S.btStrategy = form.strategy.value; save(); drawParams(); };
  drawParams();

  const readParams = (fd) => {
    const key = fd.get('strategy');
    if (key === 'custom') {
      const side = (pre) => { const k = fd.get(pre + 'k'); const n = Number(fd.get(pre + 'n')); return k === 'value' ? { k, v: n } : k === 'close' ? { k } : { k, n: Math.max(1, Math.round(n)) }; };
      const p = { entry: { a: side('ena'), op: fd.get('enop'), b: side('enb') }, exit: { a: side('exa'), op: fd.get('exop'), b: side('exb') } };
      S.btCustom = p; save();
      return p;
    }
    const p = {};
    for (const k of Object.keys(STRATEGIES[key].params)) p[k] = Number(fd.get('p_' + k));
    return p;
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const msg = $('[data-btmsg]', form);
    const s = String(fd.get('sym')).trim().toUpperCase();
    if (!/^[A-Z][A-Z.\-]{0,9}$/.test(s)) { msg.textContent = 'Enter a ticker like SPY.'; return; }
    msg.textContent = 'Testing…';
    try {
      const d = await bars(s, fd.get('range'));
      const key = fd.get('strategy');
      const params = readParams(fd);
      const res = backtest(d.bars, key, params, { costBps: Number(fd.get('cost')), stopPct: Number(fd.get('stop')) });
      if (res.start >= d.bars.length - 20) throw new Error('Not enough history for these settings. Choose a longer period or shorter averages.');
      const split = splitTest(d.bars, res);
      live.bt = { sym: s, bars: d.bars, res, split, demo: d.demo };
      msg.textContent = '';
      S.missions.bt = true; save();
      renderBtResult($('[data-btout]', body), live.bt);
    } catch (ex) { msg.textContent = ex.message; }
  };

  $('[data-multi]', form).onclick = async () => {
    const fd = new FormData(form);
    const msg = $('[data-btmsg]', form);
    const key = fd.get('strategy');
    const params = readParams(fd);
    const pool = MYSTERY_POOL.filter((x) => x !== 'SPY' && x !== 'QQQ').sort(() => Math.random() - 0.5).slice(0, 10);
    const out = $('[data-btout]', body);
    clearCharts(out);
    out.innerHTML = '<div class="card"><p class="muted">Testing on 10 stocks…</p></div>';
    const rows = [];
    for (const s of pool) {
      msg.textContent = `Testing ${s} (${rows.length + 1}/10)…`;
      try {
        const d = await bars(s, fd.get('range'));
        const r = backtest(d.bars, key, params, { costBps: Number(fd.get('cost')), stopPct: Number(fd.get('stop')) });
        rows.push({ s, m: r.metrics, h: r.bhMetrics });
      } catch { rows.push({ s, err: true }); }
    }
    msg.textContent = '';
    const ok = rows.filter((r) => !r.err);
    const beat = ok.filter((r) => r.m.totalPct > r.h.totalPct).length;
    const safer = ok.filter((r) => r.m.maxDDPct < r.h.maxDDPct).length;
    out.innerHTML = `<div class="card"><h3>${esc(STRATEGIES[key].name)} on 10 random stocks</h3>
      <p><b>Beat buy-and-hold on ${beat} of ${ok.length}.</b> Had a smaller worst drop on ${safer} of ${ok.length}.</p>
      <table><tr><th>Stock</th><th>Strategy</th><th>Buy &amp; hold</th><th>Strategy worst drop</th><th>B&amp;H worst drop</th><th>Trades</th></tr>
      ${rows.map((r) => (r.err ? `<tr><td class="mono">${r.s}</td><td colspan="5" class="muted">no data</td></tr>` : `<tr><td class="mono">${r.s}</td><td>${pct(r.m.totalPct)}</td><td>${pct(r.h.totalPct)}</td><td class="mono">${r.m.maxDDPct.toFixed(0)}%</td><td class="mono">${r.h.maxDDPct.toFixed(0)}%</td><td class="mono">${r.m.trades}</td></tr>`)).join('')}</table>
      <p class="muted" style="font-size:13px">A technique that only works on one stock is probably luck. Techniques that hold up across many stocks are rare, and when they do, it is usually by reducing drops rather than by beating buy-and-hold.</p></div>`;
  };
};

function renderBtResult(out, bt) {
  clearCharts(out);
  const { res, split, sym, bars: B } = bt;
  const m = res.metrics, h = res.bhMetrics;
  const row = (label, a, b, fmt, better) => `<tr><td>${label}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td>${a == null || b == null ? '' : better(a, b) ? '<span class="up">strategy</span>' : '<span class="muted">buy &amp; hold</span>'}</td></tr>`;
  const p1 = (x) => (x == null ? '—' : x.toFixed(1) + '%');
  const sp = split;
  const segRow = (label, s) => (s.strat ? `<tr><td>${label}</td><td>${pct(s.strat.totalPct)}</td><td>${pct(s.bh.totalPct)}</td></tr>` : '');
  const trades = res.trades.slice(-14).reverse();
  out.innerHTML = `<div class="card stack">
      <div class="row"><b>${esc(STRATEGIES[res.key].name)}</b><span class="mono">${esc(sym)}</span><span class="muted">${B[res.start].t.slice(0, 10)} → ${B.at(-1).t.slice(0, 10)}</span>${bt.demo ? '<span class="badge demo">DEMO DATA</span>' : ''}
        <button style="margin-left:auto" data-bt-watch>Watch it trade ▶</button></div>
      <div class="bt-chart" data-btprice></div>
      <div class="bt-chart small" data-bteq></div>
      <div class="muted" style="font-size:12px"><span style="color:#4ea1ff">━</span> strategy account &nbsp; <span style="color:#8b96a5">━</span> buy &amp; hold, both starting at $10,000</div>
      <table><tr><th>Result</th><th>Strategy</th><th>Buy &amp; hold</th><th>Better</th></tr>
        ${row('Total return', m.totalPct, h.totalPct, p1, (a, b) => a > b)}
        ${row('Yearly return', m.cagrPct, h.cagrPct, p1, (a, b) => a > b)}
        ${row(term('maxdd', 'Worst drop'), m.maxDDPct, h.maxDDPct, p1, (a, b) => a < b)}
        ${row(term('sharpe', 'Sharpe ratio'), m.sharpe, h.sharpe, (x) => x.toFixed(2), (a, b) => a > b)}
        <tr><td>Trades</td><td class="mono">${m.trades}</td><td class="mono">1</td><td></td></tr>
        <tr><td>${term('winrate', 'Win rate')}</td><td class="mono">${m.winRate == null ? '—' : (m.winRate * 100).toFixed(0) + '%'}</td><td></td><td></td></tr>
        <tr><td>Time in the market</td><td class="mono">${m.exposurePct.toFixed(0)}%</td><td class="mono">100%</td><td></td></tr></table>
      <h4 style="margin:6px 0 0">${term('oos', 'Honesty check')}: before vs after ${sp.splitDate}</h4>
      <table><tr><th>Period</th><th>Strategy</th><th>Buy &amp; hold</th></tr>${segRow('First 70% (where rules usually get tuned)', sp.inSample)}${segRow('Last 30% (the fairer test)', sp.outSample)}</table>
      <ul>${verdict(res, sp).map((v) => `<li>${esc(v)}</li>`).join('')}</ul>
      <h4 style="margin:6px 0 0">Recent trades and why they happened</h4>
      ${trades.length ? `<table>${trades.map((t) => `<tr><td class="mono">${t.t.slice(0, 10)}</td><td>${t.side === 'buy' ? '<span class="up">Buy</span>' : '<span class="down">Sell</span>'} @ ${money(t.price)}</td><td style="text-align:left;white-space:normal">${esc(t.reason)}</td><td>${t.pnlPct != null ? pct(t.pnlPct) : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No trades in this period.</p>'}
    </div>`;
  drawBtCharts(out, bt, B.length - 1);
  $('[data-bt-watch]', out).onclick = () => watchBt(out, bt);
}

function btMarkers(bt, upto) {
  return bt.res.trades.filter((t) => t.i <= upto).map((t) => (t.side === 'buy'
    ? { time: bt.bars[t.i].t.slice(0, 10), position: 'belowBar', color: '#2ea043', shape: 'arrowUp', text: 'Buy' }
    : { time: bt.bars[t.i].t.slice(0, 10), position: 'aboveBar', color: t.stop ? '#d29922' : '#f85149', shape: 'arrowDown', text: t.stop ? 'Stop' : 'Sell' }));
}

function drawBtCharts(out, bt, upto) {
  const LWC = window.LightweightCharts;
  const B = bt.bars.slice(0, upto + 1);
  const priceEl = $('[data-btprice]', out);
  const eqEl = $('[data-bteq]', out);
  const from = bt.res.start;
  if (!LWC) {
    svgLine(priceEl, B.map((b) => b.c));
    svgLine(eqEl, bt.res.curve.slice(from, upto + 1));
    return null;
  }
  const opts = {
    autoSize: true, layout: { background: { color: 'transparent' }, textColor: '#8b96a5' },
    grid: { vertLines: { color: '#1a212b' }, horzLines: { color: '#1a212b' } },
    rightPriceScale: { borderColor: '#252d38' }, timeScale: { borderColor: '#252d38' }, crosshair: { mode: 0 },
  };
  const pc = LWC.createChart(priceEl, opts);
  const candles = pc.addCandlestickSeries({ upColor: '#2ea043', downColor: '#f85149', borderVisible: false, wickUpColor: '#2ea043', wickDownColor: '#f85149' });
  candles.setData(B.map((b) => ({ time: b.t.slice(0, 10), open: b.o, high: b.h, low: b.l, close: b.c })));
  candles.setMarkers(btMarkers(bt, upto));
  const ec = LWC.createChart(eqEl, opts);
  const sLine = ec.addLineSeries({ color: '#4ea1ff', lineWidth: 2, priceLineVisible: false });
  const bLine = ec.addLineSeries({ color: '#8b96a5', lineWidth: 1, priceLineVisible: false });
  const pts = (arr) => arr.map((v, i) => ({ time: bt.bars[i].t.slice(0, 10), value: +v.toFixed(2) })).slice(from, upto + 1);
  sLine.setData(pts(bt.res.curve));
  bLine.setData(pts(bt.res.bh));
  pc.timeScale().fitContent(); ec.timeScale().fitContent();
  live.charts.add({ el: priceEl, chart: pc });
  live.charts.add({ el: eqEl, chart: ec });
  return { pc, ec, candles, sLine, bLine };
}

function watchBt(out, bt) {
  // Candle-by-candle playback of the backtest, narrating each decision as it happens.
  clearCharts(out);
  const card = $('.card', out);
  card.innerHTML = `<div class="row"><b>Watching ${esc(STRATEGIES[bt.res.key].name)} trade ${esc(bt.sym)}</b>
      <span class="muted" data-wdate></span><span style="margin-left:auto" class="row"><select data-wspeed><option value="10">Slow</option><option value="30" selected>Medium</option><option value="90">Fast</option></select>
      <button data-wpause>Pause</button><button data-wend>Skip to results</button></span></div>
    <div class="bt-chart" data-btprice></div><div class="bt-chart small" data-bteq></div>
    <div class="card" style="margin-top:8px" data-wsay><span class="muted">Waiting for the first signal…</span></div>`;
  let i = Math.min(bt.res.start + 20, bt.bars.length - 1);
  const ch = drawBtCharts(out, bt, i);
  const byBar = new Map(bt.res.trades.map((t) => [t.i, t]));
  let paused = false;
  const tick = () => {
    if (paused) return;
    const steps = Math.max(1, Math.round(Number($('[data-wspeed]', out)?.value || 30) / 10));
    for (let k = 0; k < steps && i < bt.bars.length - 1; k++) {
      i += 1;
      const b = bt.bars[i];
      if (ch) {
        const t = b.t.slice(0, 10);
        ch.candles.update({ time: t, open: b.o, high: b.h, low: b.l, close: b.c });
        ch.sLine.update({ time: t, value: +bt.res.curve[i].toFixed(2) });
        ch.bLine.update({ time: t, value: +bt.res.bh[i].toFixed(2) });
      }
      const tr = byBar.get(i);
      if (tr) {
        if (ch) ch.candles.setMarkers(btMarkers(bt, i));
        $('[data-wsay]', out).innerHTML = `<b class="${tr.side === 'buy' ? 'up' : 'down'}">${tr.side === 'buy' ? 'Bought' : 'Sold'}</b> at ${money(tr.price)} on ${tr.t.slice(0, 10)}. ${esc(tr.reason)}${tr.pnlPct != null ? ` Trade result: ${pct(tr.pnlPct)}.` : ''}`;
      }
    }
    if (!ch) { svgLine($('[data-btprice]', out), bt.bars.slice(0, i + 1).map((b) => b.c)); svgLine($('[data-bteq]', out), bt.res.curve.slice(bt.res.start, i + 1)); }
    const dEl = $('[data-wdate]', out);
    if (dEl) dEl.textContent = `${bt.bars[i].t.slice(0, 10)} · account ${money(bt.res.curve[i] , 0)} vs hold ${money(bt.res.bh[i], 0)}`;
    if (i >= bt.bars.length - 1) { clearInterval(live.btTimer); live.btTimer = null; setTimeout(() => renderBtResult(out, bt), 900); }
  };
  clearInterval(live.btTimer);
  live.btTimer = setInterval(tick, 120);
  $('[data-wpause]', out).onclick = (e) => { paused = !paused; e.target.textContent = paused ? 'Resume' : 'Pause'; };
  $('[data-wend]', out).onclick = () => { clearInterval(live.btTimer); live.btTimer = null; renderBtResult(out, bt); };
}

function newsList(items) {
  if (!items?.length) return '<p class="muted">No recent news.</p>';
  return items.map((n) => `<div class="news-item">${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.headline)}</a>` : esc(n.headline)}
    <div class="meta">${esc(n.source || '')} · ${ago(n.created_at)}${n.symbols?.length ? ' · ' + esc(n.symbols.slice(0, 4).join(', ')) : ''}</div></div>`).join('');
}

async function etfTable(body, list) {
  body.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const q = await quotes(list.map((x) => x[0]));
    body.innerHTML = `<table><tr><th>${term('etf', 'ETF')}</th><th style="text-align:left">Tracks</th><th>Price</th><th>Today</th></tr>
      ${list.map(([s, n]) => `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td style="text-align:left">${esc(n)}</td><td class="mono">${money(q[s]?.price)}</td><td>${pct(chg(q[s]))}</td></tr>`).join('')}</table>`;
    body.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym, 'GP'); };
  } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

function wireCommon(body, sym) {
  body.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.go) openCode(b.dataset.go, sym);
    if (b.hasAttribute('data-why')) openCode('ASK', sym, { text: `Why did ${sym} move today?`, auto: true });
    if (b.hasAttribute('data-watch')) {
      S.watchlist = S.watchlist.includes(sym) ? S.watchlist.filter((x) => x !== sym) : [...S.watchlist, sym];
      save(); b.textContent = S.watchlist.includes(sym) ? '★ Watching' : '☆ Watch'; refreshLivePanels();
    }
  };
}

function rerender(body, code, sym = S.symbol, opt = {}) {
  clearCharts(body);
  return PANELS[code](body, sym, opt);
}

// ------------------------------------------------------------------ panel shells & views
function panelShell(code, sym, idx) {
  const d = CODES[code];
  const el = document.createElement('section');
  el.className = 'panel' + (idx === S.focus && S.mode === 'terminal' ? ' focus' : '');
  el.dataset.code = code;
  el.innerHTML = `<div class="phead"><span class="code">${code}</span><span class="title">${d.symbol ? esc(sym) + ' · ' : ''}${esc(d.name)}</span>
    <button data-lesson title="30-second lesson">?</button><button data-refresh title="Refresh">↻</button></div><div class="pbody"></div>`;
  const body = $('.pbody', el);
  $('[data-lesson]', el).onclick = (e) => { e.stopPropagation(); lesson(code); };
  $('[data-refresh]', el).onclick = (e) => { e.stopPropagation(); cache.clear(); rerender(body, code, sym); };
  if (idx != null) el.querySelector('.phead').onclick = () => { S.focus = idx; save(); document.querySelectorAll('.grid .panel').forEach((p, i) => p.classList.toggle('focus', i === idx)); };
  return { el, body };
}

function renderView() {
  clearCharts();
  document.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === S.mode));
  const view = $('#view');
  view.innerHTML = '';
  if (S.mode === 'terminal') renderTerminal(view);
  else if (S.mode === 'chart') renderChartMode(view);
  else renderSimple(view);
}

function renderTerminal(view) {
  S.missions.pro = true; save();
  live.linked = S.symbol;
  const bar = document.createElement('div');
  bar.className = 'ws-bar';
  bar.innerHTML = `<label>Workspace <select data-ws>${Object.entries(WORKSPACES).map(([k, w]) => `<option value="${k}" ${k === S.workspace ? 'selected' : ''}>${w.name}</option>`).join('')}</select></label>
    <span class="muted">Click a panel header to focus it; commands load into the focused panel. Panels are linked to <b class="mono">${esc(S.symbol)}</b>.</span>`;
  $('[data-ws]', bar).onchange = (e) => { S.workspace = e.target.value; S.slots = [...WORKSPACES[S.workspace].slots]; S.focus = 0; save(); renderView(); };
  view.appendChild(bar);
  const grid = document.createElement('div');
  grid.className = 'grid';
  view.appendChild(grid);
  S.slots.forEach((code, i) => {
    const { el, body } = panelShell(code, S.symbol, i);
    grid.appendChild(el);
    PANELS[code](body, S.symbol).catch((e) => { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
  });
}

function renderChartMode(view) {
  const wrap = document.createElement('div');
  wrap.className = 'chartmode';
  wrap.innerHTML = '<div class="main"></div><div class="side"></div>';
  view.appendChild(wrap);
  const main = panelShell('GP', S.symbol);
  main.el.style.height = '100%';
  $('.main', wrap).appendChild(main.el);
  PANELS.GP(main.body, S.symbol);
  for (const code of ['W', 'DES', 'TRADE']) {
    const p = panelShell(code, S.symbol);
    $('.side', wrap).appendChild(p.el);
    PANELS[code](p.body, S.symbol);
  }
}

async function renderSimple(view) {
  const eq = equity(S.acct, live.prices);
  const day = ensureDay(S.acct, live.prices);
  const m = S.missions;
  const lessonI = Math.min(S.lessonIdx, WEEK1.length - 1);
  view.innerHTML = `<div class="simple">
    <div class="stack">
      <div class="card hero"><div class="muted">Paper portfolio</div><div class="big" data-eq>${money(eq)}</div><div data-day>${signed(eq - day.startEquity)} today</div></div>
      <div class="card"><input class="search" data-search placeholder="Search a company, e.g. apple or NVDA" />
        <div class="row" style="margin-top:8px">${S.watchlist.slice(0, 6).map((s) => `<span class="pill mono" data-sym="${s}">${s}</span>`).join('')}</div></div>
      <div class="card" data-stock></div>
      <div class="card"><h3>Your positions</h3><div data-pos></div></div>
    </div>
    <div class="stack">
      <div class="card"><h3>First-session missions</h3>
        ${[['lookup', 'Look up a company you use'], ['why', 'Find out why a stock moved today'], ['trade', 'Make your first paper trade'], ['replay', 'Practice on a past date (Replay)'], ['bt', 'Test a classic strategy (Strategy Lab)'], ['pro', 'See the professional view (Terminal)']].map(([k, t]) => `<div class="mission ${m[k] ? 'done' : ''}"><span class="box">${m[k] ? '✓' : ''}</span><span>${t}</span></div>`).join('')}
      </div>
      <div class="card"><h3>Practice on the past</h3><p class="muted" style="margin:0 0 8px">Step through a past date candle by candle and trade with no hindsight, or test a classic strategy on years of history.</p>
        <div class="row"><button class="primary" data-replay>Start a replay</button><button data-bt>Test a strategy on the past</button></div></div>
      <div class="card"><h3>Your training</h3>${levelHtml(S.train)}
        ${(() => { const n = nextWeek(S.train); return n == null ? '<p>All 12 weeks done. Keep your edge with daily drills.</p>' : `<p style="margin:8px 0 4px">Up next: <b>Week ${n + 1}: ${esc(COURSE[n].title)}</b></p><p class="muted" style="margin:0 0 8px;font-size:13px">${esc(COURSE[n].goal)}</p>`; })()}
        <div class="row"><button class="primary" data-learn>Continue the academy</button><button data-drills>Skill drills</button><button data-calc>Position calculator</button></div></div>
      <div class="card"><h3>Quick tip</h3><b>${esc(WEEK1[lessonI][0])}</b><p>${esc(WEEK1[lessonI][1])}</p>
        <div class="row"><button data-next>Next tip</button></div></div>
      <div class="card"><h3>Ask anything</h3><form class="row" data-ask><input name="q" placeholder="What is a P/E ratio?" style="flex:1" /><button class="primary">Ask</button></form><div data-askout style="margin-top:8px"></div></div>
    </div></div>`;
  $('[data-search]', view).onkeydown = (e) => { if (e.key === 'Enter') run(e.target.value); };
  view.querySelectorAll('[data-sym]').forEach((p) => { p.onclick = () => setSymbol(p.dataset.sym); });
  $('[data-next]', view).onclick = () => { S.lessonIdx = (lessonI + 1) % WEEK1.length; save(); renderView(); };
  $('[data-learn]', view).onclick = () => { const n = nextWeek(S.train); openCode('LEARN', S.symbol, n == null ? {} : { week: n }); };
  $('[data-drills]', view).onclick = () => openCode('DRILL');
  $('[data-calc]', view).onclick = () => openCode('DRILL', S.symbol, { drill: 'calc' });
  $('[data-replay]', view).onclick = () => openCode('REPLAY');
  $('[data-bt]', view).onclick = () => openCode('BT');
  $('[data-ask]', view).onsubmit = async (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (!q) return;
    const out = $('[data-askout]', view);
    out.innerHTML = '<p class="muted">Thinking…</p>';
    const d = await ask(q, S.symbol);
    out.innerHTML = d.error ? `<p class="warn">${esc(d.error)}</p>` : `<div class="answer">${esc(d.answer)}</div>`;
  };
  renderSimpleStock($('[data-stock]', view));
  renderSimplePositions($('[data-pos]', view));
}

async function renderSimpleStock(el) {
  const sym = S.symbol;
  S.missions.lookup = true; save();
  el.innerHTML = '<p class="muted">Loading…</p>';
  let s;
  try { s = (await quotes([sym]))[sym]; } catch (e) { el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (!s) { el.innerHTML = `<p>No data for ${esc(sym)}.</p>`; return; }
  el.innerHTML = `<div class="row"><div><b class="mono" style="font-size:18px">${esc(sym)}</b><div class="big">${money(s.price)}</div>${pct(chg(s))} <span class="muted">${term('change', 'today')}</span></div>
    <div style="margin-left:auto" class="row"><button class="buy" data-side="buy">Buy</button><button class="sell" data-side="sell">Sell</button></div></div>
    <div class="chartbox" style="height:200px;margin-top:8px" data-spark></div>
    <div class="row" style="margin-top:8px"><button data-why>Why did it move?</button><button data-news>News</button><button data-watch>${S.watchlist.includes(sym) ? '★ Watching' : '☆ Watch'}</button>
      <button data-pro style="margin-left:auto">See the pro view →</button></div>
    <div class="kv" style="margin-top:10px"><div>${term('dayrange', 'Day range')}</div><div>${money(s.low)} – ${money(s.high)}</div><div>${term('volume', 'Volume')}</div><div>${big(s.volume)}</div></div>`;
  try { const d = await bars(sym, '6M'); svgLine($('[data-spark]', el), d.bars.map((b) => b.c)); } catch { $('[data-spark]', el).innerHTML = ''; }
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.side) openCode('TRADE', sym, { side: b.dataset.side });
    if (b.hasAttribute('data-why')) openCode('ASK', sym, { text: `Why did ${sym} move today?`, auto: true });
    if (b.hasAttribute('data-news')) openCode('N', sym);
    if (b.hasAttribute('data-watch')) { S.watchlist = S.watchlist.includes(sym) ? S.watchlist.filter((x) => x !== sym) : [...S.watchlist, sym]; save(); renderView(); }
    if (b.hasAttribute('data-pro')) { S.mode = 'terminal'; S.workspace = 'research'; S.slots = [...WORKSPACES.research.slots]; save(); renderView(); toast('This is the Terminal view of the same stock. Codes like DES and GP open each panel.'); }
  };
}

async function renderSimplePositions(el) {
  const syms = Object.keys(S.acct.positions);
  if (!syms.length) { el.innerHTML = '<p class="muted">No positions yet. You have $100,000 of paper money to practice with.</p>'; return; }
  try { await quotes(syms); } catch { /* fall back to cost */ }
  el.innerHTML = `<table>${syms.map((s) => { const p = S.acct.positions[s]; const px = live.prices[s] ?? p.avg; return `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td>${num(p.qty, 2)} sh</td><td class="mono">${money(px * p.qty)}</td><td>${signed((px - p.avg) * p.qty)}</td></tr>`; }).join('')}</table>`;
  el.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym); };
}

// ------------------------------------------------------------------ navigation
function openModal(title, render, wide = false) {
  clearCharts($('#modalBody'));
  $('#modal .modal-card').classList.toggle('wide', wide);
  $('#modalTitle').innerHTML = title;
  $('#modal').classList.remove('hidden');
  const body = $('#modalBody');
  body.innerHTML = '';
  render(body);
}
function closeModal() { stopReplayTimer(); live.rp = null; clearInterval(live.btTimer); live.btTimer = null; clearCharts($('#modalBody')); $('#modal').classList.add('hidden'); }
function lesson(code) {
  const d = CODES[code];
  openModal(`<span class="mono" style="color:var(--accent)">${code}</span> · ${esc(d.name)}: 30-second lesson`, (b) => {
    b.innerHTML = `<p>${esc(d.lesson)}</p><p class="muted">Next step: open <span class="mono">LEARN</span> for the full 12-week path.</p>`;
  });
}

function openCode(code, sym = S.symbol, opt = {}) {
  if (CODES[code].symbol && sym) S.symbol = sym;
  save();
  if (code === 'REPLAY') {
    openModal('<span class="mono" style="color:var(--accent)">REPLAY</span> · Practice on the past', (b) => PANELS.REPLAY(b, S.symbol), true);
    return;
  }
  if (code === 'BT') {
    openModal('<span class="mono" style="color:var(--accent)">BT</span> · Strategy Lab: try past techniques and algorithms', (b) => PANELS.BT(b, S.symbol), true);
    return;
  }
  if (code === 'LEARN' || code === 'DRILL') {
    const title = code === 'LEARN' ? 'Academy: the 12-week path' : 'Skill drills';
    openModal(`<span class="mono" style="color:var(--accent)">${code}</span> · ${title}`, (b) => PANELS[code](b, S.symbol, { full: true, ...opt }), true);
    return;
  }
  if (S.mode === 'terminal') {
    S.slots[S.focus] = code;
    save();
    const panel = document.querySelectorAll('.grid .panel')[S.focus];
    if (panel) {
      const fresh = panelShell(code, S.symbol, S.focus);
      clearCharts(panel);
      panel.replaceWith(fresh.el);
      PANELS[code](fresh.body, S.symbol, opt);
      relink(false);
      return;
    }
    renderView();
    return;
  }
  if (S.mode === 'chart' && (code === 'GP' || code === 'GIP')) { renderView(); return; }
  if (S.mode === 'simple' && code === 'DES') { renderView(); return; }
  openModal(`<span class="mono" style="color:var(--accent)">${code}</span> · ${CODES[code].symbol ? esc(S.symbol) + ' · ' : ''}${esc(CODES[code].name)}`, (b) => PANELS[code](b, S.symbol, opt));
}

function relink(includeFocused = false) {
  // Linked panels: every symbol panel follows the current symbol. Skip work if nothing changed.
  if (!includeFocused && live.linked === S.symbol) return;
  live.linked = S.symbol;
  document.querySelectorAll('.grid .panel').forEach((p, i) => {
    const code = p.dataset.code;
    if ((!includeFocused && i === S.focus) || !CODES[code].symbol) return;
    const fresh = panelShell(code, S.symbol, i);
    clearCharts(p);
    p.replaceWith(fresh.el);
    PANELS[code](fresh.body, S.symbol);
  });
  const hint = document.querySelector('.ws-bar b.mono');
  if (hint) hint.textContent = S.symbol;
}

function setSymbol(sym, code) {
  S.symbol = sym;
  save();
  if (S.mode === 'terminal') {
    if (code) return openCode(code, sym);
    relink(true);
    return;
  }
  if (!$('#modal').classList.contains('hidden')) closeModal();
  if (code && S.mode !== 'simple' && code !== 'GP' && code !== 'DES') return openCode(code, sym);
  renderView();
}

function run(input) {
  const r = parseCommand(input, S.symbol, S.watchlist);
  $('#cmd').value = '';
  hideSuggest();
  if (r.error) { toast(esc(r.error)); return; }
  if (r.trade) { openCode('TRADE', r.symbol, { side: r.trade.side, qty: r.trade.qty }); return; }
  if (r.code === 'ASK') { openCode('ASK', r.symbol, { text: r.text, auto: true }); return; }
  const typedCode = new RegExp(`\\b${r.code}\\b`).test(String(input).toUpperCase()) && String(input).includes(r.code);
  if (!typedCode && r.code !== 'DES') toast(`Tip: the code for this is <span class="mono" style="color:var(--accent)">${r.code}</span>, e.g. <span class="mono">${CODES[r.code].symbol ? esc(r.symbol) + ' ' : ''}${r.code}</span>`);
  openCode(r.code, r.symbol);
}

// ------------------------------------------------------------------ live refresh
async function refreshLive() {
  const syms = [...new Set([...S.watchlist, ...Object.keys(S.acct.positions), ...S.acct.orders.map((o) => o.symbol), S.symbol])];
  try { await quotes(syms); } catch { return; }
  ensureDay(S.acct, live.prices);
  const fills = processOrders(S.acct, live.prices);
  if (fills.length) {
    save();
    toast(fills.map((f) => `Paper ${f.orderType} ${f.side} filled: ${num(f.qty, 2)} ${f.symbol} at ${money(f.price)}`).join('<br>'), 6000);
  }
  refreshLivePanels();
}
function refreshLivePanels() {
  document.querySelectorAll('[data-live]').forEach((b) => { if (document.body.contains(b)) PANELS[b.dataset.live](b); });
  if (S.mode === 'simple') {
    const eq = equity(S.acct, live.prices);
    const day = ensureDay(S.acct, live.prices);
    const e = $('[data-eq]'); if (e) e.textContent = money(eq);
    const d = $('[data-day]'); if (d) d.innerHTML = `${signed(eq - day.startEquity)} today`;
  }
}

// ------------------------------------------------------------------ command line UI
const ALL = Object.entries(CODES).flatMap(([c, d]) => [[c, d.name], ...d.aliases.map((a) => [a, `${c} · ${d.name}`])]);
let selIdx = -1;
function hideSuggest() { $('#suggest').classList.add('hidden'); selIdx = -1; }
function showSuggest(v) {
  const box = $('#suggest');
  const last = v.trim().split(/\s+/).pop().toLowerCase();
  if (!last) return hideSuggest();
  const hits = ALL.filter(([k]) => k.toLowerCase().startsWith(last)).slice(0, 6);
  if (!hits.length) return hideSuggest();
  box.innerHTML = hits.map(([k, d], i) => `<div data-i="${i}" data-k="${esc(k)}"><b>${esc(k)}</b><span class="muted">${esc(d)}</span></div>`).join('');
  box.classList.remove('hidden');
  box.onmousedown = (e) => {
    const t = e.target.closest('[data-k]');
    if (!t) return;
    e.preventDefault();
    const parts = $('#cmd').value.trim().split(/\s+/);
    parts[parts.length - 1] = t.dataset.k;
    run(parts.join(' '));
  };
}

// ------------------------------------------------------------------ boot
async function boot() {
  try {
    const st = await (await fetch('/api/status')).json();
    live.status = st;
  } catch { /* offline: stay in demo */ }
  const badge = $('#dataBadge');
  if (live.status.marketData === 'alpaca') { badge.textContent = 'LIVE DATA · IEX'; badge.className = 'badge live'; }
  else {
    badge.textContent = 'DEMO DATA'; badge.className = 'badge demo';
    const b = $('#banner');
    b.textContent = 'Prices, charts and news are simulated (DEMO). The site owner can switch on free real market data by adding Alpaca keys. Company financials are real (SEC EDGAR).';
    b.classList.remove('hidden');
  }

  document.querySelectorAll('.modes button').forEach((b) => { b.onclick = () => { S.mode = b.dataset.mode; save(); renderView(); }; });
  const cmd = $('#cmd');
  $('#cmdForm').onsubmit = (e) => {
    e.preventDefault();
    const sel = $('#suggest .sel');
    if (sel) { const parts = cmd.value.trim().split(/\s+/); parts[parts.length - 1] = sel.dataset.k; return run(parts.join(' ')); }
    run(cmd.value);
  };
  cmd.oninput = () => showSuggest(cmd.value);
  cmd.onblur = () => setTimeout(hideSuggest, 150);
  cmd.onkeydown = (e) => {
    const items = [...document.querySelectorAll('#suggest [data-i]')];
    if (!items.length || $('#suggest').classList.contains('hidden')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      selIdx = (selIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((x, i) => x.classList.toggle('sel', i === selIdx));
    }
    if (e.key === 'Escape') hideSuggest();
  };

  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
    if (e.key === 'Escape') closeModal();
    if (typing) return;
    if (e.key === 'ArrowRight' && live.rp?.body && !$('#modal').classList.contains('hidden') && !live.rp.finished) {
      e.preventDefault();
      stepReplay(live.rp.body, live.rp, e.shiftKey ? 10 : 1);
      return;
    }
    if (e.key === '/') { e.preventDefault(); cmd.focus(); }
    if (e.key === '?') {
      e.preventDefault();
      const code = S.mode === 'terminal' ? S.slots[S.focus] : S.mode === 'chart' ? 'GP' : 'DES';
      lesson(code);
    }
    if (e.altKey && ['1', '2', '3'].includes(e.key)) { S.mode = ['simple', 'chart', 'terminal'][Number(e.key) - 1]; save(); renderView(); }
  });

  // Explain tooltips (hover on desktop, tap on touch)
  const tip = $('#tip');
  const showTip = (el) => {
    const k = el.dataset.term;
    const text = GLOSSARY[k] || (k === 'rsi' ? 'Relative Strength Index: momentum from 0 to 100. Above 70 is often called overbought, below 30 oversold. It is a clue, not a signal.' : '');
    if (!text) return;
    tip.innerHTML = `<b>Explain · ${esc(el.textContent)}</b>${esc(text)}`;
    tip.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    tip.style.left = Math.min(r.left, window.innerWidth - 320) + 'px';
    tip.style.top = (r.bottom + 6 + 120 > window.innerHeight ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
  };
  document.addEventListener('mouseover', (e) => { const t = e.target.closest('.term'); if (t) showTip(t); else tip.classList.add('hidden'); });
  document.addEventListener('click', (e) => { const t = e.target.closest('.term'); if (t) { e.preventDefault(); showTip(t); } });

  $('#modal .close').onclick = closeModal;
  $('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
  $('#resetLink').onclick = (e) => {
    e.preventDefault();
    if (confirm('Reset your paper account, journal and missions?')) { const keep = { mode: S.mode, watchlist: S.watchlist, train: S.train }; S = { ...defaults(), ...keep }; save(); renderView(); toast('Paper account reset to $100,000.'); }
  };

  updateXpBadge();
  renderView();
  refreshLive();
  setInterval(refreshLive, 30000);
}

boot();
