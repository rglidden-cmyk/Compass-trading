import { sma, rsi } from '../../core.js';
import { accountingScreens } from '../../audit.js';
import { drawChart, describeChart, drawAlertLevels, clearCharts, etTime } from '../charts.js';
import { alertLevels } from '../../alerts.js';
import { nyToday } from '../../calendar.js';
import { getAlerts } from '../alerts.js';
import { icon } from '../theme.js';
import { isFund, financialRows, priceFacts, FUNDS, describe8K, changeOver } from '../../instruments.js';

/** "Latest SEC filings" for a company: key reports with links, and how many insider filings in 90 days. */
async function loadFilings(box, sym) {
  if (!box) return;
  box.innerHTML = skeleton('Loading SEC filings…', 4);
  try {
    const d = await filings(sym);
    if (!box.isConnected) return;
    const when = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    box.innerHTML = `<h4 style="margin:12px 0 4px">${term('filings', 'Latest SEC filings')}</h4>
      ${d.filings.length ? `<ul class="filings">${d.filings.slice(0, 5).map((f) => `<li><span class="mono">${esc(f.form)}</span> <a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.form === '8-K' && describe8K(f.items) ? describe8K(f.items) : f.what)}</a> <span class="muted">${when(f.date)}</span></li>`).join('')}</ul>` : '<p class="muted">No recent reports.</p>'}
      <p class="muted" style="font-size:12px;margin:4px 0 0">${term('form4', 'Insider filings')} (Form 4) in the last 90 days: <b>${d.insider.last90Days}</b>. <a href="${esc(d.source)}" target="_blank" rel="noopener">All filings on SEC EDGAR</a></p>`;
  } catch {
    if (box.isConnected) box.innerHTML = '<p class="muted" style="font-size:12px">SEC filings are unavailable right now.</p>';
  }
}

/** A tiny trend line for a table row; the label carries the same information for screen readers. */
function sparkSvg(closes) {
  if (!closes || closes.length < 2) return '';
  const w = 64, h = 18, lo = Math.min(...closes), hi = Math.max(...closes);
  const pts = closes.map((c, i) => `${((i / (closes.length - 1)) * w).toFixed(1)},${(h - 2 - ((c - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`).join(' ');
  const ch = (closes.at(-1) / closes[0] - 1) * 100;
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="1 month: ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(1)}%"><polyline fill="none" stroke="var(${ch >= 0 ? '--up' : '--down'})" stroke-width="1.4" points="${pts}"/></svg>`;
}

/** Dollar amounts in billions/millions with a true minus sign: −$2.94B, never $-2.94B. */
const usd = (v) => (v == null || !Number.isFinite(v) ? '—' : `${v < 0 ? '−' : ''}$${big(Math.abs(v))}`);
import { api, quotes, bars, news, fundamentals, filings, chg } from '../data.js';
import { lesson, setSymbol } from '../nav.js';
import { newsList, etfTable, wireCommon, rerender } from './common.js';
import { PANELS } from './registry.js';
import { INDEX_ETFS, SECTOR_ETFS, S, live, save } from '../state.js';
import { $, esc, money, big, pct, term, skeleton, sign } from '../util.js';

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
      if (b.dataset.range) { S.range = b.dataset.range; rerender(body, 'GP', sym, { range: b.dataset.range }); }
      if (b.hasAttribute('data-sma')) { S.smaOn = !S.smaOn; save(); rerender(body, 'GP', sym, opt); }
    };
  },
  async GIP(body, sym) { return PANELS.GP(body, sym, { range: '1D' }); },

  async DES(body, sym) {
    S.missions.lookup = true; save();
    body.innerHTML = skeleton('Loading…', 8);
    const [q, h, f] = await Promise.allSettled([quotes([sym]), bars(sym, '1Y'), fundamentals(sym)]);
    const s = q.status === 'fulfilled' ? q.value[sym] : null;
    if (!s) { body.innerHTML = `<p>No data for <b>${esc(sym)}</b>. Check the ticker.</p>`; return; }
    const hb = h.status === 'fulfilled' ? h.value.bars : [];
    const fa = f.status === 'fulfilled' ? f.value : null;
    const fund = isFund(sym, fa);
    const pf = priceFacts(hb, s);
    const last = fa?.years?.[0];
    const cap = !fund && fa?.sharesOutstanding ? fa.sharesOutstanding * s.price : null;
    const pe = !fund && last?.eps > 0 ? s.price / last.eps : null;
    const kv = (k, v) => `<div>${k}</div><div>${v}</div>`;
    const common = kv(term('open', 'Open'), money(s.open))
      + kv(term('dayrange', 'Day range'), `${money(s.low)} – ${money(s.high)}`)
      + kv(term('range52', '1-year range'), `${money(pf.lo52)} – ${money(pf.hi52)}`)
      + kv(term('rangepos', 'Where in that range'), pf.rangePos == null ? '—' : `${pf.rangePos.toFixed(0)}% of the way up`)
      + kv(term('yearreturn', '1-year change'), pct(pf.yearReturn))
      + kv(term('volume', 'Volume'), big(s.volume))
      + kv(term('relvol', 'Volume vs. usual'), pf.relVol ? pf.relVol.toFixed(1) + '×' : '—');
    const company = kv(term('marketcap', 'Market cap'), cap ? '$' + big(cap) : '—')
      + kv(term('pe', 'P/E'), pe ? pe.toFixed(1) : '—')
      + kv(`${term('eps', 'EPS')} ${last ? '(' + last.year + ')' : ''}`, last?.eps != null ? money(last.eps) : '—')
      + kv(`${term('revenue', 'Revenue')} ${last ? '(' + last.year + ')' : ''}`, last?.revenue ? usd(last.revenue) : '—');
    const source = fund
      ? `<p class="muted" style="font-size:12px">${term('fund', 'Funds')} have no earnings, so there's no P/E or EPS. What matters is what the fund holds, what it costs each year (its expense ratio, in the fund's prospectus) and how closely it tracks its target.</p>`
      : fa ? `<p class="muted" style="font-size:12px">Fundamentals: <a href="${esc(fa.source)}" target="_blank" rel="noopener">SEC EDGAR</a>, fiscal ${last?.year ?? ''} annual filing.</p>`
        : '<p class="muted" style="font-size:12px">No SEC fundamentals for this symbol (non-US companies aren\'t covered).</p>';
    body.innerHTML = `
      <div class="row"><div><div class="muted">${esc(fa?.name || sym)}${fund ? ' <span class="badge">FUND</span>' : ''}</div><div class="big">${money(s.price)}</div></div>
      <div style="margin-left:auto;text-align:right">${pct(chg(s))}<div class="muted">${term('change', 'vs. yesterday')}</div></div></div>
      ${fund && FUNDS[sym] ? `<p style="margin:6px 0 0"><b>What it is:</b> ${esc(FUNDS[sym])}</p>` : ''}
      <div class="kv" style="margin-top:8px">${common}${fund ? '' : company}</div>
      ${source}
      <div class="row" style="margin-top:6px">
        <button data-go="GP">Chart</button><button data-go="N">News</button><button data-go="FA">Financials</button>
        <button data-why>Why did it move?</button><button data-watch>${S.watchlist.includes(sym) ? '★ Watching' : '☆ Watch'}</button>
        <button type="button" data-alert-sym="${esc(sym)}" data-alert-px="${s.price ?? ''}">Set alert</button>
        <button class="buy" data-go="TRADE">Trade</button>
      </div>
      ${fund ? '' : '<div data-filings></div>'}`;
    wireCommon(body, sym);
    if (!fund) loadFilings($('[data-filings]', body), sym);
  },

  async FA(body, sym) {
    body.innerHTML = skeleton('Loading SEC filings…', 9);
    try {
      const f = await fundamentals(sym);
      const fund = isFund(sym, f);
      const t = financialRows(f.years);
      const cell = (v, kind) => {
        if (v == null || !Number.isFinite(v)) return '—';
        if (kind === 'usd') return usd(v);
        if (kind === 'eps') return money(v);
        if (kind === 'x') return v.toFixed(2) + '×';
        if (kind === 'level') return (v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%'; // margins are levels, not changes
        return pct(v);
      };
      const shown = fund ? t.rows.filter((r) => ['assets', 'liabilities'].includes(r.key)) : t.rows;
      // Drop year columns with nothing to show (a filing year that hasn't reported these figures yet).
      const cols = t.years.map((_, i) => i).filter((i) => shown.some((r) => r.values[i] != null && Number.isFinite(r.values[i])));
      t.years = cols.map((i) => t.years[i]);
      const rows = shown
        .map((r) => `<tr><th scope="row" class="fa-label">${term(r.term, r.label)}</th>${cols.map((i) => `<td class="mono">${cell(r.values[i], r.kind)}</td>`).join('')}</tr>`).join('');
      body.innerHTML = `<div class="muted" style="margin-bottom:6px">${esc(f.name)} · annual, from <a href="${esc(f.source)}" target="_blank" rel="noopener">SEC EDGAR</a></div>
        ${fund ? `<p style="margin:0 0 8px">${esc(sym)} is a ${term('fund', 'fund')}. Funds don't sell products, so they have no revenue, margins or earnings in the usual sense. Their filings mostly report the assets they hold.</p>` : ''}
        ${rows ? `<div class="table-scroll" tabindex="0" role="region" aria-label="${esc(sym)} financials"><table><tr><th scope="col" style="text-align:left">Fiscal year</th>${t.years.map((y) => `<th scope="col">${y}</th>`).join('')}</tr>${rows}</table></div>` : '<p class="muted">No annual figures reported.</p>'}
        ${(f.years || []).some((y) => y.filed) ? `<p class="muted" style="font-size:12px;margin:4px 0 0">Filed: ${f.years.filter((y) => y.filed).map((y) => `FY${y.year} on ${esc(y.filed)}`).join(' · ')}. Research tools treat a year's figures as known only from its filing date.</p>` : ''}
        ${fund ? '' : screensHtml(accountingScreens(f.years))}
        <p class="muted" style="font-size:12px">${fund ? 'For a fund, look at its holdings, yearly cost and tracking instead.' : 'Tip: look for revenue and cash flow rising together, and margins that hold up. Press <kbd>?</kbd> for the lesson.'}</p>`;
    } catch (e) {
      body.innerHTML = `<p class="muted">Company financials from SEC EDGAR are unavailable right now (${esc(e.message)}). Prices, charts and the counsel still work.</p><button data-retry>Try again</button>`;
      $('[data-retry]', body).onclick = () => PANELS.FA(body, sym);
    }
  },

  async N(body, sym) {
    body.innerHTML = skeleton('Loading news…', 7);
    try {
      const d = await news([sym]);
      body.innerHTML = `<div class="row" style="margin-bottom:6px"><button data-why>Why did ${esc(sym)} move?</button></div>` + newsList(d.news);
      wireCommon(body, sym);
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },
  async TOP(body) {
    body.innerHTML = skeleton('Loading headlines…', 7);
    try { body.innerHTML = newsList((await news([])).news); } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async WEI(body) { await etfTable(body, INDEX_ETFS, 'Index'); },
  async SECT(body, sym, opt = {}) {
    const per = ['1D', '1W', '1M', '1Y'].includes(opt.per) ? opt.per : (live.sectPer || '1D');
    live.sectPer = per;
    body.innerHTML = skeleton('Loading sectors…', 6);
    try {
      const syms = SECTOR_ETFS.map((x) => x[0]);
      let ch;
      if (per === '1D') {
        const q = await quotes(syms);
        ch = Object.fromEntries(syms.map((s) => [s, chg(q[s])]));
      } else {
        const range = per === '1Y' ? '1Y' : '1M';
        const hist = await Promise.all(syms.map((s) => bars(s, range).then((d) => d.bars.map((b) => b.c), () => [])));
        ch = Object.fromEntries(syms.map((s, i) => [s, changeOver(hist[i], per === '1W' ? 5 : undefined)]));
      }
      const items = SECTOR_ETFS.map(([s, n]) => ({ s, n, c: ch[s] })).sort((a, b) => (b.c ?? -999) - (a.c ?? -999));
      // Colour strength scales with the size of the move for this period (bigger moves need longer periods).
      const full = { '1D': 2, '1W': 4, '1M': 8, '1Y': 25 }[per];
      const label = { '1D': "today's change", '1W': 'change over the last 5 trading days', '1M': 'change over the last month', '1Y': 'change over the last year' }[per];
      body.innerHTML = `<div class="chart-ctrl" role="group" aria-label="Period" style="margin-bottom:8px">${['1D', '1W', '1M', '1Y'].map((p) => `<button type="button" data-per="${p}" aria-pressed="${p === per}" class="${p === per ? 'on' : ''}">${p}</button>`).join('')}</div>
        <div class="tiles">${items.map((x) => {
        const strength = Math.round((Math.min(Math.abs(x.c || 0) / full, 1) * 0.42 + 0.08) * 100);
        const bg = `color-mix(in srgb, var(${(x.c || 0) >= 0 ? '--up' : '--down'}) ${strength}%, var(--panel))`;
        return `<div class="tile" data-sym="${x.s}" style="background:${bg}"><b>${x.s}</b>${esc(x.n)}<div class="mono">${x.c == null ? '—' : sign(+x.c.toFixed(2)) + Math.abs(x.c).toFixed(2) + '%'}</div></div>`;
      }).join('')}</div><p class="muted" style="font-size:12px">Sector ETFs, ${label}. Strongest first. Click one to open it.</p>`;
      body.onclick = (e) => {
        const b = e.target.closest('[data-per]');
        if (b) { PANELS.SECT(body, sym, { per: b.dataset.per }); return; }
        const t = e.target.closest('[data-sym]');
        if (t) setSymbol(t.dataset.sym, 'DES');
      };
    } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  },

  async MOST(body) {
    body.innerHTML = skeleton('Loading movers…', 8);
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
    // 1-month sparklines (cached, so the 30-second refresh costs nothing extra).
    const month = Object.fromEntries(await Promise.all(S.watchlist.map((s) => bars(s, '1M').then((d) => [s, d.bars.map((b) => b.c)], () => [s, []]))));
    body.innerHTML = `<table><tr><th>Symbol</th><th class="spark-col">${term('month', '1 month')}</th><th>${term('price', 'Price')}</th><th>${term('change', 'Today')}</th><th><span class="sr-only">Actions</span></th></tr>
      ${S.watchlist.map((s) => `<tr class="click" data-sym="${s}"><td class="mono">${s === S.symbol ? '▸ ' : ''}${s}</td><td class="spark-col">${sparkSvg(month[s])}</td><td class="mono">${money(q[s]?.price)}</td><td>${pct(chg(q[s]))}</td><td><button type="button" class="icon-btn" data-alert-sym="${s}" data-alert-px="${q[s]?.price ?? ''}" aria-label="Set a price alert for ${s}" title="Set a price alert">${icon('bell')}</button><button class="link" data-rm="${s}" aria-label="Remove ${s}">×</button></td></tr>`).join('')}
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

// Accounting screens (audit.js) under the financials table: inputs shown, never framed as findings.
function screensHtml(s) {
  if (!s) return '';
  const a = s.altman, b = s.beneish;
  const tone = { safe: 'up', grey: 'warn', distress: 'down' };
  const az = a.available ? `<b class="${tone[a.zone]}">${a.z.toFixed(2)}</b> (${a.zone} zone)` : `<span class="muted">not enough data (${esc(a.missing.join(', '))})</span>`;
  const bm = b.available ? `<b class="${/look closer/.test(b.flag) ? 'down' : /borderline/.test(b.flag) ? 'warn' : ''}">${b.m.toFixed(2)}</b> (${esc(b.flag)})` : `<span class="muted">not enough data (${esc(b.missing.slice(0, 4).join(', '))}${b.missing.length > 4 ? '…' : ''})</span>`;
  return `<details class="screens" data-screens style="margin:8px 0"><summary>Accounting screens for FY${s.year}</summary>
    <ul style="margin:6px 0;padding-left:18px;font-size:13px">
      <li>Altman Z'' (book-equity version): ${az}${a.available ? ` <span class="muted mono" style="font-size:11px">WC/TA ${a.components.workingCapitalToAssets.toFixed(2)} · RE/TA ${a.components.retainedEarningsToAssets.toFixed(2)} · EBIT/TA ${a.components.ebitToAssets.toFixed(2)} · Eq/TL ${a.components.equityToLiabilities.toFixed(2)}</span>` : ''}</li>
      <li>Beneish M-score: ${bm}${b.available ? ` <span class="muted mono" style="font-size:11px">${Object.entries(b.components).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(' · ')}</span>` : ''}</li>
      ${s.cashConversion != null ? `<li>Cash conversion (operating cash flow ÷ net income): <b>${s.cashConversion.toFixed(2)}</b></li>` : ''}
      ${s.receivablesVsRevenueGrowth ? `<li>Receivables ${pct(s.receivablesVsRevenueGrowth.receivables * 100)} vs revenue ${pct(s.receivablesVsRevenueGrowth.revenue * 100)} year on year</li>` : ''}
    </ul><p class="muted" style="font-size:12px;margin:0">${esc(s.note)}${b.available && b.longTermDebtAssumedZero ? ' Long-term debt was not reported as a separate tag, so the leverage index treats it as zero.' : ''}</p></details>`;
}
