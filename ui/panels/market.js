import { sma, rsi } from '../../core.js';
import { drawChart, describeChart, drawAlertLevels, clearCharts, etTime } from '../charts.js';
import { alertLevels } from '../../alerts.js';
import { nyToday } from '../../calendar.js';
import { getAlerts } from '../alerts.js';
import { icon } from '../theme.js';
import { api, quotes, bars, news, fundamentals, chg } from '../data.js';
import { lesson, setSymbol } from '../nav.js';
import { newsList, etfTable, wireCommon, rerender } from './common.js';
import { PANELS } from './registry.js';
import { track } from '../practice.js';
import { INDEX_ETFS, SECTOR_ETFS, S, save } from '../state.js';
import { $, esc, money, big, pct, term } from '../util.js';

Object.assign(PANELS, {
  async GP(body, sym, opt = {}) {
    const range = opt.range || S.range;
    body.dataset.gpSym = sym; body.dataset.gpRange = range; // lets alert changes redraw this chart
    clearCharts(body);
    body.innerHTML = `<div class="chart-ctrl">${['1D', '5D', '1M', '6M', '1Y', '5Y'].map((r) => `<button data-range="${r}" class="${r === range ? 'on' : ''}">${r}</button>`).join('')}
      <button data-sma class="${S.smaOn ? 'on' : ''}" title="20- and 50-period moving averages">${term('sma', 'SMA 20/50')}</button>
      <span class="muted" style="margin-left:auto" data-rsi></span></div><div class="chartbox"></div>`;
    const box = $('.chartbox', body);
    try {
      const d = await bars(sym, range);
      const intraday = d.timeframe !== '1Day';
      const drawn = drawChart(box, d.bars, intraday, S.smaOn);
      let prevClose = null;
      try { prevClose = (await quotes([sym]))[sym]?.prevClose; } catch { /* percent alert lines need it; price lines don't */ }
      drawAlertLevels(box, drawn, alertLevels(getAlerts(), sym, nyToday(), prevClose), d.bars.map((b) => b.c));
      describeChart(box, d.bars, { name: `${sym} price, ${range}${intraday ? ' in 5-minute candles' : ''}`, when: intraday ? etTime : undefined });
      const r = rsi(d.bars.map((b) => b.c)).at(-1);
      if (r != null) $('[data-rsi]', body).innerHTML = `${term('rsi', 'RSI(14)')} ${r.toFixed(0)}`;
    } catch (e) { box.innerHTML = `<p class="muted">Chart unavailable: ${esc(e.message)}</p>`; }
    body.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.range) { S.range = b.dataset.range; track({ type: 'range', range: b.dataset.range }); rerender(body, 'GP', sym, { range: b.dataset.range }); }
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
        <button type="button" data-alert-sym="${esc(sym)}" data-alert-px="${s.price ?? ''}">Set alert</button>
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
      ${S.watchlist.map((s) => `<tr class="click" data-sym="${s}"><td class="mono">${s === S.symbol ? '▸ ' : ''}${s}</td><td class="mono">${money(q[s]?.price)}</td><td>${pct(chg(q[s]))}</td><td><button type="button" class="icon-btn" data-alert-sym="${s}" data-alert-px="${q[s]?.price ?? ''}" aria-label="Set a price alert for ${s}" title="Set a price alert">${icon('bell')}</button><button class="link" data-rm="${s}" aria-label="Remove ${s}">×</button></td></tr>`).join('')}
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
});
