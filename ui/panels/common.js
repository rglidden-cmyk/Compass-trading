import { clearCharts } from '../charts.js';
import { quotes, news, chg } from '../data.js';
import { refreshLivePanels } from '../live.js';
import { openCode, setSymbol } from '../nav.js';
import { PANELS } from './registry.js';
import { S, save } from '../state.js';
import { $, esc, money, pct, term, ago, skeleton } from '../util.js';

export function newsList(items) {
  if (!items?.length) return '<p class="muted">No recent news.</p>';
  return items.map((n) => `<div class="news-item">${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.headline)}</a>` : esc(n.headline)}
    <div class="meta">${esc(n.source || '')} · ${ago(n.created_at)}${n.symbols?.length ? ' · ' + esc(n.symbols.slice(0, 4).join(', ')) : ''}</div></div>`).join('');
}

export async function etfTable(body, list) {
  body.innerHTML = skeleton('Loading…', 6);
  try {
    const q = await quotes(list.map((x) => x[0]));
    body.innerHTML = `<table><tr><th>${term('etf', 'ETF')}</th><th style="text-align:left">Tracks</th><th>Price</th><th>Today</th></tr>
      ${list.map(([s, n]) => `<tr class="click" data-sym="${s}"><td class="mono">${s}</td><td style="text-align:left">${esc(n)}</td><td class="mono">${money(q[s]?.price)}</td><td>${pct(chg(q[s]))}</td></tr>`).join('')}</table>`;
    body.onclick = (e) => { const t = e.target.closest('[data-sym]'); if (t) setSymbol(t.dataset.sym, 'GP'); };
  } catch (e) { body.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

export function wireCommon(body, sym) {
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

export function rerender(body, code, sym = S.symbol, opt = {}) {
  clearCharts(body);
  return PANELS[code](body, sym, opt);
}
